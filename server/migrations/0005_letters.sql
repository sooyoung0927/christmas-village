-- 미래의 나에게 쓰는 편지: 쓴 사람만 볼 수 있고, open_at 전에는 내용을 내려주지 않는다
CREATE TABLE letters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  open_at INTEGER NOT NULL
);

CREATE INDEX idx_letters_player ON letters (player_id, created_at DESC);
