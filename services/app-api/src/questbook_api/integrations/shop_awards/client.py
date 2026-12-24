# 전국 백년가게와 착한가격업소 목록을 공공데이터포털 API에서 받아 대전의 먹을 곳만 남긴다.
from __future__ import annotations

from collections.abc import Callable
import html
import re
from threading import Event
from typing import Any

from questbook_api.domain.place_kind import classify_place_kind
from questbook_api.domain.shop_awards import NON_FOOD_PATTERN, AwardEntry, clean_title
from questbook_api.integrations.ontong.client import OntongApiError, fetch_dataset


# 변수 의미: 착한가격업소의 업종 가운데 먹을 곳이다. 미용실과 세탁소는 뺀다.
FOOD_BUSINESSES = {"한식", "중식", "일식", "양식", "베이커리", "기타요식업"}
# 변수 의미: 이름에 카페라고 적지 않은 곳도 대표 메뉴로 알아보는 말이다.
CAFE_MENU_PATTERN = re.compile(r"아메리카노|커피")
# 변수 의미: 착한가격업소 자료에 있는 메뉴 열의 수다.
MENU_COLUMNS = 4


def _text(row: dict[str, Any], name: str) -> str:
    """
    입력: 자료의 한 행, 열 이름.
    출력: 앞뒤와 겹친 빈칸, HTML 표기를 정리한 글자.
    역할: "caf&eacute;"처럼 섞여 들어온 표기를 화면에 그대로 내보내지 않는다.
    호출 예시: name = _text(row, "업소명")
    """
    return re.sub(r"\s+", " ", html.unescape(str(row.get(name) or ""))).strip()


def read_century_shop(row: dict[str, Any]) -> AwardEntry | None:
    """
    입력: 백년가게 목록의 한 행.
    출력: 대전의 먹을 곳. 다른 지역이거나 음식을 팔지 않으면 None.
    역할: 업종 열이 없어 이름으로 도매점과 이용원 등을 뺀다.
    호출 예시: entry = read_century_shop({"업체명": "진로집", "업체주소": "대전 중구 중교로 45-5(대흥동)"})
    """
    name, address = _text(row, "업체명"), _text(row, "업체주소")
    if not name or not re.match(r"대전(?:광역시|시)?\s", address) or NON_FOOD_PATTERN.search(name):
        return None
    title = clean_title(name)
    return AwardEntry("century", title, address, place_kind=classify_place_kind("market", title, "39"))


def read_good_price_shop(row: dict[str, Any]) -> AwardEntry | None:
    """
    입력: 착한가격업소 목록의 한 행.
    출력: 대전의 먹을 곳과 메뉴. 다른 지역이거나 음식점이 아니면 None.
    역할: 가격이 숫자로 적힌 메뉴만 남겨 얼마인지 바로 보여 준다.
    호출 예시: entry = read_good_price_shop(row)
    """
    business, name, address = _text(row, "업종"), _text(row, "업소명"), _text(row, "주소")
    if not _text(row, "시도").startswith("대전") or business not in FOOD_BUSINESSES or not name or not address:
        return None
    if not address.startswith("대전"):
        address = f"대전광역시 {_text(row, '시군')} {address}"
    title = clean_title(name)
    menus = []
    for index in range(1, MENU_COLUMNS + 1):
        menu, price = _text(row, f"메뉴{index}"), re.sub(r"[,\s원]", "", _text(row, f"가격{index}"))
        if menu and price.isdigit() and int(price) > 0:
            menus.append({"name": menu, "price": int(price)})
    kind = "bread" if business == "베이커리" else classify_place_kind("market", title, "39")
    if kind == "food" and CAFE_MENU_PATTERN.search(_text(row, "메뉴1")):
        kind = "cafe"
    return AwardEntry("goodprice", title, address, {"menus": menus} if menus else {}, place_kind=kind)


# 변수 의미: 추천·인증 종류별 공공데이터포털 자료 번호와 한 행을 읽는 함수다.
AWARD_DATASETS: dict[str, tuple[str, Callable[[dict[str, Any]], AwardEntry | None]]] = {
    "century": ("15132695/v1", read_century_shop),
    "goodprice": ("3045247/v1", read_good_price_shop),
}


def fetch_award_entries(award: str, service_key: str, stop_event: Event | None = None) -> list[AwardEntry] | None:
    """
    입력: 추천·인증 종류, 공공데이터포털 서비스 키, 종료 이벤트.
    출력: 기준일을 적은 대전 가게 목록. 키가 없으면 None. 끝까지 받지 못하면 OntongApiError.
    역할: 열 이름이 바뀌어 한 곳도 읽지 못했을 때 기존 표시를 모두 지우지 않도록 오류로 본다.
    호출 예시: entries = fetch_award_entries("century", os.getenv("TOURAPI_SERVICE_KEY", ""))
    """
    namespace, read_row = AWARD_DATASETS[award]
    fetched = fetch_dataset(namespace, service_key, read_row, stop_event)
    if fetched is None:
        return None
    as_of, entries = fetched
    if not entries:
        raise OntongApiError("no daejeon rows")
    for entry in entries:
        entry.detail["asOf"] = as_of
    return entries
