-- 운영 지표 (shared/metrics.ts). 분(minute) = Unix 시각(ms) / 60000 의 정수.
-- 히스토그램은 구간별 개수를 쉼표로 이은 글자 (예: '3,10,2,0,0,0').

-- 광장마다 1분에 한 줄 (광장 Durable Object가 씀)
CREATE TABLE plaza_minute (
  minute INTEGER NOT NULL,
  room INTEGER NOT NULL,
  players_max INTEGER NOT NULL,
  players_avg REAL NOT NULL,
  -- 부하 테스트 봇을 뺀 사람 수 (동시 접속·방문 지표는 이것으로)
  humans_max INTEGER NOT NULL DEFAULT 0,
  humans_avg REAL NOT NULL DEFAULT 0,
  msgs_in INTEGER NOT NULL,
  msgs_out INTEGER NOT NULL,
  bytes_in INTEGER NOT NULL,
  joins INTEGER NOT NULL,
  leaves INTEGER NOT NULL,
  PRIMARY KEY (minute, room)
);

-- 브라우저(또는 봇)가 잰 왕복 지연·FPS. 광장·기기 종류마다 1분에 한 줄
CREATE TABLE perf_minute (
  minute INTEGER NOT NULL,
  room INTEGER NOT NULL,
  device TEXT NOT NULL,
  players_avg REAL NOT NULL,
  rtt_n INTEGER NOT NULL,
  rtt_sum REAL NOT NULL,
  rtt_h TEXT NOT NULL,
  fps_n INTEGER NOT NULL,
  fps_sum REAL NOT NULL,
  fps_h TEXT NOT NULL,
  PRIMARY KEY (minute, room, device)
);

-- API 경로·응답 코드마다 1분에 한 줄 (Worker 인스턴스 여러 개가 더해 넣는다)
CREATE TABLE api_minute (
  minute INTEGER NOT NULL,
  route TEXT NOT NULL,
  status INTEGER NOT NULL,
  n INTEGER NOT NULL,
  ms_sum REAL NOT NULL,
  h0 INTEGER NOT NULL DEFAULT 0,
  h1 INTEGER NOT NULL DEFAULT 0,
  h2 INTEGER NOT NULL DEFAULT 0,
  h3 INTEGER NOT NULL DEFAULT 0,
  h4 INTEGER NOT NULL DEFAULT 0,
  h5 INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (minute, route, status)
);

-- 하루 사건 수 (기능 사용·보안·오류)
CREATE TABLE events_day (
  day TEXT NOT NULL,
  name TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, name)
);

-- 광장 접속 한 번 = 한 줄 (나갈 때 씀). 플레이어는 playerId 해시로만 (원래 id는 저장하지 않음)
CREATE TABLE sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  pid_hash TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  duration_s INTEGER NOT NULL,
  device TEXT NOT NULL,
  room INTEGER NOT NULL,
  load_ms INTEGER,
  quality TEXT
);
CREATE INDEX idx_sessions_day ON sessions (day);
CREATE INDEX idx_sessions_pid ON sessions (pid_hash, day);

-- 최근 오류 (서버 예외·브라우저 오류). 오래된 건 정리
CREATE TABLE error_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  source TEXT NOT NULL,
  place TEXT NOT NULL,
  message TEXT NOT NULL
);
CREATE INDEX idx_error_log_ts ON error_log (ts);

-- 5분마다 스스로 점검한 결과 (업타임)
CREATE TABLE uptime_checks (
  ts INTEGER PRIMARY KEY,
  ok INTEGER NOT NULL,
  d1_ms INTEGER,
  do_ms INTEGER,
  note TEXT
);

-- 부하 테스트 기록 (scripts/loadtest.mjs 가 끝나고 올린다)
CREATE TABLE loadtests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at INTEGER NOT NULL,
  finished_at INTEGER NOT NULL,
  target TEXT NOT NULL,
  room INTEGER NOT NULL,
  max_bots INTEGER NOT NULL,
  summary TEXT NOT NULL,
  notes TEXT
);
