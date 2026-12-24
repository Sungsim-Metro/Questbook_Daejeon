# Questbook baseline 웹 게이트웨이와 정적 파일 서버를 제공한다.
from __future__ import annotations

import json
import gzip
import mimetypes
import os
import re
import threading
import time
from functools import lru_cache
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlparse
from urllib.request import Request, urlopen


# 변수 의미: 저장소 루트 경로다.
REPOSITORY_ROOT = Path(__file__).resolve().parents[2]
# 변수 의미: 사용자 웹 public 정적 파일 루트다.
USER_WEB_PUBLIC_ROOT = REPOSITORY_ROOT / "apps" / "user-web" / "public"
# 변수 의미: 사용자 웹 src 정적 파일 루트다.
USER_WEB_SRC_ROOT = REPOSITORY_ROOT / "apps" / "user-web" / "src"
# 변수 의미: 저장소 루트 dotenv 파일 경로다.
DOTENV_PATH = REPOSITORY_ROOT / ".env"
# 변수 의미: 프록시 요청 제한 시간 초 단위 값이다.
# 장소 상세 조회(fetch_localized_detail)는 오디오 가이드 조회와 다국어 매칭 조회를 순차로 호출하며
# 각각 UPSTREAM_TIMEOUT_SECONDS(5초)까지 기다릴 수 있어, 상위 TourAPI 서비스 중 일부가 느려지면
# 두 호출만으로도 10초를 넘길 수 있다. 게이트웨이가 앱 API보다 먼저 끊어버리지 않도록 여유를 둔다.
PROXY_TIMEOUT_SECONDS = 25
# 변수 의미: 앱 API에서 브라우저까지 보존할 프록시 응답 헤더다.
FORWARDED_RESPONSE_HEADERS = {"Cache-Control", "Content-Security-Policy", "Vary"}
# 변수 의미: gzip으로 줄여 보낼 Content-Type 앞부분이다.
COMPRESSIBLE_TYPES = ("text/", "application/javascript", "application/json", "image/svg+xml", "application/manifest+json", "application/wasm")

# 변수 의미: 화면이 부를 수 있는 곳의 목록이다. 끼어든 스크립트가 로그인 토큰을 읽어 밖으로 보내지 못하게 하려는 것이다.
# 지금은 막지 않고 어긋난 곳만 /csp-report로 알리게 한다(Report-Only). 실제 지도와 영상에서 어긋남이 없으면 막는 것으로 바꾼다.
CONTENT_SECURITY_POLICY = "; ".join([
    "default-src 'self'",
    # 'wasm-unsafe-eval'은 얼굴 필터가 기기 안에서 얼굴을 찾는 WebAssembly만 허용한다. eval은 그대로 막힌다.
    "script-src 'self' 'wasm-unsafe-eval' https://oapi.map.naver.com https://*.map.naver.com https://*.map.naver.net https://*.pstatic.net",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https:",
    "media-src 'self' blob:",
    "frame-src https://www.youtube-nocookie.com https://www.youtube.com https://place.map.kakao.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https:",
    "frame-ancestors 'none'",
    "report-uri /csp-report",
])
# 변수 의미: 화면이 보내는 오류 알림 경로다. 본문은 로그 한 줄로만 남긴다.
REPORT_PATHS = {"/csp-report", "/client-error"}
# 변수 의미: 알림 한 건의 최대 바이트와 1분에 남길 최대 건수다. 로그가 넘치지 않게 한다.
REPORT_MAX_BYTES = 8_000
REPORTS_PER_MINUTE = 60
# 변수 의미: 알림에서 로그에 남길 항목이다. 주소의 질의문이나 화면 글은 남기지 않는다.
REPORT_FIELDS = ("name", "where", "violated-directive", "blocked-uri")

# slim 이미지에는 시스템 MIME 목록이 없어 모르는 형식으로 나간다. nosniff라 그림이 보이지 않게 되므로 직접 등록한다.
mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("text/javascript", ".mjs")


def load_dotenv(path: Path) -> dict[str, str]:
    """
    입력: dotenv 파일 경로.
    출력: 파싱된 환경 변수 딕셔너리.
    역할: secret 값을 출력하지 않고 게이트웨이 설정을 읽는다.
    호출 예시: env_values = load_dotenv(DOTENV_PATH)
    """
    # 변수 의미: 파싱된 환경 변수 값이다.
    values: dict[str, str] = {}
    if not path.exists():
        return values
    # 변수 의미: dotenv 파일 전체 텍스트다.
    dotenv_text = path.read_text(encoding="utf-8")
    for raw_line in dotenv_text.splitlines():
        # 변수 의미: 앞뒤 공백을 제거한 줄이다.
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        # 변수 의미: 환경 변수 이름과 원본 값이다.
        key, raw_value = line.split("=", 1)
        values[key.strip()] = raw_value.strip().strip("'").strip('"')
    return values


