import { parseAppearance, toWire } from '../../shared/appearance';
import {
  isTransferCode,
  normalizeTransferCode,
  TRANSFER_ALPHABET,
  TRANSFER_CODE_LENGTH,
  TRANSFER_FAIL_MAX,
  TRANSFER_FAIL_WINDOW_MS,
  TRANSFER_GIFT_ID_RE,
  TRANSFER_GIFTS_MAX,
  TRANSFER_ISSUE_INTERVAL_MS,
  TRANSFER_TTL_MS,
  type IssueTransferResponse,
  type TransferData,
} from '../../shared/transfer';
import { errorJson, json, readJson } from './http';
import type { Env } from './index';
import { clientIp, isOwnerKey, ownerKeyFrom } from './owner';
import { checkNickname, isUuid } from './validate';

const MAX_BODY_BYTES = 2048;
/** 틀린 기록 보관 (정리 크론) */
export const TRANSFER_FAIL_RETENTION_MS = 24 * 60 * 60_000;

interface StoredData {
  nickname: string;
  appearance: unknown;
  gifts: string[];
}

function randomCode(): string {
  // 31글자라 256을 나눈 나머지는 조금 치우친다: 248(31×8) 이상은 버리고 다시 뽑는다
  let out = '';
  while (out.length < TRANSFER_CODE_LENGTH) {
    for (const b of crypto.getRandomValues(new Uint8Array(TRANSFER_CODE_LENGTH * 2))) {
      if (b >= 248 || out.length >= TRANSFER_CODE_LENGTH) continue;
      out += TRANSFER_ALPHABET[b % TRANSFER_ALPHABET.length];
    }
  }
  return out;
}

async function ipHash(ip: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`cv-transfer:${ip}`));
  return [...new Uint8Array(d).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * POST /api/transfer  {playerId, nickname, appearance, gifts} → {code, expiresAt}
 * 원래 기기에서 옮기기 코드를 받는다. 예전에 받은 코드는 지우고 새로 하나 (같은 사람은 10초에 한 번)
 */
export async function issueTransfer(req: Request, env: Env): Promise<Response> {
  const body = (await readJson(req, MAX_BODY_BYTES)) as Record<string, unknown> | null;
  if (!body || !isUuid(body.playerId)) return errorJson(400, 'INVALID_REQUEST', '플레이어 정보가 올바르지 않아요');
  const playerId = body.playerId.toLowerCase();
  const nick = checkNickname(body.nickname, isOwnerKey(env.OWNER_KEY, ownerKeyFrom(req)));
  if (!nick.ok) return nick.response;
  const appearance = parseAppearance(body.appearance);
  if (!appearance) return errorJson(400, 'INVALID_REQUEST', '외형이 올바르지 않아요');
  const giftsRaw = Array.isArray(body.gifts) ? body.gifts : [];
  if (giftsRaw.length > TRANSFER_GIFTS_MAX) return errorJson(400, 'INVALID_REQUEST', '요청이 올바르지 않아요');
  const gifts = [...new Set(giftsRaw.filter((g): g is string => typeof g === 'string' && TRANSFER_GIFT_ID_RE.test(g)))];

  const now = Date.now();
  const last = await env.DB.prepare('SELECT MAX(created_at) AS t FROM transfer_codes WHERE player_id = ?1').bind(playerId).first<{ t: number | null }>();
  if (last?.t && now - last.t < TRANSFER_ISSUE_INTERVAL_MS) {
    const retryAfter = Math.max(1, Math.ceil((last.t + TRANSFER_ISSUE_INTERVAL_MS - now) / 1000));
    return errorJson(429, 'RATE_LIMITED', `${retryAfter}초 뒤에 다시 받아 주세요`, { retryAfter, msg: 'transferRate', vars: { sec: retryAfter } });
  }

  const data = JSON.stringify({ nickname: nick.nickname, appearance, gifts } satisfies StoredData);
  const expiresAt = now + TRANSFER_TTL_MS;
  await env.DB.prepare('DELETE FROM transfer_codes WHERE player_id = ?1').bind(playerId).run();
  // 코드가 우연히 겹치면(아주 드묾) 다시 뽑는다
  for (let i = 0; i < 5; i++) {
    const code = randomCode();
    const res = await env.DB.prepare('INSERT OR IGNORE INTO transfer_codes (code, player_id, data, created_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(code, playerId, data, now, expiresAt)
      .run();
    if (res.meta.changes) return json({ code, expiresAt } satisfies IssueTransferResponse, 201);
  }
  return errorJson(503, 'INTERNAL', '잠시 뒤 다시 시도해 주세요');
}

/**
 * POST /api/transfer/redeem  {code} → TransferData
 * 새 기기에서 코드를 넣는다. 맞으면 지우고(한 번만) 캐릭터를 돌려준다.
 * IP 하나가 15분에 10번 틀리면 잠깐 막는다 (31^6 ≈ 8.9억 가지라 이 속도로는 맞힐 수 없다)
 */
export async function redeemTransfer(req: Request, env: Env): Promise<Response> {
  const body = (await readJson(req, MAX_BODY_BYTES)) as { code?: unknown } | null;
  const code = typeof body?.code === 'string' ? normalizeTransferCode(body.code) : '';
  const hash = await ipHash(clientIp(req));
  const now = Date.now();

  const fails = await env.DB.prepare('SELECT COUNT(*) AS n FROM transfer_failures WHERE ip_hash = ?1 AND ts > ?2')
    .bind(hash, now - TRANSFER_FAIL_WINDOW_MS)
    .first<{ n: number }>();
  if ((fails?.n ?? 0) >= TRANSFER_FAIL_MAX) return errorJson(429, 'RATE_LIMITED', '코드를 여러 번 틀렸어요. 잠시 뒤 다시 시도해 주세요', { msg: 'transferLocked' });

  const row = isTransferCode(code)
    ? await env.DB.prepare('DELETE FROM transfer_codes WHERE code = ?1 AND expires_at > ?2 RETURNING player_id, data').bind(code, now).first<{ player_id: string; data: string }>()
    : null;
  if (!row) {
    await env.DB.prepare('INSERT INTO transfer_failures (ip_hash, ts) VALUES (?1, ?2)').bind(hash, now).run();
    return errorJson(404, 'NOT_FOUND', '코드가 맞지 않거나 시간이 지났어요. 원래 기기에서 새 코드를 받아 주세요', { msg: 'transferNotFound' });
  }
  const d = JSON.parse(row.data) as StoredData;
  const appearance = parseAppearance(d.appearance) ?? { tiers: 2, accessories: [] };
  return json({ playerId: row.player_id, nickname: d.nickname, appearance: toWire(appearance), gifts: d.gifts } satisfies TransferData);
}

/** 매일 정리 크론: 만료된 코드, 오래된 틀린 기록 */
export function transferCleanup(env: Env, now = Date.now()): D1PreparedStatement[] {
  return [
    env.DB.prepare('DELETE FROM transfer_codes WHERE expires_at < ?1').bind(now),
    env.DB.prepare('DELETE FROM transfer_failures WHERE ts < ?1').bind(now - TRANSFER_FAIL_RETENTION_MS),
  ];
}
