# 현장 퀴즈, 시간 맞춰 가기, 도장 걷기 퀘스트가 추천되고 조건대로 완료되는지 검증한다.
from __future__ import annotations

from collections import Counter
from collections.abc import Iterator
from datetime import datetime, timedelta, timezone
from typing import Any
from unittest.mock import Mock

import pytest

import data_services
from questbook_api.application import baseline_service
from questbook_api.application.baseline_service import BaselineQuestbookService
from questbook_api.application.quest_generation import build_catalog_quest, build_local_quest, build_localized_quest_text
from questbook_api.domain.curated_place_names import CURATED_PLACE_NAMES
from questbook_api.domain.local_quest_places import LOCAL_QUEST_PLACES_BY_ID
from questbook_api.domain.ggumdori_rewards import completion_theme  # noqa: E402
from questbook_api.domain.special_quests import (
    KOREA_TIMEZONE, SPECIAL_QUEST_PLACES, SPECIAL_QUESTS, SPECIAL_QUESTS_BY_ID, is_correct_answer, special_quest_fields,
    visited_moment,
)
from questbook_api.infrastructure.cache import TourPlaceRedisCache
from questbook_api.infrastructure.repository import QuestbookRepository
from questbook_api.integrations.tourapi.client import TourApiClient, haversine_meters
from questbook_api.server import translate_recommendation_texts
from test_planning_service import PLACES


# 변수 의미: 시간 퀘스트를 판단할 한국 시각이다. 대전시청 앞에서 겨울 저녁 8시에 앱을 연 상황이다.
EVENING = datetime(2026, 12, 24, 20, 0, tzinfo=KOREA_TIMEZONE)
CITY_HALL = (36.3504, 127.3845)


@pytest.fixture
def service(monkeypatch: pytest.MonkeyPatch) -> Iterator[BaselineQuestbookService]:
    """
    입력: pytest monkeypatch.
    출력: 실제 PostgreSQL·Redis를 쓰고 시계가 저녁 8시에 멈춘 서비스.
    역할: 테스트를 돌리는 시각과 상관없이 시간 퀘스트를 확인한다.
    호출 예시: test_wrong_answer_can_be_retried(service)
    """
    if not data_services.SERVICES_AVAILABLE:
        pytest.skip("local PostgreSQL/Redis not available")
    url = data_services.ensure_test_database()
    data_services.reset_database(url)
    data_services.reset_redis(data_services.TEST_REDIS_URL)
    set_clock(monkeypatch, EVENING)
    repository = QuestbookRepository(url)
    repository.initialize()
    repository.sync_catalog(PLACES, [build_catalog_quest(place) for place in PLACES], observed_at=datetime.now(timezone.utc))
    tour_client = Mock()
    tour_client.fetch_nearby.return_value = (PLACES, "live")
    tour_client.fetch_daejeon.return_value = (PLACES, "live")
    yield BaselineQuestbookService(
        repository, TourPlaceRedisCache(data_services.TEST_REDIS_URL, 1800), tour_client, local_places=SPECIAL_QUEST_PLACES,
    )
    repository.close()


def set_clock(monkeypatch: pytest.MonkeyPatch, moment: datetime) -> None:
    """서비스가 읽는 지금 시각을 바꾼다."""
    monkeypatch.setattr(baseline_service, "utc_now", lambda: moment.astimezone(timezone.utc))


def recommend(service: BaselineQuestbookService, **options: Any) -> list[dict[str, Any]]:
    """대전시청에서 대전 전체의 추천을 받는다."""
    return service.get_recommendations("alice", *CITY_HALL, "all", 5000, include_city=True, **options)["recommendations"]


def start(service: BaselineQuestbookService, place_id: str) -> str:
    """장소의 특별한 퀘스트를 시작하고 인스턴스 ID를 돌려준다."""
    instance_id = recommend(service, place_id=place_id)[0]["quest"]["instanceId"]
    service.accept_quest("alice", instance_id)
    return instance_id


def at(place: Any, **extra: Any) -> dict[str, Any]:
    """그 자리에서 보낸 인증 요청을 만든다."""
    return {"latitude": place.latitude, "longitude": place.longitude, "accuracyMeters": 10, **extra}


def answer_of(place_id: str) -> int:
    """퀴즈의 정답 번호를 찾는다."""
    return next(index for index in range(4) if is_correct_answer(SPECIAL_QUESTS_BY_ID[place_id], index))


