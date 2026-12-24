import type { MetricsReport } from '../../../shared/metrics';
import { deviceKind, metrics, track } from './metrics';
import type { SnowmanAppearance } from '../../../shared/appearance';
import { getOwnerKey } from '../profile/owner';
import { leaveClosedVillage } from '../season';
import { CLOSE_BAD_HELLO, CLOSE_FULL, CLOSE_NICK_TAKEN, CLOSE_REPLACED, CLOSE_SEASON, HEARTBEAT_MS, PLAZA_COUNT, STATE_INTERVAL_MS, type ClientMessage, type PlayerState, type ServerMessage, type StudioAction } from '../../../shared/plaza';

export interface Identity {
  playerId: string;
  nickname: string;
  appearance: SnowmanAppearance;
}

export type PlazaStatus = 'offline' | 'connecting' | 'online';

export interface PlazaHandlers {
  onMessage(msg: ServerMessage): void;
  /** 접속이 끊기면 (다시 연결되면 welcome부터 새로 받는다) */
  onDisconnect(): void;
  onStatus(status: PlazaStatus, room: number): void;
  /** 이 광장에 같은 닉네임이 이미 있어서 못 들어갔다 (닉네임을 바꾸면 다시 접속) */
  onNicknameTaken(): void;
}

const RECONNECT_MIN_MS = 1000;
const RECONNECT_MAX_MS = 15_000;

/**
 * 광장(방) 접속 관리.
 * - 자동 배정: 1번부터 차례로 들어가 보고, 꽉 찼으면(4001) 다음 광장으로
 * - 초대 링크로 왔으면 그 광장을 먼저 시도
 * - 끊기면 같은 광장으로 점점 간격을 늘려 다시 연결
 * - 내 상태는 STATE_INTERVAL_MS마다, 바뀌었을 때만 (가끔은 그대로라도) 보낸다
 */
export class PlazaClient {
  private ws: WebSocket | null = null;
  private order: number[] = [];
  private tryIndex = 0;
  private room = 0;
  private status: PlazaStatus = 'offline';
  private retryMs = RECONNECT_MIN_MS;
  private retryTimer = 0;
  private lastSent = 0;
  private lastState = '';
  private lastMsg: PlayerState | null = null;
  private started = false;
  /** 닉네임 문제로 거절당했으면 닉네임을 바꿨을 때 다시 접속 */
  private rejected = false;
  private selfId = '';
  /** 한 번이라도 들어간 적 있는지 (다시 접속 횟수 세기용) */
  private everOnline = false;

  constructor(
    private readonly identity: () => Identity | null,
    private readonly handlers: PlazaHandlers,
  ) {}

  get currentRoom(): number {
    return this.room;
  }

  /** 이번 접속에서 서버가 정해 준 내 id (접속 전엔 빈 문자열) */
  get myId(): string {
    return this.status === 'online' ? this.selfId : '';
  }

  get isOnline(): boolean {
    return this.status === 'online';
  }

  /** 접속 시작. preferred: 초대받은 광장 번호 */
  start(preferred?: number): void {
    if (this.started || !this.identity()) return;
    this.started = true;
    const all = Array.from({ length: PLAZA_COUNT }, (_, i) => i + 1);
    this.order = preferred ? [preferred, ...all.filter((n) => n !== preferred)] : all;
    this.tryIndex = 0;
    this.open(this.order[0]);
    // 화면 그리기가 멈춰도(탭 숨김) 살아 있다는 신호는 계속 보낸다
    window.setInterval(() => {
      if (this.status === 'online' && this.lastMsg && performance.now() - this.lastSent >= HEARTBEAT_MS) {
        this.lastSent = performance.now();
        this.send({ t: 'state', s: this.lastMsg });
      }
    }, HEARTBEAT_MS);
  }

  private setStatus(s: PlazaStatus): void {
    this.status = s;
    this.handlers.onStatus(s, this.room);
  }

