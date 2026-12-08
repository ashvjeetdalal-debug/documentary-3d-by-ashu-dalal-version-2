// Interactive Studio NLE Scrubber HUD (auto-hidden when ?render=1 is active).
// Provides Play/Pause, timeline scrubber, shot markers, 15-style live switcher, and Safe-Zone toggle.
import { STYLES } from './styles.js';

export function mountStudioUI({
  total,
  fps = 30,
  initialStyle = 'lit',
  shots = [],
  onRender,
  onStyleChange,
  onToggleSafeZone,
}) {
  const host = document.createElement('div');
  host.id = 'studio-hud';
  host.innerHTML = `
    <style>
      #studio-hud {
        position: fixed; left: 16px; right: 16px; bottom: 16px; z-index: 9999;
        background: rgba(14, 16, 22, 0.88); backdrop-filter: blur(10px);
        border: 1px solid rgba(255,255,255,0.14); border-radius: 12px;
        padding: 10px 14px; color: #eef2ff; font: 13px/1.4 ui-monospace, Menlo, Consolas, monospace;
        display: flex; flex-direction: column; gap: 8px; box-shadow: 0 12px 32px rgba(0,0,0,0.45);
      }
      #studio-hud .row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      #studio-hud button, #studio-hud select {
        background: #232838; color: #fff; border: 1px solid rgba(255,255,255,0.18);
        border-radius: 7px; padding: 5px 10px; cursor: pointer; font: inherit;
      }
      #studio-hud button.active { background: #d0312d; border-color: #ff6b66; }
      #studio-hud input[type=range] { flex: 1; accent-color: #d0312d; cursor: pointer; }
      #studio-hud .shots { display: flex; gap: 6px; flex-wrap: wrap; }
      #studio-hud .shot-pill {
        font-size: 11px; padding: 2px 8px; border-radius: 999px;
        background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); cursor: pointer;
      }
      #studio-hud .meta { margin-left: auto; color: #9aa7c7; font-size: 12px; }
    </style>
    <div class="row">
      <button id="hud-play">Play</button>
      <input id="hud-scrub" type="range" min="0" max="${total}" step="${(1 / fps).toFixed(4)}" value="0" />
      <span id="hud-time">0.00s / f0</span>
      <select id="hud-style">${STYLES.map((s) => `<option value="${s}" ${s === initialStyle ? 'selected' : ''}>style: ${s}</option>`).join('')}</select>
      <button id="hud-safe">Safe Zones</button>
      <span class="meta">3D-Animator Pro</span>
    </div>
    <div class="shots" id="hud-shots"></div>
  `;
  document.body.appendChild(host);

  const playBtn = host.querySelector('#hud-play');
  const scrub = host.querySelector('#hud-scrub');
  const timeEl = host.querySelector('#hud-time');
  const styleSel = host.querySelector('#hud-style');
  const safeBtn = host.querySelector('#hud-safe');
  const shotsEl = host.querySelector('#hud-shots');

  if (shots.length) {
    shotsEl.innerHTML = shots.map((s) =>
      `<span class="shot-pill" data-t="${s.start}">${s.id} (${s.start}s–${s.end}s)</span>`,
    ).join('');
    shotsEl.querySelectorAll('.shot-pill').forEach((el) => {
      el.addEventListener('click', () => {
        currentT = parseFloat(el.dataset.t);
        scrub.value = String(currentT);
        drawCurrent(4);
      });
    });
  }

  let playing = false;
  let safeOn = false;
  let currentT = parseFloat(new URLSearchParams(location.search).get('t') || '2.0');
  scrub.value = String(Math.min(total, currentT));

  function updateLabel() {
    timeEl.textContent = `${currentT.toFixed(2)}s / f${Math.round(currentT * fps)}`;
  }

  function drawCurrent(n = 8) {
    updateLabel();
    onRender(currentT, n);
  }

  let raf = 0, lastTs = 0;
  function tick(now) {
    if (!playing) return;
    if (!lastTs) lastTs = now;
    const dt = (now - lastTs) / 1000;
    lastTs = now;
    currentT = (currentT + dt) % total;
    scrub.value = String(currentT);
    drawCurrent(1);
    raf = requestAnimationFrame(tick);
  }

  playBtn.addEventListener('click', () => {
    playing = !playing;
    playBtn.textContent = playing ? 'Pause' : 'Play';
    playBtn.classList.toggle('active', playing);
    if (playing) {
      lastTs = 0;
      raf = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(raf);
      drawCurrent(16);
    }
  });

  scrub.addEventListener('input', () => {
    playing = false;
    playBtn.textContent = 'Play';
    playBtn.classList.remove('active');
    cancelAnimationFrame(raf);
    currentT = parseFloat(scrub.value);
    drawCurrent(4);
  });

  styleSel.addEventListener('change', () => {
    onStyleChange?.(styleSel.value);
    drawCurrent(8);
  });

  safeBtn.addEventListener('click', () => {
    safeOn = !safeOn;
    safeBtn.classList.toggle('active', safeOn);
    onToggleSafeZone?.(safeOn);
    drawCurrent(8);
  });

  updateLabel();
}
