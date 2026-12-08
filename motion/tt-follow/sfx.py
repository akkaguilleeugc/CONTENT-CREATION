"""Sound effects for the TikTok follow overlay (no music).

Every sound is synthesised here (no samples) and placed on the cue times exported by the
animation itself (render.cjs cues → out/tt-follow-cues.json), so picture and sound stay locked.

    python3 motion/tt-follow/sfx.py motion/out/tt-follow-cues.json motion/out/tt-follow-sfx.wav
"""
import json
import sys

import numpy as np
from scipy import signal

SR = 48000
rng = np.random.default_rng(2408)

cues = json.load(open(sys.argv[1]))
OUT = sys.argv[2]
DUR = float(cues["dur"])
N = int(SR * DUR)
L = np.zeros(N)
R = np.zeros(N)


def t_axis(sec):
    return np.arange(int(sec * SR)) / SR


def place(sig, at, gain=1.0, pan=0.0):
    """Mix mono (or (2,n) stereo) `sig` in at `at` seconds, equal-power pan -1..1."""
    i = int(round(at * SR))
    if i >= N:
        return
    if sig.ndim == 2:
        l, r = sig[0], sig[1]
    else:
        a = (pan + 1) * np.pi / 4
        l, r = sig * np.cos(a), sig * np.sin(a)
    if i < 0:
        l, r, i = l[-i:], r[-i:], 0
    n = min(len(l), N - i)
    L[i:i + n] += l[:n] * gain
    R[i:i + n] += r[:n] * gain


def sos(kind, f, order=2):
    return signal.butter(order, f, btype=kind, fs=SR, output="sos")


def filt(x, kind, f, order=2):
    return signal.sosfilt(sos(kind, f, order), x)


def fade(x, a=0.002, b=0.01):
    na, nb = int(a * SR), int(b * SR)
    if na:
        x[:na] *= np.linspace(0, 1, na)
    if nb:
        x[-nb:] *= np.linspace(1, 0, nb)
    return x


def sweep_noise(sec, f0, f1, bw=0.55, env=None, curve=1.0):
    """Noise whose spectrum is a log-gaussian band sliding from f0 to f1 (Hz)."""
    n = int(sec * SR)
    x = rng.standard_normal(n + 4096)
    f, tt, Z = signal.stft(x, fs=SR, nperseg=2048, noverlap=1536)
    tt = tt / (n / SR)
    lf = np.log(np.maximum(f, 20))[:, None]
    p = np.clip(tt, 0, 1) ** curve
    centre = np.log(f0) + (np.log(f1) - np.log(f0)) * p
    Z *= np.exp(-0.5 * ((lf - centre[None, :]) / bw) ** 2)
    _, y = signal.istft(Z, fs=SR, nperseg=2048, noverlap=1536)
    y = y[:n]
    y /= np.max(np.abs(y)) + 1e-9
    if env is not None:
        y *= env(np.arange(n) / n)
    return fade(y, 0.004, 0.02)


def whoosh(sec, f0, f1, peak=0.65, width=0.5, pan0=-0.5, pan1=0.5, bw=0.6):
    env = lambda u: np.where(u < peak, (u / peak) ** 2.2, np.exp(-((u - peak) / (1 - peak)) * 4.2) * (1 - (u - peak) / (1 - peak)) ** 0.5)
    mono = sweep_noise(sec, f0, f1, bw=bw, env=env)
    # slight stereo movement + decorrelated width
    side = sweep_noise(sec, f0 * 1.1, f1 * 1.1, bw=bw, env=env)
    pan = np.linspace(pan0, pan1, len(mono))
    a = (pan + 1) * np.pi / 4
    l = mono * np.cos(a) + side * width * 0.35
    r = mono * np.sin(a) - side * width * 0.35
    return np.vstack([l, r])


def bloop(sec, f0, f1, decay=18.0, body=0.0):
    """Bubble pop: sine with an exponential pitch glide."""
    t = t_axis(sec)
    f = f1 + (f0 - f1) * np.exp(-t * 38)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * decay)
    s *= 1 - np.exp(-t * 900)  # 1 ms attack, no click
    if body:
        s += np.sin(2 * np.pi * 140 * t) * np.exp(-t * 30) * body
    return fade(s, 0.0, 0.01)


def bell(freq, sec=0.9, decay=5.0, bright=0.35):
    t = t_axis(sec)
    s = (np.sin(2 * np.pi * freq * t) * np.exp(-t * decay)
         + bright * np.sin(2 * np.pi * freq * 2.0 * t) * np.exp(-t * decay * 1.8)
         + 0.18 * np.sin(2 * np.pi * freq * 2.76 * t) * np.exp(-t * decay * 2.6)
         + 0.08 * np.sin(2 * np.pi * freq * 5.4 * t) * np.exp(-t * decay * 4))
    s *= 1 - np.exp(-t * 2500)
    return fade(s, 0.0, 0.05)


