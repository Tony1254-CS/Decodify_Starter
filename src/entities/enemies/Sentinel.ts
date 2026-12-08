import type Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Shielded Observatory drone. Must be stunned by a STUN signal pulse before
 * it can be stomped safely.
 */
export class Sentinel extends Enemy {
  private dir = -1;
  private shieldRing?: Phaser.GameObjects.Arc;

  constructor(scene: GameScene, x: number, y: number) {
    const tex = scene.textures.exists('sentinel') ? 'sentinel' : TEX.walker;
    super(scene, x, y, tex, 0);
    this.body.setSize(24, 26);
    this.body.setOffset(4, 6);
    this.speed = 70;
    this.points = 150;
    if (scene.anims.exists('sentinel-walk')) {
      this.play('sentinel-walk');
    } else if (scene.anims.exists('walker-walk')) {
      this.play('walker-walk');
    }
    this.shieldRing = scene.add
      .circle(x, y, 17, 0xff4d6d, 0.14)
      .setStrokeStyle(1.5, 0xff6b8b, 0.75)
      .setDepth(DEPTH.enemies + 1);
    scene.groups.enemies.add(this);
  }

  isStunned(time: number): boolean {
    return gameState.isStunActive(time);
  }

  protected tick(time: number, _delta: number): void {
    const stunned = this.isStunned(time);
    if (this.shieldRing) {
      this.shieldRing.setPosition(this.x, this.y);
      this.shieldRing.setVisible(!stunned);
    }

    if (stunned) {
      this.setVelocityX(0);
      this.setTint(0x7ef2d0);
      return;
    }

    this.setTint(0xff6b8b);
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;

    const level = (this.scene as GameScene).level;
    if (level) {
      const aheadX = this.x + this.dir * (this.body.halfWidth + 4);
      const footY = this.body.bottom + 4;
      if (!level.isSolidAt(aheadX, footY)) this.dir *= -1;
    }

    this.setVelocityX(this.dir * this.speed);
    this.setFlipX(this.dir > 0);
  }

  override destroy(fromScene?: boolean): void {
    this.shieldRing?.destroy();
    this.shieldRing = undefined;
    super.destroy(fromScene);
  }
}
