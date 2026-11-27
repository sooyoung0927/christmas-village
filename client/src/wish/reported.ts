import { WISH_REPORT } from '../constants';

/** 이 기기에서 신고한 소원 id (버튼을 '신고함'으로 보여 주기 위한 것. 중복 신고는 서버가 막는다) */
function load(): Set<number> {
  try {
    const raw = JSON.parse(localStorage.getItem(WISH_REPORT.storageKey) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((v): v is number => typeof v === 'number') : []);
  } catch {
    return new Set();
  }
}

const ids = load();

export const reportedWishes = {
  has: (id: number): boolean => ids.has(id),
  add(id: number): void {
    ids.add(id);
    try {
      // 너무 길어지지 않게 최근 것만
      localStorage.setItem(WISH_REPORT.storageKey, JSON.stringify([...ids].slice(-WISH_REPORT.rememberMax)));
    } catch {
      /* 저장 공간 없음: 무시 */
    }
  },
};