def mouse_click(strength=1.0, pitch=1.0):
    """Plastic micro-switch: broadband snap + two short resonances + tiny body."""
    t = t_axis(0.06)
    snap = filt(rng.standard_normal(len(t)), "bandpass", [1800 * pitch, 9000], 2) * np.exp(-t * 2200)
    r1 = np.sin(2 * np.pi * 4300 * pitch * t) * np.exp(-t * 900)
    r2 = np.sin(2 * np.pi * 2100 * pitch * t + 0.7) * np.exp(-t * 520)
    body = np.sin(2 * np.pi * 380 * pitch * t) * np.exp(-t * 260)
    s = snap * 0.9 + r1 * 0.45 + r2 * 0.35 + body * 0.35
    return fade(s * strength, 0.0, 0.01)


def tick(gain=1.0):
    t = t_axis(0.03)
    s = filt(rng.standard_normal(len(t)), "bandpass", [2500, 7000], 2) * np.exp(-t * 1500)
    s += np.sin(2 * np.pi * 3100 * t) * np.exp(-t * 700) * 0.5
    return fade(s * gain, 0.0, 0.005)


def sub_thump(f0=72, f1=44, sec=0.4):
    t = t_axis(sec)
    f = f1 + (f0 - f1) * np.exp(-t * 14)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)
    s *= 1 - np.exp(-t * 600)
    s += filt(rng.standard_normal(len(t)), "lowpass", 400) * np.exp(-t * 40) * 0.25
    return fade(s, 0.0, 0.05)


def glint(freq):
    t = t_axis(0.12)
    return fade(np.sin(2 * np.pi * freq * t) * np.exp(-t * 45) * (1 - np.exp(-t * 3000)), 0.0, 0.01)


def glitch(sec, seed, gain_hi=1.0):
    """Digital stutter: 24 fps slices of bit-crushed noise and square blips (the logo's RGB split)."""
    g = np.random.default_rng(seed)
    n = int(sec * SR)
    out = np.zeros(n)
    step = int(SR / 24)
    for i0 in range(0, n, step):
        if g.uniform() < 0.28:
            continue  # gaps make it stutter
        m = min(step, n - i0)
        t = np.arange(m) / SR
        f = g.uniform(260, 2400)
        sq = np.sign(np.sin(2 * np.pi * f * t)) * 0.5
        nz = g.standard_normal(m)
        nz = np.round(nz * 3) / 3  # crush
        seg = sq * g.uniform(0.2, 0.7) + nz * g.uniform(0.2, 0.6)
        seg = filt(seg, "bandpass", [g.uniform(500, 1500), g.uniform(4000, 9000)], 2)
        env = np.minimum(1, np.minimum(t, (m - 1) / SR - t) / 0.002)
        out[i0:i0 + m] += seg * env * g.uniform(0.5, 1.0)
    u = np.arange(n) / n
    out *= 0.35 + 0.65 * np.sin(np.pi * np.clip(u, 0, 1)) ** 0.6
    return fade(out / (np.max(np.abs(out)) + 1e-9) * gain_hi, 0.002, 0.02)


C = cues

# 1 · Glyph pops in: bubble pop + low body + a little air
place(bloop(0.22, 260, 980, decay=16, body=0.35), C["pop"], 0.62)
place(whoosh(0.35, 900, 3800, peak=0.35, width=0.3, pan0=0, pan1=0, bw=0.5), C["pop"] - 0.05, 0.16)

# 1b · TikTok RGB glitch on the logo
place(glitch(0.48, 31), C["glitchIn"], 0.085, pan=0.0)

# 2 · Glyph stretches into the card: rising whoosh, then the card lands
place(whoosh(0.62, 380, 3200, peak=0.62, width=0.6, pan0=-0.6, pan1=0.5), C["morphWhoosh"] - 0.04, 0.42)
place(sub_thump(), C["land"], 0.55)
place(bloop(0.16, 380, 1250, decay=22), C["avatar"], 0.26, pan=-0.35)

# 3 · Verified badge: small two-note sparkle
place(bell(2637, 0.5, 9, 0.2), C["badge"], 0.11, pan=0.1)
place(bell(3520, 0.45, 10, 0.15), C["badge"] + 0.06, 0.08, pan=0.25)

# 4 · Counters rolling up: ticks that slow down with the ease-out (expo)
a, b = C["countStart"], C["countEnd"]
steps = 22
last = -1.0
for k in range(1, steps):
    # inverse of 1 - 2^(-10 p): p = -log2(1 - y) / 10
    y = k / steps
    p = -np.log2(1 - y) / 10
    if p >= 1:
        break
    at = a + p * (b - a)
    if at - last < 0.045:
        continue
    last = at
    place(tick(1.0), at, 0.10 * (1 - 0.45 * y), pan=0.15 + 0.1 * np.sin(k))

