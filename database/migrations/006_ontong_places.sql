-- 온통대전 가맹점으로 확인된 관광지 대조 결과를 추가한다. 앱 시작 때도 같은 테이블을 만든다.
BEGIN;

CREATE TABLE IF NOT EXISTS ontong_places (
  content_id TEXT PRIMARY KEY,
  merchant_name TEXT NOT NULL,
  data_as_of DATE NOT NULL,
  matched_at TIMESTAMPTZ NOT NULL
);

COMMIT;
