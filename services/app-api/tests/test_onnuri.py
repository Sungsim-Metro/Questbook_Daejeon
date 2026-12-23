# 온누리상품권 가맹점 수집, 시장·가게 대조, 표시와 퀘스트 반영을 검증한다.
from __future__ import annotations

from datetime import datetime, timezone

import pytest

from questbook_api import catalog_sync
from questbook_api.application.quest_generation import (
    LOCALIZED_QUEST_TEMPLATE_TEXTS, ONNURI_QUEST_TEXTS, ONNURI_QUEST_TYPE, ONTONG_QUEST_TYPE, build_catalog_quest,
    build_localized_quest_text,
)
from questbook_api.domain.ggumdori_rewards import completion_theme
from questbook_api.domain.onnuri import (
    OnnuriDirectory, OnnuriMatch, OnnuriMerchant, load_onnuri_directory, normalize_market_name,
)
from questbook_api.integrations.onnuri import client as onnuri_client
from questbook_api.integrations.ontong.client import OntongApiError
from questbook_api.server import attach_ontong_places
from test_catalog_integration import repository  # noqa: F401
from test_ontong import make_place


def make_row(name: str, address: str, market: str, paper: str = "Y", digital: str = "Y", city: str = "대전") -> dict:
    return {
        "가맹점명": name, "소속 시장명(또는 상점가)": market, "시도": city, "주소": address,
        "지류형 가맹 여부": paper, "디지털형 가맹 여부": digital, "가맹 등록년도": 2024,
    }


ROWS = [
    make_row("청양식당", "대전광역시 동구 대전로 783 (중동) 1층", "중앙시장", "Y", "N"),
    make_row("한복집", "대전광역시 동구 중동 31-1", "중앙시장"),
    make_row("쉬는가게", "대전광역시 동구 대전로 785", "중앙시장", "N", "N"),
    make_row("종로가게", "서울특별시 종로구 종로 266 (종로6가) A동2290호", "중앙시장", city="서울"),
]


def make_directory(rows: list[dict] = ROWS, as_of: str = "2026-10-31") -> OnnuriDirectory:
    return OnnuriDirectory.from_merchants(
        as_of, [row for item in rows if (row := onnuri_client.read_merchant(item)) is not None],
    )


@pytest.mark.parametrize(("title", "address", "expected"), [
    ("대전 중앙시장", "대전광역시 동구 대전로 779", OnnuriMatch("중앙시장", True, True, 2)),
    ("중앙시장", "대전광역시 동구 중동 1", OnnuriMatch("중앙시장", True, True, 2)),
    # 이름이 같아도 다른 구의 시장이면 표시하지 않는다.
    ("중앙시장", "대전광역시 서구 둔산로 1", None),
    ("청양식당", "대전광역시 동구 대전로 783", OnnuriMatch("청양식당", True, False)),
    ("다른식당", "대전광역시 동구 대전로 783", None),
    # 종이와 디지털을 모두 받지 않으면 쓸 수 없는 가게다.
    ("쉬는가게", "대전광역시 동구 대전로 785", None),
    ("주소 없는 곳", "", None),
])
def test_markets_and_shops_are_matched(title: str, address: str, expected: object) -> None:
    assert make_directory().find(make_place("1", title, address)) == expected


@pytest.mark.parametrize(("place", "market", "same"), [
    ("대전 중앙시장", "중앙시장활성화구역", True),
    ("문창전통시장", "문창시장", True),
    ("역전시장", "역전시장 상점가", True),
    ("중앙로지하상가", "중앙로 지하상가 상점가", True),
    # 역이나 동네 이름만으로 상점가 전체와 짝짓지 않는다.
    ("노은역", "노은역 골목형상점가", False),
    ("둔산3동", "둔산3동상점가", False),
])
def test_market_names_ignore_only_administrative_suffixes(place: str, market: str, same: bool) -> None:
    assert (normalize_market_name(place) == normalize_market_name(market)) is same


def test_bundled_file_covers_well_known_markets() -> None:
    directory = load_onnuri_directory()
    for title, district in (("대전 중앙시장", "동구"), ("도마큰시장", "서구"), ("문창전통시장", "중구"), ("송강전통시장", "유성구")):
        match = directory.find(make_place("1", title, f"대전광역시 {district} 어느로 1"))
        assert match is not None and match.market_merchants > 10, title


