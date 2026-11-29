import { API_BOUNDS, bucketOf, type ServerEvent } from '../../shared/metrics';
import type { Env } from './index';
import { kstDay } from './snowball';

// Worker 쪽 운영 지표: 요청마다 D1에 쓰면 쓰기 한도를 금방 쓰므로,
// 인스턴스(isolate) 메모리에 1분 단위로 모았다가 FLUSH_MS마다 한 번에 더해 넣는다(UPSERT n = n + ?).
// 인스턴스가 사라지면 마지막 몇십 초 분량은 잃을 수 있다 — 대략적인 운영 지표라 감수한다.

const FLUSH_MS = 20_000;
const MAX_ERROR_LEN = 300;

interface ApiAgg {
  minute: number;
  route: string;
  status: number;
  n: number;
  msSum: number;
  h: number[];
}

const apiBuf = new Map<string, ApiAgg>();
const eventBuf = new Map<string, number>();
let lastFlush = Date.now();

export const minuteOf = (ms: number) => Math.floor(ms / 60_000);

/** /api/wishes/123/report → /api/wishes/:id/report (경로별로 묶기) */
export function routeKey(method: string, pathname: string): string {
  const path = pathname
    .replace(/\/\d+(?=\/|$)/g, '/:id')
    .replace(/\/[0-9a-f]{8}-[0-9a-f-]{27,}(?=\/|$)/gi, '/:id');
  return `${method} ${path}`;
}

/**
 * 요청 하나 기록. ms는 Worker 안에서 잰 처리 시간(D1·광장 호출 같은 I/O 대기 포함).
 * Workers는 보안상 CPU만 쓰는 동안엔 시계가 멈춰 있어서, 이 값은 사실상 I/O 대기 시간이다
 */
export function recordApi(route: string, status: number, ms: number, now = Date.now()): void {
  const minute = minuteOf(now);
  const key = `${minute}|${route}|${status}`;
  let a = apiBuf.get(key);
  if (!a) {
    a = { minute, route, status, n: 0, msSum: 0, h: new Array(API_BOUNDS.length + 1).fill(0) };
    apiBuf.set(key, a);
  }
  a.n++;
  a.msSum += ms;
  a.h[bucketOf(API_BOUNDS, ms)]++;
}

/** 오늘 사건 수 +n (Worker 쪽) */
export function recordEvent(name: ServerEvent, n = 1, now = Date.now()): void {
  const key = `${kstDay(now)}|${name}`;
  eventBuf.set(key, (eventBuf.get(key) ?? 0) + n);
}

/** 오류 한 줄 바로 남기기 (드물어서 모으지 않는다) */
export async function logError(env: Env, source: 'server' | 'client', place: string, message: string, now = Date.now()): Promise<void> {
  try {
    await env.DB.prepare('INSERT INTO error_log (ts, source, place, message) VALUES (?1, ?2, ?3, ?4)')
      .bind(now, source, place.slice(0, 80), message.slice(0, MAX_ERROR_LEN))
      .run();
  } catch {
    /* 지표 저장 실패가 서비스를 막지 않게 */
  }
}

/** 하루 사건 수를 D1에 더하는 문장들 (광장 DO도 같이 쓴다) */
export function eventStatements(db: D1Database, entries: Iterable<[string, number]>): D1PreparedStatement[] {
  const stmt = db.prepare('INSERT INTO events_day (day, name, n) VALUES (?1, ?2, ?3) ON CONFLICT (day, name) DO UPDATE SET n = n + excluded.n');
  const out: D1PreparedStatement[] = [];
  for (const [key, n] of entries) {
    const [day, name] = key.split('|');
    out.push(stmt.bind(day, name, n));
  }
  return out;
}

/** 모아 둔 지표를 쓸 때가 됐으면 D1에 쓴다 (ctx.waitUntil로 응답 뒤에) */
export async function maybeFlush(env: Env, force = false, now = Date.now()): Promise<void> {
  if (!force && now - lastFlush < FLUSH_MS) return;
  if (apiBuf.size === 0 && eventBuf.size === 0) return;
  lastFlush = now;
  const apis = [...apiBuf.values()];
  const events = [...eventBuf.entries()];
  apiBuf.clear();
  eventBuf.clear();
  const apiStmt = env.DB.prepare(
    `INSERT INTO api_minute (minute, route, status, n, ms_sum, h0, h1, h2, h3, h4, h5) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
     ON CONFLICT (minute, route, status) DO UPDATE SET n = n + excluded.n, ms_sum = ms_sum + excluded.ms_sum,
       h0 = h0 + excluded.h0, h1 = h1 + excluded.h1, h2 = h2 + excluded.h2, h3 = h3 + excluded.h3, h4 = h4 + excluded.h4, h5 = h5 + excluded.h5`,
  );
  const stmts = [...apis.map((a) => apiStmt.bind(a.minute, a.route, a.status, a.n, a.msSum, ...a.h)), ...eventStatements(env.DB, events)];
  try {
    if (stmts.length) await env.DB.batch(stmts);
  } catch (e) {
    console.error('metrics flush failed', e);
  }
}
