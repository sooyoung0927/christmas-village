import { DurableObject } from 'cloudflare:workers';
import { parseAppearance, toWire, type SnowmanAppearance } from '../../shared/appearance';
import {
  CLOSE_BAD_HELLO,
  CLOSE_FLOOD,
  CLOSE_FULL,
  CLOSE_NICK_TAKEN,
  CLOSE_REPLACED,
  CLOSE_SEASON,
  nicknameKey,
  PLAZA_CAPACITY,
  STATE_BATCH_MS,
  STALE_MS,
  POSE_NAMES,
  MERRY_MAX_SEATS,
  RIDE_MAX_GONDOLAS,
  STUDIO_MAX,
  STUDIO_INVITE_MS,
  STUDIO_MAX_MS,
  STUDIO_TEXT_MAX,
  WAVE_INTERVAL_MS,
  type ClientMessage,
  type PlayerInfo,
  type PlayerState,
  type PoseName,
  type ServerMessage,
  type StudioAction,
  type StudioState,
} from '../../shared/plaza';
import { isSeasonClosed } from '../../shared/season';
import { charLength, cleanText } from '../../shared/wish';
import { hasProfanity } from './filter/profanity';
import type { Env } from './index';
import type { DeviceKind } from '../../shared/metrics';
import { clientIp, ownerGate } from './owner';
import { PlazaMetrics, type Headcount } from './plazaMetrics';
import { isUuid, nicknameProblem } from './validate';

type StudioRole = 'host' | 'member' | 'invited';

/** WebSocket마다 붙여 두는 정보 (잠들었다 깨어나도 남도록 serializeAttachment) */
interface Attachment {
  id: string;
  room: number;
  ready: boolean;
  /** 기기에 저장된 플레이어 id (다시 접속하면 예전 접속을 정리하는 데 쓴다) */
  playerId?: string;
  nickname?: string;
  appearance?: SnowmanAppearance;
  state?: PlayerState | null;
  /** 마지막으로 메시지를 받은 시각 */
  seen: number;
  /** 주인장 비밀번호가 맞았는지 (닉네임을 바꿀 때도 쓴다) */
  owner?: boolean;
  /** 접속한 IP (주인장 비밀번호 시도 횟수 제한용) */
  ip?: string;
  /** 운영 지표: 기기 종류, 들어온 시각, 첫 화면까지 걸린 시간, 화질 */
  dev?: DeviceKind;
  joinedAt?: number;
  loadMs?: number;
  quality?: string;
  /** 사진관에서의 역할과 그 역할이 된 시각 (자리 순서·초대 만료) */
  studio?: StudioRole;
  studioAt?: number;
  /** host일 때 배경 눈 글씨 */
  studioText?: string;
  lastWave?: number;
}

const MAX_MESSAGE_BYTES = 1024;
/** 접속 하나가 1초에 보낼 수 있는 메시지 수. 넘으면 끊는다 (정상: 위치 약 9개 + 가끔 다른 메시지) */
const MAX_MESSAGES_PER_SECOND = 40;
/** 좌표가 이 범위를 넘으면 버린다 (마을 밖 / 잘못된 값) */
const WORLD_LIMIT = 200;

/**
 * 접속 정보 메모리 캐시. 저장소(attachment)에서 읽는 건 광장이 잠들었다 깰 때만 (WebSocket 객체가 새로 생기면 캐시에 없다).
 * 부하 테스트에서 메시지마다 모든 접속의 attachment를 다시 읽고 쓰는 게 병목이었다 (loadtests/ 참고)
 */
const cache = new WeakMap<WebSocket, Attachment>();
/** 위치처럼 자주 바뀌는 값을 마지막으로 저장소에 쓴 시각 */
const persistedAt = new WeakMap<WebSocket, number>();
/** 위치·마지막 메시지 시각은 이 간격마다만 저장소에 쓴다 (잠들었다 깨면 그만큼 늦은 값) */
const PERSIST_INTERVAL_MS = 5000;
/** 오래된 접속 정리 간격 */
const SWEEP_INTERVAL_MS = 1000;

function att(ws: WebSocket): Attachment | null {
  const hit = cache.get(ws);
  if (hit) return hit;
  const a = (ws.deserializeAttachment() as Attachment | null) ?? null;
  if (a) cache.set(ws, a);
  return a;
}

