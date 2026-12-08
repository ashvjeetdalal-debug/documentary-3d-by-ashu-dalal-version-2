// Frame-exact headless Chrome renderer with:
//   - Auto browser detection (CHROME_PATH, Windows Chrome/Edge, Mac, Linux, Puppeteer cache)
//   - Pre-flight check (--check)
//   - Auto-synced viewport (reads window.W/H/FPS or --w/--h/--fps/--film)
//   - Ultra-fast Raw RGBA binary pipe (--pipe=raw, default) + --pipe=png fallback
//   - Parallel Multi-Worker chunked rendering (--workers=N)
//   - Adaptive sub-frame sampling (--adaptive --min-n=12 --n=48)
//   - Engine & Look selection (--engine=raster|pathtracer|webgpu, --style=...)
//   - Automated QA: --sheet=out/sheet.png (labeled 3x2 contact sheet) & --verify (PSNR seek test + frame check)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import puppeteer from 'puppeteer';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const clean = a.replace(/^--/, '');
  const eq = clean.indexOf('=');
  return eq === -1 ? [clean, true] : [clean.slice(0, eq), clean.slice(eq + 1)];
}));

const ROOT = path.resolve('.');
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.css': 'text/css',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.hdr': 'application/octet-stream',
};

function findChromeExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const candidates = process.platform === 'win32'
    ? [
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
        'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
      ]
    : process.platform === 'darwin'
    ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
    : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return undefined;
}

function checkFFmpeg() {
  const r = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  const p = spawnSync('ffprobe', ['-version'], { encoding: 'utf8' });
  return { ffmpeg: r.status === 0, ffprobe: p.status === 0, line: (r.stdout || '').split('\n')[0]?.trim() };
}

function buildURL(port) {
  const params = new URLSearchParams({ render: '1' });
  if (args.film) params.set('film', String(args.film));
  if (args.style) params.set('style', String(args.style));
  if (args.engine) params.set('engine', String(args.engine));
  if (args.backend) params.set('backend', String(args.backend));
  if (args.w) params.set('w', String(args.w));
  if (args.h) params.set('h', String(args.h));
  if (args.fps) params.set('fps', String(args.fps));
  if (args.ao !== undefined) params.set('ao', String(args.ao));
  if (args.godrays !== undefined) params.set('godrays', String(args.godrays));
  if (args.adaptive) params.set('adaptive', '1');
  if (args['min-n']) params.set('minN', String(args['min-n']));
  return `http://127.0.0.1:${port}/index.html?${params.toString()}`;
}

async function launchBrowser() {
  const executablePath = findChromeExecutable();
  const angle = process.platform === 'darwin'
    ? ['--use-angle=metal']
    : process.platform === 'win32'
    ? ['--use-angle=d3d11']
    : [];
  const browser = await puppeteer.launch({
    headless: true,
    executablePath,
    args: [
      '--hide-scrollbars',
      '--force-color-profile=srgb',
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--disable-gpu-vsync',
      '--enable-unsafe-webgpu',
      '--run-all-compositor-stages-before-draw',
      ...angle,
    ],
  });
  return { browser, executablePath };
}

