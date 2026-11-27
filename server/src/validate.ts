import { charLength, cleanText, NICKNAME_MAX, NICKNAME_MIN } from '../../shared/wish';
import { hasProfanity } from './filter/profanity';
import { errorJson } from './http';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v);
}

/** 닉네임 정리 + 길이 + 금칙어. 실패하면 바로 돌려줄 응답 */
export function checkNickname(raw: unknown): { ok: true; nickname: string } | { ok: false; response: Response } {
  const nickname = typeof raw === 'string' ? cleanText(raw) : '';
  const len = charLength(nickname);
  if (len < NICKNAME_MIN || len > NICKNAME_MAX) {
    return { ok: false, response: errorJson(400, 'INVALID_NICKNAME', `닉네임은 ${NICKNAME_MIN}~${NICKNAME_MAX}자로 써 주세요`) };
  }
  if (hasProfanity(nickname)) {
    return { ok: false, response: errorJson(422, 'PROFANITY_NICKNAME', '닉네임에 쓸 수 없는 말이 있어요. 꾸미기에서 바꿔 주세요') };
  }
  return { ok: true, nickname };
}