def get_env(name: str, default: str = "") -> str:
    """
    입력: 환경 변수 이름과 기본값.
    출력: 실제 환경 변수 또는 dotenv 값.
    역할: 게이트웨이 실행 설정을 조회한다.
    호출 예시: host = get_env(\"QUESTBOOK_WEB_HOST\", \"0.0.0.0\")
    """
    # 변수 의미: dotenv에서 읽은 환경 변수 값이다.
    dotenv_values = load_dotenv(DOTENV_PATH)
    return os.environ.get(name, dotenv_values.get(name, default)).strip()


def get_int_env(name: str, default: int, minimum: int, maximum: int) -> int:
    """
    입력: 환경 변수 이름, 기본값, 최솟값, 최댓값.
    출력: 범위 안으로 보정된 정수 설정값.
    역할: 포트 같은 숫자 설정을 안전하게 읽는다.
    호출 예시: port = get_int_env(\"QUESTBOOK_WEB_PORT\", 8000, 1, 65535)
    """
    try:
        # 변수 의미: 파싱된 정수 값이다.
        parsed_value = int(get_env(name, str(default)))
    except ValueError:
        return default
    return max(minimum, min(maximum, parsed_value))


def safe_static_path(raw_path: str) -> tuple[Path, Path] | None:
    """
    입력: HTTP 요청 경로.
    출력: 정적 파일 실제 경로와 기준 루트 또는 None.
    역할: public과 src 밖의 파일 접근을 차단한다.
    호출 예시: result = safe_static_path(\"/src/app.js\")
    """
    # 브라우저가 한글 파일명을 percent encoding하므로 경계 검사 전에 한 번 디코딩한다.
    request_path = unquote(raw_path) if raw_path != "/" else "/index.html"
    if "\x00" in request_path:
        return None
    if request_path.startswith("/src/"):
        # 변수 의미: src 기준 상대 경로다.
        relative_path = request_path.removeprefix("/src/").lstrip("/")
        # 변수 의미: src 실제 파일 경로다.
        file_path = (USER_WEB_SRC_ROOT / relative_path).resolve()
        # 변수 의미: src 루트 실제 경로다.
        root_path = USER_WEB_SRC_ROOT.resolve()
    else:
        # 변수 의미: public 기준 상대 경로다.
        relative_path = request_path.lstrip("/")
        # 변수 의미: public 실제 파일 경로다.
        file_path = (USER_WEB_PUBLIC_ROOT / relative_path).resolve()
        # 변수 의미: public 루트 실제 경로다.
        root_path = USER_WEB_PUBLIC_ROOT.resolve()
    try:
        file_path.relative_to(root_path)
    except ValueError:
        return None
    return file_path, root_path


def get_cache_control(file_path: Path) -> str:
    """
    입력: 정적 파일 경로.
    출력: Cache-Control 값.
    역할: 화면과 코드는 배포 직후 옛 모듈과 섞이지 않게 매번 확인하고, 그림과 글꼴은 하루 동안 다시 묻지 않는다.
    호출 예시: get_cache_control(Path("public/index.html")) == "no-cache"
    """
    if file_path.suffix in {".html", ".js", ".css", ".webmanifest"}:
        return "no-cache"
    return "public, max-age=86400"


@lru_cache(maxsize=512)
def read_static_body(file_path: str, modified_ns: int, use_gzip: bool) -> bytes:
    """
    입력: 정적 파일 경로, 수정 시각, gzip 여부.
    출력: 응답 본문 바이트.
    역할: 같은 파일을 요청마다 읽고 압축하지 않게 기억한다. 수정 시각이 바뀌면 다시 읽는다.
    호출 예시: body = read_static_body("public/index.html", stat.st_mtime_ns, True)
    """
    body = Path(file_path).read_bytes()
    return gzip.compress(body) if use_gzip else body


