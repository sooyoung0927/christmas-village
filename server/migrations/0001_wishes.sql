-- 소원 트리 메모
CREATE TABLE wishes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  nickname TEXT NOT NULL,
  content TEXT NOT NULL,
  color TEXT NOT NULL,
  height TEXT NOT NULL,
  angle REAL NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- 최신 공개 소원 조회
CREATE INDEX idx_wishes_visible ON wishes (hidden, id DESC);
-- playerId별 rate limit 검사
CREATE INDEX idx_wishes_player ON wishes (player_id, created_at DESC);
