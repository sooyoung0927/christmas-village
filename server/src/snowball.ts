import {
  isPlausibleScore,
  SNOWBALL_COUNTDOWN_MS,
  SNOWBALL_DURATION_MS,
  SNOWBALL_RANKING_SIZE,
  type FinishSessionRequest,
  type FinishSessionResponse,
  type MyRank,
  type RankingEntry,
  type Rankings,
} from '../../shared/snowball';
import { errorJson, json, readJson } from './http';
import type { Env } from './index';
import { isOwnerKey, ownerKeyFrom } from './owner';
import { checkNickname, isUuid } from './validate';

const MAX_BODY_BYTES = 1024;
/** 같은 플레이어가 세션을 너무 자주 만들지 못하게 */
export const START_INTERVAL_MS = 3_000;
/** 시작 응답 → 카운트다운 → 게임(SNOWBALL_DURATION_MS). 네트워크/프레임 오차를 감안해 조금 일찍 끝나도 받아준다 */
export const MIN_ELAPSED_MS = SNOWBALL_COUNTDOWN_MS + SNOWBALL_DURATION_MS - 2_000;
/** 탭을 숨기면 게임이 멈추므로 넉넉히. 이보다 오래된 세션은 무효 */
export const SESSION_MAX_AGE_MS = 10 * 60_000;
/** 기록 없이 남은 세션은 하루 뒤 지운다 */
const SESSION_CLEANUP_MS = 24 * 60 * 60_000;
const KST_OFFSET_MS = 9 * 60 * 60_000;

/** 한국 시간 기준 YYYY-MM-DD */
export function kstDay(ms: number): string {
  return new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** 끝내기 요청 본문 검증 (순수 함수, 테스트용으로 export) */
export function parseFinish(body: unknown): FinishSessionRequest | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (!isUuid(b.playerId)) return null;
  const { score, throws, hits } = b;
  if (typeof score !== 'number' || typeof throws !== 'number' || typeof hits !== 'number') return null;
  if (!isPlausibleScore(score, throws, hits)) return null;
  return { playerId: b.playerId.toLowerCase(), score, throws, hits };
}

/** 플레이어별 최고 기록 TOP N (동점이면 먼저 달성한 사람) */
async function topScores(env: Env, playerId: string | null, day: string | null): Promise<RankingEntry[]> {
  const where = day ? 'WHERE day = ?1' : '';
  const { results } = await env.DB.prepare(
    `SELECT player_id, nickname, score FROM (
       SELECT player_id, nickname, score, created_at,
              ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY score DESC, created_at ASC) AS rn
       FROM snowball_scores ${where}
     ) WHERE rn = 1
     ORDER BY score DESC, created_at ASC
     LIMIT ${SNOWBALL_RANKING_SIZE}`,
  )
    .bind(...(day ? [day] : []))
    .all<{ player_id: string; nickname: string; score: number }>();
  return results.map((r) => ({ nickname: r.nickname, score: r.score, mine: r.player_id === playerId }));
}

/** 내 순위: 나보다 최고 기록이 높거나, 같은데 먼저 달성한 사람 수 + 1 (topScores와 같은 순서) */
async function myRank(env: Env, playerId: string, day: string | null): Promise<MyRank | null> {
  const where = day ? 'WHERE day = ?2' : '';
  const row = await env.DB.prepare(
    `WITH best AS (
       SELECT player_id, score, created_at FROM (
         SELECT player_id, score, created_at,
                ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY score DESC, created_at ASC) AS rn
         FROM snowball_scores ${where}
       ) WHERE rn = 1
     ), me AS (SELECT score, created_at FROM best WHERE player_id = ?1)
     SELECT me.score AS score,
            (SELECT COUNT(*) FROM best b WHERE b.score > me.score OR (b.score = me.score AND b.created_at < me.created_at)) + 1 AS rank,
            (SELECT COUNT(*) FROM best) AS total
     FROM me`,
  )
    .bind(playerId, ...(day ? [day] : []))
    .first<{ score: number; rank: number; total: number }>();
  return row ? { rank: row.rank, score: row.score, total: row.total } : null;
}

async function rankings(env: Env, playerId: string | null, now: number): Promise<Rankings> {
  const day = kstDay(now);
  const [daily, allTime, myDaily, myAll] = await Promise.all([
    topScores(env, playerId, day),
    topScores(env, playerId, null),
    playerId ? myRank(env, playerId, day) : null,
    playerId ? myRank(env, playerId, null) : null,
  ]);
  return { daily, allTime, me: { daily: myDaily, allTime: myAll } };
}