def test_default_list_adds_two_of_each_kind_and_hides_quests_that_start_much_later(
    service: BaselineQuestbookService, monkeypatch: pytest.MonkeyPatch,
) -> None:
    def kinds(items: list[dict[str, Any]]) -> Counter[str]:
        return Counter(item["quest"]["kind"] for item in items if "kind" in item["quest"])

    evening = recommend(service)
    assert kinds(evening) == {"quiz": 2, "time": 2, "walk": 2}
    assert {place.content_id for place in PLACES} <= {item["place"]["contentId"] for item in evening}
    assert all(item["travel"]["minutes"] > 0 for item in evening)
    # 길찾기와 기사님께 보여 줄 이름은 퀘스트 이름이 아니라 실제 장소다.
    assert not [item for item in evening if "kind" in item["quest"] and "퀴즈" in item["place"]["titleKo"]]

    set_clock(monkeypatch, EVENING.replace(hour=12))
    assert kinds(recommend(service)) == {"quiz": 2, "walk": 2}
    # 가는 날을 정하고 계획할 때는 시간과 상관없이 보여 준다.
    assert kinds(recommend(service, visit_date="2026-12-30")) == {"quiz": 2, "time": 2, "walk": 2}


def test_kind_lists_every_special_quest_even_when_the_tour_api_is_down(service: BaselineQuestbookService) -> None:
    service.tour_client.fetch_nearby.return_value = (PLACES, "fallback:error")
    service.tour_client.fetch_daejeon.return_value = (PLACES, "fallback:error")
    everything = recommend(service, kinds="quiz,time,walk")
    assert {item["place"]["contentId"] for item in everything} == set(SPECIAL_QUESTS_BY_ID)
    assert {item["quest"]["kind"] for item in recommend(service, kinds="walk")} == {"walk"}
    with pytest.raises(ValueError):
        recommend(service, kinds="race")


def test_half_day_course_leaves_out_special_quests(service: BaselineQuestbookService) -> None:
    course = service.get_half_day_course("alice", *CITY_HALL, 5000, 300)
    assert course["stops"]
    assert not {stop["place"]["contentId"] for stop in course["stops"]} & set(SPECIAL_QUESTS_BY_ID)


def test_quiz_needs_the_right_answer_at_the_place(service: BaselineQuestbookService) -> None:
    place = SPECIAL_QUESTS_BY_ID["quiz-dongchundang"].place
    answer = answer_of(place.content_id)
    instance_id = start(service, place.content_id)

    def complete(payload: dict[str, Any]) -> dict[str, Any]:
        return service.complete_quest("alice", instance_id, payload)

    # 멀리서는 맞혔는지 알려 주지 않는다.
    assert complete({**at(place, quizAnswer=answer), "latitude": place.latitude + 0.01})["verification"]["reason"] == "outside_radius"
    assert complete(at(place))["verification"]["reason"] == "answer_required"
    wrong = complete(at(place, quizAnswer=(answer + 1) % 4))
    assert (wrong["ok"], wrong["verification"]["reason"]) == (False, "wrong_answer")
    assert "quizExplanation" not in wrong["verification"]
    done = complete(at(place, quizAnswer=answer, lang="eng"))
    assert done["ok"] and "1678" in done["verification"]["quizExplanation"]
    assert done["completion"]["earnedXp"] == 70


def test_time_quest_only_completes_inside_its_hours(
    service: BaselineQuestbookService, monkeypatch: pytest.MonkeyPatch,
) -> None:
    place = SPECIAL_QUESTS_BY_ID["time-skyroad-evening"].place
    instance_id = start(service, place.content_id)
    set_clock(monkeypatch, EVENING.replace(hour=15))
    early = service.complete_quest("alice", instance_id, at(place, visitedAt=EVENING.replace(hour=15).isoformat()))
    assert early["verification"]["reason"] == "outside_time"
    assert (early["verification"]["startTime"], early["verification"]["endTime"]) == ("19:00", "22:00")
    # 저녁에 눌렀지만 통신이 끊겨 다음 날 아침에 온 인증은 누른 시각으로 본다.
    set_clock(monkeypatch, EVENING + timedelta(hours=12))
    assert service.complete_quest("alice", instance_id, at(place, visitedAt="2026-12-24T11:00:00.000Z"))["ok"]


def test_visit_time_is_trusted_only_within_a_day() -> None:
    now = EVENING
    assert visited_moment((now - timedelta(hours=3)).isoformat(), now) == now - timedelta(hours=3)
    for raw in (None, "", "soon", "2026-12-24T19:00:00", (now - timedelta(days=2)).isoformat(), (now + timedelta(hours=1)).isoformat()):
        assert visited_moment(raw, now) == now


def test_walk_collects_stamps_in_any_order_and_finishes_on_the_last_one(service: BaselineQuestbookService) -> None:
    quest = SPECIAL_QUESTS_BY_ID["walk-soje-railway"]
    first, second, third = quest.stops
    instance_id = start(service, quest.place.content_id)

    stamped = service.complete_quest("alice", instance_id, at(third, lang="eng"))
    assert not stamped["ok"]
    assert (stamped["verification"]["decision"], stamped["verification"]["stopsLeft"]) == ("stamped", 2)
    assert stamped["verification"]["stopName"] == third.name[1]
    # 이미 받은 곳에서 다시 누르면 남은 곳까지의 거리를 알려 준다.
    again = service.complete_quest("alice", instance_id, at(third))
    assert (again["verification"]["reason"], again["verification"]["stopName"]) == ("outside_radius", second.name[0])

    service.complete_quest("alice", instance_id, at(first))
    opened = next(item["quest"] for item in recommend(service) if item["quest"]["instanceId"] == instance_id)
    assert [bool(stamp["stampedAt"]) for stamp in opened["stamps"]] == [True, False, True]
    done = service.complete_quest("alice", instance_id, at(second))
    assert done["ok"] and done["completion"]["earnedXp"] == 120


