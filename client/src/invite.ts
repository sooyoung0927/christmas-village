// 친구 초대 링크: ?invite=studio|tree|cookie&from=닉네임&room=광장번호 로 열면 초대한 사람과 같은 광장, 그 장소 앞에서 시작한다.

import { PLAZA_COUNT } from '../../shared/plaza';
import { NICKNAME_MAX } from '../../shared/wish';

const PARAM_INVITE = 'invite';
const PARAM_FROM = 'from';
const PARAM_ROOM = 'room';
const TARGETS = ['studio', 'tree', 'cookie'] as const;
export type InviteTarget = (typeof TARGETS)[number];

export interface Invite {
  to: InviteTarget;
  /** 초대한 사람 닉네임 (링크에서 읽은 값이라 표시할 때 textContent로만 쓴다) */
  from: string;
  /** 초대한 사람이 있던 광장 (없거나 이상하면 undefined → 자동 배정) */
  room?: number;
}

/** 지금 주소를 바탕으로 초대 링크를 만든다 */
export function makeInviteUrl(nickname: string, to: InviteTarget, room: number): string {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set(PARAM_INVITE, to);
  url.searchParams.set(PARAM_FROM, nickname);
  if (room > 0) url.searchParams.set(PARAM_ROOM, String(room));
  return url.toString();
}

/** 초대 링크로 들어왔으면 읽고, 새로고침해도 다시 뜨지 않게 주소에서 지운다 */
export function takeInvite(): Invite | null {
  const params = new URLSearchParams(location.search);
  const to = params.get(PARAM_INVITE);
  if (!to || !(TARGETS as readonly string[]).includes(to)) return null;
  const from = [...(params.get(PARAM_FROM) ?? '').trim()].slice(0, NICKNAME_MAX).join('');
  const n = Number(params.get(PARAM_ROOM));
  const room = Number.isInteger(n) && n >= 1 && n <= PLAZA_COUNT ? n : undefined;
  history.replaceState(null, '', location.pathname + location.hash);
  return { to: to as InviteTarget, from, room };
}