/** GET /api/snowball/rankings?playerId=... (playerId는 내 기록 표시용, 선택) */
export async function getRankings(req: Request, env: Env): Promise<Response> {
  const pid = new URL(req.url).searchParams.get('playerId');
  return json({ rankings: await rankings(env, isUuid(pid) ? pid.toLowerCase() : null, Date.now()) });
}

/** POST /api/snowball/sessions — 게임 시작. 세션 id를 발급한다 */
export async function startSession(req: Request, env: Env): Promise<Response> {
  const body = (await readJson(req, MAX_BODY_BYTES)) as Record<string, unknown> | null;
  if (!body || !isUuid(body.playerId)) return errorJson(400, 'INVALID_REQUEST', '플레이어 정보가 올바르지 않아요');
  const nick = checkNickname(body.nickname, isOwnerKey(env.OWNER_KEY, ownerKeyFrom(req)));
  if (!nick.ok) return nick.response;

  const playerId = body.playerId.toLowerCase();
  const now = Date.now();
  const id = crypto.randomUUID();

  // 검사와 저장을 한 쿼리로 (동시 요청도 하나만 성공)
  const inserted = await env.DB.prepare(
    `INSERT INTO snowball_sessions (id, player_id, nickname, created_at)
     SELECT ?1, ?2, ?3, ?4
     WHERE NOT EXISTS (SELECT 1 FROM snowball_sessions WHERE player_id = ?2 AND created_at > ?5)
     RETURNING id`,
  )
    .bind(id, playerId, nick.nickname, now, now - START_INTERVAL_MS)
    .first<{ id: string }>();
  if (!inserted) return errorJson(429, 'RATE_LIMITED', '잠시 뒤에 다시 시작해 주세요', { retryAfter: Math.ceil(START_INTERVAL_MS / 1000), msg: 'snowballRate' });

  await env.DB.prepare('DELETE FROM snowball_sessions WHERE created_at < ?1').bind(now - SESSION_CLEANUP_MS).run();
  return json({ sessionId: id }, 201);
}

/** POST /api/snowball/sessions/:id/finish — 시간·점수 상한 검사 후 세션을 한 번만 사용하고 기록 */
export async function finishSession(req: Request, env: Env, sessionId: string): Promise<Response> {
  if (!isUuid(sessionId)) return errorJson(404, 'SESSION_NOT_FOUND', '게임 정보를 찾을 수 없어요');
  const f = parseFinish(await readJson(req, MAX_BODY_BYTES));
  if (!f) return errorJson(400, 'INVALID_SCORE', '기록이 올바르지 않아요');
  const now = Date.now();
  const id = sessionId.toLowerCase();

  // 조건을 모두 만족할 때만 원자적으로 "사용됨" 표시
  const used = await env.DB.prepare(
    `UPDATE snowball_sessions SET finished_at = ?3
     WHERE id = ?1 AND player_id = ?2 AND finished_at IS NULL AND created_at <= ?4 AND created_at >= ?5
     RETURNING nickname`,
  )
    .bind(id, f.playerId, now, now - MIN_ELAPSED_MS, now - SESSION_MAX_AGE_MS)
    .first<{ nickname: string }>();

  if (!used) {
    const s = await env.DB.prepare('SELECT created_at, finished_at FROM snowball_sessions WHERE id = ?1 AND player_id = ?2')
      .bind(id, f.playerId)
      .first<{ created_at: number; finished_at: number | null }>();
    if (!s) return errorJson(404, 'SESSION_NOT_FOUND', '게임 정보를 찾을 수 없어요');
    if (s.finished_at !== null) return errorJson(409, 'SESSION_USED', '이미 기록된 게임이에요');
    if (now - s.created_at < MIN_ELAPSED_MS) return errorJson(400, 'TOO_EARLY', '기록이 올바르지 않아요');
    return errorJson(410, 'SESSION_EXPIRED', '시간이 너무 지나서 기록되지 않았어요');
  }

  if (f.score > 0) {
    await env.DB.prepare('INSERT INTO snowball_scores (player_id, nickname, score, day, created_at) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(f.playerId, used.nickname, f.score, kstDay(now), now)
      .run();
  }
  const bestRow = await env.DB.prepare('SELECT MAX(score) AS best FROM snowball_scores WHERE player_id = ?1').bind(f.playerId).first<{ best: number | null }>();

  const res: FinishSessionResponse = {
    score: f.score,
    best: Math.max(bestRow?.best ?? 0, f.score),
    rankings: await rankings(env, f.playerId, now),
  };
  return json(res);
}
