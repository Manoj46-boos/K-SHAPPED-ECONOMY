"use strict";
/**
 * The Director — draws any frame of the video at time t.
 * Scene registry, scene-group persistence (beats sharing a sceneKey),
 * Ken Burns camera, chapter cards, captions, watermark, progress bar,
 * grain, vignette, and the global light fades.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.sceneRenderErrors = exports.SCENES = void 0;
exports.runIndexFor = runIndexFor;
exports.runCountFor = runCountFor;
exports.phaseFor = phaseFor;
exports.measureEnvelopes = measureEnvelopes;
exports.drawFrame = drawFrame;
exports.drawIdleFrame = drawIdleFrame;
exports.anchorRotationViolations = anchorRotationViolations;
const easing_1 = require("./easing");
const theme_1 = require("./theme");
const effects_1 = require("./effects");
const particles_1 = require("./particles");
const textfx_1 = require("./textfx");
const timeline_1 = require("./timeline");
const script_data_1 = require("./script-data");
const scene_context_1 = require("./scene-context");
const collision_1 = require("./collision");
const perception_1 = require("./perception");
const stickman_1 = require("./stickman");
const beat_tone_1 = require("./beat-tone");
const stage_1 = require("./stage");
// PHASE 1 (100-Judge audit Table 6): per-frame registry resets for the
// scale law + the prop ledger (the harness asserts them per evidence frame).
const scale_law_1 = require("./scale-law");
// PHASE 3 COMPOSITION (Visual Audit — Composition & value): the per-frame
// family context (scene drawers read it to register occupancy) + the
// occupancy registry reset beside the scale-law reset.
const composition_1 = require("./composition");
const scene_props_1 = require("./scene-props");
const scenes_host_1 = require("./scenes-host");
const scenes_data_1 = require("./scenes-data");
const scenes_text_1 = require("./scenes-text");
exports.SCENES = {
    host: scenes_host_1.hostScene,
    splitNumbers: scenes_host_1.splitNumbersScene,
    divergeK: scenes_host_1.divergeKScene,
    channelIntro: scenes_host_1.channelIntroScene,
    chartTwin: scenes_data_1.chartTwinScene,
    chartJourney: scenes_data_1.chartJourneyScene,
    pieChart: scenes_data_1.pieChartScene,
    dotGrid: scenes_data_1.dotGridScene,
    magChips: scenes_data_1.magChipsScene,
    barsCompare: scenes_data_1.barsCompareScene,
    trioConverge: scenes_data_1.trioConvergeScene,
    kDef: scenes_data_1.kDefScene,
    credibilityChips: scenes_data_1.credibilityChipsScene,
    gasPump: scenes_data_1.gasPumpScene,
    recessionGauge: scenes_data_1.recessionGaugeScene,
    aiDatacenter: scenes_data_1.aiDatacenterScene,
    statCards: scenes_data_1.statCardsScene,
    ownerWorker: scenes_data_1.ownerWorkerScene,
    fundSplit: scenes_data_1.fundSplitScene,
    oddsSpread: scenes_data_1.oddsSpreadScene,
    bigText: scenes_text_1.bigTextScene,
    stampCard: scenes_text_1.stampCardScene,
    quoteCard: scenes_text_1.quoteCardScene,
    takeaways: scenes_text_1.takeawaysScene,
    commentPrompt: scenes_text_1.commentPromptScene,
    endScreen: scenes_text_1.endScreenScene,
    recapSplit: scenes_host_1.recapSplitScene,
    paradoxResolve: scenes_host_1.paradoxResolveScene,
};
/** v8: the chapter color journey — a whisper tint rotation so a 20-minute
 *  film travels through color instead of one flat white. Market chapters
 *  lean teal, mood/hardship chapters lean coral, resolution chapters lean
 *  gold. Applied at 3-4% alpha in paintBg: lightness untouched, but the
 *  eye registers "new room" at every chapter card. */
const CHAPTER_TONES = [
    'neutral', // ch1 — the two numbers
    'up', // ch2 — the market
    'down', // ch3 — the mood
    'down', // ch4 — same shock, different roads
    'up', // ch5 — the AI engine
    'neutral', // ch6 — concentration
    'gold', // ch7 — your portfolio (the twist)
    'up', // ch8 — what to actually do
    'gold', // ch9 — takeaways / end
];
// R3 (F31): hysteresis state for the chrome alpha (watermark/progress/rail)
let chromeAState = 1;
// R3 (F34): log-once set for unknown scene types
const unknownSceneLogged = new Set();
// R3 (F35): chapter tones keyed by the script's own chapter ids
// (ch2 was removed from the script, so ids jump ch1 -> ch3)
const TONES_BY_ID = {
    ch1: 'neutral',
    ch3: 'up',
    ch4: 'down',
    ch5: 'down',
    ch6: 'up',
    ch7: 'neutral',
    ch8: 'gold',
    ch9: 'up',
    ch10: 'gold',
};
// U13 (F13): scene types whose own chrome owns the top band — the room
// rail stands down on their frames (chrome stops stacking on chrome).
// R2 (visual audit report): fundSplit joins — the twist frame carries ONE
// story (the 7-bars vs the 493 wall); the odds rail's four pills stacked a
// fifth text system on top of it (FC-06).
const RAIL_YIELD_TYPES = new Set([
    'magChips', 'takeaways', 'commentPrompt',
    'credibilityChips', 'bigText', 'stampCard', 'quoteCard', 'fundSplit',
]);
function computeGroups(tl) {
    const groups = [];
    // 100-JUDGE PANEL / Phase 4 item 1 — HARD 12-SECOND SCENE CAPS (report
    // §6 Phase 4, p.18: "Split any group over 12s at its natural sentence
    // seam (the reframe machinery already exists; the timeline builder
    // needs the cap). Removes the swipe-risk pattern the film's own audit
    // flagged.").
    // The Kurzgesagt law: if the script advances, the image advances. A
    // scene group (consecutive beats sharing a sceneKey) held longer than
    // 12s reads as a still page with a voice over it — the retention risk
    // the report's own audit flagged. Measured on the real timeline: 40 of
    // 48 groups ran over (worst 79.9s), so the cap is the single biggest
    // rhythm change in the film.
    // MECHANISM: every beat boundary is a natural seam (a beat owns its
    // sentences); INSIDE a >12s beat the sentence startMs values are the
    // seams. The split boundary list for a run is therefore: the run's
    // first beat's start, then every later beat's start, then every
    // mid-beat sentence start (of beats longer than the cap) — then the
    // seams are greedily packed so no group exceeds the cap. The scene
    // drawer is unchanged — the SAME scene renders on both sides
    // (sceneKey is equal); gt resets at the new group's start, which is
    // exactly the reframe/reset machinery the camera grammar, exits,
    // bokeh/particle phase and reaction clock already run on at every
    // group start. Deterministic: a pure function of the timeline.
    // A2 FIX (visual review round 3 — HOLD-CAP BY FAMILY): one 12s cap let the
    // single-staging data rooms run 12s windows of nothing-new (magChips 12s,
    // the gauge/odds/fund/ai tripod holds). The cap tightens where the drawer
    // has no internal rotation: journey/twin charts re-split at 8s, the four
    // long tripod stages at 9s, everything else keeps the 12s rhythm.
    const capFor = (type) => type === 'chartJourney' || type === 'chartTwin' ? 8000
        : type === 'recessionGauge' || type === 'oddsSpread' || type === 'fundSplit' || type === 'aiDatacenter' ? 9000
            : 12000;
    const SCENE_CAP_MS = 12000;
    // pass 1 — build the run of consecutive beats sharing a sceneKey,
    // collecting all sentence seams as candidate boundaries.
    let i = 0;
    while (i < tl.beats.length) {
        const capOf = capFor(String(tl.beats[i].beat.scene.type ?? ''));
        const key = tl.beats[i].beat.scene.sceneKey;
        let end = i;
        while (end + 1 < tl.beats.length && tl.beats[end + 1].beat.scene.sceneKey === key)
            end++;
        // DOSSIER FOLLOW-UP (vision-verified defect): the cold-open re-cut's
        // choreography (conflict 0-1.7s → shock close-up 2.4-4.8s → tear
        // 4.8-7.1s → presentation) is keyed to GROUP-LOCAL time. The 12s cap
        // re-split the ~19s opening beat at its sentence seam, the group clock
        // RESET, and the entire opening REPLAYED on the second group — numbers
        // re-slamming, the shock re-entering, the K re-tearing mid-beat (the
        // harness pick frame caught the replay's dead gap: a lone host, no K).
        // Beats flagged `opening: true` are EXEMPT from the cap: their internal
        // rhythm IS the anti-swipe rhythm (a visible event every ~2s), and the
        // absolute choreography must never reset. Pure function of the script.
        const noCap = tl.beats.slice(i, end + 1).some((b) => b.beat.scene.opening === true);
        // the seam candidates for this run (absolute ms, ascending)
        const seams = [];
        for (let b = i; b <= end; b++) {
            const beat = tl.beats[b];
            const capThis = capFor(String(beat.beat.scene.type ?? '')); // VFXW2-F16-PERBEATCAP: a type switch mid-run no longer inherits the first beat's cap
            seams.push(beat.startMs);
            if (beat.endMs - beat.startMs > capThis) {
                // long beat: its sentence starts are the inner seams (skip the
                // first — it is beat.startMs, already pushed)
                for (const s of beat.sentences.slice(1)) {
                    seams.push(s.startMs);
                }
                // U6 (visual review — F6): a SENTENCE longer than the cap gets a
                // MID-SENTENCE seam at its exact midpoint. The atomicity rule kept
                // the 21s sentence whole — and the greedy's keep-whole fallback
                // then extended the group to the run's END (27.8s on one staging,
                // the film's worst static window). The VO is never re-cut (audio
                // untouched — the constraint is same length/language); the image
                // alone reframes at the midpoint: the group clock resets, the
                // camera/exits/bokeh machinery re-enters, and the scene clock
                // (sceneT) keeps the presenter's blocking continuous. A visible
                // change every ≤ ~10.5s — the retention cadence the cap exists
                // for — without touching a single audio clip.
                for (const s of beat.sentences) {
                    if (s.audioDurMs > capOf) {
                        seams.push(s.startMs + Math.round(s.audioDurMs / 2));
                    }
                }
            }
        }
        // pass 2 — greedy pack: for the current group start, take the FARTHEST
        // seam that keeps the span ≤ cap (always at least one seam: the next,
        // because a sentence is the atomic rhythm unit — a >12s sentence
        // stays whole; the report caps groups, not sentences). Close there
        // and restart. The tail closes at the run's end.
        // noCap runs push ONE group spanning the whole beat (choreography-safe).
        const runStart = seams[0];
        const runEnd = tl.beats[end].endMs;
        if (noCap) {
            groups.push({ startMs: runStart, endMs: runEnd, beatIdx: i });
            i = end + 1;
            continue;
        }
        let gFrom = runStart;
        while (gFrom < runEnd) {
            // candidates: every seam after gFrom (plus the run end)
            let gTo = gFrom;
            for (let si = 0; si < seams.length; si++) {
                const cand = seams[si];
                if (cand > gFrom && cand - gFrom <= capOf) {
                    gTo = cand;
                }
            }
            if (runEnd - gFrom <= capOf) {
                gTo = runEnd; // the whole tail fits
            }
            if (gTo <= gFrom) {
                // U6 (F6 — THE ATOMICITY RULE, FIXED): a single >cap sentence span
                // used to keep the WHOLE RUN ("gTo = runEnd") — the 43s splitNumbers
                // run rendered as ONE group and the cap never fired on it. A group
                // now always closes at the NEXT seam (at least one seam per group —
                // the comment always promised this; the code kept the run whole).
                const nextSeam = seams.find((c) => c > gFrom);
                gTo = nextSeam !== undefined ? nextSeam : runEnd;
            }
            // U6: no flash groups — a sub-3s group extends to the farthest seam
            // within a 1.35× budget (a 1.9s camera flash is its own swipe risk).
            if (gTo - gFrom < 3000) {
                const stretch = seams.filter((c) => c > gTo && c - gFrom <= capOf * 1.35);
                if (stretch.length)
                    gTo = stretch[stretch.length - 1];
            }
            groups.push({ startMs: gFrom, endMs: gTo, beatIdx: i });
            gFrom = gTo;
        }
        i = end + 1;
    }
    return groups;
}
let cachedTimeline = null;
let cachedGroups = [];
let cachedSentTl = null;
let cachedSentences = [];
function sentencesFor(tl) {
    if (cachedSentTl !== tl) {
        cachedSentences = [];
        for (const b of tl.beats) {
            for (const s of b.sentences) {
                cachedSentences.push({ lineId: s.lineId, startMs: s.startMs, endMs: s.startMs + s.audioDurMs });
            }
        }
        cachedSentTl = tl;
    }
    return cachedSentences;
}
/** PANEL-9 R5: scene drawers that threw during this render (deduped).
 *  Read by the studio after a render to list every silently-failed scene. */
exports.sceneRenderErrors = [];
function groupsFor(tl) {
    if (cachedTimeline !== tl) {
        cachedGroups = computeGroups(tl);
        cachedTimeline = tl;
    }
    return cachedGroups;
}
function groupAt(tl, tMs) {
    const gs = groupsFor(tl);
    let lo = 0;
    let hi = gs.length - 1;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const g = gs[mid];
        if (tMs < g.startMs)
            hi = mid - 1;
        else if (tMs >= g.endMs)
            lo = mid + 1;
        else
            return g;
    }
    return gs.length ? gs[Math.min(gs.length - 1, Math.max(0, lo))] : null;
}
// REPORT-U1a (audit Part 3 upgrade 1 — CONTENT PHASES): the group's index
// inside its sceneKey run, mapped to a named content phase. The tripod
// drawers branch on g.phase / g.phaseIdx so the image advances with the
// script (one data block per group) instead of re-rendering one layout.
// Pure function of the timeline — deterministic and scrub-safe.
function runIndexFor(tl, group) {
    const key = tl.beats[group.beatIdx].beat.scene.sceneKey;
    const gs = groupsFor(tl);
    let idx = 0;
    for (const g of gs) {
        if (g === group)
            break;
        if (tl.beats[g.beatIdx].beat.scene.sceneKey === key)
            idx++;
    }
    return idx;
}
function runCountFor(tl, group) {
    const key = tl.beats[group.beatIdx].beat.scene.sceneKey;
    const gs = groupsFor(tl);
    let n = 0;
    for (const g of gs) {
        if (tl.beats[g.beatIdx].beat.scene.sceneKey === key)
            n++;
    }
    return Math.max(1, n);
}
const PHASE_NAMES = ['build', 'annotate', 'payoff', 'echo'];
function phaseFor(tl, group) {
    const idx = runIndexFor(tl, group);
    const n = runCountFor(tl, group);
    // distribute the run's groups across the 4 phases (round-spread so short
    // runs still reach echo — the finale group must always differ; single-
    // group scenes stay 'build' — their internal rhythm is the event)
    const phase = n <= 1 ? 'build' : PHASE_NAMES[Math.round((idx * 3) / (n - 1))];
    return { phase, phaseIdx: idx };
}
/**
 * P1-2 (report) — ONE hero camera move per chapter: the single amplified
 * gesture that anchors its chapter, on top of the always-on drift. Each is a
 * pure function of (gt, groupDur) — scrub-deterministic like everything
 * else — and each chapter's hero scene was picked from the actual script
 * structure. Amplitudes were chosen so bottom-zone content stays clear of
 * the caption pill under the guard's exact-camera mode (setGuardCamera):
 * pushes are capped (+0.035..0.04), trucks are horizontal-only (the pill's
 * y-band never moves).
 * PANEL-10: the LAST rise (ch7 fundSplit) is gone — a rise translates the
 * whole canvas, so it lifted the scene title into the fixed watermark band
 * (D-08) and the callback chip into the caption pill (D-09) in the same
 * breath. Lesson: rises are only safe on scenes with no furniture within
 * amt px of either band; every hero move is now truck or push/pullback,
 * and guard v2 (edge + fixed-furniture checks) sweeps all of them.
 */
