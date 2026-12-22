# 온통대전 가맹점 API 수집과 실패할 때의 처리를 검증한다.
from __future__ import annotations

from datetime import datetime, timezone
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

import pytest

from questbook_api import catalog_sync
from questbook_api.integrations.ontong import client as ontong_client
from test_catalog_integration import repository  # noqa: F401
from test_ontong import make_place

ROWS = [{"가맹점명": f"가게{index}", "주소": f"대전 중구 중앙로{index}", "업종명": "음식"} for index in range(1, 2501)]
SPEC = {"paths": {
    "/15178402/v1/uddi:old": {"get": {"summary": "대전광역시_온통대전 가맹점 정보_20260806"}},
    "/15178402/v1/uddi:new": {"get": {"summary": "대전광역시_온통대전 가맹점 정보_20261106"}},
}}


@pytest.fixture
def api(monkeypatch):
    """실제 HTTP로 명세와 쪽 단위 자료를 돌려주는 서버다."""
    seen = {"paths": [], "keys": set(), "fail_page": None}

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            url, query = urlparse(self.path), parse_qs(urlparse(self.path).query)
            if url.path == "/oas":
                body = SPEC
            else:
                page, size = int(query["page"][0]), int(query["perPage"][0])
                seen["paths"].append(url.path)
                seen["keys"].add(query["serviceKey"][0])
                if page == seen["fail_page"]:
                    self.send_error(500)
                    return
                body = {"page": page, "totalCount": len(ROWS), "data": ROWS[(page - 1) * size:page * size]}
            self.send_response(200)
            self.end_headers()
            self.wfile.write(json.dumps(body).encode())

        def log_message(self, *_args) -> None:
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}"
    monkeypatch.setattr(ontong_client, "SPEC_ENDPOINT", f"{base}/oas")
    monkeypatch.setattr(ontong_client, "DATA_ENDPOINT", f"{base}/api")
    yield seen
    server.shutdown()
    server.server_close()


def test_fetches_every_page_of_the_latest_dataset(api) -> None:
    directory = ontong_client.fetch_ontong_directory("a%2Bb%3D")
    assert directory.as_of == "2026-11-06"
    assert len(directory.names_by_address) == len(ROWS)
    assert api["paths"] == ["/api/15178402/v1/uddi:new"] * 3
    # 포털의 Encoding 키를 넣어도 두 번 인코딩하지 않는다.
    assert api["keys"] == {"a+b="}


def test_partial_download_is_an_error_without_the_key(api) -> None:
    api["fail_page"] = 2
    with pytest.raises(ontong_client.OntongApiError) as error:
        ontong_client.fetch_ontong_directory("secret-key")
    assert "secret-key" not in str(error.value)
    assert ontong_client.fetch_ontong_directory("") is None


def test_failed_day_keeps_previous_marks(api, repository, monkeypatch) -> None:  # noqa: F811
    places = [make_place("api-1", "가게7", "대전광역시 중구 중앙로 7"), make_place("api-2", "가게8", "대전광역시 중구 중앙로 9")]
    monkeypatch.setattr(catalog_sync, "fetch_catalog", lambda *_args, **_kwargs: (places, "live"))
    monkeypatch.setattr(catalog_sync, "load_ontong_directory", lambda: None)
    for name in ("sync_place_name_translations", "sync_place_name_localizations", "sync_place_images"):
        monkeypatch.setattr(catalog_sync, name, lambda *_args, **_kwargs: None)

    def run(day: int) -> tuple[int, dict[str, str]]:
        result = catalog_sync.run_catalog_sync(
            repository, object(), now=datetime(2026, 12, day, 1, tzinfo=timezone.utc), ontong_service_key="key",
        )
        assert result["status"] == "live"
        return result["stats"]["ontong_places"], repository.get_ontong_places(["api-1", "api-2"])

    assert run(1) == (1, {"api-1": "2026-11-06"})
    api["fail_page"] = 3
    assert run(2) == (1, {"api-1": "2026-11-06"})
