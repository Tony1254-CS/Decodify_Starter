import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildOfflineArchitectStage, composeArchitectStage } from '@/ai/CircuitDirector';
import { WORLDS } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { validateLevel } from '@/utils/validateLevel';
import { hasReachableGoal, verifyAndRepairLevel } from '@/utils/verifyReachability';
import type { LevelDef } from '@/types';

describe('Campaign levels, signal routing & AI Circuit Architect', () => {
  it('validates all 5 campaign levels with registered entities and zero warnings', () => {
    const contentSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/content/index.ts'), 'utf8');
    const levels = WORLDS.flatMap((w) => w.levels);
    expect(levels).toHaveLength(5);

    for (const level of levels) {
      const { errors, warnings } = validateLevel(level, level.id);
      expect(errors).toEqual([]);
      expect(warnings).toEqual([]);
      for (const obj of level.objects ?? []) {
        expect(contentSrc).toContain(`registerEntity('${obj.type}'`);
      }
    }
  });

  it('certifies a traversable route through every authored campaign stage', () => {
    for (const level of WORLDS.flatMap((world) => world.levels)) {
      expect(hasReachableGoal(level), `${level.id} should have a reachable exit`).toBe(true);
    }
  });

  it('routes TAKEOFF and LAND signals across Wire A/B and rolls back score on restart', () => {
    gameState.startRun('1-1');
    expect(gameState.takeoffTarget).toBe('bridge');
    expect(gameState.landTarget).toBe('stun');

    gameState.addCoin();
    expect(gameState.coins).toBe(1);
    expect(gameState.score).toBe(10);

    // Same-level restart without checkpoint restores level-entry snapshot.
    gameState.startLevel('1-1');
    expect(gameState.coins).toBe(0);
    expect(gameState.score).toBe(0);

    gameState.swapWiring();
    expect(gameState.takeoffTarget).toBe('stun');
    expect(gameState.landTarget).toBe('bridge');

    gameState.fireSignal('takeoff', 1000);
    expect(gameState.isStunActive(2000)).toBe(true);
    expect(gameState.isBridgeActive(2000)).toBe(false);

    gameState.fireBothSignals(5000);
    expect(gameState.isBridgeActive(6000)).toBe(true);
    expect(gameState.isStunActive(6000)).toBe(true);
  });

  it('auto-bridges wide pits (> 4 tiles) in verifyAndRepairLevel', () => {
    const rowAir = '.'.repeat(24);
    const rowFloor = '######..........########';
    const raw: LevelDef = {
      id: 'repair-test',
      world: 2,
      name: 'Wide Pit',
      playerStart: { x: 2, y: 14 },
      legend: { '#': 'solid', '=': 'oneway', '^': 'spike', S: 'spring' },
      map: [...Array(15).fill(rowAir), rowFloor, rowFloor],
      objects: [{ type: 'goal', x: 21, y: 14 }],
    };

    const { level, repaired, notes } = verifyAndRepairLevel(raw);
    expect(repaired).toBe(true);
    expect(notes.some((n) => n.includes('Bridged wide floor gap'))).toBe(true);
    expect(level.objects?.some((o) => o.type === 'bridge.relay')).toBe(true);
    expect(validateLevel(level).errors).toEqual([]);
  });

  it('keeps the final encounter in the validated stage and protects it from unknown-object filtering', () => {
    const finalLevel = WORLDS.flatMap((world) => world.levels).find((level) => level.id === '2-2')!;
    expect(finalLevel.objects?.some((object) => object.type === 'enemy.warden')).toBe(true);
    const repaired = verifyAndRepairLevel(finalLevel).level;
    expect(repaired.objects?.filter((object) => object.type === 'enemy.warden')).toHaveLength(1);
    expect(hasReachableGoal(repaired)).toBe(true);
  });

  it('builds valid deterministic offline architect stages for seeds 101, 202, 303', () => {
    for (const seed of [101, 202, 303]) {
      const stage = buildOfflineArchitectStage(seed);
      const { errors, warnings } = validateLevel(stage, `seed-${seed}`);
      expect(errors).toEqual([]);
      expect(warnings).toEqual([]);
      expect(stage.id).toBe('ai-architect');
    }
  });

  it('builds the Parasite Hunt and Warden Arena with supported counterplay', () => {
    const parasite = buildOfflineArchitectStage(505, 'parasite-hunt');
    expect(parasite.objects?.some((object) => object.type === 'enemy.parasite')).toBe(true);
    expect(verifyAndRepairLevel(parasite).level.objects?.some((object) => object.type === 'enemy.parasite')).toBe(true);
    const warden = buildOfflineArchitectStage(606, 'warden-arena');
    expect(warden.objects?.some((object) => object.type === 'enemy.warden')).toBe(true);
    expect(warden.objects?.some((object) => object.type === 'checkpoint')).toBe(true);
  });

  it('composeArchitectStage falls back cleanly offline without an AI server', async () => {
    const result = await composeArchitectStage(404);
    expect(result.source).toBe('offline');
    expect(result.level.id).toBe('ai-architect');
    expect(validateLevel(result.level).errors).toEqual([]);
  });
});
