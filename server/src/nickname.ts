import { errorJson, json, readJson } from './http';
import type { Env } from './index';
import { isOwnerKey, ownerKeyFrom } from './owner';
import { checkNickname, nicknameProblem } from './validate';

/**
 * POST /api/nickname/check {nickname} (+ 헤더 x-owner-key)
 * 꾸미기에서 저장 전에 미리 확인한다: 길이·금칙어·주인장 전용.
 * 주인장 비밀번호가 맞으면 owner: true
 */
export async function checkNicknameRoute(req: Request, env: Env): Promise<Response> {
  const body = (await readJson(req, 512)) as Record<string, unknown> | null;
  if (!body) return errorJson(400, 'INVALID_REQUEST', '요청 형식이 올바르지 않아요');
  const key = ownerKeyFrom(req);
  const owner = isOwnerKey(env.OWNER_KEY, key);
  const nick = checkNickname(body.nickname, owner);
  // 주인장 닉네임에 비밀번호를 보냈는데 틀렸으면 따로 알려 준다
  if (!nick.ok && key && !owner && nicknameProblem(body.nickname, false).problem === 'RESERVED_NICKNAME') {
    return errorJson(403, 'WRONG_OWNER_KEY', '비밀번호가 맞지 않아요');
  }
  if (!nick.ok) return nick.response;
  return json({ ok: true, nickname: nick.nickname, owner });
}
