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
 *   [DEPRECATED — crashes on Node >= 20 (ERR_AMBIGUOUS_MODULE_SYNTAX).]
 *   Use tools/render_kaggle.cjs below. Kept only for the browser-studio parity check.
 *   !npm install --no-save canvas@3.2.0 typescript@5.6.3 @types/node ffmpeg-static   # ~2 min
 *   !node tools/kaggle_render.mjs --start 0 --end 1168000 --fps 30 --out /kaggle/working/k.mp4
 *
 * Then upload the MP4 to Hugging Face (see upload_hf.py in this folder):
 *   !python /kaggle/working/upload_hf.py /kaggle/working/k.mp4
 *
 * Full-film runtime (35k frames at 1080p, the 19.7-min film): a measured pass
 * on this repo runs ~50x realtime on a fast 16-core sandbox (~11–20 min); a
 * Kaggle 4-vCPU session is slower — budget ~2–5 h. For a fast check render,
 * pass --start/--end.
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
// REPORT-P1 (ONE RENDER PATH): this harness previously rebuilt only when the
// bundle was MISSING, so a fresh clone rendered the committed (stale)
// .kaggle-build bundle instead of the audited src — shipped pixels diverging
// from the source. The same sha256 src-hash guard render_kaggle.cjs uses now
// governs here too: the bundle rebuilds whenever the engine sources move.
import crypto from 'node:crypto';
const ENGINE_FILES = [
  'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx',
  'collision', 'composition', 'scene-context', 'scene-props', 'scale-law', 'scenes-host',
  'scenes-data', 'scenes-text', 'perception', 'pivots', 'stage',
  'analytics', 'beat-tone', 'script-data', 'timeline', 'director', 'audio',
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
if (flag('rebuild') || !stampFresh || !fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'effects', 'particles', 'stickman', 'stickman-v2', 'charts', 'textfx',
    'collision', 'composition', 'scene-context', 'scene-props', 'scale-law', 'scenes-host',
    'scenes-data', 'scenes-text', 'perception', 'pivots', 'stage',
    'analytics', 'script-data', 'timeline', 'director', 'audio',
  ].map((f) => path.join(REPO, 'src/lib/engine', f + '.ts')).filter((f) => fs.existsSync(f));
  execSync(['node_modules/.bin/tsc', ...files,
    '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
    '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'].join(' '),
    { stdio: 'inherit', cwd: REPO });
  // the repo ships "type": "module" — the compiled CJS build needs its own
  // commonjs marker or Node throws ERR_AMBIGUOUS_MODULE_SYNTAX on require()
  fs.writeFileSync(path.join(BUILD, 'package.json'), JSON.stringify({ type: 'commonjs' }));
  fs.writeFileSync(stampPath, srcHash);
  console.log(`engine compiled (src hash ${srcHash})`);
} else {
  console.log(`engine bundle fresh (src hash ${srcHash})`);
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
// R3 (F30): THE SAFETY NET IS PLUGGED IN HERE — the studio path never enables
// the collision guard (enabled defaults false, src/lib/engine/collision.ts),
// so the headless production render is where it must be ON. drawFrame resets
// and fills the guard registries per frame when enabled; the harness reads
// collectViolations() after each frame.
const collision = req('collision');
collision.collisionGuard.enabled = true;

// 3. timeline — U9 (audit report): use the REAL TTS manifest when the cache
//    is present (.render-assets/tts — 151 clips keyed by sentence text via
//    tools/real_manifest.cjs), so the headless cut matches the studio cut's
//    durations, word timings and captions. Falls back to the synthetic
//    estimator on fresh clones without the cache (with a loud warning).
let manifest;
{
  const { manifestFromScript } = _req(path.join(REPO, 'tools', 'real_manifest.cjs'));
  const { SCRIPT: _S, splitSentences: _sp } = { SCRIPT, splitSentences };
  try {
    const real = manifestFromScript(REPO, SCRIPT, splitSentences);
    if (real.matched >= 100) {
      manifest = { lines: real.lines };
      console.log(`REAL TTS manifest: ${real.matched} matched clips, ${real.estimated} estimated (synthetic fallback)`);
    } else {
      throw new Error(`only ${real.matched} cached clips matched`);
    }
  } catch (e) {
    console.log(`WARNING: real TTS manifest unavailable (${e.message}) — using the synthetic estimator`);
    manifest = { lines: {} };
  }
}
if (!manifest.lines || !Object.keys(manifest.lines).length) {
  function estWords(text) {
    const words = text.split(/\s+/).filter(Boolean);
    const out = []; let t = 0;
    for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
    return { words: out, durMs: Math.round(t) };
  }
  SCRIPT.forEach((c, ci) => c.beats.forEach((b, bi) => {
    splitSentences(b.vo).forEach((text, si) => {
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  }));
}
const FPS = Number(arg('fps', 30));
const tl = buildTimeline(manifest, FPS);
console.log(`timeline ${(tl.durationMs / 60000).toFixed(2)} min · ${tl.beats.length} beats`);

const H = Number(arg('height', 1080));
// U1 (audit flaw 20 — THE DESIGN-GRID CONTRACT): the engine composes on the
// 1920x1080 design grid; the harness ALWAYS renders at 1920x1080 and lets
// ffmpeg downscale when a smaller output was requested (--height 720 no
// longer renders a 1280x720 canvas — that path shipped stub charts,
// overprinted stat rows and head-cropped walkers before the fix).
const RENDER_H = 1080;
const RENDER_W = 1920;
const canvas = createCanvas(RENDER_W, RENDER_H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';
const OUT_H = (H === 1080 || H === 720 || H === 540) ? H : 1080; // supported ladder
void H; void OUT_H; // consumed by the ffmpeg -vf below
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
console.log(`rendering ${total} frames ${RENDER_W}x${RENDER_H} @${FPS}fps → ${out}${OUT_H !== 1080 ? ` (ffmpeg downscale → ${Math.round(OUT_H * 16 / 9)}x${OUT_H})` : ''}`);

const ff = process.env.FFMPEG_PATH || 'ffmpeg';
// U1: output ladder — 1080p is a straight encode; 720p/540p downscale the
// full-fidelity 1080p frames (lanczos) instead of re-composing at a
// smaller canvas.
const vf = OUT_H !== 1080 ? ['-vf', `scale=${Math.round(OUT_H * 16 / 9)}:${OUT_H}:flags=lanczos`] : [];
const proc = spawn(ff, [
  '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
  ...vf,
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
  '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out,
], { stdio: ['pipe', 'inherit', 'inherit'] });

let n = 0;
const t0 = Date.now();
// R3 (F30): severity map for the guard's kinds — the content-plating classes
// (opaque pill/watermark over content, reading-text collisions, a body plating
// a card, a hand covering text, text clipping its card's pad) are CRITICAL;
// the caption-clearance band is WARN. Edge crops PROMOTE to CRITICAL past a
// 12px depth (R1/F-05, visual audit report): a sliced glyph is the
// sliced-text trust kill, not a framing lapse. criticalCount alone drives
// the exit code; total is in the summary JSON for the operator.
const GUARD_SEVERITY = {
  pill: 'critical', fixed: 'critical', text: 'critical', host: 'critical',
  cardPad: 'critical', hand: 'critical', edge: 'warn', captionClearance: 'warn',
};
const EDGE_CRITICAL_DEPTH = 12;
// Visual-review fix L1 (the two-sided gate): (a) READING TEXT that crosses
// the frame edge is critical from 4px — a sliced glyph is the trust kill,
// and the old flat 12px rule let "THE MARKET HALF" ship sliced; (b) a
// HAIRLINE decorative rule (h or w ≤ 4px) crossing the edge is a WARN up to
// 24px depth — the fund-split span shipped 79 "criticals" on one 3px rule,
// which buried the operator in noise while real defects passed unregistered.
const TEXT_EDGE_CRITICAL_DEPTH = 4;
const HAIRLINE_MAX_DEPTH = 24;
const guardEntries = [];
let criticalCount = 0;
let lastLoggedCritical = 0;
const sceneAt = (tMs) => {
  for (const b of tl.beats) if (tMs >= b.startMs && tMs < b.endMs) return b.beat.scene.type;
  return undefined;
};
for (let t = start; t < end; t += 1000 / FPS) {
  drawFrame(ctx, tl, t, OPTS);
  // R3 (F30): collect AFTER drawFrame returns — every registry (pill, fixed
  // furniture, texts) for this frame is filled by then.
  for (const v of collision.collectViolations()) {
    let severity = GUARD_SEVERITY[v.kind] || 'warn';
    const r0 = v.rect || {};
    const hairline = Math.max(1, r0.h || 0) <= 4 || Math.max(1, r0.w || 0) <= 4;
    if (v.kind === 'edge') {
      if (v.isText && v.depth > TEXT_EDGE_CRITICAL_DEPTH) severity = 'critical';
      else if (!v.isText && hairline && v.depth <= HAIRLINE_MAX_DEPTH) severity = 'warn';
      else if (v.depth > EDGE_CRITICAL_DEPTH) severity = 'critical';
    }
    if (severity === 'critical') criticalCount++;
    guardEntries.push({ t: Math.round(t), scene: sceneAt(t), kind: v.kind, severity, depth: v.depth, isText: v.isText === true, rects: [v.rect, v.pill] });
  }
  const buf = canvas.toBuffer('image/png');
  if (!proc.stdin.write(buf)) { // backpressure: wait for ffmpeg to drain
    await new Promise((r) => proc.stdin.once('drain', r));
  }
  n++;
  if (n % 500 === 0 && criticalCount > lastLoggedCritical) {
    console.log(`WARNING: render guard — ${criticalCount} critical collision violations in the first ${n} frames (summary lands next to the mp4 at the end)`);
    lastLoggedCritical = criticalCount;
  }
  if (n % (FPS * 30) === 0) {
    const rate = n / ((Date.now() - t0) / 1000);
    console.log(`  ${n}/${total} frames · ${rate.toFixed(1)} fps · ETA ${Math.round((total - n) / rate / 60)} min`);
  }
}
proc.stdin.end();
await new Promise((r) => proc.on('close', r));
console.log(`done: ${n} frames → ${out} (${((Date.now() - t0) / 60000).toFixed(1)} min)`);

// AUDIT-U-11 (THE 320PX GATE RIDES THE RENDER): the median high-RPM viewer
// judges the frame at the 320px feed — regressions like the cold-open
// double-figure shipped because the gate was only run by hand. One
// phone-feed twin per chapter (a mid-chapter frame downsampled to 320px
// wide) now saves next to the mp4 and indexes into the guard summary, so
// the upload check LOOKS at the feed, not the 1080 master.
const feedTwins = [];
{
  const chapterStarts = tl.chapters.map((c) => c.startMs + Math.min(12000, (c.endMs - c.startMs) * 0.4));
  const feedCanvas = createCanvas(320, 180);
  const fctx = feedCanvas.getContext('2d');
  fctx.imageSmoothingQuality = 'high';
  chapterStarts.forEach((tC, ci) => {
    if (tC < start || tC > end) return;
    drawFrame(ctx, tl, tC, OPTS);
    fctx.drawImage(canvas, 0, 0, 320, 180);
    const fp = `${out}.feed320-ch${String(ci + 1).padStart(2, '0')}.png`;
    fs.writeFileSync(fp, feedCanvas.toBuffer('image/png'));
    feedTwins.push(fp);
  });
  console.log(`feed320 twins: ${feedTwins.length}/${chapterStarts.length} chapters → ${path.dirname(path.resolve(out))}`);
}

// R3 (F30): the guard summary rides next to the mp4 — first 200 violation
// entries plus the totals, written even on a clean pass. Never aborts
// mid-render: the mp4 above is complete either way.
const guardPath = `${out}.render-guard.json`;
fs.writeFileSync(guardPath, JSON.stringify({
  frames: n,
  violations: guardEntries.slice(0, 200),
  criticalCount,
  total: guardEntries.length,
  feedTwins,
}, null, 2));

// 5. U9 — AUDIO MUX (the headless cut is upload-ready, no manual editing):
//    build the FULL event-layer master (tools/build_sound_v3.cjs: real TTS
//    clips at their sentence startMs + the sf2 bed tiled under a ducking
//    envelope + the complete SFX pass ported 1:1 from audio.ts renderMix —
//    velocity whooshes on every cut, dings on count-ups, K strikes, coins,
//    card pops, pen ticks, walk plants, slams, silence-window chimes — then
//    master glue and loudness normalization to the ≈-14 LUFS streaming
//    target). Falls back to the voice+bed-only master (build_voice.cjs) if
//    the v3 build throws, so the render never ships silent.
if (flag('audio') && fs.existsSync(path.join(REPO, '.render-assets', 'tts'))) {
  const wav = path.join(path.dirname(path.resolve(out)), 'audio-mix.wav');
  try {
    execSync(`node ${JSON.stringify(path.join(REPO, 'tools', 'build_sound_v3.cjs'))}`,
      { stdio: 'inherit', cwd: REPO, env: { ...process.env, REPO, OUT: wav, FFMPEG_PATH: ff } });
  } catch (e) {
    console.log(`WARNING: build_sound_v3 failed (${e.message}) — falling back to the voice+bed master`);
    execSync(`node ${JSON.stringify(path.join(REPO, 'tools', 'build_voice.cjs'))}`,
      { stdio: 'inherit', cwd: REPO, env: { ...process.env, REPO, OUT: wav, FFMPEG_PATH: ff } });
  }
  const muxed = out.replace(/\.mp4$/, '') + '-vo.mp4';
  execSync(`${JSON.stringify(ff)} -y -i ${JSON.stringify(out)} -i ${JSON.stringify(wav)} ` +
    `-c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart ${JSON.stringify(muxed)}`,
    { stdio: ['ignore', 'inherit', 'inherit'] });
  fs.renameSync(muxed, out);
  console.log(`audio muxed from ${wav} → ${out}`);
} else if (flag('audio')) {
  console.log('WARNING: --audio requested but no TTS cache found (.render-assets/tts) — shipping silent video');
}

// R3 (F30): the operator decides — the mp4 is already complete; exit 3 only
// flags the critical count for the wrapper, the summary JSON carries the
// evidence (t / scene / kind / severity / rects, first 200).
console.log(`render-guard summary → ${guardPath} (${guardEntries.length} violations, ${criticalCount} critical)`);
if (criticalCount > 0) {
  // U12 (audit flaw 21 — THE GATES BLOCK): the upload gate reads
  // RENDER-GATE-FAILED next to the mp4 (tools/upload_hf.py refuses to
  // publish while it exists) — the harness now actually writes it, which
  // the v10 gate relied on but never did. Exit code stays 3 for wrappers.
  fs.writeFileSync(path.join(path.dirname(path.resolve(out)), 'RENDER-GATE-FAILED'), String(criticalCount));
  console.log('WARNING: critical collision violations on the shipped cut — RENDER-GATE-FAILED written (upload sealed until the layout passes), exiting 3');
  process.exitCode = 3;
}
// R4/U8 (F15 — THE TYPE FLOOR IS THE LAW): SUBFLOOR_HITS is collected in
// theme.setFont, but nothing read it — sub-floor text shipped silently in
// the production render (the <28px>/<29px> warnings at 1166-1192s while
// the repo's own law says 34px). The gate now fails the render: the mp4 is
// complete (exit only flags it, same philosophy as the criticals gate).
const _themeMod = _req(path.join(BUILD, 'theme.js'));
if (Array.isArray(_themeMod.SUBFLOOR_HITS) && _themeMod.SUBFLOOR_HITS.length > 0) {
  console.error(`TYPE FLOOR: ${_themeMod.SUBFLOOR_HITS.length} sub-floor text draws — fix before upload`);
  fs.writeFileSync(path.join(path.dirname(path.resolve(out)), 'RENDER-GATE-FAILED'), `type-floor:${_themeMod.SUBFLOOR_HITS.length}`);
  process.exitCode = 4;
}
