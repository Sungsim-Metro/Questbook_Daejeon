# 남은 시간 안에 이어서 돌 수 있는 퀘스트 코스를 계산한다. 외부 호출과 저장이 없는 순수 계산이다.
from __future__ import annotations

from collections.abc import Collection
from typing import Any

from questbook_api.application.weather_fit import weather_fit
from questbook_api.integrations.tourapi.client import haversine_meters


# 변수 의미: (남은 시간(분), 코스에 넣는 최대 장소 수) 목록이다. 앞에서부터 처음 맞는 줄을 쓴다.
MAX_STOPS_BY_BUDGET = ((360, 7), (240, 4), (0, 3))
# 변수 의미: 취향 조사에서 고르는 여행 속도다. 속도마다 최대 장소 수를 줄이거나 늘린다.
DEFAULT_PACE = "보통"
PACE_MAX_STOPS = {
    "여유롭게": ((360, 4), (240, 3), (0, 2)),
    DEFAULT_PACE: MAX_STOPS_BY_BUDGET,
    "알차게": ((360, 9), (240, 6), (0, 4)),
}
# 변수 의미: 고른 취향에 맞는 곳에 더하는 점수다. 추천 점수의 취향 가산점만으로는 대표 명소에 밀려서 더 준다.
PREFERRED_CATEGORY_BONUS = 25
# 변수 의미: (남은 시간(분), 취향에 맞는 곳을 되도록 넣는 수) 목록이다. 과학관처럼 오래 머무는 곳이
# 짧게 들르는 곳 여러 개에 밀려 코스에서 빠지지 않게 한다.
PREFERRED_STOPS_BY_BUDGET = ((360, 3), (240, 2), (0, 1))
# 변수 의미: 하루 나들이로 보는 남은 시간(분)이다.
DAY_COURSE_MINUTES = 360
# 변수 의미: 궂은 날에 야외를 아예 빼려면 있어야 하는 실내 후보 수다.
MIN_SHELTERED_CANDIDATES = 3
# 변수 의미: 한 곳을 더할 때마다 남겨 두는 코스 후보 수다. 모든 순열을 보지 않아도 충분히 좋은 코스가 남는다.
BEAM_WIDTH = 60
# 변수 의미: 처음 들르는 종류에 더하고, 같은 종류를 또 들를 때마다 빼는 점수다.
NEW_KIND_BONUS = 15
REPEATED_KIND_PENALTY = 12
# 변수 의미: 밥집을 뜻하는 장소 종류, 점심과 저녁으로 보는 도착 시각의 범위, 끼니를 챙길 때 더하는 점수, 밥집 후보 수다.
MEAL_PLACE_KIND = "food"
MEAL_HOURS = ((11, 14), (17, 20))
MEAL_BONUS = 70
MAX_MEAL_CANDIDATES = 6
# 변수 의미: 밥을 먹으러 옮겨 갈 수 있는 최대 이동 시간(분)이다.
MAX_MEAL_TRAVEL_MINUTES = 25
# 변수 의미: 이동 1분을 점수 1점으로 치는 남은 시간(분)이다. 시간이 넉넉할수록 멀리 가는 부담을 줄인다.
FULL_TRAVEL_COST_MINUTES = 180
# 변수 의미: 직선거리를 실제 길 거리로 바꾸는 보정 배수다.
STREET_DETOUR_FACTOR = 1.3
# 변수 의미: 보통 걸음으로 1분에 걷는 거리(m)다. 시속 약 4km다.
WALK_METERS_PER_MINUTE = 67
# 변수 의미: 이 길 거리(m)를 넘으면 걷지 않고 버스나 택시를 탄다고 본다.
WALK_LIMIT_METERS = 1500
# 변수 의미: 시내 차량의 1분 이동 거리(m)와, 타고 내리며 기다리는 시간(분)이다.
RIDE_METERS_PER_MINUTE = 330
RIDE_WAIT_MINUTES = 8
# 변수 의미: 야경 퀘스트가 의미 있는 가장 이른 도착 시각(한국 시각의 시)이다.
NIGHTVIEW_START_HOUR = 17


