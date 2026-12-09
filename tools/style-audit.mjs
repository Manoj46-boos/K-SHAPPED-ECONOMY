/**
 * style-audit.mjs — R3 (U7): THE PALETTE-TOKEN GATE.
 *
 * The design system lives in ONE place: PALETTE (src/lib/engine/theme.ts).
 * Every raw hex literal painted anywhere else in the engine is a color the
 * token system cannot see — it dodges the AA contrast pairings, the C3
 * chrome fade, the v8 warm-slate discipline, and the next "shift the canvas
 * one step" pass (bgTop #EDE6D2 -> #E3D9BE) silently misses it.
 *
 * THE LAW: src/lib/engine/*.ts carries ZERO raw hex color literals outside
 * theme.ts (the token definitions themselves — raw hex IS their job).
 * A hit is exempt only when its line is a comment (// or * or block) or it
 * sits inside a block comment — block comments are stripped before scanning.
 *
 * ESCAPE HATCH — the "R3 allow" tag: a small documented list of intentional
 * screen-space whites (ALLOWED_WHITES below) may stay raw ONLY on a line
 * tagged with an `R3 allow` comment (same line, or the line directly above).
 * Both conditions must hold — the list keeps the tag from blessing arbitrary
 * colors, the tag keeps the list from silently legalizing stray whites.
 * This tool never adds or removes tags; tagging is a deliberate, greppable
 * owner decision in the engine file itself.
 *
 * Exit 1 if any violation. Wired as GATE 5 in tools/upload-gates.sh.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = path.join(REPO, 'src', 'lib', 'engine');

// R3 (U7): theme.ts defines the tokens — exempt as a whole file.
const ALLOWED_FILES = new Set(['theme.ts']);

// R3 (U7): the documented screen-space whites. Extend ONLY with an
// owner-reviewed decision; an entry is inert until the engine line itself
// carries the `R3 allow` tag.
const ALLOWED_WHITES = new Set(['#FFFFFF', '#FFF', '#FFF9EE', '#FFFCF4']);

// a color literal: #RGB / #RGBA / #RRGGBB / #RRGGBBAA — the lookahead keeps
// a longer hex run (not a valid color) from matching as a shorter one
const HEX = /#([0-9A-Fa-f]{3,8})(?![0-9A-Fa-f])/g;
const R3_ALLOW = /\bR3 allow\b/;

/** Blank block-comment interiors, preserving every newline — line numbers
 *  survive the strip exactly. */
function stripBlockComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}

const files = fs.readdirSync(ENGINE).filter((f) => f.endsWith('.ts')).sort();
const violations = [];
for (const f of files) {
  if (ALLOWED_FILES.has(f)) continue;
  const raw = fs.readFileSync(path.join(ENGINE, f), 'utf8');
  const lines = raw.split('\n');
  const stripped = stripBlockComments(raw).split('\n');
  for (let i = 0; i < stripped.length; i++) {
    const t = stripped[i].trim();
    if (!t || t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) continue;
    // the tag is read on the RAW line — it lives in a comment the stripper
    // blanked, often a trailing one
    const tagged = R3_ALLOW.test(lines[i]) || (i > 0 && R3_ALLOW.test(lines[i - 1]));
    for (const m of stripped[i].matchAll(HEX)) {
      const hex = '#' + m[1].toUpperCase();
      if (tagged && ALLOWED_WHITES.has(hex)) continue;
      violations.push({ file: f, line: i + 1, hex, text: t.slice(0, 120) });
    }
  }
}

if (violations.length) {
  const byFile = new Map();
  for (const v of violations) {
    if (!byFile.has(v.file)) byFile.set(v.file, []);
    byFile.get(v.file).push(v);
  }
  console.error(`STYLE AUDIT — ${violations.length} raw hex literal(s) outside theme.ts (PALETTE bypass):`);
  for (const [f, list] of byFile) {
    console.error(`  src/lib/engine/${f}:`);
    for (const v of list) console.error(`    line ${v.line}: ${v.hex} — ${v.text}`);
  }
  console.error('Every painted color must go through the PALETTE tokens (theme.ts). An intentional screen-space white needs BOTH: a place on ALLOWED_WHITES (tools/style-audit.mjs) and an `R3 allow` tag on its line.');
  process.exit(1);
}
console.log('style audit: clean — no raw hex outside theme.ts');
