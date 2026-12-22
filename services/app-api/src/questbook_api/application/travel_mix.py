# 가까운 곳만 권하지 않도록 대전 전체 장소를 이동 거리별로 나누어 고르게 섞는다. 외부 호출과 저장이 없는 순수 계산이다.
from __future__ import annotations

from typing import Any

from questbook_api.application.course_planner import travel_leg
from questbook_api.domain.models import TourPlaceCandidate


# 변수 의미: 걸어갈 곳 다음으로, 버스나 택시로 잠깐 가는 곳과 반나절 나들이로 가는 곳을 나누는 이동 시간(분)이다.
SHORT_RIDE_MINUTES = 22
# 변수 의미: 전체 보기에서 거리 구간마다 고르는 장소 수다.
BAND_LIMITS = {"walk": 14, "ride": 14, "far": 12}
# 변수 의미: 한 구간을 한 테마가 채우지 못하게 테마마다 먼저 넣는 최대 장소 수다.
MAX_PER_THEME = 4
# 변수 의미: 구간 안에서 가까울수록 더하는 최대 점수다. 멀리 갈 때는 거리보다 볼거리를 먼저 본다.
PROXIMITY_BONUS = {"walk": 20, "ride": 12, "far": 6}

# 변수 의미: TourAPI contentTypeId별 가산점이다. (12 관광지, 14 문화시설, 15 축제, 28 레포츠, 39 음식점, 38 쇼핑, 32 숙박)
CONTENT_TYPE_BONUS = {"12": 26, "14": 24, "15": 26, "28": 10, "39": 8, "38": -12, "32": -30}
# 변수 의미: 지역 상인이 모인 곳으로 보는 이름이다. 쇼핑으로 분류되어도 앞에 보여 준다.
# 변수 의미: 대전에 처음 온 사람이 찾는 대표 장소와 더해 줄 점수다. 이름은 띄어쓰기를 뺀 TourAPI 국문명이다.
# 성심당은 여행 이유로 가장 많이 꼽히는데 음식점 점수만으로는 목록에 나오지 않아 더 크게 준다.
SIGNATURE_BONUS = 18
SIGNATURE_PLACES = {
    "성심당": 48,
    "성심당문화원": SIGNATURE_BONUS,
    **dict.fromkeys((
        "국립중앙과학관", "한밭수목원", "엑스포다리", "대전엑스포시민광장", "한빛탑", "소제동", "으능정이문화의거리",
        "스카이로드", "대동하늘공원", "대동벽화마을", "계족산황톳길", "장태산자연휴양림", "대청호자연수변공원", "명상정원",
        "대전오월드", "유성온천공원", "유성족욕체험장", "이응노미술관", "대전시립미술관", "대전근현대사전시관", "테미오래",
        "꿈돌이하우스", "대전중앙시장", "대전한화생명볼파크", "상소동산림욕장", "헤레디움", "식장산문화공원(해돋이전망대)",
        "보문산큰나무전망대", "대전시민천문대", "뿌리공원",
    ), SIGNATURE_BONUS),
}
# 변수 의미: 주민이 쓰는 시설이라 여행지로 먼저 권하지 않을 이름의 단서와 뺄 점수다.
RESIDENT_FACILITY_PENALTY = 30
RESIDENT_FACILITY_WORDS = (
    "수영장", "골프", "컨트리클럽", "볼링", "승마장", "싸이클장", "인라인", "복지회관", "도서관", "연수원", "연구원",
    "문화원", "문예회관", "예술회관", "청소년", "교육센터", "체육관", "방송", "공판장",
)
LOCAL_MARKET_WORDS = ("시장", "상점가", "지하상가", "먹자골목", "특화거리", "야시장")
# 변수 의미: 대전이 아니어도 갈 수 있는 전국 체인이다. 지역 가게보다 뒤에 둔다.
CHAIN_WORDS = (
    "abc마트", "abc-mart", "크록스", "올리브영", "다이소", "아트박스", "스타벅스", "투썸", "이디야", "메가커피",
    "컴포즈", "빽다방", "맥도날드", "버거킹", "롯데리아", "이니스프리", "더페이스샵", "에뛰드", "미샤", "토니모리",
    "나이키", "아디다스", "유니클로", "탑텐", "스파오", "지오다노", "뉴발란스", "휠라", "데상트", "노스페이스",
    "이마트", "홈플러스", "롯데마트", "하이마트", "라이프워크", "원더플레이스", "폴더", "슈마커", "에스마켓", "무신사",
)


