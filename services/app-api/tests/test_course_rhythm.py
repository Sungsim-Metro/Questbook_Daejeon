# 나이, 배려할 점, 이동 방법, 하루 리듬, 시간별 날씨가 추천 코스를 실제로 바꾸는지 검증한다.
from __future__ import annotations

from datetime import date, datetime
from typing import Any

import pytest

from questbook_api.application.course_planner import CourseConditions, _untangle, plan_course, travel_leg
from questbook_api.application.day_rhythm import place_style
from questbook_api.application.quest_generation import estimated_stay_minutes
from questbook_api.application.weather_fit import hourly_situations
from questbook_api.domain.traveler import AGE_GROUPS, HEALTH_NEEDS, NEED_LIMITS, STYLE_CATEGORIES, Traveler, parse_traveler
from questbook_api.integrations.weather.client import KST, WeatherClient
from test_planning_service import service  # noqa: F401
from test_tourist_features import ORIGIN, make_item


# 변수 의미: (이름, 카테고리, 세부 종류, 보상 테마, 실내 여부) 한 벌이다. 시내에 조금씩 떨어뜨려 놓는다.
KINDS = (
    ("밥집", "market", "food", "food", "indoor"), ("카페", "market", "cafe", "food", "indoor"),
    ("빵집", "market", "bread", "bread", "indoor"), ("시장", "market", "market", "market", "mixed"),
    ("공원", "nature", "", "nature", "outdoor"), ("과학관", "science", "", "science", "indoor"),
    ("옛집", "downtown", "", "downtown", "mixed"), ("미술관", "downtown", "culture", "culture", "indoor"),
    ("경기장", "mobility", "sport", "sport", "outdoor"), ("온천", "mobility", "", "hotspring", "indoor"),
)


def make_city(step: float = 0.002) -> list[dict[str, Any]]:
    """
    입력: 장소 사이의 위도 간격.
    출력: 종류마다 세 곳씩 있는 추천 항목 목록.
    역할: 순서를 고를 여지가 충분한 도시를 만든다.
    호출 예시: items = make_city()
    """
    items = []
    for index, (name, category, kind, theme, environment) in enumerate(KINDS):
        for copy in range(3):
            item = make_item(
                f"{name}{copy}", category, ORIGIN[0] + step * (copy + 1), ORIGIN[1] + step * (index - 5) / 2,
                environment=environment,
            )
            item["place"]["placeKind"] = kind
            item["quest"].update(rewardCategory=theme, estimatedMinutes=estimated_stay_minutes(category, kind))
            items.append(item)
    return items


def names(course: dict[str, Any]) -> list[str]:
    """
    입력: 추천 코스.
    출력: 방문 순서대로 놓은 장소 이름.
    역할: 순서를 읽기 쉽게 비교한다.
    호출 예시: names(course)[0]
    """
    return [stop["place"]["title"] for stop in course["stops"]]


@pytest.mark.parametrize("traveler", [
    Traveler(), *(Traveler(age_group=age) for age in AGE_GROUPS), *(Traveler(needs=(need,)) for need in NEED_LIMITS),
])
def test_day_course_follows_meal_digest_and_snack_order(traveler: Traveler) -> None:
    course = plan_course(make_city(), *ORIGIN, 480, start_hour=10, traveler=traveler)
    stops = course["stops"]
    assert len(stops) >= 5
    assert [stop["slot"] for stop in stops].count("meal") >= 1
    ends = [stop["arrivalMinutes"] + stop["stayMinutes"] for stop in stops]
    for index, stop in enumerate(stops):
        if stop["slot"] != "meal":
            continue
        for later in stops[index + 1:]:
            gap = later["arrivalMinutes"] - ends[index]
            assert later["slot"] != "snack" or gap >= 90
            assert later["style"] not in {"sport", "spa", "bike"} or gap >= 60
    assert any(stop["slot"] == "snack" for stop in stops)
    assert any(stop["reason"] == "digest" for stop in stops)
    # 총 시간은 이동, 머무름, 쉬는 시간의 합이며 마지막 장소를 떠나는 때와 같다.
    assert course["totalMinutes"] == ends[-1] <= 480
    assert all(
        stop["travelMode"] != "walk" or stop["distanceMeters"] <= traveler.walk_limit_meters for stop in stops
    )


