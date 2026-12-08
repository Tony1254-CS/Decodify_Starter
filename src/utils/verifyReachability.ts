import { TUNING } from '@/config/physics';
import { validateLevel } from '@/utils/validateLevel';
import type { LevelDef, SpawnSpec } from '@/types';

interface Surface {
  x: number;
  y: number;
}
const ALLOWED_OBJECTS = new Set([
  'coin',
  'goal',
  'bridge.relay',
  'enemy.sentinel',
  'enemy.warden',
  'enemy.drone',
  'enemy.parasite',
  'enemy.walker',
  'hazard.barrier',
  'item.relay',
  'checkpoint',
  'npc.oracle',
  'npc.ada',
  'npc.keeper',
  'platform.moving',
]);

/** Bounded breadth-first search over standing surfaces and sampled jump arcs.
 * Uses current movement tuning, a 16x24 body and 120Hz collision samples.
 * Certifies geometry, not combat skill or every possible signal timing.
 */
export function hasReachableGoal(level: LevelDef): boolean {
  const tile = level.tileSize ?? 32;
  const width = level.map[0].length,
    height = level.map.length;
  const kind = (x: number, y: number) => level.legend[level.map[y]?.[x] ?? '.'];
  const surfaces: Surface[] = [];
  for (let y = 1; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (
        ['solid', 'oneway'].includes(kind(x, y)) &&
        !['solid', 'spike'].includes(kind(x, y - 1))
      ) {
        surfaces.push({ x: (x + 0.5) * tile, y: y * tile });
      }
    }
  // A normal relay is solid during BRIDGE; an inverted relay is solid outside
  // that pulse. Treat either as a possible landing surface because the player
  // controls pulse timing/wires (and a capacitor can fire both outputs).
  for (const bridge of level.objects ?? [])
    if (bridge.type === 'bridge.relay') {
      for (const offset of [-1, 0, 1])
        surfaces.push({ x: (bridge.x + 0.5 + offset) * tile, y: (bridge.y + 0.5) * tile - 9 });
    }
  const startX = (level.playerStart.x + 0.5) * tile,
    startY = (level.playerStart.y + 1) * tile;
  const start = surfaces.findIndex(
    (p) => Math.abs(p.x - startX) < tile && Math.abs(p.y - startY) < 12,
  );
  const goal = level.objects?.find((o) => o.type === 'goal');
  if (start < 0 || !goal) return false;
  const blocked = (x: number, feet: number): boolean => {
    for (const px of [x - 7, x + 7])
      for (const py of [feet - 23, feet - 12, feet - 1]) {
        const k = kind(Math.floor(px / tile), Math.floor(py / tile));
        if (k === 'solid' || k === 'spike') return true;
      }
    return x < 8 || x > width * tile - 8;
  };
  const visited = new Set<number>(),
    queue: number[] = [];
  // Flood each walkable component once, then spend arc simulation only on
  // jumps that could discover a new surface. Flat corridors need no arcs.
  const enqueue = (index: number): void => {
    if (visited.has(index)) return;
    visited.add(index);
    queue.push(index);
    const pending = [index];
    for (let h = 0; h < pending.length; h++) {
      const p = surfaces[pending[h]];
      surfaces.forEach((q, i) => {
        if (
          !visited.has(i) &&
          Math.abs(q.x - p.x) <= tile + 1 &&
          Math.abs(q.y - p.y) <= 9 &&
          !blocked(q.x, q.y)
        ) {
          visited.add(i);
          queue.push(i);
          pending.push(i);
        }
      });
    }
  };
  enqueue(start);
  for (let head = 0; head < queue.length; head++) {
    const p = surfaces[queue[head]];
    if (
      Math.abs(p.x - (goal.x + 0.5) * tile) < tile * 0.6 &&
      Math.abs(p.y - (goal.y + 1) * tile) < 18
    )
      return true;
    const maxRise = TUNING.jumpVelocity ** 2 / (2 * TUNING.gravity);
    const maxTravel = TUNING.maxRun * 1.2;
    if (
      !surfaces.some(
        (q, i) =>
          !visited.has(i) &&
          Math.abs(q.x - p.x) <= maxTravel &&
          q.y >= p.y - maxRise &&
          q.y <= p.y + tile * 6,
      )
    )
      continue;
    for (const direction of [-1, 0, 1]) {
      const startSpeeds = direction === 0 ? [0] : [0, direction * TUNING.maxRun];
      for (const initialVx of startSpeeds) {
        let x = p.x,
          feet = p.y,
          velocity = -TUNING.jumpVelocity,
          vx = initialVx;
        const dt = 1 / 120;
        for (let frame = 0; frame < 140; frame++) {
          vx = direction * Math.min(TUNING.maxRun, Math.abs(vx) + TUNING.airAccel * dt);
          x += vx * dt;
          const prevFeet = feet;
          velocity = Math.min(TUNING.maxFall, velocity + TUNING.gravity * dt);
          feet += velocity * dt;
          if (velocity > 0) {
            const landed = surfaces.findIndex(
              (q) => Math.abs(q.x - x) < tile * 0.5 && prevFeet <= q.y && feet >= q.y,
            );
            if (landed >= 0) {
              if (!blocked(x, surfaces[landed].y)) enqueue(landed);
              break;
            }
          }
          if (blocked(x, feet)) break;
          if (feet > height * tile) break;
        }
      }
    }
  }
  return false;
}

