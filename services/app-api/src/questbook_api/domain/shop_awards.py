"""대전관광공사와 대전시 책자가 추천하거나 정부·지자체가 인증한 가게와 관광지를 한 목록으로 묶는다.

책자(대전의 맛, 빵산책, 누들이야기)와 동구 모범음식점은 data/award_shops.csv에 이름, 주소, 좌표, 컨셉만 옮겨 적었다.
책자에 실린 관광지는 data/award_spots.csv에 한 곳을 한 줄로 적었다. 연구소처럼 들어가 볼 수 없는 기관은 뺐다.
책자에 적힌 영업시간, 쉬는 날, 대표 메뉴와 값은 data/shop_details.csv에 있다.
사진과 소개 글은 저작권이 있어 옮기지 않는다. 백년가게와 착한가격업소는 일일 배치가 공공데이터포털 API로 받는다.
"""
from __future__ import annotations

from collections.abc import Iterable
import csv
from dataclasses import dataclass, field, replace
from difflib import SequenceMatcher
from functools import lru_cache
from hashlib import sha1
from math import cos, hypot, radians
from pathlib import Path
import re
from typing import Any

from questbook_api.domain.models import TourPlaceCandidate
from questbook_api.domain.ontong import AddressKey, is_same_store, normalize_store_name, parse_road_address
from questbook_api.domain.place_kind import classify_place_kind


# 변수 의미: 책자와 동구 모범음식점을 옮겨 적은 자료다. 한 줄이 가게 한 곳의 추천·인증 하나다.
DATA_FILE = Path(__file__).resolve().parent.parent / "data" / "award_shops.csv"
# 변수 의미: 책자 두 권(대전의 맛, 누들이야기)에 적힌 가게의 영업시간, 쉬는 시간, 쉬는 날, 안내, 메뉴다.
# hours는 "화~일 07:30-22:00", closed는 "월"(매주)이나 "2·4수"(둘째·넷째 주, 9는 마지막 주), menus는 "칼국수:8000"을 |로 잇는다.
DETAILS_FILE = DATA_FILE.with_name("shop_details.csv")
# 변수 의미: 관광 책자와 대전관광공사 누리집에 실린 관광지다. 자료 이름의 열에는 그 자료가 소개한 컨셉을 |로 이어 적는다.
SPOTS_FILE = DATA_FILE.with_name("award_spots.csv")

# 변수 의미: 파일에 넣어 둔 자료의 기준 시점이다. 책자는 펴낸 달까지만 알 수 있다.
BUNDLED_AS_OF = {"taste": "2026-10", "breadwalk": "2025-08", "noodle": "2024-09", "model": "2025-08-14"}
# 변수 의미: 관광지 자료의 기준 시점이다. 대전관광공사 야간명소 쪽에는 날짜가 없어 확인한 날을 적는다.
SPOT_AS_OF = {"nightdj": "2026-12-24", "guidebook": "2025-09", "anytime": "2026-08", "wondomap": "2026-06"}
# 변수 의미: 이름을 고를 때 앞선 자료를 먼저 믿는 순서다. 공공데이터에는 법인명으로 적힌 가게가 있다.
AWARD_ORDER = ("taste", "breadwalk", "noodle", "model", "goodprice", "century")

# 변수 의미: 관광공사 목록에 없는 가게와 관광지에 붙일 분류 이름이다. 관광공사 장소와 같은 말을 쓴다.
CATEGORY_NAMES = {
    "market": "지역 상권", "nature": "자연 관찰", "science": "과학 문화", "downtown": "원도심 걷기", "mobility": "이동형",
    "nightview": "야경 기록",
}

