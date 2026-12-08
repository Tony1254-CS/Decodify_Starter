#!/usr/bin/env python3
"""
Procedural studio-grade game audio synthesizer for Decodify.

Generates warm, low-fatigue WAV sound effects and sample-exact seamless OGG
music loops into public/audio/ using pure Python standard library + ffmpeg.
All audio is 100% original and license-free.
"""

from __future__ import annotations

import math
import os
import shutil
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

SAMPLE_RATE = 44100
ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "audio"


def clamp(v: float, lo: float = -1.0, hi: float = 1.0) -> float:
    return lo if v < lo else (hi if v > hi else v)


def soft_clip(v: float, drive: float = 1.15) -> float:
    return math.tanh(v * drive) / math.tanh(drive)


def midi_to_hz(note: float) -> float:
    return 440.0 * (2.0 ** ((note - 69.0) / 12.0))


def lowpass_one_pole(samples: list[float], cutoff_hz: float) -> list[float]:
    if cutoff_hz >= SAMPLE_RATE * 0.45:
        return samples
    rc = 1.0 / (2.0 * math.pi * cutoff_hz)
    dt = 1.0 / SAMPLE_RATE
    alpha = dt / (rc + dt)
    out = [0.0] * len(samples)
    y = 0.0
    for i, x in enumerate(samples):
        y += alpha * (x - y)
        out[i] = y
    return out


def lowpass_stereo(
    left: list[float], right: list[float], cutoff_hz: float
) -> tuple[list[float], list[float]]:
    return lowpass_one_pole(left, cutoff_hz), lowpass_one_pole(right, cutoff_hz)


def apply_fade(samples: list[float], fade_in_s: float, fade_out_s: float) -> list[float]:
    n = len(samples)
    fi = min(n, int(fade_in_s * SAMPLE_RATE))
    fo = min(n, int(fade_out_s * SAMPLE_RATE))
    out = list(samples)
    for i in range(fi):
        out[i] *= i / max(1, fi)
    for i in range(fo):
        idx = n - 1 - i
        out[idx] *= i / max(1, fo)
    return out


def normalize(samples: list[float], target_peak: float = 0.85) -> list[float]:
    peak = max((abs(s) for s in samples), default=0.0)
    if peak < 1e-6:
        return samples
    gain = target_peak / peak
    return [s * gain for s in samples]


def normalize_stereo(
    left: list[float], right: list[float], target_peak: float = 0.82
) -> tuple[list[float], list[float]]:
    peak = max(
        max((abs(s) for s in left), default=0.0),
        max((abs(s) for s in right), default=0.0),
    )
    if peak < 1e-6:
        return left, right
    gain = target_peak / peak
    return [s * gain for s in left], [s * gain for s in right]


def add_simple_reverb_mono(
    samples: list[float], wet: float = 0.22, decay: float = 0.42
) -> list[float]:
    delays_ms = [17, 29, 43, 61]
    gains = [0.55, 0.42, 0.30, 0.20]
    out = list(samples)
    n = len(samples)
    for d_ms, g in zip(delays_ms, gains):
        d = int(d_ms * SAMPLE_RATE / 1000)
        for i in range(d, n):
            out[i] += samples[i - d] * g * decay * wet * 3.0
    return out


def add_stereo_delay(
    left: list[float],
    right: list[float],
    delay_l_s: float,
    delay_r_s: float,
    feedback: float = 0.26,
    wet: float = 0.22,
    wrap: bool = False,
) -> tuple[list[float], list[float]]:
    n = len(left)
    dl = int(delay_l_s * SAMPLE_RATE)
    dr = int(delay_r_s * SAMPLE_RATE)
    out_l = list(left)
    out_r = list(right)
    echo_l = [0.0] * n
    echo_r = [0.0] * n

    for tap in range(1, 4):
        fb = feedback ** tap
        off_l = dl * tap
        off_r = dr * tap
        for i in range(n):
            src = i - off_l
            if wrap:
                src %= n
            if 0 <= src < n:
                echo_l[i] += left[src] * fb
            src_r = i - off_r
            if wrap:
                src_r %= n
            if 0 <= src_r < n:
                echo_r[i] += right[src_r] * fb

    echo_l = lowpass_one_pole(echo_l, 2800.0)
    echo_r = lowpass_one_pole(echo_r, 2800.0)
    for i in range(n):
        out_l[i] += echo_r[i] * wet  # cross-ping-pong
        out_r[i] += echo_l[i] * wet
    return out_l, out_r


