import Phaser from 'phaser';
import { audio } from '@/core/audio';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import { PlasmaBomb } from '@/entities/PlasmaBomb';
import type { GameScene } from '@/scenes/GameScene';

export interface BomberDroneOptions {
  range?: number;
  speed?: number;
  cooldownMs?: number;
}

type BomberState = 'patrol' | 'telegraph' | 'cooldown';

/**
 * Elite aerial Bomber Drone (`enemy.bomber`).
 *
 * Distinct crimson-gold chassis. When the player enters its bombing corridor
 * below, it charges up for 460 ms with an amber glow and warning chirp, then
 * drops a glowing `PlasmaBomb`. Stomping it awards 250 points and refills
 * air-jump / dash abilities.
 */
export class BomberDrone extends Enemy {
  private readonly homeX: number;
  private readonly homeY: number;
  private readonly rangePx: number;
  private readonly cooldownMs: number;
  private dir = -1;
  private phase = Math.random() * Math.PI * 2;
  private behaviorState: BomberState = 'patrol';
  private timerMs = 0;

  constructor(scene: GameScene, x: number, y: number, options: BomberDroneOptions = {}) {
    super(scene, x, y, TEX.bomber, 0);
    this.homeX = x;
    this.homeY = y;
    this.rangePx = Math.max(32, (options.range ?? 3) * 32);
    this.speed = options.speed ?? 60;
    this.cooldownMs = Math.max(1200, options.cooldownMs ?? 2300);
    this.points = 250;

    this.body.setSize(24, 20);
    this.body.setOffset(4, 6);
    this.play('bomber-hover');
    scene.groups.enemies.add(this);
    this.body.setAllowGravity(false);
    this.body.setImmovable(false);
  }

  protected override tick(time: number, delta: number): void {
    const game = this.scene as GameScene;
    const player = game.player;

    if (this.body.blocked.left || this.x <= this.homeX - this.rangePx) this.dir = 1;
    if (this.body.blocked.right || this.x >= this.homeX + this.rangePx) this.dir = -1;

    this.phase += delta * 0.0042;
    const targetY = this.homeY + Math.sin(this.phase + time * 0.0005) * 12;
    const vy = (targetY - this.y) * 5;
    let vx = this.dir * this.speed;

    if (this.behaviorState === 'telegraph') {
      this.timerMs -= delta;
      vx *= 0.35;
      this.setTint(Math.floor(time / 60) % 2 === 0 ? 0xffd166 : 0xff8a5b);

      if (this.timerMs <= 0) {
        this.dropBomb(game);
        this.behaviorState = 'cooldown';
        this.timerMs = this.cooldownMs;
        this.clearTint();
      }
    } else if (this.behaviorState === 'cooldown') {
      this.timerMs -= delta;
      this.clearTint();
      if (this.timerMs <= 0) {
        this.behaviorState = 'patrol';
      }
    } else if (player && !player.dead) {
      const dx = Math.abs(player.x - this.x);
      const dy = player.y - this.y;
      if (dx < 195 && dy >= -24 && dy < 270) {
        this.behaviorState = 'telegraph';
        this.timerMs = 460;
        audio.playTelegraph(this.scene);
      }
    }

    this.setVelocity(vx, vy);
    this.setFlipX(this.dir > 0);
  }

  private dropBomb(game: GameScene): void {
    const player = game.player;
    const leadVx =
      player && !player.dead ? Phaser.Math.Clamp((player.x - this.x) * 0.72, -105, 105) : 0;
    new PlasmaBomb(game, this.x, this.y + 12, leadVx, 45);
    audio.playBombDrop(game);
  }

  override kill(): void {
    this.clearTint();
    super.kill();
    audio.playUiMove(this.scene);
  }
}
