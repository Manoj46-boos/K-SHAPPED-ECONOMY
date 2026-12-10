/**
 * U6 (F6) — the sentence-length law lint.
 *
 * Walks the compiled timeline's sentences and reports any TTS sentence
 * longer than the 9s reading budget (the report's sentence law). Exit code:
 *   0  — no violations (or only ones the director now visually re-splits)
 *   1  — --strict and any sentence exceeds the budget
 *
 * Run after the engine compile:
 *   node tools/lint-sentences.mjs [--strict]
 * (The Kaggle harness runs it in warn mode — the film's one long sentence
 * is handled by the director's mid-sentence re-split, so the build passes
 * while the violation stays visible.)
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(REPO, '.kaggle-build');
const strict = process.argv.includes('--strict');
const BUDGET_MS = 9000;

if (!fs.existsSync(path.join(BUILD, 'timeline.js'))) {
  console.error('lint-sentences: engine not compiled — run the render harness once first');
  process.exit(2);
}
const _req = createRequire(import.meta.url);
const req = (m) => _req(path.join(BUILD, m + '.js'));
globalThis.document = { createElement: () => req('canvas')?.createCanvas?.(8, 8) ?? {} };
globalThis.OffscreenCanvas = class { };

const { buildTimeline } = req('timeline');
const { SCRIPT } = req('script-data');
const { splitSentences } = req('easing');
const { manifestFromScript } = _req(path.join(REPO, 'tools', 'real_manifest.cjs'));
const real = manifestFromScript(REPO, SCRIPT, splitSentences);
const tl = buildTimeline({ lines: real.lines }, 30);

const bad = [];
for (const b of tl.beats) {
  for (const s of b.sentences) {
    if (s.audioDurMs > BUDGET_MS) {
      bad.push(`${b.beat.scene.sceneKey} @ ${(s.startMs / 1000).toFixed(1)}s — ${s.text.slice(0, 60)}… (${(s.audioDurMs / 1000).toFixed(1)}s)`);
    }
  }
}
if (bad.length) {
  console.log(`SENTENCE-LAW: ${bad.length} sentence(s) exceed the ${BUDGET_MS / 1000}s budget:`);
  for (const line of bad) console.log('  ' + line);
  console.log('  (each is visually re-split at its midpoint by the director — audio untouched)');
  process.exit(strict ? 1 : 0);
}
console.log('SENTENCE-LAW: all sentences within budget');
