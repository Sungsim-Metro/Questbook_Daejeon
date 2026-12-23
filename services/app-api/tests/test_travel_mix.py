# 가까운 곳과 먼 곳을 섞는 추천, 진행 중인 퀘스트 유지, 시간이 넉넉할 때의 코스를 검증한다.
from __future__ import annotations

from dataclasses import replace
from typing import Any
from unittest.mock import Mock

import pytest

from questbook_api.application.course_planner import plan_course
from questbook_api.application.travel_mix import MAX_PER_THEME, mix_by_distance, place_appeal, travel_info
from questbook_api.domain.models import TourPlaceCandidate
from test_catalog_recommendations import SAVED_QUEST, catalog_service  # noqa: F401
from test_planning_service import PLACES, service  # noqa: F401


# 변수 의미: 은행동 한가운데의 기준 좌표다.
ORIGIN = (36.3275, 127.4273)


def make_place(content_id: str, latitude: float, title: str = "", **fields: Any) -> TourPlaceCandidate:
    """
    입력: 장소 ID, 위도, 이름, 바꿀 필드.
    출력: 기준 좌표와 경도가 같은 장소 후보.
    역할: 위도만 바꿔 이동 거리를 정한다.
    호출 예시: make_place("park", 36.36, "먼 공원")
    """
    values = {"category_code": "nature", "category_name": "자연 관찰", "summary": "", "distance_meters": None, "source": "tourapi"}
    return TourPlaceCandidate(
        content_id=content_id, title=title or content_id, latitude=latitude, longitude=ORIGIN[1], **{**values, **fields},
    )


def test_travel_bands_follow_walk_and_ride_time() -> None:
    assert travel_info(*ORIGIN, make_place("near", 36.3300))["band"] == "walk"
    assert travel_info(*ORIGIN, make_place("mid", 36.3550))["band"] == "ride"
    far = travel_info(*ORIGIN, make_place("far", 36.4200))
    assert (far["band"], far["mode"]) == ("far", "ride")
    assert far["minutes"] > 22


def test_appeal_prefers_local_places_to_chain_stores() -> None:
    market = make_place("market", 36.33, "대전중앙시장", category_code="market", content_type_id="38")
    chain = make_place("chain", 36.33, "ABC 마트 은행점", category_code="market", content_type_id="38")
    museum = make_place("museum", 36.33, "대전근현대사전시관", content_type_id="14")
    assert place_appeal(market) > place_appeal(chain)
    assert place_appeal(museum) > place_appeal(chain)


def test_crowded_downtown_does_not_hide_far_places() -> None:
    shops = [
        make_place(f"shop{index}", 36.3276 + index * 0.0001, category_code="market", content_type_id="38")
        for index in range(60)
    ]
    others = [make_place("walk-park", 36.3290), make_place("arboretum", 36.3671), make_place("lake", 36.4300)]
    picks = mix_by_distance([(20, place) for place in [*shops, *others]], *ORIGIN)
    ids = [place.content_id for _score, place, _travel in picks]
    assert {"walk-park", "arboretum", "lake"} <= set(ids)
    assert len(ids) < 20


def test_one_theme_fills_a_band_only_when_nothing_else_is_left() -> None:
    parks = [make_place(f"park{index}", 36.3290) for index in range(8)]
    museums = [make_place(f"museum{index}", 36.3290, category_code="science") for index in range(8)]
    limits = {"walk": 8, "ride": 0, "far": 0}
    picks = mix_by_distance([(50, place) for place in parks] + [(10, place) for place in museums], *ORIGIN, limits)
    assert sum(place.category_code == "science" for _score, place, _travel in picks) == 8 - MAX_PER_THEME
    assert len(mix_by_distance([(50, place) for place in parks], *ORIGIN, limits)) == 8


def test_recommendations_reach_the_whole_city(catalog_service: Any) -> None:  # noqa: F811
    """
    입력: 주변에는 한 곳뿐이고 대전 전체에는 먼 곳이 있는 라이브 응답.
    출력: 먼 곳까지 이동 정보와 함께 들어간 추천.
    역할: 가까운 20곳만 추천하던 동작으로 되돌아가지 않게 한다.
    """
    far_place = make_place("lake", 36.4300, "대청호", category_code=PLACES[0].category_code)
    catalog_service.tour_client.fetch_nearby.return_value = ([PLACES[0]], "live")
    catalog_service.tour_client.fetch_daejeon.return_value = ([far_place], "live")
    catalog_service.repository.get_catalog_quests.return_value = {
        "near": [dict(SAVED_QUEST)], "lake": [{**SAVED_QUEST, "id": "saved-lake", "place_content_id": "lake"}],
    }
    catalog_service.repository.list_open_quest_instances = Mock(return_value=[])
    response = catalog_service.get_recommendations("alice", *ORIGIN, "all", 5000, include_city=True)
    bands = {item["place"]["contentId"]: item["travel"]["band"] for item in response["recommendations"]}
    assert bands == {"near": "walk", "lake": "far"}
    # 요청하지 않으면 예전처럼 주변만 돌려준다.
    nearby = catalog_service.get_recommendations("alice", *ORIGIN, "all", 5000)
    assert [item["place"]["contentId"] for item in nearby["recommendations"]] == ["near"]


