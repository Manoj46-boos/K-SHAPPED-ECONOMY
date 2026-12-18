"use strict";
/**
 * Light premium effects: bokeh particle field, floating motes, light rays,
 * film grain tile, soft vignette (bright edges), sparkle bursts, K motif glow.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.BG_PARALLAX = exports.guardCamState = exports.camState = void 0;
exports.depthShift = depthShift;
exports.drawGrain = drawGrain;
exports.bokehField = bokehField;
exports.fgBokeh = fgBokeh;
exports.lightRays = lightRays;
exports.dofPass = dofPass;
exports.lightVignette = lightVignette;
exports.sparkles = sparkles;
exports.kMotifs = kMotifs;
exports.chapterAccent = chapterAccent;
exports.subjectHalo = subjectHalo;
exports.drawK = drawK;
exports.drawK3D = drawK3D;
exports.slideUp = slideUp;
exports.popIn = popIn;
exports.softBloom = softBloom;
exports.scalePunch = scalePunch;
exports.kWipe = kWipe;
exports.floatCoins = floatCoins;
exports.microShake = microShake;
exports.impactRing = impactRing;
exports.hazeBands = hazeBands;
const easing_1 = require("./easing");
const theme_1 = require("./theme");
const perception_1 = require("./perception");
// R3 (F63): atmosphere that paints after the scene (bokeh discs, sparkles,
// coins) registers with the collision guard as SOFT decor — recorded in the
// registry/perf stats, never a violation. registerRect no-ops when the
// guard is disabled, so production renders pay nothing.
const collision_1 = require("./collision");
// ── v3 (panel P1-2): parallax camera state ─────────────────────────────────────
// cameraV2 scaled the whole frame uniformly — bokeh, cards and host all
// moved at the same rate, so a push-in read as the picture "breathing". The
// background planes now counter-drift so they move at ~BG_PARALLAX of the
// camera — instant depth, deterministically. Written by director.cameraV2
// once per frame BEFORE the scene drawer runs; a pure function of (gt,
// groupDur) so scrub-determinism is preserved exactly.
exports.camState = {
    dx: 0, dy: 0, scale: 1,
    /** PHASE 3 (audit §8 — THE CHARACTER EXIT): the fourth exit grammar.
     *  director.cameraV2 publishes the exit progress (0..1) when the group's
     *  rotation lands on exitStyle 3; scenes-host walks the host OFF the
     *  stage on it (the host walks the scene, taking the last word with
     *  him) while the camera HOLDS — camera-only exits are why scene changes
     *  felt like slide transitions. 0 = no character exit this frame. */
    exitCharP: 0,
};
// BLUEPRINT Phase 5: the GUARD camera — the steady-state transform the
// collision guard asserts against (pre-reaction: the 1.2s emotional beats
// are punch-class transients, exempt exactly like scalePunch). Published
// by director.cameraV2 alongside camState.
exports.guardCamState = { dx: 0, dy: 0, scale: 1 };
/** Background planes move at this fraction of camera motion (0 = frozen bg). */
exports.BG_PARALLAX = 0.45;
/**
 * 100-JUDGE PANEL / Phase 3 item 5 — PLANE SEPARATION BEYOND HOSTS (report
 * §6 Phase 3, p.17: "Extend the parallax differential to the K, hero racks,
 * and chart columns (they already ride camState; add per-object depth
 * factors in the scene drawers). Most frames gain a second depth cue.").
 *
 * depthShift(): the per-object parallax offset for a given depth factor —
 * camera motion COMPLEMENT (an object at depth d travels at d× the camera;
 * the background counter-drifts at BG_PARALLAX, mid objects sit between).
 * Pure function of camState; call sites translate by the returned delta
 * BEFORE drawing, and the guard registers the shifted rect (the guard
 * camera publish happens after the drawers — depth factors ride inside
 * the frame's own guard pass).
 */
function depthShift(depth) {
    // PLAYBOOK T3 (report §8.5 — PARALLAX ON THE DATA PLANES): the
    // differential was invisible whenever the camera move itself was small,
    // because both terms scaled with the same quiet motion. The depth factor
    // now AMPLIFIES with the camera's own gesture: when camState reports a
    // big move (hero beats, reaction windows — |scale-1| large or |dx| big),
    // planes separate exactly then (0.4 × the hero amplitude, the report's
    // number); when the camera is quiet, planes hold (no idle shimmer).
    // Pure function of camState — scrub-determinism preserved exactly.
    const heroAmt = Math.min(1, Math.abs(exports.camState.scale - 1) / 0.12 + Math.abs(exports.camState.dx) / 90);
    const boost = 1 + 0.4 * heroAmt;
    const f = (depth - exports.BG_PARALLAX) * boost; // motion RELATIVE to the background plane
    return {
        dx: exports.camState.dx * f,
        dy: exports.camState.dy * f,
        scale: 1 + (exports.camState.scale - 1) * depth,
    };
}
// ── Grain (pre-rendered tiles, drawn once per frame at low alpha) ─────────────
// AUDIT-2 / 0.5 (report §10.1, M7): THREE-TILE FLICKER. One static tile
// stamped every frame read (the panel's word) as a paper texture overlay —
// "double-treating" the already-light composite. Real film grain is a
// different random field every frame: three pre-generated tiles cycled on
// a quantized clock restore the flicker for zero marginal render cost.
// Determinism survives because the tile choice is a pure function of t.
const GRAIN_TILES = [];
const GRAIN_TILE_N = 3;
function getGrainTiles(size = 192) {
    if (GRAIN_TILES.length)
        return GRAIN_TILES;
    for (let k = 0; k < GRAIN_TILE_N; k++) {
        const c = typeof document !== 'undefined'
            ? document.createElement('canvas')
            : new OffscreenCanvas(size, size);
        c.width = size;
        c.height = size;
        const g = c.getContext('2d');
        const img = g.createImageData(size, size);
        // BLUEPRINT Phase 4 (report §11): the grain's register rises to
        // GENUINELY VISIBLE on ivory plates — the tiles widen ±64 -> ±80 so
        // the three-tile flicker survives the platform transcode on a phone
        // (the audit measured the old stack at ~1-3 luminance levels:
        // "texture tax, no flicker seen"). The mechanism stays: three tiles,
        // overlay composite, quantized flicker clock.
        for (let i = 0; i < img.data.length; i += 4) {
            const v = 128 + ((0, easing_1.hash01)(i / 4 + k * 9241) - 0.5) * 160;
            img.data[i] = v;
            img.data[i + 1] = v;
            img.data[i + 2] = v;
            img.data[i + 3] = 96;
        }
        g.putImageData(img, 0, 0);
        GRAIN_TILES.push(c);
    }
    return GRAIN_TILES;
}
function drawGrain(ctx, W, H, alpha = 0.4, t = 0) {
    const tiles = getGrainTiles();
    // tile cycles on a ~16.7ms quantized clock — a NEW random field every
    // frame at both 30 and 60 fps (frameIndex modulo three, by time): the
    // flicker the film needed.
    // U-03 (VFX review F-08): default alpha 0.5 -> 0.4 — the uniform overlay
    // pass cost small-type legibility at feed scale for almost no perceived
    // texture (the 320px twins showed the grain before the type).
    const tile = tiles[Math.floor(t / 16.67) % GRAIN_TILE_N] ?? tiles[0];
    ctx.save();
    ctx.globalAlpha = alpha;
    // AUDIT-2 / 0.5: composite switches soft-light → OVERLAY. Soft-light on
    // the film's near-white plates is arithmetically a no-op (sub-1/255 —
    // the same trap the report flagged in lightRays); overlay of a
    // 128±64-centred tile at these alphas lands the grain at
    // perceptible-but-barely AND makes the three-tile flicker measurable.
    ctx.globalCompositeOperation = 'overlay';
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
}
// ── R3 (F63): SOFT DECOR REGISTRATION SCRATCH ────────────────────────────────
// Module-level scratch for the bokeh registrations — reused every frame,
// zero per-frame allocation. Cleared per frame by the guard's resetGuard.
const BOKEH_REG = [];
const BOKEH_ORDER = [];
/** Records the `cap` largest of the first `n` stashed discs as SOFT decor
 *  rects (registry/perf stats only — never a violation). */
