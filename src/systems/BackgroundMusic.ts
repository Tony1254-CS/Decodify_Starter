import type Phaser from 'phaser';
import type { ThemeName } from '@/types';

const MUSIC: Record<string, string> = {
  menu: 'music-menu',
  meadow: 'music-meadow',
  cave: 'music-dusk',
  dusk: 'music-dusk',
  cyber: 'music-cyber',
  void: 'music-core',
};

const AUDIO_FILES: Array<[key: string, path: string]> = [
  ['music-menu', 'audio/music-menu.ogg'],
  ['music-meadow', 'audio/music-meadow.ogg'],
  ['music-dusk', 'audio/music-dusk.ogg'],
  ['music-cyber', 'audio/music-cyber.ogg'],
  ['music-core', 'audio/music-core.ogg'],
];

class BackgroundMusic {
  private track?: Phaser.Sound.BaseSound;
  private manager?: Phaser.Sound.BaseSoundManager;
  private currentKey?: string;
  private muted = false;
  private requestVersion = 0;

  forTheme(theme?: ThemeName | string): string {
    return MUSIC[theme ?? 'meadow'] ?? MUSIC.meadow;
  }

  /** Warm a track in the background without blocking scene boot. */
  warm(scene: Phaser.Scene, key: string): void {
    if (scene.cache.audio.exists(key)) return;
    const asset = AUDIO_FILES.find(([assetKey]) => assetKey === key);
    if (!asset) return;
    scene.load.audio(asset[0], asset[1]);
    if (!scene.load.isLoading()) scene.load.start();
  }

  private unlockAudio(scene: Phaser.Scene): void {
    if (!scene.sound.locked) return;
    const ctx = (scene.sound as { context?: AudioContext }).context;
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    scene.sound.unlock();
  }

  play(scene: Phaser.Scene, key: string, muted: boolean): void {
    const version = ++this.requestVersion;
    this.muted = muted;
    this.manager = scene.sound;
    this.manager.mute = muted;
    // Unlock immediately while still inside a user gesture (e.g. Enter on Title).
    this.unlockAudio(scene);

    if (!scene.cache.audio.exists(key)) {
      const asset = AUDIO_FILES.find(([assetKey]) => assetKey === key);
      if (!asset) return;
      scene.load.audio(asset[0], asset[1]);
      scene.load.once('complete', () => {
        if (version === this.requestVersion && scene.cache.audio.exists(key)) {
          this.startWhenUnlocked(scene, key, version);
        }
      });
      if (!scene.load.isLoading()) scene.load.start();
      return;
    }

    this.startWhenUnlocked(scene, key, version);
  }

  private startWhenUnlocked(scene: Phaser.Scene, key: string, version: number): void {
    this.unlockAudio(scene);
    if (scene.sound.locked) {
      const onUnlocked = (): void => {
        scene.sound.off('unlocked', onUnlocked);
        if (version === this.requestVersion) this.startTrack(scene, key);
      };
      scene.sound.once('unlocked', onUnlocked);
      scene.input.once('pointerdown', () => this.unlockAudio(scene));
      scene.input.keyboard?.once('keydown', () => this.unlockAudio(scene));
      return;
    }
    this.startTrack(scene, key);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.manager) this.manager.mute = muted;
  }

  private startTrack(scene: Phaser.Scene, key: string): void {
    if (this.currentKey === key && this.track?.isPlaying) {
      return;
    }

    this.track?.stop();
    this.track?.destroy();
    try {
      this.track = scene.sound.add(key, { loop: true, volume: 0.24 });
      this.track.play();
      this.currentKey = key;
    } catch {
      // Audio is optional; a decode/device failure must never block gameplay.
    }
  }
}

export const backgroundMusic = new BackgroundMusic();