def test_people_who_tire_easily_walk_less_and_rest_more() -> None:
    usual = plan_course(make_city(), *ORIGIN, 480, start_hour=10)
    careful = plan_course(make_city(), *ORIGIN, 480, start_hour=10, traveler=Traveler(needs=("knee",)))
    assert careful["walkMeters"] < usual["walkMeters"]
    # 앉아서 먹을 곳이 없으면 쉬는 시간을 따로 넣는다.
    sights = [item for item in make_city() if item["place"]["categoryCode"] != "market"]
    usual = plan_course(sights, *ORIGIN, 480, start_hour=10)
    careful = plan_course(sights, *ORIGIN, 480, start_hour=10, traveler=Traveler(needs=("knee",)))
    assert careful["restMinutes"] > usual["restMinutes"] > 0
    # 여러 항목을 고르면 가장 조심스러운 값을 쓴다.
    both = Traveler(needs=("senior", "knee"))
    assert (both.walk_limit_meters, both.walk_meters_per_minute, both.rest_interval_minutes) == (300, 45, 60)


@pytest.mark.parametrize("transport,mode", [
    ("", "ride"), ("transit", "ride"), ("taxi", "taxi"), ("car", "car"), ("bike", "bike"), ("walk", "ride"),
])
def test_transport_sets_the_way_to_move(transport: str, mode: str) -> None:
    far = (ORIGIN[0] + 0.02, ORIGIN[1])
    assert travel_leg(*ORIGIN, *far, Traveler(transport=transport))["travelMode"] == mode
    if transport == "bike":
        assert travel_leg(*ORIGIN, *far, Traveler(transport="bike", needs=("child",)))["travelMode"] == "ride"


def test_travel_limits_hold_and_are_lifted_only_when_nothing_is_left() -> None:
    near, far = make_item("가까운곳", "nature", 36.33, 127.4273), make_item("먼곳", "science", 36.40, 127.4273)
    limited = Traveler(max_travel_minutes=15)
    course = plan_course([near, far], *ORIGIN, 240, traveler=limited)
    assert (names(course), course["isTravelRelaxed"]) == (["가까운곳"], False)
    course = plan_course([far], *ORIGIN, 240, traveler=limited)
    assert (names(course), course["isTravelRelaxed"]) == (["먼곳"], True)
    assert names(plan_course([near, far], *ORIGIN, 240, traveler=Traveler(transport="walk"))) == ["가까운곳"]


def test_steep_places_are_left_out_for_people_who_cannot_climb() -> None:
    items = [make_item("계족산성", "nature", 36.3280, 127.4273, score=99), make_item("공원", "nature", 36.3285, 127.4273)]
    assert "계족산성" in names(plan_course(items, *ORIGIN, 240))
    assert names(plan_course(items, *ORIGIN, 240, traveler=Traveler(needs=("wheelchair",)))) == ["공원"]


def test_children_and_seniors_finish_by_eight() -> None:
    course = plan_course(make_city(), *ORIGIN, 480, start_hour=14, traveler=Traveler(needs=("child",)))
    last = course["stops"][-1]
    assert 14 * 60 + last["arrivalMinutes"] + last["stayMinutes"] <= 20 * 60


def test_styles_choose_places_inside_the_same_category() -> None:
    # 온천과 스포츠는 저장 카테고리가 같다.
    course = plan_course(
        make_city(), *ORIGIN, 480, start_hour=10, preferred_categories=["mobility"], traveler=Traveler(styles=("spa",)),
    )
    liked = [stop["place"]["title"] for stop in course["stops"] if stop["matchesPreference"]]
    assert liked and all(title.startswith("온천") for title in liked)
    assert place_style({"categoryCode": "mobility", "title": "유성온천 족욕체험장"}, {"rewardCategory": "mobility"}) == "spa"
    assert place_style({"categoryCode": "market", "placeKind": "cafe"}, {"rewardCategory": "food"}) == "cafe"


def test_rainy_hours_go_inside_and_dry_hours_go_outside() -> None:
    items = [
        make_item(f"{name}{index}", category, 36.3280 + index * 0.0005, 127.4273 + index * 0.0005, environment=environment)
        for name, category, environment in (("실내", "science", "indoor"), ("야외", "nature", "outdoor"))
        for index in range(4)
    ]
    hourly = {hour: "rain" if hour < 13 else "clear" for hour in range(10, 19)}
    course = plan_course(
        items, *ORIGIN, 480, start_hour=10, preferred_categories=["nature"], hourly=hourly,
    )
    arrivals = [(10 + stop["arrivalMinutes"] / 60, stop["place"]["environment"]) for stop in course["stops"]]
    assert all(environment == "indoor" for hour, environment in arrivals if hour < 13)
    assert any(environment == "outdoor" for hour, environment in arrivals if hour >= 13)
    assert course["stops"][0]["reason"] == "shelter"


