# 온누리상품권을 쓸 수 있는 관광지 대조 결과를 저장하고 읽는다.
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from questbook_api.domain.onnuri import OnnuriMatch


# 변수 의미: 일일 배치가 통째로 바꿔 쓰는 대조 결과다. 관광공사 원본은 저장하지 않고 contentId만 둔다.
ONNURI_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS onnuri_places (
  content_id TEXT PRIMARY KEY,
  matched_name TEXT NOT NULL,
  accepts_paper BOOLEAN NOT NULL,
  accepts_digital BOOLEAN NOT NULL,
  market_merchants INTEGER NOT NULL,
  data_as_of DATE NOT NULL,
  matched_at TIMESTAMPTZ NOT NULL
);
"""


class OnnuriPlacesRepositoryMixin:
    """
    입력: 호스트 저장소의 연결과 재진입 잠금.
    출력: 온누리상품권 대조 결과를 관리하는 저장소 메서드.
    역할: 요청 경로에서는 가맹점 목록 전체를 읽지 않고 결과만 조회하게 한다.
    호출 예시: class QuestbookRepository(OnnuriPlacesRepositoryMixin): ...
    """

    def replace_onnuri_places(self, rows: list[tuple[str, OnnuriMatch]], as_of: str) -> None:
        """
        입력: (contentId, 대조 결과) 목록과 자료 기준일.
        출력: 없음.
        역할: 가맹점에서 빠진 곳이 남지 않도록 한 트랜잭션에서 전체를 교체한다.
        호출 예시: repository.replace_onnuri_places([("1", OnnuriMatch("중앙시장", True, True, 120))], "2026-10-31")
        """
        matched_at = datetime.now(timezone.utc)
        with self._lock, self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute("DELETE FROM onnuri_places")
            cursor.executemany(
                """
                INSERT INTO onnuri_places(
                  content_id, matched_name, accepts_paper, accepts_digital, market_merchants, data_as_of, matched_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                [
                    (content_id, match.matched_name, match.accepts_paper, match.accepts_digital,
                     match.market_merchants, as_of, matched_at)
                    for content_id, match in rows
                ],
            )

    def get_onnuri_places(self, content_ids: list[str]) -> dict[str, dict[str, Any]]:
        """
        입력: 조회할 장소 contentId 목록.
        출력: 온누리상품권을 쓸 수 있는 contentId별 화면용 정보.
        역할: 추천 응답에 붙일 표시를 한 번의 쿼리로 읽는다.
        호출 예시: onnuri = repository.get_onnuri_places(["126508"])
        """
        if not content_ids:
            return {}
        with self._lock:
            rows = self._connection.execute(
                """
                SELECT content_id, data_as_of::text AS as_of, accepts_paper, accepts_digital, market_merchants
                FROM onnuri_places WHERE content_id = ANY(%s)
                """,
                (content_ids,),
            ).fetchall()
        return {
            row["content_id"]: {
                "asOf": row["as_of"], "paper": row["accepts_paper"], "digital": row["accepts_digital"],
                "marketMerchants": row["market_merchants"],
            }
            for row in rows
        }
