# 관광공사 목록만으로는 비어 있는 축제와 타슈 퀘스트가 한 해 내내 나오고 완료까지 되는지 검증한다.
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from unittest.mock import Mock

import pytest

import data_services
from questbook_api.application.baseline_service import BaselineQuestbookService
from questbook_api.application.quest_generation import build_catalog_quest, build_local_quest, build_localized_quest_text
from questbook_api.domain.curated_place_names import CURATED_PLACE_NAMES
from questbook_api.domain.local_quest_places import LOCAL_QUEST_PLACES
from questbook_api.infrastructure.cache import TourPlaceRedisCache
from questbook_api.infrastructure.repository import QuestbookRepository
from questbook_api.integrations.tourapi.client import TourApiClient
from test_planning_service import PLACES


@pytest.fixture
def local_service() -> Any:
    """
    입력: pytest fixture 실행 컨텍스트.
    출력: 실제 PostgreSQL·Redis와, 축제도 타슈도 없는 관광공사 응답을 쓰는 서비스.
    역할: 겨울처럼 열리는 축제가 없는 상황을 그대로 재현한다.
    호출 예시: test_local_quests_survive_the_daily_catalog_sync(local_service)
    """
    if not data_services.SERVICES_AVAILABLE:
        pytest.skip("local PostgreSQL/Redis not available")
    url = data_services.ensure_test_database()
    data_services.reset_database(url)
    data_services.reset_redis(data_services.TEST_REDIS_URL)
    repository = QuestbookRepository(url)
    repository.initialize()
    repository.sync_catalog(PLACES, [build_catalog_quest(place) for place in PLACES], observed_at=datetime.now(timezone.utc))
    tour_client = Mock()
    tour_client.fetch_nearby.return_value = (PLACES, "live")
    tour_client.fetch_daejeon.return_value = (PLACES, "live")
    yield BaselineQuestbookService(
        repository, TourPlaceRedisCache(data_services.TEST_REDIS_URL, 1800), tour_client, local_places=LOCAL_QUEST_PLACES,
    )
    repository.close()


@pytest.mark.parametrize("theme", ["festival", "mobility"])
def test_empty_categories_have_quests_that_unlock_every_tier(local_service: Any, theme: str) -> None:
    def recommend() -> list[dict[str, Any]]:
        return local_service.get_recommendations(
            "alice", 36.3504, 127.3845, "all", 5000, include_city=True, theme=theme,
        )["recommendations"]

    items = recommend()
    assert len(items) >= 3
    assert {item["quest"]["rewardCategory"] for item in items} == {theme}
    for tier, item in enumerate(items[:3], 1):
        place, instance_id = item["place"], item["quest"]["instanceId"]
        local_service.accept_quest("alice", instance_id)
        far = local_service.complete_quest("alice", instance_id, {
            "latitude": place["latitude"] + 0.001, "longitude": place["longitude"], "accuracyMeters": 10,
        })
        assert far["verification"]["reason"] == "outside_radius"
        done = local_service.complete_quest("alice", instance_id, {
            "latitude": place["latitude"], "longitude": place["longitude"], "accuracyMeters": 10,
        })
        assert [(row["theme_category"], row["tier"]) for row in done["completion"]["unlockedGgumdori"]
                if row["theme_category"] not in {"outfit", "special"}] == [(theme, tier)]


def test_local_quests_survive_the_daily_catalog_sync(local_service: Any) -> None:
    arguments = ("alice", 36.3504, 127.3845, "all", 5000)
    before = local_service.get_recommendations(*arguments, include_city=True, theme="mobility")["recommendations"]
    local_service.repository.sync_catalog(
        PLACES, [build_catalog_quest(place) for place in PLACES], observed_at=datetime.now(timezone.utc),
    )
    after = local_service.get_recommendations(*arguments, include_city=True, theme="mobility")["recommendations"]
    assert {item["quest"]["reusableQuestId"] for item in after} == {item["quest"]["reusableQuestId"] for item in before}


def test_radius_and_courses_leave_out_places_that_do_not_fit(local_service: Any) -> None:
    nearby = local_service.get_recommendations("alice", 36.369195, 127.387595, "all", 1000)["recommendations"]
    local_ids = {item["place"]["contentId"] for item in nearby if item["place"]["source"] == "local-quest"}
    assert local_ids == {"festival-science", "tashu-ST1026", "tashu-ST1403"}
    course = local_service.get_half_day_course("alice", 36.369195, 127.387595, 5000, 240)
    assert not {stop["place"]["contentId"] for stop in course["stops"]} & {place.content_id for place in LOCAL_QUEST_PLACES}


def test_places_are_unique_and_described_in_every_language() -> None:
    ids = [place.content_id for place in LOCAL_QUEST_PLACES]
    assert len(set(ids)) == len(ids)
    for place in LOCAL_QUEST_PLACES:
        assert CURATED_PLACE_NAMES[place.content_id][0] == place.title
        assert TourApiClient("key").fetch_detail(place.content_id, "")["description"] == place.summary
        assert place.to_public_dict()["environment"] == "outdoor"
        quest = build_local_quest(place)
        for language in ("eng", "jpn", "chs"):
            title, _description = build_localized_quest_text(quest["categoryCode"], "NAME", language, quest["type"])
            generic_title, _ = build_localized_quest_text(quest["categoryCode"], "NAME", language)
            assert "NAME" in title and title != generic_title