def test_hourly_forecast_reads_rain_and_is_stricter_for_careful_people() -> None:
    values = {"10": ("4", "1", "80", "20"), "11": ("1", "0", "0", "29")}
    items = [
        {"fcstDate": "20261224", "fcstTime": f"{hour}00", "category": category, "fcstValue": value}
        for hour, row in values.items() for category, value in zip(("SKY", "PTY", "POP", "TMP"), row)
    ]
    payload = {"response": {"header": {"resultCode": "00"}, "body": {"items": {"item": items}}}}
    forecast = WeatherClient("key")._parse_kma_response(
        payload, date(2026, 12, 24), datetime(2026, 12, 24, 9, tzinfo=KST),
    )
    assert hourly_situations(forecast) == {10: "rain", 11: "clear"}
    assert hourly_situations(forecast, is_careful=True) == {10: "rain", 11: "hot"}
    assert hourly_situations({"unavailable": True}) == hourly_situations(None) == {}


def test_traveler_answers_are_checked_and_kept(service: Any) -> None:  # noqa: F811
    answers = {"styles": ["food", "spa"], "ageGroup": "senior", "needs": ["knee"], "transport": "car", "maxTravelMinutes": 30}
    saved = service.update_preferences("alice", {"categories": ["market", "mobility"], "traveler": {**answers, "healthConsent": True}})
    answers["healthConsentAt"] = saved["traveler"]["healthConsentAt"]
    assert saved["traveler"] == answers
    assert service.update_preferences("alice", {"categories": ["mobility", "market"]})["traveler"] == answers
    # 관심사만 바꾸면 어긋난 스타일은 지우고 나이와 이동 조건은 남긴다.
    assert service.update_preferences("alice", {"categories": ["science"]})["traveler"] == {**answers, "styles": []}
    assert set(STYLE_CATEGORIES.values()) == {"market", "nature", "science", "downtown", "mobility", "nightview"}


def test_health_needs_are_saved_only_with_consent(service: Any) -> None:  # noqa: F811
    for need in HEALTH_NEEDS:
        for consent in ({}, {"healthConsent": False}, {"healthConsent": "true"}):
            with pytest.raises(ValueError):
                parse_traveler({"needs": [need], **consent})
        assert parse_traveler({"needs": [need], "healthConsent": True})["healthConsentAt"]
    # 건강과 관련 없는 항목은 동의 없이 받고, 동의한 시각도 남기지 않는다.
    assert "healthConsentAt" not in parse_traveler({"needs": ["child", "stroller", "senior"], "healthConsent": True})
    # 선택을 풀고 저장하면 앞서 고른 값과 동의한 시각이 함께 지워진다.
    service.update_preferences("alice", {"categories": [], "traveler": {"needs": ["knee"], "healthConsent": True}})
    cleared = service.update_preferences("alice", {"categories": [], "traveler": {"needs": []}})["traveler"]
    assert cleared["needs"] == [] and "healthConsentAt" not in cleared


@pytest.mark.parametrize("payload", [
    None, [], {"styles": "food"}, {"styles": ["x"]}, {"styles": [["food"]]}, {"styles": ["food", "food"]},
    {"needs": ["x"]}, {"ageGroup": "old"}, {"ageGroup": []}, {"transport": "plane"}, {"maxTravelMinutes": 7},
    {"maxTravelMinutes": False}, {"maxTravelMinutes": "15"},
])
def test_unknown_traveler_answers_are_rejected(payload: Any) -> None:
    with pytest.raises(ValueError):
        parse_traveler(payload)


def test_untangle_removes_a_back_and_forth_but_keeps_the_meal_time() -> None:
    spots = [("가", 0.010), ("나", 0.050), ("다", 0.015), ("라", 0.055)]
    items = [make_item(name, "nature", ORIGIN[0] + offset, ORIGIN[1], environment="mixed") for name, offset in spots]
    conditions = CourseConditions(*ORIGIN, 480, 14, Traveler())
    ordered = _untangle(items, conditions)
    # 가까운 두 곳씩 묶여, 먼 길은 한 번만 간다.
    assert {stop["place"]["title"] for stop in ordered[:2]} == {"가", "다"}
    lunch = make_item("밥집", "market", ORIGIN[0] + 0.015, ORIGIN[1], environment="indoor")
    lunch["place"]["placeKind"] = "food"
    with_lunch = _untangle([lunch, *items], CourseConditions(*ORIGIN, 480, 12, Traveler()))
    meal = next(stop for stop in with_lunch if stop["slot"] == "meal")
    assert 12 + meal["arrivalMinutes"] / 60 < 14
