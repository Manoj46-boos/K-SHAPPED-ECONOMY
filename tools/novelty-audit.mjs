/**
 * novelty-audit.mjs — AUDIT-ROUND-2 fix 26 (the retention machinery).
 *
 * "A companion to render-check: renders frames on a 1s grid, computes
 * pixel-difference against the previous second, flags any window where
 * nothing visibly changes for more than 3 seconds. Every flagged window
 * is a swipe risk — fix with a chart draw, a prop pop, a camera move or
 * a cut."
 *
 * Usage:
 *   node tools/novelty-audit.mjs [--step 1000] [--out report.json]
 *                                [--cut first] [--max-sec N] [--rebuild]
 *
 * Free, deterministic, renders in ~1-2 min on the 8 GB Dell (a 1s grid =
 * ~750 frames at 160×90 compare resolution). Exit code 1 if any ≥3s dead
 * window is found — wire it before every upload, next to the feed gate.
 */
import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.render-check-build');

const arg = (name, def = undefined) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const flag = (name) => process.argv.includes(`--${name}`);

if (flag('rebuild') || !fs.existsSync(path.join(BUILD, 'director.js'))) {
  const files = [
    'theme', 'easing', 'effects', 'stickman', 'stickman-v2', 'charts', 'textfx',
    'collision', 'scene-context', 'scene-props', 'scenes-host', 'scenes-data', 'scenes-text',
    'analytics', 'script-data', 'timeline', 'director', 'thumbnail', 'shorts',
  ].map((f) => path.join(REPO, 'src', 'lib', 'engine', f + '.ts'));
  execSync(
    ['node_modules/.bin/tsc', ...files,
     '--outDir', BUILD, '--module', 'commonjs', '--moduleResolution', 'node',
     '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--resolveJsonModule'].join(' '),
    { stdio: 'inherit', cwd: REPO }
  );
}

for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) {
  registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
}
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

// R3 (F43) — THE FIRST-UPLOAD CUT, done right: script-data now exports
// FIRST_UPLOAD_CUT_MS (the documented 10-12 minute first-upload cut — the
// span [0, 728000ms], ending at chapter 4's close). `--cut first` no longer
// swaps the SCRIPT export (that buildCut array never shipped — the old
// hard-fail referenced a constant that could not exist); it audits ONLY the
// span [0, FIRST_UPLOAD_CUT_MS] — every beat whose startMs sits before the
// cut, with the beat that straddles it kept whole (the 1s novelty grid, the
// dead-window scan and the hero-amplitude windows all stop at the cut).
// Missing export in the compiled build → fallback 728000 with a loud warn,
// never a hard fail. Must compile once script-data has FIRST_UPLOAD_CUT_MS
// (imports written ahead of that landing).
const CUT = flag('cut') ? arg('cut', 'first') : null;
const CUT_FALLBACK_MS = 728000;
let CUT_LIMIT_MS = Infinity;
const sd = require(path.join(BUILD, 'script-data.js'));
if (CUT === 'first') {
  if (typeof sd.FIRST_UPLOAD_CUT_MS === 'number' && sd.FIRST_UPLOAD_CUT_MS > 0) {
    CUT_LIMIT_MS = sd.FIRST_UPLOAD_CUT_MS;
  } else {
    CUT_LIMIT_MS = CUT_FALLBACK_MS;
    console.warn(`[novelty-audit] compiled script-data has no FIRST_UPLOAD_CUT_MS — falling back to ${CUT_FALLBACK_MS}`);
  }
}
let scriptSrc = sd.SCRIPT;

const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));

