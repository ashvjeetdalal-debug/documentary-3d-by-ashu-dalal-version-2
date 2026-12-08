// 2D + 3D Hybrid Compositing & Kinetic Typography Engine:
//  - ImageCard: framed archival/product card with real bevel & shadow
//  - VideoPlate: deterministic video/animated media texture (frame sequence or procedural 2D canvas)
//  - LowerThird3D: crisp floating overlay plaque
//  - BarChart3D: animated 3D data visualization bars
//  - Text3D / WordCards3D: Troika SDF sharp 3D text + offline extruded 3D word blocks
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Text } from 'troika-three-text';
import { clamp, seg, backOut, easeOut } from '../lib.js';

/**
 * Framed 3D Image/Archival Card with depth, border, and crisp sRGB surface.
 */
export function createImageCard({
  texture = null,
  drawFn = null,
  canvasW = 1024,
  canvasH = 640,
  width = 0.64,
  height = 0.40,
  depth = 0.014,
  frameColor = 0xf4efe6,
} = {}) {
  const group = new THREE.Group();
  const frameGeo = new RoundedBoxGeometry(width + 0.03, height + 0.03, depth, 3, 0.005);
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.72 });
  const frame = new THREE.Mesh(frameGeo, frameMat);
  frame.castShadow = frame.receiveShadow = true;
  group.add(frame);

  let canvas = null, ctx = null, tex = texture;
  if (!tex) {
    canvas = Object.assign(document.createElement('canvas'), { width: canvasW, height: canvasH });
    ctx = canvas.getContext('2d');
    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
  }

  const faceMat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.08, 1.08, 1.08) });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), faceMat);
  face.position.z = depth * 0.5 + 0.001;
  group.add(face);

  function update(t) {
    if (drawFn && ctx) {
      drawFn(ctx, t, canvasW, canvasH);
      tex.needsUpdate = true;
    }
  }

  return { group, frame, face, texture: tex, update };
}

/**
 * Deterministic Video Plate: driven strictly by time t (zero browser playback drift).
 * Supports either an array of preloaded image frames/urls or a deterministic drawFrame(ctx, t, w, h) callback.
 */
export function createVideoPlate({
  width = 0.72,
  height = 0.405,
  canvasW = 960,
  canvasH = 540,
  fps = 30,
  frameImages = null,
  drawFrame = null,
  glow = 1.15,
} = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width: canvasW, height: canvasH });
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const group = new THREE.Group();
  const bezel = new THREE.Mesh(
    new RoundedBoxGeometry(width + 0.024, height + 0.024, 0.018, 3, 0.004),
    new THREE.MeshStandardMaterial({ color: 0x16181f, roughness: 0.38, metalness: 0.4 }),
  );
  bezel.castShadow = bezel.receiveShadow = true;
  group.add(bezel);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(glow, glow, glow) }),
  );
  screen.position.z = 0.01;
  group.add(screen);

  function update(t) {
    if (frameImages && frameImages.length) {
      const idx = Math.floor(Math.max(0, t) * fps) % frameImages.length;
      ctx.drawImage(frameImages[idx], 0, 0, canvasW, canvasH);
    } else if (drawFrame) {
      drawFrame(ctx, t, canvasW, canvasH);
    }
    tex.needsUpdate = true;
  }

  return { group, screen, bezel, texture: tex, update };
}

/**
 * Animated 3D Bar Chart driven deterministically by t.
 */
