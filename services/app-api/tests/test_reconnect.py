# DB 연결이 끊긴 뒤 API 저장소가 스스로 복구하는지 실제 PostgreSQL로 검증한다.
from __future__ import annotations

from pathlib import Path
import sys

import psycopg
import pytest

APP_API_SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(APP_API_SRC))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import data_services
from questbook_api.infrastructure.repository import QuestbookRepository

pytestmark = pytest.mark.skipif(not data_services.SERVICES_AVAILABLE, reason="test PostgreSQL/Redis not available")


@pytest.mark.parametrize("auto_reconnect", [True, False])
def test_health_check_restores_a_dropped_connection_only_when_enabled(auto_reconnect: bool) -> None:
    url = data_services.ensure_test_database()
    repository = QuestbookRepository(url, auto_reconnect=auto_reconnect)
    try:
        assert repository.is_healthy()
        backend = repository._connection.info.backend_pid
        with psycopg.connect(url, autocommit=True) as admin:
            admin.execute("SELECT pg_terminate_backend(%s)", (backend,))
        # 끊긴 것을 처음 만난 요청은 실패하고, 다음 요청부터 새 연결을 쓴다.
        assert not repository.is_healthy()
        assert repository.is_healthy() is auto_reconnect
    finally:
        repository.close()
