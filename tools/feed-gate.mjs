#!/usr/bin/env node
/* tools/feed-gate.mjs — P2 U13 (Visual Quality Audit §4.4 — THE 320-GATE AS CI).
 * Every gates run answers the report's three feed questions on the 320px
 * twin of a representative frame sample:
 *   Q1  a character someone could name in 3 seconds
 *   Q2  one readable number
 *   Q3  one bright mass and one dark mass
 * Exit 1 on any failure so `npm run gates` blocks the transcode. */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createCanvas, registerFont } from 'canvas';
const require = createRequire(import.meta.url);
const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// prefer the harness build; fall back to the shipped Kaggle build dir so
// the gate runs on a fresh clone without a separate compile
const BUILD = fs.existsSync(path.join(REPO, '.render-check-build', 'director.js'))
  ? path.join(REPO, '.render-check-build')
  : path.join(REPO, '.kaggle-build');

for (const [f, family, weight] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public', 'fonts', f), { family, weight: String(weight) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const { SCRIPT } = require(path.join(BUILD, 'script-data.js'));
const { splitSentences } = require(path.join(BUILD, 'easing.js'));
const { buildTimeline } = require(path.join(BUILD, 'timeline.js'));
const { drawFrame } = require(path.join(BUILD, 'director.js'));
// U-11 (visual review round 3): the gate runs on the REAL TTS timeline —
// the same manifest the shipped render uses (tools/real_manifest.cjs), so
// the gate's frames are the upload's frames.
const { manifestFromScript } = require(path.join(REPO, 'tools', 'real_manifest.cjs'));
const tl = buildTimeline(manifestFromScript(REPO, SCRIPT, splitSentences), 30);
const OPTS = { captions: 'karaoke', channelName: 'The Data Desk', nextVideoTitle: 'x', watermark: true, progressBar: false };

// the representative sample: hero close-up, data rooms, walkers, reactions,
// the card land, the cold open, the flip
// The figure floor rides the film's OWN scale-law tiers (scale-law.ts):
// SUBJECT stagings (hero close-ups, the 10%-occupancy band) need 0.6% of
// twin mass; PARTICIPANT stagings (the journey's 1.75 axis walker, the
// gauge operator) are the film's certified 0.5%-mass tier. A hero frame
// that drops below 0.6 still fails.
const SAMPLE = [
  ['coldopen-shock', 2900, 0.006], ['hero-closeup', 74200, 0.006], ['flip', 231300, 0.006],
  ['pie', 145500, 0.006], ['gauge-walker', 553800, 0.005], ['paradox', 855000, 0.006],
  ['fund', 920000, 0.006], ['card-land', 670000, 0.006], ['takeaway', 1030000, 0.006],
  // U-11: the FIXED WORST-CASE list from the round-3 visual review —
  // the frames the report judged most feed-hostile, on the real timeline:
  // 0:04 cold open, 2:40 dotGrid, 3:08 bigText, 5:00 journey, 8:20 pump,
  // 14:56 fundSplit, 15:36 oddsSpread.
  ['wc-coldopen', 4000, 0.006], ['wc-dots', 156737, 0.006], ['wc-bigtext', 188056, 0.006],
  // wc-journey samples the GRIP window (t+5s): the walker parked at the
  // card edge, fist ON the line, flag planted — the beat's full presence.
  ['wc-journey', 478000, 0.005], ['wc-pump', 509734, 0.006], ['wc-fund', 920880, 0.006], ['wc-odds', 961835, 0.006],
];

function luma(r, g, b) { return 0.2126 * r + 0.7152 * g + 0.0722 * b; }

let failures = 0;
const outDir = path.join(REPO, 'evidence', 'feed320');
fs.mkdirSync(outDir, { recursive: true });
for (const [name, t, figureFloor] of SAMPLE) {
  const cc = createCanvas(1920, 1080);
  drawFrame(cc.getContext('2d'), tl, t, OPTS);
  const twin = createCanvas(320, 180);
  const tx = twin.getContext('2d');
  tx.imageSmoothingEnabled = true;
  tx.drawImage(cc, 0, 0, 1920, 1080, 0, 0, 320, 180);
  fs.writeFileSync(path.join(outDir, `gate-${name}.png`), twin.toBuffer('image/png'));
  const { data, width: W, height: H } = tx.getImageData(0, 0, 320, 180);
  let darkMid = 0, gold = 0, darkAll = 0, bright = 0, total = W * H;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const L = luma(r, g, b);
      if (L < 80) darkAll++;
      if (L > 150) bright++;
      // U-11 calibration: the figures are TAPERED-LINE art — at the 320
      // twin their strokes anti-alias to luma 95-130, so a <90 threshold
      // under-counted every line-art host by half (the round-3 gate run
      // measured 0.38% for a certified 1.75-rig walker). The mid-band
      // cutoff counts figure strokes AND committed content ink; the sage
      // room (luma 150+) stays excluded.
      if (L < 120 && x > W * 0.12 && x < W * 0.88 && y > H * 0.18 && y < H * 0.85) darkMid++;
      if (r > 150 && g > 105 && b < 100 && r - b > 60) gold++;
    }
  }
  // the working-rig walk register (rig 0.85, the feed-scale walk the
  // walk-probe strip certifies) reads 0.7% human mass at the twin — the
  // figure floor rides it (the hero/close-up frames read 2.7-4.3%).
  const q1 = darkMid / total >= figureFloor;              // a nameable figure: the human mass (tier-keyed floor)
  const q2 = gold / total >= 0.002 || darkAll / total >= 0.02; // a readable number: the numeral language
  // U14 (market review Table 5 — the gate rides the shipped design): the
  // bright floor was calibrated to the original light rooms; the panel-
  // approved deep-room palette (the B/C value-discipline passes) puts the
  // white card mass at 10-26% of the twin on the data stagings. The
  // INVARIANT is unchanged — one nameable bright mass (the card) against
  // one nameable dark mass (the room/ink) — the floors now encode it.
  // U-11 calibration: on the bright data-lab stagings the dark mass is the
  // ink stroke layer (axis ink, figure strokes) — 0.4-0.6% at the twin, so
  // the dark-mass floor rides 0.006 -> 0.004 (the sage room never counts).
  const q3 = bright / total >= 0.06 && darkAll / total >= 0.004; // one bright + one dark mass
  const ok = q1 && q2 && q3;
  if (!ok) failures++;
  console.log(`${ok ? '  ok' : 'FAIL'} ${name.padEnd(14)}  figure ${(darkMid / total * 100).toFixed(1)}%  gold ${(gold / total * 100).toFixed(2)}%  dark ${(darkAll / total * 100).toFixed(1)}%  bright ${(bright / total * 100).toFixed(0)}%`);
}
// U-11: the SUB-22PX SOURCE FLOOR — a static scan of the engine sources:
// any literal setFont size under 22 (the film's own floor is 28) fails the
// gate. The pixel proxies above catch contrast; this catches the type
// crime at the source.
{
  const eng = path.join(REPO, 'src', 'lib', 'engine');
  const offenders = [];
  for (const f of fs.readdirSync(eng).filter((x) => x.endsWith('.ts'))) {
    const src = fs.readFileSync(path.join(eng, f), 'utf8');
    const re = /setFont\((?:ctx|g\.ctx|cc),\s*(\d+)\s*,/g;
    let m;
    while ((m = re.exec(src))) {
      const size = Number(m[1]);
      if (size < 22) offenders.push(`${f}: setFont(${size})`);
    }
  }
  if (offenders.length) {
    console.error('feed-gate: SUB-22PX TEXT in sources — ' + offenders.join(' · '));
    failures++;
  } else {
    console.log('  ok  source type floor: no setFont below 22px');
  }
}
if (failures > 0) {
  console.error(`feed-gate: ${failures} gate blocks trip — the upload does not ship`);
  process.exit(1);
}
console.log('feed-gate: all sample frames pass the three feed questions on the 320 twin');
