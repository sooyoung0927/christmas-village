// 눈사람 외형: 클라이언트(그리기)와 서버(멀티플레이 검증)가 함께 쓰는 목록

export const BODY_TIERS = [1, 2, 3] as const;
export type BodyTiers = (typeof BODY_TIERS)[number];

/** 꾸미기 화면 순서. 뒤의 세 개는 숨은 선물을 찾아야 열린다. 여러 개를 함께 할 수 있다 */
export const ACCESSORIES = ['scarf', 'santaHat', 'tie', 'earmuffs', 'antlers', 'crown'] as const;
export type Accessory = (typeof ACCESSORIES)[number];

/** 장식이 놓이는 자리. 같은 자리 장식은 하나만 (산타모자·루돌프 뿔·왕관은 모두 머리 위) */
export const ACCESSORY_SLOT: Record<Accessory, 'head' | 'ears' | 'neck' | 'chest'> = {
  scarf: 'neck',
  santaHat: 'head',
  tie: 'chest',
  earmuffs: 'ears',
  antlers: 'head',
  crown: 'head',
};

export interface SnowmanAppearance {
  tiers: BodyTiers;
  /** 하고 있는 장식 (ACCESSORIES 순서, 자리마다 하나). 빈 배열 = 장식 없음 */
  accessories: Accessory[];
}

/**
 * 주고받는 외형. accessory는 여러 장식 전의 형식으로, 업데이트 전에 열어 둔 탭(예전 클라이언트)도
 * 장식 하나는 그려지도록 서버가 같이 보낸다. 새 코드는 읽지 않는다
 */
export type WireAppearance = SnowmanAppearance & { accessory?: Accessory | 'none' };

const isAccessory = (v: unknown): v is Accessory => (ACCESSORIES as readonly unknown[]).includes(v);

/** 같은 자리 장식은 나중 것만 남기고, 순서를 ACCESSORIES 순으로 정리 */
export function cleanAccessories(list: readonly unknown[]): Accessory[] {
  const bySlot = new Map<string, Accessory>();
  for (const v of list) if (isAccessory(v)) bySlot.set(ACCESSORY_SLOT[v], v);
  const chosen = new Set(bySlot.values());
  return ACCESSORIES.filter((a) => chosen.has(a));
}

/**
 * 아무 값 → 정리된 외형. 예전 형식({ accessory: 'scarf' | 'none' }, localStorage·예전 클라이언트)도 받는다.
 * 몸통이 틀렸거나 장식 정보가 아예 없으면 null
 */
export function parseAppearance(v: unknown): SnowmanAppearance | null {
  if (!v || typeof v !== 'object') return null;
  const a = v as Record<string, unknown>;
  if (!(BODY_TIERS as readonly unknown[]).includes(a.tiers)) return null;
  const tiers = a.tiers as BodyTiers;
  if (Array.isArray(a.accessories)) {
    if (a.accessories.length > ACCESSORIES.length * 2) return null;
    return { tiers, accessories: cleanAccessories(a.accessories) };
  }
  if (a.accessory === 'none') return { tiers, accessories: [] };
  if (isAccessory(a.accessory)) return { tiers, accessories: [a.accessory] };
  return null;
}

/** 꾸미기에서 장식 하나를 눌렀을 때: 하고 있으면 벗고, 아니면 같은 자리 것과 바꿔 낀다 */
export function toggleAccessory(list: readonly Accessory[], a: Accessory): Accessory[] {
  return list.includes(a) ? list.filter((x) => x !== a) : cleanAccessories([...list, a]);
}

export function sameAppearance(a: SnowmanAppearance, b: SnowmanAppearance): boolean {
  return a.tiers === b.tiers && a.accessories.length === b.accessories.length && a.accessories.every((x, i) => x === b.accessories[i]);
}

/** 보내는 형식 (예전 클라이언트용 accessory = 첫 장식) */
export function toWire(a: SnowmanAppearance): WireAppearance {
  return { tiers: a.tiers, accessories: [...a.accessories], accessory: a.accessories[0] ?? 'none' };
}
