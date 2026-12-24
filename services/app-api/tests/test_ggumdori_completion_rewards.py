from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from threading import Barrier

import pytest
import data_services

from questbook_api.domain.quest_characters import DISTRICTS, FAMILY_OUTFITS, SPECIALS, completion_keys
from questbook_api.domain.ggumdori_rewards import FREE_VARIANT_IDS, GAMES, GGUMDORI_SEEDS, THEME_CODES, completion_theme
from questbook_api.domain.models import TourPlaceCandidate
from questbook_api.application.baseline_service import BaselineQuestbookService
from questbook_api.infrastructure.repository import QuestbookRepository


@pytest.fixture
def store():
    if not data_services.SERVICES_AVAILABLE:
        pytest.skip("local PostgreSQL/Redis not available")
    url = data_services.ensure_test_database()
    data_services.reset_database(url)
    repo = QuestbookRepository(url)
    repo.initialize()
    repo.ensure_user("owner")
    repo.ensure_user("other")
    yield repo
    repo.close()


def accepted(repo, key, category="science", name="과학관", address="", quest_type="visit"):
    place = TourPlaceCandidate(key, name, 36.3762, 127.3745, category, category, "", 0, "tourapi", address=address)
    quest = repo.get_or_create_reusable_quest("owner", {
        "title": f"{name} 방문", "description": "장소 방문", "type": quest_type,
        "categoryCode": category, "rewardXp": 1, "verificationType": "gps",
        "placeContentId": key, "placeName": name, "source": "template",
    })
    instance = repo.get_or_create_user_quest_instance(
        "owner", quest["id"], (datetime.now(timezone.utc) + timedelta(hours=4)).isoformat(), place=place,
    )
    repo.accept_quest("owner", instance["id"], place=place)
    return repo.get_instance_with_quest("owner", instance["id"])


def variants(repo, user="owner", category="science"):
    return [v for v in repo.list_ggumdori(user)["variants"] if v["themeCategory"] == category]


def themed(result):
    """테마 꿈돌이만 고른다. 계절·시간대 꿈돌이는 검사를 돌리는 때에 따라 함께 나올 수 있다."""
    return [v for v in result["unlockedGgumdori"] if v["theme_category"] in THEME_CODES]


def test_each_category_unlocks_at_one_two_three_successes_without_xp_dependency(store):
    assert not any(v["unlocked"] for v in variants(store))
    for count in (1, 2, 3):
        instance = accepted(store, f"science-{count}")
        result = store.complete_quest("owner", instance, {"decision": "approved"}, 0)
        assert [v["tier"] for v in themed(result)] == [count]
        assert store.complete_quest("owner", instance, {"decision": "approved"}, 0) is None
        entries = variants(store)
        assert [v["tier"] for v in entries if v["unlocked"]] == list(range(1, count + 1))
        assert all(v["completedCount"] == count for v in entries)
    assert not any(v["unlocked"] for v in variants(store, "other"))
    assert not any(v["unlocked"] for v in variants(store, category="nature"))
    store.select_ggumdori("owner", "ggumdori_science_3")
    with pytest.raises(ValueError):
        store.select_ggumdori("other", "ggumdori_science_3")


def test_repeating_the_same_quest_does_not_grow_ggumdori(store):
    first = store.complete_quest("owner", accepted(store, "same"), {"decision": "approved"}, 0)
    assert [v["tier"] for v in themed(first)] == [1]
    again = accepted(store, "same")
    assert store.complete_quest("owner", again, {"decision": "approved"}, 0)["unlockedGgumdori"] == []
    # 공용 퀘스트가 지워졌다 새 ID로 다시 생겨도 같은 퀘스트로 센다.
    store._connection.execute("DELETE FROM reusable_quests WHERE id = %s", (again["reusable_quest_id"],))
    recreated = accepted(store, "same")
    assert recreated["reusable_quest_id"] != again["reusable_quest_id"]
    assert store.complete_quest("owner", recreated, {"decision": "approved"}, 0)["unlockedGgumdori"] == []
    assert all(v["completedCount"] == 1 for v in variants(store))
    other = store.complete_quest("owner", accepted(store, "different"), {"decision": "approved"}, 0)
    assert [v["tier"] for v in themed(other)] == [2]


