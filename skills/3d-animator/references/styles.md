# Styles: 15 Looks (`engine/styles.js`)

15 instant looks via `--style=<name>` or `?style=<name>`:
`lit`, `clay`, `paper`, `shadow`, `blueprint`, `toon`, `voxel`, `thermal`, `synth`, `chrome`, `neon`, `mix`, `wireframe`, `golden`, `xray`.

v2 Upgrades:
- Animated `InstancedMesh` crease lines (`blueprint` / `synth`) follow live instance transforms every frame.
- `voxel` samples mesh UV textures (`lit.map`) so textured objects preserve surface colors per cube.
- Dynamic `propsOf(scene)` updates backdrop centers (`shadow` / `synth`) when props move across shots.
- Preserves and restores `scene.fog` cleanly and exposes `disposeStyles(scene)`.
