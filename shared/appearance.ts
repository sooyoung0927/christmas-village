// 눈사람 외형: 클라이언트(그리기)와 서버(멀티플레이 검증)가 함께 쓰는 목록

export const BODY_TIERS = [1, 2, 3] as const;
export type BodyTiers = (typeof BODY_TIERS)[number];

/** 꾸미기 화면 순서. 뒤의 세 개는 숨은 선물을 찾아야 열린다 */
export const ACCESSORIES = ['none', 'scarf', 'santaHat', 'tie', 'earmuffs', 'antlers', 'crown'] as const;
export type Accessory = (typeof ACCESSORIES)[number];

export interface SnowmanAppearance {
  tiers: BodyTiers;
  accessory: Accessory;
}

export function isAppearance(v: unknown): v is SnowmanAppearance {
  if (!v || typeof v !== 'object') return false;
  const a = v as Record<string, unknown>;
  return (BODY_TIERS as readonly unknown[]).includes(a.tiers) && (ACCESSORIES as readonly unknown[]).includes(a.accessory);
}
