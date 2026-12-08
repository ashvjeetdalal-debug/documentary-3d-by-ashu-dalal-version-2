#!/usr/bin/env python3
"""Analyze an audio track (music or voice) via FFmpeg + NumPy + SciPy and export deterministic
beats, BPM, and frame-by-frame RMS energy envelope to sound/beats.json for TimelineEngine.

Usage: python3 audio_analyze.py <audio_file> [out_beats.json] [fps=30]
"""
import json
import os
import subprocess
import sys
import numpy as np
from scipy.signal import find_peaks

if len(sys.argv) < 2:
    sys.exit('usage: python audio_analyze.py <audio_file> [sound/beats.json] [fps]')

src = sys.argv[1]
out_path = sys.argv[2] if len(sys.argv) > 2 else 'sound/beats.json'
fps = int(sys.argv[3]) if len(sys.argv) > 3 else 30

if not os.path.isfile(src):
    sys.exit(f'Error: audio file not found: {src}')

SR = 22050
cmd = ['ffmpeg', '-v', 'error', '-i', src, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']
raw = subprocess.run(cmd, capture_output=True, check=True).stdout
samples = np.frombuffer(raw, dtype=np.float32)
duration = len(samples) / SR

hop = int(round(SR / fps))
n_frames = max(1, int(np.ceil(len(samples) / hop)))
padded = np.pad(samples, (0, n_frames * hop - len(samples)))
frames = padded.reshape(n_frames, hop)

# RMS energy envelope per video frame
rms = np.sqrt(np.mean(frames ** 2, axis=1))
max_rms = float(rms.max()) if rms.max() > 1e-8 else 1.0
energy = (rms / max_rms).round(4).tolist()

# Positive flux / onset strength for beat detection
win = np.hanning(hop)
spec = np.abs(np.fft.rfft(frames * win, axis=1))
flux = np.maximum(0.0, np.diff(spec, axis=0, prepend=spec[:1])).sum(axis=1)
flux_norm = flux / (flux.max() + 1e-8)

min_dist = max(2, int(round(fps * 0.25)))  # max 240 BPM
peaks, _ = find_peaks(flux_norm, height=0.22, distance=min_dist, prominence=0.12)
beats = [round(float(p / fps), 4) for p in peaks]

# Estimate median BPM from inter-beat intervals
bpm = 120.0
if len(beats) >= 2:
    ibis = np.diff(beats)
    valid = ibis[(ibis >= 0.25) & (ibis <= 1.5)]
    if len(valid):
        bpm = round(float(60.0 / np.median(valid)), 1)

os.makedirs(os.path.dirname(out_path) or '.', exist_ok=True)
payload = {
    'source': os.path.basename(src),
    'fps': fps,
    'duration': round(duration, 4),
    'bpm': bpm,
    'beats': beats,
    'energy': energy,
}
with open(out_path, 'w', encoding='utf-8') as f:
    json.dump(payload, f, indent=2)

print(f'beats -> {out_path}  ({duration:.2f}s, {len(beats)} beats, ~{bpm} BPM, {len(energy)} energy frames)')
