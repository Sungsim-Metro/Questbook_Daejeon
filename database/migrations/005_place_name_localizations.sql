-- 일문·중문 간체 장소명 캐시를 추가한다. 영문 이름(place_name_translations)은 그대로 둔다.
BEGIN;

CREATE TABLE IF NOT EXISTS place_name_localizations (
  content_id TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('jpn', 'chs')),
  name_kor TEXT NOT NULL,
  name_local TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('tourapi', 'machine', 'fallback')),
  translated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (content_id, language)
);

COMMIT;
