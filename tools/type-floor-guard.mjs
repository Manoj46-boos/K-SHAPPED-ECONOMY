/**
 * UP-0 (visual-judgment report) — THE TYPE-FLOOR GUARD.
 *
 * CI gate: any engine call site that requests text below the 34px read
 * floor (LABEL_FLOOR) outside a whitelisted MINIATURE zone fails the build,
 * so the render-time SUBFLOOR_HITS gate (RENDER-GATE-FAILED, exit 4) can
 * never seal an upload. Run before every push:
 *
 *   node tools/type-floor-guard.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(REPO, 'src', 'lib', 'engine');
// The 34px read floor is a 1920×1080 MASTER-grid law. shorts.ts renders the
// 1080-wide 9:16 grid and thumbnail.ts the 1280-wide thumbnail grid — on
// those canvases 28-30px maps to ~45-50px at master scale, ABOVE the floor.
// setFont's runtime clamp already re-inflates any genuine violation at
// render time; this gate governs the master film's call sites.
const OTHER_GRID_FILES = new Set(['shorts.ts', 'thumbnail.ts']);
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.ts') && !OTHER_GRID_FILES.has(f));
const fails = [];
for (const f of files) {
  const src = fs.readFileSync(path.join(DIR, f), 'utf8');
  const lines = src.split('\n');
  const re = /setFont\((?:ctx|g\.ctx|fctx|c\.ctx), ?(\d{1,3})[,)]/g;
  let m;
  while ((m = re.exec(src))) {
    const size = +m[1];
    if (size < 34) {
      const line = src.slice(0, m.index).split('\n').length;
      const window = lines.slice(Math.max(0, line - 5), line - 1).join('\n');
      // MINIATURE zones are whitelisted explicitly (rig-local prop text the
      // setFont floor would inflate past the plate — the holdCard draws its
      // own rig-derived floor inside stickman-v2.ts).
      if (!/MINIATURE/.test(window)) {
        fails.push(`${f}:${line} — setFont(${size}px) below the 34px read floor`);
      }
    }
  }
}
if (fails.length) {
  console.error('TYPE-FLOOR GUARD FAILED:\n' + fails.join('\n'));
  process.exit(1);
}
console.log('type-floor guard: clean (' + files.length + ' engine files)');
