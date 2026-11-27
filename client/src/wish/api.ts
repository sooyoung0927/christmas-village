import type { NewWishRequest, Wish } from '../../../shared/wish';
import { request } from '../core/http';

export { ApiError } from '../core/http';

/** playerId를 주면 내 비공개 소원도 함께 받는다 */
export async function fetchWishes(playerId?: string): Promise<Wish[]> {
  const q = playerId ? `?playerId=${encodeURIComponent(playerId)}` : '';
  const data = await request<{ wishes: Wish[] }>(`/api/wishes${q}`);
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
