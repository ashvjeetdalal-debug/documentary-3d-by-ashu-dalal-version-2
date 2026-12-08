// PRO DEMO (9 s, 3 Shots): Universal Video Editing Showcase using TimelineEngine, Transitions,
// Pre-baked Deterministic Physics, 2D+3D Hybrid Media Plates, 3D BarChart, Kinetic Word Cards,
// Physical Glass/Metal/Ceramic, GTAO, HDRI, and optional GPU Path Tracer.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { W, H, FPS, V, seg, smooth, easeInOut, backOut } from './lib.js';
import { createPipeline } from './engine/core.js';
import { createPathTracerEngine } from './engine/pathtracer.js';
import { createCameraRig } from './engine/camera.js';
import { Materials, buildRoomEnv } from './engine/materials.js';
import { createCinematicLights, createDustField } from './engine/lighting.js';
import { DeterministicPhysics } from './engine/physics.js';
import { createVideoPlate, createImageCard, createBarChart3D, createWordCards3D } from './engine/media.js';
import { createCaptionLayer } from './engine/captions.js';
import { TimelineEngine, createTransitionCompositor } from './engine/timeline.js';
import { setStyle } from './engine/styles.js';
import { mountStudioUI } from './engine/ui.js';

export const total = 9;
const SHUTTER = 0.5 / 30;
const q = new URLSearchParams(location.search);
const ENGINE_MODE = q.get('engine') || 'raster';
const INITIAL_STYLE = q.get('style') || null;

// Load timeline.example.json cleanly if served over HTTP, fallback inline if missing
let tlConfig = {
  total: 9,
  shots: [
    { id: 'intro_kinetic', start: 0, end: 3.0, style: 'lit', transitionIn: 'cut', transitionDur: 0 },
    { id: 'hybrid_analytics', start: 3.0, end: 6.0, style: 'lit', transitionIn: 'whip', transitionDur: 0.35 },
    { id: 'studio_product', start: 6.0, end: 9.0, style: 'lit', transitionIn: 'iris', transitionDur: 0.4 },
  ],
};
try {
  const res = await fetch('./timeline.example.json');
  if (res.ok) tlConfig = await res.json();
} catch {}

// Deterministic sample beat grid (120 BPM = 0.5s beats) when no external beats.json is provided
const sampleBeats = {
  fps: 30,
  bpm: 120,
  beats: Array.from({ length: 18 }, (_, i) => i * 0.5),
  energy: Array.from({ length: 270 }, (_, f) => 0.3 + 0.55 * Math.abs(Math.sin((f / 30) * Math.PI * 2))),
};
const timeline = TimelineEngine.fromJSON(tlConfig, sampleBeats);

const pipeline = await createPipeline({
  width: W,
  height: H,
  enableGTAO: q.get('ao') !== '0',
  gtaoIntensity: 0.55,
  enableGodRays: q.get('godrays') !== '0',
  bloomStrength: 0.25,
  bloomRadius: 0.45,
  bloomThreshold: 0.9,
});
const { renderer, bloom, grade } = pipeline;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090b12);
scene.environment = buildRoomEnv(renderer, { warmColor: 0xffd29d, coolColor: 0x6ea8ff });
scene.environmentIntensity = 0.75;

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(14, 14),
  Materials.wood(0x282220, { roughness: 0.7, clearcoat: 0.28 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
floor.userData.kind = 'back';
scene.add(floor);

const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), Materials.plaster(0x1b2030));
backWall.position.set(0, 2.5, -2.2);
backWall.receiveShadow = true;
backWall.userData.kind = 'back';
scene.add(backWall);

const lights = createCinematicLights(scene, {
  sunPos: V(-2.8, 3.0, 2.2),
  sunAt: V(0, 0.25, 0),
  sunIntensity: 4.8,
  skyIntensity: 0.65,
});
const { sun, sky } = lights;
const dust = createDustField(scene, { count: 220 });

// ---------- SHOT 1: Kinetic 3D Word Cards + Pre-baked Physics Spheres ----------
const shot1Group = new THREE.Group();
scene.add(shot1Group);
const wordCards = createWordCards3D({
  words: ['CODE', 'CINEMA', 'ENGINE'],
  accent: '#d0312d',
  accentIndex: 2,
});
wordCards.group.position.set(0, 0.34, -0.2);
shot1Group.add(wordCards.group);

