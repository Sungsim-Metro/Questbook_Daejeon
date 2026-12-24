"""웹 게이트웨이가 정적 파일을 돌려주는 방식을 확인한다."""

from __future__ import annotations

import importlib.util
import socket
import threading
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from pathlib import Path

import pytest

GATEWAY_PATH = Path(__file__).resolve().parents[2] / "web-gateway" / "gateway.py"


@pytest.fixture(scope="module")
def request_gateway():
    """
    입력: 없음.
    출력: 경로와 헤더로 GET 요청을 보내는 함수.
    역할: 실제 게이트웨이를 빈 포트에 띄워 응답을 그대로 본다.
    호출 예시: status, headers, body = request_gateway("/", {})
    """
    spec = importlib.util.spec_from_file_location("questbook_gateway", GATEWAY_PATH)
    gateway = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(gateway)
    server = ThreadingHTTPServer(("127.0.0.1", 0), gateway.QuestbookGatewayHandler)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    def request(path: str, headers: dict[str, str] | None = None, method: str = "GET", body: str | None = None):
        connection = HTTPConnection("127.0.0.1", server.server_port, timeout=5)
        connection.request(method, path, body=body, headers=headers or {})
        response = connection.getresponse()
        body = response.read()
        connection.close()
        return response.status, response.headers, body

    request.port = server.server_port
    yield request
    server.shutdown()
    server.server_close()


def test_unchanged_file_is_not_sent_again(request_gateway) -> None:
    status, headers, body = request_gateway("/src/app.js", {"Accept-Encoding": "gzip"})
    assert (status, headers["Cache-Control"], headers["Content-Encoding"]) == (200, "no-cache", "gzip")
    assert body
    status, _headers, body = request_gateway("/src/app.js", {"Accept-Encoding": "gzip", "If-None-Match": headers["ETag"]})
    assert (status, body) == (304, b"")


def test_missing_file_is_404_but_app_route_opens_app(request_gateway) -> None:
    assert request_gateway("/policy/missing.html")[0] == 404
    assert request_gateway("/src/missing.js")[0] == 404
    status, headers, _body = request_gateway("/quests")
    assert (status, headers["Content-Type"]) == (200, "text/html")


def test_music_can_be_read_in_parts(request_gateway) -> None:
    path = "/assets/audio/bgm-travel-gogo.mp3"
    _status, headers, whole = request_gateway(path)
    assert headers["Accept-Ranges"] == "bytes"
    status, headers, part = request_gateway(path, {"Range": "bytes=10-19"})
    assert (status, part, headers["Content-Range"]) == (206, whole[10:20], f"bytes 10-19/{len(whole)}")
    assert request_gateway(path, {"Range": "bytes=-5"})[2] == whole[-5:]
    assert request_gateway(path, {"Range": f"bytes={len(whole)}-"})[0] == 416


def test_webp_has_image_type(request_gateway) -> None:
    assert request_gateway("/assets/splash/start-screen.webp")[1]["Content-Type"] == "image/webp"


def test_one_connection_serves_many_files_and_head(request_gateway) -> None:
    connection = HTTPConnection("127.0.0.1", request_gateway.port, timeout=5)
    for method, path in (("HEAD", "/"), ("GET", "/src/app.js"), ("GET", "/src/missing.js"), ("HEAD", "/src/app.js"), ("GET", "/")):
        connection.request(method, path)
        response = connection.getresponse()
        body = response.read()
        assert response.version == 11
        assert not response.will_close
        assert (method == "HEAD") == (body == b"")
    connection.close()


@pytest.mark.parametrize("head", [
    "GET / HTTP/1.1\r\nHost: x\r\nContent-Length: {length}\r\n\r\n",
    "OPTIONS / HTTP/1.1\r\nHost: x\r\nContent-Length: {length}\r\n\r\n",
    "POST /csp-report HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\n\r\n",
])
def test_unread_body_is_never_taken_as_the_next_request(request_gateway, head) -> None:
    """입력: 본문에 다른 요청을 숨긴 요청. 출력: 없음. 역할: 숨긴 요청에는 답하지 않고 연결을 닫는지 본다. 호출 예시: pytest"""
    hidden = "GET /src/tokens.css HTTP/1.1\r\nHost: x\r\n\r\n"
    with socket.create_connection(("127.0.0.1", request_gateway.port), timeout=5) as connection:
        connection.sendall((head.format(length=len(hidden)) + hidden).encode())
        answer = b""
        while chunk := connection.recv(65536):
            answer += chunk
    assert answer.count(b"HTTP/1.1 ") == 1


def test_page_reports_policy_and_scripts_are_files(request_gateway) -> None:
    _status, headers, body = request_gateway("/")
    policy = headers["Content-Security-Policy-Report-Only"]
    assert "object-src 'none'" in policy and "report-uri /csp-report" in policy
    # 화면에 바로 쓴 스크립트는 정책에 걸리므로 두지 않는다.
    assert b"<script>" not in body and b" onload=" not in body and b" onclick=" not in body


def test_face_filter_files_run_under_policy_and_are_compressed(request_gateway) -> None:
    _status, headers, _body = request_gateway("/")
    assert "'wasm-unsafe-eval'" in headers["Content-Security-Policy-Report-Only"]
    # 형식이 다르면 브라우저가 스트리밍으로 읽지 못하거나 nosniff에 막힌다.
    status, headers, _body = request_gateway("/assets/face/0.10.35/runtime.wasm", {"Accept-Encoding": "gzip"})
    assert (status, headers["Content-Type"], headers["Content-Encoding"]) == (200, "application/wasm", "gzip")
    status, headers, _body = request_gateway("/assets/face/0.10.35/vision.mjs")
    assert status == 200 and headers["Content-Type"].startswith("text/javascript")


def test_error_report_keeps_only_short_fields(request_gateway, capfd) -> None:
    body = '{"name": "TypeError", "where": "app.js:10?token=secret", "note": "private"}'
    assert request_gateway("/client-error", method="POST", body=body)[0] == 204
    line = capfd.readouterr().out
    assert "client-error name=TypeError where=app.js:10" in line
    assert "secret" not in line and "private" not in line
    assert request_gateway("/client-error", method="POST", body="x" * 9000)[0] == 204
    assert request_gateway("/unknown", method="POST", body="{}")[0] == 404
