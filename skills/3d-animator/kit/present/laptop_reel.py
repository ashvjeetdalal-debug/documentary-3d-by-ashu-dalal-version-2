#!/usr/bin/env python3
"""Cross-platform (Windows/Mac/Linux) laptop reel compositor.
Supports BOTH:
  - Flat screen rect:  --rect SX,SY,SW,SH
  - 4-corner perspective homography (angled laptop photos!): --corners x0,y0,x1,y1,x2,y2,x3,y3 (TL,TR,BR,BL)
Optional real phone hand shake (--motion=motion.csv) and crisp static overlay PNG (--overlay=overlay.png).

Usage:
  python3 laptop_reel.py --photo laptop.png --film out/final.mp4 --rect 142,636,790,490 --out out/reel.mp4 [--motion motion.csv] [--overlay overlay.png]
  python3 laptop_reel.py --photo angled.png --film out/final.mp4 --corners 160,640,930,610,950,1080,140,1100 --out out/reel.mp4
"""
import argparse
import os
import subprocess
import sys
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('--photo', required=True)
ap.add_argument('--film', required=True)
ap.add_argument('--out', required=True)
ap.add_argument('--rect', help='SX,SY,SW,SH flat axis-aligned screen box')
ap.add_argument('--corners', help='x0,y0,x1,y1,x2,y2,x3,y3 (TL,TR,BR,BL) for angled perspective warp')
ap.add_argument('--motion', help='CSV from phone_motion.py')
ap.add_argument('--overlay', help='1080x1920 transparent PNG overlay (stays static)')
ap.add_argument('--scale', type=float, default=1.10)
args = ap.parse_args()

if not args.rect and not args.corners:
    sys.exit('Error: provide either --rect SX,SY,SW,SH or --corners x0,y0,x1,y1,x2,y2,x3,y3')

W, H = 1080, 1920
photo_img = Image.open(args.photo).convert('RGBA').resize((W, H), Image.Resampling.LANCZOS)
overlay_img = Image.open(args.overlay).convert('RGBA').resize((W, H), Image.Resampling.LANCZOS) if args.overlay else None

# Probe input film dimensions & fps
probe = subprocess.run([
    'ffprobe', '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height', '-of', 'csv=p=0', args.film
], capture_output=True, text=True, check=True).stdout.strip().split(',')
fw, fh = int(probe[0]), int(probe[1])

if args.corners:
    vals = [float(v) for v in args.corners.split(',')]
    if len(vals) != 8:
        sys.exit('Error: --corners needs 8 numbers (x0,y0,x1,y1,x2,y2,x3,y3)')
    dst = [(vals[0], vals[1]), (vals[2], vals[3]), (vals[4], vals[5]), (vals[6], vals[7])]
    ax = sum(p[0] for p in dst) / 4.0
    ay = sum(p[1] for p in dst) / 4.0
else:
    sx, sy, sw, sh = [float(v) for v in args.rect.split(',')]
    fit_h = sw * fh / fw
    fy = sy + (sh - fit_h) / 2.0
    dst = [(sx, fy), (sx + sw, fy), (sx + sw, fy + fit_h), (sx, fy + fit_h)]
    ax, ay = sx + sw / 2.0, sy + sh / 2.0

# Compute PIL Image.PERSPECTIVE coefficients mapping dst -> src [(0,0),(fw,0),(fw,fh),(0,fh)]
src_pts = [(0, 0), (fw, 0), (fw, fh), (0, fh)]
matrix = []
for (dx, dy), (sx_p, sy_p) in zip(dst, src_pts):
    matrix.append([dx, dy, 1, 0, 0, 0, -sx_p * dx, -sx_p * dy])
    matrix.append([0, 0, 0, dx, dy, 1, -sy_p * dx, -sy_p * dy])
A = np.array(matrix, dtype=np.float64)
B = np.array([v for pt in src_pts for v in pt], dtype=np.float64)
persp_coeffs = tuple(np.linalg.solve(A, B))

# Optional handheld motion setup
motion_rows = None
if args.motion:
    m = np.loadtxt(args.motion, delimiter=',', skiprows=1)
    mx, my, mr = m[:, 1] * W, m[:, 2] * W, m[:, 3] * 0.6

    def smooth(a, sigma=90):
        k = np.exp(-0.5 * (np.arange(-3 * sigma, 3 * sigma + 1) / sigma) ** 2)
        k /= k.sum()
        return np.convolve(np.pad(a, 3 * sigma, mode='edge'), k, mode='same')[3 * sigma:-3 * sigma]

    mx = mx - 0.6 * smooth(mx)
    my = my - 0.6 * smooth(my)
    mr = mr - 0.6 * smooth(mr)
    mx -= mx.mean(); my -= my.mean(); mr -= mr.mean()
    ramp = np.clip(np.arange(len(mx)) / 15.0, 0, 1)
    ramp = ramp * ramp * (3 - 2 * ramp)
    motion_rows = (mx * ramp, my * ramp, mr * ramp)


def ping_pong(i, length):
    if length <= 1:
        return 0
    per = 2 * (length - 1)
    mi = i % per
    return mi if mi < length else per - mi


def affine_coeffs(tx, ty, th):
    c, s = np.cos(th), np.sin(th)
    sc = args.scale
    a, b, d, e = c / sc, s / sc, -s / sc, c / sc
    return (a, b, ax - (a * (ax + tx) + b * (ay + ty)), d, e, ay - (d * (ax + tx) + e * (ay + ty)))


os.makedirs(os.path.dirname(args.out) or '.', exist_ok=True)
dec = subprocess.Popen(
    ['ffmpeg', '-v', 'error', '-i', args.film, '-vf', 'fps=30', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    stdout=subprocess.PIPE
)
enc = subprocess.Popen([
    'ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '30', '-i', '-',
    '-i', args.film, '-map', '0:v', '-map', '1:a?', '-c:v', 'libx264', '-crf', '16', '-preset', 'slow',
    '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', args.out
], stdin=subprocess.PIPE)

frame_bytes = fw * fh * 3
idx = 0
while True:
    raw = dec.stdout.read(frame_bytes)
    if len(raw) < frame_bytes:
        break
    film_frame = Image.frombuffer('RGB', (fw, fh), raw, 'raw', 'RGB', 0, 1).convert('RGBA')
    warped = film_frame.transform((W, H), Image.Transform.PERSPECTIVE, persp_coeffs, resample=Image.Resampling.BICUBIC)
    comp = photo_img.copy()
    comp.alpha_composite(warped)
    comp_rgb = comp.convert('RGB')

    if motion_rows is not None:
        mx, my, mr = motion_rows
        k = ping_pong(idx, len(mx))
        comp_rgb = comp_rgb.transform((W, H), Image.Transform.AFFINE, affine_coeffs(mx[k], my[k], mr[k]), resample=Image.Resampling.BICUBIC)

    if overlay_img is not None:
        comp_rgba = comp_rgb.convert('RGBA')
        comp_rgba.alpha_composite(overlay_img)
        comp_rgb = comp_rgba.convert('RGB')

    enc.stdin.write(comp_rgb.tobytes())
    idx += 1

dec.wait()
enc.stdin.close()
enc.wait()
print(f'reel -> {args.out} ({idx} frames, perspective={"yes" if args.corners else "flat"})')