def travel_leg(from_latitude: float, from_longitude: float, to_latitude: float, to_longitude: float) -> dict[str, Any]:
    """
    입력: 출발 좌표와 도착 좌표.
    출력: 길 거리(m), 이동 시간(분), 이동 방법("walk" 또는 "ride").
    역할: 길찾기 API 없이 직선거리로 이동 시간을 어림한다.
    호출 예시: leg = travel_leg(36.3275, 127.4273, 36.3284, 127.4277)
    """
    # 변수 의미: 골목을 돌아가는 만큼 늘려 잡은 길 거리다.
    distance_meters = haversine_meters(from_latitude, from_longitude, to_latitude, to_longitude) * STREET_DETOUR_FACTOR
    if distance_meters <= WALK_LIMIT_METERS:
        return {
            "distanceMeters": round(distance_meters),
            "travelMinutes": max(1, round(distance_meters / WALK_METERS_PER_MINUTE)),
            "travelMode": "walk",
        }
    return {
        "distanceMeters": round(distance_meters),
        "travelMinutes": RIDE_WAIT_MINUTES + round(distance_meters / RIDE_METERS_PER_MINUTE),
        "travelMode": "ride",
    }


def plan_course(
    candidates: list[dict[str, Any]],
    latitude: float,
    longitude: float,
    budget_minutes: int,
    *,
    situation: str = "unknown",
    start_hour: int = 12,
    preferred_categories: Collection[str] = (),
    pace: str = DEFAULT_PACE,
) -> dict[str, Any]:
    """
    입력: 추천 항목(score, place, quest) 목록, 출발 좌표, 남은 시간(분), 날씨 상황, 출발 시, 취향 카테고리, 여행 속도.
    출력: 방문 순서대로 정렬한 stops와 총 이동·체류 시간. 넣을 곳이 없으면 stops가 빈 목록이다.
    역할: 시간 안에 드는 순서 중 추천 점수·취향·날씨 적합·종류 다양성이 높고 이동이 짧으며 끼니를 챙기는 것을 고른다.
          여행 속도에 따라 들르는 곳의 수를 정한다.
    호출 예시: course = plan_course(items, 36.3275, 127.4273, 180, situation="rain")
    """
    # 변수 의미: 장소별 최고 점수 항목이다. 같은 장소에 두 번 들르지 않게 한다.
    best_by_place: dict[str, dict[str, Any]] = {}
    for item in sorted(candidates, key=lambda candidate: candidate["score"], reverse=True):
        best_by_place.setdefault(item["place"]["contentId"], item)
    # 변수 의미: 날씨와 취향 가산점을 더한 (점수, 항목) 목록이다.
    scored = [
        (
            item["score"] + weather_fit(situation, item["place"]["environment"])["bonus"]
            + (PREFERRED_CATEGORY_BONUS if item["place"]["categoryCode"] in preferred_categories else 0),
            item,
        )
        for item in best_by_place.values()
    ]
    scored.sort(key=lambda pair: pair[0], reverse=True)
    # 변수 의미: 비·눈·폭염·한파를 피할 수 있는 곳이다. 충분하면 한 곳을 더 채우려고 야외를 넣지 않는다.
    sheltered = [pair for pair in scored if weather_fit(situation, pair[1]["place"]["environment"])["bonus"] >= 0]
    if len(sheltered) >= MIN_SHELTERED_CANDIDATES:
        scored = sheltered
    scored = _pick_candidates(scored, budget_minutes)
    # 변수 의미: 이동 1분이 깎는 점수다. 시간이 넉넉할수록 멀리 가는 부담을 줄인다.
    travel_cost = min(1.0, FULL_TRAVEL_COST_MINUTES / budget_minutes) ** 2
    max_stops = next(stops for minutes, stops in PACE_MAX_STOPS.get(pace, MAX_STOPS_BY_BUDGET) if budget_minutes >= minutes)

    # 변수 의미: 코스에 되도록 넣을 취향 장소 수다. 취향을 고르지 않았으면 0이라 순위를 바꾸지 않는다.
    preferred_target = next(
        stops for minutes, stops in PREFERRED_STOPS_BY_BUDGET if budget_minutes >= minutes
    ) if preferred_categories else 0

    def count_preferred(stops: list[dict[str, Any]]) -> int:
        return min(preferred_target, sum(stop["place"]["categoryCode"] in preferred_categories for stop in stops))

    # 변수 의미: 지금까지 만든 (가치, 방문 목록) 가운데 좋은 것들이다. 한 곳씩 이어 붙이며 넓힌다.
    beam: list[tuple[float, list[dict[str, Any]]]] = [(0.0, [])]
    best_stops: list[dict[str, Any]] = []
    for _step in range(max_stops):
        extended = []
        for value, stops in beam:
            for score, item in scored:
                stop = _next_stop(stops, item, latitude, longitude, budget_minutes, start_hour)
                if stop is not None:
                    extended.append((value + _stop_value(score, stop, stops, travel_cost), [*stops, stop]))
        if not extended:
            break
        extended.sort(key=lambda candidate: candidate[0], reverse=True)
        beam = extended[:BEAM_WIDTH]
        # 한 곳이라도 더 도는 코스를 고르되, 취향에 맞는 곳을 줄여 가며 늘리지는 않는다.
        # 반나절 넘게 다니면 끼니도 줄이지 않는다.
        counts_meals = budget_minutes > FULL_TRAVEL_COST_MINUTES
        longest_stops = max(
            (stops for _value, stops in beam),
            key=lambda stops: (_count_meals(stops) if counts_meals else 0, count_preferred(stops)),
        )
        if count_preferred(longest_stops) >= count_preferred(best_stops) and (
            not counts_meals or _count_meals(longest_stops) >= _count_meals(best_stops)
        ):
            best_stops = longest_stops

    travel_minutes = sum(stop["travelMinutes"] for stop in best_stops)
    stay_minutes = sum(stop["stayMinutes"] for stop in best_stops)
    return {
        "budgetMinutes": budget_minutes,
        "totalMinutes": travel_minutes + stay_minutes,
        "travelMinutes": travel_minutes,
        "stayMinutes": stay_minutes,
        "rewardXp": sum(int(stop["quest"]["rewardXp"]) for stop in best_stops),
        "stops": [
            {
                **stop,
                "weatherFit": weather_fit(situation, stop["place"]["environment"]),
                "matchesPreference": stop["place"]["categoryCode"] in preferred_categories,
            }
            for stop in best_stops
        ],
    }