# 5 · Light sweep: airy shimmer
place(whoosh(0.6, 5000, 9000, peak=0.5, width=0.8, pan0=-0.7, pan1=0.7, bw=0.35), C["sweep"], 0.06)

# 6 · Camera pushes in
place(whoosh(0.82, 160, 1500, peak=0.78, width=0.7, pan0=-0.2, pan1=0.25, bw=0.75), C["zoomIn"] - 0.02, 0.5)

# 7 · Click (press + release)
place(mouse_click(1.0, 1.0), C["press"], 0.75, pan=-0.12)
place(mouse_click(0.55, 1.18), C["release"], 0.75, pan=-0.12)

# 8 · Followed: pop + bright rising chime, hearts bubbling out
place(bloop(0.25, 320, 1100, decay=14, body=0.25), C["follow"], 0.45, pan=-0.1)
place(bell(1318.5, 1.1, 4.2, 0.3), C["follow"] + 0.02, 0.2, pan=0.0)    # E6
place(bell(1975.5, 1.2, 4.0, 0.25), C["follow"] + 0.1, 0.18, pan=-0.12)  # B6
place(bell(2637.0, 1.0, 5.0, 0.2), C["follow"] + 0.18, 0.1, pan=-0.2)    # E7
hr = np.random.default_rng(7)
for k in range(9):
    at = C["hearts"] + 0.05 + k * 0.045 + hr.uniform(0, 0.03)
    f0 = hr.uniform(500, 900)
    place(bloop(0.12, f0, f0 * hr.uniform(1.6, 2.4), decay=30), at, hr.uniform(0.05, 0.1), pan=hr.uniform(-0.6, 0.6))
for k in range(10):
    place(glint(hr.uniform(4200, 7800)), C["hearts"] + 0.08 + hr.uniform(0, 0.55), hr.uniform(0.02, 0.045), pan=hr.uniform(-0.8, 0.8))

# 8b · Followers flip 14,999 → 15K: crisp tick + tiny lift
place(tick(1.0), C["roll"], 0.14, pan=0.2)
place(bloop(0.1, 1400, 2600, decay=34), C["roll"] + 0.03, 0.06, pan=0.2)

# 9 · Camera pulls back
place(whoosh(0.7, 1800, 260, peak=0.3, width=0.6, pan0=0.3, pan1=-0.2, bw=0.7), C["zoomOut"], 0.32)

# 10 · Exit: falling whoosh into the glyph, then it pops away
place(whoosh(0.62, 2600, 320, peak=0.35, width=0.6, pan0=0.5, pan1=-0.4), C["exitWhoosh"], 0.38)
place(glitch(0.4, 77), C["glitchOut"], 0.07, pan=0.0)
place(bloop(0.2, 1150, 300, decay=18), C["exitPop"], 0.42)

# ── Polish: short room reverb, gentle glue, peak normalise ───────────
ir_t = t_axis(0.55)
ir = rng.standard_normal(len(ir_t)) * np.exp(-ir_t * 9.5)
ir = filt(ir, "lowpass", 6500)
ir /= np.sqrt(np.sum(ir ** 2))
irR = rng.standard_normal(len(ir_t)) * np.exp(-ir_t * 9.5)
irR = filt(irR, "lowpass", 6500)
irR /= np.sqrt(np.sum(irR ** 2))
wetL = signal.fftconvolve(L, ir)[:N]
wetR = signal.fftconvolve(R, irR)[:N]
mixL = L + wetL * 0.14
mixR = R + wetR * 0.14
# remove sub-rumble below 30 Hz, soft saturation for glue
mixL = filt(mixL, "highpass", 30)
mixR = filt(mixR, "highpass", 30)
peak = max(np.max(np.abs(mixL)), np.max(np.abs(mixR)))
drive = 1.4
mixL = np.tanh(mixL / peak * drive) / np.tanh(drive)
mixR = np.tanh(mixR / peak * drive) / np.tanh(drive)
target = 10 ** (-3 / 20)  # -3 dBFS peak
g = target / max(np.max(np.abs(mixL)), np.max(np.abs(mixR)))
st = np.vstack([mixL * g, mixR * g]).T

# 24-bit PCM WAV
pcm = np.clip(np.round(st * 8388607), -8388608, 8388607).astype("<i4")
raw = pcm.reshape(-1).view(np.uint8).reshape(-1, 4)[:, :3].tobytes()
import wave

with wave.open(OUT, "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(3)
    w.setframerate(SR)
    w.writeframes(raw)
print("sfx →", OUT, f"{DUR:.2f}s")
