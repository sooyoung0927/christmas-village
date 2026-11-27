import { describe, expect, it } from 'vitest';
import { isPlausibleScore, SNOWBALL_MAX_THROWS } from '../../shared/snowball';
import { kstDay, parseFinish } from '../src/snowball';

const pid = '123e4567-e89b-42d3-a456-426614174000';

describe('점수 상한 검사', () => {
  it('규칙 안의 기록은 통과', () => {
    expect(isPlausibleScore(0, 0, 0)).toBe(true);
    expect(isPlausibleScore(30, 20, 10)).toBe(true);
    expect(isPlausibleScore(10, 20, 10)).toBe(true);
  });

  it('불가능한 기록은 거절', () => {
    expect(isPlausibleScore(31, 20, 10)).toBe(false); // 맞힌 수 × 3 초과
    expect(isPlausibleScore(9, 20, 10)).toBe(false); // 맞혔는데 1점 미만
    expect(isPlausibleScore(10, 5, 6)).toBe(false); // 던진 것보다 많이 맞힘
    expect(isPlausibleScore(3, SNOWBALL_MAX_THROWS + 1, 1)).toBe(false); // 너무 많이 던짐
    expect(isPlausibleScore(-1, 0, 0)).toBe(false);
    expect(isPlausibleScore(1.5, 2, 1)).toBe(false);
  });

  it('요청 본문 검증', () => {
    expect(parseFinish({ playerId: pid, score: 9, throws: 5, hits: 3 })).toEqual({ playerId: pid, score: 9, throws: 5, hits: 3 });
    expect(parseFinish({ playerId: 'x', score: 9, throws: 5, hits: 3 })).toBeNull();
    expect(parseFinish({ playerId: pid, score: '9', throws: 5, hits: 3 })).toBeNull();
    expect(parseFinish({ playerId: pid, score: 999999, throws: 5, hits: 3 })).toBeNull();
    expect(parseFinish(null)).toBeNull();
  });
});

describe('일간 랭킹 날짜', () => {
  it('한국 시간 자정 기준으로 바뀐다', () => {
    expect(kstDay(Date.UTC(2026, 11, 24, 14, 59))).toBe('2026-12-24'); // KST 23:59
    expect(kstDay(Date.UTC(2026, 11, 24, 15, 0))).toBe('2026-12-25'); // KST 00:00
  });
});
