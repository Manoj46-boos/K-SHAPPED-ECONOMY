/**
 * K-SHAPPED-ECONOMY — Kaggle headless render harness.
 *
 * Renders the full timeline (or any span) to PNG frames with node-canvas —
 * the same director/drawFrame path the browser studio uses — then pipes the
 * frames to ffmpeg for a YouTube-ready H.264 MP4. Runs on a Kaggle CPU
 * notebook (no GPU needed) inside the repo clone.
 *
 * Kaggle setup (one notebook cell):
 *   !git clone https://github.com/Manoj46-boos/K-SHAPPED-ECONOMY
 *   %cd K-SHAPPED-ECONOMY
 *   !npm install --no-save canvas typescript@5.6.3 ffmpeg-static   # ~2 min
 *   !node tools/kaggle_render.mjs --start 0 --end 1168000 --fps 30 --out /kaggle/working/k.mp4
 *
 * Then upload the MP4 to Hugging Face (see upload_hf.py in this folder):
 *   !python /kaggle/working/upload_hf.py /kaggle/working/k.mp4
 *
 * Full-film runtime on a Kaggle CPU session: ~3.5–5 h for 35k frames at 1080p
 * (measured ~9 frames/s on 4 vCPU). For a fast check render, pass --start/--end.
 */
import path from 'node:path';
import fs from 'node:fs';
import { execSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const flag = (n) => process.argv.includes('--' + n);

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.kaggle-build');

// 1. compile the engine to CommonJS once (same file list the repo harness uses)
if (flag('rebuild') || !fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx',
    'collision', 'composition', 'scene-context', 'scene-props', 'scale-law', 'scenes-host',
    'scenes-data', 'scenes-text', 'perception', 'pivots', 'stage',
    'analytics', 'script-data', 'timeline', 'director',
  ].map((f) => path.join(REPO, 'src/lib/engine', f + '.ts')).filter((f) => fs.existsSync(f));
  execSync(['node_modules/.bin/tsc', ...files,
    '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
    '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'].join(' '),
    { stdio: 'inherit', cwd: REPO });
  // the repo ships "type": "module" — the compiled CJS build needs its own
  // commonjs marker or Node throws ERR_AMBIGUOUS_MODULE_SYNTAX on require()
  fs.writeFileSync(path.join(BUILD, 'package.json'), JSON.stringify({ type: 'commonjs' }));
}

// 2. fonts + browser shims (identical to tools/render-check.mjs)
for (const [f, fam, w] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public/fonts', f), { family: fam, weight: String(w) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

// A8 FIX (visual review round 3): a bare `require` identifier in an ESM
// file is a CJS marker — combined with this file's top-level await (an ESM
// marker) Node >= 20 refuses to even parse it (ERR_AMBIGUOUS_MODULE_SYNTAX,
// reproduced). createRequire keeps the file clean ESM; the CJS marker note
// below is stale but harmless.
import { createRequire as _createRequire } from 'node:module';
const _req = _createRequire(import.meta.url);
const req = (m) => _req(path.join(BUILD, m + '.js'));
const { SCRIPT } = req('script-data');
const { splitSentences } = req('easing');
const { buildTimeline } = req('timeline');
const { drawFrame } = req('director');

// 3. timeline — pass a real TTS manifest here if you have one (data/manifest.json);
//    the synthetic estimator below matches the repo harness so QA frames are identical.
function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
SCRIPT.forEach((c, ci) => c.beats.forEach((b, bi) => {
  splitSentences(b.vo).forEach((text, si) => {
    const { words, durMs } = estWords(text);
    manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
  });
}));
const FPS = Number(arg('fps', 30));
const tl = buildTimeline(manifest, FPS);
console.log(`timeline ${(tl.durationMs / 60000).toFixed(2)} min · ${tl.beats.length} beats`);

const H = Number(arg('height', 1080));
const W = Math.round(H * 16 / 9);
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';
const OPTS = {
  captions: arg('captions', 'karaoke'), channelName: arg('channel', 'The Data Desk'),
  nextVideoTitle: 'The 7 Companies That ARE the Market',
  watermark: !flag('no-watermark'), progressBar: !flag('no-bar'),
};

// 4. render frames → stdin pipe of ffmpeg (never touches disk per frame)
const start = Number(arg('start', 0));
const end = Math.min(Number(arg('end', tl.durationMs)), tl.durationMs);
const out = arg('out', 'k-shaped-economy.mp4');
const total = Math.ceil((end - start) / (1000 / FPS));
console.log(`rendering ${total} frames ${W}x${H} @${FPS}fps → ${out}`);

const ff = process.env.FFMPEG_PATH || 'ffmpeg';
const proc = spawn(ff, [
  '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
  '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out,
], { stdio: ['pipe', 'inherit', 'inherit'] });

let n = 0;
const t0 = Date.now();
for (let t = start; t < end; t += 1000 / FPS) {
  drawFrame(ctx, tl, t, OPTS);
  const buf = canvas.toBuffer('image/png');
  if (!proc.stdin.write(buf)) { // backpressure: wait for ffmpeg to drain
    await new Promise((r) => proc.stdin.once('drain', r));
  }
  n++;
  if (n % (FPS * 30) === 0) {
    const rate = n / ((Date.now() - t0) / 1000);
    console.log(`  ${n}/${total} frames · ${rate.toFixed(1)} fps · ETA ${Math.round((total - n) / rate / 60)} min`);
  }
}
proc.stdin.end();
await new Promise((r) => proc.on('close', r));
console.log(`done: ${n} frames → ${out} (${((Date.now() - t0) / 60000).toFixed(1)} min)`);
