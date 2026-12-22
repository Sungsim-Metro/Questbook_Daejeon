# 온통대전 가맹점으로 확인된 관광지 ID를 저장하고 읽는다.
from __future__ import annotations

from datetime import datetime, timezone


# 변수 의미: 일일 배치가 통째로 바꿔 쓰는 대조 결과다. 관광공사 원본은 저장하지 않고 contentId만 둔다.
ONTONG_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS ontong_places (
  content_id TEXT PRIMARY KEY,
  merchant_name TEXT NOT NULL,
  data_as_of DATE NOT NULL,
  matched_at TIMESTAMPTZ NOT NULL
);
"""


class OntongPlacesRepositoryMixin:
    """
    입력: 호스트 저장소의 연결과 재진입 잠금.
    출력: 온통대전 가맹점 대조 결과를 관리하는 저장소 메서드.
    역할: 요청 경로에서는 가맹점 목록 전체를 읽지 않고 결과만 조회하게 한다.
    호출 예시: class QuestbookRepository(OntongPlacesRepositoryMixin): ...
    """

    def replace_ontong_places(self, rows: list[tuple[str, str]], as_of: str) -> None:
        """
        입력: (contentId, 짝지은 가맹점 상호) 목록과 자료 기준일.
        출력: 없음.
        역할: 가맹점에서 빠진 가게가 남지 않도록 한 트랜잭션에서 전체를 교체한다.
        호출 예시: repository.replace_ontong_places([("126508", "성심당")], "2026-11-06")
        """
        matched_at = datetime.now(timezone.utc)
        with self._lock, self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute("DELETE FROM ontong_places")
            cursor.executemany(
                "INSERT INTO ontong_places(content_id, merchant_name, data_as_of, matched_at) VALUES (%s, %s, %s, %s)",
                [(content_id, merchant_name, as_of, matched_at) for content_id, merchant_name in rows],
            )

    def get_ontong_places(self, content_ids: list[str]) -> dict[str, str]:
        """
        입력: 조회할 장소 contentId 목록.
        출력: 가맹점으로 확인된 contentId별 자료 기준일(YYYY-MM-DD).
        역할: 추천 응답에 붙일 표시를 한 번의 쿼리로 읽는다.
        호출 예시: ontong = repository.get_ontong_places(["126508"])
        """
        if not content_ids:
            return {}
        with self._lock:
            rows = self._connection.execute(
                "SELECT content_id, data_as_of::text AS as_of FROM ontong_places WHERE content_id = ANY(%s)",
                (content_ids,),
            ).fetchall()
        return {row["content_id"]: row["as_of"] for row in rows}
