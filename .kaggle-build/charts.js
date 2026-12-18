"use strict";
/**
 * Animated data visuals — line charts with draw-on + glow head, pie/donut sweeps,
 * comparison bars with overshoot, dot grids, gauges, big counters.
 * All light-theme, all deterministic functions of (t, p).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.chartDebug = void 0;
exports.lineChartYBounds = lineChartYBounds;
exports.lineChart = lineChart;
exports.pieChart = pieChart;
exports.barRow = barRow;
exports.dotGrid = dotGrid;
exports.gauge = gauge;
exports.statCard = statCard;
exports.journeyChipFmt = journeyChipFmt;
exports.wrapText = wrapText;
exports.sourceTag = sourceTag;
exports.sceneTitle = sceneTitle;
const easing_1 = require("./easing");
const theme_1 = require("./theme");
const collision_1 = require("./collision");
const scene_context_1 = require("./scene-context");
// P4 (100-judge audit §13 — CHART IMPACT GRAMMAR): bars and lines land as
// EVENTS — the engine's own shake + ring + sparkle vocabulary, fired at the
// exact instant the data arrives. Imports are stateless (pure functions of
// t), so scrub-safety is preserved.
const effects_1 = require("./effects");
/** PHASE 3 verification hook — the evidence tools assert the annotation
 *  discipline (3.1) and the reveal settle (3.2) against THIS — the engine's
 *  own geometry, not a re-implementation of the layout math. lineChart
 *  refreshes both arrays on every call; the newest call's entries sit at
 *  the end. Zero cost to the render besides two small pushes. */
exports.chartDebug = { pills: [], reveal: [] };
/** PHASE 3 item 3.2 (100-judge audit — THE REVEAL SETTLE): ease the final
 *  15% of the draw-on. The remap is a cubic Hermite h(s) = s + s² − s³ —
 *  h(0)=0, h(1)=1, h'(0)=1 (slope-matched at the join: the pen does not
 *  hitch when the tail begins), h'(1)=0 (the pen LIFTS OFF at the endpoint
 *  — velocity decays smoothly to zero instead of a hard stop). The last
 *  15% of every line's journey now settles the way a hand-drawn stroke
 *  settles: fast, then landing, then still. */
function settleReveal(r) {
    if (r <= 0.85)
        return r;
    const s = Math.min(1, (r - 0.85) / 0.15);
    return 0.85 + 0.15 * (s + s * s - s * s * s);
}
/** Fix 5.7: exported so CONTACT-VERB scenes can compute the endpoint dot's
 *  exact scene-space y with the SAME bounds math the plot uses (the chartTwin
 *  palm lands on the Nasdaq dot — a re-derived bound would drift from the
 *  rendered one). Internally unchanged. */
function lineChartYBounds(opts) {
    return yBounds(opts);
}
function yBounds(opts) {
    let min = Infinity;
    let max = -Infinity;
    for (const s of opts.series) {
        for (const [, v] of s.points) {
            if (v < min)
                min = v;
            if (v > max)
                max = v;
        }
    }
    if (opts.band) {
        min = Math.min(min, opts.band.from);
        max = Math.max(max, opts.band.to);
    }
    // R3 (F56): empty-series guard — Infinity min/max used to flow into the
    // nice-tick math and print literal "NaN" y labels.
    if (!isFinite(min) || !isFinite(max) || max === min)
        return [0, 100];
    const pad = (max - min) * 0.18 || 1;
    // U-05 (VFX review F-03): zero-clamp option for non-index level series.
    // Callers opt in (zeroBase: true) so the draw-on slope cannot exaggerate
    // a move on a truncated axis; index charts keep the conventional
    // truncation. The zero rides the format's own baseline (idx100 = the
    // 100 base reads as '0%'); clamps only when the data sits above it.
    if (opts.zeroBase) {
        const zero = opts.yFormat === 'idx100' ? 100 : 0;
        if (min >= zero)
            return [zero, max + pad];
    }
    return [min - pad, max + pad];
}
/** v10 (panel CHART-1): "nice" axis steps — 1 / 2 / 2.5 / 5 × 10^k. The v8
 *  grid divided the range into exactly `gridLines` bands, so the twin charts
 *  labeled y at +22 / +13 / +4 / −5 — non-round numbers a Bloomberg viewer
 *  reads as auto-generated. Nice steps put every label on a 5/10/25-multiple;
 *  the tick count then floats (≤ 8) instead of the label values. */
