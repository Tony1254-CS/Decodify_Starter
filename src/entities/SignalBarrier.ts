import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

export class SignalBarrier extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, scene.textures.exists('barrier') ? 'barrier' : TEX.spike);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.hazards.add(this);
    this.setDepth(DEPTH.items);
    this.body.setSize(14, 30).setOffset(9, 1);
  }
  syncSignal(time: number): void {
    const disarmed = gameState.isStunActive(time);
    this.body.enable = !disarmed;
    this.setAlpha(disarmed ? 0.2 : 0.95);
  }
}
