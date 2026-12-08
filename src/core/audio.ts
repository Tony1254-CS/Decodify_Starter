import Phaser from 'phaser';
import { bus } from '@/core/EventBus';
import { audioSettings } from '@/systems/AudioSettings';
import type { ThemeName } from '@/types';

export const AUDIO = {
  jump: 'jump',
  land: 'land',
  coin: 'coin',
  stomp: 'stomp',
  spring: 'spring',
  hurt: 'hurt',
  death: 'death',
  npc: 'npc',
  win: 'win',
  gameover: 'gameover',
  uiMove: 'ui-move',
  uiConfirm: 'ui-confirm',
  uiLocked: 'ui-locked',
  pause: 'pause',
  resume: 'resume',
  dash: 'dash',
  shard: 'shard',
  checkpoint: 'checkpoint',
  telegraph: 'telegraph',
  bossHit: 'boss-hit',
  bossDefeat: 'boss-defeat',
  bombDrop: 'bomb-drop',
  bombExplode: 'bomb-explode',
  musicMenu: 'music-menu',
  musicMeadow: 'music-meadow',
  musicDusk: 'music-dusk',
  musicCyber: 'music-cyber',
  musicCore: 'music-core',
} as const;

const SFX_FILES: Array<[key: string, path: string]> = [
  [AUDIO.jump, 'audio/jump.wav'],
  [AUDIO.land, 'audio/land.wav'],
  [AUDIO.coin, 'audio/coin.wav'],
  [AUDIO.stomp, 'audio/stomp.wav'],
  [AUDIO.spring, 'audio/spring.wav'],
  [AUDIO.hurt, 'audio/hurt.wav'],
  [AUDIO.death, 'audio/death.wav'],
  [AUDIO.npc, 'audio/npc.wav'],
  [AUDIO.win, 'audio/win.wav'],
  [AUDIO.gameover, 'audio/gameover.wav'],
  [AUDIO.uiMove, 'audio/ui-move.wav'],
  [AUDIO.uiConfirm, 'audio/ui-confirm.wav'],
  [AUDIO.uiLocked, 'audio/ui-locked.wav'],
  [AUDIO.pause, 'audio/pause.wav'],
  [AUDIO.resume, 'audio/resume.wav'],
  [AUDIO.dash, 'audio/dash.wav'],
  [AUDIO.shard, 'audio/shard.wav'],
  [AUDIO.checkpoint, 'audio/checkpoint.wav'],
  [AUDIO.telegraph, 'audio/telegraph.wav'],
  [AUDIO.bossHit, 'audio/boss-hit.wav'],
  [AUDIO.bossDefeat, 'audio/boss-defeat.wav'],
  [AUDIO.bombDrop, 'audio/bomb-drop.wav'],
  [AUDIO.bombExplode, 'audio/bomb-explode.wav'],
];

const MUSIC_FILES: Array<[key: string, path: string]> = [
  [AUDIO.musicMenu, 'audio/music-menu.ogg'],
  [AUDIO.musicMeadow, 'audio/music-meadow.ogg'],
  [AUDIO.musicDusk, 'audio/music-dusk.ogg'],
  [AUDIO.musicCyber, 'audio/music-cyber.ogg'],
  [AUDIO.musicCore, 'audio/music-core.ogg'],
];

// C major pentatonic scale intervals in cents for coin collection streaks.
const COIN_SCALE_CENTS = [0, 200, 400, 700, 900, 1200, 1400, 1600] as const;
const COIN_COMBO_WINDOW_MS = 1350;

export interface SfxOptions {
  volume?: number;
  detune?: number;
  rate?: number;
}

interface FadeJob {
  track: Phaser.Sound.BaseSound;
  from: number;
  to: number;
  startMs: number;
  durationMs: number;
  onComplete?: () => void;
}

function readTrackVolume(track: Phaser.Sound.BaseSound): number {
  const maybe = track as unknown as { volume?: number };
  return typeof maybe.volume === 'number' ? maybe.volume : 0;
}

