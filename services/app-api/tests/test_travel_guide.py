# 여행 테마와 누리집에서 확인한 이용 정보가 추천 코스와 장소 응답에 반영되는지 검증한다.
from __future__ import annotations

from dataclasses import replace
from typing import Any
from unittest.mock import Mock

import pytest

from questbook_api.application.travel_mix import SIGNATURE_PLACES
from questbook_api.domain.course_themes import THEME_PLACES, THEME_START_HOURS, is_theme_place
from questbook_api.domain.curated_place_names import CURATED_PLACE_NAMES
from questbook_api.domain.place_facts import PLACE_FACTS, is_closed_on, is_open_during, visit_info
from test_catalog_recommendations import SAVED_QUEST, catalog_service  # noqa: F401
from test_planning_service import service  # noqa: F401
from test_travel_mix import ORIGIN, make_place

# 변수 의미: 일정한 요일에서 시작하는 시험 날짜다. (28일 월요일, 29일 화요일)
MONDAY, TUESDAY = "2026-12-28", "2026-12-29"


@pytest.fixture
def city(catalog_service: Any) -> Any:  # noqa: F811
    """
    입력: 가짜 저장소를 쓰는 서비스.
    출력: 테마 장소와 평범한 과학 장소가 섞인 도시를 돌려주는 서비스.
    역할: 테마를 골라야만 앞서는 장소가 있는지 본다.
    호출 예시: city.get_half_day_course("alice", *ORIGIN, 5000, 240, start_hour=10)
    """
    titles = ["대전문학관", "이응노미술관", "대전시립미술관", *(f"과학 체험관 {index}" for index in range(6))]
    places = [
        replace(
            make_place(f"p{index}", 36.3276 + index * 0.001, category_code="downtown" if index < 3 else "science"),
            title=title,
        )
        for index, title in enumerate(titles)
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
    catalog_service.update_preferences("alice", {"categories": ["science"], "pace": "보통"})
    return catalog_service


def themed_titles(course: dict[str, Any]) -> set[str]:
    """
    입력: 추천 코스.
    출력: 고른 테마에 속한 정류장 이름.
    역할: 테마가 코스에 반영됐는지 비교한다.
    호출 예시: themed_titles(course) == {"대전문학관"}
    """
    return {stop["place"]["title"] for stop in course["stops"] if stop["matchesTheme"]}


def test_theme_beats_saved_taste_and_skips_places_closed_that_day(city: Any) -> None:
    plain = city.get_half_day_course("alice", *ORIGIN, 5000, 240, start_hour=10, visit_date=TUESDAY)
    assert not themed_titles(plain)
    tuesday = city.get_half_day_course("alice", *ORIGIN, 5000, 240, start_hour=10, visit_date=TUESDAY, course_theme="art")
    assert len(themed_titles(tuesday)) >= 2
    monday = city.get_half_day_course("alice", *ORIGIN, 5000, 480, start_hour=10, visit_date=MONDAY, course_theme="art")
    assert themed_titles(monday) == {"이응노미술관", "대전시립미술관"}


def test_unknown_theme_is_rejected_and_unmatched_theme_falls_back_to_taste(city: Any) -> None:
    with pytest.raises(ValueError, match="course theme"):
        city.get_half_day_course("alice", *ORIGIN, 5000, 240, course_theme="shopping")
    course = city.get_half_day_course("alice", *ORIGIN, 5000, 240, start_hour=10, visit_date=TUESDAY, course_theme="green")
    assert course["stops"] and not themed_titles(course)


def test_place_names_match_the_catalog_names() -> None:
    known = {names[0].replace(" ", "") for names in CURATED_PLACE_NAMES.values()} | set(SIGNATURE_PLACES)
    # 변수 의미: 관광공사 외국어 자료에 이름이 있어 직접 정리한 목록에는 없는 장소다.
    named_elsewhere = {
        "대전시립박물관", "옛터민속박물관", "유림공원", "지질박물관", "한국족보박물관", "한밭교육박물관", "화폐박물관",
    }
    assert set(PLACE_FACTS).union(*THEME_PLACES.values()) - known == named_elsewhere
    assert set(THEME_START_HOURS) <= set(THEME_PLACES)
    assert all(" " not in name for name in set(PLACE_FACTS).union(*THEME_PLACES.values()))


def test_flour_theme_takes_bakeries_and_noodle_shops_by_kind() -> None:
    assert is_theme_place("flour", "동네 빵집", "bread")
    assert is_theme_place("flour", "어디든 칼국수", "food")
    assert not is_theme_place("flour", "고깃집", "food")


def test_visit_info_tells_hours_and_closed_days() -> None:
    assert visit_info("대전문학관") == {
        "phone": "042-626-5021", "opens": "09:00", "closes": "17:00", "closedWeekdays": [0], "guideHours": [],
    }
    assert visit_info("모르는 곳") is None
    assert is_closed_on("대전문학관", MONDAY) and not is_closed_on("대전문학관", TUESDAY)
    assert not is_open_during("대전시민천문대", 11, 12)
    assert not is_open_during("대전문학관", 16.5, 17.5)
    assert is_open_during("대전문학관", 9, 10) and is_open_during("모르는 곳", 3, 4)


def test_place_response_carries_visit_info_only_when_known(city: Any) -> None:
    places = {item["place"]["title"]: item["place"] for item in city.get_recommendations(
        "alice", *ORIGIN, "all", 5000, False, "nearby", include_city=True,
    )["recommendations"]}
    assert places["이응노미술관"]["visitInfo"]["phone"] == "042-611-9800"
    assert "visitInfo" not in next(place for title, place in places.items() if title.startswith("과학"))
