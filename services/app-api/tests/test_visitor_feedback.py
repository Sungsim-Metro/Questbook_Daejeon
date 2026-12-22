# 관광객 관점 점검에서 나온 문제(끝난 축제, 대표 명소, 하루 코스, 늦은 출발, 외국어 이름)를 다시 막는다.
from __future__ import annotations

from dataclasses import replace
from typing import Any
from unittest.mock import Mock, patch

import pytest

from questbook_api.application.course_planner import plan_course
from questbook_api.application.travel_mix import place_appeal
from questbook_api.domain.curated_place_names import CURATED_PLACE_NAMES
from questbook_api.domain.models import FESTIVAL_CONTENT_TYPE_ID
from questbook_api.domain.place_names import fallback_place_name, romanize
from questbook_api.integrations.tourapi.client import TourApiClient, parse_festival_periods
from questbook_api.server import is_too_late_for_course, parse_visit_date, translate_recommendation_texts
from test_catalog_recommendations import SAVED_QUEST, catalog_service  # noqa: F401
from test_planning_service import service  # noqa: F401
from test_tourist_features import make_item, upstream_payload
from test_travel_mix import ORIGIN, make_place


def make_festival(content_id: str, start: str = "", end: str = "") -> Any:
    """
    입력: 장소 ID와 축제 기간.
    출력: 기준 좌표 옆에서 열리는 축제 후보.
    역할: 날짜만 바꿔 가며 추천에서 빠지는지 확인한다.
    호출 예시: make_festival("bread", "2026-12-24", "2026-12-25")
    """
    return make_place(content_id, 36.3280, content_type_id=FESTIVAL_CONTENT_TYPE_ID, event_start=start, event_end=end)


def test_festival_is_open_only_between_its_dates() -> None:
    festival = make_festival("bread", "2026-12-24", "2026-12-25")
    assert [festival.is_open_on(day) for day in ("2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26")] == [
        False, True, True, False,
    ]
    assert not make_festival("undated").is_open_on("2026-12-24")
    assert make_place("park", 36.33).is_open_on("2026-12-24")
    assert festival.to_public_dict()["eventEnd"] == "2026-12-25"
    assert "eventEnd" not in make_place("park", 36.33).to_public_dict()


def test_festival_periods_are_fetched_once_and_survive_a_failure() -> None:
    row = {"contentid": "1", "eventstartdate": "20261224", "eventenddate": "20261225"}
    assert parse_festival_periods([row, {**row, "contentid": "2", "eventenddate": ""}, None]) == {
        "1": ("2026-12-24", "2026-12-25"),
    }
    client = TourApiClient("key")
    target = "questbook_api.integrations.tourapi.client.read_payload_with_deadline"
    with patch(target, return_value=upstream_payload([row])) as request:
        client._with_festival_periods([make_place("park", 36.33)])
        assert request.call_count == 0
        for _ in range(2):
            assert client._with_festival_periods([make_festival("1")])[0].event_start == "2026-12-24"
        assert request.call_count == 1
    client._festival_refresh_at = 0.0
    with patch(target, side_effect=TimeoutError):
        assert client._with_festival_periods([make_festival("1")])[0].event_end == "2026-12-25"


def test_recommendations_follow_the_visit_date_and_the_picked_place(catalog_service: Any) -> None:  # noqa: F811
    places = [make_place("park", 36.3281), make_festival("bread", "2026-12-24", "2026-12-25")]
    catalog_service.tour_client.fetch_nearby.return_value = (places, "live")
    catalog_service.tour_client.fetch_daejeon.return_value = (places, "live")
    catalog_service.repository.list_open_quest_instances = Mock(return_value=[])
    catalog_service.repository.get_catalog_quests.return_value = {
        place.content_id: [{
            **SAVED_QUEST, "id": f"saved-{place.content_id}", "place_content_id": place.content_id, "category_code": "nature",
        }] for place in places
    }

    def ids(**options: str) -> set[str]:
        found = catalog_service.get_recommendations("alice", *ORIGIN, "all", 5000, include_city=True, **options)
        return {item["place"]["contentId"] for item in found["recommendations"]}

    assert ids(visit_date="2026-12-24") == {"park", "bread"}
    assert ids(visit_date="2026-12-26") == {"park"}
    assert ids(visit_date="2026-12-24", place_id="bread") == {"bread"}
    assert ids(visit_date="2026-12-24", place_id="unknown") == set()


