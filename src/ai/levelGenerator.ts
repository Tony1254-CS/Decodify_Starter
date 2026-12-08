import { askJson } from '@/ai/client';
import { normalizeThemeName } from '@/config/theme';
import { registerLevel } from '@/levels/worlds';
import { seededRandom } from '@/utils/math';
import { assertValidLevel, validateLevel } from '@/utils/validateLevel';
import type { LevelDef, SpawnSpec, ThemeName } from '@/types';

export const AI_STAGE_ID = 'ai-bonus';

export type AiStageStyle = 'speedrun' | 'rush' | 'parkour' | 'boss';

const ALLOWED_MAP_CHARS = new Set(['.', '#', '=', '^', 'S']);
const ALLOWED_ENEMY_TYPES = new Set([
  'enemy.walker',
  'enemy.drone',
  'enemy.bomber',
  'enemy.charger',
  'enemy.guardian',
]);
const ALLOWED_OBJECT_TYPES = new Set([
  'coin',
  'collectible.shard',
  ...ALLOWED_ENEMY_TYPES,
  'object.checkpoint',
  'platform.moving',
  'npc.mentor',
  'goal',
]);

const DEFAULT_LEGEND: LevelDef['legend'] = {
  '#': 'solid',
  '=': 'oneway',
  '^': 'spike',
  S: 'spring',
};

const REMIX_TITLES: Record<ThemeName, string[]> = {
  meadow: ['Sunburst Sprint', 'Emerald Canopy', 'Breeze Crossing'],
  dusk: ['Twilight Relay', 'Amber Overpass', 'Duskwalker Ridge'],
  cave: ['Echoing Abyss', 'Violet Shaft', 'Hollow Circuit'],
  crystal: ['Prism Nexus', 'Crystal Cascade', 'Shard Sanctuary'],
  cyber: ['Neon Overclock', 'Vector Spire', 'Firewall Dash'],
  core: ['Thermal Breach', 'Reactor Surge', 'Pulse Chamber'],
};

const STYLE_DIRECTIVES: Record<AiStageStyle, string> = {
  speedrun:
    'Mode SPEEDRUN: include 3 wide gaps (width 5-6) at varied x positions, 2 springs, 3 shards over gaps, and fast low platforms. Avoid clustering.',
  rush: 'Mode ENEMY RUSH: include 2 stone step pillars (height 2-3), 1-2 narrow gaps (width 4), and 5 varied enemies (include enemy.bomber, enemy.charger, enemy.drone, enemy.walker).',
  parkour:
    'Mode SKY PARKOUR: use height 20 (floor row 18), 3 wide chasm gaps, 5 elevated platforms at y=8..13, 2 tall wall-jump pillars (height 5-7), 3 springs, and 3 aerial shards.',
  boss: 'Mode BOSS ARENA: include a wide flat arena at x=34..54 with 2 elevated platforms at y=10, an enemy.guardian at x=44, plus 1 enemy.bomber and 1 enemy.charger earlier.',
};

const LEVEL_BLUEPRINT_SYSTEM = `You design 2D platformer levels for "Decodify". Think briefly and output one compact raw JSON object immediately (no markdown):
{
  "name": string (creative 2-3 word title),
  "hint": string (<= 11 words),
  "gaps": [{ "start": number, "width": number }],
  "pillars": [{ "x": number, "height": number, "width": number }],
  "platforms": [{ "x": number, "y": number, "width": number }],
  "springs": number[],
  "spikes": number[],
  "enemies": [{ "type": "enemy.walker"|"enemy.drone"|"enemy.bomber"|"enemy.charger"|"enemy.guardian", "x": number, "y": number }],
  "shards": [{ "x": number, "y": number }],
  "npcLines": [string, string, string]
}
Grid rules: width=60. Keep x=0..7 clear for spawn and x=53..59 solid for the goal.`;

export interface GeneratedStageResult {
  level: LevelDef;
  source: 'ai' | 'offline';
  style: AiStageStyle;
}

