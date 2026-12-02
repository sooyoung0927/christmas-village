import { transferCleanup } from './transfer';
import {
  API_BOUNDS,
  emptyHist,
  FPS_BOUNDS,
  LOAD_BOUNDS,
  mergeHist,
  METRICS_RETENTION_DAYS,
  percentile,
  PLAYER_BANDS,
  RTT_BOUNDS,
  type Hist,
} from '../../shared/metrics';
import { PLAZA_COUNT } from '../../shared/plaza';
import { errorJson, json, readJson } from './http';
import type { Env } from './index';
import { minuteOf } from './metrics';
import { kstDay } from './snowball';
import { OWNER_FAIL_RETENTION_MS } from './owner';

// 주인장 전용 운영 지표 API. 비밀번호 확인은 index.ts에서 한 뒤 여기로 온다.

const DAY_MS = 86_400_000;
const KST_OFFSET_MIN = 9 * 60;
/** Cloudflare 무료 요금제 하루 한도 (2026년 기준 문서 값) */
const FREE_LIMITS = { workersRequests: 100_000, doRequests: 100_000, d1RowsWritten: 100_000 };
/** WebSocket으로 받은 메시지는 20개를 요청 1개로 친다 (Durable Objects 요금 규칙) */
const WS_MESSAGES_PER_REQUEST = 20;

const r1 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);
const parseHist = (text: string, n: number, sum: number): Hist => ({ n, sum, h: text.split(',').map(Number) });

/** 광장마다 지금 몇 명·누가 있는지 (광장 Durable Object 20개에 물어본다) */
export async function plazaInfo(env: Env): Promise<{ room: number; count: number; nicknames: string[] }[]> {
  return Promise.all(
    Array.from({ length: PLAZA_COUNT }, async (_, i) => {
      const stub = env.PLAZA.get(env.PLAZA.idFromName(`plaza-${i + 1}`));
      const r = await stub.fetch('https://plaza/info');
      const info = (await r.json()) as { count: number; nicknames: string[] };
      return { room: i + 1, ...info };
    }),
  );
}

/** 분 번호 → 한국 날짜 'YYYY-MM-DD' */
const dayOfMinute = (m: number) => kstDay(m * 60_000);

