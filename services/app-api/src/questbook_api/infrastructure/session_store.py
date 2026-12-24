# Questbook 로그아웃한 토큰, 기록을 다른 기기로 옮기는 단회 코드, 로그인 시도 횟수를 Redis에 보관한다.
from __future__ import annotations

import hashlib
import json
import secrets
from typing import Any

import redis


# 변수 의미: 로그아웃한 토큰 Redis 키 접두사다.
REVOKED_KEY_PREFIX = "questbook:revoked_token"
# 변수 의미: 기록 옮기기 코드 Redis 키 접두사다.
TRANSFER_KEY_PREFIX = "questbook:transfer_code"
# 변수 의미: Redis 연결과 응답 대기 제한 시간 초 단위 값이다.
REDIS_TIMEOUT_SECONDS = 2
# 변수 의미: 기록 옮기기 코드의 유효 시간 초 단위 값이다.
TRANSFER_TTL_SECONDS = 600
# 변수 의미: 손으로 옮겨 적을 때 헷갈리는 0, O, 1, I, L을 뺀 글자다.
TRANSFER_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
# 변수 의미: 기록 옮기기 코드의 글자 수다. 31글자 열 자리라 10분 안에 맞혀 볼 수 없다.
TRANSFER_CODE_LENGTH = 10
# 변수 의미: 코드와 함께 옮길 기기 자료(일정, 저장한 곳)의 최대 바이트다.
TRANSFER_MAX_BYTES = 200_000
# 변수 의미: 로그인과 가입 시도 횟수 Redis 키 접두사다.
ATTEMPT_KEY_PREFIX = "questbook:login_attempts"
# 변수 의미: 시도 횟수를 세는 시간 초 단위 값이다. 첫 시도부터 이 시간이 지나면 다시 0부터 센다.
ATTEMPT_WINDOW_SECONDS = 900


