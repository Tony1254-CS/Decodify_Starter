import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

export interface RelayBridgeOptions {
  invert?: boolean;
}

/**
 * A signal-controlled bridge. Energized by BRIDGE pulses (or inverted when `invert: true`).
 * Joins `scene.groups.platforms` before configuring its kinematic body.
 */
export class RelayBridge extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  readonly invert: boolean;
  private solidState = false;

  constructor(scene: GameScene, x: number, y: number, options: RelayBridgeOptions = {}) {
    const tex = scene.textures.exists('relay-bridge') ? 'relay-bridge' : TEX.platform;
    super(scene, x, y, tex);
    this.invert = Boolean(options.invert);

    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.platforms);

    // Join the physics group BEFORE configuring immovable/gravity defaults.
    scene.groups.platforms.add(this);

    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(96, 18);
    this.body.setOffset(0, 3);

    this.applySolidState(this.invert, false);
  }

  syncSignal(time: number, playerBody?: Phaser.Physics.Arcade.Body): void {
    const energized = gameState.isBridgeActive(time);
    const wantSolid = this.invert ? !energized : energized;

    if (wantSolid && !this.solidState && playerBody) {
      const myLeft = this.x - 48;
      const myRight = this.x + 48;
      const myTop = this.y - 9;
      const myBottom = this.y + 9;
      const overlapsX = playerBody.right > myLeft + 2 && playerBody.left < myRight - 2;
      const overlapsY = playerBody.bottom > myTop && playerBody.top < myBottom;

      if (overlapsX && overlapsY) {
        if (playerBody.bottom <= myTop + 14 && playerBody.velocity.y >= -20) {
          playerBody.position.y = myTop - playerBody.height;
        } else {
          // Wait until player exits bounding box so we never wedge them inside.
          this.setAlpha(0.5);
          this.setTint(0xffd166);
          return;
        }
      }
    }

    const remaining = gameState.bridgeActiveUntil - time;
    const expiring = energized && remaining > 0 && remaining < 600;
    this.applySolidState(wantSolid, expiring);
  }

  private applySolidState(solid: boolean, expiring: boolean): void {
    this.solidState = solid;
    this.body.checkCollision.none = !solid;
    this.body.checkCollision.up = solid;
    this.body.checkCollision.down = solid;
    this.body.checkCollision.left = solid;
    this.body.checkCollision.right = solid;
    const energizedColor = this.invert ? 0xffb703 : 0x7ef2d0;
    const idleColor = this.invert ? 0x6f4b12 : 0x5aa9f2;
    if (solid) {
      this.setAlpha(expiring ? 0.78 : 1);
      this.setTint(expiring && !this.invert ? 0xffd166 : energizedColor);
    } else {
      this.setAlpha(expiring ? 0.52 : 0.3);
      this.setTint(expiring && this.invert ? 0xffd166 : idleColor);
    }
  }
}
