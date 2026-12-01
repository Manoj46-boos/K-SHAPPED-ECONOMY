/**
 * Upgrade pack codemod — applies the Part-3 upgrades to a copy of the engine
 * with byte-exact anchors. Fails loudly if an anchor does not match, so the
 * pack can never silently half-apply. Re-runnable: each patch carries a
 * unique marker string; a patch whose marker is already present is skipped.
 *
 * Usage: node apply_upgrades.mjs <src-engine-dir> <dst-engine-dir>
 */
import fs from 'node:fs';
import path from 'node:path';

const [src, dst] = process.argv.slice(2);
if (!src || !dst) { console.error('usage: apply_upgrades.mjs <src> <dst>'); process.exit(1); }
fs.mkdirSync(dst, { recursive: true });
for (const f of fs.readdirSync(src)) fs.copyFileSync(path.join(src, f), path.join(dst, f));

let applied = 0;
function patch(file, marker, anchor, replacement, label) {
  const p = path.join(dst, file);
  let txt = fs.readFileSync(p, 'utf8');
  if (txt.includes(marker)) { console.log(`= already applied: ${label}`); return; }
  if (!txt.includes(anchor)) {
    console.error(`✗ ANCHOR MISS [${label}] in ${file}`);
    process.exit(1);
  }
  txt = txt.replace(anchor, replacement);
  fs.writeFileSync(p, txt);
  applied++;
  console.log(`✓ ${label} (${file})`);
}

// ── U1 · THE JOURNEY CHIP UNIT LAW ───────────────────────────────────────────
patch('charts.ts', 'export function journeyChipFmt',
`export function wrapText(`,
`/**
 * U1 (upgrade pack) — THE JOURNEY CHIP UNIT LAW. The peak/low/now chips must
 * speak the chart's own unit: an index at 96 is "96", never "+96.0%". Only a
 * true percent-format series prints a signed percentage.
 */
export function journeyChipFmt(v: number, yFormat?: string): string {
  if (yFormat === 'pct') return \`\${v > 0 ? '+' : ''}\${v.toFixed(1)}%\`;
  if (yFormat === 'idx100') {
    const d = v - 100;
    return \`\${d > 0 ? '+' : ''}\${Math.round(d * 10) / 10}% vs base\`;
  }
  if (yFormat === 'ndx' || yFormat === 'index' || yFormat === 'eci') return Math.round(v).toLocaleString('en-US');
  return \`\${v > 0 ? '+' : ''}\${Math.round(v).toLocaleString('en-US')}\`;
}

export function wrapText(`,
'U1a charts helper');

patch('scenes-data.ts', '// U1 (upgrade pack): the chip speaks',
`      const fmt = (v: number): string => {
        if (Math.abs(v) <= 100) return \`\${v > 0 ? '+' : ''}\${v.toFixed(1)}%\`;
        return \`\${v > 0 ? '+' : ''}\${Math.round(v).toLocaleString('en-US')}\`;
      };`,
`      // U1 (upgrade pack): the chip speaks the chart's own unit — an index
      // at 96 prints "96", an idx100 prints "+12% vs base". Never "+96.0%".
      const fmt = (v: number): string => journeyChipFmt(v, s.yFormat as string | undefined);`,
'U1b chip call site');

patch('scenes-data.ts', 'journeyChipFmt } from',
`import { lineChart, lineChartYBounds, pieChart, barRow, dotGrid, gauge, statCard, sourceTag, sceneTitle, wrapText, chartDebug } from './charts';`,
`import { lineChart, lineChartYBounds, pieChart, barRow, dotGrid, gauge, statCard, sourceTag, sceneTitle, wrapText, chartDebug, journeyChipFmt } from './charts';`,
'U1c import');

// ── U2 · SCENE TITLES JOIN THE CAPTION DEDUP ─────────────────────────────────
patch('charts.ts', "import { declareOnScreenHeadline } from './scene-context';",
`import { registerRect, registerFixed, registerText } from './collision';`,
`import { registerRect, registerFixed, registerText } from './collision';
import { declareOnScreenHeadline } from './scene-context';`,
'U2a import');

patch('charts.ts', '// U2 (upgrade pack): the scene title DECLARES',
`  const ap = clamp01(p / 0.35);
  ctx.save();
  ctx.globalAlpha = ap;
  // U12 (market review §3.3): the headline serif weight rises 600 → 700 —`,
`  const ap = clamp01(p / 0.35);
  // U2 (upgrade pack): the scene title DECLARES itself into the caption dedup
  // registry — the karaoke pill stops printing the words already on screen.
  declareOnScreenHeadline(text);
  ctx.save();
  ctx.globalAlpha = ap;
  // U12 (market review §3.3): the headline serif weight rises 600 → 700 —`,
'U2b declare');

// ── U3 · SIDE-HOST ENTRANCES GET THE PLANTED-FOOT WALK ───────────────────────
patch('scenes-data.ts', '// U3 (upgrade pack): the planted-foot entrance',
`  const walkInP = clamp01(g.beatT / 900);
  const walking = walkInP < 1 && !sitAt;
  const walkDir = x < g.W / 2 ? 1 : -1; // approaches from his own side
  const enterX = walking ? x - walkDir * (1 - easeOutCubic(walkInP)) * 240 : x;
  const walkPhase = walking ? g.beatT / 520 : undefined;`,
`  // U3 (upgrade pack): the planted-foot entrance. walkIn keys the stride
  // phase to EASED DISTANCE TRAVELED, so the planted foot has zero screen
  // slide during contact — the keyed walk the editorial host already runs.
  const walkDir = x < g.W / 2 ? 1 : -1; // approaches from his own side
  const walkFrom = x - walkDir * 240;
  const wr = walkIn(g.beatT, walkFrom, x, 900, undefined, scale, seed);
  const walking = wr.walking && !sitAt;
  const enterX = walking ? wr.x : x;
  const walkPhase = walking ? wr.phase : undefined;`,
'U3a entrance');

