/**
 * render_kaggle.cjs — A8/U-01: the WORKING Kaggle render entry (free tools,
 * CPU only, one command, YouTube-ready MP4 with voice + music).
 *
 * `tools/kaggle_render.mjs` ships two production bugs this file replaces:
 *   1. it crashes on Node >= 20 (ERR_AMBIGUOUS_MODULE_SYNTAX — top-level
 *      await + bare `require` in one ESM file);
 *   2. its MP4 has NO audio track, and its karaoke captions run on a
 *      synthetic word estimator instead of the repo's own 153 real TTS clips.
 *
 * This CJS entry:
 *   - compiles the engine once (same tsc invocation the .mjs used);
 *   - builds the timeline from the REAL TTS manifest (captions word-synced
 *     to the real voice);
 *   - mixes the real voice clips + the repo's own beds (tools/build_voice.cjs);
 *   - draws frames and pipes them to ffmpeg WITH the audio muxed.
 *
 * Kaggle (one notebook cell):
 *   !git clone https://github.com/Manoj46-boos/K-SHAPPED-ECONOMY
 *   %cd K-SHAPPED-ECONOMY
 *   !npm install --no-save canvas typescript@5.6.3 ffmpeg-static
 *   !node tools/render_kaggle.cjs --out /kaggle/working/k-shaped-economy.mp4
 *   !pip -q install huggingface_hub && python tools/upload_hf.py \
 *        /kaggle/working/k-shaped-economy.mp4 YOUR_USER/k-shaped-economy
 *
 * --start/--end render a span (ms) for quick checks. Full film ≈ 35k frames
 * at 1080p/30 ≈ 3.5–5 h on a Kaggle CPU session.
 */
const path = require('node:path');
const fs = require('node:fs');
const { execSync, spawn } = require('node:child_process');

const REPO = process.env.REPO || path.resolve(__dirname, '..');
const BUILD = path.join(REPO, '.kaggle-build');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const flag = (n) => process.argv.includes('--' + n);

// 1) compile the engine once (the repo ships "type": "module" — the CJS
//    build dir gets its own marker, the fix the last commit started)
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
  fs.writeFileSync(path.join(BUILD, 'package.json'), JSON.stringify({ type: 'commonjs' }));
}

const { createCanvas, registerFont } = require(path.join(REPO, 'node_modules', 'canvas'));
const req = (m) => require(path.join(BUILD, m + '.js'));

for (const [f, fam, w] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public/fonts', f), { family: fam, weight: String(w) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { buildTimeline } = req('timeline');
const { drawFrame } = req('director');
const { SCRIPT } = req('script-data');
const { splitSentences } = req('easing');
const { manifestFromScript } = require(path.join(REPO, 'tools', 'real_manifest.cjs'));

// 2) REAL manifest — sentence-TEXT matched against the cached clips
function loadRealManifest() {
  const { lines, matched, estimated } = manifestFromScript(REPO, SCRIPT, splitSentences);
  console.log(`real manifest: ${matched} matched clips + ${estimated} estimated`);
  return { lines };
}
const FPS = 30;
const tl = buildTimeline(loadRealManifest(), FPS);
console.log(`A8/U-01 timeline (REAL TTS): ${(tl.durationMs / 60000).toFixed(2)} min · ${tl.beats.length} beats`);

const H = Number(arg('height', 1080));
const W = Math.round((H * 1920) / 1080);
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';
const OPTS = {
  captions: 'karaoke', channelName: 'The Data Desk',
  nextVideoTitle: 'The 7 Companies That ARE the Market',
  watermark: true, progressBar: true,
};

const out = arg('out', '/kaggle/working/k-shaped-economy.mp4');
const start = Number(arg('start', 0));
const end = Math.min(Number(arg('end', tl.durationMs)), tl.durationMs);

// 3) audio mix (skip for span previews unless --audio)
let audioFile = null;
if (flag('audio') || (start === 0 && end >= tl.durationMs - 1000)) {
  audioFile = arg('audio-out', path.join(path.dirname(out), 'audio-mix.wav'));
  console.log('building audio mix (voice + beds)…');
  execSync(`node ${JSON.stringify(path.join(REPO, 'tools/build_voice.cjs'))}`,
    { stdio: 'inherit', cwd: REPO, env: { ...process.env, REPO, OUT: audioFile } });
}

const ff = process.env.FFMPEG_PATH || 'ffmpeg';
const args = ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-'];
if (audioFile) args.push('-i', audioFile);
args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p');
if (audioFile) args.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
args.push('-movflags', '+faststart', out);
const proc = spawn(ff, args, { stdio: ['pipe', 'inherit', 'inherit'] });

const total = Math.ceil((end - start) / (1000 / FPS));
let n = 0;
const t0 = Date.now();
(async () => {
  for (let t = start; t < end; t += 1000 / FPS) {
    drawFrame(ctx, tl, t, OPTS);
    const buf = canvas.toBuffer('image/png');
    if (!proc.stdin.write(buf)) await new Promise((r) => proc.stdin.once('drain', r));
    n++;
    if (n % 240 === 0) console.log(`${n}/${total} · ${(n / ((Date.now() - t0) / 1000)).toFixed(1)} f/s`);
  }
  proc.stdin.end();
  await new Promise((r) => proc.on('close', r));
  console.log(`done ${n} frames → ${out}${audioFile ? ' (with voice + music)' : ' (silent preview span)'}`);
})();
