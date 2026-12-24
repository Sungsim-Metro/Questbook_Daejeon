# Questbook 아이디와 비밀번호의 규칙을 정하고, 비밀번호를 되돌릴 수 없는 값으로 바꿔 확인한다.
from __future__ import annotations

import base64
import hashlib
import hmac
import re
import secrets
from typing import Any
import unicodedata


# 변수 의미: 아이디 모양이다. 영문 소문자로 시작하고 숫자와 _ . - 를 쓸 수 있다.
LOGIN_ID_PATTERN = re.compile(r"[a-z][a-z0-9_.-]{3,19}")
# 변수 의미: 비밀번호 글자 수의 아래와 위 한도다. 위 한도는 긴 입력으로 서버를 바쁘게 만드는 일을 막는다.
PASSWORD_MIN_LENGTH = 8
PASSWORD_MAX_LENGTH = 64
# 변수 의미: scrypt 비용(N, r, p)이다. 한 번에 메모리 16MB를 써서 작은 서버에서도 버틴다.
SCRYPT_COST = (2**14, 8, 5)
# 변수 의미: 없는 아이디도 있는 아이디와 같은 시간이 걸리게 대신 확인하는, 어떤 비밀번호와도 맞지 않는 값이다.
UNUSABLE_HASH = f"scrypt$16384$8$5${base64.b64encode(bytes(16)).decode()}${base64.b64encode(bytes(32)).decode()}"


def normalize_login_id(candidate: Any) -> str:
    """
    입력: 사용자가 적은 아이디.
    출력: 앞뒤 공백을 빼고 소문자로 바꾼 아이디. 글자가 아니면 빈 문자열.
    역할: 휴대폰이 첫 글자를 대문자로 바꿔도 같은 아이디로 알아본다.
    호출 예시: normalize_login_id(" Daejeon01 ") == "daejeon01"
    """
    return candidate.strip().lower() if isinstance(candidate, str) else ""


def is_valid_login_id(login_id: str) -> bool:
    """
    입력: normalize_login_id를 거친 아이디.
    출력: 가입할 수 있는 모양인지 여부.
    역할: 화면에 안내한 규칙과 같은 규칙으로 서버에서 다시 확인한다.
    호출 예시: is_valid_login_id("daejeon01") is True
    """
    return LOGIN_ID_PATTERN.fullmatch(login_id) is not None


def is_valid_password(password: Any, login_id: str) -> bool:
    """
    입력: 사용자가 정한 비밀번호와 아이디.
    출력: 쓸 수 있는 비밀번호인지 여부.
    역할: 너무 짧거나, 한 글자만 되풀이하거나, 아이디와 같은 비밀번호를 막는다.
    호출 예시: is_valid_password("kkumdol-2026", "daejeon01") is True
    """
    return (
        isinstance(password, str)
        and PASSWORD_MIN_LENGTH <= len(password) <= PASSWORD_MAX_LENGTH
        and len(set(password)) > 1
        and password.lower() != login_id
    )


def _derive(password: str, salt: bytes, cost: tuple[int, int, int]) -> bytes:
    """
    입력: 비밀번호, 소금값, scrypt 비용.
    출력: 32바이트 결과.
    역할: 저장할 때와 확인할 때 같은 계산을 쓴다. 기기마다 다른 한글 조합 방식은 하나로 맞춘다.
    호출 예시: digest = _derive("비밀번호", salt, SCRYPT_COST)
    """
    n, r, p = cost
    return hashlib.scrypt(
        unicodedata.normalize("NFC", password).encode("utf-8", "surrogatepass"),
        salt=salt, n=n, r=r, p=p, dklen=32,
    )


def hash_password(password: str) -> str:
    """
    입력: 비밀번호.
    출력: 비용과 소금값을 함께 적은 저장용 문자열.
    역할: DB가 새어 나가도 비밀번호를 알아내기 어렵게 한다.
    호출 예시: stored = hash_password("kkumdol-2026")
    """
    salt = secrets.token_bytes(16)
    digest = _derive(password, salt, SCRYPT_COST)
    return "$".join(["scrypt", *map(str, SCRYPT_COST), base64.b64encode(salt).decode(), base64.b64encode(digest).decode()])


def verify_password(password: Any, stored: str | None) -> bool:
    """
    입력: 사용자가 적은 비밀번호, 저장된 문자열. 없는 아이디면 None.
    출력: 맞는지 여부.
    역할: 아이디가 없어도 같은 계산을 해서, 걸린 시간으로 가입한 아이디를 알아낼 수 없게 한다.
    호출 예시: verify_password("kkumdol-2026", stored) is True
    """
    if not isinstance(password, str) or len(password) > PASSWORD_MAX_LENGTH:
        password = ""
    _name, n, r, p, salt, digest = (stored or UNUSABLE_HASH).split("$")
    derived = _derive(password, base64.b64decode(salt), (int(n), int(r), int(p)))
    return hmac.compare_digest(derived, base64.b64decode(digest))
