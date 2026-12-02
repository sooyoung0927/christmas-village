import {
  charLength,
  cleanText,
  heightBand,
  REPORT_HIDE_THRESHOLD,
  REPORT_RATE_MAX,
  REPORT_WINDOW_MS,
  WISH_COLORS,
  WISH_EDIT_INTERVAL_MS,
  WISH_MAX,
  WISH_MIN,
  WISH_RATE_LIMIT_MS,
  WISH_RENDER_LIMIT,
  WISH_Y_MAX,
  WISH_Y_MIN,
  type EditWishRequest,
  type NewWishRequest,
  type ReportWishResponse,
  type Wish,
  type WishColor,
  type WishHeight,
} from '../../shared/wish';
import { recordEvent } from './metrics';
import { hasProfanity } from './filter/profanity';
import { errorJson, json, readJson, safeEqual } from './http';
import type { Env } from './index';
import { isOwnerKey, ownerKeyFrom } from './owner';
import { checkNickname, isUuid } from './validate';

const MAX_BODY_BYTES = 2048;
const TWO_PI = Math.PI * 2;

interface WishRow {
  id: number;
  nickname: string;
  content: string;
  color: WishColor;
  height: WishHeight;
  angle: number;
  y: number | null;
  is_private: number;
  /** 조회한 사람이 쓴 소원이면 1 */
  mine: number;
  created_at: number;
  updated_at: number | null;
}

const WISH_COLUMNS = 'id, nickname, content, color, height, angle, y, is_private, created_at, updated_at';

function toWish(r: WishRow): Wish {
  return {
    id: r.id,
    nickname: r.nickname,
    content: r.content,
    color: r.color,
    height: r.height,
    angle: r.angle,
    y: r.y,
    isPrivate: r.is_private === 1,
    mine: r.mine === 1,
    createdAt: r.created_at,
    edited: r.updated_at !== null,
  };
}

/**
 * GET /api/wishes?limit=N&playerId=...&before=ID&mine=1 — 숨기지 않은 최신 소원.
 * 비공개 소원은 쓴 사람(playerId가 같을 때)에게만 내려준다.
 * 소원 게시판: before(이 id보다 오래된 것, 더 보기), mine=1(내 소원만)
 */
export async function listWishes(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const pid = url.searchParams.get('playerId');
  const viewer = isUuid(pid) ? pid.toLowerCase() : '';
  const requested = Number(url.searchParams.get('limit') ?? WISH_RENDER_LIMIT);
  const limit = Number.isFinite(requested) ? Math.min(Math.max(Math.floor(requested), 1), WISH_RENDER_LIMIT) : WISH_RENDER_LIMIT;
  const beforeRaw = Number(url.searchParams.get('before') ?? 0);
  const before = Number.isSafeInteger(beforeRaw) && beforeRaw > 0 ? beforeRaw : 0;
  const mineOnly = url.searchParams.get('mine') === '1' ? 1 : 0;
  if (mineOnly && !viewer) return json({ wishes: [] });
  const { results } = await env.DB.prepare(
    `SELECT ${WISH_COLUMNS}, (player_id = ?2) AS mine FROM wishes
     WHERE hidden = 0 AND (is_private = 0 OR player_id = ?2)
       AND (?3 = 0 OR id < ?3) AND (?4 = 0 OR player_id = ?2)
     ORDER BY id DESC LIMIT ?1`,
  )
    .bind(limit, viewer, before, mineOnly)
    .all<WishRow>();
  return json({ wishes: results.map(toWish) });
}

type Validated = { ok: true; value: NewWishRequest } | { ok: false; response: Response };

function validate(body: unknown, isOwner: boolean): Validated {
  const bad = (error: string, message: string): Validated => ({ ok: false, response: errorJson(400, error, message) });
  if (!body || typeof body !== 'object') return bad('INVALID_REQUEST', '요청 형식이 올바르지 않아요');
  const b = body as Record<string, unknown>;

  if (!isUuid(b.playerId)) return bad('INVALID_REQUEST', '플레이어 정보가 올바르지 않아요');
  if (typeof b.color !== 'string' || !WISH_COLORS.includes(b.color as WishColor)) return bad('INVALID_REQUEST', '메모지 색이 올바르지 않아요');
  if (typeof b.isPrivate !== 'boolean') return bad('INVALID_REQUEST', '공개 여부가 올바르지 않아요');
  if (typeof b.y !== 'number' || !Number.isFinite(b.y) || b.y < WISH_Y_MIN || b.y > WISH_Y_MAX) return bad('INVALID_REQUEST', '높이가 올바르지 않아요');
  if (typeof b.angle !== 'number' || !Number.isFinite(b.angle)) return bad('INVALID_REQUEST', '위치가 올바르지 않아요');

  const nick = checkNickname(b.nickname, isOwner);
  if (!nick.ok) return nick;
  const nickname = nick.nickname;

  const content = typeof b.content === 'string' ? cleanText(b.content) : '';
  const len = charLength(content);
  if (len < WISH_MIN || len > WISH_MAX) return { ok: false, response: errorJson(400, 'INVALID_CONTENT', `소원은 ${WISH_MIN}~${WISH_MAX}자로 써 주세요`, { msg: 'wishLength', vars: { min: WISH_MIN, max: WISH_MAX } }) };

  if (hasProfanity(content)) return { ok: false, response: errorJson(422, 'PROFANITY_CONTENT', '고운 말로 소원을 적어 주세요') };

  const angle = ((b.angle % TWO_PI) + TWO_PI) % TWO_PI;
  return {
    ok: true,
    value: { playerId: b.playerId.toLowerCase(), nickname, content, color: b.color as WishColor, angle, y: b.y, isPrivate: b.isPrivate },
  };
}

