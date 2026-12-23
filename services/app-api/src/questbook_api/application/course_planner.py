# 남은 시간 안에 이어서 돌 수 있는 퀘스트 코스를 계산한다. 외부 호출과 저장이 없는 순수 계산이다.
from __future__ import annotations

import math
from collections.abc import Callable, Collection, Mapping
from dataclasses import dataclass, field, replace
from itertools import combinations
from typing import Any

from questbook_api.application.day_rhythm import (
    MEAL_PLACE_KIND, SNACK_PLACE_KINDS, is_steep, place_slot, place_style, rest_before, rhythm_fit,
)
from questbook_api.application.weather_fit import INDOOR_FIRST_SITUATIONS, weather_fit
from questbook_api.domain.traveler import Traveler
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
# 변수 의미: 고른 테마에 속한 장소에 더하는 점수다. 테마를 직접 골랐으므로 취향보다 크게 준다.
THEME_PLACE_BONUS = 60
# 변수 의미: 고른 관광 스타일을 코스에서 처음 만날 때 더하는 점수다. 여러 개를 고르면 고루 들르게 한다.
NEW_STYLE_BONUS = 20
# 변수 의미: 끼니를 챙길 때 더하는 점수와, 따로 남겨 두는 밥집과 간식 후보 수다.
MEAL_BONUS = 70
MAX_MEAL_CANDIDATES = 6
MAX_SNACK_CANDIDATES = 4
# 변수 의미: 밥을 먹으러 옮겨 갈 수 있는 최대 이동 시간(분)이다.
MAX_MEAL_TRAVEL_MINUTES = 25
# 변수 의미: 이동 1분을 점수 1점으로 치는 남은 시간(분)이다. 시간이 넉넉할수록 멀리 가는 부담을 줄인다.
FULL_TRAVEL_COST_MINUTES = 180
# 변수 의미: 하루 코스에서도 이동 1분에 깎는 최소 점수다. 원도심과 둔산을 여러 번 오가는 코스를 막는다.
MIN_TRAVEL_COST = 0.5
# 변수 의미: 직선거리를 실제 길 거리로 바꾸는 보정 배수다.
STREET_DETOUR_FACTOR = 1.3
# 변수 의미: 걷지 않는 이동 방법마다의 1분 이동 거리(m)와, 타고 내리며 기다리거나 세워 두는 시간(분)이다.
# ride는 버스나 택시를 뜻한다. 걷는 속도와 거리는 domain/traveler.py가 정한다.
VEHICLES = {"ride": (330, 8), "taxi": (400, 5), "car": (400, 6), "bike": (200, 4)}
# 변수 의미: 자전거로 한 번에 가는 최대 길 거리(m)다. 더 멀면 버스나 택시를 탄다고 본다.
BIKE_LIMIT_METERS = 5000
# 변수 의미: 야경 퀘스트가 의미 있는 가장 이른 도착 시각(한국 시각의 시)이다.
NIGHTVIEW_START_HOUR = 17


def travel_leg(
    from_latitude: float, from_longitude: float, to_latitude: float, to_longitude: float,
    traveler: Traveler = Traveler(),
) -> dict[str, Any]:
    """
    입력: 출발 좌표와 도착 좌표, 여행자 조건.
    출력: 길 거리(m), 이동 시간(분), 이동 방법("walk", "ride", "taxi", "car", "bike").
    역할: 길찾기 API 없이 직선거리로 이동 시간을 어림한다. 걷기 어려운 일행은 짧은 거리도 차를 탄다고 본다.
    호출 예시: leg = travel_leg(36.3275, 127.4273, 36.3284, 127.4277)
    """
    # 변수 의미: 골목을 돌아가는 만큼 늘려 잡은 길 거리다.
    distance_meters = haversine_meters(from_latitude, from_longitude, to_latitude, to_longitude) * STREET_DETOUR_FACTOR
    if distance_meters <= traveler.walk_limit_meters:
        return {
            "distanceMeters": round(distance_meters),
            "travelMinutes": max(1, round(distance_meters / traveler.walk_meters_per_minute)),
            "travelMode": "walk",
        }
    mode = "ride" if traveler.vehicle == "bike" and distance_meters > BIKE_LIMIT_METERS else traveler.vehicle
    meters_per_minute, wait_minutes = VEHICLES[mode]
    return {
        "distanceMeters": round(distance_meters),
        "travelMinutes": wait_minutes + round(distance_meters / meters_per_minute),
        "travelMode": mode,
    }


