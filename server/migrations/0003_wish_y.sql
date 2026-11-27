-- 사용자가 직접 고른 메모 높이 (예전 소원은 NULL → height 단으로 배치)
ALTER TABLE wishes ADD COLUMN y REAL;