def test_old_completion_history_backfills_from_snapshot_after_quest_deleted(store):
    instance = accepted(store, "bread", "market", "성심당 본점")
    store.complete_quest("owner", instance, {"decision": "approved"}, 0)
    # 새 정책 이전처럼 소유권만 없는 상태로 되돌린다. 실제 완료 기록은 그대로 보존한다.
    store._connection.execute("DELETE FROM user_ggumdori WHERE user_id = 'owner' AND variant_id = 'ggumdori_bread_1'")
    store._connection.execute("DELETE FROM reusable_quests WHERE id = %s", (instance["reusable_quest_id"],))
    entries = variants(store, category="bread")
    assert entries[0]["unlocked"] and entries[0]["completedCount"] == 1
    assert not any(v["unlocked"] for v in variants(store, category="market"))
    first_date = entries[0]["unlockedAt"]
    store.initialize()
    assert variants(store, category="bread")[0]["unlockedAt"] == first_date


def test_seed_upgrade_keeps_existing_ownership_and_selection(store):
    instance = accepted(store, "owned")
    store.complete_quest("owner", instance, {"decision": "approved"}, 0)
    store.select_ggumdori("owner", "ggumdori_science_1")
    before = variants(store)[0]["unlockedAt"]
    store._connection.execute("UPDATE ggumdori_variants SET image_ref = '/assets/ggumdori/science-1.svg' WHERE id = 'ggumdori_science_1'")
    store.initialize()
    payload = store.list_ggumdori("owner")
    assert payload["selectedVariantId"] == "ggumdori_science_1"
    assert variants(store)[0]["unlockedAt"] == before
    assert variants(store)[0]["imageRef"].endswith("science_lv1_128.png")
    assert len(payload["variants"]) == 86
    # 꿈씨패밀리는 단계가 없으므로 모으는 꿈돌이만 분류와 단계가 겹치지 않는지 본다.
    collectible = [v for v in payload["variants"] if v["themeCategory"] != "family"]
    assert len({(v["themeCategory"], v["tier"]) for v in collectible}) == len(collectible) == 75
    assert all("nightview" not in v["id"] for v in payload["variants"])


def test_simultaneous_different_quest_completions_do_not_miss_next_level(store):
    first, second = accepted(store, "parallel-1"), accepted(store, "parallel-2")
    barrier = Barrier(2)
    def complete(instance):
        repo = QuestbookRepository(data_services.TEST_DATABASE_URL)
        try:
            barrier.wait(timeout=5)
            return repo.complete_quest("owner", instance, {"decision": "approved"}, 0)
        finally:
            repo.close()
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(complete, [first, second]))
    assert sorted(v["tier"] for r in results for v in themed(r)) == [1, 2]
    assert [v["tier"] for v in variants(store) if v["unlocked"]] == [1, 2]


def test_artwork_files_and_unique_variants():
    root = Path(__file__).resolve().parents[3] / "apps/user-web/public"
    assert len(GGUMDORI_SEEDS) == len({row[0] for row in GGUMDORI_SEEDS}) == 86
    assert all((root / row[5].lstrip("/")).is_file() for row in GGUMDORI_SEEDS)


def test_failed_transaction_does_not_count_success_or_grant_reward(store, monkeypatch):
    instance = accepted(store, "rollback")
    original = store._sync_completion_ggumdori
    def fail_after_grant(user_id):
        original(user_id)
        raise RuntimeError("simulated failure before completing transaction")
    with monkeypatch.context() as patch:
        patch.setattr(store, "_sync_completion_ggumdori", fail_after_grant)
        with pytest.raises(RuntimeError):
            store.complete_quest("owner", instance, {"decision": "approved"}, 0)
    assert store.get_instance_with_quest("owner", instance["instance_id"])["status"] == "accepted"
    assert all(v["completedCount"] == 0 and not v["unlocked"] for v in variants(store))


