// Core rendering pipeline: Linear HDR accumulation, stencil-ready targets, GTAO, Volumetric God Rays,
// Bloom, single ACES/CA/Vignette/non-repeating-grain Grade pass, adaptive sub-framing, and fast RGBA readback.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { W, H, clamp } from '../lib.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/**
 * Create a Three.js rendering pipeline with optional WebGPU probe/fallback, HalfFloat HDR targets
 * (with stencilBuffer enabled for window portal effects), GTAO, Volumetric God Rays, Bloom, and Final Grade.
 */
export async function createPipeline({
  canvas = document.getElementById('stage'),
  width = W,
  height = H,
  backend = 'webgl2',
  enableGTAO = true,
  gtaoIntensity = 0.55,
  enableGodRays = true,
  bloomStrength = 0.2,
  bloomRadius = 0.4,
  bloomThreshold = 0.9,
} = {}) {
  let activeBackend = 'webgl2';
  let webgpuNote = '';

  if (backend === 'webgpu') {
    if (typeof navigator !== 'undefined' && navigator.gpu) {
      try {
        const adapter = await navigator.gpu.requestAdapter();
        if (adapter) {
          const THREE_WGPU = await import('three/webgpu');
          const wgRenderer = new THREE_WGPU.WebGPURenderer({ canvas, antialias: true, alpha: false });
          await wgRenderer.init();
          wgRenderer.setPixelRatio(1);
          wgRenderer.setSize(width, height, false);
          wgRenderer.toneMapping = THREE.ACESFilmicToneMapping;
          wgRenderer.toneMappingExposure = 0.95;
          activeBackend = 'webgpu';
          webgpuNote = 'Native WebGPURenderer active';
          return {
            renderer: wgRenderer,
            rt: null,
            accum: null,
            auxTarget: null,
            bloom: { strength: 0.2 },
            grade: { material: { uniforms: { graphic: { value: 0 } } } },
            godRayPass: null,
            activeBackend,
            webgpuNote,
            async renderAccumulated({ t, scene, camera, pose, shoot, jitterLights }) {
              pose(t);
              shoot(t, 0, 1);
              jitterLights?.(0, 1);
              await wgRenderer.renderAsync(scene, camera);
            },
            setCaptionTexture() {},
            setSafeZoneTexture() {},
            readRGBA: null,
            dispose: () => wgRenderer.dispose(),
          };
        }
        webgpuNote = 'navigator.gpu present but adapter unavailable; using WebGL2 HDR pipeline';
      } catch (e) {
        webgpuNote = `WebGPURenderer init fallback (${e.message}); using WebGL2 HDR pipeline`;
      }
    } else {
      webgpuNote = 'WebGPU unavailable on this browser/GPU; using WebGL2 HDR pipeline';
    }
  }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
    stencil: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  // Stencil-enabled HalfFloat HDR render targets
  const rt = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    samples: 4,
    stencilBuffer: true,
    depthBuffer: true,
  });
  const accum = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    stencilBuffer: true,
    depthBuffer: false,
  });
  const auxTarget = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    stencilBuffer: true,
    depthBuffer: true,
  });

  // Accumulation blend pass
  const addPass = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, w: { value: 1 } },
    vertexShader: VERT,
    fragmentShader: 'uniform sampler2D tex; uniform float w; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tex, vUv).rgb * w, 1.0); }',
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendEquation: THREE.AddEquation,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  }));

  // Copy pass
  const copyPass = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { tex: { value: null } },
    vertexShader: VERT,
    fragmentShader: 'uniform sampler2D tex; varying vec2 vUv; void main() { gl_FragColor = texture2D(tex, vUv); }',
    depthTest: false,
    depthWrite: false,
  }));

  // Volumetric God-Rays radial scattering pass (deterministic screen-space light shafts)
  const godRayPass = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: {
      tex: { value: null },
      lightScreen: { value: new THREE.Vector2(0.15, 0.85) },
      density: { value: 0.72 },
      weight: { value: 0.045 },
      decay: { value: 0.94 },
      exposure: { value: enableGodRays ? 0.32 : 0.0 },
      rayColor: { value: new THREE.Color(1.0, 0.84, 0.62) },
      threshold: { value: 0.65 },
    },
    vertexShader: VERT,
    fragmentShader: `
      uniform sampler2D tex;
      uniform vec2 lightScreen;
      uniform float density, weight, decay, exposure, threshold;
      uniform vec3 rayColor;
      varying vec2 vUv;
      void main() {
        vec3 base = texture2D(tex, vUv).rgb;
        if (exposure <= 0.0001) { gl_FragColor = vec4(base, 1.0); return; }
        vec2 delta = (vUv - lightScreen) * (1.0 / 32.0) * density;
        vec2 uv = vUv;
        float illumDecay = 1.0;
        vec3 shafts = vec3(0.0);
        for (int i = 0; i < 32; i++) {
          uv -= delta;
          vec2 cuv = clamp(uv, vec2(0.0), vec2(1.0));
          vec3 s = min(texture2D(tex, cuv).rgb, vec3(1.1));
          float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
          float mask = smoothstep(threshold, threshold + 0.55, lum);
          float cone = smoothstep(0.95, 0.15, length(cuv - lightScreen));
          shafts += s * mask * cone * illumDecay * weight;
          illumDecay *= decay;
        }
        gl_FragColor = vec4(base + shafts * rayColor * exposure, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  }));

  const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), bloomStrength, bloomRadius, bloomThreshold);

  // Grade shader with hash22 grain (avoids sin() banding and modulo repetition) + ACES + CA + vignette + captions + safe zone overlay
  const grade = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: {
      tex: { value: accum.texture },
      cap: { value: null },
      safeTex: { value: null },
      showSafe: { value: 0 },
      seed: { value: 0 },
      exposure: { value: 1 },
      graphic: { value: 0 },
      vignette: { value: 0.6 },
      caAmount: { value: 0.008 },
      grainAmount: { value: 0.028 },
    },
    vertexShader: VERT,
    fragmentShader: `
      uniform sampler2D tex, cap, safeTex;
      uniform float seed, exposure, graphic, vignette, caAmount, grainAmount, showSafe;
      varying vec2 vUv;

      // Precision-safe integer-free hash22 (eliminates ANGLE D3D11 sin-banding)
      float hash21(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      vec3 aces(vec3 x) {
        return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
      }

      vec3 srgb(vec3 c) {
        return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      }

      void main() {
        vec2 d = vUv - 0.5;
        float ca = dot(d, d) * caAmount;
        vec3 c = vec3(
          texture2D(tex, vUv + d * ca).r,
          texture2D(tex, vUv).g,
          texture2D(tex, vUv - d * ca).b
        ) * exposure;
        c = mix(aces(c), c / max(1.0, max(c.r, max(c.g, c.b))), graphic);
        c *= mix(1.0, vignette, smoothstep(0.35, 0.95, length(d * vec2(1.0, 0.8)) * 1.45));
        c = srgb(c);
        float g = hash21(vUv * vec2(1920.0, 1080.0) + vec2(seed * 17.13, seed * 31.71)) - 0.5;
        c += g * grainAmount * (1.0 - 0.55 * dot(c, vec3(0.33)));
        vec4 k = texture2D(cap, vUv);
        c = c * (1.0 - k.a) + k.rgb;
        if (showSafe > 0.5) {
          vec4 sf = texture2D(safeTex, vUv);
          c = mix(c, sf.rgb, sf.a);
        }
        gl_FragColor = vec4(c, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  }));

  // Blank 1x1 fallback textures for optional overlays
  const blankTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  blankTex.needsUpdate = true;
  grade.material.uniforms.cap.value = blankTex;
  grade.material.uniforms.safeTex.value = blankTex;

  let gtaoPass = null;
  let gtaoScene = null;
  let gtaoCamera = null;

  function ensureGTAO(scene, camera) {
    if (!enableGTAO) return null;
    if (!gtaoPass || gtaoScene !== scene || gtaoCamera !== camera) {
      if (gtaoPass) gtaoPass.dispose?.();
      gtaoPass = new GTAOPass(scene, camera, width, height);
      gtaoPass.output = GTAOPass.OUTPUT.Default;
      gtaoPass.blendIntensity = gtaoIntensity;
      gtaoPass.updateGtaoMaterial?.({
        radius: 0.25,
        distanceExponent: 1.4,
        thickness: 0.8,
        scale: 1.0,
        samples: 12,
        distanceFallOff: 0.9,
      });
      gtaoScene = scene;
      gtaoCamera = camera;
    }
    return gtaoPass;
  }

  // Reusable readback buffer for fast Raw RGBA pipe (zero PNG/base64 overhead)
  const rgbaBuf = new Uint8Array(width * height * 4);
  function readRGBA() {
    const gl = renderer.getContext();
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, rgbaBuf);
    return rgbaBuf;
  }

  /**
   * Project world sun position to UV [0..1] for screen-space volumetric god rays.
   */
  const _proj = new THREE.Vector3();
  function updateGodRayOrigin(worldPos, camera, intensity = 0.28) {
    _proj.copy(worldPos).project(camera);
    godRayPass.material.uniforms.lightScreen.value.set(_proj.x * 0.5 + 0.5, _proj.y * 0.5 + 0.5);
    const facing = _proj.z < 1.0 ? 1.0 : 0.25;
    godRayPass.material.uniforms.exposure.value = enableGodRays ? intensity * facing : 0.0;
  }

  /**
   * Adaptive sub-frame count helper: reduces redundant samples on dead-still graphic holds
   * while keeping full samples whenever camera, objects, or thin-lens DOF are active.
   */
  function resolveSubframes(nRequested, {
    adaptive = false,
    minN = 12,
    motionMetric = 1,
    hasAperture = true,
  } = {}) {
    if (!adaptive || nRequested <= minN) return nRequested;
    const score = clamp(motionMetric + (hasAperture ? 0.45 : 0), 0, 1);
    return Math.max(1, Math.round(minN + (nRequested - minN) * score));
  }

  /**
   * Render one deterministic frame by accumulating `n` sub-frames in linear HDR,
   * applying GTAO + Volumetric God Rays + Bloom, then grading once.
   */
  function renderAccumulated({
    t,
    n = 16,
    shutter = 0.5 / 30,
    scene,
    camera,
    pose,
    shoot,
    jitterLights,
    sunWorldPos = null,
    godRayStrength = 0.26,
    exposure = 1.0,
    afterSubframe = null,
    isGraphic = false,
    adaptive = false,
    minN = 12,
    motionMetric = 1,
    hasAperture = true,
  }) {
    const samples = resolveSubframes(n, { adaptive, minN, motionMetric, hasAperture });

    renderer.setRenderTarget(accum);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, true);

    for (let k = 0; k < samples; k++) {
      const ts = samples === 1 ? t : t + ((k + 0.5) / samples - 0.5) * shutter;
      pose(ts);
      shoot(ts, k, samples);
      jitterLights?.(k, samples);

      renderer.setRenderTarget(rt);
      renderer.setClearColor(scene.background?.isColor ? scene.background : 0x05040a, 1);
      renderer.clear(true, true, true);
      renderer.render(scene, camera);

      afterSubframe?.(ts, k, samples);

      addPass.material.uniforms.tex.value = rt.texture;
      addPass.material.uniforms.w.value = 1 / samples;
      renderer.setRenderTarget(accum);
      renderer.autoClear = false;
      addPass.render(renderer);
      renderer.autoClear = true;
    }

    // Center pose at t for frame-coherent post passes (GTAO + God Rays)
    pose(t);
    shoot(t, 0, 1);
    jitterLights?.(0, 1);

    if (enableGTAO && !isGraphic) {
      const gtao = ensureGTAO(scene, camera);
      if (gtao) {
        gtao.render(renderer, auxTarget, accum);
        copyPass.material.uniforms.tex.value = auxTarget.texture;
        renderer.setRenderTarget(accum);
        copyPass.render(renderer);
      }
    }

    if (enableGodRays && sunWorldPos && !isGraphic && godRayStrength > 0.001) {
      updateGodRayOrigin(sunWorldPos, camera, godRayStrength);
      godRayPass.material.uniforms.tex.value = accum.texture;
      renderer.setRenderTarget(auxTarget);
      godRayPass.render(renderer);
      copyPass.material.uniforms.tex.value = auxTarget.texture;
      renderer.setRenderTarget(accum);
      copyPass.render(renderer);
    }

    if (bloom.strength > 0.0001) {
      bloom.render(renderer, accum, accum, 0, false);
    }

    grade.material.uniforms.tex.value = accum.texture;
    grade.material.uniforms.seed.value = Math.round(t * 1000) * 0.001;
    grade.material.uniforms.exposure.value = exposure;
    renderer.setRenderTarget(null);
    grade.render(renderer);
  }

  function setCaptionTexture(tex) {
    grade.material.uniforms.cap.value = tex || blankTex;
  }

  function setSafeZoneTexture(tex, show = false) {
    grade.material.uniforms.safeTex.value = tex || blankTex;
    grade.material.uniforms.showSafe.value = show ? 1 : 0;
  }

  function dispose() {
    rt.dispose();
    accum.dispose();
    auxTarget.dispose();
    gtaoPass?.dispose?.();
    bloom.dispose?.();
    addPass.dispose();
    copyPass.dispose();
    godRayPass.dispose();
    grade.dispose();
    blankTex.dispose();
    renderer.dispose();
  }

  return {
    renderer,
    rt,
    accum,
    auxTarget,
    bloom,
    grade,
    godRayPass,
    activeBackend,
    webgpuNote,
    renderAccumulated,
    setCaptionTexture,
    setSafeZoneTexture,
    readRGBA,
    dispose,
  };
}