def _pick_candidates(
    scored: list[tuple[int, dict[str, Any]]], budget_minutes: int,
) -> list[tuple[int, dict[str, Any]]]:
    """
    입력: 점수순 (점수, 항목) 목록과 남은 시간(분).
    출력: 순서를 따져 볼 후보. 밥집은 따로 세어 함께 남긴다.
    역할: 시간이 짧으면 가까운 곳을, 넉넉하면 멀리 있는 곳까지 고르게 후보로 남긴다.
    호출 예시: _pick_candidates(scored, 480)
    """
    if budget_minutes >= DAY_COURSE_MINUTES:
        quota = {"walk": 8, "ride": 6, "far": 5}
    elif budget_minutes > FULL_TRAVEL_COST_MINUTES:
        quota = {"walk": 7, "ride": 5, "far": 2}
    else:
        quota = {"walk": 9, "ride": 3, "far": 0}
    # 변수 의미: 더 담을 수 있는 밥집과 볼거리의 수다.
    meals_left, sights_left = MAX_MEAL_CANDIDATES, sum(quota.values())
    picked = []
    for score, item in scored:
        band = (item.get("travel") or {}).get("band")
        if item["place"].get("placeKind") == MEAL_PLACE_KIND:
            if meals_left > 0 and band != "far":
                meals_left -= 1
                picked.append((score, item))
            continue
        # 이동 정보가 없는 주변 추천은 구간을 나누지 않고 점수순으로 담는다.
        if sights_left <= 0 or band is not None and quota.get(band, 0) <= 0:
            continue
        if band is not None:
            quota[band] -= 1
        sights_left -= 1
        picked.append((score, item))
    return picked