function registerBokehDiscs(n, cap, tag) {
    BOKEH_ORDER.length = n;
    for (let i = 0; i < n; i++)
        BOKEH_ORDER[i] = i;
    BOKEH_ORDER.sort((a, b) => BOKEH_REG[b].r - BOKEH_REG[a].r);
    const c = Math.min(cap, n);
    for (let k = 0; k < c; k++) {
        const d = BOKEH_REG[BOKEH_ORDER[k]];
        if (!d)
            continue;
        (0, collision_1.registerRect)(`${tag}:${BOKEH_ORDER[k]}`, d.x - d.r, d.y - d.r, d.r * 2, d.r * 2, 'content', { soft: true });
    }
}
// ── Bokeh / mote particle field (parallax layers, deterministic) ─────────────
// R3 (F65): WHAT SHIPS — ONE band of N = 10 large, very-low-alpha defocused
// teal discs (r ≈ 54-68 × camState.scale, alpha 0.15), every disc
// CAMERA-SCALED (radius × camState.scale: the world zooms and the lens
// artifacts zoom with it — the flat-read fix) and depth-coupled. Fewer,
// larger, moving WITH the camera reads as a lens; many static rings read
// as a stencil. (R3 F63) the 8 LARGEST discs are recorded with the
// collision guard as soft decor rects — see the registration below.
function bokehField(ctx, W, H, t, opts = {}) {
    const { intensity = 1, seed = 3 } = opts;
    // PHASE 3 (Fix 3): the `gold` param is accepted for call-site
    // compatibility but RETIRED — the gold bokeh lived in the sub-gate far
    // band (deleted below) and the frame's bright mass is its ONE gold hero
    // accent (the value-structure rule), never bokeh confetti.
    // R3 (F65): the count's long audit history (34 → 17 → 9 → 14 → 36 → 24
    // across the BLUEPRINT / 100-JUDGE / U11 passes) is SUPERSEDED — see the
    // header above for what actually ships: ONE band, N = 10, teal-only.
    const N = 10;
    // v3 (panel P1-2): motes counter-shift by the camera motion the background
    // did NOT follow, so the bokeh slides against the scene plane at ~0.45×.
    const camX2 = exports.camState.dx * (1 - exports.BG_PARALLAX);
    const camY2 = exports.camState.dy * (1 - exports.BG_PARALLAX);
    // R3 (F65): the depth-band history (AUDIT-ROUND-2 fix 23's THREE bands,
    // then the near/mid pair, then the far band's deletion) is superseded —
    // ONE band ships; `band`/`depth` stay as constants so the per-disc hash
    // geometry is untouched. PHASE 3 (Fix 3): gold bokeh RETIRED with the far
    // band — the `gold` param stays accepted for call-site compatibility but
    // no longer draws (the one-bright-mass rule: gold belongs to the frame's
    // hero accent).
    for (let i = 0; i < N; i++) {
        const band = 0; // the ONE band (U11)
        const depth = 0.95;
        const speed = 16;
        const bx = ((0, easing_1.hash01)(i * 3.7 + seed) * W + (0, easing_1.drift)(t / 9000 + i * 3, i) * 40 * depth - camX2 * depth + W) % W;
        const by = ((0, easing_1.hash01)(i * 7.1 + seed * 5) * H - (t / 1000) * speed - camY2 * depth + Math.sin(t / 5000 + i) * 20 + H * 4) % H;
        // v8: on a white canvas only the GOLD motes are visible — at 0.45
        // ratio they read as 'aged paper stains' (panel verdict). v8.1 recheck:
        // even capped at 0.28 the large gold motes still read as smudges — the
        // cap drops to 0.18 AND gold motes render at 0.72× radius with a
        // dimmer alpha ceiling: gold is a rare sparkle, never a stain. The
        // field itself is carried by teal-white.
        // PHASE 3 (Fix 3): gold bokeh RETIRED with the far band — the `gold`
        // param stays accepted for call-site compatibility but no longer draws
        // (the one-bright-mass rule: gold belongs to the frame's hero accent).
        const isGold = false;
        // AUDIT-2: every radius multiplies by camState.scale — the field now
        // participates in the camera (the "world zooms and the effects do
        // not" flat-read, fixed at every call site from one factor).
        const r = Math.min((band === 0 ? 54 + (0, easing_1.hash01)(i * 2.3) * 14 : 36 + (0, easing_1.hash01)(i * 2.3) * 10)
            * (isGold ? 0.72 : 1), isGold ? 14 : 1e9) * exports.camState.scale;
        // the soft defocused disc — radial gradient, no hard edges, no
        // fragment interiors (U11: the fragments are deleted; the disc is
        // atmosphere at <=0.09 alpha, present at the feed, never a bubble
        // over the data — it sits in the frame's far air, camera-coupled)
        // B28 FIX (VISUAL MARKET REVIEW - SUB-PERCEPTUAL ATMOSPHERE): 0.085
        // measured as nothing at 1080p and less at the feed - dead render cost.
        // The lens register rises to 0.15: present, still atmosphere, never a
        // screen.
        const discA = 0.15 * intensity;
        // R3 (F59): the lens teal rides its palette token (was a bare #7FB8AC).
        const g2 = ctx.createRadialGradient(bx, by, r * 0.15, bx, by, r);
        g2.addColorStop(0, (0, theme_1.rgba)(theme_1.PALETTE.bokehTeal, discA));
        g2.addColorStop(0.75, (0, theme_1.rgba)(theme_1.PALETTE.bokehTeal, discA * 0.6));
        g2.addColorStop(1, (0, theme_1.rgba)(theme_1.PALETTE.bokehTeal, 0));
        ctx.save();
        ctx.translate(bx, by);
        ctx.globalAlpha = 1;
        ctx.fillStyle = g2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        // R3 (F63): stash the disc for the soft registration below — module
        // scratch, zero per-frame allocation.
        const slot = BOKEH_REG[i] ?? (BOKEH_REG[i] = { x: 0, y: 0, r: 0 });
        slot.x = bx;
        slot.y = by;
        slot.r = r;
    }
    // R3 (F63): record the 8 LARGEST discs as SOFT decor rects — the field
    // paints after the scene with no registration otherwise. Recorded in the
    // registry/perf stats only; never contributes a violation. resetGuard
    // clears these with the rest of the registry each frame.
    registerBokehDiscs(N, 8, 'bokeh');
}
// ── AUDIT-3 / §3.5 (report Phase 3.5 — DEPTH PAYOFF): FOREGROUND BOKEH ───────
/**
 * R3 (F65): WHAT SHIPS — count = 18 LARGE defocused discs drifting IN FRONT
 * of the scene (the "two or three" first draft was superseded by the
 * 100-JUDGE Part 11.2 + 12.2 multi-layer DOF pass: 8-12 foreground
 * elements read as a plane, so 18 ship at varied depths 0.75-1.25, speeds
 * and sizes). The Kurzgesagt depth-stack move the report describes: "a
 * foreground leaf passes over the subject". The background bokehField is a
 * ring field behind the content; this is its foreground partner — filled
 * (defocused = no hard edges), very low alpha (0.075–0.13 — atmosphere,
 * never a screen), riding 1.35× the camera motion so the foreground plane
 * separates on every push and truck. Called by the director AFTER the
 * scene drawer and BEFORE the captions, so it passes over the world but
 * never over the reading surfaces. Pure function of (t, camState) —
 * scrub-determinism preserved. (R3 F63) the 8 largest discs register as
 * soft decor rects with the collision guard.
 */
