# Timeline, Transitions & 2D+3D Hybrid Compositing

## Multi-Shot Timeline (`engine/timeline.js`)
Use `timeline.json` to define independent shots with `tSection = t - shot.start`, per-shot styles, and transitions (`cut`, `dissolve`, `whip`, `iris`):
```json
{
  "total": 9.0,
  "shots": [
    { "id": "intro", "start": 0, "end": 3, "style": "lit", "transitionIn": "cut", "transitionDur": 0 },
    { "id": "data", "start": 3, "end": 6, "style": "lit", "transitionIn": "whip", "transitionDur": 0.35 }
  ]
}
```

## Beat-Sync Automation (`audio_analyze.py`)
```bash
python audio_analyze.py sound/music.mp3 sound/beats.json 30
```
In `film.js` / `demo_pro.js`:
- `timeline.beatPulse(t, decay)` returns a deterministic `[0..1]` pulse synced to beats.
- `timeline.energyAt(t)` interpolates normalized RMS energy per frame.

## 2D + 3D Hybrid Media (`engine/media.js`)
- `createVideoPlate({ drawFrame })` or frame-sequence array driven purely by `t`.
- `createImageCard()` for archival or UI screenshots in 3D space.
- `createBarChart3D()` & `createWordCards3D()` for data & kinetic typography explainers.