def test_reward_category_matches_frozen_quest_and_retired_variant_cannot_be_selected(store):
    instance = accepted(store, "bread-category", "market", "성심당")
    service = object.__new__(BaselineQuestbookService)
    payload = service._quest_payload_from_joined(instance)
    assert payload["categoryCode"] == "market"  # 기존 XP·인증 분류 유지
    assert payload["rewardCategory"] == "bread"
    with pytest.raises(ValueError):
        store.select_ggumdori("owner", "ggumdori_nightview_2")


@pytest.mark.parametrize("category,name,expected", [
    ("market", "성심당", "bread"), ("market", "칼국수 식당", "food"),
    ("market", "중앙시장", "market"), ("nature", "유성온천 족욕장", "hotspring"),
    ("downtown", "한화생명 볼파크", "sport"), ("downtown", "지역 축제", "festival"),
    ("science", "과학 축제", "science"), ("science", "이응노 미술관", "culture"),
    ("science", "대전근현대사전시관", "downtown"), ("science", "대전선사박물관", "downtown"),
    ("science", "지질박물관", "science"), ("science", "국립중앙과학관", "science"), ("nightview", "엑스포다리", "culture"),
])
def test_legacy_quest_has_one_reward_category(category, name, expected):
    assert completion_theme(category, name) == expected


@pytest.mark.parametrize("kind,expected", [
    ("food", "food"), ("cafe", "food"), ("bread", "bread"), ("market", "market"),
    ("sport", "sport"), ("stay", "market"), ("", "market"), (None, "market"),
])
def test_known_place_kind_decides_reward_category(kind, expected):
    # 이름에 음식 단어가 없는 밥집도 시장·쇼핑이 아니라 음식으로 집계한다.
    assert completion_theme("market", "훈불", "", kind) == expected


def test_restaurant_completion_counts_as_food_not_market(store):
    place = TourPlaceCandidate(
        "restaurant", "훈불", 36.36, 127.35, "market", "지역 상권", "", None, "tourapi", "39", place_kind="food",
    )
    quest = store.get_or_create_reusable_quest("owner", {
        "title": "훈불 로컬 상권 방문", "description": "", "type": "소비형", "categoryCode": "market",
        "rewardXp": 60, "verificationType": "receipt_or_sign_photo", "placeContentId": "restaurant",
        "placeName": "훈불", "source": "template", "reviewStatus": "approved",
    })
    instance = store.get_or_create_user_quest_instance("owner", quest["id"], "2099-01-01T00:00:00+00:00", place=place)
    accepted_instance = store.accept_quest("owner", instance["id"])
    result = store.complete_quest("owner", accepted_instance, {"decision": "approved"}, 0)
    assert [v["id"] for v in themed(result)] == ["ggumdori_food_1"]
    assert not any(v["unlocked"] for v in variants(store, category="market"))


def test_every_badge_and_variant_points_to_existing_art(store):
    root = Path(__file__).resolve().parents[3] / "apps/user-web/public"
    refs = [b["imageRef"] for b in store.list_badges("owner")]
    refs += [v["badgeImageRef"] for v in store.list_ggumdori("owner")["variants"] if v["themeCategory"] in THEME_CODES]
    assert all(ref and (root / ref.lstrip("/")).is_file() for ref in refs)


def test_test_account_unlock_grants_everything_only_to_that_account(store):
    store.unlock_everything_for_testing("owner")
    assert all(v["unlocked"] for v in store.list_ggumdori("owner")["variants"])
    assert all(b["earnedAt"] for b in store.list_badges("owner"))
    # 다른 계정과 실제 완료 기록은 그대로다.
    assert not any(v["unlocked"] for v in variants(store, "other"))
    assert not any(b["earnedAt"] for b in store.list_badges("other"))
    assert all(v["completedCount"] == 0 for v in variants(store))
    # 여러 번 불러도 오류 없이 같은 상태다.
    store.unlock_everything_for_testing("owner")
    assert len(store.list_ggumdori("owner")["variants"]) == 86


