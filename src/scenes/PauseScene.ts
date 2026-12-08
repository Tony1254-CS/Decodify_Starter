import Phaser from 'phaser';
import { DEPTH, GAME, SCENES, viewport } from '@/config/game';
import { audio } from '@/core/audio';
import { bus } from '@/core/EventBus';
import { audioSettings } from '@/systems/AudioSettings';
import { Button } from '@/ui/Button';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';

/** Pause overlay. Runs above the frozen game scene. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    input.clearTransient();
    audio.bindScene(this);

    const { w, h, cx, cy } = viewport(this);
    const offsetY = cy - GAME.HEIGHT / 2;

    this.add
      .rectangle(0, 0, w, h, 0x05080d, 0.72)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(cx, offsetY + 86, 'PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '50px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    new Button(this, cx, offsetY + 166, 'Resume', {
      height: 42,
      primary: true,
      onClick: () => this.resume(),
    });
    new Button(this, cx, offsetY + 218, 'Restart level', {
      height: 42,
      onClick: () => this.restart(),
    });
    new Button(this, cx, offsetY + 270, 'Quit to level select', {
      height: 42,
      onClick: () => this.quit(),
    });

    this.createAudioMixer(cx, offsetY + 382);

    this.add
      .text(cx, h - 44, 'ESC / P  resume      R  restart      M  mute      Q  quit', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const onResize = (): void => {
      if (this.scene.isActive(SCENES.PAUSE)) this.scene.restart({ levelId: this.levelId });
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));

    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-R', () => this.restart());
    this.input.keyboard?.on('keydown-Q', () => this.quit());
  }

  private createAudioMixer(centerX: number, centerY: number): void {
    const panelW = 360;
    const panelH = 126;

    this.add
      .rectangle(centerX, centerY, panelW, panelH, 0x111a28, 0.92)
      .setStrokeStyle(1.5, 0xffffff, 0.16)
      .setDepth(DEPTH.overlay);

    const updateMusic = this.createVolumeRow(
      centerX,
      centerY - 36,
      'MUSIC',
      () => audioSettings.musicVolume,
      (v) => audioSettings.setMusicVolume(v),
    );

    const updateSfx = this.createVolumeRow(
      centerX,
      centerY,
      'SFX',
      () => audioSettings.sfxVolume,
      (v) => {
        audioSettings.setSfxVolume(v);
        audio.playUiMove(this);
      },
    );

    const muteText = this.add
      .text(centerX, centerY + 38, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#b7f0c8',
        backgroundColor: '#1a2638',
        padding: { x: 12, y: 5 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        const muted = audioSettings.toggleMute();
        this.sound.mute = muted;
        if (!muted) audio.playUiConfirm(this);
      });

    const refresh = (): void => {
      updateMusic();
      updateSfx();
      muteText.setText(
        audioSettings.muted ? '♪ AUDIO: MUTED  (click or M)' : '♪ AUDIO: ON  (click or M)',
      );
      muteText.setColor(audioSettings.muted ? '#ff9ea8' : '#b7f0c8');
    };

    refresh();
    const off = bus.on('audio:changed', refresh);
    this.events.once('shutdown', off);
  }

  private createVolumeRow(
    centerX: number,
    y: number,
    label: string,
    getVal: () => number,
    setVal: (v: number) => void,
  ): () => void {
    this.add
      .text(centerX - 156, y, label, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#dbe7ff',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.overlay);

    const makeStepBtn = (x: number, text: string, delta: number): void => {
      const btn = this.add
        .text(x, y, text, {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          color: '#ffffff',
          backgroundColor: '#253247',
          padding: { x: 7, y: 2 },
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay)
        .setInteractive({ useHandCursor: true });

      btn.on('pointerover', () => btn.setBackgroundColor('#364966'));
      btn.on('pointerout', () => btn.setBackgroundColor('#253247'));
      btn.on('pointerdown', () => setVal(getVal() + delta));
    };

    makeStepBtn(centerX - 78, '-', -0.1);
    makeStepBtn(centerX + 94, '+', 0.1);

    const meter = this.add
      .text(centerX + 8, y, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#7ef2d0',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const pct = this.add
      .text(centerX + 156, y, '', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.overlay);

    return () => {
      const val = getVal();
      const filled = Math.round(val * 10);
      meter.setText(`${'█'.repeat(filled)}${'░'.repeat(10 - filled)}`);
      meter.setColor(audioSettings.muted ? '#6c7c94' : '#7ef2d0');
      pct.setText(`${Math.round(val * 100)}%`);
    };
  }

  private resume(): void {
    audio.playResume(this);
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private restart(): void {
    audio.unduckMusic(200);
    gameState.clearCheckpoint();
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, { levelId: this.levelId });
  }

  private quit(): void {
    audio.unduckMusic(200);
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.LEVEL_SELECT);
  }
}