/** 접속 정보 바꾸기. frequent(위치 등)면 저장소에는 가끔만 쓴다 */
function put(ws: WebSocket, a: Attachment, frequent = false, now = Date.now()): void {
  cache.set(ws, a);
  if (frequent && now - (persistedAt.get(ws) ?? 0) < PERSIST_INTERVAL_MS) return;
  persistedAt.set(ws, now);
  ws.serializeAttachment(a);
}

function info(a: Attachment): PlayerInfo {
  // 업데이트 전에 저장된 접속 정보는 예전 형식({ accessory })일 수 있어서 다시 정리한다
  const appearance = parseAppearance(a.appearance) ?? { tiers: 2, accessories: [] };
  return { id: a.id, nickname: a.nickname ?? '', appearance: toWire(appearance), state: a.state ?? null };
}

/** 닉네임 정리 + 길이 + 금칙어 + 주인장 전용. 문제가 있으면 null */
function cleanNickname(raw: unknown, owner: boolean): string | null {
  const { nickname, problem } = nicknameProblem(raw, owner);
  return problem ? null : nickname;
}

/** 배경 눈 글씨: 정리 + 길이 자르기 + 금칙어. 금칙어면 null */
function cleanStudioText(raw: unknown): string | null {
  const t = [...(typeof raw === 'string' ? cleanText(raw) : '')].slice(0, STUDIO_TEXT_MAX).join('');
  if (charLength(t) > 0 && hasProfanity(t)) return null;
  return t;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** 상태 검증 + 숫자 다듬기. 이상하면 null */
function cleanState(raw: unknown): PlayerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const p = s.p;
  if (!Array.isArray(p) || p.length !== 3 || !p.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < WORLD_LIMIT)) return null;
  if (typeof s.f !== 'number' || !Number.isFinite(s.f)) return null;
  if (typeof s.m !== 'number' || !Number.isFinite(s.m)) return null;
  const r = s.ride as Record<string, unknown> | null | undefined;
  const ride = r && typeof r === 'object' && Number.isInteger(r.g) && (r.g as number) >= 0 && (r.g as number) < RIDE_MAX_GONDOLAS ? { g: r.g as number, on: r.on === true } : undefined;
  const mr = s.merry as Record<string, unknown> | null | undefined;
  const merry = mr && typeof mr === 'object' && Number.isInteger(mr.s) && (mr.s as number) >= 0 && (mr.s as number) < MERRY_MAX_SEATS ? { s: mr.s as number, on: mr.on === true } : undefined;
  const pose = s.pose === null || s.pose === undefined ? null : POSE_NAMES.includes(s.pose as PoseName) ? (s.pose as PoseName) : null;
  return {
    p: [round2(p[0]), round2(p[1]), round2(p[2])],
    f: round2(((s.f % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)),
    m: round2(Math.min(1, Math.max(0, s.m))),
    g: s.g !== false,
    pose,
    ...(ride ? { ride } : {}),
    ...(merry ? { merry } : {}),
  };
}

const byTime = (x: { a: Attachment }, y: { a: Attachment }) => (x.a.studioAt ?? 0) - (y.a.studioAt ?? 0);
const inSession = (a: Attachment) => a.studio === 'host' || a.studio === 'member';

/**
 * 광장 하나 (최대 30명). 위치·외형을 받아 같은 광장의 다른 사람에게 그대로 전해 준다.
 * 사진관 사용(찍는 사람·같이 선 사람·줄)과 손 흔들기도 여기서 중계한다.
 * 상태는 모두 소켓 attachment에 두어 잠들었다(Hibernation) 깨어나도 남는다.
 */
export class Plaza extends DurableObject<Env> {
  /** 운영 지표용 인원: 전체 / 부하 테스트 봇을 뺀 사람 */
  private headcount(): Headcount {
    let all = 0;
    let humans = 0;
    for (const ws of this.ctx.getWebSockets()) {
      const a = att(ws);
      if (!a?.ready) continue;
      all++;
      if (a.dev !== 'bot') humans++;
    }
    return { all, humans };
  }

  private readyCount(except?: WebSocket): number {
    return this.ctx.getWebSockets().filter((ws) => ws !== except && att(ws)?.ready).length;
  }

  /** 이 광장의 다른 사람이 이미 쓰는 닉네임인지 */
  private nicknameTaken(nickname: string, except: WebSocket): boolean {
    const key = nicknameKey(nickname);
    return this.readyList().some((o) => o.ws !== except && nicknameKey(o.a.nickname ?? '') === key);
  }

