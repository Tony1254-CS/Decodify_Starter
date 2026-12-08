import type { LevelDef } from '@/types';

export type MasteryRank = 'S' | 'A' | 'B';

/** Relay capacitors are collectible and banked like coins, so count both. */
export function maxCollectiblesInLevel(level: LevelDef): number {
  return (level.objects ?? []).filter((object) => object.type === 'coin' || object.type === 'item.relay').length;
}

/** Rank a completed run by collectible completion without penalizing speed. */
export function computeMasteryRank(collected: number, available: number): MasteryRank {
  if (available <= 0 || collected >= available) return 'S';
  return collected / available >= 0.6 ? 'A' : 'B';
}
