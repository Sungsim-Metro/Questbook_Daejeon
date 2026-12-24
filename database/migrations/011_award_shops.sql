-- 대전시 책자가 추천하거나 정부·지자체가 인증한 가게와 관광지, 주소 좌표를 추가한다. 앱 시작 때도 같은 테이블을 만든다.
BEGIN;

CREATE TABLE IF NOT EXISTS award_shops (
  shop_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  place_kind TEXT NOT NULL,
  awards JSONB NOT NULL,
  place_content_id TEXT,
  category_code TEXT NOT NULL DEFAULT 'market'
);
CREATE INDEX IF NOT EXISTS award_shops_place_idx ON award_shops(place_content_id);
CREATE TABLE IF NOT EXISTS award_geocodes (
  address TEXT PRIMARY KEY,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  looked_up_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- 구청에 신고된 가게의 영업 상태(영업, 휴업, 폐업, 이전)다.
CREATE TABLE IF NOT EXISTS shop_statuses (
  content_id TEXT PRIMARY KEY,
  status JSONB NOT NULL
);

COMMIT;
