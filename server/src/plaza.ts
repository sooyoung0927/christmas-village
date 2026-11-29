import { DurableObject } from 'cloudflare:workers';
import { isAppearance, type SnowmanAppearance } from '../../shared/appearance';
import {
  CLOSE_BAD_HELLO,
  CLOSE_FLOOD,
  CLOSE_FULL,
  CLOSE_NICK_TAKEN,
  CLOSE_REPLACED,
  nicknameKey,
  PLAZA_CAPACITY,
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
import { charLength, cleanText } from '../../shared/wish';
import { hasProfanity } from './filter/profanity';
import type { Env } from './index';
import { clientIp, isOwnerKey, ownerAttemptAllowed } from './owner';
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

function att(ws: WebSocket): Attachment | null {
  return (ws.deserializeAttachment() as Attachment | null) ?? null;
}

function info(a: Attachment): PlayerInfo {
  return { id: a.id, nickname: a.nickname ?? '', appearance: a.appearance!, state: a.state ?? null };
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
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* 이미 닫힌 소켓 */
    }
  }

  /** from을 뺀 모두에게 (from이 null이면 모두) */
  private broadcast(from: WebSocket | null, msg: ServerMessage): void {
    const data = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === from || !att(ws)?.ready) continue;
      try {
        ws.send(data);
      } catch {
        /* 무시 */
      }
    }
  }

  async fetch(req: Request): Promise<Response> {
    // 주인장 광장 현황 (Worker가 비밀번호를 확인한 뒤 내부에서만 부른다)
    if (new URL(req.url).pathname === '/info') {
      const list = this.readyList();
      return Response.json({ count: list.length, nicknames: list.map((o) => o.a.nickname ?? '') });
    }
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket이 필요해요', { status: 426 });
    const room = Number(new URL(req.url).searchParams.get('room') ?? '0');
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    // 정원 확인은 hello 때 한다 (여기서 바로 닫으면 클라이언트가 닫힘 코드를 못 받는다)
    server.serializeAttachment({ id: crypto.randomUUID().slice(0, 8), room, ready: false, seen: Date.now(), ip: clientIp(req) } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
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
    if (this.flooding(ws, Date.now())) {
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
    this.sweep(now, ws);

    switch (msg.t) {
      case 'hello': {
        if (a.ready) return;
        // 비밀번호를 보냈으면 IP당 시도 횟수 안에서만 확인한다 (대입 공격 막기)
        const owner = !!msg.ownerKey && (await ownerAttemptAllowed(this.env.OWNER_LIMITER, a.ip ?? 'local')) && isOwnerKey(this.env.OWNER_KEY, msg.ownerKey);
        const nickname = cleanNickname(msg.nickname, owner);
        if (!isUuid(msg.playerId) || !nickname || !isAppearance(msg.appearance)) {
          this.send(ws, { t: 'error', message: '닉네임이나 외형이 올바르지 않아요' });
          ws.close(CLOSE_BAD_HELLO, 'bad hello');
          return;
        }
        // 같은 사람이 다시 접속했으면 (새로고침·끊겼다 다시) 예전 접속은 정리
        for (const o of this.readyList()) {
          if (o.ws === ws || o.a.playerId !== msg.playerId) continue;
          this.leave(o.ws);
          try {
            o.ws.close(CLOSE_REPLACED, 'replaced');
          } catch {
            /* 이미 닫힘 */
          }
        }
        // 같이 찍을 사람을 닉네임으로 고르므로, 한 광장 안에서는 닉네임이 겹치지 않게
        if (this.nicknameTaken(nickname, ws)) {
          ws.close(CLOSE_NICK_TAKEN, 'nickname taken');
          return;
        }
        // 정원 확인 (동시에 들어온 경우 포함)
        if (this.readyCount(ws) >= PLAZA_CAPACITY) {
          ws.close(CLOSE_FULL, 'full');
          return;
        }
        const next: Attachment = { ...a, ready: true, seen: now, owner, playerId: msg.playerId, nickname, appearance: { tiers: msg.appearance.tiers, accessory: msg.appearance.accessory }, state: null };
        ws.serializeAttachment(next);
        const others = this.readyList()
          .filter((o) => o.ws !== ws)
          .map((o) => info(o.a));
        this.send(ws, { t: 'welcome', id: next.id, room: next.room, players: others, studio: this.studioState() });
        this.broadcast(ws, { t: 'join', player: info(next) });
        return;
      }
      case 'state': {
        if (!a.ready) return;
        const s = cleanState(msg.s);
        if (!s) return;
        ws.serializeAttachment({ ...a, state: s, seen: now });
        this.broadcast(ws, { t: 'state', id: a.id, s });
        return;
      }
      case 'look': {
        if (!a.ready) return;
        const nickname = cleanNickname(msg.nickname, !!a.owner);
        if (!nickname || !isAppearance(msg.appearance)) return;
        if (this.nicknameTaken(nickname, ws)) {
          this.send(ws, { t: 'error', message: `이 광장에 '${nickname}'님이 이미 있어서 닉네임을 바꾸지 못했어요` });
          return;
        }
        const appearance = { tiers: msg.appearance.tiers, accessory: msg.appearance.accessory };
        ws.serializeAttachment({ ...a, nickname, appearance, seen: now });
        this.broadcast(ws, { t: 'look', id: a.id, nickname, appearance });
        return;
      }
      case 'wave': {
        if (!a.ready || typeof msg.to !== 'string' || msg.to === a.id) return;
        if (a.lastWave && now - a.lastWave < WAVE_INTERVAL_MS) return;
        ws.serializeAttachment({ ...a, lastWave: now, seen: now });
        const target = this.readyList().find((o) => o.a.id === msg.to);
        if (target) this.send(target.ws, { t: 'wave', from: a.id, nickname: a.nickname ?? '' });
        return;
      }
      case 'studio': {
        if (!a.ready) return;
        ws.serializeAttachment({ ...a, seen: now });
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
    ws.serializeAttachment({ ...a, studio: role, studioAt: role ? now : undefined, studioText: role === 'host' ? '' : undefined });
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
          this.send(ws, { t: 'error', message: '배경 글씨에 쓸 수 없는 말이 있어요' });
          return;
        }
        ws.serializeAttachment({ ...me, studioText: text });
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
    ws.serializeAttachment({ ...a, ready: false, studio: undefined });
    this.broadcast(ws, { t: 'leave', id: a.id });
    if (a.studio) {
      if (a.studio === 'host') this.endSession(Date.now());
      else if (a.studio === 'invited') this.sendReply(this.readyList().find((o) => o.a.studio === 'host')?.ws, a, false);
      this.broadcastStudio();
    }
  }
}
