-- 도장 걷기 퀘스트에서 들른 곳의 도장을 보관한다. 앱 시작 때도 같은 테이블을 만든다.
BEGIN;

CREATE TABLE IF NOT EXISTS quest_stamps (
  instance_id TEXT NOT NULL REFERENCES user_quest_instances(id) ON DELETE CASCADE,
  stop_id TEXT NOT NULL,
  stamped_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (instance_id, stop_id)
);

COMMIT;
