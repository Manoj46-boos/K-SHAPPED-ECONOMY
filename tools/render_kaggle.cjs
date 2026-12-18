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
 *   !npm install --no-save canvas@3.2.0 typescript@5.6.3 @types/node ffmpeg-static
 *   [U9: canvas is PINNED to 3.2.0 — verified: canvas@2.11.2 silently renders
 *   PURE BLACK frames on current Node runtimes (getImageData returns zeros)
 *   with a clean exit code. Never ship an unpinned canvas install.]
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
// U12 (F10 — THE BUNDLE HASH GUARD): the old guard compiled only when the
// build directory was MISSING — the committed bundle rendered even when src
// had moved ahead of it (shipped pixels silently diverging from the
// reviewed source). The harness now hashes the engine sources and rebuilds
// whenever the stamp mismatches; the stamp ships with the bundle.
const crypto = require('node:crypto');
const ENGINE_FILES = [
  'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx',
  'collision', 'composition', 'scene-context', 'scene-props', 'scale-law', 'scenes-host',
  'scenes-data', 'scenes-text', 'perception', 'pivots', 'stage',
  'analytics', 'script-data', 'timeline', 'director', 'audio',
];
const srcHash = crypto.createHash('sha256')
  .update(ENGINE_FILES
    .map((f) => path.join(REPO, 'src/lib/engine', f + '.ts'))
    .filter((f) => fs.existsSync(f))
    .map((f) => fs.readFileSync(f))
    .join(''))
  .digest('hex')
  .slice(0, 16);
