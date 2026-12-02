import { describe, expect, it } from 'vitest';
import { formatTransferCode, isTransferCode, normalizeTransferCode, TRANSFER_ALPHABET } from '../../shared/transfer';

describe('기기 옮기기 코드', () => {
  it('입력은 대문자로, 하이픈·띄어쓰기는 무시', () => {
    expect(normalizeTransferCode(' k7p-2qx ')).toBe('K7P2QX');
    expect(normalizeTransferCode('k7p 2qx')).toBe('K7P2QX');
  });

  it('헷갈리는 글자(0 O 1 I L)는 코드에 쓰지 않는다', () => {
    for (const c of '0O1IL') expect(TRANSFER_ALPHABET).not.toContain(c);
    expect(isTransferCode('K7P2QX')).toBe(true);
    expect(isTransferCode('K7P2Q0')).toBe(false);
    expect(isTransferCode('K7P2Q')).toBe(false);
  });

  it('보여 줄 때는 세 글자씩', () => {
    expect(formatTransferCode('K7P2QX')).toBe('K7P-2QX');
  });
});
