import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

export class Sentinel extends Enemy {
  private dir = -1;
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, scene.textures.exists('sentinel') ? 'sentinel' : TEX.walker);
    scene.groups.enemies.add(this);
    this.body.setSize(24, 26).setOffset(4, 6);
    this.speed = 70;
    this.points = 150;
    if (scene.anims.exists('sentinel-walk')) this.play('sentinel-walk');
  }
  isStunned(time: number): boolean {
    return gameState.isStunActive(time);
  }
  protected tick(time: number, _delta: number): void {
    if (this.isStunned(time)) {
      this.setVelocityX(0).setTint(0x7ef2d0);
      this.anims.pause();
      return;
    }
    this.anims.resume();
    this.setTint(0xff6b8b);
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;
    const level = (this.scene as GameScene).level;
    if (
      level &&
      !level.isSolidAt(this.x + this.dir * (this.body.halfWidth + 4), this.body.bottom + 4)
    )
      this.dir *= -1;
    this.setVelocityX(this.dir * this.speed).setFlipX(this.dir > 0);
  }
}