class SessionStore:
    """
    입력: Redis 접속 URL.
    출력: 로그아웃한 토큰과 기록 옮기기 코드 저장소.
    역할: 서명만으로 확인하는 토큰을 만료 전에도 끊고, 같은 계정을 다른 기기에서 이어 쓰게 한다.
    호출 예시: sessions = SessionStore("redis://127.0.0.1:6379/0")
    """

    def __init__(self, redis_url: str) -> None:
        """
        입력: Redis 접속 URL.
        출력: 없음.
        역할: Redis 클라이언트를 짧은 타임아웃으로 초기화한다.
        호출 예시: sessions = SessionStore(settings.redis_url)
        """
        # 변수 의미: 문자열 응답 모드의 Redis 클라이언트다.
        self._client = redis.Redis.from_url(
            redis_url,
            decode_responses=True,
            socket_connect_timeout=REDIS_TIMEOUT_SECONDS,
            socket_timeout=REDIS_TIMEOUT_SECONDS,
        )

    @staticmethod
    def _revoked_key(token: str) -> str:
        """
        입력: access token.
        출력: Redis 키 문자열.
        역할: 토큰 원문을 남기지 않게 해시로 적는다.
        호출 예시: key = SessionStore._revoked_key(token)
        """
        return f"{REVOKED_KEY_PREFIX}:{hashlib.sha256(token.encode('utf-8')).hexdigest()}"

    def revoke(self, token: str, seconds_left: int) -> bool:
        """
        입력: access token과 만료까지 남은 초.
        출력: 저장했는지 여부.
        역할: 로그아웃한 토큰을 만료될 때까지만 기억한다.
        호출 예시: sessions.revoke(token, 3600)
        """
        try:
            return bool(self._client.set(self._revoked_key(token), "1", ex=max(1, seconds_left)))
        except redis.RedisError:
            return False

    def is_revoked(self, token: str) -> bool:
        """
        입력: access token.
        출력: 로그아웃한 토큰인지 여부.
        역할: Redis가 멈췄을 때는 서명과 만료만으로 판단해 모두가 로그아웃되지 않게 한다.
        호출 예시: if sessions.is_revoked(token): raise PermissionError("logged out")
        """
        try:
            return bool(self._client.exists(self._revoked_key(token)))
        except redis.RedisError:
            return False

    def issue_transfer_code(self, user_id: str, data: dict[str, Any]) -> str:
        """
        입력: 사용자 ID와 함께 옮길 기기 자료.
        출력: 다른 기기에 적을 열 글자 코드.
        역할: 홈 화면에 설치한 앱처럼 저장소가 나뉜 곳에서 쓰던 기록을 한 번만 이어받게 한다.
        호출 예시: code = sessions.issue_transfer_code("usr_x", {"plans": {}})
        """
        # 변수 의미: 코드와 함께 보관할 JSON 문자열이다.
        payload = json.dumps({"user_id": user_id, "data": data}, ensure_ascii=False)
        if len(payload.encode("utf-8")) > TRANSFER_MAX_BYTES:
            raise ValueError("transfer data is too large.")
        # 변수 의미: 추측하기 어려운 단회 코드다.
        code = "".join(secrets.choice(TRANSFER_ALPHABET) for _ in range(TRANSFER_CODE_LENGTH))
        try:
            self._client.set(f"{TRANSFER_KEY_PREFIX}:{code}", payload, ex=TRANSFER_TTL_SECONDS)
        except redis.RedisError as error:
            raise RuntimeError("지금은 기록을 옮길 수 없어요.") from error
        return code

    def consume_transfer_code(self, raw_code: Any) -> dict[str, Any] | None:
        """
        입력: 사용자가 적은 코드.
        출력: 저장했던 사용자 ID와 자료. 없거나 이미 쓴 코드면 None.
        역할: 띄어쓰기, 붙임표, 소문자를 바로잡아 읽고, 읽는 즉시 지워 두 번 쓰지 못하게 한다.
        호출 예시: payload = sessions.consume_transfer_code("ABCDE-FGHJK")
        """
        code = "".join(letter for letter in str(raw_code or "").upper() if letter in TRANSFER_ALPHABET)
        if len(code) != TRANSFER_CODE_LENGTH:
            return None
        key = f"{TRANSFER_KEY_PREFIX}:{code}"
        try:
            raw_value, _deleted = self._client.pipeline(transaction=True).get(key).delete(key).execute()
        except redis.RedisError as error:
            raise RuntimeError("지금은 기록을 옮길 수 없어요.") from error
        return json.loads(raw_value) if raw_value else None

    @staticmethod
    def _attempt_key(name: str) -> str:
        """
        입력: 세는 대상의 이름.
        출력: Redis 키 문자열.
        역할: 아이디와 접속 주소를 그대로 남기지 않게 해시로 적는다.
        호출 예시: key = SessionStore._attempt_key("id:daejeon01")
        """
        return f"{ATTEMPT_KEY_PREFIX}:{hashlib.sha256(name.encode('utf-8', 'surrogatepass')).hexdigest()}"

    def take_attempts(self, limits: dict[str, int]) -> bool:
        """
        입력: 세는 대상의 이름과 그 한도.
        출력: 모두 한도 안이라 시도해도 되는지 여부.
        역할: 비밀번호를 확인하기 전에 먼저 세어, 한꺼번에 많이 보내도 한도를 넘지 못하게 한다.
              Redis가 멈추면 무제한으로 맞혀 볼 수 있으므로 로그인을 잠시 막는다.
        호출 예시: if not sessions.take_attempts({"id:daejeon01": 100}): ...
        """
        pipeline = self._client.pipeline(transaction=True)
        for name in limits:
            pipeline.set(self._attempt_key(name), 0, ex=ATTEMPT_WINDOW_SECONDS, nx=True)
            pipeline.incr(self._attempt_key(name))
        try:
            counts = pipeline.execute()[1::2]
        except redis.RedisError as error:
            raise RuntimeError("지금은 로그인할 수 없어요.") from error
        return all(count <= limit for count, limit in zip(counts, limits.values()))

    def forget_attempts(self, names: list[str]) -> None:
        """
        입력: 세는 대상의 이름들.
        출력: 없음.
        역할: 맞게 로그인한 사람의 앞선 실수를 지운다.
        호출 예시: sessions.forget_attempts(["id:daejeon01"])
        """
        try:
            self._client.delete(*map(self._attempt_key, names))
        except redis.RedisError:
            pass
