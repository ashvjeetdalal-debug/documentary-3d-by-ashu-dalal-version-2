# Camera (`engine/camera.js`)

- `createCameraRig({ fov, aspect, near, far })`: single lens across the scene; move the camera instead of zooming.
- `shoot(...)`: Bezier rail (`CubicBezierCurve3`), eased `lookA -> lookB`, rack focus (`focusA -> focusB` or `focusPoint`), Halton thin-lens DOF + sub-pixel AA jitter.
- `checkComfort(shootAt, total, fps)`: measures per-frame displacement and flags spikes/jerks.
- `sourceTimeAt(outputTime, cuts)`: remaps output timeline after trimming segments without shifting cue times.
