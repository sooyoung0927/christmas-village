import type { NewWishRequest, Wish } from '../../../shared/wish';
import { request } from '../core/http';

export { ApiError } from '../core/http';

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
