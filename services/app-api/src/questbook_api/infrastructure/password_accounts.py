"""아이디와 비밀번호로 만든 계정을 저장한다. 비밀번호는 해시만 둔다."""
from __future__ import annotations

from datetime import datetime, timezone

PASSWORD_ACCOUNTS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS password_accounts (
  login_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
"""


class PasswordAccountsRepositoryMixin:
    """QuestbookRepository 에 아이디 계정 저장을 더한다."""

    def create_password_account(self, user_id: str, login_id: str, password_hash: str) -> bool:
        """
        입력: 사용자 ID, 아이디, 비밀번호 해시.
        출력: 만들었는지 여부. 이미 있는 아이디이거나 이 사용자에게 아이디가 있으면 False.
        역할: 새 사용자면 함께 만들고, 쓰던 체험 계정이면 기록을 그대로 둔 채 아이디만 잇는다.
        호출 예시: repository.create_password_account("usr_x", "daejeon01", hashed)
        """
        with self._lock, self._connection.transaction():
            is_new = self._connection.execute("SELECT 1 FROM users WHERE id = %s", (user_id,)).fetchone() is None
            if is_new:
                self.ensure_user(user_id)
            row = self._connection.execute(
                """INSERT INTO password_accounts(login_id, user_id, password_hash, created_at)
                   VALUES (%s, %s, %s, %s) ON CONFLICT DO NOTHING RETURNING login_id""",
                (login_id, user_id, password_hash, datetime.now(timezone.utc)),
            ).fetchone()
            if row is None and is_new:
                self._connection.execute("DELETE FROM users WHERE id = %s", (user_id,))
            return row is not None

    def find_password_account(self, login_id: str) -> tuple[str, str] | None:
        """
        입력: 아이디.
        출력: (사용자 ID, 비밀번호 해시). 없으면 None.
        역할: 로그인할 때 비밀번호를 확인할 값을 찾는다.
        호출 예시: account = repository.find_password_account("daejeon01")
        """
        with self._lock:
            row = self._connection.execute(
                "SELECT user_id, password_hash FROM password_accounts WHERE login_id = %s", (login_id,),
            ).fetchone()
            return (row["user_id"], row["password_hash"]) if row else None

    def _find_login_id(self, user_id: str) -> str | None:
        """사용자에게 이어진 아이디를 돌려준다. 없으면 None."""
        row = self._connection.execute(
            "SELECT login_id FROM password_accounts WHERE user_id = %s", (user_id,),
        ).fetchone()
        return row["login_id"] if row else None
