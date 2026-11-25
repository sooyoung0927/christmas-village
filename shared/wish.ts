// 클라이언트와 서버가 함께 쓰는 소원/닉네임 규칙. 서버 검증이 최종 기준이다.

export const NICKNAME_MIN = 1;
export const NICKNAME_MAX = 10;

export const WISH_MIN = 1;
export const WISH_MAX = 60;

/** playerId당 소원 등록 간격 */
export const WISH_RATE_LIMIT_MS = 60_000;

/** 3D로 그리는 최신 소원 개수 (서버 조회 최대치이기도 함) */
export const WISH_RENDER_LIMIT = 80;

export const WISH_COLORS = ['yellow', 'pink', 'sky', 'mint'] as const;
export type WishColor = (typeof WISH_COLORS)[number];

export const WISH_HEIGHTS = ['low', 'mid', 'high'] as const;
export type WishHeight = (typeof WISH_HEIGHTS)[number];

/** 서버가 돌려주는 소원 */
export interface Wish {
  id: number;
  nickname: string;
  content: string;
  color: WishColor;
  height: WishHeight;
  /** 트리 중심 기준 각도 (라디안, 0 ~ 2π) */
  angle: number;
  createdAt: number;
}

export interface NewWishRequest {
  playerId: string;
  nickname: string;
  content: string;
  color: WishColor;
  height: WishHeight;
  angle: number;
}

export type WishErrorCode = 'INVALID_REQUEST' | 'INVALID_NICKNAME' | 'INVALID_CONTENT' | 'PROFANITY_NICKNAME' | 'PROFANITY_CONTENT' | 'RATE_LIMITED';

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
export function charLength(s: string): number {
  return [...s].length;
}
