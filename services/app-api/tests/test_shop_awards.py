# 대전시 추천·인증 가게의 자료, 묶기, 일일 수집을 검증한다.
from __future__ import annotations

import pytest

from questbook_api import catalog_sync
from questbook_api.domain.models import TourPlaceCandidate
from questbook_api.domain.shop_awards import (
    AwardEntry, address_text, clean_title, is_similar_store, link_places, link_spots, load_bundled_entries,
    load_bundled_spots, merge_entries,
)
from questbook_api.integrations.naver_maps.geocode import GeocodeError
from questbook_api.integrations.ontong.client import OntongApiError
from questbook_api.integrations.shop_awards.client import read_century_shop, read_good_price_shop
from questbook_api.server import attach_place_awards
from test_catalog_integration import repository  # noqa: F401
from test_ontong import make_place

HERE = {"latitude": 36.3275, "longitude": 127.4273}


def entry(award: str, title: str, address: str, **values) -> AwardEntry:
    return AwardEntry(award, title, address, {"asOf": "2026-10"}, **{**HERE, **values})


def test_bundled_file_holds_every_listed_shop() -> None:
    entries = load_bundled_entries()
    counts = {award: sum(item.award == award for item in entries) for award in ("taste", "breadwalk", "noodle", "model")}
    assert counts == {"taste": 120, "breadwalk": 105, "noodle": 71, "model": 87}
    # 대전 밖의 좌표가 섞이면 지도에서 엉뚱한 곳에 핀이 선다.
    assert all(36.18 < item.latitude < 36.51 and 127.24 < item.longitude < 127.56 for item in entries)
    assert all(item.address.startswith("대전광역시 ") and item.detail["asOf"] for item in entries)
    # 영업시간과 메뉴는 책자 두 권의 모든 가게에 있어야 하고, 이름이 어긋나 빠진 곳이 없어야 한다.
    assert all(item.detail["hours"] and item.detail["menus"] for item in entries if item.award in ("taste", "noodle"))
    jinro = next(item.detail for item in entries if item.award == "noodle" and item.title == "진로집")
    assert (jinro["hours"], jinro["break"], jinro["closed"]) == ("수~월 11:30-22:00", "15:00-16:30", "화")
    assert jinro["menus"][:2] == [{"name": "칼국수", "price": 5000}, {"name": "수육(소)", "price": 18000}]
    sungsimdang = next(shop for shop in merge_entries(entries) if shop.title == "성심당")
    assert set(sungsimdang.awards) == {"taste", "breadwalk"} and sungsimdang.place_kind == "bread"


@pytest.mark.parametrize(("raw", "expected"), [
    ("대전 동구 대전로 815번길 5 (정동) 1층", "대전광역시 동구 대전로815번길 5"),
    ("대전광역시 중구 대흥로 97 (대흥동)", "대전광역시 중구 대흥로 97"),
    ("대전광역시 중구 중앙로 지하145 (대흥동) C가열 12호", "대전광역시 중구 중앙로 145"),
    ("대전 유성구 원내동 227-7", "대전광역시 유성구 원내동 227-7"),
])
def test_address_text_drops_floor_and_spacing(raw: str, expected: str) -> None:
    assert address_text(raw) == expected


def test_clean_title_prefers_the_sign_name() -> None:
    assert clean_title("로쏘 주식회사(성심당)") == "성심당"
    assert clean_title("주식회사 장충동왕족발") == "장충동왕족발"
    assert clean_title("제주유기농쌈밥촌(용전동)") == "제주유기농쌈밥촌"


def test_similar_names_do_not_join_neighbours() -> None:
    assert is_similar_store("동원칼국수", "동원손칼국수")
    assert is_similar_store("장가네대구왕뽈떼기", "장가네대구왕뽈데기")
    assert not is_similar_store("행복칼국수", "소문난칼국수")
    assert not is_similar_store("두리두리식당", "킴스돈까스")