/** Normalize untrusted AI maps; repair geometry or provide a clear safe route. */
export function verifyAndRepairLevel(raw: LevelDef): {
  level: LevelDef;
  repaired: boolean;
  notes: string[];
} {
  const level = structuredClone(raw),
    notes: string[] = [];
  const width = Math.max(
    40,
    Math.min(64, Math.max(...level.map.slice(0, 17).map((r) => r.length), 40)),
  );
  const height = Math.max(15, Math.min(17, level.map.length));
  const floor = height - 2;
  const rows = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const char = level.map[y]?.[x] ?? '.';
      return ['#', '=', '^', 'S', '.'].includes(char) ? char : '.';
    }),
  );
  if (level.map.length !== height || level.map.some((r) => r.length !== width))
    notes.push('Normalized map dimensions.');
  level.legend = { '#': 'solid', '=': 'oneway', '^': 'spike', S: 'spring' };
  level.tileSize = 32;
  level.objects = (level.objects ?? [])
    .slice(0, 100)
    .filter(
      (o) =>
        ALLOWED_OBJECTS.has(o.type) &&
        Number.isFinite(o.x) &&
        Number.isFinite(o.y) &&
        o.x >= 0 &&
        o.y >= 0 &&
        o.x < width &&
        o.y < height,
    );
  const sx = Math.max(
    1,
    Math.min(width - 2, Math.floor(Number.isFinite(level.playerStart.x) ? level.playerStart.x : 2)),
  );
  level.playerStart = { x: sx, y: floor - 1 };
  rows[floor][sx] = '#';
  rows[floor - 1][sx] = '.';
  rows[floor - 2][sx] = '.';
  // Any unsupported span over four tiles receives enough 96px bridge modules
  // to cover its entire width; a single bridge cannot cover an arbitrary gap.
  for (let x = 0; x < width;) {
    if (rows[floor][x] === '#') {
      x++;
      continue;
    }
    const begin = x;
    while (x < width && rows[floor][x] !== '#') x++;
    if (x - begin <= 4) continue;
    const relaysInGap = level.objects.filter(
      (o) => o.type === 'bridge.relay' && o.x >= begin - 1 && o.x < x + 1 && o.y >= floor - 1 && o.y <= floor,
    ).sort((a, b) => a.x - b.x);
    let coveredTo = begin;
    for (const relay of relaysInGap) {
      const left = relay.x - 1.5;
      if (left > coveredTo + 1.75) break;
      coveredTo = Math.max(coveredTo, relay.x + 1.5);
    }
    if (coveredTo < x - 1.75) {
      for (let mid = begin + 1; mid < x; mid += 3) {
        const center = Math.min(mid, width - 2);
        const alreadyCovered = relaysInGap.some((relay) => Math.abs(relay.x - center) <= 3);
        if (!alreadyCovered) level.objects.push({ type: 'bridge.relay', x: center, y: floor - 1 });
      }
      notes.push(`Bridged wide floor gap at columns ${begin}-${x - 1}.`);
    }
  }
  const authoredGoal = level.objects.find((o) => o.type === 'goal');
  const gx = Math.max(1, Math.min(width - 2, Math.floor(authoredGoal?.x ?? width - 3)));
  level.objects = level.objects.filter((o) => o.type !== 'goal');
  level.objects.push({ type: 'goal', x: gx, y: floor - 1 });
  rows[floor][gx] = '#';
  rows[floor - 1][gx] = '.';
  rows[floor - 2][gx] = '.';
  level.map = rows.map((r) => r.join(''));
  if (!hasReachableGoal(level)) {
    // A bounded repair for walls/ceilings/pits that defeat the conservative
    // solver. Keep optional upper puzzles; supply a traversable lower lane.
    for (let x = Math.min(sx, gx); x <= Math.max(sx, gx); x++) {
      rows[floor][x] = '#';
      for (let y = floor - 4; y < floor; y++) rows[y][x] = '.';
    }
    level.map = rows.map((r) => r.join(''));
    level.objects = level.objects.filter((o) => !(o.type === 'hazard.barrier' && o.y >= floor - 2));
    notes.push('Opened a safe lower route after jump-arc BFS could not reach the goal.');
    if (!hasReachableGoal(level)) throw new Error('Reachability repair failed.');
  }
  // Never put an immediate lethal gate on a spawn or the exit.
  level.objects = level.objects.filter(
    (o) => o.type !== 'hazard.barrier' || (Math.abs(o.x - sx) > 2 && Math.abs(o.x - gx) > 2),
  );
  const validation = validateLevel(level);
  if (validation.errors.length || validation.warnings.length)
    throw new Error([...validation.errors, ...validation.warnings].join('\n'));
  return { level, repaired: JSON.stringify(level) !== JSON.stringify(raw), notes };
}