interface LevelBlueprint {
  name?: unknown;
  hint?: unknown;
  gaps?: unknown;
  pillars?: unknown;
  platforms?: unknown;
  springs?: unknown;
  spikes?: unknown;
  enemies?: unknown;
  shards?: unknown;
  npcLines?: unknown;
}

/**
 * Compile a compact semantic AI Blueprint into a playable, validated `LevelDef`
 * tailored to the selected `AiStageStyle`.
 */
export function compileBlueprintToLevel(
  raw: unknown,
  fallbackTheme: ThemeName = 'cyber',
  style: AiStageStyle = 'speedrun',
): LevelDef | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const bp = raw as LevelBlueprint;
  if (typeof bp.name !== 'string' || bp.name.trim() === '') return null;

  const width = 62;
  const height = style === 'parkour' ? 20 : 16;
  const floorRow = height - 2;
  const subRow = height - 1;
  const standRow = floorRow - 1;
  const grid = Array.from({ length: height }, () => Array.from({ length: width }, () => '.'));

  // Parse gaps (keep spawn 0..8 and goal 53..61 solid; boss arena 36..54 solid)
  const gapMask = new Set<number>();
  const parsedGaps: Array<{ start: number; width: number }> = [];
  if (Array.isArray(bp.gaps)) {
    const maxGapEnd = style === 'boss' ? 33 : 51;
    for (const g of bp.gaps.slice(0, 4)) {
      if (typeof g !== 'object' || g === null) continue;
      const rec = g as { start?: unknown; width?: unknown };
      if (typeof rec.start !== 'number' || typeof rec.width !== 'number') continue;
      const start = Math.max(10, Math.min(maxGapEnd - 4, Math.floor(rec.start)));
      const w = Math.max(4, Math.min(6, Math.floor(rec.width)));
      const end = Math.min(maxGapEnd, start + w);
      if (parsedGaps.some((prev) => start < prev.start + prev.width + 3 && end + 3 > prev.start)) {
        continue;
      }
      parsedGaps.push({ start, width: end - start });
      for (let x = start; x < end; x++) gapMask.add(x);
    }
  }

  // Ensure mode-appropriate gaps if LLM omitted them in speedrun/parkour
  if (parsedGaps.length === 0 && (style === 'speedrun' || style === 'parkour')) {
    const fallbackGaps = [
      { start: 15, width: 5 },
      { start: 32, width: 6 },
    ];
    for (const g of fallbackGaps) {
      parsedGaps.push(g);
      for (let x = g.start; x < g.start + g.width; x++) gapMask.add(x);
    }
  }

  for (let x = 0; x < width; x++) {
    if (!gapMask.has(x)) {
      grid[floorRow][x] = '#';
      grid[subRow][x] = '#';
    }
  }

  // Stone pillars / step bunkers / wall-jump towers
  if (Array.isArray(bp.pillars)) {
    for (const pil of bp.pillars.slice(0, 4)) {
      if (typeof pil !== 'object' || pil === null) continue;
      const rec = pil as { x?: unknown; height?: unknown; width?: unknown };
      if (typeof rec.x !== 'number') continue;
      const px = Math.max(9, Math.min(style === 'boss' ? 32 : 50, Math.floor(rec.x)));
      const ph = Math.max(
        1,
        Math.min(
          style === 'parkour' ? 7 : 3,
          Math.floor(typeof rec.height === 'number' ? rec.height : 2),
        ),
      );
      const pw = Math.max(
        1,
        Math.min(3, Math.floor(typeof rec.width === 'number' ? rec.width : 1)),
      );
      for (let dx = 0; dx < pw; dx++) {
        const col = px + dx;
        if (col >= width - 6 || gapMask.has(col)) continue;
        for (let dy = 0; dy < ph; dy++) {
          const r = standRow - dy;
          if (r >= 4) grid[r][col] = '#';
        }
      }
    }
  }

  const objects: SpawnSpec[] = [];

  // One-way platforms + coin arcs above them
  if (Array.isArray(bp.platforms)) {
    for (const p of bp.platforms.slice(0, 7)) {
      if (typeof p !== 'object' || p === null) continue;
      const rec = p as { x?: unknown; y?: unknown; width?: unknown };
      if (typeof rec.x !== 'number' || typeof rec.y !== 'number') continue;
      const px = Math.max(8, Math.min(52, Math.floor(rec.x)));
      const py = Math.max(6, Math.min(floorRow - 3, Math.floor(rec.y)));
      const pw =
        typeof rec.width === 'number' ? Math.max(3, Math.min(6, Math.floor(rec.width))) : 4;
      for (let dx = 0; dx < pw && px + dx < width - 5; dx++) {
        if (grid[py][px + dx] === '.') grid[py][px + dx] = '=';
        if (dx > 0 && dx < pw - 1 && grid[py - 1][px + dx] === '.') {
          objects.push({ type: 'coin', x: px + dx, y: py - 1 });
        }
      }
    }
  }

  if (style === 'boss') {
    // Guarantee tactical arena platforms above CoreGuardian
    for (let x = 40; x < 44; x++) grid[floorRow - 4][x] = '=';
    for (let x = 48; x < 52; x++) grid[floorRow - 4][x] = '=';
  }

  // Springs & spikes on open solid floor tiles
  if (Array.isArray(bp.springs)) {
    for (const sx of bp.springs.slice(0, 4)) {
      if (typeof sx !== 'number' || !Number.isFinite(sx)) continue;
      const col = Math.max(9, Math.min(52, Math.floor(sx)));
      if (!gapMask.has(col) && grid[standRow][col] === '.') grid[standRow][col] = 'S';
    }
  }

  if (Array.isArray(bp.spikes)) {
    for (const kx of bp.spikes.slice(0, 5)) {
      if (typeof kx !== 'number' || !Number.isFinite(kx)) continue;
      const col = Math.max(10, Math.min(51, Math.floor(kx)));
      if (!gapMask.has(col) && grid[standRow][col] === '.') grid[standRow][col] = '^';
    }
  }

  // Moving platforms across wide gaps
  for (const g of parsedGaps.slice(0, 2)) {
    if (g.width >= 5) {
      objects.push({
        type: 'platform.moving',
        x: g.start,
        y: standRow,
        dx: Math.max(2, g.width - 2),
        dy: 0,
        speed: style === 'speedrun' ? 105 : 90,
      });
    }
  }

  // Checkpoint before the back half / boss arena
  const cpCandidates = style === 'boss' ? [34, 35, 33, 32] : [30, 31, 29, 32, 28];
  const cpCol = cpCandidates.find((c) => !gapMask.has(c) && grid[standRow][c] === '.');
  if (cpCol !== undefined) {
    objects.push({ type: 'object.checkpoint', x: cpCol, y: standRow });
  }

  // Shards
  if (Array.isArray(bp.shards)) {
    for (const sh of bp.shards.slice(0, 4)) {
      if (typeof sh !== 'object' || sh === null) continue;
      const rec = sh as { x?: unknown; y?: unknown };
      if (typeof rec.x !== 'number' || typeof rec.y !== 'number') continue;
      const sx = Math.max(8, Math.min(54, rec.x));
      const sy = Math.max(5, Math.min(standRow - 1, rec.y));
      objects.push({ type: 'collectible.shard', x: sx, y: sy });
    }
  }

  // Enemies
  let hasBoss = false;
  if (Array.isArray(bp.enemies)) {
    for (const en of bp.enemies.slice(0, 6)) {
      if (typeof en !== 'object' || en === null) continue;
      const rec = en as { type?: unknown; x?: unknown; y?: unknown };
      if (typeof rec.type !== 'string' || !ALLOWED_ENEMY_TYPES.has(rec.type)) continue;
      if (typeof rec.x !== 'number' || typeof rec.y !== 'number') continue;

      if (rec.type === 'enemy.guardian') {
        if (hasBoss) continue;
        hasBoss = true;
        objects.push({ type: 'enemy.guardian', x: 46, y: standRow, range: 4 });
        continue;
      }

      const aerial = rec.type === 'enemy.drone' || rec.type === 'enemy.bomber';
      const ex = Math.max(10, Math.min(52, Math.round(rec.x)));
      const ey = aerial ? Math.max(5, Math.min(standRow - 4, rec.y)) : standRow;

      if (!aerial && (gapMask.has(ex) || grid[standRow][ex] !== '.')) continue;
      objects.push({
        type: rec.type,
        x: ex,
        y: ey,
        ...(aerial ? { range: 2.5 } : {}),
      });
    }
  }

  if (style === 'boss' && !hasBoss) {
    objects.push({ type: 'enemy.guardian', x: 46, y: standRow, range: 4 });
  }

  const npcLines = Array.isArray(bp.npcLines)
    ? bp.npcLines.filter((l): l is string => typeof l === 'string' && l.trim() !== '').slice(0, 3)
    : [];

  objects.push({
    type: 'npc.mentor',
    x: 5,
    y: standRow,
    name: 'AI Architect',
    lines:
      npcLines.length > 0
        ? npcLines
        : [`Welcome to ${bp.name.trim()}!`, 'Watch for Drones and grab Data Shards!'],
  });

  if (!objects.some((o) => o.type === 'coin')) {
    objects.push({ type: 'coin', x: 8, y: standRow }, { type: 'coin', x: 9, y: standRow });
  }

  objects.push({ type: 'goal', x: width - 3, y: standRow });

  const level: LevelDef = {
    id: AI_STAGE_ID,
    world: 2,
    name: bp.name.trim().slice(0, 28),
    theme: fallbackTheme,
    playerStart: { x: 2, y: standRow - 1 },
    legend: { ...DEFAULT_LEGEND },
    map: grid.map((r) => r.join('')),
    objects,
    hint:
      typeof bp.hint === 'string' && bp.hint.trim().length > 0
        ? bp.hint.trim().slice(0, 90)
        : undefined,
  };

  const { errors } = validateLevel(level, AI_STAGE_ID);
  return errors.length === 0 ? level : null;
}

