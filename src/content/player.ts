import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { audio } from '@/core/audio';
import { TEX } from '@/core/textures';
import { PLAYER_ANIM, Player } from '@/entities/Player';
import { input } from '@/systems/InputManager';
import type { GameScene } from '@/scenes/GameScene';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR CHARACTER LIVES HERE                                       │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * The hero sheet is 8 frames of 32×32 in this order:
 *
 *   0 idle | 1 2 3 4 run | 5 jump | 6 fall | 7 hurt
 */
export interface PlayerSpec {
  texture: string;
  body: { width: number; height: number; offsetX: number; offsetY: number };
  anims: {
    idle: number[];
    run: number[];
    jump: number[];
    fall: number[];
    hurt: number[];
  };
  runFrameRate: number;
}

export const PLAYER_SPEC: PlayerSpec = {
  texture: 'hero',
  body: { width: 16, height: 24, offsetX: 8, offsetY: 5 },
  anims: {
    idle: [0],
    run: [1, 2, 3, 4],
    jump: [5],
    fall: [6],
    hurt: [7],
  },
  runFrameRate: 12,
};

const DASH_SPEED = 470;
const DASH_DURATION_MS = 155;
const DASH_COOLDOWN_MS = 460;
const WALL_SLIDE_MAX_VY = 115;
const WALL_JUMP_VX = 285;

/**
 * Decodify hero with responsive platformer mobility:
 *   - Double Jump (with air-ring burst)
 *   - Phase Dash (`Shift` / `X` / `E`) with translucent afterimages
 *   - Wall Slide & Wall Jump against solid walls
 *   - Instant air-charge refills on landing, stomps, springs, and Data Shards
 */
export class DecoderHero extends Player {
  private airJumpsLeft = 1;
  private airDashReady = true;
  private dashTimeLeft = 0;
  private dashDir = 1;
  private dashCooldownUntil = 0;
  private ghostTimer = 0;
  private wallDustTimer = 0;

  override update(time: number, delta: number): void {
    if (this.dead) {
      this.endDashState();
      super.update(time, delta);
      return;
    }

    const onGround = this.body.blocked.down;
    if (onGround) {
      this.airJumpsLeft = 1;
      this.airDashReady = true;
    }

    // --- active phase dash ------------------------------------------------
    if (this.dashTimeLeft > 0) {
      this.dashTimeLeft -= delta;
      this.ghostTimer -= delta;
      this.body.setAllowGravity(false);
      this.body.setMaxVelocity(DASH_SPEED * 1.2, TUNING.maxFall);
      this.body.setVelocity(this.dashDir * DASH_SPEED, 0);
      this.play(PLAYER_ANIM.jump, true);

      if (this.ghostTimer <= 0) {
        this.spawnAfterimage();
        this.ghostTimer = 34;
      }

      if (this.dashTimeLeft <= 0 || this.body.blocked.left || this.body.blocked.right) {
        this.endDashState();
        this.body.setVelocityX(this.dashDir * Math.min(TUNING.maxRun * 1.15, DASH_SPEED * 0.52));
      }
      return;
    }

    // --- trigger phase dash -----------------------------------------------
    if (input.consumeDash() && time >= this.dashCooldownUntil && (onGround || this.airDashReady)) {
      this.startDash(time, onGround);
      return;
    }

    super.update(time, delta);

    // --- wall slide -------------------------------------------------------
    const slidingLeft = !onGround && this.body.blocked.left && input.left;
    const slidingRight = !onGround && this.body.blocked.right && input.right;
    if ((slidingLeft || slidingRight) && this.body.velocity.y > WALL_SLIDE_MAX_VY) {
      this.body.setVelocityY(WALL_SLIDE_MAX_VY);
      this.wallDustTimer -= delta;
      if (this.wallDustTimer <= 0) {
        this.wallDustTimer = 95;
        this.emitBurst(slidingLeft ? this.body.left : this.body.right, this.y, 0xdbe7ff, 2, 35);
      }
    }
  }

  override refillAirAbilities(): void {
    this.airJumpsLeft = 1;
    this.airDashReady = true;
    this.dashCooldownUntil = 0;
  }

  override hurt(fromX: number, time: number): boolean {
    this.endDashState();
    return super.hurt(fromX, time);
  }

  override kill(): void {
    this.endDashState();
    super.kill();
  }

  protected override tryAirJump(): boolean {
    // Wall jump takes priority when pressing against a wall in mid-air.
    if (!this.body.blocked.down && (this.body.blocked.left || this.body.blocked.right)) {
      const away = this.body.blocked.left ? 1 : -1;
      this.body.setVelocity(away * WALL_JUMP_VX, -TUNING.jumpVelocity * 0.92);
      this.setFlipX(away < 0);
      this.emitBurst(away > 0 ? this.body.left : this.body.right, this.y + 4, 0x7ef2d0, 5, 75);
      return true;
    }

    if (this.airJumpsLeft <= 0) return false;
    this.airJumpsLeft -= 1;
    this.body.setVelocityY(-TUNING.jumpVelocity * 0.92);
    this.emitBurst(this.x, this.body.bottom, 0x7ef2d0, 7, 90);
    return true;
  }

  private startDash(time: number, onGround: boolean): void {
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.dashDir = dir !== 0 ? dir : this.direction;
    this.setFlipX(this.dashDir < 0);
    this.dashTimeLeft = DASH_DURATION_MS;
    this.dashCooldownUntil = time + DASH_COOLDOWN_MS;
    this.ghostTimer = 0;
    if (!onGround) this.airDashReady = false;

    this.body.setAllowGravity(false);
    this.body.setMaxVelocity(DASH_SPEED * 1.2, TUNING.maxFall);
    this.body.setVelocity(this.dashDir * DASH_SPEED, 0);
    this.setScale(1.22, 0.8);
    this.scene.tweens.add({
      targets: this,
      scaleX: 1,
      scaleY: 1,
      duration: 140,
      ease: 'Sine.easeOut',
    });

    audio.playDash(this.scene);
    this.emitBurst(this.x, this.y, 0x7ef2d0, 7, 110);
  }

  private endDashState(): void {
    this.dashTimeLeft = 0;
    if (this.body) {
      this.body.setAllowGravity(true);
    }
  }

  private spawnAfterimage(): void {
    const ghost = this.scene.add
      .image(this.x, this.y, this.spec.texture, this.frame.name)
      .setFlipX(this.flipX)
      .setDepth(DEPTH.player - 1)
      .setTint(0x7ef2d0)
      .setAlpha(0.45);
    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      scale: 0.92,
      duration: 160,
      onComplete: () => ghost.destroy(),
    });
  }

  private emitBurst(x: number, y: number, tint: number, count: number, speed: number): void {
    const emitter = this.scene.add.particles(x, y, TEX.particle, {
      speed: { min: 20, max: speed },
      lifespan: 240,
      scale: { start: 0.7, end: 0 },
      alpha: { start: 0.85, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(count);
    this.scene.time.delayedCall(320, () => emitter.destroy());
  }
}

/** Swap this for your own subclass to change how the hero moves. */
export function createPlayer(scene: GameScene, x: number, y: number): Player {
  return new DecoderHero(scene, x, y, PLAYER_SPEC);
}
