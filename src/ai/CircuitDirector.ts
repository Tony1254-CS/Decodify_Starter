import { askJson, askLines } from '@/ai/client';
import { registerLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { seededRandom } from '@/utils/math';
import { validateLevel } from '@/utils/validateLevel';
import { verifyAndRepairLevel } from '@/utils/verifyReachability';
import type { Npc } from '@/entities/Npc';
import type { GameScene } from '@/scenes/GameScene';
import type { LevelDef, SpawnSpec } from '@/types';

export type ArchitectMode = 'relay-lab' | 'parasite-hunt' | 'warden-arena';

const MODE_DETAILS: Record<ArchitectMode, { title: string; rule: string }> = {
  'relay-lab': { title: 'Relay Lab', rule: 'Build around relay bridges and safe wire swaps.' },
  'parasite-hunt': { title: 'Signal Parasite', rule: 'Include one enemy.parasite before the goal and teach its STUN counter.' },
  'warden-arena': { title: 'Warden Arena', rule: 'Include one checkpoint and one enemy.warden before the goal.' },
};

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
  if (
    typeof v.name !== 'string' ||
    !Array.isArray(v.map) ||
    v.map.length < 15 ||
    v.map.length > 17 ||
    !v.map.every((row) => typeof row === 'string') ||
    !v.map.every((row) => row.length === v.map![0].length) ||
    v.map[0].length < 40 ||
    v.map[0].length > 64 ||
    !Array.isArray(v.objects) ||
    v.objects.length > 80 ||
    typeof v.playerStart !== 'object' ||
    v.playerStart === null
  ) {
    return false;
  }
  return validateLevel(value).errors.length === 0;
}

/**
 * Deterministic offline fallback stage generator for the AI Circuit Architect.
 * Produces a validated, reachable 56x17 Observatory stage for any seed.
 */
export function buildOfflineArchitectStage(seed: number, mode: ArchitectMode = 'relay-lab'): LevelDef {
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

  if (mode === 'parasite-hunt') objects.push({ type: 'enemy.parasite', x: 45, y: 12 });
  if (mode === 'warden-arena') {
    objects.push({ type: 'checkpoint', x: 42, y: 14 });
    objects.push({ type: 'enemy.warden', x: 48, y: 14, range: 2 });
  }

  const raw: LevelDef = {
    id: 'ai-architect',
    world: 2,
    name: `${MODE_DETAILS[mode].title} #${seed}`,
    theme: 'cyber',
    playerStart: { x: 2, y: 14 },
    legend: { '#': 'solid', '=': 'oneway', '^': 'spike', S: 'spring' },
    hint: mode === 'parasite-hunt'
      ? 'Signal Parasite learns repeated jumps. Read its warning, vary your pulse, or STUN it.'
      : mode === 'warden-arena'
        ? 'Reach the checkpoint, route a STUN pulse, and stomp the Warden three times.'
        : `Relay Lab #${seed} · Offline ROM ready. Press E to swap wires!`,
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
  mode: ArchitectMode = 'relay-lab',
): Promise<{ level: LevelDef; source: 'live' | 'offline' }> {
  {
    const prompt =
      `Create one original, fair Signal Observatory challenge for Decodify (seed ${seed}, mode ${MODE_DETAILS[mode].title}). ` +
      `Return one LevelDef JSON object only. Use exactly 56 columns and 17 rows, ` +
      `"#" as solid ground, "=" as one-way platforms, and spawn at {"x":2,"y":14}. ` +
      `Ground rows 15-16 except for pits no wider than 5 tiles; bridge.relay modules ` +
      `must cover every wider gap. Place exactly one goal near the far right on safe ground. ` +
      `Available objects: coin, goal, bridge.relay, enemy.sentinel, enemy.warden, ` +
      `hazard.barrier, item.relay, checkpoint, npc.oracle, npc.ada, npc.keeper, platform.moving, enemy.parasite. ` +
      `Do not place a lethal hazard at the spawn or goal. Leave a safe route that teaches ` +
      `TAKEOFF/LAND wire routing and can be completed with the default movement settings. ` +
      `Mode rule: ${MODE_DETAILS[mode].rule}`;

    const candidate = await withBudget(
      askJson<LevelDef>(prompt, isLevelCandidate, {
        system:
          'Output strictly valid Decodify LevelDef JSON with equal-width rows, numeric in-bounds object coordinates, and no markdown.',
        temperature: 0.7,
        timeoutMs: 2800,
      }),
      3000,
    );

    if (candidate) {
      try {
        const endX = candidate.map[0].length;
        const authoredObjects = (candidate.objects ?? []).filter((object) => {
          if (mode === 'parasite-hunt') return object.type !== 'enemy.parasite';
          if (mode === 'warden-arena') return object.type !== 'enemy.warden' && object.type !== 'checkpoint';
          return true;
        });
        const normalized: LevelDef = {
          ...candidate,
          id: 'ai-architect',
          world: 2,
          theme: 'cyber',
          name: `${MODE_DETAILS[mode].title} · ${candidate.name}`,
          hint: mode === 'parasite-hunt'
            ? 'The Parasite studies repeated jumps. Read its warning, vary your pulse, or STUN it.'
            : mode === 'warden-arena'
              ? 'Reach the checkpoint, route a STUN pulse, and stomp the Warden three times.'
              : candidate.hint,
          objects: [
            ...authoredObjects,
            ...(mode === 'parasite-hunt' ? [{ type: 'enemy.parasite', x: Math.min(45, endX - 4), y: 12 }] : []),
            ...(mode === 'warden-arena' ? [{ type: 'checkpoint', x: Math.min(42, endX - 8), y: 14 }, { type: 'enemy.warden', x: Math.min(48, endX - 4), y: 14, range: 2 }] : []),
          ],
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

  const offlineLevel = buildOfflineArchitectStage(seed, mode);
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

  if (gameState.aiMode === 'idle') {
    gameState.setAiStatus('offline', '💾 OFFLINE ROM');
  }

  const prompt =
    `You are ${npc.npcName} in Decodify. The player is in "${scene.levelDef.name}" ` +
    `(deaths so far: ${gameState.deathsInLevel}, wire swaps: ${gameState.swapsInLevel}). ` +
    `Write 3 short helpful lines (max 12 words each) about using jump/land signals and E to swap wires.`;

  void withBudget(askLines(prompt, { timeoutMs: 2800 }), 3000).then((lines) => {
    if (token !== gameState.attemptToken || !npc.active || !scene.scene.isActive()) return;
    if (lines && lines.length > 0) {
      const bounded = lines.slice(0, 3).map((l) => l.slice(0, 80));
      npc.setLines(bounded);
      gameState.setAiStatus('live', '⚡ AI ORACLE LIVE');
    } else if (gameState.aiMode === 'idle') {
      gameState.setAiStatus('offline', '💾 OFFLINE ROM');
    }
  });
}
