export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

import { hasKey, lang, t, type Vars } from '../i18n';
import { OWNER_KEY_HEADER } from '../../../shared/wish';
import { getOwnerKey } from '../profile/owner';
import { SEASON_CLOSED } from '../../../shared/season';
import { leaveClosedVillage } from '../season';

const NETWORK_MESSAGE = t('net.offline');

/**
 * 서버 오류 문구를 고른 언어로: srv.<msg> → srv.<code> 순으로 찾고, 없으면 서버 문구(한국어).
 * 한국어는 서버 문구가 가장 자세하니 그대로 쓴다
 */
export function serverMessage(code: string, msg: string | undefined, vars: Vars | undefined, fallback: string | undefined): string {
  if (lang !== 'ko') {
    for (const k of [msg && `srv.${msg}`, `srv.${code}`]) {
      if (k && hasKey(k)) return t(k, vars ?? {});
    }
  }
  return fallback ?? NETWORK_MESSAGE;
}

/** JSON API 호출. 실패하면 서버 메시지를 담은 ApiError */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  // 주인장 비밀번호를 맞힌 기기면 필요한 요청(글 쓰기 = GET 아닌 요청, 관리 API)에만 붙인다.
  // 서버가 비밀번호 시도를 IP당 1분 10번으로 제한하므로, 읽기 요청마다 붙이면 주인장도 한도에 걸린다
  const key = getOwnerKey();
  const headers = new Headers(init?.headers);
  const needsKey = (init?.method ?? 'GET').toUpperCase() !== 'GET' || path.startsWith('/api/admin/');
  if (key && needsKey && !headers.has(OWNER_KEY_HEADER)) headers.set(OWNER_KEY_HEADER, key);
  try {
    res = await fetch(path, { ...init, headers });
  } catch {
    throw new ApiError('NETWORK', NETWORK_MESSAGE, 0);
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* 본문 없음 */
  }
  if (!res.ok) {
    const e = (body ?? {}) as { error?: string; message?: string; retryAfter?: number; msg?: string; vars?: Vars };
    const code = e.error ?? 'HTTP_' + res.status;
    if (code === SEASON_CLOSED) leaveClosedVillage();
    throw new ApiError(code, serverMessage(code, e.msg, e.vars, e.message), res.status, e.retryAfter);
  }
  return body as T;
}
