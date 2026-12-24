# 행정안전부 식품 영업 허가 자료(일반음식점, 휴게음식점, 제과점)를 공공데이터포털 API에서 찾는다.
#
# 자료마다 따로 활용신청을 해야 한다. 요청 주소에 인증키가 들어가므로 오류 문구에 주소를 남기지 않는다.
from __future__ import annotations

import json
import re
from typing import Any
from urllib.parse import urlencode
from urllib.request import urlopen

from questbook_api.domain.shop_license import STATE_BY_CODE, ShopLicense
from questbook_api.integrations.tourapi.client import normalize_service_key


SERVICE_ROOT = "https://apis.data.go.kr/1741000"
# 변수 의미: 먹을 곳이 받는 세 가지 영업 허가의 서비스 이름이다.
LICENSE_SERVICES = ("general_restaurants", "rest_cafes", "bakeries")
UPSTREAM_TIMEOUT_SECONDS = 10
# 변수 의미: 한 번에 받을 행 수와 최대 쪽수다. 백화점처럼 이보다 많으면 일부만 본 셈이라 판단하지 않는다.
PAGE_SIZE = 100
MAX_PAGES = 5


class ShopLicenseError(RuntimeError):
    """
    입력: 고정된 안내 문구.
    출력: 영업 허가 자료를 받지 못했음을 알리는 예외.
    역할: 받지 못한 것과 "허가가 없음"을 구분하고, 인증키가 든 주소가 새지 않게 한다.
    호출 예시: raise ShopLicenseError("request failed")
    """


class TooManyLicenses(ShopLicenseError):
    """
    입력: 고정된 안내 문구.
    출력: 한 주소나 이름에 허가가 너무 많음을 알리는 예외.
    역할: 서비스 장애와 구분해, 그 가게만 건너뛰고 나머지는 계속 확인하게 한다.
    호출 예시: raise TooManyLicenses("too many rows")
    """


def _day(value: Any) -> str:
    """
    입력: "20260302" 또는 "2026-03-02" 같은 날짜.
    출력: "2026-03-02". 날짜가 아니면 빈 문자열.
    역할: 자료마다 다른 날짜 표기를 맞춘다.
    호출 예시: _day("20260302") == "2026-03-02"
    """
    digits = re.sub(r"\D", "", str(value or ""))[:8]
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:]}" if len(digits) == 8 and digits > "19000101" else ""


def read_license(row: dict[str, Any]) -> ShopLicense | None:
    """
    입력: 응답의 한 행.
    출력: 영업 허가. 도로명주소가 없거나 모르는 상태면 None.
    역할: 필요한 열만 고른다.
    호출 예시: item = read_license({"BPLC_NM": "진로집", "SALS_STTS_CD": "01", ...})
    """
    if "BPLC_NM" not in row or "SALS_STTS_CD" not in row or "ROAD_NM_ADDR" not in row:
        raise ShopLicenseError("unexpected columns")
    state = STATE_BY_CODE.get(str(row["SALS_STTS_CD"] or "").strip().zfill(2))
    title, address = str(row["BPLC_NM"] or "").strip(), str(row["ROAD_NM_ADDR"] or "").strip()
    if state is None or not title or not address:
        return None
    return ShopLicense(
        title, address, state, _day(row.get("LCPMT_YMD")), _day(row.get("CLSBIZ_YMD")),
        _day(row.get("TCBIZ_BGNG_YMD")), _day(row.get("TCBIZ_END_YMD")) or _day(row.get("ROPNBIZ_YMD")),
    )


class ShopLicenseClient:
    """
    입력: 공공데이터포털 서비스 키.
    출력: 주소나 이름으로 영업 허가를 찾는 클라이언트.
    역할: 세 업종을 모두 찾아야 "허가가 없다"고 말할 수 있으므로 하나라도 실패하면 예외로 알린다.
    호출 예시: client = ShopLicenseClient(os.getenv("TOURAPI_SERVICE_KEY", ""))
    """

    def __init__(self, service_key: str) -> None:
        self._service_key = normalize_service_key(service_key)

    def is_configured(self) -> bool:
        """
        입력: 없음.
        출력: 키가 있는지 여부.
        역할: 키가 없는 개발 환경에서 부르지 않게 한다.
        호출 예시: client.is_configured()
        """
        return bool(self._service_key)

    def _search(self, service: str, conditions: dict[str, str]) -> list[ShopLicense]:
        """
        입력: 서비스 이름, 찾을 조건.
        출력: 찾은 영업 허가.
        역할: 응답 모양을 확인하고, 다 받지 못했으면 예외로 알린다.
        호출 예시: found = self._search("bakeries", {"cond[BPLC_NM::LIKE]": "성심당"})
        """
        found: list[dict[str, Any]] = []
        for page in range(1, MAX_PAGES + 1):
            query = urlencode({
                "serviceKey": self._service_key, "pageNo": page, "numOfRows": PAGE_SIZE, "returnType": "json", **conditions,
            })
            try:
                with urlopen(f"{SERVICE_ROOT}/{service}/info?{query}", timeout=UPSTREAM_TIMEOUT_SECONDS) as response:
                    body = json.loads(response.read().decode("utf-8"))["response"]["body"]
                total = int(body["totalCount"])
                items = body.get("items") or {}
                rows = items.get("item", []) if isinstance(items, dict) else items
                found.extend([rows] if isinstance(rows, dict) else rows)
            except (OSError, ValueError, KeyError, TypeError, AttributeError):
                raise ShopLicenseError("request failed") from None
            if len(found) >= total:
                return [item for row in found if (item := read_license(row)) is not None]
            if not rows:
                raise ShopLicenseError("incomplete rows")
        raise TooManyLicenses("too many rows")

    def find_at(self, address: str) -> list[ShopLicense]:
        """
        입력: "대전광역시 중구 중교로 45-5" 모양의 도로명주소.
        출력: 그 주소로 시작하는 곳의 영업 허가.
        역할: 가게가 아직 그 자리에서 영업하는지 확인한다.
        호출 예시: found = client.find_at("대전광역시 중구 중교로 45-5")
        """
        return [item for service in LICENSE_SERVICES for item in self._search(service, {"cond[ROAD_NM_ADDR::LIKE]": address})]

    def find_named(self, title: str) -> list[ShopLicense]:
        """
        입력: 가게 이름.
        출력: 대전에서 그 이름이 들어간 영업 허가.
        역할: 문을 닫은 가게가 다른 곳으로 옮겼는지 확인한다.
        호출 예시: found = client.find_named("진로집")
        """
        conditions = {"cond[BPLC_NM::LIKE]": title, "cond[ROAD_NM_ADDR::LIKE]": "대전광역시"}
        return [item for service in LICENSE_SERVICES for item in self._search(service, conditions)]
