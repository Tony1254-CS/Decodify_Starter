import { askJson, askLines } from '@/ai/client';
import { registerLevel } from '@/levels/worlds';
import { validateLevel } from '@/utils/validateLevel';
import { verifyAndRepairLevel } from '@/utils/verifyReachability';
import { seededRandom } from '@/utils/math';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';
import type { Npc } from '@/entities/Npc';
import type { LevelDef, SpawnSpec } from '@/types';

export async function withTimeout<T>(promise: Promise<T | null>, ms = 3000): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise.catch(() => null),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Seeded, bounded modules with safe approaches and recovery checkpoints. */
export function buildOfflineArchitectStage(seed: number): LevelDef {
  const random = seededRandom(seed),
    width = 52;
  const map = Array.from({ length: 17 }, (_, y) => Array<string>(width).fill(y >= 15 ? '#' : '.'));
  const objects: SpawnSpec[] = [
    {
      type: 'npc.oracle',
      x: 5,
      y: 14,
      name: 'Oracle',
      lines: [
        'The beacon remembers every jump.',
        'Jump: BRIDGE. Land: STUN. E swaps the wires.',
        'Collect a diamond to boost and fire both signals.',
      ],
    },
    { type: 'checkpoint', x: 27, y: 14 },
    { type: 'goal', x: 49, y: 14 },
  ];
  for (const x of [12, 32]) {
    const span = random() < 0.5 ? 3 : 4;
    for (let col = x; col < x + span; col++) {
      map[15][col] = '.';
      map[16][col] = '.';
    }
    objects.push(
      { type: 'bridge.relay', x: x + 1, y: 14 },
      { type: 'item.relay', x: x + 1, y: 11 },
    );
  }
  for (const x of [21, 42]) {
    objects.push({ type: 'enemy.sentinel', x, y: 14 }, { type: 'hazard.barrier', x: x + 2, y: 14 });
  }
  for (let x = 7; x < 48; x += 3) objects.push({ type: 'coin', x, y: 13 });
  const ledgeX = 17 + Math.floor(random() * 3);
  for (let x = ledgeX; x < ledgeX + 6; x++) map[10][x] = '=';
  objects.push({ type: 'item.relay', x: ledgeX + 2, y: 9 });
  return verifyAndRepairLevel({
    id: 'ai-architect',
    world: 2,
    name: `Circuit Architect #${seed}`,
    theme: random() > 0.5 ? 'cyber' : 'void',
    playerStart: { x: 2, y: 14 },
    legend: { '#': 'solid', '=': 'oneway', '^': 'spike', S: 'spring' },
    map: map.map((r) => r.join('')),
    objects,
    hint: 'AI Architect · Cyan bridges need a jump pulse. Pink gates need STUN. E swaps wires.',
  }).level;
}

function isBoundedLevel(value: unknown): value is LevelDef {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<LevelDef>;
  return (
    Array.isArray(v.map) &&
    v.map.length >= 15 &&
    v.map.length <= 17 &&
    v.map.every((r) => typeof r === 'string' && r.length >= 40 && r.length <= 64) &&
    Array.isArray(v.objects) &&
    v.objects.length <= 100 &&
    validateLevel(value).errors.length === 0
  );
}

const SYSTEM = `You compose a bounded Decodify Signal Observatory platformer level, never code.
Return JSON: {id:"ai-architect",world:2,name:string,theme:"cyber"|"void",tileSize:32,
playerStart:{x:2,y:14},legend:{"#":"solid","=":"oneway","^":"spike","S":"spring"},
map:string[17],objects:[{type:string,x:number,y:number,invert?:boolean,lines?:string[]}],hint:string}.
Map: exactly 52 columns, 17 rows. Empty '.', ground '#' at rows 15 and 16; spawn (2,14).
Exactly one goal at (49,14) over solid ground. Gaps at most 4 columns, with bridge.relay centered above each at y14.
Available objects: bridge.relay (96px wide timed bridge), enemy.sentinel (stun before stomping),
item.relay (both pulses and air boost), hazard.barrier (STUN disables), checkpoint, npc.oracle, coin, goal.
Jump fires BRIDGE; landing fires STUN; E swaps. Provide safe space to jump before gates and enemies.
At most 60 objects, keep all coordinates inside the map. Never put hazards at spawn or goal.`;

export async function launchArchitectStage(seed = (Date.now() % 900) + 100): Promise<LevelDef> {
  const generated = await withTimeout(
    askJson<LevelDef>(`Compose a fresh fair signal puzzle using seed ${seed}.`, isBoundedLevel, {
      system: SYSTEM,
      temperature: 0.7,
      timeoutMs: 3000,
    }),
    3000,
  );
  if (generated) {
    try {
      const { level } = verifyAndRepairLevel({
        ...generated,
        id: 'ai-architect',
        world: 2,
        theme: generated.theme === 'void' ? 'void' : 'cyber',
      });
      registerLevel(level);
      gameState.setAiStatus('live', 'AI ARCHITECT LIVE');
      return level;
    } catch {
      /* Malformed or unrepairable output uses the certified composer. */
    }
  }
  const level = buildOfflineArchitectStage(seed);
  registerLevel(level);
  gameState.setAiStatus('offline', `OFFLINE COMPOSER #${seed}`);
  return level;
}

export function enhanceObservatoryNpc(scene: GameScene, token: number): void {
  const npc = scene.groups.npcs.getChildren()[0] as Npc | undefined;
  if (!npc) return;
  const prompt = `Write two short friendly hint lines, max 85 characters each, no markup. Stage: ${scene.levelDef.name}. Swaps ${gameState.swapsInLevel}, jumps ${gameState.takeoffsInLevel}, deaths ${gameState.deathsInLevel}. Jump fires ${gameState.takeoffTarget}, landing fires ${gameState.landTarget}. Teach E rewiring, S drop or capacitor boosts. Never invent controls.`;
  void withTimeout(askLines(prompt, { timeoutMs: 3500 }), 3500).then((lines) => {
    if (token !== gameState.attemptToken || !npc.active || !scene.scene.isActive()) return;
    if (lines) {
      npc.setLines(lines.slice(0, 3).map((line) => line.slice(0, 110)));
      if (scene.levelDef.id !== 'ai-architect') gameState.setAiStatus('live', 'AI ORACLE LIVE');
    } else if (scene.levelDef.id !== 'ai-architect')
      gameState.setAiStatus('offline', 'OFFLINE ROM');
  });
}
