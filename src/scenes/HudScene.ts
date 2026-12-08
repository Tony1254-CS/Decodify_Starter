import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { sound } from '@/systems/SoundManager';
import { TUNING } from '@/config/physics';
import { TouchControls } from '@/ui/TouchControls';

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * It listens to the event bus rather than reaching into GameScene. That keeps
 * the HUD replaceable: delete this file and the game still runs.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';
  private routing!: Phaser.GameObjects.Text;
  private signalStatus!: Phaser.GameObjects.Text;
  private aiStatus!: Phaser.GameObjects.Text;
  private bridgeBar!: Phaser.GameObjects.Rectangle;
  private stunBar!: Phaser.GameObjects.Rectangle;

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, 108, 0x0b1220, 0.86)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(30, 27, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(48, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(136, 27, '', { fontFamily: GAME.MONO, fontSize: '14px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2, 16, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    this.livesText = this.add
      .text(GAME.WIDTH - 62, 27, '', { fontFamily: GAME.FONT, fontSize: '20px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH - 24, 27, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    this.toast = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 74, '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#ffffff',
        backgroundColor: '#0b1220cc',
        padding: { x: 14, y: 8 },
        align: 'center',
        wordWrap: { width: 620 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.refreshStats();
    this.routing = this.add
      .text(24, 57, '', { fontFamily: GAME.MONO, fontSize: '14px' })
      .setDepth(DEPTH.hud);
    this.signalStatus = this.add
      .text(24, 82, '', { fontFamily: GAME.MONO, fontSize: '12px', color: '#dbe7ff' })
      .setDepth(DEPTH.hud);
    this.aiStatus = this.add
      .text(GAME.WIDTH - 24, 82, '', { fontFamily: GAME.MONO, fontSize: '11px', color: '#ffd166' })
      .setOrigin(1, 0)
      .setDepth(DEPTH.hud);
    this.bridgeBar = this.add
      .rectangle(375, 91, 100, 4, 0x7ef2d0)
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);
    this.stunBar = this.add
      .rectangle(500, 91, 100, 4, 0xff7a9c)
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('toast', ({ text }) => this.showToast(text)),
    );

    if (level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
  }

  override update(): void {
    const game = this.scene.get(SCENES.GAME);
    const now = game.time.now;
    const bridge = Math.max(0, gameState.bridgeActiveUntil - now);
    const stun = Math.max(0, gameState.stunActiveUntil - now);
    this.routing
      .setText(
        `WIRE ${gameState.wiring}  [JUMP → ${gameState.takeoffTarget.toUpperCase()}]  [LAND → ${gameState.landTarget.toUpperCase()}]   E/SHIFT: REWIRE`,
      )
      .setColor(gameState.wiring === 'A' ? '#7ef2d0' : '#ffd166');
    this.signalStatus.setText(
      `BRIDGE ${(bridge / 1000).toFixed(1)}s  ·  STUN ${(stun / 1000).toFixed(1)}s   [M] ${sound.isMuted ? 'MUTED' : 'SOUND'}`,
    );
    this.bridgeBar.setScale(Math.min(1, bridge / TUNING.bridgeDurationMs), 1);
    this.stunBar.setScale(Math.min(1, stun / TUNING.stunDurationMs), 1);
    this.aiStatus.setText(gameState.aiMode === 'idle' ? '' : gameState.aiLabel);
  }

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.time.delayedCall(4200, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
