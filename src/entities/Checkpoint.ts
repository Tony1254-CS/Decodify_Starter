import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Restore beacon that snapshots the player's respawn position and score.
 */
export class Checkpoint extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  activated = false;

  constructor(scene: GameScene, x: number, y: number) {
    const tex = scene.textures.exists('checkpoint') ? 'checkpoint' : TEX.npc;
    super(scene, x, y, tex);
    this.setOrigin(0.5, 1);
    this.y = y + GAME.TILE_SIZE / 2;
    this.setDepth(DEPTH.items);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
  }

  activate(levelId: string): boolean {
    if (this.activated) return false;
    this.activated = true;
    this.setTint(0x7ef2d0);
    gameState.setCheckpoint(levelId, this.x, this.y - 16);
    bus.emit('toast', { text: '✓ RESTORE BEACON LOCKED' });

    const label = this.scene.add
      .text(this.x, this.y - GAME.TILE_SIZE - 6, 'BEACON LOCKED', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#7ef2d0',
        stroke: '#0b132b',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects);

    this.scene.tweens.add({
      targets: label,
      y: label.y - 22,
      alpha: 0,
      duration: 900,
      ease: 'Cubic.Out',
      onComplete: () => label.destroy(),
    });

    return true;
  }
}
