// 친구 초대 링크: ?invite=studio&from=닉네임 으로 열면 인생사진관 앞에서 시작한다.

import { NICKNAME_MAX } from '../../shared/wish';

const PARAM_INVITE = 'invite';
const PARAM_FROM = 'from';
const STUDIO = 'studio';

export interface Invite {
  /** 초대한 사람 닉네임 (링크에서 읽은 값이라 표시할 때 textContent로만 쓴다) */
  from: string;
}

/** 지금 주소를 바탕으로 초대 링크를 만든다 */
export function makeInviteUrl(nickname: string): string {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set(PARAM_INVITE, STUDIO);
  url.searchParams.set(PARAM_FROM, nickname);
  return url.toString();
}

/** 초대 링크로 들어왔으면 읽고, 새로고침해도 다시 뜨지 않게 주소에서 지운다 */
export function takeInvite(): Invite | null {
  const params = new URLSearchParams(location.search);
  if (params.get(PARAM_INVITE) !== STUDIO) return null;
  const from = [...(params.get(PARAM_FROM) ?? '').trim()].slice(0, NICKNAME_MAX).join('');
  history.replaceState(null, '', location.pathname + location.hash);
  return { from };
}
