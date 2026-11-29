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

/**
 * 주인장 비밀번호를 대입해 맞히지 못하게, 비밀번호를 보낸 시도는 IP마다 1분에 몇 번까지만 확인한다
 * (wrangler.jsonc ratelimits OWNER_LIMITER). 넘으면 비밀번호를 아예 확인하지 않고 일반 사람으로 대한다.
 * 맞는 비밀번호라도 횟수에 들어간다 — 그래야 한도를 넘긴 뒤에 맞힌 것도 통하지 않는다.
 * 주인장 기기는 비밀번호가 필요한 요청(글 쓰기·관리)에만 붙여 보내서 평소엔 한도에 닿지 않는다.
 * 바인딩이 없으면(테스트) 제한 없이 통과
 */
export async function ownerAttemptAllowed(limiter: RateLimit | undefined, ip: string): Promise<boolean> {
  if (!limiter) return true;
  try {
    return (await limiter.limit({ key: `owner:${ip}` })).success;
  } catch {
    return true; // 제한 서비스 장애로 주인장이 못 쓰게 되지는 않게
  }
}

/** 요청한 사람 IP (Cloudflare가 붙여 준다. 로컬 개발에서는 없을 수 있다) */
export function clientIp(req: Request): string {
  return req.headers.get('CF-Connecting-IP') ?? 'local';
}

/** HTTP 요청 헤더의 주인장 비밀번호 */
export function ownerKeyFrom(req: Request): string | null {
  return req.headers.get(OWNER_KEY_HEADER);
}
