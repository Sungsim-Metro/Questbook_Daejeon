# 영업 허가 자료로 영업, 휴업, 폐업, 이전을 판단하고 저장하는 흐름을 검증한다.
from __future__ import annotations

from datetime import date
import io
import json

import pytest

from questbook_api import catalog_sync
from questbook_api.domain.models import TourPlaceCandidate
from questbook_api.domain.shop_license import ShopLicense, judge_shop
from questbook_api.integrations.shop_license import client as license_client
from questbook_api.integrations.shop_license.client import ShopLicenseClient, ShopLicenseError, TooManyLicenses, read_license
from test_catalog_integration import repository  # noqa: F401

TODAY = date(2026, 12, 24)
HERE = "대전광역시 중구 중교로 45-5"
THERE = "대전광역시 서구 둔산로 100, 1층 (둔산동)"


def judge(*licenses: ShopLicense, title: str = "진로집"):
    return judge_shop(title, HERE, licenses, TODAY)


def test_one_open_license_means_open() -> None:
    closed = ShopLicense("진로집", HERE, "closed", "1990-01-01", "2020-01-01")
    assert judge(closed, ShopLicense("진로집", f"{HERE} (대흥동)", "open", "2020-01-02")) == {"code": "open"}
    # 법인 이름이 섞인 허가도 같은 가게로 보아 폐업으로 잘못 알리지 않는다.
    assert judge(ShopLicense("성심당", HERE, "closed", "", "2020-01-01"), ShopLicense("로쏘(주)성심당은행점", HERE, "open"), title="성심당") == {"code": "open"}
    assert judge(ShopLicense("진로집", HERE, "open", "2027-01-10")) == {"code": "opening", "date": "2027-01-10"}


def test_reports_paused_closed_and_moved() -> None:
    assert judge(ShopLicense("진로집", HERE, "paused", "", "", "2026-12-01", "2027-01-31")) == {
        "code": "paused", "date": "2026-12-01", "until": "2027-01-31",
    }
    closed = ShopLicense("진로집", HERE, "closed", "1990-01-01", "2026-03-02")
    assert judge(closed) == {"code": "closed", "date": "2026-03-02"}
    assert judge(closed, ShopLicense("진로집", THERE, "open", "2026-02-10")) == {"code": "moved", "address": THERE, "date": "2026-03-02"}
    # 오래전부터 있던 같은 이름의 다른 가게나 후보가 둘이면 옮겼다고 하지 않는다.
    assert judge(closed, ShopLicense("진로집", THERE, "open", "2001-02-10"))["code"] == "closed"
    other = ShopLicense("진로집", "대전광역시 동구 대전로 1", "open", "2026-03-10")
    assert judge(closed, ShopLicense("진로집", THERE, "open", "2026-02-10"), other)["code"] == "closed"


def test_says_nothing_without_evidence() -> None:
    assert judge() is None
    assert judge(ShopLicense("이웃집", HERE, "closed", "", "2020-01-01")) is None
    assert judge(ShopLicense("진로집", THERE, "open", "2026-02-10")) is None
    assert judge(ShopLicense("토종칼국수", THERE, "open"), title="토종칼국수") == {"code": "mayHaveMoved", "address": THERE}


def answer(rows: list[dict], total: int | None = None) -> io.BytesIO:
    body = {"items": {"item": rows}, "totalCount": len(rows) if total is None else total}
    return io.BytesIO(json.dumps({"response": {"header": {"resultCode": "0"}, "body": body}}).encode())


def row(title: str = "진로집", state: str = "03") -> dict:
    return {"BPLC_NM": title, "ROAD_NM_ADDR": HERE, "SALS_STTS_CD": state, "LCPMT_YMD": "1990-01-01", "CLSBIZ_YMD": "20260302"}


def test_client_reads_every_kind_of_license_and_hides_the_key(monkeypatch) -> None:
    urls: list[str] = []
    monkeypatch.setattr(license_client, "urlopen", lambda url, timeout: urls.append(url) or answer([row()]))
    found = ShopLicenseClient("secret").find_at(HERE)
    assert [url.split("/")[4] for url in urls] == ["general_restaurants", "rest_cafes", "bakeries"]
    assert found[0] == ShopLicense("진로집", HERE, "closed", "1990-01-01", "2026-03-02")

    def fail(url, timeout):
        raise OSError(url)

    monkeypatch.setattr(license_client, "urlopen", fail)
    with pytest.raises(ShopLicenseError) as error:
        ShopLicenseClient("secret").find_at(HERE)
    assert "secret" not in str(error.value) and error.value.__cause__ is None
    monkeypatch.setattr(license_client, "urlopen", lambda url, timeout: answer([row()], total=9999))
    with pytest.raises(TooManyLicenses):
        ShopLicenseClient("secret").find_at(HERE)
    with pytest.raises(ShopLicenseError):
        read_license({"사업장명": "진로집"})


class FakeLicenses:
    """주소와 이름으로 정해 둔 허가를 돌려주는 클라이언트다."""

    def __init__(self, licenses: list[ShopLicense], broken: bool = False) -> None:
        self.licenses, self.broken = licenses, broken

    def is_configured(self) -> bool:
        return True

    def find_at(self, address: str) -> list[ShopLicense]:
        if self.broken:
            raise ShopLicenseError("request failed")
        return [item for item in self.licenses if item.address.startswith(address)]

    def find_named(self, title: str) -> list[ShopLicense]:
        return [item for item in self.licenses if title in item.title]


def test_sync_saves_status_and_keeps_it_when_the_api_fails(repository) -> None:  # noqa: F811
    place = TourPlaceCandidate("1", "진로집", 36.3, 127.4, "market", "", "", None, "t", content_type_id="39", address=HERE)
    park = TourPlaceCandidate("2", "진로집", 36.3, 127.4, "nature", "", "", None, "t", content_type_id="12", address=HERE)
    licenses = [ShopLicense("진로집", HERE, "closed", "", "2026-03-02"), ShopLicense("진로집", THERE, "open", "2026-02-10")]
    assert catalog_sync.sync_shop_statuses(repository, [place, park], FakeLicenses(licenses), TODAY) == 1
    saved = {"1": {"code": "moved", "address": THERE, "date": "2026-03-02", "asOf": "2026-12-24"}}
    assert repository.get_shop_statuses(["1", "2"]) == saved
    assert catalog_sync.sync_shop_statuses(repository, [place], FakeLicenses([], broken=True), TODAY) == 0
    assert repository.get_shop_statuses(["1"]) == saved
    # 근거가 사라지면 지난 상태도 지운다.
    catalog_sync.sync_shop_statuses(repository, [place], FakeLicenses([]), TODAY)
    assert repository.get_shop_statuses(["1"]) == {}
