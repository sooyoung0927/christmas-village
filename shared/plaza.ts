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

/** 인생사진관에 함께 설 수 있는 인원 (찍는 사람 포함) */
export const STUDIO_MAX = 4;
/** 줄 선 사람이 있으면 한 사람(무리)이 이 시간까지만 쓸 수 있다 */
export const STUDIO_MAX_MS = 3 * 60_000;
/** 배경 눈 글씨 최대 글자 수 (같이 찍는 사람 화면에도 보이므로 서버가 금칙어 검사) */
export const STUDIO_TEXT_MAX = 12;
/** 손 흔들기 최소 간격 */
export const WAVE_INTERVAL_MS = 1500;

/** 인생사진관 사용 상태 (광장 모두에게 알린다) */
export interface StudioState {
  /** 사진 기기를 누른 사람 (찰칵 담당). 없으면 비어 있음 */
  host: string | null;
  /** 같이 서 있는 사람들. 맨 앞이 host, 그 뒤는 들어온 순서 (자리 번호 = 순서) */
  members: string[];
  /** 줄 선 사람들 (먼저 선 순서) */
  queue: string[];
  /** 배경 눈 글씨 (금칙어 검사를 통과한 것) */
  text: string;
}

export const EMPTY_STUDIO: StudioState = { host: null, members: [], queue: [], text: '' };

/** 사진관 요청 종류 */
export type StudioAction =
  | { a: 'enter' }
  | { a: 'ask' }
  | { a: 'answer'; id: string; ok: boolean }
  | { a: 'queue' }
  | { a: 'leave' }
  | { a: 'text'; text: string }
  | { a: 'shoot' };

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
  | { t: 'hello'; playerId: string; nickname: string; appearance: SnowmanAppearance; ownerKey?: string }
  | { t: 'state'; s: PlayerState }
  | { t: 'look'; nickname: string; appearance: SnowmanAppearance }
  | ({ t: 'studio' } & StudioAction)
  | { t: 'wave'; to: string };

/** 서버 → 클라이언트 */
export type ServerMessage =
  | { t: 'welcome'; id: string; room: number; players: PlayerInfo[]; studio: StudioState }
  | { t: 'join'; player: PlayerInfo }
  | { t: 'leave'; id: string }
  | { t: 'state'; id: string; s: PlayerState }
  | { t: 'look'; id: string; nickname: string; appearance: SnowmanAppearance }
  | { t: 'error'; message: string }
  /** 사진관 상태가 바뀌었을 때 (모두에게) */
  | { t: 'studio'; s: StudioState }
  /** 찍는 사람에게: 이 사람이 같이 찍고 싶어 한다 */
  | { t: 'studioAsk'; id: string; nickname: string }
  /** 같이 찍자고 한 사람에게: 받아 줬는지 */
  | { t: 'studioAnswer'; ok: boolean }
  /** 같이 선 사람 모두에게: 지금 3·2·1 시작 */
  | { t: 'studioShoot' }
  /** 누군가 나에게 손을 흔들었다 */
  | { t: 'wave'; from: string; nickname: string };
