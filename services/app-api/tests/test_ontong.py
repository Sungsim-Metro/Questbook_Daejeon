# 온통대전 가맹점 대조 규칙과 표시·퀘스트 반영을 검증한다.
from __future__ import annotations

from datetime import datetime, timezone
import gzip

import pytest

from questbook_api import catalog_sync
from questbook_api.application.quest_generation import (
    LOCALIZED_QUEST_TEMPLATE_TEXTS, ONTONG_QUEST_TEXTS, ONTONG_QUEST_TYPE, build_catalog_quest, build_localized_quest_text,
)
from questbook_api.domain.ggumdori_rewards import completion_theme
from questbook_api.domain.models import TourPlaceCandidate
from questbook_api.domain.ontong import (
    OntongDirectory, is_same_store, load_ontong_directory, parse_road_address,
)
from questbook_api.server import attach_ontong_places, translate_recommendation_texts
from test_catalog_integration import repository  # noqa: F401


def make_place(content_id: str, title: str, address: str, category: str = "market") -> TourPlaceCandidate:
    return TourPlaceCandidate(
        content_id, title, 36.3275, 127.4273, category, "지역 상권", "", None, "tourapi", address=address,
    )


@pytest.mark.parametrize(("address", "expected"), [
    ("대전광역시 중구 대종로480번길 15 (은행동)", ("중구", "대종로480번길", 15, 0)),
    ("대전 중구 대종로 480번길 15, 1층", ("중구", "대종로480번길", 15, 0)),
    ("대전 대덕구 한밭대로1003번길161-67 (오정동,외 5필지 1호)", ("대덕구", "한밭대로1003번길", 161, 67)),
    ("대전 동구 수향길47 (소제동)", ("동구", "수향길", 47, 0)),
    ("대전 서구 둔산남로99, 3층 301 일부호", ("서구", "둔산남로", 99, 0)),
    ("대전광역시 중구 은행동 216", None),
    ("세종특별자치시 도움6로 42", None),
    ("대전광역시 중구 대종로480번길", None),
    ("", None),
])
def test_road_address_is_read_to_building_level(address: str, expected: object) -> None:
    assert parse_road_address(address) == expected


@pytest.mark.parametrize(("place", "merchant", "expected"), [
    ("성심당 본점", "(주)성심당", True),
    ("관사촌커피", "관사촌커피(주)익선다다", True),
    ("설도", "설도 유성점", True),
    ("한밭식당", "한밭칼국수", False),
    ("성심당", "성심", False),
    # 입점 매장이 가맹점이어도 건물 전체를 가맹점으로 보지 않는다.
    ("롯데백화점 대전점", "롯데백화점 대전점 구두수선", False),
    ("대전중앙시장", "중앙시장", False),
])
def test_store_names_match_only_when_clearly_the_same(place: str, merchant: str, expected: bool) -> None:
    assert is_same_store(place, merchant) is expected


def test_name_and_building_must_both_match() -> None:
    directory = OntongDirectory.from_rows("2026-11-06", [
        ("오씨칼국수", "대전 동구 옛신탄진로13 (삼성동)"), ("주차장", "대전 중구 대종로480번길15"),
    ])
    assert directory.find_merchant(make_place("1", "오씨칼국수", "대전광역시 동구 옛신탄진로 13")) == "오씨칼국수"
    assert directory.find_merchant(make_place("2", "오씨칼국수 도룡점", "대전광역시 유성구 대덕대로 1")) is None
    assert directory.find_merchant(make_place("3", "성심당", "대전광역시 중구 대종로480번길 15")) is None


def test_latest_data_file_wins(tmp_path) -> None:
    assert load_ontong_directory(tmp_path) is None
    for day, name in (("20260806", "옛가게"), ("20261106", "새가게")):
        body = f"name,address\n{name},대전 중구 중앙로1\n"
        (tmp_path / f"ontong_merchants_{day}.csv.gz").write_bytes(gzip.compress(body.encode()))
    directory = load_ontong_directory(tmp_path)
    assert directory.as_of == "2026-11-06"
    assert directory.find_merchant(make_place("1", "새가게", "대전광역시 중구 중앙로 1")) == "새가게"


def test_ontong_quest_replaces_only_market_quests() -> None:
    address = "대전광역시 동구 옛신탄진로 13"
    quest = build_catalog_quest(make_place("1", "오씨칼국수", address), True)
    assert (quest["type"], quest["categoryCode"], quest["rewardXp"]) == (ONTONG_QUEST_TYPE, "market", 80)
    # 문구 때문에 보상 꿈돌이 테마가 바뀌면 안 된다.
    assert completion_theme("market", "어느 가게", quest["title"].replace("오씨칼국수", "어느 가게")) == "market"
    assert build_catalog_quest(make_place("2", "과학관", address, "science"), True)["categoryCode"] == "science"
    assert set(ONTONG_QUEST_TEXTS) == set(LOCALIZED_QUEST_TEMPLATE_TEXTS)
    assert "Ontong Daejeon" in build_localized_quest_text("market", "Oh's Noodles", "eng", ONTONG_QUEST_TYPE)[0]


def test_daily_sync_marks_merchants_and_follows_removals(repository, monkeypatch) -> None:  # noqa: F811
    places = [
        make_place("ontong-1", "오씨칼국수", "대전광역시 동구 옛신탄진로 13"),
        make_place("ontong-2", "다른가게", "대전광역시 동구 옛신탄진로 13"),
    ]
    monkeypatch.setattr(catalog_sync, "fetch_catalog", lambda *_args, **_kwargs: (places, "live"))
    for name in ("sync_place_name_translations", "sync_place_name_localizations", "sync_place_images"):
        monkeypatch.setattr(catalog_sync, name, lambda *_args, **_kwargs: None)
    current = {"directory": OntongDirectory.from_rows("2026-11-06", [("오씨칼국수", "대전 동구 옛신탄진로13")])}
    monkeypatch.setattr(catalog_sync, "load_ontong_directory", lambda: current["directory"])

    def run(day: int) -> dict[str, str]:
        now = datetime(2026, 12, day, 1, tzinfo=timezone.utc)
        result = catalog_sync.run_catalog_sync(repository, object(), now=now)
        assert result["status"] == "live"
        quests = repository.get_catalog_quests(["ontong-1", "ontong-2"])
        assert all(len(items) == 1 for items in quests.values())
        return {content_id: items[0]["type"] for content_id, items in quests.items()}

    assert run(1) == {"ontong-1": ONTONG_QUEST_TYPE, "ontong-2": "소비형"}
    payload = {"recommendations": [
        {"place": place.to_public_dict(), "quest": {"categoryCode": "market", "type": ONTONG_QUEST_TYPE}}
        for place in places
    ]}
    attach_ontong_places(payload, repository)
    translate_recommendation_texts(payload, repository, "jpn")
    assert [item["place"]["ontongAsOf"] for item in payload["recommendations"]] == ["2026-11-06", None]
    assert "オントン大田" in payload["recommendations"][0]["quest"]["title"]

    current["directory"] = None
    assert run(2) == {"ontong-1": "소비형", "ontong-2": "소비형"}
    assert repository.get_ontong_places(["ontong-1"]) == {}