def _stop_value(score: int, stop: dict[str, Any], stops: list[dict[str, Any]], travel_cost: float) -> float:
    """
    입력: 추천 점수, 새로 들를 곳, 앞서 들른 곳, 이동 1분이 깎는 점수.
    출력: 이곳을 더할 때 늘어나는 코스의 가치.
    역할: 새로운 종류의 장소와 끼니를 반기고, 같은 종류가 이어지거나 오래 이동하면 깎는다.
    호출 예시: _stop_value(70, stop, [], 1.0)
    """
    visited = [_stop_kind(previous) for previous in stops]
    kind = _stop_kind(stop)
    variety = NEW_KIND_BONUS if kind not in visited else -REPEATED_KIND_PENALTY * visited.count(kind)
    return score + variety + (MEAL_BONUS if kind == MEAL_PLACE_KIND else 0) - travel_cost * stop["travelMinutes"]


def _count_meals(stops: list[dict[str, Any]]) -> int:
    """
    입력: 방문 목록.
    출력: 밥집의 수.
    역할: 끼니를 더 챙기는 코스를 고를 때 비교 값으로 쓴다.
    호출 예시: _count_meals(stops) == 1
    """
    return sum(_stop_kind(stop) == MEAL_PLACE_KIND for stop in stops)


def _stop_kind(stop: dict[str, Any]) -> str:
    """
    입력: 들를 곳.
    출력: 장소의 세부 종류. 없으면 카테고리 코드.
    역할: 시장과 밥집처럼 카테고리가 같은 곳도 다른 종류로 센다.
    호출 예시: _stop_kind(stop) == "food"
    """
    return stop["place"].get("placeKind") or stop["place"]["categoryCode"]


def _next_stop(
    stops: list[dict[str, Any]],
    item: dict[str, Any],
    latitude: float,
    longitude: float,
    budget_minutes: int,
    start_hour: int,
) -> dict[str, Any] | None:
    """
    입력: 앞서 들른 곳, 다음 후보, 출발 좌표, 남은 시간(분), 출발 시.
    출력: 도착 시점과 이동 정보를 채운 방문 항목. 지금 갈 수 없으면 None.
    역할: 이미 들른 곳, 시간 초과, 낮의 야경, 끼니때가 아닌 밥집을 뺀다.
    호출 예시: stop = _next_stop([], item, 36.3275, 127.4273, 180, 14)
    """
    place, quest = item["place"], item["quest"]
    if any(stop["place"]["contentId"] == place["contentId"] for stop in stops):
        return None
    previous = stops[-1] if stops else None
    leg = travel_leg(
        previous["place"]["latitude"] if previous else latitude,
        previous["place"]["longitude"] if previous else longitude,
        place["latitude"], place["longitude"],
    )
    # 변수 의미: 출발한 뒤 이 장소에 도착하기까지의 시간(분)이다.
    arrival_minutes = (previous["arrivalMinutes"] + previous["stayMinutes"] if previous else 0) + leg["travelMinutes"]
    stay_minutes = int(quest["estimatedMinutes"])
    if arrival_minutes + stay_minutes > budget_minutes:
        return None
    # 변수 의미: 도착하는 시각이다. 11시 30분은 11.5로 나타낸다.
    arrival_hour = start_hour + arrival_minutes / 60
    if place["categoryCode"] == "nightview" and arrival_hour < NIGHTVIEW_START_HOUR:
        return None
    if place.get("placeKind") == MEAL_PLACE_KIND:
        window = next((hours for hours in MEAL_HOURS if hours[0] <= arrival_hour < hours[1]), None)
        # 끼니마다 가까운 한 곳만 넣는다.
        if window is None or leg["travelMinutes"] > MAX_MEAL_TRAVEL_MINUTES or any(
            _stop_kind(stop) == MEAL_PLACE_KIND and window[0] <= start_hour + stop["arrivalMinutes"] / 60 < window[1]
            for stop in stops
        ):
            return None
    return {**leg, "arrivalMinutes": arrival_minutes, "stayMinutes": stay_minutes, "place": place, "quest": quest}