  /** 들어와 있는 소켓과 정보 */
  private readyList(): { ws: WebSocket; a: Attachment }[] {
    const out: { ws: WebSocket; a: Attachment }[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const a = att(ws);
      if (a?.ready) out.push({ ws, a });
    }
    return out;
  }

  private send(ws: WebSocket, msg: ServerMessage): void {
    this.metrics.sent(1, Date.now());
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* 이미 닫힌 소켓 */
    }
  }

  /** 다음 묶음에 넣을 상태 (사람마다 마지막 것만) */
  private readonly pendingStates = new Map<string, PlayerState>();
  private stateTimer: ReturnType<typeof setTimeout> | null = null;

  /** 상태를 모아 두고, 첫 상태가 들어오면 STATE_BATCH_MS 뒤에 한 번에 보낸다 */
  private queueState(id: string, s: PlayerState): void {
    this.pendingStates.set(id, s);
    if (!this.stateTimer) this.stateTimer = setTimeout(() => this.flushStates(), STATE_BATCH_MS);
  }

  private flushStates(): void {
    this.stateTimer = null;
    if (!this.pendingStates.size) return;
    const list = [...this.pendingStates].map(([id, s]) => ({ id, s }));
    this.pendingStates.clear();
    this.broadcast(null, { t: 'states', list });
  }

  /** from을 뺀 모두에게 (from이 null이면 모두) */
  private broadcast(from: WebSocket | null, msg: ServerMessage): void {
    const data = JSON.stringify(msg);
    let sent = 0;
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === from || !att(ws)?.ready) continue;
      sent++;
      try {
        ws.send(data);
      } catch {
        /* 무시 */
      }
    }
    if (sent) this.metrics.sent(sent, Date.now());
  }

  async fetch(req: Request): Promise<Response> {
    // 주인장 광장 현황 (Worker가 비밀번호를 확인한 뒤 내부에서만 부른다)
    if (new URL(req.url).pathname === '/info') {
      const list = this.readyList();
      return Response.json({ count: list.length, nicknames: list.map((o) => o.a.nickname ?? '') });
    }
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket이 필요해요', { status: 426 });
    const room = Number(new URL(req.url).searchParams.get('room') ?? '0');
    if (room) this.roomNo = room;
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    // 정원 확인은 hello 때 한다 (여기서 바로 닫으면 클라이언트가 닫힘 코드를 못 받는다)
    put(server, { id: crypto.randomUUID().slice(0, 8), room, ready: false, seen: Date.now(), ip: clientIp(req) } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** 마지막으로 오래된 접속을 정리한 시각 */
  private lastSweep = 0;
  /** 운영 지표 (1분마다 알람으로 D1에 쓴다) */
  private readonly metrics = new PlazaMetrics();
  /** 이 광장 번호 (지표 기록용, 접속 정보에서 알아낸다) */
  private roomNo = 0;

  private room(): number {
    if (this.roomNo) return this.roomNo;
    for (const ws of this.ctx.getWebSockets()) {
      const r = att(ws)?.room;
      if (r) return (this.roomNo = r);
    }
    return 0;
  }

  /** 사람이 있는 동안 매 분 지표를 쓰도록 알람을 건다 */
  private async ensureAlarm(now: number): Promise<void> {
    this.alarmChecked = true;
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm((Math.floor(now / 60_000) + 1) * 60_000 + 1000);
  }

  /**
   * 이 인스턴스에서 알람을 확인했는지. 광장이 다시 시작되면(배포·잠들었다 깸) 접속은 살아 있어도 알람이 없을 수 있어서,
   * 깨어난 뒤 첫 메시지 때 한 번 확인한다 (안 하면 새로 들어오는 사람이 없는 한 지표가 메모리에만 쌓인다)
   */
  private alarmChecked = false;

  /** 시즌이 끝났으면 남은 접속을 모두 닫는다 */
  private closeForSeason(now: number): boolean {
    if (!isSeasonClosed(now)) return false;
    for (const ws of this.ctx.getWebSockets()) {
      this.leave(ws);
      ws.close(CLOSE_SEASON, 'season closed');
    }
    return true;
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    this.closeForSeason(now);
    const empty = this.readyCount() === 0;
    // 아무도 없으면 지금 분까지 모두 쓴다 (곧 잠들어 메모리가 사라지므로)
    await this.metrics.flush(this.env.DB, this.room(), now, empty);
    if (!empty) await this.ctx.storage.setAlarm((Math.floor(now / 60_000) + 1) * 60_000 + 1000);
    this.alarmChecked = !empty;
  }

  /** 접속마다 최근 1초 동안 받은 메시지 수 (메모리에만: 잠들었다 깨면 새로 센다) */
  private readonly msgCounts = new Map<WebSocket, { start: number; n: number }>();

  /** 일부러 메시지를 쏟아붓는 접속은 끊는다 (정상 클라이언트는 초당 10개 안쪽) */
  private flooding(ws: WebSocket, now: number): boolean {
    let c = this.msgCounts.get(ws);
    if (!c || now - c.start >= 1000) {
      c = { start: now, n: 0 };
      this.msgCounts.set(ws, c);
    }
    c.n++;
    return c.n > MAX_MESSAGES_PER_SECOND;
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (this.closeForSeason(Date.now())) return;
    if (this.flooding(ws, Date.now())) {
      this.metrics.event('ws_flood', 1, Date.now());
      this.leave(ws); // 다른 사람들에게 나갔다고 먼저 알리고 닫는다
      ws.close(CLOSE_FLOOD, 'too many messages');
      return;
    }
    if (typeof raw !== 'string' || raw.length > MAX_MESSAGE_BYTES) return;
    const a = att(ws);
    if (!a) return;
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      return;
    }

    const now = Date.now();
    this.metrics.message(raw.length, () => this.headcount(), now);
    if (!this.alarmChecked && a.ready) await this.ensureAlarm(now);
    // 왕복 지연 재기: 다른 일보다 먼저 바로 돌려준다
    if (msg.t === 'ping') {
      if (a.ready && typeof msg.c === 'number') this.send(ws, { t: 'pong', c: msg.c });
      return;
    }
    // 오래된 접속·사진관 시간 점검은 1초에 한 번이면 충분하다 (메시지마다 하면 인원 수만큼 일이 늘어난다)
    if (now - this.lastSweep >= SWEEP_INTERVAL_MS) {
      this.lastSweep = now;
      this.sweep(now, ws);
    }

    switch (msg.t) {
      case 'metrics': {
        if (!a.ready) return;
        const extra = this.metrics.report(a.dev ?? 'd', this.readyCount(), msg.r, now);
        if ((extra.load && !a.loadMs) || (extra.q && extra.q !== a.quality)) put(ws, { ...a, loadMs: a.loadMs ?? extra.load, quality: extra.q ?? a.quality });
        return;
      }
      case 'hello': {
        if (a.ready) return;
        // 비밀번호를 보냈으면 횟수 제한·틀린 횟수 잠금 안에서만 확인한다 (대입 공격 막기)
        const gate = typeof msg.ownerKey === 'string' && msg.ownerKey ? await ownerGate(this.env, a.ip ?? 'local', msg.ownerKey) : null;
        if (gate === 'wrong') this.metrics.event('owner_wrong', 1, now);
        if (gate === 'locked') this.metrics.event('owner_blocked', 1, now);
        const owner = gate === 'ok';
        const nickname = cleanNickname(msg.nickname, owner);
        const appearance = parseAppearance(msg.appearance);
        if (!isUuid(msg.playerId) || !nickname || !appearance) {
          this.send(ws, { t: 'error', message: '닉네임이나 외형이 올바르지 않아요', key: 'badHello' });
          this.metrics.event('ws_bad_hello', 1, now);
          ws.close(CLOSE_BAD_HELLO, 'bad hello');
          return;
        }
        // 같은 사람이 다시 접속했으면 (새로고침·끊겼다 다시) 예전 접속은 정리
        for (const o of this.readyList()) {
          if (o.ws === ws || o.a.playerId !== msg.playerId) continue;
          this.leave(o.ws);
          this.metrics.event('ws_replaced', 1, now);
          try {
            o.ws.close(CLOSE_REPLACED, 'replaced');
          } catch {
            /* 이미 닫힘 */
          }
        }
        // 같이 찍을 사람을 닉네임으로 고르므로, 한 광장 안에서는 닉네임이 겹치지 않게
        if (this.nicknameTaken(nickname, ws)) {
          this.metrics.event('ws_nick_taken', 1, now);
          ws.close(CLOSE_NICK_TAKEN, 'nickname taken');
          return;
        }
        // 정원 확인 (동시에 들어온 경우 포함)
        if (this.readyCount(ws) >= PLAZA_CAPACITY) {
          this.metrics.event('ws_full', 1, now);
          ws.close(CLOSE_FULL, 'full');
          return;
        }
        const dev: DeviceKind = msg.dev === 'm' || msg.dev === 'bot' ? msg.dev : 'd';
        const next: Attachment = { ...a, ready: true, seen: now, owner, playerId: msg.playerId, nickname, appearance, state: null, dev, joinedAt: now };
        put(ws, next);
        const others = this.readyList()
          .filter((o) => o.ws !== ws)
          .map((o) => info(o.a));
        this.send(ws, { t: 'welcome', id: next.id, room: next.room, players: others, studio: this.studioState() });
        this.broadcast(ws, { t: 'join', player: info(next) });
        this.metrics.joined(this.headcount(), now);
        await this.ensureAlarm(now);
        return;
      }
      case 'state': {
        if (!a.ready) return;
        const s = cleanState(msg.s);
        if (!s) return;
        put(ws, { ...a, state: s, seen: now }, true, now);
        this.queueState(a.id, s);
        return;
      }
      case 'look': {
        if (!a.ready) return;
        const nickname = cleanNickname(msg.nickname, !!a.owner);
        const appearance = parseAppearance(msg.appearance);
        if (!nickname || !appearance) return;
        if (this.nicknameTaken(nickname, ws)) {
          this.send(ws, { t: 'error', message: `이 광장에 '${nickname}'님이 이미 있어서 닉네임을 바꾸지 못했어요`, key: 'nickTakenChange', vars: { name: nickname } });
          return;
        }
        put(ws, { ...a, nickname, appearance, seen: now });
        this.broadcast(ws, { t: 'look', id: a.id, nickname, appearance: toWire(appearance) });
        return;
      }
      case 'wave': {
        if (!a.ready || typeof msg.to !== 'string' || msg.to === a.id) return;
        if (a.lastWave && now - a.lastWave < WAVE_INTERVAL_MS) return;
        put(ws, { ...a, lastWave: now, seen: now });
        const target = this.readyList().find((o) => o.a.id === msg.to);
        if (target) this.send(target.ws, { t: 'wave', from: a.id, nickname: a.nickname ?? '' });
        return;
      }
      case 'studio': {
        if (!a.ready) return;
        put(ws, { ...a, seen: now }, true, now);
        this.studio(ws, msg, now);
        return;
      }
    }
  }

  // ───────────────────────────── 사진관

  private studioState(): StudioState {
    const list = this.readyList().filter((o) => o.a.studio);
    const host = list.find((o) => o.a.studio === 'host');
    const members = list.filter((o) => o.a.studio === 'member').sort(byTime);
    const invited = list.filter((o) => o.a.studio === 'invited').sort(byTime);
    return {
      host: host?.a.id ?? null,
      members: host ? [host.a.id, ...members.map((o) => o.a.id)] : [],
      invited: host ? invited.map((o) => o.a.id) : [],
      text: host?.a.studioText ?? '',
    };
  }

  private setRole(ws: WebSocket, role: StudioRole | undefined, now: number): void {
    const a = att(ws);
    if (!a) return;
    put(ws, { ...a, studio: role, studioAt: role ? now : undefined, studioText: role === 'host' ? '' : undefined });
  }

  /** 찍는 사람이 나가면 같이 선 사람·초대받은 사람도 정리한다 (초대 카드는 상태를 보고 닫힌다) */
  private endSession(now: number): void {
    for (const { ws, a } of this.readyList()) if (a.studio) this.setRole(ws, undefined, now);
  }

  private broadcastStudio(): void {
    this.broadcast(null, { t: 'studio', s: this.studioState() });
  }

  private sendReply(host: WebSocket | undefined, a: Attachment, ok: boolean): void {
    if (host) this.send(host, { t: 'studioReply', id: a.id, nickname: a.nickname ?? '', ok });
  }

  private studio(ws: WebSocket, msg: StudioAction, now: number): void {
    const me = att(ws)!;
    const list = this.readyList();
    const host = list.find((o) => o.a.studio === 'host');

    switch (msg.a) {
      case 'enter': {
        // 비어 있을 때만. 누가 쓰는 중이면 앞사람이 끝난 뒤에 (클라이언트가 안내)
        if (host || me.studio) break;
        this.setRole(ws, 'host', now);
        break;
      }
      case 'invite': {
        if (me.studio !== 'host' || !Array.isArray(msg.ids)) return;
        // 자리 수 = 같이 선 사람 + 대답 기다리는 사람
        let taken = list.filter((o) => o.a.studio).length;
        for (const id of new Set(msg.ids)) {
          if (taken >= STUDIO_MAX) break;
          const target = list.find((o) => o.a.id === id && o.a.id !== me.id && !o.a.studio);
          if (!target) continue;
          this.setRole(target.ws, 'invited', now);
          this.send(target.ws, { t: 'studioInvite', from: me.id, nickname: me.nickname ?? '' });
          taken++;
        }
        break;
      }
      case 'reply': {
        if (me.studio !== 'invited') return;
        const members = list.filter((o) => inSession(o.a)).length;
        const ok = msg.ok === true && !!host && members < STUDIO_MAX;
        this.setRole(ws, ok ? 'member' : undefined, now);
        this.send(ws, { t: 'studioJoined', ok });
        this.sendReply(host?.ws, me, ok);
        break;
      }
      case 'leave': {
        if (!me.studio) break;
        if (me.studio === 'host') this.endSession(now);
        else {
          this.setRole(ws, undefined, now);
          // 초대를 받고 대답 없이 나간 것도 거절로 알린다
          if (me.studio === 'invited') this.sendReply(host?.ws, me, false);
        }
        break;
      }
      case 'text': {
        if (me.studio !== 'host') return;
        const text = cleanStudioText(msg.text);
        if (text === null) {
          this.send(ws, { t: 'error', message: '배경 글씨에 쓸 수 없는 말이 있어요', key: 'studioTextProfanity' });
          return;
        }
        put(ws, { ...me, studioText: text });
        break;
      }
      case 'shoot': {
        if (me.studio !== 'host') return;
        for (const o of list) if (inSession(o.a)) this.send(o.ws, { t: 'studioShoot' });
        return;
      }
      default:
        return;
    }
    this.broadcastStudio();
  }

  /**
   * 오래 조용한 접속 정리: 브라우저가 갑자기 꺼지면 닫힘 신호가 늦게 오거나 안 와서
   * 광장에 "유령"이 남는다. 다른 사람 메시지가 올 때마다 확인해 내보낸다.
   * 사진관을 너무 오래 쓰면 끝내고, 답이 없는 초대는 없던 일로 한다.
   */
  private sweep(now: number, current: WebSocket): void {
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === current) continue;
      const a = att(ws);
      if (!a || now - a.seen < STALE_MS) continue;
      this.leave(ws);
      try {
        ws.close(1001, 'stale');
      } catch {
        /* 이미 닫힘 */
      }
    }
    const list = this.readyList();
    const host = list.find((o) => o.a.studio === 'host');
    if (host && now - (host.a.studioAt ?? now) > STUDIO_MAX_MS) {
      this.endSession(now);
      this.broadcastStudio();
      return;
    }
    let changed = false;
    for (const o of list) {
      if (o.a.studio !== 'invited' || now - (o.a.studioAt ?? now) <= STUDIO_INVITE_MS) continue;
      this.setRole(o.ws, undefined, now);
      this.sendReply(host?.ws, o.a, false);
      changed = true;
    }
    if (changed) this.broadcastStudio();
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    this.leave(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.leave(ws);
  }

  private leave(ws: WebSocket): void {
    this.msgCounts.delete(ws);
    const a = att(ws);
    if (!a?.ready) return;
    // 같은 소켓으로 두 번 알리지 않게
    put(ws, { ...a, ready: false, studio: undefined });
    if (a.id) this.pendingStates.delete(a.id);
    this.broadcast(ws, { t: 'leave', id: a.id });
    const now = Date.now();
    const left = this.headcount();
    this.metrics.left(
      a.playerId && a.joinedAt ? { playerId: a.playerId, startedAt: a.joinedAt, endedAt: now, device: a.dev ?? 'd', loadMs: a.loadMs, quality: a.quality } : null,
      left,
      now,
    );
    // 마지막 사람이 나가면 1초 뒤 알람으로 남은 지표를 쓴다. 광장은 곧 잠드는데, 그 전에 걸어 둔 비동기 작업은
    // 끝나기 전에 사라질 수 있다. 알람은 저장소에 남아 잠든 광장도 깨운다
    if (left.all === 0) void this.ctx.storage.setAlarm(now + 1000);
    if (a.studio) {
      if (a.studio === 'host') this.endSession(Date.now());
      else if (a.studio === 'invited') this.sendReply(this.readyList().find((o) => o.a.studio === 'host')?.ws, a, false);
      this.broadcastStudio();
    }
  }
}
