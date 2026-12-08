#!/usr/bin/env python3
"""Apply real hand shake (a phone_motion.py CSV) to a stream of raw rgb24 frames.
Fixed: uses smooth ping-pong mirror indexing when the film is longer than motion.csv (never freezes).
"""
import sys
import numpy as np
from PIL import Image

csv = sys.argv[1]
W, H = int(sys.argv[2]), int(sys.argv[3])
AX, AY = float(sys.argv[4]), float(sys.argv[5])
S = float(sys.argv[6]) if len(sys.argv) > 6 else 1.10
RG = float(sys.argv[7]) if len(sys.argv) > 7 else 0.6
DK = float(sys.argv[8]) if len(sys.argv) > 8 else 0.4

m = np.loadtxt(csv, delimiter=',', skiprows=1)
x, y, r = m[:, 1] * W, m[:, 2] * W, m[:, 3] * RG


def smooth(a, sigma=90):
    k = np.exp(-0.5 * (np.arange(-3 * sigma, 3 * sigma + 1) / sigma) ** 2)
    k /= k.sum()
    return np.convolve(np.pad(a, 3 * sigma, mode='edge'), k, mode='same')[3 * sigma:-3 * sigma]


x = x - (1 - DK) * smooth(x)
y = y - (1 - DK) * smooth(y)
r = r - (1 - DK) * smooth(r)
x -= x.mean()
y -= y.mean()
r -= r.mean()

ramp = np.clip(np.arange(len(x)) / 15.0, 0, 1)
ramp = ramp * ramp * (3 - 2 * ramp)
x *= ramp
y *= ramp
r *= ramp


def coeffs(tx, ty, th):
    c, s = np.cos(th), np.sin(th)
    a, b, d, e = c / S, s / S, -s / S, c / S
    return (a, b, AX - (a * (AX + tx) + b * (AY + ty)), d, e, AY - (d * (AX + tx) + e * (AY + ty)))


def ping_pong_idx(i, length):
    if length <= 1:
        return 0
    period = 2 * (length - 1)
    m_i = i % period
    return m_i if m_i < length else period - m_i


worst = 0.0
for i in range(len(x)):
    a, b, c, d, e, f = coeffs(x[i], y[i], r[i])
    for px, py in ((0, 0), (W, 0), (0, H), (W, H)):
        sx, sy = a * px + b * py + c, d * px + e * py + f
        worst = max(worst, -sx, sx - W, -sy, sy - H)
sys.stderr.write(f'handheld: {len(x)} frames, edges {"OK" if worst <= 0 else f"SHOW by {worst:.1f} px: raise scale"}\n')

i = 0
inp, out = sys.stdin.buffer, sys.stdout.buffer
while True:
    buf = inp.read(W * H * 3)
    if len(buf) < W * H * 3:
        break
    k = ping_pong_idx(i, len(x))
    img = Image.frombuffer('RGB', (W, H), buf, 'raw', 'RGB', 0, 1)
    out.write(img.transform((W, H), Image.AFFINE, coeffs(x[k], y[k], r[k]), resample=Image.BICUBIC).tobytes())
    i += 1
out.flush()
