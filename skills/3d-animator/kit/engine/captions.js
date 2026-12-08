// Smart Caption Engine: multi-line word wrapping, active-word accent highlight pill,
// phone-safe margins (top 12%, bottom 10%), WhisperX & ElevenLabs JSON importers, and safe-zone overlay.
import * as THREE from 'three';
import { W, H, seg, backOut } from '../lib.js';

/**
 * Convert WhisperX word-level JSON ({ word_segments: [{ word, start, end }] } or segments[].words[])
 * into normalized [word, start, end, isAccent] entries.
 */
export function fromWhisperX(data, { accentWords = [] } = {}) {
  const accentSet = new Set(accentWords.map((w) => w.toLowerCase()));
  const words = data.word_segments
    ? data.word_segments
    : (data.segments || []).flatMap((s) => s.words || []);
  return words
    .filter((w) => w.word && Number.isFinite(w.start))
    .map((w) => [
      String(w.word).trim(),
      Number(w.start),
      Number.isFinite(w.end) ? Number(w.end) : Number(w.start) + 0.25,
      accentSet.has(String(w.word).trim().replace(/[.,!?]/g, '').toLowerCase()),
    ]);
}

/**
 * Convert ElevenLabs /with-timestamps alignment payload into [word, start, end, isAccent] entries.
 */
export function fromElevenLabs(alignment, { accentWords = [] } = {}) {
  const accentSet = new Set(accentWords.map((w) => w.toLowerCase()));
  const chars = alignment?.characters || [];
  const starts = alignment?.character_start_times_seconds || [];
  const ends = alignment?.character_end_times_seconds || [];
  const out = [];
  let cur = '', s = null, e = 0;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (/\s/.test(ch)) {
      if (cur) {
        out.push([cur, s, e, accentSet.has(cur.replace(/[.,!?]/g, '').toLowerCase())]);
        cur = '';
        s = null;
      }
    } else {
      if (s === null) s = starts[i] ?? e;
      e = ends[i] ?? s + 0.15;
      cur += ch;
    }
  }
  if (cur) out.push([cur, s, e, accentSet.has(cur.replace(/[.,!?]/g, '').toLowerCase())]);
  return out;
}

