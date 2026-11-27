-- 눈덩이 게임 세션: 서버가 발급하고, 끝날 때 한 번만 사용된다
CREATE TABLE snowball_sessions (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  nickname TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  finished_at INTEGER
);

-- playerId별 시작 rate limit
CREATE INDEX idx_snowball_sessions_player ON snowball_sessions (player_id, created_at DESC);
-- 오래된 세션 정리
CREATE INDEX idx_snowball_sessions_created ON snowball_sessions (created_at);

-- 검증을 통과한 기록
CREATE TABLE snowball_scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  nickname TEXT NOT NULL,
  score INTEGER NOT NULL,
  -- 한국 시간 기준 날짜 (YYYY-MM-DD), 일간 랭킹용
  day TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_snowball_scores_day ON snowball_scores (day, score DESC);
CREATE INDEX idx_snowball_scores_player ON snowball_scores (player_id, score DESC);
