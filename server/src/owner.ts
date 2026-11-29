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

/** 틀린 비밀번호 잠금: IP 하나가 15분에 5번 틀리면 15분 동안 맞아도 받지 않는다 */
export const OWNER_FAIL_WINDOW_MS = 15 * 60_000;
export const OWNER_FAIL_MAX_PER_IP = 5;
/** IP를 바꿔 가며 시도하는 것까지 막게, 모든 IP를 합쳐 1시간에 30번 틀리면 1시간 동안 누구의 비밀번호도 받지 않는다 */
export const OWNER_FAIL_GLOBAL_WINDOW_MS = 60 * 60_000;
export const OWNER_FAIL_MAX_GLOBAL = 30;
/** 틀린 기록 보관 기간 (매일 정리 크론) */
export const OWNER_FAIL_RETENTION_MS = 24 * 60 * 60_000;

export type OwnerGate = 'ok' | 'wrong' | 'locked';

async function ipHash(ip: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`cv-owner:${ip}`));
  return [...new Uint8Array(d).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * 주인장 비밀번호 확인의 유일한 입구 (HTTP 헤더·광장 hello 모두).
 * 1) IP당 1분 10번 (OWNER_LIMITER) 2) 잠금 중이면 맞는 비밀번호라도 'locked' 3) 틀리면 기록을 남긴다.
 * 저장소 장애로 확인을 못 하면 잠금 없이 비밀번호만 비교한다
 */
export async function ownerGate(
  env: { DB: D1Database; OWNER_KEY?: string; OWNER_LIMITER?: RateLimit },
  ip: string,
  key: string,
): Promise<OwnerGate> {
  if (!(await ownerAttemptAllowed(env.OWNER_LIMITER, ip))) return 'locked';
  const hash = await ipHash(ip);
  const now = Date.now();
  try {
    const row = await env.DB.prepare(
      'SELECT (SELECT COUNT(*) FROM owner_failures WHERE ip_hash = ?1 AND ts > ?2) AS mine, (SELECT COUNT(*) FROM owner_failures WHERE ts > ?3) AS total',
    )
      .bind(hash, now - OWNER_FAIL_WINDOW_MS, now - OWNER_FAIL_GLOBAL_WINDOW_MS)
      .first<{ mine: number; total: number }>();
    if (row && (row.mine >= OWNER_FAIL_MAX_PER_IP || row.total >= OWNER_FAIL_MAX_GLOBAL)) return 'locked';
  } catch (err) {
    console.error('owner gate', err);
  }
  if (isOwnerKey(env.OWNER_KEY, key)) return 'ok';
  try {
    await env.DB.prepare('INSERT INTO owner_failures (ip_hash, ts) VALUES (?1, ?2)').bind(hash, now).run();
  } catch (err) {
    console.error('owner gate', err);
  }
  return 'wrong';
}

/** 요청한 사람 IP (Cloudflare가 붙여 준다. 로컬 개발에서는 없을 수 있다) */
export function clientIp(req: Request): string {
  return req.headers.get('CF-Connecting-IP') ?? 'local';
}

/** HTTP 요청 헤더의 주인장 비밀번호 */
export function ownerKeyFrom(req: Request): string | null {
  return req.headers.get(OWNER_KEY_HEADER);
}