def warm_static_cache() -> None:
    """
    입력: 없음.
    출력: 없음.
    역할: 코드와 스타일을 미리 압축해 두어, 배포 직후 한꺼번에 들어온 사람이 압축을 기다리지 않게 한다.
    호출 예시: threading.Thread(target=warm_static_cache, daemon=True).start()
    """
    for root in (USER_WEB_PUBLIC_ROOT, USER_WEB_SRC_ROOT):
        for file_path in root.rglob("*"):
            if file_path.suffix in {".html", ".js", ".css", ".webmanifest", ".mjs", ".wasm"}:
                read_static_body(str(file_path.resolve()), file_path.stat().st_mtime_ns, True)


def read_report(raw_body: bytes) -> str:
    """
    입력: 화면이 보낸 오류 알림 본문.
    출력: 로그에 적을 한 줄. 읽을 것이 없으면 "".
    역할: 정한 항목만, 질의문을 떼고 짧게 남겨 개인정보와 긴 글이 로그에 들어가지 않게 한다.
    호출 예시: read_report(b'{"name":"TypeError","where":"app.js:10"}') == "name=TypeError where=app.js:10"
    """
    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except ValueError:
        return ""
    report = payload.get("csp-report", payload) if isinstance(payload, dict) else {}
    if not isinstance(report, dict):
        return ""
    values = ((field, re.sub(r"[?#].*|\s+", " ", str(report.get(field) or "")).strip()[:160]) for field in REPORT_FIELDS)
    return " ".join(f"{field}={value}" for field, value in values if value)


def parse_byte_range(header: str, size: int) -> tuple[int, int] | None:
    """
    입력: Range 헤더, 파일 크기.
    출력: (시작, 끝) 바이트. 범위 하나가 아니거나 형식이 다르면 None.
    역할: 음악과 영상을 나눠 받는 요청만 읽고, 나머지는 전체를 보내게 한다.
    호출 예시: parse_byte_range("bytes=0-1", 100) == (0, 1)
    """
    match = re.fullmatch(r"bytes=(\d*)-(\d*)", header.strip())
    if not match or not any(match.groups()):
        return None
    first, last = match.groups()
    if not first:
        # "bytes=-500"은 끝에서 500바이트다.
        return max(0, size - int(last)), size - 1
    start = int(first)
    end = min(int(last), size - 1) if last else size - 1
    return None if last and int(last) < start else (start, end)


