// 운영 지표: 클라이언트·광장(Durable Object)·Worker가 같이 쓰는 정의.
// 값 하나하나를 저장하지 않고 "구간별 개수(히스토그램)"로 모아서, 적은 저장량으로 평균·p50·p95를 계산한다.

/** 왕복 지연(ms) 구간 경계: [0,50) [50,100) [100,200) [200,400) [400,800) [800,∞) */
export const RTT_BOUNDS = [50, 100, 200, 400, 800];
/** 화면 FPS 구간 경계: [0,20) [20,30) [30,45) [45,55) [55,∞) */
export const FPS_BOUNDS = [20, 30, 45, 55];
/** API 응답 시간(ms) 구간 경계: [0,25) [25,50) [50,100) [100,250) [250,500) [500,∞) */
export const API_BOUNDS = [25, 50, 100, 250, 500];
/** 첫 화면까지 걸린 시간(ms) 구간 경계 */
export const LOAD_BOUNDS = [1000, 2000, 3000, 5000, 8000];

/** 값이 들어갈 구간 번호 */
export function bucketOf(bounds: number[], v: number): number {
  let i = 0;
  while (i < bounds.length && v >= bounds[i]) i++;
  return i;
}

/** 히스토그램 + 합계 (평균용) */
export interface Hist {
  n: number;
  sum: number;
  h: number[];
}

export const emptyHist = (bounds: number[]): Hist => ({ n: 0, sum: 0, h: new Array(bounds.length + 1).fill(0) });

export function addToHist(hist: Hist, bounds: number[], v: number): void {
  hist.n++;
  hist.sum += v;
  hist.h[bucketOf(bounds, v)]++;
}

export function mergeHist(into: Hist, from: Hist): void {
  into.n += from.n;
  into.sum += from.sum;
  for (let i = 0; i < into.h.length; i++) into.h[i] += from.h[i] ?? 0;
}

/**
 * 히스토그램에서 백분위수 어림값: 그 백분위가 들어간 구간 안에서 선형 보간.
 * 마지막 구간(상한 없음)은 경계값 ×1.5로 본다
 */
export function percentile(hist: Hist, bounds: number[], p: number): number | null {
  if (hist.n === 0) return null;
  const target = hist.n * p;
  let seen = 0;
  for (let i = 0; i < hist.h.length; i++) {
    const c = hist.h[i];
    if (seen + c >= target && c > 0) {
      const lo = i === 0 ? 0 : bounds[i - 1];
      const hi = i < bounds.length ? bounds[i] : bounds[bounds.length - 1] * 1.5;
      return lo + ((target - seen) / c) * (hi - lo);
    }
    seen += c;
  }
  return bounds[bounds.length - 1] * 1.5;
}

/** 클라이언트에서만 일어나는 기능 사용 (서버 API를 거치지 않는 것). 이 목록에 있는 이름만 받는다 */
export const CLIENT_EVENTS = [
  'photo', // 사진관에서 사진 찍기
  'wishBoard', // 소원 게시판 열기
  'ferris', // 대관람차 탑승
  'carousel', // 회전목마 탑승
  'piano', // 바닥 피아노 음
  'vending', // 자판기 음료
  'cookie', // 쿠키 꾸미기 완성
  'burn', // 걱정 쪽지 태우기
  'rest', // 벤치 앉기
  'map', // 지도 열기
  'teleport', // 지도로 순간이동
  'gift', // 숨은 선물 찾기
  'npc', // 눈꽃이와 대화
  'wave', // 손 흔들기
  'invite', // 초대 링크 보내기
  'reconnect', // 광장 다시 접속
  'webgl_fail', // 3D를 못 쓰는 브라우저
] as const;
export type ClientEvent = (typeof CLIENT_EVENTS)[number];

/** 서버에서 따로 세는 사건 (API 응답 코드로 알 수 없는 것) */
export const SERVER_EVENTS = [
  'ws_join', // 광장 입장
  'ws_full', // 꽉 차서 다음 광장으로
  'ws_flood', // 메시지 폭주로 끊음
  'ws_nick_taken', // 닉네임 겹침으로 거절
  'ws_bad_hello', // 잘못된 입장 요청
  'ws_replaced', // 같은 사람이 다시 접속해서 예전 접속 정리
  'owner_blocked', // 주인장 비밀번호 시도 한도 초과 또는 잠김
  'owner_wrong', // 주인장 비밀번호 틀림 (HTTP·광장 모두)
  'auto_hide', // 신고 3명으로 소원 자동 숨김
  'server_error', // 처리 중 예외
  'client_error', // 브라우저 오류
] as const;
export type ServerEvent = (typeof SERVER_EVENTS)[number];

/** 기기 종류: 폰 / 컴퓨터 / 부하 테스트 봇 */
export type DeviceKind = 'm' | 'd' | 'bot';

/** 클라이언트 → 광장: 최근 구간(약 30초)의 측정값 */
export interface MetricsReport {
  rtt?: Hist;
  fps?: Hist;
  /** 첫 화면까지 걸린 시간 (접속마다 한 번) */
  load?: number;
  /** 화질 'low' | 'high' */
  q?: string;
  /** 기능 사용 횟수 */
  ev?: Partial<Record<ClientEvent, number>>;
  /** 브라우저 오류 메시지 (짧게, 최대 2개) */
  err?: string[];
}

/** 클라이언트가 측정값을 보내는 간격 */
export const METRICS_REPORT_MS = 30_000;
/** 왕복 지연을 재는 간격 */
export const PING_INTERVAL_MS = 5_000;
/** 지표 보관 기간 (일) */
export const METRICS_RETENTION_DAYS = 90;
/** 인원별 성능 구간 (광장 인원) */
export const PLAYER_BANDS: [number, number][] = [
  [1, 5],
  [6, 10],
  [11, 15],
  [16, 20],
  [21, 25],
  [26, 30],
];
