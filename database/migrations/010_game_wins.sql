-- 미니 게임에서 이겨 얻은 게임 뱃지를 사용자별로 보관한다. 앱 시작 때도 같은 테이블을 만든다.
BEGIN;

CREATE TABLE IF NOT EXISTS game_wins (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  level SMALLINT NOT NULL CHECK (level BETWEEN 0 AND 2),
  won_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (user_id, game, level)
);

COMMIT;
