# Sound, Beat Extraction & Smart Captions (`mix.py`, `audio_analyze.py`, `engine/captions.js`)

- `mix.py`: UTF-8 safe `cues.json` mixer (voice + ducked music + SFX -> EBU R128 `-14 LUFS`, `-1.5 dBTP`).
- `audio_analyze.py`: extracts BPM, beat timestamps, and per-frame RMS energy envelope to `sound/beats.json`.
- `engine/captions.js`: multi-line word wrapping, active-word pill highlight, phone safe-zone margins (`top 12%`, `bottom 10%`), `fromWhisperX()`, and `fromElevenLabs()`.
