# 첫 로그인 때 받는 취향 조사가 저장되고 추천 코스를 실제로 바꾸는지 검증한다.
from __future__ import annotations

from typing import Any
from unittest.mock import Mock

import pytest

from questbook_api.application.course_planner import plan_course
from test_catalog_recommendations import SAVED_QUEST, catalog_service  # noqa: F401
from test_planning_service import service  # noqa: F401
from test_tourist_features import make_item
from test_travel_mix import ORIGIN, make_place


def categories_of(course: dict[str, Any]) -> list[str]:
    """
    입력: 추천 코스.
    출력: 방문 순서대로 놓은 카테고리 목록.
    역할: 취향이 코스에 반영됐는지 비교한다.
    호출 예시: categories_of(course).count("nature")
    """
    return [stop["place"]["categoryCode"] for stop in course["stops"]]


def test_survey_answers_are_saved_and_pace_survives_interest_edits(service: Any) -> None:  # noqa: F811
    saved = service.update_preferences("alice", {"categories": ["nature"], "pace": "여유롭게"})
    assert (saved["categories"], saved["pace"], saved["isConfigured"]) == (["nature"], "여유롭게", True)
    assert service.update_preferences("alice", {"categories": ["science"]})["pace"] == "여유롭게"


@pytest.mark.parametrize("liked", ["nature", "science"])
def test_course_visits_the_liked_category_more(liked: str) -> None:
    items = [
        make_item(f"{category}{index}", category, 36.3276 + index * 0.001, 127.4274 + offset)
        for offset, category in ((0, "nature"), (0.001, "science"), (0.002, "downtown"))
        for index in range(4)
    ]
    neutral = plan_course(items, *ORIGIN, 240)
    course = plan_course(items, *ORIGIN, 240, preferred_categories=[liked])
    assert categories_of(course).count(liked) > categories_of(neutral).count(liked)
    assert [stop["matchesPreference"] for stop in course["stops"]] == [code == liked for code in categories_of(course)]
    assert not any(stop["matchesPreference"] for stop in neutral["stops"])


def test_pace_changes_the_number_of_stops() -> None:
    items = [make_item(f"spot{index}", "science", 36.3276 + index * 0.0005, 127.4274) for index in range(12)]
    for item in items:
        item["quest"]["estimatedMinutes"] = 30
    counts = [len(plan_course(items, *ORIGIN, 480, pace=pace)["stops"]) for pace in ("여유롭게", "보통", "알차게")]
    assert counts == [4, 7, 9]


def test_saved_survey_reaches_the_course(catalog_service: Any) -> None:  # noqa: F811
    places = [
        make_place(f"{category}{index}", 36.3276 + index * 0.001, category_code=category)
        for category in ("nature", "science") for index in range(4)
    ]
    catalog_service.tour_client.fetch_nearby.return_value = (places, "live")
    catalog_service.tour_client.fetch_daejeon.return_value = (places, "live")
    catalog_service.repository.list_open_quest_instances = Mock(return_value=[])
    catalog_service.repository.get_catalog_quests.return_value = {
        place.content_id: [{
            **SAVED_QUEST, "id": f"saved-{place.content_id}", "place_content_id": place.content_id,
            "category_code": place.category_code,
        }] for place in places
    }
    catalog_service.update_preferences("alice", {"categories": ["science"], "pace": "여유롭게"})
    course = catalog_service.get_half_day_course("alice", *ORIGIN, 5000, 240, start_hour=10)
    assert len(course["stops"]) <= 3
    assert categories_of(course).count("science") >= 2
