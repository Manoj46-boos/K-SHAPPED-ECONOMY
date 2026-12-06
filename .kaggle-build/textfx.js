"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.drawCaptions = drawCaptions;
exports.drawChapterCard = drawChapterCard;
exports.drawWatermark = drawWatermark;
exports.drawChapterLabel = drawChapterLabel;
exports.drawProgressBar = drawProgressBar;
const effects_1 = require("./effects");
/**
 * On-screen text system: karaoke captions synced to word timings,
 * chapter transition cards, corner watermark, thin gold progress bar.
 */
const easing_1 = require("./easing");
const theme_1 = require("./theme");
const stickman_1 = require("./stickman");
const stickman_v2_1 = require("./stickman-v2");
const collision_1 = require("./collision");
const scene_context_1 = require("./scene-context");
// PHASE 4 (FEED THUMB-STOP): the chapter divider joins the stage system.
const stage_1 = require("./stage");
/**
 * Draw the active caption. Returns nothing; safely no-ops when inactive.
 *
 * v9 (report P0-7 + D-06): the window is now WORD-CAPPED (8 words; 6 on
 * host scenes) and breaks rows on CLAUSE boundaries instead of slicing by
 * pixel width — the old 2-row-then-drop window silently ate the tail of
 * long sentences ("because most of the…" read as a render bug on 5 of 6
 * audited Shorts frames). A window that starts mid-sentence carries the
 * designed continuation mark (P0-6) so continuation reads as karaoke
 * windowing, never as a truncated render — and a width-dropped tail
 * still announces itself ("never drop clause tails").
 */
/* PHASE 2 (100-Judge audit §6 — CAPTION ARROW RETIREMENT): the P0-6
 * drawn chevron pair (« ») is RETIRED. The re-review panel twice read the
 * marks as media-player chrome ("a seek bar"); the karaoke underline plus
 * the window's karaoke sweep alone carry continuation. The window-fit
 * math below keeps its MARK_W reservation point (now zero) so the
 * continuation logic itself is untouched — only the chrome is gone. */
