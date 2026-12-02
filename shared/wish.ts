// 클라이언트와 서버가 함께 쓰는 소원/닉네임 규칙. 서버 검증이 최종 기준이다.

export const NICKNAME_MIN = 1;
export const NICKNAME_MAX = 10;

/** 마을 주인만 쓸 수 있는 닉네임 (서버가 정규화해서 흉내도 막는다. 비밀번호는 OWNER_KEY secret) */
export const RESERVED_NICKNAMES = ['주인장'];
/** 주인장 비밀번호를 보내는 요청 헤더 (WebSocket은 hello 메시지의 ownerKey) */
export const OWNER_KEY_HEADER = 'x-owner-key';

export const WISH_MIN = 1;
export const WISH_MAX = 60;

/** playerId당 소원 등록 간격 */
export const WISH_RATE_LIMIT_MS = 60_000;

/** 서로 다른 사람이 이만큼 신고하면 소원이 자동으로 숨겨진다 */
export const REPORT_HIDE_THRESHOLD = 3;
/** 한 사람이 REPORT_WINDOW_MS 동안 할 수 있는 신고 수 (장난 신고 방지) */
export const REPORT_RATE_MAX = 5;
export const REPORT_WINDOW_MS = 10 * 60_000;

/** 3D로 그리는 최신 소원 개수 (서버 조회 최대치이기도 함) */
export const WISH_RENDER_LIMIT = 80;
/** 소원 게시판 목록 한 번에 불러오는 개수 (더 보기) */
export const WISH_PAGE_SIZE = 30;
/** 같은 소원을 다시 고치기까지 기다리는 시간 */
export const WISH_EDIT_INTERVAL_MS = 10_000;

export const WISH_COLORS = ['yellow', 'pink', 'sky', 'mint'] as const;
export type WishColor = (typeof WISH_COLORS)[number];

export const WISH_HEIGHTS = ['low', 'mid', 'high'] as const;
export type WishHeight = (typeof WISH_HEIGHTS)[number];

/** 사용자가 직접 고르는 메모 중심 높이(m) 범위. 트리 맨 아래 단 ~ 꼭대기 별 아래 */
export const WISH_Y_MIN = 1.9;
export const WISH_Y_MAX = 10.6;
/** 이 높이 미만이면 low, 다음 값 미만이면 mid, 나머지 high (예전 3단계 값과 호환용) */
export const WISH_HEIGHT_BANDS = [4.2, 7.2] as const;

export function heightBand(y: number): WishHeight {
  return y < WISH_HEIGHT_BANDS[0] ? 'low' : y < WISH_HEIGHT_BANDS[1] ? 'mid' : 'high';
}

/** 서버가 돌려주는 소원 */
export interface Wish {
  id: number;
  nickname: string;
  content: string;
  color: WishColor;
  height: WishHeight;
  /** 트리 중심 기준 각도 (라디안, 0 ~ 2π) */
  angle: number;
  /** 직접 고른 메모 중심 높이. 위치 고르기 이전 소원은 null (height 단으로 배치) */
  y: number | null;
  /** 나만 보기 소원 (쓴 사람에게만 내려온다) */
  isPrivate: boolean;
  /** 내가 쓴 소원 (playerId를 보내 조회했을 때만 true가 될 수 있다) */
  mine: boolean;
  createdAt: number;
  /** 쓴 뒤에 고친 적이 있는지 */
  edited: boolean;
}

/** PATCH /api/wishes/:id — 내 소원 고치기 (자리·닉네임은 그대로) */
export interface EditWishRequest {
  playerId: string;
  content: string;
  color: WishColor;
  isPrivate: boolean;
}

export interface ReportWishResponse {
  /** 이번 신고로 숨겨졌는지 */
  hidden: boolean;
}

export interface NewWishRequest {
  playerId: string;
  nickname: string;
  content: string;
  color: WishColor;
  angle: number;
  /** WISH_Y_MIN ~ WISH_Y_MAX */
  y: number;
  /** true면 다른 사람에게 보이지 않는다 */
  isPrivate: boolean;
}

export type WishErrorCode = 'INVALID_REQUEST' | 'INVALID_NICKNAME' | 'EMOJI_NICKNAME' | 'INVALID_CONTENT' | 'PROFANITY_NICKNAME' | 'RESERVED_NICKNAME' | 'PROFANITY_CONTENT' | 'RATE_LIMITED' | 'NOT_FOUND';

export interface WishErrorResponse {
  error: WishErrorCode;
  message: string;
  /** RATE_LIMITED일 때 다시 시도 가능한 초 */
  retryAfter?: number;
}

/** 제어문자, 제로폭 문자, 방향 제어 문자 등 보이지 않는 문자 */
function isInvisible(cp: number): boolean {
  return cp < 0x20 || cp === 0x7f || (cp >= 0x200b && cp <= 0x200f) || (cp >= 0x2028 && cp <= 0x202e) || (cp >= 0x2060 && cp <= 0x2064) || cp === 0xfeff;
}

/** 저장·표시용 정리: NFC, 보이지 않는 문자 제거, 공백 하나로, 앞뒤 공백 제거 */
export function cleanText(raw: string): string {
  return [...raw.normalize('NFC')]
    .filter((ch) => !isInvisible(ch.codePointAt(0)!))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 글자 수 (서로게이트 쌍/이모지를 1자로) */
/**
 * 이모지가 들어 있는지 (닉네임은 주인장만 이모지를 쓸 수 있다. NPC 눈꽃이는 검사 대상이 아님).
 * 그림 문자, 국기(지역 표시 문자), 키캡(1️⃣), 이모지 모양 선택자, 피부색 조절자를 모두 이모지로 본다
 */
export function hasEmoji(s: string): boolean {
  if (/\p{Extended_Pictographic}/u.test(s)) return true;
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c === 0xfe0f || c === 0x20e3) return true; // 이모지 모양 선택자, 키캡
    if (c >= 0x1f1e6 && c <= 0x1f1ff) return true; // 국기
    if (c >= 0x1f3fb && c <= 0x1f3ff) return true; // 피부색
  }
  return false;
}

export function charLength(s: string): number {
  return [...s].length;
}
