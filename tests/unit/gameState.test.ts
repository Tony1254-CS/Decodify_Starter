import { beforeEach, describe, expect, it } from 'vitest';
import { gameState } from '@/systems/GameState';

describe('GameState checkpoint reward bank', () => {
  beforeEach(() => gameState.reset());

  it('keeps pre-checkpoint rewards consumed and rolls post-checkpoint rewards back', () => {
    gameState.startRun('1-1');
    gameState.markRewardCollected('1-1:coin:8:14');
    gameState.addCoin();
    gameState.setCheckpoint('1-1', 400, 420);

    gameState.markRewardCollected('1-1:item.relay:29:10');
    gameState.addCoin();
    gameState.startLevel('1-1');

    expect(gameState.hasCollectedReward('1-1:coin:8:14')).toBe(true);
    expect(gameState.hasCollectedReward('1-1:item.relay:29:10')).toBe(false);
    expect(gameState.coins).toBe(1);
    expect(gameState.levelCoins).toBe(1);
  });

  it('clears the checkpoint bank on a manual restart and on level transition', () => {
    gameState.startRun('1-1');
    gameState.markRewardCollected('1-1:coin:8:14');
    gameState.setCheckpoint('1-1', 400, 420);
    gameState.clearCheckpoint();
    gameState.startLevel('1-1');
    expect(gameState.hasCollectedReward('1-1:coin:8:14')).toBe(false);

    gameState.markRewardCollected('1-1:enemy.sentinel:38:14');
    gameState.startLevel('1-2');
    expect(gameState.hasCollectedReward('1-1:enemy.sentinel:38:14')).toBe(false);
  });
});
