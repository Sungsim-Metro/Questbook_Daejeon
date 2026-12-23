# 장소별 유튜브 쇼츠 검색 결과를 잠시 저장하고 읽는다.
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from psycopg.types.json import Jsonb


# 변수 의미: 하루 검색 100회 한도를 아끼는 저장소다. 맞는 영상이 없었던 장소도 빈 목록으로 남긴다.
PLACE_SHORTS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS place_shorts (
  content_id TEXT PRIMARY KEY,
  shorts_json JSONB NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL
);
"""
# 변수 의미: YouTube API 정책이 허락하는 최대 보관 기간이다. 넘은 결과는 읽지 않고 지운다.
MAX_STORED_AGE = timedelta(days=30)


class PlaceShortsRepositoryMixin:
    """
    입력: 호스트 저장소의 연결과 재진입 잠금.
    출력: 쇼츠 검색 결과를 관리하는 저장소 메서드.
    역할: 서버를 다시 켜도 같은 장소를 또 검색하지 않게 한다.
    호출 예시: class QuestbookRepository(PlaceShortsRepositoryMixin): ...
    """

    def get_catalog_place_title(self, content_id: str) -> str:
        """
        입력: 장소 contentId.
        출력: 카탈로그의 국문 장소명. 모르는 장소면 빈 문자열.
        역할: 검색어를 화면이 아니라 서버가 정해, 아무 말이나 검색해 한도를 쓰지 못하게 한다.
        호출 예시: name = repository.get_catalog_place_title("126508")
        """
        with self._lock:
            row = self._connection.execute(
                "SELECT title FROM tourism_catalog_places WHERE content_id = %s", (content_id,),
            ).fetchone()
        return row["title"] if row else ""

    def get_place_shorts(self, content_id: str) -> tuple[list[dict[str, Any]], datetime] | None:
        """
        입력: 장소 contentId.
        출력: (쇼츠 목록, 검색한 시각). 저장한 결과가 없거나 보관 기간이 지났으면 None.
        역할: 저장한 결과를 새로 검색할지 정할 시각과 함께 준다.
        호출 예시: stored = repository.get_place_shorts("126508")
        """
        with self._lock:
            row = self._connection.execute(
                "SELECT shorts_json, fetched_at FROM place_shorts WHERE content_id = %s AND fetched_at > %s",
                (content_id, datetime.now(timezone.utc) - MAX_STORED_AGE),
            ).fetchone()
        # 이 저장소의 연결은 시각을 ISO 문자열로 돌려준다.
        return (row["shorts_json"], datetime.fromisoformat(row["fetched_at"])) if row else None

    def save_place_shorts(self, content_id: str, shorts: list[dict[str, Any]]) -> None:
        """
        입력: 장소 contentId와 쇼츠 목록.
        출력: 없음.
        역할: 결과를 바꿔 쓰면서 보관 기간이 지난 다른 장소의 결과도 지운다.
        호출 예시: repository.save_place_shorts("126508", shorts)
        """
        now = datetime.now(timezone.utc)
        with self._lock, self._connection.transaction():
            self._connection.execute("DELETE FROM place_shorts WHERE fetched_at <= %s", (now - MAX_STORED_AGE,))
            self._connection.execute(
                """
                INSERT INTO place_shorts(content_id, shorts_json, fetched_at) VALUES (%s, %s, %s)
                ON CONFLICT (content_id) DO UPDATE SET shorts_json = EXCLUDED.shorts_json, fetched_at = EXCLUDED.fetched_at
                """,
                (content_id, Jsonb(shorts), now),
            )
