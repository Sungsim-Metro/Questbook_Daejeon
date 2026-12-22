# 대전시 온통대전 가맹점 목록과 관광지를 도로명주소·상호명으로 대조한다.
#
# 틀린 표시는 관광객을 쓸 수 없는 가게로 보내므로, 애매하면 표시하지 않는 쪽을 고른다.
# 주소(구·도로명·건물번호)와 상호가 모두 맞아야 가맹점으로 본다.
from __future__ import annotations

import csv
from collections.abc import Iterable
from dataclasses import dataclass, field
import gzip
from pathlib import Path
import re

from questbook_api.domain.models import TourPlaceCandidate


# 변수 의미: scripts/update_ontong_merchants.py가 만드는 가맹점 자료 위치다. 이름에 기준일이 들어간다.
DATA_DIRECTORY = Path(__file__).resolve().parent.parent / "data"
DATA_FILE_PATTERN = re.compile(r"ontong_merchants_(\d{4})(\d{2})(\d{2})\.csv\.gz")

# 변수 의미: 구, 도로명, 건물 본번, 부번을 읽는다. "대종로480번길 15"의 480은 건물번호가 아니다.
ROAD_ADDRESS_PATTERN = re.compile(
    r"^\s*대전(?:광역시|시)?\s+([가-힣]+구)\s+"
    r"([가-힣][가-힣0-9·.]*?(?:로|길)(?:\s*\d+번?[가-힣]?길)?)\s*"
    r"(\d+)(?:\s*-\s*(\d+))?(?!\d|\s*번?[가-힣]?길)"
)
# 변수 의미: 상호 비교에서 뜻이 없는 법인 표기다.
CORPORATE_PATTERN = re.compile(r"주식회사|유한회사|유한책임회사|합자회사|협동조합|\((?:주|유|사|합|재|즈)\)|㈜")
# 변수 의미: 같은 상호로 보아도 되는 지점 표기다. "음식점"을 자르지 않도록 띄어 쓴 경우만 뗀다.
BRANCH_PATTERN = re.compile(r"(?:\s+\S{1,8}점|\s*(?:본점|본관|직영점))\s*$")
# 변수 의미: 상호 뒤에 덧붙은 괄호 설명이다.
NOTE_PATTERN = re.compile(r"\([^)]*\)|\[[^\]]*\]")
# 변수 의미: 여러 매장이 함께 있는 곳이다. 입점 매장 하나가 가맹점이어도 전체가 가맹점은 아니다.
SHARED_BUILDING_KEYWORDS = (
    "백화점", "아울렛", "아웃렛", "시장", "상가", "몰", "마트", "면세점", "터미널", "역", "타워", "플라자",
    "공원", "박물관", "미술관", "과학관", "수목원", "센터", "거리", "골목", "마을", "대학교", "휴게소",
    "호텔", "리조트", "경기장", "파크", "엑스포",
)
# 변수 의미: 포함 관계만으로 같은 가게라고 볼 수 있는 가장 짧은 상호 길이다.
MIN_CONTAINED_NAME_LENGTH = 3

AddressKey = tuple[str, str, int, int]


def parse_road_address(address: str) -> AddressKey | None:
    """
    입력: 대전 도로명주소.
    출력: (구, 도로명, 본번, 부번). 지번주소이거나 읽지 못하면 None.
    역할: 띄어쓰기, 층·호, 괄호 안 동 이름이 달라도 같은 건물을 같은 키로 만든다.
    호출 예시: parse_road_address("대전 중구 대종로480번길 15, 1층") == ("중구", "대종로480번길", 15, 0)
    """
    matched = ROAD_ADDRESS_PATTERN.match(address or "")
    if matched is None:
        return None
    district, road, main_number, sub_number = matched.groups()
    return district, re.sub(r"\s+", "", road), int(main_number), int(sub_number or 0)


def normalize_store_name(name: str, *, drop_branch: bool = False) -> str:
    """
    입력: 상호명 또는 관광지 이름, 지점 표기를 뗄지 여부.
    출력: 법인 표기, 괄호 설명, 공백, 기호를 없앤 비교용 이름.
    역할: "(주)성심당 본점"과 "성심당본점"을 같은 글자로 만든다.
    호출 예시: normalize_store_name("(주)성심당 본점") == "성심당본점"
    """
    text = CORPORATE_PATTERN.sub(" ", name or "")
    # 괄호를 지우면 아무것도 남지 않는 이름은 괄호 안 글자를 쓴다.
    without_note = NOTE_PATTERN.sub(" ", text)
    text = without_note if without_note.strip() else text
    if drop_branch:
        text = BRANCH_PATTERN.sub("", text)
    return "".join(char for char in text.lower() if char.isalnum())