async function runVerify({ outFile, from, fps, nFrames, grabPNG, pageErrors, shaderErrors }) {
  const midIdx = Math.floor(nFrames / 2);
  const tMid = from + midIdx / fps;
  const tmpDir = path.join(path.dirname(outFile) || '.', '.verify_tmp');
  fs.mkdirSync(tmpDir, { recursive: true });
  const aPath = path.join(tmpDir, 'encoded_mid.png');
  const bPath = path.join(tmpDir, 'standalone_mid.png');

  const probeOut = spawnSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0', '-count_frames',
    '-show_entries', 'stream=nb_read_frames,width,height', '-of', 'json', outFile,
  ], { encoding: 'utf8' });
  const stream = JSON.parse(probeOut.stdout || '{}').streams?.[0] || {};
  const actualFrames = parseInt(stream.nb_read_frames || '0', 10);

  spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', outFile, '-vf', `select=eq(n\\,${midIdx})`, '-vframes', '1', aPath]);
  fs.writeFileSync(bPath, await grabPNG(tMid));
  const psnrRes = spawnSync('ffmpeg', ['-i', aPath, '-i', bPath, '-lavfi', 'psnr', '-f', 'null', '-'], { encoding: 'utf8' });
  const match = (psnrRes.stderr || '').match(/average:([0-9.]+|inf)/i);
  const psnrVal = match ? match[1] : 'unknown';
  fs.rmSync(tmpDir, { recursive: true, force: true });

  const frameOK = actualFrames === nFrames;
  const psnrNum = psnrVal === 'inf' ? 999 : parseFloat(psnrVal);
  const psnrOK = Number.isFinite(psnrNum) && psnrNum >= 36;
  const errOK = pageErrors.length === 0 && shaderErrors.length === 0;
  console.log(`VERIFY: frames=${actualFrames}/${nFrames} (${frameOK ? 'OK' : 'FAIL'}), seek-test PSNR=${psnrVal} dB (${psnrOK ? 'OK' : 'FAIL'}), errors=${pageErrors.length + shaderErrors.length}`);
  if (!frameOK || !psnrOK || !errOK) process.exitCode = 1;
}