@dataclass(frozen=True)
class CourseConditions:
    """
    입력: 출발 좌표, 남은 시간(분), 출발 시, 여행자 조건, 하루 전체와 시간별 날씨 상황, 이동 제한을 지킬지 여부.
    출력: 코스를 계산하는 동안 바뀌지 않는 조건.
    역할: 순서를 하나씩 따져 보는 함수들이 같은 조건을 함께 쓰게 한다.
    호출 예시: CourseConditions(36.3275, 127.4273, 180, 14, Traveler())
    """

    latitude: float
    longitude: float
    budget_minutes: int
    start_hour: int
    traveler: Traveler
    situation: str = "unknown"
    hourly: Mapping[int, str] = field(default_factory=dict)
    keeps_travel_limit: bool = True
    # 변수 의미: 날씨를 피할 수 있는 곳이 충분해 궂은 시간에 야외를 넣지 않는지 여부다.
    avoids_exposed: bool = False

    def situation_at(self, hour: float) -> str:
        """
        입력: 도착 시각. 자정을 넘기면 24 이상이다.
        출력: 그 시각의 날씨 상황.
        역할: 시간별 예보가 없으면 하루 전체의 상황을 쓴다.
        호출 예시: conditions.situation_at(15.5)
        """
        return self.hourly.get(int(hour), self.situation)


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
    traveler: Traveler = Traveler(),
    hourly: Mapping[int, str] | None = None,
    themed_place_ids: Collection[str] = (),
) -> dict[str, Any]:
    """
    입력: 추천 항목(score, place, quest) 목록, 출발 좌표, 남은 시간(분), 날씨 상황, 출발 시, 취향 카테고리, 여행 속도,
          여행자 조건, 시간별 날씨 상황, 고른 테마에 속한 장소 ID(테마를 고르지 않았으면 비운다).
    출력: 방문 순서대로 정렬한 stops와 총 이동·체류·휴식 시간. 넣을 곳이 없으면 stops가 빈 목록이다.
    역할: 시간 안에 드는 순서 중 추천 점수·취향·날씨 적합·종류 다양성·생활 리듬이 좋고 이동이 짧은 것을 고른다.
          거동이 불편한 일행이 있으면 들르는 곳도 한두 곳 줄인다.
          고른 이동 방법과 이동 시간으로 갈 곳이 없으면 제한을 풀어 다시 찾고 isTravelRelaxed로 알린다.
    호출 예시: course = plan_course(items, 36.3275, 127.4273, 180, situation="rain")
    """
    conditions = CourseConditions(
        latitude, longitude, budget_minutes, start_hour, traveler, situation, hourly or {},
    )
    # 변수 의미: 장소별 최고 점수 항목이다. 같은 장소에 두 번 들르지 않게 한다.
    best_by_place: dict[str, dict[str, Any]] = {}
    for item in sorted(candidates, key=lambda candidate: candidate["score"], reverse=True):
        if not (traveler.needs_flat_route and is_steep(item["place"])):
            best_by_place.setdefault(item["place"]["contentId"], item)

    def is_preferred(item: dict[str, Any]) -> bool:
        # 자세한 스타일을 골랐으면 스타일로, 예전처럼 관심사만 있으면 카테고리로 비교한다.
        if traveler.styles:
            return place_style(item["place"], item["quest"]) in traveler.styles
        return item["place"]["categoryCode"] in preferred_categories

    def is_themed(item: dict[str, Any]) -> bool:
        return item["place"]["contentId"] in themed_place_ids

    # 변수 의미: 코스를 도는 시간대의 날씨 상황이다. 후보를 고를 때는 이 시간대의 평균으로 본다.
    situations = [conditions.situation_at(start_hour + offset) for offset in range(math.ceil(budget_minutes / 60))]

    def average_weather_bonus(item: dict[str, Any]) -> float:
        environment = item["place"]["environment"]
        return sum(weather_fit(each, environment)["bonus"] for each in situations) / len(situations)

    # 변수 의미: 취향 가산점을 더한 (점수, 항목) 목록이다. 날씨 점수는 도착 시각이 정해질 때 더한다.
    scored = [
        (
            item["score"] + (PREFERRED_CATEGORY_BONUS if is_preferred(item) else 0)
            + (THEME_PLACE_BONUS if is_themed(item) else 0),
            item,
        )
        for item in best_by_place.values()
    ]
    scored.sort(key=lambda pair: pair[0] + average_weather_bonus(pair[1]), reverse=True)
    # 변수 의미: 궂은 날씨에도 갈 수 있는 곳이다. 충분하면 한 곳을 더 채우려고 야외를 넣지 않는다.
    sheltered = [pair for pair in scored if pair[1]["place"]["environment"] != "outdoor"]
    conditions = replace(conditions, avoids_exposed=len(sheltered) >= MIN_SHELTERED_CANDIDATES)
    if conditions.avoids_exposed and all(each in INDOOR_FIRST_SITUATIONS for each in situations):
        scored = sheltered
    scored = _pick_candidates(scored, budget_minutes)
    max_stops = next(stops for minutes, stops in PACE_MAX_STOPS.get(pace, MAX_STOPS_BY_BUDGET) if budget_minutes >= minutes)
    if traveler.is_careful:
        max_stops = max(2, max_stops - (2 if budget_minutes >= DAY_COURSE_MINUTES else 1))
    # 변수 의미: 코스에 되도록 넣을 취향 장소 수다. 취향을 고르지 않았으면 0이라 순위를 바꾸지 않는다.
    preferred_target = next(
        stops for minutes, stops in PREFERRED_STOPS_BY_BUDGET if budget_minutes >= minutes
    ) if preferred_categories or traveler.styles or themed_place_ids else 0
    # 변수 의미: 되도록 넣을 장소인지 보는 함수다. 테마를 골랐으면 테마 장소를, 아니면 취향에 맞는 곳을 센다.
    is_wanted = is_themed if themed_place_ids else is_preferred

    stops = _search_course(scored, conditions, max_stops, preferred_target, is_wanted)
    is_relaxed = False
    if not stops and (traveler.max_travel_minutes or traveler.walks_only):
        stops = _search_course(
            scored, replace(conditions, keeps_travel_limit=False), max_stops, preferred_target, is_wanted,
        )
        is_relaxed = bool(stops)

    travel_minutes = sum(stop["travelMinutes"] for stop in stops)
    stay_minutes = sum(stop["stayMinutes"] for stop in stops)
    rest_minutes = sum(stop["restBeforeMinutes"] for stop in stops)
    return {
        "budgetMinutes": budget_minutes,
        "totalMinutes": travel_minutes + stay_minutes + rest_minutes,
        "travelMinutes": travel_minutes,
        "stayMinutes": stay_minutes,
        "restMinutes": rest_minutes,
        "walkMeters": sum(stop["distanceMeters"] for stop in stops if stop["travelMode"] == "walk"),
        "isTravelRelaxed": is_relaxed,
        "rewardXp": sum(int(stop["quest"]["rewardXp"]) for stop in stops),
        "stops": [{**stop, "matchesPreference": is_preferred(stop), "matchesTheme": is_themed(stop)} for stop in stops],
    }