function fgBokeh(ctx, W, H, t, opts = {}) {
    // 100-JUDGE AUDIT (Part 11.2 + 12.2 — MULTI-LAYER DEPTH-OF-FIELD).
    // Three foreground discs over a 20-minute video is too few. Premium
    // composition uses 8-12 foreground elements at varied depths, speeds
    // and sizes. PREMIUM UPGRADE FIX 6 (100-judge critique §5.2): 10 → 18
    // foreground discs so the lens-artifact field reads as a foreground plane.
    // Each disc gets a varied depth (0.75-1.25), varied speed coupling, and a
    // soft radial gradient fill (defocus, not hard stencil). The blur filter
    // is applied via offscreen canvas in the director's depth stack (see
    // drawFrame); here we just draw more varied discs.
    const { seed = 5, count = 18 } = opts;
    // 1.35× camera: foreground objects move MORE than the midground stage —
    // the differential the parallax planes were missing on the near side.
    const camX = exports.camState.dx * 1.35;
    const camY = exports.camState.dy * 1.35;
    for (let i = 0; i < count; i++) {
        const depth = 0.75 + (0, easing_1.hash01)(i * 3.1 + seed) * 0.5;
        const r = (62 + (0, easing_1.hash01)(i * 7.7 + seed * 3) * 48) * depth * exports.camState.scale;
        // slow diagonal drift + camera coupling; wraps at the frame edge
        const bx = ((0, easing_1.hash01)(i * 5.9 + seed) * (W + 240) + Math.sin(t / 6400 + i * 2.1) * 34 - camX * depth + W + 240) % (W + 240) - 120;
        const by = ((0, easing_1.hash01)(i * 11.3 + seed * 2) * (H + 240) + Math.cos(t / 7100 + i * 1.7) * 26 - camY * depth + H + 240) % (H + 240) - 120;
        // U-03 (VFX review F-08): DATA DODGE — a foreground disc (or its ring)
        // must never wash a chart's plot area. Skip any disc whose centre
        // falls inside a registered plot rect (camera-adjusted). Sparse-frame
        // staging (no chart) keeps every disc — pixels unchanged there.
        let overPlot = false;
        try {
            const cam = (0, collision_1.guardCamera)();
            for (const gr of (0, collision_1.guardRects)()) {
                if (!gr.id.startsWith('lineChart:plot'))
                    continue;
                const rx = (gr.x + (cam?.dx ?? 0)) * (cam?.scale ?? 1);
                const ry = (gr.y + (cam?.dy ?? 0)) * (cam?.scale ?? 1);
                const rw = gr.w * (cam?.scale ?? 1);
                const rh = gr.h * (cam?.scale ?? 1);
                if (bx > rx - r * 0.4 && bx < rx + rw + r * 0.4 && by > ry - r * 0.4 && by < ry + rh + r * 0.4) {
                    overPlot = true;
                    break;
                }
            }
        }
        catch {
            overPlot = false;
        }
        if (overPlot)
            continue;
        // BLUEPRINT Phase 4 (report Table 5 — "foreground bokeh: invisible
        // after transcode, no foreground plane felt"): the register rises
        // 0.05-0.09 -> 0.075-0.13 — the near lens plane finally READS on the
        // sparse host/walk frames (the feed panel's two weakest cells), while
        // staying under the captions and off the reading surfaces.
        const a = 0.045 + (0, easing_1.hash01)(i * 13.7 + seed) * 0.035; // VFXU12-BOKEH: foreground discs stay under the content (was 0.075-0.13)
        const isGold = (0, easing_1.hash01)(i * 4.3 + seed * 5) < 0.3;
        const g = ctx.createRadialGradient(bx, by, r * 0.25, bx, by, r);
        if (isGold) {
            g.addColorStop(0, (0, theme_1.rgba)(theme_1.PALETTE.gold, a * 0.9));
            g.addColorStop(1, (0, theme_1.rgba)(theme_1.PALETTE.gold, 0));
        }
        else {
            // R3 (F59): the lens teal rides its palette token.
            g.addColorStop(0, (0, theme_1.rgba)(theme_1.PALETTE.bokehTeal, a));
            g.addColorStop(1, (0, theme_1.rgba)(theme_1.PALETTE.bokehTeal, 0));
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.fill();
        // the defocused edge — one soft ring, no hard stroke (defocus has no
        // hard edges; that is what makes it read as LENS, not drawing)
        // R3 (F59): token.
        ctx.strokeStyle = isGold ? (0, theme_1.rgba)(theme_1.PALETTE.gold, a * 0.55) : (0, theme_1.rgba)(theme_1.PALETTE.bokehTeal, a * 0.55);
        ctx.lineWidth = Math.max(2, r * 0.10);
        ctx.beginPath();
        ctx.arc(bx, by, r * 0.92, 0, Math.PI * 2);
        ctx.stroke();
        // R3 (F63): stash for the soft registration below — module scratch.
        const slot = BOKEH_REG[i] ?? (BOKEH_REG[i] = { x: 0, y: 0, r: 0 });
        slot.x = bx;
        slot.y = by;
        slot.r = r;
    }
    // R3 (F63): the 8 largest foreground discs recorded as SOFT decor rects —
    // they paint after the scene, so the registry must know where. Never a
    // violation; resetGuard clears per frame.
    registerBokehDiscs(count, 8, 'fgbokeh');
}
// ── Soft light rays from top corner ─────────────────────────────────────────
function lightRays(ctx, W, H, t, opts = {}) {
    const { alpha = 0.5, x = W * 0.86, hostX = -1, hostR = 160 } = opts;
    // 100-JUDGE PANEL / Phase 3 item 4 — LIGHT SHAFTS THAT SUBJECTS CROSS
    // (report §6 Phase 3, p.17: "Move lightRays to scene-relative geometry
    // and darken the plate on one side when the host passes the shaft; one
    // gradient mask, no blur needed. Light becomes an event, not
    // wallpaper.").
    // SCENE-RELATIVE: the beam's anchor x is an argument (call sites pass
    // the ROOM's fixed light position in scene coords, e.g. the host
    // stage's window), and the beam now rides the camera's counter-drift —
    // lightRays paints INSIDE the scene transform in the drawers, so the
    // shaft moves with the room instead of being stamped on the screen.
    // THE CROSS EVENT: when the host's body (hostX ± hostR) overlaps the
    // shaft's ground band, the plate DARKENS on the far side of the
    // shaft — one linear gradient mask across the beam's land, deepest
    // at the beam foot, fading to clear at the frame edge. The host
    // visibly walks through light, and the room answers.
    const crossing = hostX >= 0 && Math.abs(hostX - x) < hostR + W * 0.09;
    if (crossing) {
        // the shadow plate on the far side of the shaft (the side the host
        // moves toward): a gradient from the beam line outward, cool slate
        // at 0.14 alpha at the beam fading to 0 by the edge — one mask, no
        // blur. The side is whichever the host has MORE of behind him.
        // R3 (F65): the old `hostX < x ? x : x` conditional had IDENTICAL
        // branches — collapsed to the constant it always computed; the
        // direction still flips via `dir` below (the real branch).
        const shadowSide = x; // the plate always starts at the beam line
        const dir = hostX < x ? -1 : 1; // extend toward the far edge
        const edge = dir < 0 ? 0 : W;
        const plate = ctx.createLinearGradient(x, 0, edge, 0);
        // U-03 (VFX review F-08): the crossing shadow plate dims a half-band of
        // chart ink when a host crosses a shaft over a data scene — 0.14 ->
        // 0.09 keeps the light event readable without muddying the plot.
        plate.addColorStop(0, (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0.09 * (alpha / 0.5)));
        plate.addColorStop(1, (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0));
        ctx.save();
        ctx.fillStyle = plate;
        ctx.beginPath();
        ctx.rect(Math.min(shadowSide, edge), 0, Math.abs(edge - shadowSide), H);
        ctx.fill();
        ctx.restore();
    }
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    const rot = -0.5 + Math.sin(t / 8000) * 0.04;
    ctx.translate(x, -80);
    ctx.rotate(rot);
    for (let i = 0; i < 5; i++) {
        const wRay = 90 + i * 70;
        // BLUEPRINT Phase 4 (report §11): 0.07-0.10 -> 0.14-0.18 — "no light
        // in the room" becomes a room with light. Still inside the light
        // register (overlay composite, warm ivory, no blown highlights).
        // AUDIT-PHASE-1: light rays alpha 0.14–0.18 -> 0.22–0.30 — the room
        // gains visible light; no longer a lightbox.
        const a = (0.22 + (0, easing_1.hash01)(i) * 0.08) * alpha;
        // R3 (F59): the warm shaft ivory rides its palette token.
        const g = ctx.createLinearGradient(0, 0, 0, H * 1.3);
        g.addColorStop(0, (0, theme_1.rgba)(theme_1.PALETTE.rayIvory, a));
        g.addColorStop(1, (0, theme_1.rgba)(theme_1.PALETTE.rayIvory, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-wRay / 2, 0);
        ctx.lineTo(wRay / 2, 0);
        ctx.lineTo(wRay * 1.6 + 200, H * 1.3);
        ctx.lineTo(-wRay * 1.6 + 60, H * 1.3);
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();
}
// ── 100-JUDGE PANEL / Phase 3 item 3 — DEPTH OF FIELD ON REACTION WINDOWS ────
// Report §6 Phase 3, p.17: "Render the background layer to a 960x540
// offscreen buffer, blur (stackblur-style, ~10px), composite under the
// sharp host during the three reaction windows." Implementation: the
// frame is DOWN-SAMPLED to 960x540 and blurred by the canvas pipeline's
// own smoothing (the stackblur-style approximation — a 3-tap pyramid:
// 1/2 → 1/4 → 1/8, each draw smoothing further, ~10px equivalent at
// full size), then composited back through a RADIAL MASK that leaves a
// clear disc over the host's head zone (the subject stays sharp; the
// world behind him collapses). One cached offscreen (960x540, exactly
// the report's buffer size); strength rides the reaction envelope's
// own clock, so the DOF breathes in with the push and out with it.
// Deterministic: a pure function of the pixels + (t, rP).
let DOF_BUF = null;
function getDofBuf() {
    if (DOF_BUF)
        return DOF_BUF;
    DOF_BUF =
        typeof document !== 'undefined'
            ? document.createElement('canvas')
            : new OffscreenCanvas(960, 540);
    DOF_BUF.width = 960;
    DOF_BUF.height = 540;
    return DOF_BUF;
}
function dofPass(ctx, W, H, strength, subject, 
// R3 (F64): EXEMPT RECTS — screen-space content regions the blur must
// NOT soften (the audit's "reaction DOF blurs the chart numerals" defect:
// the pass treated everything outside the subject disc as background,
// including the frame's reading numbers). The director owner passes the
// frame's registered content rects here. Implementation (the simplest
// correct one): after the pyramid blur fills the buffer, the exempt
// rects are PUNCHED OUT of the blurred buffer (destination-out), so the
// composited blur layer has holes where the main canvas's own SHARP
// pixels remain visible. Stays a pure screen-space pass: the rects are
// caller-owned, the buffer is the cached module offscreen, and nothing
// allocates per frame beyond the existing pattern.
opts = {}) {
    const k = (0, easing_1.clamp01)(strength);
    if (k < 0.02)
        return;
    const buf = getDofBuf();
    const g = buf.getContext('2d');
    // downsample (tap 1), then a smoothing re-draw pass (tap 2): the
    // pyramid blur — ~10px equivalent at full size, stackblur-style
    g.clearRect(0, 0, 960, 540);
    g.imageSmoothingQuality = 'high';
    g.drawImage(ctx.canvas, 0, 0, W, H, 0, 0, 960, 540);
    g.drawImage(buf, 0, 0, 960, 540, 0, 0, 480, 270);
    g.drawImage(buf, 0, 0, 480, 270, 0, 0, 960, 540);
    // R3 (F64): punch the exempt rects out of the BLURRED BUFFER — the blur
    // layer then leaves those regions untouched, and the frame's original
    // sharp pixels (chart numerals, card values) show through. Buffer is
    // 960×540, so the screen-space rects scale by 960/W × 540/H. Purely a
    // screen-space erase; exempt zones keep full sharpness (the soft
    // subject-disc mask below is unaffected — holes and mask compose).
    const exempt = opts.exemptRects;
    if (exempt && exempt.length) {
        const sx = 960 / W;
        const sy = 540 / H;
        g.save();
        // destination-out erases alpha — fill color is irrelevant.
        g.fillStyle = 'rgba(0,0,0,1)';
        g.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < exempt.length; i++) {
            const e = exempt[i];
            if (e.w <= 0 || e.h <= 0)
                continue;
            g.fillRect(e.x * sx, e.y * sy, e.w * sx, e.h * sy);
        }
        g.restore();
    }
    // composite the blurred world back, EXCLUDING the subject's disc
    // (the radial mask's clear core is the sharp host)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.arc(subject.x, subject.y, subject.r, 0, Math.PI * 2, true);
    ctx.clip('evenodd');
    ctx.globalAlpha = 0.85 * k;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(buf, 0, 0, 960, 540, 0, 0, W, H);
    // the soft edge: the same blurred field once more through the
    // transition annulus at a graded alpha ramp — inside the annulus the
    // blur fades from strong to none approaching the subject's disc, so
    // the transition reads as a lens, not a cutout. The ramp is drawn as
    // successive annulus bands (5 steps), each at descending alpha —
    // cheap, deterministic, no composite tricks that darken the plate.
    const STEPS = 5;
    for (let i = 0; i < STEPS; i++) {
        const rInner = subject.r + (subject.r * 1.2) * (i / STEPS);
        const rOuter = subject.r + (subject.r * 1.2) * ((i + 1) / STEPS);
        ctx.globalAlpha = 0.85 * k * (1 - i / STEPS);
        ctx.save();
        ctx.beginPath();
        ctx.arc(subject.x, subject.y, rOuter, 0, Math.PI * 2);
        ctx.arc(subject.x, subject.y, rInner, 0, Math.PI * 2, true);
        ctx.clip();
        ctx.drawImage(buf, 0, 0, 960, 540, 0, 0, W, H);
        ctx.restore();
    }
    ctx.restore();
}
// The bright-edge vignette (white at edges) is replaced with a standard
// dark-edge vignette (shadow at edges). The eye is drawn to the brightest
// part of the frame; darkening the edges pushes attention inward, toward
// the subject. The bright-edge read as "flash photography"; the dark-edge
// reads as cinematic focus. Uses PALETTE.shadow (cool slate-teal) at 0.25
// alpha — felt, not heavy.
function lightVignette(ctx, W, H, strength = 1) {
    // PREMIUM UPGRADE FIX 4 (100-judge critique §5.1): vignette tightened.
    // Inner stop 0.6 → 0.45 of half-diagonal (starts earlier), corner alpha
    // 0.28 → 0.55 (visible cinematic focus on a phone screen in daylight,
    // where ambient wash reduces contrast another 30-40%). Restores the
    // attention-pushing dark-edge read.
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.72);
    g.addColorStop(0, (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0));
    g.addColorStop(0.45, (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0));
    // 100-JUDGE REPORT fix C2: corner alpha 0.55 → 0.62 — the edges carry
    // more of the frame's value structure (the film used 40 of its 255
    // luminance levels; the range is the point, not darkness).
    // PHASE-2 (report §11 Phase 2): corner alpha CUT 0.62 → 0.42 — the
    // report's prescribed 0.40-0.45 band. The corners stop drying the frame
    // into the grey-sage fog; the drawn alpha is this constant × the
    // call-site strength (the director's post-pass).
    // B6 (market review — TRANSCODE-SAFE VIGNETTE): 0.42 → 0.30 — on the
    // light ivory palette the 0.42 ring reads as dirt after the platform
    // re-encode; 0.30 keeps the pushed-in focus without the fog.
    // R4 (upgrade pack): 0.30 → 0.20 — the measured mean luminance sat
    // 25+ points under the engine's own 200-215 target; the vignette was
    // the largest single darkener after the room plates.
    g.addColorStop(1, (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0.20 * strength));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
}
// ── Sparkle burst (count-up completions, record moments) ────────────────────
// PANEL-12 / P2-4 (report §14.4) — THE BRAND PARTICLE. The burst used to
// be a generic 4-point star polygon — "a PowerPoint star", the panel said.
// It is now the channel's OWN mark: a ~12px mini-K glyph (drawK at
// lineWidth 2.2), rotating via the existing hash01 rotation and easing out
// along the same radius curve. Same cost, same determinism — and every
// celebration moment in the film becomes brand-reinforcing. Count is
// capped at 10 per burst (10+ reads as confetti noise at phone scale).
// AUDIT-2 / §10.4: radius AND glyph size multiply by camState.scale — the
// particles ride the camera like everything else in the world.
function sparkles(ctx, cx, cy, t, t0, opts = {}) {
    const { count = 14, radius = 120, gold = true } = opts;
    const n = Math.min(count, 10); // ≤10 per burst
    const age = t - t0;
    if (age < 0 || age > 900)
        return;
    const p = age / 900;
    const cam = exports.camState.scale;
    // R3 (F63): the burst paints after the scene — ONE soft decor rect for
    // its envelope (registry/perf stats only, never a violation; resetGuard
    // clears per frame). Bounding the reach: dist ≤ radius·cam, lift ≤
    // 30·cam upward, glyph ≤ ~22px.
    const reachR = radius * cam + 12;
    (0, collision_1.registerRect)(`sparkles@${Math.round(cx)},${Math.round(cy)}`, cx - reachR, cy - reachR - 30 * cam, reachR * 2, reachR * 2 + 30 * cam, 'content', { soft: true });
    for (let i = 0; i < n; i++) {
        const ang = (0, easing_1.hash01)(i * 12.9) * Math.PI * 2;
        const dist = radius * cam * (0.3 + (0, easing_1.hash01)(i * 4.4) * 0.7) * (0, easing_1.easeOutCubic)(p);
        const x = cx + Math.cos(ang) * dist;
        const y = cy + Math.sin(ang) * dist - p * 30 * cam;
        // B28 FIX (VISUAL MARKET REVIEW - DEAD-WEIGHT SPARKLES): the burst
        // popped in at full alpha with a frozen rotation. A fade-in over the
        // first 15% of the window and a per-particle tumble give it life.
        const a = Math.min(1, p / 0.15) * (1 - p) * 0.8;
        const s = (5 + (0, easing_1.hash01)(i * 7.7) * 6) * (1 - p * 0.6) * cam; // 10–22px mini-K
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(x, y);
        ctx.rotate((0, easing_1.hash01)(i * 3.1) * Math.PI + age * 0.0025 * ((0, easing_1.hash01)(i * 7.7) > 0.5 ? 1 : -1));
        drawK(ctx, 0, 0, s, 2.2, gold ? theme_1.PALETTE.goldDeep : theme_1.PALETTE.up, 1);
        ctx.restore();
    }
}
// ── The watermark K (brand mark, background layer) ──────────────────────────
/**
 * AUDIT-ROUND-2 (fix 24 — THE WATERMARK DECISION): the four ghost motifs
 * at whisper alpha were judged "a placeholder logo stamp, not designed
 * light-play", and at 320px they were invisible dead weight — the audit's
 * rule: "a brand watermark either declares or disappears; the middle is
 * noise". The four ghosts are gone. ONE crisp K outline, top-right, at
 * 0.18 alpha with a one-light offset shadow (the same lower-left vector
 * every shadow in the film obeys) — a designed mark at a fraction of the
 * old render cost. Scenes that already carry their own brand object pass
 * alpha = 0 (the "or nothing" branch) — the end screen keeps its big K3D
 * and draws no second mark.
 */
function kMotifs(ctx, W, H, t, alpha = 0.18) {
    if (alpha <= 0.01)
        return; // "or nothing" — the frame already carries the brand
    ctx.save();
    // fixed top-right (inside the 140px safe margin), gently camera-coupled
    // so the mark rides the background plane
    const x = Math.min(W - 300, W * 0.84 + Math.sin(t / 7000) * 8
        - exports.camState.dx * (1 - exports.BG_PARALLAX) * 0.6);
    const y = H * 0.17 + Math.cos(t / 6000) * 6;
    const s = 118 * exports.camState.scale;
    // C2 (market review — ONE K CONSTRUCTION): the room mark was the THIN
    // outline K (drawK) while the film's brand letter is the extruded gold
    // drawK3D — two constructions for one mark diluted the recall the letter
    // exists to build. The room now wears the SAME construction at whisper
    // alpha, face off (background furniture — the one-mascot rule).
    ctx.globalAlpha = alpha;
    drawK3D(ctx, x, y, s * 0.92, 1, t, false);
    ctx.restore();
}
/**
 * 100-JUDGE PANEL / Phase 4 item 3 — THE COMPLEMENTARY CHAPTER ACCENT
 * (report §6 Phase 4, p.18: "Raise the chapter washes ... with a
 * complementary accent object per chapter (gold K, coral gauge, teal
 * racks). Room changes become narrative events."). chapterAccent draws
 * the chapter's OWN complement object at low alpha in the room's corner:
 * the gold chapters get a GOLD K (the brand object, far corner), the
 * coral (down) chapters get a tiny CORAL GAUGE dial, the teal (up)
 * chapters get a TEAL BARS motif, neutral chapters get a soft GREY K.
 * It rides the background plane (camera counter-drift), registers as
 * background with the guard, and its alpha (0.16) keeps every reading
 * surface clean. A pure function of (t, camState, tone).
 */
function chapterAccent(ctx, W, H, t, tone) {
    ctx.save();
    const x = Math.min(W - 300, W * 0.84 + Math.sin(t / 7000) * 8
        - exports.camState.dx * (1 - exports.BG_PARALLAX) * 0.6);
    const y = H * 0.72 + Math.cos(t / 6000) * 6;
    if (tone === 'down') {
        // the coral GAUGE — a small dial with a needle at the chapter's mood
        ctx.globalAlpha = 0.16;
        ctx.strokeStyle = theme_1.PALETTE.down;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(x, y, 46, 0, Math.PI * 2);
        ctx.stroke();
        // the needle, sweeping low (the recession mood reads in the dial)
        const ang = Math.PI * 0.62 + Math.sin(t / 5000) * 0.06;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(ang) * 38, y + Math.sin(ang) * 38);
        ctx.stroke();
    }
    else if (tone === 'up') {
        // the teal RACKS/BARS — three rising bars (the market chapters)
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = theme_1.PALETTE.up;
        for (let i = 0; i < 3; i++) {
            const bw = 22;
            const bh = 34 + i * 22;
            ctx.fillRect(x - 40 + i * (bw + 12), y + 44 - bh, bw, bh);
        }
    }
    else {
        // the gold K (gold chapters) / soft grey K (neutral) — the brand
        // object as the room's own furniture, far corner, background plane
        // C2 (market review — ONE K CONSTRUCTION): the 3D construction here
        // too — the thin outline variant is retired everywhere.
        ctx.globalAlpha = 0.16;
        drawK3D(ctx, x, y - 40, 56, 1, t, false);
    }
    ctx.restore();
}
/** P1-6 (report) — the soft radial SUBJECT HALO: a wide, barely-there white
 *  radial gradient placed behind a scene's subject (the host, the K
 *  formation) that lifts it off the flat white background. The v8 frames
 *  read as "subject drawn on paper"; a halo reads as "subject lit in a
 *  room". Pure add, drawn BEFORE the subject, zero cost. */
