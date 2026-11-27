import { describe, expect, it } from 'vitest';
import { nextChristmasKst } from '../../shared/letter';

const kst = (y: number, m: number, d: number, h = 0) => Date.UTC(y, m - 1, d, h) - 9 * 3600_000;

describe('편지 여는 날 (한국 시간 크리스마스 0시)', () => {
  it('크리스마스 전에 쓰면 올해 크리스마스', () => {
    expect(nextChristmasKst(kst(2026, 11, 27, 20))).toBe(kst(2026, 12, 25));
    expect(nextChristmasKst(kst(2026, 12, 24, 23))).toBe(kst(2026, 12, 25));
  });
  it('크리스마스 당일에 쓰면 바로 열림, 26일 이후면 내년', () => {
    expect(nextChristmasKst(kst(2026, 12, 25, 10))).toBe(kst(2026, 12, 25));
    expect(nextChristmasKst(kst(2026, 12, 26, 0))).toBe(kst(2027, 12, 25));
  });
});
