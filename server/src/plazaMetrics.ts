import {
  CLIENT_EVENTS,
  emptyHist,
  FPS_BOUNDS,
  mergeHist,
  RTT_BOUNDS,
  type DeviceKind,
  type Hist,
  type MetricsReport,
  type ServerEvent,
} from '../../shared/metrics';
import { eventStatements, minuteOf } from './metrics';
import { kstDay } from './snowball';

// 광장(Durable Object) 하나의 운영 지표. 메모리에 1분 단위로 모았다가 알람(매 분)마다 D1에 쓴다.
// 광장 하나는 한 곳에서만 돌아가므로(단일 스레드) 같은 (분, 광장) 줄을 동시에 쓰는 일이 없다.

const MAX_ERRORS_PER_MINUTE = 20;
const MAX_ERROR_LEN = 200;
const MAX_EVENT_PER_REPORT = 500;

/** 광장에서 나간 접속 한 번 */
export interface SessionRecord {
  playerId: string;
  startedAt: number;
  endedAt: number;
  device: DeviceKind;
  loadMs?: number;
  quality?: string;
}

/** 광장 인원: 전체(봇 포함) / 사람만 */
export interface Headcount {
  all: number;
  humans: number;
}

interface MinuteStats {
  minute: number;
  playersMax: number;
  playersSum: number;
  humansMax: number;
  humansSum: number;
  samples: number;
  msgsIn: number;
  msgsOut: number;
  bytesIn: number;
  joins: number;
  leaves: number;
  /** 기기 종류별 지연·FPS */
  perf: Map<DeviceKind, { rtt: Hist; fps: Hist; playersSum: number; reports: number }>;
}

const newMinute = (minute: number): MinuteStats => ({ minute, playersMax: 0, playersSum: 0, humansMax: 0, humansSum: 0, samples: 0, msgsIn: 0, msgsOut: 0, bytesIn: 0, joins: 0, leaves: 0, perf: new Map() });

/** 숫자 배열이 올바른 히스토그램인지 (조작된 값 걸러 내기) */
function cleanHist(raw: unknown, bounds: number[], maxN: number, maxValue: number): Hist | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Hist>;
  if (!Array.isArray(r.h) || r.h.length !== bounds.length + 1) return null;
  const h = r.h.map((v) => (Number.isInteger(v) && v >= 0 && v <= maxN ? v : -1));
  if (h.some((v) => v < 0)) return null;
  const n = h.reduce((s, v) => s + v, 0);
  if (n === 0 || n > maxN || typeof r.sum !== 'number' || !Number.isFinite(r.sum) || r.sum < 0 || r.sum > n * maxValue) return null;
  return { n, sum: r.sum, h };
}

