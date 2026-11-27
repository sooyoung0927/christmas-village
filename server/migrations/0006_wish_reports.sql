-- 소원 신고: 한 사람이 한 소원에 한 번만. 서로 다른 사람 3명이 신고하면 소원이 숨겨진다.
CREATE TABLE wish_reports (
  wish_id INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (wish_id, player_id)
);

-- playerId별 신고 횟수 제한 검사
CREATE INDEX idx_wish_reports_player ON wish_reports (player_id, created_at DESC);
