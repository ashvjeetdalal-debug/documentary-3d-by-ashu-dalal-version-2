---
name: 3d-animator
description: Make cinematic 3D films, multi-shot edits, explainers, and reels entirely in code (no Blender). Modular 3D Animator Pro (v2.0) three.js engine rendered frame-by-frame in headless Chrome with GTAO, HDRI, PBR materials, Volumetric God Rays, optional GPU Path Tracing, pre-baked deterministic physics, 2D+3D hybrid compositing, beat-synced JSON timelines, 15 styles, and EBU R128 sound mastering.
---

# 3D Animator Pro (v2.0) — Code-Driven 3D Engine

> **Copyright (c) 2026 Ashvjeet Dalal (Ashu Dalal). All Rights Reserved.** — Protected under the Proprietary Anti-Claim License ([LICENSE](../../LICENSE)); no ownership claim, relicensing, removal of attribution, or unauthorized redistribution is permitted.

> [!NOTE]
> **Plugin Integration (Documentary 3D by Ashu Dalal Version 3):** `3d-animator` is an **independent, flexible full-potential 3D engine** in this plugin — use it **whenever and wherever the user wants** (standalone 3D films, multi-shot explainers, product shots, reels, or any explicit 3D scene) with its full modular `kit/engine/` pipeline (`GTAO`, `HDRI`, `PBR`, `Volumetric God Rays`, `48x Halton` motion blur, `DOF`, optional `PathTracer`, `DeterministicPhysics`, `TimelineEngine`, and **15** `engine/styles.js` looks, plus optional `.glb`/`.gltf` via `model_fetcher.py`). No-asset documentary gaps (*khali parts*) are handled separately by **Lemo-Opuscar**. Sound effects fetched on demand from YouTube/internet (`openverse_sfx.py`) are strictly clamped to **15%–20% volume** (`kit/mix.py`) so main voiceover audio is never compromised. Optional phone shake (`handheld.py` / `--handheld-csv`) is applied only in post-production reels rather than inside `film.js`.

Every frame is a **100% pure function of time** (`renderAt(t, n)`), powered by modular engine subsystems (`kit/engine/`), Blender-grade lighting/materials/path-tracing, multi-shot NLE timeline compositing, fast raw-RGBA parallel rendering, and cross-platform Windows/Mac/Linux scripts.

## Architecture (`kit/`)

- `lib.js` — Auto resolution (`W`, `H`, `FPS` with `?w=&h=&fps=` overrides), deterministic `hash()`, `hash2()`, `halton()`, easings, `spring()`.
- `engine/core.js` — Linear HDR (`HalfFloatType`, `stencilBuffer: true`), `GTAOPass`, Volumetric God Rays, `UnrealBloomPass`, `hash22` grain + ACES grade, adaptive sub-framing, fast `readRGBA()`.
- `engine/pathtracer.js` — Offline deterministic `WebGLPathTracer` + `DenoiseMaterial` (`--engine=pathtracer`) for real bounce light & glass caustics.
- `engine/camera.js` — Bezier rail sequencer, rack focus, thin-lens DOF + AA, `checkComfort()`, `sourceTimeAt()`.
- `engine/materials.js` — Procedural PBR maps (`wood`, `plastic90s`, `plaster`, `brushedMetal`), `MeshPhysicalMaterial` (`ceramic`, `clearGlass`, `frostedGlass`, `leafSSS`), and `buildRoomEnv()` Studio HDRI.
- `engine/lighting.js` — Sun + out-of-frame blinds, cosine sky fill, bounce hemisphere, flicker envelope, beam dust, and `createWindowPortal()` Stencil Portal.
- `engine/physics.js` — `DeterministicPhysics` pre-baker (`dt = 1/120`, cached snapshots interpolated at `t`).
- `engine/media.js` — `createImageCard()`, `createVideoPlate()`, `createBarChart3D()`, `createWordCards3D()`, `createText3D()` (Troika SDF).
- `engine/captions.js` — Multi-line wrapped captions, active-word pill, phone safe-zone overlay, `fromWhisperX()`, `fromElevenLabs()`.
- `engine/timeline.js` — `TimelineEngine` + `createTransitionCompositor()` (`cut`, `dissolve`, `whip`, `iris`) + beat/energy envelope hooks.
- `engine/styles.js` — **15 looks**: `lit`, `clay`, `paper`, `shadow`, `blueprint`, `toon`, `voxel` (with UV texture sampling), `thermal`, `synth`, `chrome`, `neon`, `mix`, `wireframe`, `golden`, `xray`. Fixes animated `InstancedMesh` edges and preserves `scene.fog`.
- `engine/ui.js` — Interactive Studio NLE Scrubber HUD (auto-hidden when `?render=1`).
- `render.mjs` — Pre-flight `--check`, auto viewport sync, `--pipe=raw` (fast binary RGBA) / `--pipe=png`, `--workers=N`, `--adaptive`, `--engine=raster|pathtracer|webgpu`, `--sheet=out/sheet.png`, `--verify` (PSNR seek test + frame verification).
- `audio_analyze.py` & `mix.py` — Beat/BPM/RMS energy extraction (`beats.json`) + UTF-8 safe EBU R128 `-14 LUFS` mastering with mandatory **15%–20% SFX clamp**.
- `present/` — Rotation-aware `phone_motion.py`, ping-pong `handheld.py`, and cross-platform `laptop_reel.py` (with 4-corner perspective homography).
- `references/` — Focused specs for `camera.md`, `light.md`, `motion.md`, `styles.md`, `timeline.md`, `sound.md`, and `present.md`.

## Quick Commands

```bash
node render.mjs --check
python preflight.py
node render.mjs --stills=0.5,2.5,4.5 --n=16
node render.mjs --sheet=out/sheet.png --n=8
node render.mjs --film=demo_pro.js --video --n=8 --workers=2 --verify --out=out/demo_pro.mp4
node render.mjs --engine=pathtracer --stills=2.5 --n=16 --out=stills_pt
```
