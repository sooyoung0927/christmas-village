// 미래의 나에게 쓰는 편지. 크리스마스(한국 시간 12/25 0시)에 열린다.

export const LETTER_MIN = 1;
export const LETTER_MAX = 300;
/** 한 사람이 보관할 수 있는 편지 수 */
export const LETTER_MAX_COUNT = 30;
/** 편지 쓰기 간격 */
export const LETTER_RATE_LIMIT_MS = 30_000;

const KST_OFFSET_MS = 9 * 60 * 60_000;

/** now 기준으로 다가오는(또는 오늘인) 크리스마스 0시 (한국 시간) */
export function nextChristmasKst(now: number): number {
  const kst = new Date(now + KST_OFFSET_MS);
  let year = kst.getUTCFullYear();
  // 12/26 이후에 쓰면 내년 크리스마스
  if (kst.getUTCMonth() === 11 && kst.getUTCDate() > 25) year += 1;
  return Date.UTC(year, 11, 25) - KST_OFFSET_MS;
}

export interface Letter {
  id: number;
  createdAt: number;
  openAt: number;
  /** 열리기 전에는 null (서버가 내용을 보내지 않는다) */
  content: string | null;
}

export interface NewLetterRequest {
  playerId: string;
  content: string;
}