def travel_info(latitude: float, longitude: float, place: dict[str, Any] | TourPlaceCandidate) -> dict[str, Any]:
    """
    입력: 기준 좌표와 장소.
    출력: 이동 구간(walk, ride, far), 이동 방법, 예상 시간(분), 길 거리(m).
    역할: 목록, 묶음 제목, 코스가 같은 기준으로 이동을 말하게 한다.
    호출 예시: travel_info(36.3275, 127.4273, place)["band"] == "walk"
    """
    if isinstance(place, TourPlaceCandidate):
        target = (place.latitude, place.longitude)
    else:
        target = (place["latitude"], place["longitude"])
    leg = travel_leg(latitude, longitude, *target)
    if leg["travelMode"] == "walk":
        band = "walk"
    else:
        band = "ride" if leg["travelMinutes"] <= SHORT_RIDE_MINUTES else "far"
    return {
        "band": band,
        "mode": leg["travelMode"],
        "minutes": leg["travelMinutes"],
        "distanceMeters": leg["distanceMeters"],
    }


def place_appeal(place: TourPlaceCandidate) -> int:
    """
    입력: 장소 후보.
    출력: 거리와 무관한 여행지로서의 점수.
    역할: 전국 체인과 주민 시설보다 대표 명소, 관광지, 전통시장, 지역 가게를 먼저 권한다.
    호출 예시: place_appeal(market) > place_appeal(chain_store)
    """
    # 변수 의미: 띄어쓰기와 대소문자를 무시하고 비교할 장소명이다.
    compact_title = place.title.lower().replace(" ", "")
    score = CONTENT_TYPE_BONUS.get(place.content_type_id, 0)
    if any(word in compact_title for word in LOCAL_MARKET_WORDS):
        score = 28
    if any(word in compact_title for word in CHAIN_WORDS):
        score -= 40
    if compact_title in SIGNATURE_PLACES:
        score += SIGNATURE_PLACES[compact_title]
    elif any(word in compact_title for word in RESIDENT_FACILITY_WORDS):
        score -= RESIDENT_FACILITY_PENALTY
    return score + (8 if place.image_url else 0)


def mix_by_distance(
    scored_places: list[tuple[int, TourPlaceCandidate]],
    latitude: float,
    longitude: float,
    limits: dict[str, int] | None = None,
) -> list[tuple[int, TourPlaceCandidate, dict[str, Any]]]:
    """
    입력: (거리를 뺀 기본 점수, 장소) 목록, 기준 좌표, 구간별 장소 수.
    출력: 구간마다 고른 (최종 점수, 장소, 이동 정보) 목록. 가까운 구간부터 점수순이다.
    역할: 바로 옆 가게가 목록을 다 채우지 않게 하고, 한 구간 안에서도 여러 테마가 보이게 한다.
    호출 예시: picks = mix_by_distance([(38, place)], 36.3275, 127.4273)
    """
    limits = limits or BAND_LIMITS
    # 변수 의미: 구간별 후보다.
    bands: dict[str, list[tuple[int, TourPlaceCandidate, dict[str, Any]]]] = {band: [] for band in limits}
    for base_score, place in scored_places:
        travel = travel_info(latitude, longitude, place)
        bands[travel["band"]].append((base_score + place_appeal(place), place, travel))

    picks: list[tuple[int, TourPlaceCandidate, dict[str, Any]]] = []
    for band, candidates in bands.items():
        if not candidates:
            continue
        # 변수 의미: 구간에서 가장 먼 곳의 이동 시간이다. 가까운 정도를 0~1로 바꾸는 기준이다.
        longest = max(travel["minutes"] for _score, _place, travel in candidates)
        ranked = sorted(
            (
                (max(0, score + round(PROXIMITY_BONUS[band] * (1 - travel["minutes"] / longest))), place, travel)
                for score, place, travel in candidates
            ),
            key=lambda pick: (-pick[0], pick[2]["minutes"], pick[1].content_id),
        )
        picks.extend(_pick_varied(ranked, limits[band]))
    return picks


def _pick_varied(
    ranked: list[tuple[int, TourPlaceCandidate, dict[str, Any]]], limit: int,
) -> list[tuple[int, TourPlaceCandidate, dict[str, Any]]]:
    """
    입력: 점수순 후보와 고를 수.
    출력: 점수순을 지키며 테마가 치우치지 않게 고른 후보.
    역할: 테마별 상한을 먼저 지키고, 자리가 남으면 다음 점수부터 채운다.
    호출 예시: _pick_varied(ranked, 14)
    """
    counts: dict[str, int] = {}
    chosen: list[int] = []
    for index, (_score, place, _travel) in enumerate(ranked):
        theme = place.place_kind or place.category_code
        if len(chosen) < limit and counts.get(theme, 0) < MAX_PER_THEME:
            counts[theme] = counts.get(theme, 0) + 1
            chosen.append(index)
    for index in range(len(ranked)):
        if len(chosen) >= limit:
            break
        if index not in chosen:
            chosen.append(index)
    return [ranked[index] for index in sorted(chosen)]
