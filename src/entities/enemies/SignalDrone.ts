import { TEX } from '@/core/textures';
import { Enemy, type StompResult } from '@/entities/Enemy';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

/** A hovering patrol drone that follows the Observatory's STUN rules. */
export class SignalDrone extends Enemy {
  private readonly homeX: number;
  private readonly homeY: number;
  private readonly rangePx: number;
  private direction = -1;

  constructor(scene: GameScene, x: number, y: number, rangeTiles = 3) {
    super(scene, x, y, TEX.drone, 0);
    this.homeX = x;
    this.homeY = y;
    this.rangePx = Math.max(64, rangeTiles * 32);
    this.speed = 62;
    this.points = 180;
    this.body.setSize(22, 18);
    this.body.setOffset(5, 8);
    this.body.setAllowGravity(false);
    this.setData('enemyType', 'enemy.drone');
    if (scene.anims.exists('signal-drone-hover')) this.play('signal-drone-hover');
    scene.groups.enemies.add(this);
  }

  override onStomp(time: number): StompResult {
    if (!this.alive || !gameState.isStunActive(time)) return 'blocked';
    this.kill();
    return 'defeated';
  }

  protected tick(time: number, _delta: number): void {
    if (gameState.isStunActive(time)) {
      this.setVelocity(0, 0);
      this.setTint(0x7ef2d0);
      return;
    }

    this.clearTint();
    if (this.body.blocked.left || this.x <= this.homeX - this.rangePx) this.direction = 1;
    if (this.body.blocked.right || this.x >= this.homeX + this.rangePx) this.direction = -1;

    const bob = Math.sin(time * 0.003 + this.homeX * 0.07) * 8;
    const targetY = this.homeY + bob;
    this.setVelocity(this.direction * this.speed, (targetY - this.y) * 5);
    this.setFlipX(this.direction > 0);
  }
}
