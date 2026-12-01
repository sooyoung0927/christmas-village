// 클라이언트와 서버가 함께 쓰는 눈덩이 게임 규칙. 서버 검증이 최종 기준이다.

/** 게임 시간 (카운트다운 제외) */
export const SNOWBALL_DURATION_MS = 40_000;
/** 시작 전 3-2-1 */
export const SNOWBALL_COUNTDOWN_MS = 3_000;
/** 한 번 던진 뒤 다음 눈덩이까지 최소 간격 */
export const SNOWBALL_THROW_COOLDOWN_MS = 350;
/** 과녁 링별 점수 (가운데 → 바깥) */
export const SNOWBALL_RING_SCORES = [3, 2, 1] as const;
export const SNOWBALL_MAX_POINTS_PER_HIT = SNOWBALL_RING_SCORES[0];
export const SNOWBALL_MIN_POINTS_PER_HIT = SNOWBALL_RING_SCORES[SNOWBALL_RING_SCORES.length - 1];
/** 한 판에 던질 수 있는 최대 개수 */
export const SNOWBALL_MAX_THROWS = Math.ceil(SNOWBALL_DURATION_MS / SNOWBALL_THROW_COOLDOWN_MS) + 1;
/** 랭킹에 보여줄 인원 */
export const SNOWBALL_RANKING_SIZE = 3;

export interface StartSessionRequest {
  playerId: string;
  nickname: string;
}

export interface StartSessionResponse {
  sessionId: string;
}

export interface FinishSessionRequest {
  playerId: string;
  score: number;
  throws: number;
  hits: number;
}

export interface RankingEntry {
  nickname: string;
  score: number;
  /** 요청한 플레이어 본인 기록인지 */
  mine: boolean;
}

/** 내 순위 (플레이어별 최고 기록끼리 비교) */
export interface MyRank {
  rank: number;
  score: number;
  /** 기록이 있는 사람 수 */
  total: number;
}

export interface Rankings {
  daily: RankingEntry[];
  allTime: RankingEntry[];
  /** 요청한 플레이어 순위 (기록이 없으면 null) */
  me: { daily: MyRank | null; allTime: MyRank | null };
}

export interface FinishSessionResponse {
  score: number;
  /** 본인 최고 기록 (이번 판 포함) */
  best: number;
  rankings: Rankings;
}

export type SnowballErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_NICKNAME'
  | 'PROFANITY_NICKNAME'
  | 'RESERVED_NICKNAME'
  | 'RATE_LIMITED'
  | 'SESSION_NOT_FOUND'
  | 'SESSION_USED'
  | 'SESSION_EXPIRED'
  | 'TOO_EARLY'
  | 'INVALID_SCORE';

/** 점수 신고가 규칙상 가능한 값인지 (세션 시간 검사는 서버에서 따로) */
export function isPlausibleScore(score: number, throws: number, hits: number): boolean {
  const ints = [score, throws, hits].every((n) => Number.isInteger(n) && n >= 0);
  if (!ints) return false;
  if (throws > SNOWBALL_MAX_THROWS || hits > throws) return false;
  return score >= hits * SNOWBALL_MIN_POINTS_PER_HIT && score <= hits * SNOWBALL_MAX_POINTS_PER_HIT;
}
