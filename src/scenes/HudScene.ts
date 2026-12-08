import Phaser from 'phaser';
import { AI_STAGE_ID } from '@/ai/levelGenerator';
import { DEPTH, GAME, SCENES, viewport } from '@/config/game';
import { audio } from '@/core/audio';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { createAudioPill } from '@/ui/AudioToggle';
import { TouchControls } from '@/ui/TouchControls';
import { StageIntroBanner } from '@/ui/StageIntroBanner';

/**
 * Heads-up display, running as a parallel scene above the game.
 * Adapts to `Phaser.Scale.EXPAND` viewports on creation and window resize.
 */
export class HudScene extends Phaser.Scene {
  private topBar!: Phaser.GameObjects.Rectangle;
  private titleText!: Phaser.GameObjects.Text;
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private aiBadge?: Phaser.GameObjects.Text;
  private audioPill!: Phaser.GameObjects.Container;
  private pauseBtn!: Phaser.GameObjects.Text;
  private toastBox!: Phaser.GameObjects.Container;
  private toastBg!: Phaser.GameObjects.Graphics;
  private toast!: Phaser.GameObjects.Text;
  private toastTimer?: Phaser.Time.TimerEvent;
  private introBanner?: StageIntroBanner;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';

  constructor() {
    super(SCENES.HUD);
  }

  create(data: {
    levelId?: string;
    aiSource?: 'ai' | 'offline';
    aiStyle?: string;
    showIntro?: boolean;
  }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    this.aiBadge = undefined;
    this.introBanner = undefined;
    const level = getLevel(this.levelId);
    const { w, h, cx } = viewport(this);

    this.topBar = this.add
      .rectangle(0, 0, w, 54, 0x0b1220, 0.5)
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

    const isAi = this.levelId === AI_STAGE_ID;
    this.titleText = this.add
      .text(cx, isAi ? 8 : 16, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: isAi ? '16px' : '17px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    if (isAi) {
      const modePart = data.aiStyle ? ` · ${data.aiStyle.toUpperCase()}` : '';
      const badgeLabel = (data.aiSource === 'ai' ? '✦ AI ARCHITECT' : '✦ OFFLINE REMIX') + modePart;
      this.aiBadge = this.add
        .text(cx, 38, badgeLabel, {
          fontFamily: GAME.MONO,
          fontSize: '10px',
          color: data.aiSource === 'ai' ? '#e9d5ff' : '#9fb4cc',
          backgroundColor: data.aiSource === 'ai' ? '#2e1a4a' : '#16202e',
          padding: { x: 8, y: 2 },
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.hud);
    }

    this.livesText = this.add
      .text(w - 104, 27, '', { fontFamily: GAME.FONT, fontSize: '20px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.audioPill = createAudioPill(this, w - 64, 27, { compact: true });

    this.pauseBtn = this.add
      .text(w - 22, 27, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    this.toastBox = this.add
      .container(cx, h - 54)
      .setDepth(DEPTH.hud)
      .setAlpha(0);
    this.toastBg = this.add.graphics();
    this.toast = this.add
      .text(0, 0, '', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#f1f5f9',
        align: 'center',
        wordWrap: { width: 580 },
      })
      .setOrigin(0.5);
    this.toastBox.add([this.toastBg, this.toast]);

    if (level && data.showIntro) {
      this.introBanner = new StageIntroBanner(this, {
        level,
        aiSource: data.aiSource,
        aiStyle: data.aiStyle,
      });
    }

    this.refreshStats();

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('toast', ({ text }) => this.showToast(text)),
    );

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    const onResize = (): void => this.layout();
    this.scale.on('resize', onResize);

    this.events.once('shutdown', () => {
      this.scale.off('resize', onResize);
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.toastTimer?.remove(false);
      this.introBanner?.destroy();
      this.introBanner = undefined;
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  private layout(): void {
    const { w, h, cx } = viewport(this);
    this.topBar.setSize(w, 54);
    this.titleText.setX(cx);
    this.aiBadge?.setX(cx);
    this.livesText.setX(w - 104);
    this.audioPill.setX(w - 64);
    this.pauseBtn.setX(w - 22);
    this.toastBox.setPosition(cx, h - 54);
    this.introBanner?.layout();
    this.touch?.layout();
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
  }

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toastBox);
    this.toastTimer?.remove(false);
    const { h } = viewport(this);
    if (!text) {
      this.toast.setText('');
      this.toastBg.clear();
      this.toastBox.setAlpha(0);
      return;
    }

    this.toast.setText(text);
    const pillW = Math.min(620, Math.max(180, this.toast.width + 36));
    const pillH = Math.max(32, this.toast.height + 16);
    this.toastBg.clear();
    this.toastBg.fillStyle(0x070d18, 0.86);
    this.toastBg.fillRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, pillH / 2);
    this.toastBg.lineStyle(1, 0x38bdf8, 0.45);
    this.toastBg.strokeRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, pillH / 2);

    this.toastBox.setY(h - 42).setAlpha(0);

    this.tweens.add({
      targets: this.toastBox,
      alpha: 1,
      y: h - 54,
      duration: 200,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.toastTimer = this.time.delayedCall(3800, () => {
          this.tweens.add({
            targets: this.toastBox,
            alpha: 0,
            y: h - 46,
            duration: 320,
            ease: 'Cubic.easeIn',
          });
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    audio.playPause(this);
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
