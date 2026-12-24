# 로그아웃한 토큰 끊기, 기록 옮기기 코드, 퀘스트 그만두기를 실제 HTTP 핸들러로 확인한다.
from __future__ import annotations

from http.server import ThreadingHTTPServer
from pathlib import Path
import sys
from threading import Thread

import pytest


# 변수 의미: 테스트에서 앱 API 패키지와 다른 테스트의 도우미를 import하기 위한 경로다.
TESTS_ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(TESTS_ROOT.parent / "src"))
sys.path.insert(0, str(TESTS_ROOT))

import data_services  # noqa: E402
from questbook_api.application.baseline_service import BaselineQuestbookService  # noqa: E402
from questbook_api.infrastructure.cache import TourPlaceRedisCache  # noqa: E402
from questbook_api.infrastructure.repository import QuestbookRepository  # noqa: E402
from questbook_api.infrastructure.session_store import SessionStore  # noqa: E402
from questbook_api.integrations.tourapi.client import TourApiClient  # noqa: E402
from questbook_api.integrations.tourapi.photos import PlacePhotoClient  # noqa: E402
from questbook_api.server import AppState, create_handler  # noqa: E402
from test_profile_integration import build_test_settings, request_json  # noqa: E402


@pytest.fixture
def call():
    """
    입력: 없음.
    출력: (경로, 본문, 토큰)으로 실제 서버에 묻는 함수.
    역할: 테스트마다 비운 DB와 Redis로 서버를 켜고 끝나면 끈다.
    호출 예시: status, body = call("/api/auth/logout", {}, token)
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
        settings=build_test_settings(database_url), repository=repository, cache=cache,
        service=BaselineQuestbookService(repository, cache, TourApiClient("")), oauth_state=object(),
        sessions=SessionStore(data_services.TEST_REDIS_URL),
    )
    server = ThreadingHTTPServer(("127.0.0.1", 0), create_handler(state))
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()

    def request(path: str, payload: dict | None = None, token: str = "") -> tuple[int, dict]:
        url = f"http://127.0.0.1:{server.server_address[1]}{path}"
        return request_json(url, method="GET" if payload is None else "POST", payload=payload, token=token)

    yield request
    server.shutdown()
    server.server_close()
    thread.join(timeout=5)
    repository.close()


def login(call, **extra: object) -> dict:
    """
    입력: 요청 함수, 더할 본문.
    출력: 게스트 로그인 응답.
    역할: 필수 동의를 마친 게스트로 들어간다.
    호출 예시: guest = login(call)
    """
    status, body = call("/api/auth/demo-login", {
        "ageConfirmed": True, "privacyConsent": True, "locationConsent": True, **extra,
    })
    assert status == 200
    return body


def test_logged_out_token_stops_working(call) -> None:
    guest = login(call)
    assert call("/api/me", token=guest["accessToken"])[0] == 200
    assert call("/api/auth/logout", {}, guest["accessToken"]) == (200, {"ok": True})
    assert call("/api/me", token=guest["accessToken"])[0] == 401
    # 로그아웃만 했으면 같은 기기에서 쓰던 계정으로 돌아온다.
    assert login(call, guestId=guest["guestId"])["user"]["id"] == guest["user"]["id"]


def test_erased_guest_id_cannot_return(call) -> None:
    guest, other = login(call), login(call)
    # 남의 게스트 ID를 보내도 그 사람의 연결은 끊기지 않는다.
    call("/api/auth/logout", {"guestId": other["guestId"]}, guest["accessToken"])
    assert login(call, guestId=other["guestId"])["user"]["id"] == other["user"]["id"]
    again = login(call, guestId=guest["guestId"])
    call("/api/auth/logout", {"guestId": guest["guestId"]}, again["accessToken"])
    assert login(call, guestId=guest["guestId"])["user"]["id"] != guest["user"]["id"]


def test_transfer_code_moves_account_once(call) -> None:
    guest = login(call)
    status, issued = call("/api/auth/transfer-code", {"data": {"plans": {"2026-12-24": []}}}, guest["accessToken"])
    assert status == 200 and len(issued["code"]) == 10
    typed = f"{issued['code'][:5]}-{issued['code'][5:].lower()}"
    moved = call("/api/auth/transfer-code/redeem", {"code": typed})[1]
    assert moved["user"]["id"] == guest["user"]["id"]
    assert moved["guestId"] != guest["guestId"]
    assert moved["data"] == {"plans": {"2026-12-24": []}}
    assert call("/api/me", token=moved["accessToken"])[0] == 200
    assert call("/api/auth/transfer-code/redeem", {"code": issued["code"]})[1] == {"ok": False, "reason": "invalid_code"}
    assert call("/api/auth/transfer-code", {"data": {}})[0] == 401


def test_abandoned_quest_can_start_again(call) -> None:
    token = login(call)["accessToken"]
    items = call("/api/recommendations?lat=36.3275&lng=127.4273", token=token)[1]["recommendations"]
    quest_id = items[0]["quest"]["instanceId"]
    assert call(f"/api/quests/{quest_id}/abandon", {}, token)[1] == {"ok": False, "reason": "not_in_progress"}
    call(f"/api/quests/{quest_id}/accept", {}, token)
    other = login(call)["accessToken"]
    assert call(f"/api/quests/{quest_id}/abandon", {}, other)[1]["ok"] is False
    assert call(f"/api/quests/{quest_id}/abandon", {}, token)[1] == {"ok": True, "status": "recommended"}
    assert call(f"/api/quests/{quest_id}/accept", {}, token)[1]["status"] == "accepted"


def test_photos_carry_small_size(monkeypatch) -> None:
    client = PlacePhotoClient("key")
    monkeypatch.setattr(client, "_request", lambda *_args: [
        {"originimgurl": "http://tong.visitkorea.or.kr/a.jpg", "smallimageurl": "http://tong.visitkorea.or.kr/s.jpg"},
        {"originimgurl": "http://tong.visitkorea.or.kr/b.jpg"},
    ])
    photos = client._place_photos("1")
    assert [photo["thumbnailUrl"] for photo in photos] == [
        "https://tong.visitkorea.or.kr/s.jpg", "https://tong.visitkorea.or.kr/b.jpg",
    ]
