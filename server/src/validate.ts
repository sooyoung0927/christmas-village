import { charLength, cleanText, hasEmoji, NICKNAME_MAX, NICKNAME_MIN } from '../../shared/wish';
import { hasProfanity } from './filter/profanity';
import { errorJson } from './http';
import { isReservedNickname } from './owner';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v);
}

export type NicknameProblem = 'INVALID_NICKNAME' | 'EMOJI_NICKNAME' | 'PROFANITY_NICKNAME' | 'RESERVED_NICKNAME';

/** 닉네임 정리 + 길이 + 금칙어 + 주인장 전용. isOwner: 주인장 비밀번호가 맞았는지 */
export function nicknameProblem(raw: unknown, isOwner: boolean): { nickname: string; problem: NicknameProblem | null } {
  const nickname = typeof raw === 'string' ? cleanText(raw) : '';
  const len = charLength(nickname);
  if (len < NICKNAME_MIN || len > NICKNAME_MAX) return { nickname, problem: 'INVALID_NICKNAME' };
  if (hasProfanity(nickname)) return { nickname, problem: 'PROFANITY_NICKNAME' };
  // 주인장 전용을 이모지보다 먼저: '주인장👑'을 처음 쓰는 주인이 비밀번호 칸을 볼 수 있게
  if (!isOwner && isReservedNickname(nickname)) return { nickname, problem: 'RESERVED_NICKNAME' };
  if (!isOwner && hasEmoji(nickname)) return { nickname, problem: 'EMOJI_NICKNAME' };
  return { nickname, problem: null };
}

/** 닉네임 검사. 실패하면 바로 돌려줄 응답 */
export function checkNickname(raw: unknown, isOwner: boolean): { ok: true; nickname: string } | { ok: false; response: Response } {
  const { nickname, problem } = nicknameProblem(raw, isOwner);
  if (problem === 'RESERVED_NICKNAME') {
    return { ok: false, response: errorJson(403, 'RESERVED_NICKNAME', '이 닉네임은 마을 주인만 쓸 수 있어요. 꾸미기에서 바꿔 주세요') };
  }
  if (problem === 'INVALID_NICKNAME') {
    return { ok: false, response: errorJson(400, 'INVALID_NICKNAME', `닉네임은 ${NICKNAME_MIN}~${NICKNAME_MAX}자로 써 주세요`, { vars: { min: NICKNAME_MIN, max: NICKNAME_MAX } }) };
  }
  if (problem === 'EMOJI_NICKNAME') {
    return { ok: false, response: errorJson(400, 'EMOJI_NICKNAME', '닉네임에는 이모지를 쓸 수 없어요. 꾸미기에서 바꿔 주세요') };
  }
  if (problem === 'PROFANITY_NICKNAME') {
    return { ok: false, response: errorJson(422, 'PROFANITY_NICKNAME', '닉네임에 쓸 수 없는 말이 있어요. 꾸미기에서 바꿔 주세요') };
  }
  return { ok: true, nickname };
}
