# 여섯 개 내부 카테고리로는 섞이는 장소(밥집과 시장 등)를 지도와 보상에서 구분할 세부 종류를 정한다.
from __future__ import annotations

from collections.abc import Iterable


# 변수 의미: 음식점 가운데 빵집으로 보는 이름 키워드다.
BREAD_KEYWORDS = ("성심당", "베이커리", "제과", "제빵", "빵", "브레드", "bakery")
# 변수 의미: 음식점 가운데 카페로 보는 이름 키워드다.
CAFE_KEYWORDS = ("카페", "커피", "찻집", "다방", "로스터", "cafe", "coffee")
# 변수 의미: 구분류에서 카페·전통찻집을 뜻하는 cat3 코드다.
CAFE_LEGACY_CODE = "A05020900"
# 변수 의미: 레저·교통 분류 가운데 공공자전거로 보는 이름 키워드다.
BICYCLE_KEYWORDS = ("타슈", "자전거")
# 변수 의미: 이름만으로 온천으로 보는 키워드다. 온천 테마는 completion_theme이 이름으로 정한다.
HOTSPRING_KEYWORDS = ("온천", "족욕", "스파")

# 변수 의미: 세부 종류가 보상과 필터에서 속하는 테마 코드다. stay는 별도 테마가 없어 기존 규칙을 따른다.
PLACE_KIND_THEMES = {
    "food": "food", "cafe": "food", "bread": "bread", "market": "market",
    "sport": "sport", "festival": "festival", "culture": "culture",
}


def classify_place_kind(
    category_code: str, title: str, content_type_id: str = "", codes: Iterable[str] = (),
) -> str:
    """
    입력: 내부 카테고리, 국문 장소명, TourAPI contentTypeId, 신·구분류 코드 목록.
    출력: food, cafe, bread, market, stay, sport, festival, culture 중 하나. 더 나눌 근거가 없으면 빈 문자열.
    역할: 음식점과 쇼핑이 모두 market으로 묶이는 등 내부 카테고리에서 사라진 업종을 되살린다.
    호출 예시: classify_place_kind("market", "훈불", "39") == "food"
    """
    # 변수 의미: 신·구분류를 앞자리로 비교할 대문자 코드 목록이다.
    normalized_codes = tuple(code.upper() for code in codes)
    lowered_title = title.lower()

    def has_code(*prefixes: str) -> bool:
        return any(code.startswith(prefixes) for code in normalized_codes)

    def has_word(keywords: tuple[str, ...]) -> bool:
        return any(keyword in lowered_title for keyword in keywords)

    if content_type_id == "39" or has_code("FD", "A05"):
        if has_word(BREAD_KEYWORDS):
            return "bread"
        if CAFE_LEGACY_CODE in normalized_codes or has_word(CAFE_KEYWORDS):
            return "cafe"
        return "food"
    if content_type_id == "32" or has_code("AC", "B02"):
        return "stay"
    if content_type_id == "15":
        return "festival"
    if content_type_id == "38" or has_code("SH", "A04"):
        return "market"
    if category_code == "mobility" and (content_type_id == "28" or has_code("LS")):
        return "" if has_word(BICYCLE_KEYWORDS + HOTSPRING_KEYWORDS) else "sport"
    if category_code == "downtown" and content_type_id == "14":
        return "culture"
    return ""