def test_giving_up_a_walk_clears_its_stamps(service: BaselineQuestbookService) -> None:
    quest = SPECIAL_QUESTS_BY_ID["walk-dunsan-arts"]
    instance_id = start(service, quest.place.content_id)
    service.complete_quest("alice", instance_id, at(quest.stops[0]))
    assert service.abandon_quest("alice", instance_id)["ok"]
    assert service.repository.get_quest_stamps([instance_id]) == {}


def test_review_account_plays_without_travelling_or_waiting(
    service: BaselineQuestbookService, monkeypatch: pytest.MonkeyPatch,
) -> None:
    set_clock(monkeypatch, EVENING.replace(hour=12))
    timed = start(service, "time-hanbit-night")
    assert service.complete_quest("alice", timed, {}, at_place=True)["ok"]
    quiz = start(service, "quiz-dosan")
    assert service.complete_quest("alice", quiz, {}, at_place=True)["verification"]["reason"] == "answer_required"
    assert service.complete_quest("alice", quiz, {"quizAnswer": answer_of("quiz-dosan")}, at_place=True)["ok"]
    walk = start(service, "walk-gapcheon-bridge")
    assert [service.complete_quest("alice", walk, {}, at_place=True)["ok"] for _ in range(3)] == [False, False, True]


def test_quiz_and_stamps_are_shown_in_the_chosen_language(service: BaselineQuestbookService) -> None:
    payload = {"recommendations": recommend(service, kinds="quiz,walk")}
    translate_recommendation_texts(payload, service.repository, "eng")
    for item in payload["recommendations"]:
        quest = item["quest"]
        texts = [item["place"]["title"], quest["title"], quest["description"]]
        texts += [quest["quiz"]["question"], *quest["quiz"]["choices"]] if "quiz" in quest else []
        texts += [stamp["name"] for stamp in quest.get("stamps", [])]
        assert not [text for text in texts if any("가" <= letter <= "힣" for letter in text)]


def test_definitions_are_complete_and_answers_are_spread_out() -> None:
    assert len(SPECIAL_QUESTS_BY_ID) == len(SPECIAL_QUESTS)
    assert not set(SPECIAL_QUESTS_BY_ID) & set(LOCAL_QUEST_PLACES_BY_ID)
    # 정답이 한 자리에 몰리면 읽지 않고 맞힐 수 있다.
    answers = Counter(answer_of(quest.place.content_id) for quest in SPECIAL_QUESTS if quest.quiz)
    assert len(answers) == 4 and max(answers.values()) <= 5
    for quest in SPECIAL_QUESTS:
        place = quest.place
        assert CURATED_PLACE_NAMES[place.content_id][0] == place.title
        assert place.address.startswith("대전광역시 ")
        assert TourApiClient("key").fetch_detail(place.content_id, "")["description"] == place.summary
        data = build_local_quest(place)
        generic = build_localized_quest_text(place.category_code, "NAME", "jpn")
        assert build_localized_quest_text(place.category_code, "NAME", "jpn", data["type"]) != generic
        fields = special_quest_fields(place.content_id, {})
        assert (quest.kind == "quiz") == ("quiz" in fields) and (quest.kind == "time") == ("startTime" in fields)
        if quest.quiz:
            assert len(set(fields["quiz"]["choices"])) == 4
        # 반경이 겹치면 한자리에서 도장 두 개를 받는다. 가장 가까운 곳도 80m 넘게 떨어져 있다.
        for index, stop in enumerate(quest.stops):
            for other in quest.stops[index + 1:]:
                assert haversine_meters(stop.latitude, stop.longitude, other.latitude, other.longitude) > 80


def test_every_place_is_verified_within_at_least_100_meters() -> None:
    for quest in SPECIAL_QUESTS_BY_ID.values():
        assert min([quest.radius_meters, *(stop.radius_meters for stop in quest.stops)]) >= 100


def test_foot_bath_quizzes_grow_hotspring_ggumdori() -> None:
    # 온천은 갈 곳이 적어, 관광공사 장소와 함께 세 곳을 채우려면 이 두 퀴즈가 온천으로 세어져야 한다.
    for content_id in ("quiz-yuseong-spa", "quiz-yuseong-herbal-spa"):
        place = SPECIAL_QUESTS_BY_ID[content_id].place
        assert completion_theme(place.category_code, place.title) == "hotspring"