// ---------- Multi-worker orchestrator ----------
const workers = Math.max(1, parseInt(args.workers || '1', 10));
if (args.video && workers > 1 && !args._worker) {
  const ffCheck = checkFFmpeg();
  if (!ffCheck.ffmpeg) {
    console.error('Error: ffmpeg not found in PATH.');
    process.exit(1);
  }
  const { browser } = await launchBrowser();
  let frameQueue = [];
  const server = http.createServer((req, res) => {
    const cleanUrl = decodeURIComponent(req.url.split('?')[0]);
    const p = path.resolve(ROOT, '.' + cleanUrl);
    if (!p.startsWith(ROOT + path.sep) && p !== ROOT) { res.writeHead(403); return res.end(); }
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const probePage = await browser.newPage();
  probePage.on('pageerror', (e) => console.error('[probe pageerror]', e.message));
  probePage.on('console', (m) => { if (m.type() === 'error') console.error('[probe error]', m.text()); });
  await probePage.setViewport({ width: +(args.w || 1920), height: +(args.h || 1080), deviceScaleFactor: 1 });
  await probePage.goto(buildURL(server.address().port), { waitUntil: 'load' });
  await probePage.waitForFunction('window.__ready === true', { timeout: 120000 });
  const meta = await probePage.evaluate(() => ({ total: window.total, W: window.W, H: window.H, FPS: window.FPS }));
  server.closeAllConnections?.(); server.close();
  await browser.close();

  const fps = +(args.fps || meta.FPS || 30);
  const from = +(args.from || 0);
  const to = +(args.to || meta.total);
  const totalFrames = Math.round((to - from) * fps);
  const outFile = String(args.out || 'out/final.mp4');
  const tmpDir = path.join(path.dirname(outFile) || '.', '.chunks_' + Date.now());
  fs.mkdirSync(tmpDir, { recursive: true });
  fs.mkdirSync(path.dirname(outFile) || '.', { recursive: true });

  const chunkSize = Math.ceil(totalFrames / workers);
  const chunks = [];
  for (let w = 0; w < workers; w++) {
    const f0 = w * chunkSize;
    const f1 = Math.min(totalFrames, (w + 1) * chunkSize);
    if (f0 >= f1) break;
    const cFrom = from + f0 / fps;
    const cTo = from + f1 / fps;
    const cOut = path.join(tmpDir, `chunk_${w}.mp4`);
    const childArgs = [
      process.argv[1], '--video', '--_worker=1', '--workers=1',
      `--from=${cFrom}`, `--to=${cTo}`, `--fps=${fps}`, `--out=${cOut}`,
    ];
    for (const [k, v] of Object.entries(args)) {
      if (!['video', 'workers', '_worker', 'from', 'to', 'out', 'audio', 'verify'].includes(k)) {
        childArgs.push(v === true ? `--${k}` : `--${k}=${v}`);
      }
    }
    chunks.push({ cOut, childArgs, frames: f1 - f0, w });
  }

  console.log(`Parallel render: ${totalFrames} frames across ${chunks.length} workers (${meta.W}x${meta.H} @ ${fps}fps)`);
  const t0 = Date.now();
  await Promise.all(chunks.map((ch) => new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ch.childArgs, { stdio: 'inherit' });
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`Worker ${ch.w} exited ${code}`))));
  })));

  const concatList = path.join(tmpDir, 'list.txt');
  fs.writeFileSync(concatList, chunks.map((c) => `file '${path.resolve(c.cOut).replace(/\\/g, '/')}'`).join('\n'));
  const ffArgs = ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', concatList];
  if (args.audio) ffArgs.push('-ss', String(from), '-i', String(args.audio), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest');
  else ffArgs.push('-c', 'copy');
  ffArgs.push('-movflags', '+faststart', outFile);
  const concatRes = spawnSync('ffmpeg', ffArgs, { stdio: 'inherit' });
  fs.rmSync(tmpDir, { recursive: true, force: true });
  if (concatRes.status !== 0) process.exit(concatRes.status || 1);
  console.log(`video -> ${outFile} (${totalFrames} frames across ${chunks.length} workers in ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  if (args.verify) {
    const { browser: vb } = await launchBrowser();
    const vs = http.createServer((req, res) => {
      const cleanUrl = decodeURIComponent(req.url.split('?')[0]);
      const p = path.resolve(ROOT, '.' + cleanUrl);
      if (!p.startsWith(ROOT + path.sep) && p !== ROOT) { res.writeHead(403); return res.end(); }
      if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(res);
    });
    await new Promise((r) => vs.listen(0, '127.0.0.1', r));
    const vp = await vb.newPage();
    await vp.setViewport({ width: meta.W, height: meta.H, deviceScaleFactor: 1 });
    await vp.goto(buildURL(vs.address().port), { waitUntil: 'load' });
    await vp.waitForFunction('window.__ready === true', { timeout: 120000 });
    const Nv = +(args.n || 16);
    await runVerify({
      outFile,
      from,
      fps,
      nFrames: totalFrames,
      grabPNG: async (t) => Buffer.from(await vp.evaluate(async (tt, nn) => {
        await window.renderAt(tt, nn);
        return document.getElementById('stage').toDataURL('image/png').split(',')[1];
      }, t, Nv), 'base64'),
      pageErrors: [],
      shaderErrors: [],
    });
    vs.closeAllConnections?.(); vs.close();
    await vb.close();
  }
  process.exit(process.exitCode || 0);
}

// ---------- Single-worker server + frame binary endpoint ----------
let onRawFrame = null;
const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/__frame') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const buf = Buffer.concat(chunks);
      const cb = onRawFrame;
      onRawFrame = null;
      if (cb) cb(buf);
      res.writeHead(200);
      res.end('ok');
    });
    return;
  }
  const cleanUrl = decodeURIComponent(req.url.split('?')[0]);
  const p = path.resolve(ROOT, '.' + cleanUrl);
  if (!p.startsWith(ROOT + path.sep) && p !== ROOT) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const ffCheck = checkFFmpeg();
if (!ffCheck.ffmpeg) {
  console.error('Error: ffmpeg not found in PATH.');
  process.exit(1);
}

const { browser, executablePath } = await launchBrowser();
const page = await browser.newPage();
const pageErrors = [];
const shaderErrors = [];
page.on('console', (m) => {
  if (['error', 'warning', 'warn'].includes(m.type())) {
    const txt = m.text();
    console.log('[page]', m.type(), txt);
    if (/shader error|webgl/i.test(txt)) shaderErrors.push(txt);
  }
});
page.on('pageerror', (e) => {
  console.log('[pageerror]', e.message);
  pageErrors.push(e.message);
});
page.on('response', (r) => {
  if (r.status() >= 400) console.log('[missing]', r.status(), r.url());
});

// Initial viewport before reading window.W / window.H
await page.setViewport({ width: +(args.w || 1920), height: +(args.h || 1080), deviceScaleFactor: 1 });
await page.goto(buildURL(port), { waitUntil: 'load' });
await page.waitForFunction('window.__ready === true', { timeout: 120000 });

const meta = await page.evaluate(async () => {
  const gl = document.createElement('canvas').getContext('webgl2');
  const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  let webgpu = false;
  if (navigator.gpu) {
    try { webgpu = Boolean(await navigator.gpu.requestAdapter()); } catch {}
  }
  return {
    gpu,
    webgpu,
    total: window.total,
    W: window.W || 1920,
    H: window.H || 1080,
    FPS: window.FPS || 30,
    hasRawReader: typeof window.__readRGBA === 'function',
  };
});

// Sync viewport dynamically to match window.W x window.H
await page.setViewport({ width: meta.W, height: meta.H, deviceScaleFactor: 1 });

console.log(`GPU: ${meta.gpu}${/swiftshader|llvmpipe|software/i.test(meta.gpu) ? ' <- software rendering (use --n=4)' : ''}`);
if (args.check) {
  console.log('Pre-flight check:');
  console.log('  Node:', process.version);
  console.log('  FFmpeg:', ffCheck.line || 'ok', '| FFprobe:', ffCheck.ffprobe ? 'ok' : 'missing');
  console.log('  Browser:', executablePath || 'puppeteer-default');
  console.log('  WebGPU adapter:', meta.webgpu ? 'available' : 'unavailable (WebGL2 active)');
  console.log('  Resolution:', `${meta.W}x${meta.H} @ ${meta.FPS}fps, total=${meta.total}s`);
  console.log('  Raw RGBA pipe:', meta.hasRawReader ? 'ready' : 'png-fallback');
  console.log('  Errors:', pageErrors.length + shaderErrors.length);
  server.closeAllConnections?.(); server.close();
  await browser.close();
  process.exit(pageErrors.length ? 1 : 0);
}

const N = +(args.n || 16);
const pipeMode = args.pipe || (meta.hasRawReader ? 'raw' : 'png');

const grabPNG = async (t, nOverride = N) => Buffer.from(
  await page.evaluate(async (tt, nn) => {
    await window.renderAt(tt, nn);
    return document.getElementById('stage').toDataURL('image/png').split(',')[1];
  }, t, nOverride),
  'base64',
);

const grabRawRGBA = async (t, nOverride = N) => {
  const wait = new Promise((resolve) => { onRawFrame = resolve; });
  await page.evaluate(async (tt, nn, p) => {
    await window.renderAt(tt, nn);
    const rgba = window.__readRGBA();
    await fetch(`http://127.0.0.1:${p}/__frame`, { method: 'POST', body: rgba });
  }, t, nOverride, port);
  return wait;
};