export async function getMetrics(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const days = Math.min(METRICS_RETENTION_DAYS, Math.max(1, Number(url.searchParams.get('days')) || 7));
  const now = Date.now();
  const fromMs = now - days * DAY_MS;
  const fromMin = minuteOf(fromMs);
  const fromDay = kstDay(fromMs);
  const today = kstDay(now);
  // 오늘(한국 시간 0시)부터의 분 번호
  const todayStartMin = Math.floor((minuteOf(now) + KST_OFFSET_MIN) / 1440) * 1440 - KST_OFFSET_MIN;
  // 그래프 칸: 하루면 10분, 1주일 이하면 1시간, 그보다 길면 하루
  const binMin = days <= 1 ? 10 : days <= 7 ? 60 : 1440;
  const db = env.DB;
  const all = async <T>(sql: string, ...binds: unknown[]) => (await db.prepare(sql).bind(...binds).all<T>()).results;
  const first = async <T>(sql: string, ...binds: unknown[]) => await db.prepare(sql).bind(...binds).first<T>();

  const [
    live,
    peakAll,
    peakRange,
    peakToday,
    concSeries,
    perfRows,
    visitorDaily,
    newDaily,
    visitorTotals,
    returning,
    durationDist,
    devices,
    loadRow,
    qualityRows,
    apiRows,
    apiDaily,
    eventRows,
    realtime,
    peakMsgs,
    uptime,
    uptimeRecent,
    errors,
    quotaApi,
    quotaPlaza,
    loadtests,
    tableCounts,
  ] = await Promise.all([
    plazaInfo(env).catch(() => []),
    first<{ minute: number; p: number }>('SELECT minute, SUM(humans_max) AS p FROM plaza_minute GROUP BY minute ORDER BY p DESC LIMIT 1'),
    first<{ minute: number; p: number }>('SELECT minute, SUM(humans_max) AS p FROM plaza_minute WHERE minute >= ?1 GROUP BY minute ORDER BY p DESC LIMIT 1', fromMin),
    first<{ minute: number; p: number }>('SELECT minute, SUM(humans_max) AS p FROM plaza_minute WHERE minute >= ?1 GROUP BY minute ORDER BY p DESC LIMIT 1', todayStartMin),
    all<{ b: number; mx: number; av: number }>(
      // D1은 숫자를 실수로 넘길 수 있어서 CAST로 정수 나눗셈을 확실히 한다
      `SELECT CAST(minute + ?3 AS INTEGER) / CAST(?2 AS INTEGER) AS b, MAX(p) AS mx, AVG(a) AS av FROM (
         SELECT minute, SUM(humans_max) AS p, SUM(humans_avg) AS a FROM plaza_minute WHERE minute >= ?1 GROUP BY minute
       ) GROUP BY b ORDER BY b`,
      fromMin,
      binMin,
      binMin >= 1440 ? KST_OFFSET_MIN : 0,
    ),
    all<{ device: string; players_avg: number; rtt_n: number; rtt_sum: number; rtt_h: string; fps_n: number; fps_sum: number; fps_h: string }>(
      'SELECT device, players_avg, rtt_n, rtt_sum, rtt_h, fps_n, fps_sum, fps_h FROM perf_minute WHERE minute >= ?1 LIMIT 50000',
      fromMin,
    ),
    all<{ day: string; v: number; s: number; d: number }>(
      "SELECT day, COUNT(DISTINCT pid_hash) AS v, COUNT(*) AS s, AVG(duration_s) AS d FROM sessions WHERE day >= ?1 AND device != 'bot' GROUP BY day ORDER BY day",
      fromDay,
    ),
    all<{ day: string; n: number }>(
      "SELECT f.day AS day, COUNT(*) AS n FROM (SELECT pid_hash, MIN(day) AS day FROM sessions WHERE device != 'bot' GROUP BY pid_hash) f WHERE f.day >= ?1 GROUP BY f.day",
      fromDay,
    ),
    first<{ v: number; s: number; d: number; total: number }>(
      "SELECT COUNT(DISTINCT pid_hash) AS v, COUNT(*) AS s, AVG(duration_s) AS d, SUM(duration_s) AS total FROM sessions WHERE day >= ?1 AND device != 'bot'",
      fromDay,
    ),
    first<{ n: number }>(
      "SELECT COUNT(*) AS n FROM (SELECT pid_hash FROM sessions WHERE device != 'bot' GROUP BY pid_hash HAVING SUM(day >= ?1) > 0 AND COUNT(DISTINCT day) >= 2)",
      fromDay,
    ),
    first<Record<string, number>>(
      `SELECT SUM(duration_s < 60) AS a, SUM(duration_s >= 60 AND duration_s < 300) AS b, SUM(duration_s >= 300 AND duration_s < 900) AS c,
              SUM(duration_s >= 900 AND duration_s < 1800) AS d, SUM(duration_s >= 1800) AS e
       FROM sessions WHERE day >= ?1 AND device != 'bot'`,
      fromDay,
    ),
    all<{ device: string; v: number }>("SELECT device, COUNT(DISTINCT pid_hash) AS v FROM sessions WHERE day >= ?1 AND device != 'bot' GROUP BY device", fromDay),
    first<Record<string, number>>(
      `SELECT COUNT(load_ms) AS n, AVG(load_ms) AS avg, SUM(load_ms < ?2) AS h0, SUM(load_ms >= ?2 AND load_ms < ?3) AS h1, SUM(load_ms >= ?3 AND load_ms < ?4) AS h2,
              SUM(load_ms >= ?4 AND load_ms < ?5) AS h3, SUM(load_ms >= ?5 AND load_ms < ?6) AS h4, SUM(load_ms >= ?6) AS h5
       FROM sessions WHERE day >= ?1 AND device != 'bot' AND load_ms IS NOT NULL`,
      fromDay,
      ...LOAD_BOUNDS,
    ),
    all<{ quality: string; n: number }>("SELECT quality, COUNT(*) AS n FROM sessions WHERE day >= ?1 AND device != 'bot' AND quality IS NOT NULL GROUP BY quality", fromDay),
    all<{ route: string; status: number; n: number; ms: number; h0: number; h1: number; h2: number; h3: number; h4: number; h5: number }>(
      `SELECT route, status, SUM(n) AS n, SUM(ms_sum) AS ms, SUM(h0) AS h0, SUM(h1) AS h1, SUM(h2) AS h2, SUM(h3) AS h3, SUM(h4) AS h4, SUM(h5) AS h5
       FROM api_minute WHERE minute >= ?1 GROUP BY route, status`,
      fromMin,
    ),
    all<{ d: number; n: number; e4: number; e5: number }>(
      `SELECT CAST(minute + ?2 AS INTEGER) / 1440 AS d, SUM(n) AS n, SUM(CASE WHEN status >= 400 AND status < 500 THEN n ELSE 0 END) AS e4,
              SUM(CASE WHEN status >= 500 THEN n ELSE 0 END) AS e5
       FROM api_minute WHERE minute >= ?1 GROUP BY d ORDER BY d`,
      fromMin,
      KST_OFFSET_MIN,
    ),
    all<{ name: string; n: number }>('SELECT name, SUM(n) AS n FROM events_day WHERE day >= ?1 GROUP BY name', fromDay),
    first<{ mi: number; mo: number; bi: number; j: number; rows: number }>(
      'SELECT SUM(msgs_in) AS mi, SUM(msgs_out) AS mo, SUM(bytes_in) AS bi, SUM(joins) AS j, COUNT(*) AS rows FROM plaza_minute WHERE minute >= ?1',
      fromMin,
    ),
    first<{ minute: number; m: number }>(
      'SELECT minute, SUM(msgs_in) AS m FROM plaza_minute WHERE minute >= ?1 GROUP BY minute ORDER BY m DESC LIMIT 1',
      fromMin,
    ),
    first<{ n: number; ok: number; d1: number; dob: number; lastFail: number | null }>(
      'SELECT COUNT(*) AS n, SUM(ok) AS ok, AVG(d1_ms) AS d1, AVG(do_ms) AS dob, MAX(CASE WHEN ok = 0 THEN ts END) AS lastFail FROM uptime_checks WHERE ts >= ?1',
      fromMs,
    ),
    all<{ ts: number; ok: number; d1_ms: number | null; do_ms: number | null; note: string | null }>(
      'SELECT ts, ok, d1_ms, do_ms, note FROM uptime_checks ORDER BY ts DESC LIMIT 288',
    ),
    all<{ ts: number; source: string; place: string; message: string }>('SELECT ts, source, place, message FROM error_log ORDER BY ts DESC LIMIT 40'),
    first<{ n: number }>('SELECT SUM(n) AS n FROM api_minute WHERE minute >= ?1', todayStartMin),
    first<{ mi: number; j: number; rows: number }>('SELECT SUM(msgs_in) AS mi, SUM(joins) AS j, COUNT(*) AS rows FROM plaza_minute WHERE minute >= ?1', todayStartMin),
    all<{ id: number; started_at: number; finished_at: number; target: string; room: number; max_bots: number; summary: string; notes: string | null }>(
      'SELECT id, started_at, finished_at, target, room, max_bots, summary, notes FROM loadtests ORDER BY started_at DESC LIMIT 30',
    ),
    first<Record<string, number>>(
      `SELECT (SELECT COUNT(*) FROM wishes) AS wishes, (SELECT COUNT(*) FROM wishes WHERE hidden = 1) AS hiddenWishes, (SELECT COUNT(*) FROM letters) AS letters,
              (SELECT COUNT(*) FROM snowball_scores) AS scores, (SELECT COUNT(*) FROM wish_reports) AS reports`,
    ).catch(() => null),
  ]);

  // ── 인원별 성능: 광장 인원 구간 × 기기
  type Agg = { rtt: Hist; fps: Hist; minutes: number };
  const perf = new Map<string, Agg>();
  for (const row of perfRows) {
    const band = PLAYER_BANDS.findIndex(([lo, hi]) => row.players_avg >= lo - 0.5 && row.players_avg < hi + 0.5);
    if (band < 0) continue;
    const key = `${row.device}|${band}`;
    let a = perf.get(key);
    if (!a) perf.set(key, (a = { rtt: emptyHist(RTT_BOUNDS), fps: emptyHist(FPS_BOUNDS), minutes: 0 }));
    if (row.rtt_n) mergeHist(a.rtt, parseHist(row.rtt_h, row.rtt_n, row.rtt_sum));
    if (row.fps_n) mergeHist(a.fps, parseHist(row.fps_h, row.fps_n, row.fps_sum));
    a.minutes++;
  }
  const perfByPlayers = ['d', 'm', 'bot'].flatMap((device) => {
    const rows = PLAYER_BANDS.map(([lo, hi], i) => {
      const a = perf.get(`${device}|${i}`);
      if (!a) return null;
      const below30 = a.fps.n ? (a.fps.h[0] + a.fps.h[1]) / a.fps.n : null;
      return {
        band: [lo, hi],
        minutes: a.minutes,
        rttSamples: a.rtt.n,
        rttAvg: r1(a.rtt.n ? a.rtt.sum / a.rtt.n : null),
        rttP50: r1(percentile(a.rtt, RTT_BOUNDS, 0.5)),
        rttP95: r1(percentile(a.rtt, RTT_BOUNDS, 0.95)),
        fpsSamples: a.fps.n,
        fpsAvg: r1(a.fps.n ? a.fps.sum / a.fps.n : null),
        fpsP5: r1(percentile(a.fps, FPS_BOUNDS, 0.05)),
        below30Pct: r1(below30 == null ? null : below30 * 100),
      };
    });
    // 기준: 가장 적은 인원 구간 대비 몇 % 나빠졌는지
    const base = rows.find((r) => r && (r.rttSamples || r.fpsSamples));
    return rows
      .filter((r): r is NonNullable<typeof r> => !!r)
      .map((r) => ({
        device,
        ...r,
        rttChangePct: base?.rttAvg && r.rttAvg ? r1(((r.rttAvg - base.rttAvg) / base.rttAvg) * 100) : null,
        fpsChangePct: base?.fpsAvg && r.fpsAvg ? r1(((r.fpsAvg - base.fpsAvg) / base.fpsAvg) * 100) : null,
      }));
  });

  // ── API
  const routes = new Map<string, { n: number; e4: number; e5: number; ms: number; hist: Hist; statuses: Record<string, number> }>();
  const total = { n: 0, e4: 0, e5: 0, ms: 0, hist: emptyHist(API_BOUNDS) };
  for (const r of apiRows) {
    let a = routes.get(r.route);
    if (!a) routes.set(r.route, (a = { n: 0, e4: 0, e5: 0, ms: 0, hist: emptyHist(API_BOUNDS), statuses: {} }));
    const h = { n: r.n, sum: r.ms, h: [r.h0, r.h1, r.h2, r.h3, r.h4, r.h5] };
    for (const t of [a, total]) {
      t.n += r.n;
      t.ms += r.ms;
      if (r.status >= 500) t.e5 += r.n;
      else if (r.status >= 400) t.e4 += r.n;
      mergeHist(t.hist, h);
    }
    a.statuses[String(r.status)] = (a.statuses[String(r.status)] ?? 0) + r.n;
  }
  const routeList = [...routes.entries()]
    .map(([route, a]) => ({
      route,
      n: a.n,
      e4: a.e4,
      e5: a.e5,
      avgMs: r1(a.n ? a.ms / a.n : null),
      p50: r1(percentile(a.hist, API_BOUNDS, 0.5)),
      p95: r1(percentile(a.hist, API_BOUNDS, 0.95)),
      statuses: a.statuses,
    }))
    .sort((x, y) => y.n - x.n);
  const st = (route: string, status: number) => routes.get(route)?.statuses[String(status)] ?? 0;

  // ── 기능 사용·보안 (API 응답 코드에서 + 따로 센 사건에서)
  const ev: Record<string, number> = {};
  for (const e of eventRows) ev[e.name] = e.n;
  const features = {
    wish: st('POST /api/wishes', 201),
    wishEdit: st('PATCH /api/wishes/:id', 200),
    snowball: st('POST /api/snowball/sessions', 201),
    snowballFinished: st('POST /api/snowball/sessions/:id/finish', 200),
    letter: st('POST /api/letters', 201),
    report: st('POST /api/wishes/:id/report', 200),
    ...Object.fromEntries(Object.entries(ev).filter(([k]) => !k.startsWith('ws_') && !['owner_blocked', 'owner_wrong', 'auto_hide', 'server_error', 'client_error', 'reconnect', 'webgl_fail'].includes(k))),
  };
  const security = {
    profanityBlocked: st('POST /api/wishes', 422) + st('PATCH /api/wishes/:id', 422) + st('POST /api/nickname/check', 422) + st('POST /api/letters', 422),
    rateLimited: [...routes.values()].reduce((s, a) => s + (a.statuses['429'] ?? 0), 0),
    reports: st('POST /api/wishes/:id/report', 200),
    autoHidden: ev.auto_hide ?? 0,
    ownerBlocked: ev.owner_blocked ?? 0,
    wrongOwnerKey: ev.owner_wrong ?? 0,
    wsFlood: ev.ws_flood ?? 0,
    wsBadHello: ev.ws_bad_hello ?? 0,
  };

  // ── 이용량 (오늘, 무료 한도 대비 어림)
  const wsMsgsToday = quotaPlaza?.mi ?? 0;
  const workersToday = quotaApi?.n ?? 0;
  const doToday = Math.round(wsMsgsToday / WS_MESSAGES_PER_REQUEST) + (quotaPlaza?.j ?? 0) + (quotaPlaza?.rows ?? 0);

  const durationDays = (s: number) => s / 3600;
  const vt = visitorTotals ?? { v: 0, s: 0, d: 0, total: 0 };
  const loadHist: Hist = { n: loadRow?.n ?? 0, sum: (loadRow?.avg ?? 0) * (loadRow?.n ?? 0), h: [0, 1, 2, 3, 4, 5].map((i) => loadRow?.[`h${i}`] ?? 0) };
  const newByDay = new Map(newDaily.map((r) => [r.day, r.n]));
  const version = env.CF_VERSION ? { id: env.CF_VERSION.id, tag: env.CF_VERSION.tag || null, timestamp: env.CF_VERSION.timestamp } : null;

  return json({
    generatedAt: now,
    version,
    range: { days, from: fromMs, to: now, binMinutes: binMin },
    live: { total: live.reduce((s, p) => s + p.count, 0), plazas: live.filter((p) => p.count > 0).map((p) => ({ room: p.room, count: p.count })) },
    concurrency: {
      peakAllTime: peakAll ? { players: peakAll.p, at: peakAll.minute * 60_000 } : null,
      peakInRange: peakRange ? { players: peakRange.p, at: peakRange.minute * 60_000 } : null,
      peakToday: peakToday ? { players: peakToday.p, at: peakToday.minute * 60_000 } : null,
      series: concSeries.map((r) => ({ t: (r.b * binMin - (binMin >= 1440 ? KST_OFFSET_MIN : 0)) * 60_000, max: r.mx, avg: r1(r.av) })),
    },
    perfByPlayers,
    visitors: {
      unique: vt.v,
      sessions: vt.s,
      avgSessionMin: r1(vt.d ? vt.d / 60 : null),
      totalHours: r1(durationDays(vt.total ?? 0)),
      returning: returning?.n ?? 0,
      returningPct: r1(vt.v ? ((returning?.n ?? 0) / vt.v) * 100 : null),
      daily: visitorDaily.map((r) => ({ day: r.day, visitors: r.v, newVisitors: newByDay.get(r.day) ?? 0, sessions: r.s, avgSessionMin: r1(r.d / 60) })),
      durationDist: durationDist ?? {},
      devices: Object.fromEntries(devices.map((d) => [d.device, d.v])),
      load: { n: loadHist.n, avgMs: r1(loadRow?.avg), p50: r1(percentile(loadHist, LOAD_BOUNDS, 0.5)), p95: r1(percentile(loadHist, LOAD_BOUNDS, 0.95)), hist: loadHist.h },
      quality: Object.fromEntries(qualityRows.map((q) => [q.quality, q.n])),
    },
    api: {
      requests: total.n,
      err4: total.e4,
      err5: total.e5,
      errRatePct: r1(total.n ? (total.e5 / total.n) * 100 : null),
      avgMs: r1(total.n ? total.ms / total.n : null),
      p50: r1(percentile(total.hist, API_BOUNDS, 0.5)),
      p95: r1(percentile(total.hist, API_BOUNDS, 0.95)),
      routes: routeList,
      daily: apiDaily.map((r) => ({ day: dayOfMinute(r.d * 1440 - KST_OFFSET_MIN + 1), n: r.n, e4: r.e4, e5: r.e5 })),
    },
    realtime: {
      msgsIn: realtime?.mi ?? 0,
      msgsOut: realtime?.mo ?? 0,
      mbIn: r1((realtime?.bi ?? 0) / 1_048_576),
      joins: realtime?.j ?? 0,
      fanout: r1(realtime?.mi ? (realtime.mo ?? 0) / realtime.mi : null),
      peakMsgsPerSec: peakMsgs ? { value: r1(peakMsgs.m / 60), at: peakMsgs.minute * 60_000 } : null,
      full: ev.ws_full ?? 0,
      flood: ev.ws_flood ?? 0,
      nickTaken: ev.ws_nick_taken ?? 0,
      replaced: ev.ws_replaced ?? 0,
      reconnects: ev.reconnect ?? 0,
    },
    features,
    security,
    uptime: {
      checks: uptime?.n ?? 0,
      okPct: uptime?.n ? r1(((uptime.ok ?? 0) / uptime.n) * 100) : null,
      d1AvgMs: r1(uptime?.d1),
      doAvgMs: r1(uptime?.dob),
      lastFailure: uptime?.lastFail ?? null,
      recent: uptimeRecent.reverse(),
    },
    errors: { serverErrors: ev.server_error ?? 0, clientErrors: ev.client_error ?? 0, webglFail: ev.webgl_fail ?? 0, recent: errors },
    quota: {
      day: today,
      workers: { used: workersToday, limit: FREE_LIMITS.workersRequests },
      durableObjects: { used: doToday, limit: FREE_LIMITS.doRequests },
    },
    data: tableCounts,
    loadtests: loadtests.map((t) => ({ ...t, summary: JSON.parse(t.summary) as unknown })),
  });
}

