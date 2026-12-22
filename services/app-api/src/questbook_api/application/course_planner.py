# 남은 시간 안에 이어서 돌 수 있는 퀘스트 코스를 계산한다. 외부 호출과 저장이 없는 순수 계산이다.
from __future__ import annotations

from itertools import permutations
from typing import Any

from questbook_api.application.weather_fit import weather_fit
from questbook_api.integrations.tourapi.client import haversine_meters


# 변수 의미: 코스에 넣는 최대 퀘스트 수다. 하루를 다 쓰면 한 곳을 더 돈다.
MAX_COURSE_STOPS = 3
MAX_DAY_COURSE_STOPS = 4
# 변수 의미: 하루 나들이로 보는 남은 시간(분)이다.
DAY_COURSE_MINUTES = 360
# 변수 의미: 순열 계산량을 제한하기 위해 점수순으로 남기는 후보 수다. (12P3 = 1,320가지, 12P4 = 11,880가지)
MAX_COURSE_CANDIDATES = 12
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
) -> dict[str, Any]:
    """
    입력: 추천 항목(score, place, quest) 목록, 출발 좌표, 남은 시간(분), 날씨 상황, 출발 시.
    출력: 방문 순서대로 정렬한 stops와 총 이동·체류 시간. 넣을 곳이 없으면 stops가 빈 목록이다.
    역할: 시간 안에 드는 순서 조합 중 추천 점수·날씨 적합·테마 다양성이 높고 이동이 짧은 것을 고른다.
    호출 예시: course = plan_course(items, 36.3275, 127.4273, 180, situation="rain")
    """
    # 변수 의미: 같은 장소가 여러 퀘스트로 겹치지 않게 장소당 가장 점수 높은 항목만 남긴 목록이다.
    best_by_place: dict[str, dict[str, Any]] = {}
    for item in sorted(candidates, key=lambda candidate: candidate["score"], reverse=True):
        best_by_place.setdefault(item["place"]["contentId"], item)
    # 변수 의미: 장소별 날씨 가산점을 더한 코스 점수와 항목이다.
    scored = [
        (item["score"] + weather_fit(situation, item["place"]["environment"])["bonus"], item)
        for item in best_by_place.values()
    ]
    scored.sort(key=lambda pair: pair[0], reverse=True)
    scored = _pick_candidates(scored, budget_minutes)
    # 변수 의미: 이동 1분이 깎는 점수와 넣을 수 있는 최대 장소 수다.
    travel_cost = min(1.0, FULL_TRAVEL_COST_MINUTES / budget_minutes) ** 2
    max_stops = MAX_DAY_COURSE_STOPS if budget_minutes >= DAY_COURSE_MINUTES else MAX_COURSE_STOPS

    # 변수 의미: 지금까지 찾은 가장 좋은 코스의 비교 값과 방문 목록이다.
    best_value = float("-inf")
    best_stops: list[dict[str, Any]] = []
    for stop_count in range(min(max_stops, len(scored)), 0, -1):
        for order in permutations(scored, stop_count):
            stops = _build_stops(order, latitude, longitude, budget_minutes, start_hour)
            if stops is None:
                continue
            # 변수 의미: 코스에 들어간 서로 다른 테마 수다.
            theme_count = len({item["place"]["categoryCode"] for _score, item in order})
            value = (
                sum(score for score, _item in order)
                + 15 * theme_count
                - travel_cost * sum(stop["travelMinutes"] for stop in stops)
            )
            if value > best_value:
                best_value, best_stops = value, stops
        # 더 많은 곳을 도는 코스가 하나라도 가능하면 적은 곳을 도는 코스는 보지 않는다.
        if best_stops:
            break

    # 변수 의미: 코스 전체의 이동 시간과 체류 시간이다.
    travel_minutes = sum(stop["travelMinutes"] for stop in best_stops)
    stay_minutes = sum(stop["stayMinutes"] for stop in best_stops)
    return {
        "budgetMinutes": budget_minutes,
        "totalMinutes": travel_minutes + stay_minutes,
        "travelMinutes": travel_minutes,
        "stayMinutes": stay_minutes,
        "rewardXp": sum(int(stop["quest"]["rewardXp"]) for stop in best_stops),
        "stops": [
            {**stop, "weatherFit": weather_fit(situation, stop["place"]["environment"])}
            for stop in best_stops
        ],
    }


def _pick_candidates(
    scored: list[tuple[int, dict[str, Any]]], budget_minutes: int,
) -> list[tuple[int, dict[str, Any]]]:
    """
    입력: 점수순 (점수, 항목) 목록과 남은 시간(분).
    출력: 순서를 따져 볼 후보.
    역할: 시간이 짧으면 가까운 곳을, 넉넉하면 멀리 있는 곳까지 고르게 후보로 남긴다.
    호출 예시: _pick_candidates(scored, 480)
    """
    if budget_minutes >= DAY_COURSE_MINUTES:
        quota = {"walk": 4, "ride": 4, "far": 4}
    elif budget_minutes > FULL_TRAVEL_COST_MINUTES:
        quota = {"walk": 5, "ride": 5, "far": 2}
    else:
        quota = {"walk": 9, "ride": 3, "far": 0}
    # 변수 의미: 구간마다 정한 수만큼 점수순으로 고른 후보다. 이동 구간을 모르는 항목은 그대로 둔다.
    picked = []
    for score, item in scored:
        band = (item.get("travel") or {}).get("band")
        if band is not None:
            if quota.get(band, 0) <= 0:
                continue
            quota[band] -= 1
        picked.append((score, item))
    return picked[:MAX_COURSE_CANDIDATES]


def _build_stops(
    order: tuple[tuple[int, dict[str, Any]], ...],
    latitude: float,
    longitude: float,
    budget_minutes: int,
    start_hour: int,
) -> list[dict[str, Any]] | None:
    """
    입력: 방문 순서로 놓은 (점수, 항목) 묶음, 출발 좌표, 남은 시간, 출발 시.
    출력: 도착 시점과 이동 정보를 채운 방문 목록. 시간을 넘거나 야경을 낮에 가게 되면 None.
    역할: 순서 하나가 실제로 돌 수 있는 코스인지 판정한다.
    호출 예시: stops = _build_stops(order, 36.3275, 127.4273, 180, 14)
    """
    # 변수 의미: 출발 뒤 지난 시간(분)과 현재 위치다.
    elapsed_minutes = 0
    current_latitude, current_longitude = latitude, longitude
    stops: list[dict[str, Any]] = []
    for _score, item in order:
        place, quest = item["place"], item["quest"]
        leg = travel_leg(current_latitude, current_longitude, place["latitude"], place["longitude"])
        arrival_minutes = elapsed_minutes + leg["travelMinutes"]
        stay_minutes = int(quest["estimatedMinutes"])
        elapsed_minutes = arrival_minutes + stay_minutes
        if elapsed_minutes > budget_minutes:
            return None
        if place["categoryCode"] == "nightview" and start_hour + arrival_minutes / 60 < NIGHTVIEW_START_HOUR:
            return None
        stops.append({**leg, "arrivalMinutes": arrival_minutes, "stayMinutes": stay_minutes, "place": place, "quest": quest})
        current_latitude, current_longitude = place["latitude"], place["longitude"]
    return stops
