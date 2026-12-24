// 멀티플레이 광장(방) 프로토콜. WebSocket으로 JSON 메시지를 주고받는다.
import type { DeviceKind, MetricsReport } from './metrics';
import type { WireAppearance } from './appearance';

/** 한 광장 최대 인원 */
export const PLAZA_CAPACITY = 30;
/** 자동 배정 때 차례로 시도하는 광장 수 */
export const PLAZA_COUNT = 20;
/** 꽉 찬 광장이 접속을 닫을 때 쓰는 코드 */
export const CLOSE_FULL = 4001;
export const CLOSE_BAD_HELLO = 4002;
/** 같은 광장에 같은 닉네임이 이미 있다 */
export const CLOSE_NICK_TAKEN = 4003;
/** 같은 사람(playerId)이 다시 접속해서 예전 접속을 닫는다 */
export const CLOSE_REPLACED = 4004;
/** 메시지를 너무 빨리 보내서 서버가 끊었다 (클라이언트는 평소처럼 잠시 뒤 다시 접속) */
export const CLOSE_FLOOD = 4005;
/** 시즌이 끝나 마을 문을 닫았다 (shared/season.ts) */
export const CLOSE_SEASON = 4006;

/** 닉네임이 겹치는지 비교할 때 쓰는 값 (띄어쓰기·대소문자 무시) */
export function nicknameKey(nickname: string): string {
  return nickname.replace(/\s+/g, '').toLowerCase();
}
/** 상태 보내는 간격 (ms) */
export const STATE_INTERVAL_MS = 110;
/**
 * 서버가 상태를 모았다가 한 번에 보내는 간격 (ms). 한 사람이 움직일 때마다 모두에게 따로 보내면
 * 인원² 만큼 보내야 해서, 이 간격마다 바뀐 사람들의 상태를 묶어 한 메시지로 모두에게 보낸다
 */
export const STATE_BATCH_MS = 100;
/** 상태가 그대로여도 이 간격마다 한 번은 보낸다 (살아 있다는 신호) */
export const HEARTBEAT_MS = 2000;
/** 이 시간 동안 아무 메시지도 없으면 서버가 끊고 나갔다고 알린다 (갑자기 꺼진 브라우저 등) */
export const STALE_MS = 30_000;

/** 포토존 포즈 + 자판기 음료 마시기(drink) / 마신 뒤 볼 발그레·미소(warm) */
export type PoseName = 'wave' | 'cheer' | 'heart' | 'jump' | 'drink' | 'warm';
export const POSE_NAMES: readonly PoseName[] = ['wave', 'cheer', 'heart', 'jump', 'drink', 'warm'];

/** 사진관에 함께 설 수 있는 인원 (찍는 사람 포함) */
export const STUDIO_MAX = 4;
/** 한 번에 이 시간까지만 쓸 수 있다 (자리를 오래 차지해서 다른 사람이 못 쓰는 일이 없게) */
export const STUDIO_MAX_MS = 5 * 60_000;
/** 초대에 이 시간 안에 답이 없으면 없던 일로 */
export const STUDIO_INVITE_MS = 30_000;
/** 배경 눈 글씨 최대 글자 수 (같이 찍는 사람 화면에도 보이므로 서버가 금칙어 검사) */
export const STUDIO_TEXT_MAX = 12;
/** 손 흔들기 최소 간격 */
export const WAVE_INTERVAL_MS = 1500;

/** 사진관 사용 상태 (광장 모두에게 알린다) */
export interface StudioState {
  /** 사진 기기를 누른 사람 (찰칵 담당). 없으면 비어 있음 */
  host: string | null;
  /** 같이 서 있는 사람들. 맨 앞이 host, 그 뒤는 들어온 순서 (자리 번호 = 순서) */
  members: string[];
  /** host가 초대해서 대답을 기다리는 사람들 */
  invited: string[];
  /** 배경 눈 글씨 (금칙어 검사를 통과한 것) */
  text: string;
}

export const EMPTY_STUDIO: StudioState = { host: null, members: [], invited: [], text: '' };