def test_landmarks_come_before_resident_facilities() -> None:
    bakery = make_place("bakery", 36.33, "성심당", category_code="market", content_type_id="39")
    other_bakery = replace(bakery, title="동네빵집")
    pool = make_place("pool", 36.33, "한밭수영장", content_type_id="28")
    assert place_appeal(bakery) > place_appeal(other_bakery)
    assert place_appeal(pool) < place_appeal(replace(pool, title="한밭수목원"))


def test_day_course_fills_the_day_with_one_meal_at_each_mealtime() -> None:
    sights = [make_item(f"sight{index}", "science", 36.3276 + index * 0.002, 127.4274) for index in range(8)]
    foods = [make_item(f"food{index}", "market", 36.3277 + index * 0.002, 127.4275) for index in range(6)]
    for item in foods:
        item["place"]["placeKind"] = "food"
    course = plan_course([*sights, *foods], *ORIGIN, 480, start_hour=10)
    assert len(course["stops"]) >= 5
    assert 360 <= course["totalMinutes"] <= 480
    meal_hours = [
        10 + stop["arrivalMinutes"] / 60 for stop in course["stops"] if stop["place"]["contentId"].startswith("food")
    ]
    assert len([hour for hour in meal_hours if 11 <= hour < 14]) == 1
    assert all(11 <= hour < 14 or 17 <= hour < 20 for hour in meal_hours)


def test_half_day_course_keeps_lunch_even_when_landmarks_score_higher() -> None:
    sights = [make_item(f"sight{index}", "science", 36.3276 + index * 0.001, 127.4274, score=110) for index in range(8)]
    lunch = make_item("lunch", "market", 36.3280, 127.4275, score=50)
    lunch["place"]["placeKind"] = "food"
    for minutes in (240, 480):
        course = plan_course([*sights, lunch], *ORIGIN, minutes, start_hour=10)
        assert "lunch" in [stop["place"]["contentId"] for stop in course["stops"]]
    evening = plan_course([*sights, lunch], *ORIGIN, 120, start_hour=14)
    assert "lunch" not in [stop["place"]["contentId"] for stop in evening["stops"]]


@pytest.mark.parametrize(("hour", "minutes", "expected"), [
    (10, 480, False), (13, 480, True), (18, 120, False), (22, 120, True), (5, 120, True),
])
def test_late_courses_move_to_tomorrow(hour: int, minutes: int, expected: bool) -> None:
    assert is_too_late_for_course(hour, minutes) is expected


def test_visit_date_must_be_a_date() -> None:
    assert parse_visit_date("") == ""
    assert parse_visit_date("2026-12-24") == "2026-12-24"
    with pytest.raises(ValueError):
        parse_visit_date("내일")


def test_every_place_has_a_readable_foreign_name() -> None:
    assert [romanize(text) for text in ("둔산 소바", "별리달리", "좋은날", "ABC 빵집 2호점")] == [
        "Dunsan Soba", "Byeollidalli", "Joeunnal", "ABC Ppangjip 2hojeom",
    ]
    tower_id = next(key for key, names in CURATED_PLACE_NAMES.items() if names[0] == "한빛탑")
    assert fallback_place_name({"contentId": tower_id, "title": "한빛탑"}, "eng") == "Hanbit Tower"
    for names in CURATED_PLACE_NAMES.values():
        assert len(names) == 4
        assert not any("가" <= character <= "힣" for name in names[1:] for character in name)


def test_official_name_comes_before_the_curated_one() -> None:
    tower_id = next(key for key, names in CURATED_PLACE_NAMES.items() if names[0] == "한빛탑")
    repository = Mock()
    repository.get_place_name_translations.return_value = {}
    repository.get_place_name_localizations.return_value = {}

    def title() -> str:
        payload = {"recommendations": [{"place": {"contentId": tower_id, "title": "한빛탑", "titleKo": "한빛탑"}}]}
        translate_recommendation_texts(payload, repository, "jpn")
        assert payload["recommendations"][0]["place"]["titleKo"] == "한빛탑"
        return payload["recommendations"][0]["place"]["title"]

    assert title() == CURATED_PLACE_NAMES[tower_id][2]
    repository.get_place_name_localizations.return_value = {tower_id: {"nameLocal": "공식 이름"}}
    assert title() == "공식 이름"
