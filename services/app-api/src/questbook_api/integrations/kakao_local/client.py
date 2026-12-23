# 카카오 로컬 API로 장소의 카카오맵 상세 페이지를 찾는다.
# 카카오는 후기와 별점을 API로 주지 않는다. 대신 상세 페이지를 가리거나 자르지 않고 원본 그대로 띄우는
# iframe은 허용하므로(데브톡 153121, 2026-11-30), 여기서는 띄울 페이지의 주소만 찾는다.
from __future__ import annotations

import json
import re
from threading import Lock
from time import monotonic
from typing import Any, Callable


# 변수 의미: 카카오 로컬 API 기본 URL과 키워드 장소 검색 경로다.
KAKAO_LOCAL_BASE_URL = "https://dapi.kakao.com"
KEYWORD_SEARCH_PATH = "/v2/local/search/keyword.json"
# 변수 의미: 사용자가 앱 안에서 보는 장소 페이지다. 뒤에 장소 ID를 붙인다.
KAKAO_PLACE_BASE_URL = "https://place.map.kakao.com"
# 변수 의미: 같은 장소로 볼 최대 거리(m)다. 수목원처럼 넓은 곳은 두 지도의 대표 좌표가 꽤 다르다.
SEARCH_RADIUS_METERS = 700
# 변수 의미: 검색에 쓸 장소명의 최대 글자 수다.
MAX_PLACE_NAME_LENGTH = 60
# 변수 의미: 찾은 장소 ID와 실패를 다시 쓰는 시간(초)이다. 장소 ID 외의 검색 결과는 보관하지 않는다.
MATCH_TTL_SECONDS = 86400
FAILURE_TTL_SECONDS = 300
# 변수 의미: 메모리에 둘 장소 수의 상한이다.
MAX_CACHED_PLACES = 1000

# 변수 의미: (기본 URL, 경로, 파라미터, 헤더)를 받아 (본문, 콘텐츠 타입, 상태 코드)를 주는 요청 함수다.
RequestJson = Callable[[str, str, dict[str, Any], dict[str, str]], tuple[bytes, str, int]]


def compare_name(name: str) -> str:
    """
    입력: 장소명.
    출력: 비교용 장소명.
    역할: 괄호 설명, 띄어쓰기, 앞에 붙는 지역명처럼 지도마다 다른 표기를 뺀다.
    호출 예시: compare_name("대전 한밭수목원 (서원)") == "한밭수목원"
    """
    bare = re.sub(r"[(\[（].*?[)\]）]", "", name)
    bare = re.sub(r"[^0-9a-zA-Z가-힣]", "", bare).lower()
    return re.sub(r"^대전(광역시)?(?=.{3,})", "", bare)


def pick_place_id(name: str, documents: list[Any]) -> str:
    """
    입력: 국문 장소명, 거리순 검색 결과.
    출력: 카카오맵 장소 ID. 같은 장소가 없으면 빈 문자열.
    역할: 이름이 똑같은 곳을 먼저 고르고, 없으면 지점명만 다른 가장 가까운 곳을 고른다.
          "한밭수목원 주차장"처럼 딸린 시설의 후기는 보여 주지 않는다.
    호출 예시: pick_place_id("성심당 본점", [{"id": "1", "place_name": "성심당 본점"}]) == "1"
    """
    target = compare_name(name)
    candidates = [
        (compare_name(str(item.get("place_name") or "")), str(item.get("id") or ""))
        for item in documents if isinstance(item, dict)
    ]
    candidates = [(found, place_id) for found, place_id in candidates if found and place_id.isdigit()]
    if not target:
        return ""
    for accepted in ({target}, {f"{target}본점", target.removesuffix("본점")}):
        for found, place_id in candidates:
            if found in accepted:
                return place_id
    return ""


class KakaoPlaceClient:
    """
    입력: 카카오 REST API 키, HTTP 요청 함수.
    출력: 카카오맵 장소 페이지 조회 클라이언트.
    역할: 이름과 좌표가 맞는 장소의 페이지 주소만 돌려준다.
    호출 예시: client = KakaoPlaceClient(key, request_naver_json)
    """

    def __init__(self, rest_api_key: str, request_json: RequestJson) -> None:
        """
        입력: 카카오 REST API 키, HTTP 요청 함수.
        출력: 없음.
        역할: 인증 값과 장소 ID 단기 캐시를 준비한다.
        호출 예시: client = KakaoPlaceClient("", request_naver_json)
        """
        self.rest_api_key = rest_api_key
        self.request_json = request_json
        # 변수 의미: (장소명, 반올림한 좌표)별 (만료 monotonic 시각, 장소 ID, 사유)다.
        self._cache: dict[tuple[str, float, float], tuple[float, str, str]] = {}
        self._lock = Lock()

    def find_page(self, place_name: str, latitude: float, longitude: float) -> dict[str, Any]:
        """
        입력: 국문 장소명과 좌표.
        출력: available, reason, url.
        역할: 키가 없거나 맞는 곳이 없거나 장애여도 화면이 같은 모양으로 다루게 한다.
        호출 예시: page = client.find_page("성심당 본점", 36.3277, 127.4273)
        """
        name = " ".join(place_name.split())[:MAX_PLACE_NAME_LENGTH]
        if not self.rest_api_key:
            return {"available": False, "reason": "not_configured", "url": ""}
        if not name:
            return {"available": False, "reason": "no_match", "url": ""}
        # 변수 의미: 캐시 키다. 좌표는 약 100m 단위로 묶는다.
        key = (name, round(latitude, 3), round(longitude, 3))
        with self._lock:
            cached = self._cache.get(key)
        if cached is None or cached[0] <= monotonic():
            place_id, reason = self._search(name, latitude, longitude)
            ttl_seconds = FAILURE_TTL_SECONDS if reason == "upstream_error" else MATCH_TTL_SECONDS
            cached = (monotonic() + ttl_seconds, place_id, reason)
            with self._lock:
                if len(self._cache) >= MAX_CACHED_PLACES:
                    self._cache.clear()
                self._cache[key] = cached
        _expires_at, place_id, reason = cached
        return {
            "available": bool(place_id), "reason": reason,
            "url": f"{KAKAO_PLACE_BASE_URL}/{place_id}" if place_id else "",
        }

    def _search(self, name: str, latitude: float, longitude: float) -> tuple[str, str]:
        """
        입력: 정리한 국문 장소명과 좌표.
        출력: (장소 ID, 사유 코드). 찾으면 사유는 빈 문자열이다.
        역할: 좌표 둘레에서 이름으로 한 번 검색한다.
        호출 예시: place_id, reason = self._search("성심당 본점", 36.3277, 127.4273)
        """
        try:
            body, _content_type, status = self.request_json(
                KAKAO_LOCAL_BASE_URL, KEYWORD_SEARCH_PATH,
                {"query": name, "x": longitude, "y": latitude, "radius": SEARCH_RADIUS_METERS, "sort": "distance"},
                {"Authorization": f"KakaoAK {self.rest_api_key}", "Accept": "application/json"},
            )
            if status != 200:
                return "", "upstream_error"
            place_id = pick_place_id(name, json.loads(body.decode("utf-8")).get("documents") or [])
        except (RuntimeError, OSError, ValueError, AttributeError):
            return "", "upstream_error"
        return place_id, "" if place_id else "no_match"