const HERO_MOVES = {
    // P1-9 (report §12.9): every hero amplitude ×1.4 — the v3 camera nearly
    // doubled v2 and still read sub-threshold on a phone; the panel's bar for
    // a "hero" gesture is a move you can screenshot.
    //
    // AUDIT-2 / §10.3 (report Phase 2 — "raise the camera register"): trucks
    // ×1.52 to the report's 320px target, pushes and pullbacks to ~9-12%,
    // re-certified against the guard sweep (tools/render-check.mjs, dense
    // exit/mid grid + edge checks). A tripod with a tremor is now an
    // operator; the amplitudes below are what the guard still certifies
    // clean with content envelopes unchanged.
    //
    // PHASE-0 (100-judge report §6, Fix 4 — DOUBLE THE HERO AMPLITUDES):
    // the pixel audit's direction verdict: "camera amplitude sub-perceptual
    // at the phone gate — pushes ride 0.93-1.09, drift 52/32px; single-digit
    // pixel motion for most of the film". The report's prescription: pull-
    // backs to ~0.15-0.18, trucks to 300-400px, one guard re-sweep as the
    // referee. fundSplit's truck holds at 60 (the QA-SWEEP corridor note
    // below — the host corridor has no headroom; its 24% empty-band fix
    // came from content, not camera). takeaways' push holds (the reading
    // column owns the width).
    0: { scene: 'divergeK', move: 'pullback', amt: 0.16 }, // ch1 — the K reveals itself as the camera retreats (2x)
    // U15 (market review §3.4 — SPEND THE MOTION BUDGET): the chapter hero
    // trucks re-arbitrated against the U8 park. The guard's verdict on the
    // first cut: with the journey host parked at the card's edge (design
    // right edge ~1700), a ±220 truck peak + drift + the beat push maps him
    // 74-191px past the right frame bound — the edge park spends the right
    // camera budget the old ±120 peaks were certified against (the old
    // staging's right-marginal content was pills at ≤1580). The journey's
    // trucks settle at the park-compatible 170 (still a visible ±85 sweep
    // on a 1s transient), and the report's 400-500 truck band lands where
    // the geometry allows it — the pump chapter, whose two-household
    // content is frame-centered: 360 → 440 (peak ±220), guard-certified.
    1: { scene: 'chartJourney', move: 'truck', amt: 150 }, // ch2 — travel with the S&P timeline (park-compatible)
    2: { scene: 'chartJourney', move: 'truck', amt: -150 }, // ch3 — sentiment falls, the camera pans the other way
    3: { scene: 'gasPump', move: 'truck', amt: 400 }, // ch4 — pan between the two households (the U15 band lands here)
    4: { scene: 'aiDatacenter', move: 'push', amt: 0.12 }, // ch5 — into the scale of the build-out (2x)
    5: { scene: 'paradoxResolve', move: 'pullback', amt: 0.15 }, // ch6 — the reveal breathes out (1.8x)
    // QA-SWEEP: fundSplit's truck 110 → 60 — the ±55px swing (plus drift ±22
    // and the 0.40× foreground parallax on the side host) squeezed the host
    // corridor between the right stat-card column (right edge 1446) and the
    // frame edge past what any static position satisfies: at 110 the guard's
    // edge rule flagged 11-28px clips at the group exit. At 60 the corridor
    // clears both sides with margin; the twist still travels.
    6: { scene: 'fundSplit', move: 'truck', amt: 60 }, // ch7 — the twist travels (held: corridor certified)
    7: { scene: 'takeaways', move: 'push', amt: 0.09 }, // ch8 — lean into the lesson (2x)
    8: { scene: 'endScreen', move: 'pullback', amt: 0.18 }, // ch9 — the wide farewell (1.8x)
};
/**
 * R1 (visual audit report Part 3) — CONTENT-AWARE CAMERA CLAMP.
 *
 * The audit's defining defect: the composed camera stack (truck + drift +
 * whip + reframe + push + reaction) drove reading content past the frame
 * edge and sliced text mid-glyph — 200 guard violations on the 40s twist
 * span, the takeaways accent card clipped 132-174px, the datacenter stat
 * slab riding 14-23px out. Root cause: layout and camera were certified
 * separately; nothing re-arbitrated the COMPOSED envelope against the
 * frame.
 *
 * The fix keeps the operator feel (every camera term still runs) and
 * clamps the SUM: after all terms, the camera may never place the scene's
 * known content envelope outside a screen margin. The envelope is a
 * STATIC table — a pure function of (sceneKey, sceneType) — so
 * scrub-determinism is preserved exactly (no per-frame registries, no
 * sequential dependency). Values are the design-space extents of each
 * staging's reading content (cards, walls, walkers, hosts), taken from
 * the layout constants and the guard's own violation map; the guard
 * re-render is the referee.
 */
const CLAMP_MARGIN = 56;
/** Per-sceneType content envelopes (design px). Conservative defaults. */
const ENVELOPE_BY_TYPE = {
    host: { minX: 90, maxX: 1700 },
    channelIntro: { minX: 120, maxX: 1800 },
    splitNumbers: { minX: 140, maxX: 1950 }, // R1 sweep: the side-host's rect reaches ~1947 design
    divergeK: { minX: 90, maxX: 1860 },
    chartTwin: { minX: 126, maxX: 1950 }, // R1 sweep: the side-host's registered rect reaches ~1932 design
    chartJourney: { minX: 150, maxX: 1810 }, // keeps the certified journey geometry (scale uncapped <=1.055)
    pieChart: { minX: 130, maxX: 1740 },
    dotGrid: { minX: 140, maxX: 1740 },
    magChips: { minX: 130, maxX: 1700 },
    barsCompare: { minX: 110, maxX: 1810 },
    trioConverge: { minX: 110, maxX: 1790 },
    kDef: { minX: 140, maxX: 1600 },
    credibilityChips: { minX: 130, maxX: 1650 },
    gasPump: { minX: 230, maxX: 1690 },
    recessionGauge: { minX: 110, maxX: 1770 },
    aiDatacenter: { minX: 100, maxX: 1850 },
    statCards: { minX: 110, maxX: 1800 },
    ownerWorker: { minX: 110, maxX: 1830 },
    fundSplit: { minX: 140, maxX: 1815 },
    oddsSpread: { minX: 110, maxX: 1810 },
    bigText: { minX: 120, maxX: 1790 },
    stampCard: { minX: 120, maxX: 1790 },
    quoteCard: { minX: 130, maxX: 1800 },
    takeaways: { minX: 170, maxX: 1860 },
    commentPrompt: { minX: 130, maxX: 1740 },
    endScreen: { minX: 120, maxX: 1800 },
    recapSplit: { minX: 110, maxX: 1810 },
    paradoxResolve: { minX: 110, maxX: 1810 },
};
/** Per-sceneKey overrides where a staging differs from its type's default. */
const ENVELOPE_BY_KEY = {
    // R2: the twist's left column is the fund card (bx 150) and the right
    // wall's label edge ~1815 — the audit's FC-01 corridor.
    'c8-fund': { minX: 150, maxX: 1815 },
    // the takeaways accent rail (trimmed to 1860 in scenes-text under R1/R9)
    'c9-one': { minX: 170, maxX: 1860 },
    'c9-two': { minX: 170, maxX: 1860 },
    'c9-three': { minX: 170, maxX: 1860 },
    'c9-intro': { minX: 170, maxX: 1860 },
};
/** Clamp the composed camera so the content envelope stays inside MARGIN. */
function clampCameraToContent(sceneType, sceneKey, camX, camY, camScale) {
    // U2 (visual-audit upgrade 2 — THE MEASURED REFEREE): the static table is
    // widened by the MEASURED envelope for this sceneKey (unioned across a
    // deterministic pre-pass, see measureEnvelopes) whenever the layout drew
    // wider than the hand-maintained constants — the clamp arbitrates against
    // what the frame actually contains, so a layout that outgrows its table
    // can no longer ship its content past the frame edge.
    let env = ENVELOPE_BY_KEY[sceneKey] ?? ENVELOPE_BY_TYPE[sceneType];
    const measured = MEASURED_ENVELOPES[sceneKey];
    if (env && measured) {
        env = { minX: Math.min(env.minX, measured.minX), maxX: Math.max(env.maxX, measured.maxX) };
    }
    else if (!env && measured) {
        env = { minX: measured.minX, maxX: measured.maxX };
    }
    if (!env)
        return { camX, camY, camScale };
    const W = 1920;
    const width = Math.max(1, env.maxX - env.minX);
    // the scale ceiling implied by the envelope: at this scale the content
    // exactly fills [MARGIN, W-MARGIN]
    const maxScale = (W - 2 * CLAMP_MARGIN) / width;
    let s = Math.min(camScale, maxScale);
    // then the translation clamp (left content wins ties — the title column
    // lives left, and a left crop slices reading text first)
    const sx1 = 960 + camX + s * (env.maxX - 960);
    let x = camX;
    if (sx1 > W - CLAMP_MARGIN)
        x -= sx1 - (W - CLAMP_MARGIN);
    const sx0 = 960 + x + s * (env.minX - 960);
    if (sx0 < CLAMP_MARGIN)
        x += CLAMP_MARGIN - sx0;
    return { camX: x, camY, camScale: s };
}
/**
 * U2 (visual-audit upgrade 2) — the MEASURED envelope pre-pass. Deterministic
 * and run-once per render: for every sceneKey, three representative frames
 * (20% / 50% / 80% through the group) are drawn offscreen with the guard
 * enabled and their registeredBounds() unioned into MEASURED_ENVELOPES.
 * The main render then clamps against max(static, measured) — same values
 * every run (the pre-pass renders the same frames at the same times), so
 * scrub-determinism is preserved. Canvas factory is injected so the same
 * code serves the node harness (node-canvas) and the browser studio
 * (OffscreenCanvas); harnesses that skip the pass fall back to the static
 * tables, which remain valid.
 */
const MEASURED_ENVELOPES = {};
function measureEnvelopes(tl, opts, makeCanvas) {
    const byKey = new Map();
    for (const b of tl.beats) {
        const key = b.beat.scene.sceneKey;
        if (!byKey.has(key))
            byKey.set(key, []);
        byKey.get(key).push(b);
    }
    const prevGuard = collision_1.collisionGuard.enabled;
    collision_1.collisionGuard.enabled = true;
    const c = makeCanvas(1920, 1080);
    for (const [key, beats] of byKey) {
        let minX = Infinity, maxX = -Infinity;
        for (const frac of [0.2, 0.5, 0.8]) {
            const b = beats[Math.min(beats.length - 1, Math.floor(beats.length * frac))];
            const t = b.startMs + (b.endMs - b.startMs) * frac;
            try {
                drawFrame(c, tl, Math.round(t), opts);
                const rb = (0, collision_1.registeredBounds)();
                if (rb) {
                    minX = Math.min(minX, rb.minX);
                    maxX = Math.max(maxX, rb.maxX);
                }
            }
            catch { /* a throwing scene keeps its static envelope */ }
        }
        if (minX < maxX)
            MEASURED_ENVELOPES[key] = { minX, maxX };
    }
    collision_1.collisionGuard.enabled = prevGuard;
    console.log(`U2 measured envelopes: ${Object.keys(MEASURED_ENVELOPES).length} sceneKeys`);
}
/**
 * Camera v3 (v8 panel). v2 fixed the wobble and added parallax, but the
 * AMPLITUDE was below perception: 0.028 scale over a 6-8s scene is ~30px
 * of edge motion at 1080p — invisible next to a 40px caption. v3 nearly
 * doubles every value: single-subject scenes push 0.052, bigText dollies
 * 0.08, comparisons pull -0.026, drift runs 22/13px. Still slow, still
 * scene-intent-driven, still a pure function of (gt, groupDur) — but now
 * it FELT on a phone screen, which is where the audience actually is.
 * P1-2 (report) adds: the bigText ANTICIPATION pull-back (a 2.2% recoil
 * during the first 700ms that releases into the dolly — the wind-up every
 * slam needs), the per-chapter hero moves above, and the scene EXIT
 * envelope (content drifts up 30px and dissolves through light in the last
 * 420ms of every group — scenes used to cut off mid-life).
 */