# 변수 의미: 식별자 앞부분이다. 관광공사 contentId와 섞이지 않게 한다.
SHOP_ID_PREFIX = "award-"
# 변수 의미: 백년가게에 함께 있는 도매점, 이용원, 문구점처럼 여행자가 먹으러 갈 곳이 아닌 업체의 이름이다.
NON_FOOD_PATTERN = re.compile(
    r"도기|상사|산업사|그릇|백화점|클리닉|제필|플라워|꽃|냉동|문구|이용원|미용|성호사|전자|기공사|주단|어페드|디모스|활문사|반찬"
)
# 변수 의미: 이름이 같고 이 거리(m) 안이면 자료마다 번지를 다르게 적은 같은 가게로 본다.
SAME_NAME_METERS = 200
# 변수 의미: 같은 건물에서 "동원칼국수"와 "동원손칼국수"처럼 조금 다르게 적은 이름을 같은 가게로 보는 닮은 정도다.
SIMILAR_NAME_RATIO = 0.6
# 변수 의미: 산과 공원은 자료마다 입구와 정상을 다르게 적으므로, 이름이 같으면 이 거리(m)까지 같은 관광지로 본다.
SAME_SPOT_METERS = 3_000
# 변수 의미: "식장산"과 "식장산 문화공원"처럼 한쪽 이름으로 시작하는 곳을 같은 관광지로 보는 거리(m)다.
NEAR_SPOT_METERS = 1_000
# 변수 의미: 관광지 이름 앞에 붙거나 빠지는 지역 이름이다.
CITY_PREFIX_PATTERN = re.compile(r"^대전(?:광역시)?(?=.{3})")


@dataclass(frozen=True)
class AwardEntry:
    """
    입력: 추천·인증 종류, 상호, 주소, 화면에 쓸 정보, 좌표, 세부 종류.
    출력: 자료 한 줄에 해당하는 가게.
    역할: 자료마다 다른 모양을 묶기 전에 한 모양으로 맞춘다. 좌표를 아직 모르면 None이다.
    호출 예시: AwardEntry("century", "진로집", "대전광역시 중구 중교로 45-5", {"asOf": "2026-08-20"})
    """

    award: str
    title: str
    address: str
    detail: dict[str, Any] = field(default_factory=dict)
    latitude: float | None = None
    longitude: float | None = None
    place_kind: str = "food"


@dataclass
class AwardShop:
    """
    입력: 대표 상호와 주소, 좌표, 세부 종류, 받은 추천·인증, 같은 가게인 관광공사 장소.
    출력: 가게 한 곳.
    역할: 여러 자료에 나온 가게를 하나로 모아 지도에 두 번 나오지 않게 한다. 관광지는 분류와 다른 이름도 함께 갖는다.
    호출 예시: shop.awards["century"]["asOf"]
    """

    title: str
    address: str
    latitude: float
    longitude: float
    place_kind: str
    awards: dict[str, dict[str, Any]]
    place_content_id: str | None = None
    category_code: str = "market"
    aliases: tuple[str, ...] = ()

    @property
    def shop_id(self) -> str:
        """
        입력: 없음.
        출력: "award-"로 시작하는 식별자.
        역할: 저장한 장소가 다음 날에도 이어지도록 이름과 주소가 같으면 늘 같은 값을 낸다.
        호출 예시: shop.shop_id
        """
        source = f"{normalize_store_name(self.title)}|{address_text(self.address)}"
        return SHOP_ID_PREFIX + sha1(source.encode("utf-8")).hexdigest()[:12]

    def to_candidate(self) -> TourPlaceCandidate:
        """
        입력: 없음.
        출력: 지도와 검색에 쓰는 장소.
        역할: 관광공사 장소와 같은 모양으로 만들어 지도, 검색, 일정에서 똑같이 다루게 한다.
        호출 예시: shop.to_candidate().to_public_dict()
        """
        return TourPlaceCandidate(
            self.shop_id, self.title, self.latitude, self.longitude, self.category_code,
            CATEGORY_NAMES[self.category_code], "", None, "award-list",
            address=self.address, place_kind=self.place_kind,
        )


def address_text(address: str) -> str:
    """
    입력: 대전 주소.
    출력: 층, 호, 괄호 안 동 이름을 뗀 주소.
    역할: 자료마다 다른 띄어쓰기를 맞춰 좌표를 찾고 식별자를 만들 때 같은 글자를 쓴다.
    호출 예시: address_text("대전 동구 대전로 815번길 5 (정동) 1층") == "대전광역시 동구 대전로815번길 5"
    """
    # 지하상가의 "중앙로 지하 145"는 땅 위 주소로 물어야 좌표가 나온다.
    address = re.sub(r"\s지하\s*(?=\d)", " ", address)
    key = parse_road_address(address)
    if key is not None:
        district, road, main_number, sub_number = key
        return f"대전광역시 {district} {road} {main_number}{f'-{sub_number}' if sub_number else ''}"
    text = re.sub(r"\([^)]*\)|,.*$", " ", address)
    return re.sub(r"\s+", " ", re.sub(r"^\s*대전(?:광역시|시)?\s+", "대전광역시 ", text)).strip()


