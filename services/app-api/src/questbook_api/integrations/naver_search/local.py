# NAVER API HUB 지역 검색으로 관광공사 목록에 없는 대전의 가게와 지하철역을 찾는다.
# 약관이 검색 결과의 저장(캐시 포함)을 막으므로, 여기서는 캐시를 두지 않고 부를 때마다 새로 찾는다.
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
from typing import Any

from questbook_api.integrations.naver_search.client import NAVER_API_HUB_BASE_URL, RequestJson, plain_text


# 변수 의미: 지역 검색 경로와, 한 번에 받을 수 있는 최대 결과 수다.
LOCAL_SEARCH_PATH = "/search/v1/local"
LOCAL_SEARCH_LIMIT = 5
# 변수 의미: mapx, mapy는 경도와 위도에 10^7을 곱한 정수로 온다.
LOCAL_SEARCH_COORD_DIVISOR = 10_000_000
# 변수 의미: 검색어의 최대 글자 수다.
MAX_QUERY_LENGTH = 60
# 변수 의미: 추천 분류별로 동네 이름 뒤에 붙일 검색어다. 여기 없는 분류는 관광공사 자료로 충분해 찾지 않는다.
NEARBY_WORDS = {
    "food": ("맛집", "카페"),
    "bread": ("빵집",),
    "market": ("시장",),
}


class NaverLocalSearchClient:
    """
    입력: API HUB Client ID와 Secret, HTTP 요청 함수.
    출력: 대전 지역 검색 클라이언트.
    역할: 이름이나 동네로 대전 안의 가게와 장소를 찾는다.
    호출 예시: client = NaverLocalSearchClient(key_id, key, request_naver_json)
    """

    def __init__(self, key_id: str, key: str, request_json: RequestJson) -> None:
        """
        입력: API HUB Client ID와 Secret, HTTP 요청 함수.
        출력: 없음.
        역할: 인증 값과 요청 함수를 보관한다.
        호출 예시: client = NaverLocalSearchClient("", "", request_naver_json)
        """
        self.key_id = key_id
        self.key = key
        self.request_json = request_json

    def search(self, query: str) -> list[dict[str, Any]]:
        """
        입력: 장소 이름이나 종류. "시청역"처럼 다른 도시에도 있는 말도 된다.
        출력: 대전 안의 장소. {label, roadAddress, jibunAddress, category, x, y} 목록이며 못 찾으면 빈 목록.
        역할: 검색어에 대전을 붙여 서울의 같은 이름이 결과를 채우지 않게 한다. 결과가 꽉 차면 후기가 많은
              순서로 한 번 더 찾아, 이름이 맞는 다른 지점을 잇는다.
        호출 예시: client.search("시청역")[0]["label"] == "시청역 대전1호선"
        """
        text = " ".join(query.split())[:MAX_QUERY_LENGTH]
        if not text or not self.key_id or not self.key:
            return []
        area_query = text if "대전" in text else f"대전 {text}"
        places = self._request(area_query, "random")
        if len(places) == LOCAL_SEARCH_LIMIT:
            key = "".join(text.split()).lower()
            more = self._request(area_query, "comment")
            places += [place for place in more if key in "".join(place["label"].split()).lower()]
        return self._keep_daejeon(places)

    def search_nearby(self, area: str, themes: list[str]) -> list[dict[str, Any]]:
        """
        입력: "유성구 도룡동" 같은 동네 이름, 추천 분류 목록(비면 음식).
        출력: 그 동네의 가게. 형식은 search()와 같다.
        역할: 추천 목록에 없는 동네 가게를 보탠다. 분류마다 한 번씩만 부른다.
        호출 예시: shops = client.search_nearby("유성구 도룡동", ["bread"])
        """
        words = [word for theme in (themes or ["food"]) for word in NEARBY_WORDS.get(theme, ())]
        if not area or not words or not self.key_id or not self.key:
            return []
        with ThreadPoolExecutor(max_workers=len(words)) as pool:
            found = list(pool.map(lambda word: self._request(f"대전 {area} {word}", "random"), dict.fromkeys(words)))
        return self._keep_daejeon([place for places in found for place in places])

    def _request(self, query: str, sort: str) -> list[dict[str, Any]]:
        """
        입력: 완성된 검색어, 정렬(random은 정확도, comment는 후기 수).
        출력: 좌표를 읽을 수 있는 장소 목록. 장애가 있으면 빈 목록.
        역할: 지역 검색을 한 번 부르고 주소 검색 응답과 같은 모양으로 바꾼다.
        호출 예시: places = self._request("대전 시청역", "random")
        """
        headers = {
            "X-NCP-APIGW-API-KEY-ID": self.key_id,
            "X-NCP-APIGW-API-KEY": self.key,
            "Accept": "application/json",
        }
        try:
            body, _content_type, status = self.request_json(
                NAVER_API_HUB_BASE_URL, LOCAL_SEARCH_PATH,
                {"query": query, "display": LOCAL_SEARCH_LIMIT, "start": 1, "sort": sort}, headers,
            )
            items = json.loads(body.decode("utf-8")).get("items") or [] if status == 200 else []
        except (RuntimeError, OSError, ValueError, AttributeError):
            return []
        places = []
        for item in items:
            try:
                longitude = float(item["mapx"]) / LOCAL_SEARCH_COORD_DIVISOR
                latitude = float(item["mapy"]) / LOCAL_SEARCH_COORD_DIVISOR
            except (KeyError, TypeError, ValueError):
                continue
            places.append({
                "label": plain_text(item.get("title")),
                "roadAddress": str(item.get("roadAddress") or ""),
                "jibunAddress": str(item.get("address") or ""),
                "category": str(item.get("category") or ""),
                "x": longitude,
                "y": latitude,
            })
        return places

    def _keep_daejeon(self, places: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """
        입력: 찾은 장소 목록.
        출력: 대전에 있는 곳만, 같은 곳은 한 번만 남긴 목록. 순서는 그대로다.
        역할: 이웃 도시의 결과와 여러 번 찾아 겹친 결과를 뺀다.
        호출 예시: places = self._keep_daejeon(places)
        """
        kept = {}
        for place in places:
            address = place["roadAddress"] or place["jibunAddress"]
            if address.startswith("대전"):
                kept.setdefault((place["label"], address), place)
        return list(kept.values())