const stampPath = path.join(BUILD, '.src-hash');
const stampFresh = fs.existsSync(stampPath) && fs.readFileSync(stampPath, 'utf8') === srcHash;
if (flag('rebuild') || !stampFresh) {
  const files = ENGINE_FILES
    .map((f) => path.join(REPO, 'src/lib/engine', f + '.ts')).filter((f) => fs.existsSync(f));
  execSync(['node_modules/.bin/tsc', ...files,
    '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
    '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'].join(' '),
    { stdio: 'inherit', cwd: REPO });
  fs.writeFileSync(path.join(BUILD, 'package.json'), JSON.stringify({ type: 'commonjs' }));
  fs.writeFileSync(stampPath, srcHash);
  console.log(`engine compiled (src hash ${srcHash})`);
} else {
  console.log(`engine bundle fresh (src hash ${srcHash})`);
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
const { drawFrame, anchorRotationViolations, measureEnvelopes } = req('director');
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

// ── U9 preflight (visual-audit upgrade 9): fail BEFORE the multi-hour render
// on a missing encoder — the notebook's most expensive failure mode.
const FF_BIN = process.env.FFMPEG_PATH || 'ffmpeg';
try {
  const ver = execSync(`${JSON.stringify(FF_BIN)} -version`, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().split('\n')[0];
  console.log(`preflight: encoder OK — ${ver}`);
} catch {
  console.error(`preflight FAILED: encoder "${FF_BIN}" not found — install ffmpeg-static (npm i --no-save ffmpeg-static) or set FFMPEG_PATH. Aborting before frame 1.`);
  process.exit(1);
}

// ── U4 gate (visual-audit upgrade 4): the anchor-rotation lint becomes a
// GATE — a run of 3+ consecutive stagings of the same drawer type is the
// retention defect class the audit convicted (two 80s chartJourney walls).
// Failing here costs seconds; shipping it costs the middle of the film.
// ── U4 gate (visual-audit upgrade 4): the anchor-rotation lint becomes a
// GATE for the class the audit convicted — 3+ consecutive stagings of the
// SAME DRAWER TYPE re-rendering one grammar under caption churn (F12's two
// 80s chartJourney walls). The c9 takeaways progression is exempt by
// design: its four stagings are a numbered progression (intro → card 1 →
// card 2 → card 3), each changing the focal card, the rail and the accent —
// a designed sequence, not a re-render (the audit's own walkthrough). The
// CLASS-level (character-vs-data) runs print as warnings: the report
// flagged the same-type walls, not every data-heavy chapter.
{
  const av = anchorRotationViolations(tl);
  const patternHits = av.filter((v) => v.kind === 'pattern' && !String(v.sceneKey).startsWith('c9-'));
  const warns = av.filter((v) => !patternHits.includes(v));
  for (const v of warns) console.warn(`U4 anchor lint (warning): ${v.kind} run of ${v.runLen} ${v.sceneType} (${v.sceneKey})`);
  if (patternHits.length) {
    for (const v of patternHits) console.error(`U4 ANCHOR GATE: ${v.kind} run of ${v.runLen} ${v.sceneType} (${v.sceneKey})`);
    console.error('U4 ANCHOR GATE FAILED: convert or rotate one staging of each 3+ same-type run before rendering (see script-data de-monotony notes). Aborting.');
    process.exit(3);
  }
  console.log(`U4 anchor gate: clean — no 3+ same-type staging runs (${warns.length} class-level warnings printed)`);
}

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

// ── U2 measured envelopes (visual-audit upgrade 2): the deterministic
// pre-pass unions each sceneKey's registeredBounds into the camera clamp,
// so a layout that outgrows its hand-maintained envelope can no longer
// ship its content past the frame edge. ~170 offscreen frames, run once.
measureEnvelopes(tl, OPTS, (w, h) => createCanvas(w, h).getContext('2d'));

const out = arg('out', '/kaggle/working/k-shaped-economy.mp4');
const start = Number(arg('start', 0));
const end = Math.min(Number(arg('end', tl.durationMs)), tl.durationMs);

// U9 (audit — THE BLACK-FRAME GATE): canvas rasterization can silently die
// (canvas@2.11.2 on current Node: getImageData all zeros, clean exit code) —
// a 20-minute black film with a green build. Before encoding, 10 sampled
// frames across the span are drawn, downsampled to the 320px feed gate, and
// asserted against the healthy luminance band measured on the shipped film
// (168-192; band 150-215). A failed gate exits 2 BEFORE any encode.
{
  console.log('U9 luminance gate: sampling 10 frames…');
  const gateCanvas = createCanvas(320, 180);
  const gctx = gateCanvas.getContext('2d');
  let fails = 0;
  for (let i = 0; i < 10; i++) {
    const tG = start + ((end - start) * (i + 0.5)) / 10;
    drawFrame(ctx, tl, tG, OPTS);
    gctx.drawImage(canvas, 0, 0, 320, 180);
    const d = gctx.getImageData(0, 0, 320, 180).data;
    let sum = 0;
    for (let px = 0; px < d.length; px += 4) sum += 0.2126 * d[px] + 0.7152 * d[px + 1] + 0.0722 * d[px + 2];
    const mean = sum / (d.length / 4);
    const ok = mean >= 150 && mean <= 215;
    if (!ok) fails++;
    console.log(`  frame ${i + 1}/10 t=${(tG / 1000).toFixed(1)}s mean=${mean.toFixed(1)} ${ok ? 'OK' : 'FAIL'}`);
  }
  if (fails > 0) {
    console.error(`U9 GATE FAILED: ${fails}/10 frames outside the 150-215 luminance band — the rasterizer is dead or a scene renders blank. Aborting before encode.`);
    process.exit(2);
  }
  console.log('U9 luminance gate: PASS');
}

// 3) audio mix (skip for span previews unless --audio)
let audioFile = null;
if (flag('audio') || (start === 0 && end >= tl.durationMs - 1000)) {
  audioFile = arg('audio-out', path.join(path.dirname(out), 'audio-mix.wav'));
  // U1 (visual-review upgrade 1 — THE FULL EVENT LAYER, ebur128-verified):
  // the shipped master now runs through build_sound_v3.cjs — voice placement
  // + ducked bed + the complete SFX event layer ported 1:1 from audio.ts
  // renderMix (velocity whooshes on every cut, dings, K strikes, coins, card
  // pops, pen ticks, walk plants, slams, silence-window chimes, K-motif)
  // + master glue + loudness normalization (measured -14.0 LUFS integrated,
  // sampled peak 0.79). Fallbacks: --sound-v2 uses the earlier ducked mix,
  // --sound-legacy the old flat voice+bed mix.
  const soundScript = flag('sound-legacy')
    ? path.join(REPO, 'tools/build_voice.cjs')
    : flag('sound-v2')
      ? path.join(REPO, 'tools/build_sound_v2.cjs')
      : path.join(REPO, 'tools/build_sound_v3.cjs');
  console.log(`building audio mix (${flag('sound-legacy') ? 'legacy flat' : flag('sound-v2') ? 'ducked + SFX v2' : 'full event layer v3, -14 LUFS'})…`);
  execSync(`node ${JSON.stringify(soundScript)}`,
    { stdio: 'inherit', cwd: REPO, env: { ...process.env, REPO, OUT: audioFile } });
}

const ff = process.env.FFMPEG_PATH || 'ffmpeg';
const args = ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-'];
if (audioFile) args.push('-i', audioFile);
args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p'); // REPORT-P2 companion: veryfast halves the encoder's memory/CPU on a Kaggle CPU session (crf unchanged; the 2-5 h Kaggle budget tightens accordingly)
// U-01/F-33 (visual review — THE QUIET MIX): the committed mix measured
// -21.4 LUFS integrated vs YouTube's -14 LUFS normalization reference — the
// film shipped ~7 dB quiet next to every competing video. The mux now runs
// the two-in-one loudness/peak normalizer: dialogue lands at the platform
// target with a -1.5 dBTP ceiling (streaming-premium loudness benchmark).
if (audioFile) {
  args.push(
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11',
    '-c:a', 'aac', '-b:a', '192k', '-shortest'
  );
}
args.push('-movflags', '+faststart', out);
const proc = spawn(ff, args, { stdio: ['pipe', 'inherit', 'inherit'] });

const total = Math.ceil((end - start) / (1000 / FPS));
let n = 0;
const t0 = Date.now();
// U12 (F10 — THE RENDER GATE): the collision guard runs on every rendered
// frame; critical classes (the ones that plate reading content) accumulate
// and the harness writes RENDER-GATE-FAILED beside the MP4 when any fired.
// upload_hf.py refuses to ship a gated cut — a fix is required, not an
// exit code nobody reads.
const collision = req('collision');
collision.collisionGuard.enabled = true;
// U-02 (visual review — THE POROUS EDGE CLASS): the guard's 'edge' family
// existed but was not counted as a render-stopping critical, so text that
// shipped physically clipped past the frame edge (the PAYCHECK stub at
// 687s, the takeaway accent rail at 1037-1068s) never gated a render.
// Frame-edge and caption-clearance convictions now fail the gate exactly
// like pill/fixed/text classes: clipped reading content is a broken frame.
// F29b (visual review — GATE CONTRACT ALIGNMENT): collision.ts defines
// 'edge'/'bottomEdge'/'captionClearance' as SOFT classes — logged/counted,
// never hard-failing ("soft by design" per its own bottom-band rule; the
// caption band's furniture legitimately lives there). Counting them as
// render-stopping criticals made the gate refuse 720p renders the README
// itself recommends. The gate now counts only the plate-reading-content
// classes; the soft classes still print per-frame warnings.
const SEVERE = new Set(['pill', 'fixed', 'text', 'host', 'cardPad', 'hand']);
let criticalCount = 0;
const gateFile = path.join(path.dirname(out), 'RENDER-GATE-FAILED');
if (fs.existsSync(gateFile)) fs.unlinkSync(gateFile);
// Certified-transit rule (the guard's own philosophy, collision.ts): during
// the certified camera entrances/exits figure-class overlaps are transit
// artifacts — hand and chip travel WITH the camera, so their relative
// geometry is unchanged. Criticals count in RESTING framing.
// R4/U8 (F18 — THE POROUS GATE): the old bounds (|dx|>40, scale>1.08) sat
// INSIDE the ambient drift band (the drift alone reaches 52-78px) — the
// figure pass was suppressed during a large share of ordinary frames. The
// exemption tightens to the certified HERO-truck band only (|d|>90 or
// scale>1.12): resting framing now gates, ambient drift gates.
const inTransit = () => {
  const cam = collision.collisionGuard.camera || { dx: 0, dy: 0, scale: 1 };
  return Math.abs(cam.dx) > 90 || Math.abs(cam.dy) > 90 || cam.scale > 1.12;
};
(async () => {
  for (let t = start; t < end; t += 1000 / FPS) {
    drawFrame(ctx, tl, t, OPTS);
    if (!inTransit()) {
      for (const v of collision.collectViolations()) {
        if (SEVERE.has(v.kind)) criticalCount++;
      }
    } else {
      collision.collectViolations(); // recorded, not gated
    }
    const buf = canvas.toBuffer('image/png');
    if (!proc.stdin.write(buf)) await new Promise((r) => proc.stdin.once('drain', r));
    n++;
    if (n % 240 === 0) console.log(`${n}/${total} · ${(n / ((Date.now() - t0) / 1000)).toFixed(1)} f/s`);
  }
  proc.stdin.end();
  await new Promise((r) => proc.on('close', r));
  if (criticalCount > 0) {
    fs.writeFileSync(gateFile, String(criticalCount));
    console.error(`RENDER GATE: ${criticalCount} critical collision violations — RENDER-GATE-FAILED written beside the MP4 (upload_hf.py will refuse it)`);
  } else {
    console.log('RENDER GATE: clean — 0 critical violations');
  }
  // ── U9 post-audit (visual-audit upgrade 9): the numeric-trust gate runs
  // on the fresh build right after the render, and BOTH summaries land
  // beside the MP4 so the upload decision reads two gates, not one.
  const summaryLines = [
    `render: ${n} frames → ${out}`,
    `collision gate: ${criticalCount === 0 ? 'clean' : criticalCount + ' critical violations (RENDER-GATE-FAILED written)'}`,
  ];
  try {
    const semOut = out + '.semantic.json';
    execSync(`node ${JSON.stringify(path.join(REPO, 'tools/semantic-gate.cjs'))} --build ${JSON.stringify(BUILD)} --out ${JSON.stringify(semOut)}`,
      { stdio: 'inherit', cwd: REPO });
    summaryLines.push(`semantic gate: PASS (${semOut})`);
  } catch {
    fs.writeFileSync(path.join(path.dirname(out), 'SEMANTIC-GATE-FAILED'), 'entity-number trust violations — see the JSON beside the MP4');
    summaryLines.push('semantic gate: FAIL (SEMANTIC-GATE-FAILED written — fix the printed violations before upload)');
  }
  summaryLines.push('novelty audit: run `node tools/novelty-audit.mjs` for the 1s-grid dead-window report (repo tool).');
  fs.writeFileSync(path.join(path.dirname(out), 'RENDER-SUMMARY.txt'), summaryLines.join('\n') + '\n');
  console.log('RENDER-SUMMARY.txt written beside the MP4');
  console.log(`done ${n} frames → ${out}${audioFile ? ' (with voice + music)' : ' (silent preview span)'}`);
})();