/** 부하 테스트 결과 저장 (scripts/loadtest.mjs) */
export async function postLoadtest(req: Request, env: Env): Promise<Response> {
  const b = (await readJson(req, 64_000)) as {
    startedAt?: number;
    finishedAt?: number;
    target?: string;
    room?: number;
    maxBots?: number;
    summary?: unknown;
    notes?: string;
  } | null;
  if (!b || typeof b.startedAt !== 'number' || typeof b.finishedAt !== 'number' || typeof b.target !== 'string' || !Number.isInteger(b.room) || !Number.isInteger(b.maxBots) || !b.summary) {
    return errorJson(400, 'INVALID_REQUEST', '부하 테스트 기록 형식이 올바르지 않아요');
  }
  // 같은 테스트를 다시 올리면 (--upload) 새 줄을 만들지 않고 바꾼다
  await env.DB.prepare('DELETE FROM loadtests WHERE started_at = ?1 AND target = ?2').bind(b.startedAt, b.target.slice(0, 200)).run();
  const res = await env.DB.prepare('INSERT INTO loadtests (started_at, finished_at, target, room, max_bots, summary, notes) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) RETURNING id')
    .bind(b.startedAt, b.finishedAt, b.target.slice(0, 200), b.room, b.maxBots, JSON.stringify(b.summary), typeof b.notes === 'string' ? b.notes.slice(0, 500) : null)
    .first<{ id: number }>();
  return json({ id: res?.id }, 201);
}

