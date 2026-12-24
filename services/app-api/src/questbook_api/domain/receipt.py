# 영수증에서 읽은 글자를 소비 퀘스트의 조건(상호명, 결제 시간, 금액)과 대조한다.
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import re
from typing import Any

from questbook_api.domain.ontong import normalize_store_name


# 변수 의미: 영수증으로 구매를 확인하는 퀘스트의 인증 방식 코드다.
RECEIPT_VERIFICATION_TYPE = "receipt_or_sign_photo"
# 변수 의미: 인정하는 최소 결제 금액(원)이다.
MIN_RECEIPT_AMOUNT = 1000
# 변수 의미: 결제한 뒤 이 시간 안에 낸 영수증만 인정한다. 계산대 시계가 조금 빠른 경우는 봐준다.
MAX_RECEIPT_AGE = timedelta(hours=24)
CLOCK_TOLERANCE = timedelta(minutes=10)

KOREA_TIMEZONE = timezone(timedelta(hours=9))
# 변수 의미: "2026-12-24 13:20", "26.12.24(목) 오후 1:20", "2026년 12월 24일"을 읽는다. 시각은 없을 수 있다.
PAYMENT_TIME_PATTERN = re.compile(
    r"(?<!\d)(20\d{2}|\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})(?!\d)"
    r"(?:[^\d:]{0,12}?(오전|오후|AM|PM)?\s*(\d{1,2})\s*[:시]\s*(\d{2}))?",
    re.IGNORECASE,
)
# 변수 의미: 띄어쓰기를 없앤 줄에서 낸 돈을 가리키는 말과 바로 뒤의 금액이다.
AMOUNT_LABEL_PATTERN = re.compile(
    r"(?:합계|총액|총금액|결제금액|결제액|받을금액|받은금액|승인금액|판매금액|카드결제|신용카드|현금|total)[^\d]{0,8}(\d[\d,.]*)",
    re.IGNORECASE,
)
# 변수 의미: 금액을 가리키는 말을 못 읽었을 때 찾는, 천 단위 쉼표가 있는 숫자다.
COMMA_AMOUNT_PATTERN = re.compile(r"(?<![\d,])\d{1,3}(?:,\d{3})+(?![\d,])")
# 변수 의미: 주소에서 도로명만 꺼낸다. 전통시장 영수증에는 시장 이름 대신 가게 이름과 주소가 찍힌다.
ROAD_NAME_PATTERN = re.compile(r"(?<!\S)([가-힣\d]+(?:로|길)(?:\s*\d+번?길)?)(?=\s*\d)")


def _compact(text: str) -> str:
    """
    입력: 글자.
    출력: 띄어쓰기와 기호를 없앤 소문자.
    역할: 인식한 글자의 띄어쓰기가 달라도 같은 이름과 주소로 찾는다.
    호출 예시: _compact("대종로 480번길") == "대종로480번길"
    """
    return "".join(char for char in text.lower() if char.isalnum())


def _matches_store(place_name: str, address: str, text: str) -> bool:
    """
    입력: 퀘스트 장소 이름과 주소, 영수증 글자.
    출력: 그 장소의 영수증으로 볼 수 있는지 여부.
    역할: 가게 이름(지점 표기는 없어도 됨)이나 같은 도로명 주소가 찍혀 있는지 본다.
    호출 예시: _matches_store("성심당 본점", "대전광역시 중구 대종로480번길 15", "(주)로쏘 성심당") is True
    """
    receipt = _compact(text)
    road = ROAD_NAME_PATTERN.search(address or "")
    names = {normalize_store_name(place_name), normalize_store_name(place_name, drop_branch=True)}
    return any(len(name) >= 2 and name in receipt for name in names) or bool(road and _compact(road[1]) in receipt)


def _payment_time_reason(text: str, now: datetime) -> str:
    """
    입력: 영수증 글자, 한국 시각의 현재.
    출력: 최근 결제이면 빈 문자열, 아니면 "payment_time_missing" 또는 "payment_time_expired".
    역할: 결제 시각이 24시간 안인지 본다. 날짜만 읽었으면 오늘이나 어제인지 본다.
    호출 예시: _payment_time_reason("2026-12-24 13:20", now) == ""
    """
    found = False
    for year, month, day, half, hour, minute in PAYMENT_TIME_PATTERN.findall(text):
        try:
            paid_on = datetime(int(year) + (2000 if len(year) == 2 else 0), int(month), int(day), tzinfo=KOREA_TIMEZONE)
            if hour:
                paid_hour = int(hour)
                if half.lower() in {"오후", "pm"} and paid_hour < 12:
                    paid_hour += 12
                elif half.lower() in {"오전", "am"} and paid_hour == 12:
                    paid_hour = 0
                paid_at = paid_on.replace(hour=paid_hour, minute=int(minute))
                is_recent = now - MAX_RECEIPT_AGE <= paid_at <= now + CLOCK_TOLERANCE
            else:
                is_recent = 0 <= (now.date() - paid_on.date()).days <= 1
        except ValueError:
            continue
        found = True
        if is_recent:
            return ""
    return "payment_time_expired" if found else "payment_time_missing"


def _amount_reason(text: str) -> str:
    """
    입력: 영수증 글자.
    출력: 최소 금액을 넘으면 빈 문자열, 아니면 "amount_missing" 또는 "amount_too_small".
    역할: 합계나 결제 금액을 찾고, 없으면 쉼표가 있는 가장 큰 숫자를 낸 돈으로 본다.
    호출 예시: _amount_reason("합 계 12,500원") == ""
    """
    compact_lines = "\n".join(re.sub(r"[^\S\n]+", "", line) for line in text.splitlines())
    candidates = AMOUNT_LABEL_PATTERN.findall(compact_lines) or COMMA_AMOUNT_PATTERN.findall(text)
    amounts = [int(re.sub(r"\D", "", candidate)) for candidate in candidates]
    if not amounts:
        return "amount_missing"
    return "" if max(amounts) >= MIN_RECEIPT_AMOUNT else "amount_too_small"


def check_receipt(place_name: str, address: str, text: str, now: datetime | None = None) -> dict[str, Any]:
    """
    입력: 퀘스트 장소 이름과 주소, 영수증에서 읽은 글자, 선택적 기준 시각.
    출력: {"passed", "checks": [{"name", "passed", "reason"}]}. 읽은 글자와 금액은 담지 않는다.
    역할: 상호명, 결제 시간, 금액이 모두 맞을 때만 구매를 확인한다.
    호출 예시: check_receipt("성심당", "대전광역시 중구 대종로480번길 15", text)["passed"]
    """
    current = (now or datetime.now(KOREA_TIMEZONE)).astimezone(KOREA_TIMEZONE)
    if not text.strip():
        reasons = dict.fromkeys(("store", "payment_time", "amount"), "unreadable")
    else:
        reasons = {
            "store": "" if _matches_store(place_name, address, text) else "store_not_matched",
            "payment_time": _payment_time_reason(text, current),
            "amount": _amount_reason(text),
        }
    return {
        "passed": not any(reasons.values()),
        "checks": [{"name": name, "passed": not reason, "reason": reason} for name, reason in reasons.items()],
    }
