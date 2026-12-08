// Procedural PBR textures, MeshPhysicalMaterial presets, and procedural Studio/Room HDRI generator.
// Gives crisp specular highlights, realistic roughness variation, clearcoat, glass transmission, and SSS
// with zero external image dependencies.
import * as THREE from 'three';
import { hash2 } from '../lib.js';

function fbm(x, y, octaves = 4) {
  let v = 0, amp = 0.5, freq = 1;
  for (let o = 0; o < octaves; o++) {
    const xi = Math.floor(x * freq), yi = Math.floor(y * freq);
    const xf = x * freq - xi, yf = y * freq - yi;
    const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi), b = hash2(xi + 1, yi);
    const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    v += amp * ((a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + d * u) * w);
    amp *= 0.5;
    freq *= 2.02;
  }
  return v;
}

function makeCanvasPair(size = 512) {
  const cMap = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const cRough = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const cBump = Object.assign(document.createElement('canvas'), { width: size, height: size });
  return {
    size,
    cMap, ctxMap: cMap.getContext('2d'),
    cRough, ctxRough: cRough.getContext('2d'),
    cBump, ctxBump: cBump.getContext('2d'),
  };
}

function finalizeMaps({ cMap, cRough, cBump, repeatX = 1, repeatY = 1 }) {
  const mk = (canvas, isColor) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.anisotropy = 8;
    return t;
  };
  return {
    map: mk(cMap, true),
    roughnessMap: mk(cRough, false),
    bumpMap: mk(cBump, false),
  };
}

export function makeWoodMaps(baseHex = 0x7a4a2a, { size = 256, repeatX = 2, repeatY = 1 } = {}) {
  const p = makeCanvasPair(size);
  const col = new THREE.Color(baseHex);
  const r0 = Math.round(col.r * 255), g0 = Math.round(col.g * 255), b0 = Math.round(col.b * 255);
  const dM = p.ctxMap.createImageData(size, size);
  const dR = p.ctxRough.createImageData(size, size);
  const dB = p.ctxBump.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n = fbm(u * 4, v * 28, 4);
      const ring = Math.sin((v * 24 + n * 5.2) * Math.PI * 2) * 0.5 + 0.5;
      const streak = fbm(u * 32, v * 4, 2);
      const shade = 0.8 + 0.25 * ring + 0.1 * (streak - 0.5);
      const i = (y * size + x) * 4;
      dM.data[i] = Math.min(255, Math.max(0, r0 * shade));
      dM.data[i + 1] = Math.min(255, Math.max(0, g0 * shade));
      dM.data[i + 2] = Math.min(255, Math.max(0, b0 * shade));
      dM.data[i + 3] = 255;

      const rough = Math.round(255 * (0.42 + 0.28 * (1 - ring) + 0.08 * streak));
      dR.data[i] = dR.data[i + 1] = dR.data[i + 2] = rough; dR.data[i + 3] = 255;

      const bump = Math.round(255 * (0.35 + 0.45 * ring + 0.2 * streak));
      dB.data[i] = dB.data[i + 1] = dB.data[i + 2] = bump; dB.data[i + 3] = 255;
    }
  }
  p.ctxMap.putImageData(dM, 0, 0);
  p.ctxRough.putImageData(dR, 0, 0);
  p.ctxBump.putImageData(dB, 0, 0);
  return finalizeMaps({ ...p, repeatX, repeatY });
}

export function makeBrushedMetalMaps(baseHex = 0x22232a, { size = 256 } = {}) {
  const p = makeCanvasPair(size);
  const col = new THREE.Color(baseHex);
  const r0 = Math.round(col.r * 255), g0 = Math.round(col.g * 255), b0 = Math.round(col.b * 255);
  const dM = p.ctxMap.createImageData(size, size);
  const dR = p.ctxRough.createImageData(size, size);
  const dB = p.ctxBump.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const rowStreak = hash2(y * 1.7, 9.1);
    for (let x = 0; x < size; x++) {
      const fine = fbm(x / size * 6, y / size * 96, 2);
      const v = 0.88 + 0.14 * rowStreak + 0.08 * fine;
      const i = (y * size + x) * 4;
      dM.data[i] = Math.min(255, r0 * v);
      dM.data[i + 1] = Math.min(255, g0 * v);
      dM.data[i + 2] = Math.min(255, b0 * v);
      dM.data[i + 3] = 255;
      const rVal = Math.round(255 * (0.25 + 0.22 * fine + 0.1 * rowStreak));
      dR.data[i] = dR.data[i + 1] = dR.data[i + 2] = rVal; dR.data[i + 3] = 255;
      const bVal = Math.round(255 * (0.4 + 0.6 * fine));
      dB.data[i] = dB.data[i + 1] = dB.data[i + 2] = bVal; dB.data[i + 3] = 255;
    }
  }
  p.ctxMap.putImageData(dM, 0, 0);
  p.ctxRough.putImageData(dR, 0, 0);
  p.ctxBump.putImageData(dB, 0, 0);
  return finalizeMaps(p);
}