const phys = new DeterministicPhysics({ floorY: 0, restitution: 0.66, friction: 0.85 });
const spheres = [0x4ca3dd, 0xf2b134, 0xd0312d, 0x6cd4a5].map((col, idx) => {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 28, 20),
    Materials.ceramic(col, { roughness: 0.18, clearcoat: 0.9 }),
  );
  m.castShadow = m.receiveShadow = true;
  shot1Group.add(m);
  phys.addBody({
    mesh: m,
    radius: 0.055,
    position: V(-0.36 + idx * 0.24, 0.95 + idx * 0.14, 0.25),
    velocity: V((idx - 1.5) * 0.25, 0, -0.18),
    startAt: 0.15 + idx * 0.18,
  });
  return m;
});
phys.bake(3.5);

// ---------- SHOT 2: 2D + 3D Hybrid Video Plate, Archival Card & 3D Bar Chart ----------
const shot2Group = new THREE.Group();
shot2Group.position.set(4.5, 0, 0);
scene.add(shot2Group);

const videoPlate = createVideoPlate({
  width: 0.74,
  height: 0.416,
  drawFrame: (ctx, t, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0c1628');
    g.addColorStop(1, '#1d102b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#36efff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 0; x < w; x += 12) {
      const y = h * 0.55 + Math.sin(x * 0.025 + t * 5.0) * 65 * Math.cos(t * 2.0 + x * 0.005);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(`HYBRID 2D+3D PLATE  t=${t.toFixed(2)}s`, 42, 68);
  },
});
videoPlate.group.position.set(-0.22, 0.31, -0.05);
videoPlate.group.rotation.y = 0.18;
shot2Group.add(videoPlate.group);

const imgCard = createImageCard({
  width: 0.42,
  height: 0.26,
  drawFn: (ctx, t, w, h) => {
    ctx.fillStyle = '#171923';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d0312d';
    ctx.fillRect(28, 28, 12, h - 56);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText('MULTI-SHOT NLE', 62, 110);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '26px monospace';
    ctx.fillText('Deterministic Beat Sync', 62, 165);
  },
});
imgCard.group.position.set(-0.46, 0.14, 0.24);
imgCard.group.rotation.y = 0.35;
shot2Group.add(imgCard.group);

const chart = createBarChart3D();
chart.group.position.set(0.32, 0, 0.15);
chart.group.rotation.y = -0.22;
shot2Group.add(chart.group);

// ---------- SHOT 3: Photorealistic Studio Hero Product Shot (Glass + Brushed Metal + Ceramic) ----------
const shot3Group = new THREE.Group();
shot3Group.position.set(9.0, 0, 0);
scene.add(shot3Group);

const plinth = new THREE.Mesh(
  new THREE.CylinderGeometry(0.34, 0.38, 0.06, 48),
  Materials.brushedMetal(0x2b2e3b, { metalness: 0.85, roughness: 0.28 }),
);
plinth.position.y = 0.03;
plinth.castShadow = plinth.receiveShadow = true;
shot3Group.add(plinth);

const heroGlass = new THREE.Mesh(
  new RoundedBoxGeometry(0.22, 0.26, 0.22, 5, 0.028),
  Materials.clearGlass(0xdcf3ff, { transmission: 0.94, roughness: 0.04, thickness: 0.14 }),
);
heroGlass.position.set(0, 0.19, 0);
heroGlass.castShadow = true;
heroGlass.userData.noOutline = true;
shot3Group.add(heroGlass);

const innerCore = new THREE.Mesh(
  new THREE.TorusKnotGeometry(0.055, 0.018, 96, 18),
  Materials.ceramic(0xd0312d, { roughness: 0.15, clearcoat: 0.95 }),
);
innerCore.position.set(0, 0.19, 0);
innerCore.castShadow = true;
shot3Group.add(innerCore);

// ---------- Camera Rails per Shot ----------
const camRig = createCameraRig({ fov: 40, aspect: W / H, near: 0.02, far: 50 });
const { camera } = camRig;

const RAILS = [
  {
    rail: new THREE.CubicBezierCurve3(V(0.55, 0.62, 1.45), V(0.3, 0.5, 1.25), V(0.1, 0.42, 1.05), V(-0.05, 0.36, 0.92)),
    lookA: V(0, 0.24, 0), lookB: V(0, 0.28, -0.1), focus: V(0, 0.32, -0.15),
  },
  {
    rail: new THREE.CubicBezierCurve3(V(4.15, 0.56, 1.42), V(4.35, 0.46, 1.25), V(4.55, 0.42, 1.12), V(4.65, 0.34, 0.98)),
    lookA: V(4.42, 0.25, 0.02), lookB: V(4.58, 0.26, 0.04), focus: V(4.5, 0.25, 0.05),
  },
  {
    rail: new THREE.CubicBezierCurve3(V(9.65, 0.44, 1.05), V(9.45, 0.38, 0.9), V(9.2, 0.33, 0.78), V(9.05, 0.28, 0.68)),
    lookA: V(9.0, 0.2, 0), lookB: V(9.0, 0.19, 0), focus: V(9.0, 0.19, 0),
  },
];

// ---------- Captions ----------
const CAPTIONS = [
  ['Pre-baked', 0.3, 0.85, false],
  ['physics', 0.85, 1.4, true],
  ['in', 1.4, 1.65, false],
  ['code.', 1.65, 2.6, true],
  ['Hybrid', 3.2, 3.7, false],
  ['2D', 3.7, 4.1, true],
  ['+', 4.1, 4.3, false],
  ['3D', 4.3, 4.7, true],
  ['timeline.', 4.7, 5.7, false],
  ['Physical', 6.2, 6.8, false],
  ['glass', 6.8, 7.4, true],
  ['&', 7.4, 7.6, false],
  ['HDRI.', 7.6, 8.7, true],
];
const captionLayer = createCaptionLayer({ width: W, height: H });
pipeline.setCaptionTexture(captionLayer.texture);
pipeline.setSafeZoneTexture(captionLayer.safeTexture, false);

let activeStyle = INITIAL_STYLE || 'lit';
setStyle(activeStyle, { scene, key: sun, fill: sky, bloom, renderer, grade: grade.material.uniforms });

function pose(t) {
  const st = timeline.resolve(t);
  const pulse = timeline.beatPulse(t, 10);

  // Beat-synced subtle floor/bloom energy
  if (!INITIAL_STYLE) {
    bloom.strength = 0.22 + 0.14 * pulse;
  }

  // Shot 1 updates
  wordCards.pose(t, 0.2, 0.16);
  phys.applyAt(Math.min(t, 3.4));
  spheres.forEach((s, i) => {
    const sc = 1 + 0.08 * pulse * ((i % 2) ? 1 : 0.4);
    s.scale.setScalar(sc);
  });

  // Shot 2 updates
  videoPlate.update(t);
  imgCard.update(t);
  chart.pose(t, 3.1, 1.1);

  // Shot 3 updates
  const p3 = seg(t, 6.0, 9.0);
  heroGlass.rotation.y = p3 * 1.15;
  innerCore.rotation.set(t * 0.8, t * 1.3, 0);
  dust.pose(t);

  // Dynamic per-shot style switching when user hasn't forced --style
  if (!INITIAL_STYLE && st.shot.style && st.shot.style !== activeStyle) {
    activeStyle = setStyle(st.shot.style, { scene, key: sun, fill: sky, bloom, renderer, grade: grade.material.uniforms });
  }
}

function shoot(t, k = 0, n = 1) {
  const st = timeline.resolve(t);
  const idx = Math.min(RAILS.length - 1, st.index);
  const cfg = RAILS[idx];
  camRig.shoot({
    t,
    k,
    n,
    rail: cfg.rail,
    lookA: cfg.lookA,
    lookB: cfg.lookB,
    start: st.shot.start,
    end: st.shot.end,
    ease: easeInOut,
    focusPoint: cfg.focus,
    aperture: 0.005,
    width: W,
    height: H,
  });
}

function jitterLights(k, n) {
  const st = timeline.resolve(0);
  lights.jitter(k, n);
  // Keep sun moving near active shot origin
  const xOff = st.index * 4.5;
  sun.target.position.x = xOff;
}

const pathTracer = ENGINE_MODE === 'pathtracer'
  ? createPathTracerEngine({ renderer, scene, camera, grade, bounces: 4, transmissiveBounces: 6, denoise: true })
  : null;

const transitionComp = createTransitionCompositor(W, H);
const prevShotRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: true });

