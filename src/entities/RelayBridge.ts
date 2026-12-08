import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

export class RelayBridge extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;
  private currentlySolid = false;
  readonly invert: boolean;

  constructor(scene: GameScene, x: number, y: number, options: { invert?: boolean } = {}) {
    super(scene, x, y, scene.textures.exists('relay-bridge') ? 'relay-bridge' : TEX.platform);
    this.invert = options.invert ?? false;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    scene.groups.platforms.add(this);
    this.setDepth(DEPTH.platforms);
    this.body.setAllowGravity(false).setImmovable(true);
    this.body.setSize(96, 18).setOffset(0, 3);
    this.body.checkCollision.none = true;
    this.setAlpha(0.28);
  }

  syncSignal(time: number, player: Phaser.Physics.Arcade.Body): void {
    const solid = this.invert !== gameState.isBridgeActive(time);
    if (solid && !this.currentlySolid) {
      const overlap =
        player.right > this.body.left &&
        player.left < this.body.right &&
        player.bottom > this.body.top &&
        player.top < this.body.bottom;
      if (overlap) {
        if (player.bottom <= this.body.top + 14 && player.velocity.y >= 0) {
          player.y = this.body.top - player.height;
          player.updateCenter();
        } else {
          this.body.checkCollision.none = true;
          this.setAlpha(0.55);
          return;
        }
      }
    }
    this.currentlySolid = solid;
    this.body.checkCollision.none = !solid;
    const expiring = !this.invert && gameState.bridgeActiveUntil - time < 600;
    this.setAlpha(solid ? (expiring ? 0.65 + 0.35 * Math.sin(time / 45) : 1) : 0.28);
  }
}
