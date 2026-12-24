#!/usr/bin/env python3
"""Original soundtrack for the Fezy 'lore' template (no samples, no third-party audio).

    uv run --quiet --with numpy python lore/tools/make_audio.py   (run from apps/web, or anywhere)

Writes audio/music.wav, audio/sfx.wav and audio/mix.wav: 16.000 s, 48 kHz stereo, 24-bit PCM.
Music: 120 bpm storybook bed (A minor intro -> C major lift on beat 10). SFX: synthesised from
the HITS cues in ../film.js (beat * 0.5 = seconds). mix.wav is mastered to -14 LUFS, <= -1 dBTP;
both stems stay below -1 dBFS sample peak too, so any stem can be used on its own.
Deterministic (fixed seeds); needs numpy, ffmpeg and ffprobe on PATH.
"""
import os
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent.parent          # apps/web/lore
AUDIO = HERE / "audio"
SR, DUR = 48000, 16.0
N = int(SR * DUR)
BEAT = 0.5
TARGET_LUFS, MAX_TP = -14.0, -1.0
rng = np.random.default_rng(20261221)

NOTE = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def ntof(name):
    n, octv = name[:-1], int(name[-1])
    return mtof(12 * (octv + 1) + NOTE[n])


def tt(n):
    return np.arange(n) / SR


def add(buf, t0, sig, pan=0.0, gain=1.0):
    """Mix a mono or (n, 2) signal into a stereo buffer at t0 seconds."""
    i0 = int(round(t0 * SR))
    if sig.ndim == 2:
        L, R = sig[:, 0] * gain, sig[:, 1] * gain
    else:
        a = (pan + 1) * np.pi / 4
        L, R = sig * gain * np.cos(a), sig * gain * np.sin(a)
    if i0 < 0:
        L, R, i0 = L[-i0:], R[-i0:], 0
    m = min(len(L), N - i0)
    if m > 0:
        buf[i0:i0 + m, 0] += L[:m]
        buf[i0:i0 + m, 1] += R[:m]


def band_noise(n, lo, hi, soft=0.18):
    """White noise limited to [lo, hi] Hz with smooth band edges."""
    x = rng.standard_normal(n)
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    w = np.maximum(40.0, lo * soft)
    up = np.clip((f - (lo - w)) / (2 * w), 0, 1)
    dn = 1 - np.clip((f - (hi - w)) / (2 * w), 0, 1)
    y = np.fft.irfft(spec * up * dn, n)
    return y / (np.std(y) + 1e-9)


# ------------------------------------------------------------------ instruments
def pad_chord(notes, dur_s, amp, attack=0.24, release=0.5):
    n = int(dur_s * SR)
    t = tt(n)
    env = np.clip(t / attack, 0, 1) ** 1.4 * np.clip((dur_s - t) / release, 0, 1) ** 1.2
    L = np.zeros(n)
    R = np.zeros(n)
    for m in notes:
        f = mtof(m)
        for det, tgt in ((0.9986, L), (1.0014, R)):
            ph = 0.37 * m
            fr = f * det
            tgt += (np.sin(2 * np.pi * fr * t + ph) + 0.42 * np.sin(2 * np.pi * 2 * fr * t + 1.7 * ph)
                    + 0.20 * np.sin(2 * np.pi * 3 * fr * t + 2.3 * ph) + 0.07 * np.sin(2 * np.pi * 4 * fr * t + 0.9 * ph))
    lfo = 1 + 0.05 * np.sin(2 * np.pi * 0.33 * t + 0.4)
    k = amp / max(1, len(notes))
    return np.stack([L * env * lfo * k, R * env * lfo * k], axis=1)


def box_note(freq, amp, bright=1.0):
    """Music-box / celesta: fast attack, quick decay, bell partials."""
    n = int(1.3 * SR)
    t = tt(n)
    env = (1 - np.exp(-t / 0.0035)) * np.exp(-t / 0.40)
    v = (np.sin(2 * np.pi * freq * t) + 0.30 * bright * np.sin(2 * np.pi * 2.0 * freq * t) * np.exp(-t / 0.14)
         + 0.12 * bright * np.sin(2 * np.pi * 3.01 * freq * t) * np.exp(-t / 0.06)
         + 0.18 * np.sin(2 * np.pi * freq * 1.003 * t))
    return v * env * amp


