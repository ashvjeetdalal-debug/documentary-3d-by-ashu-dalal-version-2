# Light, PBR, HDRI, GTAO, Volumetrics & Path Tracing

- **Linear HDR (`engine/core.js`)**: `HalfFloatType` targets with `stencilBuffer: true`, `NoToneMapping`, `LinearSRGBColorSpace`, `UnrealBloomPass` (>1.0 HDR glow), ACES + CA + vignette + integer-free `hash22` grain.
- **GTAO (`GTAOPass`)**: crisp ground-truth ambient occlusion on corners and desk contacts (auto-disabled for flat graphic styles).
- **Volumetric God Rays**: screen-space radial scattering pass anchored to the sun projection.
- **Procedural PBR + HDRI (`engine/materials.js`)**: `Materials.wood`, `plastic90s`, `plaster`, `ceramic`, `brushedMetal`, `clearGlass`, `frostedGlass`, `leafSSS`, and `buildRoomEnv(renderer)`.
- **Window Stencil Portal (`engine/lighting.js`)**: `createWindowPortal()` renders an outdoor skyline & twilight sky through a wall window via stencil buffer 1.
- **Offline GPU Path Tracing (`engine/pathtracer.js`)**: pass `--engine=pathtracer` to render true multi-bounce GI, color bleeding, and glass refraction via `WebGLPathTracer` + `DenoiseMaterial`.