def clean_title(name: str) -> str:
    """
    입력: 자료에 적힌 업체명.
    출력: 간판에 가까운 가게 이름.
    역할: "로쏘 주식회사(성심당)"처럼 법인명 뒤 괄호에 상호를 적은 곳은 괄호 안을 쓴다.
    호출 예시: clean_title("로쏘 주식회사(성심당)") == "성심당"
    """
    matched = re.fullmatch(r".*주식회사\s*\(([^)]+)\)\s*", name)
    text = matched[1] if matched else re.sub(r"주식회사|유한회사|\((?:주|유)\)|㈜", " ", name)
    # "제주유기농쌈밥촌(용전동)"의 괄호는 가게를 구분하는 말이 아니다. 괄호뿐인 이름은 그대로 둔다.
    return re.sub(r"\s+", " ", re.sub(r"\([^)]*\)", " ", text)).strip() or name.strip()


def meters_between(left: AwardEntry | AwardShop | TourPlaceCandidate, right: AwardEntry | AwardShop | TourPlaceCandidate) -> float:
    """
    입력: 좌표가 있는 두 곳.
    출력: 두 곳 사이의 거리(m).
    역할: 도시 안의 짧은 거리만 견주므로 평면으로 어림한다.
    호출 예시: meters_between(shop, place) < SAME_NAME_METERS
    """
    north = (left.latitude - right.latitude) * 111_320
    east = (left.longitude - right.longitude) * 111_320 * cos(radians(left.latitude))
    return hypot(north, east)


def is_similar_store(left: str, right: str) -> bool:
    """
    입력: 같은 건물에 있는 두 상호.
    출력: 자료마다 조금 다르게 적은 같은 가게인지 여부.
    역할: 음식 이름만 같은 옆 가게와 섞지 않도록 앞 두 글자가 같을 때만 닮은 정도를 본다.
    호출 예시: is_similar_store("동원칼국수", "동원손칼국수") is True
    """
    if is_same_store(left, right):
        return True
    first, second = normalize_store_name(left), normalize_store_name(right)
    return first[:2] == second[:2] and SequenceMatcher(None, first, second).ratio() >= SIMILAR_NAME_RATIO


def read_menus(text: str) -> list[dict[str, Any]]:
    """
    입력: "칼국수:8000|수육(소):18000|파전"처럼 적은 메뉴.
    출력: [{name, price?}]. 값을 모르는 메뉴에는 price가 없다.
    역할: 메뉴 이름과 값을 화면이 바로 쓸 모양으로 나눈다.
    호출 예시: read_menus("칼국수:8000") == [{"name": "칼국수", "price": 8000}]
    """
    menus = []
    for item in filter(None, text.split("|")):
        name, _, price = item.partition(":")
        menus.append({"name": name, **({"price": int(price)} if price else {})})
    return menus


@lru_cache(maxsize=1)
def _read_shop_details() -> dict[tuple[str, str], dict[str, Any]]:
    """
    입력: 없음.
    출력: (책자, 상호)별 {hours, break, closed, notes, menus}. 책자에 없는 값은 뺀다.
    역할: 바뀌지 않는 파일을 한 번만 읽는다.
    호출 예시: detail = _read_shop_details()[("taste", "성심당")]
    """
    with DETAILS_FILE.open(encoding="utf-8", newline="") as source:
        return {
            (row["award"], row["title"]): {
                **{key: row[key] for key in ("hours", "break", "closed") if row[key]},
                **({"notes": row["notes"].split("|")} if row["notes"] else {}),
                **({"menus": menus} if (menus := read_menus(row["menus"])) else {}),
            }
            for row in csv.DictReader(source)
        }


