import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { audio } from '@/core/audio';
import { bus } from '@/core/EventBus';
import { audioSettings } from '@/systems/AudioSettings';

export interface AudioPillOptions {
  compact?: boolean;
  depth?: number;
}

/**
 * Clickable audio mute pill shared across menus and the in-game HUD.
 * Syncs automatically with `audioSettings` via the global event bus.
 */
export function createAudioPill(
  scene: Phaser.Scene,
  x: number,
  y: number,
  options: AudioPillOptions = {},
): Phaser.GameObjects.Container {
  const compact = options.compact ?? false;
  const width = compact ? 54 : 112;
  const height = 26;

  const bg = scene.add
    .rectangle(0, 0, width, height, 0x16202e, 0.88)
    .setStrokeStyle(1.5, 0xffffff, 0.25);

  const label = scene.add
    .text(0, 0, '', {
      fontFamily: GAME.MONO,
      fontSize: '12px',
      color: '#eaf3ff',
    })
    .setOrigin(0.5);

  const container = scene.add
    .container(x, y, [bg, label])
    .setSize(width, height)
    .setScrollFactor(0)
    .setDepth(options.depth ?? DEPTH.hud)
    .setInteractive({ useHandCursor: true });

  const render = (): void => {
    const muted = audioSettings.muted;
    label.setText(compact ? (muted ? '♪ OFF' : '♪ ON') : muted ? '♪ MUTED (M)' : '♪ SOUND (M)');
    label.setColor(muted ? '#ff9ea8' : '#b7f0c8');
    bg.setStrokeStyle(1.5, muted ? 0xff8ba5 : 0x7ef2d0, 0.45);
  };

  render();

  container.on('pointerover', () => {
    bg.setFillStyle(0x233246, 0.96);
    audio.playUiMove(scene);
  });

  container.on('pointerout', () => {
    bg.setFillStyle(0x16202e, 0.88);
  });

  container.on('pointerdown', () => {
    const muted = audioSettings.toggleMute();
    scene.sound.mute = muted;
    if (!muted) audio.playUiConfirm(scene);
    scene.tweens.add({
      targets: container,
      scale: 1.08,
      duration: 75,
      yoyo: true,
    });
  });

  const off = bus.on('audio:changed', render);
  scene.events.once('shutdown', off);
  container.once('destroy', off);

  return container;
}
