import { describe, expect, it } from 'vitest';
import { isOwnerKey, isReservedNickname } from '../src/owner';
import { nicknameProblem } from '../src/validate';

describe('주인장 전용 닉네임', () => {
  it('흉내 낸 것도 막는다', () => {
    for (const n of ['주인장', '주 인 장', '주1인장', '쭈인장', 'ㅈㅜㅇㅣㄴㅈㅏㅇ', '가짜주인장', '주인장님', '주.인.장']) {
      expect(isReservedNickname(n), n).toBe(true);
    }
  });

  it('비슷하지만 다른 말은 통과', () => {
    for (const n of ['주인', '인장', '집주인', '하이', '장인']) expect(isReservedNickname(n), n).toBe(false);
  });

  it('비밀번호가 맞을 때만 쓸 수 있다', () => {
    expect(nicknameProblem('주인장', false).problem).toBe('RESERVED_NICKNAME');
    expect(nicknameProblem('주인장', true).problem).toBe(null);
    // 키 비교(crypto.subtle.timingSafeEqual)는 Workers 전용이라 여기선 빈 값만 확인
    expect(isOwnerKey(undefined, 'anything')).toBe(false);
    expect(isOwnerKey('secret-key', '')).toBe(false);
  });
});