def test_download_without_daejeon_rows_is_an_error(monkeypatch) -> None:
    def use_rows(rows: list[dict]) -> None:
        monkeypatch.setattr(
            onnuri_client, "fetch_dataset",
            lambda _namespace, _key, read_row, _stop: ("2026-10-31", [row for item in rows if (row := read_row(item))]),
        )

    use_rows(ROWS)
    assert onnuri_client.fetch_onnuri_directory("key").as_of == "2026-10-31"
    use_rows(ROWS[3:])
    with pytest.raises(OntongApiError):
        onnuri_client.fetch_onnuri_directory("key")


def test_onnuri_quest_yields_to_ontong_quest() -> None:
    place = make_place("1", "중앙시장", "대전광역시 동구 대전로 779")
    quest = build_catalog_quest(place, False, True)
    assert (quest["type"], quest["categoryCode"], quest["rewardXp"]) == (ONNURI_QUEST_TYPE, "market", 80)
    assert completion_theme("market", "어느 가게", quest["title"].replace("중앙시장", "어느 가게")) == "market"
    assert build_catalog_quest(place, True, True)["type"] == ONTONG_QUEST_TYPE
    assert set(ONNURI_QUEST_TEXTS) == set(LOCALIZED_QUEST_TEMPLATE_TEXTS)
    assert "Onnuri" in build_localized_quest_text("market", "Jungang Market", "eng", ONNURI_QUEST_TYPE)[0]


def test_daily_sync_attaches_methods_and_keeps_them_on_failure(repository, monkeypatch) -> None:  # noqa: F811
    places = [
        make_place("onnuri-1", "중앙시장", "대전광역시 동구 대전로 779"),
        make_place("onnuri-2", "다른가게", "대전광역시 동구 대전로 1"),
    ]
    monkeypatch.setattr(catalog_sync, "fetch_catalog", lambda *_args, **_kwargs: (places, "live"))
    monkeypatch.setattr(catalog_sync, "load_ontong_directory", lambda: None)
    bundled = {"directory": None}
    monkeypatch.setattr(catalog_sync, "load_onnuri_directory", lambda: bundled["directory"])
    for name in ("sync_place_name_translations", "sync_place_name_localizations", "sync_place_images"):
        monkeypatch.setattr(catalog_sync, name, lambda *_args, **_kwargs: None)
    current = {"error": None, "directory": make_directory()}

    def fetch(_key: str, _stop: object) -> OnnuriDirectory:
        if current["error"]:
            raise current["error"]
        return current["directory"]

    monkeypatch.setattr(catalog_sync, "fetch_onnuri_directory", fetch)

    def run(day: int) -> tuple[int, str]:
        result = catalog_sync.run_catalog_sync(
            repository, object(), now=datetime(2026, 12, day, 1, tzinfo=timezone.utc),
        )
        assert result["status"] == "live"
        quests = repository.get_catalog_quests(["onnuri-1"])["onnuri-1"]
        assert len(quests) == 1
        return result["stats"]["onnuri_places"], quests[0]["type"]

    assert run(1) == (1, ONNURI_QUEST_TYPE)
    current["error"] = OntongApiError("request failed")
    assert run(2) == (1, ONNURI_QUEST_TYPE)
    # 앱에 넣어 둔 파일이 지난 결과보다 오래됐으면 쓰지 않는다.
    empty = [make_row("새집", "대전 중구 중앙로 1", "은행동상점가")]
    bundled["directory"] = make_directory(empty, "2026-07-31")
    assert run(3) == (1, ONNURI_QUEST_TYPE)

    repository.replace_ontong_places([("onnuri-1", "중앙시장")], "2026-11-06")
    payload = {"stops": [{"place": place.to_public_dict()} for place in places]}
    attach_ontong_places(payload, repository)
    first, second = (stop["place"] for stop in payload["stops"])
    assert first["paymentMethods"] == ["ontong", "onnuri"]
    assert first["paymentDetails"] == {
        "ontong": {"asOf": "2026-11-06"},
        "onnuri": {"asOf": "2026-10-31", "paper": True, "digital": True, "marketMerchants": 2},
    }
    assert (second["paymentMethods"], second["paymentDetails"], second["ontongAsOf"]) == ([], {}, None)

    # API를 쓸 수 없어도 같거나 새 기준일의 파일이 있으면 파일로 대조한다.
    bundled["directory"] = make_directory(empty, "2026-10-31")
    assert run(4) == (0, "소비형")
    current["directory"] = None
    current["error"] = None
    bundled["directory"] = make_directory(as_of="2027-04-15")
    assert run(5) == (1, ONNURI_QUEST_TYPE)
