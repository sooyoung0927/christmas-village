import { WISH_PAGE_SIZE, type EditWishRequest, type NewWishRequest, type ReportWishResponse, type Wish } from '../../../shared/wish';
import { request } from '../core/http';

export { ApiError } from '../core/http';

/** playerId를 주면 내 비공개 소원도 함께 받는다 */
export async function fetchWishes(playerId?: string): Promise<Wish[]> {
  const q = playerId ? `?playerId=${encodeURIComponent(playerId)}` : '';
  const data = await request<{ wishes: Wish[] }>(`/api/wishes${q}`);
  return data.wishes;
}

/** 소원 게시판 한 쪽: before보다 오래된 것 WISH_PAGE_SIZE개. mine이면 내 소원만 (비공개 포함) */
export async function fetchWishPage(playerId: string | undefined, opts: { before?: number; mine?: boolean } = {}): Promise<Wish[]> {
  const q = new URLSearchParams({ limit: String(WISH_PAGE_SIZE) });
  if (playerId) q.set('playerId', playerId);
  if (opts.before) q.set('before', String(opts.before));
  if (opts.mine) q.set('mine', '1');
  const data = await request<{ wishes: Wish[] }>(`/api/wishes?${q}`);
  return data.wishes;
}

/** 내 소원 고치기 (내용·색·공개 여부) */
export async function patchWish(id: number, req: EditWishRequest): Promise<Wish> {
  const data = await request<{ wish: Wish }>(`/api/wishes/${id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(req),
  });
  return data.wish;
}

export async function postWish(req: NewWishRequest): Promise<Wish> {
  const data = await request<{ wish: Wish }>('/api/wishes', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(req),
  });
  return data.wish;
}

/** 다른 사람의 공개 소원 신고. hidden=true면 이번 신고로 숨겨졌다 */
export async function reportWish(id: number, playerId: string): Promise<ReportWishResponse> {
  return request<ReportWishResponse>(`/api/wishes/${id}/report`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ playerId }),
  });
}
