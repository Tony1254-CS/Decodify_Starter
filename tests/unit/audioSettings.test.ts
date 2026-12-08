import { describe, expect, it } from 'vitest';
import { AUDIO_KEY } from '@/config/game';
import { bus } from '@/core/EventBus';
import { AudioSettings } from '@/systems/AudioSettings';
import type { StorageLike } from '@/systems/SaveManager';

function memoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe('AudioSettings', () => {
  it('starts unmuted with balanced default volumes', () => {
    const settings = new AudioSettings(memoryStorage());
    expect(settings.muted).toBe(false);
    expect(settings.musicVolume).toBeGreaterThan(0);
    expect(settings.sfxVolume).toBeGreaterThan(0);
  });

  it('persists mute and volume changes across instances', () => {
    const storage = memoryStorage();
    const first = new AudioSettings(storage);
    first.toggleMute();
    first.setMusicVolume(0.25);
    first.setSfxVolume(0.9);

    const second = new AudioSettings(storage);
    expect(second.muted).toBe(true);
    expect(second.musicVolume).toBe(0.25);
    expect(second.sfxVolume).toBe(0.9);
  });

  it('clamps volume bounds and ignores NaN', () => {
    const settings = new AudioSettings(memoryStorage());
    settings.setMusicVolume(1.8);
    expect(settings.musicVolume).toBe(1);

    settings.setMusicVolume(-0.4);
    expect(settings.musicVolume).toBe(0);

    settings.setSfxVolume(Number.NaN);
    expect(settings.sfxVolume).toBe(0.72);
  });

  it('survives corrupt JSON and unknown versions', () => {
    const storage = memoryStorage();
    storage.setItem(AUDIO_KEY, '{broken');
    expect(new AudioSettings(storage).muted).toBe(false);

    storage.setItem(AUDIO_KEY, JSON.stringify({ version: 99, muted: true }));
    expect(new AudioSettings(storage).muted).toBe(false);
  });

  it('emits audio:changed on updates and reset', () => {
    const settings = new AudioSettings(memoryStorage());
    const events: Array<{ muted: boolean; musicVolume: number; sfxVolume: number }> = [];
    const off = bus.on('audio:changed', (payload) => events.push(payload));

    settings.setMuted(true);
    settings.setMusicVolume(0.6);
    settings.reset();
    off();

    expect(events).toHaveLength(3);
    expect(events[0].muted).toBe(true);
    expect(events[1].musicVolume).toBe(0.6);
    expect(events[2].muted).toBe(false);
  });
});
