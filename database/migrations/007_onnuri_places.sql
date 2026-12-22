-- 온누리상품권을 쓸 수 있는 관광지 대조 결과를 추가한다. 앱 시작 때도 같은 테이블을 만든다.
BEGIN;

CREATE TABLE IF NOT EXISTS onnuri_places (
  content_id TEXT PRIMARY KEY,
  matched_name TEXT NOT NULL,
  accepts_paper BOOLEAN NOT NULL,
  accepts_digital BOOLEAN NOT NULL,
  market_merchants INTEGER NOT NULL,
  data_as_of DATE NOT NULL,
  matched_at TIMESTAMPTZ NOT NULL
);

COMMIT;