def test_merges_the_same_shop_across_lists() -> None:
    shops = merge_entries([
        entry("goodprice", "평양숨두부", "대전광역시 동구 대전로 387"),
        entry("model", "평양숨두부", "대전광역시 동구 대전로 381", latitude=36.3280),
        entry("century", "동원손칼국수", "대전 서구 청사서로54번길 11 (월평동)1층"),
        entry("taste", "동원칼국수", "대전광역시 서구 청사서로54번길 11"),
        entry("goodprice", "평양숨두부", "대전광역시 서구 둔산로 1", latitude=36.40),
        AwardEntry("goodprice", "좌표 없는 집", "대전광역시 서구 둔산로 2", {"asOf": "2026-09-30"}),
    ])
    assert sorted((shop.title, sorted(shop.awards)) for shop in shops) == [
        ("동원칼국수", ["century", "taste"]), ("평양숨두부", ["goodprice"]), ("평양숨두부", ["goodprice", "model"]),
    ]


def test_links_only_the_same_shop_in_the_tour_list() -> None:
    shops = merge_entries([
        entry("taste", "성심당", "대전광역시 중구 대종로480번길 15"),
        entry("noodle", "플라잉팬", "대전광역시 중구 대종로 480"),
    ])
    link_places(shops, [make_place("sungsim", "성심당 본점", "대전광역시 중구 대종로480번길 15 (은행동)")])
    assert {shop.title: shop.place_content_id for shop in shops} == {"성심당": "sungsim", "플라잉팬": None}


def spot_place(content_id: str, title: str, latitude: float, longitude: float, category: str = "nature", kind: str = ""):
    return TourPlaceCandidate(content_id, title, latitude, longitude, category, "", "", None, "tourapi", place_kind=kind)


def test_bundled_spots_say_who_recommends_what() -> None:
    spots = {spot.title: spot for spot in load_bundled_spots()}
    assert len(spots) == len({spot.shop_id for spot in spots.values()}) == 97
    assert all(36.18 < spot.latitude < 36.51 and 127.24 < spot.longitude < 127.56 for spot in spots.values())
    counts = {award: sum(award in spot.awards for spot in spots.values()) for award in ("nightdj", "guidebook", "anytime", "wondomap")}
    assert counts == {"nightdj": 10, "guidebook": 86, "anytime": 22, "wondomap": 6}
    known = {"nightdj": {"night"}, "guidebook": {"must", "science", "culture", "nature"},
             "anytime": {"science", "nature", "downtown"}, "wondomap": {"downtown"}}
    for spot in spots.values():
        assert spot.awards and all(set(detail["concepts"]) <= known[award] for award, detail in spot.awards.items())
        assert spot.to_candidate().category_name
    assert spots["한밭수목원"].awards["guidebook"] == {"asOf": "2025-09", "concepts": ["must", "nature"]}


def test_links_spots_to_the_tour_list_without_duplicates() -> None:
    spots = load_bundled_spots()
    link_spots(spots, [
        spot_place("oworld", "대전 오월드", 36.2885, 127.3975), spot_place("dosan", "도산서원(대전)", 36.3420, 127.3930, "downtown"),
        spot_place("soongs", "숭현서원지", 36.3890, 127.3840, "downtown"), spot_place("clay", "계족산 황톳길", 36.4066, 127.4384),
        spot_place("arboretum-cafe", "수통골가든", 36.3453, 127.2885, "market", "food"),
        spot_place("far", "유림공원", 36.4500, 127.4500), spot_place("camp", "상소동산림욕장", 36.2312, 127.4710, "nature", "stay"),
    ])
    linked = {spot.title: spot.place_content_id for spot in spots if spot.place_content_id}
    assert linked == {"대전오월드": "oworld", "도산서원": "dosan", "숭현서원": "soongs", "계족산 황톳길": "clay"}


def test_reads_only_daejeon_food_rows() -> None:
    assert read_century_shop({"업체명": "진로집", "업체주소": "대전 중구 중교로 45-5(대흥동)"}).title == "진로집"
    for name, address in (("동신위생도기", "대전 대덕구 비래동 119-1"), ("서울이용원", "대전 동구 대전로 805"),
                          ("명중원단백화점", "대전광역시 동구 중앙로200번길 73"), ("대전집", "서울 중구 대전로 1")):
        assert read_century_shop({"업체명": name, "업체주소": address}) is None
    row = {"시도": "대전광역시", "시군": "중구", "업종": "중식", "업소명": "도원춘", "주소": "대전광역시 중구 대둔산로 415",
           "메뉴1": "자장면", "가격1": "5,000", "메뉴2": "계절 메뉴", "가격2": "시가"}
    assert read_good_price_shop(row).detail == {"menus": [{"name": "자장면", "price": 5000}]}
    assert read_good_price_shop({**row, "주소": "대둔산로 415"}).address == "대전광역시 중구 대둔산로 415"
    assert read_good_price_shop({**row, "업종": "기타요식업", "메뉴1": "아메리카노"}).place_kind == "cafe"
    assert read_good_price_shop({**row, "업종": "미용업"}) is None
    assert read_good_price_shop({**row, "시도": "충청남도"}) is None


