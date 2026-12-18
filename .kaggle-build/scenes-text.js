"use strict";
/**
 * Text & emotional beats: the hard-cut statement, stamp card, quote/caveat
 * cards, takeaways, comment prompt, and the end screen.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TONE = exports.easeOutQuad = exports.easeInOutSine = void 0;
exports.bigTextScene = bigTextScene;
exports.stampCardScene = stampCardScene;
exports.quoteCardScene = quoteCardScene;
exports.takeawaysScene = takeawaysScene;
exports.commentPromptScene = commentPromptScene;
exports.endScreenScene = endScreenScene;
const easing_1 = require("./easing");
Object.defineProperty(exports, "easeInOutSine", { enumerable: true, get: function () { return easing_1.easeInOutSine; } });
Object.defineProperty(exports, "easeOutQuad", { enumerable: true, get: function () { return easing_1.easeOutQuad; } });
const theme_1 = require("./theme");
Object.defineProperty(exports, "TONE", { enumerable: true, get: function () { return theme_1.TONE; } });
const effects_1 = require("./effects");
const textfx_1 = require("./textfx");
const scene_context_1 = require("./scene-context");
const scene_context_2 = require("./scene-context");
const stickman_1 = require("./stickman");
const pivots_1 = require("./pivots");
const perception_1 = require("./perception");
const stickman_v2_1 = require("./stickman-v2");
const charts_1 = require("./charts");
const collision_1 = require("./collision");
function bg(g, seed, gold = 0.4, strength = 0.72, bokeh = 0.85, furniture = true) {
    (0, theme_1.paintBg)(g.ctx, g.W, g.H, g.t, g.chapterTone);
    // P1-2 (report §12.2): statement scenes live in a room too — the plate
    // lands behind every text beat (stamp/quote/takeaways/comment), so a
    // full-bleed tint carries the frame instead of raw white.
    // PHASE-0 VISUAL AUDIT (frame evidence BEFORE_fix1-2): statement beats pass
    // furniture=false — typography-first frames get the clean stage (the
    // window/desk/shelf props read as ghost UI over the type).
    (0, theme_1.scenePlate)(g.ctx, g.W, g.H, g.chapterTone ?? 'up', strength, undefined, { furniture });
    // P2-3 (100-judge audit, Table 4 — "no bokeh on statement beats":
    // "why bubbles, in a data film?"): the bokeh level is now a per-scene
    // param. Statement beats (the stamp slam) pass 0 — typography owns the
    // frame alone; typography-forward beats (the quote card) pass a
    // whisper; reading layouts keep the room's atmosphere.
    // B19 (TEXTURE STACK): the background bokeh + light-ray whisper layers
    // are cut — the committed stack is the room wash, the stage architecture,
    // one grain, one vignette.
}
// ── bigText: the hard cut ────────────────────────────────────────────────────
function bigTextScene(g) {
    const { ctx, W, H, t, s } = g;
    (0, theme_1.paintBg)(ctx, W, H, t, g.chapterTone);
    // P1-2 (report §12.2): the hard cut lands in a ROOM, not on a lightbox —
    // the 118px statement reads louder against a tinted field than against
    // 90% near-white. Panel re-review: statement scenes run the plate at 0.88
    // (the 0.72 default read as "a whisper of a wash" under a 118px slam).
    // PHASE-0 VISUAL AUDIT (Fix 2 — the statement frame stops sabotaging
    // itself): the per-tone furniture (window + desk edge) read on the slam
    // frame as a ghost UI panel top-right and a stray hairline through the
    // composition; the 0.1-alpha K-motif field added a second ghost outline.
    // A statement beat is typography + room tone — furniture OFF, kMotifs OFF.
    (0, theme_1.scenePlate)(ctx, W, H, g.chapterTone ?? 'up', 0.88, null, { furniture: false });
    (0, effects_1.softBloom)(ctx, W, H, t, 180); // v2: warm 12% bloom, not a white strobe (PATCH 5)
    // AUDIT-ROUND-3 iter-2 (Fix 4 — STATEMENT ATMOSPHERE): the re-review
    // read the statement room as "a flat gradient void with no atmosphere,
    // no vignette weight, no mid-ground element — depth by shadow alone is
    // one trick, not a spatial design". The statement room now carries the
    // film's atmosphere: a soft one-light shaft from the upper right (the
    // same light the shadows obey) and the K-motif field at furniture
    // alpha — the words sit IN the brand's room, not on a slide.
    // PHASE-0 VISUAL AUDIT: kMotifs retired here (the stray K outline on a
    // typography-only frame read as an artifact, not as branding).
    // AUDIT-2 / §10.4 (report Phase 3): THE IMPACT GRAMMAR — the slam fires
    // the full triple: a 2px/80ms MICRO-SHAKE (applied here at the TOP of the
    // scene draw so every element — block, underline, host — rides the
    // flinch), an expanding gold IMPACT RING from the statement, and ONE
    // double-radius warm glow frame at the strike. All deterministic, all
    // from machinery that already existed in effects.ts. The scale punch +
    // sparkles stay (the emphasis stack, not the whole budget).
    // 100-JUDGE DOSSIER (P3 — hero register): the statement slam shakes at
    // HERO.shakePx — 2.3x the ambient 6px reveal tick. Quiet scenes boil at
    // 0.8px; the slam flinches at 14px. Contrast, by measurement.
    {
        const shake = (0, effects_1.microShake)(t, 340, perception_1.HERO.shakePx);
        if (shake.dx !== 0 || shake.dy !== 0)
            ctx.translate(shake.dx, shake.dy);
    }
    const lines = s.lines || [];
    // PHASE-0 VISUAL AUDIT (Fix 1 — CAPTION NO LONGER REPEATS THE STATEMENT):
    // the karaoke pill used to print the same words the serif block had just
    // slammed ("Out of five hundred." under "OUT OF FIVE HUNDRED.") — the
    // dedup registry existed but only hostScene declared into it. Statement
    // beats declare their on-screen lines; drawCaptions stands down for any
    // window whose words are already on screen in the serif.
    (0, scene_context_1.declareOnScreenHeadline)(lines.join(' '));
    // P2 density payload (100-judge dossier, Prototype 8-2 — THE STATEMENT
    // PAYOFF): the beat's dotPayoff prop draws the index field the statement
    // DESCRIBES — 500 whisper dots with the 7 gold members bracketed and
    // labelled — behind the type. Static furniture (pure function of W/H,
    // sits behind every content rect by construction, never guard-registered,
    // same register as the scene plates). The frame's info density rises from
    // the 3.3% typographic desert to a populated room, and the empty lower
    // band carries the label.
    const payoff = s.dotPayoff;
    if (payoff) {
        const totalDots = payoff.total ?? 500;
        const goldN = payoff.gold ?? 7;
        const cols = 50;
        const rows = Math.ceil(totalDots / cols);
        const fx = W * 0.115;
        const fy = H * 0.615;
        // U-FIX F-02c (visual review): the field ran to 0.77W (right edge 1698)
        // — the count host at x 1490 stood ON the data units he presents (feet
        // and shadow plated the dots). The field narrows to 0.58W (right edge
        // ~1334), clearing the host's full body envelope (left edge 1373) by
        // 39px: the host stands BESIDE the field, never on it. Benchmark: After
        // Skool's hand works on the diagram, never across it; the engine's own
        // leanOnK contact grammar.
        const fw = W * 0.58;
        const fh = H * 0.20;
        const pitchX = fw / cols;
        const pitchY = fh / rows;
        ctx.save();
        ctx.globalAlpha = 0.9;
        for (let i = 0; i < totalDots; i++) {
            const col = i % cols;
            const row = Math.floor(i / cols);
            const cx = fx + col * pitchX + 8;
            const cy = fy + row * pitchY + 8;
            const isGold = i < goldN;
            // PHASE-0 VISUAL AUDIT: the 493 non-gold dots rode rgba(grid, 0.78) —
            // a pale wash that measured as an EMPTY band at the 320px gate once
            // the caption pill stopped breaking it up (Fix 1's dedup). The audit's
            // own two-tier doctrine: texture that cannot survive the transcode is
            // decoration. The field now draws in inkSoft at 0.95 — ink-tier at the
            // gate, the "seven gold among 493 ink" mass the statement describes.
            // B18 FIX (VISUAL MARKET REVIEW - THE 2.5x AREA FLOOR): the gold
            // highlights carried 2.04x the field dot's area - under the review's
            // own 2.5x+ band. The gold radius rises 10 -> 11.5 (2.7x area): the
            // seven own the field at a glance, at the feed too.
            // U-06/FL-29 (visual review — THE DOT SLAB): the field's inkSoft 0.95
            // dots at r7 read as a solid gray SLAB behind the serif statement at
            // feed scale — texture competing with the type it exists to support.
            // The non-gold dots drop to 0.72 alpha at r6: the field keeps its
            // counted-mass read (500 dots) but recedes behind the statement.
            ctx.fillStyle = isGold ? theme_1.PALETTE.gold : (0, theme_1.rgba)(theme_1.PALETTE.inkSoft, 0.72);
            // F22 (visual-judgment report — TEXTURE, NOT UNITS): the bare dots at
            // r6/0.72 read as a gray texture behind the serif at feed scale. Each
            // non-gold dot gains the band's cream separation ring (the
            // splitNumbers grammar): the field reads as COUNTED dots on any
            // screen, the units the statement names.
            if (!isGold) {
                ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.card, 0.9);
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(cx, cy, 7.6, 0, Math.PI * 2);
                ctx.stroke();
            }
            ctx.beginPath();
            ctx.arc(cx, cy, isGold ? 11.5 : 6, 0, Math.PI * 2);
            ctx.fill();
        }
        // the bracket cradles the gold members
        ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.goldDeep, 0.85);
        ctx.lineWidth = 3;
        (0, theme_1.roundRect)(ctx, fx - 14, fy - 12, goldN * pitchX + 22, fh + 24, 14);
        ctx.stroke();
        // the label under the bracket
        if (payoff.label) {
            // C2 FIX (100-JUDGE PANEL REPORT §2.3 — WHISPER CAPTIONS): the payoff
            // line ('7 of 500 decide the year' — the statement's whole argument)
            // rode a 30px whisper. Ink at 0.9 on the 34px floor per the report.
            (0, theme_1.setFont)(ctx, 34, 700);
            ctx.textAlign = 'left';
            // F-17 (visual audit report): the payoff is the statement's single
            // data anchor — the count renders in inkDeep and the label in ink
            // (was goldDeep + inkSoft on the mint field: the frame's own anchor
            // was its lowest-contrast text).
            ctx.fillStyle = theme_1.PALETTE.inkDeep;
            // UPGRADE-R2 (visual review F-02a): the count and the label drew 20px
            // apart and kerned into one word ("7of 500 decide the year"). The
            // label now measures the count's own width and clears it.
            const cntTxt = String(goldN);
            ctx.fillText(cntTxt, fx - 14, fy + fh + 46);
            const cntW = ctx.measureText(cntTxt).width;
            ctx.fillStyle = theme_1.PALETTE.ink;
            ctx.fillText(payoff.label, fx - 14 + cntW + 10, fy + fh + 46);
        }
        ctx.restore();
    }
    // P1-2 (report): the lines SNAP in as ONE block (80ms + a single 260ms
    // ramp — both lines solid by ~340ms) instead of the v5 per-line fade
    // (160 + 620 stagger + 700ms ramp, full at 860ms+). Two reasons: (1) the
    // director's bigText ANTICIPATION recoil peaks at ~350ms — it must land
    // on the COMPLETE statement, or the wind-up reads as a fade (the panel's
    // round-3 note); (2) a statement beat is one thought — "SEVEN COMPANIES.
    // OUT OF FIVE HUNDRED." lands harder as a single slam than as a two-step
    // reveal. The per-line stagger survives via the two-tone color split.
    //
    // P1-10 (report §12.10): the slam gets its frame of MOTION BLUR — the
    // block draws twice for one frame, the ghost copy offset 1.5% of W at
    // 0.35 alpha (a 4%-wide smear band at 1080p). The PANEL-12 white accent
    // flashes; the smear MOVES — together they read as mass hitting the
    // frame instead of a cut.
    const drawBlock = (dx, alphaMul) => {
        lines.forEach((ln, i) => {
            const ap = (0, easing_1.clamp01)((t - 80) / 260);
            if (ap <= 0 || alphaMul <= 0)
                return;
            ctx.save();
            ctx.globalAlpha = ap * alphaMul;
            ctx.textAlign = 'center';
            // P3 hero register: the slam travels 0.90 → 1.0 with a 10% overshoot
            // (double the ambient arrival) — the words LAND.
            const scale = 0.9 + perception_1.HERO.blockTravel * (0, easing_1.easeOutBack)(ap);
            // v10 (panel TYPE-2): EDITORIAL SIZE HIERARCHY — line 1 is the statement
            // in inkDeep (the display ink, 11.9:1), line 2 the punchline in goldDeep.
            // v10.1 (panel 11 re-review): the v10 step (108 → 88, a 19% ratio) still
            // read as "two lines near-equal in scale" — a couplet, not a headline.
            // The hierarchy is now unambiguous: line 1 at 118px (auto-fit to 1660),
            // line 2 at 62px/600 — a 1.9× editorial ratio, statement + kicker.
            const size = i === 0 ? 118 : 62;
            // PHASE-0 round 3 (bigText's residual 27% band measured at y 0-48 of
            // 180 — the zone ABOVE line 1's cap): line 1's baseline moves to
            // 0.30H (cap top ~0.21H); line 2 to 0.49H; underline 0.62H; host
            // 0.672H. Top gap ~0.21H < 20% bar. A statement beat starts high and
            // heavy — the top-heavy stack is also the correct editorial read.
            ctx.translate(W / 2, H * 0.30 + i * 190);
            ctx.scale(scale, scale);
            if (i === 0) {
                (0, theme_1.setFont)(ctx, size, 700, theme_1.FONT_DISPLAY);
                let s2 = size;
                while (ctx.measureText(ln).width > 1660 && s2 > 72) {
                    s2 -= 2;
                    (0, theme_1.setFont)(ctx, s2, 700, theme_1.FONT_DISPLAY);
                }
            }
            else {
                (0, theme_1.setFont)(ctx, size, 600, theme_1.FONT_DISPLAY);
            }
            // AUDIT-ROUND-3 (Fix 4 — STATEMENT MATERIALITY): the bigText frames
            // scored VFX 3/10 on the external audit ("literally nothing
            // happening... reads as a slide"). The type now SITS in the room: a
            // soft one-light drop shadow under the block. The cheapest material
            // cue in 2D typography: the words gain height without gaining noise.
            // PHASE-0 (panel report §7-D4): the offset unifies to the ONE-LIGHT
            // rule (−4, 0) — the exact vector groundShadowV2, card()'s passes and
            // the caption pill all obey (the (−2, +4) hand-roll was a fourth
            // dialect of the same light).
            ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0.18);
            ctx.fillText(ln, dx - 4, 0);
            // F21 (visual-judgment report — THE COUPLET LOST ITS TWO-TONE): the
            // A6.3 patch moved line 2 to inkDeep "because goldDeep sat on the gold
            // dot field" — but line 2's baseline (0.49H) clears the dot field
            // (0.62H+), and the ink/ink result made the editorial couplet
            // size-only. Line 2 returns to goldDeep (4.64:1, AA-safe at 62px).
            ctx.fillStyle = i === 0 ? theme_1.PALETTE.inkDeep : theme_1.PALETTE.goldDeep;
            ctx.fillText(ln, dx, 0);
            ctx.restore();
        });
    };
    const SMEAR = t >= 340 && t < 380; // the frame the block lands (ap completes at 340)
    drawBlock(SMEAR ? W * 0.015 : 0, SMEAR ? 0.35 : 0); // the motion-blur ghost, UNDER
    drawBlock(0, 1); // the solid block
    // AUDIT-2 / §10.4: the impact triple's visible members — ring + glow
    // (the micro-shake was applied at the top of the scene).
    // PHASE-0 (Fix 2): ring + glow pivot to the new statement center (0.40H).
    (0, effects_1.impactRing)(ctx, W / 2, H * 0.36, t, 340, 210, perception_1.HERO.ringScale);
    if (t >= 340 && t < 340 + 66) {
        // the double-radius glow frame — one beat of the number's own light
        (0, theme_1.glowBlob)(ctx, W / 2, H * 0.32, 640, '#F7F0DC', 0.30);
    }
    // supportive underline
    // PHASE-0 round 2: the underline sits at 0.62H between line 2 (0.50H)
    // and the host (0.672H) — the three-element stack leaves no 20% gap.
    const up2 = (0, easing_1.clamp01)((t - 1500) / 700);
    if (up2 > 0) {
        ctx.save();
        ctx.globalAlpha = up2;
        ctx.strokeStyle = theme_1.PALETTE.gold;
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        // AUDIT-ROUND-3 (Fix 4): the underline WIPES left→right (a drawn
        // gesture under the words) instead of expanding from the center
        // (a loading bar). Reading direction = wipe direction.
        // B4 FIX (100-JUDGE PANEL REPORT §2.2 — STATIC RULES CUT THROUGH THE
        // FIGURE): the rule wiped to 1240 — INTO the host's standing zone —
        // and passed behind/through his pointing arm while he arrived (the
        // engine solved hand-vs-text clearance but never rule-vs-figure). The
        // rule now ends 96px clear of the body core (1256): w 560 → 480, and
        // the contact verb retargets to the NEW end-cap so the palm still
        // brackets the statement's underline (contact-by-design preserved,
        // no shaft crossing at any frame of the wipe).
        const w = 480 * (0, easing_1.easeOutCubic)(up2);
        ctx.beginPath();
        ctx.moveTo(W / 2 - 280, H * 0.585);
        ctx.lineTo(W / 2 - 280 + w, H * 0.585);
        ctx.stroke();
        ctx.restore();
    }
    // PANEL-12 / P2-3 (report §14.3): THE IMPACT FRAME — bigText lands the
    // film's loudest words, so it gets the film's loudest frame: a 2-frame
    // white accent at 8% alpha right after the slam (the block is solid at
    // t=340). Whisper-loud, not a strobe — 2 frames @30fps sits far below
    // the 3-per-second flash threshold by construction.
    if (t >= 340 && t < 340 + 66) {
        ctx.save();
        ctx.globalAlpha = 0.12; // P3 hero register: 0.08 -> 0.12 — the impact frame is FELT
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
    }
    // P2-3 (audit Table 4 + panel round-3 note "dirt on the plate"): the
    // sparkle burst is GONE from the statement beat — celebration VFX
    // never sits on statement typography; the slam's own impact grammar
    // (micro-shake + ring) carries the emphasis.
    // U9 (audit flaw 11 — THE STATEMENT HOST ALWAYS LANDS): the alpha keyed
    // to BEAT time (beatT >= 2200) — on 12s-cap re-split groups the beat
    // clock restarts and the count host vanished for whole windows (the
    // harness frame 09 statement shipped with no body at all). The landing
    // keys to the SCENE clock now (never resets inside a sceneKey run): he
    // arrives once, 700ms after the slam, in every group.
    const hpT = g.sceneT;
    const hp = hpT < 700 ? 0 : 0.85 + 0.15 * (0, easing_1.clamp01)((hpT - 700) / 180);
    if (hp > 0) {
        const pose = stickman_1.Stickman.poseAt(t, { gesture: 'count2', speaking: false });
        // v3 (panel P0-3): v2 renderer — one body style across the whole film
        // P1-1 (report): +30% (0.9 → 1.17); ground 756 → 726 (envelope bottom 768,
        // clear of the worst-case 2-row pill envelope 776).
        // PANEL-12 / P2-1: foreground parallax.
        // AUDIT-3 / §2.4 (report Phase 2.4 — SQUASH ON LANDINGS): the count
        // host LANDS — a 300ms volume-preserving squash about his feet as he
        // arrives (the film's loudest words get a body that receives them).
        // 100-JUDGE PANEL / PHASE 1 item 1 — CONTACT IS MANDATORY (report §6
        // Phase 1). The count host's data is the STATEMENT — the near hand
        // SOLVES onto the gold underline's right end-cap (1160, 632 — the B4
        // shortened rule): the palm
        // BRACKETS the statement's underline while the far hand keeps the
        // count2 tally raised. The host steps in from W*0.83 to 1330 so the
        // underline tip is inside the 131px arm envelope (shoulder (1334, 543)
        // → tip lands); the body core 1256-1404 stays 96px right of the
        // underline's full extent (wipe ends 1160). Ground 735 keeps the feet
        // band clear of the 2-row pill (top 796).
        const sinceLand = hpT - 700;
        const squash = sinceLand >= 0 && sinceLand < 300
            ? Math.sin((sinceLand / 300) * Math.PI)
            : 0;
        // 100-JUDGE PANEL / Phase 1 item 4 — CAST BY SILHOUETTE (report §6
        // Phase 1): "the count host gets rolled sleeves" — the counting
        // gesture is work; the sleeves roll. Driven inside drawStickmanV2
        // from the pose's own rHand count glyph (cuff at the forearm, on
        // the body's ivory) so every count host inherits it.
        // S1 (upgrade pack): the statement host carries the beat's own number —
        // "7 of 500" rides IN his hand at the film's loudest frame.
        // U1 (F1): x 1310 → 1420 — at 1310 the figure's left edge sat inside
        // the statement's second line ("…HUNDRED" plated by his head as he
        // arrived). At 1420 the envelope clears the text column; the held
        // card (his contact verb) rides along, and the reach-less palm solve
        // retires with it (the card IS the verb here).
        // U9 follow-up (this audit): the grid field's right edge is 1264 —
        // the core at 1420±117 grazed its last column. 1490 puts the full
        // body envelope clear of the field and inside the frame at the 2-row
        // caption camera.
        // REPORT-U4: 1.7 law tier (was 1.17)
        (0, stickman_v2_1.drawStickmanV2)(ctx, 1490, H * 0.681, 1.7, t, { pose, alpha: hp, look: -0.6, parallax: true, squash, prop: 'holdCard', holdCardData: { value: '7', label: 'of 500 decide the year' } }, 31);
    }
}
// ── stampCard: "RECORD HIGHS — ACCURATE" ─────────────────────────────────────
function stampCardScene(g) {
    const { ctx, W, H, t, s } = g;
    // P1-2 + panel re-review: the stamp SLAMS — it gets the deep room (0.88)
    // P2-3: and NO bokeh — the stamp is a statement beat, typography owns
    // the frame alone.
    // PHASE-0 VISUAL AUDIT: furniture OFF (same ghost-UI defect as bigText on
    // a typography-first frame) + the stamp/sub declared so the caption pill
    // stops printing the words already on screen.
    bg(g, 221, 0.55, 0.88, 0, false);
    (0, scene_context_1.declareOnScreenHeadline)((s.stamp || 'RECORD HIGHS') + ' ' + (s.sub || ''));
    // P3 hero register: the stamp SLAM shakes at HERO.shakePx (ambient
    // scenes had no shake at all here — the stamp now flinches like the
    // bigText block does).
    {
        const shake = (0, effects_1.microShake)(t, 500, perception_1.HERO.shakePx);
        if (shake.dx !== 0 || shake.dy !== 0)
            ctx.translate(shake.dx, shake.dy);
    }
    const cx = W / 2;
    // PHASE-0 round 2 (stampCard band went 23% -> 25%: the sub move alone
    // left the 0.10-0.30H zone dead above the stamp). A kicker chip at
    // 0.18H anchors the top — the stamp verdict needs a context line ("THE
    // RECEIPTS" register: what is being stamped and why). The stamp holds
    // 0.44H, the sub at cy+180 (~0.61H), the host envelope 0.667H+.
    {
        const kp = (0, easing_1.clamp01)((t - 150) / 450);
        if (kp > 0) {
            ctx.save();
            ctx.globalAlpha = kp;
            const kx = 'THE RECEIPTS — CHECK THE RECORD';
            (0, theme_1.setFont)(ctx, 34, 700);
            const tw = ctx.measureText(kx).width;
            ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.white, 0.85);
            (0, theme_1.roundRect)(ctx, W / 2 - tw / 2 - 30, H * 0.18 - 30, tw + 60, 60, 30);
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.up, 0.6);
            (0, theme_1.roundRect)(ctx, W / 2 - tw / 2 - 30, H * 0.18 - 30, tw + 60, 60, 30);
            ctx.stroke();
            ctx.fillStyle = theme_1.PALETTE.inkSoft;
            ctx.textAlign = 'center';
            ctx.fillText(kx, W / 2, H * 0.18 + 10);
            ctx.restore();
        }
    }
    const cy = H * 0.44;
    const ap = (0, easing_1.clamp01)(t / 500);
    // P1-10 (report §12.10): the stamp draws as a function of dx so the slam
    // frame can draw it TWICE — solid at 0, plus a 1.5% offset ghost at 0.35
    // alpha — one frame of horizontal motion blur on the landing (the
    // PANEL-12 white accent stays; the smear adds the MOVEMENT).
    const drawStamp = (dx, alphaMul, ghost = false) => {
        if (alphaMul <= 0)
            return 0;
        ctx.save();
        ctx.translate(cx + dx, cy);
        ctx.rotate(-0.06);
        ctx.globalAlpha = ap * alphaMul;
        // P3 hero register: the stamp drops from 1.55 (was 1.4) — a bigger
        // arrival travel, the slam read.
        const scale = 1 + (1 - (0, easing_1.easeOutBack)(ap)) * 0.55;
        ctx.scale(scale, scale);
        const txt = s.stamp || 'RECORD HIGHS';
        (0, theme_1.setFont)(ctx, 110, 700, theme_1.FONT_DISPLAY);
        const tw = ctx.measureText(txt).width;
        // v8 (vision panel): the stamp frame strokes crossed THROUGH the
        // letterforms and muddied the R-E-C. A white knockout plate behind the
        // type keeps the brushed-frame energy while the word stays crisp.
        // P1-10: the GHOST copy skips the knockout — its own 0.35-alpha plate
        // was washing the smear ink, and the solid stamp's plate already
        // provides the knockout where they overlap (panel round-2 note: "no
        // ghost offset on the lettering, only a double box edge").
        if (!ghost) {
            ctx.save();
            ctx.fillStyle = 'rgba(255,255,255,0.92)';
            (0, theme_1.roundRect)(ctx, -tw / 2 - 44, -104, tw + 88, 148, 16);
            ctx.fill();
            ctx.restore();
        }
        // stamp frame
        ctx.strokeStyle = theme_1.PALETTE.up;
        ctx.lineWidth = 10;
        (0, theme_1.roundRect)(ctx, -tw / 2 - 60, -110, tw + 120, 170, 18);
        ctx.stroke();
        ctx.fillStyle = theme_1.PALETTE.up;
        // v8.1 root-cause fix: the word drew LEFT-anchored at local x=0 (the
        // frame/plate geometry assumes a centred word), so the stamp started at
        // the frame's centre line and overflowed right — the frame's edges cut
        // straight through the letterforms. This is the defect BOTH vision
        // reviews kept flagging; the knockout plate alone couldn't fix it
        // because the plate shares the same centred assumption.
        ctx.textAlign = 'center';
        ctx.fillText(txt, 0, 24);
        ctx.restore();
        return tw;
    };
    const SMEAR = t >= 500 && t < 540; // the frame the stamp lands (ap completes at 500)
    if (SMEAR)
        drawStamp(W * 0.015, 0.35, true); // the ink-only motion-blur ghost, UNDER
    const tw = drawStamp(0, 1); // the solid stamp (also returns the word width)
    // P3 hero register: the stamp gets the impact ring it never had —
    // HERO.ringScale from the stamp's centre, the same slam grammar the
    // bigText block carries.
    (0, effects_1.impactRing)(ctx, cx, cy, t, 500, 240, perception_1.HERO.ringScale);
    // checkmark + sub — F18 (visual-judgment report — THE EMPTY RIGHT FIELD):
    // the stamp owned the centre, the host the left, and the right 35% of the
    // frame shipped bare. The verdict column (check + sub + data chip) moves
    // into that field as a LEFT-ALIGNED stack anchored to the stamp frame's
    // right edge: three reads in a column, no dead zone.
    const colX = cx + tw / 2 + 110;
    const cp = (0, easing_1.clamp01)((t - 700) / 700);
    if (cp > 0) {
        ctx.save();
        ctx.globalAlpha = cp;
        ctx.strokeStyle = theme_1.PALETTE.up;
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        const cxx = colX;
        const cyy = cy - 58;
        ctx.beginPath();
        ctx.moveTo(cxx - 26, cyy);
        ctx.lineTo(cxx - 6, cyy + 20 * (0, easing_1.easeOutCubic)(cp));
        ctx.stroke();
        if (cp > 0.4) {
            ctx.beginPath();
            ctx.moveTo(cxx - 6, cyy + 20);
            ctx.lineTo(cxx + 30, cyy - 26 * (0, easing_1.clamp01)((cp - 0.4) / 0.6));
            ctx.stroke();
        }
        // PHASE-0 (Fix 2): the verdict sub-line fills the column under the
        // check; the V3 ink commitment keeps it readable on the toned plate.
        ctx.textAlign = 'left';
        (0, theme_1.setFont)(ctx, 40, 600);
        ctx.fillStyle = theme_1.PALETTE.ink;
        // UPGRADE-R1 (visual review F-01): the verdict sub WRAPS to the column
        // (2 lines, word-boundary, column ends 60px short of the frame) instead
        // of clipping mid-word at the right frame edge ("not hype — ac").
        {
            const subTxt = String(s.sub ?? '');
            const subMaxW = Math.max(320, W - (colX + 56) - 60);
            const sWords = subTxt.split(' ');
            const sRows = [];
            let sCur = '';
            for (const w of sWords) {
                const trial = sCur ? sCur + ' ' + w : w;
                if (ctx.measureText(trial).width > subMaxW && sCur) {
                    sRows.push(sCur);
                    sCur = w;
                }
                else
                    sCur = trial;
            }
            if (sCur)
                sRows.push(sCur);
            sRows.slice(0, 2).forEach((ln, i) => ctx.fillText(ln, colX + 56, cy - 40 + i * 48));
        }
        ctx.restore();
        // 100-JUDGE VISUAL AUDIT (Phase 1 — CUT-TO-VALUE PACING): the merged
        // data chip — the neighboring journey chart's landing value, plated in
        // the film's own chip grammar, fading in after the sub settles. The
        // statement frame now carries the number behind its verdict: no
        // typography-only window in the chapter.
        const chip = s.dataChip;
        if (chip) {
            const dp = (0, easing_1.clamp01)((t - 1200) / 600);
            if (dp > 0) {
                ctx.save();
                ctx.globalAlpha = dp;
                (0, theme_1.setFont)(ctx, 56, 700);
                const bw = ctx.measureText(chip.big).width;
                (0, theme_1.setFont)(ctx, 34, 600);
                const lw2 = ctx.measureText(chip.label).width;
                const cw = bw + lw2 + 96;
                // F18: the chip joins the right verdict column (left-aligned under
                // the sub) instead of floating centered under the stamp — clamped
                // so the plate's right edge keeps a 44px frame margin at every
                // camera state (the panel caught the unclamped column slicing at
                // the frame edge).
                const chx = Math.min(colX + 20, W - cw - 44);
                const chy = cy + 4;
                ctx.fillStyle = theme_1.PALETTE.white;
                (0, theme_1.roundRect)(ctx, chx, chy, cw, 74, 37);
                ctx.fill();
                // U3 (F3 — THE WASHED VERDICT CHIP): the white plate on the toned
                // room washed to near-invisibility at feed scale. The plate now
                // commits: a 2.5px teal edge at 0.65, a one-light shadow (the film's
                // −5/+7 rule), and the value in AA-safe goldInk instead of the
                // washed up-tone.
                ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0.10);
                (0, theme_1.roundRect)(ctx, chx - 5, chy + 7, cw, 74, 37);
                ctx.fill();
                ctx.lineWidth = 2.5;
                ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.up, 0.65);
                (0, theme_1.roundRect)(ctx, chx, chy, cw, 74, 37);
                ctx.stroke();
                ctx.fillStyle = theme_1.PALETTE.gold;
                (0, theme_1.roundRect)(ctx, chx + 26, chy + 14, 46 * (0, easing_1.easeOutCubic)(dp), 5, 2.5);
                ctx.fill();
                (0, theme_1.setFont)(ctx, 56, 700);
                ctx.fillStyle = theme_1.PALETTE.goldInk;
                ctx.textAlign = 'left';
                ctx.fillText(chip.big, chx + 30, chy + 52);
                // V3b PATCH: 30/inkSoft -> 34/ink — the verdict chip's second read
                // no longer washes on the toned plate.
                (0, theme_1.setFont)(ctx, 34, 600);
                ctx.fillStyle = theme_1.PALETTE.ink;
                ctx.fillText(chip.label, chx + 30 + bw + 24, chy + 47);
                ctx.restore();
            }
        }
        // P2-3: no sparkle burst on the stamp statement (see bigText note).
    }
    // PANEL-12 / P2-3 (report §14.3): THE IMPACT FRAME — the stamp SLAMS at
    // t=500 (ap completes); a 2-frame white accent at 8% lands the hit.
    if (t >= 500 && t < 500 + 66) {
        ctx.save();
        ctx.globalAlpha = 0.12; // P3 hero register
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
    }
    // host nodding
    const hp = (0, easing_1.clamp01)((t - 900) / 600);
    if (hp > 0) {
        const pose = { ...stickman_1.POSES.close, headTilt: Math.sin(t / 700) * 4 };
        // v3 (panel P0-3): v2 renderer
        // P1-1 (report): +30% (1.0 → 1.3); ground → H*0.667 (envelope 767).
        // PANEL-12 / P2-1: foreground parallax.
        // P0 defect sweep: the exit's max camera still carried the feet band
        // 13px into the 2-row caption pill (traced at 1000.5s). The stage
        // rises to 0.62 — the band's worst-case bottom clears the pill by
        // ~16px, the card row and the pose are untouched.
        // P0 defect sweep: the FULL-FIGURE rect (feet + contact shadow) must
        // clear the 2-row caption pill's top at the exit's max camera — the
        // solved ground is 0.597 (feet 645, rect bottom 761, screen 782 at
        // the 1.116 lift — 14px of air over the pill). The crown stays ~86px
        // below the title band; the card row is untouched.
        // M/U6 arbitration: 0.19W → 0.21W — the stouter U6 body's apex band
        // grazed the frame-edge bound by 22px at the guard camera on this
        // staging; the figure steps right, the statement column is untouched.
        // REPORT-U4: 1.7 law tier (was 1.3)
        // U-06/FL-28 (visual review — THE HIDDEN BODY): the stamp's frame span
        // reached the host column, and the camera push put his torso BEHIND the
        // plate — head and hands only (the "holding a license plate" read). The
        // host moves to the left margin (0.15W): the full body reads beside the
        // stamp at every camera state, and the stamp stays the frame's hero.
        (0, stickman_v2_1.drawStickmanV2)(ctx, W * 0.15, H * 0.597, 1.7, t, { pose, alpha: hp, look: 0.6, parallax: true }, 32); // PLAYBOOK D3: ground 0.667 -> 0.597 (full-figure rect clears the 2-row pill at max camera)
    }
}
// ── quoteCard: caveats, quotes, disclaimer ───────────────────────────────────
// PHASE-5 RE-STAGE (feed board: "a text card with a shrug; zero visual
// thought — first candidate for re-staging"). The cream card is GONE: this
// scene becomes the film's EDITORIAL PULL-QUOTE plane — a full-bleed
// magazine treatment that also breaks the 17-of-18 same-card-grammar read
// (D-15): Fraunces display serif quote text floating directly on the toned
// room, a giant ghost quotation mark as the anchor, ONE 6px gold vertical
// rule drawing on beside the text (the pull-quote bar), a hairline foot
// rule with the icon stamped at its end, and the host's palm resting ON
// the hairline like a hand on a desk. Editorial furniture, not a box.
function quoteCardScene(g) {
    const { ctx, W, H, t, s } = g;
    bg(g, 231, 0.4, 0.72, 0.45, false); // P2-3: typography-forward beat — bokeh whisper, not 0.85; PHASE-0: furniture OFF
    const soft = !!s.soft;
    const lines = s.lines || [];
    // PHASE-0 VISUAL AUDIT (Fix 1 — CAPTION NO LONGER REPEATS THE STATEMENT):
    // the karaoke pill used to print the same words the serif block had just
    // slammed ("Out of five hundred." under "OUT OF FIVE HUNDRED.") — the
    // dedup registry existed but only hostScene declared into it. Statement
    // beats declare their on-screen lines; drawCaptions stands down for any
    // window whose words are already on screen in the serif.
    (0, scene_context_1.declareOnScreenHeadline)(lines.join(' '));
    const ap = (0, easing_1.clamp01)(t / 700);
    // the pull-quote plane's fixed furniture (fixed = the host's contact
    // target stays put no matter how many rows the quote wraps to)
    const ruleX = 340; // the vertical pull-quote bar
    const textX = 396; // the quote text's left edge
    const blockR = 1420; // the text zone's right edge (host keeps 80px clear)
    const accent = soft ? theme_1.PALETTE.inkFaint : theme_1.PALETTE.gold;
    const accentDeep = soft ? theme_1.PALETTE.inkFaint : theme_1.PALETTE.goldDeep;
    // U-02 (VFX review F-20): the four quoteCards shipped ONE composition —
    // template recognition across four beats. Two compositions now rotate by
    // beat parity (the other 25 scene types already rotate): A = the left-bar
    // editorial column (original), B = the centered plaque (flanking rules,
    // centered serif, ghost mark on the right). Same measured-wrap furniture,
    // same host lane — only the composition rotates (the premium-tier grammar:
    // one idea, alternating stagings).
    const variantB = (g.beatIdx % 2) === 1;
    const textCX = 908; // the centered block's anchor (same 396..1420 zone)
    // R3 MARKET FIX (quoteCard overflow — long quotes printed through the
    // fixed foot rule and off the sheet): the wrap is now MEASURED FIRST, so
    // every piece of fixed furniture (sheet height, foot rule, host contact,
    // registration) derives from the real row count. Quotes that wrap to
    // more than 5 rows drop to 48px display type (still >= TYPE_FLOOR) and
    // re-wrap — the sheet, rule and contact then close UNDER the last row
    // instead of crossing it.
    const quoteWrap = 980;
    let quoteSize = 58;
    (0, theme_1.setFont)(ctx, quoteSize, 700, theme_1.FONT_DISPLAY);
    let wrapped = lines.map((ln) => (0, charts_1.wrapText)(ctx, ln, quoteWrap, quoteSize, 700));
    let rows = wrapped.reduce((a, ls) => a + ls.length, 0);
    if (rows > 5 && lines.length) {
        quoteSize = 48;
        (0, theme_1.setFont)(ctx, quoteSize, 700, theme_1.FONT_DISPLAY);
        wrapped = lines.map((ln) => (0, charts_1.wrapText)(ctx, ln, quoteSize === 48 ? quoteWrap : quoteWrap, quoteSize, 700));
        rows = wrapped.reduce((a, ls) => a + ls.length, 0);
    }
    // U-01 (VFX review F-04a): the sheet clamps at 618px while the quote wrap
    // is unbounded — a 7-row quote printed PAST the paper onto the room. A
    // second shrink pass (48 -> 42px, still above the type floor) pulls long
    // quotes back onto the sheet, and the sheet itself may grow to 612 (the
    // 780 caption-clear line) instead of stopping at 618.
    if (rows > 6 && lines.length) {
        quoteSize = 42;
        (0, theme_1.setFont)(ctx, quoteSize, 700, theme_1.FONT_DISPLAY);
        wrapped = lines.map((ln) => (0, charts_1.wrapText)(ctx, ln, quoteWrap, quoteSize, 700));
        rows = wrapped.reduce((a, ls) => a + ls.length, 0);
    }
    const leading = rows > 4 ? 60 : 72;
    const qY0 = 340;
    const lastY = qY0 + Math.max(0, rows - 1) * leading + Math.max(0, lines.length - 1) * 14;
    // THE SHEET — the editorial column: a full-bleed, edge-to-edge paper
    // band laid across the room (no corners, no border, no shadow — a value
    // plane, not a card). It gives the quote its feed-scale ink mass: the
    // 320px gate judged the first pass "an empty pink room" because 52px
    // serif on the bare tone room carries no silhouette. The sheet is the
    // magazine's tinted column — a DIFFERENT plane from the film's rounded
    // cream cards, which is the point (D-15).
    {
        const bp = (0, easing_1.clamp01)((t - 40) / 600);
        if (bp > 0) {
            ctx.save();
            ctx.globalAlpha = ap * 0.5 * (0, easing_1.easeOutCubic)(bp);
            ctx.fillStyle = theme_1.PALETTE.card;
            // FRAME-LEDGER FIX (f362 — LOWER HALF EMPTY ON THE PEACH ROOM): the
            // sheet ended at y 648, leaving 650-780 as bare room under the quote.
            // The editorial column deepens to 728 — the paper plane closes the
            // dead band (68px above the caption pill) and the quote sits on a
            // full column, not a strip.
            // U-01 (VFX review F-04a): the sheet GROWS with the measured block
            // (to the 780 caption-clear line) instead of capping at 618 while the
            // rows kept printing past the paper.
            const sheetH = Math.max(560, Math.min(612, lastY + 108 - 168));
            ctx.fillRect(0, 168, W, sheetH * (0, easing_1.easeOutCubic)(bp));
            // V8/V1: the sheet's warm top-edge light line — the lit plane reads
            // as an object in the room, not a flat band.
            ctx.globalAlpha = ap * 0.55 * (0, easing_1.easeOutCubic)(bp);
            ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.5);
            ctx.fillRect(0, 168, W, 3.5);
            ctx.restore();
        }
    }
    // the eyebrow: a 44px gold dash + the kicker in small-caps register
    {
        const kp = (0, easing_1.clamp01)((t - 120) / 500);
        if (kp > 0) {
            ctx.save();
            ctx.globalAlpha = ap * kp;
            ctx.fillStyle = accent;
            if (variantB) {
                // centered plaque: the gold dash pairs the kicker above the serif
                const kw = ctx.measureText(s.kicker.toUpperCase()).width;
                ctx.fillRect(W / 2 - kw / 2 - 64, 226, 44 * (0, easing_1.easeOutCubic)(kp), 7);
                (0, theme_1.setFont)(ctx, 34, 700);
                ctx.fillStyle = accentDeep;
                ctx.textAlign = 'left';
                ctx.fillText(s.kicker.toUpperCase(), W / 2 - kw / 2, 241);
            }
            else {
                ctx.fillRect(ruleX, 226, 44 * (0, easing_1.easeOutCubic)(kp), 7);
                (0, theme_1.setFont)(ctx, 34, 700);
                ctx.fillStyle = accentDeep;
                ctx.textAlign = 'left';
                ctx.fillText(s.kicker.toUpperCase(), ruleX + 64, 241);
            }
            ctx.restore();
        }
    }
    // the giant ghost mark — the beat IS a quotation; the glyph is the
    // composition's anchor, pulled INTO the block (left of the bar, behind
    // the first rows) instead of floating in the old top quarter
    // V8 FIX (market review §2.2 — STATIC PAGES): the statement beats drew
    // nothing that moved — the sweep read them as pages. The ghost mark now
    // BREATHES on the film's 4.8s clock (±2.5% scale about its own bowl) —
    // the frame is alive at a whisper, and the sheet gains a warm top-edge
    // light line (the one-light grammar) so the column reads as a lit plane.
    {
        const gp = (0, easing_1.clamp01)((t - 200) / 700);
        if (gp > 0) {
            ctx.save();
            // F23 (visual-judgment report — THE GHOST MARK IS HEAVY): 0.3 alpha at
            // 360px read as a watermark blob behind the pull-quote at feed scale.
            // The whisper register: 0.13 (solid) / 0.10 (soft) and 300px — the
            // glyph anchors the composition without competing with the serif.
            ctx.globalAlpha = gp * (soft ? 0.10 : 0.13);
            const breath = 1 + Math.sin(t / 2400) * 0.025;
            // U-02 (F-20): variant B parks the ghost mark on the RIGHT of the
            // centered serif — the composition's anchor swaps sides with the rule.
            ctx.translate(variantB ? W - 520 : ruleX - 74 + 70, 560 - 130);
            ctx.scale(breath * 0.84, breath * 0.84);
            (0, theme_1.setFont)(ctx, 360, 700, theme_1.FONT_DISPLAY);
            ctx.textAlign = 'left';
            ctx.fillStyle = accent;
            ctx.fillText('\u201C', -70, 130);
            ctx.restore();
        }
    }
    // the quote text — Fraunces display, measured wrap computed ABOVE (the
    // R3 fix: furniture derives from the measured rows, never the reverse)
    // the vertical pull-quote bar — draws on top→bottom, reaching the block's
    // full height just as the last line lands (the reveal reads as ONE pen)
    const ruleEnd = qY0 + Math.max(0, rows - 1) * leading + 48;
    {
        const rp = (0, easing_1.clamp01)((t - 60) / 900);
        if (rp > 0) {
            const e = (0, easing_1.easeOutCubic)(rp);
            ctx.save();
            ctx.globalAlpha = ap;
            ctx.fillStyle = accent;
            if (variantB) {
                // centered plaque: twin bars flank the serif, drawing top→bottom as one
                ctx.fillRect(ruleX, 288, 8, (ruleEnd - 288) * e);
                ctx.fillRect(W - ruleX - 8, 288, 8, (ruleEnd - 288) * e);
            }
            else {
                ctx.fillRect(ruleX, 288, 8, (ruleEnd - 288) * e);
            }
            ctx.restore();
        }
    }
    (0, theme_1.setFont)(ctx, quoteSize, 700, theme_1.FONT_DISPLAY);
    ctx.fillStyle = soft ? theme_1.PALETTE.inkSoft : theme_1.PALETTE.ink;
    ctx.textAlign = variantB ? 'center' : 'left';
    let lnY = qY0;
    lines.forEach((ln, i) => {
        const lp = (0, easing_1.clamp01)((t - 350 - i * 420) / 650);
        if (lp <= 0)
            return;
        ctx.globalAlpha = ap * (0, easing_1.easeOutCubic)(lp);
        wrapped[i].forEach((wl) => {
            ctx.fillText(wl, variantB ? textCX : textX, lnY);
            lnY += leading;
        });
        lnY += 14;
    });
    ctx.textAlign = 'left';
    // C3 (visual review — THE HALF-EMPTY EDITORIAL CARD): the quote block
    // filled the sheet's top half and left ~40% bare — a pull-quote that ran
    // out of content. The editorial standard closes the quote: an attribution
    // rule + the quoted party (mic cards) or the context tag (asterisk cards)
    // plus the film's own sources line, drawn from the metadata the scene
    // already receives — no invented facts, one editorial row, sheet-filling.
    {
        const atP = (0, easing_1.clamp01)((t - 900) / 600);
        if (atP > 0 && lines.length) {
            const isMic = s.icon === 'mic';
            ctx.save();
            ctx.globalAlpha = ap * atP;
            const rowY = 606;
            const colA = variantB ? textCX : textX + 8;
            // the attribution rule — a short gold dash, the quote bar's grammar
            ctx.fillStyle = accent;
            if (variantB)
                ctx.fillRect(W / 2 - 22, rowY - 30, 44, 5);
            else
                ctx.fillRect(textX + 8, rowY - 30, 44, 5);
            (0, theme_1.setFont)(ctx, 34, 700, theme_1.FONT_DISPLAY);
            ctx.fillStyle = theme_1.PALETTE.ink;
            ctx.textAlign = variantB ? 'center' : 'left';
            if (isMic)
                ctx.fillText(`— ${s.kicker ?? 'the desk'}`, colA + (variantB ? 0 : 56), rowY);
            (0, theme_1.setFont)(ctx, 34, 400);
            ctx.fillStyle = theme_1.PALETTE.ink;
            // L1 fix (guard round): the first pass ran 'sources for every stat in
            // this film are linked below' — 1000px wide, its tail sitting under
            // the host's hand envelope (the guard's hand-vs-text pass convicted
            // it, 67 criticals). The line shortens to the film's own tag and the
            // registered rect wraps ONLY the drawn text.
            const ctxLine = isMic
                ? 'on the record · sources linked below'
                : 'methodology note · sources linked below';
            const ctxW = ctx.measureText(ctxLine).width;
            const ctxX = variantB ? W / 2 - ctxW / 2 : textX + 8 + (isMic ? 56 : 0);
            ctx.fillText(ctxLine, ctxX, rowY + 46);
            (0, collision_1.registerText)('quoteCard:attribution', Math.min(colA, ctxX) - 8, rowY - 34, ctxW + (isMic ? 64 : 8), 92);
            ctx.textAlign = 'left';
            ctx.restore();
        }
    }
    // U-06/F-01 (visual review — THE MID-HOLD EVENT): a quote hold is 15-25s;
    // after the sheet lands the composition sat still between the entrance
    // and the foot rule. At ~55% of the group a gold pen underline sweeps
    // under the final row (the quote's emphasis beat) — one visible mid-hold
    // change, in the editorial-pen language the pull-quote already speaks.
    {
        const up = (0, easing_1.clamp01)((t - g.d * 0.5) / 700);
        if (up > 0) {
            const e = (0, easing_1.easeOutCubic)(up);
            ctx.save();
            ctx.globalAlpha = ap * up;
            ctx.strokeStyle = soft ? theme_1.PALETTE.grid : (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.85);
            ctx.lineWidth = 5;
            ctx.lineCap = 'round';
            const uw = (variantB ? 560 : 460) * e;
            const uy = lastY + 24;
            const ux = variantB ? textCX - uw / 2 : textX;
            ctx.beginPath();
            ctx.moveTo(ux, uy);
            ctx.lineTo(ux + uw, uy);
            ctx.stroke();
            ctx.restore();
        }
    }
    // the foot rule + the stamped icon — the quote's editorial foot; the
    // hairline sweeps in from the left, the glyph pops at its far end
    // R3 FIX: the foot rule tracks the measured quote block — 46px under the
    // last row's baseline — instead of a fixed y=596 that crossed wrapped
    // rows. The host contact (below) rides the same value.
    const footY = Math.max(596, lastY + 46);
    {
        const fp = (0, easing_1.clamp01)((t - 560) / 500);
        if (fp > 0) {
            const e = (0, easing_1.easeOutCubic)(fp);
            ctx.save();
            ctx.globalAlpha = ap;
            ctx.strokeStyle = soft ? theme_1.PALETTE.grid : (0, theme_1.rgba)(theme_1.PALETTE.goldDeep, 0.55);
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(ruleX, footY);
            // U-02 (F-20): variant B's foot rule spans the full plaque width.
            ctx.lineTo(ruleX + ((variantB ? W - ruleX : blockR) - ruleX) * e, footY);
            ctx.stroke();
            // the icon stamp — the asterisk/shield glyph inside a thin ring,
            // pinned at the eyebrow row's RIGHT end (the footnote-marker
            // position; the first pass clipped the quote's last row)
            const ip = (0, easing_1.clamp01)((t - 620) / 400);
            if (ip > 0) {
                ctx.globalAlpha = ap * ip;
                const ix = variantB ? W - 384 : blockR - 44;
                const iy = 226;
                const pop = 0.6 + 0.4 * (0, easing_1.easeOutBack)(ip);
                ctx.save();
                ctx.translate(ix, iy);
                ctx.scale(pop, pop);
                ctx.strokeStyle = accent;
                ctx.lineWidth = 3.5;
                ctx.beginPath();
                ctx.arc(0, 0, 34, 0, Math.PI * 2);
                ctx.stroke();
                ctx.lineWidth = 5;
                ctx.lineCap = 'round';
                const icon = s.icon;
                if (icon === 'shield') {
                    ctx.beginPath();
                    ctx.moveTo(0, -16);
                    ctx.lineTo(13, -9);
                    ctx.lineTo(13, 5);
                    ctx.quadraticCurveTo(0, 18, -13, 5);
                    ctx.lineTo(-13, -9);
                    ctx.closePath();
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.moveTo(-5, 0);
                    ctx.lineTo(-1, 5);
                    ctx.lineTo(6, -5);
                    ctx.stroke();
                }
                else if (icon === 'mic') {
                    // F-08/F-23 (visual review — PRESS IDENTITY): the quoted-economist
                    // beats carry a desk-mic glyph in the same ring — rounded capsule
                    // head, U cradle, stem and base line, all in the accent ink.
                    ctx.beginPath();
                    ctx.moveTo(-6, -16);
                    ctx.quadraticCurveTo(0, -20, 6, -16);
                    ctx.lineTo(6, -2);
                    ctx.quadraticCurveTo(0, 4, -6, -2);
                    ctx.closePath();
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.arc(0, -6, 11, 0.15 * Math.PI, 0.85 * Math.PI);
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.moveTo(0, 5);
                    ctx.lineTo(0, 14);
                    ctx.moveTo(-9, 14);
                    ctx.lineTo(9, 14);
                    ctx.stroke();
                }
                else {
                    // asterisk (default)
                    for (let k = 0; k < 3; k++) {
                        const a2 = (k / 3) * Math.PI;
                        ctx.beginPath();
                        ctx.moveTo(-Math.cos(a2) * 14, -Math.sin(a2) * 14);
                        ctx.lineTo(Math.cos(a2) * 14, Math.sin(a2) * 14);
                        ctx.stroke();
                    }
                }
                ctx.restore();
            }
            ctx.restore();
        }
    }
    (0, collision_1.registerRect)('quoteCard:quote', ruleX, 220, blockR - ruleX, footY - 200);
    // P3 (Verdict report — KILL THE WASHES): the quote card's right zone —
    // the band between the text block and the host — gains the brand K as a
    // mid-ground layer (20% alpha, gold, filling the vertical band). The
    // frame now carries designed content in every quadrant; the host reads
    // as presenting BESIDE the mark, not floating in a wash.
    // FRAME-LEDGER FIX (f362): the mark drops into the LOWER-RIGHT quadrant
    // and commits (kS 0.30H → 0.36H, ky 0.52H → 0.58H, alpha 0.20 → 0.26) —
    // the deepened sheet plus the mark plus the re-staged host give every
    // quadrant committed ink (the ledger's "lower half empty" is dead).
    // F24 (visual-judgment report — SIX SYSTEMS ON ONE FRAME): the quote
    // frame stacked sheet + eyebrow + ghost mark + serif + foot rule + icon
    // ring + K outline + host. The K outline RETIRES — typography owns the
    // statement frame; the host and the ghost mark carry the right zone.
    {
        void 0; // retired (F24)
    }
    // host reacting
    const hp = (0, easing_1.clamp01)((t - 800) / 600);
    if (hp > 0) {
        // U14 (market review §3.4 — THE COUNTER-ARM GESTURE CYCLE): the
        // disclaimer host no longer holds one statue pose — the gesture
        // counter-arms between think/present on a slow per-sentence cycle
        // (5s half-period, keyed to the group clock like commentPrompt's).
        const gesture = s.hostGesture || (t % 5000 < 2500 ? 'think' : 'present');
        const pose = stickman_1.Stickman.poseAt(t, { gesture, speaking: false });
        // v3 (panel P0-3): v2 renderer
        // P1-1 (report): +30% (0.94 → 1.22); ground → H*0.672 (envelope 770).
        // PANEL-12 / P2-1: foreground parallax.
        // ── PHASE-5 (the pull-quote's contact verb): the palm rests ON the
        // foot rule's right end — a hand on the desk the quote is set on,
        // 8px clear of the text zone (body core 1480-1640).
        // FRAME-LEDGER FIX (f362 — HOST PARKED AT THE RIGHT EDGE): the 1.22
        // rig read as a speck in the corner. The host joins the premium
        // presence band (1.55, ground H*0.72) — a full column figure presenting
        // beside the K mark, palm still ON the foot rule's end (contact verb
        // preserved; the guard sweep re-arbitrates the wider envelope).
        // REPORT-U4: 1.7 law tier (was 1.55)
        // U6 (visual review — THE CAST GETS THE QUOTES): a beat that carries
        // its own `voice` prop is a quoted economist speaking IN_scene — the
        // figure switches to the coral-vest Main-Street cast silhouette
        // (variant 'main', the film's second character) instead of the gold-vest
        // host quoting someone else. The debate becomes a two-hander.
        const quoted = Boolean(g.beat?.voice);
        (0, stickman_v2_1.drawStickmanV2)(ctx, 1585, H * 0.72, 1.7, t, { pose, alpha: hp, look: -0.7, parallax: true, variant: quoted ? 'main' : undefined, contact: { x: 1428, y: footY - 6, hand: 'palm' } }, 33);
    }
}
// ── takeaways: numbered cards 1-2-3 ──────────────────────────────────────────
function takeawaysScene(g) {
    const { ctx, W, H, t, s } = g;
    // U-06/FL-22 (visual review — THE GHOST WINDOW): the pale window furniture
    // printed behind the accent card as a ghost slab (the 1105s sample) — the
    // exact defect the statement beats retired. The takeaways room is a
    // reading layout; furniture OFF, the accent cards own the wall.
    bg(g, 241, 0.5, 0.72, 0.85, false);
    // REPORT-U9/R6 (THE TONE ROOM): each takeaway travels its own room wash —
    // gold / coral / teal — so the chapter's three beats read as three places.
    {
        const accentP = s.accent;
        const roomHex = accentP?.room === 'gold' ? '#D9B224' : accentP?.room === 'coral' ? '#C2542E' : accentP?.room === 'teal' ? '#0B6E63' : null;
        if (roomHex) {
            ctx.fillStyle = roomHex.startsWith('#') ? roomHex + '1a' : roomHex; // 10% tint
            ctx.fillRect(0, 0, W, H);
        }
    }
    const focus = s.focus ?? 0;
    // QA-SWEEP: x 110→180, y 150→205 — the raised camera register (scenePush
    // 0.22 steady + drift ±22 + exit truck −26) crops a y=150 title ≈65px
    // off the left edge and grazes the fixed watermark band at the top;
    // the guard sweep is the referee.
    sceneTitleLocal(ctx, focus === 0 ? 'Three things worth sitting with' : `Takeaway ${focus}`, 180, 220, (0, easing_1.clamp01)(t / 600), W);
    // V8 FIX: the intro's three-dot progress rail — deterministic from t, one
    // dot fills gold per card landed; the page breathes without leaving the
    // statement register.
    if (focus === 0) {
        ctx.save();
        for (let i = 0; i < 3; i++) {
            const dp = (0, easing_1.clamp01)((t - 300 - i * 260) / 700);
            ctx.fillStyle = dp > 0 ? (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.55 + 0.45 * dp) : (0, theme_1.rgba)(theme_1.PALETTE.grid, 0.7);
            ctx.beginPath();
            ctx.arc(W - 300 + i * 44, 214, 7, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }
    if (focus === 0) {
        // intro: three cards float + host counting
        // 100-JUDGE VISUAL AUDIT (Fix 2 — THE PLACEHOLDER CARDS): each card now
        // carries its takeaway's REAL title under the numeral — measured, wrapped
        // to two lines at the card's inner width, set at the read floor (28px).
        // The 6.6s intro frame stops reading as an unfinished template and starts
        // previewing the three payoffs (the retention grammar: show the list, then
        // pay each item).
        const introTitles = s.titles || [];
        // V8 FIX: the intro stagger tightens (380 → 260ms) — all three preview
        // cards carry their titles by ~1.2s instead of ~1.8s, and a three-dot
        // progress rail beside the title fills as the beat runs: the "static
        // page" gains a pulse that says where the film is going.
        for (let i = 0; i < 3; i++) {
            const ap = (0, easing_1.clamp01)((t - 300 - i * 260) / 700);
            if (ap <= 0)
                continue;
            // R3 (F52): the host at 1596 is PINNED by the frame-edge bound under
            // the guard camera (1620 crossed it by 23px — M/U6 arbitration), but
            // his body core grazed card 3's registered band (right edge 1574).
            // The fix moves the CARD COLUMN left one step (W*0.2 → W*0.19:
            // card 3 right edge 1574 → 1550) instead of moving the host —
            // the host staging keeps its certified edge clearance and the
            // intro cards gain 24px of host-side air.
            // AUDIT-F15 (THE HOST NEVER PLATES A CARD): the row step left the
            // intro card 3's right edge at 0.81W (1556) — the host's body band
            // starts ~1494 at the 1.7 rig, a 62px overlap across the card's
            // title text (the 16:55 sample). The row moves a FULL step left
            // (0.17W pitch 0.21W): card 3's right edge lands 1479 — 15px of
            // clear air to the host band, numerals and titles untouched.
            const x = W * 0.17 + i * (W * 0.21);
            const y = H * 0.3 + Math.sin(t / 900 + i * 2) * 10;
            ctx.save();
            ctx.globalAlpha = ap;
            (0, theme_1.card)(ctx, x, y, W * 0.18, 220, { r: 30 });
            (0, theme_1.setFont)(ctx, 92, 700, theme_1.FONT_DISPLAY);
            ctx.fillStyle = i === 1 ? theme_1.PALETTE.goldDeep : theme_1.PALETTE.ink;
            ctx.textAlign = 'center';
            ctx.fillText(String(i + 1), x + W * 0.09, y + 108);
            const tl0 = introTitles[i];
            if (tl0) {
                // R3 (F21): NEVER slice — the title shrinks (28 → 24 floor) until
                // the wrap fits up to THREE lines inside the card, with a tighter
                // pitch for the 3-line case so the block stays inside the 220px
                // card. The old code bottomed at 22px and then sliced to two
                // lines, silently dropping a wrapped third line (the house
                // "never truncate" law violation).
                // F-20 (visual audit report): the intro title's shrink loop
                // requested 24-28px — every iteration fired the sub-floor lint and
                // MEASURED at the 34px clamp anyway (rendered pixels were always
                // 34). The loop is retired: the title requests the floor it always
                // rendered at.
                let ts = 34;
                let lines = (0, charts_1.wrapText)(ctx, tl0, W * 0.18 - 44, ts, 600);
                (0, theme_1.setFont)(ctx, ts, 600);
                ctx.fillStyle = theme_1.PALETTE.inkSoft;
                const pitch = lines.length > 2 ? 30 : 34;
                // U3 (F3 — THE PLACEHOLDER-CARD BUG): the titles drew at ABSOLUTE
                // y=148 — the card-relative offset was missing — so the intro
                // shipped three numeral-only cards while the titles printed in the
                // chapter-label band at the top of the frame. The `y +` restores
                // the designed in-card position (numeral 108, title 148).
                const ty0 = y + (lines.length > 2 ? 148 : 152);
                lines.forEach((ln, j) => ctx.fillText(ln, x + W * 0.09, ty0 + j * pitch));
            }
            ctx.restore();
        }
        const poseBase = stickman_1.Stickman.poseAt(t, {
            gesture: t % 5000 < 2500 ? 'count1' : 'count2',
            speaking: false,
        });
        // PHASE 1.3 (panel audit — TAKE ON EVERY CHAPTER PIVOT): chapter 9's
        // opener IS this beat — the side host takes the card clear at 260ms,
        // once his own fade (t/600) has him on screen.
        let pose = poseBase;
        {
            const pt0 = (0, pivots_1.pivotTakeStart)(g.s.sceneKey, g.sentenceId, g.sentenceT, t, g.sceneT, 260);
            if (pt0 >= 0)
                pose = (0, stickman_1.take)(pose, t, pt0);
        }
        // v3 (panel P0-3): v2 renderer
        // P1-1 (report): +30% (1.0 → 1.3); ground → H*0.667 (envelope 767).
        // ── 100-JUDGE PANEL / PHASE 1 item 1 — CONTACT IS MANDATORY: the same
        // palm-on-the-quote-card verb on the soft variant (shoulder (1499, 476)
        // → edge (1453, 480) = 46px, lands with elbow bend).
        // 100-JUDGE VISUAL AUDIT (Fix 2 regression sweep — TITLES NEED AIR): the
        // intro cards now carry their takeaway titles, and the old perch put the
        // host's head ON card 3's text. He steps right to 1620 (clear of card 3's
        // right edge 1574 by the guard's plating threshold) and the palm solves
        // onto that edge — the contact verb holds, the title reads.
        // M/U6 GUARD ARBITRATION: 1620 → 1596 — the stouter U6 envelope
        // crossed the frame edge by 23px under the guard camera at this rig.
        // REPORT-U4: 1.7 law tier (was 1.3)
        // AUDIT-F15: the palm brace targeted card 3's edge at (1561, 480) —
        // with the row stepped left the brace target is open air, so the
        // intro draw drops the contact verb (the presenting pose carries it).
        (0, stickman_v2_1.drawStickmanV2)(ctx, 1596, H * 0.622, 1.7, t, { pose, alpha: (0, easing_1.clamp01)(t / 600), look: -0.5 }, 34); // S28: ground 0.667→0.622 — the feet band clears the 2-row caption pill
    }
    else {
        // focused card zooms; other two minimized to the left rail
        for (let i = 1; i <= 3; i++) {
            const isFocus = i === focus;
            const ap = (0, easing_1.clamp01)((t - (isFocus ? 150 : 400)) / 650);
            if (ap <= 0)
                continue;
            if (!isFocus) {
                // dim rail numbers (B10: shifted left of the 2.0-rig host's
                // envelope — the old 110/230/350 rail put the third numeral
                // inside the bigger figure's head band)
                // M1 FIX (market review §2 — THE MINUTE THAT ONLY CHANGES A NUMBER):
                // the rail is now a PROGRESSION — completed takeaways' numerals
                // turn gold with an underline tick, and the numeral the film just
                // handed off fires a one-second gold ring at every transition. The
                // 60s run reads as a series advancing, not one card re-numbered.
                const done = i < focus;
                const handoff = i === focus - 1 && (g.sentenceT ?? 1e9) < 900;
                const x = 84 + (i - 1) * 92;
                ctx.save();
                // U-03 (VFX review F-21): the rail numerals popped alpha-only —
                // they ride popIn's spring scale (0.86→1) like every other entrance.
                const enNum = (0, effects_1.popIn)(Math.max(0, t - (isFocus ? 150 : 400)), 420);
                ctx.globalAlpha = ap * (done ? 0.8 : 0.35) * enNum.a;
                ctx.translate(x, H * 0.3);
                ctx.scale(enNum.s, enNum.s);
                ctx.translate(-x, -H * 0.3);
                (0, theme_1.setFont)(ctx, 66, 700, theme_1.FONT_DISPLAY);
                ctx.fillStyle = done ? theme_1.PALETTE.gold : theme_1.PALETTE.inkFaint;
                ctx.textAlign = 'left';
                ctx.fillText(String(i), x, H * 0.3);
                if (done) {
                    ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.8);
                    (0, theme_1.roundRect)(ctx, x - 4, H * 0.3 + 14, 44, 5, 2.5);
                    ctx.fill();
                }
                if (handoff) {
                    const hr = 1 - (g.sentenceT ?? 0) / 900;
                    ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.85 * hr);
                    ctx.lineWidth = 5;
                    ctx.beginPath();
                    ctx.arc(x + 22, H * 0.3 - 24, 40 + 26 * (1 - hr), 0, Math.PI * 2);
                    ctx.stroke();
                }
                ctx.restore();
            }
        }
        // big focused card
        // M/U6 GUARD ARBITRATION: 0.62 → 0.60 width — the raised M2 drift
        // (camX ±78) mapped the old right edge 11px past the frame bound at
        // the guard camera; the card narrows instead of the camera reining in.
        const ap = (0, easing_1.clamp01)(t / 700);
        // F-18 (visual audit report): the focused card narrows 0.60W -> 0.50W —
        // its right edge (x+960 = 1498) now clears the accent rail's plate
        // (left edge 1530) by 32px, so the two reading plates can never stack
        // (the soft cardCard convictions at 149-200px came from exactly this
        // overlap). The card's measured stack re-heights itself; the accent
        // rail owns the right column alone.
        // R4/U1c: 0.50W STILL stacked — but narrowing the card (round 1) made
        // the bullets re-wrap and dropped the data strip into the caption pill
        // (pair-render finding). The card keeps its 0.50W; the ACCENT moves:
        // its anchor is floored at 1528, so the plate (left edge 1512) clears
        // the card's right edge (1498) by 14px + 30px plate air, and the
        // plate's right edge (1824) stays inside the frame under the certified
        // exit push (1857→1898 was the old worst case; 1824→1865).
        const cw = W * 0.5;
        const x = focus === 2 ? W * 0.16 : W * 0.28; // VFXW2-F42-CARDSTAGE: the middle focused beat re-stages left
        // FIX 3 (density payload): the "n of 3" kicker chip above the card —
        // the takeaway series' own navigation, content-true furniture at
        // readable register.
        {
            // B27 FIX (VISUAL MARKET REVIEW - ALPHA-ONLY POP-INS): the kicker
            // faded in on alpha alone. Rise + scale (the popIn pattern): the chip
            // arrives from 24px below at 0.92 scale, spring-settled.
            const kp = (0, easing_1.clamp01)((t - 120) / 500);
            if (kp > 0) {
                const kr = 1 - (0, easing_1.easeOutCubic)(kp);
                ctx.save();
                ctx.globalAlpha = kp;
                ctx.translate(0, kr * 24);
                const kt = `TAKEAWAY ${focus} OF 3`;
                (0, theme_1.setFont)(ctx, 34, 700);
                const kw = ctx.measureText(kt).width;
                const kx3 = x + 210;
                const ky3 = H * 0.16 - 66;
                ctx.translate(kx3 + (kw + 56) / 2, ky3 + 27);
                ctx.scale(0.92 + 0.08 * (0, easing_1.easeOutCubic)(kp), 0.92 + 0.08 * (0, easing_1.easeOutCubic)(kp));
                ctx.translate(-(kx3 + (kw + 56) / 2), -(ky3 + 27));
                ctx.fillStyle = theme_1.PALETTE.goldWash;
                (0, theme_1.roundRect)(ctx, kx3, ky3, kw + 56, 54, 27);
                ctx.fill();
                ctx.lineWidth = 2.5;
                ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.7);
                (0, theme_1.roundRect)(ctx, kx3, ky3, kw + 56, 54, 27);
                ctx.stroke();
                ctx.fillStyle = theme_1.PALETTE.goldDeep;
                ctx.textAlign = 'left';
                ctx.fillText(kt, kx3 + 28, ky3 + 36);
                ctx.restore();
            }
        }
        // PANEL-9 R7g (takeaway text overflowing the card): the card height was
        // a flat 170 + pts.length*76 — one 76px slot per point — but points WRAP
        // (cw-260 ≈ 930px at 30px type), and the last point's baseline landed
        // exactly on the card's bottom edge (c9-one: "2026's small-cap rotation…"
        // half-in/half-out, flagged by the re-review). The card is now sized
        // from MEASURED content: wrapped line counts per point, 36px between
        // points, real bottom padding; the card starts at H*0.16 so even the
        // tallest stack (c9-two: 2-line title + a 2-line point) bottoms out
        // ≈699 — clear of CAPTION_ZONE_TOP with ~95px spare. A compress fallback
        // (36→22 gaps, 40→36 leading) is the safety net if future copy grows.
        const y = H * 0.16;
        const pts = s.points || [];
        const dn = s.dataNumber;
        const titleLines = (0, charts_1.wrapText)(ctx, s.title, cw - 260, 44, 700);
        // UPGRADE-R3 (visual review F-10): the focused card's serif title is a
        // declared headline — the karaoke pill stands down for windows that
        // repeat it (the same dedup the statement beats already run), so the
        // spoken takeaway title stops printing twice on one frame.
        (0, scene_context_1.declareOnScreenHeadline)(titleLines.join(' '));
        // F-26 (visual review — THE 320px GATE): the 34px points rendered at
        // 5.7px on the 320px feed — below the feed-read floor; the takeaway's
        // actual recommendations were illegible on a phone. The points step to
        // the 40px read register (6.7px at feed — past the ~6px threshold the
        // measured gate pairs use), with the wrap width and the measured stack
        // absorbing the taller block.
        const pointLines = pts.map((pt) => (0, charts_1.wrapText)(ctx, pt, cw - 260, 40, 600)); // V3b: 30 -> 34; F-26: 34 -> 40
        const stackH = (gap, step, withStrip) => 182 + titleLines.length * 56 +
            pointLines.reduce((a, ls) => a + ls.length * step, 0) +
            Math.max(0, pointLines.length - 1) * gap +
            // C1 CARD DIET (100-JUDGE PANEL REPORT §2.3): the card carries ONE
            // data number — a full-width strip under the points (the card grows
            // to fit it, so the strip can never plate a point's tail).
            (dn && withStrip ? 136 : 0); // R4/U1c round 2: the strip grows to hold a 2-row wrapped sub — the old 104 left "the honest range" spilling past the card's right edge (reviewer-measured ~60px)
        // F-26 fit law (tiered — the collision law wins over the type register):
        //  1. 40px points WITH the strip (the full-fat layout),
        //  2. 40px with tightened gaps,
        //  3. 40px with the strip OMITTED (the voice carries the number; the
        //     accent rail and title still carry the visual) — the feed-read
        //     register survives the tallest stacks,
        //  4. only if even the strip-less stack cannot fit, the points fall back
        //     to the certified 34px layout WITH the strip (never past the
        //     caption zone — the guard's captionClearance class is the referee).
        let ptGap = 40;
        let lineStep = 52; // with the 40px points
        let showStrip = true;
        let pointSize = 40;
        let ch = stackH(ptGap, lineStep, true);
        if (y + ch > 780) {
            ptGap = 26;
            lineStep = 46;
            ch = stackH(ptGap, lineStep, true);
        }
        if (y + ch > 780) {
            showStrip = false;
            ptGap = 40;
            lineStep = 52;
            ch = stackH(ptGap, lineStep, false);
        }
        if (y + ch > 780) {
            // certified 34px fallback: re-wrap at 34, strip restored, gaps tuned
            const pointLines34 = pts.map((pt) => (0, charts_1.wrapText)(ctx, pt, cw - 260, 34, 600));
            pointLines.length = 0;
            pointLines.push(...pointLines34);
            showStrip = true;
            pointSize = 34;
            ptGap = 36;
            lineStep = 44;
            ch = stackH(ptGap, lineStep, true);
        }
        ctx.save();
        ctx.globalAlpha = ap;
        ctx.translate(0, (1 - (0, easing_1.easeOutCubic)(ap)) * 40);
        const scale = 0.96 + 0.04 * (0, easing_1.easeOutBack)(ap);
        ctx.translate(x + cw / 2, y + ch / 2);
        ctx.scale(scale, scale);
        ctx.translate(-(x + cw / 2), -(y + ch / 2));
        (0, theme_1.card)(ctx, x, y, cw, ch, { r: 36, glow: (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.12) });
        // number medallion
        ctx.fillStyle = theme_1.PALETTE.goldWash;
        ctx.beginPath();
        ctx.arc(x + 110, y + 110, 62, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = theme_1.PALETTE.gold;
        ctx.beginPath();
        ctx.arc(x + 110, y + 110, 62, 0, Math.PI * 2);
        ctx.stroke();
        (0, theme_1.setFont)(ctx, 72, 700, theme_1.FONT_DISPLAY);
        ctx.fillStyle = theme_1.PALETTE.goldDeep;
        ctx.textAlign = 'center';
        ctx.fillText(String(focus), x + 110, y + 136);
        // title
        (0, theme_1.setFont)(ctx, 44, 700);
        ctx.fillStyle = theme_1.PALETTE.ink;
        ctx.textAlign = 'left';
        titleLines.forEach((ln, j) => ctx.fillText(ln, x + 210, y + 100 + j * 56));
        // rule
        ctx.strokeStyle = theme_1.PALETTE.gold;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x + 210, y + 130 + titleLines.length * 56);
        ctx.lineTo(x + 210 + 300, y + 130 + titleLines.length * 56);
        ctx.stroke();
        // points — each point advances by its own wrapped line count
        // U14 (market review §3.4 — BUILD, DON'T SWAP): the card's bullets now
        // build ONE PER SENTENCE — the reveal pitch keys to the beat's own
        // duration (≈ sentence cadence) instead of the fixed 550ms sprint, so
        // the takeaway constructs itself across the sentences that speak it.
        (0, theme_1.setFont)(ctx, pointSize, 600);
        const bulletPitch = Math.max(650, ((g.d ?? 7000) * 0.72) / Math.max(1, pts.length));
        let ptY = y + 190 + titleLines.length * 56;
        pts.forEach((pt, i) => {
            const pp = (0, easing_1.clamp01)((t - 500 - i * bulletPitch) / 700);
            if (pp <= 0)
                return;
            ctx.globalAlpha = ap * pp;
            ctx.fillStyle = i === pts.length - 1 ? theme_1.PALETTE.goldDeep : theme_1.PALETTE.inkSoft;
            pointLines[i].forEach((wl) => {
                ctx.fillText(wl, x + 210, ptY);
                ptY += lineStep;
            });
            ptY += ptGap;
        });
        // C1 CARD DIET — the ONE number: the strip the stack height reserved.
        // F-26 tier 3: on the tallest stacks the strip is OMITTED (the voice
        // carries the number) so the 40px read register always fits.
        if (dn && showStrip) {
            // U-FIX F-13 (panel round 2): the strip clamps ABOVE the caption zone —
            // c9-three's taller measured stack pushed the band's bottom into the
            // 2-row caption pill, slicing "honest range" mid-line.
            const sy = Math.min(y + ch - 138, theme_1.CAPTION_ZONE_TOP - 116);
            (0, collision_1.registerText)('takeaway:dataNumber', x + 40, sy, cw - 80, 100);
            ctx.fillStyle = theme_1.PALETTE.goldWash;
            (0, theme_1.roundRect)(ctx, x + 40, sy, cw - 80, 100, 16);
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.7);
            (0, theme_1.roundRect)(ctx, x + 40, sy, cw - 80, 100, 16);
            ctx.stroke();
            ctx.textAlign = 'left';
            (0, theme_1.setFont)(ctx, 48, 700, theme_1.FONT_DISPLAY);
            ctx.fillStyle = theme_1.PALETTE.goldDeep;
            ctx.fillText(dn.big, x + 72, sy + 62);
            // U3 (F3): the sub-text column was a fixed x+268 — "12–48% avg"
            // measures wider than that and the two prints ran together
            // ("12–48% f…forecasts span 1–80%"). The column now starts after the
            // MEASURED numeral (the same grammar the journey stat plates use).
            const dnW = ctx.measureText(dn.big).width;
            (0, theme_1.setFont)(ctx, 34, 600);
            ctx.fillStyle = theme_1.PALETTE.ink;
            // R4/U1c round 2: the sub wraps INSIDE the plate (measured column),
            // never past the card's right edge.
            const subMax = Math.max(220, cw - 72 - dnW - 28 - 40);
            (0, charts_1.wrapText)(ctx, dn.sub, subMax, 34, 600).slice(0, 2).forEach((wl, wi) => {
                ctx.fillText(wl, x + 72 + dnW + 28, sy + 44 + wi * 38);
            });
        }
        ctx.restore();
        // REPORT-U9/R6 (THE ACCENT OBJECT): a data vignette on the right rail —
        // bar / split / odds, one per takeaway — a third staging element that
        // makes the three beats distinct (the card alone shipped one layout ×3).
        {
            const accentP = s.accent;
            if (accentP && focus > 0) {
                // UPGRADE-PACK F3 (THE OFF-FRAME ACCENT LABEL): the card anchored at
                // W*0.805 while 'three models, one economy' measures ~390px at 34px —
                // the label (and the card under the exit push) printed past the right
                // frame edge and clipped mid-word. The anchor now clamps to the
                // camera-safe bound (right edge ≤ W-72) and the odds label wraps to
                // two lines inside the card's own width.
                // U-10 follow-up (pre-existing guard seal): the exit camera pushed even the
                // clamped card 41px past the right edge (the 'takeaway-accent' criticals at
                // 1075s). The camera-safe bound tightens to a 1735 design right edge.
                // F42 (visual-judgment report — THE RAIL AT THE WRONG SIZE): the
                // 264×150 vignette was a stamp beside a 960px card. The rail grows
                // to 264×210 (+40% area) and its vertical band ALTERNATES per
                // takeaway (0.30H / 0.40H / 0.35H) — the three beats stage their
                // rail differently. The width stays: a 380px rail cannot sit right
                // of the 0.5W main card inside the certified camera-safe right edge
                // (1735) — the height + position variance is the fit that clears.
                // F-30 (visual review — THE RAIL OFF THE FRAME): the vertical rail's
                // design right edge sat at 1792 — under the worst push+truck stack it
                // shipped physically clipped ("same year, two number…", "three
                // models…") at 1037-1068s. The accent moves to a COMPACT HORIZONTAL
                // plate in the top-right corner: right edge pinned to the certified
                // 1590 camera-safe bound (the same bound the B5 arm labels use) and
                // fully ABOVE the card's top edge — no column competition with the
                // 0.5W card, no frame-edge exposure at any camera state. The rotation
                // grammar survives: the plate's y-seat shifts per sentence and its
                // contents still rotate per takeaway (bar / split / odds).
                const aw = 296, ah = 112;
                const railSeat = (((0, easing_1.hashStr)(String(g.sentenceId ?? 'rail')) % 3) - 1) * 8;
                const railPulse = (g.sentenceT ?? 1e9) < 600
                    ? 1 - (g.sentenceT ?? 1e9) / 600
                    : 0;
                const ay = 58 + railSeat * 0.5;
                const ax = 1590 - aw + railSeat; // right edge pinned inside the certified bound
                const popA = (0, easing_1.easeOutBack)((0, easing_1.clamp01)((t - 900) / 700));
                if (railPulse > 0) {
                    // the per-sentence ring — the rail re-acknowledges the voice
                    ctx.save();
                    ctx.globalAlpha = 0.55 * railPulse * (0, easing_1.clamp01)((t - 900) / 500);
                    ctx.strokeStyle = theme_1.PALETTE.gold;
                    ctx.lineWidth = 4;
                    ctx.beginPath();
                    ctx.arc(ax + aw / 2, ay + ah / 2, 92 + 20 * (1 - railPulse), 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                }
                (0, theme_1.card)(ctx, ax - 14, ay - 14, aw + 28, ah + 28, { r: 18 });
                ctx.save();
                ctx.globalAlpha = (0, easing_1.clamp01)((t - 900) / 500);
                ctx.translate(ax + aw / 2, ay + ah / 2);
                ctx.scale(popA, popA);
                ctx.translate(-(ax + aw / 2), -(ay + ah / 2));
                (0, theme_1.setFont)(ctx, 34, 600);
                ctx.fillStyle = theme_1.PALETTE.inkSoft;
                ctx.textAlign = 'left';
                if (accentP.kind === 'bar') {
                    // S28b (audit — THE DUPLICATE NUMBER): the accent card carries the
                    // beat's cited portfolio split — the 10 largest names = 42% of the
                    // 2025 return (the bar visualizes the share, not the count).
                    ctx.fillText('the 10 largest', ax, ay + 30);
                    ctx.fillText('of the 2025 return', ax, ay + 60);
                    const bw = 150;
                    ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.track, 0.35);
                    (0, theme_1.roundRect)(ctx, ax, ay + 84, bw, 18, 9);
                    ctx.fill();
                    ctx.fillStyle = theme_1.PALETTE.upVivid;
                    (0, theme_1.roundRect)(ctx, ax, ay + 84, bw * 0.42 * popA, 18, 9);
                    ctx.fill();
                    (0, theme_1.setFont)(ctx, 34, 700, theme_1.FONT_DISPLAY);
                    ctx.fillStyle = theme_1.PALETTE.goldDeep;
                    ctx.fillText('42%', ax + bw + 14, ay + 100);
                }
                else if (accentP.kind === 'split') {
                    ctx.fillText('same year,', ax, ay + 30);
                    ctx.fillText('two numbers', ax, ay + 58);
                    ctx.fillStyle = theme_1.PALETTE.downVivid;
                    (0, theme_1.roundRect)(ctx, ax, ay + 68, 136, 38, 12);
                    ctx.fill();
                    ctx.fillStyle = theme_1.PALETTE.upVivid;
                    (0, theme_1.roundRect)(ctx, ax + 152, ay + 68, 136, 38, 12);
                    ctx.fill();
                    (0, theme_1.setFont)(ctx, 34, 700, theme_1.FONT_DISPLAY);
                    ctx.fillStyle = '#FFFFFF';
                    ctx.textAlign = 'center';
                    ctx.fillText('16%', ax + 68, ay + 94);
                    ctx.fillText('+18%', ax + 220, ay + 94);
                    ctx.textAlign = 'left';
                }
                else {
                    // UPGRADE-PACK F3: the odds label wraps inside the plate; the three
                    // model readings tick across one row.
                    ctx.fillText('three models,', ax, ay + 30);
                    ctx.fillText('one economy', ax, ay + 58);
                    ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0.7);
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.moveTo(ax, ay + 70);
                    ctx.lineTo(ax + aw, ay + 70);
                    ctx.stroke();
                    for (const [fx, lab, col] of [[0.06, '12%', theme_1.PALETTE.up], [0.40, '25%', theme_1.PALETTE.inkSoft], [0.74, '48%', theme_1.PALETTE.down]]) {
                        const tx = ax + aw * fx;
                        ctx.strokeStyle = col;
                        ctx.lineWidth = 5;
                        ctx.beginPath();
                        ctx.moveTo(tx, ay + 76);
                        ctx.lineTo(tx, ay + 92);
                        ctx.stroke();
                        (0, theme_1.setFont)(ctx, 34, 700); // F-20: the accent label rides the floor
                        ctx.fillStyle = col;
                        ctx.textAlign = 'center';
                        ctx.fillText(lab, tx + 30, ay + 98);
                    }
                    ctx.textAlign = 'left';
                }
                (0, collision_1.registerRect)('takeaway-accent', ax - 14, ay - 14, aw + 28, ah + 28);
                ctx.restore();
            }
        }
        // host reacting on the left
        const hp = (0, easing_1.clamp01)((t - 700) / 600);
        if (hp > 0) {
            // v5 (audit P1-3): takeaways 1–2 count on fingers; the third — the
            // earned-optimism payoff — gets the raised thumb
            // PANEL-12 / P2-6 (report §14.6): the FINAL-TAKEAWAY REACTION SHOT —
            // during the reaction window the face draws 1.4× and the gesture
            // holds (the earned beat), while the camera pushes toward the head
            // zone (director.cameraV2, same reactionAt() clock).
            const rP = (0, scene_context_2.reactionAt)(g.s.sceneKey, g.t, g.d);
            const gesture = rP > 0.5 ? 'aha'
                : focus === 1 ? 'count1'
                    : focus === 2 ? 'count2'
                        : 'thumbsUp';
            let pose = stickman_1.Stickman.poseAt(t, { gesture, speaking: false });
            // BLUEPRINT Phase 2 (report §11): the final takeaway's dedicated pose
            // key — WARM, the earned optimism (chest open, soft raised brows,
            // the big smile), blended by the envelope; the face draws to 1.65×.
            if (rP > 0.02)
                pose = (0, stickman_1.blendPose)(pose, stickman_1.POSES.warm, rP);
            // v3 (panel P0-3): v2 renderer
            // P1-1 (report): +30% (1.0 → 1.3); ground → H*0.667 (envelope 767).
            // QA-SWEEP: W*0.155 → W*0.19 — under the worst steady camera (drift
            // −22 + exit truck −26, s 1.133, plus the 0.40× foreground parallax
            // shift) the feet+shadow envelope crossed the LEFT frame edge; the
            // focused card column (x = W*0.28) stays clear of the body envelope.
            // PLAYBOOK D3: ground 0.667 → 0.635 — the feet band cleared the
            // 2-row pill by zero at max camera (stickman@383,730, 22px).
            // DOSSIER FOLLOW-UP: ground 0.635 -> 0.615 — the 0.635 ground was
            // sweep-certified at ZERO margin and the sweep caught a 12px graze
            // into the 2-row pill at the max camera + mid-group reframe stack.
            // ── 100-JUDGE PANEL / PHASE 1 item 1 — CONTACT IS MANDATORY (report
            // §6 Phase 1): the host's hand ON the takeaway card he is walking
            // through. Steps in to 420 (body core 329-511 — 27px clear of the
            // card's registered left edge 538, feet band still clear of the
            // frame's left edge under the steady camera) and the near hand palms
            // the card's left edge at chest height — the hand on the list he is
            // counting down, contact shadow at the press point.
            // B10 RE-SPEC (Visual Quality Audit §3.2 — EMPTY-FIELD COMPOSITIONS):
            // the 1.3 rig left ~55% of the frame as mint field around a ~315px
            // figure — "passing a floor is not the same as owning a frame". The
            // editorial close-up bar: the host DOMINATES the left third at the
            // 2.0 rig (~485px, a third of the frame's height) with designed
            // space around him; the palm contact on the card's left edge still
            // lands (shoulder (420, ~365) -> (546, 460) = 158px, inside the
            // 228px arm envelope at this rig).
            // B15 FIX (VISUAL MARKET REVIEW - TITLE PLATING): the 2.0-rig close-up's head top reached y~184 - inside the title band (the 'Know what you actually own' headline plated). The figure grounds at 0.645: the head clears the band, the dominance read holds.
            // F-36 (visual review — THE 13px CONVICTION): at rig 2.0 / ground
            // 0.645H the feet+shadow band grazed the caption clearance line at
            // 1010.8s (guard: stickman@395,704, depth 13px). The figure steps to
            // the 1.85 law tier and grounds at 0.632H — the head still clears the
            // title band, the feet band re-clears the pill (guard re-verified).
            (0, stickman_v2_1.drawStickmanV2)(ctx, focus === 2 ? 1390 : 420, H * 0.632, 1.85, t, {
                pose, alpha: hp, look: focus === 2 ? -0.6 : 0.6, // VFXW2-F42-HOSTSTAGE: the mirrored beat's host presents from the card's right side
                prop: focus === 3 && rP <= 0.5 ? 'thumb' : undefined,
                // AUDIT-PHASE-3: faceScale peak 1.65 -> 1.8 — the face draws
                // larger during the reaction close-up; sclera eyes, brow
                // arches, talk envelope read at feed scale.
                faceScale: 1 + 0.35 * rP, // VFXW2-F43-FACESCALE: reaction face peaks at the 1.35 law (was 1.8)
                parallax: true,
                contact: { x: focus === 2 ? 1262 : 546, y: 492, hand: 'palm' }, // VFXW2-F42-CONTACT: palm follows the re-staged card's right edge
            }, 35);
        }
    }
}
function sceneTitleLocal(ctx, text, x, y, p, W) {
    const ap = (0, easing_1.clamp01)(p / 0.35);
    ctx.save();
    ctx.globalAlpha = ap;
    (0, theme_1.setFont)(ctx, 54, 600);
    ctx.fillStyle = theme_1.PALETTE.ink;
    ctx.textAlign = 'left';
    let s = 54;
    while (ctx.measureText(text).width > W - 260 && s > 30) {
        s -= 2;
        (0, theme_1.setFont)(ctx, s, 600);
    }
    ctx.fillText(text, x, y);
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = theme_1.PALETTE.gold;
    (0, theme_1.roundRect)(ctx, x, y + 16, tw * (0, easing_1.easeOutCubic)(ap), 7, 3.5);
    ctx.fill();
    ctx.restore();
}
// ── commentPrompt: bubbles + the question ────────────────────────────────────
function commentPromptScene(g) {
    const { ctx, W, H, t, s } = g;
    bg(g, 251, 0.5);
    const q = s.question;
    const ap = (0, easing_1.clamp01)(t / 800);
    // PHASE-0 (report §6, Fix 2 — KILL THE EMPTY BANDS, commentPrompt 21%):
    // the question rode 0.32H with nothing above it — the whole top band
    // read empty at the phone gate. A "YOUR TURN" kicker chip at 0.20H
    // (gold wash pill, the comment-field prompt) gives the frame a top
    // anchor; the question and sub then cascade 0.32/0.42H under it.
    {
        const kp = (0, easing_1.clamp01)((t - 200) / 500);
        if (kp > 0) {
            ctx.save();
            ctx.globalAlpha = kp;
            const kx = 'YOUR TURN — DROP A COMMENT';
            (0, theme_1.setFont)(ctx, 34, 700);
            const tw = ctx.measureText(kx).width;
            ctx.fillStyle = theme_1.PALETTE.goldWash;
            (0, theme_1.roundRect)(ctx, W / 2 - tw / 2 - 30, H * 0.20 - 30, tw + 60, 60, 30);
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.7);
            (0, theme_1.roundRect)(ctx, W / 2 - tw / 2 - 30, H * 0.20 - 30, tw + 60, 60, 30);
            ctx.stroke();
            ctx.fillStyle = theme_1.PALETTE.goldDeep;
            ctx.textAlign = 'center';
            ctx.fillText(kx, W / 2, H * 0.20 + 10);
            ctx.restore();
        }
    }
    ctx.save();
    ctx.globalAlpha = ap;
    ctx.textAlign = 'center';
    // VFXW2-F44-QUESTION: the question measures before it prints — a long
    // question shrinks (84 → 56 floor) instead of running off the frame.
    // U-01 (VFX review F-04c): below the 56 floor the question WRAPS to two
    // lines (max width 1500) instead of crossing the frame edges — the
    // centered pair draws with a 24px line pitch above the sub.
    let fs44 = 84;
    (0, theme_1.setFont)(ctx, fs44, 700);
    while (fs44 > 56 && ctx.measureText(q).width > 1500) {
        fs44 -= 4;
        (0, theme_1.setFont)(ctx, fs44, 700);
    }
    ctx.fillStyle = theme_1.PALETTE.ink;
    if (ctx.measureText(q).width > 1500) {
        (0, theme_1.setFont)(ctx, 56, 700);
        const wordsQ = q.split(' ');
        let l1 = '';
        for (const wq of wordsQ) {
            const probe = l1 ? l1 + ' ' + wq : wq;
            if (ctx.measureText(probe).width > 1500 && l1)
                break;
            l1 = probe;
        }
        const l2 = q.slice(l1.length).trim();
        ctx.fillText(l1, W / 2, H * 0.32 - 24);
        ctx.fillText(l2, W / 2, H * 0.32 + 44);
    }
    else {
        ctx.fillText(q, W / 2, H * 0.32);
    }
    (0, theme_1.setFont)(ctx, 34, 600);
    ctx.fillStyle = theme_1.PALETTE.inkSoft;
    const sub = s.sub;
    ctx.fillText(sub, W / 2, H * 0.42);
    ctx.restore();
    // floating comment bubbles — v8: white cards with teal/gold borders
    // (the panel called the old warm-tan fills "dirty paper scraps")
    // v10 (panel TYPE-4): bubbles get SENDER IDENTITY — a small tone-colored
    // avatar dot at the left inside each bubble, and a TAIL anchoring them to
    // the comment field. "Real comment UI has a sender identity" was the
    // panel's read; tag-chip → comment. The trailing ellipsis text is gone
    // (read as a truncation bug).
    const comments = [
        'the market side, honestly', 'a bit of both, honestly', 'sentiment side 100%',
        'gas prices got me', 'my portfolio disagrees with my mood',
    ];
    // B2 (market review — BUBBLES PACK, NOT COLLIDE): the per-index slot put
    // two clamped bubbles into the same region of one row, printing one
    // comment through another. Each row now packs LEFT-ALIGNED from measured
    // widths — real comment-field grammar — and the row yields to the
    // presenter's envelope like every other resident.
    // U10 (F9): safe margins + wrap — the packer started its plates at x=40
    // (the first bubble's plate clipped by the frame edge under the camera)
    // and silently DROPPED any comment whose row was full ("my portfolio
    // disagrees with my mood" never rendered). U10 round 3 (reviewer): a
    // TWO-PASS pack — try the 34px floor first; if ANY comment fails to
    // place, re-pack ALL bubbles at the 30px floor with tighter gaps (the
    // wide 'my portfolio…' bubble needs ~745px, which only fits once every
    // bubble yields). First-fit in script order, wrap to the other row,
    // never a silent drop while any pass can place all five.
    const placedComments = [];
    // One pack pass: width-DESCENDING order onto the LESS-loaded row (a
    // balanced pack — script-order first-fit stranded the wide bubble). Pass
    // 1 = the 34px reading floor; pass 2 = the 28px garnish floor with
    // tightened padding (all five comments fit; verified by measurement).
    const packAt = (fsPack, gap, av, pad) => {
        const rowsX = [76, 76];
        const attempt = [];
        const hostLeft = W * 0.86 - 150 - 20;
        const order = comments
            .map((c, i) => ({ i, c }))
            .map((o) => { (0, theme_1.setFont)(ctx, fsPack, 600); return { ...o, tw: ctx.measureText(o.c).width }; })
            .sort((a, b) => b.tw - a.tw);
        let allPlaced = true;
        for (const { i, c, tw } of order) {
            const halfP = tw / 2 + pad + av;
            let row = rowsX[0] <= rowsX[1] ? 0 : 1;
            let x = rowsX[row] + halfP;
            if (x + halfP > hostLeft) {
                row = 1 - row;
                x = rowsX[row] + halfP;
                if (x + halfP > hostLeft) {
                    allPlaced = false;
                    break;
                }
            }
            rowsX[row] = x + halfP + gap;
            attempt.push({ i, x, y: H * (0.52 + row * 0.14), row, fs: fsPack, tw });
        }
        if (allPlaced) {
            placedComments.length = 0;
            placedComments.push(...attempt);
        }
        return allPlaced;
    };
    // F8 / SYS-1 (visual-judgment report): the fallback pass re-packed at a
    // 28px "garnish floor" — the sub-floor request class the upload gate
    // seals on (10 hits on the c10-comments frame). Every pass now reads at
    // the 34px floor; the fallback tightens GAPS and padding instead of the
    // glyph size (the same lever, no sub-floor text).
    if (!packAt(34, 28, 30, 26))
        packAt(34, 14, 24, 20);
    if (!placedComments.length)
        packAt(34, 10, 20, 16);
    placedComments.forEach((pl) => {
        const i = pl.i;
        const c = comments[i];
        const bp = (0, easing_1.clamp01)((t - 600 - i * 500) / 800);
        if (bp <= 0)
            return;
        (0, theme_1.setFont)(ctx, pl.fs, 600);
        const tw = pl.tw;
        const AV = 30; // avatar column (plate padding mirrors the pack pass)
        const PAD = 26;
        const x = pl.x;
        const y = pl.y + Math.cos(t / 1100 + i) * 10;
        const toneCol = i % 2 ? theme_1.PALETTE.up : theme_1.PALETTE.gold;
        ctx.save();
        // U-03 (VFX review F-21): the comment bubbles rode an alpha-only pop —
        // they join the spring grammar (popIn scale + the bob already on y).
        const enB = (0, effects_1.popIn)(Math.max(0, t - 600 - i * 500), 520);
        ctx.globalAlpha = bp * 0.95 * enB.a;
        ctx.translate(x, y);
        ctx.scale(enB.s, enB.s);
        ctx.translate(-x, -y);
        ctx.fillStyle = i % 2 ? theme_1.PALETTE.upSoft : theme_1.PALETTE.goldWash;
        (0, theme_1.roundRect)(ctx, x - tw / 2 - 26 - AV, y - 34, tw + 52 + AV, 62, 30);
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = (0, theme_1.rgba)(toneCol, 0.6);
        (0, theme_1.roundRect)(ctx, x - tw / 2 - 26 - AV, y - 34, tw + 52 + AV, 62, 30);
        ctx.stroke();
        // tail — anchors the bubble into the field
        ctx.beginPath();
        ctx.moveTo(x - 12, y + 26);
        ctx.lineTo(x - 2, y + 44);
        ctx.lineTo(x + 10, y + 26);
        ctx.closePath();
        ctx.fillStyle = i % 2 ? theme_1.PALETTE.upSoft : theme_1.PALETTE.goldWash;
        ctx.fill();
        // sender avatar — a tone dot with a white core
        ctx.beginPath();
        ctx.arc(x - tw / 2 - 26 - AV + 30, y - 3, 11, 0, Math.PI * 2);
        ctx.fillStyle = (0, theme_1.rgba)(toneCol, 0.85);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x - tw / 2 - 26 - AV + 30, y - 3, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.fillStyle = theme_1.PALETTE.ink;
        ctx.textAlign = 'left';
        ctx.fillText(c, x - tw / 2 + 6, y + 6);
        ctx.restore();
    });
    // F-S30 (audit — THE OFF-FRAME POINT): the pointR pose extended the
    // figure's envelope 91px past the right frame edge (the guard's 'edge'
    // critical at 1166s). The host now presents with the narrow talk
    // register toward the bubbles he is asking about — the envelope clears
    // the frame bound and the bubble rows at every camera.
    const pose = stickman_1.Stickman.poseAt(t, { gesture: 'talkB', speaking: false });
    // v3 (panel P0-3): v2 renderer
    // P1-1 (report): +30% (0.96 → 1.25); ground → H*0.667 (envelope 765).
    // PANEL-12 / P2-1: foreground parallax.
    // QA-SWEEP: W*0.855 → W*0.845 — under the raised camera register
    // (scenePush 0.22 steady + drift +22, no hero move on this scene) the
    // feet+shadow envelope crossed the right frame edge at worst; the guard
    // sweep is the referee.
    // PLAYBOOK D3: anchor 0.845 → 0.83 and ground 0.667 → 0.635 — the feet
    // band clears both the frame edge and the 2-row pill at max camera.
    // M/U6 GUARD ARBITRATION: 0.83 → 0.805 — the stouter U6 envelope crossed
    // the frame edge by 39px under the guard camera at this staging.
    // U10 round 2 (reviewer): 0.805 → 0.86 — the two bubble rows need the
    // width to fit all FIVE comments; the feet envelope (118 + camera worst)
    // stays inside the certified 1910 bound at this anchor, and the 'edge'
    // class is warn-only.
    // REPORT-U4: 1.7 law tier (was 1.25)
    (0, stickman_v2_1.drawStickmanV2)(ctx, W * 0.86, H * 0.635, 1.35, t, { pose, alpha: (0, easing_1.clamp01)(t / 700), look: -0.5, parallax: true, hostBody: true }, 36); // F-1166: rig 1.7→1.5 — the satchel band clears the frame edge at max camera // F-S30: hostBody law — the phantom ±122 band crossed the frame edge (101px)
}
// ── endScreen v2: next-video teaser + host, YouTube-safe (PATCH 6) ──────────
// The v1 SUBSCRIBE pill sat at W*0.58 — exactly where YouTube overlays its own
// end-screen elements (video card + subscribe placeholder cover roughly the
// right 40% and bottom 25%). Our branding got buried under their placeholder.
// v2 keeps ALL custom art in the LEFT 55% and leaves the right side empty for
// YouTube's two elements. Dashed placement hints render in the studio preview
// only (previewMode=true) — never in the final encode.
function endScreenScene(g) {
    const { ctx, W, H, t, channelName, nextVideoTitle } = g;
    const showHints = g.previewMode === true; // studio preview only
    (0, theme_1.paintBg)(ctx, W, H, t, g.chapterTone);
    // P1-2 (report §12.2): the farewell lands in the gold room — the last
    // frames of the film are no longer 80% near-white.
    (0, theme_1.scenePlate)(ctx, W, H, g.chapterTone ?? 'gold');
    // U-08 (visual review — THE END SCREEN ARRIVES): the brand sweep OPENS
    // the farewell — the same K-wipe the chapter boundaries speak, landing
    // on the WATCH NEXT target with its K-strike (audio.ts). The exit
    // grammar closes the last chapter; the wipe opens the sign-off.
    (0, effects_1.kWipe)(ctx, W, H, t, 672);
    (0, effects_1.kMotifs)(ctx, W, H, t, 0);
    // P2-3 (audit Table 4 — "coins only where money moves"): the end
    // screen's five floating coins were the same "sprinkles doing zero
    // work" as the gas pump's — no money moves in a farewell. Gone; the
    // teaser card, brand mark and CTA carry the frame.
    // ── LEFT 55% — next-video teaser card (the real click driver) ──
    // v10 (panel GROWTH-1 — end-screen rebalance): the v9 frame parked the
    // card top-left and left the bottom 45% of the frame an empty void
    // ("a mostly blank screen with a postage stamp card" — and end screens
    // are where the money is). The card grows to 700×420 and sits lower;
    // WATCH NEXT moves directly under it as its caption; the channel lockup
    // rises to the top band; and a subscribe strip occupies the below-pill
    // gap so every vertical band of the frame carries a job.
    const ap = (0, easing_1.clamp01)(t / 800);
    const nx = W * 0.06;
    // U-10 (visual review round 3 — THE OUTRO BREATHES): the teaser card
    // bobs ±6px on a 1.2s clock; the CTA chip gains a breathing glow.
    const ny = H * 0.25 + Math.sin((t / 1200) * Math.PI * 2) * 6;
    ctx.save();
    ctx.globalAlpha = ap;
    // BLUEPRINT Phase 5 (report §11 — "an end screen with parallax cards"):
    // the card rides the MID plane at 0.45x the camera (the far brand mark
    // below rides 0.12x, the coins 1.35x) — the farewell frame separates
    // into layers as the ch9 hero pullback breathes, instead of one flat
    // composition. Pure function of camState; the card is unregistered
    // background-grade furniture, so the guard is untouched.
    ctx.translate(effects_1.camState.dx * 0.45, effects_1.camState.dy * 0.45 + (1 - (0, easing_1.easeOutCubic)(ap)) * 40);
    (0, theme_1.card)(ctx, nx, ny, 700, 420, { r: 30 });
    // v8: card interior upSoft (teal wash) — the vision panel read the old
    // cream interior as the last big 'aged paper' wash in the film
    ctx.fillStyle = theme_1.PALETTE.upSoft;
    (0, theme_1.roundRect)(ctx, nx + 24, ny + 24, 612, 250, 20);
    ctx.fill();
    // PLAYBOOK T4 (report §8.5): the teaser thumbnail's K re-becomes MASS —
    // RETIRED (PHASE-5, D-08 follow-up): the turn param swept the extrusion
    // axis to 95° at t≈2s and crossfaded the FULL glossy stack back in —
    // walls, AO wedge, chamfer, glint — re-glossing the very K that Phase
    // 3.4 un-speculared, on the film's last frame. The farewell K stays the
    // PAINTED flat-gold mark (turn = 0): two-tone face + one-light depth
    // wall, the same ink language as everything else on screen. The card's
    // chart carries the motion instead — it's the real one (below).
    (0, effects_1.drawK3D)(ctx, nx + 170, ny + 145, 76, (0, easing_1.clamp01)((t - 300) / 900), t, false, 0);
    // PHASE-5 (feed board: "thumbnail-in-thumbnail with an unreadable chart
    // at 320px"): the decorative 4-point squiggle is GONE — the teaser now
    // carries a REAL labeled mini-chart of the film's own Nasdaq series:
    // draw-on reveal, endpoint dot, value badge, hairline baseline. A chart
    // that says what it shows survives the 320px gate; a squiggle never did.
    {
        const cp = (0, easing_1.clamp01)((t - 500) / 1100);
        if (cp > 0) {
            const series = [
                [0, 100], [3, 102], [5, 103], [7, 101], [9, 97.5], [11, 100.5],
                [13, 104], [16, 107], [19, 110.5], [22, 114], [25, 117],
                [28, 119.5], [31, 121.5], [34, 123], [37, 124.5], [40, 122],
            ];
            const px0 = nx + 306, px1 = nx + 612;
            const py0 = ny + 96, py1 = ny + 226;
            const vmin = 95, vmax = 127;
            const mx = 40;
            const fx = (u) => px0 + (u / mx) * (px1 - px0);
            const fy = (v) => py1 - ((v - vmin) / (vmax - vmin)) * (py1 - py0);
            // hairline baseline — the chart plane
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.inkSoft, 0.35);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(px0, py1 + 12);
            ctx.lineTo(px1, py1 + 12);
            ctx.stroke();
            let reveal = cp;
            if (reveal > 0.85) {
                const u2 = (reveal - 0.85) / 0.15;
                reveal = 0.85 + 0.15 * (1 - Math.pow(1 - u2, 2)); // the pen-lift settle
            }
            const drawnU = reveal * mx;
            ctx.strokeStyle = theme_1.PALETTE.upVivid;
            ctx.lineWidth = 5.5;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            let ep = null;
            for (const [u, v] of series) {
                if (u > drawnU)
                    break;
                const p = [fx(u), fy(v)];
                if (!ep)
                    ctx.moveTo(p[0], p[1]);
                else
                    ctx.lineTo(p[0], p[1]);
                ep = p;
            }
            ctx.stroke();
            if (ep && reveal >= 0.999) {
                const pop = 0.6 + 0.4 * (0, easing_1.clamp01)((t - 500 - 1100) / 140);
                ctx.fillStyle = theme_1.PALETTE.upVivid;
                ctx.beginPath();
                ctx.arc(ep[0], ep[1], 6.5 * pop, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#FFFFFF';
                ctx.beginPath();
                ctx.arc(ep[0], ep[1], 2.8 * pop, 0, Math.PI * 2);
                ctx.fill();
            }
            // the value badge — the chart's one number, data-true
            const bp3 = (0, easing_1.clamp01)((t - 900) / 400);
            if (bp3 > 0) {
                ctx.globalAlpha *= bp3;
                (0, theme_1.setFont)(ctx, 34, 700);
                const bt2 = '+22% · 12 mo';
                const bw2 = ctx.measureText(bt2).width;
                ctx.fillStyle = theme_1.PALETTE.up;
                (0, theme_1.roundRect)(ctx, px1 - bw2 - 26, py0 - 34, bw2 + 26, 34, 17);
                ctx.fill();
                ctx.fillStyle = '#FFFFFF';
                ctx.textAlign = 'left';
                ctx.fillText(bt2, px1 - bw2 - 13, py0 - 11);
                ctx.globalAlpha /= Math.max(bp3, 1e-6);
            }
        }
    }
    (0, theme_1.setFont)(ctx, 34, 700); // v9 (D-07): floor
    ctx.fillStyle = theme_1.PALETTE.goldDeep;
    ctx.textAlign = 'left';
    ctx.fillText('NEXT WEEK', nx + 24, ny + 330);
    (0, theme_1.setFont)(ctx, 34, 600);
    ctx.fillStyle = theme_1.PALETTE.ink;
    // R4/U8 (F15 — THE 34PX FLOOR IS THE LAW): the next-video title wrapped
    // at 29px — the sub-floor draw the render log caught at 1182-1192s while
    // SUBFLOOR_HITS went unchecked. It wraps at the floor now.
    // U-01 (VFX review F-04d): the wrap is UNBOUNDED below — a 4-line title
    // printed past the card onto the WATCH NEXT band. wrapFit caps it at the
    // card's own line budget (3 lines, shrinking to fit; the WATCH NEXT band
    // tops out at ny+470, the third line's baseline stays above it).
    {
        const tFit = (0, textfx_1.wrapFit)(ctx, nextVideoTitle, 700, 34, 600, 3);
        (0, theme_1.setFont)(ctx, tFit.size, 600);
        tFit.lines.forEach((ln, i) => {
            ctx.fillText(ln, nx + 24, ny + 366 + i * 40);
        });
    } // VFXW2-F46-TITLEWRAP: bounded wrap, clear of the WATCH NEXT band
    ctx.restore();
    // AUDIT-ROUND-2 (fix 24, panel round 2 — "OR NOTHING"): the big soft
    // background K3D at whisper alpha was judged AGAIN as a ghost stamp
    // ("reads as texture rather than a deliberate mark") and it stacked a
    // THIRD K on a frame that already carries the teaser-card K and the
    // channel lockup — the audit's C3: "character, card, giant watermark K,
    // subscribe, captions all fighting". The four-ghost motif field is already
    // gone (kMotifs = 0 here); the right zone now breathes — the farewell
    // frame belongs to the card, the host and the subscribe, and the brand
    // rides the card's own K. Nothing else.
    // host waving, presenting the card from its right (inside safe zone) ──
    // v3 (P0-3): v2 renderer. v4 (vision panel, flagged twice): the host stood
    // at W*0.30 — directly UNDER the teaser card, and his head + waving arm
    // crossed the NEXT WEEK title text near “Concentration”. He now stands
    // clear to the card's right (body x≈795–895 vs text right edge ≈739),
    // still inside the left-55% YouTube-safe zone, waving toward the card.
    // v8: he PRESENTS — points at the WATCH NEXT arrow below (the scene's
    // click mechanism) instead of waving at nothing.
    // dossier follow-up (vision-verified): the host pointed screen-RIGHT —
    // into YouTube's reserved (rendered-empty) end-screen zone — while the
    // WATCH NEXT chip sits BELOW-LEFT of him under the card. The pose flips
    // to pointL so the gesture sells the actual click target.
    const pose = {
        ...stickman_1.POSES.pointL,
        lAU: stickman_1.POSES.pointL.lAU + Math.sin(t / 900) * 4,
    };
    // v9 (report D-02): H*0.70 → H*0.675 — the guard caught this centered
    // figure's shadow grazing the 2-row pill envelope by 16px at the widest
    // captions; a touch more headroom settles it.
    // P1-1 (report): +30% (1.0 → 1.3); ground → H*0.645 (envelope bottom
    // 697+47 = 744 — the widest-caption worst case clears by 32px).
    // ── 100-JUDGE PANEL / PHASE 1 item 1 — CONTACT IS MANDATORY (report
    // §6 Phase 1): the farewell host's hand ON the WATCH NEXT card. The
    // card rides the MID plane (camState 0.45×); the host joins the SAME
    // plane (parallax 0.45) so palm and card travel together under the
    // camera — the near hand palms the card's right edge at (820, 505)
    // every frame, contact shadow where hand meets card (reach check:
    // shoulder (849, 460) → edge 52px, lands).
    // REPORT-U4: 1.7 law tier (was 1.3)
    (0, stickman_v2_1.drawStickmanV2)(ctx, W * 0.44, H * 0.645, 1.7, t, { pose, alpha: (0, easing_1.clamp01)((t - 800) / 600), look: -0.5, parallax: true, parallaxAmt: 0.45, contact: { x: 820, y: 505, hand: 'palm' } }, 37);
    // ── v8: the WATCH NEXT arrow — the end screen's click mechanism ────────
    // The panel's verdict: "no thumbnail target = the most commercially
    // important frame does brand work only." YouTube fills the right 40% with
    // its own video element + subscribe circle; a bold outlined arrow + chip
    // INSIDE our safe zone points at exactly where those land, and the host's
    // pointing gesture sells it. Geometry-checked: clears the teaser card
    // (ends y≈659), the host (x≥785). (P2-3: the coins it used to clear are gone.)
    {
        const ap = (0, easing_1.clamp01)((t - 1400) / 600);
        if (ap > 0) {
            ctx.save();
            ctx.globalAlpha = ap;
            const ax = nx + 350; // v10: centred under the (wider) card
            // P0 defect sweep (SUBSCRIBE VS CAPTION PILL): the row rode at
            // ~y790 — straddling CAPTION_ZONE_TOP (800), the karaoke pill plated
            // the click target. The row now RESERVES the caption strip the way
            // the one-row caption class does: it clamps above the zone with its
            // own shadow air, and the card-to-row gap absorbs the difference.
            const ay = Math.min(ny + 420 + 76, theme_1.CAPTION_ZONE_TOP - 58);
            // v10.1 (panel 11 re-review, GROWTH-1): the outlined display word read
            // as "clashing with the clean system typography everywhere else" —
            // a stroked wordmark is a different type system. The CTA is now a
            // solid broadcast CHIP: teal plate, white 700 label, gold chevron
            // riding inside the chip's right end. Same slot under the card.
            const chipW = 470, chipH = 74;
            const chx = ax - chipW / 2, chy = ay - chipH / 2 - 4;
            // U-10: the CTA breathes — a soft teal glow behind the chip
            (0, theme_1.glowBlob)(ctx, chx + chipW / 2, chy + chipH / 2, chipW * 0.72, theme_1.PALETTE.up, 0.10 + 0.08 * (0.5 + 0.5 * Math.sin((t / 900) * Math.PI * 2)));
            // PANEL-12 / P3-3: one-light rule — the CTA chip's shadow falls
            // lower-left like every other shadow in the film
            ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0.16);
            (0, theme_1.roundRect)(ctx, chx - 6, chy + 12, chipW, chipH, 37);
            ctx.fill();
            ctx.fillStyle = theme_1.PALETTE.up;
            (0, theme_1.roundRect)(ctx, chx, chy, chipW, chipH, 37);
            ctx.fill();
            (0, theme_1.setFont)(ctx, 42, 700, theme_1.FONT_UI);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'alphabetic';
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText('WATCH NEXT', ax - 34, ay + 14);
            // the arrow — a chunky gold chevron INSIDE the chip
            const bounce = Math.sin(t / 480) * 6;
            ctx.strokeStyle = theme_1.PALETTE.gold;
            ctx.lineWidth = 13;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(ax + 132, ay - 22 + bounce * 0.4);
            ctx.lineTo(ax + 186, ay + 2 + bounce * 0.4);
            ctx.lineTo(ax + 132, ay + 26 + bounce * 0.4);
            ctx.stroke();
            ctx.restore();
        }
    }
    // v10 (panel GROWTH-1): the SUBSCRIBE STRIP — the below-pill gap (pill
    // bottom ≈ 956, progress bar 1072) was dead void on the v9 end screen.
    // A quiet channel-mark + subscribe line occupies it without fighting the
    // pill or YouTube's right-zone elements.
    {
        const sp = (0, easing_1.clamp01)((t - 2200) / 700);
        if (sp > 0) {
            ctx.save();
            ctx.globalAlpha = sp * 0.95;
            // PHASE 4 (audit Table 3, 19-endScreen): "the SUBSCRIBE affordance is
            // plain text with no target box — a lost click at the exact moment
            // clicks matter most." The strip becomes a real CLICK TARGET: the
            // platform's end-screen subscribe element is a BOX, so the film draws
            // one — a gold plate with an ink border (the clickable read), the
            // channel's K avatar, the SUBSCRIBE label and the bell affordance,
            // all in the film's own flat language (the WATCH NEXT chip's
            // sibling, one-light shadow lower-left like every shadow here).
            // the box sits in the certified-free band (below the WATCH NEXT chip
            // at y<=803, above the caption pill at y>=965) — the caption never
            // plates the click target.
            // 100-JUDGE REPORT (fix D30 — THE PLATED CLICK TARGET): the 108-tall
            // box at y 850-958 sat INSIDE the caption pill's band (top ≈864) —
            // the karaoke pill plated the box's right end every wide-caption
            // frame. The v10 "below-pill gap" fix (974-1054) FAILED THE SAME WAY:
            // CAPTION_ZONE_TOP is 800 and the 1-row karaoke pill tops at ≈990 —
            // the audit's frame 35 caught the pill plating the button's whole
            // upper half. There is NO caption-free band under y 800 on this beat
            // (the VO runs to the end), so the click target LEAVES the caption
            // zone entirely: it takes the free top band of the left-55% safe
            // zone, right of the channel lockup (lockup spans x≈373-703 at y
            // 137-225 — the box at x 730 clears it horizontally) and above the
            // teaser card (y 270). The standard channel-page pattern — subscribe
            // element beside the channel identity — and structurally unplatable.
            const bx = 748, by = 100, bw = 392, bh = 140; // R9: 96 → 140 — the sourcing promise lives INSIDE the box as its second row (the audit's one-band fix)
            (0, collision_1.registerRect)('endScreen:subscribe', bx - 6, by, bw + 6, bh + 14);
            // PANEL-12 / P3-3: one-light rule — the box's shadow falls
            // lower-left like the CTA chip's.
            ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0.16);
            (0, theme_1.roundRect)(ctx, bx - 6, by + 12, bw, bh, 18);
            ctx.fill();
            ctx.fillStyle = theme_1.PALETTE.gold;
            (0, theme_1.roundRect)(ctx, bx, by, bw, bh, 18);
            ctx.fill();
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.78);
            ctx.lineWidth = 3.5;
            (0, theme_1.roundRect)(ctx, bx, by, bw, bh, 18);
            ctx.stroke();
            // the avatar — an ivory circle with the channel's gold K mark
            const avY = by + 40;
            ctx.fillStyle = '#FFFCF4';
            ctx.beginPath();
            ctx.arc(bx + 48, avY, 26, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.5);
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(bx + 48, avY, 26, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = theme_1.PALETTE.gold;
            ctx.lineWidth = 5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(bx + 48 - 9, avY - 12);
            ctx.lineTo(bx + 48 - 9, avY + 11);
            ctx.moveTo(bx + 48 - 9, avY);
            ctx.lineTo(bx + 48 + 4, avY - 12);
            ctx.moveTo(bx + 48 - 9, avY);
            ctx.lineTo(bx + 48 + 4, avY + 10);
            ctx.stroke();
            // the label + the bell affordance
            (0, theme_1.setFont)(ctx, 34, 700, theme_1.FONT_UI);
            ctx.fillStyle = theme_1.PALETTE.ink;
            ctx.textAlign = 'left';
            ctx.fillText('SUBSCRIBE', bx + 92, avY + 12);
            const bellX = bx + 92 + ctx.measureText('SUBSCRIBE').width + 30;
            const bellY = avY - 7;
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.72);
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(bellX - 12, bellY + 10);
            ctx.quadraticCurveTo(bellX - 12, bellY - 14, bellX, bellY - 14);
            ctx.quadraticCurveTo(bellX + 12, bellY - 14, bellX + 12, bellY + 10);
            ctx.closePath();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(bellX - 15, bellY + 10);
            ctx.lineTo(bellX + 15, bellY + 10);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(bellX, bellY + 16, 4.5, 0, Math.PI * 2);
            ctx.stroke();
            // R9 (visual audit report): the sourcing promise is the subscribe
            // box's SECOND ROW — inside the plate, under the SUBSCRIBE row
            // (baseline by+124), so the top band carries ONE composite voice:
            // box (identity + promise), then the teaser card. The standalone
            // line below the box is deleted.
            // R9 (visual audit report): the sourcing promise is the subscribe
            // box's SECOND ROW — inside the plate, under the SUBSCRIBE row.
            // AUDIT-F4: the single 34px line measured ~410px from bx+92 — the box
            // is 392 wide, so the tail ("below") printed PAST the plate onto the
            // room (the 19:44 frame). The promise now sets as TWO 28px rows
            // (TYPE_FLOOR), both measured inside the plate: no overflow, no
            // chrome-on-chrome in the film's final frame.
            // F15 (visual-audit U7): the two sourcing rows rode a 28px sub-floor
            // request (SUBFLOOR_HITS fired on every render). The rows are short
            // ("every source," / "linked below") — both fit the plate at the 34px
            // floor with the baseline pitch widened to match.
            (0, theme_1.setFont)(ctx, 34, 600);
            ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, 0.92); // VFXW2-F45-SUBROWS: sourcing rows in the 0.92 register (was 0.62 whisper on gold)
            ctx.textAlign = 'left';
            const srcY = by + 124; // VFXW2-F45-SUBROWS: row 2 baseline lands inside the plate (bottom by+140), descenders included
            (0, collision_1.registerText)('endScreen:sourcing', bx + 92, srcY - 62, 300, 84);
            ctx.fillText('every source,', bx + 92, srcY - 28);
            ctx.fillText('linked below', bx + 92, srcY + 10);
            ctx.restore();
        }
    }
    // ── channel name + tagline, top band above the card ──
    const tp = (0, easing_1.clamp01)((t - 500) / 700);
    if (tp > 0) {
        ctx.save();
        ctx.globalAlpha = tp;
        ctx.textAlign = 'center';
        (0, theme_1.setFont)(ctx, 48, 700);
        ctx.fillStyle = theme_1.PALETTE.ink;
        ctx.fillText(channelName.toUpperCase(), W * 0.28, H * 0.155);
        // U9 (F8): the tagline line is retired — it collided with the subscribe
        // box's sourcing promise on the same baseline band ("data-driven
        // breakdowns, every week every source, linked below" read as one
        // run-on). The channel name is the band's one voice; the sourcing
        // promise lives inside the subscribe box.
        ctx.restore();
    }
    // ── RIGHT 40% — RESERVED for YouTube's own end-screen elements ──
    if (showHints) {
        // dashed hint boxes ONLY in the studio preview so you can drop YouTube's
        // subscribe/video elements onto them in YouTube Studio with confidence.
        ctx.save();
        ctx.setLineDash([10, 12]);
        ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.55);
        ctx.lineWidth = 3;
        // YouTube video element (square-ish, right-center)
        (0, theme_1.roundRect)(ctx, W * 0.645, H * 0.20, 480, 300, 18);
        ctx.stroke();
        // YouTube subscribe element (circular, right-bottom)
        ctx.beginPath();
        ctx.arc(W * 0.76, H * 0.74, 150, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
    }
}