def is_same_store(place_title: str, merchant_name: str) -> bool:
    """
    입력: 관광지 이름과 같은 건물에 등록된 가맹점 상호.
    출력: 같은 가게로 볼 수 있는지 여부.
    역할: 이름이 같거나, 지점 표기만 다르거나, 상호 앞뒤에 다른 말이 붙은 경우만 인정한다.
    호출 예시: is_same_store("성심당 본점", "성심당") is True
    """
    place, merchant = normalize_store_name(place_title), normalize_store_name(merchant_name)
    if len(place) < 2 or len(merchant) < 2:
        return False
    if place == merchant:
        return True
    if any(keyword in place_title for keyword in SHARED_BUILDING_KEYWORDS):
        return False
    place_base = normalize_store_name(place_title, drop_branch=True)
    merchant_base = normalize_store_name(merchant_name, drop_branch=True)
    if len(place_base) >= 2 and place_base == merchant_base:
        return True
    shorter, longer = sorted((place_base or place, merchant_base or merchant), key=len)
    return len(shorter) >= MIN_CONTAINED_NAME_LENGTH and (longer.startswith(shorter) or longer.endswith(shorter))


@dataclass
class OntongDirectory:
    """
    입력: 자료 기준일과 (상호, 주소) 목록.
    출력: 관광지가 가맹점인지 답하는 색인.
    역할: 전체 목록을 건물별로 묶어 관광지마다 같은 건물의 가맹점만 비교한다.
    호출 예시: directory = OntongDirectory.from_rows("2026-11-06", rows)
    """

    # 변수 의미: 대전시가 밝힌 자료 기준일(YYYY-MM-DD)이다.
    as_of: str
    # 변수 의미: 건물 키별 가맹점 상호 집합이다.
    names_by_address: dict[AddressKey, set[str]] = field(default_factory=dict)

    @classmethod
    def from_rows(cls, as_of: str, rows: Iterable[tuple[str, str]]) -> OntongDirectory:
        """
        입력: 기준일과 (상호, 주소) 반복자.
        출력: 건물별 색인.
        역할: 도로명주소를 읽지 못한 행은 대조할 수 없으므로 뺀다.
        호출 예시: OntongDirectory.from_rows("2026-11-06", [("성심당", "대전 중구 대종로480번길 15")])
        """
        directory = cls(as_of)
        for name, address in rows:
            key = parse_road_address(address)
            if key is not None and name.strip():
                directory.names_by_address.setdefault(key, set()).add(name.strip())
        return directory

    def find_merchant(self, place: TourPlaceCandidate) -> str | None:
        """
        입력: 주소가 있는 관광지 후보.
        출력: 같은 가게로 확인된 가맹점 상호. 없거나 확실하지 않으면 None.
        역할: 어떤 상호와 짝지었는지 남겨 사람이 나중에 확인할 수 있게 한다.
        호출 예시: merchant = directory.find_merchant(place)
        """
        key = parse_road_address(place.address)
        candidates = self.names_by_address.get(key, set()) if key is not None else set()
        matched = [name for name in candidates if is_same_store(place.title, name)]
        # 이름이 완전히 같은 가맹점을 먼저 고르고, 순서를 고정해 매일 같은 결과를 낸다.
        target = normalize_store_name(place.title)
        return min(matched, key=lambda name: (normalize_store_name(name) != target, len(name), name), default=None)


def load_ontong_directory(directory: Path = DATA_DIRECTORY) -> OntongDirectory | None:
    """
    입력: 자료가 들어 있는 폴더.
    출력: 가장 최근 기준일의 색인. 자료가 없으면 None.
    역할: 분기마다 새 파일이 들어오면 코드 수정 없이 최신 자료를 쓴다.
    호출 예시: directory = load_ontong_directory()
    """
    files = sorted(path for path in directory.glob("ontong_merchants_*.csv.gz") if DATA_FILE_PATTERN.fullmatch(path.name))
    if not files:
        return None
    as_of = "-".join(DATA_FILE_PATTERN.fullmatch(files[-1].name).groups())
    with gzip.open(files[-1], "rt", encoding="utf-8", newline="") as source:
        return OntongDirectory.from_rows(as_of, ((row["name"], row["address"]) for row in csv.DictReader(source)))
