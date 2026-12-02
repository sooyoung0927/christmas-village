import { describe, expect, it } from 'vitest';
import { parseAppearance, toggleAccessory, toWire } from '../../shared/appearance';

describe('눈사람 외형 (장식 여러 개)', () => {
  it('예전 형식 { accessory } 도 읽는다', () => {
    expect(parseAppearance({ tiers: 2, accessory: 'scarf' })).toEqual({ tiers: 2, accessories: ['scarf'] });
    expect(parseAppearance({ tiers: 1, accessory: 'none' })).toEqual({ tiers: 1, accessories: [] });
  });

  it('여러 장식은 정해진 순서로, 같은 자리는 나중 것만, 모르는 값은 버린다', () => {
    expect(parseAppearance({ tiers: 3, accessories: ['crown', 'scarf', 'santaHat', 'hacked', 'tie', 'scarf'] })).toEqual({
      tiers: 3,
      accessories: ['scarf', 'santaHat', 'tie'],
    });
  });

  it('몸통이 틀렸거나 장식 정보가 없거나 너무 길면 null', () => {
    expect(parseAppearance({ tiers: 4, accessories: [] })).toBeNull();
    expect(parseAppearance({ tiers: 2 })).toBeNull();
    expect(parseAppearance({ tiers: 2, accessories: Array(100).fill('tie') })).toBeNull();
    expect(parseAppearance(null)).toBeNull();
  });

  it('누르면 끼고/벗고, 머리 위 장식은 바꿔 낀다', () => {
    expect(toggleAccessory(['scarf'], 'tie')).toEqual(['scarf', 'tie']);
    expect(toggleAccessory(['scarf', 'tie'], 'scarf')).toEqual(['tie']);
    expect(toggleAccessory(['santaHat', 'earmuffs'], 'crown')).toEqual(['earmuffs', 'crown']);
  });

  it('보낼 때 예전 클라이언트용 accessory(첫 장식)를 같이 넣는다', () => {
    expect(toWire({ tiers: 2, accessories: ['tie', 'crown'] }).accessory).toBe('tie');
    expect(toWire({ tiers: 2, accessories: [] }).accessory).toBe('none');
  });
});