def bell(freq, amp):
    n = int(1.5 * SR)
    t = tt(n)
    env = (1 - np.exp(-t / 0.004)) * np.exp(-t / 0.5)
    v = (np.sin(2 * np.pi * freq * t) + 0.42 * np.sin(2 * np.pi * 2.01 * freq * t) * np.exp(-t / 0.28)
         + 0.22 * np.sin(2 * np.pi * 2.98 * freq * t) * np.exp(-t / 0.16)
         + 0.12 * np.sin(2 * np.pi * 4.2 * freq * t) * np.exp(-t / 0.09))
    return v * env * amp


def bass_note(freq, dur_s, amp):
    n = int(dur_s * SR)
    t = tt(n)
    env = (1 - np.exp(-t / 0.006)) * np.exp(-t / 0.22) * np.clip((dur_s - t) / 0.05, 0, 1)
    v = np.sin(2 * np.pi * freq * t) + 0.26 * np.sin(2 * np.pi * 2 * freq * t) + 0.08 * np.sin(2 * np.pi * 3 * freq * t)
    return v * env * amp


def kick(amp, f0=142.0, f1=46.0, decay=0.11, dur=0.34):
    n = int(dur * SR)
    t = tt(n)
    f = f1 + (f0 - f1) * np.exp(-t / 0.032)
    ph = 2 * np.pi * np.cumsum(f) / SR
    env = np.exp(-t / decay) * (1 - np.exp(-t / 0.0015))
    click = band_noise(n, 1500, 5000) * np.exp(-t / 0.004) * 0.16
    return np.tanh((np.sin(ph) * env + click) * 1.4) * amp


def thud(amp):
    return kick(amp, f0=112.0, f1=46.0, decay=0.15, dur=0.42)


def tom(amp, freq=150.0):
    n = int(0.3 * SR)
    t = tt(n)
    f = freq * (0.62 + 0.38 * np.exp(-t / 0.05))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t / 0.11) * (1 - np.exp(-t / 0.003)) * amp


def clap(amp):
    n = int(0.22 * SR)
    t = tt(n)
    env = np.zeros(n)
    for d in (0.0, 0.011, 0.023):
        env += np.where(t >= d, np.exp(-(t - d) / 0.035) * 0.7, 0.0)
    env *= np.exp(-t / 0.11)
    return band_noise(n, 900, 4200) * env * amp


def shaker(amp):
    n = int(0.075 * SR)
    t = tt(n)
    env = np.clip(t / 0.004, 0, 1) * np.exp(-t / 0.019)
    return band_noise(n, 5200, 11500) * env * amp


def sub(amp, dur_s=0.5, freq=52.0):
    n = int(dur_s * SR)
    t = tt(n)
    env = (1 - np.exp(-t / 0.012)) * np.exp(-t / (dur_s * 0.45)) * np.clip((dur_s - t) / 0.06, 0, 1)
    return (np.sin(2 * np.pi * freq * t) + 0.2 * np.sin(2 * np.pi * 2 * freq * t)) * env * amp


def impact(amp):
    n = int(0.9 * SR)
    t = tt(n)
    f = 40 + 62 * np.exp(-t / 0.06)
    ph = 2 * np.pi * np.cumsum(f) / SR
    low = np.sin(ph) * np.exp(-t / 0.26)
    body = band_noise(n, 70, 2400) * np.exp(-t / 0.085) * 0.55
    air = band_noise(n, 2500, 9000) * np.exp(-t / 0.05) * 0.22
    return np.tanh((low + body + air) * 1.25) * amp * (1 - np.exp(-t / 0.002))


