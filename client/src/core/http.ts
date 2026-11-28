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

import { OWNER_KEY_HEADER } from '../../../shared/wish';
import { getOwnerKey } from '../profile/owner';

const NETWORK_MESSAGE = '서버에 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요';

/** JSON API 호출. 실패하면 서버 메시지를 담은 ApiError */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  // 주인장 비밀번호를 맞힌 기기면 모든 요청에 붙인다 (서버가 '주인장' 닉네임 허용에 쓴다)
  const key = getOwnerKey();
  const headers = new Headers(init?.headers);
  if (key && !headers.has(OWNER_KEY_HEADER)) headers.set(OWNER_KEY_HEADER, key);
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
    const e = (body ?? {}) as { error?: string; message?: string; retryAfter?: number };
    throw new ApiError(e.error ?? 'HTTP_' + res.status, e.message ?? NETWORK_MESSAGE, res.status, e.retryAfter);
  }
  return body as T;
}
