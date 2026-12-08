import { beforeEach, describe, expect, it } from 'vitest';
import { gameState } from '@/systems/GameState';

describe('GameState checkpoints', () => {
  beforeEach(() => {
    gameState.reset();
  });

  it('preserves checkpoint when restarting the same level on death', () => {
    gameState.startRun('1-1');
    gameState.setCheckpoint('1-1', 640, 448);

    gameState.startLevel('1-1');
    expect(gameState.checkpoint).toEqual({ levelId: '1-1', x: 640, y: 448 });
  });

  it('clears checkpoint when entering a different level or starting a fresh run', () => {
    gameState.startRun('1-1');
    gameState.setCheckpoint('1-1', 640, 448);

    gameState.startLevel('1-2');
    expect(gameState.checkpoint).toBeNull();

    gameState.setCheckpoint('1-2', 300, 400);
    gameState.startRun('1-2');
    expect(gameState.checkpoint).toBeNull();
  });

  it('clears checkpoint explicitly on manual restart', () => {
    gameState.startRun('1-1');
    gameState.setCheckpoint('1-1', 500, 448);
    gameState.clearCheckpoint();
    expect(gameState.checkpoint).toBeNull();
  });
});
