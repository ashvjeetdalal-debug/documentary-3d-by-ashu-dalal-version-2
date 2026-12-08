// Cinematic lighting helpers: Sun + out-of-frame Blinds, Cosine sky fill, Bounce-light probe,
// Practical lamp flicker, Beam-aware deterministic dust motes, and Stencil-Portal window view.
import * as THREE from 'three';
import { V, halton, hash, seg, smooth } from '../lib.js';

export function createCinematicLights(scene, {
  sunPos = V(-3.2, 2.3, 1.4),
  sunAt = V(0.1, 0.35, -0.9),
  sunColor = 0xffc285,
  sunIntensity = 5.5,
  skyColor = 0x9db8ff,
  skyIntensity = 0.55,
  bounceSkyColor = 0x5c6d8e,
  bounceGroundColor = 0x5e3a24,
  bounceIntensity = 0.28,
} = {}) {
  const sun = new THREE.DirectionalLight(sunColor, sunIntensity);
  sun.position.copy(sunPos);
  sun.target.position.copy(sunAt);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 0.5, far: 10 });
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);

  const sky = new THREE.DirectionalLight(skyColor, skyIntensity);
  sky.target.position.set(0, 0.2, 0);
  sky.castShadow = true;
  sky.shadow.mapSize.set(1024, 1024);
  Object.assign(sky.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 0.5, far: 11 });
  sky.shadow.bias = -0.0006;
  scene.add(sky, sky.target);

  // Subtle bounce hemisphere simulates warm wood desk bounce + cool ceiling ambient
  const bounce = new THREE.HemisphereLight(bounceSkyColor, bounceGroundColor, bounceIntensity);
  scene.add(bounce);

  function jitter(k, n, { sunJitter = 0.18, practicalLight = null, practicalOrigin = null, practicalTarget = null } = {}) {
    const s = n > 1 ? sunJitter : 0;
    sun.position.set(
      sunPos.x + (halton(k + 1, 11) - 0.5) * s,
      sunPos.y + (halton(k + 1, 13) - 0.5) * s,
      sunPos.z + (halton(k + 1, 17) - 0.5) * s,
    );
    const h1 = n > 1 ? halton(k + 1, 19) : 0.5;
    const h2 = n > 1 ? halton(k + 1, 23) : 0.3;
    const phi = h2 * Math.PI * 2;
    const c = Math.sqrt(h1), r = Math.sqrt(1 - h1);
    sky.position.set(Math.cos(phi) * r * 4, c * 4 + 0.3, Math.sin(phi) * r * 4 + 1.0);

    if (practicalLight && practicalOrigin) {
      practicalOrigin.getWorldPosition(practicalLight.position);
      const j = n > 1 ? 0.025 : 0;
      practicalLight.position.x += (halton(k + 1, 29) - 0.5) * j;
      practicalLight.position.z += (halton(k + 1, 31) - 0.5) * j;
      if (practicalTarget) practicalLight.target.position.copy(practicalTarget);
    }
  }

  return { sun, sky, bounce, jitter, sunPos, sunAt };
}

/**
 * Slats placed out-of-frame between the sun and room to cast warm striped shadow shapes.
 */
export function createBlinds(scene, {
  sunPos = V(-3.2, 2.3, 1.4),
  sunAt = V(0.1, 0.35, -0.9),
  count = 16,
  spacing = 0.095,
  slatWidth = 2.4,
  slatHeight = 0.045,
} = {}) {
  const blinds = new THREE.Group();
  blinds.position.copy(sunAt).lerp(sunPos, 0.5);
  blinds.lookAt(sunAt);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const geo = new THREE.BoxGeometry(slatWidth, slatHeight, 0.01);
  for (let i = 0; i < count; i++) {
    const s = new THREE.Mesh(geo, mat);
    s.position.y = (i - (count - 1) * 0.5) * spacing;
    s.castShadow = true;
    s.userData.noOutline = true;
    blinds.add(s);
  }
  scene.add(blinds);
  return blinds;
}

/**
 * Deterministic lamp switch flicker envelope: off -> 3-4 flickers -> dip -> smooth warm rise.
 */
export const flickerEnvelope = (t, onAt = 1.2) =>
  t < onAt ? 0
    : t < onAt + 0.12 ? (Math.floor(t * 60) % 2) * 0.6
    : t < onAt + 0.2 ? 0.2
    : smooth(seg(t, onAt + 0.2, onAt + 0.35));

/**
 * Deterministic floating dust motes (12–36 mm/s drift, brighter near the sunbeam axis).
 */
