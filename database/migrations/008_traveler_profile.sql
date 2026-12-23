-- 취향 조사에서 고른 관광 스타일, 나이대, 배려할 점, 이동 조건을 저장한다. 앱 시작 때도 같은 열을 만든다.
BEGIN;

ALTER TABLE preferences
  ADD COLUMN IF NOT EXISTS traveler_json JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMIT;
