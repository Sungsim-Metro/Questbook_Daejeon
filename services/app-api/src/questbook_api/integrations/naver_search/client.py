# NAVER API HUB 블로그 검색으로 장소 후기를 찾는다.
# 네이버 지도의 방문자 리뷰는 공식 API가 없어 수집하지 않고, 화면에서 네이버 지도 링크로 연결한다.
from __future__ import annotations

from datetime import datetime
from html import unescape
import json
import re
from threading import Lock
from time import monotonic
from typing import Any, Callable
from urllib.parse import urlparse


# 변수 의미: NAVER API HUB 기본 URL과 블로그 검색 경로다.
NAVER_API_HUB_BASE_URL = "https://naverapihub.apigw.ntruss.com"
BLOG_SEARCH_PATH = "/search/v1/blog"
# 변수 의미: 관련 없는 글을 걸러 낼 여유를 두고 받는 글 수와 화면에 보여 줄 글 수다.
BLOG_FETCH_COUNT = 20
BLOG_REVIEW_COUNT = 5
# 변수 의미: 검색에 쓸 장소명의 최대 글자 수다.
MAX_PLACE_NAME_LENGTH = 60
# 변수 의미: 성공 결과와 실패를 다시 쓰는 시간(초)이다. 하루 25,000건 한도를 아끼되 오래 저장하지 않는다.
REVIEW_TTL_SECONDS = 3600
FAILURE_TTL_SECONDS = 300
# 변수 의미: 메모리에 둘 장소 수의 상한이다.
MAX_CACHED_PLACES = 500
# 변수 의미: 블로그 글이 자주 생략하므로 이름 일치를 볼 때 요구하지 않는 말이다.
OPTIONAL_NAME_WORDS = {"대전", "대전광역시", "본점"}

# 변수 의미: (기본 URL, 경로, 파라미터, 헤더)를 받아 (본문, 콘텐츠 타입, 상태 코드)를 주는 요청 함수다.
RequestJson = Callable[[str, str, dict[str, Any], dict[str, str]], tuple[bytes, str, int]]


def plain_text(text: Any) -> str:
    """
    입력: <b> 태그와 HTML 엔티티가 섞인 검색 결과 문자열.
    출력: 순수 텍스트.
    역할: 화면이 마크업 없이 글자로만 보여 줄 수 있게 한다.
    호출 예시: plain_text("<b>성심당</b> &amp; 빵") == "성심당 & 빵"
    """
    return unescape(re.sub(r"</?b>", "", str(text or ""))).strip()


def name_words(place_name: str) -> list[str]:
    """
    입력: 국문 장소명.
    출력: 글에 꼭 나와야 하는 단어 목록.
    역할: 괄호 설명과 생략하기 쉬운 말을 빼서 같은 장소의 글을 놓치지 않게 한다.
    호출 예시: name_words("성심당 본점") == ["성심당"]
    """
    words = re.sub(r"[(\[（].*?[)\]）]", " ", place_name).split()
    return [word for word in words if word not in OPTIONAL_NAME_WORDS] or words


def is_about_place(place_name: str, title: str, snippet: str) -> bool:
    """
    입력: 국문 장소명, 글 제목, 글 요약.
    출력: 그 장소를 다룬 글로 볼지 여부.
    역할: 검색어 일부만 겹치는 다른 장소의 글을 후기로 보여 주지 않는다.
    호출 예시: is_about_place("성심당 본점", "성심당 튀김소보로", "") is True
    """
    text = re.sub(r"\s+", "", f"{title}{snippet}").lower()
    words = name_words(place_name)
    return bool(words) and all(word.lower() in text for word in words)


