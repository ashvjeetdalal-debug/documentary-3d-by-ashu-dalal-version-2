#!/usr/bin/env python3
"""Cross-platform pre-flight validator for 3D Animator Pro projects.
Checks Node, FFmpeg/FFprobe, Python packages (numpy, PIL, scipy), cues.json assets, and timeline.json.
"""
import importlib.util
import json
import os
import shutil
import subprocess
import sys

errors = []
warnings = []

print('=== 3D Animator Pro Pre-Flight Check ===')

for tool in ('node', 'ffmpeg', 'ffprobe'):
    path = shutil.which(tool)
    if path:
        ver = subprocess.run([tool, '--version' if tool == 'node' else '-version'], capture_output=True, text=True).stdout.splitlines()[0]
        print(f'[OK] {tool}: {ver}')
    else:
        errors.append(f'Missing required binary in PATH: {tool}')

for pkg in ('numpy', 'PIL', 'scipy'):
    ok = importlib.util.find_spec(pkg) is not None
    print(f"[{'OK' if ok else 'WARN'}] python:{pkg}")
    if not ok:
        warnings.append(f'Optional Python package missing ({pkg}) — needed for audio_analyze/present scripts.')

if os.path.isfile('sound/cues.json'):
    with open('sound/cues.json', 'r', encoding='utf-8') as f:
        cues = json.load(f)
    missing = []
    if cues.get('voice') and not os.path.isfile(cues['voice']['file']):
        missing.append(cues['voice']['file'])
    if cues.get('music') and not os.path.isfile(cues['music']['file']):
        missing.append(cues['music']['file'])
    for s in cues.get('sfx', []):
        if not os.path.isfile(s['file']):
            missing.append(s['file'])
    if missing:
        errors.append(f'Missing audio files in sound/cues.json: {missing}')
    else:
        print('[OK] sound/cues.json audio files verified')

if os.path.isfile('timeline.json'):
    with open('timeline.json', 'r', encoding='utf-8') as f:
        tl = json.load(f)
    shots = tl.get('shots', [])
    if not shots:
        errors.append('timeline.json has no shots')
    else:
        print(f'[OK] timeline.json ({len(shots)} shots)')

if warnings:
    print('\nWarnings:')
    for w in warnings:
        print(' -', w)

if errors:
    print('\nErrors:')
    for e in errors:
        print(' -', e)
    sys.exit(1)

print('\nAll pre-flight checks passed.')
