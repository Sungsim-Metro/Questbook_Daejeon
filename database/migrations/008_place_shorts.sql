-- 장소별 유튜브 쇼츠 검색 결과를 최대 30일 보관한다. 앱 시작 때도 같은 테이블을 만든다.
BEGIN;

CREATE TABLE IF NOT EXISTS place_shorts (
  content_id TEXT PRIMARY KEY,
  shorts_json JSONB NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL
);

COMMIT;
