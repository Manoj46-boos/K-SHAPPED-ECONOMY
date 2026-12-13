#!/usr/bin/env node
/* semantic-gate.cjs — U3/U7 (visual-audit upgrades 3 & 7): the NUMERIC-TRUST
 * gate. The repo's QA stack checked geometry; nothing checked MEANING — which
 * is how the gauge printed 24% for the narrated 25% and the recap printed a
 * Conference Board series (104 → 92) the film never presented.
 *
 * The gate renders the film on a 1s grid with a fillText observer, then:
 *   (a) ENTITY-NUMBER CHECK — every numeric token printed within a cluster
 *       of an attributed entity (Conference Board, Gallup, UMich, Zandi, WSJ,
 *       Goldman, Moody's, Nasdaq, S&P, FactSet, Fed, Epoch) must be
 *       explainable by the film's own declared numbers (STATS + script text
 *       + beat props). The 104-class hardcode fails here.
 *   (b) DERIVED-TOKEN ALLOWANCE — pairwise sums/differences of declared
 *       integers ("79-point spread" = 80 − 1) and thousand-rounded variants
 *       (axis '35k') pass; everything else near an entity fails.
 *
 * Heuristic by design: it guards the trust class, not every typo.
 * Exit 1 + JSON when violations exist. Deterministic (1s grid).
 */
const path = require('node:path');
const fs = require('node:fs');

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const REPO = process.env.REPO || path.resolve(__dirname, '..');
const BUILD = arg('build', path.join(REPO, '.kaggle-build'));
const GRID = Number(arg('grid', 1000));

const { createCanvas, registerFont } = require(path.join(REPO, 'node_modules', 'canvas'));
for (const [f, fam, w] of [
  ['Inter-400.ttf', 'Inter', 400], ['Inter-600.ttf', 'Inter', 600], ['Inter-700.ttf', 'Inter', 700],
  ['Fraunces-400.ttf', 'Fraunces', 400], ['Fraunces-600.ttf', 'Fraunces', 600], ['Fraunces-700.ttf', 'Fraunces', 700],
]) registerFont(path.join(REPO, 'public/fonts', f), { family: fam, weight: String(w) });
globalThis.document = { createElement: () => createCanvas(192, 192) };
globalThis.OffscreenCanvas = class { constructor(w, h) { return createCanvas(w, h); } };

const req = (m) => require(path.join(BUILD, m + '.js'));
const { SCRIPT } = req('script-data');
const { STATS } = req('stats');
const { splitSentences } = req('easing');
const { buildTimeline } = req('timeline');
const { drawFrame } = req('director');
const { manifestFromScript } = require(path.join(REPO, 'tools', 'real_manifest.cjs'));

const real = manifestFromScript(REPO, SCRIPT, splitSentences);
const tl = buildTimeline({ lines: real.lines }, 30);

// ── the declared-number universe: STATS + every script string + props ──
const declared = new Set();
const addNums = (s) => {
  if (typeof s !== 'string') return;
  for (const m of s.matchAll(/-?\d+(?:[.,]\d+)?/g)) {
    const v = parseFloat(m[0].replace(',', '.'));
    if (Number.isFinite(v)) declared.add(v);
  }
};
const walk = (o) => {
  if (o == null) return;
  if (typeof o === 'string' || typeof o === 'number') { addNums(String(o)); return; }
  if (Array.isArray(o)) { o.forEach(walk); return; }
  if (typeof o === 'object') { Object.values(o).forEach(walk); }
};
walk(STATS);
SCRIPT.forEach((c) => { walk(c.title); c.beats.forEach((b) => { walk(b.vo); walk(b.scene); }); });
// derived allowances: pairwise sums/diffs of declared integers (<= 500)
const ints = [...declared].filter((v) => Number.isInteger(v) && Math.abs(v) <= 500);
for (let i = 0; i < ints.length; i++) {
  for (let j = 0; j < ints.length; j++) {
    declared.add(Math.abs(ints[i] - ints[j]));
    if (ints[i] + ints[j] <= 500) declared.add(ints[i] + ints[j]);
  }
}
const explained = (n) => [...declared].some((a) => Math.abs(n - a) <= Math.max(0.35, Math.abs(a) * 0.011));

const ENTITIES = ['Conference Board', 'Gallup', 'Michigan', 'Zandi', 'WSJ', 'Goldman', 'Moody', 'Nasdaq', 'S&P', 'FactSet', 'Federal Reserve', 'Epoch'];

const canvas = createCanvas(1920, 1080);
const ctx = canvas.getContext('2d');
const OPTS = { captions: 'off', channelName: 'The Data Desk', nextVideoTitle: 'The 7 Companies That ARE the Market', watermark: true, progressBar: true };

const violations = [];
let frames = 0;
for (let t = 0; t < tl.durationMs; t += GRID) {
  const printed = [];
  const orig = ctx.fillText.bind(ctx);
  ctx.fillText = (text, x, y) => { printed.push({ s: String(text), x, y }); return orig(text, x, y); };
  drawFrame(ctx, tl, Math.round(t), OPTS);
  ctx.fillText = orig;
  frames++;
  // entity strings + numeric neighbours
  const ents = printed.filter((p) => ENTITIES.some((e) => p.s.includes(e)));
  if (!ents.length) continue;
  for (const e of ents) {
    const near = printed.filter((p) => p !== e && Math.abs(p.y - e.y) < 140 && Math.abs(p.x - e.x) < 460);
    for (const p of near) {
      for (const m of p.s.matchAll(/-?\d+(?:[.,]\d+)?/g)) {
        const raw = m[0];
        if (/k$/i.test(p.s.slice(m.index + raw.length, m.index + raw.length + 1))) continue; // k-ticks: thousand-rounded chart geometry
        const n = parseFloat(raw.replace(',', '.'));
        if (!Number.isFinite(n)) continue;
        if (!explained(n)) {
          violations.push({ t: Math.round(t), entity: e.s.slice(0, 40), text: p.s.slice(0, 60), token: n });
          break;
        }
      }
    }
  }
}

const out = { checked: frames, declaredTokens: declared.size, violations, ok: violations.length === 0 };
const outFile = arg('out', '');
if (outFile) fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log(`semantic gate: ${frames} frames · ${declared.size} declared tokens · ${violations.length} violations`);
for (const v of violations.slice(0, 12)) console.log(`  t=${v.t}ms entity="${v.entity}" text="${v.text}" token=${v.token}`);
process.exit(violations.length ? 1 : 0);