def test_theme_is_picked_from_the_whole_city_before_mixing(catalog_service: Any) -> None:  # noqa: F811
    """
    입력: 가까운 공원 여러 곳과 멀리 있는 빵집 한 곳.
    출력: 빵 테마로 물었을 때 빵집만 있는 추천.
    역할: 드문 테마가 다른 테마에 밀려 전체 보기에서 빠져도 카테고리를 고르면 찾을 수 있게 한다.
    """
    parks = [make_place(f"park{index}", 36.3290) for index in range(40)]
    bakery = make_place("bakery", 36.4300, "동네빵집", category_code="market")
    catalog_service.tour_client.fetch_nearby.return_value = (parks, "live")
    catalog_service.tour_client.fetch_daejeon.return_value = ([bakery], "live")
    catalog_service.repository.get_catalog_quests.return_value = {
        place.content_id: [{
            **SAVED_QUEST, "id": f"saved-{place.content_id}", "place_content_id": place.content_id,
            "category_code": place.category_code, "place_name": place.title, "title": f"{place.title} 방문",
        }] for place in [*parks, bakery]
    }
    catalog_service.repository.list_open_quest_instances = Mock(return_value=[])
    found = catalog_service.get_recommendations("alice", *ORIGIN, "all", 5000, include_city=True, theme="bread")
    assert [item["place"]["contentId"] for item in found["recommendations"]] == ["bakery"]
    # 여러 테마를 함께 고르면 어느 하나에 맞는 곳을 모두 돌려준다.
    both = catalog_service.get_recommendations("alice", *ORIGIN, "all", 5000, include_city=True, theme="bread,nature")
    assert {"bakery", "park0"} <= {item["place"]["contentId"] for item in both["recommendations"]}
    with pytest.raises(ValueError):
        catalog_service.get_recommendations("alice", *ORIGIN, "all", 5000, include_city=True, theme="unknown")


def test_started_quest_stays_after_moving_away(catalog_service: Any) -> None:  # noqa: F811
    catalog_service.tour_client.fetch_nearby.return_value = ([], "live")
    catalog_service.tour_client.fetch_daejeon.return_value = ([], "live")
    started = {
        **SAVED_QUEST, "instance_id": "started", "reusable_quest_id": "saved-near", "status": "accepted",
        "recommended_at": None, "accepted_at": "2026-12-22T01:00:00+00:00", "expires_at": None, "completed_at": None,
        "place_snapshot": replace(PLACES[0], distance_meters=None).to_public_dict(),
    }
    catalog_service.repository.list_open_quest_instances = Mock(return_value=[started])
    items = catalog_service.get_recommendations("alice", 36.4300, 127.4273, "all", 5000, include_city=True)["recommendations"]
    assert [(item["quest"]["instanceId"], item["quest"]["status"]) for item in items] == [("started", "accepted")]
    assert items[0]["travel"]["band"] == "far"


@pytest.mark.parametrize(("minutes", "goes_far"), [(120, False), (480, True)])
def test_course_goes_far_only_with_enough_time(minutes: int, goes_far: bool) -> None:
    """
    입력: 가까운 가게 여러 곳과 멀지만 볼거리가 좋은 곳, 남은 시간.
    출력: 시간이 넉넉할 때만 먼 곳이 들어간 코스.
    역할: 하루를 비운 사람에게도 바로 옆 가게만 권하지 않게 한다.
    """
    items = []
    for index in range(12):
        place = make_place(f"shop{index}", 36.3276 + index * 0.0002, category_code="market")
        items.append((40, place))
    items.append((85, make_place("lake", 36.4300, category_code="nature")))
    candidates = [
        {
            "score": score, "place": place.to_public_dict(), "travel": travel_info(*ORIGIN, place),
            "quest": {"instanceId": place.content_id, "status": "recommended", "estimatedMinutes": 40, "rewardXp": 10},
        }
        for score, place in items
    ]
    course = plan_course(candidates, *ORIGIN, minutes)
    assert ("lake" in [stop["place"]["contentId"] for stop in course["stops"]]) is goes_far
    assert course["totalMinutes"] <= minutes