function renderShotDirect(t, shotIdx, n) {
  const shot = timeline.shots[shotIdx];
  const cfg = RAILS[Math.min(RAILS.length - 1, shotIdx)];
  sun.target.position.set(shotIdx * 4.5, 0.25, 0);
  sun.position.x = shotIdx * 4.5 - 2.8;
  pose(t);
  camRig.shoot({
    t, k: 0, n: 1, rail: cfg.rail, lookA: cfg.lookA, lookB: cfg.lookB,
    start: shot.start, end: shot.end, ease: easeInOut, focusPoint: cfg.focus,
    aperture: 0.005, width: W, height: H,
  });
  lights.jitter(0, 1);
  renderer.setRenderTarget(prevShotRT);
  renderer.setClearColor(scene.background, 1);
  renderer.clear();
  renderer.render(scene, camera);
}

export async function init() {
  if (pathTracer) await pathTracer.prepare(scene, camera);
}

export async function renderAt(t, n = 1) {
  const st = timeline.resolve(t);
  sun.target.position.set(st.index * 4.5, 0.25, 0);
  sun.position.x = st.index * 4.5 - 2.8;

  captionLayer.draw(t, CAPTIONS, { showPill: true });
  const exp = 0.95 * smooth(seg(t, 0, 0.25)) * (1 - smooth(seg(t, total - 0.25, total)));

  if (pathTracer) {
    await pathTracer.renderFrame({
      t,
      samples: n,
      scene,
      camera,
      pose,
      shoot,
      jitterLights: (k, nn) => lights.jitter(k, nn),
      exposure: exp,
      denoisedTarget: pipeline.auxTarget,
    });
    return;
  }

  if (st.inTransition && st.index > 0) {
    // Render outgoing shot at its tail into prevShotRT, incoming shot into auxTarget, then blend via TransitionCompositor
    const prevIdx = st.index - 1;
    const prevT = timeline.shots[prevIdx].end - 0.001;
    renderShotDirect(prevT, prevIdx, 1);

    sun.target.position.set(st.index * 4.5, 0.25, 0);
    sun.position.x = st.index * 4.5 - 2.8;
    pose(t);
    shoot(t, 0, 1);
    lights.jitter(0, 1);
    renderer.setRenderTarget(pipeline.auxTarget);
    renderer.setClearColor(scene.background, 1);
    renderer.clear();
    renderer.render(scene, camera);

    transitionComp.render(
      renderer,
      pipeline.accum,
      prevShotRT.texture,
      pipeline.auxTarget.texture,
      st.transitionType,
      st.transitionProgress,
    );
    grade.material.uniforms.tex.value = pipeline.accum.texture;
    grade.material.uniforms.seed.value = Math.round(t * 1000) * 0.001;
    grade.material.uniforms.exposure.value = exp;
    renderer.setRenderTarget(null);
    grade.render(renderer);
    return;
  }

  pipeline.renderAccumulated({
    t,
    n,
    shutter: SHUTTER,
    scene,
    camera,
    pose,
    shoot,
    jitterLights: (k, nn) => lights.jitter(k, nn),
    sunWorldPos: sun.position,
    godRayStrength: 0.16,
    exposure: exp,
    isGraphic: Boolean(grade.material.uniforms.graphic?.value),
  });
}

export function mountHUD() {
  mountStudioUI({
    total,
    fps: FPS,
    initialStyle: activeStyle,
    shots: timeline.shots,
    onRender: renderAt,
    onStyleChange: (st) => {
      activeStyle = setStyle(st, { scene, key: sun, fill: sky, bloom, renderer, grade: grade.material.uniforms });
    },
    onToggleSafeZone: (on) => pipeline.setSafeZoneTexture(captionLayer.safeTexture, on),
  });
}

window.renderAt = renderAt;
window.total = total;
window.__readRGBA = pipeline.readRGBA;