/**
 * Sanitize an untrusted full-map LLM level payload into a safe, rectangular `LevelDef`.
 */
export function sanitizeGeneratedLevel(
  raw: unknown,
  fallbackTheme: ThemeName = 'cyber',
): LevelDef | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.map) || obj.map.length < 10) return null;

  const rawRows = obj.map.filter((r): r is string => typeof r === 'string');
  if (rawRows.length < 10) return null;

  const height = Math.min(24, rawRows.length);
  const width = Math.max(36, Math.min(84, rawRows[0].length));

  const map = rawRows.slice(0, height).map((row) => {
    const clean = [...row]
      .slice(0, width)
      .map((ch) => (ALLOWED_MAP_CHARS.has(ch) ? ch : '.'))
      .join('');
    return clean.padEnd(width, '.');
  });

  const floorRow = height - 2;
  const subRow = height - 1;
  const setChar = (rowIdx: number, colIdx: number, ch: string): void => {
    if (rowIdx < 0 || rowIdx >= height || colIdx < 0 || colIdx >= width) return;
    const row = map[rowIdx];
    map[rowIdx] = row.slice(0, colIdx) + ch + row.slice(colIdx + 1);
  };

  for (let x = 0; x < 6; x++) {
    setChar(floorRow, x, '#');
    setChar(subRow, x, '#');
  }
  for (let x = width - 6; x < width; x++) {
    setChar(floorRow, x, '#');
    setChar(subRow, x, '#');
  }

  const rawStart = obj.playerStart as { x?: unknown; y?: unknown } | undefined;
  const startX =
    typeof rawStart?.x === 'number' && Number.isFinite(rawStart.x)
      ? Math.max(1, Math.min(5, Math.floor(rawStart.x)))
      : 2;
  const startY = Math.max(1, floorRow - 2);
  setChar(startY, startX, '.');

  const objects: SpawnSpec[] = [];
  let hasGoal = false;

  if (Array.isArray(obj.objects)) {
    for (const item of obj.objects) {
      if (typeof item !== 'object' || item === null) continue;
      const spec = item as Record<string, unknown>;
      if (typeof spec.type !== 'string' || !ALLOWED_OBJECT_TYPES.has(spec.type)) continue;
      if (typeof spec.x !== 'number' || typeof spec.y !== 'number') continue;
      if (!Number.isFinite(spec.x) || !Number.isFinite(spec.y)) continue;

      const x = Math.max(1, Math.min(width - 2, spec.x));
      const y = Math.max(1, Math.min(floorRow - 1, spec.y));

      if (spec.type === 'goal') {
        if (hasGoal) continue;
        hasGoal = true;
        objects.push({ type: 'goal', x: width - 3, y: floorRow - 1 });
        continue;
      }

      objects.push({ ...spec, type: spec.type, x, y });
    }
  }

  if (!hasGoal) {
    objects.push({ type: 'goal', x: width - 3, y: floorRow - 1 });
  }

  const theme = normalizeThemeName(typeof obj.theme === 'string' ? obj.theme : fallbackTheme);
  const name =
    typeof obj.name === 'string' && obj.name.trim().length > 0
      ? obj.name.trim().slice(0, 28)
      : `AI ${theme.toUpperCase()} Remix`;

  const candidate: LevelDef = {
    id: AI_STAGE_ID,
    world: 2,
    name,
    theme,
    playerStart: { x: startX, y: startY },
    legend: { ...DEFAULT_LEGEND },
    map,
    objects,
    hint:
      typeof obj.hint === 'string' && obj.hint.trim().length > 0
        ? obj.hint.trim().slice(0, 90)
        : undefined,
  };

  const { errors } = validateLevel(candidate, AI_STAGE_ID);
  return errors.length === 0 ? candidate : null;
}

