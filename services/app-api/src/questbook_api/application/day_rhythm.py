# 끼니, 소화, 집중이 잘되는 오전, 나른한 오후처럼 하루의 몸 상태에 맞는 방문 순서인지 판정한다.
# 시각과 간격은 의학 기준이 아니라 일반적인 생활 리듬에서 정한 추정값이다.
from __future__ import annotations

from typing import Any

from questbook_api.domain.place_facts import is_open_during
from questbook_api.domain.place_kind import HOTSPRING_KEYWORDS
from questbook_api.domain.traveler import THEME_STYLES, Traveler


# 변수 의미: 밥집을 뜻하는 장소 종류와, 간식을 먹는 장소 종류다.
MEAL_PLACE_KIND = "food"
SNACK_PLACE_KINDS = frozenset({"cafe", "bread"})
# 변수 의미: 카테고리 코드만 아는 장소의 관광 스타일이다.
CATEGORY_STYLES = {
    "market": "market", "nature": "nature", "science": "science", "downtown": "history",
    "mobility": "bike", "nightview": "nightview",
}
# 변수 의미: 밥 먹고 바로 가볍게 걸으며 둘러보기 좋은 스타일이다.
STROLL_STYLES = frozenset({"nature", "history", "market", "culture"})
# 변수 의미: 머리를 쓰며 보는 스타일이다. 집중이 잘되는 오전에 반긴다.
LEARNING_STYLES = frozenset({"science", "history", "culture"})
# 변수 의미: 몸을 많이 쓰거나 탕에 들어가서 식후에 바로 하지 않는 스타일이다.
AFTER_MEAL_AVOID_STYLES = frozenset({"sport", "spa", "bike"})
# 변수 의미: 밥 먹은 뒤 소화하는 시간, 간식까지 비우는 시간, 간식 뒤 다음 끼니까지 비우는 시간(분)이다.
DIGEST_MINUTES = 60
SNACK_AFTER_MEAL_MINUTES = 90
MEAL_AFTER_SNACK_MINUTES = 60
# 변수 의미: 간식과 간식 사이를 비우는 시간(분)이다. 빵과 카페를 좋아하면 더 자주 들른다.
SNACK_GAP_MINUTES = 120
CAFE_LOVER_SNACK_GAP_MINUTES = 60
# 변수 의미: 간식이 당기는 오후, 점심 뒤 나른한 때, 몸이 가장 잘 풀린 때의 시각 범위다.
SNACK_HOURS = (14.5, 17)
DIP_HOURS = (13, 15)
ACTIVE_HOURS = (15.5, 19)
MORNING_END_HOUR = 12
# 변수 의미: 하루를 마무리하며 온천에 들르기 좋은 가장 이른 시각이다.
RELAX_START_HOUR = 16
# 변수 의미: 리듬에 맞을 때 더하거나 어긋날 때 빼는 점수다.
DIGEST_BONUS = 45
SNACK_BONUS = 60
MORNING_BONUS = 10
ACTIVE_BONUS = 20
RELAX_BONUS = 25
DIP_ACTIVITY_PENALTY = 20
# 변수 의미: 거동이 불편한 일행에게 몸을 쓰는 곳을 뒤로 미루는 점수다. 직접 고른 스타일이면 빼지 않는다.
HARD_ACTIVITY_PENALTY = 40
# 변수 의미: 이름에 있으면 오르막이나 계단이 많은 곳으로 보는 키워드다. 실제 편의 시설 자료가 아니라 이름 추정이다.
STEEP_KEYWORDS = (
    "산성", "전망대", "등산", "둘레길", "누리길", "봉수대", "암벽", "클라이밍", "계곡", "폭포", "휴양림",
    "계족산", "보문산", "대동하늘공원", "식장산", "빈계산", "구봉산", "장태산", "만인산", "도솔산", "우산봉", "갑하산",
)


def place_style(place: dict[str, Any], quest: dict[str, Any]) -> str:
    """
    입력: 장소와 퀘스트 공개 정보.
    출력: 관광 스타일(food, cafe, market, nature, science, history, culture, festival, sport, spa, bike, nightview).
    역할: 저장 카테고리가 같은 밥집과 시장, 온천과 스포츠를 조사에서 고른 스타일로 나눈다.
    호출 예시: place_style({"categoryCode": "market", "placeKind": "cafe"}, {}) == "cafe"
    """
    if place["categoryCode"] == "nightview":
        return "nightview"
    if place.get("placeKind") in SNACK_PLACE_KINDS:
        return "cafe"
    # 온천은 완료 보상에서 이동형으로 집계되기도 해서 이름을 먼저 본다.
    if place["categoryCode"] == "mobility" and any(
        keyword in (place.get("titleKo") or place.get("title") or "") for keyword in HOTSPRING_KEYWORDS
    ):
        return "spa"
    # 변수 의미: 완료 보상에서 이미 세분화해 둔 테마다.
    theme = quest.get("rewardCategory") or place.get("placeKind") or ""
    return THEME_STYLES.get(theme) or CATEGORY_STYLES.get(place["categoryCode"], "")


def place_slot(place: dict[str, Any]) -> str:
    """
    입력: 장소 공개 정보.
    출력: "meal", "snack" 또는 빈 문자열.
    역할: 먹으러 가는 곳을 화면과 계획에서 구분하게 한다.
    호출 예시: place_slot({"placeKind": "food"}) == "meal"
    """
    kind = place.get("placeKind")
    return "meal" if kind == MEAL_PLACE_KIND else "snack" if kind in SNACK_PLACE_KINDS else ""