function cameraV2(ctx, gt, groupDur, sceneType, chapterIdx, groupIdx, sceneKey, 
/** PHASE 3: the timeline's FINAL group skips the exit grammar entirely —
 *  the film ENDS on its host; an exit animation on the outro both crops
 *  the full-figure close-up (the lift pushed the apex band past the top
 *  edge, sweep-verified) and animates a cut to nothing. */
isFinalGroup = false, 
/** U2 (visual-review upgrade 2 — THE ACT ENTRY): ms since the current
 *  beat's start when that beat is an act-2 continuation (timeline.ts
 *  splitLongBeats), else −1. Act boundaries inside a continuous scene
 *  get their own distinct camera re-entry — a ~72px eased truck plus a
 *  2.2% push over 450ms, twice the group whip — so a >22s hold breaks
 *  with a visible operator re-frame, not a cut. */
actEntryMs = -1, actDir = 1) {
    const p = (0, easing_1.clamp01)(gt / Math.max(1, groupDur));
    // scenes that present a single subject push in; comparison scenes pull out
    // AUDIT-2 / §10.3 (report Phase 2): the register rises to the panel's
    // numbers — single-subject pushes 0.052 → 0.12, bigText dollies
    // 0.08 → 0.14, comparisons −0.026 → −0.045, drift 22/13 → 34/20. The
    // code's own history conceded the v3 values "still do not FELT on a
    // phone"; these are the report's amplitudes, guard-sweep certified.
    const isComparison = sceneType.includes('split') || sceneType.includes('Compare') ||
        sceneType === 'ownerWorker' || sceneType === 'trioConverge';
    // PLAYBOOK D1 (report §8.3 — OPERATOR PERSONALITIES): uniform camera
    // grammar reads as template. Each scene FAMILY now gets its own
    // operator:
    //   STAT rooms (statCards/gauge/pie/dot/fundSplit) — TRIPOD: the
    //     breathing zoom is CUT; one slow push on the hero number only.
    //   JOURNEY charts (chartJourney/chartTwin) — TRACKING: the camera
    //     leads the draw-on head (the existing chartJourney truck,
    //     extended to the twin charts at half weight).
    //   STATEMENT beats (bigText/stampCard) — HARD CUT, ZERO MOTION for
    //     the first 500ms: stillness IS the emphasis (the anticipation
    //     recoil and dolly release AFTER the still frame).
    //   HOST/editorial — keeps the breathing zoom (the house grammar).
    const isStat = sceneType === 'statCards' || sceneType === 'recessionGauge' ||
        sceneType === 'pieChart' || sceneType === 'dotGrid' || sceneType === 'fundSplit' ||
        sceneType === 'oddsSpread' || sceneType === 'aiDatacenter';
    const isStatement = sceneType === 'bigText' || sceneType === 'stampCard';
    const isJourney = sceneType === 'chartJourney' || sceneType === 'chartTwin';
    let camScale;
    // UP-5 (visual-judgment report — RE-STAGE, NOT RE-CHIP): a stat room
    // holding ≥ 9 s flips the FRAMING at the seam — odd groups run the PULL
    // operator (bounded by the certified comparison envelope, −0.045) while
    // even groups keep the hero push — and the drift truck's sign flips with
    // the group parity, so the same instrument restages as a different shot
    // instead of six ±55px shuffles of one framing.
    const reStageFlip = isStat && groupDur >= 9000 && groupIdx % 2 === 1;
    if (isStat) {
        // TRIPOD: locked scale, ONE slow push to the hero number — the push
        // releases after the number lands (~1.6s), 0.06 of travel, held.
        const pushT = (0, easing_1.easeInOutSine)((0, easing_1.clamp01)((gt - 1600) / Math.max(1, groupDur - 1600)));
        // B29 FIX (VISUAL MARKET REVIEW - THE NEAR-STILL STAT ROOMS): the
        // tripod push 0.06 left the heaviest number holds near-still. The
        // push rises to the report's 0.10 - a real one-way move, still slow.
        camScale = reStageFlip ? 1.0 - 0.045 * pushT : 1.0 + 0.10 * pushT;
    }
    else if (isStatement) {
        // STATEMENT: dead still for 500ms, then the dolly releases into it.
        const rel = (0, easing_1.easeInOutSine)((0, easing_1.clamp01)((gt - 500) / Math.max(1, groupDur - 500)));
        camScale = 0.94 + (perception_1.AMP.bigTextDolly + 0.04) * rel;
    }
    else {
        const target = sceneType === 'bigText' ? perception_1.AMP.bigTextDolly : isComparison ? -0.036 : perception_1.AMP.scenePush;
        // PHASE-3 (report §11 Phase 3): the camera base was probed as a presenting-
        // scale lever (0.93 → 1.0 for the host stage) and MEASURED against the
        // figure's real envelope: at 1.0 the 2.8 figure's egg dome slices at y=0
        // (head-probe row 0 on the editorial beat — the round-2 head-crop class
        // returns). The 0.93 pull-back is what buys the vertical envelope the
        // 2.8 scale needs (head top ~49, shoes ~791, shadow ~847 — clear of both
        // caption pills); it STAYS. The presenting scale rides HOST_SCALE alone
        // (2.4 → 2.8, +17% linear, +36% figure ink area) — the report's own
        // fallback governs the remainder ("take the area from the empty left
        // third; the composition has headroom to give").
        const zBase = sceneType === 'bigText' ? 0.90 : isComparison ? 1.0 : 0.93;
        camScale = zBase + target * (0, easing_1.easeInOutSine)(p);
    }
    // P1-2: anticipation pull-back before bigText — recoil up to 3.2% during
    // the first 700ms, releasing straight into the dolly.
    // BLUEPRINT Phase 1: the recoil rises 0.032 -> 0.06 (AMP.anticipation)
    // — "the wind-up must be felt".
    // PLAYBOOK D1: the recoil waits out the 500ms dead-still window (the
    // hard cut lands FIRST; the wind-up belongs to the release, not the
    // statement's arrival).
    if (sceneType === 'bigText' && gt > 500 && gt < 1200) {
        camScale *= 1 - perception_1.AMP.anticipation * Math.sin(((gt - 500) / 700) * Math.PI);
    }
    // slow consistent drift, always screen-left-to-right (no beatIndex term)
    // PREMIUM UPGRADE FIX 4 (100-judge critique §5.1): 22/13 → 52/32 — the
    // baseline drift rises above the 6px phone-feed perception threshold
    // (52px at 1080p = 8.7px at the 320px gate). The settling frame BREATHES.
    // PLAYBOOK D1: STAT rooms and STATEMENT beats run TRIPOD/dead-still —
    // the drift mutes to a whisper there (the number is the event; the
    // camera must not compete with it).
    // M2 FIX (market review §2 — THE PARKED CAMERA): the certified drift
    // (52/32px at 7300/9100ms periods) produced near-zero delta between
    // frames ten seconds apart — on a paused feed the scene looked parked.
    // The drift rises to 78/48px on 6100/7600ms periods: the amplitude is
    // feed-perceptible (13/8px at 320) and the faster periods stop the
    // sine from returning to its start inside a 10s sample gap. The stat
    // and statement floors rise with it (0.25→0.32, 0.10→0.14) — even the
    // tripod rooms breathe; the number still owns the frame.
    // A10/U-08 FIX (visual review round 3 — THE MOTION BUDGET GOES TO THE HOLDS):
    // the tripod rooms' drift floor rises 0.32 -> 0.5 (26/15px at 320 — clearly
    // breathing) while staying under the number-first amplitudes.
    const driftK = isStat ? 0.5 : isStatement ? 0.14 : 1;
    // M2 (market review §2 — THE PARKED CAMERA): the drift's PERIODS tighten
    // (7300/9100 → 6100/7600ms) so the sine no longer returns to its start
    // inside a 10s sample gap — the parked-frame read dies via the phase,
    // not the amplitude: camX stays at the guard-certified 52 (the reaction
    // pushes + trucks + reframe stack consume the certified margin; the
    // arbitration sweep measured the wider 68 crossing it by exactly 16px),
    // camY eases 32 → 30, and the perceptible-motion duty rides the trucks,
    // the guaranteed walks, the mid-scene reframe and the scene events.
    let camX = Math.sin(gt / 6100) * 52 * driftK;
    let camY = Math.cos(gt / 7600) * 30 * driftK;
    // UP-5: the re-stage's truck flip — the odd ≥9s stat groups travel the
    // drift in the OPPOSITE direction, so side-by-side frames from the two
    // framings read as two shots, not one shot nudged.
    if (reStageFlip)
        camX = -camX;
    // AUDIT-2 / §10.3 (report Phase 2): THE WHIP-TRUCK — every scene-group
    // entry lands with a fast 300ms camera settle from a displaced start
    // (~40px horizontal + a 3px drop), direction alternating by group
    // parity. Premium flat-animation moves the camera boldly BETWEEN stage
    // zones instead of dissolving between them; a tripod with a tremor is
    // now an operator. Exactly 0 at gt ≥ 300 — the handoff to the drift is
    // pop-free, and it stays a pure function of (gt, groupIdx).
    if (gt < 300) {
        const dir = groupIdx % 2 === 0 ? 1 : -1;
        const whip = 1 - (0, easing_1.easeOutCubic)((0, easing_1.clamp01)(gt / 300));
        // BLUEPRINT Phase 5 (report §11): the whip-truck doubles 40 -> 90px
        // (AMP.whipPx) — scene entries land as an operator's settle, paired
        // with the Phase-4 smear on the slam cuts.
        camX += dir * perception_1.AMP.whipPx * whip;
        camY += 4 * whip;
    }
    // U2 (visual-review upgrade 2 — THE ACT ENTRY): a >22s beat split by the
    // pacing splitter re-enters the camera at its act boundary — an eased
    // ~72px truck + 2.2% push + 6px drop over 450ms (0.8× the group whip,
    // 1.8× the capped continuation whip), direction alternating by sceneKey
    // parity so consecutive act entries travel opposite ways. The staging
    // sub-state is exposed to drawers via g.beat.act. Pure function of
    // (actEntryMs, sceneKey) — scrub-safe, exactly 0 outside the entry
    // window so the drift handoff stays pop-free.
    if (actEntryMs >= 0 && actEntryMs < 450) {
        const dir = (0, easing_1.hashStr)(sceneKey) % 2 === 0 ? 1 : -1 * actDir;
        const e = 1 - (0, easing_1.easeOutCubic)((0, easing_1.clamp01)(actEntryMs / 450));
        camX += dir * perception_1.AMP.whipPx * 0.8 * e;
        camY += 6 * e;
        camScale += 0.022 * e;
    }
    // P2 U10 (SIMPLIFY THE CAMERA — RETIRED): the micro-event scheduler
    // (a 700ms push + 14px truck every ~4s in chapters 1-3) fought the
    // ambient drift — constant small motion reads nervous, not premium.
    // Fewer, larger events own the frame now: the whip, one hero move per
    // chapter (the hero map), the reaction pushes, and the U14 pattern
    // interrupts (scene/body events, not camera noise). The first-60s
    // cadence is enforced by the interrupt sweep (tools/interrupt-sweep.mjs)
    // instead of a camera tick.
    const _ = chapterIdx; // kept: the chapter-1-3 scope remains meaningful for the sweep
    // PLAYBOOK D1 + D3 follow-up: the chartJourney legacy tracking term is
    // RETIRED — the ch2/ch3 hero TRUCKS (±150-190px) already lead the
    // draw-on; stacking the old ±32px term on top pushed the chart's
    // left edge past the frame bound (the two moves fought each other).
    // chartTwin keeps its (smaller, symmetric) tracking term below.
    // PLAYBOOK D1: the TRACKING operator extends to chartTwin at half
    // weight — the twin charts draw on like the journey does.
    // D3 follow-up: the truck now CENTERS on the draw window's midpoint
    // (the ±16px symmetric sweep keeps the left plot's registered edge
    // inside the frame at every certified camera state; the old −32px
    // one-sided pull dragged the plot's x=190 edge past the bound).
    if (sceneType === 'chartTwin') {
        const drawP = (0, easing_1.clamp01)(gt / 2600);
        camX += (0.5 - (0, easing_1.easeOutCubic)(drawP)) * 32;
    }
    // P1-2: the chapter's hero move — one amplified gesture per chapter
    const hero = HERO_MOVES[chapterIdx];
    let roll = 0; // P1-9: 0.2° roll rides the trucks (see HERO_MOVES note)
    // P2-4 (100-judge audit, Table 4 — "one true dolly-with-rotate on the
    // formation"): the cold open's K formation gets the film's only
    // combined camera gesture — through the tear (gt 4.4-7.1s) the camera
    // PUSHES IN 5% while ROLLING 0.35° into the strike, both eased and
    // exactly zero at each end (no pop in, no pop out). Dolly + rotate in
    // one operator's move — the camera answers the event.
    if (sceneType === 'divergeK' && sceneKey === 'c1-k-open' && gt > 4400) {
        // panel r3 findings applied: (1) the push HELDS (the old gt<7100 guard
        // popped the scale back −7% in one frame at the window edge); (2) the
        // roll RISES WITH THE DOLLY AND HOLDS into the settle (the sin(πe)
        // wrapper returned it to zero exactly when the stills were judged —
        // correctly invisible); (3) 0.8° — the panel's readability floor —
        // releasing across the scene's long tail so the next cut is level.
        const e = (0, easing_1.easeInOutSine)((0, easing_1.clamp01)((gt - 4400) / 2700));
        const rel = gt > 8200 ? (0, easing_1.easeInOutSine)((0, easing_1.clamp01)((gt - 8200) / 2400)) : 0;
        camScale += 0.07 * e;
        roll += 1.1 * (1 - rel) * (Math.PI / 180); // panel r4: 1.1° — unmistakable on the rules, still subtle
        // VFXW2-F1-TAILPUSH: a second designed push at ~10.4s, held to the cut —
        // the hook re-stages instead of holding one pose for the final 10s.
        camScale += 0.10 * (0, easing_1.easeInOutSine)((0, easing_1.clamp01)((gt - 10400) / 380));
    }
    if (hero && hero.scene === sceneType) {
        const e = (0, easing_1.easeInOutSine)(p);
        // B30 FIX (VISUAL MARKET REVIEW - ONE COMPOSITION OWNS 20%): the
        // journey chapters repeated ONE truck across ten beats. The move
        // rotates by group parity - odd journey groups run a real pullback
        // instead, so consecutive beats frame differently.
        if (sceneType === 'chartJourney' && groupIdx % 2 === 1) {
            camScale -= 0.10 * e;
        }
        else if (hero.move === 'pullback')
            camScale -= hero.amt * e;
        else if (hero.move === 'push')
            camScale += hero.amt * e;
        else if (hero.move === 'truck') {
            camX += hero.amt * (e - 0.5);
            // the roll peaks mid-truck and is exactly 0 at both ends — no pop in,
            // no pop out; ≤3.4px of corner displacement at 0.2°
            roll = 0.2 * (Math.PI / 180) * Math.sin(Math.PI * e);
        }
        else if (hero.move === 'rise')
            camY -= hero.amt * e;
    }
    // U16 (VISUAL MARKET REVIEW - OPEN THE CAMERA ON HERO BEATS): the
    // whip-truck between PAIRED beats - a continuation group (groupIdx > 0)
    // inside the same chapter whips 90px into frame over 300ms and settles
    // (easeOutCubic). A cut reads as an operator re-framing, not a slide;
    // the tripod holds everywhere else - restraint is part of the look.
    if (groupIdx > 0 && gt < 300) {
        // R3 FIX (F28/U6): the continuation whip STACKED 90px on top of the
        // 40px base whip — up to ~130px first-frame displacement, double the
        // certified envelope. Total entry whip is capped at 48px: the cut
        // still reads as an operator re-frame, without the full-frame smear.
        const whipDir = (0, easing_1.hashStr)(sceneKey) % 2 === 0 ? 1 : -1;
        const whipExtra = Math.max(0, 48 - perception_1.AMP.whipPx);
        camX += whipDir * whipExtra * (1 - (0, easing_1.easeOutCubic)((0, easing_1.clamp01)(gt / 300)));
    }
    // AUDIT-ROUND-2 (fix 27 — SCENE-GROUP CAPS, the mid-scene REFRAME): any
    // group longer than 12 seconds holding ONE staging is a swipe risk
    // ("scene groups holding one staging for ten to twenty seconds with
    // gesture cycling as the only novelty"). At the group's mid-seam the
    // camera now REFRAMES — a 300ms eased truck to a new framing offset that
    // HOLDS through the scene's body, then eases back out through the final
    // 15% so the exit grammar never compounds with it (the guard's edge
    // envelope is certified for the exit stack alone — sweeping taught us the
    // hard way that a reframe HELD to the last frame pushes edge-marginal
    // content past the frame bounds). Same content, new staging — an internal
    // payoff at the seam, on every long scene in the film (host scenes already
    // walk between the widened stage blocks — fix 15; this covers the data
    // rooms). Pure function of (gt, groupDur) — scrub-safe, guard-clean.
    // 100-JUDGE PANEL / Phase 4 item 4.1 — BREAK THE LONG HOLDS: the rule is
    // "no scene group over ≈30s without a reframe, prop arrival, or sub-cut",
    // and the film holds THREE 42-50s stages (D-07: aiDatacenter c6-ai 49.9s,
    // fundSplit c8-fund 42.5s, oddsSpread c8-odds 50.1s — the three longest
    // single-scene holds on the map). Their groups get the reframe at the
    // same amplitudes from 9s (the cap's windows run 8-13s there), and the
    // scenes themselves carry the OTHER half of the fix: a second CONTENT
    // arrival at the stage's own 55% seam (see the drawers — beatP-keyed, so
    // it lands once per stage no matter where the cap's seams fall).
    // M5 FIX (market review §2 — THE MOTION BUDGET IS UNDER-SPENT): the
    // mid-scene reframe returns in its LEAN form. The retired tick fought
    // the drift because it ran every ~4s at small amplitudes — constant
    // small motion reads nervous. This version fires ONCE per long group
    // (≥12s), at the group's own 50% seam, and HOLDS: a slow 2.4s operator
    // re-frame (±30px lateral, hash-signed direction, +1.5% push-in) that
    // completes and stays — the second half of every 30-90s stage is a
    // genuinely different camera composition, which is exactly what the
    // parked-hold findings sampled. The guard's EXACT-camera pass is the
    // referee for the wider envelope.
    // B31 FIX (VISUAL MARKET REVIEW - IDENTICAL RE-SPLITS): the cap reset
    // the clock and re-rendered the same layout - the 49s gauge run shipped
    // five near-identical framings, and the reframe's ±18px was below
    // perception. The reframe now triggers at the 9s splits too, and in the
    // tripod stat rooms (no hero moves, wide margins) it becomes a REAL
    // re-stage: ±55px keyed to a per-group hash direction + a 2% push -
    // consecutive splits land in genuinely different framings.
    if (groupDur >= 9000 && (0, scene_context_1.reactionAt)(sceneKey, gt, groupDur) === 0) {
        const reP = (0, easing_1.clamp01)((gt - groupDur * 0.5) / 2400);
        if (reP > 0) {
            const dir = (0, easing_1.hash01)(groupIdx * 13.7 + sceneKey.length * 3.1) > 0.5 ? 1 : -1;
            const e = (0, easing_1.easeOutCubic)(reP);
            // amplitudes guard-arbitrated: 18px + 0.8% keeps the reframe inside
            // the full-bleed plate's own edge envelope when it stacks onto the
            // hero pushes (the toneRoom edge hits in the sweep were the 30/1.5%
            // first cut). The reframe SKIPS reaction windows — one operator
            // event at a time; stacking the re-frame onto the reaction push was
            // the exact 'two systems fighting' failure the U10 retirement named.
            const wideAmp = sceneType === 'oddsSpread' ? 40 : sceneType === 'aiDatacenter' ? 45 : 55;
            camX += dir * (isStat ? wideAmp : 18) * e;
            camScale *= 1 + (isStat ? 0.02 : 0.008) * e;
        }
    }
    // U14 (market review §3.4 — NO PARKED PAGES): the disclaimer rooms and
    // the takeaways stage get a SLOW PUSH — a one-way 3.5% scale push across
    // the group's body (skipping reaction windows, whose own push owns the
    // frame). The static-plate scenes stop reading as parked pages.
    if ((sceneType === 'quoteCard' || sceneType === 'takeaways') && (0, scene_context_1.reactionAt)(sceneKey, gt, groupDur) === 0) {
        camScale += 0.035 * (0, easing_1.easeInOutSine)((0, easing_1.clamp01)(gt / Math.max(6000, groupDur * 0.8)));
    }
    // PANEL-12 / P2-6 (report §14.6): THE REACTION SHOT — a held-expression
    // beat on the twist (c8-fund), the paradox resolve (c7-paradox) and the
    // final takeaway (c9-three). The camera pushes toward the host's head
    // zone (pivot = his chest, so the head RISES into frame while the feet
    // stay clear of the caption band), while the scene's host renders at
    // faceScale 1.4 with the talk envelope paused — the same clock (both
    // consume reactionAt(), a pure function of sceneKey/gt/groupDur, so
    // they can never drift apart).
    // Amplitudes are calibrated per scene against the collision guard's
    // EXACT-camera pass: the paradox/takeaway frames carry wide reading
    // columns (1800px) that a 1.3× push would shove past the frame edge,
    // so those run gentler and let the face close-up carry the emotion;
    // fundSplit's right-column host can take the full travel. The guard
    // sweep (tools/render-check.mjs, dense exit/mid grid) is the referee.
    const rP = (0, scene_context_1.reactionAt)(sceneKey, gt, groupDur);
    // the pre-reaction camera (the reaction beat is guard-exempt — see the
    // guardCamState publish below the exit grammar)
    const prX = camX, prY = camY, prS = camScale;
    if (rP > 0) {
        const spec = scene_context_1.REACTIONS[sceneKey];
        const rs = 1 + spec.amp * rP;
        camX = camX * rs + (960 - spec.px) * (rs - 1);
        camY = camY * rs + (540 - spec.py) * (rs - 1);
        camScale *= rs;
    }
    // F11 (visual-judgment report — THE FAREWELL CLOSE-UP'S CROWN AIR): the
    // chapter-7 hero push (0.09) stacked onto the 2.65 farewell rig for a
    // ~2.89 effective scale — the crown held ~27px of top air at the worst
    // camera, one drift term from a crop. The film's last close-up caps its
    // camera at 1.03: the crown air clears the sheet's 60px floor
    // (CHARACTER_SHEET.crownAirFloor).
    if (sceneKey === 'c9-close')
        camScale = Math.min(camScale, 1.03);
    // P1-2 + PANEL-12/P2-2 (report §14.2): scene EXIT — a 4-GRAMMAR
    // ROTATION, stable and ordered by group index (deterministic):
    //   0 — the ivory lift (the house style; kept)
    //   1 — truck-out: the camera slides left and breathes out as the scene
    //       recedes (replaces the lift on every third group)
    //   2 — the K-wipe-through: the brand's own sweep CLOSES a scene (it
    //       already opens every chapter) — drawn over the frame in
    //       drawFrame's exit block; the camera itself holds still.
    //   3 — THE CHARACTER EXIT (PHASE 3, audit §8): the host WALKS the
    //       scene out, taking the last word with him — camera HOLDS while
    //       camState.exitCharP carries the exit progress to scenes-host,
    //       which plays the keyed walk cycle toward the stage edge. The
    //       audit: "camera-only exits are why scene changes feel like
    //       slide transitions."
    // The exit-lift monotony was the panel's finding: one repeated gesture
    // is not a rotation, and the visual interrupt cadence must match the
    // score's. Short groups (< 1.4s) never exit-animate (no flicker).
    let charExit = 0;
    if (groupDur > 1400 && !isFinalGroup) {
        const exitP = (0, easing_1.clamp01)((gt - (groupDur - 420)) / 420);
        const exitStyle = ((groupIdx % 4) + 4) % 4;
        if (exitP > 0) {
            const e = Math.pow(exitP, 1.5);
            if (exitStyle === 0) {
                // the house lift — lift 34px, recede 1.5%
                // PHASE 3 sweep finding: on FULL-FIGURE HOST scenes (type 'host')
                // the lift's camY pushes the registered apex band past the top
                // edge (c9-close: apex design top 59.7 at rig 2.64, groundY 696;
                // screen top = 30.9 + camY·1.06 -> -5px at e=1 — a crop the old
                // %3 rotation never landed on this group). The audit's own rule
                // — "the exit stack yields when it would crop" — applied to the
                // lift: host scenes take the TRUCK (side motion, apex-safe).
                if (sceneType === 'host') {
                    camX -= 26 * (0, easing_1.easeInQuad)(exitP);
                    camScale *= 1 - 0.012 * exitP;
                }
                else {
                    camY -= 34 * e;
                    camScale *= 1 - 0.015 * e;
                }
            }
            else if (exitStyle === 1) {
                // truck-out — slide 26px left, breathe out 1.2%
                camX -= 26 * (0, easing_1.easeInQuad)(exitP);
                camScale *= 1 - 0.012 * exitP;
            }
            // exitStyle 2: the K-wipe closes the scene; camera holds
            // exitStyle 3: the character walks the scene out AND the camera
            // carries the apex-safe truck — groups whose only host cannot walk
            // (perched side hosts, the close-up outro) still get a visible exit,
            // never a dead hold; walkable hosts compound the walk on top.
            if (exitStyle === 3) {
                charExit = e;
                camX -= 26 * (0, easing_1.easeInQuad)(exitP);
                camScale *= 1 - 0.012 * exitP;
            }
        }
    }
    effects_1.camState.exitCharP = charExit;
    // PLAYBOOK D3 (report §8.3 — KILL THE EDGE-VIOLATION CLASS): the
    // sweep's 1,227 edge violations were exit-window content pushed past
    // the frame bound by the exit grammar + max push scale compounding.
    // The exit stack now yields when it would crop: exit lifts/trucks are
    // clamped so the effective scale NEVER exceeds 1.06 during the exit
    // window (the certified envelope for the shipped layouts), and the
    // whole-camera hard cap holds at 1.12 (the hero-move ceiling). This
    // is the structural fix — layouts no longer depend on per-scene
    // hand-tuning to stay inside the frame.
    // B29 FIX (VISUAL MARKET REVIEW - THE CINEMATIC CEILING): the 1.12 cap
    // held the hero pushes and reaction close-ups at near-still. The ceiling
    // rises to the report's 1.25; the exit-window trade below still governs
    // the exit stack, and the guard sweep is the referee.
    if (camScale > 1.25)
        camScale = 1.25;
    // R3 FIX (F29): the exit-window clamp pulled the camera scale back
    // toward 1.06 from up to 1.25 — a visible ~15% zoom-shrink in the last
    // 420ms of every hero-push cut. The cut itself provides the reset; the
    // exit lifts/trucks still yield via their own small recede terms above.
    // (D3's original edge-violation concern is owned by the tightened exit
    // recedes + the guard, not by popping the whole frame.)
    // U8 (audit flaw 22 — THE GUARANTEED INTERRUPT CADENCE): the film's
    // visible-change budget fired only at three reaction windows; between
    // them, quiet stretches ran 8+s with no designed event (the parked-page
    // class). The director now schedules a deterministic micro-reframe every
    // 6s of group time: a 30px truck, 650ms ease in/out, direction seeded by
    // (event index, group, chapter). It yields to the cut punch (first
    // 900ms), the reaction windows and the exit window — the interrupt fills
    // exactly the gaps those systems leave. The offset rides camX BEFORE the
    // camState/guardCamState writes, so the collision guard asserts the
    // shifted envelope exactly like every other camera operator.
    if (!isFinalGroup && gt > 900 && gt < groupDur - 500 && rP <= 0.04) {
        const GAP = 6000;
        const idx = Math.floor((gt - 900) / GAP);
        const local = gt - (900 + idx * GAP);
        const DUR_I = 650;
        if (local >= 0 && local <= DUR_I) {
            const dir = (0, easing_1.hash01)(idx * 13.71 + groupIdx * 7.13 + chapterIdx * 3.37) > 0.5 ? 1 : -1;
            camX += dir * 30 * Math.sin(Math.PI * (local / DUR_I));
        }
    }
    // R1 (visual audit report Part 3): the composed-camera clamp — the LAST
    // operator before publish. Every term above still runs; the sum may
    // never place the scene's content envelope outside the screen margin.
    // Pure function of (sceneType, sceneKey, camX, camScale) — scrub-safe.
    {
        const clamped = clampCameraToContent(sceneType, sceneKey, camX, camY, camScale);
        camX = clamped.camX;
        camY = clamped.camY;
        camScale = clamped.camScale;
    }
    effects_1.camState.dx = camX * camScale;
    effects_1.camState.dy = camY * camScale;
    effects_1.camState.scale = camScale;
    // guardCamState carries the PRE-REACTION camera for the collision guard:
    // the reaction push is a 1.2s emotional BEAT — the same transient class
    // as the cut punch (scalePunch), which the guard already exempts by
    // design (it is not part of camState either). Steady framing (push,
    // drift, whip, hero moves, exit grammar) is asserted exactly; the beat
    // crops the way every close-up in flat-animation cinema does. The exit
    // grammar and the reaction window never co-occur (gt 0.42d vs d-420),
    // so the pre-reaction stash is exact whenever a reaction is live.
    effects_1.guardCamState.dx = rP > 0 ? prX : camX;
    effects_1.guardCamState.dy = rP > 0 ? prY : camY;
    effects_1.guardCamState.scale = rP > 0 ? prS : camScale;
    ctx.translate(960 + camX, 540 + camY);
    ctx.scale(camScale, camScale);
    ctx.translate(-960, -540);
    // P1-9: the truck roll — applied around the frame centre after the
    // camera stack so it reads as the camera body tilting, not the scene
    if (roll !== 0) {
        ctx.translate(960, 540);
        ctx.rotate(roll);
        ctx.translate(-960, -540);
    }
}
/** P1-2 — per-chapter ENTRY styles: each chapter's first scene group opens
 *  with its own signature entrance (rotating family of four, all light-
 *  register: white/ivory washes, never dark). Drawn over the scene, under
 *  the captions, decaying inside 520ms. */