export function createBarChart3D({
  items = [
    { label: 'Q1', value: 0.42, color: 0x4ca3dd },
    { label: 'Q2', value: 0.68, color: 0x5cc99d },
    { label: 'Q3', value: 0.85, color: 0xffb347 },
    { label: 'Q4', value: 1.0, color: 0xd0312d },
  ],
  maxHeight = 0.36,
  barWidth = 0.065,
  gap = 0.03,
} = {}) {
  const group = new THREE.Group();
  const baseW = items.length * (barWidth + gap) + 0.06;
  const plinth = new THREE.Mesh(
    new RoundedBoxGeometry(baseW, 0.022, 0.14, 2, 0.004),
    new THREE.MeshStandardMaterial({ color: 0x22252e, roughness: 0.5, metalness: 0.2 }),
  );
  plinth.position.y = 0.011;
  plinth.castShadow = plinth.receiveShadow = true;
  group.add(plinth);

  const bars = items.map((item, i) => {
    const h = Math.max(0.02, item.value * maxHeight);
    const geo = new RoundedBoxGeometry(barWidth, h, barWidth, 3, 0.005);
    geo.translate(0, h * 0.5, 0);
    const mat = new THREE.MeshPhysicalMaterial({
      color: item.color,
      roughness: 0.32,
      clearcoat: 0.6,
      clearcoatRoughness: 0.18,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((i - (items.length - 1) * 0.5) * (barWidth + gap), 0.022, 0);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { mesh, targetH: h, index: i };
  });

  function pose(t, start = 0, duration = 0.9) {
    for (const b of bars) {
      const k = seg(t, start + b.index * 0.12, start + b.index * 0.12 + duration * 0.65);
      const sy = Math.max(0.001, backOut(clamp(k)));
      b.mesh.scale.set(1, sy, 1);
    }
  }

  return { group, bars, pose };
}

/**
 * Offline-safe 3D Kinetic Word Plaque (works without external network fonts) + Troika SDF 3D Text helper.
 */
export function createWordCards3D({
  words = ['CODE', 'CINEMA', 'ENGINE'],
  bg = '#151821',
  fg = '#ffffff',
  accent = '#d0312d',
  accentIndex = 2,
  cardHeight = 0.11,
  spacing = 0.028,
} = {}) {
  const group = new THREE.Group();
  const cards = words.map((word, idx) => {
    const cw = 512, ch = 140;
    const c = Object.assign(document.createElement('canvas'), { width: cw, height: ch });
    const ctx = c.getContext('2d');
    ctx.fillStyle = idx === accentIndex ? accent : bg;
    ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, cw - 8, ch - 8);
    ctx.font = '900 68px -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = fg;
    ctx.fillText(word, cw / 2, ch / 2 + 2);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;

    const w = cardHeight * (cw / ch);
    const body = new THREE.Mesh(
      new RoundedBoxGeometry(w, cardHeight, 0.024, 2, 0.004),
      [
        new THREE.MeshStandardMaterial({ color: idx === accentIndex ? accent : 0x1c202b, roughness: 0.45 }),
        new THREE.MeshStandardMaterial({ color: idx === accentIndex ? accent : 0x1c202b, roughness: 0.45 }),
        new THREE.MeshStandardMaterial({ color: idx === accentIndex ? accent : 0x1c202b, roughness: 0.45 }),
        new THREE.MeshStandardMaterial({ color: idx === accentIndex ? accent : 0x1c202b, roughness: 0.45 }),
        new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.25, 1.25, 1.25) }),
        new THREE.MeshStandardMaterial({ color: 0x101218, roughness: 0.6 }),
      ],
    );
    body.castShadow = body.receiveShadow = true;
    group.add(body);
    return { body, index: idx, w };
  });

  // Arrange horizontally centered
  const totalW = cards.reduce((acc, c) => acc + c.w, 0) + (cards.length - 1) * spacing;
  let cursorX = -totalW / 2;
  for (const c of cards) {
    c.baseX = cursorX + c.w * 0.5;
    c.body.position.set(c.baseX, 0, 0);
    cursorX += c.w + spacing;
  }

  function pose(t, start = 0.2, stagger = 0.14) {
    for (const c of cards) {
      const k = seg(t, start + c.index * stagger, start + c.index * stagger + 0.35);
      const s = k <= 0 ? 0.0001 : backOut(k);
      c.body.scale.setScalar(s);
      c.body.position.y = (1 - easeOut(k)) * -0.05;
    }
  }

  return { group, cards, pose };
}

/**
 * Troika SDF sharp 3D text wrapper with safe sync() + timeout so offline renders never hang.
 */
export async function createText3D({
  text = '3D ANIMATOR',
  fontSize = 0.08,
  color = 0xffffff,
  font = undefined,
  anchorX = 'center',
  anchorY = 'middle',
  timeoutMs = 3500,
} = {}) {
  const mesh = new Text();
  mesh.text = text;
  mesh.fontSize = fontSize;
  mesh.color = color;
  if (font) mesh.font = font;
  mesh.anchorX = anchorX;
  mesh.anchorY = anchorY;
  mesh.castShadow = true;

  await Promise.race([
    new Promise((resolve) => mesh.sync(resolve)),
    new Promise((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
  return mesh;
}
