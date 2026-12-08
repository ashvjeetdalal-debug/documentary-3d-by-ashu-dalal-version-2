// Core deterministic math, easing, timing, and resolution helpers.
// Rule 1: Every frame must be a pure function of t (seconds) — no Date.now(), no Math.random(), no cross-frame state.
import * as THREE from 'three';

const _q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const _int = (k, d) => {
  const v = parseInt(_q.get(k) || '', 10);
  return Number.isFinite(v) && v > 0 ? v : d;
};

export const W = _int('w', 1920);
export const H = _int('h', 1080);
export const FPS = _int('fps', 30);

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const hex = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const invLerp = (a, b, v) => (b === a ? 0 : clamp((v - a) / (b - a)));
export const seg = (t, a, b) => (b === a ? (t >= a ? 1 : 0) : clamp((t - a) / (b - a)));
export const smooth = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
export const smoother = (k) => { const c = clamp(k); return c * c * c * (c * (c * 6 - 15) + 10); };
export const easeOut = (k) => 1 - Math.pow(1 - clamp(k), 3);
export const easeIn = (k) => Math.pow(clamp(k), 3);
export const easeInOut = (k) => {
  const c = clamp(k);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};

// Overshoot then settle (squash, pops, landings): k 0..1
export const backOut = (k, s = 1.70158) => {
  const c = clamp(k);
  return 1 + (s + 1) * Math.pow(c - 1, 3) + s * Math.pow(c - 1, 2);
};

// Damped spring for a hit at time a: 0 before, wobbles, settles at 0
export const spring = (t, a, freq = 7, decay = 6) =>
  t < a ? 0 : Math.sin((t - a) * freq * Math.PI * 2) * Math.exp(-(t - a) * decay);

// Low-discrepancy Halton sequence for sub-frame sampling (motion blur, DOF, soft light, AA)
export const halton = (i, b) => {
  let f = 1, r = 0;
  while (i > 0) {
    f /= b;
    r += f * (i % b);
    i = Math.floor(i / b);
  }
  return r;
};

// Deterministic seeded hashes: identical input -> identical output across every render
export const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const hash2 = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

// Expose active dimensions for render.mjs auto-sync
if (typeof window !== 'undefined') {
  window.W = W;
  window.H = H;
  window.FPS = FPS;
}