class QuestbookGatewayHandler(BaseHTTPRequestHandler):
    """
    입력: 브라우저 HTTP 요청.
    출력: 정적 파일 또는 앱 API 프록시 응답.
    역할: baseline 웹 서버 계층을 로컬에서 실행한다.
    호출 예시: ThreadingHTTPServer((host, port), QuestbookGatewayHandler)
    """

    server_version = "QuestbookWebGateway/0.1"
    # 파일마다 새로 연결하지 않게 연결을 이어 쓴다. 본문이 있는 응답은 모두 Content-Length를 보낸다.
    protocol_version = "HTTP/1.1"
    # 쓰지 않는 연결이 처리 줄을 오래 잡지 않게 끊는 시간(초)이다.
    timeout = 30
    # 응답 머리말과 본문을 따로 보내도 바로 나가게 한다.
    disable_nagle_algorithm = True
    # 최근 1분에 남긴 알림의 [분, 건수]다.
    _report_window = [0, 0]

    def parse_request(self) -> bool:
        """
        입력: 없음. 요청 줄과 머리말을 읽을 차례에 부른다.
        출력: 요청을 처리해도 되는지 여부.
        역할: 읽지 않는 본문이 딸린 요청은 답한 뒤 연결을 닫는다. 이어 쓰는 연결에 남은 본문이 다음 사람의 요청으로 읽히지 않게 한다.
        호출 예시: http.server가 요청마다 부른다.
        """
        if not super().parse_request():
            return False
        # 변수 의미: 본문을 Content-Length만큼 끝까지 읽는 요청인지 여부다.
        reads_body = self.command in {"POST", "PATCH"} or (self.command == "GET" and self.path.startswith("/api/"))
        length = self.headers.get("Content-Length", "0")
        if "Transfer-Encoding" in self.headers or not length.isdecimal() or (length != "0" and not reads_body):
            self.close_connection = True
        return True

    def do_OPTIONS(self) -> None:
        """
        입력: OPTIONS 요청.
        출력: CORS preflight 응답.
        역할: 로컬 개발 중 API 요청을 허용한다.
        호출 예시: OPTIONS /api/health
        """
        if self.path.startswith("/api/"):
            self._proxy_request("OPTIONS")
            return
        self.send_response(HTTPStatus.NO_CONTENT)
        self._send_common_headers("application/json")
        self.end_headers()

    def do_GET(self) -> None:
        """
        입력: GET 요청.
        출력: 정적 파일 또는 프록시 응답.
        역할: `/api`는 앱 서버로 보내고 나머지는 PWA 파일을 제공한다.
        호출 예시: GET / 또는 GET /api/me
        """
        if self.path.startswith("/api/") or self.path == "/health":
            self._proxy_request("GET")
            return
        self._serve_static_file()

    def do_HEAD(self) -> None:
        """
        입력: HEAD 요청.
        출력: GET과 같은 머리말. 본문은 보내지 않는다.
        역할: 상태 점검 도구가 살아 있는 서버를 장애로 보지 않게 한다.
        호출 예시: HEAD /health
        """
        self.do_GET()

    def do_POST(self) -> None:
        """
        입력: POST 요청.
        출력: 앱 API 프록시 응답.
        역할: 퀘스트 수락과 완료 요청을 앱 서버로 전달한다.
        호출 예시: POST /api/quests/uqi_x/complete
        """
        if self.path.startswith("/api/"):
            self._proxy_request("POST")
            return
        if self.path in REPORT_PATHS:
            self._keep_report()
            return
        # 읽지 않은 본문이 다음 요청으로 읽히지 않게 연결을 닫는다.
        self.close_connection = True
        self._send_json(HTTPStatus.NOT_FOUND, {"error": "not_found"})

    def do_PATCH(self) -> None:
        """
        입력: PATCH 요청.
        출력: 앱 API 프록시 응답.
        역할: 수첩 기록 수정 요청을 앱 서버로 전달한다.
        호출 예시: PATCH /api/notes/note_x
        """
        if self.path.startswith("/api/"):
            self._proxy_request("PATCH")
            return
        self.close_connection = True
        self._send_json(HTTPStatus.NOT_FOUND, {"error": "not_found"})

    def _keep_report(self) -> None:
        """
        입력: 화면 오류 또는 CSP 어긋남 알림.
        출력: 204 응답.
        역할: 사용자가 겪은 실패를 운영자가 서버 로그에서 볼 수 있게 한다.
        호출 예시: POST /client-error {"name": "TypeError", "where": "app.js:10"}
        """
        # 변수 의미: 받은 본문 길이다. 너무 길면 읽지 않고 연결을 닫는다.
        length = int(self.headers.get("Content-Length", "0") or 0)
        line = read_report(self.rfile.read(length)) if 0 < length <= REPORT_MAX_BYTES else ""
        self.close_connection = self.close_connection or length > REPORT_MAX_BYTES
        minute = int(time.time() // 60)
        window = QuestbookGatewayHandler._report_window
        if window[0] != minute:
            window[:] = [minute, 0]
        if line and window[1] < REPORTS_PER_MINUTE:
            window[1] += 1
            print(f"{self.path.removeprefix('/')} {line}", flush=True)
        self.send_response(HTTPStatus.NO_CONTENT)
        self._send_common_headers("application/json")
        self.end_headers()

    def _write_body(self, body: bytes) -> None:
        """
        입력: 응답 본문.
        출력: 없음.
        역할: HEAD에는 머리말만 보낸다.
        호출 예시: self._write_body(response_body)
        """
        if self.command != "HEAD":
            self.wfile.write(body)

    def log_message(self, format: str, *args: Any) -> None:
        """
        입력: 표준 HTTP 로그 포맷과 인자.
        출력: 없음.
        역할: 기본 요청 로그를 억제한다.
        호출 예시: self.log_message(\"%s\", \"ok\")
        """
        return

    def _serve_static_file(self) -> None:
        """
        입력: 현재 GET 요청 경로.
        출력: 정적 파일 응답.
        역할: 사용자 PWA 파일을 제공하고 SPA fallback을 처리한다.
        호출 예시: self._serve_static_file()
        """
        # 변수 의미: 파싱된 URL 경로다.
        parsed_url = urlparse(self.path)
        # 변수 의미: 안전하게 정규화한 정적 파일 경로와 루트다.
        path_result = safe_static_path(parsed_url.path)
        if path_result is None:
            self._send_json(HTTPStatus.FORBIDDEN, {"error": "forbidden"})
            return
        # 변수 의미: 실제 정적 파일 경로다.
        file_path, _root_path = path_result
        if not file_path.exists() or not file_path.is_file():
            if file_path.suffix:
                # 없는 파일에 앱 화면을 200으로 돌려주면 약관 링크가 앱을 다시 열고, 빠진 모듈이 HTML로 읽힌다.
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "not_found"})
                return
            file_path = USER_WEB_PUBLIC_ROOT / "index.html"
        if not file_path.exists():
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "user_web_not_built"})
            return

        # 변수 의미: 파일 확장자 기반 Content-Type이다.
        content_type = mimetypes.guess_type(str(file_path))[0] or "application/octet-stream"
        # 변수 의미: gzip 압축을 적용할지 여부다.
        use_gzip = "gzip" in self.headers.get("Accept-Encoding", "") and content_type.startswith(COMPRESSIBLE_TYPES)
        # 변수 의미: 파일이 바뀌었는지 가리는 수정 시각과 크기다.
        file_stat = file_path.stat()
        # 변수 의미: 브라우저가 가진 파일이 최신인지 확인하는 값이다.
        etag = f'"{file_stat.st_mtime_ns:x}-{file_stat.st_size:x}{"-gz" if use_gzip else ""}"'
        # 변수 의미: 바뀌었을 때만 다시 받게 하는 응답 헤더다.
        headers = {"ETag": etag, "Cache-Control": get_cache_control(file_path)}
        if file_path.suffix == ".html":
            headers["Content-Security-Policy-Report-Only"] = CONTENT_SECURITY_POLICY
        if content_type.startswith(COMPRESSIBLE_TYPES):
            headers["Vary"] = "Accept-Encoding"
        if self.headers.get("If-None-Match") == etag:
            self._send_static(HTTPStatus.NOT_MODIFIED, content_type, headers, b"")
            return

        # 변수 의미: 응답 본문이다.
        body = read_static_body(str(file_path), file_stat.st_mtime_ns, use_gzip)
        if use_gzip:
            headers["Content-Encoding"] = "gzip"
            self._send_static(HTTPStatus.OK, content_type, headers, body)
            return

        # 아이폰은 음악과 영상을 나눠 받을 수 없으면 재생하지 않는다.
        headers["Accept-Ranges"] = "bytes"
        byte_range = parse_byte_range(self.headers.get("Range", ""), len(body))
        if byte_range is None:
            self._send_static(HTTPStatus.OK, content_type, headers, body)
            return
        start, end = byte_range
        if start >= len(body):
            headers["Content-Range"] = f"bytes */{len(body)}"
            self._send_static(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE, content_type, headers, b"")
            return
        headers["Content-Range"] = f"bytes {start}-{end}/{len(body)}"
        self._send_static(HTTPStatus.PARTIAL_CONTENT, content_type, headers, body[start:end + 1])

    def _send_static(self, status: HTTPStatus, content_type: str, headers: dict[str, str], body: bytes) -> None:
        """
        입력: 상태 코드, Content-Type, 추가 헤더, 본문.
        출력: 정적 파일 응답.
        역할: 상태마다 같은 순서로 헤더와 본문을 보낸다.
        호출 예시: self._send_static(HTTPStatus.OK, "text/css", headers, body)
        """
        self.send_response(status)
        self._send_common_headers(content_type)
        for name, value in headers.items():
            self.send_header(name, value)
        if status != HTTPStatus.NOT_MODIFIED:
            self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self._write_body(body)

    def _proxy_request(self, method: str) -> None:
        """
        입력: HTTP 메서드.
        출력: 앱 API 프록시 응답.
        역할: 브라우저가 같은 origin으로 호출한 `/api` 요청을 내부 앱 서버로 전달한다.
        호출 예시: self._proxy_request(\"GET\")
        """
        # 변수 의미: 내부 앱 API 기본 URL이다.
        app_api_base_url = get_env("QUESTBOOK_APP_API_BASE_URL", "http://127.0.0.1:8100")
        # 변수 의미: 프록시 대상 URL이다.
        target_url = f"{app_api_base_url}{self.path}"
        # 변수 의미: 요청 본문 길이다.
        content_length = int(self.headers.get("Content-Length", "0"))
        # 변수 의미: 요청 본문 바이트다.
        body = self.rfile.read(content_length) if content_length > 0 else None
        # 변수 의미: 앱 API로 전달할 헤더다.
        headers = {"Content-Type": self.headers.get("Content-Type", "application/json")}
        if self.headers.get("Authorization"):
            headers["Authorization"] = self.headers["Authorization"]
        # 로그인 시도를 사람마다 세도록 접속한 곳을 알린다. 맨 뒤 값은 바로 앞의 HTTPS 입구가 적은 것이라 이용자가 꾸밀 수 없다.
        headers["X-Questbook-Client"] = (
            self.headers.get("X-Forwarded-For", "").split(",")[-1].strip() or self.client_address[0]
        )
        try:
            # 변수 의미: 앱 API 프록시 요청 객체다.
            request = Request(target_url, data=body, headers=headers, method=method)
            with urlopen(request, timeout=PROXY_TIMEOUT_SECONDS) as response:
                # 변수 의미: 앱 API 응답 본문이다.
                response_body = response.read()
                # 변수 의미: 앱 API 응답 Content-Type이다.
                content_type = response.headers.get("Content-Type", "application/json")
                self.send_response(response.status)
                self._send_common_headers(content_type)
                self._forward_selected_headers(response.headers)
                self.send_header("Content-Length", str(len(response_body)))
                self.end_headers()
                self._write_body(response_body)
        except HTTPError as error:
            # 변수 의미: 앱 API 오류 응답 본문이다.
            error_body = error.read()
            self.send_response(error.code)
            self._send_common_headers(error.headers.get("Content-Type", "application/json"))
            self._forward_selected_headers(error.headers)
            self.send_header("Content-Length", str(len(error_body)))
            self.end_headers()
            self._write_body(error_body)
        except (URLError, TimeoutError) as error:
            self._send_json(
                HTTPStatus.BAD_GATEWAY,
                {"error": "app_api_unavailable", "message": str(error.reason if isinstance(error, URLError) else error)},
            )

    def _send_json(self, status: HTTPStatus, payload: dict[str, Any]) -> None:
        """
        입력: HTTP 상태와 JSON 페이로드.
        출력: JSON HTTP 응답.
        역할: 게이트웨이 자체 오류 응답 형식을 통일한다.
        호출 예시: self._send_json(HTTPStatus.NOT_FOUND, {\"error\": \"not_found\"})
        """
        # 변수 의미: JSON 응답 본문이다.
        response_body = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
        self.send_response(status)
        self._send_common_headers("application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(response_body)))
        self.end_headers()
        self._write_body(response_body)

    def _forward_selected_headers(self, headers: Any) -> None:
        """
        입력: 앱 API 응답 헤더 매핑.
        출력: 없음.
        역할: OAuth callback과 인증 API의 캐시·보안 헤더를 브라우저까지 보존한다.
        호출 예시: self._forward_selected_headers(response.headers)
        """
        for header_name in FORWARDED_RESPONSE_HEADERS:
            # 변수 의미: 앱 API가 내려준 보존 대상 헤더 값이다.
            header_value = headers.get(header_name)
            if header_value:
                self.send_header(header_name, header_value)

    def _send_common_headers(self, content_type: str) -> None:
        """
        입력: 응답 Content-Type.
        출력: 없음.
        역할: baseline 웹 서버 보안 헤더를 공통 적용한다.
        호출 예시: self._send_common_headers(\"text/html\")
        """
        self.send_header("Content-Type", content_type)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Permissions-Policy", "geolocation=(self), camera=(self)")


def run_gateway() -> None:
    """
    입력: 없음.
    출력: 없음.
    역할: 환경 변수 설정으로 웹 게이트웨이를 실행한다.
    호출 예시: python services/web-gateway/gateway.py
    """
    # 변수 의미: 게이트웨이 바인드 호스트다.
    host = get_env("QUESTBOOK_WEB_HOST", get_env("QUESTBOOK_HOST", "0.0.0.0"))
    # 변수 의미: 게이트웨이 바인드 포트다.
    port = get_int_env("QUESTBOOK_WEB_PORT", get_int_env("QUESTBOOK_PORT", 8000, 1, 65535), 1, 65535)
    threading.Thread(target=warm_static_cache, daemon=True).start()
    # 변수 의미: 웹 게이트웨이 HTTP 서버다.
    server = ThreadingHTTPServer((host, port), QuestbookGatewayHandler)
    print(f"Questbook web gateway listening on http://{host}:{port}")
    print(f"Proxying /api to {get_env('QUESTBOOK_APP_API_BASE_URL', 'http://127.0.0.1:8100')}")
    server.serve_forever()


if __name__ == "__main__":
    run_gateway()