function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = [];
  let t = 0;
  for (const w of words) {
    const d = Math.min(650, 180 + w.length * 38);
    out.push({ t: Math.round(t), d: Math.round(d), w });
    t += d + 45;
  }
  return { words: out, durMs: Math.round(t) };
}
const manifest = { lines: {} };
scriptSrc.forEach((chapter, ci) => {
  chapter.beats.forEach((beat, bi) => {
    splitSentences(beat.vo).forEach((text, si) => {
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  });
});
const tl = buildTimeline(manifest, 30);
const OPTS = {
  captions: 'karaoke', channelName: 'The Data Desk',
  nextVideoTitle: 'The 7 Companies That ARE the Market',
  watermark: true, progressBar: true,
};

const W = 1920, H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';
// compare resolution — 160×90: the "nothing visibly changes" register at
// feed scale (a 320px feed frame is 320×180; we sample coarser on purpose:
// if nothing changes at 160×90, nothing changes on a phone)
const CW = 160, CH = 90;
const cmp = createCanvas(CW, CH);
const cctx = cmp.getContext('2d');

const step = Number(arg('step', 1000));
const maxSec = Number(arg('max-sec', Math.ceil(tl.durationMs / 1000)));
const THRESH = 0.55;           // mean abs 0..255 diff per sample below this = "no visible change"
const DEAD_WINDOW_SEC = 3;     // the audit's swipe-risk threshold

function snapAt(tMs) {
  drawFrame(ctx, tl, tMs, OPTS);
  cctx.imageSmoothingQuality = 'high';
  cctx.drawImage(canvas, 0, 0, CW, CH);
  const d = cctx.getImageData(0, 0, CW, CH).data;
  const out = new Float32Array(CW * CH * 3);
  for (let i = 0, j = 0; i < d.length; i += 4, j += 3) {
    out[j] = d[i]; out[j + 1] = d[i + 1]; out[j + 2] = d[i + 2];
  }
  return out;
}

function meanDiff(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
}

// ── 1. the 1s novelty grid ─────────────────────────────────────────────────
// R3 (F43): the audit span — the full timeline, or the first-upload cut
// [0, FIRST_UPLOAD_CUT_MS] when --cut first is active.
const SPAN_END_MS = Math.min(tl.durationMs, CUT_LIMIT_MS);
console.log(`novelty audit · timeline ${(tl.durationMs / 60000).toFixed(1)} min` +
  (CUT === 'first' ? ` · cut ${(CUT_LIMIT_MS / 60000).toFixed(2)} min` : '') +
  ` · 1s grid · threshold ${THRESH}`);
const diffs = [];
let prev = null;
for (let t = 0; t < SPAN_END_MS && t / 1000 <= maxSec; t += step) {
  const cur = snapAt(t);
  const d = prev ? meanDiff(prev, cur) : 255;
  diffs.push({ t, d });
  prev = cur;
}

// ── 2. flag every ≥3s dead window ──────────────────────────────────────────
const dead = [];
let run = [];
for (const { t, d } of diffs) {
  if (d < THRESH) run.push(t);
  else {
    if (run.length * (step / 1000) >= DEAD_WINDOW_SEC) dead.push(run);
    run = [];
  }
}
if (run.length * (step / 1000) >= DEAD_WINDOW_SEC) dead.push(run);

// ── 3. the first-30s event map (fix 29 evidence: hook cadence) ──────────────
const events30 = [];
{
  // hard cuts in the first 30s + the scene types they land on
  for (const cut of tl.cutTimes) {
    if (cut > 30000) continue;
    let type = '';
    for (const b of tl.beats) if (cut >= b.startMs && cut < b.endMs) type = b.beat.scene.type;
    events30.push({ tMs: cut, kind: 'hard-cut', type });
  }
  // novelty spikes ≥ 6 (the visible-change moments the thumb needs)
  for (const { t, d } of diffs) {
    if (t <= 30000 && d >= 6) events30.push({ tMs: t, kind: 'visible-change', d: +d.toFixed(2) });
  }
  events30.sort((a, b) => a.tMs - b.tMs);
}

// ── 4. report ───────────────────────────────────────────────────────────────
const report = {
  timelineMin: +(tl.durationMs / 60000).toFixed(2),
  cutLimitMs: CUT === 'first' ? CUT_LIMIT_MS : undefined,
  stepMs: step,
  threshold: THRESH,
  deadWindowsMs: dead.map((r) => ({ from: r[0], to: r[r.length - 1] + step, sec: r.length * step / 1000 })),
  first30s: {
    eventCount: events30.filter((e) => e.kind === 'hard-cut').length,
    visibleChangeCount: events30.filter((e) => e.kind === 'visible-change').length,
    events: events30,
  },
};
const outPath = arg('out', path.join(REPO, 'novelty-report.json'));
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(`dead windows (≥${DEAD_WINDOW_SEC}s of no visible change): ${dead.length}`);

// ── 2b. U-04 (visual review — THE REPEATED-SLIDE CLASS): the dead-window
// scan only catches STILLNESS; two consecutive scene groups can churn
// captions while staging the SAME composition and still pass. One
// 64-bit dhash per scene-group frame (9x8 grayscale, horizontal-gradient
// bits — robust to the ambient drift), compared group-to-group inside a
// chapter: a hamming distance under HAMMING_MIN is a re-used slide.
const HAMMING_MIN = 12;
function groupStarts(timeline) {
  const starts = [];
  let prevKey = null;
  for (const b of timeline.beats) {
    const key = `${b.beat.scene.sceneKey}@${b.chapter}`;
    if (key !== prevKey) {
      starts.push({ t: b.startMs, chapter: b.chapter, key });
      prevKey = key;
    }
  }
  return starts;
}
function dhash64(buf, cw, ch) {
  const G = 9, GH = 8;
  const grid = new Float32Array(G * GH);
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < G; gx++) {
      let s = 0, n = 0;
      const x0 = Math.floor((gx * cw) / G), x1 = Math.floor(((gx + 1) * cw) / G);
      const y0 = Math.floor((gy * ch) / GH), y1 = Math.floor(((gy + 1) * ch) / GH);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = (y * cw + x) * 3;
        s += 0.299 * buf[i] + 0.587 * buf[i + 1] + 0.114 * buf[i + 2];
        n++;
      }
      grid[gy * G + gx] = n ? s / n : 0;
    }
  }
  let bits = 0n, bit = 0n;
  for (let gy = 0; gy < GH; gy++) for (let gx = 1; gx < G; gx++) {
    if (grid[gy * G + gx] > grid[gy * G + gx - 1]) bits |= (1n << bit);
    bit++;
  }
  return bits;
}
function hamming64(a, b) {
  let x = a ^ b, c = 0;
  while (x) { c += Number(x & 1n); x >>= 1n; }
  return c;
}
const gstarts = groupStarts(tl);
const hashes = [];
for (let gi = 0; gi < gstarts.length; gi++) {
  const gs = gstarts[gi];
  const gEnd = gi + 1 < gstarts.length ? gstarts[gi + 1].t : SPAN_END_MS;
  const gDur = Math.max(1500, gEnd - gs.t);
  // sample DEEP into the group (40%, clamped 1.5-3s): phase-divergent scenes
  // (chartJourney build vs annotate, trioConverge's K arrival) stage their
  // second content block mid-group — a +1.5s sample compared entrance
  // states, not compositions.
  const sampleT = Math.min(gs.t + Math.min(3000, Math.max(1500, gDur * 0.4)), SPAN_END_MS - 100);
  const buf = snapAt(Math.max(0, sampleT));
  hashes.push({ ...gs, h: dhash64(buf, CW, CH) });
}
const repeats = [];
for (let i = 1; i < hashes.length; i++) {
  if (hashes[i].chapter !== hashes[i - 1].chapter) continue;
  const dist = hamming64(hashes[i].h, hashes[i - 1].h);
  if (dist < HAMMING_MIN) {
    repeats.push({ atSec: +(hashes[i].t / 1000).toFixed(1), key: hashes[i].key, dist });
  }
}
console.log(`repeated compositions (dhash distance < ${HAMMING_MIN} inside a chapter): ${repeats.length}`);
report.repeatedCompositions = repeats;