if (args.stills) {
  const out = String(args.out || 'stills');
  fs.mkdirSync(out, { recursive: true });
  for (const s of String(args.stills).split(',')) {
    const t = parseFloat(s), t0 = Date.now();
    const f = path.join(out, `t${t.toFixed(3).padStart(7, '0')}.png`);
    fs.writeFileSync(f, await grabPNG(t));
    console.log('still ->', f, `${((Date.now() - t0) / 1000).toFixed(2)} s`);
  }
} else if (args.sheet) {
  // Labeled 3x2 contact sheet rendered directly via an offscreen browser canvas
  const outSheet = String(args.sheet);
  fs.mkdirSync(path.dirname(outSheet) || '.', { recursive: true });
  const times = args.stills
    ? String(args.stills).split(',').map(Number)
    : Array.from({ length: 6 }, (_, i) => +((meta.total * (i + 0.5)) / 6).toFixed(3));
  const pngB64 = await page.evaluate(async (ts, nn, styleLabel) => {
    const cols = 3, rows = Math.ceil(ts.length / cols);
    const cw = 640, ch = Math.round((640 * window.H) / window.W);
    const sheet = Object.assign(document.createElement('canvas'), { width: cw * cols, height: ch * rows });
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    const stage = document.getElementById('stage');
    for (let idx = 0; idx < ts.length; idx++) {
      const t = ts[idx];
      await window.renderAt(t, nn);
      const x = (idx % cols) * cw, y = Math.floor(idx / cols) * ch;
      ctx.drawImage(stage, x, y, cw, ch);
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(x + 10, y + 10, 195, 28);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(`t=${t.toFixed(2)}s [${styleLabel}]`, x + 18, y + 30);
    }
    return sheet.toDataURL('image/png').split(',')[1];
  }, times, N, String(args.style || 'lit'));
  fs.writeFileSync(outSheet, Buffer.from(pngB64, 'base64'));
  console.log('sheet ->', outSheet, `(${times.length} stills)`);
} else if (args.video) {
  const fps = +(args.fps || meta.FPS || 30);
  const from = +(args.from || 0);
  const to = +(args.to || meta.total);
  const nFrames = Math.round((to - from) * fps);
  const outFile = String(args.out || 'out/final.mp4');
  fs.mkdirSync(path.dirname(outFile) || '.', { recursive: true });

  const audioArgs = args.audio ? ['-ss', String(from), '-i', String(args.audio)] : [];
  const inputFmt = pipeMode === 'raw'
    ? ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${meta.W}x${meta.H}`, '-framerate', String(fps), '-i', '-']
    : ['-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-'];

  const vfArgs = pipeMode === 'raw' ? ['-vf', 'vflip'] : [];
  const ff = spawn('ffmpeg', [
    '-y', '-v', 'error', ...inputFmt, ...audioArgs,
    ...vfArgs,
    '-map', '0:v', ...(args.audio ? ['-map', '1:a', '-c:a', 'aac', '-b:a', '256k', '-shortest'] : []),
    '-c:v', 'libx264', '-preset', String(args.preset || 'slow'), '-crf', String(args.crf || 16),
    '-pix_fmt', 'yuv420p', '-profile:v', 'high',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-movflags', '+faststart', outFile,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });

  const t0 = Date.now();
  for (let i = 0; i < nFrames; i++) {
    const t = from + i / fps;
    const buf = pipeMode === 'raw' ? await grabRawRGBA(t) : await grabPNG(t);
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 30 === 0 && i) {
      const s = (Date.now() - t0) / 1000;
      console.log(`frame ${i}/${nFrames} (${pipeMode})  ${s.toFixed(1)}s, ~${(((nFrames - i) * s) / i).toFixed(0)}s left`);
    }
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  console.log(`video -> ${outFile} (${nFrames} frames via ${pipeMode} in ${((Date.now() - t0) / 1000).toFixed(1)}s)`);

  if (args.verify) {
    await runVerify({ outFile, from, fps, nFrames, grabPNG, pageErrors, shaderErrors });
  }
} else {
  console.log('Usage: node render.mjs [--check | --stills=0.5,2.5 | --sheet=out/sheet.png | --video] [--pipe=raw|png] [--workers=N] [--engine=raster|pathtracer|webgpu] [--style=...] [--verify]');
}

server.closeAllConnections?.();
server.close();
await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 8000))]);
try { browser.process()?.kill('SIGKILL'); } catch {}
process.exit(process.exitCode || 0);
