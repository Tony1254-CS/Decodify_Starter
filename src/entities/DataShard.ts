import { audio } from '@/core/audio';
import { TEX } from '@/core/textures';
import { Coin } from '@/entities/Coin';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

/**
 * High-value Data Shard pickup.
 *
 * Worth bonus score + 3 coins and immediately refreshes the hero's air jump
 * and phase dash charges so players can chain mid-air routes across gaps.
 */
export class DataShard extends Coin {
  private readonly bonusScore: number;

  constructor(scene: GameScene, x: number, y: number, bonusScore = 50) {
    super(scene, x, y, TEX.shard);
    this.bonusScore = bonusScore;
  }

  override grantReward(scene: GameScene): void {
    gameState.addCoin();
    gameState.addCoin();
    gameState.addCoin();
    gameState.addScore(this.bonusScore);
    scene.player.refillAirAbilities();
    audio.playShard(scene);
    scene.burst(this.x, this.y, 0x7ef2d0, 12);
  }
}