def pop(freq, amp):
    n = int(0.24 * SR)
    t = tt(n)
    f = freq * (1 + 0.6 * np.exp(-t / 0.011))
    ph = 2 * np.pi * np.cumsum(f) / SR
    env = (1 - np.exp(-t / 0.002)) * np.exp(-t / 0.06)
    return (np.sin(ph) + 0.22 * np.sin(2 * ph)) * env * amp


def tick(amp):
    n = int(0.06 * SR)
    t = tt(n)
    env = np.exp(-t / 0.009)
    return (band_noise(n, 2400, 6800) * 0.75 + np.sin(2 * np.pi * 1900 * t) * 0.5) * env * amp * (1 - np.exp(-t / 0.0008))


def crash(amp, dur_s):
    n = int(dur_s * SR)
    t = tt(n)
    env = (1 - np.exp(-t / 0.004)) * np.exp(-t / (dur_s * 0.3))
    shimmer = 0.82 + 0.18 * np.sin(2 * np.pi * 6.5 * t + 0.3)
    return band_noise(n, 3200, 12500) * env * shimmer * amp


def riser(amp, dur_s):
    n = int(dur_s * SR)
    t = tt(n)
    p = np.clip(t / dur_s, 0, 1)
    env = p ** 2.3 * np.clip((1 - p) / 0.035, 0, 1)
    f = 170 * (1500 / 170) ** p
    ph = 2 * np.pi * np.cumsum(f) / SR
    tone = np.sin(ph) * 0.42 + np.sin(2 * ph) * 0.1
    air = band_noise(n, 1500, 7500) * (0.35 + 0.55 * p)
    return (tone + air) * env * amp


def whoosh(amp, dur_s, f0, f1):
    n = int(dur_s * SR)
    t = tt(n)
    p = np.clip(t / dur_s, 0, 1)
    env = np.sin(np.pi * p) ** 1.6
    a = band_noise(n, max(120, f0 * 0.45), min(9000, f0 * 2.2))
    b = band_noise(n, max(120, f1 * 0.45), min(12000, f1 * 2.2))
    noise = a * (1 - p) + b * p
    f = f0 * (f1 / f0) ** p * 0.25
    ph = 2 * np.pi * np.cumsum(f) / SR
    return (noise * 0.8 + np.sin(ph) * 0.25) * env * amp


