import { OWNER_KEY_HEADER } from '../../../shared/wish';
import { PROFILE } from '../constants';
import { ApiError, request } from '../core/http';

/** 주인장 비밀번호 (이 기기에서 한 번 맞히면 저장) */
export function getOwnerKey(): string | null {
  try {
    return localStorage.getItem(PROFILE.ownerKeyKey);
  } catch {
    return null;
  }
}

export function setOwnerKey(key: string | null): void {
  try {
    if (key) localStorage.setItem(PROFILE.ownerKeyKey, key);
    else localStorage.removeItem(PROFILE.ownerKeyKey);
  } catch {
    /* 저장 불가 */
  }
}

export type NicknameCheck =
  | { ok: true; owner: boolean }
  /** RESERVED_NICKNAME(주인장 전용) / WRONG_OWNER_KEY / PROFANITY_NICKNAME 등 */
  | { ok: false; code: string; message: string };

/**
 * 서버에 닉네임을 미리 확인한다 (금칙어·주인장 전용).
 * key를 주면 그 비밀번호로, 아니면 저장된 비밀번호로. 서버에 못 닿으면 일단 통과 (나중에 서버가 다시 거른다).
 */
export async function checkNickname(nickname: string, key?: string): Promise<NicknameCheck> {
  const k = key ?? getOwnerKey();
  try {
    const r = await request<{ ok: true; owner: boolean }>('/api/nickname/check', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(k ? { [OWNER_KEY_HEADER]: k } : {}) },
      body: JSON.stringify({ nickname }),
    });
    return { ok: true, owner: r.owner };
  } catch (e) {
    if (e instanceof ApiError && e.status >= 400 && e.status < 500) return { ok: false, code: e.code, message: e.message };
    return { ok: true, owner: false };
  }
}
