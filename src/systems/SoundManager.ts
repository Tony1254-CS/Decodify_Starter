import type { SignalSource, SignalTarget } from '@/types';

/** All sound is synthesized locally. No samples or network requests. */
class SoundManager {
  private context?: AudioContext;
  private master?: GainNode;
  private musicTimer?: ReturnType<typeof setInterval>;
  private initialized = false;
  private musicEnabled = false;
  private beat = 0;
  isMuted = false;

  init(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;
    try {
      this.isMuted = localStorage.getItem('decodify.muted.v1') === 'true';
    } catch {
      /* private mode */
    }
    const unlock = () => {
      try {
        this.context ??= new AudioContext();
        if (!this.master) {
          this.master = this.context.createGain();
          this.master.gain.value = this.isMuted ? 0 : 0.18;
          this.master.connect(this.context.destination);
        }
        void this.context.resume().catch(() => {});
        if (!this.musicTimer)
          this.musicTimer = setInterval(() => {
            if (this.musicEnabled && !this.isMuted)
              this.tone([130.81, 196, 174.61, 220][this.beat++ % 4], 0, 'sine', 0.24, 0.17);
          }, 560);
      } catch {
        /* Audio is optional, including in headless browsers. */
      }
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  setMusic(enabled: boolean): void {
    this.musicEnabled = enabled;
  }
  toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.master && this.context)
      this.master.gain.setValueAtTime(this.isMuted ? 0 : 0.18, this.context.currentTime);
    try {
      localStorage.setItem('decodify.muted.v1', String(this.isMuted));
    } catch {
      /* private mode */
    }
    return this.isMuted;
  }

  private tone(
    hz: number,
    delay = 0,
    wave: OscillatorType = 'triangle',
    duration = 0.14,
    volume = 0.55,
    filtered = false,
  ): void {
    if (this.isMuted || !this.context || !this.master || this.context.state !== 'running') return;
    try {
      const ctx = this.context,
        start = ctx.currentTime + delay;
      const oscillator = ctx.createOscillator(),
        envelope = ctx.createGain();
      oscillator.type = wave;
      oscillator.frequency.value = hz;
      envelope.gain.setValueAtTime(0.001, start);
      envelope.gain.exponentialRampToValueAtTime(volume, start + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
      if (filtered) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1100;
        oscillator.connect(filter);
        filter.connect(envelope);
        oscillator.onended = () => {
          oscillator.disconnect();
          filter.disconnect();
          envelope.disconnect();
        };
      } else {
        oscillator.connect(envelope);
        oscillator.onended = () => {
          oscillator.disconnect();
          envelope.disconnect();
        };
      }
      envelope.connect(this.master);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.01);
    } catch {
      /* A closed audio device must never interrupt gameplay. */
    }
  }
  playSignal(source: SignalSource, target: SignalTarget): void {
    const pair =
      source === 'takeoff'
        ? target === 'bridge'
          ? [523.25, 698.46]
          : [783.99, 523.25]
        : target === 'bridge'
          ? [440, 587.33]
          : [329.63, 220];
    const wave =
      source === 'takeoff' && target === 'stun'
        ? 'sawtooth'
        : source === 'land' && target === 'stun'
          ? 'square'
          : 'triangle';
    this.tone(pair[0], 0, wave, 0.14, 0.4, wave === 'sawtooth');
    this.tone(pair[1], 0.075, 'triangle', 0.2, 0.5);
  }
  playSwap(): void {
    this.tone(880);
    this.tone(660, 0.06);
  }
  playCoin(): void {
    this.tone(1046.5, 0, 'sine', 0.09);
  }
  playRelay(): void {
    [523.25, 698.46, 1046.5].forEach((n, i) => this.tone(n, i * 0.06));
  }
  playStomp(): void {
    this.tone(164.81, 0, 'triangle', 0.12);
  }
  playSpring(): void {
    this.tone(440);
    this.tone(880, 0.07);
  }
  playCheckpoint(): void {
    [440, 554.37, 659.25].forEach((n, i) => this.tone(n, i * 0.09, 'sine', 0.3));
  }
  playHurt(): void {
    this.tone(110, 0, 'sawtooth', 0.22, 0.35, true);
  }
  playVictory(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => this.tone(n, i * 0.13, 'triangle', 0.35));
  }
}
export const sound = new SoundManager();
