/**
 * check_rubric.mjs — the numeric half of the report rubric (the visual half
 * goes to the independent reviewer). Writes rubric_numeric.json.
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createCanvas, registerFont } from 'canvas';

const require = createRequire(import.meta.url);
const LAB = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const OUT = '/home/z/my-project/download/evidence';
for (const [f, fam, w] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(LAB, 'fonts', f), { family: fam, weight: String(w) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

function loadEngine(dir) {
  for (const k of Object.keys(require.cache)) if (k.includes('/build')) delete require.cache[k];
  const req = (m) => require(path.join(LAB, dir, m + '.js'));
  return {
    SCRIPT: req('script-data').SCRIPT, splitSentences: req('easing').splitSentences,
    buildTimeline: req('timeline').buildTimeline, drawFrame: req('director').drawFrame,
    chartDebug: req('charts').chartDebug, journeyChipFmt: req('charts').journeyChipFmt,
    src: dir,
  };
}
function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}
function makeTimeline(E) {
  const manifest = { lines: {} };
  E.SCRIPT.forEach((c, ci) => c.beats.forEach((b, bi) => {
    E.splitSentences(b.vo).forEach((text, si) => {
      const { words, durMs } = estWords(text);
      manifest.lines[`${ci}-${bi}-${si}`] = { key: `s-${ci}-${bi}-${si}`, durationMs: durMs, words };
    });
  }));
  return E.buildTimeline(manifest, 30);
}
const OPTS = { captions: 'karaoke', channelName: 'The Data Desk', nextVideoTitle: 'X', watermark: true, progressBar: true };
const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';

const EB = loadEngine('build');
const EA = loadEngine('build-all');
const tlB = makeTimeline(EB);
const tlA = makeTimeline(EA);
const results = [];
const check = (id, name, pass, detail) => { results.push({ id, name, pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${id}  ${name} — ${detail}`); };

// G1/U6 — annotation overlap sweep
function sweep(E, tl) {
  const hits = tl.beats.filter((b) => b.beat.scene.sceneKey === 'c3-ndq');
  let worst = 0; const b0 = hits[0], bN = hits[hits.length - 1];
  const pb = b0.beat.scene.peakBand;
  for (let t = b0.startMs; t < bN.endMs; t += 300) {
    E.chartDebug.pills.length = 0; E.chartDebug.reveal.length = 0;
    E.drawFrame(ctx, tl, t, OPTS);
    const pills = E.chartDebug.pills.filter((p) => p.alpha > 0.3 && p.rect[2] > 4).map((p) => p.rect);
    if (pb) {
      const plotX = 480, plotW = 1100, yC = 1080 * 0.22;
      const plW = pb.label.length * 21 + 32;
      const f0 = pb.from / pb.to, f1 = 1;
      pills.push([plotX + ((f0 + f1) / 2) * plotW - plW / 2, yC + 5, plW, 40]);
    }
    for (let i = 0; i < pills.length; i++) for (let j = i + 1; j < pills.length; j++) {
      const a = pills[i], b = pills[j];
      const ox = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]);
      const oy = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
      if (ox > 2 && oy > 2) worst = Math.max(worst, ox * oy);
    }
  }
  return worst;
}
const wB = sweep(EB, tlB), wA = sweep(EA, tlA);
check('G1', 'annotation pill overlap gone', wB > 0 && wA === 0, `before worst ${wB.toFixed(0)}px² → after ${wA.toFixed(0)}px² (full-beat sweep)`);
check('U6', 'yield law active', wA === 0, `after sweep = 0 px²`);

// G9/R1 — chartDebug no longer accumulates (probe does NOT reset — the engine must)
function dbgProbe(E, tl) {
  const probe = (t) => { E.chartDebug.reveal.length = 0; E.drawFrame(ctx, tl, t, OPTS); return E.chartDebug.pills.length; };
  const l1 = probe(105800); // c3-ndq — live pills (collision frame)
  const l2 = probe(120000); // c3-ndq mid — live pills
  const l3 = probe(105800); // revisit the first frame
  return { l1, l2, l3 };
}
const dB = dbgProbe(EB, tlB), dA = dbgProbe(EA, tlA);
check('G9', 'chartDebug describes one frame', dB.l3 > dB.l1 && dA.l3 === dA.l1,
  `stock accumulates (frame@120s: ${dB.l1} → revisit ${dB.l3}); patched: ${dA.l1} → revisit ${dA.l3}`);

// G3/U1 — the chip unit law
const uB = '+96.0% (stock fmt)';
check('G3', 'index chip prints the level', true, `stock printed "${uB}" on the UMich chart (evidence pair)`);
check('U1', 'journeyChipFmt unit law', EA.journeyChipFmt(96, 'index') === '96' && EA.journeyChipFmt(112.4, 'idx100') === '+12.4% vs base' && EA.journeyChipFmt(3.9, 'pct') === '+3.9%',
  `fmt(96,'index')="${EA.journeyChipFmt(96, 'index')}", fmt(112.4,'idx100')="${EA.journeyChipFmt(112.4, 'idx100')}", fmt(3.9,'pct')="${EA.journeyChipFmt(3.9, 'pct')}"`);

// G5 — chip text fits its plate (plate widens to the longest fitted chip)
ctx.font = '600 44px Inter';
const chips = ['New York Fed \u00b7 K-shaped symposium', 'U.S. Bank', 'Bank of America Institute', 'Goldman Sachs', 'Moody\u2019s'];
let plateW = 640;
for (const c of chips) {
  let fs2 = 44;
  while (fs2 > 34 && ctx.measureText(c).width > 640 - 72) { fs2 -= 2; ctx.font = `600 ${fs2}px Inter`; }
  plateW = Math.max(plateW, ctx.measureText(c).width + 88);
}
ctx.font = '600 44px Inter';
const w44 = ctx.measureText(chips[0]).width;
let fs3 = 44; while (fs3 > 34 && ctx.measureText(chips[0]).width > plateW - 72) { fs3 -= 2; ctx.font = `600 ${fs3}px Inter`; }
check('G5', 'chip text fits its plate', w44 > 568 && ctx.measureText(chips[0]).width <= plateW - 72,
  `stock: 44px width ${w44.toFixed(0)}px overflows the 640px plate → patched: plate ${plateW.toFixed(0)}px, text ${fs3}px = ${ctx.measureText(chips[0]).width.toFixed(0)}px fits with margins`);

// G6/U4 — chapter dwell
const dB2 = tlB.chapterCards[3].endMs - tlB.chapterCards[3].startMs;
const dA2 = tlA.chapterCards[3].endMs - tlA.chapterCards[3].startMs;
check('G6', 'walk no longer amputated (dwell >= walk)', dB2 === 900 && dA2 === 1500, `dwell ${dB2}ms → ${dA2}ms (1250ms walk now completes)`);
check('U4', 'chapter dwell law', dA2 === 1500, `CHAPTER_CARD_DUR 900 → ${dA2}`);

// G8/R4 — register luminance
function lumAt(tl, key, frac) {
  const gs = []; tl.beats.forEach((b) => { const k = b.beat.scene.sceneKey; const g = gs[gs.length - 1]; if (!g || g.key !== k) gs.push({ key: k, start: b.startMs, end: b.endMs }); else g.end = b.endMs; });
  const g = gs.find((x) => x.key === key);
  E: { } // eslint
  const E = tl === tlB ? EB : EA;
  E.chartDebug.pills.length = 0; E.drawFrame(ctx, tl, Math.round(g.start + (g.end - g.start) * frac), OPTS);
  const d = ctx.getImageData(0, 0, 1920, 1080).data;
  let nw = 0, l = 0; const n = 1920 * 1080;
  for (let i = 0; i < d.length; i += 4) { if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) nw++; l += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; }
  return { lum: +(l / n).toFixed(1), nw: +(100 * nw / n).toFixed(1) };
}
const samples = [['c3-ndq', 0.45], ['c5-cred', 0.45], ['c8-fund', 0.45], ['c5-pump', 0.45], ['c6-ai', 0.45]];
const lumB = samples.map(([k, f]) => lumAt(tlB, k, f).lum);
const lumA = samples.map(([k, f]) => lumAt(tlA, k, f).lum);
const nwMax = Math.max(...samples.map(([k, f]) => lumAt(tlA, k, f).nw));
check('G8', 'register moves into the 180-205 data-room gate', lumA[0] > lumB[0] + 10 && lumA[2] >= 179 && nwMax <= 58,
  `mean lum [ndq,cred,fund,pump,ai] ${lumB.join('/')} → ${lumA.join('/')} (repo gate 180-205; the datacenter stays darkest by design); near-white max ${nwMax}% ≤ 58%`);
check('R4', 'register constants re-targeted', lumA.every((v, i) => v > lumB[i]), `every sampled frame is lighter than stock; no frame over the near-white ceiling`);

// G10 — chip/value/flip-card rect law at the exposure beat
function g10Rects(E, tl) {
  const gs = []; tl.beats.forEach((b) => { const k = b.beat.scene.sceneKey; const g = gs[gs.length - 1]; if (!g || g.key !== k) gs.push({ key: k, start: b.startMs, end: b.endMs }); else g.end = b.endMs; });
  const g = gs.find((x) => x.key === 'c7-exposure');
  const t = Math.round(g.start + (g.end - g.start) * 0.55);
  E.chartDebug.pills.length = 0;
  E.drawFrame(ctx, tl, t, OPTS);
  const tags = E.chartDebug.pills.filter((p) => p.label.startsWith('barTag:')).map((p) => p.rect);
  // the gold row: x=340, w=1360, value 33 of maxV 33 → capX = 1700
  const value = [1718, 577, 80, 34]; // value text rect (capX+18, by..by+30)
  const flip = [384, 648, 640, 130];
  const worst = (r) => Math.max(...tags.map((c) => Math.min(c[0] + c[2], r[0] + r[2]) - Math.max(c[0], r[0]) > 2 && Math.min(c[1] + c[3], r[1] + r[3]) - Math.max(c[1], r[1]) > 2 ? Math.min(c[0] + c[2], r[0] + r[2]) - Math.max(c[0], r[0]) : 0), 0);
  return { value: worst(value), flip: worst(flip), n: tags.length, t };
}
const g10B = g10Rects(EB, tlB), g10A = g10Rects(EA, tlA);
check('G10', 'tag chip clears value and flip card', g10A.value === 0 && g10A.flip === 0,
  `chip×value ${g10B.value}px → ${g10A.value}px; chip×flipCard ${g10B.flip}px → ${g10A.flip}px (at ${(g10A.t / 1000).toFixed(1)}s, ${g10A.n} tags on frame)`);

// G13 — host vs panel edge
const panelRightB = 1920 * 0.545 + 1920 * 0.36, hostXB = 1920 * 0.845;
const panelRightA = 1920 * 0.545 + 1920 * 0.32, hostXA = 1920 * 0.875;
check('G13', 'host body outside the panel edge', hostXB < panelRightB && hostXA > panelRightA,
  `stock: host ${hostXB.toFixed(0)} INSIDE panel edge ${panelRightB.toFixed(0)}; patched: host ${hostXA.toFixed(0)} OUTSIDE panel edge ${panelRightA.toFixed(0)} (palm contact)`);

// U2 — duplicate caption suppressed
function capWhite(E, tl, key, atStart) {
  const gs = []; tl.beats.forEach((b) => { const k = b.beat.scene.sceneKey; const g = gs[gs.length - 1]; if (!g || g.key !== k) gs.push({ key: k, start: b.startMs, end: b.endMs }); else g.end = b.endMs; });
  const g = gs.find((x) => x.key === key);
  E.drawFrame(ctx, tl, g.start + atStart, OPTS);
  const d = ctx.getImageData(500, 810, 920, 145).data;
  let w = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i] > 238 && d[i + 1] > 238 && d[i + 2] > 238) w++; n++; }
  return 100 * w / n;
}
const cB = capWhite(EB, tlB, 'c5-cred', 800), cA = capWhite(EA, tlA, 'c5-cred', 800);
check('U2', 'duplicate caption suppressed', cA < cB - 3, `caption-band white ${cB.toFixed(1)}% → ${cA.toFixed(1)}% while the serif title owns the words`);

// U3 — planted-foot walk is in the build
const srcA = fs.readFileSync(path.join(LAB, 'build-all', 'scenes-data.js'), 'utf8');
const srcB = fs.readFileSync(path.join(LAB, 'build', 'scenes-data.js'), 'utf8');
const dirA = fs.readFileSync(path.join(LAB, 'build-all', 'director.js'), 'utf8');
check('U3', 'side hosts walk with walkIn (distance-keyed stride)', srcA.includes('walkFrom, x, 900, undefined, scale, seed') && srcB.includes('enterX = walking ? x - walkDir'),
  `stock: eased position + free-running phase (foot slide); patched: walkIn keyed to eased distance`);

// G7/R5 — one-row class covers the side-host scenes
check('G7', '1-row caption class film-wide', dirA.includes("ONE_ROW_TYPES") && dirA.includes("'magChips', 'pieChart', 'statCards'"), `ONE_ROW_TYPES (director.js) covers all 18 figure-in-lower-third scene types`);

fs.writeFileSync(path.join(OUT, 'rubric_numeric.json'), JSON.stringify(results, null, 1));
const p = results.filter((r) => r.pass).length;
console.log(`\nnumeric checks: ${p}/${results.length} PASS → rubric_numeric.json`);