# ------------------------------------------------------------------ the score
def build_music():
    mus = np.zeros((N, 2))
    CH = {"Am": [57, 60, 64], "F": [53, 57, 60, 64], "G": [55, 59, 62], "C": [48, 55, 60, 64, 67]}
    ROOT = {"Am": 45, "F": 41, "G": 43, "C": 36}
    PROG = [(0, 4, "Am", 0.15), (4, 4, "F", 0.17), (8, 2, "G", 0.20), (10, 4, "C", 0.24), (14, 2, "C", 0.24),
            (16, 2, "Am", 0.22), (18, 2, "F", 0.22), (20, 2, "F", 0.23), (22, 2, "G", 0.24), (24, 2, "C", 0.25),
            (26, 2, "C", 0.22), (28, 4, "C", 0.27)]

    def chord_at(beat):
        for b0, d, name, _ in PROG:
            if b0 <= beat < b0 + d:
                return name
        return "C"

    # warm pad
    for b0, d, name, amp in PROG:
        start = max(0.0, b0 * BEAT - 0.03)
        length = d * BEAT + (0.34 if b0 < 28 else 0.0)
        add(mus, start, pad_chord(CH[name], length, amp, attack=0.26, release=0.48))

    # music-box melody (original motif)
    MEL = [
        (0.0, "E5", .20), (0.5, "A5", .20), (1.0, "C6", .22), (1.75, "B5", .18), (2.25, "A5", .18), (3.0, "E5", .18), (3.5, "C5", .16),
        (4.0, "F5", .20), (4.5, "A5", .20), (5.0, "C6", .22), (5.75, "E6", .20), (6.25, "D6", .19), (6.75, "C6", .19), (7.25, "A5", .18), (7.75, "B5", .18),
        (10.0, "G5", .22), (10.5, "C6", .22), (11.0, "E6", .24), (11.5, "C6", .20), (12.0, "G5", .20), (12.5, "D6", .22), (13.0, "E6", .24), (13.5, "G6", .20),
        (14.0, "E6", .22), (14.5, "C6", .20), (15.0, "G5", .20), (15.5, "C6", .22),
        (16.0, "A5", .22), (16.5, "C6", .22), (17.0, "E6", .22), (17.5, "C6", .20),
        (18.0, "F5", .22), (18.5, "A5", .22), (19.0, "C6", .22), (19.5, "A5", .20),
        (20.0, "C6", .22), (20.5, "A5", .20), (21.0, "F5", .20), (21.5, "A5", .20),
        (22.0, "G5", .22), (22.5, "B5", .22), (23.0, "D6", .22), (23.5, "G5", .20),
        (24.0, "E5", .22), (24.5, "G5", .22), (25.0, "C6", .24), (25.5, "E6", .22),
        (26.0, "G5", .22), (26.5, "A5", .22), (27.0, "B5", .24), (27.5, "D6", .26),
        (28.0, "E6", .26), (28.5, "G6", .24), (29.0, "C7", .15), (29.5, "G6", .18), (30.0, "E6", .16), (30.5, "C6", .15),
    ]
    for i, (b0, name, amp) in enumerate(MEL):
        add(mus, b0 * BEAT, box_note(ntof(name), amp), pan=0.16 if i % 2 else -0.16)
    add(mus, 10.0 * BEAT, box_note(ntof("E5"), 0.12), pan=0.0)
    add(mus, 28.0 * BEAT, box_note(ntof("C5"), 0.14), pan=0.0)

    # soft bass
    for b0 in (8, 9):
        add(mus, b0 * BEAT, bass_note(mtof(ROOT["G"]), 0.5, 0.20))
    for b0 in range(10, 26):
        r = ROOT[chord_at(b0)]
        add(mus, b0 * BEAT, bass_note(mtof(r), 0.27, 0.33))
        add(mus, (b0 + 0.5) * BEAT, bass_note(mtof(r + 12), 0.2, 0.17))
    for b0 in (26, 27):
        add(mus, b0 * BEAT, bass_note(mtof(ROOT["C"]), 0.46, 0.27))
    add(mus, 28 * BEAT, bass_note(mtof(ROOT["C"]), 0.62, 0.40))
    add(mus, 29 * BEAT, bass_note(mtof(ROOT["C"] + 12), 0.3, 0.18))
    add(mus, 30 * BEAT, bass_note(mtof(ROOT["C"]), 0.95, 0.24))

    # drums
    for b0, amp in [(10, .62), (11, .62), (12, .62), (13, .64)]:
        add(mus, b0 * BEAT, kick(amp))
    for b0 in range(14, 20):
        add(mus, b0 * BEAT, kick(0.68))
    for b0 in range(20, 26):
        add(mus, b0 * BEAT, kick(0.74))
    for b0, amp in [(26, .58), (27, .64), (28, .86)]:
        add(mus, b0 * BEAT, kick(amp))
    for b0 in (11, 13, 15, 17, 19, 21, 23, 25):
        add(mus, b0 * BEAT, clap(0.24), pan=0.12)
    for i in range(0, 37):                                   # shaker 8ths, beat 10 -> 28
        b0 = 10 + i * 0.5
        if abs(b0 - 28) < 0.01:
            continue
        add(mus, b0 * BEAT, shaker(0.105 if i % 2 == 0 else 0.07), pan=0.24 if i % 2 else -0.24)
    for b0, amp in [(26.0, .12), (26.5, .17), (27.0, .22), (27.5, .28)]:   # soft tom roll before the end card
        add(mus, b0 * BEAT, tom(amp, 150), pan=-0.1)
    return mus


