import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { Enemy, type StompResult } from '@/entities/Enemy';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';
import type { SignalSource } from '@/types';

/** Learns a repeated movement signal, then visibly telegraphs one interception. */
export class SignalParasite extends Enemy {
  private readonly homeX: number;
  private readonly homeY: number;
  private direction = 1;
  private learnedSource?: SignalSource;
  private readonly observed = { takeoff: 0, land: 0 };
  private armed = false;
  private readonly label: Phaser.GameObjects.Text;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.drone, 0);
    this.homeX = x;
    this.homeY = y;
    this.speed = 38;
    this.points = 220;
    this.body.setSize(22, 18);
    this.body.setAllowGravity(false);
    this.setData('enemyType', 'enemy.parasite');
    this.label = scene.add.text(x, y - 30, 'SIGNAL PARASITE', {
      fontFamily: 'ui-monospace, monospace', fontSize: '10px', fontStyle: 'bold',
      color: '#dbe7ff', backgroundColor: '#0b1220dd', padding: { x: 5, y: 3 },
    }).setOrigin(0.5).setDepth(DEPTH.enemies + 2);
    scene.groups.enemies.add(this);
    this.once('destroy', () => this.label.destroy());
  }

  /** Return true when the already-telegraphed signal is intercepted. */
  handleSignal(source: SignalSource, x: number, y: number, time: number): boolean {
    if (!this.alive) return false;
    const close = Phaser.Math.Distance.Between(this.x, this.y, x, y) < 190;
    const steals = this.armed && source === this.learnedSource && close && !gameState.isStunActive(time);
    if (steals) {
      this.armed = false;
      this.observed[source] = 0;
      this.label.setText('SIGNAL STOLEN').setColor('#ff8ba5');
      this.scene.time.delayedCall(1300, () => this.refreshLabel());
      return true;
    }

    this.observed[source] += 1;
    if (this.observed[source] >= 2 && !this.armed) {
      this.learnedSource = source;
      this.armed = true;
      this.refreshLabel();
    }
    return false;
  }

  override onStomp(time: number): StompResult {
    if (!this.alive || !gameState.isStunActive(time)) return 'blocked';
    this.kill();
    return 'defeated';
  }

  protected tick(time: number): void {
    this.label.setPosition(this.x, this.y - 30);
    if (gameState.isStunActive(time)) {
      this.setVelocity(0, 0);
      this.setTint(0x7ef2d0);
      this.label.setText('OVERLOADED · STOMP').setColor('#7ef2d0');
      return;
    }
    this.clearTint();
    if (this.x > this.homeX + 72) this.direction = -1;
    if (this.x < this.homeX - 72) this.direction = 1;
    this.setVelocity(this.direction * this.speed, (this.homeY + Math.sin(time * 0.003) * 7 - this.y) * 3);
    this.setFlipX(this.direction < 0);
    this.refreshLabel();
  }

  private refreshLabel(): void {
    if (!this.label.active || !this.alive || gameState.isStunActive(this.scene.time.now)) return;
    if (this.armed && this.learnedSource) {
      const move = this.learnedSource === 'takeoff' ? 'JUMP' : 'LAND';
      this.label.setText(`NEXT ${move} AT RISK · USE OTHER PULSE`).setColor('#ffd166');
    } else {
      this.label.setText('SIGNAL PARASITE · STUN TO STOMP').setColor('#dbe7ff');
    }
  }
}
