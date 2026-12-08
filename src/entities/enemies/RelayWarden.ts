import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { Enemy, type StompResult } from '@/entities/Enemy';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Three-phase boss guarding the Observatory Beacon.
 * Its armor only opens during STUN, making the final fight a direct test of
 * the game's signal-routing mechanic instead of a separate combat minigame.
 */
export class RelayWarden extends Enemy {
  private readonly homeX: number;
  private readonly rangePx: number;
  private readonly hpBar: Phaser.GameObjects.Graphics;
  private hp = 3;
  private direction = -1;
  private nextHopAt = 900;
  private invulnerableUntil = 0;

  constructor(scene: GameScene, x: number, y: number, rangeTiles = 4) {
    super(scene, x, y, TEX.sentinel, 0);
    this.homeX = x;
    this.rangePx = Math.max(96, rangeTiles * 32);
    this.points = 500;
    this.speed = 78;
    this.setScale(1.35);
    this.setData('enemyType', 'enemy.warden');
    this.body.setSize(27, 28);
    this.body.setOffset(2, 5);
    if (scene.anims.exists('sentinel-walk')) this.play('sentinel-walk');
    scene.groups.enemies.add(this);

    this.hpBar = scene.add.graphics().setDepth(DEPTH.enemies + 2);
    this.once('destroy', () => this.hpBar.destroy());
    this.drawHealthBar();
  }

  get remainingHealth(): number {
    return this.hp;
  }

  override onStomp(time: number): StompResult {
    if (!this.alive || time < this.invulnerableUntil) return 'blocked';
    if (!gameState.isStunActive(time)) return 'blocked';

    this.hp -= 1;
    this.invulnerableUntil = time + 320;
    this.setVelocityX(0);
    this.drawHealthBar();
    if (this.hp === 0) {
      this.kill();
      return 'defeated';
    }
    return 'damaged';
  }

  protected tick(_time: number, _delta: number): void {
    const time = (this.scene as GameScene).time.now;
    const level = (this.scene as GameScene).level;
    if (level && this.y > level.heightPx + 80) {
      this.kill();
      return;
    }
    this.drawHealthBar();
    if (gameState.isStunActive(time)) {
      this.setVelocityX(0);
      this.setTint(0x7ef2d0);
      return;
    }

    this.setAlpha(time < this.invulnerableUntil ? 0.5 + 0.35 * Math.sin(time / 36) : 1);
    if (this.hp === 1) this.setTint(0xff5c7c);
    else if (this.hp === 2) this.setTint(0xffbd66);
    else this.clearTint();

    const hitWall =
      (this.direction < 0 && this.body.blocked.left) ||
      (this.direction > 0 && this.body.blocked.right);
    const aheadX = this.x + this.direction * (this.body.halfWidth + 6);
    const footY = this.body.bottom + 4;
    const atLedge = Boolean(level && this.body.blocked.down && !level.isSolidAt(aheadX, footY));
    if (hitWall || atLedge || this.x <= this.homeX - this.rangePx) this.direction = 1;
    if (hitWall || atLedge || this.x >= this.homeX + this.rangePx) this.direction = -1;

    this.speed = this.hp === 1 ? 142 : this.hp === 2 ? 108 : 78;
    this.setVelocityX(this.direction * this.speed);
    this.setFlipX(this.direction > 0);

    if (time >= this.nextHopAt && this.body.blocked.down) {
      this.setVelocityY(this.hp === 1 ? -320 : this.hp === 2 ? -280 : -235);
      this.nextHopAt = time + (this.hp === 1 ? 1050 : this.hp === 2 ? 1450 : 1850);
    }
  }

  private drawHealthBar(): void {
    if (!this.hpBar.scene || !this.active || !this.alive) return;
    const width = 44;
    const left = this.x - width / 2;
    const top = this.y - 43;
    this.hpBar.clear();
    this.hpBar.fillStyle(0x07101d, 0.9).fillRoundedRect(left - 3, top - 3, width + 6, 11, 3);
    for (let i = 0; i < 3; i++) {
      this.hpBar.fillStyle(i < this.hp ? 0xff5c7c : 0x354156, 1);
      this.hpBar.fillRect(left + i * 15, top, 11, 5);
    }
  }
}
