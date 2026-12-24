# 아이디와 비밀번호 가입, 로그인, 반복 시도 제한, 심사용 로그인을 실제 HTTP 핸들러로 확인한다.
from __future__ import annotations

from dataclasses import replace
from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import sys
from threading import Thread
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import pytest


# 변수 의미: 테스트에서 앱 API 패키지와 다른 테스트의 도우미를 import하기 위한 경로다.
TESTS_ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(TESTS_ROOT.parent / "src"))
sys.path.insert(0, str(TESTS_ROOT))

import data_services  # noqa: E402
from questbook_api.application.baseline_service import REVIEW_SAMPLE_PLACES, BaselineQuestbookService  # noqa: E402
from questbook_api.domain.auth.passwords import (  # noqa: E402
    UNUSABLE_HASH, hash_password, is_valid_login_id, is_valid_password, normalize_login_id, verify_password,
)
from questbook_api.infrastructure.cache import TourPlaceRedisCache  # noqa: E402
from questbook_api.infrastructure.repository import QuestbookRepository  # noqa: E402
from questbook_api.infrastructure.session_store import SessionStore  # noqa: E402
from questbook_api.integrations.tourapi.client import TourApiClient  # noqa: E402
from questbook_api.server import (  # noqa: E402
    LOGIN_ATTEMPTS_PER_ID, LOGIN_ATTEMPTS_PER_ID_AND_CLIENT, AppState, create_handler, find_review_login,
)
from test_profile_integration import build_test_settings  # noqa: E402

CONSENTS = {"ageConfirmed": True, "privacyConsent": True, "locationConsent": True}
MEMBER = {"loginId": "daejeon01", "password": "kkumdol-2026"}
JUDGE = {"loginId": "judge01", "password": "JudgeOnly2026"}
TEAM = {"loginId": "team01", "password": "TeamOnly2026"}


def test_password_hash_hides_password_and_verifies() -> None:
    stored = hash_password("kkumdol-2026")
    assert "kkumdol" not in stored and stored != hash_password("kkumdol-2026")
    assert verify_password("kkumdol-2026", stored)
    for wrong in ["Kkumdol-2026", "", None, 1, "a" * 1000]:
        assert not verify_password(wrong, stored)
        assert not verify_password(wrong, None)
    assert UNUSABLE_HASH.split("$")[:4] == stored.split("$")[:4]


def test_id_and_password_rules() -> None:
    assert normalize_login_id(" Daejeon01 ") == "daejeon01" and normalize_login_id(None) == ""
    for wrong in ["", "abc", "1abcd", "대전사람", "a" * 21, "has space", "daejeon01\n"]:
        assert not is_valid_login_id(wrong)
    for wrong in [None, "short1", "a" * 8, "daejeon01", "Daejeon01", "a1" * 40]:
        assert not is_valid_password(wrong, "daejeon01")
    assert is_valid_password("비밀번호여덟글자", "daejeon01")


def test_review_login_needs_both_values() -> None:
    settings = build_test_settings("postgresql://unused/questbook_test")
    assert not find_review_login("", "", settings)
    assert not find_review_login("judge01", "", replace(settings, review_login_id="judge01"))
    both = replace(settings, review_login_id="Judge01", review_login_password="JudgeOnly2026")
    assert find_review_login("judge01", "JudgeOnly2026", both) == "review"
    assert not find_review_login("judge01", "judgeonly2026", both)
    assert not find_review_login("other", "JudgeOnly2026", both)
    # 아이디를 같게 적으면 심사위원 것만 켠다.
    same = replace(both, team_login_id="judge01", team_login_password="TeamOnly2026")
    assert not find_review_login("judge01", "TeamOnly2026", same)


