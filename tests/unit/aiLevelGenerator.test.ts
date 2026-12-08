import { describe, expect, it, vi } from 'vitest';
import {
  AI_STAGE_ID,
  buildProceduralRemixLevel,
  compileBlueprintToLevel,
  generateAiStage,
  sanitizeGeneratedLevel,
} from '@/ai/levelGenerator';
import { getLevel } from '@/levels/worlds';
import { validateLevel } from '@/utils/validateLevel';
import type { ThemeName } from '@/types';

describe('AI Level Generator & Offline Fallback', () => {
  it('sanitizes ragged maps, unknown chars, and missing goals into a valid level', () => {
    const messy = {
      name: 'Hallucinated Sector',
      theme: 'cyber',
      playerStart: { x: 2, y: 12 },
      map: [
        '........................................',
        '........XYZ.............................',
        '........................................',
        '........................................',
        '........................................',
        '........................................',
        '........................................',
        '........................................',
        '........................................',
        '........................................',
        '..........=====.........................',
        '........................................',
        '####################################',
        '########################################',
      ],
      objects: [
        { type: 'coin', x: 10, y: 9 },
        { type: 'unknown.boss.from.mars', x: 20, y: 10 },
      ],
    };

    const clean = sanitizeGeneratedLevel(messy, 'cyber');
    expect(clean).not.toBeNull();
    expect(clean?.id).toBe(AI_STAGE_ID);
    expect(validateLevel(clean, 'test').errors).toEqual([]);
    expect(clean?.objects?.some((o) => o.type === 'goal')).toBe(true);
    expect(clean?.objects?.some((o) => o.type === 'unknown.boss.from.mars')).toBe(false);
  });

  it('compiles a compact AI blueprint into a valid playable level', () => {
    const bp = {
      name: 'Neon Circuit',
      hint: 'Ride the springs!',
      gaps: [
        { start: 16, width: 5 },
        { start: 32, width: 6 },
      ],
      platforms: [{ x: 11, y: 10, width: 4 }],
      pillars: [{ x: 28, height: 3 }],
      springs: [23],
      spikes: [41, 42],
      enemies: [
        { type: 'enemy.drone', x: 18, y: 8 },
        { type: 'enemy.charger', x: 45, y: 13 },
      ],
      shards: [{ x: 18, y: 10 }],
      npcLines: ['Use Phase Dash!', 'Watch for drones!'],
    };

    const level = compileBlueprintToLevel(bp, 'cyber', 'speedrun');
    expect(level).not.toBeNull();
    expect(level?.name).toBe('Neon Circuit');
    expect(level?.theme).toBe('cyber');
    expect(level?.map.length).toBe(16);
    expect(validateLevel(level, 'blueprint').errors).toEqual([]);

    const parkour = compileBlueprintToLevel(bp, 'crystal', 'parkour');
    expect(parkour).not.toBeNull();
    expect(parkour?.map.length).toBe(20);
    expect(validateLevel(parkour, 'parkour-blueprint').errors).toEqual([]);

    const boss = compileBlueprintToLevel(bp, 'core', 'boss');
    expect(boss).not.toBeNull();
    expect(boss?.objects?.some((o) => o.type === 'enemy.guardian')).toBe(true);
    expect(validateLevel(boss, 'boss-blueprint').errors).toEqual([]);
  });

  it('rejects non-level payloads cleanly', () => {
    expect(sanitizeGeneratedLevel(null)).toBeNull();
    expect(sanitizeGeneratedLevel({ map: ['...'] })).toBeNull();
  });

  it('builds a valid procedural remix stage for every theme and style', () => {
    const themes: ThemeName[] = ['meadow', 'dusk', 'crystal', 'cave', 'cyber', 'core'];
    for (const theme of themes) {
      for (const style of ['speedrun', 'rush', 'parkour', 'boss'] as const) {
        const level = buildProceduralRemixLevel(theme, 42, style);
        const result = validateLevel(level, `${theme}-${style}`);
        expect(result.errors).toEqual([]);
        expect(result.warnings).toEqual([]);
        if (style === 'boss') {
          expect(level.objects?.some((o) => o.type === 'enemy.guardian')).toBe(true);
        }
        if (style === 'parkour') {
          expect(level.map.length).toBe(20);
        }
      }
    }
  });

  it('falls back gracefully to offline remix when the AI gateway is unreachable', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    vi.stubGlobal('fetch', fetchMock);

    try {
      const result = await generateAiStage('crystal');
      expect(result.source).toBe('offline');
      expect(result.level.id).toBe(AI_STAGE_ID);
      expect(result.level.theme).toBe('crystal');
      expect(getLevel(AI_STAGE_ID)?.name).toBe(result.level.name);
      expect(validateLevel(result.level, 'offline').errors).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
