"""미니 게임에서 이긴 기록(게임 뱃지)을 저장하고 게임 꿈돌이를 지급한다."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Iterable

GAME_WINS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS game_wins (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  level SMALLINT NOT NULL CHECK (level BETWEEN 0 AND 2),
  won_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (user_id, game, level)
);
"""


class GameWinsRepositoryMixin:
    """QuestbookRepository 에 게임 뱃지 저장을 더한다."""

    def add_game_wins(self, user_id: str, wins: Iterable[tuple[str, int]]) -> dict[str, Any]:
        """
        입력: 사용자 ID와 (게임, 난이도) 목록. 빈 목록이면 저장된 기록만 읽는다.
        출력: 지금까지의 게임 뱃지와 이번에 새로 만난 꿈돌이.
        역할: 같은 뱃지는 한 번만 저장하고, 뱃지 수에 맞는 게임 꿈돌이를 같은 트랜잭션에서 지급한다.
        호출 예시: result = repository.add_game_wins("demo-user", [("tashu", 2)])
        """
        won_at = datetime.now(timezone.utc)
        with self._lock, self._connection.transaction():
            self._connection.execute("SELECT id FROM users WHERE id = %s FOR UPDATE", (user_id,))
            for game, level in wins:
                self._connection.execute(
                    """INSERT INTO game_wins(user_id, game, level, won_at) VALUES (%s, %s, %s, %s)
                       ON CONFLICT (user_id, game, level) DO NOTHING""",
                    (user_id, game, level, won_at),
                )
            unlocked, _ = self._sync_completion_ggumdori(user_id)
            rows = self._connection.execute(
                "SELECT game, level FROM game_wins WHERE user_id = %s ORDER BY won_at, game, level", (user_id,),
            ).fetchall()
            return {
                "wins": [{"game": row["game"], "level": row["level"]} for row in rows],
                "unlockedGgumdori": [
                    {"id": row["id"], "name": row["name"], "tier": row["tier"], "imageRef": row["image_ref"]}
                    for row in unlocked if row["theme_category"] == "game"
                ],
            }

    def _game_win_times(self, user_id: str) -> list[Any]:
        """게임 뱃지를 얻은 시각을 얻은 순서대로 돌려준다."""
        rows = self._connection.execute(
            "SELECT won_at FROM game_wins WHERE user_id = %s ORDER BY won_at, game, level", (user_id,),
        ).fetchall()
        return [row["won_at"] for row in rows]