/** POST /api/wishes — 검증 → 금칙어 → rate limit(원자적) → 저장 */
export async function createWish(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req, MAX_BODY_BYTES);
  const v = validate(body, isOwnerKey(env.OWNER_KEY, ownerKeyFrom(req)));
  if (!v.ok) return v.response;
  const w = v.value;
  const now = Date.now();

  // "최근 1분 안에 쓴 게 없을 때만" 넣는다. 검사와 저장이 한 쿼리라 동시 요청도 하나만 성공한다.
  const inserted = await env.DB.prepare(
    `INSERT INTO wishes (player_id, nickname, content, color, height, angle, y, is_private, created_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?9, ?10, ?7
     WHERE NOT EXISTS (SELECT 1 FROM wishes WHERE player_id = ?1 AND created_at > ?8)
     RETURNING ${WISH_COLUMNS}, 1 AS mine`,
  )
    .bind(w.playerId, w.nickname, w.content, w.color, heightBand(w.y), w.angle, now, now - WISH_RATE_LIMIT_MS, w.y, w.isPrivate ? 1 : 0)
    .first<WishRow>();

  if (!inserted) {
    const last = await env.DB.prepare('SELECT MAX(created_at) AS t FROM wishes WHERE player_id = ?1').bind(w.playerId).first<{ t: number | null }>();
    const retryAfter = Math.max(1, Math.ceil(((last?.t ?? now) + WISH_RATE_LIMIT_MS - now) / 1000));
    return errorJson(429, 'RATE_LIMITED', `소원은 1분에 하나만 걸 수 있어요. ${retryAfter}초 뒤에 다시 시도해 주세요`, { retryAfter, msg: 'wishRate', vars: { sec: retryAfter } }, { 'retry-after': String(retryAfter) });
  }
  return json({ wish: toWish(inserted) }, 201);
}

/** 고치기 내용 검사: 내용·색·공개 여부만 (자리와 닉네임은 그대로) */
function validateEdit(body: unknown): { ok: true; value: EditWishRequest } | { ok: false; response: Response } {
  const bad = (message: string) => ({ ok: false as const, response: errorJson(400, 'INVALID_REQUEST', message) });
  if (!body || typeof body !== 'object') return bad('요청 형식이 올바르지 않아요');
  const b = body as Record<string, unknown>;
  if (!isUuid(b.playerId)) return bad('플레이어 정보가 올바르지 않아요');
  if (typeof b.color !== 'string' || !WISH_COLORS.includes(b.color as WishColor)) return bad('메모지 색이 올바르지 않아요');
  if (typeof b.isPrivate !== 'boolean') return bad('공개 여부가 올바르지 않아요');
  const content = typeof b.content === 'string' ? cleanText(b.content) : '';
  const len = charLength(content);
  if (len < WISH_MIN || len > WISH_MAX) return { ok: false, response: errorJson(400, 'INVALID_CONTENT', `소원은 ${WISH_MIN}~${WISH_MAX}자로 써 주세요`, { msg: 'wishLength', vars: { min: WISH_MIN, max: WISH_MAX } }) };
  if (hasProfanity(content)) return { ok: false, response: errorJson(422, 'PROFANITY_CONTENT', '고운 말로 소원을 적어 주세요') };
  return { ok: true, value: { playerId: b.playerId.toLowerCase(), content, color: b.color as WishColor, isPrivate: b.isPrivate } };
}

/**
 * PATCH /api/wishes/:id  {playerId, content, color, isPrivate}
 * 내가 쓴, 숨겨지지 않은 소원만 (신고로 숨겨진 소원은 고쳐서 되살릴 수 없다).
 * 같은 소원은 WISH_EDIT_INTERVAL_MS에 한 번 (검사와 저장이 한 쿼리)
 */
