#!/usr/bin/env python3
"""Measure real hand shake from a phone clip (fixes vertical rotation metadata W/H swap).
usage: python3 phone_motion.py <phone.mp4> <motion.csv> [start_s] [dur_s]
"""
import json
import os
import subprocess
import sys
import numpy as np

src, out = sys.argv[1], sys.argv[2]
start = float(sys.argv[3]) if len(sys.argv) > 3 else 0.0
dur = float(sys.argv[4]) if len(sys.argv) > 4 else 30.0

probe_raw = subprocess.run([
    'ffprobe', '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height:stream_tags=rotate:stream_side_data=rotation',
    '-of', 'json', src
], capture_output=True, text=True, check=True).stdout

stream = json.loads(probe_raw)['streams'][0]
w0, h0 = int(stream['width']), int(stream['height'])
rot_deg = 0
if 'tags' in stream and 'rotate' in stream['tags']:
    rot_deg = int(float(stream['tags']['rotate']))
for sd in stream.get('side_data_list', []):
    if 'rotation' in sd:
        rot_deg = int(float(sd['rotation']))

# Swap coded dimensions when video has 90 / -90 / 270 degree rotation metadata (ffmpeg auto-rotates)
if abs(rot_deg) % 180 == 90:
    w0, h0 = h0, w0

W = 480
H = int(round(W * h0 / w0 / 2)) * 2
BOXES = [tuple(float(v) for v in b.split(',')) for b in os.environ.get('BOXES', '0.04,0.62,0.47,0.95;0.53,0.62,0.96,0.95').split(';')]

cmd = [
    'ffmpeg', '-v', 'error', '-ss', str(start), '-t', str(dur), '-i', src,
    '-vf', f'fps=30,scale={W}:{H}:flags=area,format=gray', '-f', 'rawvideo', '-'
]
p = subprocess.Popen(cmd, stdout=subprocess.PIPE)


def crop(img, b):
    x0, y0, x1, y1 = int(b[0] * W), int(b[1] * H), int(b[2] * W), int(b[3] * H)
    c = img[y0:y1, x0:x1].astype(np.float64)
    c -= c.mean()
    return c * np.outer(np.hanning(c.shape[0]), np.hanning(c.shape[1]))


def shift(a, b):
    F = np.fft.fft2(a) * np.conj(np.fft.fft2(b))
    r = np.fft.ifft2(F / (np.abs(F) + 1e-9)).real
    iy, ix = np.unravel_index(np.argmax(r), r.shape)

    def sub(m, i, n):
        l, c, rr = m[(i - 1) % n], m[i], m[(i + 1) % n]
        d = l - 2 * c + rr
        return i + (0.5 * (l - rr) / d if abs(d) > 1e-12 else 0.0)

    fy = sub(r[:, ix], iy, r.shape[0])
    fx = sub(r[iy, :], ix, r.shape[1])
    if fy > r.shape[0] / 2:
        fy -= r.shape[0]
    if fx > r.shape[1] / 2:
        fx -= r.shape[1]
    return -fx, -fy


centers = [((b[0] + b[2]) / 2 * W, (b[1] + b[3]) / 2 * H) for b in BOXES]
span = centers[1][0] - centers[0][0]
prev = None
x = y = rot = 0.0
rows = []
i = 0
while True:
    buf = p.stdout.read(W * H)
    if len(buf) < W * H:
        break
    img = np.frombuffer(buf, np.uint8).reshape(H, W)
    cur = [crop(img, b) for b in BOXES]
    if prev is not None:
        s = [shift(a, b) for a, b in zip(prev, cur)]
        x += (s[0][0] + s[1][0]) / 2 / W
        y += (s[0][1] + s[1][1]) / 2 / W
        rot += (s[1][1] - s[0][1]) / span
    rows.append((i, x, y, rot))
    prev = cur
    i += 1
p.wait()

os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
with open(out, 'w', encoding='utf-8') as f:
    f.write('frame,x,y,rot\n')
    for r in rows:
        f.write('%d,%.6f,%.6f,%.7f\n' % r)

a = np.array(rows)
print(
    f'{len(rows)} frames ({W}x{H}, rot={rot_deg}deg) -> {out}; '
    f'drift x {a[:,1].min():+.4f}..{a[:,1].max():+.4f}  y {a[:,2].min():+.4f}..{a[:,2].max():+.4f}, '
    f'roll {np.degrees(a[:,3]).min():+.2f}..{np.degrees(a[:,3]).max():+.2f} deg'
)
