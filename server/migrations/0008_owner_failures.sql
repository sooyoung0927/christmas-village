-- 주인장 비밀번호를 틀린 기록 (무차별 대입 막기, server/src/owner.ts ownerGate).
-- IP는 해시만 저장. 하루 지난 기록은 매일 정리 크론이 지운다.
CREATE TABLE owner_failures (
  ip_hash TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX owner_failures_ip_ts ON owner_failures (ip_hash, ts);
CREATE INDEX owner_failures_ts ON owner_failures (ts);
