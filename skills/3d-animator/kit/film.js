// STARTER FILM PRO (6 s): retro computer on a warm desk with PBR textures, Studio HDRI,
// Window Stencil Portal, GTAO, Volumetric God Rays, Block Cursor, Smart Captions, 15 styles,
// and offline GPU Path Tracer support (--engine=pathtracer).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { W, H, FPS, V, clamp, lerp, seg, smooth, easeOut, easeInOut, spring, hash } from './lib.js';
import { createPipeline } from './engine/core.js';
import { createPathTracerEngine } from './engine/pathtracer.js';
import { createCameraRig } from './engine/camera.js';
import { Materials, buildRoomEnv } from './engine/materials.js';
import { createCinematicLights, createBlinds, createDustField, createWindowPortal, flickerEnvelope } from './engine/lighting.js';
import { createCaptionLayer } from './engine/captions.js';
import { setStyle } from './engine/styles.js';
import { mountStudioUI } from './engine/ui.js';

export const total = 6;
const SHUTTER = 0.5 / 30;
const q = new URLSearchParams(location.search);
const ENGINE_MODE = q.get('engine') || 'raster';
const BACKEND = q.get('backend') || 'webgl2';
const ADAPTIVE = q.has('adaptive');
const MIN_N = parseInt(q.get('minN') || '12', 10);
const INITIAL_STYLE = q.get('style') || 'lit';

// ---------- Pipeline ----------
const pipeline = await createPipeline({
  width: W,
  height: H,
  backend: BACKEND,
  enableGTAO: q.get('ao') !== '0',
  gtaoIntensity: 0.52,
  enableGodRays: q.get('godrays') !== '0',
  bloomStrength: 0.22,
  bloomRadius: 0.42,
  bloomThreshold: 0.9,
});
const { renderer, bloom, grade } = pipeline;

// ---------- Scene & PBR Set ----------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05040a);
scene.fog = new THREE.FogExp2(0x100c0a, 0.045);
scene.environment = pipeline.activeBackend === 'webgpu' ? null : buildRoomEnv(renderer);
scene.environmentIntensity = 0.65;

function add(geo, material, x, y, z, parent = scene) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const rbox = (w, h, d, r = 0.004) => new RoundedBoxGeometry(w, h, d, 3, r);

// Room surfaces with procedural PBR maps
const wall = add(new THREE.PlaneGeometry(8, 4), Materials.plaster(0xcdb8a0), 0, 1.0, -0.9);
wall.userData.kind = 'back';
const desk = add(rbox(2.6, 0.05, 1.1, 0.006), Materials.wood(0x7a4a2a), 0, -0.025, 0);
desk.userData.kind = 'back';
const floor = add(new THREE.PlaneGeometry(8, 6), new THREE.MeshStandardMaterial({ color: 0x2a201a, roughness: 0.9 }), 0, -0.75, 0);
floor.rotation.x = -Math.PI / 2;
floor.userData.kind = 'back';

// Window Stencil Portal on the left wall (demonstrates stencilBuffer + outdoor skyline)
const windowPortal = createWindowPortal({
  width: 0.56,
  height: 0.68,
  position: V(-0.98, 0.62, -0.885),
});
scene.add(windowPortal.frameGroup);

// Retro computer with beveled 90s plastic + live CRT canvas screen
const beige = Materials.plastic90s(0xd8ccb2, { roughness: 0.62 });
const pc = new THREE.Group();
pc.name = 'computer';
pc.position.set(-0.08, 0, -0.05);
scene.add(pc);
add(rbox(0.46, 0.07, 0.42, 0.006), beige, 0, 0.035, 0, pc);
add(rbox(0.44, 0.36, 0.40, 0.01), beige, 0, 0.25, -0.01, pc);
add(rbox(0.36, 0.27, 0.02, 0.004), new THREE.MeshStandardMaterial({ color: 0x16130f, roughness: 0.4 }), 0, 0.26, 0.19, pc);

const screenCanvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
const sctx = screenCanvas.getContext('2d');
const screenTex = new THREE.CanvasTexture(screenCanvas);
screenTex.colorSpace = THREE.SRGBColorSpace;
screenTex.anisotropy = 8;
const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, color: new THREE.Color(1.7, 1.7, 1.7) });
const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.24), screenMat);
screen.position.set(0, 0.26, 0.2015);
pc.add(screen);
add(rbox(0.08, 0.012, 0.006, 0.002), new THREE.MeshStandardMaterial({ color: 0x8a1f1a, roughness: 0.5 }), 0.12, 0.09, 0.208, pc);
const SCREEN_CENTER = V(-0.08, 0.26, 0.15);

// Keyboard (InstancedMesh keys — animated press on typing!)
add(rbox(0.42, 0.022, 0.15, 0.004), beige, -0.08, 0.011, 0.34);
const keys = new THREE.InstancedMesh(rbox(0.026, 0.014, 0.026, 0.003), new THREE.MeshStandardMaterial({ color: 0xe9e1cf, roughness: 0.5 }), 48);
keys.castShadow = keys.receiveShadow = true;
scene.add(keys);

const keyMatrix = new THREE.Matrix4();
function poseKeys(t) {
  const typingActive = t >= 1.9 && t <= 3.05;
  const activeIdx = typingActive ? Math.floor((t - 1.9) * 18) % 48 : -1;
  for (let i = 0; i < 48; i++) {
    const c = i % 12, r = Math.floor(i / 12);
    const press = i === activeIdx ? -0.004 * Math.sin(((t - 1.9) * 18 % 1) * Math.PI) : 0;
    keyMatrix.makeTranslation(-0.08 - 0.165 + c * 0.03, 0.028 + press, 0.29 + r * 0.032);
    keys.setMatrixAt(i, keyMatrix);
  }
  keys.instanceMatrix.needsUpdate = true;
}
poseKeys(0);

// Ceramic Mug with clearcoat glaze + Glass paperweight prism (physical materials!)
const mug = new THREE.Group();
mug.name = 'mug';
mug.position.set(0.38, 0, 0.16);
scene.add(mug);
const mugMat = Materials.ceramic(0x2f5d73);
const mugBody = add(new THREE.CylinderGeometry(0.042, 0.038, 0.095, 40), mugMat, 0, 0.0475, 0, mug);
mugBody.userData.heat = 0.85;
add(new THREE.TorusGeometry(0.025, 0.007, 12, 24, Math.PI), mugMat, 0.045, 0.05, 0, mug).rotation.z = -Math.PI / 2;

const glassCube = add(rbox(0.065, 0.065, 0.065, 0.008), Materials.clearGlass(0xdcf0ff), 0.24, 0.0325, 0.27);
glassCube.rotation.y = 0.45;
glassCube.userData.noOutline = true;

// Plant with SSS sheen leaves
const plant = new THREE.Group();
plant.name = 'plant';
plant.position.set(-0.62, 0, -0.32);
scene.add(plant);
add(new THREE.CylinderGeometry(0.07, 0.055, 0.11, 32), new THREE.MeshStandardMaterial({ color: 0xb5643a, roughness: 0.8 }), 0, 0.055, 0, plant);
const leafMat = Materials.leafSSS(0x4d7a36);
const leaves = [];
for (let i = 0; i < 11; i++) {
  const pivot = new THREE.Group();
  pivot.position.y = 0.1;
  pivot.rotation.y = i * 2.4;
  plant.add(pivot);
  const leaf = add(new THREE.SphereGeometry(1, 16, 10), leafMat, 0, 0, 0.07, pivot);
  leaf.scale.set(0.022, 0.006, 0.075);
  pivot.userData.tilt = 0.5 + 0.35 * hash(i);
  leaves.push(pivot);
}

