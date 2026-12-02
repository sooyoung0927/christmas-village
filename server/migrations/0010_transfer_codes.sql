-- 기기 옮기기 코드 (10분짜리 일회용). 쓰면 바로 지우고, 만료된 것은 매일 정리 크론이 지운다.
-- data: { nickname, appearance, gifts } JSON
CREATE TABLE transfer_codes (
  code TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX transfer_codes_player ON transfer_codes (player_id, created_at DESC);
CREATE INDEX transfer_codes_expires ON transfer_codes (expires_at);

-- 틀린 코드 입력 기록 (대입 막기). IP는 해시만, 하루 지나면 정리
CREATE TABLE transfer_failures (
  ip_hash TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX transfer_failures_ip_ts ON transfer_failures (ip_hash, ts);
CREATE INDEX transfer_failures_ts ON transfer_failures (ts);