/**
 * Deterministic procedural fallback stage generator tailored by theme and style.
 */
export function buildProceduralRemixLevel(
  theme: ThemeName = 'cyber',
  seed = Date.now(),
  style: AiStageStyle = 'speedrun',
): LevelDef {
  const rand = seededRandom(seed);
  const width = 62;
  const height = style === 'parkour' ? 20 : 16;
  const floorRow = height - 2;
  const standRow = floorRow - 1;
  const grid = Array.from({ length: height }, () => Array.from({ length: width }, () => '.'));

  const gap1Start = 14 + Math.floor(rand() * 3);
  const gap1End = gap1Start + (style === 'speedrun' ? 6 : 5);
  const gap2Start = style === 'boss' ? 23 : 33 + Math.floor(rand() * 3);
  const gap2End = gap2Start + (style === 'rush' ? 4 : 5);

  for (let x = 0; x < width; x++) {
    const inGap = (x >= gap1Start && x < gap1End) || (x >= gap2Start && x < gap2End);
    if (!inGap) {
      grid[floorRow][x] = '#';
      grid[floorRow + 1][x] = '#';
    }
  }

  for (let x = 10; x < 14; x++) grid[standRow - 3][x] = '=';
  for (let x = 25; x < 30; x++) grid[standRow - 4][x] = '=';
  for (let x = 42; x < 47; x++) grid[standRow - 4][x] = '=';

  if (style === 'parkour') {
    for (let x = 19; x < 23; x++) grid[standRow - 6][x] = '=';
    for (let x = 36; x < 41; x++) grid[standRow - 7][x] = '=';
    for (let dy = 0; dy < 5; dy++) grid[standRow - dy][29] = '#';
    grid[standRow][12] = 'S';
    grid[standRow][31] = 'S';
  } else if (style === 'rush') {
    grid[standRow][21] = '#';
    grid[standRow - 1][21] = '#';
    grid[standRow][40] = '#';
    grid[standRow - 1][40] = '#';
  }

  grid[standRow][23] = 'S';
  if (style !== 'boss') {
    grid[standRow][48] = '^';
    grid[standRow][49] = '^';
  }

  const titles = REMIX_TITLES[theme];
  const baseTitle = titles[Math.floor(rand() * titles.length)] ?? 'Remix Sector';
  const styleTag =
    style === 'rush' ? 'Rush' : style === 'parkour' ? 'Sky' : style === 'boss' ? 'Boss' : 'Sprint';
  const title = `${baseTitle} (${styleTag})`.slice(0, 28);

  const objects: SpawnSpec[] = [
    {
      type: 'npc.mentor',
      x: 5,
      y: standRow,
      name: 'Remix AI',
      lines: [
        `Mode: ${style.toUpperCase()} — ${title}!`,
        'Use Double Jump, Phase Dash, and Shards to clear the route.',
        style === 'boss' ? 'Stomp the Core Guardian 3 times!' : 'Reach the goal beacon!',
      ],
    },
    { type: 'coin', x: 11, y: standRow - 4 },
    { type: 'coin', x: 12, y: standRow - 4 },
    { type: 'collectible.shard', x: gap1Start + 2.5, y: standRow - 3 },
    { type: 'coin', x: 26, y: standRow - 5 },
    { type: 'coin', x: 27, y: standRow - 5 },
    { type: 'coin', x: 28, y: standRow - 5 },
    { type: 'object.checkpoint', x: style === 'boss' ? 34 : 31, y: standRow },
    { type: 'collectible.shard', x: gap2Start + 2.5, y: standRow - 3.5 },
    { type: 'coin', x: 43, y: standRow - 5 },
    { type: 'coin', x: 44, y: standRow - 5 },
    { type: 'coin', x: 45, y: standRow - 5 },
    { type: 'platform.moving', x: gap2Start, y: standRow, dx: 3, dy: 0, speed: 94 },
    { type: 'enemy.walker', x: 13, y: standRow },
    { type: 'enemy.drone', x: gap1Start + 2.5, y: standRow - 5, range: 2.5 },
    ...(style === 'boss'
      ? [
          { type: 'enemy.bomber', x: 29, y: standRow - 5, range: 2.5 },
          { type: 'enemy.guardian', x: 46, y: standRow, range: 4 },
        ]
      : style === 'rush'
        ? [
            { type: 'enemy.bomber', x: 27, y: standRow - 6, range: 2.5 },
            { type: 'enemy.bomber', x: 44, y: standRow - 6, range: 2.5 },
            { type: 'enemy.charger', x: 52, y: standRow },
          ]
        : [
            { type: 'enemy.bomber', x: 44, y: standRow - 6, range: 2.5 },
            { type: 'enemy.charger', x: 52, y: standRow },
          ]),
    { type: 'goal', x: 59, y: standRow },
  ];

  const level: LevelDef = {
    id: AI_STAGE_ID,
    world: 2,
    name: title,
    theme,
    playerStart: { x: 2, y: standRow - 1 },
    legend: { ...DEFAULT_LEGEND },
    map: grid.map((row) => row.join('')),
    objects,
  };

  assertValidLevel(level, AI_STAGE_ID);
  return level;
}

