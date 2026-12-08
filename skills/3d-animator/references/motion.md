# Motion & Pre-Baked Deterministic Physics (`engine/motion.js`, `engine/physics.js`)

- **Rule 1**: Everything must depend only on `t`.
- `applySquashStretch(mesh, amount)` preserves volume (`x * y * z ≈ 1`) using `storeRestScale(obj)` so cloning mid-animation never locks wrong scales.
- `driveMixer(mixer, clipDuration, t)` drives rigged `.glb` `AnimationMixer` deterministically.
- `getAccurateBounds(root)` measures exact world vertex bounds across meshes.
- `DeterministicPhysics` pre-simulates rigid-body drops/bounces at `dt = 1/120` once at load time and interpolates snapshots at `applyAt(t)` (100% seek-test safe).