@lru_cache(maxsize=1)
def load_bundled_entries() -> tuple[AwardEntry, ...]:
    """
    입력: 없음.
    출력: 책자와 동구 모범음식점에서 옮겨 적은 가게.
    역할: 외부 연결 없이도 대전시 추천 가게를 보여 준다.
    호출 예시: entries = load_bundled_entries()
    """
    with DATA_FILE.open(encoding="utf-8", newline="") as source:
        return tuple(
            AwardEntry(
                row["award"], row["title"], row["address"],
                {
                    "asOf": BUNDLED_AS_OF[row["award"]], **({"concept": row["concept"]} if row["concept"] else {}),
                    **_read_shop_details().get((row["award"], row["title"]), {}),
                },
                float(row["latitude"]), float(row["longitude"]),
                "bread" if row["concept"] == "bread" else classify_place_kind("market", row["title"], "39"),
            )
            for row in csv.DictReader(source)
        )


@lru_cache(maxsize=1)
def _read_spot_rows() -> tuple[dict[str, str], ...]:
    """
    입력: 없음.
    출력: 관광지 파일의 줄.
    역할: 바뀌지 않는 파일을 한 번만 읽는다.
    호출 예시: rows = _read_spot_rows()
    """
    with SPOTS_FILE.open(encoding="utf-8", newline="") as source:
        return tuple(csv.DictReader(source))


def load_bundled_spots() -> list[AwardShop]:
    """
    입력: 없음.
    출력: 대전관광공사와 대전시 책자가 소개한 관광지. 부를 때마다 새로 만들므로 연결 결과를 적어도 된다.
    역할: 자료마다 다른 컨셉을 한 곳에 모은다. 한 책자가 두 주제로 소개한 곳은 컨셉이 둘이다.
    호출 예시: spots = load_bundled_spots()
    """
    return [
        AwardShop(
            row["title"], row["address"], float(row["latitude"]), float(row["longitude"]), row["place_kind"],
            {award: {"asOf": as_of, "concepts": row[award].split("|")} for award, as_of in SPOT_AS_OF.items() if row[award]},
            category_code=row["category"], aliases=tuple(filter(None, row["aliases"].split("|"))),
        )
        for row in _read_spot_rows()
    ]


def merge_entries(entries: Iterable[AwardEntry]) -> list[AwardShop]:
    """
    입력: 여러 자료의 가게. 좌표가 없는 것은 뺀다.
    출력: 같은 가게를 하나로 모은 목록.
    역할: 주소와 이름이 맞거나, 이름이 완전히 같고 아주 가까운 곳을 같은 가게로 본다.
    호출 예시: shops = merge_entries([*load_bundled_entries(), *century_entries])
    """
    shops: list[AwardShop] = []
    by_address: dict[AddressKey, list[AwardShop]] = {}
    by_name: dict[str, list[AwardShop]] = {}
    for entry in sorted(entries, key=lambda item: AWARD_ORDER.index(item.award)):
        if entry.latitude is None or entry.longitude is None:
            continue
        key, name = parse_road_address(entry.address), normalize_store_name(entry.title)
        shop = next((item for item in by_address.get(key, []) if is_similar_store(item.title, entry.title)), None) \
            or next((item for item in by_name.get(name, []) if meters_between(item, entry) <= SAME_NAME_METERS), None)
        if shop is None:
            shop = AwardShop(entry.title, entry.address, entry.latitude, entry.longitude, entry.place_kind, {})
            shops.append(shop)
            by_name.setdefault(name, []).append(shop)
            if key is not None:
                by_address.setdefault(key, []).append(shop)
        shop.awards.setdefault(entry.award, entry.detail)
    return shops


def link_places(shops: list[AwardShop], places: Iterable[TourPlaceCandidate]) -> None:
    """
    입력: 가게 목록, 관광공사 장소 전체.
    출력: 없음. 같은 곳이면 가게에 관광공사 contentId를 적는다.
    역할: 관광공사에도 있는 가게는 그 장소와 퀘스트에 표시만 붙이고 새로 만들지 않는다.
    호출 예시: link_places(shops, places)
    """
    by_address: dict[AddressKey, list[TourPlaceCandidate]] = {}
    by_name: dict[str, list[TourPlaceCandidate]] = {}
    for place in places:
        by_name.setdefault(normalize_store_name(place.title), []).append(place)
        if (key := parse_road_address(place.address)) is not None:
            by_address.setdefault(key, []).append(place)
    for shop in shops:
        place = next(
            (item for item in by_address.get(parse_road_address(shop.address), []) if is_same_store(item.title, shop.title)), None,
        ) or next(
            (item for item in by_name.get(normalize_store_name(shop.title), []) if meters_between(item, shop) <= SAME_NAME_METERS), None,
        )
        shop.place_content_id = place.content_id if place is not None else None