export function createDustField(scene, {
  count = 260,
  boundsMin = V(-0.9, 0.05, -0.85),
  boundsSize = V(1.8, 1.1, 1.2),
  size = 0.0028,
} = {}) {
  const positions = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    color: new THREE.Color(1.6, 1.25, 0.9),
    size,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  scene.add(points);

  function pose(t) {
    for (let i = 0; i < count; i++) {
      const a = hash(i) * 6.28318;
      const s = 0.15 + 0.2 * hash(i + 99);
      const dir = hash(i + 5) < 0.33 ? -1 : 1;
      positions[i * 3] = boundsMin.x + boundsSize.x * hash(i + 1) + 0.03 * Math.sin(t * s + a);
      positions[i * 3 + 1] = boundsMin.y + boundsSize.y * hash(i + 2) + ((dir * t * 0.024 * (0.5 + hash(i + 3))) % 0.4);
      positions[i * 3 + 2] = boundsMin.z + boundsSize.z * hash(i + 4) + 0.03 * Math.cos(t * s * 0.8 + a);
    }
    geo.attributes.position.needsUpdate = true;
  }

  return { points, pose };
}

/**
 * Stencil-Portal Window View (references/light.md):
 * Renders an outdoor skyline & twilight sky through a window opening using stencilBuffer: true,
 * bypassing the room's back wall cleanly without building a full city outside.
 */
export function createWindowPortal({
  width = 0.65,
  height = 0.78,
  position = V(-1.25, 0.68, -0.89),
  skyTop = 0x263f78,
  skyBottom = 0xffa86b,
  silhouetteColor = 0x161b2c,
} = {}) {
  const stencilScene = new THREE.Scene();
  const portalMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.AlwaysStencilFunc,
    stencilZPass: THREE.ReplaceStencilOp,
  });
  const portalMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), portalMat);
  portalMesh.position.copy(position);

  // Sky backdrop + varied twilight skyline silhouette + subtle warm window lights inside stencil == 1
  const outScene = new THREE.Scene();
  const skyGeo = new THREE.PlaneGeometry(24, 14);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color(skyTop) }, bot: { value: new THREE.Color(skyBottom) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top, bot; varying vec2 vUv; void main(){ gl_FragColor=vec4(mix(bot, top, smoothstep(0.32, 0.72, vUv.y)), 1.0); }',
    depthTest: false,
    depthWrite: false,
    stencilWrite: true,
    stencilWriteMask: 0x00,
    stencilRef: 1,
    stencilFunc: THREE.EqualStencilFunc,
  });
  const skyPlane = new THREE.Mesh(skyGeo, skyMat);
  skyPlane.position.set(position.x, position.y + 0.35, position.z - 9.0);
  outScene.add(skyPlane);

  const bMat = new THREE.MeshBasicMaterial({
    color: silhouetteColor,
    depthTest: false,
    depthWrite: false,
    stencilWrite: true,
    stencilWriteMask: 0x00,
    stencilRef: 1,
    stencilFunc: THREE.EqualStencilFunc,
  });
  const winDotMat = new THREE.MeshBasicMaterial({
    color: 0xffd28a,
    depthTest: false,
    depthWrite: false,
    stencilWrite: true,
    stencilWriteMask: 0x00,
    stencilRef: 1,
    stencilFunc: THREE.EqualStencilFunc,
  });
  for (let i = 0; i < 16; i++) {
    const bw = 0.36 + hash(i + 40) * 0.48;
    const bh = 1.1 + hash(i + 70) * 1.9;
    const bx = position.x - 4.5 + i * 0.58;
    const by = position.y - 2.3 + bh * 0.5;
    const b = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), bMat);
    b.position.set(bx, by, position.z - 8.2);
    outScene.add(b);
    for (let w = 0; w < 3; w++) {
      if (hash(i * 11 + w) > 0.45) {
        const dot = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.08), winDotMat);
        dot.position.set(bx + (hash(i + w * 7) - 0.5) * bw * 0.5, by + (hash(i + w * 13) - 0.2) * bh * 0.45, position.z - 8.1);
        outScene.add(dot);
      }
    }
  }

  // Visible window frame + center mullions in the main room
  const frameGroup = new THREE.Group();
  frameGroup.position.copy(position);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x261c17, roughness: 0.7 });
  const t = 0.035;
  const topB = new THREE.Mesh(new THREE.BoxGeometry(width + t * 2, t, 0.04), frameMat); topB.position.y = height / 2;
  const botB = new THREE.Mesh(new THREE.BoxGeometry(width + t * 2, t, 0.04), frameMat); botB.position.y = -height / 2;
  const leftB = new THREE.Mesh(new THREE.BoxGeometry(t, height, 0.04), frameMat); leftB.position.x = -width / 2;
  const rightB = new THREE.Mesh(new THREE.BoxGeometry(t, height, 0.04), frameMat); rightB.position.x = width / 2;
  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.018, height, 0.025), frameMat);
  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(width, 0.018, 0.025), frameMat);
  mullionH.position.y = 0.05;
  frameGroup.add(topB, botB, leftB, rightB, mullionV, mullionH);
  frameGroup.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });

  stencilScene.add(portalMesh);

  function renderAfterMain(renderer, camera) {
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(stencilScene, camera);
    renderer.render(outScene, camera);
    renderer.autoClear = prevAutoClear;
  }

  return { frameGroup, portalMesh, renderAfterMain };
}
