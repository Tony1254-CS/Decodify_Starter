import { validateLevel } from '@/utils/validateLevel';
import type { LevelDef, SpawnSpec } from '@/types';

const DEFAULT_LEGEND: LevelDef['legend'] = {
  '#': 'solid',
  '=': 'oneway',
  '^': 'spike',
  S: 'spring',
};

/**
 * Verifies that a level (including AI-generated layouts) is structurally valid
 * and traversable, automatically bridging wide pits (> 4 tiles) with `bridge.relay`.
 */
export function verifyAndRepairLevel(raw: LevelDef): {
  level: LevelDef;
  repaired: boolean;
  notes: string[];
} {
  const notes: string[] = [];
  let repaired = false;

  const mapRows = Array.isArray(raw.map) ? [...raw.map] : [];
  const height = mapRows.length;
  const width = mapRows.reduce((max, row) => Math.max(max, row.length), 0);

  const normalizedMap = mapRows.map((row) => {
    if (row.length < width) {
      repaired = true;
      notes.push(`Padded short row to width ${width}`);
      return row.padEnd(width, '.');
    }
    return row;
  });

  const legend: LevelDef['legend'] = { ...DEFAULT_LEGEND, ...(raw.legend ?? {}) };
  const objects: SpawnSpec[] = Array.isArray(raw.objects)
    ? raw.objects.map((o) => ({ ...o }))
    : [];

  const grid = normalizedMap.map((r) => r.split(''));
  const floorRow = Math.max(1, height - 2);

  // Ensure playerStart sits on an empty tile above solid ground.
  const start = {
    x: Math.max(1, Math.min(width - 2, Math.floor(raw.playerStart?.x ?? 2))),
    y: Math.max(1, Math.min(height - 3, Math.floor(raw.playerStart?.y ?? floorRow - 1))),
  };
  if (grid[start.y]?.[start.x] === '#') {
    grid[start.y][start.x] = '.';
    repaired = true;
    notes.push('Cleared solid tile at playerStart');
  }
  if (grid[floorRow] && grid[floorRow][start.x] !== '#') {
    grid[floorRow][start.x] = '#';
    if (grid[floorRow + 1]) grid[floorRow + 1][start.x] = '#';
    repaired = true;
    notes.push('Added solid floor under playerStart');
  }

  // Scan floor row for wide pits (> 4 tiles) without a bridge/platform/spring.
  let pitStart = -1;
  const checkPit = (pitEndExclusive: number) => {
    if (pitStart < 0) return;
    const pitLen = pitEndExclusive - pitStart;
    if (pitLen > 4) {
      const hasBridge = objects.some(
        (obj) =>
          (obj.type === 'bridge.relay' ||
            obj.type === 'platform.moving' ||
            obj.type === 'item.relay') &&
          obj.x >= pitStart - 1 &&
          obj.x <= pitEndExclusive + 1,
      );
      const hasOnewayOrSpring = grid.some((row, y) => {
        if (y < floorRow - 4 || y > floorRow) return false;
        for (let x = pitStart; x < pitEndExclusive; x++) {
          if (row[x] === '=' || row[x] === 'S') return true;
        }
        return false;
      });
      if (!hasBridge && !hasOnewayOrSpring) {
        const midCol = Number(((pitStart + pitEndExclusive - 1) / 2).toFixed(1));
        objects.push({ type: 'bridge.relay', x: midCol, y: floorRow });
        repaired = true;
        notes.push(`Auto-bridged ${pitLen}-tile pit at x=${midCol}`);
      }
    }
    pitStart = -1;
  };

  for (let x = 0; x <= width; x++) {
    const solid = x < width && grid[floorRow]?.[x] === '#';
    if (!solid && pitStart < 0) pitStart = x;
    if (solid) checkPit(x);
  }

  // Ensure grounded objects sit on empty space above solid ground.
  const groundedTypes = new Set(['goal', 'checkpoint']);
  for (const obj of objects) {
    if (
      groundedTypes.has(obj.type) ||
      obj.type.startsWith('npc.') ||
      obj.type.startsWith('enemy.')
    ) {
      const ox = Math.max(1, Math.min(width - 2, Math.floor(obj.x)));
      const oy = Math.max(1, Math.min(floorRow - 1, Math.floor(obj.y)));
      if (grid[oy]?.[ox] === '#') {
        grid[oy][ox] = '.';
        repaired = true;
        notes.push(`Cleared solid tile at ${obj.type} (${ox},${oy})`);
      }
      if (oy === floorRow - 1 && grid[floorRow]?.[ox] !== '#') {
        grid[floorRow][ox] = '#';
        if (grid[floorRow + 1]) grid[floorRow + 1][ox] = '#';
        repaired = true;
        notes.push(`Added floor under ${obj.type} at x=${ox}`);
      }
    }
  }

  // Ensure at least one goal exists.
  if (!objects.some((o) => o.type === 'goal')) {
    const gx = Math.max(2, width - 3);
    const gy = floorRow - 1;
    if (grid[gy]) grid[gy][gx] = '.';
    if (grid[floorRow]) grid[floorRow][gx] = '#';
    if (grid[floorRow + 1]) grid[floorRow + 1][gx] = '#';
    objects.push({ type: 'goal', x: gx, y: gy });
    repaired = true;
    notes.push('Inserted missing goal');
  }

  const level: LevelDef = {
    ...raw,
    legend,
    playerStart: start,
    map: grid.map((r) => r.join('')),
    objects,
  };

  const { errors } = validateLevel(level, level.id || '<architect>');
  if (errors.length > 0) {
    throw new Error(`Invalid level after repair:\n${errors.join('\n')}`);
  }

  return { level, repaired, notes };
}
