import { parseAppearance, type SnowmanAppearance } from '../../../shared/appearance';
import { charLength, cleanText, hasEmoji, NICKNAME_MAX, RESERVED_NICKNAMES, NICKNAME_MIN } from '../../../shared/wish';
import { getOwnerKey } from './owner';
import { t } from '../i18n';
import { PROFILE } from '../constants';

export interface Profile {
  playerId: string;
  nickname: string;
  appearance: SnowmanAppearance;
}

export const DEFAULT_APPEARANCE: SnowmanAppearance = { tiers: PROFILE.defaultAppearance.tiers, accessories: [...PROFILE.defaultAppearance.accessories] };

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

/** 공백 정리 + 보이지 않는 문자 제거 (서버와 같은 규칙). 금칙어는 서버에서 검사 */
export function normalizeNickname(raw: string): string {
  return cleanText(raw);
}

/** 문제가 있으면 안내 문구, 없으면 null. 이모지는 주인장만 (최종 판단은 서버) */
export function validateNickname(raw: string, isOwner = !!getOwnerKey()): string | null {
  const len = charLength(normalizeNickname(raw));
  // '주인장'이 들어간 닉네임은 서버가 비밀번호부터 물어보게 넘긴다
  const looksOwner = RESERVED_NICKNAMES.some((w) => raw.replace(/\s/g, '').includes(w));
  if (!isOwner && !looksOwner && hasEmoji(raw)) return t('nick.emoji');
  if (len < NICKNAME_MIN) return t('nick.empty');
  if (len > NICKNAME_MAX) return t('nick.tooLong', { max: NICKNAME_MAX });
  return null;
}

/** 저장된 프로필. 없거나 깨졌으면 null → 온보딩 필요 */
export function loadProfile(playerId: string): Profile | null {
  const v = readJson(PROFILE.storageKey);
  if (!v || typeof v !== 'object') return null;
  const p = v as Record<string, unknown>;
  // 예전에 저장한 장식 하나({ accessory })도 여러 장식 형식으로 바꿔 읽는다
  const appearance = parseAppearance(p.appearance);
  if (typeof p.nickname !== 'string' || validateNickname(p.nickname) || !appearance) return null;
  return { playerId, nickname: normalizeNickname(p.nickname), appearance };
}

/** 기기 옮기기: 다른 기기의 캐릭터(playerId)로 바꿔 저장한다. 다시 불러오면 그 캐릭터로 시작 */
export function adoptPlayer(playerId: string, nickname: string, appearance: SnowmanAppearance): void {
  localStorage.setItem(PROFILE.playerIdKey, playerId);
  saveProfile({ playerId, nickname, appearance });
}

export function saveProfile(p: Profile): void {
  try {
    localStorage.setItem(PROFILE.storageKey, JSON.stringify({ nickname: p.nickname, appearance: p.appearance }));
  } catch {
    /* 저장 불가 환경: 이번 세션만 유지 */
  }
}
