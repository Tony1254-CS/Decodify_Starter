import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { audio } from '@/core/audio';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Respawn beacon placed mid-level.
 *
 * Touching it syncs the player's respawn position in `gameState` so losing a
 * life resumes from the beacon instead of restarting the entire level.
 */
export class Checkpoint extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  private activated = false;

  constructor(scene: GameScene, x: number, y: number) {
    // Anchor 32x48 beacon on the ground tile just like Goal.
    super(scene, x, y - 8, TEX.checkpoint, 0);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);

    this.setDepth(DEPTH.items);
    this.body.setSize(22, 42);
    this.body.setOffset(5, 6);
    scene.groups.checkpoints.add(this);

    const saved = gameState.checkpoint;
    if (
      saved &&
      saved.levelId === scene.levelDef.id &&
      Math.hypot(saved.x - this.x, saved.y - (this.y - 6)) < 24
    ) {
      this.markLit();
    }
  }

  activate(scene: GameScene, levelId: string): boolean {
    if (this.activated) return false;
    this.markLit();
    gameState.setCheckpoint(levelId, this.x, this.y - 6);
    audio.playCheckpoint(scene);
    scene.burst(this.x, this.y - 10, 0x7ef2d0, 14);
    bus.emit('toast', { text: 'Checkpoint synced!' });
    this.scene.tweens.add({
      targets: this,
      scaleY: 1.16,
      scaleX: 0.9,
      duration: 120,
      yoyo: true,
    });
    return true;
  }

  private markLit(): void {
    this.activated = true;
    this.setFrame(1);
  }
}
