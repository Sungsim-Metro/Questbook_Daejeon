# 전국 온누리상품권 가맹점 목록과 관광지를 대조한다.
#
# 가게는 온통대전과 같은 기준(건물과 상호가 모두 일치)으로, 전통시장과 상점가는 소속 시장명으로 찾는다.
from __future__ import annotations

import csv
from collections.abc import Iterable
from dataclasses import dataclass, field
import gzip
from pathlib import Path
import re

from questbook_api.domain.models import TourPlaceCandidate
from questbook_api.domain.ontong import (
    DATA_DIRECTORY, AddressKey, is_same_store, normalize_store_name, parse_road_address,
)


# 변수 의미: 지번주소에서도 구를 읽는다. 이름이 같은 다른 구의 시장과 섞이지 않게 한다.
DISTRICT_PATTERN = re.compile(r"^\s*대전(?:광역시|시)?\s+([가-힣]+구)(?:\s|$)")
# 변수 의미: 시장 이름 앞에 붙기도 하고 빠지기도 하는 지역 표기다.
CITY_PREFIX_PATTERN = re.compile(r"^대전(?:광역시|시)?(?=.{3,})")
# 변수 의미: "중앙시장활성화구역", "역전시장 상점가"처럼 시장 이름 뒤에 붙은 행정 구분이다.
# "노은역 골목형상점가"를 노은역과 짝짓지 않도록 시장·상가로 끝나는 이름에서만 뗀다.
MARKET_SUFFIX_PATTERN = re.compile(r"(?<=시장|상가)(?:상권)?(?:활성화구역|상점가)$")
# 변수 의미: scripts/update_onnuri_merchants.py가 만드는 대전 가맹점 자료다. 이름에 기준일이 들어간다.
DATA_FILE_PATTERN = re.compile(r"onnuri_merchants_(\d{4})(\d{2})(\d{2})\.csv\.gz")


@dataclass(frozen=True)
class OnnuriMerchant:
    """
    입력: 가맹점 목록의 한 행.
    출력: 대조에 쓰는 값만 담은 불변 객체.
    역할: 상호·주소·소속 시장과 받을 수 있는 상품권 형태를 묶는다.
    호출 예시: OnnuriMerchant("가게", "대전 동구 대전로 1", "중앙시장", True, False)
    """

    name: str
    address: str
    market_name: str
    accepts_paper: bool
    accepts_digital: bool


@dataclass(frozen=True)
class OnnuriMatch:
    """
    입력: 관광지 한 곳의 대조 결과.
    출력: 저장할 값을 담은 불변 객체.
    역할: 가게이면 market_merchants가 0이고, 시장이면 그 안의 가맹점 수다.
    호출 예시: OnnuriMatch("중앙시장", True, True, 120)
    """

    matched_name: str
    accepts_paper: bool
    accepts_digital: bool
    market_merchants: int = 0


def normalize_market_name(name: str) -> str:
    """
    입력: 관광지 이름 또는 소속 시장명.
    출력: 지역 표기, 괄호, 공백, 행정 구분을 없앤 비교용 이름.
    역할: "대전 중앙시장"과 "중앙시장활성화구역", "문창전통시장"과 "문창시장"을 같은 글자로 만든다.
    호출 예시: normalize_market_name("대전 중앙시장") == "중앙시장"
    """
    text = CITY_PREFIX_PATTERN.sub("", normalize_store_name(name))
    return MARKET_SUFFIX_PATTERN.sub("", text).replace("전통시장", "시장")


def read_district(address: str) -> str:
    """
    입력: 대전 주소(도로명 또는 지번).
    출력: 구 이름. 읽지 못하면 빈 문자열.
    역할: 시장 이름을 같은 구 안에서만 비교하게 한다.
    호출 예시: read_district("대전광역시 동구 중동 31-1") == "동구"
    """
    matched = DISTRICT_PATTERN.match(address or "")
    return matched[1] if matched else ""


