// 멀티플레이 광장(방) 프로토콜. WebSocket으로 JSON 메시지를 주고받는다.
import type { SnowmanAppearance } from './appearance';

/** 한 광장 최대 인원 */
export const PLAZA_CAPACITY = 30;
/** 자동 배정 때 차례로 시도하는 광장 수 */
export const PLAZA_COUNT = 20;
/** 꽉 찬 광장이 접속을 닫을 때 쓰는 코드 */
export const CLOSE_FULL = 4001;
export const CLOSE_BAD_HELLO = 4002;
/** 상태 보내는 간격 (ms) */
export const STATE_INTERVAL_MS = 110;
/** 상태가 그대로여도 이 간격마다 한 번은 보낸다 (살아 있다는 신호) */
export const HEARTBEAT_MS = 2000;
/** 이 시간 동안 아무 메시지도 없으면 서버가 끊고 나갔다고 알린다 (갑자기 꺼진 브라우저 등) */
export const STALE_MS = 30_000;

export type PoseName = 'wave' | 'cheer' | 'heart' | 'jump';
export const POSE_NAMES: readonly PoseName[] = ['wave', 'cheer', 'heart', 'jump'];

/** 위치·방향·움직임 (숫자는 소수 둘째 자리까지 보내 크기를 줄인다) */
export interface PlayerState {
  /** x, y, z */
  p: [number, number, number];
  /** 바라보는 방향 (라디안) */
  f: number;
  /** 걷기 세기 0~1 */
  m: number;
  /** 땅에 붙어 있는지 */
  g: boolean;
  /** 포토존 포즈 (없으면 null) */
  pose: PoseName | null;
}

export interface PlayerInfo {
  /** 이번 접속의 id (playerId가 아니라 서버가 정한 짧은 id) */
  id: string;
  nickname: string;
  appearance: SnowmanAppearance;
  state: PlayerState | null;
}

/** 클라이언트 → 서버 */
export type ClientMessage =
  | { t: 'hello'; playerId: string; nickname: string; appearance: SnowmanAppearance }
  | { t: 'state'; s: PlayerState }
  | { t: 'look'; nickname: string; appearance: SnowmanAppearance };

/** 서버 → 클라이언트 */
export type ServerMessage =
  | { t: 'welcome'; id: string; room: number; players: PlayerInfo[] }
  | { t: 'join'; player: PlayerInfo }
  | { t: 'leave'; id: string }
  | { t: 'state'; id: string; s: PlayerState }
  | { t: 'look'; id: string; nickname: string; appearance: SnowmanAppearance }
  | { t: 'error'; message: string };
