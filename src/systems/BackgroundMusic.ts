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

  preload(scene: Phaser.Scene): void {
    for (const [key, path] of AUDIO_FILES) {
      if (!scene.cache.audio.exists(key)) scene.load.audio(key, path);
    }
  }

  forTheme(theme?: ThemeName | string): string {
    return MUSIC[theme ?? 'meadow'] ?? MUSIC.meadow;
  }

  play(scene: Phaser.Scene, key: string, muted: boolean): void {
    this.muted = muted;
    this.manager = scene.sound;
    this.manager.mute = muted;
    if (!scene.cache.audio.exists(key)) return;

    if (scene.sound.locked) {
      const onUnlocked = (): void => {
        scene.sound.off('unlocked', onUnlocked);
        if (scene.sys.isActive()) this.startTrack(scene, key);
      };
      scene.sound.once('unlocked', onUnlocked);
      scene.input.once('pointerdown', () => scene.sound.unlock());
      scene.input.keyboard?.once('keydown', () => scene.sound.unlock());
      scene.sound.unlock();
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
    this.track = scene.sound.add(key, { loop: true, volume: 0.24 });
    this.track.play();
    this.currentKey = key;
  }
}

export const backgroundMusic = new BackgroundMusic();
