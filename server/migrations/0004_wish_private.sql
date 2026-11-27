-- 비공개 소원: 쓴 사람에게만 보인다 (0 = 공개, 1 = 나만 보기)
ALTER TABLE wishes ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0;
