import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { audio } from '@/core/audio';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Glowing plasma bomb dropped by `BomberDrone`.
 *
 * Falls in a smooth, readable arc and detonates on contact with solids,
 * platforms, or the player, emitting a spark burst and muffled explosion SFX.
 */
export class PlasmaBomb extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  private detonated = false;

  constructor(
    private readonly gameScene: GameScene,
    x: number,
    y: number,
    vx: number,
    vy: number,
  ) {
    super(gameScene, x, y, TEX.bomb);
    gameScene.add.existing(this);
    gameScene.physics.add.existing(this);

    this.setDepth(DEPTH.effects - 1);
    gameScene.groups.projectiles.add(this);

    this.body.setSize(12, 12);
    this.body.setOffset(4, 4);
    // Halve effective gravity so bombs fall in a dodgeable arc.
    this.body.setGravityY(-950);
    this.body.setVelocity(vx, vy);

    gameScene.tweens.add({
      targets: this,
      scale: 1.18,
      duration: 180,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    gameScene.time.delayedCall(2800, () => this.detonate(true));
  }

  get isDetonated(): boolean {
    return this.detonated;
  }

  detonate(quiet = false): void {
    if (this.detonated || !this.active || !this.gameScene?.sys?.isActive()) return;
    this.detonated = true;
    this.body.enable = false;

    const cam = this.gameScene.cameras.main;
    const nearCamera = Math.abs(this.x - (cam.scrollX + cam.width / 2)) < cam.width * 0.75;

    if (nearCamera) {
      this.gameScene.burst(this.x, this.y, 0xff8a5b, 8);
      if (!quiet) audio.playBombExplode(this.gameScene);
    }

    this.destroy();
  }
}