export function makeStippleMaps(baseHex = 0xd8ccb2, { size = 256, scale = 42, contrast = 0.06, roughBase = 0.62 } = {}) {
  const p = makeCanvasPair(size);
  const col = new THREE.Color(baseHex);
  const r0 = Math.round(col.r * 255), g0 = Math.round(col.g * 255), b0 = Math.round(col.b * 255);
  const dM = p.ctxMap.createImageData(size, size);
  const dR = p.ctxRough.createImageData(size, size);
  const dB = p.ctxBump.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm((x / size) * scale, (y / size) * scale, 3);
      const v = 1 - contrast * 0.5 + contrast * n;
      const i = (y * size + x) * 4;
      dM.data[i] = Math.min(255, r0 * v);
      dM.data[i + 1] = Math.min(255, g0 * v);
      dM.data[i + 2] = Math.min(255, b0 * v);
      dM.data[i + 3] = 255;
      const rVal = Math.round(255 * Math.min(1, Math.max(0.05, roughBase + (n - 0.5) * 0.18)));
      dR.data[i] = dR.data[i + 1] = dR.data[i + 2] = rVal; dR.data[i + 3] = 255;
      const bVal = Math.round(255 * n);
      dB.data[i] = dB.data[i + 1] = dB.data[i + 2] = bVal; dB.data[i + 3] = 255;
    }
  }
  p.ctxMap.putImageData(dM, 0, 0);
  p.ctxRough.putImageData(dR, 0, 0);
  p.ctxBump.putImageData(dB, 0, 0);
  return finalizeMaps(p);
}

/**
 * Physical material factory supporting clearcoat, glass transmission, SSS-like sheen, and PBR maps.
 */
export const Materials = {
  wood(color = 0x7a4a2a, { roughness = 0.85, clearcoat = 0.22, bumpScale = 0.0025 } = {}) {
    const maps = makeWoodMaps(color);
    return new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      ...maps,
      roughness,
      metalness: 0,
      clearcoat,
      clearcoatRoughness: 0.42,
      bumpScale,
    });
  },
  plastic90s(color = 0xd8ccb2, { roughness = 0.68 } = {}) {
    const maps = makeStippleMaps(color, { scale: 48, contrast: 0.05, roughBase: roughness });
    return new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      ...maps,
      roughness: 1,
      metalness: 0,
      bumpScale: 0.001,
    });
  },
  plaster(color = 0xcdb8a0, { roughness = 0.92 } = {}) {
    const maps = makeStippleMaps(color, { scale: 26, contrast: 0.09, roughBase: roughness });
    return new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      ...maps,
      roughness: 1,
      metalness: 0,
      bumpScale: 0.0018,
    });
  },
  ceramic(color = 0x2f5d73, { roughness = 0.26, clearcoat = 0.85 } = {}) {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness,
      metalness: 0.02,
      clearcoat,
      clearcoatRoughness: 0.14,
      ior: 1.52,
    });
  },
  brushedMetal(color = 0x22232a, { metalness = 0.88, roughness = 0.42 } = {}) {
    const maps = makeBrushedMetalMaps(color);
    return new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      ...maps,
      metalness,
      roughness: roughness * 1.4,
      bumpScale: 0.0015,
    });
  },
  clearGlass(color = 0xe8f4ff, { roughness = 0.04, transmission = 0.94, thickness = 0.08, ior = 1.52 } = {}) {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness,
      metalness: 0,
      transmission,
      thickness,
      ior,
      transparent: true,
      opacity: 1,
    });
  },
  frostedGlass(color = 0xdfe9f5, { roughness = 0.28, transmission = 0.86, thickness = 0.06, ior = 1.48 } = {}) {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness,
      metalness: 0,
      transmission,
      thickness,
      ior,
      transparent: true,
      opacity: 1,
    });
  },
  leafSSS(color = 0x4d7a36) {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.52,
      metalness: 0,
      sheen: 0.45,
      sheenColor: new THREE.Color(0x9be066),
      sheenRoughness: 0.55,
      clearcoat: 0.18,
      clearcoatRoughness: 0.4,
    });
  },
};

/**
 * Procedural Warm-Room + Sky Window HDRI Environment Map for realistic PBR reflections in `lit` mode.
 */
export function buildRoomEnv(renderer, { warmColor = 0xffc88a, coolColor = 0x7ea2ff, darkColor = 0x1a1412 } = {}) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(
    new THREE.BoxGeometry(14, 10, 14),
    new THREE.MeshBasicMaterial({ color: darkColor, side: THREE.BackSide }),
  ));
  const panel = (w, h, color, intensity, x, y, z) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  // Warm window key reflection on left-front, cool sky fill on top, warm desk bounce below
  panel(4.5, 3.0, warmColor, 3.2, -5.8, 2.2, 2.5);
  panel(8.0, 6.0, coolColor, 0.9, 0, 4.8, 0.5);
  panel(3.5, 2.2, 0xffb36b, 2.0, 4.2, 1.5, 1.0);
  panel(10.0, 10.0, 0x3b2618, 0.45, 0, -4.8, 0);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(s, 0.035).texture;
  pmrem.dispose();
  return tex;
}