@pytest.fixture
def server():
    """
    입력: 없음.
    출력: (요청 함수, 저장소).
    역할: 심사용 로그인을 켠 실제 서버를 빈 DB와 Redis로 띄운다.
    호출 예시: call, repository = server
    """
    if not data_services.SERVICES_AVAILABLE:
        pytest.skip("test PostgreSQL/Redis not available")
    database_url = data_services.ensure_test_database()
    data_services.reset_database(database_url)
    data_services.reset_redis(data_services.TEST_REDIS_URL)
    repository = QuestbookRepository(database_url)
    repository.initialize()
    cache = TourPlaceRedisCache(data_services.TEST_REDIS_URL, default_ttl_seconds=1800)
    state = AppState(
        settings=replace(
            build_test_settings(database_url),
            review_login_id=JUDGE["loginId"], review_login_password=JUDGE["password"],
            team_login_id=TEAM["loginId"], team_login_password=TEAM["password"],
        ),
        repository=repository, cache=cache,
        service=BaselineQuestbookService(repository, cache, TourApiClient("")), oauth_state=object(),
        sessions=SessionStore(data_services.TEST_REDIS_URL),
    )
    http_server = ThreadingHTTPServer(("127.0.0.1", 0), create_handler(state))
    thread = Thread(target=http_server.serve_forever, daemon=True)
    thread.start()

    def call(path: str, payload: dict | None = None, token: str = "", client: str = "203.0.113.1") -> dict:
        request = Request(
            f"http://127.0.0.1:{http_server.server_address[1]}{path}",
            data=None if payload is None else json.dumps(payload).encode(),
            headers={"X-Questbook-Client": client, **({"Authorization": f"Bearer {token}"} if token else {})},
        )
        with urlopen(request, timeout=20) as response:
            return json.load(response)

    yield call, repository
    http_server.shutdown()
    http_server.server_close()
    thread.join(timeout=5)
    repository.close()


def test_signup_then_login_from_another_device(server) -> None:
    call, repository = server
    assert call("/api/auth/signup", MEMBER) == {"ok": False, "reason": "consent_required"}
    joined = call("/api/auth/signup", {**MEMBER, **CONSENTS})
    assert joined["ok"] and joined["user"]["accountType"] == "member" and joined["user"]["loginId"] == "daejeon01"
    assert joined["user"]["consent"]["ready"]
    again = call("/api/auth/login", {"loginId": " Daejeon01 ", "password": MEMBER["password"]})
    assert again["user"]["id"] == joined["user"]["id"]
    assert call("/api/me", token=again["accessToken"])["user"]["loginId"] == "daejeon01"
    assert MEMBER["password"] not in repository.find_password_account("daejeon01")[1]
    # 없는 아이디와 틀린 비밀번호는 같은 답을 받는다.
    wrong = {"ok": False, "reason": "invalid_credentials"}
    assert call("/api/auth/login", {**MEMBER, "password": "kkumdol-2027"}) == wrong
    assert call("/api/auth/login", {**MEMBER, "loginId": "nobody01"}) == wrong


def test_signup_refuses_taken_and_weak_values(server) -> None:
    call, repository = server
    call("/api/auth/signup", {**MEMBER, **CONSENTS})
    count = lambda: repository._connection.execute("SELECT COUNT(*) AS count FROM users").fetchone()["count"]  # noqa: E731
    before = count()
    for payload, reason in [
        (MEMBER, "id_taken"), ({**MEMBER, "loginId": "DAEJEON01"}, "id_taken"),
        # 심사용 아이디는 가입할 수 없고, 특별한 아이디라는 것도 드러나지 않는다.
        ({**JUDGE, "password": "another-pass"}, "id_taken"),
        ({**MEMBER, "loginId": "ab"}, "invalid_id"), ({"loginId": "newbie01", "password": "1234"}, "invalid_password"),
    ]:
        assert call("/api/auth/signup", {**payload, **CONSENTS}) == {"ok": False, "reason": reason}
    assert count() == before


