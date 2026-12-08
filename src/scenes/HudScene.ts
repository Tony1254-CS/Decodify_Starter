import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { sound } from '@/systems/SoundManager';
import { TouchControls } from '@/ui/TouchControls';

/**
 * Heads-up display, running as a parallel scene above the game.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private wireText!: Phaser.GameObjects.Text;
  private pulseText!: Phaser.GameObjects.Text;
  private muteText!: Phaser.GameObjects.Text;
  private aiStatusText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private toastTimer?: Phaser.Time.TimerEvent;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, 54, 0x0b1220, 0.62)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(26, 27, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(44, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(104, 27, '', { fontFamily: GAME.MONO, fontSize: '13px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2, 11, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    this.wireText = this.add
      .text(GAME.WIDTH / 2, 35, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#7ef2d0',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);

    this.pulseText = this.add
      .text(GAME.WIDTH - 196, 27, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#9fb4cc',
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.aiStatusText = this.add
      .text(190, 27, '', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#9fb4cc',
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.muteText = this.add
      .text(GAME.WIDTH - 96, 27, '', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#ffffff',
        backgroundColor: '#176448',
        padding: { x: 7, y: 5 },
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        const muted = sound.toggleMute();
        this.refreshStats();
        this.showToast(muted ? 'Music and sound effects muted · M to restore' : 'Music and sound effects on');
      });

    this.livesText = this.add
      .text(GAME.WIDTH - 48, 27, '', { fontFamily: GAME.FONT, fontSize: '19px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH - 22, 27, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    this.toast = this.add
      .text(GAME.WIDTH / 2, 78, '', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: '#ffffff',
        backgroundColor: '#0b1220dd',
        padding: { x: 14, y: 8 },
        align: 'center',
        wordWrap: { width: 780 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.refreshStats();
    this.refreshWiring();

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('wiring:changed', () => this.refreshWiring()),
      bus.on('ai:status', () => this.refreshStats()),
      bus.on('toast', ({ text }) => {
        this.refreshStats();
        this.showToast(text);
      }),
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
      this.toastTimer?.remove(false);
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  override update(): void {
    const gameScene = this.scene.get(SCENES.GAME);
    const now = gameScene?.time?.now ?? 0;
    const bridgeLeft = Math.max(0, gameState.bridgeActiveUntil - now);
    const stunLeft = Math.max(0, gameState.stunActiveUntil - now);

    const parts: string[] = [];
    if (bridgeLeft > 0) parts.push(`BRIDGE ${(bridgeLeft / 1000).toFixed(1)}s`);
    if (stunLeft > 0) parts.push(`STUN ${(stunLeft / 1000).toFixed(1)}s`);
    this.pulseText.setText(parts.join(' · '));
    this.pulseText.setColor(parts.length > 0 ? '#7ef2d0' : '#9fb4cc');
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    this.muteText
      .setText(sound.isMuted ? 'SFX OFF [M]' : 'SFX ON [M]')
      .setStyle({ backgroundColor: sound.isMuted ? '#6b2938' : '#176448' });
    this.aiStatusText.setText(
      gameState.aiMode === 'idle' ? '' : gameState.aiMode === 'live' ? 'AI · LIVE' : 'AI · OFFLINE',
    );
    this.aiStatusText.setColor(gameState.aiMode === 'live' ? '#7ef2d0' : '#b9c9dd');
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
  }

  private refreshWiring(): void {
    if (gameState.wiring === 'A') {
      this.wireText.setText('WIRE A · JUMP→BRIDGE · LAND→STUN').setColor('#7ef2d0');
    } else {
      this.wireText.setText('WIRE B · JUMP→STUN · LAND→BRIDGE').setColor('#ffd166');
    }
  }

  private showToast(text: string): void {
    this.toastTimer?.remove(false);
    this.tweens.killTweensOf(this.toast);
    if (!text) {
      this.toast.setAlpha(0);
      return;
    }
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.toastTimer = this.time.delayedCall(4200, () => {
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
