import { charLength, cleanText } from '../../shared/wish';
import { LETTER_MAX, LETTER_MAX_COUNT, LETTER_MIN, LETTER_RATE_LIMIT_MS, nextChristmasKst, type Letter } from '../../shared/letter';
import { errorJson, json, readJson } from './http';
import type { Env } from './index';
import { isUuid } from './validate';

const MAX_BODY_BYTES = 4096;

interface LetterRow {
  id: number;
  content: string;
  created_at: number;
  open_at: number;
}

/** 열리기 전이면 내용을 빼고 돌려준다 */
function toLetter(r: LetterRow, now: number): Letter {
  return { id: r.id, createdAt: r.created_at, openAt: r.open_at, content: now >= r.open_at ? r.content : null };
}

/** GET /api/letters?playerId=... — 내 편지함 (최신순) */
export async function listLetters(req: Request, env: Env): Promise<Response> {
  const pid = new URL(req.url).searchParams.get('playerId');
  if (!isUuid(pid)) return errorJson(400, 'INVALID_REQUEST', '플레이어 정보가 올바르지 않아요');
  const now = Date.now();
  const { results } = await env.DB.prepare('SELECT id, content, created_at, open_at FROM letters WHERE player_id = ?1 ORDER BY id DESC LIMIT ?2')
    .bind(pid.toLowerCase(), LETTER_MAX_COUNT)
    .all<LetterRow>();
  return json({ letters: results.map((r) => toLetter(r, now)) });
}

/** POST /api/letters — 편지 보내기. 30초에 하나, 최대 30통 */
export async function createLetter(req: Request, env: Env): Promise<Response> {
  const b = (await readJson(req, MAX_BODY_BYTES)) as Record<string, unknown> | null;
  if (!b || !isUuid(b.playerId)) return errorJson(400, 'INVALID_REQUEST', '플레이어 정보가 올바르지 않아요');
  const content = typeof b.content === 'string' ? cleanText(b.content) : '';
  const len = charLength(content);
  if (len < LETTER_MIN || len > LETTER_MAX) return errorJson(400, 'INVALID_CONTENT', `편지는 ${LETTER_MIN}~${LETTER_MAX}자로 써 주세요`, { msg: 'letterLength', vars: { min: LETTER_MIN, max: LETTER_MAX } });

  const playerId = b.playerId.toLowerCase();
  const now = Date.now();
  // 간격·개수 검사와 저장을 한 쿼리로
  const row = await env.DB.prepare(
    `INSERT INTO letters (player_id, content, created_at, open_at)
     SELECT ?1, ?2, ?3, ?4
     WHERE NOT EXISTS (SELECT 1 FROM letters WHERE player_id = ?1 AND created_at > ?5)
       AND (SELECT COUNT(*) FROM letters WHERE player_id = ?1) < ?6
     RETURNING id, content, created_at, open_at`,
  )
    .bind(playerId, content, now, nextChristmasKst(now), now - LETTER_RATE_LIMIT_MS, LETTER_MAX_COUNT)
    .first<LetterRow>();
  if (!row) {
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM letters WHERE player_id = ?1').bind(playerId).first<{ n: number }>();
    if ((count?.n ?? 0) >= LETTER_MAX_COUNT) return errorJson(409, 'TOO_MANY', `편지함이 가득 찼어요 (최대 ${LETTER_MAX_COUNT}통)`, { msg: 'letterFull', vars: { max: LETTER_MAX_COUNT } });
    return errorJson(429, 'RATE_LIMITED', '편지는 30초에 한 통씩 보낼 수 있어요', { msg: 'letterRate' });
  }
  return json({ letter: toLetter(row, now) }, 201);
}
