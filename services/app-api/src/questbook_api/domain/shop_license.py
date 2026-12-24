"""구청에 신고된 영업 허가 자료로 가게가 영업 중인지, 쉬는지, 문을 닫았는지, 옮겼는지 판단한다.

잘못 "폐업"이라고 알리면 가게에 피해가 가므로, 같은 주소의 같은 이름이 모두 닫혔을 때만 그렇게 본다.
확실하지 않으면 아무 말도 하지 않는다.
"""
from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any

from questbook_api.domain.ontong import normalize_store_name, parse_road_address
from questbook_api.domain.shop_awards import is_similar_store


# 변수 의미: 자료의 영업상태코드다. 04는 허가 취소·말소, 05는 제외·전출이라 모두 더 영업하지 않는 상태다.
STATE_BY_CODE = {"01": "open", "02": "paused", "03": "closed", "04": "closed", "05": "closed"}
# 변수 의미: 새 가게를 먼저 열고 옛 가게를 나중에 폐업 신고해도 옮긴 것으로 볼 날수다.
MOVE_OVERLAP_DAYS = 180
# 변수 의미: 이 길이보다 짧은 이름은 다른 가게가 우연히 같을 수 있어 옮긴 곳을 추측하지 않는다.
MIN_UNIQUE_NAME_LENGTH = 5
# 변수 의미: 법인명에 섞여 있어도 같은 가게로 볼 상호의 가장 짧은 길이다.
MIN_CONTAINED_NAME_LENGTH = 3


@dataclass(frozen=True)
class ShopLicense:
    """
    입력: 상호, 도로명주소, 상태(open, paused, closed), 허가·폐업·휴업 날짜(YYYY-MM-DD, 모르면 빈 문자열).
    출력: 영업 허가 한 건.
    역할: 세 업종(일반음식점, 휴게음식점, 제과점)의 자료를 한 모양으로 다룬다.
    호출 예시: ShopLicense("진로집", "대전광역시 중구 중교로 45-5", "open", "1986-05-01")
    """

    title: str
    address: str
    state: str
    licensed_on: str = ""
    closed_on: str = ""
    paused_from: str = ""
    paused_until: str = ""


def is_licensed_as(title: str, license_title: str) -> bool:
    """
    입력: 화면에 쓰는 가게 이름, 허가 자료의 상호. 같은 주소에 있을 때만 부른다.
    출력: 같은 가게로 볼 수 있는지 여부.
    역할: "로쏘(주)성심당은행점"처럼 상호 앞뒤에 다른 말이 붙은 허가도 알아본다.
    호출 예시: is_licensed_as("성심당", "로쏘(주)성심당은행점") is True
    """
    if is_similar_store(title, license_title):
        return True
    shorter, longer = sorted((normalize_store_name(title), normalize_store_name(license_title)), key=len)
    return len(shorter) >= MIN_CONTAINED_NAME_LENGTH and shorter in longer


def judge_shop(title: str, address: str, licenses: Iterable[ShopLicense], today: date) -> dict[str, Any] | None:
    """
    입력: 가게 이름과 도로명주소, 그 주소와 그 이름으로 찾은 대전의 영업 허가, 오늘 날짜.
    출력: {code, date?, until?, address?}. 판단할 근거가 없으면 None.
          code는 open(영업), opening(영업 예정), paused(휴업), closed(폐업), moved(이전), mayHaveMoved(주소가 바뀐 듯함)다.
    역할: 한 곳이라도 영업 중이면 영업으로 보고, 모두 닫혔을 때만 폐업이나 이전으로 알린다.
    호출 예시: judge_shop("진로집", "대전광역시 중구 중교로 45-5", licenses, date.today())["code"] == "open"
    """
    here_key, name = parse_road_address(address), normalize_store_name(title)
    if here_key is None or not name:
        return None
    known = list(licenses)
    here = [item for item in known if parse_road_address(item.address) == here_key and is_licensed_as(title, item.title)]
    # 변수 의미: 이름이 똑같은 다른 주소의 허가다.
    elsewhere = [
        item for item in known
        if normalize_store_name(item.title) == name and parse_road_address(item.address) not in (None, here_key)
    ]
    opened = [item for item in here if item.state == "open"]
    if opened:
        first_day = min(item.licensed_on for item in opened)
        return {"code": "opening", "date": first_day} if first_day > today.isoformat() else {"code": "open"}
    paused = next((item for item in here if item.state == "paused"), None)
    if paused is not None:
        return {"code": "paused", **{key: value for key, value in (("date", paused.paused_from), ("until", paused.paused_until)) if value}}
    open_elsewhere = [item for item in elsewhere if item.state == "open"]
    if here:
        closed_on = max(item.closed_on for item in here)
        day = {"date": closed_on} if closed_on else {}
        if len(open_elsewhere) == 1 and closed_on:
            earliest = (date.fromisoformat(closed_on) - timedelta(days=MOVE_OVERLAP_DAYS)).isoformat()
            if open_elsewhere[0].licensed_on >= earliest:
                return {"code": "moved", "address": open_elsewhere[0].address, **day}
        return {"code": "closed", **day}
    if len(elsewhere) == 1 and open_elsewhere and len(name) >= MIN_UNIQUE_NAME_LENGTH:
        return {"code": "mayHaveMoved", "address": open_elsewhere[0].address}
    return None