@dataclass
class OnnuriDirectory:
    """
    입력: 자료 기준일과 대전 가맹점 목록.
    출력: 관광지에서 온누리상품권을 쓸 수 있는지 답하는 색인.
    역할: 가맹점을 건물별, 시장별로 묶는다.
    호출 예시: directory = OnnuriDirectory.from_merchants("2026-10-31", merchants)
    """

    # 변수 의미: 자료 기준일(YYYY-MM-DD)이다.
    as_of: str
    # 변수 의미: 건물 키별 가맹점이다.
    by_address: dict[AddressKey, list[OnnuriMerchant]] = field(default_factory=dict)
    # 변수 의미: (구, 비교용 시장 이름)별 가맹점이다.
    by_market: dict[tuple[str, str], list[OnnuriMerchant]] = field(default_factory=dict)

    @classmethod
    def from_merchants(cls, as_of: str, merchants: Iterable[OnnuriMerchant]) -> OnnuriDirectory:
        """
        입력: 기준일과 가맹점 반복자.
        출력: 건물별·시장별 색인.
        역할: 종이와 디지털을 모두 받지 않는 행은 쓸 수 없는 가게이므로 뺀다.
        호출 예시: OnnuriDirectory.from_merchants("2026-10-31", [merchant])
        """
        directory = cls(as_of)
        for merchant in merchants:
            if not (merchant.accepts_paper or merchant.accepts_digital):
                continue
            key, district = parse_road_address(merchant.address), read_district(merchant.address)
            if key is not None and merchant.name:
                directory.by_address.setdefault(key, []).append(merchant)
            market = normalize_market_name(merchant.market_name)
            if district and len(market) >= 2:
                directory.by_market.setdefault((district, market), []).append(merchant)
        return directory

    def find(self, place: TourPlaceCandidate) -> OnnuriMatch | None:
        """
        입력: 주소가 있는 관광지 후보.
        출력: 대조 결과. 없거나 확실하지 않으면 None.
        역할: 시장 전체인지 먼저 보고, 아니면 같은 건물의 같은 가게를 찾는다.
        호출 예시: match = directory.find(place)
        """
        market = self.by_market.get((read_district(place.address), normalize_market_name(place.title)))
        if market:
            return OnnuriMatch(
                min(item.market_name for item in market),
                any(item.accepts_paper for item in market),
                any(item.accepts_digital for item in market),
                len(market),
            )
        key = parse_road_address(place.address)
        candidates = self.by_address.get(key, []) if key is not None else []
        target = normalize_store_name(place.title)
        # 이름이 완전히 같은 가맹점을 먼저 고르고, 순서를 고정해 매일 같은 결과를 낸다.
        found = min(
            (item for item in candidates if is_same_store(place.title, item.name)),
            key=lambda item: (normalize_store_name(item.name) != target, len(item.name), item.name),
            default=None,
        )
        return None if found is None else OnnuriMatch(found.name, found.accepts_paper, found.accepts_digital)


def load_onnuri_directory(directory: Path = DATA_DIRECTORY) -> OnnuriDirectory | None:
    """
    입력: 자료가 들어 있는 폴더.
    출력: 가장 최근 기준일의 색인. 자료가 없으면 None.
    역할: API를 쓸 수 없을 때 앱에 넣어 둔 대전 가맹점 자료를 대신 쓴다.
    호출 예시: directory = load_onnuri_directory()
    """
    files = sorted(path for path in directory.glob("onnuri_merchants_*.csv.gz") if DATA_FILE_PATTERN.fullmatch(path.name))
    if not files:
        return None
    as_of = "-".join(DATA_FILE_PATTERN.fullmatch(files[-1].name).groups())
    with gzip.open(files[-1], "rt", encoding="utf-8", newline="") as source:
        return OnnuriDirectory.from_merchants(as_of, (
            OnnuriMerchant(row["name"], row["address"], row["market"], row["paper"] == "Y", row["digital"] == "Y")
            for row in csv.DictReader(source)
        ))
