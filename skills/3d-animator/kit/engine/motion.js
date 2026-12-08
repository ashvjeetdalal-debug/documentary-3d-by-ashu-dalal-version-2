// Motion helpers: volume-preserving squash & stretch, rest-scale cloning protection,
// deterministic GLB AnimationMixer driver, and vertex-accurate bounding box measurement.
import * as THREE from 'three';
import { seg, backOut } from '../lib.js';

/**
 * Save rest scales once so cloning or squashing mid-animation never loses rest proportions.
 */
export function storeRestScale(obj) {
  obj.traverse((c) => {
    if (!c.userData.restScale) c.userData.restScale = c.scale.clone();
  });
  return obj;
}

export function resetRestScale(obj) {
  obj.traverse((c) => {
    if (c.userData.restScale) c.scale.copy(c.userData.restScale);
  });
  return obj;
}

/**
 * Volume-preserving squash and stretch (x * y * z ≈ 1).
 */
export function applySquashStretch(mesh, squashAmount) {
  if (!mesh.userData.restScale) mesh.userData.restScale = mesh.scale.clone();
  const r = mesh.userData.restScale;
  const sy = Math.max(0.25, 1 + squashAmount);
  const sxz = 1 / Math.sqrt(sy);
  mesh.scale.set(r.x * sxz, r.y * sy, r.z * sxz);
}

/**
 * Staggered pop-in helper for groups (2-4 frames stagger per item).
 */
export function popInScale(t, start, dur = 0.25, index = 0, stagger = 0.08) {
  const k = seg(t, start + index * stagger, start + index * stagger + dur);
  return k <= 0 ? 0.0001 : backOut(k);
}

/**
 * Pure-function-of-time AnimationMixer driver for rigged/skeletal .glb assets.
 */
export function driveMixer(mixer, clipDuration, t, { start = 0, loop = true, timeScale = 1 } = {}) {
  if (!mixer || !clipDuration) return;
  const elapsed = Math.max(0, (t - start) * timeScale);
  const mapped = loop ? elapsed % clipDuration : Math.min(elapsed, clipDuration - 1e-4);
  mixer.setTime(0);
  mixer.update(mapped);
}

/**
 * Vertex-accurate world bounding box (avoids shared-vertex buffer inaccuracies in loaded GLBs).
 */
export function getAccurateBounds(root) {
  root.updateWorldMatrix(true, true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      box.expandByPoint(v);
    }
  });
  return box;
}