def _search_course(
    scored: list[tuple[int, dict[str, Any]]],
    conditions: CourseConditions,
    max_stops: int,
    preferred_target: int,
    is_preferred: Callable[[dict[str, Any]], bool],
) -> list[dict[str, Any]]:
    """
    입력: (점수, 항목) 후보, 코스 조건, 최대 장소 수, 되도록 넣을 취향 장소 수, 취향에 맞는지 보는 함수.
    출력: 방문 순서대로 놓은 장소 목록. 갈 수 있는 곳이 없으면 빈 목록.
    역할: 한 곳씩 이어 붙이며 좋은 순서만 남겨, 모든 순열을 보지 않고 코스를 찾는다.
    호출 예시: _search_course(scored, conditions, 4, 2, is_preferred)
    """
    # 변수 의미: 이동 1분이 깎는 점수다. 시간이 넉넉할수록 멀리 가는 부담을 줄인다.
    travel_cost = max(MIN_TRAVEL_COST, min(1.0, FULL_TRAVEL_COST_MINUTES / conditions.budget_minutes) ** 2)
    # 변수 의미: 반나절 넘게 다니면 끼니를 줄이지 않는다.
    counts_meals = conditions.budget_minutes > FULL_TRAVEL_COST_MINUTES
    # 변수 의미: 취향 수를 셀 때 끼니를 빼는지 여부다. 먹기만 고르지 않았으면 다른 취향도 챙긴다.
    skips_meals = any(style != "food" for style in conditions.traveler.styles)

    def count_preferred(stops: list[dict[str, Any]]) -> int:
        return min(preferred_target, sum(
            is_preferred(stop) and not (skips_meals and stop["slot"] == "meal") for stop in stops
        ))

    # 변수 의미: 지금까지 만든 (가치, 방문 목록) 가운데 좋은 것들이다. 한 곳씩 이어 붙이며 넓힌다.
    beam: list[tuple[float, list[dict[str, Any]]]] = [(0.0, [])]
    best_stops: list[dict[str, Any]] = []
    for _step in range(max_stops):
        extended = []
        for value, stops in beam:
            for score, item in scored:
                candidate = _next_stop(stops, item, conditions)
                if candidate is not None:
                    bonus, stop = candidate
                    if stop["style"] in conditions.traveler.styles and all(
                        previous["style"] != stop["style"] for previous in stops
                    ):
                        bonus += NEW_STYLE_BONUS
                    extended.append((value + bonus + _stop_value(score, stop, stops, travel_cost), [*stops, stop]))
        if not extended:
            break
        extended.sort(key=lambda candidate: candidate[0], reverse=True)
        beam = extended[:BEAM_WIDTH]
        # 한 곳이라도 더 도는 코스를 고르되, 취향에 맞는 곳이나 끼니를 줄여 가며 늘리지는 않는다.
        longest_stops = max(
            (stops for _value, stops in beam),
            key=lambda stops: (_count_meals(stops) if counts_meals else 0, count_preferred(stops)),
        )
        if count_preferred(longest_stops) >= count_preferred(best_stops) and (
            not counts_meals or _count_meals(longest_stops) >= _count_meals(best_stops)
        ):
            best_stops = longest_stops
    return _untangle(best_stops, conditions)


