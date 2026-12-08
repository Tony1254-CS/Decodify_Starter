import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { audio } from '@/core/audio';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

export interface CoreGuardianOptions {
  range?: number;
}

/**
 * 3-HP Reactor Core Mini-Boss for Stage 2-2.
 *
 * Escalates across 3 phases as its health drops:
 *   - 3 HP: steady patrol + periodic hops
 *   - 2 HP: faster pursuit + higher leaps
 *   - 1 HP: overdrive speed + rapid shock-hops
 */
export class CoreGuardian extends Enemy {
  private readonly homeX: number;
  private readonly rangePx: number;
  private readonly maxHp = 3;
  private hp = 3;
  private dir = -1;
  private hopCooldownMs = 1800;
  private invulnUntil = 0;
  private hpBar: Phaser.GameObjects.Graphics;

  constructor(scene: GameScene, x: number, y: number, options: CoreGuardianOptions = {}) {
    // Anchor 48×48 sprite cleanly onto ground tile.
    super(scene, x, y - 8, TEX.guardian, 0);
    this.homeX = x;
    this.rangePx = Math.max(96, (options.range ?? 5) * 32);
    this.points = 500;
    this.speed = 76;

    this.body.setSize(34, 36);
    this.body.setOffset(7, 10);
    this.play('guardian-pulse');
    scene.groups.enemies.add(this);

    this.hpBar = scene.add.graphics().setDepth(DEPTH.enemies + 1);
    this.drawHpBar();
    this.once('destroy', () => this.hpBar.destroy());
  }

  override isInvulnerable(time: number): boolean {
    return time < this.invulnUntil;
  }

  override onStomp(): boolean {
    if (!this.alive) return false;
    const now = this.scene.time.now;
    if (this.isInvulnerable(now)) return false;

    this.hp -= 1;
    this.drawHpBar();

    if (this.hp <= 0) {
      audio.playBossDefeat(this.scene);
      bus.emit('toast', { text: 'Core Guardian defeated! Reach the Goal!' });
      this.kill();
      return true;
    }

    this.invulnUntil = now + 800;
    this.setVelocityX(0);
    audio.playBossHit(this.scene);
    bus.emit('toast', {
      text: this.hp === 1 ? 'Core Guardian: FINAL OVERDRIVE!' : 'Core Guardian hit! (2 HP left)',
    });

    this.scene.tweens.add({
      targets: this,
      scaleY: 0.72,
      scaleX: 1.24,
      duration: 110,
      yoyo: true,
    });
    return false;
  }

  protected override tick(time: number, delta: number): void {
    this.drawHpBar();

    if (this.isInvulnerable(time)) {
      this.setVelocityX(0);
      this.setAlpha(0.45 + 0.35 * Math.sin(time / 40));
      return;
    }
    this.setAlpha(1);

    if (this.hp === 1) this.setTint(0xff859d);
    else if (this.hp === 2) this.setTint(0xffd166);
    else this.clearTint();

    const game = this.scene as GameScene;
    const level = game.level;
    const hitWall =
      (this.dir < 0 && this.body.blocked.left) || (this.dir > 0 && this.body.blocked.right);
    const aheadX = this.x + this.dir * (this.body.halfWidth + 6);
    const footY = this.body.bottom + 4;
    const atLedge = Boolean(level && this.body.blocked.down && !level.isSolidAt(aheadX, footY));

    if (hitWall || atLedge || this.x <= this.homeX - this.rangePx) this.dir = 1;
    if (hitWall || atLedge || this.x >= this.homeX + this.rangePx) this.dir = -1;

    // Gentle bias toward player when grounded and within arena bounds
    const player = game.player;
    if (player && !player.dead && Math.abs(player.x - this.x) > 48 && this.hp <= 2) {
      const wantDir = player.x < this.x ? -1 : 1;
      if (
        (wantDir < 0 && this.x > this.homeX - this.rangePx + 16) ||
        (wantDir > 0 && this.x < this.homeX + this.rangePx - 16)
      ) {
        this.dir = wantDir;
      }
    }

    const phaseSpeed = this.hp === 1 ? 156 : this.hp === 2 ? 116 : this.speed;
    this.setVelocityX(this.dir * phaseSpeed);
    this.setFlipX(this.dir > 0);

    this.hopCooldownMs -= delta;
    if (this.hopCooldownMs <= 0 && this.body.blocked.down) {
      const hopVy = this.hp === 1 ? -325 : this.hp === 2 ? -275 : -220;
      this.setVelocityY(hopVy);
      this.hopCooldownMs = this.hp === 1 ? 1250 : this.hp === 2 ? 1650 : 2200;
    }
  }

  private drawHpBar(): void {
    if (!this.hpBar.scene) return;
    this.hpBar.clear();
    if (!this.alive) return;

    const totalW = 38;
    const pipW = 10;
    const x0 = this.x - totalW / 2;
    const y0 = this.y - 34;

    this.hpBar.fillStyle(0x0b1220, 0.8);
    this.hpBar.fillRoundedRect(x0 - 3, y0 - 3, totalW + 6, 10, 3);

    for (let i = 0; i < this.maxHp; i++) {
      this.hpBar.fillStyle(i < this.hp ? 0xff5c7c : 0x364152, 1);
      this.hpBar.fillRect(x0 + i * (pipW + 4), y0, pipW, 4);
    }
  }
}