function chapterEntry(ctx, W, H, gt, chapterIdx) {
    const DUR = 520;
    if (gt < 0 || gt > DUR)
        return;
    const p = (0, easing_1.clamp01)(gt / DUR);
    const fade = 1 - p;
    const style = chapterIdx % 4;
    ctx.save();
    if (style === 0) {
        // settle — a soft ivory veil thins out while the content settles down
        // R3 FIX (F27): entry veils peaked at 0.34-0.54 alpha — at feed speed
        // whole boundary frames read as glitches. Capped to keep committed ink.
        ctx.globalAlpha = 0.22 * fade;
        ctx.fillStyle = '#FFF9EE';
        ctx.fillRect(0, 0, W, H);
    }
    else if (style === 1) {
        // iris — a soft white ring retreats to the edges, opening the frame
        const k = 0.12 + 0.95 * (0, easing_1.easeOutCubic)(p);
        const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.78);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(Math.min(0.98, k), 'rgba(255,255,255,0)');
        g.addColorStop(1, `rgba(255,252,244,${0.28 * fade})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
    }
    else if (style === 2) {
        // wipe — a warm slab slides off right, revealing the scene behind it
        const x = (0, easing_1.easeOutCubic)(p) * W;
        ctx.globalAlpha = 0.26 * fade + 0.06;
        ctx.fillStyle = '#FFFCF4';
        ctx.fillRect(x, 0, W - x, H);
    }
    else {
        // K-wipe — the brand's own sweep opens the chapter (a lighter, faster
        // pass of the chapter-card transition)
        (0, effects_1.kWipe)(ctx, W, H, gt * 1.6, DUR * 1.6);
        ctx.globalAlpha = 0.12 * fade;
        ctx.fillStyle = '#FFF9EE';
        ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
}
let echoPlanCache = null;
function planEchoChips(tl) {
    if (echoPlanCache && echoPlanCache.tl === tl)
        return echoPlanCache.chips;
    const chips = [];
    const beatKeyOf = (tMs) => {
        for (const b of tl.beats) {
            if (tMs >= b.startMs && tMs < b.endMs)
                return { key: `${b.chapter}-${b.beatIndex}`, type: b.beat.scene.type };
        }
        return null;
    };
    const perBeat = {};
    let last = -1e9;
    for (const cl of tl.captionLines) {
        for (const w of cl.words) {
            if (!/\d/.test(w.w))
                continue;
            const bk = beatKeyOf(w.t);
            if (!bk)
                continue;
            perBeat[bk.key] = perBeat[bk.key] || 0;
            if (w.t - last < 3200 || perBeat[bk.key] >= 4)
                continue;
            last = w.t;
            perBeat[bk.key]++;
            const focal = ['host', 'bigText', 'stampCard', 'quoteCard', 'takeaways', 'commentPrompt', 'endScreen'].includes(bk.type)
                ? { x: 1180, y: 330 }
                : { x: 900, y: 420 };
            chips.push({ tMs: w.t, dur: Math.min(2200, w.d + 800), token: w.w, fx: focal.x, fy: focal.y });
        }
    }
    echoPlanCache = { tl, chips };
    return chips;
}
function drawEchoChips(ctx, tl, t) {
    // VISUAL-REVIEW FIX (F19 root cause + U7): the echo layer stamped its
    // token plates over chart furniture — at 500s the 'January'/'2023' pair
    // plated straight through the band label ('Jan 2023 level') and other
    // tokens printed gray bars across the x-label row. Two fixes, one law:
    //   1. the layer is SCALE-AWARE — focal points and clamps derive from the
    //      canvas size (the old constants were 1920x1080 design-space, so at
    //      720p chips clamped below the canvas and drifted under the camera);
    //   2. the layer is COLLISION-AWARE — each chip tests its design-space
    //      rect against the frame ledger (everything the scene registered) and
    //      against chips already drawn this frame; a hit skips the chip (the
    //      spoken word stays in the caption — the echo is decoration, never
    //      worth covering reading content).
    const SW = ctx.canvas.width;
    const SH = ctx.canvas.height;
    const sx = SW / 1920;
    const sy = SH / 1080;
    const drawnThisFrame = [];
    for (const c of planEchoChips(tl)) {
        const dt = t - c.tMs;
        if (dt < 0 || dt > c.dur)
            continue;
        const alpha = dt < 120 ? dt / 120 : dt > c.dur - 240 ? (c.dur - dt) / 240 : 1;
        const back = (p) => { const c1 = 1.70158; const c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
        const pop = dt < 180 ? back(dt / 180) : 1;
        const size = 46;
        (0, theme_1.setFont)(ctx, size, 700, theme_1.FONT_UI);
        const tw = ctx.measureText(c.token).width;
        const w = (Math.ceil(tw) + 86) * sx;
        const h = 66 * sy;
        const fx = c.fx * sx;
        const fy = c.fy * sy;
        const x = Math.max(110 * sx, Math.min(SW - 110 * sx - w, fx - w / 2));
        const y = Math.max(90 * sy, Math.min(SH - 260 * sy - h, fy - h / 2));
        // collision arbitration (design space = the space the scenes register in)
        if ((0, collision_1.frameRectHit)(x, y, w, h, 18))
            continue;
        let stacked = false;
        for (const d of drawnThisFrame) {
            if (x - 12 < d.x + d.w && x + w + 12 > d.x && y - 12 < d.y + d.h && y + h + 12 > d.y) {
                stacked = true;
                break;
            }
        }
        if (stacked)
            continue;
        drawnThisFrame.push({ x, y, w, h });
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha)) * 0.96;
        ctx.translate(x + w / 2, y + h / 2);
        ctx.scale(pop, pop);
        ctx.translate(-w / 2, -h / 2);
        ctx.fillStyle = theme_1.PALETTE.card;
        ctx.strokeStyle = theme_1.PALETTE.cardBorder;
        ctx.lineWidth = 2;
        (0, theme_1.roundRect)(ctx, 0, 0, w, h, 14);
        ctx.fill();
        ctx.stroke();
        // gold K tick — the brand answers the number
        ctx.strokeStyle = theme_1.PALETTE.gold;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(26, 15);
        ctx.lineTo(26, h - 15);
        ctx.moveTo(26, h / 2);
        ctx.lineTo(48, 15);
        ctx.moveTo(35, h / 2 + 4);
        ctx.lineTo(50, h - 15);
        ctx.stroke();
        // the spoken number in the AA-safe gold ink
        ctx.fillStyle = theme_1.PALETTE.goldDeep;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(c.token, 62, h / 2 + 1);
        ctx.restore();
    }
}
/** Draw one complete frame of the video at absolute time tMs. */
function drawFrame(ctx, tl, tMs, opts) {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const t = (0, easing_1.clamp01)(tMs / Math.max(1, tl.durationMs)) * tl.durationMs;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    // 100-JUDGE PANEL REPORT (defect D11 — THE EDGE NOISE BAND): the scene
    // backgrounds paint in design space inside the camera transform, so a
    // positive camX exposed a transparent strip at the frame's left edge —
    // the grain's overlay composite over transparency printed the RAW tile
    // as RGB static down the whole strip (measured: 75px band, mean lum 115
    // vs 222 room, on every trucked scene's dense-mid frames). A screen-
    // space base coat under everything makes camera-exposed strips show
    // clean paper — the class dies for every scene and every camera state.
    ctx.fillStyle = theme_1.PALETTE.bgTop;
    ctx.fillRect(0, 0, W, H);
    // v9 (report P0-1): per-frame collision-guard reset (no-op unless the
    // harness enabled it — zero cost in the studio render path)
    // U-08 (VFX review F-10): thread the ACTUAL frame dimensions into the
    // guard reset — the old call relied on the 1920x1080 defaults, so any
    // portrait/letterboxed path reset its registry with landscape bounds and
    // every registration below y=1080 was silently discarded.
    if (collision_1.collisionGuard.enabled)
        (0, collision_1.resetGuard)(`t=${Math.round(t)}ms`, W, H);
    (0, collision_1.resetFrameRects)(); // U7 ledger: repopulated by every register* call this frame
    (0, stickman_1.clearImpulses)(); // F13c: scenes/director re-push the same landings each frame
    // PHASE 1 (100-Judge audit Table 6): the scale-law figure registry and
    // the prop-ledger usage registry reset per frame alongside the guard —
    // the harness asserts THIS frame's stagings and props, never stale ones.
    (0, scale_law_1.resetFigureRegistry)();
    (0, composition_1.resetOccupancy)(); // PHASE 3: the area-occupancy registry resets with the rest
    (0, scene_props_1.resetPropLedger)();
    (0, scene_props_1.resetPropDraws)();
    // PHASE-0 (§7-D2): the caption-vs-headline registry resets per frame, so
    // a scene's declared headline only suppresses captions on its own frame.
    (0, scene_context_1.resetHeadlineDedup)();
    const beat = (0, timeline_1.beatAt)(tl, t);
    // F13c: deterministic data-landing impulses for the figure's recoil —
    // statCard hero/chips, magChips phase landings, splitNumbers card pops.
    // Pure function of the timeline (re-pushed every frame), so scrub-safe.
    {
        const bt = beat.startMs;
        const type = String(beat.beat?.scene?.type || '');
        if (type === 'statCards') {
            (0, stickman_1.noteImpulse)(bt + 1300, 1);
            (0, stickman_1.noteImpulse)(bt + 1850, 0.7);
            (0, stickman_1.noteImpulse)(bt + 2400, 0.7);
        }
        else if (type === 'magChips') {
            for (let k = 0; k < 4; k++)
                (0, stickman_1.noteImpulse)(bt + 690 + k * 1400, 0.7);
        }
        else if (type === 'splitNumbers') {
            (0, stickman_1.noteImpulse)(bt + 900, 0.8);
        }
    }
    const group = groupAt(tl, t);
    if (!beat || !group) {
        ctx.restore();
        (0, theme_1.paintBg)(ctx, W, H, t);
        return;
    }
    const gt = t - group.startMs;
    const groupDur = Math.max(1, group.endMs - group.startMs);
    const bt = t - beat.startMs;
    const beatDur = Math.max(1, beat.endMs - beat.startMs);
    // PHASE 3 COMPOSITION: the frame's family context — scene drawers read
    // it to register figure/hero-object occupancy against the family floors
    // (composition.ts). Pure per-frame state, reset with the registries.
    {
        const sceneType = beat.beat.scene.type;
        (0, composition_1.setFrameContext)({
            W, H,
            sceneKey: beat.beat.scene.sceneKey ?? sceneType,
            sceneType,
            family: (0, composition_1.familyOf)(sceneType),
            t,
        });
    }
    // v8: this chapter's ambient tone rides the background wash
    // R3 FIX (F35): tones were indexed by position while the script ids
    // jump ch1 -> ch3 (ch2 removed). Key by the chapter's own id so a
    // future mid-sequence chapter insert cannot silently re-tint chapters.
    const chapterTone = TONES_BY_ID[script_data_1.SCRIPT[beat.chapter].id ?? '']
        ?? CHAPTER_TONES[Math.min(beat.chapter, CHAPTER_TONES.length - 1)];
    // B15 (MINT MONOTONY): the wash tint derives from the chapter.
    (0, theme_1.setWashChapter)(beat.chapter);
    // speaking state + word times (local to beat)
    const wordTimes = [];
    // 100-JUDGE AUDIT (Part 8.2): the word texts, filtered and ordered EXACTLY
    // like wordTimes — the viseme estimator consumes the pair 1:1.
    const wordTexts = [];
    let speaking = false;
    for (const s of beat.sentences) {
        const sLocal = s.startMs - beat.startMs;
        // 100-JUDGE AUDIT (root-cause fix): this check compared ABSOLUTE time
        // `t` against BEAT-LOCAL `sLocal`, so `speaking` was false for every
        // beat that starts after ~30s of film time — silently zeroing the talk
        // envelope, the word-accent nods, the smear and the viseme on every
        // later beat (the panel's "frozen mouth" verdict, finally explained).
        // The correct comparison is bt (beat-local) against sLocal (beat-local).
        if (bt >= sLocal - 60 && bt <= sLocal + s.audioDurMs + 200)
            speaking = true;
        for (const w of s.words) {
            const wt = sLocal + w.t;
            if (wt >= bt - 2000 && wt <= bt + 400) {
                wordTimes.push(wt);
                wordTexts.push(w.w);
            }
            if (wt > bt + 400)
                break;
        }
    }
    // P1-6 (report §12.6): the active sentence, film-wide. The last sentence
    // that has started by t (held through the breath gap after it ends — the
    // pose holds too, then springs into the next sentence's gesture).
    const flat = sentencesFor(tl);
    let sIdx = -1;
    for (let i = 0; i < flat.length; i++) {
        if (flat[i].startMs <= t)
            sIdx = i;
        else
            break;
    }
    const activeSent = sIdx >= 0 ? flat[sIdx] : null;
    const prevSent = sIdx >= 1 ? flat[sIdx - 1] : null;
    // the same onsets poseAt consumes, in the group clock (g.t)
    const beatToGroup = beat.startMs - group.startMs;
    const gWordTimes = wordTimes.map((wt) => wt + beatToGroup);
    // P0-1 root fix (100-judge audit, Table 2): scene props INHERIT the
    // group's opening beat. Beats 2-5 of a multi-beat scene group ship `{}`
    // (the gauge group's debates/source/gaugeTo live only on beat 1), so the
    // debate cards VANISHED for ~75% of the scene — the audit frame's "left
    // 55% of the canvas empty while the headline promises contrasting
    // answers". The group is ONE continuous scene; its props must persist.
    // Current-beat keys still win (per-beat overrides stay possible).
    const groupFirstBeat = tl.beats[group.beatIdx];
    const sceneProps = groupFirstBeat && groupFirstBeat !== beat
        ? { ...groupFirstBeat.beat.scene, ...beat.beat.scene }
        : beat.beat.scene;
    // BUG fix (visual-audit script-data note): the cold-open chip's timestamp
    // was hardcoded ('THE TWIST · 15:08') — an on-screen promise that
    // silently desyncs when the voice pace changes. It is now DERIVED from
    // the timeline (the twist beat's own start) at draw time; the hardcoded
    // value remains only as the fallback when no twist beat exists.
    const scenePropsFinal = (() => {
        const chip = sceneProps.twistChip;
        if (!chip || !String(chip.label ?? '').includes('15:08'))
            return sceneProps;
        const tw = tl.beats.find((b) => b.beat.scene.sceneKey === 'c8-twist');
        if (!tw)
            return sceneProps;
        const mm = Math.floor(tw.startMs / 60000);
        const ss = Math.floor((tw.startMs % 60000) / 1000);
        return { ...sceneProps, twistChip: { ...chip, label: `THE TWIST \u00b7 ${mm}:${String(ss).padStart(2, '0')}` } };
    })();
    const g = {
        ctx,
        // U1 FIX (audit Part 2, flaw 20 — THE DESIGN-GRID CONTRACT, CRITICAL):
        // scenes received ctx.canvas W/H while their internals mix fixed design
        // pixels (330/340 gutters, CAPTION_ZONE_TOP 800, 168px chip rows), so
        // every canvas below 1920x1080 collapsed the layout — the 720p fast
        // path shipped stub charts (chartW = W-670), overprinted stat rows and
        // head-cropped walkers (2,904 guard violations / 1,158 critical in a
        // 30s test render). Scenes now ALWAYS draw on the 1920x1080 design
        // grid; the contain-fit scale below maps it to any output size, so
        // 720p/540p compose identically to the native 1080p cut.
        W: 1920,
        H: 1080,
        beatT: bt,
        // B18 (Visual Quality Audit — ENTRANCES STILL ON-SCREEN AT MID-SCENE):
        // the scene clock IS the beat clock now. The old g.t (= sceneT) reset
        // at every 12s-cap re-split (traced: 5738 -> 14 mid-beat), so every
        // entrance keyed on it RE-RAN mid-scene — the pie legend ghosted at
        // 55% of its beat, the +44% bar a stub at 55%, pills re-landing over
        // chart titles. beatT (t - beat.startMs) runs the whole scene run
        // continuously (traced 238 -> 13738 without a reset): entrances fire
        // ONCE, loops never snap. sceneT stays for the few callers that
        // genuinely want the re-split-local clock.
        t: bt,
        sceneT: bt + (beat.startMs - tl.beats[group.beatIdx].startMs),
        d: groupDur,
        p: (0, easing_1.clamp01)(gt / groupDur),
        beatP: (0, easing_1.clamp01)(bt / beatDur),
        s: scenePropsFinal,
        beat: beat.beat,
        beatIdx: tl.beats.indexOf(beat),
        speaking,
        wordTimes,
        wordTexts,
        gWordTimes,
        sentenceId: activeSent?.lineId,
        prevSentenceId: prevSent?.lineId,
        sentenceT: activeSent !== null ? t - activeSent.startMs : undefined,
        sentenceDurMs: activeSent ? activeSent.endMs - activeSent.startMs : undefined,
        channelName: opts.channelName,
        nextVideoTitle: opts.nextVideoTitle,
        // 100-JUDGE PANEL / Phase 4 item 4.3: the beat's chapter index — the
        // value-plane rotation's key (theme.valuePlaneFor(g.chapterIdx)).
        chapterIdx: beat.chapter,
        // REPORT-U1a: the group's content phase within its sceneKey run —
        // tripod drawers land one data block per group (build/annotate/payoff/echo).
        ...phaseFor(tl, group),
    };
    // scale context for non-1080p targets (design grid is 1920×1080)
    // R3 FIX (F33): x and y scaled INDEPENDENTLY, so any non-16:9 canvas
    // silently stretched figures and circles. Contain-fit + letterbox bars
    // (the design bleed already covers the scaled field; bars fill the rest).
    const sFit = Math.min(W / 1920, H / 1080);
    const lbOx = (W - 1920 * sFit) / 2;
    const lbOy = (H - 1080 * sFit) / 2;
    const letterboxed = Math.abs(W / H - 16 / 9) > 0.01;
    if (letterboxed) {
        ctx.fillStyle = theme_1.PALETTE.inkDeep;
        ctx.fillRect(0, 0, W, H);
    }
    const sx = sFit;
    const sy = sFit;
    ctx.save();
    if (letterboxed)
        ctx.translate(lbOx, lbOy);
    ctx.scale(sx, sy);
    // camera v2: scene-aware push/pull + consistent drift (PATCH 5)
    // P1-2: + chapter hero moves, bigText anticipation, scene exits
    // PANEL-12 / P2-2+P2-6: + exit-grammar rotation (groupIdx) and the
    // reaction-shot push (sceneKey) — both deterministic in (gt, groupDur)
    const allGroups = groupsFor(tl);
    const groupIdx = allGroups.indexOf(group);
    // U2: act-2 beats re-enter the camera on their own clock (bt = t - beat.startMs).
    const actEntryMs = beat.beat.act === 2 ? Math.max(0, t - beat.startMs) : -1;
    cameraV2(ctx, gt, groupDur, beat.beat.scene.type, beat.chapter, groupIdx, beat.beat.scene.sceneKey, groupIdx === allGroups.length - 1, actEntryMs);
    // 1-2% scale punch that decays over 160ms right after each hard cut
    // PANEL-12 / P2-3 (report §14.3): bigText and stampCard land the film's
    // loudest words — their punch amplifies 0.035 → 0.05 so the cut itself
    // carries the slam.
    // BLUEPRINT Phase 5 (report §11): scene changes become HARD CUTS with a
    // 5% punch on the new staging — the punch rises to 0.05 for EVERY scene
    // (AMP.cutPunch), because the ivory dissolve that used to carry scene
    // changes is now reserved for chapter boundaries.
    // P3 hero register: the statement slams punch at HERO.punch (0.075 —
    // 2.5x the ambient cut) — the cut itself carries the slam.
    const punchAmp = beat.beat.scene.type === 'bigText' || beat.beat.scene.type === 'stampCard'
        ? perception_1.HERO.punch
        : perception_1.AMP.cutPunch;
    const punch = (0, effects_1.scalePunch)(gt, 200, punchAmp);
    if (punch !== 1) {
        ctx.translate(960, 540);
        ctx.scale(punch, punch);
        ctx.translate(-960, -540);
    }
    // R3 FIX (F39): during a chapter-card window beatAt resolves the NEXT
    // beat, which then rendered with negative scene time at full entry-whip
    // offset — washed, half-formed frames visible around the card's edges.
    // Nothing draws beneath a card but the background (the card owns the
    // frame; the beat's real entrance starts when the card releases).
    const preEntry = bt < 0;
    const drawer = exports.SCENES[beat.beat.scene.type] ?? scenes_host_1.hostScene;
    if (!(beat.beat.scene.type in exports.SCENES) && !(unknownSceneLogged.has(beat.beat.scene.type))) {
        unknownSceneLogged.add(beat.beat.scene.type);
        console.warn(`[director] unknown scene type "${beat.beat.scene.type}" renders as hostScene`);
    }
    // BLUEPRINT Phase 4 (report §11): the TWO-FRAME CAMERA SMEAR on data
    // slams — a 45%-alpha re-draw of the scene offset 10px for the first
    // 66ms of every bigText / stampCard group: the visible two-frame
    // discontinuity the eye reflexively tracks, the cheapest impact money
    // can buy. The ghost draws UNDER the solid pass; the guard is muted
    // for the ghost so only the solid geometry is asserted. Render cost:
    // 2 scene draws on 2 frames per slam (~+1% on cuts).
    const slamGhost = (beat.beat.scene.type === 'bigText' || beat.beat.scene.type === 'stampCard') && gt < 66
        ? Math.sin((gt / 66) * Math.PI)
        : 0;
    if (slamGhost > 0.02 && !preEntry) {
        const gEnabled = collision_1.collisionGuard.enabled;
        collision_1.collisionGuard.enabled = false;
        ctx.save();
        ctx.globalAlpha = 0.45 * slamGhost;
        const gx = (groupIdx % 2 === 0 ? 1 : -1) * 10 * slamGhost;
        ctx.translate(gx, 0);
        try {
            g.chapterTone = chapterTone;
            drawer(g);
        }
        catch { /* the ghost is decorative — a throwing ghost never fails the frame */ }
        ctx.restore();
        collision_1.collisionGuard.enabled = gEnabled;
    }
    // B9 RE-SPEC: the room-family ledger resets every frame; the scene's
    // scenePlate re-declares it and the rail draws AFTER the camera restore.
    (0, theme_1.setRoomFamily)(null);
    // B-TRACK (§4.2): the room look resets to the STUDIO before every drawer
    // call — scenes-data's bg() flips it to the DATA LAB for data beats; host
    // and statement scenes keep the ivory studio.
    (0, theme_1.setRoomLook)('studio');
    // U3 (audit flaw 13): the beat's emotional tone — one keyword scan of
    // the VO, consumed by Stickman.poseAt film-wide (smile damping on
    // bad-news / tense beats, warm register kept on good news).
    (0, stickman_1.setBeatTone)((0, beat_tone_1.toneOf)(String(beat.beat.vo ?? '')));
    try {
        if (!preEntry) {
            g.chapterTone = chapterTone;
            drawer(g);
        }
    }
    catch (err) {
        // PANEL-9 R5 (silent white frames): a throwing scene used to render a
        // blank background with NO trace — in a 35,049-frame render that is a
        // silent defect shipped to YouTube. The frame still renders (a bad
        // frame beats a dead render on an 8 GB laptop), but the failure is now
        // counted, logged once per scene, and surfaced to the studio UI via
        // __sceneRenderErrors so the render summary can list them.
        // R3 FIX (F32): the dedupe key embedded t/1000, so every frame of a
        // throwing scene was a NEW entry — an unbounded log across a 35k-frame
        // render. Key by scene identity; keep the timestamp in the message.
        const sceneId = `ch${beat.chapter + 1}·${beat.beat.scene.type}`;
        const seen = exports.sceneRenderErrors.some((e) => e.scene === sceneId);
        if (!seen) {
            const msg = err instanceof Error ? err.message : String(err);
            exports.sceneRenderErrors.push({ scene: sceneId, message: `${msg} (first at ${(t / 1000).toFixed(1)}s)` });
            console.warn(`[director] scene render error (${sceneId}) first at ${(t / 1000).toFixed(1)}s:`, msg);
        }
        (0, theme_1.paintBg)(ctx, 1920, 1080, gt, chapterTone);
    }
    // 100-JUDGE PANEL / Phase 3 item 1 — THE EMITTER PARTICLE LAYER (report
    // §6 Phase 3, p.17): world atmosphere between the scene drawer and the
    // fgBokeh lens plane — heat shimmer over the datacenter, gold motes over
    // the money rooms, cold drift over the mood chapters, dust in the walk
    // scenes. Pure functions of (t, camState), per-chapter materials via
    // emitterKindFor(), the 120-particle cap structural in particles.ts.
    // Budget note (the report's own): +8-12% per-frame render cost — well
    // inside the Dell budget; statement frames (bigText/stampCard) get none,
    // the same register the fgBokeh skip uses.
    {
        const kind = (0, particles_1.emitterKindFor)(beat.beat.scene.type);
        if (kind !== 'none') {
            (0, particles_1.drawParticles)(ctx, 1920, 1080, t, kind, beat.chapter * 13 + 7);
        }
    }
    // 100-JUDGE PANEL / Phase 4 item 3 — THE COMPLEMENTARY CHAPTER ACCENT
    // (report §6 Phase 4, p.18): each chapter's FIRST group carries the
    // chapter's own accent object (gold K / coral gauge / teal racks) in the
    // room's corner at background alpha — the room change lands as a
    // narrative event alongside the deepened 15-20% washes. Background
    // plane (never guard-registered), pure function of (t, camState, tone).
    {
        const firstBeatOfChapter = tl.beats.find((b) => b.chapter === beat.chapter);
        if (firstBeatOfChapter && beat.beatIndex === firstBeatOfChapter.beatIndex) {
            // V3 PATCH (verified on the cold-open / quoteCard / twist renders): the
            // in-scene accent object drew a stray pale-gold K outline in the frame
            // corner on every chapter's first beat — readable as a rendering
            // artifact, never as design. The accent lives on the chapter card only.
            void effects_1.chapterAccent;
        }
    }
    // B19 (Visual Quality Audit — THE TEXTURE STACK NEVER COMMITS): the
    // foreground bokeh pass is CUT. The near lens plane was the audit's
    // named defect twice ("soap bubbles over data" — the panel verdict the
    // codebase already recorded once — "and are back in the render"): 18
    // soft discs at alpha 0.075-0.13 add transcode noise over every reading
    // surface and commit no depth cue. The committed depth stack is the
    // stage world's own planes + the vignette; the lens plane is gone.
    // (fgBokeh skips statement frames above — now it skips every frame.)
    ctx.restore();
    // B9 RE-SPEC (Visual Quality Audit §3.2 — FURNITURE COLLISIONS): the
    // chapter room-rail is FIXED room architecture — it draws HERE, in
    // screen space outside the camera, so its relationship to the fixed
    // watermark and the frame edges is permanent. (The camera-riding rail
    // clipped off the top edge at the raised register and slid into the
    // watermark band at the lowered drift — the audit's recurring
    // "watermark collides with the stat-chip row" class.) x >= 0.17W keeps
    // it horizontally clear of the channel lockup; see theme.drawRoomRail.
    // C3 FIX (100-JUDGE PANEL REPORT §2.3 — FIXED CHROME ON SPARSE FRAMES):
    // on frames whose registered content sits below the composition system's
    // own 18% hero floor (the cold open's first second, the chapter dividers),
    // the fixed chrome is literally the only structured content on screen —
    // it stops competing by fading to HALF ALPHA. The occupancy metric reads
    // the frame's own registered rects (the chrome registers separately, so
    // it never measures itself).
    // R3 FIX (F31): chromeA used to SNAP 0.5 <-> 1.0 in one frame when the
    // registered-area fraction crossed 0.18 — watermark, progress bar, rail
    // and chapter label all flickered together on sparse scenes near the
    // threshold. Two thresholds + a per-frame ease = no snap band.
    {
        const frac = (0, collision_1.registeredAreaFraction)(1920, 1080);
        const target = frac > 0.20 ? 1 : frac < 0.16 ? 0.5 : chromeAState;
        chromeAState += (target - chromeAState) * 0.25;
    }
    const chromeA = chromeAState;
    {
        const rf = (0, theme_1.getRoomFamily)();
        if (rf) {
            ctx.save();
            if (chromeA < 1)
                ctx.globalAlpha = chromeA;
            // G16v2 (review round 2): the label owns the top band — the room
            // rail's tag chips stacked behind the chapter-entry label pill (the
            // pixel-identical pair the reviewer caught). While the label is live,
            // the rail stands down; it returns the moment the label leaves.
            const railLabelLive = (() => {
                const ci = tl.chapters.findIndex((c) => t >= c.startMs && t < c.endMs);
                return ci > 0 && t - tl.chapters[ci].startMs < 5000 && !tl.chapterCards.some((c) => t >= c.startMs && t < c.endMs);
            })();
            // U13 (F13 — THE CHROME DIET): scenes whose OWN chrome owns the top
            // band (kicker chips, statement typography, the comment prompt) stand
            // the room rail down — fixed layers stop stacking on one frame. The
            // rail returns on every other beat.
            if (!railLabelLive && !RAIL_YIELD_TYPES.has(String(beat.beat.scene.type))) {
                // U11 (audit flaw 2 — THE RAIL DIET): the ticker chips rode every
                // frame of the film — a permanent HUD the host's raised arm
                // crossed in the opening close-up, and a chapter-specific stat set
                // pinned on screen for 20 minutes. The rail's rule + live dot stay
                // (architecture); the four stat tags ride the chapter-entry
                // window only (first 5s, same window the chapter label uses), so
                // the top band carries ONE brand voice at a time.
                const chStart = tl.chapters[beat.chapter]?.startMs ?? 0;
                // U1 companion: the rail is designed on the 1920 grid — draw it
                // through the design transform so 720p output scales it in place
                // instead of drawing it off the frame's right edge.
                ctx.save();
                if (letterboxed)
                    ctx.translate(lbOx, lbOy);
                ctx.scale(sx, sy);
                (0, theme_1.drawRoomRail)(ctx, 1920, 1080, rf, opts.channelName, { chipsLive: t - chStart >= 5000 && t - chStart < 10000 }); // REPORT-T1: rail chips start only after the chapter label retires — the entry frame carries at most two brand voices
                ctx.restore();
            }
            // P2 U12 (ONE DESIGNED ROOM PER CHAPTER FAMILY): the wall object, the
            // horizon prop and the desk surface — the fundSplit grade — land right
            // after the rail, same screen-space call site, same fixed relationship
            // to the watermark. Families without a room key (the close, the end
            // screen) keep the clean stage.
            (0, theme_1.drawChapterRoom)(ctx, 1920, 1080, rf);
            ctx.restore();
        }
    }
    // U-07 (VISUAL MARKET REVIEW — THE FOREGROUND PLANE): the near desk-edge
    // plank, screen space, IN FRONT of the scene content — the camera looks
    // OVER a desk on every frame, the third depth plane the brief's premium
    // grammar names. The band (y >= H-34) sits under every registered lane,
    // so it grounds without plating (see stage.drawForegroundPlane).
    (0, stage_1.drawForegroundPlane)(ctx, 1920, 1080);
    // BLUEPRINT Phase 5 (report §11 — the reaction close-up's CONTENT
    // RECEDE): during every reaction window the data content recedes in
    // VALUE around the host's zone (a soft radial white veil, brightest at
    // the frame edges, clear at the host) while the camera pushes 0.22-0.28
    // toward him and the face draws 1.65-1.8×. The beat reads as a true
    // close-up without moving a single content rect — the guard stays
    // exact. Pure function of the same reactionAt() clock the camera and
    // the scene drawer consume; drawn under the captions.
    //
    // 100-JUDGE PANEL REPORT (defect D1 — THE DOUBLE EXPOSURE): this block
    // used to run INSIDE the camera transform, so dofPass's blurred buffer —
    // which already contains the camera's pixels — was drawn back THROUGH
    // the same transform and scaled a second time: every reaction frame
    // shipped as a double-exposure (the twist, the paradox resolve, the
    // final takeaway — the film's three most important beats). The DOF and
    // veil now composite in SCREEN space after ctx.restore(), with the
    // subject pivot mapped through the exact camera transform
    // (translate(960+camX, 540+camY) · scale(sc) · translate(-960,-540),
    // camX = camState.dx/sc because camState publishes dx = camX·sc), and
    // the disc/veil radii tracking the push so the sharp zone stays ON the
    // face at the new close-up register.
    // 100-JUDGE VISUAL AUDIT (Fix 2): the register's value is published as
    // reactionNow so the group-exit block can yield its K-wipe while a
    // reaction is live — one transition owns the frame at a time.
    let reactionNow = 0;
    {
        // 100-JUDGE VISUAL AUDIT (Fix 2 — THE REACTION REGISTER): the reaction
        // window stacked THREE value treatments on one frame — DOF blur at full
        // strength, a 0.34 white veil, and (when the window touched the group
        // exit) the K-wipe sweep + its own ivory cap. The recapSplit twist frame
        // measured every content pixel at ~25% alpha: "a loading screen" at the
        // feed, on the film's most important beat class. One register now owns
        // the close-up: the reaction veil. DOF recedes to 0.8, the veil to 0.22
        // (still a true close-up read — the face-zone disc stays sharp), and the
        // exit K-wipe YIELDS while a reaction is live (one transition at a time).
        const rP = (0, scene_context_1.reactionAt)(beat.beat.scene.sceneKey, gt, groupDur);
        if (rP > 0.04) {
            // REPORT-U7: the pivot follows the ACTIVE window (multi-window stat
            // rooms push to the window's own subject, not the base spec's).
            const spec = (0, scene_context_1.activeReaction)(beat.beat.scene.sceneKey, gt, groupDur)
                ?? scene_context_1.REACTIONS[beat.beat.scene.sceneKey];
            const sc = effects_1.camState.scale;
            const camXs = effects_1.camState.dx / sc;
            const camYs = effects_1.camState.dy / sc;
            const px = (spec?.px ?? 960);
            const py = (spec?.py ?? 540) - 140;
            const cx = sx * (960 + camXs + sc * (px - 960));
            const cy = sy * (540 + camYs + sc * (py - 540));
            const k = sc * sx; // world→screen scale factor for the disc radii
            // 100-JUDGE PANEL / Phase 3 item 3 — DEPTH OF FIELD on the reaction
            // windows (report §6 Phase 3, p.17). The blurred world composites
            // EXCEPT the host's disc — his head zone stays sharp (the close-up
            // gains literal focus), the room behind him collapses. Strength
            // rides the same reactionAt() clock as the camera push and the
            // veil; drawn BEFORE the veil so the value recede stacks on top.
            // PLAYBOOK D2: full close-up register — the clear disc to 420px so
            // the face zone stays sharp at the 0.9-1.1 push amplitudes.
            (0, effects_1.dofPass)(ctx, W, H, rP * 0.8, { x: cx, y: cy, r: 420 * (W / 1920) * k });
            const veil = ctx.createRadialGradient(cx, cy, 340 * (W / 1920) * k, cx, cy, 1250 * (W / 1920) * k);
            veil.addColorStop(0, 'rgba(255,255,255,0)');
            veil.addColorStop(1, (0, theme_1.rgba)('#FFFFFF', 0.22 * rP));
            ctx.fillStyle = veil;
            ctx.fillRect(0, 0, W, H);
        }
        reactionNow = rP;
    }
    // P1-2 (report) + PANEL-12/P2-2: the exit/enter dissolves — grammar-aware.
    // BLUEPRINT Phase 5 (report §11): EXITS STOP LIFTING TO IVORY EVERY
    // GROUP — the ivory veil is reserved for CHAPTER BOUNDARIES (the last
    // group of a chapter) and the K-wipe; the audit read the every-group
    // dissolve as the film BLINKING every 10-20 seconds ("segment over,
    // check your phone"). Scene changes are now hard cuts carried by the
    // 5% punch + whip-truck; the camera exit grammar (lift / truck-out /
    // K-wipe rotation) still runs — motion, not veils, closes scenes.
    // ARRIVALS keep a 140ms breath at 0.10 — enough to soften the cut's
    // jaggies, small enough to read as a hard cut.
    {
        const groups = groupsFor(tl);
        const gIdx = groups.indexOf(group);
        const isFinalGroupOverlay = gIdx === groups.length - 1; // R3 (F25)
        const isChapterBoundary = gIdx === groups.length - 1 || groups[gIdx + 1]?.beatIdx !== undefined
            ? (() => {
                const nextG = groups[gIdx + 1];
                const nextBeat = tl.beats[nextG?.beatIdx ?? 0];
                return nextBeat ? nextBeat.chapter !== beat.chapter : true;
            })()
            : true;
        // R3 FIX (F28/U6): the overlay dissolve rotated on gIdx % 3 while the
        // camera exits rotated on groupIdx % 4 — on some cuts BOTH fired at
        // once (walk-out exit AND K-wipe overlay). One clock: the overlay
        // style index follows the camera's exitStyle.
        const exitStyle = ((gIdx % 4) + 4) % 4;
        let white = 0;
        // R3 FIX (F25): the boundary detector treated the last group as a
        // chapter boundary, ramping a 0.5 ivory veil in the final 420ms while
        // the global ink fade ran concurrently — muddy, milky outro frames.
        // The film's sign-off belongs to the ink fade alone.
        if (groupDur > 1400 && !isFinalGroupOverlay) {
            const exitP = (0, easing_1.clamp01)((gt - (groupDur - 420)) / 420);
            // the ivory veil ONLY at chapter boundaries (and the K-wipe close
            // keeps its reduced 0.22 breath — the sweep carries it)
            // 100-JUDGE VISUAL AUDIT (Fix 2): the exit yields to a live reaction
            // window — veil cap 0 for the non-chapter styles and NO K-wipe while
            // reactionNow > 0.04. The twist close-up never again dissolves under
            // a transition sweep.
            const reactive = reactionNow > 0.04;
            // B2a FIX (100-Judge report — WASHED TRANSITION FRAMES): the 0.5
            // chapter-boundary ivory cap dropped whole data-scene frames below
            // feed contrast (the audit's washed-transition class). Data-family
            // scenes cap the veil at 0.22 — the exit motion (the truck) still
            // reads; the frame keeps committed ink. Statement/host scenes keep
            // their caps (the slam owns those frames).
            const veilCap = (0, composition_1.familyOf)(beat.beat.scene.type) === 'data' ? 0.22 : 0.5;
            const cap = reactive ? 0
                : isChapterBoundary ? (exitStyle === 0 ? veilCap : 0.22) : exitStyle === 2 ? 0.22 : 0;
            white = Math.max(white, cap * Math.pow(exitP, 1.6));
            if (exitStyle === 2 && exitP > 0 && !reactive) {
                // the brand sweep closes a scene instead of only opening chapters
                (0, effects_1.kWipe)(ctx, W, H, exitP * 420 * 1.6, 672);
            }
        }
        const enterP = (0, easing_1.clamp01)(gt / 140);
        white = Math.max(white, 0.10 * (1 - enterP));
        if (white > 0.004) {
            ctx.save();
            ctx.globalAlpha = white;
            ctx.fillStyle = '#FFFCF4'; // warm ivory, never stark white
            ctx.fillRect(0, 0, W, H);
            ctx.restore();
        }
    }
    // P1-2 (report): per-chapter entry style on each chapter's FIRST group
    {
        const firstBeatOfChapter = tl.beats.find((b) => b.chapter === beat.chapter);
        if (firstBeatOfChapter && group.beatIdx === tl.beats.indexOf(firstBeatOfChapter)) {
            chapterEntry(ctx, W, H, gt, beat.chapter);
        }
    }
    // P1-2: publish the exact camera so the guard asserts against what the
    // pixels actually received (hero moves included)
    if (collision_1.collisionGuard.enabled)
        (0, collision_1.setGuardCamera)(effects_1.guardCamState.dx, effects_1.guardCamState.dy, effects_1.guardCamState.scale);
    // chapter card overlay (before captions so captions stay readable on top)
    for (const cc of tl.chapterCards) {
        if (t >= cc.startMs && t < cc.endMs) {
            // chapter cards intentionally cover the frame — the guard must not
            // read the covered scene content as a collision (P0-1)
            (0, collision_1.setGuardOverlay)(true);
            const cct = t - cc.startMs;
            const overall = (0, easing_1.clamp01)(t / tl.durationMs);
            // v8: the K-WIPE — the brand's own transition. A giant soft K sweeps
            // across the frame behind the card content for the first 420ms of
            // every chapter card: an owned piece of motion grammar that no
            // template video has. Cheap (one clipped drawK), deterministic.
            (0, effects_1.kWipe)(ctx, W, H, cct);
            (0, textfx_1.drawChapterCard)(ctx, W, H, cct, cc.endMs - cc.startMs, cc.index + 1, cc.title, overall, tl.chapters.length, CHAPTER_TONES[Math.min(cc.chapter, CHAPTER_TONES.length - 1)], tl.chapters[cc.chapter]?.promise ?? '');
        }
    }
    // chapter label (first seconds of each chapter, except during chapter card)
    const chIdx = tl.chapters.findIndex((c) => t >= c.startMs && t < c.endMs);
    if (chIdx >= 0) {
        const chT = t - tl.chapters[chIdx].startMs;
        const inCard = tl.chapterCards.some((c) => t >= c.startMs && t < c.endMs);
        // U5 (upgrade pack): when the beat's own staging carries a kicker chip,
        // the chapter label stands down — one brand voice in the top band.
        const beatHasKicker = Boolean(beat.beat.scene.kicker);
        // SYS-5 (visual-judgment report — HUD DENSITY ON STATEMENTS): a slam
        // frame is typography + room tone; the chapter label over a 118px
        // serif statement is chrome competing with the words. Statement beats
        // yield the label (the chapter was already named by its K-wipe card).
        const isStatementBeat = beat.beat.scene.type === 'bigText' || beat.beat.scene.type === 'stampCard';
        if (!inCard && chT < 5000 && chIdx > 0 && !beatHasKicker && !isStatementBeat) {
            // C3 FIX: the chapter label rides the sparse-frame chrome fade.
            if (chromeA < 1) {
                ctx.save();
                ctx.globalAlpha = chromeA;
                (0, textfx_1.drawChapterLabel)(ctx, W, tl.chapters[chIdx].title, chT);
                ctx.restore();
            }
            else {
                (0, textfx_1.drawChapterLabel)(ctx, W, tl.chapters[chIdx].title, chT);
            }
        }
    }
    // captions
    // v9 (report P0-2): host scenes draw a ONE-ROW pill (6-word window) — the
    // host figure lives in the lower third and a 2-row pill's top edge at
    // y≈796 used to plate his feet (defect D-02, now also prevented by the
    // raised host grounds and asserted by the collision guard).
    // PLAYBOOK D3 follow-up: splitNumbers joins the 1-row class — its
    // statement chip band (rect bottom 804) sat inside the 2-row pill's
    // camera envelope (776) on wide-caption frames; a single 6-word row
    // (top 864) clears the chip by 60px.
    const isHostScene = beat.beat.scene.type === 'host';
    // PHASE-6 (report Table 2 receipt 7): the end screen joins the 1-row
    // caption class — its SUBSCRIBE strip owns the below-pill band, and a
    // 2-row caption pill descended into it (the audit frame caught both
    // texts fighting). One row keeps the pill high; the strip keeps its band.
    // R5 (upgrade pack): every side-host staging joins the 1-row class — the
    // D-02 fix covered host/splitNumbers/endScreen only, and the 2-row pill's
    // top edge still crossed the side hosts' feet+shadow band on wide-caption
    // frames (the Magnificent Seven evidence). One row everywhere a figure
    // stands in the lower third; the caption law is unchanged otherwise.
    const ONE_ROW_TYPES = new Set([
        'host', 'splitNumbers', 'endScreen',
        'magChips', 'pieChart', 'statCards', 'barsCompare', 'oddsSpread', 'dotGrid',
        'gasPump', 'recessionGauge', 'aiDatacenter', 'kDef', 'credibilityChips',
        'trioConverge', 'fundSplit', 'chartTwin', 'chartJourney',
    ]);
    const isOneRowScene = isHostScene || ONE_ROW_TYPES.has(beat.beat.scene.type);
    // R3 FIX (F1/U2a): the brand plate drew LAST and covered the karaoke
    // captions for the film's first ~0.9s while the cold-open VO already
    // spoke — the exact dead-air window every retention study flags. The
    // plate now renders BEFORE the caption pass: the hook reads AND reads.
    // REPORT-U3 (THE BRAND PLATE RETIRES TO A CORNER BADGE): the full-frame
    // plate (a bgTop field + a centred K + the pill pair) painted OVER the
    // scene for the first ~900 ms — it erased the shock close-up that frame
    // zero now opens on (the audit's R2 finding: "a beige field, a small gold
    // K and two stat pills"). The brand mark survives 600 ms as a corner
    // glyph under the watermark rail; the hook face is never covered again.
    // (REPORT-T3 companion applied at the caption call below: the one-row
    // window widens 6 -> 7 words — the audit's churn fix.)
    const badgeA = 1 - (0, easing_1.clamp01)((t - 300) / 300);
    if (badgeA > 0.02) {
        ctx.save();
        ctx.globalAlpha = 0.75 * badgeA;
        (0, effects_1.drawK3D)(ctx, W - 170, 170, 56, 1, 0, false);
        ctx.restore();
    }
    // U1 companion (audit flaws 1/19): captions draw in DESIGN space so
    // their clearance contracts (CAPTION_ZONE_TOP, the chip lanes above the
    // pill) hold at every output size — at a 720p canvas the screen-space
    // pill top rose ~110px into the scene's chip band and plated the cold
    // open's twist chip. Same relative frame area at 1080p; scaled cleanly
    // below it.
    {
        ctx.save();
        if (letterboxed)
            ctx.translate(lbOx, lbOy);
        ctx.scale(sx, sy);
        (0, textfx_1.drawCaptions)(ctx, 1920, 1080, t, tl.captionLines, {
            mode: opts.captions,
            maxRows: isOneRowScene ? 1 : 2,
            maxWords: isOneRowScene ? 7 : 8, // REPORT-T3: 7-word one-row windows cut the pill churn ~14%
            // PHASE-0 (§7-D2): the 16:9 path opts into the caption-vs-headline
            // dedup — while a scene's serif headline is on screen, the karaoke
            // pill stands down for windows that repeat its words.
            dedup: true,
        });
        // U-02 (VFX review F-18): the echo chips draw INSIDE the design-space
        // transform (they scale with letterbox like the captions) and clamp
        // themselves above the caption band, so the karaoke pill owns its zone.
        // VISUAL-REVIEW UPGRADE (F2/U4c — THE SECOND-LAYER REVEAL): holds longer
        // than 8s gain one extra committed event — the beat's own hero stat
        // re-pops as a small gold chip in the top-right rail at 55% of the hold.
        // Benchmark: change-density (new visual information every few seconds on
        // long holds). Placement self-guards against the U7 frame ledger: if the
        // slot meets anything the scene registered, the chip is skipped — a
        // reveal never covers reading content.
        {
            const type = String(beat.beat?.scene?.type || '');
            const dur = (beat.endMs || 0) - beat.startMs;
            if (dur > 8000 && (type === 'statCards' || type === 'splitNumbers')) {
                const sceneProps = beat.beat.scene;
                const heroBig = sceneProps.cards?.[0]?.big ?? sceneProps.stats?.[0]?.big;
                if (heroBig) {
                    const layer2At = beat.startMs + dur * 0.55;
                    const dt = t - layer2At;
                    if (dt > 0 && dt < 3400) {
                        const lp = (0, easing_1.clamp01)(dt / 420);
                        const back = (pp) => { const c1 = 1.70158; const c3 = c1 + 1; return 1 + c3 * Math.pow(pp - 1, 3) + c1 * Math.pow(pp - 1, 2); };
                        const pop = dt < 220 ? back(lp) : 1;
                        const fade = dt > 3000 ? (0, easing_1.clamp01)((3400 - dt) / 400) : 1;
                        const chipText = String(heroBig);
                        ctx.save();
                        (0, theme_1.setFont)(ctx, 40, 700, theme_1.FONT_UI);
                        const cw2 = ctx.measureText(chipText).width + 74;
                        const ch2 = 62;
                        // two candidate slots (top-right rail, then low-left rail above
                        // the caption zone); the ledger picks — a slot that meets anything
                        // the scene registered is rejected, so the reveal never plates.
                        const slots = [
                            [Math.round(W / 2 - cw2 / 2), Math.round(H * 0.045)],
                            [W - 64 - cw2, Math.round(H * 0.043)],
                        ];
                        let placed2 = false;
                        let x2 = 0, y2 = 0;
                        for (const [sx2, sy2] of slots) {
                            if (!(0, collision_1.frameRectHit)(sx2, sy2, cw2, ch2, 10)) {
                                x2 = sx2;
                                y2 = sy2;
                                placed2 = true;
                                break;
                            }
                        }
                        if (placed2) {
                            ctx.globalAlpha = fade;
                            ctx.translate(x2 + cw2 / 2, y2 + ch2 / 2);
                            ctx.scale(pop, pop);
                            ctx.translate(-(x2 + cw2 / 2), -(y2 + ch2 / 2));
                            ctx.fillStyle = theme_1.PALETTE.card;
                            ctx.strokeStyle = (0, theme_1.rgba)(theme_1.PALETTE.gold, 0.6);
                            ctx.lineWidth = 2.5;
                            (0, theme_1.roundRect)(ctx, x2, y2, cw2, ch2, 16);
                            ctx.fill();
                            ctx.stroke();
                            ctx.strokeStyle = theme_1.PALETTE.gold;
                            ctx.lineWidth = 4.5;
                            ctx.beginPath();
                            ctx.moveTo(x2 + 26, y2 + 14);
                            ctx.lineTo(x2 + 26, y2 + ch2 - 14);
                            ctx.moveTo(x2 + 26, y2 + ch2 / 2);
                            ctx.lineTo(x2 + 44, y2 + 14);
                            ctx.moveTo(x2 + 34, y2 + ch2 / 2 + 3);
                            ctx.lineTo(x2 + 46, y2 + ch2 - 14);
                            ctx.stroke();
                            ctx.fillStyle = theme_1.PALETTE.goldDeep;
                            ctx.textAlign = 'left';
                            ctx.textBaseline = 'middle';
                            ctx.fillText(chipText, x2 + 58, y2 + ch2 / 2 + 1);
                        }
                        ctx.restore();
                    }
                }
            }
        }
        if (opts.captions !== 'off' && opts.echoChips !== false)
            drawEchoChips(ctx, tl, t);
        ctx.restore();
    }
    // watermark — PANEL-10 (guard v2): drawn BEFORE collectViolations so its
    // registerFixed() band is part of this frame's obstacle set (the old
    // order collected first, so the watermark could never be checked). The
    // watermark sits top-left; nothing else paints over it, so the reorder
    // has no visual effect.
    // C3 FIX: the watermark and progress bar ride the same sparse-frame fade
    // (half alpha below the 18% content floor).
    // F43 (visual-judgment report — THREE K'S ON THE LAST FRAME): the end
    // screen carried the watermark badge K + the subscribe avatar K + the
    // teaser card K. The watermark badge yields entirely on the endScreen —
    // the channel name still reads in the subscribe lockup, one K mark owns
    // the brand on the frame.
    const wmTextYield = opts.watermark
        && beat.beat.scene.type === 'divergeK' && beat.beat.scene.opening === true; // U-fix (audit flaw 2): see below
    const wmOn = opts.watermark && beat.beat.scene.type !== 'endScreen';
    if (wmOn) {
        if (chromeA < 1) {
            ctx.save();
            ctx.globalAlpha = chromeA;
            // U-fix (audit flaw 2): on the cold-open shock close-up the host's
            // head rises into the lockup's text band — the text yields to the
            // figure (the K mark stays; the rail chips carry the entry window).
            (0, textfx_1.drawWatermark)(ctx, W, opts.channelName, 0.85, wmTextYield);
            ctx.restore();
        }
        else {
            (0, textfx_1.drawWatermark)(ctx, W, opts.channelName, 0.85, wmTextYield);
        }
    }
    // progress bar + chapter ticks
    if (opts.progressBar) {
        const fracs = tl.chapters.slice(1).map((c) => c.startMs / tl.durationMs);
        if (chromeA < 1) {
            ctx.save();
            ctx.globalAlpha = chromeA;
            (0, textfx_1.drawProgressBar)(ctx, W, H, t / tl.durationMs, fracs);
            ctx.restore();
        }
        else {
            (0, textfx_1.drawProgressBar)(ctx, W, H, t / tl.durationMs, fracs);
        }
    }
    // v9 (P0-1): stash this frame's violations for the harness to read
    // (pill + fixed furniture + frame edges — guard v2, PANEL-10)
    if (collision_1.collisionGuard.enabled)
        (0, collision_1.collectViolations)();
    // v8 finishing: grain (film texture, not noise) and a bright vignette.
    // AUDIT-ROUND-2 (fix 25 — GRAIN REGISTER): the one-size 0.85 grain on
    // character frames fought the small type (the panel: "grain stops
    // fighting small type" was the demand; D4: the overlay-composite 0.85
    // was "barely perceptible" after transcode yet still textured over the
    // reading surfaces). THREE registers now: character/host frames 0.6
    // (0.85 → 0.6 — present on the figure, off the type), data-dense frames
    // 0.5 (charts/cards — texture the plate, spare the labels), statement
    // frames stay 0.3 (clean serif plates, unchanged).
    {
        // PREMIUM UPGRADE V6: GRAIN HALVED. Premium film grain runs at 0.15-0.25
        // — felt, not seen. The old 0.3-0.6 textured the figure's limbs and the
        // small type, fighting the reading surfaces. Halved across all tiers.
        // PHASE 3 VISUAL AUDIT (Fix 4 — THE TEXTURE PASS): "grain and bokeh
        // raised to transcode-visible on figure frames only." The V6 halving
        // over-corrected for the transcode: at 0.3 the host-family grain
        // measured under the codec's noise floor at the 320px feed — the
        // texture died in delivery. FIGURE frames return to 0.55 (the
        // transcode-visible register, present ON the figure where the ink
        // mass carries it), while the data (0.25) and statement (0.15)
        // registers stay put — the report's "on figure frames only": the
        // reading surfaces stay clean.
        // U11 (market review Table 5 — CALM THE REGISTER FOR THE TRANSCODE):
        // the 0.55 figure-frame tier reads premium on the render rig and as
        // MOTTLE after YouTube's re-encode on a phone OLED — the grain tiles
        // composite OVERLAY on a light ivory palette, so the codec spends bits
        // on noise the viewer reads as dirt. The review's numbers are law:
        // figure frames 0.55 → 0.22 (felt, not seen), while the 0.25 data and
        // 0.15 statement tiers STAY as the review keeps them. The texture
        // survives delivery; the reading surfaces stay clean.
        const sceneType = beat.beat.scene.type;
        // U11 register: figure 0.22 · data 0.25 · statement 0.15 (bigText and
        // stampCard are the statement family's serif plates — the 0.15 tier).
        // B7 FIX (100-JUDGE PANEL REPORT §2.2 — ROOM MUD IN THE LOWER THIRD):
        // the grain overlay was the stack's fourth whisper layer over the floor
        // band — one register down across every scene class (the texture stays;
        // the sum stops reading as a dirty lower third).
        // RETIRED (audit flaw 24 — THE NOISE-FLOOR TEXTURE STACK): three fix
        // rounds left grain at 0.08-0.12 alpha — invisible after the platform
        // transcode, pure per-pixel render cost over every reading surface,
        // and the "dirty lower third" register it was tuned against is long
        // gone. The film's depth language is the stage world + the vignette
        // (both structural); the noise layer goes. Nothing else in the stack
        // changes.
        void sceneType;
    }
    // B15 (MINT MONOTONY): the mint rooms carry the mud complaint — the
    // vignette's edge ring over the sage wash grey-greened the lower third.
    // Mint chapters run a lighter edge (0.30 -> 0.22); the gold/coral rooms
    // keep the full cinematic focus.
    // B6 (market review): the 0.42 corner constant dries the light palette
    // into the grey-sage fog after the transcode; strengths step down with it
    // (mint 0.22 → 0.16, gold/coral 0.30 → 0.22) — the cinematic focus read
    // survives, the mottling does not.
    (0, effects_1.lightVignette)(ctx, W, H, [0, 1, 4, 5, 6, 7].includes(beat.chapter) ? 0.13 : 0.17); // A9
    // global fades: from the brand plate at start, to ink at end
    // P1-8 (report §12.8): the cold-open white fade 600ms → 180ms.
    // V2 FIX (market review §2.2): the opening veil carried the gold K mark.
    // U-14 (VISUAL MARKET REVIEW — FRAME ZERO IS THE BRAND): the veil rose
    // from dead INK — the feed's first frame was a dark letterform plate,
    // off-brand for the ivory film and weaker than the film's own thumbnail
    // (B-18). Frame zero is now the film's light plate: the ivory field, the
    // gold K mark, and the two-number hook the script opens on — the
    // thumbnail-grade image the feed tests reward. The CLOSE keeps the ink
    // fade (the film ends to black, the standard sign-off).
    // U11 (feed-scale identity pack): the brand plate holds SOLID through the
    // feed's first 600ms and releases over the next 300 — a hold-then-release
    // (the old linear ramp read as a half-ghost double-exposure mid-ramp).
    // R3 (F1): the brand plate moved ABOVE the caption pass (see captions
    // section) — the fadeOut ink keeps the final word.
    const fadeOut = (0, easing_1.clamp01)((t - (tl.durationMs - 1100)) / 1100);
    if (fadeOut > 0.001) {
        ctx.fillStyle = (0, theme_1.rgba)(theme_1.PALETTE.ink, fadeOut);
        ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
}
/** Draws a nice idle frame for the UI preview before timeline exists. */
function drawIdleFrame(ctx, tMs, channelName) {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const sx = W / 1920;
    const sy = H / 1080;
    // v3: no camera on the idle frame — reset the parallax state so the
    // preview doesn't inherit a stale transform from the last drawFrame
    effects_1.camState.dx = 0;
    effects_1.camState.dy = 0;
    effects_1.camState.scale = 1;
    ctx.save();
    ctx.scale(sx, sy);
    (0, theme_1.paintBg)(ctx, 1920, 1080, tMs);
    (0, effects_1.bokehField)(ctx, 1920, 1080, tMs, { intensity: 1, seed: 5, gold: 0.55 });
    ctx.restore();
    // title
    ctx.save();
    ctx.scale(sx, sy);
    ctx.textAlign = 'center';
    ctx.fillStyle = theme_1.PALETTE.ink;
    ctx.font = `700 76px ${theme_1.FONT_DISPLAY}`;
    ctx.fillText('The K-Shaped Economy', 960, 420);
    ctx.font = `600 40px ${theme_1.FONT_UI}`;
    ctx.fillStyle = theme_1.PALETTE.inkSoft;
    ctx.fillText('market record highs · consumer confidence at 2022 lows', 960, 500);
    ctx.fillStyle = theme_1.PALETTE.goldDeep;
    ctx.font = `600 30px ${theme_1.FONT_UI}`;
    ctx.fillText(channelName.toUpperCase() + ' · VIDEO STUDIO', 960, 940);
    ctx.restore();
    void H;
    void W;
    void easing_1.easeOutCubic;
}
// ── P2 (Visual Verdict report — THE ANCHOR-ROTATION LINT) ───────────────────
// Staging variety is a retention law: no more than 2 consecutive beats with
// the same anchor (character-led vs data-led) and no more than 2 consecutive
// beats on the same staging pattern (scene type). The lint walks the flat
// beat sequence, classifies each beat by its scene type, and reports every
// run of 3+ that would train the viewer that "the next 10 seconds look like
// the last". The render harness prints the result on every run.
const ANCHOR_CHARACTER_LED = new Set([
    'host', 'channelIntro', 'divergeK', 'ownerWorker', 'stampCard',
    'quoteCard', 'commentPrompt', 'endScreen', 'takeaways',
]);
function anchorRotationViolations(tl) {
    const out = [];
    const runs = [];
    for (const b of tl.beats) {
        const s = b.beat.scene;
        const key = s.sceneKey ?? s.type;
        const last = runs[runs.length - 1];
        if (last && last.key === key)
            last.len += 1;
        else
            runs.push({ key, type: s.type, len: 1 });
    }
    let i = 0;
    while (i < runs.length) {
        const cls = (r) => ANCHOR_CHARACTER_LED.has(r.type) ? 'character' : 'data';
        // anchor run: consecutive stagings of the same class
        let j = i;
        while (j + 1 < runs.length && cls(runs[j + 1]) === cls(runs[i]))
            j++;
        const anchorLen = j - i + 1;
        if (anchorLen > 2) {
            out.push({ sceneKey: runs[i].key, sceneType: runs[i].type, kind: 'anchor', runLen: anchorLen });
        }
        // pattern run: consecutive stagings of the same TYPE
        let k = i;
        while (k + 1 < runs.length && runs[k + 1].type === runs[i].type)
            k++;
        const patternLen = k - i + 1;
        if (patternLen > 2) {
            out.push({ sceneKey: runs[i].key, sceneType: runs[i].type, kind: 'pattern', runLen: patternLen });
        }
        i = Math.max(j, k) + 1;
    }
    return out;
}
