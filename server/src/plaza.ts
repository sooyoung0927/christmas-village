import { DurableObject } from 'cloudflare:workers';
import { isAppearance, type SnowmanAppearance } from '../../shared/appearance';
import {
  CLOSE_BAD_HELLO,
  CLOSE_FULL,
  PLAZA_CAPACITY,
  STALE_MS,
  POSE_NAMES,
  type ClientMessage,
  type PlayerInfo,
  type PlayerState,
  type PoseName,
  type ServerMessage,
} from '../../shared/plaza';
import { charLength, cleanText, NICKNAME_MAX, NICKNAME_MIN } from '../../shared/wish';
import { hasProfanity } from './filter/profanity';
import type { Env } from './index';
import { isUuid } from './validate';

/** WebSocket마다 붙여 두는 정보 (잠들었다 깨어나도 남도록 serializeAttachment) */
interface Attachment {
  id: string;
  room: number;
  ready: boolean;
  nickname?: string;
  appearance?: SnowmanAppearance;
  state?: PlayerState | null;
  /** 마지막으로 메시지를 받은 시각 */
  seen: number;
}

const MAX_MESSAGE_BYTES = 1024;
/** 좌표가 이 범위를 넘으면 버린다 (마을 밖 / 잘못된 값) */
const WORLD_LIMIT = 200;

function att(ws: WebSocket): Attachment | null {
  return (ws.deserializeAttachment() as Attachment | null) ?? null;
}

function info(a: Attachment): PlayerInfo {
  return { id: a.id, nickname: a.nickname ?? '', appearance: a.appearance!, state: a.state ?? null };
}

/** 닉네임 정리 + 길이 + 금칙어. 문제가 있으면 null */
function cleanNickname(raw: unknown): string | null {
  const n = typeof raw === 'string' ? cleanText(raw) : '';
  const len = charLength(n);
  if (len < NICKNAME_MIN || len > NICKNAME_MAX || hasProfanity(n)) return null;
  return n;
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
  const pose = s.pose === null || s.pose === undefined ? null : POSE_NAMES.includes(s.pose as PoseName) ? (s.pose as PoseName) : null;
  return {
    p: [round2(p[0]), round2(p[1]), round2(p[2])],
    f: round2(((s.f % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)),
    m: round2(Math.min(1, Math.max(0, s.m))),
    g: s.g !== false,
    pose,
  };
}

/**
 * 광장 하나 (최대 30명). 위치·외형을 받아 같은 광장의 다른 사람에게 그대로 전해 준다.
 * WebSocket Hibernation API를 써서 메시지가 없을 땐 잠든다.
 */
export class Plaza extends DurableObject<Env> {
  private readyCount(except?: WebSocket): number {
    return this.ctx.getWebSockets().filter((ws) => ws !== except && att(ws)?.ready).length;
  }

  private send(ws: WebSocket, msg: ServerMessage): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* 이미 닫힌 소켓 */
    }
  }

  private broadcast(from: WebSocket, msg: ServerMessage): void {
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
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket이 필요해요', { status: 426 });
    const room = Number(new URL(req.url).searchParams.get('room') ?? '0');
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    // 정원 확인은 hello 때 한다 (여기서 바로 닫으면 클라이언트가 닫힘 코드를 못 받는다)
    server.serializeAttachment({ id: crypto.randomUUID().slice(0, 8), room, ready: false, seen: Date.now() } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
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
        const nickname = cleanNickname(msg.nickname);
        if (!isUuid(msg.playerId) || !nickname || !isAppearance(msg.appearance)) {
          this.send(ws, { t: 'error', message: '닉네임이나 외형이 올바르지 않아요' });
          ws.close(CLOSE_BAD_HELLO, 'bad hello');
          return;
        }
        // 정원 확인 (동시에 들어온 경우 포함)
        if (this.readyCount(ws) >= PLAZA_CAPACITY) {
          ws.close(CLOSE_FULL, 'full');
          return;
        }
        const next: Attachment = { ...a, ready: true, seen: now, nickname, appearance: { tiers: msg.appearance.tiers, accessory: msg.appearance.accessory }, state: null };
        ws.serializeAttachment(next);
        const others = this.ctx
          .getWebSockets()
          .filter((o) => o !== ws)
          .map(att)
          .filter((o): o is Attachment => !!o?.ready)
          .map(info);
        this.send(ws, { t: 'welcome', id: next.id, room: next.room, players: others });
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
        const nickname = cleanNickname(msg.nickname);
        if (!nickname || !isAppearance(msg.appearance)) return;
        const appearance = { tiers: msg.appearance.tiers, accessory: msg.appearance.accessory };
        ws.serializeAttachment({ ...a, nickname, appearance, seen: now });
        this.broadcast(ws, { t: 'look', id: a.id, nickname, appearance });
        return;
      }
    }
  }

  /**
   * 오래 조용한 접속 정리: 브라우저가 갑자기 꺼지면 닫힘 신호가 늦게 오거나 안 와서
   * 광장에 "유령"이 남는다. 다른 사람 메시지가 올 때마다 확인해 내보낸다.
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
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    this.leave(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.leave(ws);
  }

  private leave(ws: WebSocket): void {
    const a = att(ws);
    if (!a?.ready) return;
    // 같은 소켓으로 두 번 알리지 않게
    ws.serializeAttachment({ ...a, ready: false });
    this.broadcast(ws, { t: 'leave', id: a.id });
  }
}
