import { describe, expect, it } from 'vitest';
import { addToHist, bucketOf, emptyHist, mergeHist, percentile, RTT_BOUNDS } from '../../shared/metrics';
import { routeKey } from '../src/metrics';

describe('지표 히스토그램', () => {
  it('값을 알맞은 구간에 넣는다', () => {
    expect(bucketOf(RTT_BOUNDS, 0)).toBe(0);
    expect(bucketOf(RTT_BOUNDS, 49.9)).toBe(0);
    expect(bucketOf(RTT_BOUNDS, 50)).toBe(1);
    expect(bucketOf(RTT_BOUNDS, 799)).toBe(4);
    expect(bucketOf(RTT_BOUNDS, 5000)).toBe(5);
  });

  it('평균과 백분위수를 어림한다', () => {
    const h = emptyHist(RTT_BOUNDS);
    // 90개는 30ms 언저리, 10개는 300ms 언저리
    for (let i = 0; i < 90; i++) addToHist(h, RTT_BOUNDS, 30);
    for (let i = 0; i < 10; i++) addToHist(h, RTT_BOUNDS, 300);
    expect(h.n).toBe(100);
    expect(h.sum / h.n).toBeCloseTo(57, 5);
    const p50 = percentile(h, RTT_BOUNDS, 0.5)!;
    const p95 = percentile(h, RTT_BOUNDS, 0.95)!;
    expect(p50).toBeGreaterThanOrEqual(0);
    expect(p50).toBeLessThan(50); // 가운데는 첫 구간
    expect(p95).toBeGreaterThanOrEqual(200);
    expect(p95).toBeLessThan(400); // 상위 5%는 200~400 구간
  });

  it('빈 히스토그램은 백분위수가 없다', () => {
    expect(percentile(emptyHist(RTT_BOUNDS), RTT_BOUNDS, 0.5)).toBeNull();
  });

  it('합치면 개수와 합계가 더해진다', () => {
    const a = emptyHist(RTT_BOUNDS);
    const b = emptyHist(RTT_BOUNDS);
    addToHist(a, RTT_BOUNDS, 10);
    addToHist(b, RTT_BOUNDS, 500);
    mergeHist(a, b);
    expect(a.n).toBe(2);
    expect(a.sum).toBe(510);
    expect(a.h).toEqual([1, 0, 0, 0, 1, 0]);
  });
});

describe('API 경로 묶기', () => {
  it('숫자 id와 UUID를 :id로 바꾼다', () => {
    expect(routeKey('POST', '/api/wishes/123/report')).toBe('POST /api/wishes/:id/report');
    expect(routeKey('POST', '/api/snowball/sessions/0f8fad5b-d9cb-469f-a165-70867728950e/finish')).toBe('POST /api/snowball/sessions/:id/finish');
    expect(routeKey('GET', '/api/plaza/7')).toBe('GET /api/plaza/:id');
    expect(routeKey('GET', '/api/wishes')).toBe('GET /api/wishes');
  });
});
