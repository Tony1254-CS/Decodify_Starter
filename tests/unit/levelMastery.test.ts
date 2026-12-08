import { describe, expect, it } from 'vitest';
import { normalizeThemeName, resolveTheme, resolveThemeVisuals } from '@/config/theme';
import { allLevels, nextLevel, WORLDS } from '@/levels/worlds';
import { computeLevelRank, maxCoinsInLevel } from '@/utils/levelMastery';
import type { LevelDef } from '@/types';

describe('Campaign worlds & mastery', () => {
  it('organizes 2 worlds with 6 sequential levels starting at 1-1 -> 1-2', () => {
    expect(WORLDS).toHaveLength(2);
    expect(allLevels().map((l) => l.id)).toEqual(['1-1', '1-2', '1-3', '2-1', '2-2', '2-3']);
    expect(nextLevel('1-1')?.id).toBe('1-2');
    expect(nextLevel('1-3')?.id).toBe('2-1');
    expect(nextLevel('2-2')?.id).toBe('2-3');
    expect(nextLevel('2-3')).toBeUndefined();
  });

  it('counts coins and data shards toward maxCoinsInLevel', () => {
    const sample: LevelDef = {
      id: 'test',
      world: 1,
      name: 'Test',
      playerStart: { x: 1, y: 1 },
      legend: { '#': 'solid' },
      map: ['...'],
      objects: [
        { type: 'coin', x: 1, y: 1 },
        { type: 'coin', x: 2, y: 1 },
        { type: 'collectible.shard', x: 3, y: 1 },
        { type: 'goal', x: 4, y: 1 },
      ],
    };
    expect(maxCoinsInLevel(sample)).toBe(5);
  });

  it('computes S, A, B mastery ranks accurately', () => {
    expect(computeLevelRank(10, 10)).toBe('S');
    expect(computeLevelRank(6, 10)).toBe('A');
    expect(computeLevelRank(5, 10)).toBe('B');
    expect(computeLevelRank(0, 0)).toBe('S');
  });

  it('resolves all custom themes and falls back cleanly for unknown names', () => {
    expect(normalizeThemeName('crystal')).toBe('crystal');
    expect(normalizeThemeName('cyber')).toBe('cyber');
    expect(normalizeThemeName('core')).toBe('core');
    expect(normalizeThemeName('unknown')).toBe('meadow');

    expect(resolveTheme('cyber').accent).toBeTypeOf('number');
    expect(resolveThemeVisuals('core').label).toBe('CORE');
  });
});