// Desk lamp (brushed metal + flickering bulb)
function rod(a, b, r, material, parent) {
  const d = b.clone().sub(a);
  const m = add(new THREE.CylinderGeometry(r, r, d.length(), 14), material, 0, 0, 0, parent);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  return m;
}
const lampMat = Materials.brushedMetal(0x1d1d22, { metalness: 0.65, roughness: 0.35 });
const lamp = new THREE.Group();
lamp.position.set(0.8, 0, -0.32);
scene.add(lamp);
const ELBOW = V(0.07, 0.31, -0.03), HEAD = V(-0.15, 0.45, 0.12);
add(new THREE.CylinderGeometry(0.07, 0.08, 0.02, 32), lampMat, 0, 0.01, 0, lamp);
rod(V(0, 0.02, 0), ELBOW, 0.008, lampMat, lamp);
rod(ELBOW, HEAD, 0.008, lampMat, lamp);
const head = add(
  new THREE.ConeGeometry(0.06, 0.1, 32, 1, true),
  new THREE.MeshStandardMaterial({ color: 0x1d1d22, roughness: 0.35, metalness: 0.6, side: THREE.DoubleSide }),
  HEAD.x, HEAD.y, HEAD.z, lamp,
);
head.rotation.set(-0.35, 0, -0.65);
const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 12), bulbMat);
bulb.position.set(0, -0.035, 0);
head.add(bulb);

// ---------- Lights, Blinds & Dust ----------
const lights = createCinematicLights(scene);
const { sun, sky } = lights;
createBlinds(scene, { sunPos: lights.sunPos, sunAt: lights.sunAt });

const lampLight = new THREE.SpotLight(0xffb36b, 0, 3, 0.75, 0.6, 2);
scene.add(lampLight, lampLight.target);
lampLight.castShadow = true;
lampLight.shadow.mapSize.set(1024, 1024);
lampLight.shadow.bias = -0.0005;

const dust = createDustField(scene);

// ---------- Screen (Block cursor █ matching SKILL.md!) ----------
const PROMPT = '> make it cinematic';
function drawScreen(t) {
  const c = sctx;
  c.fillStyle = '#0b1a12';
  c.fillRect(0, 0, 640, 480);
  c.font = 'bold 34px Menlo, Consolas, monospace';
  c.fillStyle = '#b9ffd1';
  const typed = PROMPT.slice(0, Math.floor(seg(t, 1.9, 3.0) * PROMPT.length + 1e-6));
  const cursorOn = Math.floor(t * 2.5) % 2 === 0 && t < 3.4;
  c.fillText(typed, 40, 90);
  if (cursorOn) {
    const tw = c.measureText(typed).width;
    c.fillRect(42 + tw, 64, 18, 30); // full-cell block cursor (SKILL.md rule)
  }
  const p = seg(t, 3.4, 4.6);
  if (t > 3.4) {
    c.fillText(p < 1 ? 'RENDERING' + '.'.repeat(1 + (Math.floor(t * 4) % 3)) : 'DONE', 40, 170);
    c.strokeStyle = '#b9ffd1';
    c.lineWidth = 3;
    c.strokeRect(40, 200, 560, 34);
    c.fillRect(46, 206, 548 * easeOut(p), 22);
  }
  for (let y = 0; y < 480; y += 4) {
    c.fillStyle = 'rgba(0,0,0,0.18)';
    c.fillRect(0, y, 640, 2);
  }
  screenTex.needsUpdate = true;
}

// ---------- Animation ----------
function pose(t) {
  const on = flickerEnvelope(t, 1.2);
  lampLight.intensity = 6 * on;
  bulbMat.color.setScalar(0.15 + 6 * on);
  poseKeys(t);

  const hop = seg(t, 4.75, 5.05);
  const air = Math.sin(Math.PI * hop) * 0.045;
  const squash = -0.12 * Math.exp(-((t - 4.7) ** 2) / 0.002) + 0.10 * spring(t, 5.05, 6, 9);
  mug.position.y = air;
  mugBody.scale.set(1 - squash * 0.5, 1 + squash, 1 - squash * 0.5);

  for (let i = 0; i < leaves.length; i++) {
    leaves[i].rotation.x = -leaves[i].userData.tilt - 0.03 * Math.sin(t * 1.1 + i);
  }
  dust.pose(t);
}

// ---------- Camera ----------
const camRig = createCameraRig({ fov: 38, aspect: W / H, near: 0.02, far: 45 });
const { camera } = camRig;
const RAIL = new THREE.CubicBezierCurve3(
  V(0.62, 0.58, 1.85),
  V(0.5, 0.5, 1.45),
  V(0.25, 0.36, 1.12),
  V(0.1, 0.3, 0.95),
);
const LOOK_A = V(-0.02, 0.2, -0.25);
const LOOK_B = V(0.03, 0.22, 0.12);