def write_wav_mono(path: Path, samples: list[float]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        frames = bytearray()
        for s in samples:
            val = int(clamp(s) * 32767.0)
            frames.extend(struct.pack("<h", val))
        wf.writeframes(bytes(frames))


def write_wav_stereo(path: Path, left: list[float], right: list[float]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        frames = bytearray()
        for l, r in zip(left, right):
            vl = int(clamp(l) * 32767.0)
            vr = int(clamp(r) * 32767.0)
            frames.extend(struct.pack("<hh", vl, vr))
        wf.writeframes(bytes(frames))


def encode_ogg(ffmpeg_bin: str, wav_path: Path, ogg_path: Path, quality: int = 4) -> None:
    subprocess.run(
        [
            ffmpeg_bin,
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(wav_path),
            "-c:a",
            "libvorbis",
            "-q:a",
            str(quality),
            str(ogg_path),
        ],
        check=True,
    )


def adsr_env(t: float, dur: float, a: float, d: float, s: float, r: float) -> float:
    if t < 0 or t >= dur:
        return 0.0
    if t < a:
        return t / max(1e-5, a)
    rel_start = max(a, dur - r)
    if t >= rel_start:
        return s * max(0.0, 1.0 - (t - rel_start) / max(1e-5, r))
    if t < a + d:
        return 1.0 - (1.0 - s) * ((t - a) / max(1e-5, d))
    return s


# --------------------------------------------------------------------------- SFX


def gen_jump() -> list[float]:
    dur = 0.19
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    phase = 0.0
    phase2 = 0.0
    rng_state = 1234567
    for i in range(n):
        t = i / SAMPLE_RATE
        prog = t / dur
        # Smooth exponential glide 230 Hz -> 590 Hz
        freq = 230.0 * ((590.0 / 230.0) ** (prog ** 0.72))
        phase += 2.0 * math.pi * freq / SAMPLE_RATE
        phase2 += 2.0 * math.pi * (freq * 2.0) / SAMPLE_RATE

        # Warm triangle-sine blend
        tri = 2.0 * abs(2.0 * ((phase / (2.0 * math.pi)) % 1.0) - 1.0) - 1.0
        tone = 0.68 * math.sin(phase) + 0.22 * tri + 0.10 * math.sin(phase2)

        # Tiny airy breath transient at start
        rng_state = (1103515245 * rng_state + 12345) & 0x7FFFFFFF
        noise = (rng_state / 0x7FFFFFFF) * 2.0 - 1.0
        air = noise * math.exp(-t * 48.0) * 0.12

        env = math.sin(min(1.0, t / 0.008) * math.pi * 0.5) * math.exp(-t * 14.0)
        out[i] = (tone * env) + air

    out = lowpass_one_pole(out, 3600.0)
    out = add_simple_reverb_mono(out, wet=0.14, decay=0.32)
    return normalize(apply_fade(out, 0.003, 0.025), 0.78)


def gen_land() -> list[float]:
    dur = 0.11
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    phase = 0.0
    rng_state = 98765
    for i in range(n):
        t = i / SAMPLE_RATE
        freq = 135.0 * math.exp(-t * 14.0) + 42.0
        phase += 2.0 * math.pi * freq / SAMPLE_RATE
        rng_state = (1103515245 * rng_state + 12345) & 0x7FFFFFFF
        noise = (rng_state / 0x7FFFFFFF) * 2.0 - 1.0
        thud = math.sin(phase) * math.exp(-t * 28.0)
        dust = noise * math.exp(-t * 55.0) * 0.22
        out[i] = thud * 0.8 + dust
    out = lowpass_one_pole(out, 950.0)
    return normalize(apply_fade(out, 0.002, 0.02), 0.55)


def gen_coin() -> list[float]:
    dur = 0.34
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    # Classic uplifting dual-note sparkle: B5 -> E6
    f1 = midi_to_hz(83)  # B5
    f2 = midi_to_hz(88)  # E6
    switch_t = 0.068
    phase1 = 0.0
    phase2 = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        if t < switch_t:
            freq = f1
            env = math.sin(min(1.0, t / 0.004) * math.pi * 0.5) * math.exp(-t * 10.0)
        else:
            dt = t - switch_t
            freq = f2
            env = math.sin(min(1.0, dt / 0.004) * math.pi * 0.5) * math.exp(-dt * 10.5)
        phase1 += 2.0 * math.pi * freq / SAMPLE_RATE
        phase2 += 2.0 * math.pi * (freq * 2.0) / SAMPLE_RATE
        bell = 0.78 * math.sin(phase1) + 0.16 * math.sin(phase2) + 0.06 * math.sin(phase1 * 3.0)
        out[i] = bell * env
    out = lowpass_one_pole(out, 6200.0)
    out = add_simple_reverb_mono(out, wet=0.25, decay=0.45)
    return normalize(apply_fade(out, 0.002, 0.04), 0.80)


def gen_stomp() -> list[float]:
    dur = 0.24
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    p_low = 0.0
    p_hi = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        f_low = 190.0 * math.exp(-t * 18.0) + 52.0
        f_hi = 390.0 + 300.0 * (1.0 - math.exp(-t * 22.0))
        p_low += 2.0 * math.pi * f_low / SAMPLE_RATE
        p_hi += 2.0 * math.pi * f_hi / SAMPLE_RATE
        body = math.sin(p_low) * math.exp(-t * 16.0)
        pop = math.sin(p_hi) * math.exp(-t * 20.0) * 0.45
        out[i] = soft_clip(body + pop, 1.3)
    out = lowpass_one_pole(out, 3200.0)
    out = add_simple_reverb_mono(out, wet=0.14, decay=0.3)
    return normalize(apply_fade(out, 0.002, 0.03), 0.85)


def gen_spring() -> list[float]:
    dur = 0.38
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    phase = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        prog = t / dur
        vibrato = 1.0 + 0.035 * math.sin(2.0 * math.pi * 24.0 * t)
        freq = (240.0 + 540.0 * (prog ** 0.65)) * vibrato
        phase += 2.0 * math.pi * freq / SAMPLE_RATE
        tone = 0.72 * math.sin(phase) + 0.22 * math.sin(phase * 2.0) + 0.08 * math.sin(phase * 3.0)
        env = math.sin(min(1.0, t / 0.006) * math.pi * 0.5) * math.exp(-t * 6.5)
        out[i] = tone * env
    out = lowpass_one_pole(out, 4600.0)
    out = add_simple_reverb_mono(out, wet=0.22, decay=0.4)
    return normalize(apply_fade(out, 0.002, 0.04), 0.82)


def gen_hurt() -> list[float]:
    dur = 0.28
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    p1 = 0.0
    p2 = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        f1 = 195.0 * math.exp(-t * 8.5) + 65.0
        f2 = f1 * 1.414  # gentle tritone tension
        p1 += 2.0 * math.pi * f1 / SAMPLE_RATE
        p2 += 2.0 * math.pi * f2 / SAMPLE_RATE
        # Warm soft-saw via harmonics
        saw = math.sin(p1) + 0.45 * math.sin(2 * p1) + 0.22 * math.sin(3 * p1)
        tone = 0.65 * saw + 0.30 * math.sin(p2)
        env = math.sin(min(1.0, t / 0.005) * math.pi * 0.5) * math.exp(-t * 10.0)
        out[i] = soft_clip(tone * env, 1.4)
    out = lowpass_one_pole(out, 1400.0)
    return normalize(apply_fade(out, 0.002, 0.03), 0.82)


def gen_death() -> list[float]:
    dur = 0.72
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    notes = [(0.0, 64, 0.16), (0.14, 62, 0.16), (0.28, 57, 0.42)]
    for start_t, midi, ndur in notes:
        base = midi_to_hz(midi)
        phase = 0.0
        s_idx = int(start_t * SAMPLE_RATE)
        e_idx = min(n, int((start_t + ndur) * SAMPLE_RATE))
        for i in range(s_idx, e_idx):
            t = (i - s_idx) / SAMPLE_RATE
            glide = base * (1.0 - 0.12 * (t / ndur))
            phase += 2.0 * math.pi * glide / SAMPLE_RATE
            tone = 0.7 * math.sin(phase) + 0.25 * math.sin(phase * 2.0)
            env = adsr_env(t, ndur, 0.008, 0.06, 0.55, 0.10)
            out[i] += tone * env * 0.65
    out = lowpass_one_pole(out, 2100.0)
    out = add_simple_reverb_mono(out, wet=0.25, decay=0.45)
    return normalize(apply_fade(out, 0.004, 0.06), 0.80)


def gen_npc() -> list[float]:
    dur = 0.11
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    f = midi_to_hz(72)  # C5 warm kalimba
    phase = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        phase += 2.0 * math.pi * f / SAMPLE_RATE
        tone = 0.80 * math.sin(phase) + 0.15 * math.sin(phase * 2.0) + 0.05 * math.sin(phase * 4.0)
        env = math.sin(min(1.0, t / 0.004) * math.pi * 0.5) * math.exp(-t * 28.0)
        out[i] = tone * env
    out = lowpass_one_pole(out, 3200.0)
    out = add_simple_reverb_mono(out, wet=0.18, decay=0.3)
    return normalize(apply_fade(out, 0.002, 0.02), 0.70)


def gen_win() -> list[float]:
    dur = 1.55
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    # Sparkle ascending Cmaj9 arpeggio: C5, E5, G5, B5, D6, G6
    arp = [
        (0.00, 72, 0.35, 0.55),
        (0.09, 76, 0.35, 0.55),
        (0.18, 79, 0.40, 0.60),
        (0.27, 83, 0.45, 0.62),
        (0.37, 86, 0.55, 0.68),
        (0.49, 91, 1.00, 0.85),
    ]
    for start_t, midi, ndur, amp in arp:
        f = midi_to_hz(midi)
        s_idx = int(start_t * SAMPLE_RATE)
        e_idx = min(n, int((start_t + ndur) * SAMPLE_RATE))
        for i in range(s_idx, e_idx):
            t = (i - s_idx) / SAMPLE_RATE
            env = math.sin(min(1.0, t / 0.006) * math.pi * 0.5) * math.exp(-t * (3.2 if ndur > 0.6 else 6.5))
            tone = (
                0.70 * math.sin(2.0 * math.pi * f * t)
                + 0.22 * math.sin(2.0 * math.pi * f * 2.0 * t)
                + 0.08 * math.sin(2.0 * math.pi * f * 3.0 * t)
            )
            out[i] += tone * env * amp

    # Warm sustaining pad chord under the final note (C4, G4, E5)
    for midi in (60, 67, 76):
        f = midi_to_hz(midi)
        s_idx = int(0.45 * SAMPLE_RATE)
        for i in range(s_idx, n):
            t = (i - s_idx) / SAMPLE_RATE
            env = adsr_env(t, dur - 0.45, 0.06, 0.2, 0.6, 0.45)
            out[i] += math.sin(2.0 * math.pi * f * t) * env * 0.20

    out = lowpass_one_pole(out, 5500.0)
    out = add_simple_reverb_mono(out, wet=0.34, decay=0.55)
    return normalize(apply_fade(out, 0.003, 0.12), 0.84)


def gen_gameover() -> list[float]:
    dur = 1.30
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    seq = [
        (0.00, 69, 0.34),  # A4
        (0.24, 67, 0.34),  # G4
        (0.48, 64, 0.36),  # E4
        (0.72, 62, 0.56),  # D4
    ]
    for start_t, midi, ndur in seq:
        f = midi_to_hz(midi)
        s_idx = int(start_t * SAMPLE_RATE)
        e_idx = min(n, int((start_t + ndur) * SAMPLE_RATE))
        for i in range(s_idx, e_idx):
            t = (i - s_idx) / SAMPLE_RATE
            env = adsr_env(t, ndur, 0.012, 0.1, 0.5, 0.18)
            tone = 0.78 * math.sin(2.0 * math.pi * f * t) + 0.18 * math.sin(2.0 * math.pi * f * 2.0 * t)
            out[i] += tone * env * 0.5
    out = lowpass_one_pole(out, 2200.0)
    out = add_simple_reverb_mono(out, wet=0.32, decay=0.5)
    return normalize(apply_fade(out, 0.004, 0.12), 0.76)


def gen_ui_move() -> list[float]:
    dur = 0.055
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    f = midi_to_hz(79)  # G5 soft tick
    for i in range(n):
        t = i / SAMPLE_RATE
        env = math.sin(min(1.0, t / 0.002) * math.pi * 0.5) * math.exp(-t * 65.0)
        out[i] = math.sin(2.0 * math.pi * f * t) * env
    return normalize(apply_fade(out, 0.001, 0.01), 0.48)


def gen_ui_confirm() -> list[float]:
    dur = 0.20
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    for start_t, midi in [(0.0, 79), (0.055, 84)]:  # G5 -> C6
        f = midi_to_hz(midi)
        s_idx = int(start_t * SAMPLE_RATE)
        for i in range(s_idx, n):
            t = (i - s_idx) / SAMPLE_RATE
            env = math.sin(min(1.0, t / 0.004) * math.pi * 0.5) * math.exp(-t * 16.0)
            out[i] += (0.8 * math.sin(2.0 * math.pi * f * t) + 0.18 * math.sin(4.0 * math.pi * f * t)) * env
    out = add_simple_reverb_mono(out, wet=0.20, decay=0.35)
    return normalize(apply_fade(out, 0.002, 0.03), 0.65)


def gen_ui_locked() -> list[float]:
    dur = 0.17
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    for start_t, midi in [(0.0, 52), (0.06, 48)]:
        f = midi_to_hz(midi)
        s_idx = int(start_t * SAMPLE_RATE)
        e_idx = min(n, s_idx + int(0.08 * SAMPLE_RATE))
        for i in range(s_idx, e_idx):
            t = (i - s_idx) / SAMPLE_RATE
            env = math.sin(min(1.0, t / 0.003) * math.pi * 0.5) * math.exp(-t * 32.0)
            out[i] += math.sin(2.0 * math.pi * f * t) * env
    out = lowpass_one_pole(out, 700.0)
    return normalize(apply_fade(out, 0.002, 0.02), 0.62)


def gen_pause(up: bool) -> list[float]:
    dur = 0.17
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    pair = [(0.0, 71), (0.055, 76)] if up else [(0.0, 76), (0.055, 71)]
    for start_t, midi in pair:
        f = midi_to_hz(midi)
        s_idx = int(start_t * SAMPLE_RATE)
        for i in range(s_idx, n):
            t = (i - s_idx) / SAMPLE_RATE
            env = math.sin(min(1.0, t / 0.004) * math.pi * 0.5) * math.exp(-t * 17.0)
            out[i] += math.sin(2.0 * math.pi * f * t) * env
    out = add_simple_reverb_mono(out, wet=0.18, decay=0.32)
    return normalize(apply_fade(out, 0.002, 0.03), 0.58)


def gen_dash() -> list[float]:
    dur = 0.19
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    phase = 0.0
    rng = 771133
    lp = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        prog = t / dur
        # Snappy downward + airy noise sweep
        f = 460.0 * math.exp(-t * 16.0) + 120.0
        phase += 2.0 * math.pi * f / SAMPLE_RATE
        rng = (1103515245 * rng + 12345) & 0x7FFFFFFF
        noise = (rng / 0x7FFFFFFF) * 2.0 - 1.0
        cutoff = 900.0 + 3400.0 * (1.0 - prog)
        rc = 1.0 / (2.0 * math.pi * cutoff)
        alpha = (1.0 / SAMPLE_RATE) / (rc + (1.0 / SAMPLE_RATE))
        lp += alpha * (noise - lp)
        env = math.sin(min(1.0, t / 0.005) * math.pi * 0.5) * math.exp(-t * 14.5)
        out[i] = (0.45 * math.sin(phase) + 0.75 * lp) * env
    out = add_simple_reverb_mono(out, wet=0.16, decay=0.32)
    return normalize(apply_fade(out, 0.002, 0.03), 0.78)


def gen_shard() -> list[float]:
    dur = 0.44
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    for start_t, midi in [(0.0, 79), (0.045, 84), (0.09, 88), (0.14, 91)]:
        f = midi_to_hz(midi)
        s_idx = int(start_t * SAMPLE_RATE)
        for i in range(s_idx, n):
            t = (i - s_idx) / SAMPLE_RATE
            env = math.sin(min(1.0, t / 0.004) * math.pi * 0.5) * math.exp(-t * 8.5)
            tone = 0.72 * math.sin(2.0 * math.pi * f * t) + 0.22 * math.sin(4.0 * math.pi * f * t)
            out[i] += tone * env * 0.48
    out = lowpass_one_pole(out, 6800.0)
    out = add_simple_reverb_mono(out, wet=0.30, decay=0.52)
    return normalize(apply_fade(out, 0.002, 0.05), 0.80)


def gen_checkpoint() -> list[float]:
    dur = 0.54
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    for start_t, midi in [(0.0, 72), (0.08, 79), (0.16, 84)]:
        f = midi_to_hz(midi)
        s_idx = int(start_t * SAMPLE_RATE)
        for i in range(s_idx, n):
            t = (i - s_idx) / SAMPLE_RATE
            env = math.sin(min(1.0, t / 0.005) * math.pi * 0.5) * math.exp(-t * 6.5)
            tone = 0.75 * math.sin(2.0 * math.pi * f * t) + 0.20 * math.sin(4.0 * math.pi * f * t)
            out[i] += tone * env * 0.55
    out = lowpass_one_pole(out, 5500.0)
    out = add_simple_reverb_mono(out, wet=0.28, decay=0.48)
    return normalize(apply_fade(out, 0.003, 0.06), 0.78)


def gen_telegraph() -> list[float]:
    dur = 0.16
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    phase = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        f = 340.0 + 380.0 * (t / dur)
        phase += 2.0 * math.pi * f / SAMPLE_RATE
        tone = 0.7 * math.sin(phase) + 0.28 * math.sin(2.0 * phase)
        env = math.sin(min(1.0, t / 0.005) * math.pi * 0.5) * math.exp(-t * 16.0)
        out[i] = soft_clip(tone * env, 1.25)
    out = lowpass_one_pole(out, 2800.0)
    return normalize(apply_fade(out, 0.002, 0.025), 0.65)


def gen_boss_hit() -> list[float]:
    dur = 0.32
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    p_sub = 0.0
    p_ring = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        f_sub = 220.0 * math.exp(-t * 14.0) + 55.0
        f_ring = 520.0 * (1.0 - 0.35 * (t / dur))
        p_sub += 2.0 * math.pi * f_sub / SAMPLE_RATE
        p_ring += 2.0 * math.pi * f_ring / SAMPLE_RATE
        hit = math.sin(p_sub) * math.exp(-t * 11.0)
        ring = (math.sin(p_ring) + 0.35 * math.sin(1.5 * p_ring)) * math.exp(-t * 15.0) * 0.55
        out[i] = soft_clip(hit + ring, 1.35)
    out = lowpass_one_pole(out, 3600.0)
    out = add_simple_reverb_mono(out, wet=0.22, decay=0.4)
    return normalize(apply_fade(out, 0.002, 0.04), 0.86)


def gen_boss_defeat() -> list[float]:
    dur = 1.05
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    p_boom = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        f_boom = 180.0 * math.exp(-t * 6.0) + 42.0
        p_boom += 2.0 * math.pi * f_boom / SAMPLE_RATE
        out[i] += math.sin(p_boom) * math.exp(-t * 4.5) * 0.75
    for start_t, midi in [(0.14, 67), (0.24, 72), (0.34, 76), (0.45, 79), (0.58, 84)]:
        f = midi_to_hz(midi)
        s_idx = int(start_t * SAMPLE_RATE)
        for i in range(s_idx, n):
            t = (i - s_idx) / SAMPLE_RATE
            env = math.sin(min(1.0, t / 0.006) * math.pi * 0.5) * math.exp(-t * 5.2)
            out[i] += (0.72 * math.sin(2.0 * math.pi * f * t) + 0.22 * math.sin(4.0 * math.pi * f * t)) * env * 0.45
    out = lowpass_one_pole(out, 5200.0)
    out = add_simple_reverb_mono(out, wet=0.30, decay=0.5)
    return normalize(apply_fade(out, 0.003, 0.10), 0.86)


def gen_bomb_drop() -> list[float]:
    dur = 0.18
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    phase = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        f = 540.0 * math.exp(-t * 6.0) + 180.0
        phase += 2.0 * math.pi * f / SAMPLE_RATE
        env = math.sin(min(1.0, t / 0.004) * math.pi * 0.5) * math.exp(-t * 14.0)
        out[i] = (0.78 * math.sin(phase) + 0.22 * math.sin(2.0 * phase)) * env
    out = lowpass_one_pole(out, 3200.0)
    out = add_simple_reverb_mono(out, wet=0.18, decay=0.32)
    return normalize(apply_fade(out, 0.002, 0.03), 0.65)


def gen_bomb_explode() -> list[float]:
    dur = 0.28
    n = int(dur * SAMPLE_RATE)
    out = [0.0] * n
    phase = 0.0
    rng = 314159
    lp = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        f = 165.0 * math.exp(-t * 15.0) + 46.0
        phase += 2.0 * math.pi * f / SAMPLE_RATE
        rng = (1103515245 * rng + 12345) & 0x7FFFFFFF
        noise = (rng / 0x7FFFFFFF) * 2.0 - 1.0
        cutoff = 450.0 + 1800.0 * math.exp(-t * 10.0)
        rc = 1.0 / (2.0 * math.pi * cutoff)
        alpha = (1.0 / SAMPLE_RATE) / (rc + (1.0 / SAMPLE_RATE))
        lp += alpha * (noise - lp)
        thump = math.sin(phase) * math.exp(-t * 13.0)
        crackle = lp * math.exp(-t * 16.0) * 0.65
        out[i] = soft_clip(thump + crackle, 1.35)
    out = lowpass_one_pole(out, 2600.0)
    out = add_simple_reverb_mono(out, wet=0.22, decay=0.38)
    return normalize(apply_fade(out, 0.002, 0.04), 0.78)


# ----------------------------------------------------------------------- MUSIC


def add_stereo_note(
    left: list[float],
    right: list[float],
    start_s: float,
    dur_s: float,
    midi: float,
    amp: float,
    pan: float = 0.0,
    voice: str = "epiano",
    wrap: bool = True,
) -> None:
    """Render a musical note into stereo buffers with wrap-around for seamless looping."""
    n = len(left)
    f = midi_to_hz(midi)
    gain_l = amp * math.cos((pan + 1.0) * math.pi * 0.25)
    gain_r = amp * math.sin((pan + 1.0) * math.pi * 0.25)

    start_idx = int(start_s * SAMPLE_RATE)
    len_idx = int(dur_s * SAMPLE_RATE)
    two_pi = 2.0 * math.pi

    for k in range(len_idx):
        t = k / SAMPLE_RATE
        if voice == "epiano":
            env = math.sin(min(1.0, t / 0.012) * math.pi * 0.5) * math.exp(-t * 2.2)
            # Warm Rhodes-like tone + gentle tine attack
            tine = math.sin(two_pi * f * 4.0 * t) * math.exp(-t * 22.0) * 0.14
            sig = (
                0.78 * math.sin(two_pi * f * t)
                + 0.18 * math.sin(two_pi * f * 2.0 * t)
                + tine
            ) * env
        elif voice == "pad":
            env = adsr_env(t, dur_s, min(0.45, dur_s * 0.28), 0.3, 0.72, min(0.55, dur_s * 0.3))
            # Detuned warm stereo chorus pair
            sig_l = 0.55 * math.sin(two_pi * (f * 0.9985) * t) + 0.35 * math.sin(two_pi * (f * 1.0018) * t)
            sig_r = 0.55 * math.sin(two_pi * (f * 1.0015) * t) + 0.35 * math.sin(two_pi * (f * 0.9982) * t)
            idx = (start_idx + k) % n if wrap else start_idx + k
            if 0 <= idx < n:
                left[idx] += sig_l * env * gain_l
                right[idx] += sig_r * env * gain_r
            continue
        elif voice == "bell":
            env = math.sin(min(1.0, t / 0.005) * math.pi * 0.5) * math.exp(-t * 4.2)
            sig = (
                0.74 * math.sin(two_pi * f * t)
                + 0.18 * math.sin(two_pi * f * 2.0 * t)
                + 0.08 * math.sin(two_pi * f * 3.0 * t)
            ) * env
        elif voice == "bass":
            env = adsr_env(t, dur_s, 0.012, 0.08, 0.75, 0.08)
            sig = (0.82 * math.sin(two_pi * f * t) + 0.20 * math.sin(two_pi * f * 2.0 * t)) * env
        else:
            env = adsr_env(t, dur_s, 0.008, 0.08, 0.5, 0.1)
            sig = math.sin(two_pi * f * t) * env

        idx = (start_idx + k) % n if wrap else start_idx + k
        if 0 <= idx < n:
            left[idx] += sig * gain_l
            right[idx] += sig * gain_r


def add_soft_drum(
    left: list[float],
    right: list[float],
    start_s: float,
    kind: str,
    amp: float,
    wrap: bool = True,
) -> None:
    n = len(left)
    start_idx = int(start_s * SAMPLE_RATE)
    if kind == "kick":
        dur = 0.16
        phase = 0.0
        for k in range(int(dur * SAMPLE_RATE)):
            t = k / SAMPLE_RATE
            f = 115.0 * math.exp(-t * 28.0) + 46.0
            phase += 2.0 * math.pi * f / SAMPLE_RATE
            sig = math.sin(phase) * math.exp(-t * 20.0) * amp
            idx = (start_idx + k) % n if wrap else start_idx + k
            if 0 <= idx < n:
                left[idx] += sig
                right[idx] += sig
    elif kind == "shaker":
        dur = 0.045
        rng = 424242 + start_idx
        prev = 0.0
        for k in range(int(dur * SAMPLE_RATE)):
            t = k / SAMPLE_RATE
            rng = (1103515245 * rng + 12345) & 0x7FFFFFFF
            noise = (rng / 0x7FFFFFFF) * 2.0 - 1.0
            # Soft high-passed hiss
            hp = noise - prev * 0.85
            prev = noise
            sig = hp * math.exp(-t * 75.0) * amp
            idx = (start_idx + k) % n if wrap else start_idx + k
            if 0 <= idx < n:
                left[idx] += sig * 0.85
                right[idx] += sig * 1.15


def gen_music_menu() -> tuple[list[float], list[float]]:
    bpm = 84.0
    beat = 60.0 / bpm
    bars = 8
    total_beats = bars * 4
    dur = total_beats * beat
    n = int(round(dur * SAMPLE_RATE))
    left = [0.0] * n
    right = [0.0] * n

    # Cmaj9 -> Am9 -> Fmaj9 -> G6sus4 (each 2 bars)
    chords = [
        (0, [48, 55, 60, 64, 67, 71, 74]),   # Cmaj9
        (8, [45, 52, 57, 60, 64, 67, 71]),   # Am9
        (16, [41, 48, 53, 57, 60, 64, 67]),  # Fmaj9
        (24, [43, 50, 55, 60, 62, 67, 71]),  # G6sus4
    ]
    for b_start, notes in chords:
        t0 = b_start * beat
        # Warm pad
        for idx, m in enumerate(notes[1:5]):
            add_stereo_note(left, right, t0, 8.2 * beat, m, 0.13, pan=(-0.3 + idx * 0.2), voice="pad")
        # Gentle deep bass root
        add_stereo_note(left, right, t0, 7.6 * beat, notes[0], 0.20, pan=0.0, voice="bass")

    # Crystalline floating bell arpeggio
    arp_pattern = [
        (0, 76), (1.5, 79), (3.0, 83), (4.5, 86), (6.0, 79),
        (8, 76), (9.5, 79), (11.0, 83), (12.5, 84), (14.0, 79),
        (16, 76), (17.5, 81), (19.0, 84), (20.5, 88), (22.0, 81),
        (24, 74), (25.5, 79), (27.0, 83), (28.5, 86), (30.0, 83),
    ]
    for b_pos, midi in arp_pattern:
        pan = 0.28 * math.sin(b_pos * 0.7)
        add_stereo_note(left, right, b_pos * beat, 2.2 * beat, midi, 0.14, pan=pan, voice="bell")

    left, right = add_stereo_delay(left, right, 0.375 * beat, 0.75 * beat, feedback=0.30, wet=0.28, wrap=True)
    left, right = lowpass_stereo(left, right, 5400.0)
    return normalize_stereo(left, right, 0.72)


def gen_music_meadow() -> tuple[list[float], list[float]]:
    bpm = 104.0
    beat = 60.0 / bpm
    bars = 8
    total_beats = bars * 4
    dur = total_beats * beat
    n = int(round(dur * SAMPLE_RATE))
    left = [0.0] * n
    right = [0.0] * n

    # Joyful progression: Cmaj7 -> G6 -> Am7 -> Fmaj7 (2 bars each)
    prog = [
        (0, 48, [60, 64, 67, 71]),
        (8, 43, [59, 62, 64, 67]),
        (16, 45, [57, 60, 64, 67]),
        (24, 41, [57, 60, 64, 69]),
    ]
    for b0, bass_n, chord in prog:
        # Warm pad shimmer
        for i, m in enumerate(chord):
            add_stereo_note(left, right, b0 * beat, 7.8 * beat, m, 0.085, pan=(-0.35 + i * 0.22), voice="pad")
        # Bouncy E-piano rhythm comping
        for step in [0.0, 1.5, 3.0, 4.0, 5.5, 7.0]:
            amp = 0.11 if step % 2 == 0 else 0.085
            for i, m in enumerate(chord):
                add_stereo_note(left, right, (b0 + step) * beat, 1.1 * beat, m, amp * 0.55, pan=(-0.25 + i * 0.16), voice="epiano")
        # Groovy octave bassline
        for step, oct_off in [(0.0, 0), (1.5, 0), (2.5, 12), (3.5, 0), (4.0, 0), (5.5, 7), (6.5, 12), (7.5, 7)]:
            add_stereo_note(left, right, (b0 + step) * beat, 0.75 * beat, bass_n + oct_off, 0.22, pan=0.0, voice="bass")

    # Playful bell lead melody across 8 bars
    melody = [
        (0.0, 76, 1.0), (1.0, 79, 0.8), (2.0, 84, 1.2), (3.5, 83, 0.9), (4.5, 79, 1.2), (6.0, 76, 1.4),
        (8.0, 74, 1.0), (9.0, 79, 0.8), (10.0, 83, 1.2), (11.5, 81, 0.9), (12.5, 79, 1.2), (14.0, 74, 1.4),
        (16.0, 76, 1.0), (17.0, 81, 0.8), (18.0, 84, 1.2), (19.5, 86, 0.9), (20.5, 84, 1.2), (22.0, 79, 1.4),
        (24.0, 77, 1.0), (25.0, 81, 0.8), (26.0, 84, 1.2), (27.5, 83, 0.9), (28.5, 79, 1.2), (30.0, 76, 1.4),
    ]
    for b_pos, midi, len_b in melody:
        pan = 0.22 * math.cos(b_pos * 0.5)
        add_stereo_note(left, right, b_pos * beat, len_b * beat, midi, 0.15, pan=pan, voice="bell")

    # Subtle gentle pulse
    for b in range(total_beats):
        if b % 2 == 0:
            add_soft_drum(left, right, b * beat, "kick", 0.16)
        add_soft_drum(left, right, (b + 0.5) * beat, "shaker", 0.045)

    left, right = add_stereo_delay(left, right, 0.5 * beat, 0.75 * beat, feedback=0.22, wet=0.22, wrap=True)
    left, right = lowpass_stereo(left, right, 6500.0)
    return normalize_stereo(left, right, 0.76)


def gen_music_dusk() -> tuple[list[float], list[float]]:
    bpm = 92.0
    beat = 60.0 / bpm
    bars = 8
    total_beats = bars * 4
    dur = total_beats * beat
    n = int(round(dur * SAMPLE_RATE))
    left = [0.0] * n
    right = [0.0] * n

    # Dreamy twilight progression: Am9 -> Fmaj7 -> Dm9 -> Em7
    prog = [
        (0, 45, [57, 60, 64, 67, 71]),
        (8, 41, [57, 60, 64, 69]),
        (16, 38, [57, 60, 64, 65]),
        (24, 40, [59, 62, 64, 67]),
    ]
    for b0, bass_n, chord in prog:
        for i, m in enumerate(chord[:4]):
            add_stereo_note(left, right, b0 * beat, 8.0 * beat, m, 0.11, pan=(-0.4 + i * 0.26), voice="pad")
        for step in [0.0, 3.0, 4.0, 6.5]:
            add_stereo_note(left, right, (b0 + step) * beat, 1.4 * beat, bass_n, 0.22, pan=0.0, voice="bass")

        # Flowing twilight arpeggio
        arp_notes = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[-1] + 12]
        for s in range(16):
            m = arp_notes[s % len(arp_notes)]
            pan = -0.35 + 0.70 * ((s % 4) / 3.0)
            add_stereo_note(left, right, (b0 + s * 0.5) * beat, 0.95 * beat, m, 0.10, pan=pan, voice="bell")

    # Gentle atmospheric melody
    lead = [
        (0.0, 81, 2.0), (2.5, 79, 1.5), (4.5, 76, 2.2),
        (8.0, 81, 2.0), (10.5, 83, 1.5), (12.5, 84, 2.2),
        (16.0, 81, 2.0), (18.5, 79, 1.5), (20.5, 77, 2.2),
        (24.0, 76, 2.0), (26.5, 79, 1.5), (28.5, 74, 2.4),
    ]
    for b_pos, midi, len_b in lead:
        add_stereo_note(left, right, b_pos * beat, len_b * beat, midi, 0.14, pan=0.15, voice="epiano")

    for b in range(total_beats):
        if b % 4 == 0:
            add_soft_drum(left, right, b * beat, "kick", 0.14)
        if b % 2 == 1:
            add_soft_drum(left, right, (b + 0.5) * beat, "shaker", 0.035)

    left, right = add_stereo_delay(left, right, 0.75 * beat, 0.5 * beat, feedback=0.32, wet=0.30, wrap=True)
    left, right = lowpass_stereo(left, right, 5200.0)
    return normalize_stereo(left, right, 0.74)


def gen_music_cyber() -> tuple[list[float], list[float]]:
    bpm = 114.0
    beat = 60.0 / bpm
    bars = 8
    total_beats = bars * 4
    dur = total_beats * beat
    n = int(round(dur * SAMPLE_RATE))
    left = [0.0] * n
    right = [0.0] * n

    # Energetic futuristic Em9 -> Cmaj7 -> D6 -> Bm7 progression
    prog = [
        (0, 40, [59, 64, 67, 71]),
        (8, 36, [60, 64, 67, 71]),
        (16, 38, [62, 66, 69, 71]),
        (24, 35, [59, 62, 66, 69]),
    ]
    for b0, bass_n, chord in prog:
        for i, m in enumerate(chord):
            add_stereo_note(left, right, b0 * beat, 7.6 * beat, m, 0.09, pan=(-0.35 + i * 0.24), voice="pad")
        # Driving 8th-note synth bass
        for step in range(16):
            oct_off = 12 if step % 4 == 2 else 0
            add_stereo_note(left, right, (b0 + step * 0.5) * beat, 0.42 * beat, bass_n + oct_off, 0.19, pan=0.0, voice="bass")
        # Crisp cyber arpeggio
        for step in range(16):
            m = chord[step % len(chord)] + 12
            pan = -0.3 + 0.6 * ((step % 4) / 3.0)
            add_stereo_note(left, right, (b0 + step * 0.5) * beat, 0.55 * beat, m, 0.10, pan=pan, voice="bell")

    lead = [
        (0.0, 83, 1.0), (1.0, 86, 0.8), (2.0, 88, 1.4), (4.0, 86, 1.0), (5.5, 83, 1.5),
        (8.0, 84, 1.0), (9.0, 88, 0.8), (10.0, 91, 1.4), (12.0, 88, 1.0), (13.5, 84, 1.5),
        (16.0, 86, 1.0), (17.0, 90, 0.8), (18.0, 93, 1.4), (20.0, 90, 1.0), (21.5, 86, 1.5),
        (24.0, 83, 1.2), (26.0, 86, 1.0), (27.5, 83, 1.2), (29.5, 79, 1.8),
    ]
    for b_pos, midi, len_b in lead:
        add_stereo_note(left, right, b_pos * beat, len_b * beat, midi, 0.13, pan=0.14, voice="epiano")

    for b in range(total_beats):
        add_soft_drum(left, right, b * beat, "kick", 0.19 if b % 2 == 0 else 0.12)
        add_soft_drum(left, right, (b + 0.5) * beat, "shaker", 0.055)

    left, right = add_stereo_delay(left, right, 0.5 * beat, 0.75 * beat, feedback=0.25, wet=0.22, wrap=True)
    left, right = lowpass_stereo(left, right, 6800.0)
    return normalize_stereo(left, right, 0.76)


def gen_music_core() -> tuple[list[float], list[float]]:
    bpm = 122.0
    beat = 60.0 / bpm
    bars = 8
    total_beats = bars * 4
    dur = total_beats * beat
    n = int(round(dur * SAMPLE_RATE))
    left = [0.0] * n
    right = [0.0] * n

    # Dramatic minor finale: Dm9 -> Bbmaj7 -> Gm9 -> A7sus4
    prog = [
        (0, 38, [57, 62, 65, 69]),
        (8, 34, [58, 62, 65, 69]),
        (16, 43, [58, 62, 67, 70]),
        (24, 45, [57, 62, 64, 69]),
    ]
    for b0, bass_n, chord in prog:
        for i, m in enumerate(chord):
            add_stereo_note(left, right, b0 * beat, 7.6 * beat, m, 0.10, pan=(-0.38 + i * 0.25), voice="pad")
        for step in range(16):
            oct_off = 12 if step % 2 == 1 else 0
            add_stereo_note(left, right, (b0 + step * 0.5) * beat, 0.38 * beat, bass_n + oct_off, 0.21, pan=0.0, voice="bass")
        for step in range(16):
            m = chord[(step * 3) % len(chord)] + 12
            add_stereo_note(left, right, (b0 + step * 0.5) * beat, 0.45 * beat, m, 0.105, pan=-0.25 if step % 2 == 0 else 0.25, voice="bell")

    lead = [
        (0.0, 81, 1.2), (1.5, 86, 1.2), (3.0, 84, 1.0), (4.5, 81, 1.5), (6.5, 79, 1.2),
        (8.0, 82, 1.2), (9.5, 86, 1.2), (11.0, 89, 1.2), (13.0, 86, 1.8),
        (16.0, 82, 1.2), (17.5, 86, 1.2), (19.0, 87, 1.2), (21.0, 86, 1.8),
        (24.0, 84, 1.5), (26.0, 81, 1.5), (28.0, 86, 2.0), (30.5, 88, 1.2),
    ]
    for b_pos, midi, len_b in lead:
        add_stereo_note(left, right, b_pos * beat, len_b * beat, midi, 0.145, pan=0.1, voice="epiano")

    for b in range(total_beats):
        add_soft_drum(left, right, b * beat, "kick", 0.21)
        add_soft_drum(left, right, (b + 0.5) * beat, "shaker", 0.06)

    left, right = add_stereo_delay(left, right, 0.5 * beat, 0.75 * beat, feedback=0.26, wet=0.22, wrap=True)
    left, right = lowpass_stereo(left, right, 6800.0)
    return normalize_stereo(left, right, 0.77)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    sfx_specs = {
        "jump.wav": gen_jump(),
        "land.wav": gen_land(),
        "coin.wav": gen_coin(),
        "stomp.wav": gen_stomp(),
        "spring.wav": gen_spring(),
        "hurt.wav": gen_hurt(),
        "death.wav": gen_death(),
        "npc.wav": gen_npc(),
        "win.wav": gen_win(),
        "gameover.wav": gen_gameover(),
        "ui-move.wav": gen_ui_move(),
        "ui-confirm.wav": gen_ui_confirm(),
        "ui-locked.wav": gen_ui_locked(),
        "pause.wav": gen_pause(up=False),
        "resume.wav": gen_pause(up=True),
        "dash.wav": gen_dash(),
        "shard.wav": gen_shard(),
        "checkpoint.wav": gen_checkpoint(),
        "telegraph.wav": gen_telegraph(),
        "boss-hit.wav": gen_boss_hit(),
        "boss-defeat.wav": gen_boss_defeat(),
        "bomb-drop.wav": gen_bomb_drop(),
        "bomb-explode.wav": gen_bomb_explode(),
    }

    for name, samples in sfx_specs.items():
        write_wav_mono(OUT_DIR / name, samples)

    ffmpeg_bin = shutil.which("ffmpeg")
    music_specs = {
        "music-menu": gen_music_menu(),
        "music-meadow": gen_music_meadow(),
        "music-dusk": gen_music_dusk(),
        "music-cyber": gen_music_cyber(),
        "music-core": gen_music_core(),
    }

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        for name, (l, r) in music_specs.items():
            wav_tmp = tmp_dir / f"{name}.wav"
            write_wav_stereo(wav_tmp, l, r)
            if ffmpeg_bin:
                encode_ogg(ffmpeg_bin, wav_tmp, OUT_DIR / f"{name}.ogg", quality=4)
            else:
                write_wav_stereo(OUT_DIR / f"{name}.wav", l, r)

    total_kb = sum(p.stat().st_size for p in OUT_DIR.iterdir() if p.suffix in {".wav", ".ogg"}) / 1024.0
    print(f"Generated {len(sfx_specs)} SFX + {len(music_specs)} music tracks in {OUT_DIR} ({total_kb:.1f} KB total).")


if __name__ == "__main__":
    main()