/** 사진관 요청 종류 */
export type StudioAction =
  | { a: 'enter' }
  /** host가 광장 사람들을 같이 찍자고 초대 */
  | { a: 'invite'; ids: string[] }
  /** 초대받은 사람의 대답 */
  | { a: 'reply'; ok: boolean }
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
  /** 대관람차: 예약했거나 타고 있는 곤돌라 (없으면 생략) */
  ride?: RideState;
  /** 회전목마: 올라타는 중(on=false)이거나 타고 있는(on=true) 자리 (없으면 생략) */
  merry?: MerryState;
}

/** 회전목마 자리 s (말·썰매 자리 번호) */
export interface MerryState {
  s: number;
  on: boolean;
}

/** 회전목마 자리 번호 상한 (서버 검증용) */
export const MERRY_MAX_SEATS = 16;

/** 대관람차 곤돌라 예약(on=false: 승강장에서 기다리는 중) / 탑승(on=true) */
export interface RideState {
  g: number;
  on: boolean;
}

/** 곤돌라 번호 상한 (서버 검증용) */
export const RIDE_MAX_GONDOLAS = 16;

export interface PlayerInfo {
  /** 이번 접속의 id (playerId가 아니라 서버가 정한 짧은 id) */
  id: string;
  nickname: string;
  appearance: WireAppearance;
  state: PlayerState | null;
}

/** 클라이언트 → 서버 */
export type ClientMessage =
  /** dev: 기기 종류(운영 지표용) — 'm' 폰, 'd' 컴퓨터, 'bot' 부하 테스트 봇 */
  | { t: 'hello'; playerId: string; nickname: string; appearance: WireAppearance; ownerKey?: string; dev?: DeviceKind }
  /** 왕복 지연 재기: 서버가 c를 그대로 pong으로 돌려준다 */
  | { t: 'ping'; c: number }
  /** 최근 구간 측정값 (운영 지표) */
  | { t: 'metrics'; r: MetricsReport }
  | { t: 'state'; s: PlayerState }
  | { t: 'look'; nickname: string; appearance: WireAppearance }
  | ({ t: 'studio' } & StudioAction)
  | { t: 'wave'; to: string };

/** 서버 → 클라이언트 */
export type ServerMessage =
  | { t: 'welcome'; id: string; room: number; players: PlayerInfo[]; studio: StudioState }
  | { t: 'join'; player: PlayerInfo }
  | { t: 'leave'; id: string }
  /** 묶음 상태 (STATE_BATCH_MS마다, 그 사이 바뀐 사람만. 내 것도 들어 있으니 받는 쪽에서 건너뛴다) */
  | { t: 'states'; list: { id: string; s: PlayerState }[] }
  | { t: 'look'; id: string; nickname: string; appearance: WireAppearance }
  /** key: 클라이언트 번역용 문구 id (srv.<key>), vars: 문구에 넣을 값. message는 한국어 (예전 클라이언트용) */
  | { t: 'error'; message: string; key?: string; vars?: Record<string, string | number> }
  /** 사진관 상태가 바뀌었을 때 (모두에게) */
  | { t: 'studio'; s: StudioState }
  /** 초대받은 사람에게: 이 사람이 사진관에서 같이 찍자고 한다 */
  | { t: 'studioInvite'; from: string; nickname: string }
  /** 찍는 사람에게: 초대한 사람이 대답했다 (ok=false면 거절·시간 초과·나감) */
  | { t: 'studioReply'; id: string; nickname: string; ok: boolean }
  /** 초대에 응한 사람에게: 자리에 들어갔는지 (그새 끝났거나 꽉 찼으면 false) */
  | { t: 'studioJoined'; ok: boolean }
  /** 같이 선 사람 모두에게: 지금 3·2·1 시작 */
  | { t: 'studioShoot' }
  /** 누군가 나에게 손을 흔들었다 */
  | { t: 'wave'; from: string; nickname: string }
  /** ping에 대한 대답 */
  | { t: 'pong'; c: number };
