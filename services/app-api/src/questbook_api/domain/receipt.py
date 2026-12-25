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

# 변수 의미: 가게 이름 없이 도로명만 맞은 영수증을 인정하는 거리(m)다. 같은 길의 다른 가게 것일 수 있어 위치도 함께 본다.
# 가게 이름까지 맞은 영수증은 그것만으로 완료되므로 거리를 보지 않는다.
ADDRESS_RECEIPT_RADIUS_METERS = 500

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
# 변수 의미: 카드 결제마다 새로 매기는 승인번호다. 띄어쓰기를 없앤 줄에서 찾는다.
APPROVAL_NUMBER_PATTERN = re.compile(r"승인(?:번호|No\.?)[^\d\n]{0,4}(\d{6,12})", re.IGNORECASE)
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


def _match_store(place_name: str, address: str, text: str) -> str:
    """
    입력: 퀘스트 장소 이름과 주소, 영수증 글자.
    출력: 가게 이름이 맞으면 "name", 도로명만 맞으면 "address", 둘 다 아니면 빈 문자열.
    역할: 가게 이름(지점 표기는 없어도 됨)이나 같은 도로명 주소가 찍혀 있는지 본다. "address"는 위치도 함께 확인한다.
    호출 예시: _match_store("성심당 본점", "대전광역시 중구 대종로480번길 15", "(주)로쏘 성심당") == "name"
    """
    receipt = _compact(text)
    road = ROAD_NAME_PATTERN.search(address or "")
    names = {normalize_store_name(place_name), normalize_store_name(place_name, drop_branch=True)}
    has_road = bool(road and _compact(road[1]) in receipt)
    # 두 글자 이름은 다른 말의 일부로도 자주 찍히므로 도로명까지 맞아야 가게를 알아본 것으로 본다.
    if any(name in receipt and (len(name) >= 3 or len(name) == 2 and has_road) for name in names):
        return "name"
    return "address" if has_road or any(len(name) == 2 and name in receipt for name in names) else ""


def _payment_times(text: str) -> list[tuple[datetime, bool]]:
    """
    입력: 영수증 글자.
    출력: 읽은 결제 시각과, 시와 분까지 읽었는지 여부의 목록. 날짜만 읽었으면 그날 0시다.
    역할: 적는 방법이 다른 날짜와 시각을 한 모양으로 바꾼다. 없는 날짜는 뺀다.
    호출 예시: _payment_times("26.12.24 오후 1:20")[0][1] is True
    """
    times = []
    for year, month, day, half, hour, minute in PAYMENT_TIME_PATTERN.findall(text):
        try:
            paid_at = datetime(int(year) + (2000 if len(year) == 2 else 0), int(month), int(day), tzinfo=KOREA_TIMEZONE)
            if hour:
                paid_hour = int(hour)
                if half.lower() in {"오후", "pm"} and paid_hour < 12:
                    paid_hour += 12
                elif half.lower() in {"오전", "am"} and paid_hour == 12:
                    paid_hour = 0
                paid_at = paid_at.replace(hour=paid_hour, minute=int(minute))
        except ValueError:
            continue
        times.append((paid_at, bool(hour)))
    return times


def _payment_time_reason(text: str, now: datetime) -> str:
    """
    입력: 영수증 글자, 한국 시각의 현재.
    출력: 최근 결제이면 빈 문자열, 아니면 "payment_time_missing" 또는 "payment_time_expired".
    역할: 결제 시각이 24시간 안인지 본다. 날짜만 읽었으면 오늘이나 어제인지 본다.
    호출 예시: _payment_time_reason("2026-12-24 13:20", now) == ""
    """
    times = _payment_times(text)
    if any(
        now - MAX_RECEIPT_AGE <= paid_at <= now + CLOCK_TOLERANCE if has_time
        else 0 <= (now.date() - paid_at.date()).days <= 1
        for paid_at, has_time in times
    ):
        return ""
    return "payment_time_expired" if times else "payment_time_missing"