/** 5분마다: 스스로 D1·광장을 불러 보고 걸린 시간을 남긴다 (업타임) */
export async function uptimeCheck(env: Env): Promise<void> {
  const now = Date.now();
  let ok = 1;
  const notes: string[] = [];
  let d1: number | null = null;
  let dob: number | null = null;
  try {
    const t = Date.now();
    await env.DB.prepare('SELECT 1').first();
    d1 = Date.now() - t;
  } catch (e) {
    ok = 0;
    notes.push(`D1: ${String(e).slice(0, 80)}`);
  }
  try {
    const t = Date.now();
    const r = await env.PLAZA.get(env.PLAZA.idFromName('plaza-1')).fetch('https://plaza/info');
    if (!r.ok) throw new Error(`status ${r.status}`);
    dob = Date.now() - t;
  } catch (e) {
    ok = 0;
    notes.push(`광장: ${String(e).slice(0, 80)}`);
  }
  await env.DB.prepare('INSERT OR REPLACE INTO uptime_checks (ts, ok, d1_ms, do_ms, note) VALUES (?1, ?2, ?3, ?4, ?5)')
    .bind(now, ok, d1, dob, notes.join(' / ') || null)
    .run();
}

/** 매일: 보관 기간이 지난 지표 지우기 */
export async function cleanupMetrics(env: Env): Promise<void> {
  const cutMs = Date.now() - METRICS_RETENTION_DAYS * DAY_MS;
  const cutMin = minuteOf(cutMs);
  const cutDay = kstDay(cutMs);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM plaza_minute WHERE minute < ?1').bind(cutMin),
    env.DB.prepare('DELETE FROM perf_minute WHERE minute < ?1').bind(cutMin),
    env.DB.prepare('DELETE FROM api_minute WHERE minute < ?1').bind(cutMin),
    env.DB.prepare('DELETE FROM events_day WHERE day < ?1').bind(cutDay),
    env.DB.prepare('DELETE FROM sessions WHERE day < ?1').bind(cutDay),
    env.DB.prepare('DELETE FROM uptime_checks WHERE ts < ?1').bind(cutMs),
    env.DB.prepare('DELETE FROM owner_failures WHERE ts < ?1').bind(Date.now() - OWNER_FAIL_RETENTION_MS),
    ...transferCleanup(env),
    // 오류는 최근 1000개만
    env.DB.prepare('DELETE FROM error_log WHERE id <= (SELECT id FROM error_log ORDER BY id DESC LIMIT 1 OFFSET 1000)'),
  ]);
}
