// Offline GPU Path Tracing engine via three-gpu-pathtracer (WebGL2 + three-mesh-bvh + DenoiseMaterial).
// Gives true multi-bounce Global Illumination, color bleeding, area lights, and physical glass refractions
// while remaining 100% deterministic for any time t (passes Seek Test).
import * as THREE from 'three';
import { WebGLPathTracer, DenoiseMaterial, ProceduralEquirectTexture } from 'three-gpu-pathtracer';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Three.js r187 removed cube_uv_reflection_fragment; shim empty string if referenced by 0.0.24 helpers
if (!THREE.ShaderChunk.cube_uv_reflection_fragment) {
  THREE.ShaderChunk.cube_uv_reflection_fragment = '';
}

export function createPathTracerEngine({
  renderer,
  scene,
  camera,
  grade,
  bounces = 2,
  transmissiveBounces = 2,
  filterGlossyFactor = 0.5,
  denoise = true,
  denoiseSigma = 4.5,
  textureSize = 512,
  tilesX = 8,
  tilesY = 8,
} = {}) {
  const pt = new WebGLPathTracer(renderer);
  pt.tiles.set(tilesX, tilesY);
  pt._pathTracer.tiles.set(tilesX, tilesY);
  pt.bounces = bounces;
  pt.transmissiveBounces = transmissiveBounces;
  pt.filterGlossyFactor = filterGlossyFactor;
  pt.multipleImportanceSampling = true;
  pt.stableNoise = true;
  pt.renderDelay = 0;
  pt.rasterizeScene = false;
  pt.renderToCanvas = false;
  pt.synchronizeRenderSize = true;
  pt.textureSize.set(textureSize, textureSize);
  pt._pathTracer.alpha = !renderer.extensions.get('EXT_float_blend');

  const denoiseQuad = denoise ? new FullScreenQuad(new DenoiseMaterial({
    sigma: denoiseSigma,
    threshold: 0.035,
    kSigma: 1.0,
  })) : null;

  let bvhBuilt = false;
  let lastGeoSig = '';

  function sceneGeoSignature(sc) {
    let count = 0;
    sc.traverse((o) => { if (o.isMesh && o.visible) count++; });
    return `${count}`;
  }

  // Equirectangular HDR environment required by WebGLPathTracer (replaces PMREM CubeUV atlas if present)
  let fallbackEnv = null;
  function ensureEnv(sc) {
    if (!sc.environment || sc.environment.mapping === THREE.CubeUVReflectionMapping) {
      if (!fallbackEnv) {
        fallbackEnv = new ProceduralEquirectTexture(256, 128);
        fallbackEnv.generationCallback = (polar, uv, coord, color) => {
          // Warm window glow on upper-left (-x, +y), cool twilight ceiling, warm dark desk bounce below
          const up = Math.cos(polar.phi);
          const dirX = Math.sin(polar.phi) * Math.sin(polar.theta);
          const dirZ = Math.sin(polar.phi) * Math.cos(polar.theta);
          const win = Math.max(0, -dirX * 0.7 + up * 0.5 + dirZ * 0.4);
          if (up < -0.05) {
            color.setRGB(0.06, 0.04, 0.03);
          } else {
            color.setRGB(
              0.16 + 1.4 * Math.pow(win, 3),
              0.20 + 0.95 * Math.pow(win, 3),
              0.34 + 0.55 * Math.pow(win, 3),
            );
          }
        };
        fallbackEnv.update();
      }
      sc.environment = fallbackEnv;
      sc.environmentIntensity = sc.environmentIntensity ?? 0.55;
    }
  }

  function syncScene(sc, cam, forceRebuild = false) {
    ensureEnv(sc);
    const sig = sceneGeoSignature(sc);
    if (!bvhBuilt || forceRebuild || sig !== lastGeoSig) {
      pt.setScene(sc, cam);
      bvhBuilt = true;
      lastGeoSig = sig;
    } else {
      // Rebuild BVH when transforms changed between frames (safe for moving objects)
      pt.setScene(sc, cam);
    }
  }

  async function prepare(sc = scene, cam = camera) {
    syncScene(sc, cam, true);
    if (pt._pathTracer?._compilePromise) {
      await pt._pathTracer._compilePromise;
    }
  }

  /**
   * Render one deterministic path-traced frame at time t with `samples` SPP,
   * optional bilateral smart-denoise, and feed into the shared HDR grade pass.
   */
  async function renderFrame({
    t,
    samples = 16,
    scene: sc = scene,
    camera: cam = camera,
    pose,
    shoot,
    jitterLights,
    exposure = 1.0,
    denoisedTarget,
  }) {
    pose(t);
    shoot(t, 0, 1);
    jitterLights?.(0, 1);
    sc.updateMatrixWorld(true);
    cam.updateMatrixWorld(true);

    syncScene(sc, cam, true);
    if (pt._pathTracer?._compilePromise) {
      await pt._pathTracer._compilePromise;
    }
    pt.reset();

    // Deterministic Sobol/PCG seed per t so standalone still === video frame
    if (pt._pathTracer?.material) {
      pt._pathTracer.material.seed = Math.round(t * 1000);
    }

    const gl = renderer.getContext();
    const spp = Math.max(1, samples);
    const maxCalls = spp * tilesX * tilesY * 2 + 8;
    let guard = 0;
    while (pt.samples < spp && guard < maxCalls) {
      if (pt._pathTracer?._compilePromise) {
        await pt._pathTracer._compilePromise;
      }
      pt.renderSample();
      gl.flush();
      guard++;
      // Flush GPU command queue via rAF every 4 tiles to avoid D3D11 2s TDR timeout
      if (guard % 4 === 0) await new Promise((r) => requestAnimationFrame(r));
    }

    let finalTex = pt.target.texture;
    if (denoiseQuad && denoisedTarget) {
      // Ensure denoisedTarget size matches current renderer drawing buffer
      const sz = renderer.getDrawingBufferSize(new THREE.Vector2());
      if (denoisedTarget.width !== sz.x || denoisedTarget.height !== sz.y) {
        denoisedTarget.setSize(sz.x, sz.y);
      }
      denoiseQuad.material.uniforms.map.value = pt.target.texture;
      renderer.setRenderTarget(denoisedTarget);
      denoiseQuad.render(renderer);
      finalTex = denoisedTarget.texture;
    }

    if (grade) {
      grade.material.uniforms.tex.value = finalTex;
      grade.material.uniforms.seed.value = Math.round(t * 1000) * 0.001;
      grade.material.uniforms.exposure.value = exposure;
      renderer.setRenderTarget(null);
      grade.render(renderer);
    }
  }

  function dispose() {
    pt.dispose();
    denoiseQuad?.dispose();
    denoiseQuad?.material?.dispose();
    fallbackEnv?.dispose();
  }

  return {
    pt,
    prepare,
    renderFrame,
    dispose,
  };
}