export async function editWish(req: Request, env: Env, id: number): Promise<Response> {
  const v = validateEdit(await readJson(req, MAX_BODY_BYTES));
  if (!v.ok) return v.response;
  const w = v.value;
  const now = Date.now();
  const updated = await env.DB.prepare(
    `UPDATE wishes SET content = ?3, color = ?4, is_private = ?5, updated_at = ?6
     WHERE id = ?1 AND player_id = ?2 AND hidden = 0 AND (updated_at IS NULL OR updated_at <= ?7)
     RETURNING ${WISH_COLUMNS}, 1 AS mine`,
  )
    .bind(id, w.playerId, w.content, w.color, w.isPrivate ? 1 : 0, now, now - WISH_EDIT_INTERVAL_MS)
    .first<WishRow>();
  // 고친 횟수는 API 경로별 기록(PATCH /api/wishes/:id)으로 대시보드에 잡힌다
  if (updated) return json({ wish: toWish(updated) });
  const row = await env.DB.prepare('SELECT updated_at FROM wishes WHERE id = ?1 AND player_id = ?2 AND hidden = 0').bind(id, w.playerId).first<{ updated_at: number | null }>();
  if (!row) return errorJson(404, 'NOT_FOUND', '해당 소원이 없어요', { msg: 'wishNotFound' });
  const retryAfter = Math.max(1, Math.ceil(((row.updated_at ?? now) + WISH_EDIT_INTERVAL_MS - now) / 1000));
  return errorJson(429, 'RATE_LIMITED', `방금 고쳤어요. ${retryAfter}초 뒤에 다시 고칠 수 있어요`, { retryAfter, msg: 'wishEditRate', vars: { sec: retryAfter } }, { 'retry-after': String(retryAfter) });
}

/**
 * POST /api/admin/wishes/:id/hidden  (Authorization: Bearer <ADMIN_TOKEN>)
 * 본문 {"hidden": false}로 숨김 해제도 가능. 기본은 숨김.
 */
export async function setWishHidden(req: Request, env: Env, id: number): Promise<Response> {
  if (!env.ADMIN_TOKEN) return errorJson(503, 'ADMIN_DISABLED', 'ADMIN_TOKEN이 설정되지 않았어요');
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!safeEqual(token, env.ADMIN_TOKEN)) return errorJson(401, 'UNAUTHORIZED', '권한이 없어요');

  const body = (await readJson(req, MAX_BODY_BYTES)) as { hidden?: unknown } | null;
  const hidden = body?.hidden === false ? 0 : 1;
  const res = await env.DB.prepare('UPDATE wishes SET hidden = ?1 WHERE id = ?2').bind(hidden, id).run();
  if (!res.meta.changes) return errorJson(404, 'NOT_FOUND', '해당 소원이 없어요');
  // 잘못 숨겨진 소원을 되살릴 때는 쌓인 신고도 지운다 (다음 신고 한 번에 다시 숨겨지지 않게)
  if (!hidden) await env.DB.prepare('DELETE FROM wish_reports WHERE wish_id = ?1').bind(id).run();
  return json({ id, hidden: hidden === 1 });
}

/**
 * POST /api/wishes/:id/report  {playerId}
 * 다른 사람의 공개 소원만 신고할 수 있다. 한 사람은 한 소원에 한 번,
 * REPORT_WINDOW_MS 동안 REPORT_RATE_MAX번까지. 서로 다른 사람 REPORT_HIDE_THRESHOLD명이 모이면 숨긴다.
 */
export async function reportWish(req: Request, env: Env, id: number): Promise<Response> {
  const body = (await readJson(req, MAX_BODY_BYTES)) as { playerId?: unknown } | null;
  if (!isUuid(body?.playerId)) return errorJson(400, 'INVALID_REQUEST', '플레이어 정보가 올바르지 않아요');
  const pid = body.playerId.toLowerCase();
  const now = Date.now();

  const wish = await env.DB.prepare('SELECT player_id, is_private, hidden FROM wishes WHERE id = ?1')
    .bind(id)
    .first<{ player_id: string; is_private: number; hidden: number }>();
  if (!wish || wish.hidden || wish.is_private) return errorJson(404, 'NOT_FOUND', '해당 소원이 없어요', { msg: 'wishNotFound' });
  if (wish.player_id === pid) return errorJson(400, 'OWN_WISH', '내 소원은 신고할 수 없어요');

  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM wish_reports WHERE player_id = ?1 AND created_at > ?2')
    .bind(pid, now - REPORT_WINDOW_MS)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= REPORT_RATE_MAX) return errorJson(429, 'RATE_LIMITED', '신고가 너무 많아요. 잠시 뒤에 다시 시도해 주세요', { msg: 'reportRate' });

  // 신고 저장 + (모였으면) 숨김을 한 트랜잭션으로
  const [ins, hide] = await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO wish_reports (wish_id, player_id, created_at) VALUES (?1, ?2, ?3)').bind(id, pid, now),
    env.DB.prepare(
      `UPDATE wishes SET hidden = 1
       WHERE id = ?1 AND hidden = 0 AND (SELECT COUNT(*) FROM wish_reports WHERE wish_id = ?1) >= ?2`,
    ).bind(id, REPORT_HIDE_THRESHOLD),
  ]);
  if (!ins.meta.changes) return errorJson(409, 'ALREADY_REPORTED', '이미 신고한 소원이에요');
  if (hide.meta.changes > 0) recordEvent('auto_hide');
  return json({ hidden: hide.meta.changes > 0 } satisfies ReportWishResponse);
}
