import type { Accessory } from '../character/accessories';
import { HUNT, UNLOCKS } from '../constants';

/** 숨은 선물 찾기 진행도 (이 기기 localStorage). 찾은 선물 id 목록 */
class HuntProgress {
  private found: Set<string>;
  private readonly listeners = new Set<() => void>();

  constructor() {
    let ids: string[] = [];
    try {
      const raw = JSON.parse(localStorage.getItem(HUNT.storageKey) ?? '[]');
      if (Array.isArray(raw)) ids = raw.filter((v): v is string => typeof v === 'string');
    } catch {
      /* 깨진 값은 처음부터 */
    }
    const valid = new Set<string>(HUNT.spots.map((s) => s.id));
    this.found = new Set(ids.filter((id) => valid.has(id)));
  }

  get count(): number {
    return this.found.size;
  }

  get total(): number {
    return HUNT.spots.length;
  }

  has(id: string): boolean {
    return this.found.has(id);
  }

  /** 찾은 선물 id (기기 옮기기로 보낼 때) */
  get ids(): string[] {
    return [...this.found];
  }

  /** 다른 기기에서 옮겨 온 선물을 합친다 (모르는 id는 버림). 다시 불러오기 전에 저장만 한다 */
  merge(ids: readonly string[]): void {
    const valid = new Set<string>(HUNT.spots.map((s) => s.id));
    for (const id of ids) if (valid.has(id)) this.found.add(id);
    try {
      localStorage.setItem(HUNT.storageKey, JSON.stringify([...this.found]));
    } catch {
      /* 저장 불가 환경 */
    }
  }

  /** 새로 찾았으면 true */
  add(id: string): boolean {
    if (this.found.has(id)) return false;
    this.found.add(id);
    try {
      localStorage.setItem(HUNT.storageKey, JSON.stringify([...this.found]));
    } catch {
      /* 저장 불가 환경은 이번 세션만 */
    }
    for (const fn of this.listeners) fn();
    return true;
  }

  onChange(fn: () => void): void {
    this.listeners.add(fn);
  }
}

export const huntProgress = new HuntProgress();

/** 이 장식을 열려면 찾아야 하는 선물 수 (0 = 처음부터 열림) */
export function requiredGifts(a: Accessory): number {
  return (UNLOCKS as Record<string, number>)[a] ?? 0;
}

export function isUnlocked(a: Accessory, found = huntProgress.count): boolean {
  return found >= requiredGifts(a);
}

/** found개를 찾은 순간 새로 열린 장식들 */
export function newlyUnlocked(found: number): Accessory[] {
  return (Object.entries(UNLOCKS) as [Accessory, number][]).filter(([, n]) => n === found).map(([a]) => a);
}