function writeTrackVolume(track: Phaser.Sound.BaseSound, volume: number): void {
  const maybe = track as unknown as { setVolume?: (v: number) => void; volume?: number };
  if (typeof maybe.setVolume === 'function') {
    maybe.setVolume(volume);
  } else {
    maybe.volume = volume;
  }
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function jitter(rangeCents: number): number {
  return Math.round((Math.random() * 2 - 1) * rangeCents);
}

/**
 * Central audio engine for Decodify.
 *
 * Design principles:
 *   1. Opt-in & resilient: missing audio files never crash or throw.
 *   2. Scene-independent music crossfades and pause ducking.
 *   3. Musical feedback: coin streaks climb a pentatonic scale; landing &
 *      stomps scale with impact and combo; UI sounds stay soft and tactile.
 */
class AudioController {
  private currentMusic?: Phaser.Sound.BaseSound;
  private currentMusicKey?: string;
  private pendingMusicKey?: string;
  private duckFactor = 1;
  private lastCoinAt = -Infinity;
  private coinCombo = 0;
  private fades: FadeJob[] = [];
  private fadeTimer?: ReturnType<typeof setInterval>;
  private lastManager?: Phaser.Sound.BaseSoundManager;
  private lastMuteToggleAt = -Infinity;

  /** Queue all game audio in PreloadScene. Safe if files are absent. */
  preload(scene: Phaser.Scene): void {
    for (const [key, path] of [...SFX_FILES, ...MUSIC_FILES]) {
      if (!scene.cache.audio.exists(key)) {
        scene.load.audio(key, path);
      }
    }
  }

  /** Choose the matching looping music track for a level theme. */
  musicKeyForTheme(theme?: ThemeName | string): string {
    if (theme === 'core') return AUDIO.musicCore;
    if (theme === 'cyber') return AUDIO.musicCyber;
    if (theme === 'dusk' || theme === 'cave' || theme === 'crystal') return AUDIO.musicDusk;
    return AUDIO.musicMeadow;
  }

  /** Sync Phaser's SoundManager with persisted mute/volume settings for a scene. */
  bindScene(scene: Phaser.Scene): void {
    this.lastManager = scene.sound;
    scene.sound.mute = audioSettings.muted;

    const offAudio = bus.on('audio:changed', ({ muted }) => {
      if (this.lastManager) this.lastManager.mute = muted;
      this.refreshMusicVolume(140);
    });

    const onKeyM = (): void => {
      const t = nowMs();
      if (t - this.lastMuteToggleAt < 80) return;
      this.lastMuteToggleAt = t;
      const muted = audioSettings.toggleMute();
      scene.sound.mute = muted;
      if (!muted) this.playUiConfirm(scene);
      bus.emit('toast', { text: muted ? 'Audio muted (M)' : 'Audio unmuted (M)' });
    };

    scene.input.keyboard?.on('keydown-M', onKeyM);

    scene.events.once('shutdown', () => {
      offAudio();
      scene.input.keyboard?.off('keydown-M', onKeyM);
    });
  }

  /** Play any sound effect safely, scaling by SFX master volume. */
  playSfx(scene: Phaser.Scene, key: string, options: SfxOptions = {}): void {
    if (!scene?.sound || audioSettings.muted || audioSettings.sfxVolume <= 0) return;
    if (!scene.cache?.audio?.exists(key)) return;

    const volume = Phaser.Math.Clamp((options.volume ?? 1) * audioSettings.sfxVolume, 0, 1);
    if (volume <= 0.001) return;

    scene.sound.play(key, {
      volume,
      detune: options.detune ?? 0,
      rate: options.rate ?? 1,
    });
  }

  /* -------------------------------------------------------- gameplay SFX */

  playJump(scene: Phaser.Scene, airJump = false): void {
    this.playSfx(scene, AUDIO.jump, {
      volume: airJump ? 0.68 : 0.72,
      detune: (airJump ? 240 : 0) + jitter(50),
    });
  }

  playDash(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.dash, { volume: 0.74, detune: jitter(45) });
  }

  playShard(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.shard, { volume: 0.82 });
  }

  playCheckpoint(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.checkpoint, { volume: 0.78 });
  }

  playTelegraph(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.telegraph, { volume: 0.56, detune: jitter(40) });
  }

  playBossHit(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.bossHit, { volume: 0.88 });
  }

  playBossDefeat(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.bossDefeat, { volume: 0.9 });
  }

  playBombDrop(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.bombDrop, { volume: 0.52, detune: jitter(45) });
  }

  playBombExplode(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.bombExplode, { volume: 0.62, detune: jitter(50) });
  }

  playLand(scene: Phaser.Scene, impactSpeed: number): void {
    if (impactSpeed < 145) return;
    const t = Phaser.Math.Clamp((impactSpeed - 145) / 480, 0, 1);
    this.playSfx(scene, AUDIO.land, {
      volume: 0.24 + t * 0.34,
      detune: jitter(70),
    });
  }

  playCoin(scene: Phaser.Scene, timeMs = nowMs()): void {
    if (timeMs - this.lastCoinAt <= COIN_COMBO_WINDOW_MS) {
      this.coinCombo = Math.min(this.coinCombo + 1, COIN_SCALE_CENTS.length - 1);
    } else {
      this.coinCombo = 0;
    }
    this.lastCoinAt = timeMs;
    this.playSfx(scene, AUDIO.coin, {
      volume: 0.78,
      detune: COIN_SCALE_CENTS[this.coinCombo],
    });
  }

  playStomp(scene: Phaser.Scene, comboCount = 0): void {
    const step = Math.min(Math.max(0, comboCount), 6);
    this.playSfx(scene, AUDIO.stomp, {
      volume: 0.85,
      detune: step * 150,
    });
  }

  playSpring(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.spring, { volume: 0.8, detune: jitter(35) });
  }

  playHurt(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.hurt, { volume: 0.82 });
  }

  playDeath(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.death, { volume: 0.82 });
  }

  playNpc(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.npc, { volume: 0.56, detune: jitter(130) });
  }

  playWin(scene: Phaser.Scene): void {
    this.duckMusic(0.16, 220);
    this.playSfx(scene, AUDIO.win, { volume: 0.86 });
  }

  playGameOver(scene: Phaser.Scene): void {
    this.duckMusic(0.16, 220);
    this.playSfx(scene, AUDIO.gameover, { volume: 0.8 });
  }

  /* -------------------------------------------------------------- UI SFX */

  playUiMove(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.uiMove, { volume: 0.45, detune: jitter(30) });
  }

  playUiConfirm(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.uiConfirm, { volume: 0.6 });
  }

  playUiLocked(scene: Phaser.Scene): void {
    this.playSfx(scene, AUDIO.uiLocked, { volume: 0.62 });
  }

  playPause(scene: Phaser.Scene): void {
    this.duckMusic(0.28, 220);
    this.playSfx(scene, AUDIO.pause, { volume: 0.58 });
  }

  playResume(scene: Phaser.Scene): void {
    this.unduckMusic(260);
    this.playSfx(scene, AUDIO.resume, { volume: 0.58 });
  }

  /* -------------------------------------------------------- music & fades */

  /**
   * Crossfade smoothly into a looping music track. Handles browser autoplay
   * locks transparently by arming unlock listeners until the first gesture.
   */
  playMusic(scene: Phaser.Scene, key: string): void {
    if (!scene?.sound) return;
    this.lastManager = scene.sound;
    this.duckFactor = 1;
    this.pendingMusicKey = key;

    if (!scene.cache?.audio?.exists(key)) return;

    if (scene.sound.locked) {
      const unlockAndPlay = (): void => {
        if (this.pendingMusicKey) {
          this.startTrack(scene, this.pendingMusicKey);
        }
      };
      scene.sound.once('unlocked', unlockAndPlay);
      const tryUnlock = (): void => {
        if (scene.sound.locked) scene.sound.unlock();
        else unlockAndPlay();
      };
      scene.input.once('pointerdown', tryUnlock);
      scene.input.keyboard?.once('keydown', tryUnlock);
      scene.events.once('shutdown', () => {
        scene.sound.off('unlocked', unlockAndPlay);
      });
      return;
    }

    this.startTrack(scene, key);
  }

  duckMusic(factor = 0.28, durationMs = 220): void {
    this.duckFactor = Phaser.Math.Clamp(factor, 0, 1);
    this.refreshMusicVolume(durationMs);
  }

  unduckMusic(durationMs = 280): void {
    this.duckFactor = 1;
    this.refreshMusicVolume(durationMs);
  }

  private targetMusicVolume(): number {
    return Phaser.Math.Clamp(audioSettings.musicVolume * this.duckFactor, 0, 1);
  }

  private refreshMusicVolume(durationMs = 150): void {
    if (!this.currentMusic) return;
    const target = this.targetMusicVolume();
    this.scheduleFade(this.currentMusic, target, durationMs);
  }

  private startTrack(scene: Phaser.Scene, key: string): void {
    if (!scene.cache?.audio?.exists(key)) return;

    if (this.currentMusic && this.currentMusicKey === key) {
      if (!this.currentMusic.isPlaying) {
        this.currentMusic.play({ loop: true, volume: 0 });
      }
      this.scheduleFade(this.currentMusic, this.targetMusicVolume(), 380);
      return;
    }

    const previous = this.currentMusic;
    if (previous) {
      this.scheduleFade(previous, 0, 420, () => {
        previous.stop();
        previous.destroy();
      });
    }

    const next = scene.sound.add(key, { loop: true, volume: 0 });
    next.play({ loop: true, volume: 0 });
    this.currentMusic = next;
    this.currentMusicKey = key;
    this.scheduleFade(next, this.targetMusicVolume(), 560);
  }

  private scheduleFade(
    track: Phaser.Sound.BaseSound,
    to: number,
    durationMs: number,
    onComplete?: () => void,
  ): void {
    this.fades = this.fades.filter((job) => job.track !== track);

    if (durationMs <= 16) {
      writeTrackVolume(track, to);
      onComplete?.();
      return;
    }

    this.fades.push({
      track,
      from: readTrackVolume(track),
      to,
      startMs: nowMs(),
      durationMs,
      onComplete,
    });

    if (!this.fadeTimer) {
      this.fadeTimer = setInterval(() => this.stepFades(), 16);
    }
  }

  private stepFades(): void {
    const tNow = nowMs();
    const remaining: FadeJob[] = [];

    for (const job of this.fades) {
      const progress = Math.min(1, (tNow - job.startMs) / job.durationMs);
      // Smoothstep curve for natural logarithmic-feeling volume ramps.
      const eased = progress * progress * (3 - 2 * progress);
      const vol = job.from + (job.to - job.from) * eased;
      writeTrackVolume(job.track, vol);

      if (progress >= 1) {
        job.onComplete?.();
      } else {
        remaining.push(job);
      }
    }

    this.fades = remaining;
    if (this.fades.length === 0 && this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = undefined;
    }
  }
}

export const audio = new AudioController();
