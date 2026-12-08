import type { LevelDef } from '@/types';

export type MasteryRank = 'S' | 'A' | 'B';

/**
 * Count the total coins obtainable in a level (`coin` = 1, `collectible.shard` = 3).
 */
export function maxCoinsInLevel(level: LevelDef): number {
  let total = 0;
  for (const obj of level.objects ?? []) {
    if (obj.type === 'coin') total += 1;
    else if (obj.type === 'collectible.shard') total += 3;
  }
  return total;
}

/**
 * Compute mastery rank for a completed level from collected vs available coins.
 */
export function computeLevelRank(coins: number, maxCoins: number): MasteryRank {
  if (maxCoins <= 0) return 'S';
  if (coins >= maxCoins) return 'S';
  if (coins / maxCoins >= 0.6) return 'A';
  return 'B';
}
