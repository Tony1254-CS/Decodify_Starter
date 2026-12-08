import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Red signal laser gate. Kills the player on contact unless disarmed by a STUN pulse.
 */
export class SignalBarrier extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  constructor(scene: GameScene, x: number, y: number) {
    const tex = scene.textures.exists('barrier') ? 'barrier' : TEX.spike;
    super(scene, x, y, tex);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.hazards);

    this.body.setSize(16, 30);
    this.body.setOffset(8, 1);
    scene.groups.hazards.add(this);
  }

  syncSignal(time: number): void {
    const disarmed = gameState.isStunActive(time);
    const pulse = 0.875 + 0.125 * Math.sin(time * 0.008);
    this.body.enable = !disarmed;
    this.setAlpha(disarmed ? 0.2 : pulse);
    this.setTint(disarmed ? 0x7ef2d0 : 0xff4d6d);
  }
}
