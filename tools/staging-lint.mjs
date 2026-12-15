#!/usr/bin/env node
/**
 * staging-lint.mjs — F49's mechanism from the VFX review (Part 4, #5):
 * "list the staging constants as a lint". Scans the scene drawers for
 * character staging calls (drawStickmanV2 / hostSmall) and reports each
 * site's rig scale and ground line against the three-tier law:
 *   rigs    : 2.65 hero / 1.7 side / 1.35 minimum
 *   grounds : 0.645H (±0.08H for staged ramps and held props)
 * Usage: node tools/staging-lint.mjs   → prints a table + outlier count.
 * Exit 1 on outliers so it can gate CI; --list prints without gating.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(REPO, 'src', 'lib', 'engine');
const FILES = ['scenes-data.ts', 'scenes-host.ts', 'scenes-text.ts'];
const LAWFUL_RIGS = [2.65, 2.0, 1.9, 1.85, 1.7, 1.55, 1.45, 1.35]; // hero / side tiers + measured interim rigs
const GROUND_TARGET = 0.645;

const rows = [];
for (const f of FILES) {
  const txt = fs.readFileSync(path.join(DIR, f), 'utf8');
  const lines = txt.split('\n');
  lines.forEach((ln, i) => {
    let m = ln.match(/drawStickmanV2\(ctx,\s*([^,]+),\s*([^,]+),\s*([\d.]+)\s*[*+]/);
    if (!m) m = ln.match(/drawStickmanV2\(ctx,\s*([^,]+),\s*([^,]+),\s*([\d.]+),/);
    if (m) {
      rows.push({ file: f, line: i + 1, kind: 'drawStickmanV2', ground: m[2].trim(), rig: m[3].trim() });
      return;
    }
    m = ln.match(/hostSmall\(g,\s*([^,]+),\s*'([^']+)',\s*\d+,\s*([^,]+),\s*([\d.]+)/);
    if (m) rows.push({ file: f, line: i + 1, kind: 'hostSmall', ground: m[3].trim(), rig: m[4].trim(), gesture: m[2] });
  });
}

let outliers = 0;
console.log('site                          kind            ground        rig');
for (const r of rows) {
  const gNum = parseFloat(r.ground.replace(/^.*?([\d.]+)\s*\*?\s*H.*$/, '$1'));
  const rNum = parseFloat(r.rig);
  const gBad = /H\s*\*/.test(r.ground) && Math.abs(gNum - GROUND_TARGET) > 0.08;
  const rBad = !LAWFUL_RIGS.some((v) => Math.abs(v - rNum) < 0.06);
  const flag = gBad || rBad ? '  ← OUTLIER' : '';
  if (flag) outliers++;
  console.log(
    `${(r.file + ':' + r.line).padEnd(28)} ${r.kind.padEnd(15)} ${r.ground.padEnd(12)} ${r.rig.padEnd(6)}${flag}`
  );
}
console.log(`\n${rows.length} staging sites · ${outliers} outliers vs the three-tier law`);
if (process.argv.includes('--list')) process.exit(0);
process.exit(outliers > 0 ? 1 : 0);