def is_steep(place: dict[str, Any]) -> bool:
    """
    입력: 장소 공개 정보.
    출력: 오르막이나 계단이 많아 보이는 곳인지 여부.
    역할: 거동이 불편한 일행의 코스에서 뺄 곳을 이름으로 추정한다.
    호출 예시: is_steep({"title": "계족산성"}) is True
    """
    # 변수 의미: 다른 언어로 바뀌기 전의 국문 이름이다.
    title = place.get("titleKo") or place.get("title") or ""
    return any(keyword in title for keyword in STEEP_KEYWORDS)


def minutes_since(stops: list[dict[str, Any]], slot: str, arrival_minutes: int) -> int | None:
    """
    입력: 앞서 들른 곳, 먹는 종류(meal, snack), 새로 도착하는 시점(분).
    출력: 마지막으로 그 종류를 마친 뒤 지난 시간(분). 없으면 None.
    역할: 소화할 시간과 간식 간격을 잰다.
    호출 예시: minutes_since(stops, "meal", 180)
    """
    last = next((stop for stop in reversed(stops) if stop["slot"] == slot), None)
    return None if last is None else arrival_minutes - last["arrivalMinutes"] - last["stayMinutes"]


def rest_before(stops: list[dict[str, Any]], slot: str, traveler: Traveler) -> int:
    """
    입력: 앞서 들른 곳, 다음 장소의 먹는 종류, 여행자 조건.
    출력: 다음 장소로 떠나기 전에 쉬는 시간(분). 필요 없으면 0.
    역할: 앉아서 먹은 때부터 걷고 구경한 시간을 더해, 쉬는 간격을 넘기면 쉬게 한다.
    호출 예시: rest_before(stops, "", Traveler(needs=("knee",)))
    """
    if slot:
        return 0
    # 변수 의미: 마지막으로 앉아 쉰 뒤 돌아다닌 시간(분)이다.
    active_minutes = 0
    for stop in stops:
        if stop["slot"] or stop["style"] == "spa":
            active_minutes = 0
            continue
        if stop["restBeforeMinutes"]:
            active_minutes = 0
        active_minutes += stop["stayMinutes"] + (stop["travelMinutes"] if stop["travelMode"] in {"walk", "bike"} else 0)
    return traveler.rest_minutes if active_minutes >= traveler.rest_interval_minutes else 0


def rhythm_fit(
    stop: dict[str, Any], stops: list[dict[str, Any]], arrival_hour: float, traveler: Traveler,
) -> tuple[int, str] | None:
    """
    입력: 새로 들를 곳(slot, style, arrivalMinutes 포함), 앞서 들른 곳, 도착 시각(11시 30분은 11.5), 여행자 조건.
    출력: (더할 점수, 이 시간에 권하는 이유). 몸에 무리가 되는 순서이거나 문을 닫는 시간이면 None.
    역할: 식사, 소화, 관광, 간식 순서를 지키고 시간대에 어울리는 활동을 반긴다.
          이유는 meal, snack, digest, morning, calm, active, relax, night 또는 빈 문자열이다.
    호출 예시: rhythm_fit(stop, stops, 14.75, Traveler())
    """
    slot, style = stop["slot"], stop["style"]
    if not is_open_during(stop["place"].get("titleKo") or "", arrival_hour, arrival_hour + stop["stayMinutes"] / 60):
        return None
    since_meal = minutes_since(stops, "meal", stop["arrivalMinutes"])
    since_snack = minutes_since(stops, "snack", stop["arrivalMinutes"])
    if slot == "meal":
        return None if since_snack is not None and since_snack < MEAL_AFTER_SNACK_MINUTES else (0, "meal")
    if slot == "snack":
        gap = CAFE_LOVER_SNACK_GAP_MINUTES if "cafe" in traveler.styles else SNACK_GAP_MINUTES
        if (since_meal is not None and since_meal < SNACK_AFTER_MEAL_MINUTES) or (
            since_snack is not None and since_snack < gap
        ):
            return None
        return (SNACK_BONUS if SNACK_HOURS[0] <= arrival_hour < SNACK_HOURS[1] else 0), "snack"
    if since_meal is not None and since_meal < DIGEST_MINUTES:
        if style in AFTER_MEAL_AVOID_STYLES or is_steep(stop["place"]):
            return None
        if style in STROLL_STYLES:
            return DIGEST_BONUS, "digest"
    if style == "nightview":
        return 0, "night"
    if style in LEARNING_STYLES and arrival_hour < MORNING_END_HOUR:
        return MORNING_BONUS, "morning"
    if style in {"sport", "bike"}:
        if traveler.needs_flat_route and style not in traveler.styles:
            return -HARD_ACTIVITY_PENALTY, ""
        if ACTIVE_HOURS[0] <= arrival_hour < ACTIVE_HOURS[1]:
            return ACTIVE_BONUS, "active"
        if DIP_HOURS[0] <= arrival_hour < DIP_HOURS[1]:
            return -DIP_ACTIVITY_PENALTY, ""
    if style == "spa" and arrival_hour >= RELAX_START_HOUR:
        return RELAX_BONUS, "relax"
    if DIP_HOURS[0] <= arrival_hour < DIP_HOURS[1] and stop["place"]["environment"] == "indoor":
        return MORNING_BONUS, "calm"
    return 0, ""