async function hashId(playerId: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`cv:${playerId}`));
  return [...new Uint8Array(d).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class PlazaMetrics {
  private cur: MinuteStats = newMinute(minuteOf(Date.now()));
  private readonly done: MinuteStats[] = [];
  private readonly events = new Map<string, number>();
  private readonly sessions: SessionRecord[] = [];
  private errors: { ts: number; place: string; message: string }[] = [];
  private errorsThisMinute = 0;
  private lastSample = 0;

  private roll(now: number): MinuteStats {
    const m = minuteOf(now);
    if (m !== this.cur.minute) {
      if (this.cur.samples > 0 || this.cur.msgsIn > 0 || this.cur.joins > 0 || this.cur.leaves > 0) this.done.push(this.cur);
      this.cur = newMinute(m);
      this.errorsThisMinute = 0;
    }
    return this.cur;
  }

  /** 받은 메시지 하나. 인원은 1초에 한 번만 세어 표본으로 (세는 데 접속 수만큼 걸리므로) */
  message(bytes: number, count: () => Headcount, now: number): void {
    const c = this.roll(now);
    c.msgsIn++;
    c.bytesIn += bytes;
    if (now - this.lastSample >= 1000) {
      this.lastSample = now;
      this.players(count(), now);
    }
  }

  /** 인원 표본: 전체(봇 포함)와 사람만 */
  players(n: Headcount, now: number): void {
    const c = this.roll(now);
    c.playersMax = Math.max(c.playersMax, n.all);
    c.playersSum += n.all;
    c.humansMax = Math.max(c.humansMax, n.humans);
    c.humansSum += n.humans;
    c.samples++;
  }

  sent(n: number, now: number): void {
    this.roll(now).msgsOut += n;
  }

  joined(players: Headcount, now: number): void {
    this.roll(now).joins++;
    this.players(players, now);
    this.event('ws_join', 1, now);
  }

  left(session: SessionRecord | null, players: Headcount, now: number): void {
    this.roll(now).leaves++;
    this.players(players, now);
    if (session) this.sessions.push(session);
  }

  event(name: ServerEvent | string, n: number, now: number): void {
    const key = `${kstDay(now)}|${name}`;
    this.events.set(key, (this.events.get(key) ?? 0) + n);
  }

  /** 클라이언트 측정값. 첫 화면 시간·화질은 접속 정보로 돌려준다 */
  report(device: DeviceKind, players: number, raw: unknown, now: number): { load?: number; q?: string } {
    if (!raw || typeof raw !== 'object') return {};
    const r = raw as MetricsReport;
    const c = this.roll(now);
    let p = c.perf.get(device);
    if (!p) {
      p = { rtt: emptyHist(RTT_BOUNDS), fps: emptyHist(FPS_BOUNDS), playersSum: 0, reports: 0 };
      c.perf.set(device, p);
    }
    const rtt = cleanHist(r.rtt, RTT_BOUNDS, 100, 60_000);
    const fps = cleanHist(r.fps, FPS_BOUNDS, 200, 1000);
    if (rtt || fps) {
      if (rtt) mergeHist(p.rtt, rtt);
      if (fps) mergeHist(p.fps, fps);
      p.playersSum += players;
      p.reports++;
    }
    if (r.ev && typeof r.ev === 'object') {
      for (const name of CLIENT_EVENTS) {
        const v = (r.ev as Record<string, unknown>)[name];
        if (Number.isInteger(v) && (v as number) > 0) this.event(name, Math.min(v as number, MAX_EVENT_PER_REPORT), now);
      }
    }
    if (Array.isArray(r.err)) {
      for (const e of r.err.slice(0, 2)) {
        if (typeof e !== 'string' || !e || this.errorsThisMinute >= MAX_ERRORS_PER_MINUTE) continue;
        this.errorsThisMinute++;
        this.errors.push({ ts: now, place: `client:${device}`, message: e.slice(0, MAX_ERROR_LEN) });
        this.event('client_error', 1, now);
      }
    }
    const out: { load?: number; q?: string } = {};
    if (typeof r.load === 'number' && Number.isFinite(r.load) && r.load > 0 && r.load < 600_000) out.load = Math.round(r.load);
    if (r.q === 'low' || r.q === 'high') out.q = r.q;
    return out;
  }

  /** 지난 분까지 모은 것을 D1에 쓴다. force면 지금 분도 */
  async flush(db: D1Database, room: number, now: number, force = false): Promise<void> {
    this.roll(now);
    const minutes = this.done.splice(0);
    if (force && (this.cur.samples > 0 || this.cur.msgsIn > 0 || this.cur.joins > 0 || this.cur.leaves > 0)) {
      // 같은 분에 다시 누가 오면 그 분 줄에 더해진다 (광장 수치는 합산, 지연 히스토그램은 드물게 앞부분이 덮일 수 있음)
      minutes.push(this.cur);
      this.cur = newMinute(this.cur.minute);
    }
    const events = [...this.events.entries()];
    this.events.clear();
    const sessions = this.sessions.splice(0);
    const errors = this.errors.splice(0);
    if (!minutes.length && !events.length && !sessions.length && !errors.length) return;

    const stmts: D1PreparedStatement[] = [];
    const plazaStmt = db.prepare(
      `INSERT INTO plaza_minute (minute, room, players_max, players_avg, msgs_in, msgs_out, bytes_in, joins, leaves, humans_max, humans_avg) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
       ON CONFLICT (minute, room) DO UPDATE SET players_max = MAX(players_max, excluded.players_max), players_avg = excluded.players_avg,
         humans_max = MAX(humans_max, excluded.humans_max), humans_avg = excluded.humans_avg,
         msgs_in = msgs_in + excluded.msgs_in, msgs_out = msgs_out + excluded.msgs_out, bytes_in = bytes_in + excluded.bytes_in,
         joins = joins + excluded.joins, leaves = leaves + excluded.leaves`,
    );
    const perfStmt = db.prepare(
      `INSERT INTO perf_minute (minute, room, device, players_avg, rtt_n, rtt_sum, rtt_h, fps_n, fps_sum, fps_h) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
       ON CONFLICT (minute, room, device) DO UPDATE SET players_avg = excluded.players_avg, rtt_n = rtt_n + excluded.rtt_n, rtt_sum = rtt_sum + excluded.rtt_sum,
         rtt_h = excluded.rtt_h, fps_n = fps_n + excluded.fps_n, fps_sum = fps_sum + excluded.fps_sum, fps_h = excluded.fps_h`,
    );
    for (const m of minutes) {
      const avg = m.samples ? m.playersSum / m.samples : m.playersMax;
      const havg = m.samples ? m.humansSum / m.samples : m.humansMax;
      stmts.push(plazaStmt.bind(m.minute, room, m.playersMax, Math.round(avg * 100) / 100, m.msgsIn, m.msgsOut, m.bytesIn, m.joins, m.leaves, m.humansMax, Math.round(havg * 100) / 100));
      for (const [device, p] of m.perf) {
        if (!p.reports) continue;
        stmts.push(perfStmt.bind(m.minute, room, device, Math.round((p.playersSum / p.reports) * 100) / 100, p.rtt.n, p.rtt.sum, p.rtt.h.join(','), p.fps.n, p.fps.sum, p.fps.h.join(',')));
      }
    }
    stmts.push(...eventStatements(db, events));
    const sessStmt = db.prepare('INSERT INTO sessions (day, pid_hash, started_at, duration_s, device, room, load_ms, quality) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)');
    for (const s of sessions) {
      stmts.push(sessStmt.bind(kstDay(s.startedAt), await hashId(s.playerId), s.startedAt, Math.max(0, Math.round((s.endedAt - s.startedAt) / 1000)), s.device, room, s.loadMs ?? null, s.quality ?? null));
    }
    const errStmt = db.prepare('INSERT INTO error_log (ts, source, place, message) VALUES (?1, ?2, ?3, ?4)');
    for (const e of errors) stmts.push(errStmt.bind(e.ts, 'client', e.place, e.message));
    try {
      await db.batch(stmts);
    } catch (e) {
      console.error('plaza metrics flush failed', e);
    }
  }
}
