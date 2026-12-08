# Documentary 3D by Ashu Dalal (Version 3)

**Copyright © 2026 Ashvjeet Dalal (Ashu Dalal). All Rights Reserved.**  
Protected under the [Proprietary Anti-Claim & Exclusive Ownership License](LICENSE).

A code-driven documentary production suite and modular 3D animation studio built around **3 clean, independent engines** (zero combined bridge hacks), **WhisperX word-level synchronization**, **zero-fake internet archival sourcing**, and **YouTube + Creative Commons documentary audio** strictly leveled for broadcast clarity.

---

## Table of Contents

1. [System Architecture (3 Independent Engines)](#system-architecture-3-independent-engines)
2. [Canonical 5-Step Director Workflow](#canonical-5-step-director-workflow)
3. [Sound System & Mandatory 15%–20% SFX Volume Clamp](#sound-system--mandatory-1520-sfx-volume-clamp)
4. [3D-Animator Pro v2.0 Capabilities & 15 Shader Looks](#3d-animator-pro-v20-capabilities--15-shader-looks)
5. [Requirements & Installation](#requirements--installation)
6. [Master Studio CLI (`studio.py`) & Script Usage](#master-studio-cli-studiopy--script-usage)
7. [Repository Structure](#repository-structure)
8. [Production Laws & Quality Gates](#production-laws--quality-gates)
9. [Copyright & License](#copyright--license)

---

## System Architecture (3 Independent Engines)

All three engines stay cleanly separated—never combined into fragile bridge pipelines:

| # | Engine | Location | Role & Potential |
|---|---|---|---|
| **1** | **Ashu Dalal Documentary Engine** *(Primary Backbone)* | [`skills/documentary-3d/`](skills/documentary-3d/SKILL.md) (`board_engine.py`, `vintage_engine.py`) | Primary production engine whenever real archival assets exist. Renders 2.5D investigative Evidence Boards (continuous camera, shallow 3D cards, pinned photos, red yarn `#d0312d`, typewriter tags, stamps) and Vintage 2D silent-film inserts (sepia flicker, boiling lines on twos, iris wipes). |
| **2** | **Lemo-Opuscar Studio** *(No-Asset Gaps Only)* | [`skills/lemo-opuscar/`](skills/lemo-opuscar/SKILL.md) | Used exclusively for empty **no-asset gaps** (*khali parts*) after deep internet visual research + `plan.md` operator approval. Runs at full potential across **99 curated film styles**, `DIRECTOR.md` rhythm grids (60–120 BPM), `TECHNIQUE.md`, `core/three/post.js` (GTAO + Bokeh DOF), and `core/post/crt.js` (VHS/CRT). |
| **3** | **3D-Animator Pro (v2.0)** *(Independent On-Demand 3D)* | [`skills/3d-animator/`](skills/3d-animator/SKILL.md) (`kit/engine/`) | Used **whenever and wherever** requested for standalone 3D films, multi-shot explainers, product shots, and reels at 100% full potential: modular `kit/engine/` subsystems (`GTAOPass`, Studio HDRI, PBR materials, Volumetric God Rays, `48x` Halton HDR motion blur, thin-lens DOF, GPU `PathTracer`, `DeterministicPhysics`, `TimelineEngine`, `audio_analyze.py`, and **15** looks). |

---

## Canonical 5-Step Director Workflow

Defined in [`rules/AGENTS.md`](rules/AGENTS.md) and automated through [`studio.py`](studio.py) and [`director_workflow.py`](skills/documentary-3d/scripts/director_workflow.py):

1. **Step 1 — Deep Internet & Social Research → Script → Initial `plan.md`**
   - Pick or suggest a documentary topic (`python studio.py --suggest-topics`).
   - Research verified facts, dates, and visual leads across web archives and public social media discussions before drafting narration.
   - Immediately generate a script-aware `plan.md` (`python studio.py --plan --topic="..." --script-file=script.txt`) identifying archival beats vs. potential no-asset gaps and proposing Lemo-Opuscar styles.
2. **Step 2 — Voiceover Audio Intake**
   - Receive or record the master narration track (`.wav` / `.mp3`) before building final timing scenes.
3. **Step 3 — Multi-Source Verified Archival Assets (Zero Fake Assets)**
   - Fetch real historical images via [`asset_fetcher.py`](skills/documentary-3d/scripts/asset_fetcher.py) from `wikimedia`, `wikipedia`, `openverse`, `archive`, `loc`, `nasa`, `reddit`, and curated `--from-urls`, PIL-verified (min resolution, valid RGB) with bilingual/phonetic alias `--tags` in `assets_manifest.json`.
   - For standalone `3D-Animator Pro` scenes needing real meshes, fetch CC0/open `.glb`/`.gltf` assets from Poly Haven or direct URLs via [`model_fetcher.py`](skills/documentary-3d/scripts/model_fetcher.py).
4. **Step 4 — WhisperX Alignment, Asset Mapping & Gap Detection**
   - Extract exact word-level timestamps with [`audio_sync.py`](skills/documentary-3d/scripts/audio_sync.py) (`whisperx` primary, with `faster-whisper` and `openai-whisper` fallbacks).
   - Map verified assets against spoken words/tags, isolate unmatched gap segments, and update `plan.md` with exact `[start - end]` timestamps (`--mapping=project_mapping.json`).
5. **Step 5 & 5(1) — Deep-Researched Gap Consultation & Final Render**
   - Present researched `plan.md` gap proposals and **Lemo-Opuscar** styles (`--list-gap-styles`) for approval before rendering.
   - Render archival sections (`board_engine.py` / `vintage_engine.py`), approved Lemo-Opuscar gap clips, and any requested standalone `3D-Animator Pro` scenes, inspect contact-sheet stills, splice cleanly ([`splice.py`](skills/documentary-3d/scripts/splice.py)), and mix audio.

---

## Sound System & Mandatory 15%–20% SFX Volume Clamp

Configured in [`skills/documentary-3d/scripts/sound_config.json`](skills/documentary-3d/scripts/sound_config.json) and enforced in both [`skills/documentary-3d/scripts/kit/mix.py`](skills/documentary-3d/scripts/kit/mix.py) and [`skills/3d-animator/kit/mix.py`](skills/3d-animator/kit/mix.py):

- **On-Demand Internet & YouTube Audio (`openverse_sfx.py`):**
  - Default active engine: `"openverse"`.
  - Downloads documentary SFX (`whoosh`, `sub_drop`, `braam`, `typewriter`, `paper`, `shutter`, `riser`, `glitch`, `stamp`, `clock_tick`, etc.) and ambient music beds from **YouTube (`yt-dlp`)**, **Openverse**, **Wikimedia Audio**, **Internet Archive Audio**, **Freesound v2**, and direct `--from-urls`, normalized to `48 kHz` stereo WAV with attribution logged.
- **Hard 15%–20% SFX Amplitude Clamp:**
  - Every SFX cue is strictly clamped between **15% and 20% linear amplitude** (`-16.48 dB` to `-13.98 dB`, default `17.5%` / `-15.14 dB`) so effects punctuate visuals without ever overpowering narration.
- **Broadcast Mastering:**
  - Sidechain-ducks music beneath narration (`attack=20 ms`, `release=350 ms`) and masters via FFmpeg `ebur128` to **-14 LUFS** integrated loudness and **-1.5 dBTP** true peak.
- **Silenced Legacy Synth (`sound_bed.py`):**
  - Preserved intact in the repository, silenced by default (`--sound-mode=legacy_synth` or `--force-legacy` enables it explicitly).

---

## 3D-Animator Pro v2.0 Capabilities & 15 Shader Looks

Upgraded inside [`skills/3d-animator/kit/`](skills/3d-animator/kit):

- **Modular Subsystems (`kit/engine/`):**
  - `core.js`: Linear HDR (`HalfFloatType`, `stencilBuffer: true`), `GTAOPass`, Volumetric God Rays, `UnrealBloomPass`, `hash22` film grain + ACES grading, adaptive sub-sampling, and fast raw RGBA frame reads (`readRGBA()`).
  - `pathtracer.js`: Offline deterministic `WebGLPathTracer` + `DenoiseMaterial` (`--engine=pathtracer`).
  - `camera.js`: Bezier rail camera moves, rack focus, thin-lens bokeh DOF, `checkComfort()`, and `sourceTimeAt()`.
  - `materials.js` & `lighting.js`: Procedural PBR textures (`wood`, `plastic90s`, `plaster`, `brushedMetal`), `MeshPhysicalMaterial`, Studio HDRI (`buildRoomEnv()`), blind-gobo shadows, cosine sky fill, and `createWindowPortal()`.
  - `physics.js`: `DeterministicPhysics` pre-baker (`dt = 1/120` interpolated purely as a function of `t`).
  - `media.js`, `captions.js`, `timeline.js`: 3D image/video plates, 3D bar charts, Troika SDF 3D text (`troika-three-text`), word-wrapped active-pill captions (`fromWhisperX()`, `fromElevenLabs()`), multi-shot `TimelineEngine`, transitions (`cut`, `dissolve`, `whip`, `iris`), and interactive NLE scrubber (`ui.js`).
  - `audio_analyze.py` & `preflight.py`: Beat/BPM/RMS energy curve extraction (`sound/beats.json`) and environment verification.
- **15 Instant Looks (`kit/engine/styles.js`, `--style=<name>`):**
  `lit`, `clay`, `paper`, `shadow`, `blueprint`, `toon`, `voxel`, `thermal`, `synth`, `chrome`, `neon`, `mix`, `wireframe`, `golden`, `xray`.
- **High-Speed Parallel & Verified Rendering (`kit/render.mjs`):**
  Supports `--check`, `--stills=...`, `--sheet=out/sheet.png` (3×2 labeled contact sheet), `--pipe=raw|png`, `--workers=N` parallel Chrome chunks, `--engine=raster|pathtracer|webgpu`, and `--verify` (FFprobe frame-count + PSNR seek-determinism check).

---

## Requirements & Installation

See [`INSTALL.txt`](INSTALL.txt) for step-by-step commands.

### Core System Tools
- **Node.js** `v20+`
- **Python** `3.9+`
- **FFmpeg & FFprobe** (with `libx264`, `aac`, `ebur128`)
- **yt-dlp** (for YouTube free documentary SFX downloads)
- **Google Chrome / Chromium** (or set `CHROME_PATH`)

### Python & Node Dependencies
```bash
# Python core + Whisper + audio analysis
pip install numpy pillow scipy opencv-python openai-whisper torch
pip install whisperx   # recommended for forced alignment

# 3D-Animator Pro v2.0 Node dependencies (Three.js, Pathtracer, BVH, Troika Text, Puppeteer)
cd skills/3d-animator/kit
npm install

# Optional: also install dependencies for documentary-3d kit helpers
cd ../../documentary-3d/scripts/kit
npm install
```

*(On Windows with Google Chrome already installed, set `PUPPETEER_SKIP_DOWNLOAD=1` before `npm install` and set `CHROME_PATH` if needed.)*

### Quick Pre-Flight Verification
```bash
python skills/3d-animator/kit/preflight.py
cd skills/3d-animator/kit && node render.mjs --check
python studio.py --list-engines
```

---

## Master Studio CLI (`studio.py`) & Script Usage

### Inspect Engines, Topics & Styles
```bash
python studio.py --list-engines
python studio.py --list-styles
python studio.py --workflow
python studio.py --suggest-topics
python studio.py --list-gap-styles
```

### Documentary Research, Intake & Archival Assets
```bash
# Step 1: Generate script-aware plan.md with Lemo-Opuscar gap proposals
python studio.py --plan --topic="Operation Olympic Games" --script-file=script.txt --out=plan.md

# Step 3: Download PIL-verified real archival images (or direct URLs)
python studio.py --fetch-assets="Stuxnet,Natanz" --sources=all --max=8 --out=assets

# Optional: Fetch CC0 3D .glb/.gltf props for 3D-Animator scenes
python studio.py --fetch-models="crt monitor,desk lamp" --out=models --res=1k

# Step 4: Run WhisperX / Whisper word-level alignment
python studio.py --sync-audio=voiceover.wav --out=sync_timeline.json

# Sound: Fetch free documentary SFX & ambient music from YouTube/Openverse/Wikimedia/Archive
python studio.py --fetch-sfx="whoosh,sub_drop,typewriter,shutter,riser" --sources=youtube,openverse --out=sound
python studio.py --fetch-music="dark investigative ambient" --out=sound
```

### Rendering (Evidence Board & 3D-Animator Pro)
```bash
# Primary Ashu Dalal Evidence Board
python studio.py --render-board --script=my_project/board_engine.py --stills=2,5,10
python studio.py --render-board --script=my_project/board_engine.py --out=out/board.mp4

# Independent 3D-Animator Pro v2.0 (supports --style, --film, --engine, --workers, --sheet, --verify, --w, --h, --n)
python studio.py --render-3d --style=blueprint --stills=1.5 --n=16 --out=stills
python studio.py --render-3d --film=demo_pro.js --sheet=out/sheet.png --n=8
python studio.py --render-3d --film=demo_pro.js --workers=2 --n=48 --verify --out=out/demo_pro.mp4
python studio.py --render-3d --engine=pathtracer --stills=2.5 --n=16 --out=stills_pt
```

### Audio Analysis & Mastering
```bash
# Extract BPM, beats, and RMS energy envelope to sound/beats.json
python skills/3d-animator/kit/audio_analyze.py sound/music.wav sound/beats.json 30

# Mix voice + sidechain-ducked music + 15%-20% clamped SFX -> -14 LUFS
python skills/3d-animator/kit/mix.py sound/cues.json sound/mix.wav
```

---

## Repository Structure

```text
documentary-3d-by-ashu-dalal-version-3/
├── LICENSE                         # Proprietary All-Rights-Reserved & Anti-Claim License
├── README.md                       # Master documentation (this file)
├── INSTALL.txt                     # System setup & dependency instructions
├── plugin.json                     # Plugin manifest (v3.0.0)
├── studio.py                       # Master CLI entrypoint
├── assets/
│   └── logo.svg                    # Plugin emblem
├── rules/
│   └── AGENTS.md                   # Non-negotiable 3-engine hierarchy & production laws
└── skills/
    ├── documentary-3d/             # Primary Ashu Dalal Documentary Suite
    │   ├── SKILL.md
    │   ├── references/             # style-guide.md, engine-guide.md, sound.md, 3d-styles.md, film-styles-catalog.md, etc.
    │   └── scripts/
    │       ├── board_engine.py     # Primary 2.5D continuous-camera Evidence Board
    │       ├── vintage_engine.py   # Silent-film 2D insert engine
    │       ├── director_workflow.py# 5-Step planner, mapping, and Lemo gap proposer
    │       ├── asset_fetcher.py    # Multi-source archival image downloader + PIL verification
    │       ├── model_fetcher.py    # Poly Haven / direct .glb/.gltf CC0 3D model downloader
    │       ├── audio_sync.py       # WhisperX / faster-whisper / openai-whisper sync
    │       ├── align_timing.py     # Transcript timing helper
    │       ├── openverse_sfx.py    # YouTube + CC internet SFX & music fetcher
    │       ├── sound_config.json   # Active sound engine selector ("openverse" default)
    │       ├── sound_bed.py        # Legacy synth (preserved intact, silenced by default)
    │       ├── mix_and_mux.py/.sh  # Voice + bed ducking & -14 LUFS muxer
    │       ├── splice.py/.sh       # Frame-exact clip splicing
    │       └── kit/                # Clamped mix.py (15%-20% SFX), render.mjs, present/ reel tools
    ├── 3d-animator/                # Standalone 3D Animator Pro v2.0 Engine
    │   ├── SKILL.md
    │   ├── references/             # camera.md, light.md, motion.md, styles.md, timeline.md, sound.md, present.md
    │   └── kit/
    │       ├── engine/             # core.js, camera.js, lighting.js, materials.js, pathtracer.js, physics.js, media.js, captions.js, timeline.js, styles.js, motion.js, ui.js
    │       ├── present/            # phone_motion.py, handheld.py, laptop_reel.py/.sh
    │       ├── demo_pro.js         # Pro v2.0 showcase composition
    │       ├── film.js             # Starter 3D scene
    │       ├── render.mjs          # Headless Chrome renderer (raw RGBA, multi-worker, --sheet, --verify)
    │       ├── audio_analyze.py    # Beat/BPM/RMS energy extractor
    │       ├── preflight.py        # Environment validator
    │       ├── mix.py              # Cross-platform -14 LUFS mixer (15%-20% SFX clamp)
    │       └── timeline.example.json
    └── lemo-opuscar/               # Gap Visual Engine (99 film styles, core post-FX, guides)
```

---

## Production Laws & Quality Gates

- **Deterministic Time Purity:** Every frame (`renderAt(t)` / `frame(i)`) must depend strictly on time `t`—never `Date.now()` or unseeded `Math.random()`.
- **Continuous Camera Grammar:** Main Evidence Board shots travel smoothly over one continuous world canvas; cuts are reserved for planned iris wipes, gap transitions, or end-title glitches.
- **Red Accent Discipline:** `#d0312d` / RGB `(208, 49, 45)` is reserved strictly for pins, red yarn/strings, wobble focus circles, stamps, underlines, and climax thesis accents.
- **Mandatory Contact-Sheet QA:** Always render and visually inspect stills / contact sheets (`--stills` / `--sheet`) before committing to full multi-frame video renders.
- **Non-Graphic Conflict:** Depict conflict historically through silhouettes, smoke, flash frames, schematics, and intertitles—never gore or graphic wounds.

---

## Copyright & License

Copyright © 2026 **Ashvjeet Dalal** (**Ashu Dalal**). **All Rights Reserved.**

This repository and plugin are protected under the **[Proprietary Software License — All Rights Reserved](LICENSE)**:
- **No Ownership Claims:** Users running or inspecting this Software may **not** claim authorship, copyright, or ownership over any part of the codebase or its derivatives, remove copyright notices, or relicense/rebrand the Software.
- **Limited Execution Only:** Local personal evaluation and generating rendered video outputs are permitted; copying, public mirroring, redistribution, resale, sublicensing, or commercial SaaS deployment without prior written authorization from **Ashvjeet Dalal** is strictly prohibited.
- **Third-Party Upstream Licenses:** Bundled third-party components inside `skills/lemo-opuscar/` retain their upstream terms under [`skills/lemo-opuscar/LICENSE`](skills/lemo-opuscar/LICENSE), and npm dependencies listed in `package.json` retain their respective licenses.
