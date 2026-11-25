import { ACCESSORIES, type Accessory } from '../character/accessories';
import { BODY_TIERS, type BodyTiers, type SnowmanAppearance } from '../character/snowman';
import { PROFILE } from '../constants';

export interface Profile {
  playerId: string;
  nickname: string;
  appearance: SnowmanAppearance;
}

export const DEFAULT_APPEARANCE: SnowmanAppearance = { ...PROFILE.defaultAppearance };

function uuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // randomUUID가 없는 환경(비보안 컨텍스트) 대비
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** 로그인 없이 이 브라우저를 식별하는 ID. 프로필과 별도로 저장해 한 번 만들면 유지된다. */
export function getOrCreatePlayerId(): string {
  try {
    let id = localStorage.getItem(PROFILE.playerIdKey);
    if (!id) {
      id = uuid();
      localStorage.setItem(PROFILE.playerIdKey, id);
    }
    return id;
  } catch {
    return uuid();
  }
}

/** 제어문자, 제로폭 문자, 방향 제어 문자 등 보이지 않는 문자 */
function isInvisible(cp: number): boolean {
  return cp < 0x20 || cp === 0x7f || (cp >= 0x200b && cp <= 0x200f) || (cp >= 0x2028 && cp <= 0x202e) || cp === 0xfeff;
}

/** 공백 정리 + 보이지 않는 문자 제거. (금칙어 필터는 서버 단계에서 적용) */
export function normalizeNickname(raw: string): string {
  return [...raw.normalize('NFC')]
    .filter((ch) => !isInvisible(ch.codePointAt(0)!))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 문제가 있으면 안내 문구, 없으면 null */
export function validateNickname(raw: string): string | null {
  const n = normalizeNickname(raw);
  const len = [...n].length;
  if (len < PROFILE.nicknameMin) return '닉네임을 입력해 주세요';
  if (len > PROFILE.nicknameMax) return `닉네임은 ${PROFILE.nicknameMax}자까지 쓸 수 있어요`;
  return null;
}

function isAppearance(v: unknown): v is SnowmanAppearance {
  if (!v || typeof v !== 'object') return false;
  const a = v as Record<string, unknown>;
  return BODY_TIERS.includes(a.tiers as BodyTiers) && ACCESSORIES.includes(a.accessory as Accessory);
}

/** 저장된 프로필. 없거나 깨졌으면 null → 온보딩 필요 */
export function loadProfile(playerId: string): Profile | null {
  const v = readJson(PROFILE.storageKey);
  if (!v || typeof v !== 'object') return null;
  const p = v as Record<string, unknown>;
  if (typeof p.nickname !== 'string' || validateNickname(p.nickname) || !isAppearance(p.appearance)) return null;
  return { playerId, nickname: normalizeNickname(p.nickname), appearance: { tiers: p.appearance.tiers, accessory: p.appearance.accessory } };
}

export function saveProfile(p: Profile): void {
  try {
    localStorage.setItem(PROFILE.storageKey, JSON.stringify({ nickname: p.nickname, appearance: p.appearance }));
  } catch {
    /* 저장 불가 환경: 이번 세션만 유지 */
  }
}