def test_family_characters_are_selectable_without_any_completion(store):
    family = variants(store, category="family")
    assert len(family) == 11
    assert {v["id"] for v in family} <= set(FREE_VARIANT_IDS)
    assert all(v["unlocked"] and v["description"] for v in family)
    store.select_ggumdori("owner", "family_kkumsuni")
    store.initialize()
    assert store.list_ggumdori("owner")["selectedVariantId"] == "family_kkumsuni"
    # 다른 계정의 선택은 그대로이고, 모으는 꿈돌이는 여전히 잠겨 있다.
    assert store.list_ggumdori("other")["selectedVariantId"] != "family_kkumsuni"
    with pytest.raises(ValueError):
        store.select_ggumdori("owner", "ggumdori_science_1")


def test_family_characters_are_never_given_as_completion_rewards(store):
    result = store.complete_quest("owner", accepted(store, "reward"), {"decision": "approved"}, 0)
    assert [v["id"] for v in result["unlockedGgumdori"]] == ["ggumdori_science_1"]


def test_game_badges_unlock_game_ggumdori_once_per_user(store):
    service = BaselineQuestbookService.__new__(BaselineQuestbookService)
    service.repository = store
    wins = [{"game": game, "level": level} for level in (0, 1, 2) for game in GAMES[:7]]
    assert service.add_game_wins("owner", {"wins": wins[:2]})["unlockedGgumdori"] == []
    # 같은 뱃지는 다시 이겨도 늘지 않는다.
    assert len(service.add_game_wins("owner", {"wins": wins[:2]})["wins"]) == 2
    assert [v["tier"] for v in service.add_game_wins("owner", {"wins": wins[2:3]})["unlockedGgumdori"]] == [1]
    assert [v["tier"] for v in service.add_game_wins("owner", {"wins": wins[:17]})["unlockedGgumdori"]] == [2, 3]
    assert service.add_game_wins("owner", {"wins": []})["unlockedGgumdori"] == []
    entries = variants(store, category="game")
    assert [(v["requiredCount"], v["completedCount"], v["unlocked"]) for v in entries] == [(3, 17, True), (9, 17, True), (17, 17, True)]
    store.select_ggumdori("owner", "ggumdori_game_3")
    assert not any(v["unlocked"] for v in variants(store, "other", "game"))
    with pytest.raises(ValueError):
        store.select_ggumdori("other", "ggumdori_game_1")
    # 게임 뱃지는 퀘스트 보상에 영향을 주지 않는다.
    assert not any(v["unlocked"] for v in variants(store))


@pytest.mark.parametrize("wins", [None, [{"game": "poker", "level": 0}], [{"game": "tashu", "level": 3}], [{"game": "tashu", "level": True}], ["tashu"]])
def test_unknown_game_badges_are_rejected(wins):
    service = BaselineQuestbookService.__new__(BaselineQuestbookService)
    with pytest.raises(ValueError):
        service.add_game_wins("owner", {"wins": wins})


def test_more_quests_in_a_theme_bring_family_outfits(store):
    unlocked = []
    for count in range(1, 7):
        result = store.complete_quest("owner", accepted(store, f"bread-{count}", "bread", "성심당"), {"decision": "approved"}, 0)
        unlocked.append([v["id"] for v in result["unlockedGgumdori"] if v["theme_category"] in {"bread", "outfit"}])
    assert unlocked == [["ggumdori_bread_1"], ["ggumdori_bread_2"], ["ggumdori_bread_3"], ["family_kkumsuni_bread"], [], ["family_twins_bread"]]
    outfits = {v["id"]: v for v in variants(store, category="outfit")}
    baker = outfits["family_kkumsuni_bread"]
    assert (baker["unlocked"], baker["completedCount"], baker["requiredCount"], baker["questTheme"]) == (True, 6, 4, "bread")
    assert not outfits["family_kkumbichi_science"]["unlocked"]
    store.select_ggumdori("owner", "family_kkumsuni_bread")
    with pytest.raises(ValueError):
        store.select_ggumdori("owner", "family_kkumbichi_science")
    with pytest.raises(ValueError):
        store.select_ggumdori("other", "family_kkumsuni_bread")


