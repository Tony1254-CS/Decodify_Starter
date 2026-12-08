import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameState } from '@/systems/GameState';
import { TUNING } from '@/config/physics';
import { WORLDS, getLevel, nextLevel } from '@/levels/worlds';
import { validateLevel } from '@/utils/validateLevel';
import { hasReachableGoal, verifyAndRepairLevel } from '@/utils/verifyReachability';
import {
  buildOfflineArchitectStage,
  enhanceObservatoryNpc,
  launchArchitectStage,
  withTimeout,
} from '@/ai/CircuitDirector';
import { hasEntity } from '@/core/Registry';
import type { GameScene } from '@/scenes/GameScene';

// Registration is data-only. Constructors need a real Phaser scene only when
// factories run; avoid bringing a browser renderer into these Node tests.
vi.mock('phaser', () => ({
  default: { Physics: { Arcade: { Sprite: class {}, Image: class {} } } },
}));
import '@/content';

beforeEach(() => gameState.reset());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('campaign', () => {
  it('ships five valid, registered stages with grounded exits and spawns', () => {
    const levels = WORLDS.flatMap((w) => w.levels);
    expect(levels.map((l) => l.id)).toEqual(['1-1', '1-2', '1-3', '2-1', '2-2']);
    for (const level of levels) {
      expect(validateLevel(level)).toEqual({ errors: [], warnings: [] });
      expect(level.objects?.every((o) => hasEntity(o.type))).toBe(true);
      const { x, y } = level.playerStart;
      expect(level.map[y][x]).toBe('.');
      expect(level.map[y + 1][x]).toBe('#');
      const goals = level.objects!.filter((o) => o.type === 'goal');
      expect(goals).toHaveLength(1);
      expect(level.map[goals[0].y + 1][goals[0].x]).toBe('#');
      expect(hasReachableGoal(level)).toBe(true);
    }
  });
  it('does not append runtime stages to campaign progression', () => {
    expect(nextLevel('2-2')).toBeUndefined();
  });
});

describe('signal routing and snapshots', () => {
  it('routes both sources, toggles A/B and expires pulses', () => {
    gameState.startRun('1-1');
    expect(gameState.fireSignal('takeoff', 100)).toBe('bridge');
    expect(gameState.isBridgeActive(100 + TUNING.bridgeDurationMs - 1)).toBe(true);
    expect(gameState.isBridgeActive(100 + TUNING.bridgeDurationMs)).toBe(false);
    expect(gameState.fireSignal('land', 200)).toBe('stun');
    expect(gameState.swapWiring()).toBe('B');
    expect(gameState.fireSignal('takeoff', 300)).toBe('stun');
    expect(gameState.fireSignal('land', 400)).toBe('bridge');
    expect(gameState.swapWiring()).toBe('A');
    gameState.fireBothSignals(500);
    expect(gameState.isBridgeActive(501) && gameState.isStunActive(501)).toBe(true);
  });
  it('rolls back failed attempts without refunding lives, and preserves prior level score', () => {
    gameState.startRun('1-1');
    gameState.addCoin();
    gameState.addScore(100);
    gameState.startLevel('1-2');
    const token = gameState.attemptToken;
    gameState.addCoin();
    gameState.addScore(200);
    gameState.loseLife();
    gameState.startLevel('1-2');
    expect([gameState.coins, gameState.score, gameState.levelCoins, gameState.lives]).toEqual([
      1, 110, 0, 2,
    ]);
    expect(gameState.attemptToken).toBeGreaterThan(token);
  });
  it('restores checkpoint rewards once and full restart clears the bank', () => {
    gameState.startRun('1-1');
    gameState.addCoin();
    gameState.collected.add('coin:7:13');
    gameState.setCheckpoint('1-1', 100, 200);
    gameState.addCoin();
    gameState.collected.add('coin:10:13');
    gameState.startLevel('1-1');
    expect([gameState.coins, gameState.score, gameState.levelCoins]).toEqual([1, 10, 1]);
    expect([...gameState.collected]).toEqual(['coin:7:13']);
    gameState.clearCheckpoint();
    gameState.startLevel('1-1');
    expect([gameState.coins, gameState.score, gameState.levelCoins]).toEqual([0, 0, 0]);
    expect(gameState.collected.size).toBe(0);
  });
});

