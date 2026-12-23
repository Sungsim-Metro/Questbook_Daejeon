# 앱에 넣어 둔 온누리상품권 가맹점 자료에서 동네 가게를 이름으로 찾는다.
from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache

from questbook_api.domain.onnuri import load_onnuri_directory
from questbook_api.domain.ontong import normalize_store_name


# 변수 의미: 한 번에 돌려줄 가게 수다. 더 많으면 이름을 더 적는 편이 빠르다.
STORE_SEARCH_LIMIT = 10
# 변수 의미: 한 글자로는 너무 많은 가게가 걸려 찾지 않는다.
MIN_QUERY_LENGTH = 2


@dataclass(frozen=True)
class Store:
    """
    입력: 가맹점 한 곳.
    출력: 검색에 쓰는 값만 담은 불변 객체.
    역할: 비교용 이름을 미리 만들어 글자를 적을 때마다 다시 계산하지 않게 한다.
    호출 예시: Store("오류김밥", "오류김밥", "대전광역시 중구 계룡로 1, 1층", "대전광역시 중구 계룡로 1", "오류시장")
    """

    key: str
    name: str
    address: str
    road_address: str
    market: str


@lru_cache(maxsize=1)
def load_stores() -> tuple[Store, ...]:
    """
    입력: 없음.
    출력: 도로명주소를 읽을 수 있는 대전 가맹점 전체.
    역할: 자료는 실행 중에 바뀌지 않으므로 처음 찾을 때 한 번만 읽는다.
    호출 예시: stores = load_stores()
    """
    directory = load_onnuri_directory()
    if directory is None:
        return ()
    return tuple(
        Store(
            normalize_store_name(merchant.name), merchant.name, merchant.address,
            f"대전광역시 {district} {road} {main}" + (f"-{sub}" if sub else ""), merchant.market_name,
        )
        for (district, road, main, sub), merchants in directory.by_address.items()
        for merchant in merchants
    )


def search_stores(query: str) -> list[dict[str, str]]:
    """
    입력: 가게 이름이나 그 일부.
    출력: 이름이 같은 곳, 그 말로 시작하는 곳, 그 말이 들어간 곳 순서의 가게. roadAddress는 좌표를 찾을 때 쓴다.
    역할: 관광공사 목록에 없는 동네 가게도 기준 장소나 가고 싶은 곳으로 고를 수 있게 한다.
    호출 예시: search_stores("칼국수")[0]["name"]
    """
    key = normalize_store_name(query)
    if len(key) < MIN_QUERY_LENGTH:
        return []
    found = sorted(
        (store for store in load_stores() if key in store.key),
        key=lambda store: (store.key != key, not store.key.startswith(key), len(store.key), store.name, store.address),
    )
    return [
        {"name": store.name, "address": store.address, "roadAddress": store.road_address, "market": store.market}
        for store in found[:STORE_SEARCH_LIMIT]
    ]
