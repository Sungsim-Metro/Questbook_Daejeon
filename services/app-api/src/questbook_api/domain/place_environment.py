# 관광지가 실내인지 실외인지 추정해 날씨에 맞는 추천의 근거로 쓴다.
from __future__ import annotations


# 변수 의미: 앞에 실내 시설 이름이 붙어도 늘 바깥인 자리다. 다른 단어보다 먼저 검사한다.
OPEN_AIR_KEYWORDS = ("타슈 대여소", "축제 거리", "축제 마당", "페스티벌 광장", " 걷기", " 산책", "저녁 나들이")
# 변수 의미: 제목에 있으면 실내 시설로 보는 키워드다. 야외 단어보다 먼저 검사한다.
INDOOR_KEYWORDS = (
    "박물관", "과학관", "미술관", "기념관", "전시관", "문학관", "도서관", "천문대", "아쿠아리움",
    "백화점", "면세점", "극장", "공연장", "예술의전당", "성심당", "카페", "온천", "스파", "아트센터",
)
# 변수 의미: 제목에 있으면 비를 맞거나 햇볕에 노출되는 실외로 보는 키워드다.
OUTDOOR_KEYWORDS = (
    "공원", "수목원", "산성", "휴양림", "전망대", "둘레길", "산책로", "호수", "저수지", "계곡", "캠핑", "동물원",
)
# 변수 의미: 지붕이 있는 구간과 없는 구간이 섞인 장소로 보는 키워드다.
MIXED_KEYWORDS = ("시장", "거리", "골목", "로드", "상가", "마을")
# 변수 의미: TourAPI contentTypeId 중 대부분 실내인 문화시설(14)·숙박(32)·쇼핑(38)·음식점(39)이다.
INDOOR_CONTENT_TYPES = frozenset({"14", "32", "38", "39"})
# 변수 의미: 제목과 타입으로 정하지 못했을 때 쓰는 카테고리별 기본값이다.
CATEGORY_ENVIRONMENTS = {
    "science": "indoor", "market": "indoor", "nature": "outdoor",
    "nightview": "outdoor", "mobility": "outdoor", "downtown": "mixed",
}


def place_environment(category_code: str, title: str, content_type_id: str = "") -> str:
    """
    입력: 내부 카테고리 코드, 국문 장소명, 선택적 TourAPI contentTypeId.
    출력: "indoor", "outdoor", "mixed" 중 하나.
    역할: TourAPI에 실내 여부 필드가 없어 이름, 콘텐츠 타입, 카테고리 순서로 추정한다.
    호출 예시: place_environment("science", "국립중앙과학관") == "indoor"
    """
    for environment, keywords in (
        ("outdoor", OPEN_AIR_KEYWORDS), ("indoor", INDOOR_KEYWORDS), ("outdoor", OUTDOOR_KEYWORDS), ("mixed", MIXED_KEYWORDS),
    ):
        if any(keyword in title for keyword in keywords):
            return environment
    if content_type_id in INDOOR_CONTENT_TYPES:
        return "indoor"
    return CATEGORY_ENVIRONMENTS.get(category_code, "mixed")