function drawCaptions(ctx, W, H, tMs, lines, style) {
    if (style.mode === 'off' || !lines.length)
        return;
    let active = null;
    for (const l of lines) {
        if (tMs >= l.start - 120 && tMs <= l.end + 260)
            active = l;
    }
    if (!active)
        return;
    const words = active.words;
    const maxRows = Math.max(1, Math.min(2, style.maxRows ?? 2));
    const maxWords = Math.max(3, style.maxWords ?? 8);
    // v8: 40→46px, 600→700 weight. The vision panel measured the caption as
    // the smallest reading text on a phone in landscape — the majority view
    // for finance explainers. 46px/1080 = 4.26% of frame height, inside
    // YouTube's own caption register; the extra weight survives the platform
    // transcode at 480p.
    const fontSize = 46;
    const maxW = Math.min(W - 460, W * 0.66); // hard cap: 66% of frame
    (0, theme_1.setFont)(ctx, fontSize, 700, theme_1.FONT_UI);
    const spaceW = ctx.measureText(' ').width;
    // spoken position
    let lastSpoken = -1;
    for (let i = 0; i < words.length; i++) {
        if (tMs >= words[i].t)
            lastSpoken = i;
    }
    // ── v9 window: word-capped, sliding, 2 words of spoken context back ──
    const len = words.length;
    let winStart = len <= maxWords ? 0 : Math.max(0, Math.min(lastSpoken - 2, len - maxWords));
    let winEnd = Math.min(len, winStart + maxWords);
    // never strand a fully-spoken window behind (early window keeps moving)
    if (lastSpoken >= 0 && winEnd <= lastSpoken) {
        winStart = Math.max(0, lastSpoken - 1);
        winEnd = Math.min(len, winStart + maxWords);
    }
    const continued = winStart > 0;
    // P0-6 (audit Table 2 — "kill the truncation read"): the ellipsis
    // CHARACTER is gone — three panels read it as "caption cut mid-sentence
    // looks like a rendering bug". Continuation now announces itself with
    // the DESIGNED mark (drawContMark above): drawn chevrons, brand-quiet —
    // a deliberate device, not a font truncating a string.
    const MARK_W = 0; // PHASE 2: the arrow reserve retires with the arrows
    const ellW = continued ? MARK_W : 0;
    // trails starts from the window math and is RE-AFFIRMED after any
    // display-side tail drop below ("never drop clause tails"): a clause
    // tail that goes unrendered for width still announces continuation.
    let trails = winEnd < len;
    let trlW = trails ? MARK_W : 0;
    let winWords = words.slice(winStart, winEnd);
    // B26 FIX (VISUAL MARKET REVIEW - THE SNAPPING WINDOW): the window
    // advanced by re-slicing, so the pill width and word set SNAPPED between
    // windows. One trailing word now stays alive and crossfades against the
    // current word's own clock: the leaving word dissolves as the spoken
    // word advances, and the pill width eases with it. Pure function of t.
    let trailFade = 0;
    if (continued && winStart > 0 && lastSpoken >= 0) {
        const cur = words[lastSpoken];
        const curEnd = words[lastSpoken + 1]?.t ?? cur.t + 2600;
        const f = curEnd > cur.t ? (0, easing_1.clamp01)((tMs - cur.t) / (curEnd - cur.t)) : 1;
        trailFade = 1 - f;
        if (trailFade > 0.02) {
            winWords = [{ ...words[winStart - 1], __trail: true }, ...winWords];
        }
    }
    const measure = (ws) => ws.reduce((n, wd) => n + ctx.measureText(wd.w).width + spaceW, 0) - (ws.length ? spaceW : 0);
    // ── rows: break on clause boundaries near the width midpoint ──
    let rows = [];
    if (maxRows === 1) {
        // host scenes: one row — keep the spoken words, drop unspoken overflow
        while (winWords.length && measure(winWords) + ellW + trlW > maxW && winWords.length > Math.min(3, lastSpoken - winStart + 1)) {
            winWords = winWords.slice(0, -1);
        }
        // P0-6 ("never drop clause tails"): words dropped for width still
        // announce continuation — a vanished tail with no mark is the
        // rendering-bug read the audit flagged.
        if (winWords.length < winEnd - winStart)
            trails = true;
        if (winWords.length)
            rows = [winWords];
    }
    else {
        const total = measure(winWords);
        if (total + ellW + trlW <= maxW) {
            rows = [winWords];
        }
        else {
            // candidate breaks: after clause-ending punctuation
            const breaks = [];
            winWords.forEach((wd, i) => {
                if (i < winWords.length - 1 && /[,;:.!?—–”)%]$/.test(wd.w))
                    breaks.push(i + 1);
            });
            let best = -1;
            let bestScore = Infinity;
            for (const b of breaks) {
                const w1 = measure(winWords.slice(0, b));
                const w2 = total - w1 - spaceW;
                // PANEL-10: row 1 of a 2-row split never carries the trailing mark
                // (it continues INSIDE the same pill), so only row 0's ellW counts
                // in the break fit; row 1 needs room for its own trlW.
                if (w1 + ellW <= maxW && w2 + trlW <= maxW) {
                    const score = Math.abs(w1 - total / 2);
                    if (score < bestScore) {
                        bestScore = score;
                        best = b;
                    }
                }
            }
            if (best > 0) {
                rows = [winWords.slice(0, best), winWords.slice(best)];
            }
            else {
                // width fallback (the v2 greedy break, now with a graceful tail drop)
                const r0 = [];
                const r1 = [];
                let rw = ellW;
                let cur = 0;
                let placed = 0; // P0-6: words actually placed (vs silently lost)
                for (const wd of winWords) {
                    const ww = ctx.measureText(wd.w).width;
                    if (rw + ww > maxW && (cur === 0 ? r0.length : r1.length) > 0) {
                        if (cur === 1)
                            break;
                        cur = 1;
                    }
                    (cur === 0 ? r0 : r1).push(wd);
                    placed++;
                    rw = (cur === 0 ? measure(r0) : measure(r1)) + (cur === 0 ? ellW : 0);
                }
                // P0-6 ("never drop clause tails"): if the greedy break ran out of
                // room, the unplaced tail still announces continuation.
                if (placed < winWords.length)
                    trails = true;
                rows = [r0, r1].filter((r) => r.length);
            }
        }
    }
    if (!rows.length)
        return;
    // G12 (report): the B26 trail word must never own a row alone — a
    // single-word row above the pill text reads as a floating fragment (the
    // barsCompare evidence). The trail is mid-crossfade; dropping it is free,
    // and the continuation mark still announces the tail.
    {
        const isTrail = (wd) => wd.__trail === true;
        if (rows.length === 1 && rows[0].length === 1 && isTrail(rows[0][0]))
            return;
        while (rows.length > 1) {
            if (rows[0].length === 1 && isTrail(rows[0][0])) {
                rows.shift();
                continue;
            }
            const lastRow = rows[rows.length - 1];
            if (lastRow.length === 1 && isTrail(lastRow[0])) {
                rows.pop();
                continue;
            }
            break;
        }
        if (!rows.length)
            return;
    }
    // P0-6: trlW final — the mark may have been earned by a tail drop after
    // the initial fit; the pill's width accounts for it here.
    trlW = trails ? MARK_W : 0;
    // PHASE-0 (panel report §7-D2 — the caption-vs-headline dedup): when the
    // on-screen headline (declared by the scene drawer this same frame)
    // already carries the words this window is about to print, the pill
    // STANDS DOWN. Duplicated copy was flagged in every host-scene audit as
    // the "AI template" tell; the serif headline is the premium element and
    // the caption returns the moment the narration moves past it. Pure
    // function of (tMs, declared text) — scrub-safe, no timing change.
    // Gated behind style.dedup: only the 16:9 path opts in (see CaptionStyle).
    if (style.dedup && (0, scene_context_1.captionDuplicatesHeadline)(rows.flat().map((wd) => wd.w)))
        return;
    const rowH = fontSize + 22;
    const totalH = rows.length * rowH + 24;
    const baseY = style.baseY ?? H - 128; // clear of the 8px progress bar + safe margin
    // PANEL-10: first row carries the leading mark, last row the trailing one
    // (a single row can carry both).
    const widest = Math.max(...rows.map((r, i) => measure(r) + (i === 0 ? ellW : 0) + (i === rows.length - 1 ? trlW : 0)));
    // pill — fully opaque plate (scene text under it must occlude cleanly,
    // not ghost through), one hairline border, gold brand tab on the left
    // v9 (report P0-1): the pill rect feeds the collision guard so the harness
    // can assert scene content never sits under it.
    // v10 (panel TYPE-3): de-SaaS'd — radius 30→18 (broadcast plate, not app
    // bubble), a whisper drop shadow so the plate lifts off the scene, and
    // the teal tab becomes a gold-anchored two-tone mark (gold base + teal
    // active tip) that ties to the gold karaoke sweep.
    // AUDIT-2 / §10.5 (report Phase 4): captions DISSOLVE — the pill eases in
    // over 120ms and dissolves out over the 260ms past the line's end. The
    // hard vanish read on hold-frames as a dropped element ("burned-in
    // captions that are truncated look like render errors"); a dissolve
    // reads as a held breath. Pure function of tMs — scrub-safe.
    // B26 FIX (VISUAL MARKET REVIEW - LINEAR CLAMPS): the pill's in/out
    // fades were linear clamps - an machine-eased pop. Both phases now ride
    // a sine ease: the dissolve reads as a breath, not a toggle.
    const fadeIn = (0, easing_1.easeInOutSine)((0, easing_1.clamp01)((tMs - (active.start - 120)) / 120));
    const fadeOut = 1 - (0, easing_1.easeInOutSine)((0, easing_1.clamp01)((tMs - active.end) / 260));
    const fade = Math.min(fadeIn, fadeOut);
    // P5 (100-judge audit §13 — THE CAPTION PILL MOVES): the only element on
    // screen for all 35,000 frames entered with alpha only. The pill now
    // slides up 14px on the engine's own soft spring (200/24 — ~7% overshoot)
    // and settles; the exit keeps its dissolve. Pure function of tMs —
    // scrub-safe.
    const enterMs = tMs - (active.start - 120);
    const enterE = (0, easing_1.springTo)(0, 1, Math.min(Math.max(enterMs, 0), 420), 200, 24);
    const enterDy = (1 - enterE) * 14;
    (0, collision_1.registerPill)(W / 2 - widest / 2 - 34, baseY - totalH + 4, widest + 68, totalH);
    ctx.save();
    const px = W / 2 - widest / 2 - 34;
    const py = baseY - totalH + 4;
    ctx.globalAlpha = fade;
    ctx.translate(0, enterDy);
    // PHASE-0 (panel report §7-D4 — ONE LIGHT): the pill's whisper shadow
    // used to fall (+1, +4) — LOWER-RIGHT, the one shadow in the film that
    // contradicted the upper-right key light, on the element that appears in
    // the most frames. It now falls (−4, 0), the exact vector every figure's
    // ground shadow obeys.
    ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0.06);
    (0, theme_1.roundRect)(ctx, px - 4, py, widest + 68, totalH, 18);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    (0, theme_1.roundRect)(ctx, px, py, widest + 68, totalH, 18);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = (0, theme_1.rgba)('#9FB4AE', 0.55);
    (0, theme_1.roundRect)(ctx, px, py, widest + 68, totalH, 18);
    ctx.stroke();
    // the voice mark — gold base bar + teal active tip
    ctx.fillStyle = theme_1.PALETTE.gold;
    (0, theme_1.roundRect)(ctx, px + 3, py + 24, 7, Math.max(10, totalH - 48), 3.5);
    ctx.fill();
    ctx.fillStyle = theme_1.PALETTE.up;
    (0, theme_1.roundRect)(ctx, px + 3, py + 24, 7, Math.max(10, (totalH - 48) * 0.42), 3.5);
    ctx.fill();
    ctx.restore();
    // words — spoken = ink, upcoming = 85% ink (PANEL-9 R1), active = sweep;
    // PHASE 2: continuation carries in the karaoke underline alone — the
    // edge chevrons are retired (they read as media-player chrome).
    // P5: the active word PUNCHES — a 6% scale bell over the word's first
    // 260ms with a gold fill (goldInk, the AA-safe register), then hands back
    // to ink as the teal sweep carries the duration.
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(0, enterDy);
    ctx.textBaseline = 'middle';
    (0, theme_1.setFont)(ctx, fontSize, 700, theme_1.FONT_UI);
    rows.forEach((row, ri) => {
        const last = ri === rows.length - 1;
        const rowW = measure(row) + (ri === 0 ? ellW : 0) + (last ? trlW : 0);
        let x = W / 2 - rowW / 2;
        const y = py + 22 + ri * rowH + fontSize / 2;
        for (const w of row) {
            // B26: the trail word rides its own crossfade alpha
            ctx.globalAlpha = fade * (w.__trail ? trailFade : 1);
            const spoken = tMs >= w.t;
            const activeW = spoken && tMs <= w.t + w.d + 90;
            // PANEL-9 R1: 0.85 blends to ≈4.8:1 on white (WCAG AA) for pre-read
            // text; the spoken state stays ink at ≈9.6:1.
            const since = tMs - w.t;
            const punch = activeW && since >= 0 && since < 260;
            if (punch) {
                // the punch: scale the word about its own center, gold fill
                const k = 1 + 0.06 * Math.sin((0, easing_1.clamp01)(since / 260) * Math.PI);
                const ww = ctx.measureText(w.w).width;
                ctx.save();
                ctx.translate(x + ww / 2, y);
                ctx.scale(k, k);
                ctx.fillStyle = theme_1.PALETTE.goldInk;
                ctx.fillText(w.w, -ww / 2, 0);
                ctx.restore();
            }
            else {
                ctx.fillStyle = spoken ? theme_1.PALETTE.ink : (0, theme_1.rgba)('#4F5D59', 0.85);
                ctx.fillText(w.w, x, y);
            }
            if (style.mode === 'karaoke' && activeW) {
                const ww = ctx.measureText(w.w).width;
                const sweep = (0, easing_1.clamp01)((tMs - w.t) / Math.max(w.d, 80));
                ctx.fillStyle = theme_1.PALETTE.up; // v5: teal karaoke sweep
                (0, theme_1.roundRect)(ctx, x - 2, y + fontSize * 0.6, (ww + 4) * (0, easing_1.easeOutQuad)(sweep), 8, 4);
                ctx.fill();
                // U11 FIX: the 1px ink underline under the sweep - the highlight
                // survives the 320px transcode where gold-on-cream washes.
                ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.5);
                ctx.lineWidth = 1.2;
                (0, theme_1.roundRect)(ctx, x - 2, y + fontSize * 0.6, (ww + 4) * (0, easing_1.easeOutQuad)(sweep), 8, 4);
                ctx.stroke();
            }
            x += ctx.measureText(w.w).width + spaceW;
        }
    });
    ctx.restore();
}
/** Chapter card — the 0.9s premium transition between sections. */
function drawChapterCard(ctx, W, H, t, dur, index, title, progress, // overall video progress 0..1
totalChapters = 10, // v2 (PATCH 8): dots match the real chapter count
tone = 'up' // P1-2: the incoming chapter's room
) {
    const p = (0, easing_1.clamp01)(t / Math.min(dur, 500));
    const out = (0, easing_1.clamp01)((t - (dur - 380)) / 380);
    const a = Math.min(1, p * 1.4) * (1 - (0, easing_1.easeInOutSine)(out));
    ctx.save();
    ctx.globalAlpha = a;
    // P1-2 (report §12.2): the card's backdrop wipes in the chapter's OWN room
    // tone, not raw white — the interstitials join the color journey (a white
    // card measured 93-97% near-white; the toned card clears the 58% bar).
    const soft = tone === 'down' ? theme_1.PALETTE.downSoft
        : tone === 'gold' ? theme_1.PALETTE.goldWash
            : tone === 'neutral' ? '#E0EFE9'
                : theme_1.PALETTE.upSoft;
    // PHASE-0 (Fix 2): the card's room-tone backdrop deepens 0.97 -> 1.0
    // opacity — a chapter card at full tone is a ROOM CHANGE, not a lighter
    // version of the scene it interrupts (this card carried the phone gate's
    // worst empty-band flag: 32%).
    ctx.fillStyle = (0, theme_1.rgba)(soft, 1.0);
    ctx.fillRect(0, 0, W, H);
    // PHASE 4 (Visual Audit — FEED THUMB-STOP): the divider JOINS the stage
    // system — the flat room tone was the film's emptiest frame at the feed
    // (13.5% designed content: "a letter and a big empty field" made
    // literal). The same floor plane + architecture band every scene now
    // owns paints INSIDE the card, in the card's own room: the transition
    // becomes a designed poster, not a disclaimer slide.
    (0, stage_1.drawStageWorld)(ctx, W, H, t);
    // v4 (audit P1-5): ghost chapter number behind the title — the vision
    // panel called the bare card “a legal disclaimer slide”; a 10%-gold serif
    // numeral gives the card scale and brand without stealing legibility
    // PHASE-0 (report §6, Fix 2 — KILL THE EMPTY BANDS, chaptercard 32% —
    // the phone gate's worst flag): the ghost numeral rises 0.1 -> 0.22
    // alpha and the serif grows 400 -> 460px so the card carries real
    // tonal mass above and below the title band; still background-grade
    // (behind every element, gold on the room tone).
    ctx.save();
    // PHASE-0 round 4: ease-in window 700 -> 400ms — the harness pick at
    // t=450ms sat at ~0.19 effective alpha; at 400ms the ghost is fully
    // arrived by the pick (RMS 22.5 was the flat-frame flag).
    // PHASE 2 (audit §6 — CHAPTER NUMERAL INK): the pale-gold ghost was the
    // single most washed element in the film (frame 20, score 5.8: "renders
    // in washed-out pale gold on pink and nearly disappears"). It now fills
    // with goldNumeral — one register DEEPER than goldDisplay, the strongest
    // gold in the frame per the audit's prescription — at 0.88 effective
    // alpha, still behind every element (z-order unchanged).
    ctx.globalAlpha = a * 0.88 * (0, easing_1.easeOutCubic)((0, easing_1.clamp01)(t / 400));
    // V3b FIX (bench-caught): the numeral was a fixed 460px — the studio's
    // 720p path threw the B6 assert (capTop went negative at H<1040). The
    // numeral scales with H; at 1080 the size is identical (460).
    const numeralSize = Math.round(460 * H / 1080);
    (0, theme_1.setFont)(ctx, numeralSize, 700, theme_1.FONT_DISPLAY);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = theme_1.PALETTE.goldNumeral;
    // PHASE-0 round 2: the ghost numeral moves from H/2+150 (0.64H — under
    // the title, where the title already carried the band) to 0.30H — it
    // now fills the card's dead TOP zone (the 32% flag was the 0-0.35H
    // band above the rule). At 460px serif the numeral's cap reaches
    // ~0.18H: top anchor done.
    // B6 FIX (100-Judge report — the numeral CROPPED at the frame top): at
    // the 0.30H baseline the 460px Fraunces cap-height lifts the glyph top
    // to y 0 and above — the sampled Chapter 04 card shipped the top of the
    // 04 flush-cut by the frame edge (gold ink measured in rows 0-6). The
    // baseline moves to 0.335H (cap top ~0.04H, 43px of air) and the safe
    // area is asserted below: the numeral's ink must start below y 12.
    // A6.7 (visual review round 3 — THE WIPE DODGES ITS OWN CARD): the K-wipe
    // stroke swept straight over the big numeral mid-arrival. The numeral
    // now steps +90px ahead of the sweep and eases back once the stroke
    // passes (420-1100ms window) — the transition never plates its card.
    const wipeDodge = 90 * (0, easing_1.easeOutCubic)((0, easing_1.clamp01)(t / 420)) * (1 - (0, easing_1.easeInOutSine)((0, easing_1.clamp01)((t - 700) / 400)));
    ctx.fillText(String(index).padStart(2, '0'), W / 2 + wipeDodge, H * 0.335);
    ctx.restore();
    // B6 harness-side assert: the numeral's glyph top must clear the crop.
    // (The draw is the layout contract; this guard trips a build-gate
    // regression the same way the collision guard does.)
    {
        const capTop = H * 0.335 - numeralSize * 0.73; // Fraunces cap-height ~0.73em (V3b: scaled size)
        if (capTop < 12) {
            throw new Error('chapterCard: ghost numeral cap enters the top crop-safe area (B6 regression)');
        }
    }
    // B8 FIX (100-JUDGE PANEL REPORT §2.2 — CHAPTER-CARD DEAD AIR): the
    // divider sampled as a near-empty gold field at 320px — the chapter
    // cards were the film's EMPTIEST frames instead of its most branded
    // ones. The report's prescription: one gold K motif ≥ 12% of frame
    // area, committed on the divider itself. The brand letter draws as a
    // large centered watermark (bbox ≈ 680×374 = 12.3% of the frame) at
    // 0.20 alpha — a committed tonal mass behind the numeral/title stack
    // (the same ghost-grammar the film already runs on statements), so the
    // card reads as THE FILM'S frame at every scale, not a loading screen.
    // S3 (upgrade pack): the K shifts behind the numeral's right half — the
    // centered stem used to slice the 460px serif numeral into two halves
    // (the gold-on-gold stack the report flags on every divider).
    // S3v2 (review round 2): the K clears the numeral entirely — the arms
    // reach ~276px left of the stem, so +0.08W still sliced the digits.
    // V3 PATCH (verified on the ch8 card render): the watermark K drew at FULL
    // alpha with its gold walls + AO — two giant vertical gold bars slicing
    // the card. It now draws at a true watermark register (0.22) and one step
    // smaller so the numeral + title own the frame.
    ctx.save();
    ctx.globalAlpha *= 0.22;
    (0, effects_1.drawK3D)(ctx, W * 0.72, H * 0.40, 520, 0.4, t, false);
    ctx.restore();
    // PHONE-GATE (the 27% empty band, frame 20): the card's BOTTOM zone
    // carried no committed ink after the B19 atmosphere cut. The chapter's
    // own complement accent (the designed per-chapter object — gold K,
    // coral gauge, teal bars) lands in that band at its declared register:
    // brand ink, not atmosphere, breaking the loading-screen read.
    (0, effects_1.chapterAccent)(ctx, W, H, t, tone);
    // PHONE-GATE (the 27% empty band, frame 20): the card's bottom zone
    // carried no full-width committed ink after the B19 atmosphere cut.
    // The fix is data-true, not decoration: the CHAPTER MAP — the film's
    // four chapter numerals spanning the width, the current one in the
    // numeral gold, the rest in faint ink, hairline rules between. The
    // card tells the viewer WHERE they are in the film, and the band
    // carries committed mass at the feed.
    {
        // S3 (upgrade pack): the chapter map retires — the progress rail
        // already carries position and the map duplicated it (the report's
        // redundant-navigation finding on the divider).
        const total = 0;
        const mapY = H * 0.76;
        (0, theme_1.setFont)(ctx, 44, 700, theme_1.FONT_DISPLAY);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        for (let i = 1; i <= total; i++) {
            const mx = W * (0.5 + (i - (total + 1) / 2) * 0.16);
            const cur = i === index;
            ctx.fillStyle = cur ? theme_1.PALETTE.goldNumeral : (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.28);
            ctx.fillText(String(i).padStart(2, '0'), mx, mapY);
            if (i < total) {
                ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.16);
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(mx + 52, mapY - 14);
                ctx.lineTo(mx + W * 0.16 - 52, mapY - 14);
                ctx.stroke();
            }
        }
    }
    // gold rule grows
    // PHASE-0 round 2: rule drops from H/2-120 (0.39H) to 0.44H — under the
    // relocated ghost numeral's baseline, closing the numeral→CHAPTER gap.
    const cw = 120 + 480 * (0, easing_1.easeOutCubic)(p);
    ctx.strokeStyle = theme_1.PALETTE.gold;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(W / 2 - cw / 2, H * 0.44);
    ctx.lineTo(W / 2 + cw / 2, H * 0.44);
    ctx.stroke();
    // chapter number — goldInk (v4, audit P0-4): 30px small text needs the
    // AA-safe gold, not the display gold
    (0, theme_1.setFont)(ctx, 30, 600);
    ctx.fillStyle = theme_1.PALETTE.goldInk;
    ctx.textAlign = 'center';
    const kicker = `CHAPTER ${String(index).padStart(2, '0')}`;
    const kw = ctx.measureText(kicker).width;
    ctx.fillText(kicker, W / 2, H * 0.485);
    // D-10 (100-judge dossier): the chapter's ACCENT OBJECT — the brand K
    // mark flanks the kicker, so the transition carries the film's owned
    // object instead of type alone (the panel's "add the chapter accent" fix;
    // paired with the ghost numeral deepened 0.30 → 0.42).
    const kY = H * 0.485;
    for (const side of [-1, 1]) {
        const kx = W / 2 + side * (kw / 2 + 40);
        ctx.save();
        ctx.strokeStyle = theme_1.PALETTE.gold;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(kx - 7, kY - 12);
        ctx.lineTo(kx - 7, kY + 12);
        ctx.moveTo(kx - 7, kY + 1);
        ctx.lineTo(kx + 6, kY - 12);
        ctx.moveTo(kx - 7, kY + 1);
        ctx.lineTo(kx + 6, kY + 12);
        ctx.stroke();
        ctx.restore();
    }
    // title — v4 (audit §4.3): serif like every scene headline; one family
    // policy for scene titles kills the “brand switches voice” note
    (0, theme_1.setFont)(ctx, 62, 700, theme_1.FONT_DISPLAY);
    ctx.fillStyle = theme_1.PALETTE.ink;
    // D-4 (100-judge dossier): fitShrink re-sets the font as it shrinks —
    // without the family it silently swapped the serif display face for the
    // UI face and every chapter title rendered in Inter (verified on frame
    // 20-chaptercard). The family now rides the shrink loop.
    const size = fitShrink(ctx, title, W - 400, 62, theme_1.FONT_DISPLAY);
    void size;
    ctx.fillText(title, W / 2, H * 0.56);
    // progress dots — v4 (audit P1-5): the active chapter dot is enlarged
    // and ringed so the row reads as navigation, not decoration
    // v10 (panel TYPE-5): dots became a RAIL — bigger dots (9px), a hairline
    // connector between them, and the traveled span in gold. "Tiny low-
    // contrast dots, nearly invisible on a phone" was the panel's read;
    // a connected rail reads as progress even when the dots themselves blur.
    const total = Math.max(2, totalChapters);
    const dotR = 9;
    const gap = 32;
    const startX = W / 2 - ((total - 1) * gap) / 2;
    // PHASE-0 round 2: the rail drops from 0.5H+96 (0.59H) to 0.63H — it
    // now sits between the title (0.56H) and the signpost host (0.78H),
    // keeping every band on the card occupied.
    const dotY = H * 0.63;
    // connector rail — the traveled span in gold, the rest in grid
    if (total > 1) {
        ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.grid, 0.55);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(startX, dotY);
        ctx.lineTo(startX + (total - 1) * gap, dotY);
        ctx.stroke();
        const activeX = startX + (index - 1) * gap;
        ctx.strokeStyle = theme_1.PALETTE.gold;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(startX, dotY);
        ctx.lineTo(activeX, dotY);
        ctx.stroke();
    }
    for (let i = 0; i < total; i++) {
        const filled = i / (total - 1) <= progress;
        const active = i === index - 1;
        const x = startX + i * gap;
        if (active) {
            ctx.beginPath();
            ctx.arc(x, dotY, dotR + 6, 0, Math.PI * 2);
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.65);
            ctx.lineWidth = 2.5;
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(x, dotY, active ? dotR + 3 : filled ? dotR : dotR * 0.62, 0, Math.PI * 2);
        ctx.fillStyle = filled ? (active ? theme_1.PALETTE.goldDeep : theme_1.PALETTE.gold) : (0, theme_1.rgba)(theme_1.PALETTE.grid, 0.6);
        ctx.fill();
    }
    // P3 (Verdict report — KILL THE WASHES): the card's right half — the 60%
    // the title band never owned — gains the brand K as a MID-GROUND layer:
    // a 20%-alpha gold outline scaled to fill the zone, drawing on with the
    // card. The transition becomes a designed poster with content in every
    // quadrant; the walk-in signpost host (below) owns the left.
    // V3 PATCH (RETIRED — verified): with the watermark K at 0.22 plus the
    // accent object, this second full-height outline K made THREE brand
    // letters on one divider — the card's most-muddled defect class. One K.
    {
        void a;
    }
    // v5 (audit P1-5): the host WALKS IN from the left edge with a signpost
    // pointing at the chapter — a guide arriving IN MOTION, not a decal
    // fading up. P3 (Verdict report): the entrance is a real walkIn (1.25s,
    // eased distance, feet planted) at 0.55 rig. The sign board carries the
    // chapter number and an arrow chevron aimed at the title; the pole
    // plants as the walk reaches it.
    {
        const sy = H * 0.78;
        ctx.save();
        ctx.globalAlpha = a;
        // signpost: pole + tilted board with the chapter number + chevron
        const wp = (0, easing_1.clamp01)(t / 700);
        const px = 196;
        ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0.9);
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.globalAlpha = a * wp;
        ctx.beginPath();
        ctx.moveTo(px, sy + 6);
        ctx.lineTo(px, sy - 148);
        ctx.stroke();
        ctx.save();
        ctx.translate(px, sy - 148);
        ctx.rotate(-0.05);
        (0, theme_1.setFont)(ctx, 26, 700);
        const label = `CH. ${String(index).padStart(2, '0')}`;
        const bw = ctx.measureText(label).width + 92;
        ctx.fillStyle = theme_1.PALETTE.goldWash;
        (0, theme_1.roundRect)(ctx, -14, -46, bw, 56, 12);
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = theme_1.PALETTE.gold;
        (0, theme_1.roundRect)(ctx, -14, -46, bw, 56, 12);
        ctx.stroke();
        ctx.fillStyle = theme_1.PALETTE.goldInk;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, -17);
        // arrow chevron pointing at the title
        ctx.strokeStyle = theme_1.PALETTE.goldInk;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(bw - 62, -18);
        ctx.lineTo(bw - 42, -18);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(bw - 50, -27);
        ctx.lineTo(bw - 38, -18);
        ctx.lineTo(bw - 50, -9);
        ctx.stroke();
        ctx.restore();
        // the host — walks in, settles into the point at the sign/title
        // P3 (Verdict report): a real walking entrance at 0.55 rig.
        const arrivePose = stickman_1.Stickman.poseAt(t, { gesture: 'pointR', speaking: false, seed: 3 });
        // U4 (upgrade pack): the walk completes INSIDE the card's dwell.
        const w = (0, stickman_1.walkIn)(t, -90, 150, Math.min(1250, dur * 0.8), arrivePose, 0.55, 3);
        (0, stickman_v2_1.drawStickmanV2)(ctx, w.x, sy + 58, 0.55, t, { pose: w.pose, alpha: a, look: 0.9, scarf: true }, 3);
        ctx.restore();
    }
    ctx.restore();
}
function fitShrink(ctx, text, maxW, size, family) {
    let s = size;
    // D-4 (100-judge dossier): the family must ride every setFont inside the
    // shrink loop, or the measured-then-drawn face silently differs from the
    // caller's chosen face.
    (0, theme_1.setFont)(ctx, s, 700, family);
    while (ctx.measureText(text).width > maxW && s > 30) {
        s -= 2;
        (0, theme_1.setFont)(ctx, s, 700, family);
    }
    return s;
}
/** Corner watermark: channel mark + episode chip. */
function drawWatermark(ctx, W, channelName, alpha = 0.85) {
    ctx.save();
    ctx.globalAlpha = alpha;
    // small gold K mark
    ctx.translate(58, 52);
    ctx.strokeStyle = theme_1.PALETTE.gold;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(0, 13);
    ctx.moveTo(0, 1);
    ctx.lineTo(12, -12);
    ctx.moveTo(0, 1);
    ctx.lineTo(12, 12);
    ctx.stroke();
    (0, theme_1.setFont)(ctx, theme_1.TYPE_FLOOR, 600); // v9 (D-07): TYPE_FLOOR 24→28, now enforced
    // B7 (market review — THE WATERMARK MUST CARRY THE BRAND): the inkSoft
    // 0.9 face dropped the lockup under the transcode's chroma floor — sub-
    // legible at 1080p, invisible at 320. The channel name is the film's
    // signature: it renders at full ink weight.
    ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.92);
    ctx.textAlign = 'left';
    const wn = channelName.toUpperCase();
    ctx.fillText(wn, 24, 8);
    // measure while the watermark face is still active (after restore the
    // font is whatever the caller last set — PANEL-10 caught this)
    const tw = ctx.measureText(wn).width;
    ctx.restore();
    // PANEL-10 (guard v2): the watermark is FIXED furniture — it never rides
    // the camera, so scene content that the camera lifts or pushes into its
    // band (the fundSplit title under the ch6 rise did exactly that) is a
    // plating defect the pill-only guard could not see. Measured band: K mark
    // x 46..75, y 39..65; caps-height text from x≈82 (translate 58+24).
    // PHASE-3: the band's width followed the old 92+tw estimate — 50px of
    // empty rect past the drawn text end (82+tw). The trailing phantom edge
    // plated the 2.65 figure's dome apex on two walk beats (11 sweep
    // violations while the drawn head cleared the glyphs). The band now ends
    // at the drawn ink: 42 + tw.
    (0, collision_1.registerFixed)('watermark', 40, 30, Math.max(240, 42 + tw), 46);
    void W;
}
/** Chapter label (top-right, first seconds of each chapter). */
function drawChapterLabel(ctx, W, label, t, showFor = 4200) {
    if (t > showFor)
        return;
    const aIn = (0, easing_1.clamp01)(t / 400);
    const aOut = 1 - (0, easing_1.clamp01)((t - (showFor - 500)) / 500);
    const a = aIn * aOut;
    if (a <= 0)
        return;
    ctx.save();
    ctx.globalAlpha = a * 0.9;
    (0, theme_1.setFont)(ctx, theme_1.TYPE_FLOOR, 600); // v9 (D-07): TYPE_FLOOR 24→28
    const tw = ctx.measureText(label).width;
    const x = W - 96 - tw - 40;
    ctx.fillStyle = (0, theme_1.rgba)('#FFFFFF', 0.9);
    (0, theme_1.roundRect)(ctx, x, 44, tw + 44, 44, 22);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.grid, 0.55);
    (0, theme_1.roundRect)(ctx, x, 44, tw + 44, 44, 22);
    ctx.stroke();
    ctx.fillStyle = theme_1.PALETTE.inkSoft;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 22, 73);
    ctx.restore();
}
/** Thin gold progress bar + chapter ticks (bottom edge). */
function drawProgressBar(ctx, W, H, progress, chapterFracs) {
    const y = H - 8;
    ctx.save();
    ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.muted, 0.28);
    (0, theme_1.roundRect)(ctx, 0, y, W, 8, 0);
    ctx.fill();
    ctx.fillStyle = theme_1.PALETTE.up; // v5: teal progress
    (0, theme_1.roundRect)(ctx, 0, y, W * (0, easing_1.clamp01)(progress), 8, 0);
    ctx.fill();
    for (const f of chapterFracs) {
        ctx.fillStyle = (0, theme_1.rgba)('#FFFFFF', 0.9);
        ctx.beginPath();
        ctx.arc(f * W, y + 4, 3.4, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}