class NaverBlogReviewClient:
    """
    입력: API HUB Client ID와 Secret, HTTP 요청 함수.
    출력: 장소별 블로그 후기 조회 클라이언트.
    역할: 장소명으로 블로그를 찾아 제목·요약·원문 링크만 돌려준다.
    호출 예시: client = NaverBlogReviewClient(key_id, key, request_naver_json)
    """

    def __init__(self, key_id: str, key: str, request_json: RequestJson) -> None:
        """
        입력: API HUB Client ID와 Secret, HTTP 요청 함수.
        출력: 없음.
        역할: 인증 값과 장소명 단위 단기 캐시를 준비한다.
        호출 예시: client = NaverBlogReviewClient("", "", request_naver_json)
        """
        self.key_id = key_id
        self.key = key
        self.request_json = request_json
        # 변수 의미: 장소명별 (만료 monotonic 시각, 응답) 캐시다.
        self._cache: dict[str, tuple[float, dict[str, Any]]] = {}
        self._lock = Lock()

    def fetch_reviews(self, place_name: str) -> dict[str, Any]:
        """
        입력: 국문 장소명.
        출력: available, reason, items(title, snippet, url, bloggerName, postedOn).
        역할: 키가 없거나 글이 없거나 장애여도 화면이 같은 모양으로 다루게 한다.
        호출 예시: reviews = client.fetch_reviews("성심당 본점")
        """
        name = " ".join(place_name.split())[:MAX_PLACE_NAME_LENGTH]
        if not self.key_id or not self.key:
            return self._unavailable("not_configured")
        if not name:
            return self._unavailable("no_match")
        with self._lock:
            cached = self._cache.get(name)
            if cached is not None and cached[0] > monotonic():
                return cached[1]
        result = self._search(name)
        ttl_seconds = FAILURE_TTL_SECONDS if result["reason"] == "upstream_error" else REVIEW_TTL_SECONDS
        with self._lock:
            if len(self._cache) >= MAX_CACHED_PLACES:
                self._cache.clear()
            self._cache[name] = (monotonic() + ttl_seconds, result)
        return result

    def _search(self, name: str) -> dict[str, Any]:
        """
        입력: 정리한 국문 장소명.
        출력: 화면용 후기 응답.
        역할: 블로그 검색을 한 번 호출하고 그 장소의 글만 남긴다.
        호출 예시: result = self._search("성심당 본점")
        """
        query = f"{name} 후기" if name.startswith("대전") else f"대전 {name} 후기"
        headers = {
            "X-NCP-APIGW-API-KEY-ID": self.key_id,
            "X-NCP-APIGW-API-KEY": self.key,
            "Accept": "application/json",
        }
        try:
            body, _content_type, status = self.request_json(
                NAVER_API_HUB_BASE_URL, BLOG_SEARCH_PATH,
                {"query": query, "display": BLOG_FETCH_COUNT, "start": 1, "sort": "sim", "format": "json"}, headers,
            )
            if status != 200:
                return self._unavailable("upstream_error")
            raw_items = json.loads(body.decode("utf-8")).get("items") or []
        except (RuntimeError, OSError, ValueError, AttributeError):
            return self._unavailable("upstream_error")
        items = []
        for raw_item in raw_items:
            item = self._normalize_item(name, raw_item)
            if item is not None:
                items.append(item)
            if len(items) == BLOG_REVIEW_COUNT:
                break
        if not items:
            return self._unavailable("no_match")
        return {"available": True, "reason": "", "items": items}

    def _normalize_item(self, name: str, raw_item: Any) -> dict[str, str] | None:
        """
        입력: 국문 장소명과 검색 결과 하나.
        출력: 화면용 항목. 다른 장소의 글이거나 링크가 웹 주소가 아니면 None.
        역할: 안전한 링크와 필요한 필드만 남긴다.
        호출 예시: item = self._normalize_item("성심당 본점", raw_item)
        """
        if not isinstance(raw_item, dict):
            return None
        title = plain_text(raw_item.get("title"))
        snippet = plain_text(raw_item.get("description"))
        url = str(raw_item.get("link") or "")
        if not title or urlparse(url).scheme not in {"http", "https"} or not is_about_place(name, title, snippet):
            return None
        try:
            posted_on = datetime.strptime(str(raw_item.get("postdate") or ""), "%Y%m%d").date().isoformat()
        except ValueError:
            posted_on = ""
        return {
            "title": title, "snippet": snippet, "url": url,
            "bloggerName": plain_text(raw_item.get("bloggername")), "postedOn": posted_on,
        }

    def _unavailable(self, reason: str) -> dict[str, Any]:
        """
        입력: 고정된 사유 코드.
        출력: 후기가 없다는 응답.
        역할: 키 없음, 결과 없음, 장애를 같은 모양으로 알린다.
        호출 예시: return self._unavailable("no_match")
        """
        return {"available": False, "reason": reason, "items": []}