function shoot(t, k = 0, n = 1) {
  const p = easeInOut(seg(t, 0.0, total - 0.7));
  camRig.shoot({
    t, k, n, rail: RAIL, lookA: LOOK_A, lookB: LOOK_B,
    start: 0.0, end: total - 0.7,
    focusPoint: SCREEN_CENTER,
    aperture: 0.009, apertureEnd: 0.004,
    width: W, height: H,
  });
  return p;
}

function jitterLights(k, n) {
  lights.jitter(k, n, {
    practicalLight: lampLight,
    practicalOrigin: bulb,
    practicalTarget: V(0.42, 0, 0.12),
  });
}

// ---------- Smart Captions ----------
const CAPTIONS = [
  ['Every', 4.95, 5.12, false],
  ['frame', 5.12, 5.30, false],
  ['in', 5.30, 5.42, false],
  ['code.', 5.42, 5.95, true],
];
const captionLayer = createCaptionLayer({ width: W, height: H, wordsPerChunk: 6 });
pipeline.setCaptionTexture(captionLayer.texture);
pipeline.setSafeZoneTexture(captionLayer.safeTexture, false);

// ---------- Styles & Optional Path Tracer ----------
const MIX = { computer: 'blueprint', plant: 'paper', mug: 'voxel' };
let activeStyle = pipeline.activeBackend === 'webgpu'
  ? 'lit'
  : setStyle(INITIAL_STYLE, {
    scene, key: sun, fill: sky, bloom, renderer, grade: grade.material.uniforms, neonAt: V(0.52, 0.5, -0.88), mix: MIX,
  });

const pathTracer = ENGINE_MODE === 'pathtracer'
  ? createPathTracerEngine({ renderer, scene, camera, grade, bounces: 4, transmissiveBounces: 6, denoise: true })
  : null;

export async function init() {
  if (pathTracer) await pathTracer.prepare(scene, camera);
}

export async function renderAt(t, n = 1) {
  drawScreen(t);
  captionLayer.draw(t, CAPTIONS, { showPill: true });
  const exp = 0.9 * smooth(seg(t, 0, 0.35)) * (1 - smooth(seg(t, total - 0.25, total)));
  const isGraphic = Boolean(grade.material.uniforms.graphic?.value);

  if (pathTracer) {
    await pathTracer.renderFrame({
      t,
      samples: n,
      scene,
      camera,
      pose,
      shoot,
      jitterLights,
      exposure: exp,
      denoisedTarget: pipeline.auxTarget,
    });
    return;
  }

  const motionMetric = ADAPTIVE ? camRig.measureMotion(t, SHUTTER, shoot, [mug], pose) : 1.0;

  await pipeline.renderAccumulated({
    t,
    n,
    shutter: SHUTTER,
    scene,
    camera,
    pose,
    shoot,
    jitterLights,
    sunWorldPos: lights.sunPos,
    godRayStrength: activeStyle === 'lit' || activeStyle === 'golden' ? 0.22 : 0.0,
    exposure: exp,
    afterSubframe: activeStyle === 'lit' || activeStyle === 'golden'
      ? () => windowPortal.renderAfterMain(renderer, camera)
      : null,
    isGraphic,
    adaptive: ADAPTIVE,
    minN: MIN_N,
    motionMetric,
    hasAperture: true,
  });
}

export function mountHUD() {
  mountStudioUI({
    total,
    fps: FPS,
    initialStyle: activeStyle,
    shots: [{ id: 'desk_push', start: 0, end: total }],
    onRender: renderAt,
    onStyleChange: (st) => {
      activeStyle = setStyle(st, {
        scene, key: sun, fill: sky, bloom, renderer, grade: grade.material.uniforms, neonAt: V(0.52, 0.5, -0.88), mix: MIX,
      });
    },
    onToggleSafeZone: (on) => pipeline.setSafeZoneTexture(captionLayer.safeTexture, on),
  });
}

window.renderAt = renderAt;
window.total = total;
window.__readRGBA = pipeline.readRGBA;
window.__checkComfort = () => camRig.checkComfort(shoot, total, FPS);