def test_guest_keeps_records_when_making_id(server) -> None:
    call, _repository = server
    guest = call("/api/auth/demo-login", CONSENTS)
    call("/api/me/nickname", {"nickname": "기록 있는 사람"}, guest["accessToken"])
    joined = call("/api/auth/signup", {**MEMBER, "guestId": guest["guestId"]}, guest["accessToken"])
    assert joined["user"]["id"] == guest["user"]["id"] and joined["user"]["nickname"] == "기록 있는 사람"
    assert call("/api/auth/login", MEMBER)["user"]["id"] == guest["user"]["id"]
    assert call("/api/auth/signup", {**MEMBER, "loginId": "second01"}, joined["accessToken"])["reason"] == "already_member"
    # 비밀번호 없이 같은 기기의 게스트 ID만으로는 더는 들어올 수 없다.
    assert call("/api/auth/demo-login", {**CONSENTS, "guestId": guest["guestId"]})["user"]["id"] != guest["user"]["id"]


def test_repeated_guesses_are_blocked(server) -> None:
    call, _repository = server
    call("/api/auth/signup", {**MEMBER, **CONSENTS})
    guess = {**MEMBER, "password": "wrong-guess"}
    # 맞게 로그인하면 앞선 실수는 지워진다.
    for _ in range(LOGIN_ATTEMPTS_PER_ID_AND_CLIENT - 1):
        assert call("/api/auth/login", guess)["reason"] == "invalid_credentials"
    assert call("/api/auth/login", MEMBER)["ok"]
    for _ in range(LOGIN_ATTEMPTS_PER_ID_AND_CLIENT):
        assert call("/api/auth/login", guess)["reason"] == "invalid_credentials"
    assert call("/api/auth/login", MEMBER)["reason"] == "too_many_attempts"
    # 다른 곳에 있는 주인은 계속 들어올 수 있다.
    assert call("/api/auth/login", MEMBER, client="203.0.113.2")["ok"]


def test_attempts_on_one_id_are_counted_across_clients() -> None:
    if not data_services.SERVICES_AVAILABLE:
        pytest.skip("test PostgreSQL/Redis not available")
    data_services.reset_redis(data_services.TEST_REDIS_URL)
    sessions = SessionStore(data_services.TEST_REDIS_URL)
    taken = [sessions.take_attempts({f"id-client:x:{n}": 10, "id:x": LOGIN_ATTEMPTS_PER_ID}) for n in range(LOGIN_ATTEMPTS_PER_ID + 1)]
    assert all(taken[:-1]) and not taken[-1]


def test_others_cannot_lock_judges_out(server, monkeypatch) -> None:
    monkeypatch.setattr("questbook_api.server.LOGIN_ATTEMPTS_PER_ID", 5)
    call, _repository = server
    call("/api/auth/signup", {**MEMBER, **CONSENTS})
    # 여러 곳에서 한도를 넘게 틀리면 보통 아이디는 잠시 막히고, 심사용 아이디는 막히지 않는다.
    for number in range(5):
        for account in (MEMBER, JUDGE):
            call("/api/auth/login", {**account, "password": "wrong-guess"}, client=f"198.51.100.{number}")
    assert call("/api/auth/login", MEMBER)["reason"] == "too_many_attempts"
    assert call("/api/auth/login", {**JUDGE, **CONSENTS})["ok"]


def test_team_uses_same_kind_of_account_with_own_records(server) -> None:
    call, _repository = server
    judge = call("/api/auth/login", {**JUDGE, **CONSENTS})
    # 심사위원이 쓰던 기기에서 팀원 아이디로 들어가도 기록이 섞이지 않는다.
    assert call("/api/auth/login", {**TEAM, "guestId": judge["guestId"]})["reason"] == "consent_required"
    team = call("/api/auth/login", {**TEAM, **CONSENTS, "guestId": judge["guestId"]})
    assert team["user"]["isReviewAccount"] and team["user"]["id"] != judge["user"]["id"]
    assert call("/api/auth/login", {**JUDGE, "guestId": judge["guestId"]})["user"]["id"] == judge["user"]["id"]
    assert call("/api/auth/login", {**TEAM, "password": JUDGE["password"]})["reason"] == "invalid_credentials"
    assert call("/api/auth/signup", {**MEMBER, **CONSENTS, "loginId": TEAM["loginId"]})["reason"] == "id_taken"