# HITS from ../film.js: (beat, type, options). beat * 0.5 = seconds.
HITS = [
    (0, "impact", {}), (0.1, "pop", {"pitch": "A5", "gain": 0.8}), (0.5, "tick", {}), (1.0, "tick", {}), (1.5, "tick", {}),
    (1.7, "whoosh", {"len": 0.4, "from": 500, "to": 2400}), (3.55, "whoosh", {"len": 0.45, "from": 400, "to": 2600}),
    (4.3, "tick", {}), (5.3, "tick", {}), (6.3, "tick", {}), (7.3, "tick", {}), (8.3, "tick", {}), (9.3, "tick", {}),
    (8, "riser", {"len": 1.0}), (10, "impact", {}), (10, "sub", {"len": 0.5}), (10.55, "bell", {"pitch": "D6"}),
    (11, "pop", {"pitch": "A5"}), (11.5, "pop", {"pitch": "D6"}), (13.55, "whoosh", {"len": 0.4, "from": 2400, "to": 500}),
    (14, "thud", {}), (14.3, "pop", {"pitch": "D6"}), (14.6, "pop", {"pitch": "F6"}), (14.9, "pop", {"pitch": "A6"}),
    (16, "thud", {}), (16.3, "pop", {"pitch": "D6"}), (16.6, "pop", {"pitch": "F6"}), (16.9, "pop", {"pitch": "A6"}),
    (18, "thud", {}), (18.3, "pop", {"pitch": "D6"}), (18.6, "pop", {"pitch": "F6"}), (18.9, "pop", {"pitch": "A6"}),
    (18.4, "whoosh", {"len": 0.8, "from": 500, "to": 3000}),
    (20, "tick", {}), (20.5, "tick", {}), (21, "tick", {}), (21.5, "tick", {}), (21.8, "thud", {}), (22.1, "bell", {"pitch": "D6"}),
    (22.5, "pop", {"pitch": "G5"}), (23.5, "pop", {"pitch": "A5"}), (24.5, "pop", {"pitch": "D6"}),
    (25.45, "whoosh", {"len": 0.6, "from": 500, "to": 2800}), (26, "riser", {"len": 2.0}), (26.2, "bell", {"pitch": "A5"}),
    (27.0, "pop", {"pitch": "D6"}), (28, "impact", {}),
    (28.3, "pop", {"pitch": "D6"}), (28.55, "pop", {"pitch": "F6"}), (28.8, "pop", {"pitch": "A6"}),
    (28.9, "pop", {"pitch": "D6", "gain": 0.9}), (29.25, "bell", {"pitch": "C6"}), (29.5, "crash", {"len": 1.8}),
]


def build_sfx():
    buf = np.zeros((N, 2))
    for i, (beat, kind, o) in enumerate(HITS):
        t0 = beat * BEAT
        if kind == "impact":
            add(buf, t0, impact(0.85))
        elif kind == "pop":
            add(buf, t0, pop(ntof(o["pitch"]), 0.42 * o.get("gain", 1.0)), pan=0.2 if i % 2 else -0.2)
        elif kind == "tick":
            add(buf, t0, tick(0.34), pan=-0.14 if i % 2 else 0.14)
        elif kind == "whoosh":
            add(buf, t0, whoosh(0.5, o["len"], o["from"], o["to"]), pan=0.0)
        elif kind == "riser":
            add(buf, t0, riser(0.5, o["len"]))
        elif kind == "bell":
            add(buf, t0, bell(ntof(o["pitch"]), 0.4), pan=0.1)
        elif kind == "thud":
            add(buf, t0, thud(0.72))
        elif kind == "sub":
            add(buf, t0, sub(0.7, o["len"]))
        elif kind == "crash":
            add(buf, t0, crash(0.4, o["len"]), pan=0.0)
        else:
            raise ValueError(f"unknown hit type {kind}")
    return buf


# ------------------------------------------------------------------ master + export
def rms(x):
    return float(np.sqrt(np.mean(np.square(x)) + 1e-12))


def write_wav(path, data):
    raw = str(path) + ".f32"
    np.clip(data, -1.0, 1.0).astype("<f4").tofile(raw)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", raw,
                    "-c:a", "pcm_s24le", str(path)], check=True)
    os.remove(raw)


def measure(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True, check=False)
    lufs = float(re.findall(r"I:\s+(-?[\d.]+)\s+LUFS", r.stderr)[-1])
    peak = float(re.findall(r"Peak:\s+(-?[\d.]+)\s+dBFS", r.stderr)[-1])
    return lufs, peak


