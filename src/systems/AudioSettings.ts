import { AUDIO_KEY } from '@/config/game';
import { bus } from '@/core/EventBus';
import type { StorageLike } from '@/systems/SaveManager';

export interface AudioData {
  version: 1;
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
}

const DEFAULT_MUSIC_VOLUME = 0.42;
const DEFAULT_SFX_VOLUME = 0.72;

function clampUnit(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, Math.round(value * 100) / 100));
}

function defaultAudio(): AudioData {
  return {
    version: 1,
    muted: false,
    musicVolume: DEFAULT_MUSIC_VOLUME,
    sfxVolume: DEFAULT_SFX_VOLUME,
  };
}

function detectStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * Persisted audio preferences (mute + independent Music / SFX volumes).
 *
 * Mirrors SaveManager's StorageLike seam so it is 100% unit-testable in Node
 * without a browser or Phaser instance.
 */
export class AudioSettings {
  private data: AudioData;

  constructor(private storage: StorageLike | null = detectStorage()) {
    this.data = this.load();
  }

  private load(): AudioData {
    if (!this.storage) return defaultAudio();
    try {
      const raw = this.storage.getItem(AUDIO_KEY);
      if (!raw) return defaultAudio();
      return this.migrate(JSON.parse(raw) as Partial<AudioData>);
    } catch {
      return defaultAudio();
    }
  }

  private migrate(raw: Partial<AudioData>): AudioData {
    if (raw.version !== 1) return defaultAudio();
    return {
      version: 1,
      muted: typeof raw.muted === 'boolean' ? raw.muted : false,
      musicVolume: clampUnit(raw.musicVolume, DEFAULT_MUSIC_VOLUME),
      sfxVolume: clampUnit(raw.sfxVolume, DEFAULT_SFX_VOLUME),
    };
  }

  private persist(): void {
    if (this.storage) {
      try {
        this.storage.setItem(AUDIO_KEY, JSON.stringify(this.data));
      } catch {
        // Private mode / quota — preferences simply do not persist.
      }
    }
    bus.emit('audio:changed', {
      muted: this.data.muted,
      musicVolume: this.data.musicVolume,
      sfxVolume: this.data.sfxVolume,
    });
  }

  get muted(): boolean {
    return this.data.muted;
  }

  get musicVolume(): number {
    return this.data.musicVolume;
  }

  get sfxVolume(): number {
    return this.data.sfxVolume;
  }

  get snapshot(): AudioData {
    return { ...this.data };
  }

  setMuted(muted: boolean): void {
    if (this.data.muted === muted) return;
    this.data.muted = muted;
    this.persist();
  }

  toggleMute(): boolean {
    this.setMuted(!this.data.muted);
    return this.data.muted;
  }

  setMusicVolume(volume: number): void {
    const next = clampUnit(volume, this.data.musicVolume);
    if (this.data.musicVolume === next) return;
    this.data.musicVolume = next;
    this.persist();
  }

  setSfxVolume(volume: number): void {
    const next = clampUnit(volume, this.data.sfxVolume);
    if (this.data.sfxVolume === next) return;
    this.data.sfxVolume = next;
    this.persist();
  }

  reset(): void {
    this.data = defaultAudio();
    this.persist();
  }
}

export const audioSettings = new AudioSettings();