// ── 3. PHASE 3 (audit §8 — THE HERO AMPLITUDE REGISTER): sub-floor windows.
// The audit's prescription: "every scene group must contain at least one
// body-action event inside each 6-second window, with the hero amplitude
// at 2-3x ambient — and the harness should measure it (extend the
// novelty-audit to flag windows whose 90th-percentile inter-frame delta
// falls under the static-perception floor)." The static-perception floor
// is 2x the dead threshold — a window whose 90th-percentile 1s delta
// never crosses it is a window where NOTHING acted (a slide, not a film).
const HERO_WINDOW_SEC = 6;
const SUBFLOOR = THRESH * 2; // 1.10 mean abs 0..255
const subfloor = [];
for (let t0 = 0; t0 + HERO_WINDOW_SEC * 1000 <= SPAN_END_MS; t0 += HERO_WINDOW_SEC * 1000) {
  const win = diffs.filter((x) => x.t >= t0 && x.t < t0 + HERO_WINDOW_SEC * 1000).map((x) => x.d);
  if (win.length < 3) continue;
  const sorted = [...win].sort((a, b2) => a - b2);
  const p90 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9) - 1)] ?? sorted[sorted.length - 1];
  if (p90 < SUBFLOOR) subfloor.push({ t: t0, p90: p90.toFixed(2) });
}
console.log(`sub-floor 6s windows (p90 delta < ${SUBFLOOR.toFixed(2)}): ${subfloor.length}`);
// the continuous register read: the median window p90 IS the film's
// ambient-motion register as the feed sees it — the hero-amplitude
// prescription raises it (weight shift, strike amplitudes, exits).
const allP = [];
for (let t0 = 0; t0 + HERO_WINDOW_SEC * 1000 <= SPAN_END_MS; t0 += HERO_WINDOW_SEC * 1000) {
  const win = diffs.filter((x) => x.t >= t0 && x.t < t0 + HERO_WINDOW_SEC * 1000).map((x) => x.d);
  if (win.length < 3) continue;
  const sorted = [...win].sort((a, b2) => a - b2);
  allP.push(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9) - 1)] ?? sorted[sorted.length - 1]);
}
allP.sort((a, b2) => a - b2);
if (allP.length) {
  const med = allP[Math.floor(allP.length / 2)];
  console.log(`window p90 register: median ${med.toFixed(2)} · max ${allP[allP.length - 1].toFixed(2)} · min ${allP[0].toFixed(2)}`);
}
if (subfloor.length) {
  for (const w of subfloor.slice(0, 12)) console.log(`  @${(w.t / 1000).toFixed(0)}s p90=${w.p90}`);
}
for (const r of dead) {
  console.log(`  ⚠ ${(r[0] / 1000).toFixed(0)}s → ${((r[r.length - 1] + step) / 1000).toFixed(0)}s (${(r.length * step / 1000).toFixed(0)}s) — swipe risk: fix with a chart draw, prop pop, camera move or cut`);
}
console.log(`first 30s: ${report.first30s.eventCount} hard cuts · ${report.first30s.visibleChangeCount} visible-change seconds`);
for (const r of repeats) {
  console.log(`  ⚠ @${r.atSec}s ${r.key} — repeated composition (distance ${r.dist}) — re-cut or re-frame it`);
}
console.log(`report → ${outPath}`);
if (dead.length || repeats.length) process.exit(1);
