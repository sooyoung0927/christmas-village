-- 소원 고치기: 마지막으로 고친 시각 (고친 적 없으면 NULL). 너무 자주 고치지 못하게도 쓴다
ALTER TABLE wishes ADD COLUMN updated_at INTEGER;
