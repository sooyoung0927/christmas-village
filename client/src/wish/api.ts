import type { NewWishRequest, Wish, WishErrorResponse } from '../../../shared/wish';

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

const NETWORK_MESSAGE = '서버에 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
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
    const e = (body ?? {}) as Partial<WishErrorResponse>;
    throw new ApiError(e.error ?? 'HTTP_' + res.status, e.message ?? NETWORK_MESSAGE, res.status, e.retryAfter);
  }
  return body as T;
}

export async function fetchWishes(): Promise<Wish[]> {
  const data = await request<{ wishes: Wish[] }>('/api/wishes');
  return data.wishes;
}

export async function postWish(req: NewWishRequest): Promise<Wish> {
  const data = await request<{ wish: Wish }>('/api/wishes', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(req),
  });
  return data.wish;
}
