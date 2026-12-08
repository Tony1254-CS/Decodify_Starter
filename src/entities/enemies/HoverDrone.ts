import { audio } from '@/core/audio';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

export interface HoverDroneOptions {
  range?: number;
  speed?: number;
}

/**
 * Floating cyber-drone enemy.
 *
 * Hovers horizontally around its spawn point without gravity, bobs along a
 * smooth sine wave, and accelerates slightly when the player enters its
 * detection band. Stomping awards 180 points and refreshes air abilities.
 */
export class HoverDrone extends Enemy {
  private readonly homeX: number;
  private readonly homeY: number;
  private readonly rangePx: number;
  private dir = -1;
  private phase = Math.random() * Math.PI * 2;

  constructor(scene: GameScene, x: number, y: number, options: HoverDroneOptions = {}) {
    super(scene, x, y, TEX.drone, 0);
    this.homeX = x;
    this.homeY = y;
    this.rangePx = Math.max(32, (options.range ?? 3) * 32);
    this.speed = options.speed ?? 68;
    this.points = 180;

    this.body.setSize(22, 18);
    this.body.setOffset(5, 8);
    this.play('drone-hover');
    scene.groups.enemies.add(this);
    this.body.setAllowGravity(false);
    this.body.setImmovable(false);
  }

  protected tick(time: number, delta: number): void {
    const game = this.scene as GameScene;
    const player = game.player;

    if (this.body.blocked.left || this.x <= this.homeX - this.rangePx) this.dir = 1;
    if (this.body.blocked.right || this.x >= this.homeX + this.rangePx) this.dir = -1;

    // Subtle pursuit surge when the player is near the drone's altitude.
    let speed = this.speed;
    if (
      player &&
      !player.dead &&
      Math.abs(player.y - this.y) < 64 &&
      Math.abs(player.x - this.x) < 150
    ) {
      speed *= 1.45;
      this.setTint(0xffb4c8);
    } else {
      this.clearTint();
    }

    this.phase += delta * 0.0045;
    const targetY = this.homeY + Math.sin(this.phase + time * 0.0005) * 14;
    const vy = (targetY - this.y) * 5;

    this.setVelocity(this.dir * speed, vy);
    this.setFlipX(this.dir > 0);
  }

  override kill(): void {
    this.clearTint();
    super.kill();
    audio.playUiMove(this.scene);
  }
}