export function createCaptionLayer({
  width = W,
  height = H,
  fontSize = Math.round(Math.min(width, height) * 0.056),
  fontFamily = '-apple-system, "Segoe UI", Helvetica, Arial, sans-serif',
  accentColor = '#ffd56a',
  activePillColor = 'rgba(208, 49, 45, 0.92)',
  textColor = '#ffffff',
  maxWidth = width * 0.78,
  bottomMarginRatio = 0.125, // safely clears bottom 10% phone app UI
  lineGap = 1.25,
  wordsPerChunk = 6,
} = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const safeCanvas = Object.assign(document.createElement('canvas'), { width, height });
  const sctx = safeCanvas.getContext('2d');
  const safeTexture = new THREE.CanvasTexture(safeCanvas);
  safeTexture.colorSpace = THREE.SRGBColorSpace;

  // Pre-draw phone safe-zone overlay (top 12% and bottom 10% UI danger zones)
  (function buildSafeOverlay() {
    const topH = Math.round(height * 0.12);
    const botH = Math.round(height * 0.10);
    sctx.clearRect(0, 0, width, height);
    sctx.fillStyle = 'rgba(220, 48, 48, 0.22)';
    sctx.fillRect(0, 0, width, topH);
    sctx.fillRect(0, height - botH, width, botH);
    sctx.strokeStyle = 'rgba(255, 110, 110, 0.85)';
    sctx.lineWidth = 2;
    sctx.setLineDash([10, 8]);
    sctx.strokeRect(width * 0.06, topH, width * 0.88, height - topH - botH);
    sctx.setLineDash([]);
    sctx.font = 'bold 20px monospace';
    sctx.fillStyle = 'rgba(255, 220, 220, 0.95)';
    sctx.fillText('TOP SAFE ZONE (12%)', 24, topH - 12);
    sctx.fillText('BOTTOM SAFE ZONE (10% - REELS/SHORTS UI)', 24, height - botH + 28);
    safeTexture.needsUpdate = true;
  })();

  function normalizeEntries(captions) {
    return captions.map((item, idx) => {
      if (Array.isArray(item)) {
        const [word, start, endOrAccent, accentMaybe] = item;
        const hasEnd = typeof endOrAccent === 'number';
        const nextStart = captions[idx + 1]?.[1];
        const end = hasEnd ? endOrAccent : (nextStart ?? start + 0.45);
        const accent = hasEnd ? Boolean(accentMaybe) : Boolean(endOrAccent);
        return { word, start, end, accent };
      }
      return { word: item.word, start: item.start, end: item.end ?? item.start + 0.4, accent: Boolean(item.accent) };
    });
  }

  function chunkEntries(entries) {
    const chunks = [];
    let current = [];
    for (let i = 0; i < entries.length; i++) {
      current.push(entries[i]);
      const endsSentence = /[.!?]$/.test(entries[i].word);
      const nextGap = entries[i + 1] ? entries[i + 1].start - entries[i].end : 0;
      if (current.length >= wordsPerChunk || endsSentence || nextGap > 0.35 || i === entries.length - 1) {
        chunks.push({
          items: current,
          start: current[0].start - 0.05,
          end: current[current.length - 1].end + 0.28,
        });
        current = [];
      }
    }
    return chunks;
  }

  function wrapLines(items) {
    ctx.font = `800 ${fontSize}px ${fontFamily}`;
    const lines = [];
    let current = [];
    let currentW = 0;
    const spaceW = ctx.measureText(' ').width;
    for (const item of items) {
      const w = ctx.measureText(item.word).width;
      if (current.length && currentW + spaceW + w > maxWidth) {
        lines.push({ items: current, width: currentW });
        current = [item];
        currentW = w;
      } else {
        if (current.length) currentW += spaceW;
        current.push(item);
        currentW += w;
      }
    }
    if (current.length) lines.push({ items: current, width: currentW });
    return lines;
  }

  function draw(t, captions = [], { showPill = true } = {}) {
    ctx.clearRect(0, 0, width, height);
    if (!captions || !captions.length) {
      texture.needsUpdate = true;
      return;
    }

    const entries = normalizeEntries(captions);
    const chunks = chunkEntries(entries);
    const activeChunk = chunks.find((c) => t >= c.start && t <= c.end);
    if (!activeChunk) {
      texture.needsUpdate = true;
      return;
    }

    const lines = wrapLines(activeChunk.items);
    ctx.font = `800 ${fontSize}px ${fontFamily}`;
    ctx.textBaseline = 'middle';
    const spaceW = ctx.measureText(' ').width;
    const lineH = fontSize * lineGap;
    const baseBottomY = height * (1 - bottomMarginRatio) - (lines.length - 1) * lineH;

    lines.forEach((line, li) => {
      let x = width / 2 - line.width / 2;
      const y = baseBottomY + li * lineH;

      for (const item of line.items) {
        const wWidth = ctx.measureText(item.word).width;
        const pop = seg(t, item.start - 0.03, item.start + 0.09); // leads 1 frame early
        const isCurrent = t >= item.start - 0.03 && t <= item.end + 0.04;

        if (pop > 0) {
          ctx.save();
          ctx.globalAlpha = pop;
          const yOff = 14 * (1 - backOut(pop));

          if (showPill && isCurrent) {
            ctx.fillStyle = activePillColor;
            const padX = 12, padY = 8;
            ctx.beginPath();
            ctx.roundRect(x - padX, y + yOff - fontSize * 0.55 - padY * 0.5, wWidth + padX * 2, fontSize * 1.1 + padY, 10);
            ctx.fill();
          }

          ctx.shadowColor = 'rgba(0,0,0,0.88)';
          ctx.shadowBlur = 16;
          ctx.fillStyle = item.accent ? accentColor : textColor;
          ctx.fillText(item.word, x, y + yOff);
          ctx.restore();
        }
        x += wWidth + spaceW;
      }
    });

    texture.needsUpdate = true;
  }

  return { canvas, texture, safeTexture, draw };
}