def _untangle(stops: list[dict[str, Any]], conditions: CourseConditions) -> list[dict[str, Any]]:
    """
    입력: 고른 장소의 방문 목록, 코스 조건.
    출력: 같은 장소를 이동이 더 짧은 순서로 놓은 목록. 더 나은 순서가 없으면 그대로다.
    역할: 한 곳씩 이어 붙인 순서는 앞에서 지나친 곳으로 되돌아올 수 있어, 한 곳을 옮기거나 두 곳을 바꿔 보며 푼다.
          끼니때, 쉬는 간격, 날씨, 야경 시간은 처음 고를 때와 같은 함수로 다시 확인한다.
    호출 예시: stops = _untangle(stops, conditions)
    """
    def arrange(items: list[dict[str, Any]]) -> tuple[float, list[dict[str, Any]]] | None:
        # 변수 의미: 이 순서로 돌 때의 가치(생활 리듬과 날씨 점수에서 이동 시간을 뺀 값)와 방문 목록이다.
        value, arranged = 0.0, []
        for item in items:
            candidate = _next_stop(arranged, item, conditions)
            if candidate is None:
                return None
            value += candidate[0] - candidate[1]["travelMinutes"]
            arranged.append(candidate[1])
        return value, arranged

    best = arrange(stops)
    while best is not None:
        _, current = best
        # 변수 의미: 한 곳을 다른 자리로 옮기거나 두 곳의 자리를 바꾼 순서들이다.
        orders = [
            [*rest[:target], current[source], *rest[target:]]
            for source in range(len(current)) for rest in [current[:source] + current[source + 1:]]
            for target in range(len(current)) if target != source
        ]
        for left, right in combinations(range(len(current)), 2):
            swapped = list(current)
            swapped[left], swapped[right] = swapped[right], swapped[left]
            orders.append(swapped)
        improved = max(filter(None, map(arrange, orders)), key=lambda pair: pair[0], default=None)
        if improved is None or improved[0] <= best[0]:
            return current
        best = improved
    return stops


