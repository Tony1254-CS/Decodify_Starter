import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { bus } from '@/core/EventBus';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

export class Checkpoint extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;
  activated = false;
  constructor(scene: GameScene, x: number, y: number) {
    super(
      scene,
      x,
      y + GAME.TILE_SIZE / 2,
      scene.textures.exists('checkpoint') ? 'checkpoint' : TEX.npc,
    );
    this.setOrigin(0.5, 1).setDepth(DEPTH.items);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.activated =
      gameState.checkpoint?.levelId === scene.levelDef.id && gameState.checkpoint.x === x;
    if (this.activated) this.setTint(0x7ef2d0);
  }
  activate(levelId: string): boolean {
    if (this.activated) return false;
    this.activated = true;
    this.setTint(0x7ef2d0);
    gameState.setCheckpoint(levelId, this.x, this.y - 16);
    bus.emit('toast', { text: 'RESTORE BEACON SYNCHRONIZED' });
    return true;
  }
}
