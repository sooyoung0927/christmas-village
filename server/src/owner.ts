import { OWNER_KEY_HEADER, RESERVED_NICKNAMES } from '../../shared/wish';
import { normalizeVariants } from './filter/normalize';
import { safeEqual } from './http';

// 마을 주인만 쓸 수 있는 닉네임 ('주인장').
// 금칙어와 같은 정규화를 거쳐 "주 인 장", "주1인장", "쭈인장", "가짜주인장" 같은 흉내도 막는다.

const RESERVED = [...new Set(RESERVED_NICKNAMES.map((w) => normalizeVariants(w).ko).filter(Boolean))];

export function isReservedNickname(nickname: string): boolean {
  const ko = normalizeVariants(nickname).ko;
  return RESERVED.some((w) => ko.includes(w));
}

/** 주인장 비밀번호가 맞는지 (서버에 OWNER_KEY가 없으면 아무도 못 쓴다) */
export function isOwnerKey(ownerKey: string | undefined, key: unknown): boolean {
  if (!ownerKey || typeof key !== 'string' || !key) return false;
  return safeEqual(key, ownerKey);
}

/** HTTP 요청 헤더의 주인장 비밀번호 */
export function ownerKeyFrom(req: Request): string | null {
  return req.headers.get(OWNER_KEY_HEADER);
}
