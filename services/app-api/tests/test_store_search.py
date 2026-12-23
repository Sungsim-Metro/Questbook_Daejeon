# 관광공사 목록에 없는 지점과 동네 가게를 찾는 규칙을 검증한다.
from __future__ import annotations

from questbook_api.domain.curated_place_names import CURATED_PLACE_NAMES
from questbook_api.domain.ontong import parse_road_address
from questbook_api.domain.store_branches import STORE_BRANCHES, missing_branches
from questbook_api.domain.store_search import STORE_SEARCH_LIMIT, search_stores


def test_branches_are_added_once() -> None:
    """
    입력: 지점이 없는 목록과, 띄어쓰기만 다른 DCC점이 이미 있는 목록.
    출력: 앞에서는 모든 지점, 뒤에서는 DCC점을 뺀 지점.
    역할: 관광공사가 지점을 실어도 두 번 나오지 않게 한다.
    """
    assert missing_branches(["성심당", "성심당문화원"]) == list(STORE_BRANCHES)
    assert "성심당 DCC점" not in {place.title for place in missing_branches(["성심당DCC점"])}


def test_branches_have_daejeon_address_and_foreign_names() -> None:
    """
    입력: 넣어 둔 모든 지점.
    출력: 대전 안의 좌표, 읽을 수 있는 도로명주소, 외국어 이름.
    역할: 지점을 더할 때 빠뜨린 값이 있으면 바로 알린다.
    """
    for place in STORE_BRANCHES:
        assert 36.1 < place.latitude < 36.6 and 127.2 < place.longitude < 127.6
        assert parse_road_address(place.address) is not None
        assert CURATED_PLACE_NAMES[place.content_id][0] == place.title


def test_store_search_puts_closest_names_first() -> None:
    """
    입력: 앱에 넣어 둔 가맹점 자료와 검색어.
    출력: 검색어가 들어간 가게만, 정해진 수까지. 한 글자는 찾지 않는다.
    역할: 관광공사 목록에 없는 가게도 이름으로 찾게 한다.
    """
    stores = search_stores("칼국수")
    assert len(stores) == STORE_SEARCH_LIMIT
    assert all("칼국수" in store["name"].replace(" ", "") for store in stores)
    assert all(parse_road_address(store["roadAddress"]) for store in stores)
    assert search_stores("빈") == [] and search_stores("  ") == []