def test_special_ggumdori_count_districts_and_quest_types_once_per_quest(store):
    address = "대전광역시 유성구 대덕대로 481"
    for key in ("a", "b", "b", "c"):
        store.complete_quest("owner", accepted(store, key, address=address, quest_type="퀴즈형"), {"decision": "approved"}, 0)
    specials = {v["id"]: v for v in variants(store, category="special")}
    assert (specials["ggumdori_yuseong_lv1"]["unlocked"], specials["ggumdori_yuseong_lv1"]["completedCount"]) == (True, 3)
    assert specials["ggumdori_quiz_lv1"]["unlocked"]
    assert specials["ggumdori_explorer_lv1"]["completedCount"] == 3 and not specials["ggumdori_explorer_lv1"]["unlocked"]
    assert not specials["ggumdori_donggu_lv1"]["unlocked"] and specials["ggumdori_donggu_lv1"]["questTheme"] == ""
    assert not any(v["completedCount"] for v in variants(store, "other", "special"))


def test_past_completions_bring_new_characters_without_touching_old_ones(store):
    for count in range(5):
        store.complete_quest("owner", accepted(store, f"old-{count}", address="대전 중구 중앙로 1"), {"decision": "approved"}, 0)
    # 새 캐릭터가 생기기 전부터 쓰던 계정처럼 되돌린다.
    store._connection.execute("DELETE FROM user_ggumdori WHERE variant_id IN (SELECT id FROM ggumdori_variants WHERE theme_category IN ('outfit', 'special'))")
    store._connection.execute("DELETE FROM ggumdori_variants WHERE theme_category IN ('outfit', 'special')")
    store.select_ggumdori("owner", "ggumdori_science_2")
    before = variants(store)
    badges = store.list_badges("owner")
    store.initialize()
    assert variants(store) == before and store.list_badges("owner") == badges
    assert store.list_ggumdori("owner")["selectedVariantId"] == "ggumdori_science_2"
    earned = {v["id"] for category in ("outfit", "special") for v in variants(store, category=category) if v["unlocked"]}
    assert {"family_kkumbichi_science", "ggumdori_junggu_lv1", "ggumdori_explorer_lv1"} <= earned


@pytest.mark.parametrize("utc,expected", [
    ("2027-01-03T20:30:00+00:00", {"season:winter", "time:morning"}),  # 한국 시간 오전 5시 30분
    ("2027-02-28T15:00:00+00:00", {"season:spring", "time:night"}),  # 한국 시간 3월 1일 0시
    ("2027-07-01T03:00:00+00:00", {"season:summer"}),
    ("2027-11-30T10:00:00+00:00", {"season:autumn", "time:night"}),
])
def test_season_and_time_follow_korean_clock(utc, expected):
    assert set(completion_keys(utc, "", "")) == {"total"} | expected


@pytest.mark.parametrize("address,district", [
    ("대전광역시 동구 중앙로 215", "동구"), ("대전 유성구 온천로", "유성구"), ("대전광역시  서구", "서구"),
    ("서울특별시 중구 세종대로", ""), ("대전광역시 중구청로 1", ""), ("", ""),
])
def test_district_comes_only_from_a_daejeon_address(address, district):
    keys = [key for key in completion_keys("2027-01-01T03:00:00+00:00", address, "") if key.startswith("district:")]
    assert keys == ([f"district:{district}"] if district else [])


def test_new_character_tables_cover_every_theme_and_district():
    assert {theme for theme, *_ in FAMILY_OUTFITS} == THEME_CODES
    assert sorted(count for _, _, count, *_ in FAMILY_OUTFITS) == [4] * 11 + [6] * 11
    assert {f"district:{name}" for name in DISTRICTS} <= {key for _, key, *_ in SPECIALS}
