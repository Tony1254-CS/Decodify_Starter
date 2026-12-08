import { describe, expect, it } from 'vitest';
import { computeMasteryRank, maxCollectiblesInLevel } from '@/utils/levelMastery';
import type { LevelDef } from '@/types';

describe('level mastery', () => {
  it('counts coins and relay capacitors as the same collectible family', () => {
    const level = {
      objects: [
        { type: 'coin', x: 1, y: 1 },
        { type: 'item.relay', x: 2, y: 1 },
        { type: 'enemy.warden', x: 3, y: 1 },
      ],
    } as LevelDef;
    expect(maxCollectiblesInLevel(level)).toBe(2);
  });

  it('awards clear S/A/B thresholds deterministically', () => {
    expect(computeMasteryRank(10, 10)).toBe('S');
    expect(computeMasteryRank(6, 10)).toBe('A');
    expect(computeMasteryRank(5, 10)).toBe('B');
    expect(computeMasteryRank(0, 0)).toBe('S');
  });
});
