// Multi-Shot JSON Timeline, Shot Transitions (cut, dissolve, whip, iris),
// Independent tSection clocks, and Beat-Sync / RMS Audio Automation.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { clamp, seg, easeInOut } from '../lib.js';

export class TimelineEngine {
  constructor({ shots = [], beats = null, total = 6 } = {}) {
    this.shots = shots.length ? shots : [{ id: 'main', start: 0, end: total, style: 'lit', transitionIn: 'cut', transitionDur: 0 }];
    this.beats = beats;
    this.total = shots.length ? Math.max(...shots.map((s) => s.end)) : total;
  }

  static fromJSON(cfg, beats = null) {
    return new TimelineEngine({
      shots: cfg?.shots || [],
      beats,
      total: cfg?.total ?? 6,
    });
  }

  /**
   * Resolve active shot, section-local clock tSection, and transition blend if near a shot boundary.
   */
  resolve(t) {
    const clamped = clamp(t, 0, this.total);
    let idx = this.shots.findIndex((s) => clamped >= s.start && clamped < s.end);
    if (idx === -1) idx = this.shots.length - 1;
    const shot = this.shots[idx];
    const tSection = clamped - shot.start;
    const dur = Math.max(0.001, shot.end - shot.start);
    const progress = clamp(tSection / dur);

    // Transition window at the start of this shot (blends from previous shot)
    const trDur = shot.transitionDur || 0;
    const prevShot = idx > 0 ? this.shots[idx - 1] : null;
    const inTransition = Boolean(prevShot && shot.transitionIn && shot.transitionIn !== 'cut' && trDur > 0 && tSection < trDur);
    const transitionProgress = inTransition ? easeInOut(seg(tSection, 0, trDur)) : 1;

    return {
      index: idx,
      shot,
      prevShot,
      tSection,
      progress,
      inTransition,
      transitionType: shot.transitionIn || 'cut',
      transitionProgress,
    };
  }

  /**
   * Deterministic beat pulse [0..1] decaying after each beat timestamp in beats.json.
   */
  beatPulse(t, decay = 9) {
    const arr = this.beats?.beats;
    if (!arr || !arr.length) return 0;
    let last = -1;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] <= t) last = arr[i];
      else break;
    }
    if (last < 0) return 0;
    return Math.exp(-(t - last) * decay);
  }

  /**
   * Deterministic normalized audio RMS energy [0..1] interpolated from beats.json envelope.
   */
  energyAt(t) {
    const env = this.beats?.energy;
    const fps = this.beats?.fps || 30;
    if (!env || !env.length) return 0;
    const pos = clamp(t * fps, 0, env.length - 1);
    const i0 = Math.floor(pos);
    const i1 = Math.min(env.length - 1, i0 + 1);
    const a = pos - i0;
    return env[i0] * (1 - a) + env[i1] * a;
  }
}

/**
 * Dual-texture shader pass for transitions between Shot A (prev) and Shot B (current).
 * Modes: 0 = cut, 1 = dissolve, 2 = whip (directional horizontal wipe + blur), 3 = iris.
 */
export function createTransitionCompositor(width, height) {
  const modeMap = { cut: 0, dissolve: 1, whip: 2, iris: 3 };
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: {
      texA: { value: null },
      texB: { value: null },
      p: { value: 1 },
      mode: { value: 0 },
      aspect: { value: width / height },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D texA, texB;
      uniform float p, aspect;
      uniform int mode;
      varying vec2 vUv;
      void main() {
        vec4 b = texture2D(texB, vUv);
        if (mode == 0 || p >= 0.999) { gl_FragColor = b; return; }
        vec4 a = texture2D(texA, vUv);
        if (mode == 1) {
          gl_FragColor = mix(a, b, smoothstep(0.0, 1.0, p));
          return;
        }
        if (mode == 2) {
          float edge = smoothstep(p - 0.12, p + 0.12, vUv.x);
          float shift = (1.0 - abs(p * 2.0 - 1.0)) * 0.035;
          vec4 aBlur = 0.5 * (texture2D(texA, vUv - vec2(shift, 0.0)) + texture2D(texA, vUv + vec2(shift, 0.0)));
          vec4 bBlur = 0.5 * (texture2D(texB, vUv - vec2(shift, 0.0)) + texture2D(texB, vUv + vec2(shift, 0.0)));
          gl_FragColor = mix(bBlur, aBlur, edge);
          return;
        }
        vec2 d = (vUv - 0.5) * vec2(aspect, 1.0);
        float rad = length(d);
        float m = smoothstep(p * 1.15 - 0.06, p * 1.15 + 0.06, rad);
        gl_FragColor = mix(b, a, m);
      }
    `,
    depthTest: false,
    depthWrite: false,
  }));

  function render(renderer, target, texA, texB, type, progress) {
    quad.material.uniforms.texA.value = texA;
    quad.material.uniforms.texB.value = texB;
    quad.material.uniforms.mode.value = modeMap[type] ?? 0;
    quad.material.uniforms.p.value = progress;
    renderer.setRenderTarget(target);
    quad.render(renderer);
  }

  return { render, dispose: () => quad.dispose() };
}
