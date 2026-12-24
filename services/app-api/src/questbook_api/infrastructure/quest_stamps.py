"""도장 걷기 퀘스트에서 들른 곳의 도장을 저장한다."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Iterable

QUEST_STAMPS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS quest_stamps (
  instance_id TEXT NOT NULL REFERENCES user_quest_instances(id) ON DELETE CASCADE,
  stop_id TEXT NOT NULL,
  stamped_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (instance_id, stop_id)
);
"""


class QuestStampsRepositoryMixin:
    """QuestbookRepository 에 도장 저장을 더한다."""

    def add_quest_stamp(self, instance_id: str, stop_id: str) -> None:
        """
        입력: 본인 것으로 확인한 퀘스트 인스턴스 ID와 들른 곳 식별자.
        출력: 없음.
        역할: 같은 곳의 도장은 처음 받은 시각만 남긴다.
        호출 예시: repository.add_quest_stamp("uqi_x", "station")
        """
        with self._lock:
            self._connection.execute(
                """INSERT INTO quest_stamps(instance_id, stop_id, stamped_at) VALUES (%s, %s, %s)
                   ON CONFLICT (instance_id, stop_id) DO NOTHING""",
                (instance_id, stop_id, datetime.now(timezone.utc)),
            )

    def get_quest_stamps(self, instance_ids: Iterable[str]) -> dict[str, dict[str, str]]:
        """
        입력: 퀘스트 인스턴스 ID 목록.
        출력: 인스턴스별 {들른 곳 식별자: 도장을 받은 시각}. 도장이 없으면 그 인스턴스는 없다.
        역할: 목록과 완료 확인이 같은 도장을 읽게 한다.
        호출 예시: repository.get_quest_stamps(["uqi_x"]).get("uqi_x", {})
        """
        with self._lock:
            rows = self._connection.execute(
                "SELECT instance_id, stop_id, stamped_at FROM quest_stamps WHERE instance_id = ANY(%s) ORDER BY stamped_at",
                (list(instance_ids),),
            ).fetchall()
        stamps: dict[str, dict[str, str]] = {}
        for row in rows:
            stamps.setdefault(row["instance_id"], {})[row["stop_id"]] = row["stamped_at"]
        return stamps