def soft_limit(x, knee=0.62, ceil=0.84):
    """Transparent below the knee, tanh-compressed above it, hard ceiling at `ceil` (~ -1.5 dBFS)."""
    a = np.abs(x)
    y = np.where(a <= knee, a, knee + (ceil - knee) * np.tanh((a - knee) / (ceil - knee)))
    return np.sign(x) * y


def main():
    AUDIO.mkdir(parents=True, exist_ok=True)
    mus_raw, sfx_raw = build_music(), build_sfx()
    # remove any DC build-up from the oscillators before balancing and mastering
    mus_raw -= mus_raw.mean(axis=0)
    sfx_raw -= sfx_raw.mean(axis=0)

    # balance: speech-free music bed with SFX sitting clearly on top of it
    rms_m = rms(mus_raw[int(5 * SR):int(14 * SR)])
    rms_s = rms(sfx_raw)
    g_m, g_s = 0.11 / rms_m, 0.050 / rms_s
    # final fade so the file ends at exact silence
    fade = np.ones(N)
    k = int(0.30 * SR)
    fade[-k:] = np.linspace(1, 0, k) ** 1.5
    fade[:int(0.004 * SR)] = np.linspace(0, 1, int(0.004 * SR))
    mus = mus_raw * g_m * fade[:, None]
    sfx = sfx_raw * g_s * fade[:, None]

    tmp = AUDIO / ".mix_tmp.wav"
    mix = mus + sfx
    gain = 1.0
    lufs = peak = None
    for _ in range(8):
        write_wav(tmp, mix)
        lufs, peak = measure(tmp)
        if abs(lufs - TARGET_LUFS) <= 0.12 and peak <= MAX_TP:
            break
        gain = 10 ** ((TARGET_LUFS - lufs) / 20)
        mix = mix * gain
        if peak > MAX_TP or float(np.max(np.abs(mix))) > 0.80:
            mix = soft_limit(mix, knee=0.60, ceil=0.835)
            mix = mix / max(1.0, float(np.max(np.abs(mix))) / 0.835)
    if tmp.exists():
        tmp.unlink()

    # stems share the final master gain (pre-limiter); each is kept at or below 0.84 (-1.5 dBFS
    # sample peak), so a stem used alone also stays under the -1 dBTP ceiling.
    stem_m, stem_s = mus * gain, sfx * gain
    sm = float(np.max(np.abs(stem_m))) / 0.84
    ss = float(np.max(np.abs(stem_s))) / 0.84
    if sm > 1.0:
        stem_m /= sm
    if ss > 1.0:
        stem_s /= ss
    write_wav(AUDIO / "music.wav", stem_m)
    write_wav(AUDIO / "sfx.wav", stem_s)
    write_wav(AUDIO / "mix.wav", mix)

    # report
    print(f"gains: music={g_m:.3f} sfx={g_s:.3f} master={gain:.3f}")
    for name in ("music.wav", "sfx.wav", "mix.wav"):
        l, p = measure(AUDIO / name)
        d = np.fromfile(str(AUDIO / name), dtype=np.uint8)  # existence check only
        print(f"{name}: I={l:.1f} LUFS  true peak={p:.1f} dBFS  ({len(d)} bytes)")
    sections = [(0, 2), (2, 5), (5, 7), (7, 10), (10, 13), (13, 14), (14, 16)]
    for a, b in sections:
        seg = mix[int(a * SR):int(b * SR)]
        print(f"  mix RMS {a:>2}-{b:<2}s: {20 * np.log10(rms(seg)):.1f} dBFS  peak {20 * np.log10(np.max(np.abs(seg)) + 1e-9):.1f} dBFS")
    assert np.all(np.isfinite(mix)), "non-finite samples"
    assert np.max(np.abs(mix)) < 1.0, "clipping"
    assert rms(mix[-int(0.05 * SR):]) < 1e-3, "tail does not end in silence"
    print("ok")


if __name__ == "__main__":
    sys.exit(main())
