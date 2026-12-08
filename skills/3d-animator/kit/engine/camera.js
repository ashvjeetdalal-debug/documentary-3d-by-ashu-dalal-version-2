// Camera engine: single-lens Bezier rail sequencer, rack focus, Halton thin-lens DOF + AA,
// comfort speed checker, and sourceTimeAt cut-mapping helper.
import * as THREE from 'three';
import { W, H, V, lerp, seg, easeInOut, halton } from '../lib.js';

export function createCameraRig({
  fov = 38,
  aspect = W / H,
  near = 0.02,
  far = 45,
} = {}) {
  const camera = new THREE.PerspectiveCamera(fov, aspect, near, far);
  const eye = V();
  const look = V();
  const focus = V();
  const right = V();
  const up = V();

  /**
   * Position the camera along a CubicBezierCurve3 rail with eased look-at & rack-focus blending,
   * then apply thin-lens disc offset + frustum shear + sub-pixel AA jitter for sub-frame k of n.
   */
  function shoot({
    t,
    k = 0,
    n = 1,
    rail,
    lookA,
    lookB,
    start = 0,
    end = 6,
    ease = easeInOut,
    focusA = null,
    focusB = null,
    focusPoint = null,
    aperture = 0.006,
    apertureEnd = null,
    width = W,
    height = H,
  }) {
    const p = ease(seg(t, start, end));
    rail.getPoint(p, eye);
    look.copy(lookA).lerp(lookB, p);

    camera.position.copy(eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();

    if (n <= 1) return p;

    let fTarget = look;
    if (focusPoint) fTarget = focusPoint;
    else if (focusA && focusB) fTarget = focus.copy(focusA).lerp(focusB, p);

    const F = Math.max(0.05, eye.distanceTo(fTarget));
    const lens = apertureEnd !== null ? lerp(aperture, apertureEnd, p) : aperture;

    const r = Math.sqrt(halton(k + 1, 2)) * lens;
    const theta = halton(k + 1, 3) * Math.PI * 2;
    const lx = Math.cos(theta) * r;
    const ly = Math.sin(theta) * r;

    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    camera.position.addScaledVector(right, lx).addScaledVector(up, ly);
    camera.updateMatrixWorld();

    const e = camera.projectionMatrix.elements;
    const jx = halton(k + 1, 5) - 0.5;
    const jy = halton(k + 1, 7) - 0.5;
    e[8] += (-e[0] * lx) / F + (2 * jx) / width;
    e[9] += (-e[5] * ly) / F + (2 * jy) / height;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    return p;
  }

  /**
   * Comfort check (references/camera.md): measure per-frame camera displacement to detect jerks/spikes.
   */
  function checkComfort(shootAt, total, fps = 30) {
    const prev = V();
    const speeds = [];
    const frames = Math.max(2, Math.round(total * fps));
    for (let f = 0; f < frames; f++) {
      shootAt(f / fps, 0, 1);
      if (f > 0) speeds.push(camera.position.distanceTo(prev));
      prev.copy(camera.position);
    }
    const sorted = [...speeds].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] || 1e-6;
    const max = sorted[sorted.length - 1] || 0;
    const spikes = [];
    for (let i = 1; i < speeds.length; i++) {
      const delta = Math.abs(speeds[i] - speeds[i - 1]);
      if (delta > Math.max(0.015, median * 2.5)) {
        spikes.push({ frame: i, time: +(i / fps).toFixed(3), delta: +delta.toFixed(4) });
      }
    }
    return { frames, maxStep: +max.toFixed(4), medianStep: +median.toFixed(4), spikes, ok: spikes.length === 0 };
  }

  /**
   * Measure normalized [0..1] camera + tracked object displacement over the shutter window
   * for adaptive sub-frame sampling (--adaptive).
   */
  const _p0 = V(), _p1 = V();
  function measureMotion(t, shutter, shootAt, tracked = [], poseAt = null, fullMotionMeters = 0.008) {
    const t0 = Math.max(0, t - shutter * 0.5);
    const t1 = t + shutter * 0.5;
    shootAt(t0, 0, 1);
    _p0.copy(camera.position);
    const obj0 = tracked.map((o) => { poseAt?.(t0); return o.position.clone(); });

    shootAt(t1, 0, 1);
    _p1.copy(camera.position);
    let maxD = _p0.distanceTo(_p1);
    if (tracked.length && poseAt) {
      poseAt(t1);
      for (let i = 0; i < tracked.length; i++) {
        maxD = Math.max(maxD, obj0[i].distanceTo(tracked[i].position));
      }
    }
    return Math.min(1, maxD / fullMotionMeters);
  }

  return { camera, shoot, checkComfort, measureMotion };
}

/**
 * Remap output timeline time to source scene time when cuts/trims remove segments.
 * Example edits: [{ cutStart: 1.5, cutEnd: 2.2 }] skips 0.7s cleanly without shifting downstream cues.
 */
export function sourceTimeAt(outputTime, cuts = []) {
  let t = outputTime;
  for (const c of cuts) {
    if (t >= c.cutStart) t += c.cutEnd - c.cutStart;
  }
  return t;
}
