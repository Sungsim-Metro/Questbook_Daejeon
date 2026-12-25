# 영수증 글자와 소비 퀘스트 조건의 대조, 영수증 확인 API의 안전장치를 검증한다.
from __future__ import annotations

import base64
from datetime import datetime

import pytest

from questbook_api.domain.receipt import KOREA_TIMEZONE, check_receipt, receipt_identity
from questbook_api.server import DailyQuota, decode_receipt_image, is_review_account, read_receipt_proof, review_account_id, sign_receipt


NOW = datetime(2026, 12, 24, 15, 0, tzinfo=KOREA_TIMEZONE)
ADDRESS = "대전광역시 중구 대종로480번길 15 (은행동)"
RECEIPT = "(주)로쏘 성심당\n대전 중구 대종로 480번길 15\nTEL 042-255-1234\n2026-12-24 13:20:55\n튀김소보로 2 3,400\n합 계 3,400원"


def reasons(text: str, place_name: str = "성심당 본점", address: str = ADDRESS, now: datetime = NOW) -> dict[str, str]:
    """
    입력: 영수증 글자, 선택적 장소 이름과 주소, 기준 시각.
    출력: 통과하지 못한 항목별 사유.
    역할: 틀린 항목만 짧게 비교한다.
    호출 예시: reasons(RECEIPT) == {}
    """
    return {check["name"]: check["reason"] for check in check_receipt(place_name, address, text, now)["checks"] if check["reason"]}


def test_matching_receipt_passes_without_returning_its_text() -> None:
    result = check_receipt("성심당 본점", ADDRESS, RECEIPT, NOW)
    assert result["passed"] and result["matchedBy"] == "name"
    assert "3,400" not in str(result) and "로쏘" not in str(result)


def test_market_receipt_is_matched_by_road_address() -> None:
    text = "할매순대\n대전 동구 대전로 783\n26.12.24(목) 오후 1:20\n카드결제 9,000"
    assert reasons(text, "대전 중앙시장", "대전광역시 동구 대전로 779") == {}
    assert check_receipt("대전 중앙시장", "대전광역시 동구 대전로 779", text, NOW)["matchedBy"] == "address"
    assert reasons(text, "대전 중앙시장", "대전광역시 유성구 온천로 45") == {"store": "store_not_matched"}


@pytest.mark.parametrize(("paid", "expected"), [
    ("2026-12-24 15:05", None), ("2026.12.23 16:00", None), ("2026년 12월 24일 14시 30분", None), ("2026/12/23", None),
    ("2026-12-24 오전 12:10", None),
    ("2026-12-23 14:00", "payment_time_expired"), ("2026-12-25 13:20", "payment_time_expired"),
    ("2025-12-24 13:20", "payment_time_expired"), ("2026-13-45", "payment_time_missing"), ("", "payment_time_missing"),
])
def test_payment_time_must_be_within_a_day(paid: str, expected: str | None) -> None:
    assert reasons(RECEIPT.replace("2026-12-24 13:20:55", paid)).get("payment_time") == expected


@pytest.mark.parametrize(("line", "expected"), [
    ("합계 1,000", None), ("받을 금액 : 12500", None), ("TOTAL 5,000", None), ("승인금액 900원", "amount_too_small"), ("", "amount_missing"),
])
def test_amount_must_reach_minimum(line: str, expected: str | None) -> None:
    text = f"성심당\n2026-12-24 13:20\n{line}"
    assert reasons(text).get("amount") == expected


def test_unreadable_photo_and_one_letter_do_not_pass() -> None:
    assert set(reasons(" \n").values()) == {"unreadable"}
    assert reasons("성\n2026-12-24 13:20\n합계 3,400") == {"store": "store_not_matched"}


def test_only_jpeg_and_png_are_decoded() -> None:
    encode = lambda value: base64.b64encode(value).decode()
    assert decode_receipt_image(encode(b"\xff\xd8\xff\xe0data"))[1] == "jpg"
    assert decode_receipt_image(encode(b"\x89PNG\r\n\x1a\ndata"))[1] == "png"
    for value in (None, "", "%%%", encode(b"<svg>"), "A" * 8_000_000):
        with pytest.raises(ValueError):
            decode_receipt_image(value)


def test_receipt_that_cannot_be_told_apart_still_needs_location() -> None:
    by = lambda name, text: check_receipt(name, ADDRESS, text, NOW)["matchedBy"]
    # 시각도 승인번호도 없으면 다시 낸 영수증인지 알 수 없다.
    assert by("성심당", "성심당\n2026-12-24\n합계 3,400") == "address"
    assert by("성심당", "성심당\n2026-12-24\n합계 3,400\n승인번호 : 30012345") == "name"
    # 두 글자 이름은 도로명까지 맞아야 한다.
    assert by("오씨", "오씨네\n2026-12-24 13:20\n합계 3,400") == "address"
    assert by("오씨", "오씨\n대종로 480번길 15\n2026-12-24 13:20\n합계 3,400") == "name"


def test_same_receipt_has_the_same_identity() -> None:
    assert receipt_identity("2026-12-24 13:20\n합계 3,400") == receipt_identity("26.12.24 오후 1:20\n합 계 3400원") != ""
    assert receipt_identity(RECEIPT) != receipt_identity(RECEIPT.replace("13:20", "13:21"))
    assert receipt_identity(RECEIPT + "\n승인번호 30012345") != receipt_identity(RECEIPT + "\n승인번호 30012346")


def test_proof_belongs_to_one_person_and_one_quest() -> None:
    proof = sign_receipt("usr_a", "uqi_1", "address", "202612241320|3400", "secret")
    matched_by, receipt_id = read_receipt_proof(proof, "usr_a", "uqi_1", "secret")
    assert matched_by == "address" and len(receipt_id) == 64 and "3400" not in proof
    # 영수증 번호는 누가 어느 퀘스트에 내도 같다.
    assert sign_receipt("usr_b", "uqi_2", "name", "202612241320|3400", "secret").split(".")[1] == receipt_id
    for value, user_id, instance_id, secret in (
        (proof, "usr_b", "uqi_1", "secret"), (proof, "usr_a", "uqi_2", "secret"), (proof, "usr_a", "uqi_1", "other"),
        # 도로명만 맞은 확인을 이름이 맞은 확인으로 바꾸거나 영수증 번호를 지울 수 없다.
        (proof.replace("address", "name"), "usr_a", "uqi_1", "secret"), (proof.replace(receipt_id, ""), "usr_a", "uqi_1", "secret"),
        ("", "usr_a", "uqi_1", "secret"), (None, "usr_a", "uqi_1", "secret"), ("name..가", "usr_a", "uqi_1", "secret"),
    ):
        assert read_receipt_proof(value, user_id, instance_id, secret) == ("", "")


def test_quota_limits_each_person_and_the_whole_day() -> None:
    quota = DailyQuota(2, 3)
    assert [quota.take("a"), quota.take("a"), quota.take("a"), quota.take("b"), quota.take("b")] == [True, True, False, True, False]


def test_review_account_is_separate_for_each_person() -> None:
    first = review_account_id("usr_a")
    assert is_review_account(first) and not is_review_account("usr_a")
    assert first == review_account_id("usr_a") != review_account_id("usr_b")