  private open(room: number): void {
    const me = this.identity();
    if (!me) return;
    this.room = room;
    this.setStatus('connecting');
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}/api/plaza/${room}`);
    this.ws = ws;
    ws.onopen = () => this.send({ t: 'hello', playerId: me.playerId, nickname: me.nickname, appearance: me.appearance, ownerKey: getOwnerKey() ?? undefined, dev: deviceKind() });
    ws.onmessage = (e) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(e.data as string) as ServerMessage;
      } catch {
        return;
      }
      if (msg.t === 'pong') {
        metrics.pong(msg.c);
        return;
      }
      if (msg.t === 'welcome') {
        if (this.everOnline) track('reconnect');
        this.everOnline = true;
        metrics.reconnected();
        this.selfId = msg.id;
        this.retryMs = RECONNECT_MIN_MS;
        this.lastState = '';
        this.setStatus('online');
      }
      this.handlers.onMessage(msg);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.ws = null;
      const wasOnline = this.status === 'online';
      if (wasOnline) this.handlers.onDisconnect();
      if (e.code === CLOSE_FULL) {
        // 꽉 찬 광장 → 다음 광장
        this.tryIndex = (this.tryIndex + 1) % this.order.length;
        this.open(this.order[this.tryIndex]);
        return;
      }
      this.setStatus('offline');
      if (e.code === CLOSE_BAD_HELLO || e.code === CLOSE_NICK_TAKEN) {
        this.rejected = true; // 닉네임 문제 등은 다시 시도해도 같다 → 닉네임을 바꾸면 다시
        if (e.code === CLOSE_NICK_TAKEN) this.handlers.onNicknameTaken();
        return;
      }
      // 같은 기기의 다른 탭이 들어오면서 이 접속을 닫았다 → 서로 밀어내지 않게 다시 붙지 않는다
      if (e.code === CLOSE_REPLACED) return;
      if (e.code === CLOSE_SEASON) {
        leaveClosedVillage();
        return;
      }
      // 같은 광장으로 다시 (점점 간격을 늘려서)
      window.clearTimeout(this.retryTimer);
      this.retryTimer = window.setTimeout(() => this.open(this.room), this.retryMs);
      this.retryMs = Math.min(RECONNECT_MAX_MS, this.retryMs * 2);
    };
  }

  private send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  /** 매 프레임 불러도 된다: 간격·변화 여부를 보고 필요할 때만 보낸다 */
  sendState(s: PlayerState, now = performance.now()): void {
    if (this.status !== 'online' || now - this.lastSent < STATE_INTERVAL_MS) return;
    const r = (v: number) => Math.round(v * 100) / 100;
    const msg: PlayerState = { p: [r(s.p[0]), r(s.p[1]), r(s.p[2])], f: r(s.f), m: r(s.m), g: s.g, pose: s.pose, ...(s.ride ? { ride: s.ride } : {}), ...(s.merry ? { merry: s.merry } : {}) };
    const key = JSON.stringify(msg);
    if (key === this.lastState && now - this.lastSent < HEARTBEAT_MS) return;
    this.lastState = key;
    this.lastMsg = msg;
    this.lastSent = now;
    this.send({ t: 'state', s: msg });
  }

  /** (주인장) 다른 광장으로 옮긴다. 지금 접속은 닫고, 그 광장이 꽉 찼으면 평소처럼 다음 광장으로 */
  switchTo(room: number): void {
    if (!this.started || room === this.room) return;
    const all = Array.from({ length: PLAZA_COUNT }, (_, i) => i + 1);
    this.order = [room, ...all.filter((n) => n !== room)];
    this.tryIndex = 0;
    window.clearTimeout(this.retryTimer);
    this.retryMs = RECONNECT_MIN_MS;
    this.rejected = false;
    const old = this.ws;
    this.ws = null; // onclose가 같은 광장으로 다시 붙지 않게 먼저 떼어 둔다
    if (old) {
      old.close(1000);
      if (this.status === 'online') this.handlers.onDisconnect();
    }
    this.open(room);
  }

  /** 꾸미기에서 닉네임·외형을 바꿨을 때 */
  sendLook(): void {
    const me = this.identity();
    if (!me) return;
    if (this.rejected && !this.ws) {
      this.rejected = false;
      this.open(this.room || this.order[0]);
      return;
    }
    this.send({ t: 'look', nickname: me.nickname, appearance: me.appearance });
  }

  /** 운영 지표: 왕복 지연 재기 */
  sendPing(c: number): void {
    this.send({ t: 'ping', c });
  }

  /** 운영 지표: 최근 측정값 */
  sendMetrics(r: MetricsReport): void {
    this.send({ t: 'metrics', r });
  }

  /** 사진관 요청 (접속 중일 때만 전해진다) */
  sendStudio(action: StudioAction): void {
    this.send({ t: 'studio', ...action } as ClientMessage);
  }

  /** 이 사람에게 손 흔들기 */
  sendWave(to: string): void {
    this.send({ t: 'wave', to });
  }
}