function niceStep(raw) {
    if (raw <= 0 || !Number.isFinite(raw))
        return 1;
    const exp = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / exp;
    const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nice * exp;
}
function lineChart(ctx, opts) {
    const { x, y, w, h, series, p, t, yFormat = 'index', gridLines = 4, lineWidth = theme_1.LINE_WEIGHTS.chart, showYAxis = true, } = opts;
    // R1 (upgrade pack): chartDebug claimed to "refresh on every call" but only
    // pushed — entries accumulated across frames, so the annotation gates
    // measured stale rectangles and a live collision drowns in history (the
    // root cause that let the pill x peak-chip overlap ship). Reset per frame.
    exports.chartDebug.pills.length = 0;
    exports.chartDebug.reveal.length = 0;
    const [yMin, yMax] = yBounds(opts);
    // v10.1 (panel 11 re-review): the plot frame is CONTENT — a side host's
    // full-body envelope must never plate the data area (the chartJourney
    // host stood on the plot's right margin before the chart narrowed).
    (0, collision_1.registerRect)(`lineChart:plot@${Math.round(x)}`, x, y, w, h + 8);
    // x-axis time labels (PANEL-9 R2) — positions computed first, PAINTED
    // above the data layers (see the second pass before the annotations).
    let axSizeTop = Math.round(theme_1.TYPE_FLOOR);
    let axWeightTop = 400;
    const drawnXLabels = [];
    const claimedRow2 = [];
    let hasRow2 = false;
    if (opts.xLabels && opts.xLabels.length) {
        const lastX = series[0].points[series[0].points.length - 1][0] || 1;
        // Fix 5.7: the feed-scale axis — one size/weight/tone for both axes
        // U-01 (VFX review F-01): default axis scale 1.0 -> 1.2. At 1.0 the axis
        // printed 40px type that measured dead at the 320px feed gate; 48px
        // keeps the axis inside the 40-60px read band on the phone feed.
        const axScale = opts.axisScale ?? 1.2;
        const axSize = Math.round(theme_1.TYPE_FLOOR * axScale);
        const axWeight = opts.axisWeight ?? 600; // VFXU9-AXISW: axis labels carry real weight at feed scale
        axSizeTop = axSize;
        axWeightTop = axWeight;
        const axColor = opts.axisColor ?? (0, theme_1.rgba)((0, theme_1.roomInk)().ink, 0.92); // VFXU9-AXISC1: 0.62 was a whisper at feed scale (was REPORT-T2)
        ctx.save();
        (0, theme_1.setFont)(ctx, axSize, axWeight); // v9 (D-07): 24→28 floor
        ctx.textBaseline = 'alphabetic';
        // Guard sweep (304s): at the 40px floor the label band's bottom reached
        // the caption pill zone — the band now rides flush under the plot area
        // (the type keeps its floor; the chart yields the gap).
        // Fix 5.7: the band grows with the axis scale (54px type needs a 65px
        // band) so the caption clearance holds at the feed-scale size.
        const bandH = Math.ceil(axSize * 1.2);
        (0, collision_1.registerRect)('lineChart:xLabels', x, y + h - bandH, w, bandH);
        // 100-JUDGE PANEL REPORT (defect D3 — THE SMEARED LABEL): each label
        // clamped inward independently, so when two labels landed within a
        // half-width of each other ("Jun" and "today" under the truck) both
        // printed on top of each other and the word read as a smear. Labels
        // now claim their horizontal interval in draw order; a label whose
        // clamped interval would overlap an already-drawn one yields (its
        // tick still marks the true position).
        const claimed = [];
        for (const xl of opts.xLabels) {
            const trueLx = x + (xl.at / lastX) * w;
            // PANEL-9 R2b: the v1 guard SKIPPED labels inside 10px of the plot
            // edge — which silently deleted "12 mo ago" / "today" / "last Oct",
            // the exact anchors the VO names. End labels now clamp inward by
            // their measured half-width instead of being dropped; the tick mark
            // stays at the true position.
            const halfW = ctx.measureText(xl.label).width / 2 + 4;
            // Fix 5.7 (FEED-SCALE AXIS): the end labels used to CENTER on their
            // true tick — a trailing "Jul '26" / "today" hung half its width past
            // the plot's right edge and, on the twin charts, half past the CARD
            // edge itself (the panel read it as axis slop). `anchor` gives a
            // label an alignment AT its tick: 'start' parks the text's LEFT edge
            // 6px right of the tick (the opening anchor), 'end' parks the RIGHT
            // edge 6px left of the tick (the Bloomberg end-anchor). Centered
            // remains the default for every legacy caller.
            const tw = ctx.measureText(xl.label).width;
            let lx, lo, hi;
            if (xl.anchor === 'start') {
                lx = Math.min(Math.max(trueLx + 6, x + 4), x + w - tw - 4);
                lo = lx - 4;
                hi = lx + tw + 4;
            }
            else if (xl.anchor === 'end') {
                lx = Math.max(Math.min(trueLx - 6, x + w - 4), x + tw + 4);
                // R3 (F55): a label wider than its slot used to ESCAPE the plot's
                // right edge (the Math.max floor pushed lx past x+w-tw-4). Clamp
                // the drawn left edge so the text always ends inside the plot.
                lx = Math.min(lx, x + w - tw - 4);
                lo = lx - tw - 4;
                hi = lx + 4;
            }
            else {
                lx = Math.min(Math.max(trueLx, x + halfW), x + w - halfW);
                lo = lx - halfW;
                hi = lx + halfW;
            }
            // tick mark at the TRUE position
            // V1 FIX: the tick mark darkens one step (0.6 → 0.72) — the axis
            // skeleton carries real ink weight instead of a whisper.
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.55); // VFXU9-TICKS: ticks in real ink, not grid ghost
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(trueLx, y + h);
            ctx.lineTo(trueLx, y + h + 6);
            ctx.stroke();
            // R3 (F55): a losing label no longer vanishes silently (tick without
            // label read as a rendering bug). It staggers UP one row inside the
            // plot's own bottom band when that row is free and the chart has
            // room; only a double loss still yields.
            const row1Lost = claimed.some(([a, b]) => lo < b && hi > a);
            if (row1Lost) {
                const row2y = y + h - 12 - Math.round(axSizeTop * 1.35);
                if (row2y - y > 60 && !claimedRow2.some(([a, b]) => lo < b && hi > a)) {
                    claimedRow2.push([lo, hi]);
                    drawnXLabels.push({ lx, label: xl.label, anchor: xl.anchor, row2: true });
                    hasRow2 = true;
                }
                continue;
            }
            claimed.push([lo, hi]);
            // A6.2 round-2: position recorded here; the label PAINTS after the
            // area/line layers — the translucent mint fill was washing the ink
            // to a ghost even after the committed-ink fix.
            drawnXLabels.push({ lx, label: xl.label, anchor: xl.anchor });
        }
        // R3 (F55): row-2 stagger strip registered when in use — the guard
        // sees the whole label band, not just row 1.
        if (hasRow2)
            (0, collision_1.registerRect)('lineChart:xLabelsRow2', x, y + h - 12 - Math.round(axSizeTop * 1.35) - 8, w, Math.round(axSizeTop * 1.35) + 8);
        ctx.restore();
    }
    // grid + y labels — v10 (panel CHART-1): NICE TICKS. Ticks land on
    // 1/2/2.5/5×10^k multiples (round numbers only), capped at 8 lines, with
    // the plot floor always drawn as the solid baseline. The axis a finance
    // audience reads instantly.
    ctx.save();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const span = yMax - yMin;
    let step = niceStep(span / Math.max(2, gridLines));
    while (span / step > 8)
        step *= 2; // cap tick count
    const v0 = Math.ceil(yMin / step) * step;
    const label = (v) => yFormat === 'ndx' ? Math.round(v / 100) / 10 + 'k'
        // U-05 (VFX review F-02): thousands separators on the y axis (one
        // numeric register across the film).
        : yFormat === 'eci' ? Math.round(v).toLocaleString('en-US')
            : yFormat === 'pct' ? v.toFixed(1) + '%'
                : yFormat === 'idx100'
                    ? (v === 100 ? '0%' : (v >= 100 ? '+' : '') + Math.round(v - 100) + '%') // S3: the baseline tick reads '0%', not '+0%'/'00%'
                    : Math.round(v).toLocaleString('en-US');
    // VFXU18-UNITS: state the y units at feed scale — a terse chip at the
    // top of the y-label gutter (standard axis-title position), from yFormat.
    const unitLabel = yFormat === 'idx100' ? 'Δ% 12mo'
        : yFormat === 'pct' ? '% chg'
            : yFormat === 'ndx' ? 'k pts'
                : yFormat === 'eci' ? 'net %'
                    : '';
    if (unitLabel) {
        ctx.save();
        (0, theme_1.setFont)(ctx, 34, 600);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = (0, theme_1.rgba)((0, theme_1.roomInk)().ink, 0.75);
        ctx.fillText(unitLabel, x - 14, y - 10);
        ctx.restore();
    }
    // collect tick values first (float-noise safe)
    const ticks = [];
    for (let v = v0; v <= yMax + step * 1e-6; v += step)
        ticks.push(Math.round(v * 1e6) / 1e6);
    if (!ticks.length)
        ticks.push(Math.round((yMin + yMax) / 2));
    for (const v of ticks) {
        const gy = y + h - ((v - yMin) / span) * h;
        const isBase = v === ticks[ticks.length - 1];
        // V1 FIX: gridlines 0.35 → 0.5 — the plot's structural ink rises with
        // the register pass; grids read as drawn structure, not a smudge.
        // U-08 (VISUAL MARKET REVIEW — CHART INTERIORS): 0.5/1.5px → 0.7/2px —
        // the grid is the plot's floor plane; at the old register the journey
        // cards read as blank slabs with two thin lines.
        ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.grid, 0.7);
        ctx.lineWidth = 2;
        ctx.setLineDash(isBase ? [] : [6, 8]);
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.lineTo(x + w, gy);
        ctx.stroke();
        ctx.setLineDash([]);
        if (showYAxis) {
            // Fix 5.7: the feed-scale axis — same size/weight/tone as the x-labels
            // U-01 (VFX review F-01): default rides the same 1.2 feed scale as x.
            const axScale = opts.axisScale ?? 1.2;
            (0, theme_1.setFont)(ctx, Math.round(theme_1.TYPE_FLOOR * axScale), opts.axisWeight ?? 400);
            ctx.fillStyle = opts.axisColor ?? (0, theme_1.rgba)((0, theme_1.roomInk)().ink, 0.92); // VFXU9-AXISC2: whisper axis ink lifted to 0.92
            ctx.fillText(label(v), x - 14 * axScale, gy);
        }
    }
    void gridLines;
    // context band (e.g. "typical range")
    // PHASE-0 round 4 (chartJourney RMS 27.0 — flat-frame flag): context
    // band fill 0.07 -> 0.14, stroke 2 -> 3. The journey chart's band + peak
    // band are its second-largest ink mass; they now read.
    if (opts.band) {
        const by1 = y + h - ((opts.band.to - yMin) / (yMax - yMin)) * h;
        const by2 = y + h - ((opts.band.from - yMin) / (yMax - yMin)) * h;
        ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.14);
        (0, theme_1.roundRect)(ctx, x, Math.min(by1, by2), w, Math.abs(by2 - by1), 14);
        ctx.fill();
        // V4 FIX: the band caption is CONTENT ("typical range") — 28px read as
        // 4.7px mush at the feed. It rides the read-text band (42px = 7px at 320).
        (0, theme_1.setFont)(ctx, 42, 600); // v9 (D-07): 24→28 floor; V4: 28→42 read-text band
        ctx.textAlign = 'left';
        // B3 FIX (100-Judge report — ANNOTATION PLATE COLLIDES WITH THE BAND
        // LABEL, 307s sample): the caption left-aligned at x+16 printed across
        // the y-axis ticks and the axis walker's crown zone, and the annotation
        // search never knew it existed (the gold pill printed straight through
        // the gold caption — two gold texts in one band). The caption now
        // right-aligns at the band's own right edge (the empty rail), and the
        // annotation search below treats its rect as an obstacle.
        // U-10 (VISUAL MARKET REVIEW — THE 4.5:1 LAW): the bare goldDeep-on-band
        // label measured washed on the sweep (the 'typical range' frame). The
        // label now rides a WHITE CHIP — the palette's own goldInk on white
        // clears AA by construction, and the chip reads as a plotted annotation,
        // not a floating wash.
        ctx.textAlign = 'right';
        // REPORT-S2 (THE STICKER COLLAGE): when two annotation plates are live
        // in the same card (the engine's own two-pill rule at capacity), the
        // band chip yields one register — 0.94 -> 0.55 plate alpha — so the
        // card's upper band never carries three full-value plates at once.
        const bandYield = (opts.annotations?.length ?? 0) >= 2 ? 0.55 : 0.94;
        const blW = ctx.measureText(opts.band.label).width + 36;
        // AUDIT-F7 (the clipped 'all-time-high zo…'): the context-band chip
        // right-aligns at the plot's right edge — exactly where the axis walker
        // parks (the c3-ndq sample had his crown clipping the chip's tail). The
        // chip now dodges the walker's work envelope (body column ±240 + the
        // raised arm's ~320 reach) by sliding LEFT until its right edge owns
        // 320px of air, clamped inside the plot — the same law the peak-band
        // chip already runs.
        let blX = x + w - 16 - blW;
        if (opts.crownX !== undefined) {
            const crown = opts.crownX;
            if (blX + blW > crown - 320 && blX < crown + 240) {
                blX = Math.max(x + 16, crown - 320 - blW);
            }
        }
        const blY = Math.min(by1, by2) + 2;
        ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.white, bandYield);
        (0, theme_1.roundRect)(ctx, blX, blY, blW, 44, 10);
        ctx.fill();
        ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.45);
        ctx.lineWidth = 2;
        (0, theme_1.roundRect)(ctx, blX, blY, blW, 44, 10);
        ctx.stroke();
        ctx.fillStyle = theme_1.PALETTE.goldDeep;
        ctx.fillText(opts.band.label, x + w - 16 - 18, blY + 30);
        (0, collision_1.registerRect)('chart:bandLabel', blX, blY, blW, 44);
        ctx.textAlign = 'left';
    }
    // peak band
    if (opts.peakBand) {
        const all = series[0].points;
        const xFrac0 = opts.peakBand.from / all[all.length - 1][0];
        const xFrac1 = opts.peakBand.to / all[all.length - 1][0];
        const bx = x + xFrac0 * w;
        const bw = (xFrac1 - xFrac0) * w;
        ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.16); // PHASE-0 round 4: 0.10 -> 0.16 (flat-frame flag)
        (0, theme_1.roundRect)(ctx, bx, y, bw, h, 12);
        ctx.fill();
        ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.45);
        ctx.lineWidth = 3;
        (0, theme_1.roundRect)(ctx, bx, y, bw, h, 12);
        ctx.stroke();
        ctx.save();
        // D-5 (100-judge dossier): the caption moves to the TOP of its band —
        // at the bottom it shared the row with the chart's right-edge x-label
        // ("all-time-high zone" plated "today" on frame 06-chartJourney). The
        // band's top rail is empty ink in every caller.
        // U-10 (THE 4.5:1 LAW): the label rides a white chip like the context
        // band's — goldInk on white clears AA by construction.
        // U2 (audit flaw 6 — THE LABEL NEVER PLATES THE WALKER): the band sits
        // on the chart's right where the axis walker PARKS (crownX) — the
        // centered chip shipped behind his head, and his flag arm crossed it.
        // When the band's centre enters the walker's envelope the chip slides
        // to the band's far side (left edge first, then right), clamped inside
        // the band, so label and presenter never share one rect.
        (0, theme_1.setFont)(ctx, theme_1.TYPE_FLOOR, 600); // v9 (D-07): 24→28 floor
        const plWpre = ctx.measureText(opts.peakBand.label).width + 32;
        const crownX2 = opts.crownX;
        let cxL = bx + bw / 2;
        if (crownX2 !== undefined) {
            const crown = crownX2;
            // U2 (audit flaw 6): the walker's work envelope is his body column
            // (±240) PLUS the raised flag arm's reach (~300 left of the park).
            // The chip is often WIDER than its band, so dodging inside the band
            // cannot clear the arm — the chip slides LEFT until its right edge
            // owns 300px of air from the park (clamped inside the plot).
            // AUDIT-F7 (the clipped 'all-time-high zo…' at the c3-ndq sample):
            // the in-band cap let the clamp pair cancel and the chip's right
            // edge land under the walker's crown during the park. The slide is
            // now UNCONDITIONAL to the arm envelope — the plot clamp below is
            // the only bound left.
            if (cxL + plWpre / 2 > crown - 300 && cxL - plWpre / 2 < crown + 240) {
                cxL = crown - 300 - plWpre / 2;
            }
            cxL = Math.max(cxL, x + plWpre / 2 + 8);
            cxL = Math.min(cxL, x + w - plWpre / 2 - 8);
        }
        ctx.translate(cxL, y + 26);
        ctx.textAlign = 'center';
        const plW = plWpre;
        ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.white, 0.94);
        (0, theme_1.roundRect)(ctx, -plW / 2, -21, plW, 40, 10);
        ctx.fill();
        ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.45);
        ctx.lineWidth = 2;
        (0, theme_1.roundRect)(ctx, -plW / 2, -21, plW, 40, 10);
        ctx.stroke();
        ctx.fillStyle = theme_1.PALETTE.goldDeep;
        ctx.fillText(opts.peakBand.label, 0, 7);
        ctx.restore();
        // U2: the moved chip registers so the guard sweep enforces the new
        // lane (a regression back under the walker fails the build gate).
        (0, collision_1.registerRect)('chart:peakLabel', cxL - plW / 2, y + 26 - 21, plW, 40);
        (0, collision_1.registerText)('chart:peakLabelTxt', cxL - plW / 2, y + 26 - 21, plW, 40);
    }
    // B2b FIX (100-Judge report — CHART DRAW-ONS SHIP AS PALE VOIDS, 105s
    // sample): a chart whose first frames carry grid-only ink reads as a
    // dead frame at the feed — the viewer meets several per minute while
    // scrubbing. The reveal now opens at a 0.06 floor: the axis, the grid
    // and the first data segment are on screen from frame one, and the
    // draw-on animation plays on top of committed ink instead of emptiness.
    const rawReveal = Math.max(0.06, (0, easing_1.clamp01)((opts.revealFrac ?? 1) * p));
    const reveal = settleReveal(rawReveal);
    exports.chartDebug.reveal.push({ raw: rawReveal, settled: reveal });
    // area under first series
    const s0 = series[0];
    // PHASE-0 (report §6, Fix 3 — RAISE DATA-INK SATURATION): the area fill
    // rides the VIVID ramp (upVivid/downVivid) at 0.26/0.07 — the audit
    // measured mean saturation 0.04-0.13 per frame ("washed after
    // transcode"); the areas are the largest single data-ink mass in the
    // film, so they carry the register rise.
    const tone0 = (0, theme_1.TONE)(s0.tone).vivid ?? (0, theme_1.TONE)(s0.tone).main;
    if (series.length === 1) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w * reveal, h);
        ctx.clip();
        const pts0 = toPx(s0, x, y, w, h, yMin, yMax);
        ctx.beginPath();
        ctx.moveTo(pts0[0].x, y + h);
        for (const pt of pts0)
            ctx.lineTo(pt.x, pt.y);
        ctx.lineTo(pts0[pts0.length - 1].x, y + h);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, y, 0, y + h);
        // V3b PATCH (verified on the c3-ndq strips): the 0.42 top stop put the
        // fill's peak-alpha exactly at the plot's top edge — where the curve
        // rides high (record plateaus) the fill's upper boundary read as a HARD
        // horizontal edge across the card. The gradient now eases in over the
        // top 18% (0.20 → 0.42) so the field fades toward the plot rail.
        // U2 RAISE (audit flaw 8 — THE WASHED PLOT): the area is the chart's
        // largest data-ink mass and was its faintest element at the 320 twin —
        // the top stops rise one committed step (0.20/0.42 → 0.30/0.55). The
        // curve stays the darkest ink; the field reads as DATA at feed scale.
        g.addColorStop(0, (0, theme_1.rgba)(tone0, 0.30));
        g.addColorStop(0.18, (0, theme_1.rgba)(tone0, 0.55));
        g.addColorStop(1, (0, theme_1.rgba)(tone0, 0.28));
        ctx.fillStyle = g;
        ctx.fill();
        ctx.restore();
    }
    else if (series.length === 2) {
        // U-07/FL-34 (visual review): two-series journeys filled each curve to
        // the plot floor — the upper fill covered the lower series' entire
        // field (the debt beat's teal vanished under coral mud). The premium
        // read: fill the BAND BETWEEN the two curves — the gap IS the story
        // (the film's own K divergence), each side keeps its own stroke, and
        // the overlap mud is gone by construction.
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w * reveal, h);
        ctx.clip();
        const ptsA = toPx(series[1], x, y, w, h, yMin, yMax);
        const ptsB = toPx(series[0], x, y, w, h, yMin, yMax);
        ctx.beginPath();
        ctx.moveTo(ptsA[0].x, ptsA[0].y);
        for (const pt of ptsA)
            ctx.lineTo(pt.x, pt.y);
        for (let k = ptsB.length - 1; k >= 0; k--)
            ctx.lineTo(ptsB[k].x, ptsB[k].y);
        ctx.closePath();
        const spreadOf = (sr) => Math.max(...sr.points.map((p) => p[1])) - Math.min(...sr.points.map((p) => p[1]));
        const hiTone = spreadOf(series[1]) >= spreadOf(series[0])
            ? ((0, theme_1.TONE)(series[1].tone).vivid ?? (0, theme_1.TONE)(series[1].tone).main)
            : ((0, theme_1.TONE)(series[0].tone).vivid ?? (0, theme_1.TONE)(series[0].tone).main);
        const gB = ctx.createLinearGradient(0, y, 0, y + h);
        gB.addColorStop(0, (0, theme_1.rgba)(hiTone, 0.20));
        gB.addColorStop(0.18, (0, theme_1.rgba)(hiTone, 0.38));
        gB.addColorStop(1, (0, theme_1.rgba)(hiTone, 0.12));
        ctx.fillStyle = gB;
        ctx.fill();
        ctx.restore();
    }
    else {
        // U-08 (VISUAL MARKET REVIEW — CHART INTERIORS): multi-series journeys
        // drew NO area fill at all — the employment/debt frames shipped as a
        // white void with two thin lines (the B-11 evidence class). Every
        // series now carries its own soft tone field under the stroke: the
        // card's interior reads as two data masses diverging — the film's own
        // K metaphor — instead of a blank slab. (3+ series keep per-series
        // fields at the reduced register so crossings stay layered, not mud.)
        for (let siF = series.length - 1; siF >= 0; siF--) {
            const srF = series[siF];
            const toneF = (0, theme_1.TONE)(srF.tone).vivid ?? (0, theme_1.TONE)(srF.tone).main;
            ctx.save();
            ctx.beginPath();
            ctx.rect(x, y, w * reveal, h);
            ctx.clip();
            const ptsF = toPx(srF, x, y, w, h, yMin, yMax);
            ctx.beginPath();
            ctx.moveTo(ptsF[0].x, y + h);
            for (const pt of ptsF)
                ctx.lineTo(pt.x, pt.y);
            ctx.lineTo(ptsF[ptsF.length - 1].x, y + h);
            ctx.closePath();
            const gF = ctx.createLinearGradient(0, y, 0, y + h);
            // V3b PATCH: the same soft top the single-series fill got — the
            // multi-series fields no longer print a hard edge at the plot rail.
            gF.addColorStop(0, (0, theme_1.rgba)(toneF, siF === 0 ? 0.20 : 0.15));
            gF.addColorStop(0.18, (0, theme_1.rgba)(toneF, siF === 0 ? 0.42 : 0.32));
            gF.addColorStop(1, (0, theme_1.rgba)(toneF, siF === 0 ? 0.17 : 0.11));
            ctx.fillStyle = gF;
            ctx.fill();
            ctx.restore();
        }
    }
    // series pixel polylines — computed once, shared by the draw loop and the
    // PHASE 3 item 3.1 annotation discipline (the stroke-avoidance search
    // needs the same polyline the pen is drawing)
    const seriesPxAll = series.map((s) => toPx(s, x, y, w, h, yMin, yMax));
    // series lines
    series.forEach((s, si) => {
        const tone = (0, theme_1.TONE)(s.tone);
        // v10 (panel COLOR-3): vivid stroke ink — one step brighter than the
        // text-safe tone, so the LINE survives the transcode on a phone while
        // every label keeps its AA contrast.
        // B-TRACK (§4.2): on the DATA LAB plate the teal family would die
        // against the slate — every series stroke lightens one step toward
        // white (the vivid ramp keeps the hue; the plate keeps the commit).
        const strokeCol = (0, theme_1.roomLookNow)() === 'lab'
            ? (0, theme_1.mixHex)(tone.vivid ?? tone.main, '#FFFFFF', 0.34)
            : tone.vivid ?? tone.main;
        const pts = seriesPxAll[si];
        // P1-4 (report §12.4): reveal by cumulative ARC LENGTH, not point count.
        // The old floor(pts.length * reveal) drew a fixed number of points per
        // tick — a plotter pen moving at constant speed regardless of the data.
        // Keying the reveal to travelled distance makes the line ACCELERATE
        // down steep trends and crawl across flats — the read of live data
        // being drawn by the market, not by a machine. The head is interpolated
        // inside the current segment so the tip moves smoothly at 30fps.
        const segLen = [0];
        for (let k = 1; k < pts.length; k++) {
            segLen[k] = segLen[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
        }
        const totalL = segLen[segLen.length - 1];
        const targetL = totalL * reveal;
        let nVisible = 1;
        while (nVisible < pts.length && segLen[nVisible] < targetL)
            nVisible++;
        let vis = pts.slice(0, Math.max(2, nVisible));
        if (reveal < 0.999 && nVisible < pts.length) {
            const seg0 = segLen[nVisible - 1];
            const seg1 = segLen[nVisible];
            if (seg1 > seg0) {
                const f = (targetL - seg0) / (seg1 - seg0);
                const lastVis = vis[vis.length - 1];
                vis = [...vis, {
                        x: lastVis.x + (pts[nVisible].x - lastVis.x) * f,
                        y: lastVis.y + (pts[nVisible].y - lastVis.y) * f,
                    }];
            }
        }
        // glow underlay
        // PHASE-0 (report §6, Fix 3 — chartJourney RMS 26.9, flat-frame flag):
        // the underlay runs at full vivid alpha 0.16 -> 0.24 and the main
        // line's default width rises 5.5 -> 6.5 — the journey chart IS the
        // frame; its ink mass carries the contrast.
        ctx.strokeStyle = (0, theme_1.rgba)(strokeCol, 0.24);
        ctx.lineWidth = lineWidth * 2.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        strokePath(ctx, vis);
        // main line
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = lineWidth;
        strokePath(ctx, vis);
        // head glow while drawing — PHASE 3 item 3.2: the head FADES over the
        // final approach (the last 3.8% of the reveal, where the settle ease is
        // already decelerating) instead of surviving at full strength until the
        // one-frame swap. The pen visibly lifts off the paper.
        const headFade = 1 - (0, easing_1.clamp01)((reveal - 0.962) / 0.034);
        if (reveal < 0.999 && vis.length > 1 && headFade > 0) {
            const head = vis[vis.length - 1];
            ctx.save();
            ctx.globalAlpha = headFade;
            const gr = 26 * (0.7 + 0.3 * headFade);
            const g = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, gr);
            g.addColorStop(0, (0, theme_1.rgba)(strokeCol, 0.55));
            g.addColorStop(1, (0, theme_1.rgba)(strokeCol, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(head.x, head.y, gr, 0, Math.PI * 2);
            ctx.fill();
            const cr = 7 * (0.6 + 0.4 * headFade);
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(head.x, head.y, cr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = strokeCol;
            ctx.beginPath();
            ctx.arc(head.x, head.y, cr * 0.72, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
        // D4 FIX (100-Judge report Track D — FOLLOW-THROUGH ON THE DATA ITSELF):
        // the pen finishing the line now OVERSHOOTS — at draw completion the
        // last segment extends 3px past the endpoint and settles back, the
        // drawn-ink equivalent of the scarf's settle. Two frames, keyed to the
        // same doneAt pulse as the endpoint dot, scrub-safe.
        if (opts.doneAt !== undefined && reveal >= 0.999 && vis.length > 1) {
            const over = (0, easing_1.landPulse)(t - opts.doneAt);
            if (over > 0.02) {
                const a2 = vis[vis.length - 2];
                const b2 = vis[vis.length - 1];
                const dx2 = b2.x - a2.x, dy2 = b2.y - a2.y;
                const L2 = Math.hypot(dx2, dy2) || 1;
                ctx.strokeStyle = strokeCol;
                ctx.lineWidth = lineWidth;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(b2.x, b2.y);
                ctx.lineTo(b2.x + (dx2 / L2) * 3 * over, b2.y + (dy2 / L2) * 3 * over);
                ctx.stroke();
            }
        }
        // U12 (VISUAL MARKET REVIEW - THE OWNED VERB): the walk-the-line verb
        // PLANTS A FLAG at the endpoint - a gold pennant on an ink pole rises
        // 600ms after the draw completes, with the same settle language as the
        // endpoint dot. The line is not just drawn: it is CLAIMED.
        if (opts.flag && opts.doneAt !== undefined && t > opts.doneAt + 120 && vis.length > 1) {
            const b2 = vis[vis.length - 1];
            const fp = (0, easing_1.easeOutBack)((0, easing_1.clamp01)((t - opts.doneAt - 120) / 600));
            const poleH = 34 * fp;
            ctx.save();
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.9);
            ctx.lineWidth = 3.5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(b2.x, b2.y);
            ctx.lineTo(b2.x, b2.y - poleH);
            ctx.stroke();
            // the pennant - a gold triangle streaming toward the frame's interior
            ctx.fillStyle = theme_1.PALETTE.gold;
            ctx.beginPath();
            ctx.moveTo(b2.x, b2.y - poleH);
            ctx.lineTo(b2.x + 26 * fp, b2.y - poleH + 8);
            ctx.lineTo(b2.x, b2.y - poleH + 17);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.65);
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.restore();
        }
        // PHASE 3 item 3.2 — THE ENDPOINT DOT: a 140ms easeOutBack scale-in
        // keyed to `doneAt` (the caller's draw-completion instant), replacing
        // the one-frame head swap the audit flagged. The pulse only starts once
        // the pop has fully landed — the dot arrives, then breathes.
        if (reveal >= 0.999 && opts.emphasizeLast !== false) {
            const last = vis[vis.length - 1];
            const pop = opts.doneAt !== undefined ? (0, easing_1.clamp01)((t - opts.doneAt) / 140) : 1;
            if (pop > 0) {
                // B25 FIX (VISUAL MARKET REVIEW - THE FOREVER TICKER): the endpoint
                // pulsed on sin(t/350) with no end state - every chart scene blinked
                // forever. Three decaying pulses over 900ms, then the dot sits
                // static: the arrival is an event, not a screensaver.
                const pAge = t - (opts.doneAt ?? 0) - 140;
                const pulse = pop >= 1 && pAge > 0 && pAge < 900
                    ? (0.5 + 0.5 * Math.sin((pAge / 900) * Math.PI * 6)) * (1 - pAge / 900)
                    : 0;
                const scale = (0, easing_1.easeOutBack)(pop);
                ctx.fillStyle = '#fff';
                ctx.beginPath();
                ctx.arc(last.x, last.y, Math.max(0.5, (9 + pulse * 2) * scale), 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = strokeCol;
                ctx.beginPath();
                ctx.arc(last.x, last.y, Math.max(0.4, 6.5 * scale), 0, Math.PI * 2);
                ctx.fill();
            }
            // P4 (CHART IMPACT GRAMMAR): the pen finishing the line is an EVENT.
            // U-11 (VISUAL MARKET REVIEW — CUT THE CONFETTI ON NUMBERS): the gold
            // sparkle burst on every chart completion fired celebration VFX on
            // dry data — the category tell of template explainers. The data-true
            // event stays (the 140ms endpoint pop + the three decaying pulses
            // above); the sprinkles are retired. Chapter cards and the end screen
            // keep their own celebratory sparkles.
            // (retired: sparkles(ctx, last.x, last.y, t, opts.doneAt, { count: 8, gold: true, radius: 90 }))
        }
        void si;
    });
    // A6.2 round-2: the x-labels paint ABOVE the area/line layers (they were
    // recorded during the first pass) — committed ink, never a ghost.
    if (drawnXLabels.length) {
        ctx.save();
        (0, theme_1.setFont)(ctx, axSizeTop, axWeightTop);
        ctx.fillStyle = (0, theme_1.rgba)((0, theme_1.roomInk)().ink, 0.9);
        for (const dl of drawnXLabels) {
            ctx.textAlign = dl.anchor === 'start' ? 'left' : dl.anchor === 'end' ? 'right' : 'center';
            ctx.fillText(dl.label, dl.lx, dl.row2 ? y + h - 12 - Math.round(axSizeTop * 1.35) : y + h - 12);
        }
        ctx.restore();
    }
    // annotations
    if (opts.annotations) {
        // ── PHASE 3 item 3.1 (100-judge audit — ANNOTATION DISCIPLINE) ─────────
        // Three rules, one system:
        //   a) THE PEN-CLOCKED PILL — a pill appears when the pen PASSES ITS OWN
        //      data point (the settled reveal crosses the point's x-fraction),
        //      not on a fixed wall-clock stagger. The leader line ties each label
        //      to the exact moment the stroke draws through its anchor — the
        //      "leader line to its exact data point" the brief asks for.
        //   b) THE TWO-PILL RULE — at most TWO plates are ever visible: when a
        //      third pill pops, the OLDEST fades out (plate + leader together),
        //      and its data DOT stays behind (the anchor is series ink, not
        //      text). At the 320px feed gate three stacked 46px plates read as
        //      mush; two never do. The fade is a 12%-of-reveal crossfade — felt,
        //      not seen.
        //   c) PILLS NEVER OVERPRINT THE SERIES STROKE — the plate's final row
        //      is searched against the polyline's own y-range inside the plate's
        //      x-span (search band inflated by the 18px arrival rise so the
        //      whole pop animation is stroke-clear too). A row whose plate would
        //      cross the stroke is rejected and the search walks outward —
        //      other side of the point first, then farther — so the series keeps
        //      its line-of-sight at every frame of the sweep. Rows already had
        //      to clear their own point (§7-D5) and the presenter lane
        //      (crownTopY); the stroke itself is now the third protected ink.
        let prevLy = -Infinity;
        // R6 (visual audit report): the RESERVE ROW — after a pill ships, its
        // row stays reserved for 800ms (the next pill keeps 56px off it even
        // through the pop animation's rise window), so consecutive annotations
        // never fight for the same band while one is still landing.
        let prevLyHoldUntil = -1;
        // B1 (market review — THE ANNOTATION PILE-UP): the 56px row rule only
        // guards the SEARCH candidates — the crown clamp and the least-harm
        // fallback can still ship a pill onto an occupied row, which is how the
        // journey's low/new/now chips stacked three deep and the Gallup
        // peak/low/now pile read as noise. Every shipped pill now resolves
        // against the OCCUPIED-RECT set of every pill already drawn: on
        // intersection it steps a full row down (then up), re-clamped, until it
        // owns clear space. Deterministic, scrub-safe — the same law the odds
        // packer already runs.
        const annOccupied = [];
        const anns = opts.annotations; // narrowed once — TS loses the guard in closures
        opts.annotations.forEach((a, i) => {
            const s = opts.series[a.series ?? 0];
            const [ax, av] = atX(s.points, a.at);
            const xf = ax / s.points[s.points.length - 1][0];
            // (a) the pen clock — the pill pops just after the pen clears its
            // point, over ~10% of the reveal
            const app = (0, easing_1.clamp01)((reveal - xf) / 0.1);
            // (a2) U-04 (VFX review F-22): the VO clock — when the beat declares
            // the sentence that cites this pill (citeAt), the pop is gated on the
            // spoken word landing too. max(pen, cite): the pill never appears
            // before EITHER its data exists or its number is being said.
            const citeApp = a.citeAt !== undefined ? (0, easing_1.clamp01)((opts.t - a.citeAt) / 220) : 1;
            const appGated = Math.min(app, citeApp);
            if (appGated <= 0)
                return;
            // (b) the two-pill rule — the exit LEADS the arrival: as the pill two
            // slots later approaches (4% of reveal before its pop), the oldest
            // plate begins yielding. The two alphas cross mid-window — at every
            // instant at most one of the pair is above 0.6, so at most TWO plates
            // ever read as present. The data dot persists after the fade.
            let exit = 0;
            const later = anns[i + 2];
            if (later) {
                const [lxP2] = atX(opts.series[later.series ?? 0].points, later.at);
                const xf2 = lxP2 / opts.series[later.series ?? 0].points[opts.series[later.series ?? 0].points.length - 1][0];
                exit = (0, easing_1.clamp01)((reveal - xf2 + 0.04) / 0.1);
            }
            const alpha = appGated * (1 - exit);
            if (alpha <= 0.01) {
                // the plate is gone, but its data dot persists — the anchor is
                // series ink, not text (rule b)
                const pyKeep = y + h - ((av - yMin) / (yMax - yMin)) * h;
                const pxKeep = x + xf * w;
                const toneKeep = (0, theme_1.TONE)(a.tone).main;
                ctx.save();
                ctx.globalAlpha = appGated;
                ctx.fillStyle = toneKeep;
                ctx.beginPath();
                ctx.arc(pxKeep, pyKeep, 6, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(pxKeep, pyKeep, 6, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
                return;
            }
            // V3b PATCH: annotations may carry a horizontal anchor offset (dx) —
            // a wide pill beside its point instead of on top of the stroke.
            const px = x + xf * w + (a.dx ?? 0);
            const py = y + h - ((av - yMin) / (yMax - yMin)) * h;
            const tone = (0, theme_1.TONE)(a.tone).main;
            const rise = (1 - (0, easing_1.easeOutCubic)(app)) * 18;
            const dyA = a.dy ?? 40;
            // AUDIT-F2/U-01 (the market-standard annotation register): the shipped
            // 62px sentence plates covered up to ~40% of the plot — the data line
            // existed only in the gaps. Premium chart grammar (Bloomberg/WSJ call-
            // outs, Becker prop-scale) keeps the on-plot tag GLANCE-SIZED: the
            // clause before the '·' separator, ≤18 chars, word-boundary truncated,
            // at the 46px body register. The full sentence stays in the VO and in
            // the scene's annotation column; the data dot + leader carry the tie.
            const annTag = (lbl) => {
                const head = lbl.split('\u00b7')[0].trim();
                const bare = head.replace(/^(crosses|dips to|hits|climbs to|falls to|reaches|falls?|rises?)\s+/i, '');
                // U-FIX F-05: the clause up to 26 chars rides IN the tag; anything
                // longer WRAPS to two rows below — never sliced mid-thought ("back
                // to its Jan" was the whole argument amputated).
                if (bare.length <= 26)
                    return bare;
                let tag = '';
                for (const wd of bare.split(/\s+/)) {
                    if (tag && (tag + ' ' + wd).length > 26)
                        break;
                    tag = tag ? tag + ' ' + wd : wd;
                }
                return (tag || bare.slice(0, 16)).trimEnd();
            };
            const tag = annTag(a.label);
            // V4 FIX (market review §2.2 — ANNOTATION CHIPS ARE CONTENT): the
            // pill system scales up one register — font 46 → 62 (7.7px → 10.3px
            // at the 320 feed) with every derived offset (top/bot/half/radius)
            // scaled proportionally, so the stroke-avoidance search, the crown
            // clamp and the collision registers all measure the REAL plate.
            // AUDIT-F2: 62 → 46 — the glance tag at the 46px body register keeps
            // the 7.6px feed height while halving the plate's plot coverage.
            const pillFS = 46;
            (0, theme_1.setFont)(ctx, pillFS, 600);
            // U-FIX F-05: the tag wraps to two rows instead of truncating — the
            // plate (and every offset that reads pillH) grows with it.
            const pillRows = tag.length <= 26 ? [tag] : wrapText(ctx, tag, 560, pillFS, 600).slice(0, 2);
            const pillH = pillRows.length > 1 ? 86 : 46;
            const pillTop = 34; // plate top above the row (0.74 × pillFS)
            const pillBot = 12; // plate bottom below the row (0.26 × pillFS)
            ctx.textAlign = 'center';
            const tw = Math.max(...pillRows.map((l) => ctx.measureText(l).width));
            // ── PHASE-0 (panel report §7-D5 — LABEL-VS-DATA-POINT ANCHORING) ──
            // The shipped defect: the pill's row was clamped AFTER the connector
            // and the data dot were already drawn — when the clamp moved the
            // plate (the 'low-23,000s · March' pill clamps above the x-label
            // band), the plate covered its own data point and the eye saw a pill
            // floating off the trough with no visible anchor. Resolution is now
            // POSITION-FIRST and clamp-proof:
            //   1. the pill's final row (clamps included) resolves BEFORE any ink;
            //   2. the plate never crowds its own point — a placement whose
            //      leader would be shorter than LEAD_MIN flips to the other side
            //      of the point (the trough annotation moves ABOVE its low — the
            //      classic premium annotation grammar);
            //   3. the dashed connector retargets the FINAL pill edge — straight
            //      when the point sits under the plate, elbowed when the x-clamp
            //      moved the plate sideways;
            //   4. the data point draws LAST — no clamp can ever plate it.
            // V4 FIX: the pill geometry constants live above the label measure —
            // the search and the plate draw share them (see the note there).
            const dotR = 6;
            const LEAD_MIN = 14; // the shortest leader that still reads as "tied"
            const half = tw / 2 + pillTop;
            const lx = Math.min(Math.max(px, x + half), Math.max(x + half, x + w - half));
            const lyMax = opts.xLabels && opts.xLabels.length ? y + h - 56 : y + h - 12;
            const yMin2 = opts.peakBand ? y + 88 : y + 52;
            // PHASE 3 fix: the walker-lane bound is part of the clamp itself — the
            // search must explore only CROWN-LEGAL rows, so the shipped row is
            // exactly the row whose stroke-overlap was measured (the v1 order —
            // search first, crown-clamp after — let the clamp silently move a
            // found-clear row back INTO the stroke)
            // B18 (Visual Quality Audit — ANNOTATION PILLS LANDING ON CHART
            // TITLES — THE INVERTED CLAMP): the walker-lane bound sat on the
            // WRONG side of the clamp. crownTopY (the walker's crown, ~208 on
            // walker charts) is ABOVE the plot's own top bound yMin2 (~290), so
            // min(max(v, yMin2), crownTopY-28) collapsed to crownTopY-28 for
            // EVERY candidate — traced on c4-gallup: both pills shipped at
            // ly=180, plate top 146, straight across the scene title band
            // (170-246). The ceiling is the plot's own bound again — the title
            // is now STRUCTURALLY unreachable — and the walker's body envelope
            // (crownX passed by the scene) is a hard skip in the search and a
            // 4000 penalty in the least-harm path: a pill yields to the walker
            // by SLIDING X, never by rising into the title.
            const crownBand = opts.crownTopY;
            const crownX = opts.crownX;
            const lyMaxC = lyMax;
            const clampRow = (v) => Math.min(Math.max(v, yMin2), lyMaxC);
            const walkerHit = (row, lxA) => {
                if (crownBand === undefined)
                    return false;
                // M3 UNIFICATION (market review §3): the walker's FULL BODY COLUMN
                // is the avoid-lane at every row — the walker stands ON the plot,
                // so a pill whose span enters his torso/hip lane plates him at any
                // row (the arbitration sweep's kind:host hits were all hip-band,
                // below the crown rows the old rule guarded). The crown-band row
                // rule below still governs head clearance; the lane rule protects
                // the body.
                if (crownX !== undefined) {
                    const laneL = lxA - tw / 2 - 16;
                    const laneR = lxA + tw / 2 + 16;
                    // U2 widen (audit flaw 6): the lane covered the torso column but
                    // the swinging arms/satchel reached wider — the hip-band hits
                    // shipped at the old ±210. The avoid-lane is the walker's full
                    // work envelope now.
                    if (laneR > crownX - 240 && laneL < crownX + 240)
                        return true;
                }
                if (row + pillBot <= crownBand - 14)
                    return false; // plate clears the crown
                if (crownX === undefined)
                    return true; // a crown-band plate with no lane x: treat as hit
                const pL = lxA - tw / 2 - 16;
                const pR = lxA + tw / 2 + 16;
                return pR > crownX - 200 && pL < crownX + 200;
            };
            // B3 FIX: the band caption's rect (right-aligned at the band's right
            // edge, drawn above) — an obstacle for the annotation search, so the
            // gold pill can never print through the gold band label again.
            const bandRect = (() => {
                if (!opts.band)
                    return null;
                (0, theme_1.setFont)(ctx, theme_1.TYPE_FLOOR, 600);
                const blw = ctx.measureText(opts.band.label).width + 36;
                const by1 = y + h - ((opts.band.to - yMin) / (yMax - yMin)) * h;
                const by2 = y + h - ((opts.band.from - yMin) / (yMax - yMin)) * h;
                const bTop = Math.min(by1, by2);
                // AUDIT-F7: the obstacle tracks the DODGED chip position (the same
                // walker-envelope slide the draw runs above).
                let blXo = x + w - 16 - blw;
                if (opts.crownX !== undefined) {
                    const crown = opts.crownX;
                    if (blXo + blw > crown - 320 && blXo < crown + 240) {
                        blXo = Math.max(x + 16, crown - 320 - blw);
                    }
                }
                (0, theme_1.setFont)(ctx, pillFS, 600);
                return [blXo, bTop - 22, blw + 32, 46];
            })();
            const bandHit = (row, lxA) => {
                if (!bandRect)
                    return false;
                const pL = lxA - tw / 2 - 16;
                const pR = lxA + tw / 2 + 16;
                const pT = row - pillTop;
                const pB = row + pillBot;
                return pR > bandRect[0] && pL < bandRect[0] + bandRect[2]
                    && pB > bandRect[1] && pT < bandRect[1] + bandRect[3];
            };
            const lyRaw = py + dyA;
            const belowLy = py + dotR + 2 + LEAD_MIN + pillTop; // pill-top clears the dot by LEAD_MIN
            const aboveLy = py - dotR - 2 - LEAD_MIN - pillH - Math.min(60, Math.abs(dyA));
            const coversPoint = (row) => {
                const top = row - pillTop;
                const bot = row + pillBot;
                if (top <= py && bot >= py)
                    return true; // plate straddles the point
                if (bot < py)
                    return py - dotR - 2 - bot < LEAD_MIN; // above: leader too short
                return top - (py + dotR + 2) < LEAD_MIN; // below: leader too short
            };
            // (c) the stroke-avoidance search — the plate rect must not cross the
            // series polyline. The metric is the TRUE stroke area inside the plate:
            // each polyline segment is clipped against the plate rect (Liang-
            // Barsky) and the clipped length × the stroke's own width is summed —
            // a diagonal graze contributes what it actually covers, not its
            // bounding box. The search walks ROWS (both sides of the point, then
            // outward) at dx=0, and — only for plates too wide for the chart's
            // clear bands — slides the plate horizontally in 80px steps (the
            // leader elbow carries the displacement, §7-D5 grammar). Every
            // candidate must also clear its own point (§7-D5) and keep 56px off
            // the previous plate's row. If the whole space fails (a chart whose
            // stroke spans every crown-legal band inside the plate's reach), the
            // candidate with the SMALLEST true overlap ships.
            const strokeW = 8; // the 6.5px stroke + antialias, rounded up
            const plateBand = (row) => [row - pillTop, row + pillBot];
            const strokeOverlap = (row, lxA) => {
                const [top, bot] = plateBand(row);
                const pL = lxA - tw / 2 - 16;
                const pR = lxA + tw / 2 + 16;
                let area = 0;
                for (const pts of seriesPxAll) {
                    for (let k = 1; k < pts.length; k++) {
                        const x0 = pts[k - 1].x, y0 = pts[k - 1].y, x1 = pts[k].x, y1 = pts[k].y;
                        // Liang-Barsky clip of the segment against the plate rect
                        const dx = x1 - x0, dy = y1 - y0;
                        let t0 = 0, t1 = 1;
                        let ok = true;
                        const clip = (p, q) => {
                            if (p === 0) {
                                if (q < 0)
                                    ok = false;
                                return;
                            }
                            const r = q / p;
                            if (p < 0) {
                                if (r > t1)
                                    ok = false;
                                else if (r > t0)
                                    t0 = r;
                            }
                            else {
                                if (r < t0)
                                    ok = false;
                                else if (r < t1)
                                    t1 = r;
                            }
                        };
                        clip(-dx, x0 - pL);
                        clip(dx, pR - x0);
                        clip(-dy, y0 - top);
                        clip(dy, bot - y0);
                        if (!ok || t1 <= t0)
                            continue;
                        const len = Math.hypot(dx, dy) * (t1 - t0);
                        area += len * strokeW;
                    }
                }
                return area;
            };
            const rowCands = [lyRaw, belowLy, aboveLy];
            // V3b PATCH (verified on c3-ndq): the ±180px candidate band let the
            // least-harm fallback ship pills ON the stroke on crowded charts. The
            // search widens (±262px, step 26) so a clear row is found before the
            // fallback ever engages; least-harm remains the last resort.
            for (let k = 1; k <= 9; k++)
                rowCands.push(belowLy + 26 * k, aboveLy - 26 * k);
            const dxCands = [0, 80, -80, 160, -160, 240, -240, 320, -320, 400, -400, 480, -480, 560, -560];
            // the slide-search right bound — the scene's certified camera-safe
            // plate edge (default: the chart's own right edge, the v1 bound)
            const slideRight = opts.slideRightMax ?? (x + w);
            let lyT = -Infinity;
            let lxF = lx;
            let bestArea = Infinity;
            let bestRow = -Infinity;
            let bestLx = lx;
            outer: for (const dx of dxCands) {
                const lxS = Math.min(Math.max(px + dx, x + half), Math.max(x + half, slideRight - half));
                if (dx !== 0 && Math.abs(lxS - lx) < Math.abs(dx) - 1)
                    continue; // clamp ate the slide
                for (const cand of rowCands) {
                    const cr = clampRow(cand);
                    if (coversPoint(cr))
                        continue;
                    if (prevLy !== -Infinity && Math.abs(cr - prevLy) < 56)
                        continue;
                    // R6: a row inside the 800ms reservation is skipped entirely
                    if (t < prevLyHoldUntil && Math.abs(cr - prevLy) < pillH + 16)
                        continue;
                    if (strokeOverlap(cr, lxS) > 0)
                        continue;
                    if (walkerHit(cr, lxS))
                        continue;
                    if (bandHit(cr, lxS))
                        continue;
                    lyT = cr;
                    lxF = lxS;
                    break outer;
                }
            }
            // U6 (upgrade pack): the occupied set includes the PEAK-BAND CHIP (the
            // 'all-time-high zone' plate) — chip-sized, not band-sized — so the
            // resolver's clear-space test covers every plate the chart draws.
            if (opts.peakBand) {
                const allPB = series[0].points;
                const pxFrac0 = opts.peakBand.from / allPB[allPB.length - 1][0];
                const pxFrac1 = opts.peakBand.to / allPB[allPB.length - 1][0];
                // R3 (F57): the obstacle rect now MEASURES the chip exactly as the
                // chip draws it (TYPE_FLOOR/600 on a white plate, width+32) instead
                // of estimating length*22+32 — the resolver clears the real plate.
                ctx.save();
                (0, theme_1.setFont)(ctx, theme_1.TYPE_FLOOR, 600);
                const pbW = ctx.measureText(opts.peakBand.label).width + 32;
                ctx.restore();
                annOccupied.push({ x: x + ((pxFrac0 + pxFrac1) / 2) * w - pbW / 2, y: y + 4, w: pbW, h: 44 });
            }
            if (lyT === -Infinity) {
                // degenerate chart — the stroke spans every reachable band. Ship the
                // candidate with the smallest residual overlap (the v1 behaviour was
                // the blind first candidate; this is the least-harm placement).
                for (const dx of [0, 160, -160, 320, -320]) {
                    const lxS = Math.min(Math.max(px + dx, x + half), Math.max(x + half, slideRight - half));
                    for (const cand of [lyRaw, belowLy, aboveLy]) {
                        const cr = clampRow(cand);
                        if (coversPoint(cr))
                            continue;
                        const area = strokeOverlap(cr, lxS)
                            + (walkerHit(cr, lxS) ? 4000 : 0)
                            + (bandHit(cr, lxS) ? 4000 : 0);
                        if (area < bestArea) {
                            bestArea = area;
                            bestRow = cr;
                            bestLx = lxS;
                        }
                    }
                }
                if (bestRow !== -Infinity) {
                    lyT = bestRow;
                    lxF = bestLx;
                }
                else {
                    lyT = clampRow(lyRaw);
                    if (coversPoint(lyT)) {
                        if (belowLy <= lyMax)
                            lyT = clampRow(Math.max(lyRaw, belowLy));
                        else if (aboveLy >= yMin2)
                            lyT = clampRow(Math.min(lyRaw, aboveLy));
                    }
                }
            }
            let lx2 = lxF; // U7: the resolver may slide x; the connector/registers below ride the final placement
            // P0 defect sweep / B18 follow-up (NOTHING PLATES HIM): if the
            // resolved placement still intersects the walker's body envelope
            // (the least-harm path can ship a residual hit on crowded charts),
            // the plate YIELDS ENTIRELY — the data dot persists (the anchor is
            // series ink, not text), the plate never covers the presenter. This
            // is the codebase's own declared rule made unconditional.
            if (walkerHit(lyT, lxF) || bandHit(lyT, lxF)) {
                const pyKeep2 = y + h - ((av - yMin) / (yMax - yMin)) * h;
                const pxKeep2 = x + xf * w;
                ctx.save();
                ctx.globalAlpha = app;
                ctx.fillStyle = tone;
                ctx.beginPath();
                ctx.arc(pxKeep2, pyKeep2, 6, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(pxKeep2, pyKeep2, 6, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
                return;
            }
            const lyC = clampRow(lyT - rise);
            // the search is crown-aware (clampRow carries the walker-lane bound),
            // so the shipped row IS the measured row — no post-clamp surprises
            // B1 (cont.): the occupied-rect resolution — the shipped row must own
            // clear space against EVERY pill already on the chart.
            let lyCrown = lyC;
            {
                // U7 (market review Table 5 — THE RESOLVER NEVER SHIPS AN OVERLAP
                // WHILE CLEAR SPACE EXISTS): the vertical steps exhaust on dense
                // charts (the c4-cb beat's wide 'multi-year low' pill had rows
                // blocked above AND below) — the resolver now also SLIDES along x
                // (60%/110% of its own width, clamped inside the plot) and retries
                // the column at each offset before conceding. X reassigns lx2, so
                // the connector and registers below ride the final placement.
                const pillW = tw + 32;
                const boundsLo = yMin2;
                const boundsHi = lyMaxC;
                const half = tw / 2;
                const xLo = x + half + 40;
                const xHi = x + w - half - 40;
                let placed = false;
                // least-harm ledger: when a fully clear cell does not exist (a dense
                // 62px-pill chart), ship the candidate with the SMALLEST overlap
                // area of everything explored — never the blind original row.
                let best = { lx: lx2, ly: lyC, area: Infinity };
                for (const xOff of [0, pillW * 0.62, -pillW * 0.62, pillW * 1.15, -pillW * 1.15]) {
                    const lxTry = Math.min(xHi, Math.max(xLo, lx2 + xOff));
                    const pillXt = lxTry - half - 16;
                    let lyTry = lyC;
                    // U2 (sweep round, this audit): the x-slide could walk a pill
                    // INTO the walker's lane after the pre-slide yield had passed —
                    // the hip-band and grip-hand hits at 240-320s. The slide skips
                    // candidates that hit the walker's body envelope or the band
                    // caption; if every offset fails, the least-harm/yield path
                    // below decides.
                    if (crownBand !== undefined && walkerHit(lyTry, lxTry))
                        continue;
                    if (bandHit(lyTry, lxTry))
                        continue;
                    for (let step = 0; step < 6; step++) {
                        // U2 (audit flaws 5-6 — THE VISUAL AIR LAW): the candidate rect
                        // tests with a 30px visual-air margin (was 10 — shipped pills
                        // could TOUCH: the stacked gold/teal pair on c3-ndq). Two pills
                        // closer than 30px now read as one unresolved collision to the
                        // search, and it keeps hunting.
                        const r = { x: pillXt - 30, y: lyTry - pillTop - 30, w: pillW + 60, h: pillH + 60 };
                        let area = 0;
                        for (const o of annOccupied) {
                            const ox = Math.max(0, Math.min(r.x + r.w, o.x + o.w) - Math.max(r.x, o.x));
                            const oy = Math.max(0, Math.min(r.y + r.h, o.y + o.h) - Math.max(r.y, o.y));
                            area += ox * oy;
                        }
                        if (area === 0) {
                            lx2 = lxTry;
                            lyCrown = lyTry;
                            placed = true;
                            break;
                        }
                        if (area < best.area)
                            best = { lx: lxTry, ly: lyTry, area };
                        const down = lyTry + pillH + 16;
                        const up = lyTry - pillH - 16;
                        lyTry = down <= boundsHi ? down : Math.max(up, boundsLo);
                    }
                    if (placed)
                        break;
                }
                if (!placed) {
                    // U7 (the yield law, from the walker-yield precedent): when NO
                    // clear cell exists anywhere the resolver explored — and the
                    // least-harm candidate still plates more than 10% of its own
                    // area — the plate YIELDS ENTIRELY. The anchor is series ink,
                    // not text: the data dot persists, the information stays in the
                    // VO. A chart that plates its own labels is worse than a chart
                    // that trusts its narration.
                    // U2 round 3 (final sweep, this audit): the 10% yield bar let
                    // 20-30px hip-band grazes ship as least-harm placements (the
                    // walker's hip register is a hard obstacle, not a preference).
                    // The bar dropped to 2%.
                    // R6 (visual audit report — PILLS YIELD, NEVER OVERLAP): the bar
                    // drops to ZERO — the least-harm path can no longer ship ANY
                    // plate-vs-plate contact. The anchor dot persists (series ink);
                    // the VO carries the label. A chart that plates its own labels —
                    // or its own pills — is worse than a chart that trusts its
                    // narration.
                    if (best.area > 0) {
                        const pyYield = y + h - ((av - yMin) / (yMax - yMin)) * h;
                        const pxYield = x + xf * w;
                        ctx.save();
                        ctx.globalAlpha = app;
                        ctx.fillStyle = (0, theme_1.TONE)(a.tone).main;
                        ctx.beginPath();
                        ctx.arc(pxYield, pyYield, 6, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.strokeStyle = '#fff';
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.arc(pxYield, pyYield, 6, 0, Math.PI * 2);
                        ctx.stroke();
                        // F16 (visual-judgment report — THE YIELD LEAVES A NUMBER): the
                        // yield law removed the pill and shipped a bare dot where the
                        // narration cites a value — information that went nowhere
                        // visible. The anchor keeps a microtag: the label's leading
                        // token ('−45', '+18%') in the series tone, 34px, no plate —
                        // small enough that the collision the pill yielded to cannot
                        // recur, visible enough that the dot speaks its number.
                        (0, theme_1.setFont)(ctx, 34, 600);
                        const tag = a.label.split(/\s+/)[0] ?? '';
                        const tagW = ctx.measureText(tag).width;
                        ctx.textAlign = 'right';
                        ctx.fillStyle = (0, theme_1.TONE)(a.tone).main;
                        ctx.fillText(tag, pxYield - 16, pyYield + 12);
                        (0, collision_1.registerText)('anno:yieldtag', pxYield - 16 - tagW, pyYield - 10, tagW + 8, 40);
                        ctx.restore();
                        exports.chartDebug.pills.push({ label: a.label, rect: [0, 0, 0, 0], alpha: 0, strokeOverlapPx: 0 });
                        prevLy = lyC;
                        return;
                    }
                    lx2 = best.lx;
                    lyCrown = best.ly;
                }
                // U2: the shipped rect stores its own 16px keep-out so every later
                // pill measures against the AIR, not the glyph edge.
                annOccupied.push({ x: lx2 - half - 16 - 16, y: lyCrown - pillTop - 16, w: pillW + 32, h: pillH + 32 });
            }
            // U6 (upgrade pack): the last guard — if the shipped placement still
            // intersects a plate already on the chart, the pill YIELDS ENTIRELY
            // (the anchor dot persists; the VO carries the label). A chart that
            // plates its own labels is worse than a chart that trusts its narration.
            {
                const wSelf = tw + 32;
                // U2: the last guard measures with the same 16px air margin the
                // stored rects carry, so a shipped pill can never sit closer than
                // the air law to an earlier one.
                const rSelf = { x: lx2 - wSelf / 2 - 16, y: lyCrown - pillTop - 16, w: wSelf + 32, h: pillH + 32 };
                // the resolver's own push for THIS pill is the set's last entry — skip it
                const others = annOccupied.slice(0, Math.max(0, annOccupied.length - 1));
                const hit = others.some((o) => rSelf.x < o.x + o.w && o.x < rSelf.x + rSelf.w && rSelf.y < o.y + o.h && o.y < rSelf.y + rSelf.h);
                if (hit) {
                    // F16: the last-guard yield keeps the anchor's number too (see the
                    // placement-resolver yield above — same microtag grammar).
                    const pyY2 = y + h - ((av - yMin) / (yMax - yMin)) * h;
                    const pxY2 = x + xf * w;
                    ctx.save();
                    ctx.globalAlpha = alpha;
                    ctx.fillStyle = (0, theme_1.TONE)(a.tone).main;
                    ctx.beginPath();
                    ctx.arc(pxY2, pyY2, 6, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = '#fff';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(pxY2, pyY2, 6, 0, Math.PI * 2);
                    ctx.stroke();
                    (0, theme_1.setFont)(ctx, 34, 600);
                    const tag2 = a.label.split(/\s+/)[0] ?? '';
                    const tagW2 = ctx.measureText(tag2).width;
                    ctx.textAlign = 'right';
                    ctx.fillText(tag2, pxY2 - 16, pyY2 + 12);
                    (0, collision_1.registerText)('anno:yieldtag2', pxY2 - 16 - tagW2, pyY2 - 10, tagW2 + 8, 40);
                    ctx.restore();
                    exports.chartDebug.pills.push({ label: a.label + ' (yielded)', rect: [0, 0, 0, 0], alpha: 0, strokeOverlapPx: 0 });
                    prevLy = lyC;
                    return;
                }
            }
            ctx.save();
            ctx.globalAlpha = alpha;
            // the connector — retargeted to the FINAL pill edge (§7-D5); it fades
            // WITH the plate under the two-pill rule (rule b)
            ctx.strokeStyle = (0, theme_1.rgba)(tone, 0.75);
            ctx.lineWidth = 2.5;
            ctx.setLineDash([4, 5]);
            {
                const pillL = lx2 - tw / 2 - 16;
                const pillR = lx2 + tw / 2 + 16;
                const pillT = lyCrown - pillTop;
                const pillB = lyCrown + pillBot;
                const below = pillT > py;
                ctx.beginPath();
                if (px >= pillL && px <= pillR) {
                    ctx.moveTo(px, below ? py + dotR + 2 : py - dotR - 2);
                    ctx.lineTo(px, below ? pillT : pillB);
                }
                else {
                    const edgeX = px < pillL ? pillL : pillR;
                    const rowY = (pillT + pillB) / 2;
                    ctx.moveTo(px, below ? py + dotR + 2 : py - dotR - 2);
                    ctx.lineTo(px, rowY);
                    ctx.lineTo(edgeX, rowY);
                }
                ctx.stroke();
            }
            ctx.setLineDash([]);
            // label pill — AUDIT-ROUND-2 (fix 1, panel round 2): the annotation is
            // READ text riding the chart's busiest moments — 46px (the middle of
            // the audit's 40-60px body band); the re-review found 40 still
            // borderline at the 320px gate.
            // PLAYBOOK D3 follow-up: the x-clamp margin 18 → 34 — a wide pill
            // ("−33 · still worth…) still crossed the chart's left bound under
            // the exit camera (edge @292-312s, up to 64px). The clamp now
            // accounts for the pill's plate + shadow, and the pill YIELDS to
            // inside the plot when the label is wider than the tail space.
            // AUDIT-ROUND-2 (C3 — the chartJourney title/badge collision): the
            // label pill's y was UNCLAMPED — a high annotation (dy:-46) rose past
            // the chart's top edge and plated the scene title band ("the scene
            // title is clipped by an annotation badge", the audit's
            // strongest-data-scene finding). The pill now clamps INSIDE the chart
            // body: never above the chart's own top rail.
            // D-5 (100-judge dossier): it now also bottom-clamps ABOVE the x-label
            // band when the chart carries axis labels — the "low-23,000s · March"
            // pill used to plate the "last Oct" tick label on frame 06-chartJourney.
            (0, collision_1.registerRect)(`annotation:${a.label.slice(0, 14)}`, lx2 - tw / 2 - 16, lyCrown - pillTop, tw + 32, pillH);
            (0, collision_1.registerText)(`annotationTxt:${a.label.slice(0, 14)}`, lx2 - tw / 2 - 16, lyCrown - pillTop, tw + 32, pillH);
            prevLy = lyCrown; // the next pill keeps 56px off this row
            prevLyHoldUntil = t + 800; // R6: the row stays reserved through the pop
            // the verification hook — the DRAWN rect and its residual stroke
            // overlap (the search tested lyT; the crown clamp may have moved the
            // row, so the probe measures the shipped position)
            exports.chartDebug.pills.push({
                label: a.label,
                rect: [lx2 - tw / 2 - 16, lyCrown - pillTop, tw + 32, pillH],
                alpha,
                strokeOverlapPx: strokeOverlap(lyCrown, lx2),
            });
            ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0.10);
            // PANEL-12 / P3-3: one-light rule (−5, +7), matching theme.chip
            (0, theme_1.roundRect)(ctx, lx2 - tw / 2 - 16 - 5, lyCrown - pillTop + 7, tw + 32, pillH, pillH / 2);
            ctx.fill();
            ctx.fillStyle = '#fff';
            (0, theme_1.roundRect)(ctx, lx2 - tw / 2 - 16, lyCrown - pillTop, tw + 32, pillH, pillH / 2);
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = (0, theme_1.rgba)(tone, 0.55);
            (0, theme_1.roundRect)(ctx, lx2 - tw / 2 - 16, lyCrown - pillTop, tw + 32, pillH, pillH / 2);
            ctx.stroke();
            ctx.fillStyle = tone;
            // V4: the label centers in the scaled plate (baseline = center + 22)
            // AUDIT-F2: the glance TAG draws, not the sentence — the data keeps
            // its line-of-sight and the VO carries the full clause.
            pillRows.forEach((ln, i) => {
                ctx.fillText(ln, lx2, lyCrown - pillTop + pillH / 2 + 16 + (i - (pillRows.length - 1) / 2) * 40);
            });
            ctx.restore();
            // the data point — drawn LAST so no clamp can ever plate it (§7-D5);
            // it rides `app` only (rule b: the dot stays after the plate fades)
            ctx.save();
            ctx.globalAlpha = app;
            ctx.fillStyle = tone;
            ctx.beginPath();
            ctx.arc(px, py, dotR, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(px, py, dotR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        });
    }
    ctx.restore();
}
function toPx(s, x, y, w, h, yMin, yMax) {
    // R3 (F56): zero/empty domain guard — an empty or zero-x series must not
    // divide by zero (NaN coordinates used to print "NaN" axis frames).
    const lastPt = s.points[s.points.length - 1];
    const lastX = lastPt && lastPt[0] ? lastPt[0] : 1;
    const span = yMax - yMin;
    return s.points.map(([mx, mv]) => ({
        x: x + (mx / lastX) * w,
        y: y + h - ((span ? (mv - yMin) / span : 0.5)) * h,
    }));
}
function atX(points, at) {
    // R3 (F56): empty series / zero-domain guards — a degenerate feed must
    // yield a finite answer, never NaN geometry downstream.
    if (!points.length)
        return [at, 0];
    for (let i = 0; i < points.length - 1; i++) {
        if (points[i][0] <= at && points[i + 1][0] >= at) {
            const f = (at - points[i][0]) / (points[i + 1][0] - points[i][0]);
            return [at, (0, easing_1.lerp)(points[i][1], points[i + 1][1], f)];
        }
    }
    return points[points.length - 1];
}
function strokePath(ctx, pts) {
    if (pts.length < 2)
        return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
        const xc = (pts[i].x + pts[i + 1].x) / 2;
        const yc = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
    }
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    ctx.quadraticCurveTo(prev.x + (last.x - prev.x) * 0.25, prev.y + (last.y - prev.y) * 0.25, last.x, last.y);
    ctx.stroke();
}
// ── Pie / donut ──────────────────────────────────────────────────────────────
function pieChart(ctx, opts) {
    const { cx, cy, r, slices, p, t, pullAt } = opts;
    // R3 (F56): zero-total guard — an all-zero feed must not divide by zero.
    const total = slices.reduce((n, s) => n + s.value, 0) || 1;
    const sweep = (0, easing_1.easeInOutCubic)((0, easing_1.clamp01)(p / 0.6)) * Math.PI * 2;
    let a0 = -Math.PI / 2;
    const gap = 0.028;
    slices.forEach((s, i) => {
        const frac = s.value / total;
        const a1 = a0 + frac * Math.PI * 2;
        const drawA1 = Math.min(a1, a0 + frac * sweep);
        const appeared = (0, easing_1.clamp01)((p - 0.08 * i) / 0.4);
        // U12 (VISUAL MARKET REVIEW - THE OWNED VERB): the highlighted wedge
        // PULLS OUT 30px along its bisector once the scene hands over the
        // pull instant (pullAt) - the host grips it and draws it out of the
        // pie. Two-handed staging lives at the call site; the geometry here.
        const pullP = pullAt !== undefined && s.tone && s.tone !== 'muted'
            ? (0, easing_1.easeOutBack)((0, easing_1.clamp01)((t - pullAt) / 620))
            : 0;
        if (appeared > 0 && drawA1 > a0 + 0.001) {
            const toneObj = (0, theme_1.TONE)(s.tone);
            const tone = toneObj.main;
            const isHi = !!s.tone && s.tone !== 'muted';
            const pop = 1 + (isHi ? (0, easing_1.easeOutBack)(appeared) * 0.028 : 0);
            const rr = r * pop * (0.94 + 0.06 * (0, easing_1.easeOutQuad)(appeared));
            // the pulled wedge's apex rides the bisector
            const midA = (a0 + a1) / 2;
            const ox = Math.cos(midA) * 30 * pullP;
            const oy = Math.sin(midA) * 30 * pullP;
            const scx = cx + ox, scy = cy + oy;
            ctx.save();
            // v8: the "other" segment — track color at 0.62 (was warm greige at
            // 0.5): the panel read it as "a stain next to the gold wedge"
            // PREMIUM UPGRADE FIX 3 (100-judge critique §5.1): highlighted pie wedges
            // use the vivid data-ink so the wedge mass survives the phone transcode.
            // PHASE 2 (audit Table 6 — PIE REMAINDER CONTRAST): the muted track at
            // 0.62 measured "a near-invisible pale disc" (frame 07, 5.9). The
            // remainder fills with the SAGE register at full opacity — visibly
            // a second data mass against the gold wedge, still subordinate to it
            // (the audit's mockup: "the 62 percent remainder lifted to visible
            // sage"). The legend's muted swatch matches (scenes-data).
            ctx.fillStyle = isHi ? (toneObj.vivid ?? tone) : (0, theme_1.mixHex)(theme_1.PALETTE.sage, theme_1.PALETTE.ink, 0.42); // S5: mid-slate remainder — sage-on-sage read as a stain
            ctx.beginPath();
            ctx.moveTo(scx, scy);
            ctx.arc(scx, scy, rr, a0 + gap, drawA1 - gap);
            ctx.closePath();
            ctx.fill();
            // B6 FIX (100-JUDGE PANEL REPORT §2.2 — THE PIE REMAINDER IS A
            // STAIN): the sage remainder had NO EDGE — an amorphous blob against
            // the solid gold wedge, the frame's whole argument lopsided. The
            // report's prescription: "solid sage wedge with ink outline and
            // wedge geometry". Every wedge now carries a committed ink outline
            // (0.9 alpha, 2.5px) — both masses of the split read as drawn
            // geometry at every rig.
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.9);
            ctx.lineWidth = 2.5;
            ctx.lineJoin = 'round';
            ctx.stroke();
            ctx.restore();
        }
        a0 = a1;
    });
    if (opts.donut) {
        ctx.fillStyle = theme_1.PALETTE.bgTop;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = theme_1.PALETTE.cardBorder;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
        ctx.stroke();
    }
    if (opts.centerBig && p > 0.55) {
        const ap = (0, easing_1.clamp01)((p - 0.55) / 0.3);
        ctx.save();
        ctx.globalAlpha = ap;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        // S5 round-2: the deepened slate remainder sat behind the center value —
        // ink-on-slate was dark-on-dark. A cream value disc restores contrast
        // for every slice variant.
        ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.card, 0.94);
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.60, 0, Math.PI * 2);
        ctx.fill();
        // R4/U8 (F15 — GROW OR STOP PRETENDING): the center numeral scaled to
        // r*0.52 (=29px on the small c3 donut) and 'of the whole' to r*0.13
        // (=7px) — both clamped by setFont and both flagged by the new gate.
        // The numeral floors at 34; the sub-label draws only when the donut is
        // large enough to hold it at the floor (r >= 110) — small donuts drop
        // it, the numeral carries the meaning alone.
        (0, theme_1.setFont)(ctx, Math.max(34, Math.round(r * 0.52)), 700);
        ctx.fillStyle = theme_1.PALETTE.ink;
        ctx.fillText(opts.centerBig, cx, cy - 6);
        if (r >= 110) {
            (0, theme_1.setFont)(ctx, 34, 600);
            ctx.fillStyle = theme_1.PALETTE.inkSoft;
            ctx.fillText('of the whole', cx, cy + r * 0.26);
        }
        ctx.restore();
    }
    void t;
}
// ── Comparison bars ──────────────────────────────────────────────────────────
function barRow(ctx, opts) {
    const { x, y, w, rowH, label, value, maxV, p, tone = 'up', suffix = '%', lean = 0 } = opts;
    const growE = (0, easing_1.easeOutQuad)((0, easing_1.clamp01)(p / 0.55));
    const overshoot = (0, easing_1.easeOutBack)((0, easing_1.clamp01)(p / 0.7));
    // R3 (F56): zero-max guard — a degenerate feed must not produce a
    // divide-by-zero bar width (NaN geometry).
    const bw = Math.max(6, (maxV > 0 ? value / maxV : 0) * w * growE * (0.94 + 0.06 * overshoot));
    const c = (0, theme_1.TONE)(tone).main;
    // PREMIUM UPGRADE FIX 3 (100-judge critique §5.1): bar data fills use the
    // VIVID data-ink (upVivid/downVivid) — one step brighter than tone.main so
    // the bar survives the platform re-encode on a phone. Gradient alpha raised
    // 0.78 → 0.92 so the fill reads as solid mass, not watercolor.
    const cVivid = (0, theme_1.TONE)(tone).vivid ?? c;
    // B18 (Visual Quality Audit — "the +44% Mag-7 bar a barely-visible
    // stub"): the muted register COMMITS. The raw sage fill on the cream
    // field probed ~8 luminance points over the track — data invisible.
    // The muted fill deepens 45% toward ink (still the quiet register, now
    // readable), gains a crisp ink edge like every drawn object, and the
    // value numeral rides ink instead of sage.
    const muted = tone === 'muted';
    const cFill = muted ? (0, theme_1.mixHex)(theme_1.PALETTE.sage, theme_1.PALETTE.ink, 0.60) : cVivid; // REPORT-D2: one-step tone commitment — the muted bar separates from the 0.30 track at 320px
    // P4: the land event — shake the row while the impact ring opens.
    const landAge = opts.t !== undefined && opts.landT !== undefined ? opts.t - opts.landT : -1;
    const shake = landAge >= 0 && landAge < 60 ? (0, effects_1.microShake)(opts.t, opts.landT, 5) : { dx: 0, dy: 0 };
    ctx.save();
    if (shake.dx || shake.dy)
        ctx.translate(shake.dx, shake.dy);
    // label
    ctx.textBaseline = 'alphabetic';
    (0, theme_1.setFont)(ctx, 34, 600);
    ctx.fillStyle = (0, theme_1.roomInk)().ink;
    ctx.textAlign = 'left';
    // U-07/FL-16 (visual review): the label's baseline sat 12px above the
    // track — at the 320 twin the short ink bar read as printing THROUGH its
    // own label. The gap widens to 26px (the register rect moves with it).
    (0, collision_1.registerRect)(`barRow:${label.slice(0, 14)}`, x, y + rowH * 0.5 - 58, Math.min(ctx.measureText(label).width, w), 40);
    ctx.fillText(label, x, y + rowH * 0.5 - 28);
    // bar track — v8: cool track at 0.3 (was warm greige 0.25)
    const by = y + rowH * 0.5 - 2;
    ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.track, 0.30);
    (0, theme_1.roundRect)(ctx, x, by, w, 30, 15);
    ctx.fill();
    // value bar
    // B10 FIX (100-Judge report — MUTED DATA INK): the gradient fill read as
    // watercolor at the feed — bars commit to a FLAT full-alpha vivid fill
    // (the report's "flat vivid fills at full alpha, no gradient") with the
    // crisp ink edge on every row, not just the muted ones.
    ctx.fillStyle = cFill;
    // U12: the LEAN - when the host rests his weight on this bar the filled
    // mass bends toward him (a 0.012rad rotation about the planted base; the
    // track stays straight so the bend READS as the bar carrying load).
    const leanT = lean > 0
        ? (ctx.save(), ctx.translate(x, by + 15), ctx.rotate(0.012 * lean), ctx.translate(-x, -(by + 15)))
        : null;
    (0, theme_1.roundRect)(ctx, x, by, Math.max(30, bw), 30, 15);
    ctx.fill();
    ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.5);
    ctx.lineWidth = 1.5;
    (0, theme_1.roundRect)(ctx, x, by, Math.max(30, bw), 30, 15);
    ctx.stroke();
    if (leanT !== null)
        ctx.restore();
    // value text
    // R3 (F55): the numeral is measured, CLAMPED inside the track (a maxed
    // bar used to push it past the card edge) and REGISTERED. When the clamp
    // forces it onto the fill, it switches to white (AA-large on the vivid
    // data ink) so it never prints ink-on-ink. (Drawn before the land ring
    // so the ring can stop short of the numeral.)
    const isGold = tone === 'gold';
    (0, theme_1.setFont)(ctx, 34, 700);
    // U-05 (VFX review F-02): signed, locale-formatted values — a down-tone
    // bar can now print its negative sign, and thousands group for large
    // values (Plain Bagel numeric-credibility benchmark: one register).
    const valStr = `${value < 0 ? '' : '+'}${value.toLocaleString('en-US')}${suffix}`;
    const valWid = ctx.measureText(valStr).width;
    const capXv = x + Math.max(30, bw);
    let vx = capXv + 18;
    const onFill = vx + valWid > x + w - 6 && vx + valWid > capXv + 6;
    if (vx + valWid > x + w - 6)
        vx = x + w - valWid - 6;
    ctx.fillStyle = isGold ? theme_1.PALETTE.goldDeep : onFill ? theme_1.PALETTE.white : muted ? theme_1.PALETTE.ink : c;
    ctx.textAlign = 'left';
    ctx.fillText(valStr, vx, by + 25);
    (0, collision_1.registerRect)(`barRowVal:${label.slice(0, 14)}`, vx - 4, by - 12, valWid + 8, 44);
    // P4 — the ring fires from the bar CAP the instant the growth completes:
    // the record bar arriving is an EVENT the camera acknowledges (furniture
    // register — 60px radius, tone color; the guard layout is untouched).
    // R3 (F55): the ring's radius stops short of the value numeral — it may
    // no longer sweep THROUGH the text at the same height.
    if (landAge >= 0 && landAge < 380) {
        const ringCapX = x + (maxV > 0 ? value / maxV : 0) * w;
        const ringR = Math.max(0, Math.min(60, vx - 8 - ringCapX));
        if (ringR >= 18)
            (0, effects_1.impactRing)(ctx, ringCapX, by + 15, opts.t, opts.landT, ringR, 1, c);
    }
    // optional tag chip
    if (opts.tag) {
        const ap = (0, easing_1.clamp01)((p - 0.5) / 0.4);
        if (ap > 0) {
            (0, theme_1.setFont)(ctx, theme_1.TYPE_FLOOR, 600); // v9 (D-07): 24→28 floor
            const tw = ctx.measureText(opts.tag).width;
            // 100-JUDGE FRAME-LEDGER FIX (f202/f222 — 'best year since 2003' pill
            // overlaps the bar end): the old clamp (min of cap+slot and
            // track-right) then shifted the chip +108 right — on the LONGEST bar
            // the clamped x plus the shift landed the chip ON the bar fill (the
            // Russell row's chip printed across the gold cap). The chip now
            // follows one placement law: right of the value numeral when the
            // track has room; otherwise it right-aligns UNDER the bar cap, in
            // the row band below the fill — never on the fill, never past the
            // track end, registered either way.
            const capX = x + Math.max(30, bw);
            const chipW = tw + 30;
            // R3 (upgrade pack): the chip clears the value numeral by LAW, not by
            // luck — the slot right of the value is measured from the numeral's
            // CLAMPED draw position (vx), and the under-cap fallback clamps
            // inside the row band so the chip can never reach the next row's
            // label zone either.
            // F-27b (visual review — THE TAG PAST THE SAFE BOUND): the old fits
            // test bounded the chip by the TRACK end (x+w ≈ 1840 design) — the
            // longest row's 'best year since 2003' chip shipped past the certified
            // camera-safe text bound (1590) and clipped mid-word at 209.4s. The
            // fit law now bounds by the certified bound; over-long rows fall back
            // to the under-cap lane, which stays inside the track.
            const SAFE_TEXT_R = 1590;
            const valClear = (vx - capX) + valWid + 16;
            const fitsRight = vx + valWid + 16 + chipW <= Math.min(x + w, SAFE_TEXT_R);
            let chipX;
            let chipY;
            if (fitsRight) {
                chipX = vx + valWid + 16;
                chipY = by - 1;
            }
            else {
                chipX = Math.max(x + 4, capX - chipW);
                chipY = by + 40;
            }
            ctx.globalAlpha = ap;
            (0, collision_1.registerRect)(`barTag:${opts.tag.slice(0, 12)}`, chipX, chipY, chipW, 34);
            ctx.fillStyle = theme_1.PALETTE.goldWash;
            (0, theme_1.roundRect)(ctx, chipX, chipY, chipW, 34, 17);
            ctx.fill();
            ctx.fillStyle = theme_1.PALETTE.goldDeep;
            ctx.fillText(opts.tag, chipX + 15, chipY + 24);
            ctx.globalAlpha = 1;
        }
    }
    ctx.restore();
    return rowH;
}
// ── Dot grid (500 dots, 10 highlighted) ─────────────────────────────────────
function dotGrid(ctx, opts) {
    const { x, y, w, h, total, highlight, p, t, pluckAt } = opts;
    // v10.1: the dot field is CONTENT — the host-vs-content guard asserts the
    // side host's body envelope never plates the data field.
    (0, collision_1.registerRect)(`dotGrid:field@${Math.round(x)}`, x, y, w, h);
    const cols = 25;
    const rows = Math.ceil(total / cols);
    const cw = w / cols;
    const chh = h / rows;
    // FIX 3: 0.3 -> 0.36 — the dots grow with the register bump above.
    const dotR = Math.min(cw, chh) * 0.36;
    for (let i = 0; i < total; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const idx = row * cols + col;
        const appear = (0, easing_1.clamp01)((p * total * 1.35 - idx) / 12);
        if (appear <= 0)
            continue;
        const cx = x + col * cw + cw / 2;
        const cy = y + row * chh + chh / 2;
        const isHi = idx < highlight;
        // U12: the pluck - the highlighted dots rise 12px under the host's
        // hand, staggered 140ms per dot (a hand working along the row), a
        // settle overshoot via easeOutBack. Pure function of t: scrub-safe.
        const pluckP = pluckAt !== undefined && isHi && t > pluckAt + (idx % Math.max(1, highlight)) * 140
            ? (0, easing_1.easeOutBack)((0, easing_1.clamp01)((t - pluckAt - (idx % Math.max(1, highlight)) * 140) / 480))
            : 0;
        const pop = 1 + Math.sin(appear * Math.PI) * 0.6;
        // v9 (report P0-6): highlighted dots render 1.7× — at 1.0× with a 0.18
        // pulse the ten gold dots were indistinguishable from the 490 grey ones
        // at a glance ("almost 4 dollars of every 10" never landed). 1.7× radius
        // ≈ 3× the area reads instantly, plus a crisp ink ring so the gold dots
        // read as COUNTED, not just colored.
        // B10 FIX: the gold highlights widen to 2.2x (the report's number) —
        // ~4.8x the area of the committed field dots; the count owns the frame.
        const hiScale = 2.2;
        // R3 FIX (infinite ticker): the gold pulse used to ring on the raw
        // clock forever — a "finished" chart blinking indefinitely reads as a
        // render bug at feed scale. Each dot now pulses only while it settles
        // (its own pluck moment +1.2s decay to zero), then holds still like
        // the rest of the committed field. Pure function of t: scrub-safe.
        const pulseSettle = pluckAt !== undefined && isHi
            ? 1 - (0, easing_1.clamp01)((t - pluckAt - (idx % Math.max(1, highlight)) * 140 - 480) / 1200)
            : 0;
        const pulse = isHi ? 1 + 0.18 * Math.sin(t / 300 + idx * 1.7) * pulseSettle : 1;
        // FIX 3 (density payloads): 0.62 -> 0.8 — the wall of dots must READ
        // as mass at the 320px feed (the 0.62 register measured 2.2% info — the
        // phone gate read the field as gray mush). The gold highlight dots stay.
        // 100-JUDGE VISUAL AUDIT (Fix 2 — THE WASHED FIELD): rgba(grid, 0.8) on
        // the teal data plate measured near-invisible at the 320px gate — the
        // 500-company field, the scene's whole point, washed to nothing. The
        // field now draws in INK-SOFT at 0.5: clearly-readable dot mass at feed
        // scale, still one full register behind the ten gold highlights.
        // B10 FIX (100-Judge report — DATA INK DIES AT 320PX): the 0.5
        // ink-soft register measured as gray mush at the feed (the field is the
        // scene's whole point). The 490 non-highlight dots commit to 0.75 ink,
        // and the gold highlights widen to 2.2x (the report's own number) so
        // the counted ten own the field at a glance. Feed twin verified.
        ctx.fillStyle = isHi ? theme_1.PALETTE.gold : (0, theme_1.rgba)((0, theme_1.roomInk)().inkSoft, 0.75);
        ctx.beginPath();
        const riseY = cy - 12 * pluckP;
        ctx.arc(cx, riseY, dotR * (isHi ? hiScale : 1) * pop * pulse * appear, 0, Math.PI * 2);
        ctx.fill();
        if (isHi && appear > 0.9) {
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.5);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, riseY, dotR * hiScale * pulse + 3.5, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
}
// ── Gauge (recession odds) ───────────────────────────────────────────────────
function gauge(ctx, opts) {
    const { cx, cy, r, value, p, t, grabAt } = opts;
    // v4 (vision panel re-review): a1 was 0, not 2π. Canvas normalises the
    // grey TRACK arc (π→0 reads as the top half), but every lerp() angle below
    // then computed positions on the WRONG half — the needle rendered mirrored
    // into the label area, each colour zone wrapped ~300° (the whole ring read
    // coral), and the 25/50/75% tick labels landed in the bottom quadrants.
    const a0 = Math.PI;
    const a1 = 2 * Math.PI;
    // P0-1 (100-judge audit, Table 2 — "the pixels contradict the data"): the
    // needle angle and the displayed number now derive from ONE term. The old
    // code drove the number off `value * wob` (±5 units of swing) while the
    // needle carried a separate ±0.055rad cosmetic wobble (±1.75 units) —
    // during the settle they disagreed by up to ~5 points and the audit frame
    // caught the mismatch. Lockstep: displayed = value*wob, and the NEEDLE
    // angle = lerp(a0, a1, displayed/100). One instrument, one reading.
    // U1 (visual-audit upgrade 1): damping 60/12 — near-critically damped so
    // value*wob settles to 1.000 and the printed number rounds TRUE. The old
    // 60/7.5 frozen at 0.9705: the dial permanently printed 24% for the
    // narrated 25% and ~46% for the chip's 48% — the hero instrument
    // contradicting the narration in the same frame. Lockstep kept: the
    // needle rides the same term.
    // U-04 (VFX review F-22b): when the VO cites the gauge's value (citeAt =
    // absolute ms of the cited word), the spring window STRETCHES so the
    // number lands exactly as the word lands — number-voice contract
    // (Plain Bagel credibility benchmark). Without a cite, the spring stays
    // beat-clocked (legacy behaviour, pixels unchanged).
    const settleP = opts.citeAt !== undefined && opts.beatStart !== undefined && opts.citeAt > opts.beatStart
        ? (0, easing_1.clamp01)((t - opts.beatStart) / (opts.citeAt - opts.beatStart))
        : (0, easing_1.clamp01)(p / 0.8);
    const wob = (0, easing_1.springTo)(0, 1, settleP * 900, 60, 12);
    const displayed = Math.max(0, Math.min(118, value * wob));
    const frac = (0, easing_1.clamp01)(displayed / 100) * (0, easing_1.easeOutCubic)(settleP);
    // U12: the grab wobble - the needle RESISTS the host's hand: a damped
    // oscillation (2.1Hz, 0.02rad decaying over ~700ms) keyed to the grab
    // instant. The printed value keeps its lockstep (the wobble rides ON
    // the angle, never into the number).
    const grabP = grabAt !== undefined && t > grabAt ? Math.exp(-(t - grabAt) / 340) : 0;
    const wobA = 0; // VFXW2-F26-GRAB: the needle no longer "resists a grab" — no hand is on it (the palm sat ~185px off the tip); the dial settles on its own spring
    // U-03/U-08 (visual review round 3 — ANTICIPATION): the needle winds up
    // against the sweep for the first second — a -0.10rad pull that releases
    // into the swing. Classic anticipation on the film's one instrument.
    const anticA = p < 0.55 ? -0.10 * Math.sin((0, easing_1.clamp01)(t / 1000) * Math.PI) : 0;
    const needleA = (0, easing_1.lerp)(a0, a1, frac) + wobA + anticA;
    // arc track
    ctx.save();
    ctx.lineCap = 'round';
    // PHASE 2 (audit Table 6 — DIAL FACE): the dial gains a real face — a
    // glass disc inside the arc, an inner hairline bezel ring, and a needle
    // counterweight — so the instrument reads as an object, not a bare arc
    // with a needle. (The gauge IS chapter 4's owned hero object; this is
    // the audit's "detail-pass each prop" prescription.)
    ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.white, 0.42);
    ctx.beginPath();
    ctx.arc(cx, cy, r - 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0.22);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.track, 0.4);
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a1);
    ctx.stroke();
    // colored zones
    ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.up, 0.55);
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, (0, easing_1.lerp)(a0, a1, 0.3));
    ctx.stroke();
    ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.6);
    ctx.beginPath();
    ctx.arc(cx, cy, r, (0, easing_1.lerp)(a0, a1, 0.3), (0, easing_1.lerp)(a0, a1, 0.55));
    ctx.stroke();
    ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.down, 0.6);
    ctx.beginPath();
    ctx.arc(cx, cy, r, (0, easing_1.lerp)(a0, a1, 0.55), a1);
    ctx.stroke();
    // minor radial ticks (v4: vision panel — a gauge without interior ticks
    // cannot be read against a number; every 10% inside the ring, subtle but
    // legible — the first attempt at 0.28 alpha was invisible at 1080p)
    ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.42);
    ctx.lineWidth = 2.5;
    for (let v = 10; v < 100; v += 10) {
        if (v % 25 === 0)
            continue; // major labels already anchor the quarters
        const a = (0, easing_1.lerp)(a0, a1, v / 100);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (r - 20), cy + Math.sin(a) * (r - 20));
        ctx.lineTo(cx + Math.cos(a) * (r - 33), cy + Math.sin(a) * (r - 33));
        ctx.stroke();
    }
    // PHASE 2 (dial face): zone-boundary notches — small ink ticks ON the
    // ring at the 30%/55% boundaries and the 100% end, so the zones read as
    // segments of one instrument, not a three-color rainbow.
    ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.55);
    ctx.lineWidth = 3;
    for (const zv of [30, 55, 100]) {
        const a = (0, easing_1.lerp)(a0, a1, zv / 100);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13));
        ctx.lineTo(cx + Math.cos(a) * (r + 13), cy + Math.sin(a) * (r + 13));
        ctx.stroke();
    }
    // ticks
    // v9 (report D-03): the arc's round end caps extend to r+13 (26px stroke,
    // round caps) — the 0% and 100% labels at r+34 with ~26px half-width
    // overlapped the caps by ~4px (verified: "100%" tick plated the cap).
    // End labels now sit at r+58; mid labels keep r+34 (they sit between
    // ticks, clear of the ring).
    (0, theme_1.setFont)(ctx, theme_1.TYPE_FLOOR, 600); // v9 (D-07): 24→28 floor
    ctx.fillStyle = theme_1.PALETTE.inkFaint;
    ctx.textAlign = 'center';
    for (let v = 0; v <= 100; v += 25) {
        const a = (0, easing_1.lerp)(a0, a1, v / 100);
        const isEnd = v === 0 || v === 100;
        // U4 round 2: `endLabelInside` tucks the 100% end label INSIDE the
        // glass face — scenes whose operator stands at the dial's right margin
        // (recessionGauge) plate the outside end label with their torso; inside
        // the face it reads and the operator lane stays clean.
        let tx = cx + Math.cos(a) * (r + (isEnd ? 58 : 34));
        let ty = cy + Math.sin(a) * (r + (isEnd ? 58 : 34)) + 6;
        if (isEnd && v === 100 && opts.endLabelInside) {
            tx = cx + r - 100;
            ty = cy + 4;
        }
        ctx.fillText(`${v}%`, tx, ty);
    }
    // needle with spring
    // P1-3 (report §12.3): a REAL under-damped settle. The old term was a
    // single half-sine bulge — one swell, no oscillation, the needle never
    // crossed its target. The film already shipped a closed-form spring
    // (springTo); the needle now uses it: 900ms at stiffness 60 / damping 7.5
    // swings ~2 visible cycles around the target. (wob − 1) modulates a
    // ±0.055 rad arc term — the needle trails below target on the sweep,
    // crosses it, overshoots, and settles, like a dial with mass.
    // P0-1: the arc term now rides the SAME displayed fraction (above), so
    // the overshoot the eye tracks on the dial IS the overshoot the number
    // prints — the two can never disagree again.
    // M1 (market review §2): `needleBias` — a LIVE-INSTRUMENT fine angle
    // (radians) the scene keys to the sentence hash. It moves ONLY the
    // needle's rendered angle; the printed number keeps the lockstep value,
    // so the instrument visibly re-measures between sentences while the
    // readout stays exactly what the narration states.
    const na = needleA + (wob - 1) * 0.055 + (opts.needleBias ?? 0) * (0, easing_1.easeOutCubic)((0, easing_1.clamp01)(p / 0.8));
    // PHASE 2 (dial face): the counterweight tail opposite the pointer —
    // the mass a real dial needle carries through its pivot.
    ctx.strokeStyle = theme_1.PALETTE.ink;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(na) * 22, cy - Math.sin(na) * 22);
    ctx.lineTo(cx + Math.cos(na) * (r - 8), cy + Math.sin(na) * (r - 8));
    ctx.stroke();
    ctx.fillStyle = theme_1.PALETTE.ink;
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
    // the pivot bezel — a hairline ring seating the hub into the face
    ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0.35);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = theme_1.PALETTE.white;
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    // value — P1-3 (report §12.3): the number counts UP WITH the needle.
    // The old p>0.7 gate held the number back until the needle had already
    // finished — a gauge that settles, then its readout boots. The readout
    // now rides the same spring (wob): it sweeps with the needle, overshoots
    // with it, and lands with it. One clock, one instrument.
    {
        ctx.globalAlpha = (0, easing_1.clamp01)(p * 4); // fast fade-in over the first quarter
        ctx.textAlign = 'center';
        (0, theme_1.setFont)(ctx, 64, 700);
        ctx.fillStyle = theme_1.PALETTE.ink;
        // P0-1: the readout prints the SAME term the needle sweeps (displayed).
        ctx.fillText(`${Math.round(displayed)}%`, cx, cy - r * 0.18);
        if (opts.label) {
            (0, theme_1.setFont)(ctx, theme_1.TYPE_FLOOR, 600); // v9 (D-07): 25→28 floor
            ctx.fillStyle = theme_1.PALETTE.inkSoft;
            // PANEL-9 R7c (label under the needle pivot): the label used to sit
            // at cy+8 — its midline exactly on the 12px pivot dot, so the needle
            // hub obscured the middle of the text (the re-review judge read "the
            // 'o' in 'most' is obscured"). The needle only ever sweeps the TOP
            // half (angles π→2π), so the label lives below the hub.
            // PHASE 2 (audit Table 6 — LABEL COLLISION FIX): the audit's frame-12
            // verdict caught the shipped label's ~530px tail running into the
            // operating host's column. The dial label is now ONE SHORT LINE at
            // the proven PANEL-9 position (needle-free below the hub) — a gauge
            // carries a short NAME; the qualifier ("most alarmed point") is the
            // VO's job, and the scenes' label data shortened to match. The
            // engine still guards the geometry: a long label would re-collide,
            // so the draw asserts the bowl's clear width and floors the text
            // into the safe band left of the host column.
            const maxLabelW = 320; // bowl half-width minus margins; scene labels stay under it
            const labelText = opts.label.length > 0 ? opts.label : '';
            // R3 (F54): the guard is ENFORCED again — fit-shrink first (40 → 34,
            // the label floor), ellipsize only as the last resort. The v3 state
            // voided the bound entirely (re-opening the host-column collision);
            // the first cut of this fix measured against 300 and clipped
            // "Zandi's model" by a hair — the bound widens to the bowl's true
            // clear width and the type shrinks before any character is lost.
            let ls = theme_1.TYPE_FLOOR;
            (0, theme_1.setFont)(ctx, ls, 600);
            let lw = ctx.measureText(labelText).width;
            while (lw > maxLabelW && ls > theme_1.LABEL_FLOOR) {
                ls -= 2;
                (0, theme_1.setFont)(ctx, ls, 600);
                lw = ctx.measureText(labelText).width;
            }
            let draw = labelText;
            while (draw.length > 4 && ctx.measureText(draw + '\u2026').width > maxLabelW) {
                draw = draw.slice(0, -1);
            }
            ctx.fillText(draw.length < labelText.length ? draw + '\u2026' : draw, cx, cy + 48);
        }
    }
    ctx.restore();
    void t;
}
// ── Big stat counter card ────────────────────────────────────────────────────
function statCard(ctx, opts) {
    const { x, y, w, h, big, label, tag, tone = 'up', p, t, landT } = opts;
    const plane = opts.plane ?? 'card';
    const ap = (0, easing_1.clamp01)(p);
    const rise = (1 - (0, easing_1.easeOutCubic)(ap)) * 26;
    const pop = (0, easing_1.easeOutBack)((0, easing_1.clamp01)(ap / 0.7));
    // P2 U9 (SQUASH WHERE THE AUDIENCE LOOKS): the card LANDS with a
    // 2-frame settle — the plate compresses vertically (bottom-anchored,
    // feet stay planted) and springs back. landPulse on (t - landT); the
    // 6% compress at a >=240px plate = >=14px at 1080p — the audit's 8px
    // floor cleared with margin.
    const landP = landT !== undefined ? (0, easing_1.landPulse)(t - landT) : 0;
    const landY = y + h + rise;
    ctx.save();
    ctx.globalAlpha = Math.min(1, ap * 1.6);
    ctx.translate(0, rise);
    if (landP > 0.001) {
        // the 2-frame settle: bottom-anchored vertical compress (the plate
        // lands ON its surface), width-conserving pair
        ctx.translate(x + w / 2, y + h);
        ctx.scale(1 + 0.04 * landP, 1 - 0.06 * landP);
        ctx.translate(-(x + w / 2), -(y + h));
    }
    const c = (0, theme_1.TONE)(tone).main;
    // PHASE-0 (report §6, Fix 3 — RAISE DATA-INK SATURATION): the stat
    // card's number and accent line ride the VIVID ramp (was tone.main) —
    // the card numeral is the frame's biggest data-ink mass after the pie
    // and the bars; vivid is one step brighter and survives the transcode.
    const cVivid = (0, theme_1.TONE)(tone).vivid ?? c;
    // D-2 (100-judge dossier): measure the wrapped label BEFORE drawing the
    // plate and grow the card to fit it. Compact metrics put the label base
    // at y+128 with a 34px step, so a 3-line label needs 196px + pad — more
    // than the 176px plates the datacenter scene ships, and the overflow line
    // landed on the room background (verified on frame 13-aiDatacenter,
    // cards "1.4–1.5%" and "$700–730B"). Full cards get the same guard with
    // a 40px tail pad. Tops stay aligned; only the plate bottom grows.
    const labelSizePre = opts.compact ? theme_1.LABEL_FLOOR : theme_1.TYPE_FLOOR;
    const labelBasePre = opts.compact ? 128 : 192;
    const labelStepPre = opts.compact ? 34 : 38;
    (0, theme_1.setFont)(ctx, labelSizePre, 600);
    const labelRows = wrapText(ctx, label, w - 68, labelSizePre, 600).length;
    const H2 = Math.max(h, labelBasePre + (labelRows - 1) * labelStepPre + (opts.compact ? 26 : 40));
    // v10 (panel COLOR-4): tone-tinted card shadow — the card reads as lit by
    // its own number (teal card, teal-whisper shadow) instead of neutral slate
    // 4.3: the material rotates — 'room' = the chapter slab (flat, no shadow,
    // its own gold rule at the accent slot), 'desk' = no plate (the rule below
    // spans the block), 'card' = the house card. Footprint identical.
    if (plane === 'card') {
        (0, theme_1.card)(ctx, x, y, w, H2, { r: opts.compact ? 22 : 30, tint: c });
    }
    else if (plane === 'room') {
        (0, theme_1.toneRoom)(ctx, x, y, w, H2, tone, {
            ruleX: x + 34, ruleY: y + (opts.compact ? 22 : 26),
            ruleW: opts.compact ? 52 : 64, ruleH: opts.compact ? 6 : 8, grow: pop,
        });
    }
    else {
        (0, theme_1.deskRule)(ctx, x + 34, y + (opts.compact ? 25 : 30), w - 68, pop, Math.min(1, ap * 1.6));
    }
    const bigSize = opts.compact ? 58 : 88;
    const bigBase = opts.compact ? 84 : 138;
    // AUDIT-ROUND-2 (fix 1): the label floor — compact row metrics render at
    // LABEL_FLOOR (34), full cards at TYPE_FLOOR (40). Labels are glanceable
    // identifiers; body copy is the one that must clear 40.
    const labelSize = opts.compact ? theme_1.LABEL_FLOOR : theme_1.TYPE_FLOOR;
    const labelBase = opts.compact ? 128 : 192;
    const labelStep = opts.compact ? 34 : 38;
    // tone top accent line
    // PHASE-0 (Fix 3): accent line rides cVivid.
    // 4.3: on the 'room' plane the slab's gold rule IS the accent (drawn
    // above); on 'desk' the ink rule replaces it. Only 'card' keeps the bar.
    if (plane === 'card') {
        ctx.fillStyle = cVivid;
        (0, theme_1.roundRect)(ctx, x + 34, y + (opts.compact ? 22 : 26), (opts.compact ? 52 : 64) * pop, opts.compact ? 6 : 8, 3);
        ctx.fill();
    }
    // big number
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    let bigText = big;
    // REPORT-U7 (THE PLATES COUNT): every stat plate rolls its leading
    // number on the land clock — the audit's stat-room law (a designed
    // event, not a parked number). Clean numbers roll fully via
    // bigIsNumber (unchanged); ranges and unit strings roll the LEADING
    // token and keep the suffix, so '1.4-1.5%' and '$700-730B' animate too.
    // U-04 (VFX review F-22c): roll window 700 -> 300ms so the plate reads
    // its true value within the sentence that cites it.
    // U-05 (VFX review F-02): rolled text keeps thousands separators
    // (minimumFractionDigits preserves the decimals during the roll).
    const rollEnv = landT !== undefined ? (0, easing_1.easeOutCubic)((0, easing_1.clamp01)((t - landT) / 300)) : 1;
    const mLead = big.match(/^([^0-9]*)([0-9]+(?:\.[0-9]+)?)(.*)$/);
    if (opts.bigIsNumber) {
        const v = parseFloat(big.replace(/[^0-9.\-]/g, ''));
        if (!Number.isNaN(v)) {
            const decimals = opts.decimals ?? (String(v).includes('.') ? 1 : 0);
            const rolled = v * (0, easing_1.easeOutCubic)(ap);
            bigText = rolled.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
                + big.replace(/^[^0-9.\-]+/, '').replace(/[0-9.]+$/, '');
            if (big.startsWith('$'))
                bigText = '$' + bigText;
            if (big.endsWith('T'))
                bigText = bigText.replace(/([\d,]+(\.\d+)?)$/, '$1T');
        }
    }
    else if (mLead && rollEnv < 1) {
        const [, pre, num, post] = mLead;
        const v = parseFloat(num);
        const decimals = num.includes('.') ? 1 : 0;
        bigText = pre + (v * rollEnv).toFixed(decimals) + post;
    }
    (0, theme_1.setFont)(ctx, bigSize, 700);
    // PHASE-0 (Fix 3): the big numeral rides cVivid (gold keeps goldDeep —
    // the AA note above: goldDisplay on white is fill-grade only).
    // 4.3: numeral ink follows the plane's material — on the room slab the
    // numeral rides INK (the chapter card's own title treatment; gold keeps
    // goldInk for its AA-safe gold semantics); 'desk'/'card' keep the vivid
    // ramp on their lighter grounds.
    ctx.fillStyle = plane === 'room' ? theme_1.PALETTE.ink : tone === 'gold' ? theme_1.PALETTE.goldDeep : cVivid;
    // REPORT-S17 (THE GHOST NUMERAL): the numeral commits ~2.6x faster than
    // the plate's own alpha ramp — the mid-fade frame no longer reads the
    // hero number as a washed watermark of itself on the cream plate.
    const gaKeep = ctx.globalAlpha;
    ctx.globalAlpha = Math.max(gaKeep, Math.min(1, ap * 2.6));
    ctx.fillText(bigText, x + 34, y + bigBase);
    ctx.globalAlpha = gaKeep;
    // label
    (0, theme_1.setFont)(ctx, labelSize, 600);
    ctx.fillStyle = plane === 'room' ? theme_1.PALETTE.ink : theme_1.PALETTE.inkSoft;
    const labelLines = wrapText(ctx, label, w - 68, labelSize, 600);
    labelLines.forEach((ln, i) => {
        ctx.fillText(ln, x + 34, y + labelBase + i * labelStep);
    });
    if (tag) {
        const tagP = (0, easing_1.clamp01)((p - 0.45) / 0.4);
        if (tagP > 0) {
            ctx.globalAlpha = tagP;
            (0, theme_1.setFont)(ctx, theme_1.TYPE_FLOOR, 600); // v9 (D-07): 24→28 floor
            // v10.1 (panel 11 re-review): the statCards row narrowed for the side
            // host's column — a long tag ("2nd-highest share since 1947") no longer
            // fits one chip row at the 28px floor, and the old single-line chip
            // overran the card's right edge. Wrap to ≤2 measured rows, stacked.
            const tagLines = wrapText(ctx, tag, w - 68, theme_1.TYPE_FLOOR, 600).slice(0, 2);
            const tagY = (opts.compact ? y + H2 - 40 : y + H2 - 58) - (tagLines.length - 1) * 44;
            tagLines.forEach((ln, li) => {
                const tw = ctx.measureText(ln).width;
                // 4.3: on the 'room' plane the chip's soft body would melt into the
                // slab's own soft tone — it stays white there (the house chip on the
                // slab reads as a pinned tag).
                ctx.fillStyle = plane === 'room' ? theme_1.PALETTE.white : (0, theme_1.TONE)(tone === 'down' ? 'down' : tone).soft;
                (0, theme_1.roundRect)(ctx, x + 34, tagY + li * 44, tw + 30, 38, 19);
                ctx.fill();
                // PHASE-0 (Fix 3): tag chip text rides cVivid for consistency with
                // the numeral (gold keeps its AA-safe goldDeep).
                ctx.fillStyle = tone === 'gold' ? theme_1.PALETTE.goldDeep : cVivid;
                ctx.fillText(ln, x + 49, tagY + li * 44 + 26);
            });
        }
    }
    ctx.restore();
    void t;
}
/**
 * U1 (upgrade pack) — THE JOURNEY CHIP UNIT LAW. The peak/low/now chips must
 * speak the chart's own unit: an index at 96 is "96", never "+96.0%". Only a
 * true percent-format series prints a signed percentage.
 */