function subjectHalo(ctx, cx, cy, r, strength = 0.5) {
    const g = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
    // R3 (F59): off-token white routed through the palette.
    g.addColorStop(0, (0, theme_1.rgba)(theme_1.PALETTE.white, 0.55 * strength));
    g.addColorStop(0.55, (0, theme_1.rgba)(theme_1.PALETTE.white, 0.30 * strength));
    g.addColorStop(1, (0, theme_1.rgba)(theme_1.PALETTE.white, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
}
/** The signature K — two strokes from one point (used everywhere). */
function drawK(ctx, x, y, s, lineWidth, color = theme_1.PALETTE.ink, grow = 1) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const stem = Math.min(1, grow * 2);
    const upArm = (0, easing_1.clamp01)(grow * 2 - 0.6);
    const dnArm = (0, easing_1.clamp01)(grow * 2.2 - 1.1); // AUDIT-ROUND-3 iter-4: 2.0 -> 2.2 — the ramp now reaches FULL length at grow=1 (the old 2.0 ramp capped the lower arm at 90% forever: a truncated letterform the dark shadow walls finally exposed)
    // stem
    ctx.beginPath();
    ctx.moveTo(x, y - s * stem);
    ctx.lineTo(x, y + s * stem);
    ctx.stroke();
    // arms
    if (upArm > 0) {
        ctx.beginPath();
        ctx.moveTo(x, y + s * 0.1);
        ctx.lineTo(x + s * 1.15 * upArm, y - s * 1.05 * upArm);
        ctx.stroke();
    }
    if (dnArm > 0) {
        ctx.beginPath();
        ctx.moveTo(x, y + s * 0.1);
        ctx.lineTo(x + s * 1.15 * dnArm, y + s * 1.05 * dnArm);
        ctx.stroke();
    }
    ctx.restore();
}
/**
 * PANEL-12 / P3.1 (report §15.1) — a TRUE oblique extrusion for the K.
 *
 * AUDIT-ROUND-2 (fix 16 — ONE EXTRUSION AXIS): per-stroke convergence
 * toward a single vanishing point was mathematically true perspective and
 * perceptually a DEFECT — the trained eye read "the stem's depth face
 * offsets left while the upper diagonal's flips right… two flat letters
 * glued at different offsets". All three strokes now extrude along ONE
 * FIXED depth vector — down-left, 30° off the horizontal (K3D.axisDeg),
 * away from the film's upper-right light — with the upper arm's depth
 * foreshortened 12%. Solidity first, perspective second: one consistent
 * axis reads as a solid; convergence at these sizes reads as a mistake.
 */
function extrudeStroke(ctx, x0, y0, x1, y1, // stroke segment
w, depth, colLit, colShadow, d // AUDIT-ROUND-2: the ONE fixed depth vector
) {
    const nx = -(y1 - y0), ny = x1 - x0;
    const L = Math.hypot(nx, ny) || 1;
    const ux = (nx / L) * (w / 2), uy = (ny / L) * (w / 2); // width normal
    // inset by half the stroke width so the squared wall ends stay inside
    // the face's round caps (no ghost corners poking past the letterform)
    const tx = ((x1 - x0) / L) * (w / 2), ty = ((y1 - y0) / L) * (w / 2);
    const ax = x0 + tx, ay = y0 + ty, bx = x1 - tx, by = y1 - ty;
    const dx = d.x, dy = d.y;
    // B9 FIX (100-Judge report — THE K-TURN'S MID-STATE BREAKS THE
    // LETTERFORM): at the turn's steep axis the depth vector runs nearly
    // PARALLEL to the stroke (the stem at 95°), so the wall quad's far edge
    // traveled ~depth PAST the letterform's round cap — the yellow spike the
    // mid-turn frames shipped. The near edge is inset w/2 along the stroke;
    // the far edge now carries the SAME treatment: the depth vector's own
    // projection along the stroke axis shortens the far end so the wall
    // terminates inside the face's cap at every axis angle.
    const uxAxis = (x1 - x0) / L, uyAxis = (y1 - y0) / L;
    const dProj = dx * uxAxis + dy * uyAxis; // depth's slide along the stroke
    const farInx = uxAxis * dProj, farIny = uyAxis * dProj;
    const bx2 = bx - farInx, by2 = by - farIny;
    // AUDIT-2 / D3: which +normal wall faces the light? Light from upper
    // right ≈ (0.7, −0.7): positive dot ⇒ lit tone, else shadow tone.
    const litP = ux * 0.7 + uy * -0.7 >= 0;
    // P2-1 (100-judge audit, Table 4 — "light it properly: gradient
    // walls"): each wall was ONE flat solid tone ("faux-3D — extrusion
    // with no lighting system... 2.5D cosplay"). Real extruded objects
    // shade: every wall is now a 3-STOP LINEAR GRADIENT along the depth
    // vector — base tone at the face, mid at 55%, BRIGHTER at the outer
    // edge (the edge catches the light). The lit wall rides
    // shadow→lit→bright-lit; the shadow wall dark→shadow→lit-deep.
    const wall = (sx, sy, stops) => {
        const gx0 = ax + sx, gy0 = ay + sy;
        const g = ctx.createLinearGradient(gx0, gy0, gx0 + dx, gy0 + dy);
        for (const [o, c] of stops)
            g.addColorStop(o, c);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(ax + sx, ay + sy);
        ctx.lineTo(bx2 + sx, by2 + sy);
        ctx.lineTo(bx2 + sx + dx, by2 + sy + dy);
        ctx.lineTo(ax + sx + dx, ay + sy + dy);
        ctx.closePath();
        ctx.fill();
    };
    // AUDIT-ROUND-3 (Fix 5 — THE K FINALLY SITS IN ONE LIGHT): the external
    // panel read the shipped K as "a flat gold decal with an offset darker
    // copy... no core shadow on the side faces". Two causes: the shadow
    // wall's gradient ENDED in #A8851B (the face's own gold — the wall
    // vanished into the face), and the floor shadow floated at 0.30 alpha.
    // The shadow wall now runs DARK end to end (#3F3208 ambient floor →
    // #5F4A0E deep → #8F6E12 lit-edge catch) and the floor shadow commits
    // (below). Oblique projection is forgiven; a shadow that contradicts
    // the object never is.
    // R3 (F59): every K-material tone rides its palette token / ramp slot.
    const SHADOW_WALL = [[0, theme_1.K_RAMP[6]], [0.6, theme_1.K_RAMP[5]], [1, colShadow]];
    wall(ux, uy, litP
        ? [[0, theme_1.PALETTE.kWallBase], [0.5, colLit], [1, theme_1.PALETTE.kLitZone]]
        : SHADOW_WALL);
    wall(-ux, -uy, litP
        ? SHADOW_WALL
        : [[0, theme_1.PALETTE.kWallBase], [0.5, colLit], [1, theme_1.PALETTE.kLitZone]]);
}
function drawK3D(ctx, x, y, s, grow, t, 
// P0-2 (100-judge audit, Table 2 — THE ONE-MASCOT RULE): the K
// performs its face ONLY when it is the subject of the frame — never
// as background watermark furniture, never beside a second mascot.
// Call sites that stage the K as subject (the cold-open formation, the
// divergeK reveal) keep the default; every watermark / thumbnail /
// host-adjacent K passes false.
face = true, 
// 100-JUDGE PANEL / Phase 3 item 2 — THE K-TURN (report §6 Phase 3,
// p.17: "On the cold-open tear and the kDef naming beat, sweep the
// extrusion axis from 30 to 95 degrees over 900ms while the camera
// pushes — the glyph becomes a mass, once per act"). turn is the sweep
// progress 0..1 (the CALLER keys it to the beat clock over 900ms):
// 0 = the resting 30° oblique, 1 = 95° — the extrusion walls rotate
// toward near-perpendicular, the letter flattening its depth toward
// the lens until the face fills its own footprint. Default 0 at every
// existing call site — the turn is an event, not a state.
turn = 0, 
// U-16 (VISUAL MARKET REVIEW — THE K IS THE DATA): the arms carry the
// film's thesis. When true, the resting painted letter's upper arm tints
// toward the market teal and the lower arm toward the street coral (a 55%
// blend keeps the gold brand read) — the K stops being decoration and
// becomes the divergence it names. Chrome/watermark sites pass false.
diverge = false) {
    ctx.save();
    // AUDIT-2 / 0.7 + D4 (report §10.1/§10.4): the floor shadow obeys the
    // ONE-LIGHT rule — offset (−4, +8), the same vector groundShadowV2 uses
    // (the panel caught "two lighting systems in one frame") — and it
    // CATCHES the letter: its centre rides the wobble and its alpha/scale
    // key to grow, so the floor participates in the 3D read (a static
    // ellipse under a moving object is a decal).
    const wPh = Math.sin(t / perception_1.AMP.kWobblePeriodMs);
    if (grow > 0.15) {
        // P2-1 (audit Table 4 — "unified floor shadow language"): the old
        // big soft radial read as "a smudge — a different shadow language
        // than the character's clean contact shadow" ("two lighting systems
        // in one frame"). The K's floor shadow now speaks the CHARACTER's
        // language (groundShadowV2): a tighter 2-stop contact core (harder
        // falloff — contact, not blur) plus a CRISP contact line under the
        // stem's base — same (−4, +8) one-light offset, same alpha register.
        // AUDIT-ROUND-3 (Fix 5): the floor shadow COMMITS — alpha 0.30 → 0.48,
        // and it ELONGATES along the one-light vector (lower-left) so the
        // letter visibly rests on the plane instead of floating above a
        // decal. "Kurzgesagt fakes 3D but with rigorous light logic."
        const shX = x - 4 + wPh * s * 0.05 - s * 0.12;
        const shY = y + 8 + s * 1.22;
        const a = 0.48 * (0, easing_1.clamp01)(grow * 1.35);
        const g = ctx.createRadialGradient(shX, shY, 2, shX, shY, s * 0.85);
        g.addColorStop(0, (0, theme_1.rgba)(theme_1.PALETTE.shadow, a));
        g.addColorStop(0.45, (0, theme_1.rgba)(theme_1.PALETTE.shadow, a * 0.55));
        g.addColorStop(1, (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(shX, shY, s * 1.04 * (0.88 + 0.12 * grow), s * 0.2 * (0.88 + 0.12 * grow), 0, 0, Math.PI * 2);
        ctx.fill();
        // the contact line — the character-shadow register
        ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0.45);
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(shX - s * 0.5, shY);
        ctx.lineTo(shX + s * 0.5, shY);
        ctx.stroke();
        // AUDIT-ROUND-3 iter-3 (panel: "no ambient occlusion where the K
        // meets the floor — the darkest point of the floor shadow should be
        // at the K's foot; it's currently mid-blur"): a tight contact-AO
        // core at the stem's base — the shadow DARKENS where the object
        // touches its plane.
        const ao = ctx.createRadialGradient(shX, shY, 1, shX, shY, s * 0.38);
        ao.addColorStop(0, (0, theme_1.rgba)(theme_1.PALETTE.shadow, Math.min(0.62, a * 1.3)));
        ao.addColorStop(0.6, (0, theme_1.rgba)(theme_1.PALETTE.shadow, a * 0.7));
        ao.addColorStop(1, (0, theme_1.rgba)(theme_1.PALETTE.shadow, 0));
        ctx.fillStyle = ao;
        ctx.beginPath();
        ctx.ellipse(shX, shY, s * 0.42, s * 0.13, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    // the wobble — BLUEPRINT Phase 1 (Table 7): ±2°/4s -> ±5°/2.6s
    // (AMP.kWobbleDeg / kWobblePeriodMs). The audit read the old register as
    // "stately to the point of still"; physical objects at rest breathe, and
    // the brand object is the most alive thing on screen. The pivot stays at
    // the letter's optical centre (vertex + 0.05s down).
    const pivY = y + s * 0.05;
    ctx.translate(x, pivY);
    ctx.rotate(wPh * perception_1.AMP.kWobbleDeg * Math.PI / 180);
    ctx.translate(-x, -pivY);
    // the TRUE extrusion — AUDIT-ROUND-2 (fix 16): ONE fixed depth axis for
    // all three strokes (down-left, K3D.axisDeg), the upper arm's depth
    // foreshortened 12% (it sits "higher" in the oblique projection).
    const stemF = Math.min(1, grow * 2);
    const upArm = (0, easing_1.clamp01)(grow * 2 - 0.6);
    const dnArm = (0, easing_1.clamp01)(grow * 2.2 - 1.1); // AUDIT-ROUND-3 iter-4: 2.0 -> 2.2 — the ramp now reaches FULL length at grow=1 (the old 2.0 ramp capped the lower arm at 90% forever: a truncated letterform the dark shadow walls finally exposed)
    // AUDIT-2 / D3: the extrusion deepens as the camera pushes (camState
    // .scale-1 rides the depth) — the letter's volume answers the lens.
    const depth = s * perception_1.K3D.depthFrac * (0.9 + 0.1 * (0, easing_1.clamp01)(grow)) * (0.85 + 0.15 * exports.camState.scale);
    // THE ONE FIXED AXIS — down-left at K3D.axisDeg (30° below horizontal),
    // away from the upper-right light. Every wall of every stroke runs
    // parallel to this vector: one object, one extrusion, one read.
    // 100-JUDGE PANEL / Phase 3 item 2 — THE K-TURN: through the turn
    // sweep the axis rotates 30° → 80° (eased, the caller's 900ms window)
    // — the extrusion rotates toward the lens and the glyph reads as
    // MASS while the camera pushes. B9 FIX (100-Judge report): the old 95°
    // target put the depth vector nearly parallel to the stem — the walls
    // stopped reading as walls and the mid-sweep frames shipped the
    // wall-spike class the extrudeStroke inset now also guards. 80° keeps
    // the mass event while every wall keeps its face/depth separation.
    // The turn is an EVENT (once per act); outside its window the axis is
    // exactly the resting 30°.
    // UP-2 (visual-judgment report — THE BRAND-LETTER LAW): the sweep is
    // CLAMPED to 12° of axis travel. The old full sweep dissolved the face
    // into its depth walls — at kDef/paradoxResolve the brand letter shipped
    // as an abstract gold shard its own caption had to name. A brand object
    // must stay parseable through its own event: the axis now moves at most
    // 30° → 42° (a mass hint on the walls), the face never leaves.
    const K_TURN_MAX_DEG = 12;
    const axis = (perception_1.K3D.axisDeg + Math.min(K_TURN_MAX_DEG, (80 - perception_1.K3D.axisDeg) * (0, easing_1.easeOutCubic)((0, easing_1.clamp01)(turn)))) * Math.PI / 180;
    const dAll = { x: -Math.cos(axis) * depth, y: Math.sin(axis) * depth };
    const dArmUp = { x: dAll.x * 0.88, y: dAll.y * 0.88 }; // foreshortened
    // AUDIT-PHASE-4: SOLID GOLD material — the lit wall in the object's
    // OWN gold (signature material), the shadow wall in gold-oxide
    // (#8F6E12). One material, one signature.
    const colLit = theme_1.PALETTE.goldDisplay;
    const colShadow = theme_1.PALETTE.goldDeep;
    // R4/U3 (F8 — ONE K, ONE WEIGHT): W_K was the constant 30 — at the thin
    // sites (recapSplit 210, paradoxResolve 150, the finale recap) the brand
    // letter drew as a pale wire sketch a fraction of the cold open's mass.
    // The stroke width is now a scale law of the letter's own size: every
    // site carries the same 0.16 stroke ratio, floored at 26 so no site
    // drops under the ink-weight band.
    const W_K = Math.max(26, Math.round(s * 0.16));
    // ── 100-JUDGE PANEL / PHASE 3 item 3.4 — FLAT-GOLD K (report §6 Phase 3:
    // "retire the specular extrusion for a painted two-tone face + one-light
    // depth wall in the film's own ink language; keep the 3D read only on
    // the chapter-card K-turn") ────────────────────────────────────────────
    // The resting letter was a 7-tone PBR ramp with bevel, chamfer and white
    // glint — "mustard plus noise" at the phone gate, and a second lighting
    // system in every frame it shared with the host. The REST state is now
    // PAINTED, in the film's own ink language:
    //   • ONE-LIGHT DEPTH WALL — one flat goldDeep silhouette offset along
    //     the light's own diagonal (down-left, the film's one-light rule),
    //     the same offset-print grammar the thumbnail's K tag and every
    //     pill shadow already speak. One tone, no gradient, no walls.
    //   • PAINTED TWO-TONE FACE — flat goldDisplay with ONE flat lit zone
    //     (#F5E6A8, the ramp's own bright tone, kept in the family) hard-
    //     split along the light diagonal: upper arm + stem top lit, lower
    //     arm + stem base in base gold. Two values, one hard edge — the
    //     Kurzgesagt flat-gold read, keyed to the SAME light the walls obey.
    // THE K-TURN KEEPS THE 3D READ: the full extrusion (walls, AO wedge,
    // gold rim, ramp face, chamfer, glint) crossfades in over the caller's
    // 900ms turn window while the axis sweeps 30° → 95° — the flat letter
    // becomes mass exactly once per act, and the resting letter never
    // carries specular ink again.
    const turnE = (0, easing_1.easeOutCubic)((0, easing_1.clamp01)(turn));
    if (turnE < 1) {
        ctx.save();
        ctx.globalAlpha *= 1 - turnE;
        // the one-light depth wall — one flat tone, one offset, no gradient
        drawK(ctx, x - s * 0.055, y + s * 0.075, s, W_K, colShadow, grow);
        // PHASE-0 VISUAL AUDIT (Fix 5 — THE RESTING K STOPS WASHING INTO THE
        // ROOM; frame evidence BEFORE_fix5): the pale #F5E6A8 lit zone covered
        // most of the letter's visible mass, so on the mint rooms the brand
        // object sat one step above the background and effectively vanished
        // (the editorial host beat). Two changes, both in the film's own ink
        // language:
        //   • DEEP-GOLD CONTOUR — the letterform is contoured in goldDeep
        //     (W_K+7 under the face): a silhouette edge that survives any room
        //     tone AND the entrance windows where the letter still rides
        //     partial alpha. F-05/U-07 (visual review): the former INK contour
        //     put a second, heavier line-weight system next to the host's thin
        //     ink figure; the deep-gold contour keeps the silhouette separation
        //     while the object reads as one struck-gold mass (one contour
        //     hierarchy per frame).
        //   • TWO-TONE REBALANCE — the lit zone drops from the pastel #F5E6A8
        //     to the ramp's own bright gold #E9C94A: two values with a hard
        //     edge (base goldDisplay / lit #E9C94A), keyed to the SAME light
        //     the depth wall obeys — the Kurzgesagt flat-gold read without the
        //     wash.
        drawK(ctx, x, y, s, W_K + 7, theme_1.PALETTE.goldDeep, grow);
        // the painted face — base gold
        drawK(ctx, x, y, s, W_K, colLit, grow);
        // the lit zone — one flat tone clipped to the light's half-plane
        // (split runs perpendicular to the light through the letter's optical
        // centre; everything up-right of the split catches the key light)
        ctx.save();
        ctx.beginPath();
        const cxS = x + s * 0.15;
        const cyS = y + s * 0.02;
        const L = s * 4;
        const uxS = 0.7071, uyS = 0.7071; // along the split line
        const nxS = 0.7071, nyS = -0.7071; // toward the light (up-right)
        // the quad's first edge LIES ON the split line (C ± uL); the far edge
        // rides 3L out along the light — the clip covers the whole lit side
        ctx.moveTo(cxS - uxS * L, cyS - uyS * L);
        ctx.lineTo(cxS + uxS * L, cyS + uyS * L);
        ctx.lineTo(cxS + uxS * L + nxS * L * 3, cyS + uyS * L + nyS * L * 3);
        ctx.lineTo(cxS - uxS * L + nxS * L * 3, cyS - uyS * L + nyS * L * 3);
        ctx.closePath();
        ctx.clip();
        // R3 (F59): the painted lit zone rides its palette token.
        // B3 (visual review — THE STICKER SEAM): the lit zone's hard clip edge
        // read as extrusion banding at close-up — a sticker's mold line, not a
        // light. The seam now feathers over ~36px along the light's own normal
        // (a linear-gradient stroke, same two values): the flat two-tone
        // language keeps its Kurzgesagt read, the mold-line artifact dies.
        const gSeam = ctx.createLinearGradient(cxS - nxS * 26, cyS - nyS * 26, cxS + nxS * 26, cyS + nyS * 26);
        gSeam.addColorStop(0, (0, theme_1.rgba)(theme_1.PALETTE.kLitZone, 0));
        gSeam.addColorStop(1, (0, theme_1.rgba)(theme_1.PALETTE.kLitZone, 1));
        drawK(ctx, x, y, s, W_K, gSeam, grow);
        ctx.restore();
        // U-16 (THE K IS THE DATA) — RETIRED (R4/U3, F8): the 0.30 arm re-stroke
        // tinted the brand letter olive/rust at every diverge site — one mascot
        // read as three art styles across the film. The letter stays GOLD
        // everywhere; the divergence semantics live in the arm-end dots and the
        // THE MARKET / THE MOOD labels the scenes already draw. (The parameter
        // survives for call-site compatibility.)
        ctx.restore();
    }
    if (turnE > 0) {
        ctx.save();
        ctx.globalAlpha *= turnE;
        extrudeStroke(ctx, x, y - s * stemF, x, y + s * stemF, W_K, depth, colLit, colShadow, dAll);
        if (upArm > 0) {
            extrudeStroke(ctx, x, y + s * 0.1, x + s * 1.15 * upArm, y - s * 1.05 * upArm, W_K, depth, colLit, colShadow, dArmUp);
        }
        if (dnArm > 0) {
            extrudeStroke(ctx, x, y + s * 0.1, x + s * 1.15 * dnArm, y + s * 1.05 * dnArm, W_K, depth, colLit, colShadow, dAll);
        }
        // P2-1 (audit Table 4 — "AO at stem-arm junctions"): the junctions
        // where the arms meet the stem hold no ambient occlusion — flat walls
        // meeting flat walls. A soft goldDeep radial at the vertex (where both
        // arms root into the stem) darkens the wall seams BEFORE the face
        // strokes paint — the face stays bright, the seams recede, and the
        // object reads as assembled mass instead of layered cut-outs.
        // AUDIT-ROUND-2 (fix 17 — WIDENED AO WEDGE): the wedge widens (0.36r →
        // 0.46r) and the core deepens — the junction reads as the assembled
        // mass it is; the chamfer band above it catches the light.
        if (upArm > 0.35 && dnArm > 0.2) {
            const jx = x + s * 0.12;
            const jy = y + s * 0.14;
            const ao = ctx.createRadialGradient(jx, jy, 1, jx, jy, s * 0.46);
            ao.addColorStop(0, (0, theme_1.rgba)(theme_1.PALETTE.goldDeep, 0.55));
            ao.addColorStop(0.55, (0, theme_1.rgba)(theme_1.PALETTE.goldDeep, 0.24));
            ao.addColorStop(1, (0, theme_1.rgba)(theme_1.PALETTE.goldDeep, 0));
            ctx.fillStyle = ao;
            ctx.beginPath();
            ctx.arc(jx, jy, s * 0.46, 0, Math.PI * 2);
            ctx.fill();
        }
        // gold rim — a wide soft gold pass UNDER the face; the ink face
        // covers its centre and the gold peeks only at the silhouette edge
        // (a lit edge, not a halo)
        // AUDIT-PHASE-1: gold rim alpha 0.16 -> 0.55 — the K's gold rim
        // becomes a lit edge, not a hint.
        drawK(ctx, x, y, s, 38, (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.55), grow);
        // AUDIT-ROUND-2 (fix 17 — BEVEL + GOLD RAMP): the flat goldDisplay face
        // + striation bands read as "one mustard plus noise… no bevel, no edge
        // highlight… real premium gold in flat-style design is a 2-3 tone ramp
        // plus one white glint". The face is now a THREE-TONE RAMP — #F5E6A8
        // specular streak on the upper third, goldDisplay mid, goldDeep base —
        // and a CHAMFER BAND: a bright 3-stop gradient stroke inset along the
        // front-face outline (the "edge catches the light" cue — the same ramp
        // the struck-coin routine already uses, ported one scene over). The
        // striation noise and the sweeping sheen band are gone; one white glint
        // dot lands on the stem (below).
        {
            // 100-JUDGE AUDIT (Part 11.3 — PBR GOLD 7-TONE RAMP). The shipped
            // 3-stop face ramp (specular → mid → base) collapses into "mustard
            // plus noise" at the phone gate. Real PBR gold is a 5-7 tone ramp
            // plus an environment reflection plus a Fresnel edge highlight.
            // The 7-tone ramp: #FFF4D0 specular → #F5E6A8 bright → #D9B224 mid
            // → #C9A227 base → #8F6E12 shadow → #5F4A0E deep shadow → #3F3208
            // ambient occlusion. Each tone maps to a different lighting zone on
            // the K's face — the audience reads "struck coin" instead of
            // "mustard gradient".
            // R3 (F59): the ramp is the PALETTE's K_RAMP token (7 tones, in
            // lighting order) — no hand-hexed stops here anymore.
            const ramp = ctx.createLinearGradient(x, y - s, x, y + s);
            ramp.addColorStop(0, theme_1.K_RAMP[0]); // specular highlight — top edge
            ramp.addColorStop(0.15, theme_1.K_RAMP[1]); // bright lit zone
            ramp.addColorStop(0.40, theme_1.K_RAMP[2]); // mid tone (goldDisplay)
            ramp.addColorStop(0.65, theme_1.K_RAMP[3]); // base gold
            ramp.addColorStop(0.82, theme_1.K_RAMP[4]); // shadow zone
            ramp.addColorStop(0.93, theme_1.K_RAMP[5]); // deep shadow
            ramp.addColorStop(1, theme_1.K_RAMP[6]); // ambient occlusion — bottom edge
            drawK(ctx, x, y, s, 30, ramp, grow);
            // the CHAMFER — a bright inset stroke along the face's own outline,
            // carrying a light-axis gradient (bright where the light catches the
            // bevel, deep on the shadow side): the edge between face and walls.
            // 100-JUDGE AUDIT: the chamfer now carries 4 stops — the Fresnel edge
            // highlight brightens where the surface normal is perpendicular to the
            // camera (top + right edges face upper-right toward the light).
            // R3 (F59): chamfer stops ride their palette tokens.
            const cham = ctx.createLinearGradient(x + s * 0.9, y - s * 0.9, x - s * 0.7, y + s * 0.7);
            cham.addColorStop(0, theme_1.PALETTE.kFresnel); // Fresnel edge — bright where normal ⊥ camera
            cham.addColorStop(0.30, theme_1.PALETTE.kEdgeLit); // lit edge
            cham.addColorStop(0.65, theme_1.PALETTE.goldDisplay);
            cham.addColorStop(1, (0, theme_1.rgba)(theme_1.PALETTE.goldDeep, 0.85));
            drawK(ctx, x, y, s, 13, cham, grow);
        }
        // fix 17: the WHITE GLINT — one bright specular dot on the stem's
        // upper section (the "plus one white glint" of premium gold; replaces
        // the old sweeping sheen band).
        if (grow > 0.8) {
            ctx.save();
            // PHASE 3.4: *= (not =) — the glint rides the K-turn's crossfade alpha;
            // an assignment here would burst it back to full strength mid-fade.
            ctx.globalAlpha *= (0, easing_1.clamp01)((grow - 0.8) / 0.2);
            // R3 (F59): the glint's near-white rides its palette token.
            const gl = ctx.createRadialGradient(x - 4, y - s * 0.55, 0.5, x - 4, y - s * 0.55, 9);
            gl.addColorStop(0, (0, theme_1.rgba)(theme_1.PALETTE.kGlint, 0.95));
            gl.addColorStop(1, (0, theme_1.rgba)(theme_1.PALETTE.kGlint, 0));
            ctx.fillStyle = gl;
            ctx.beginPath();
            ctx.ellipse(x - 4, y - s * 0.55, 9, 6.5, -0.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
        ctx.restore();
    }
    // AUDIT-PHASE-4: ANTHROPOMORPHIZATION — the K gets a FACE. Two ink-dot
    // eyes and a small smile arc below the vertex (where the three strokes
    // meet). The K becomes a CHARACTER the audience recognizes and looks
    // forward to seeing — the Kurzgesagt-duck move. Only renders once the
    // K is fully grown (grow > 0.7) so the reveal ritual lands first.
    // P0-2: gated on `face` — the one-mascot rule above.
    // AUDIT-ROUND-2 (fix 18 — FACE ON THE FRONT PLANE): the dots and smile
    // drew in screen space at the letter's vertex — the panel read "eyes
    // straddle the stem/depth-face seam and the smile crosses onto the
    // lower diagonal… the face is applied like a sticker, ignoring the
    // letter's internal geometry", with the right eye floating in the
    // counter reading as a stray dot. The face now draws in the FRONT
    // FACE's local frame: translated ALONG the single depth axis (12% of
    // depth, toward the viewer — proud of the face plane), scaled with
    // the depth, rotated with the wobble (it already rides the wobble
    // transform), and POSITIONED ON THE STEM's face — the eyes sit across
    // the stem's width, the right eye clear of the counter, the smile
    // under them still on the stem face. A face ON the object reads as a
    // mascot; a face NEAR the object reads as a sticker.
    // 100-JUDGE DOSSIER / P1 (one mascot, enforced in code): the K's smiley
    // face is RETIRED — not per call site, but here at the only place it
    // could ever draw. Two mascots competed for one audience (the becker
    // host + a smiling letter), and the mascot register fought the serif
    // financial-editorial register (verified on frames 04-divergeK-named and
    // the Shorts K frame). The `face` parameter survives for API
    // compatibility and is ignored.
    void face;
    ctx.restore();
}
// ── Scene entry helpers (consistent motion grammar) ──────────────────────────
// P3 (100-judge audit §13 — THE ENTRANCES GET A POP): every card/element
// entrance previously decelerated to a dead stop at exactly 1.0 — "shrink-in,
// not arrival" was the panel's read, and the film's rhythm ran metronomic on
// it. Both helpers now land on the engine's own spring: the element rises
// ~10% PAST its final position and settles back (slide), or overshoots to
// ~1.04 and settles (pop) — the settle that separates premium motion from
// template motion. Scrub-safe: springTo is a pure function of elapsed ms.
function slideUp(t, dur = 620, dist = 46) {
    // D3 FIX (100-Judge report Track D — ANTICIPATION BEFORE EVERY REVEAL):
    // the bigText recoil had a wind-up; slideUp entrances didn't — cards
    // launched without anticipation, the weakest half of the classical pair.
    // Every slideUp now opens with a 250ms pre-move: the element dips 8px
    // DOWN (the coil) before the spring rise — the same minus-then-settle
    // shape the recoil uses. The total window grows 250ms; callers key their
    // beats to the arrival, so the coil borrows from the dead zone before it.
    const ANT = 250;
    const e = (0, easing_1.springTo)(0, 1, Math.min(Math.max(t - ANT, 0), dur), 200, 18);
    const coil = t < ANT ? Math.sin((t / ANT) * Math.PI) * 8 : 0;
    const p = (0, easing_1.clamp01)(t / (dur + ANT));
    return { dy: (1 - e) * dist + coil, a: Math.min(1, p * 2.4) };
}
function popIn(t, dur = 560) {
    const p = (0, easing_1.clamp01)(t / dur);
    return { s: 0.86 + 0.14 * (0, easing_1.springTo)(0, 1, Math.min(Math.max(p, 0) * dur, dur), 170, 21), a: Math.min(1, p * 2) };
}
// B28 FIX (VISUAL MARKET REVIEW): the deprecated full-screen white flash()
// is RETIRED from the export surface - a strobe-class effect one refactor
// away from shipping. softBloom() is the only cut-reveal wash in the film.
/**
 * v2 soft bloom (PATCH 5) — replaces flash() at cut call sites.
 * The v1 50%-alpha full-screen white frame read as a strobe on a bright
 * theme (exactly the pattern photosensitivity guidance says to avoid) and
 * barely read as "impact" on a light palette anyway. v2 is a 12% warm
 * ivory-gold wash decaying over 180ms — felt, not seen.
 */
function softBloom(ctx, W, H, age, dur = 180) {
    if (age < 0 || age > dur)
        return;
    const p = age / dur;
    ctx.save();
    // R3 (F65): the alpha decay runs easeOutCubic instead of linear — the
    // bloom ATTACKS on impact (near-full alpha in the first third) then
    // settles with a long tail; the linear ramp read as a pop-in.
    ctx.globalAlpha = (1 - (0, easing_1.easeOutCubic)(p)) * 0.12;
    // R3 (F59): the bloom wash rides its palette token.
    ctx.fillStyle = theme_1.PALETTE.bloomIvory; // warm ivory-gold, not white
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
}
/**
 * v2 scale punch for hard cuts (PATCH 5) — 3.5% overshoot decaying over
 * 200ms (v8: was 2%/160ms — the panel found 2% below perception next to
 * the new 5% camera moves; the punch must clear the camera or it reads
 * as nothing). Multiply into the camera scale right after a cut.
 * PANEL-12 / P2-3 (report §14.3): `amp` — bigText and stampCard land the
 * film's loudest words, so their cut-punch runs 0.035 → 0.05.
 */
function scalePunch(age, dur = 200, amp = 0.035) {
    if (age < 0 || age > dur)
        return 1;
    const p = age / dur;
    return 1 + amp * Math.sin(p * Math.PI) * (1 - p);
}
// ── v8: the K-WIPE — the brand-owned chapter transition ────────────────────
// A giant soft K sweeps left→right across the frame for the first 420ms of
// every chapter card: the audience learns it by chapter 3 and starts to
// feel "new section coming" — the same trick a great show's title sequence
// does with motion, not words. One clipped drawK per frame, fully
// deterministic, ~0.2ms of render time on the 8 GB Dell.
function kWipe(ctx, W, H, tMs, dur = 420) {
    if (tMs < 0 || tMs > dur)
        return;
    const p = tMs / dur;
    // easeInOut through the frame; alpha peaks mid-sweep
    const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const a = Math.sin(p * Math.PI) * 0.16; // VFXU13-KWIPE: the brand sweep must read at feed scale (was 0.07)
    const cx = -W * 0.35 + e * W * 1.7;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.strokeStyle = theme_1.PALETTE.up;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // one huge K, arms trailing the vertex like a brush stroke
    const s = H * 0.42;
    ctx.lineWidth = 46;
    ctx.beginPath();
    ctx.moveTo(cx, H * 0.5 - s);
    ctx.lineTo(cx, H * 0.5 + s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, H * 0.5 + s * 0.08);
    ctx.lineTo(cx + s * 1.12, H * 0.5 - s * 0.92);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, H * 0.5 + s * 0.08);
    ctx.lineTo(cx + s * 1.12, H * 0.5 + s * 0.92);
    ctx.stroke();
    // a warm counter-stroke a beat behind — depth on the sweep
    ctx.globalAlpha = a * 0.6;
    ctx.strokeStyle = theme_1.PALETTE.gold;
    const cx2 = cx - W * 0.05;
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(cx2, H * 0.5 - s * 0.9);
    ctx.lineTo(cx2, H * 0.5 + s * 0.9);
    ctx.stroke();
    ctx.restore();
}
/** Deterministic floating gold coins (for pump / wealth scenes).
 *  PANEL-12 / P2-5 (report §14.5): coins, not bubbles — an edge ring
 *  (goldDeep stroke) gives each disc a struck-metal rim, and a spin
 *  (scaleX = cos(t/260 + i), floored at ±0.18 so the coin never vanishes
 *  edge-on) with the highlight riding the spin converts flat circles
 *  into tumbling coins. Three lines of geometry, same determinism.
 *  AUDIT-2 / §10.4: coin radius rides camState.scale — the effect layer
 *  finally participates in the camera. */
function floatCoins(ctx, cx, cy, t, n = 5, spread = 90) {
    const cam = exports.camState.scale;
    // R3 (F63): the coin column paints after the scene — ONE soft decor rect
    // for the whole field (registry/perf stats only, never a violation;
    // resetGuard clears per frame). Coins: x ∈ cx ± spread·cam, y ∈
    // [cy − 130·cam, cy], r ≤ 18·cam.
    const reach = (spread + 18) * cam;
    (0, collision_1.registerRect)(`coins@${Math.round(cx)},${Math.round(cy)}`, cx - reach, cy - (130 + 18) * cam, reach * 2, (130 + 36) * cam, 'content', { soft: true });
    for (let i = 0; i < n; i++) {
        const ph = (t / 1600 + (0, easing_1.hash01)(i * 3.3)) % 1;
        const a = Math.sin(ph * Math.PI) * 0.7;
        const x = cx + (0, easing_1.hashRange)(i * 9.1, -spread, spread) * cam;
        const y = cy - ph * 130 * cam;
        const r = (10 + (0, easing_1.hash01)(i * 4.7) * 8) * cam;
        const spin = Math.cos(t / 260 + i);
        const sx = Math.abs(spin) < 0.18 ? (spin < 0 ? -0.18 : 0.18) : spin;
        // AUDIT-3 / Finding 9 (report Phase 2.5 adjacent — "coins read as
        // PowerPoint clipart next to otherwise designed figures"): the flat
        // gold fill + 2px rim is replaced by a STRUCK COIN — radial-gradient
        // face, beveled rim, embossed inner ring, specular crescent — plus a
        // two-ghost SPIN TRAIL so each coin reads as money in motion, the
        // same "there is mass and air here" language as the scarf fix.
        // 1) the spin trail: two fading echoes of the rim at wider/flatter
        //    scaleX — velocity the eye reads before the coin itself
        if (a > 0.18) {
            for (const [gsx, ga] of [[sx * 1.55, 0.20], [sx * 1.95, 0.10]]) {
                ctx.save();
                ctx.globalAlpha = a * ga;
                ctx.translate(x, y);
                ctx.scale(gsx, 1);
                ctx.strokeStyle = theme_1.PALETTE.gold;
                ctx.lineWidth = Math.max(1.2, r * 0.10);
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
        }
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(x, y);
        ctx.scale(sx, 1);
        // 2) struck face — light catches the upper-left of the relief
        // R3 (F59): the coin's face tones ride their palette tokens.
        const face = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.15);
        face.addColorStop(0, theme_1.PALETTE.coinFaceLit);
        face.addColorStop(0.55, theme_1.PALETTE.gold);
        face.addColorStop(1, theme_1.PALETTE.coinFaceDeep);
        ctx.fillStyle = face;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        // 3) beveled rim — the edge catch-light (bottom-right) vs shadow
        // R3 (F59): rim catch-light token; the inner relief lines are
        // goldDeep's own rgb — routed through the token (identical output).
        ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.coinRimLight, 0.85);
        ctx.lineWidth = Math.max(1.4, r * 0.14);
        ctx.beginPath();
        ctx.arc(0, 0, r - ctx.lineWidth * 0.55, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
        ctx.strokeStyle = theme_1.PALETTE.goldDeep;
        ctx.lineWidth = Math.max(1.2, r * 0.12);
        ctx.beginPath();
        ctx.arc(0, 0, r - ctx.lineWidth * 0.5, 0, Math.PI * 2);
        ctx.stroke();
        // 4) embossed inner ring — the struck relief, scales with the coin
        if (r > 11) {
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.goldDeep, 0.55);
            ctx.lineWidth = Math.max(1, r * 0.09);
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
            ctx.stroke();
            // the currency bar — a short embossed mark inside the ring
            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.goldDeep, 0.5);
            ctx.lineWidth = Math.max(1, r * 0.12);
            ctx.beginPath();
            ctx.moveTo(-r * 0.22, r * 0.28);
            ctx.lineTo(r * 0.22, r * 0.28);
            ctx.stroke();
        }
        // 5) specular crescent — the one bright thing on the coin
        // R3 (F59): shares the K glint's near-white token (identical value).
        ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.kGlint, 0.9);
        ctx.lineWidth = Math.max(1, r * 0.13);
        ctx.beginPath();
        ctx.arc(-r * 0.18, -r * 0.16, r * 0.72, Math.PI * 1.08, Math.PI * 1.55);
        ctx.stroke();
        ctx.restore();
    }
}
// ── AUDIT-2 / §10.4 (report Phase 3): THE IMPACT GRAMMAR ────────────────────
/**
 * Micro-shake — a 2px, 80ms camera jitter on data reveals. Deterministic
 * per quantized frame (pure function of t). Apply to ctx.translate BEFORE
 * the scene draws.
 * AUDIT-PHASE-4: duration 80 -> 60ms, amplitude via AMP.microShakePx 9 -> 18.
 * Faster + harder = impact; slower + smaller = camera drift.
 * 100-JUDGE DOSSIER (P3 — hero register): optional `amp` override — the
 * hero slams pass HERO.shakePx (2.3× ambient). Default stays ambient.
 */
function microShake(t, t0, amp) {
    const age = t - t0;
    // B24 FIX (VISUAL MARKET REVIEW - THE HARD-CUT SHAKE): the 60ms window
    // ended while the sin envelope still stood at ~0.71 - every shake popped
    // OFF instead of decaying. The envelope now runs its full arc to zero:
    // window 60 -> 120ms, decay keyed to the same 120ms.
    if (age < 0 || age > 120)
        return { dx: 0, dy: 0 };
    const decay = Math.sin((age / 120) * Math.PI);
    const f = Math.floor(t / 33.33);
    const a = amp ?? perception_1.AMP.microShakePx;
    return {
        dx: ((0, easing_1.hash01)(f * 13.7 + 0.5) - 0.5) * a * 2 * decay,
        dy: ((0, easing_1.hash01)(f * 29.3 + 5.5) - 0.5) * a * 2 * decay,
    };
}
/** Impact ring — an expanding gold ring from the numeral, ~520ms, decaying
 *  stroke. The second member of the impact grammar (shake + ring + one
 *  double-radius glow frame at the strike).
 *  AUDIT-PHASE-4: 520ms -> 380ms, stroke 14px -> 22px. A faster, thicker
 *  ring reads as a slam; a slower, thinner ring reads as a ripple.
 *  100-JUDGE DOSSIER (P3 — hero register): optional `scale` multiplier —
 *  hero slams pass HERO.ringScale (radius ×1.7, stroke ×1.4, echo ring). */
function impactRing(ctx, cx, cy, t, t0, r = 150, scale = 1, col = theme_1.PALETTE.gold) {
    const age = t - t0;
    if (age < 0 || age > 380)
        return;
    const p = age / 380;
    // re-review calibration: the first pass fired at 0.55 peak alpha and
    // read "near-invisible against the pale plate" — the ring opens to 0.85
    // with a thicker decaying stroke so the slam COMMUNICATES.
    // R3 (F65): the alpha decay runs easeOutCubic instead of linear — the
    // ring arrives at full weight on impact and glides out; the linear
    // ramp read as a pop-in.
    ctx.save();
    ctx.globalAlpha = (1 - (0, easing_1.easeOutCubic)(p)) * 0.85;
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(2.5, 22 * (1 - p)) * (scale > 1 ? 1.4 : 1);
    ctx.beginPath();
    ctx.arc(cx, cy, r * scale * (0.22 + 0.78 * (0, easing_1.easeOutCubic)(p)), 0, Math.PI * 2);
    ctx.stroke();
    // the hero echo — a second ring one beat behind, half weight: the slam
    // propagates instead of popping once (dossier P3: the hero moment must
    // move 2-3× the ambient, and one ring is the ambient's own grammar)
    if (scale > 1 && age > 130) {
        const p2 = (age - 130) / 380;
        ctx.globalAlpha = (1 - (0, easing_1.easeOutCubic)(p2)) * 0.45;
        ctx.lineWidth = Math.max(2, 14 * (1 - p2));
        ctx.beginPath();
        ctx.arc(cx, cy, r * scale * (0.22 + 0.78 * (0, easing_1.easeOutCubic)(p2)) * 1.25, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.restore();
}
/** AUDIT-2 / §10.4 (report Phase 3, D2): ATMOSPHERIC PERSPECTIVE — the
 *  cheapest depth upgrade available and the one the panel asked for in
 *  three separate passes ("no horizon fade, no gradient falloff"). Two
 *  soft overlay fills order the planes: a 4% background-tone wash over the
 *  rearmost band and an 8% band mid-scene. Draw AFTER far content, BEFORE
 *  the subject — whatever the band covers reads as further away. */
function hazeBands(ctx, W, H, opts = {}) {
    const { rearY = H * 0.3, midY = H * 0.52, tone = theme_1.PALETTE.bgSoft } = opts;
    ctx.save();
    // rear band — 4%: the far elements sink into the air
    // AUDIT-PHASE-3: rear haze 0.05 -> 0.12 — the rear band becomes visible
    // atmospheric recession; far racks now read as further away, not at the
    // same plane as the near content.
    let g = ctx.createLinearGradient(0, rearY - H * 0.17, 0, rearY + H * 0.05);
    g.addColorStop(0, (0, theme_1.rgba)(tone, 0));
    g.addColorStop(0.72, (0, theme_1.rgba)(tone, 0.12));
    g.addColorStop(1, (0, theme_1.rgba)(tone, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, rearY - H * 0.17, W, H * 0.22);
    // mid band — 8%: the depth seam between mid-ground and fore
    // AUDIT-PHASE-3: mid haze 0.09 -> 0.20 — the depth seam between the
    // rack field and the stat cards becomes a real atmospheric break.
    g = ctx.createLinearGradient(0, midY - H * 0.075, 0, midY + H * 0.075);
    g.addColorStop(0, (0, theme_1.rgba)(tone, 0));
    g.addColorStop(0.5, (0, theme_1.rgba)(tone, 0.20));
    g.addColorStop(1, (0, theme_1.rgba)(tone, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, midY - H * 0.075, W, H * 0.15);
    ctx.restore();
}