patch('scenes-data.ts', 'pose: walking ? wr.pose : pose, alpha: walking ?',
`      pose, alpha: walking ? 0.55 + 0.45 * clamp01(g.beatT / 300) : 0.85 + 0.15 * clamp01((g.beatT - 20) / 180), look: dir === 'right' ? 0.5 : -0.5, talk, smear,`,
`      pose: walking ? wr.pose : pose, alpha: walking ? 0.55 + 0.45 * clamp01(g.beatT / 300) : 0.85 + 0.15 * clamp01((g.beatT - 20) / 180), look: dir === 'right' ? 0.5 : -0.5, talk, smear,`,
'U3b pose');

// ── U4 · THE CHAPTER CARD BREATHES ───────────────────────────────────────────
patch('timeline.ts', 'const CHAPTER_CARD_DUR = 1500;',
`const CHAPTER_CARD_DUR = 900;`,
`const CHAPTER_CARD_DUR = 1500; // U4 (upgrade pack): the divider's full choreography needs the dwell`,
'U4a dwell');

patch('textfx.ts', '// U4 (upgrade pack): the walk completes',
`    const arrivePose = Stickman.poseAt(t, { gesture: 'pointR', speaking: false, seed: 3 });
    const w = walkIn(t, -90, 150, 1250, arrivePose, 0.55, 3);`,
`    const arrivePose = Stickman.poseAt(t, { gesture: 'pointR', speaking: false, seed: 3 });
    // U4 (upgrade pack): the walk completes INSIDE the card's dwell.
    const w = walkIn(t, -90, 150, Math.min(1250, dur * 0.8), arrivePose, 0.55, 3);`,
'U4b walk');

// ── U5 · ONE BRAND VOICE AT A TIME (chapter label vs kicker) ─────────────────
patch('director.ts', '// U5 (upgrade pack): when the beat',
`    if (!inCard && chT < 5000 && chIdx > 0) {`,
`    // U5 (upgrade pack): when the beat's own staging carries a kicker chip,
    // the chapter label stands down — one brand voice in the top band.
    const beatHasKicker = Boolean((beat.beat.scene as Record<string, unknown>).kicker);
    if (!inCard && chT < 5000 && chIdx > 0 && !beatHasKicker) {`,
'U5 label');

// ── U6 · THE ANNOTATION RESOLVER NEVER SHIPS AN OVERLAP ──────────────────────
patch('charts.ts', '// U6 (upgrade pack): the occupied set includes',
`      if (lyT === -Infinity) {`,
`      // U6 (upgrade pack): the occupied set includes the PEAK-BAND CHIP (the
      // 'all-time-high zone' plate) — chip-sized, not band-sized — so the
      // resolver's clear-space test covers every plate the chart draws.
      if (opts.peakBand) {
        const allPB = series[0].points;
        const pxFrac0 = opts.peakBand.from / allPB[allPB.length - 1][0];
        const pxFrac1 = opts.peakBand.to / allPB[allPB.length - 1][0];
        const pbW = opts.peakBand.label.length * 22 + 32;
        annOccupied.push({ x: x + ((pxFrac0 + pxFrac1) / 2) * w - pbW / 2, y: y + 4, w: pbW, h: 44 });
      }
      if (lyT === -Infinity) {`,
'U6a occupied set');

patch('charts.ts', '// U6 (upgrade pack): the last guard',
`      ctx.save();
      ctx.globalAlpha = alpha;
      // the connector — retargeted to the FINAL pill edge (§7-D5); it fades`,
`      // U6 (upgrade pack): the last guard — if the shipped placement still
      // intersects a plate already on the chart, the pill YIELDS ENTIRELY
      // (the anchor dot persists; the VO carries the label). A chart that
      // plates its own labels is worse than a chart that trusts its narration.
      {
        const wSelf = tw + 32;
        const rSelf = { x: lx2 - wSelf / 2, y: lyCrown - pillTop, w: wSelf, h: pillH };
        // the resolver's own push for THIS pill is the set's last entry — skip it
        const others = annOccupied.slice(0, Math.max(0, annOccupied.length - 1));
        const hit = others.some((o) => rSelf.x < o.x + o.w && o.x < rSelf.x + rSelf.w && rSelf.y < o.y + o.h && o.y < rSelf.y + rSelf.h);
        if (hit) {
          chartDebug.pills.push({ label: a.label + ' (yielded)', rect: [0, 0, 0, 0], alpha: 0, strokeOverlapPx: 0 });
          prevLy = lyC;
          return;
        }
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      // the connector — retargeted to the FINAL pill edge (§7-D5); it fades`,
'U6b final guard');

// ── U7 · THE SIGNATURE TRAVELS: scarf at side rigs ───────────────────────────
patch('scenes-data.ts', '// U7 (upgrade pack): the two-tone knot reads',
`      // PHASE-5: the chart-satchel — the data chapters' signature silhouette
      scarf: false, hostBody: true,`,
`      // PHASE-5: the chart-satchel — the data chapters' signature silhouette
      // U7 (upgrade pack): the two-tone knot reads at every certified rig now,
      // so the signature stays on the side hosts (one character, all stagings).
      scarf: scale >= 1.0, hostBody: true,`,
'U7 scarf');

console.log(`\n applied ${applied} patches → ${dst}`);
