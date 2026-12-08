import { askJson, askLines } from '@/ai/client';
import { registerLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { seededRandom } from '@/utils/math';
import { verifyAndRepairLevel } from '@/utils/verifyReachability';
import type { Npc } from '@/entities/Npc';
import type { GameScene } from '@/scenes/GameScene';
import type { LevelDef, SpawnSpec } from '@/types';

function isAiConfigured(): boolean {
  const env = import.meta.env as Record<string, unknown> | undefined;
  const base = env?.VITE_AI_BASE_URL;
  const key = env?.VITE_AI_API_KEY;
  return Boolean(
    (typeof base === 'string' && base.trim().length > 0) ||
      (typeof key === 'string' && key.trim().length > 0),
  );
}

async function withBudget<T>(promise: Promise<T | null>, budgetMs = 3000): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), budgetMs);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isLevelCandidate(value: unknown): value is LevelDef {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const v = value as Partial<LevelDef>;
  return (
    typeof v.name === 'string' &&
    Array.isArray(v.map) &&
    v.map.length >= 12 &&
    typeof v.playerStart === 'object' &&
    v.playerStart !== null
  );
}

/**
 * Deterministic offline fallback stage generator for the AI Circuit Architect.
 * Produces a validated, reachable 56x17 Observatory stage for any seed.
 */
export function buildOfflineArchitectStage(seed: number): LevelDef {
  const rand = seededRandom(seed);
  const width = 56;
  const height = 17;
  const pit1 = 15 + Math.floor(rand() * 3); // 15..17
  const pit2 = 34 + Math.floor(rand() * 3); // 34..36
  const pitLen = 5;

  const grid = Array.from({ length: height }, () => Array<string>(width).fill('.'));
  for (let x = 0; x < width; x++) {
    const inPit1 = x >= pit1 && x < pit1 + pitLen;
    const inPit2 = x >= pit2 && x < pit2 + pitLen;
    if (!inPit1 && !inPit2) {
      grid[15][x] = '#';
      grid[16][x] = '#';
    }
  }

  const barrierX = pit1 + pitLen + 6;
  grid[12][barrierX] = '#';
  for (let x = 23; x <= 26; x++) grid[11][x] = '=';

  const objects: SpawnSpec[] = [
    {
      type: 'npc.oracle',
      x: 5,
      y: 14,
      name: 'Oracle',
      lines: [
        `Circuit Architect #${seed} calibrated offline.`,
        'Jump for BRIDGE, land for STUN, press E to invert wires.',
      ],
    },
    { type: 'bridge.relay', x: pit1 + 2, y: 15, invert: false },
    { type: 'item.relay', x: pit1 + 2, y: 12 },
    { type: 'enemy.sentinel', x: pit1 - 4, y: 14 },
    { type: 'hazard.barrier', x: barrierX, y: 14 },
    { type: 'hazard.barrier', x: barrierX, y: 13 },
    { type: 'checkpoint', x: pit2 - 3, y: 14 },
    { type: 'bridge.relay', x: pit2 + 2, y: 15, invert: rand() > 0.5 },
    { type: 'item.relay', x: pit2 + 2, y: 11 },
    { type: 'enemy.sentinel', x: pit2 + pitLen + 5, y: 14 },
    { type: 'goal', x: 52, y: 14 },
  ];

  const coinXs = [7, 8, 9, pit1 + 1, pit1 + 3, 24, 25, pit2 + 1, pit2 + 3, 43, 44, 48, 49, 50];
  for (const cx of coinXs) {
    objects.push({ type: 'coin', x: cx, y: cx >= 23 && cx <= 26 ? 10 : 13 });
  }

  const raw: LevelDef = {
    id: 'ai-architect',
    world: 2,
    name: `Circuit Architect #${seed}`,
    theme: 'cyber',
    playerStart: { x: 2, y: 14 },
    legend: { '#': 'solid', '=': 'oneway', '^': 'spike', S: 'spring' },
    hint: `Circuit Architect #${seed} · Offline ROM ready. Press E to swap wires!`,
    map: grid.map((r) => r.join('')),
    objects,
  };

  return verifyAndRepairLevel(raw).level;
}

/**
 * Generates an Observatory challenge stage via LLM if available (3s budget),
 * falling back cleanly to `buildOfflineArchitectStage` when offline.
 */
export async function composeArchitectStage(
  seed = (Date.now() % 899) + 100,
): Promise<{ level: LevelDef; source: 'live' | 'offline' }> {
  if (isAiConfigured()) {
    const prompt =
      `Generate a 56x17 platformer level JSON for Decodify (seed ${seed}). ` +
      `Use "#" for solid floor on rows 15-16, "=" for one-way platforms, ` +
      `playerStart {"x":2,"y":14}, and objects using types: ` +
      `"bridge.relay", "enemy.sentinel", "item.relay", "hazard.barrier", "checkpoint", "coin", "goal".`;

    const candidate = await withBudget(
      askJson<LevelDef>(prompt, isLevelCandidate, {
        system: 'Output strictly valid Decodify LevelDef JSON. Rows must all have equal length.',
        temperature: 0.7,
      }),
      3000,
    );

    if (candidate) {
      try {
        const normalized: LevelDef = {
          ...candidate,
          id: 'ai-architect',
          world: 2,
          theme: 'cyber',
        };
        const { level } = verifyAndRepairLevel(normalized);
        registerLevel(level);
        gameState.setAiStatus('live', '⚡ AI ARCHITECT LIVE');
        return { level, source: 'live' };
      } catch {
        // Fall through to deterministic offline stage if LLM geometry is unusable.
      }
    }
  }

  const offlineLevel = buildOfflineArchitectStage(seed);
  registerLevel(offlineLevel);
  gameState.setAiStatus('offline', `💾 OFFLINE COMPOSER #${seed}`);
  return { level: offlineLevel, source: 'offline' };
}

/**
 * Enhances the first NPC in a level with reactive AI dialogue (3s budget)
 * while preserving authored fallback lines when offline or after scene change.
 */
export function enhanceObservatoryNpc(scene: GameScene, token: number): void {
  const npcs = scene.groups?.npcs?.getChildren() ?? [];
  const npc = npcs[0] as Npc | undefined;
  if (!npc) return;

  if (!isAiConfigured()) {
    if (gameState.aiMode === 'idle') {
      gameState.setAiStatus('offline', '💾 OFFLINE ROM');
    }
    return;
  }

  const prompt =
    `You are ${npc.npcName} in Decodify. The player is in "${scene.levelDef.name}" ` +
    `(deaths so far: ${gameState.deathsInLevel}, wire swaps: ${gameState.swapsInLevel}). ` +
    `Write 3 short helpful lines (max 12 words each) about using jump/land signals and E to swap wires.`;

  void withBudget(askLines(prompt), 3000).then((lines) => {
    if (token !== gameState.attemptToken || !npc.active) return;
    if (lines && lines.length > 0) {
      const bounded = lines.slice(0, 3).map((l) => l.slice(0, 80));
      npc.setLines(bounded);
      gameState.setAiStatus('live', '⚡ AI ORACLE LIVE');
    } else if (gameState.aiMode === 'idle') {
      gameState.setAiStatus('offline', '💾 OFFLINE ROM');
    }
  });
}
