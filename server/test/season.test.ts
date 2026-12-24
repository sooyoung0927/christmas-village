import { describe, expect, it } from 'vitest';
import { isSeasonClosed } from '../../shared/season';

describe('시즌 문 닫기 (한국 시간)', () => {
  it('26일 밤까지 열려 있고 27일 0시에 닫힌다', () => {
    expect(isSeasonClosed(Date.parse('2026-12-26T23:59:59+09:00'))).toBe(false);
    expect(isSeasonClosed(Date.parse('2026-12-27T00:00:00+09:00'))).toBe(true);
  });
  it('내년 11월까지 닫혀 있고 12월 1일 0시에 다시 열린다', () => {
    expect(isSeasonClosed(Date.parse('2027-11-30T23:59:59+09:00'))).toBe(true);
    expect(isSeasonClosed(Date.parse('2027-12-01T00:00:00+09:00'))).toBe(false);
  });
});