def _amounts(text: str) -> list[int]:
    """
    입력: 영수증 글자.
    출력: 낸 돈으로 볼 수 있는 금액 목록.
    역할: 합계나 결제 금액을 찾고, 없으면 쉼표가 있는 숫자를 모은다.
    호출 예시: _amounts("합 계 12,500원") == [12500]
    """
    candidates = AMOUNT_LABEL_PATTERN.findall(_join_lines(text)) or COMMA_AMOUNT_PATTERN.findall(text)
    return [int(re.sub(r"\D", "", candidate)) for candidate in candidates]


def _join_lines(text: str) -> str:
    """줄은 남기고 줄 안의 띄어쓰기만 없앤다. "합 계"처럼 벌어진 말을 찾을 때 쓴다."""
    return "\n".join(re.sub(r"[^\S\n]+", "", line) for line in text.splitlines())


def _amount_reason(text: str) -> str:
    """
    입력: 영수증 글자.
    출력: 최소 금액을 넘으면 빈 문자열, 아니면 "amount_missing" 또는 "amount_too_small".
    역할: 합계나 결제 금액을 찾고, 없으면 쉼표가 있는 가장 큰 숫자를 낸 돈으로 본다.
    호출 예시: _amount_reason("합 계 12,500원") == ""
    """
    amounts = _amounts(text)
    if not amounts:
        return "amount_missing"
    return "" if max(amounts) >= MIN_RECEIPT_AMOUNT else "amount_too_small"


def receipt_identity(text: str) -> str:
    """
    입력: 영수증 글자.
    출력: 영수증마다 다른 글. 가려낼 정보를 읽지 못했으면 빈 문자열.
    역할: 같은 영수증을 다시 냈는지 알아보게 한다. 승인번호가 있으면 그것을, 없으면 결제한 시각과 금액을 쓴다.
    호출 예시: receipt_identity("2026-12-24 13:20\\n합계 3,400") == "202612241320|3400"
    """
    times = _payment_times(text)
    if not times:
        return ""
    paid_at = max(paid_at for paid_at, _has_time in times)
    approval = APPROVAL_NUMBER_PATTERN.search(_join_lines(text))
    if approval:
        return f"{paid_at:%Y%m%d}|{approval[1]}"
    amounts = _amounts(text)
    return f"{paid_at:%Y%m%d%H%M}|{max(amounts)}" if amounts and any(has_time for _paid_at, has_time in times) else ""


def check_receipt(place_name: str, address: str, text: str, now: datetime | None = None) -> dict[str, Any]:
    """
    입력: 퀘스트 장소 이름과 주소, 영수증에서 읽은 글자, 선택적 기준 시각.
    출력: {"passed", "matchedBy", "checks": [{"name", "passed", "reason"}]}. matchedBy는 통과했을 때 무엇으로 가게를 알아봤는지다. 읽은 글자와 금액은 담지 않는다.
    역할: 상호명, 결제 시간, 금액이 모두 맞을 때만 구매를 확인한다.
    호출 예시: check_receipt("성심당", "대전광역시 중구 대종로480번길 15", text)["passed"]
    """
    current = (now or datetime.now(KOREA_TIMEZONE)).astimezone(KOREA_TIMEZONE)
    matched_by = _match_store(place_name, address, text)
    if not text.strip():
        reasons = dict.fromkeys(("store", "payment_time", "amount"), "unreadable")
    else:
        reasons = {
            "store": "" if matched_by else "store_not_matched",
            "payment_time": _payment_time_reason(text, current),
            "amount": _amount_reason(text),
        }
    passed = not any(reasons.values())
    # 다시 낸 영수증인지 가려낼 수 없으면 이름이 맞아도 위치를 함께 본다.
    if matched_by == "name" and not receipt_identity(text):
        matched_by = "address"
    return {
        "passed": passed,
        "matchedBy": matched_by if passed else "",
        "checks": [{"name": name, "passed": not reason, "reason": reason} for name, reason in reasons.items()],
    }