def normalize_spot_name(name: str) -> str:
    """
    입력: 관광지 이름.
    출력: 괄호, 공백, 기호와 앞의 "대전"을 뗀 비교용 이름.
    역할: "대전 오월드"와 "오월드", "도산서원(대전)"과 "도산서원"을 같은 글자로 만든다.
    호출 예시: normalize_spot_name("대전 오월드") == "오월드"
    """
    return CITY_PREFIX_PATTERN.sub("", normalize_store_name(name))


def link_spots(spots: list[AwardShop], places: Iterable[TourPlaceCandidate]) -> None:
    """
    입력: 책자에 실린 관광지, 관광공사 장소 전체.
    출력: 없음. 같은 곳이면 관광지에 관광공사 contentId를 적는다.
    역할: 이미 있는 관광지에는 표시만 붙인다. 이름이 같은 곳을 먼저 찾고, 없으면 한쪽 이름으로 시작하는 가까운 곳을 찾는다.
          "장태산 가든"처럼 이름만 빌린 음식점과 가게는 이름이 똑같을 때만 잇고, 숙소와 축제는 잇지 않는다.
    호출 예시: link_spots(spots, places)
    """
    candidates = [
        (normalize_spot_name(place.title), place) for place in places if place.place_kind not in ("stay", "festival")
    ]
    # 변수 의미: 이름이 똑같은 관광지에 먼저 이어진 장소다. 이름만 비슷한 다른 관광지가 가져가지 않게 한다.
    taken: set[str] = set()
    names = {spot.shop_id: [normalize_spot_name(name) for name in (spot.title, *spot.aliases)] for spot in spots}
    for spot in spots:
        same = [place for name, place in candidates if name in names[spot.shop_id] and meters_between(place, spot) <= SAME_SPOT_METERS]
        nearest = min(same, key=lambda place: meters_between(place, spot), default=None)
        spot.place_content_id = nearest.content_id if nearest else None
        taken.update(place.content_id for place in same)
    for spot in spots:
        if spot.place_content_id is None:
            similar = [
                place for name, place in candidates
                if place.content_id not in taken and place.category_code != "market" and len(name) >= 3
                and meters_between(place, spot) <= NEAR_SPOT_METERS
                and any(name.startswith(own) or own.startswith(name) for own in names[spot.shop_id])
            ]
            nearest = min(similar, key=lambda place: meters_between(place, spot), default=None)
            spot.place_content_id = nearest.content_id if nearest else None


def split_awards(shops: Iterable[AwardShop], award: str) -> list[AwardEntry]:
    """
    입력: 지난번에 저장한 가게, 추천·인증 종류.
    출력: 그 종류를 받은 가게만 다시 한 줄씩 나눈 목록.
    역할: API 하나가 실패한 날에도 그 인증만 지난 결과로 채운다.
    호출 예시: entries = split_awards(repository.list_award_shops(), "century")
    """
    return [
        AwardEntry(award, shop.title, shop.address, shop.awards[award], shop.latitude, shop.longitude, shop.place_kind)
        for shop in shops if award in shop.awards
    ]


def locate(entry: AwardEntry, coordinates: dict[str, tuple[float, float] | None]) -> AwardEntry:
    """
    입력: 가게, 주소별 좌표.
    출력: 좌표를 채운 가게. 좌표를 모르면 받은 그대로.
    역할: 주소로 찾은 좌표를 옮겨 적는다.
    호출 예시: entry = locate(entry, {"대전광역시 중구 중교로 45-5": (36.32, 127.42)})
    """
    found = coordinates.get(address_text(entry.address))
    return replace(entry, latitude=found[0], longitude=found[1]) if found else entry
