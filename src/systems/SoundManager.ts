import type { SignalSource, SignalTarget } from '@/types';
import { backgroundMusic } from '@/systems/BackgroundMusic';

const MUTE_KEY = 'decodify.muted.v1';

/**
 * Zero-asset Web Audio API synthesizer.
 * Safe to import in Node/Vitest: never accesses `window` or `AudioContext` at import time.
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor() {
    this.muted = this.loadMuteFlag();
  }

  get isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.saveMuteFlag(this.muted);
    backgroundMusic.setMuted(this.muted);
    return this.muted;
  }

  playSignal(source: SignalSource, target: SignalTarget): void {
    if (source === 'takeoff' && target === 'bridge') {
      this.toneSequence([
        { freq: 523, dur: 0.06, type: 'triangle', gain: 0.1 },
        { freq: 698, dur: 0.08, type: 'triangle', gain: 0.1, delay: 0.05 },
      ]);
    } else if (source === 'takeoff' && target === 'stun') {
      this.toneSequence([
        { freq: 784, dur: 0.06, type: 'sawtooth', gain: 0.07 },
        { freq: 523, dur: 0.09, type: 'triangle', gain: 0.09, delay: 0.05 },
      ]);
    } else if (source === 'land' && target === 'bridge') {
      this.toneSequence([
        { freq: 440, dur: 0.05, type: 'triangle', gain: 0.09 },
        { freq: 587, dur: 0.08, type: 'triangle', gain: 0.09, delay: 0.04 },
      ]);
    } else {
      this.toneSequence([
        { freq: 330, dur: 0.06, type: 'square', gain: 0.07 },
        { freq: 220, dur: 0.1, type: 'triangle', gain: 0.1, delay: 0.05 },
      ]);
    }
  }

  playSwap(): void {
    this.toneSequence([
      { freq: 620, dur: 0.04, type: 'sine', gain: 0.09 },
      { freq: 930, dur: 0.06, type: 'sine', gain: 0.09, delay: 0.035 },
    ]);
  }

  playCoin(): void {
    this.toneSequence([
      { freq: 880, dur: 0.05, type: 'sine', gain: 0.09 },
      { freq: 1320, dur: 0.09, type: 'sine', gain: 0.09, delay: 0.045 },
    ]);
  }

  playRelay(): void {
    this.toneSequence([
      { freq: 523, dur: 0.05, type: 'triangle', gain: 0.1 },
      { freq: 659, dur: 0.05, type: 'triangle', gain: 0.1, delay: 0.045 },
      { freq: 1046, dur: 0.12, type: 'sine', gain: 0.11, delay: 0.09 },
    ]);
  }

  playStomp(): void {
    this.toneSequence([
      { freq: 260, dur: 0.05, type: 'square', gain: 0.08 },
      { freq: 420, dur: 0.08, type: 'triangle', gain: 0.09, delay: 0.04 },
    ]);
  }

  playSpring(): void {
    this.toneSequence([
      { freq: 340, dur: 0.05, type: 'sine', gain: 0.1 },
      { freq: 680, dur: 0.06, type: 'sine', gain: 0.1, delay: 0.04 },
      { freq: 960, dur: 0.09, type: 'sine', gain: 0.09, delay: 0.08 },
    ]);
  }

  playCheckpoint(): void {
    this.toneSequence([
      { freq: 587, dur: 0.07, type: 'sine', gain: 0.09 },
      { freq: 880, dur: 0.12, type: 'sine', gain: 0.1, delay: 0.06 },
    ]);
  }

  playHurt(): void {
    this.toneSequence([
      { freq: 220, dur: 0.09, type: 'sawtooth', gain: 0.1 },
      { freq: 140, dur: 0.14, type: 'sawtooth', gain: 0.09, delay: 0.07 },
    ]);
  }

  playVictory(): void {
    this.toneSequence([
      { freq: 523, dur: 0.08, type: 'triangle', gain: 0.1 },
      { freq: 659, dur: 0.08, type: 'triangle', gain: 0.1, delay: 0.07 },
      { freq: 784, dur: 0.08, type: 'triangle', gain: 0.1, delay: 0.14 },
      { freq: 1046, dur: 0.22, type: 'triangle', gain: 0.11, delay: 0.21 },
    ]);
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      if (!this.ctx) this.ctx = new AudioCtor();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private toneSequence(
    notes: Array<{ freq: number; dur: number; type: OscillatorType; gain: number; delay?: number }>,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const baseTime = ctx.currentTime;
      for (const note of notes) {
        const start = baseTime + (note.delay ?? 0);
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        osc.type = note.type;
        osc.frequency.setValueAtTime(note.freq, start);

        amp.gain.setValueAtTime(0.0001, start);
        amp.gain.exponentialRampToValueAtTime(note.gain, start + 0.01);
        amp.gain.exponentialRampToValueAtTime(0.0001, start + note.dur);

        osc.connect(amp);
        amp.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + note.dur + 0.015);
      }
    } catch {
      // Never let audio failures interrupt gameplay.
    }
  }

  private loadMuteFlag(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage?.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private saveMuteFlag(muted: boolean): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage?.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      // Ignore storage errors.
    }
  }
}

export const sound = new SoundManager();