def _pick_candidates(
    scored: list[tuple[int, dict[str, Any]]], budget_minutes: int,
) -> list[tuple[int, dict[str, Any]]]:
    """
    입력: 점수순 (점수, 항목) 목록과 남은 시간(분).
    출력: 순서를 따져 볼 후보. 밥집과 간식 가게는 따로 세어 함께 남긴다.
    역할: 시간이 짧으면 가까운 곳을, 넉넉하면 멀리 있는 곳까지 고르게 후보로 남긴다.
    호출 예시: _pick_candidates(scored, 480)
    """
    if budget_minutes >= DAY_COURSE_MINUTES:
        quota = {"walk": 8, "ride": 6, "far": 5}
    elif budget_minutes > FULL_TRAVEL_COST_MINUTES:
        quota = {"walk": 7, "ride": 5, "far": 2}
    else:
        quota = {"walk": 9, "ride": 3, "far": 0}
    # 변수 의미: 더 담을 수 있는 밥집, 간식 가게, 볼거리의 수다.
    meals_left, snacks_left, sights_left = MAX_MEAL_CANDIDATES, MAX_SNACK_CANDIDATES, sum(quota.values())
    picked = []
    for score, item in scored:
        band = (item.get("travel") or {}).get("band")
        if item["place"].get("placeKind") == MEAL_PLACE_KIND:
            if meals_left > 0 and band != "far":
                meals_left -= 1
                picked.append((score, item))
            continue
        if item["place"].get("placeKind") in SNACK_PLACE_KINDS and snacks_left > 0 and band != "far":
            snacks_left -= 1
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
    stops: list[dict[str, Any]], item: dict[str, Any], conditions: CourseConditions,
) -> tuple[int, dict[str, Any]] | None:
    """
    입력: 앞서 들른 곳, 다음 후보, 코스 조건.
    출력: (날씨와 생활 리듬 점수, 도착 시점과 이동 정보를 채운 방문 항목). 지금 갈 수 없으면 None.
    역할: 이미 들른 곳, 시간 초과, 이동 제한 초과, 낮의 야경, 끼니때가 아닌 밥집, 비 오는 시간의 야외를 뺀다.
    호출 예시: candidate = _next_stop([], item, conditions)
    """
    place, quest = item["place"], item["quest"]
    if any(stop["place"]["contentId"] == place["contentId"] for stop in stops):
        return None
    traveler = conditions.traveler
    previous = stops[-1] if stops else None
    leg = travel_leg(
        previous["place"]["latitude"] if previous else conditions.latitude,
        previous["place"]["longitude"] if previous else conditions.longitude,
        place["latitude"], place["longitude"], traveler,
    )
    if conditions.keeps_travel_limit and (
        traveler.max_travel_minutes and leg["travelMinutes"] > traveler.max_travel_minutes
        or traveler.walks_only and leg["travelMode"] != "walk"
    ):
        return None
    slot = place_slot(place)
    rest_minutes = rest_before(stops, slot, traveler)
    # 변수 의미: 출발한 뒤 이 장소에 도착하기까지의 시간(분)이다.
    arrival_minutes = (
        previous["arrivalMinutes"] + previous["stayMinutes"] if previous else 0
    ) + rest_minutes + leg["travelMinutes"]
    stay_minutes = int(quest["estimatedMinutes"])
    if arrival_minutes + stay_minutes > conditions.budget_minutes:
        return None
    # 변수 의미: 도착하는 시각이다. 11시 30분은 11.5로 나타낸다.
    arrival_hour = conditions.start_hour + arrival_minutes / 60
    if place["categoryCode"] == "nightview" and arrival_hour < NIGHTVIEW_START_HOUR:
        return None
    # 마치는 시각이 다 되어 출발했으면 짧은 코스라도 만든다.
    if traveler.finish_hour and conditions.start_hour < traveler.finish_hour - 1 and (
        arrival_hour + stay_minutes / 60 > traveler.finish_hour
    ):
        return None
    if slot == "meal":
        window = next((hours for hours in traveler.meal_hours if hours[0] <= arrival_hour < hours[1]), None)
        # 끼니마다 가까운 한 곳만 넣는다.
        if window is None or leg["travelMinutes"] > MAX_MEAL_TRAVEL_MINUTES or any(
            stop["slot"] == "meal" and window[0] <= conditions.start_hour + stop["arrivalMinutes"] / 60 < window[1]
            for stop in stops
        ):
            return None
    weather = weather_fit(conditions.situation_at(arrival_hour), place["environment"])
    if weather["bonus"] < 0 and conditions.avoids_exposed:
        return None
    stop = {
        **leg, "arrivalMinutes": arrival_minutes, "stayMinutes": stay_minutes, "restBeforeMinutes": rest_minutes,
        "slot": slot, "style": place_style(place, quest), "weatherFit": weather, "place": place, "quest": quest,
    }
    rhythm = rhythm_fit(stop, stops, arrival_hour, traveler)
    if rhythm is None:
        return None
    bonus, reason = rhythm
    # 먹는 시간이 아니면 날씨를 피하는 이유를 먼저 알린다.
    stop["reason"] = "shelter" if weather["recommended"] and not slot else reason
    return bonus + weather["bonus"], stop