describe('reachability and AI', () => {
  it('bridges a wide pit without mutating input', () => {
    const raw = buildOfflineArchitectStage(101);
    raw.objects = raw.objects!.filter((o) => o.type !== 'bridge.relay');
    raw.map[15] = '#'.repeat(8) + '.'.repeat(15) + '#'.repeat(29);
    raw.map[16] = raw.map[15];
    const before = JSON.stringify(raw);
    const result = verifyAndRepairLevel(raw);
    expect(result.repaired).toBe(true);
    expect(result.notes.some((n) => n.includes('wide floor gap'))).toBe(true);
    expect(result.level.objects!.filter((o) => o.type === 'bridge.relay').length).toBeGreaterThan(
      1,
    );
    expect(validateLevel(result.level).errors).toEqual([]);
    expect(hasReachableGoal(result.level)).toBe(true);
    expect(JSON.stringify(raw)).toBe(before);
  });
  it('detects a blocking wall and repairs the lower lane', () => {
    const raw = buildOfflineArchitectStage(101);
    raw.map = raw.map.map((row) => row.slice(0, 25) + '#' + row.slice(26));
    expect(hasReachableGoal(raw)).toBe(false);
    const repaired = verifyAndRepairLevel(raw);
    expect(repaired.notes.some((n) => n.includes('safe lower route'))).toBe(true);
    expect(hasReachableGoal(repaired.level)).toBe(true);
  });
  it.each([101, 102, 103, 104, 105])(
    'composes a valid deterministic reachable map for seed %i',
    (seed) => {
      const level = buildOfflineArchitectStage(seed);
      expect(level).toEqual(buildOfflineArchitectStage(seed));
      expect(validateLevel(level)).toEqual({ errors: [], warnings: [] });
      expect(hasReachableGoal(level)).toBe(true);
    },
  );
  it('falls back and registers a stage when the gateway fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const level = await launchArchitectStage(103);
    expect(level).toEqual(buildOfflineArchitectStage(103));
    expect(getLevel('ai-architect')).toEqual(level);
    expect(gameState.aiMode).toBe('offline');
  });
  it('uses validated live output', async () => {
    const output = buildOfflineArchitectStage(104);
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue({
          ok: true,
          json: async () => ({ choices: [{ message: { content: JSON.stringify(output) } }] }),
        }),
    );
    const level = await launchArchitectStage(104);
    expect(validateLevel(level).errors).toEqual([]);
    expect(gameState.aiMode).toBe('live');
  });
  it('rejects malformed output and bounds an unresponsive gateway to three seconds', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );
    const request = launchArchitectStage(105);
    await vi.advanceTimersByTimeAsync(3000);
    expect((await request).id).toBe('ai-architect');
    expect(gameState.aiMode).toBe('offline');
    expect(await withTimeout(Promise.reject(new Error('bad')))).toBeNull();
  });
  it('ignores NPC output from an old attempt', async () => {
    let resolve!: (response: unknown) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise((r) => {
            resolve = r;
          }),
      ),
    );
    const setLines = vi.fn();
    const scene = {
      groups: { npcs: { getChildren: () => [{ active: true, setLines }] } },
      levelDef: { name: 'Test', id: '1-1' },
      scene: { isActive: () => true },
    } as unknown as GameScene;
    enhanceObservatoryNpc(scene, gameState.attemptToken);
    gameState.attemptToken++;
    resolve({ ok: true, json: async () => ({ choices: [{ message: { content: 'Old hint' } }] }) });
    await new Promise((r) => setTimeout(r, 0));
    expect(setLines).not.toHaveBeenCalled();
  });
});