/**
 * Generate an AI bonus stage via the configured OpenAI-compatible gateway,
 * retrying once on validation failure and falling back gracefully to
 * a playable procedural remix stage if offline.
 */
export async function generateAiStage(
  theme: ThemeName = 'cyber',
  style: AiStageStyle = 'speedrun',
): Promise<GeneratedStageResult> {
  const variation = Math.floor(Math.random() * 9000) + 1000;
  const prompt = `Variation #${variation}: Design a unique Decodify bonus stage for theme "${theme}".\n${STYLE_DIRECTIVES[style]}`;
  let retryNote = '';

  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await askJson<unknown>(
      prompt + retryNote,
      (val): val is unknown => typeof val === 'object' && val !== null,
      { system: LEVEL_BLUEPRINT_SYSTEM, temperature: 0.9, maxTokens: 4096 },
    );

    if (!raw) break;

    const compiled =
      compileBlueprintToLevel(raw, theme, style) ?? sanitizeGeneratedLevel(raw, theme);
    if (compiled) {
      registerLevel(compiled);
      return { level: compiled, source: 'ai', style };
    }

    retryNote =
      '\nPrevious JSON was incomplete. Include "name", "gaps", "platforms", "enemies", and "shards".';
  }

  const fallback = buildProceduralRemixLevel(theme, Date.now(), style);
  registerLevel(fallback);
  return { level: fallback, source: 'offline', style };
}