def shops_by_id(repository) -> set[str]:  # noqa: F811
    return {shop.shop_id for shop in repository.list_award_shops()}


class FakeGeocoder:
    """부른 주소를 기록하는 좌표 클라이언트다."""

    def __init__(self, broken: bool = False) -> None:
        self.asked: list[str] = []
        self.broken = broken

    def is_configured(self) -> bool:
        return True

    def find(self, address: str):
        self.asked.append(address)
        if self.broken:
            raise GeocodeError("request failed")
        return None if "없는길" in address else (36.33, 127.42)


def test_sync_keeps_last_result_when_an_api_fails(repository, monkeypatch) -> None:  # noqa: F811
    rows = {
        "century": [AwardEntry("century", "백년집", "대전 중구 중앙로 1", {"asOf": "2026-08-20"}),
                    AwardEntry("century", "길 잃은 집", "대전 중구 없는길 1", {"asOf": "2026-08-20"})],
        "goodprice": [AwardEntry("goodprice", "백년집", "대전 중구 중앙로 1 (은행동)", {"asOf": "2026-09-30", "menus": [{"name": "국수", "price": 5000}]})],
    }
    monkeypatch.setattr(catalog_sync, "fetch_award_entries", lambda award, *_args: rows[award])
    geocoder = FakeGeocoder()
    saved = catalog_sync.sync_award_shops(repository, [], "key", geocoder)
    assert geocoder.asked == ["대전광역시 중구 중앙로 1", "대전광역시 중구 없는길 1"]
    shops = {shop.title: shop for shop in repository.list_award_shops()}
    assert len(saved) == len(shops_by_id(repository)) > 300 and "길 잃은 집" not in shops
    assert set(shops["백년집"].awards) == {"century", "goodprice"}
    assert shops["장태산자연휴양림"].category_code == "nature" and shops["백년집"].category_code == "market"

    # 다음 날에는 이미 물어본 주소를 다시 묻지 않고, 실패한 자료만 지난 결과로 채운다.
    def fail(award: str, *_args):
        if award == "century":
            raise OntongApiError("request failed")
        return []

    monkeypatch.setattr(catalog_sync, "fetch_award_entries", fail)
    catalog_sync.sync_award_shops(repository, [], "key", geocoder)
    shops = {shop.title: shop for shop in repository.list_award_shops()}
    assert set(shops["백년집"].awards) == {"century"} and len(geocoder.asked) == 2


def test_sync_stops_asking_when_geocoding_is_blocked(repository) -> None:  # noqa: F811
    geocoder = FakeGeocoder(broken=True)
    entries = [AwardEntry("century", f"집{index}", f"대전 중구 중앙로 {index}") for index in range(1, 9)]
    found = catalog_sync.find_award_coordinates(repository, geocoder, entries)
    assert len(geocoder.asked) == catalog_sync.MAX_GEOCODE_FAILURES and all(item.latitude is None for item in found)


def test_attaches_awards_to_tour_places_and_added_shops(repository) -> None:  # noqa: F811
    shops = merge_entries([
        entry("taste", "성심당", "대전광역시 중구 대종로480번길 15"), entry("century", "진로집", "대전광역시 중구 중교로 45-5", latitude=36.32),
    ])
    link_places(shops, [make_place("sungsim", "성심당", "대전광역시 중구 대종로480번길 15")])
    repository.replace_award_shops(shops)
    added = next(shop for shop in shops if shop.title == "진로집")
    payload = {"recommendations": [{"place": {"contentId": key}} for key in ("sungsim", added.shop_id, "other")]}
    attach_place_awards(payload, repository)
    assert [list(item["place"]["awards"]) for item in payload["recommendations"]] == [["taste"], ["century"], []]
    assert added.shop_id.startswith("award-") and added.to_candidate().to_public_dict()["titleKo"] == "진로집"