function journeyChipFmt(v, yFormat) {
    if (yFormat === 'pct')
        return `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
    if (yFormat === 'idx100') {
        const d = v - 100;
        return d === 0 ? '0% vs base' : `${d > 0 ? '+' : ''}${Math.round(d * 10) / 10}% vs base`;
    }
    if (yFormat === 'ndx' || yFormat === 'index' || yFormat === 'eci')
        return Math.round(v).toLocaleString('en-US');
    return `${v > 0 ? '+' : ''}${Math.round(v).toLocaleString('en-US')}`;
}
function wrapText(ctx, text, maxW, size, weight = 400) {
    (0, theme_1.setFont)(ctx, size, weight);
    const words = text.split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) {
        const test = cur ? cur + ' ' + w : w;
        if (ctx.measureText(test).width > maxW && cur) {
            lines.push(cur);
            cur = w;
        }
        else {
            cur = test;
        }
    }
    if (cur)
        lines.push(cur);
    return lines;
}
/** Source tag bottom-right of a scene — v9: 27→28px (TYPE_FLOOR). The
 *  panel measured source tags as the least-legible reading text in the
 *  film; nothing the viewer must read renders under 28px now. */
function sourceTag(ctx, W, source, y, alpha = 1) {
    if (!source)
        return;
    ctx.save();
    // PANEL-10 (guard v2, 55 sweep violations): the tag was drawn INSIDE the
    // scene's camera space, right-anchored at x=1810 — under the chartJourney
    // stack (truck 75 + draw-pan 32 + drift 22 ≈ 129px + 1.036× scale) its
    // rect reached x≈1990, 80px past the right edge. A footnote should not
    // dance with the camera: the tag now draws in SCREEN space (identity
    // transform), like the watermark and progress bar — it never rides the
    // camera, so it can never be pushed off-frame, and it registers as fixed
    // furniture with the guard.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    (0, theme_1.setFont)(ctx, theme_1.TYPE_FLOOR, 400);
    // B20 FIX (VISUAL MARKET REVIEW - SOURCE TAG CONTRAST): inkFaint on cream
    // measured ~4.3:1 - below the AA floor for the line that carries the
    // film's credibility, and illegible on the darker floor bands. The tag
    // now owns a cream plate (the caption pill's grammar) and draws in
    // inkSoft (5.9:1) - readable in daylight at every room tone.
    ctx.fillStyle = theme_1.PALETTE.inkSoft;
    ctx.textAlign = 'right';
    const txt = `Source: ${source}`;
    const tw = ctx.measureText(txt).width;
    ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.card, 0.85);
    (0, theme_1.roundRect)(ctx, W - 130 - tw - 14, y - 27, tw + 42, 40, 10);
    ctx.fill();
    ctx.fillStyle = theme_1.PALETTE.inkSoft;
    ctx.fillText(txt, W - 110, y);
    (0, collision_1.registerFixed)(`sourceTag:${source.slice(0, 14)}`, W - 130 - tw, y - 26, tw + 40, 38);
    // v10 (PANEL-11): the tag is READING TEXT — a scene caption landing on it
    // (gasPump, verified defect) is a text-text collision the fixed-furniture
    // check cannot see unless the caption is also registered. Register it in
    // the text set too, so any registerText'd caption is checked against it.
    (0, collision_1.registerText)(`sourceTag:${source.slice(0, 14)}`, W - 130 - tw, y - 26, tw + 40, 38, true);
    ctx.restore();
}
/**
 * PANEL-10 (D-08): every sceneTitle call site moved from y=150 to y=190.
 * Under the full camera stack (base push 0.052 eased + drift -13 + the
 * 34px exit lift) a 54px title at y=150 put its cap-height at y≈39 —
 * inside the fixed watermark band (y 30..76, registered as guard v2 fixed
 * furniture). At y=190 the worst-case cap lands at ≈79px, clear of the
 * band, and the drop adds air between the brand row and scene content.
 */
function sceneTitle(ctx, text, x, y, p, maxW = 1500) {
    const ap = (0, easing_1.clamp01)(p / 0.35);
    // U2 (upgrade pack): the scene title DECLARES itself into the caption dedup
    // registry — the karaoke pill stops printing the words already on screen.
    (0, scene_context_1.declareOnScreenHeadline)(text);
    ctx.save();
    ctx.globalAlpha = ap;
    // U12 (market review §3.3): the headline serif weight rises 600 → 700 —
    // Fraunces carries the registered 700 face; the scene title is the
    // frame's headline and must carry the deepened room.
    (0, theme_1.setFont)(ctx, 54, 700);
    // B-TRACK: the scene title is plate-level reading text — ivory on the
    // DATA LAB, the film's dark ink on the STUDIO.
    ctx.fillStyle = (0, theme_1.roomInk)().ink;
    ctx.textAlign = 'left';
    (0, collision_1.registerRect)(`sceneTitle:${text.slice(0, 16)}`, x, y - 50, Math.min(ctx.measureText(text).width, maxW), 76);
    // v10 (PANEL-11): the title is reading text — the dotGrid badge plating it
    // was a shipped defect the rect-only guard could not see.
    (0, collision_1.registerText)(`sceneTitle:${text.slice(0, 16)}`, x, y - 50, Math.min(ctx.measureText(text).width, maxW), 76);
    // B7 (market review — THE SERIF TITLE NEVER RENDERED): the 54px Fraunces
    // setFace above was immediately overridden by this fitText pass with
    // FONT_UI — every scene title shipped Inter, the design system's serif
    // promise died in the fit pass. The fit now carries the DISPLAY face:
    // the title the design system promises is the title that renders.
    (0, theme_1.fitText)(ctx, text, x, y, maxW, 54, 700, theme_1.FONT_DISPLAY, (0, theme_1.roomInk)().ink);
    const tw = Math.min(ctx.measureText(text).width, maxW);
    // P2-3 (100-judge audit, Table 4 — "the underline = the film's tic"):
    // the same full-width gold underline under EVERY scene title was flagged
    // independently by three panels as a template tell. The accent now
    // ROTATES through three deterministic treatments keyed by the title's
    // own hash — full sweep (the house rule, 1 in 3), a short 96px lead
    // tick (the editorial variant), or no underline at all (the title
    // carries itself). Brand stays, repetition dies.
    const variant = Math.floor((0, easing_1.hashStr)(text) * 3) % 3;
    ctx.fillStyle = theme_1.PALETTE.gold;
    if (variant === 0) {
        const sw = tw * (0, easing_1.easeOutCubic)(ap);
        (0, theme_1.roundRect)(ctx, x, y + 16, sw, 7, 3.5);
        ctx.fill();
    }
    else if (variant === 1) {
        const sw = Math.min(96, tw) * (0, easing_1.easeOutCubic)(ap);
        (0, theme_1.roundRect)(ctx, x, y + 16, sw, 7, 3.5);
        ctx.fill();
    }
    // variant 2: no underline — type only
    ctx.restore();
}