def test_review_account_starts_partly_filled_with_marked_samples(server) -> None:
    call, repository = server
    judge = call("/api/auth/login", {**JUDGE, **CONSENTS})
    assert judge["user"]["level"]["currentLevel"] == 4 and judge["user"]["stats"]["completedQuestCount"] == len(REVIEW_SAMPLE_PLACES)
    # 예시 기록에는 표시가 있고, 다시 로그인해도 늘지 않는다.
    call("/api/auth/login", {**JUDGE, "guestId": judge["guestId"]})
    notes = call("/api/notes", token=judge["accessToken"])["notes"]
    assert len(notes) == len(REVIEW_SAMPLE_PLACES) and all(note["isSample"] for note in notes)
    # 도감은 일부만 채워 나머지를 직접 모으게 한다.
    friends = repository.list_ggumdori(judge["user"]["id"])["variants"]
    met = {friend["id"] for friend in friends if friend["unlocked"]}
    assert 3 < len(met) < len(friends) / 2, met
    # 심사용이 아닌 계정은 비어 있는 채로 시작한다.
    member = call("/api/auth/signup", {**MEMBER, **CONSENTS})
    assert member["user"]["stats"]["completedQuestCount"] == 0


def test_only_team_can_start_over(server) -> None:
    call, repository = server
    judge = call("/api/auth/login", {**JUDGE, **CONSENTS})
    team = call("/api/auth/login", {**TEAM, **CONSENTS, "guestId": judge["guestId"]})
    assert call("/api/me", token=team["accessToken"])["user"]["isTeamAccount"]
    assert not call("/api/me", token=judge["accessToken"])["user"]["isTeamAccount"]
    for account in (judge, team):
        call("/api/me/game-wins", {"wins": [{"game": "tashu", "level": 0}]}, account["accessToken"])
        repository.update_preferences(account["user"]["id"], ["bakery"])
    note = repository.list_notes(team["user"]["id"])[0]
    repository.update_note_entry(team["user"]["id"], note["id"], "review", "제목", "본문", 5)
    with pytest.raises(HTTPError) as refused:
        call("/api/me/reset", {}, judge["accessToken"])
    assert refused.value.code == 400
    fresh = call("/api/me/reset", {}, team["accessToken"])["user"]
    assert fresh["id"] == team["user"]["id"] and fresh["consent"]["ready"] and not fresh["preference"]["isConfigured"]
    assert fresh["stats"]["completedQuestCount"] == len(REVIEW_SAMPLE_PLACES)
    assert all(not note["entry"]["body"] for note in repository.list_notes(fresh["id"]))
    wins = lambda account: call("/api/me/game-wins", {"wins": []}, account["accessToken"])["wins"]  # noqa: E731
    assert not wins(team) and wins(judge)


def test_login_stops_when_attempts_cannot_be_counted() -> None:
    with pytest.raises(RuntimeError):
        SessionStore("redis://127.0.0.1:1/0").take_attempts({"id:x": 1})


def test_judges_share_id_but_not_records(server) -> None:
    call, _repository = server
    assert call("/api/auth/login", {**JUDGE, "password": "wrong-guess"})["reason"] == "invalid_credentials"
    assert call("/api/auth/login", JUDGE) == {"ok": False, "reason": "consent_required"}
    first = call("/api/auth/login", {**JUDGE, **CONSENTS})
    second = call("/api/auth/login", {**JUDGE, **CONSENTS})
    assert first["user"]["isReviewAccount"] and first["user"]["id"].startswith("review-")
    assert first["user"]["id"] != second["user"]["id"]
    # 같은 기기는 동의를 다시 하지 않고 보던 기록으로 돌아온다.
    again = call("/api/auth/login", {**JUDGE, "guestId": first["guestId"]})
    assert again["user"]["id"] == first["user"]["id"]
    assert call("/api/me", token=again["accessToken"])["user"]["isReviewAccount"]
    assert call("/api/auth/signup", MEMBER, again["accessToken"])["reason"] == "not_available"
