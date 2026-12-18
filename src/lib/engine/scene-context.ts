/** Shared scene drawing context. */
import { BeatSpec } from './script-data';
import { window4 } from './easing';
import { AMP } from './perception';

export interface SceneCtx {
  ctx: CanvasRenderingContext2D;
  W: number;
  H: number;
  /** ms since the start of this beat */
  beatT: number;
  /** ms since the start of the scene group (beats sharing sceneKey) */
  t: number;
  /** PHASE-4 (report §11 Phase 4): ms since the start of the sceneKey run
   *  (every beat sharing this sceneKey, from its first beat). The 12s cap
   *  re-splits long runs into new groups whose gt resets by design (camera,
   *  exit, bokeh machinery) — entrance alphas keyed to the group clock
   *  replayed the host's fade mid-scene at every such seam. The scene clock
   *  never resets inside the run: a character arrives ONCE per scene. */
  sceneT: number;
  /** scene group duration ms */
  d: number;
  /** scene group progress 0..1 */
  p: number;
  /** current beat progress 0..1 */
  beatP: number;
  /** current beat's scene props */
  s: Record<string, any>;
  beat: BeatSpec;
  /** A1/U-02 (visual review round 3): the beat's absolute index in the
   *  timeline — the journey composition rotation's key. A hash of the VO
   *  can collide across consecutive beats (the ch4 wall all landed on one
   *  composition); the beat index guarantees the rotation cycles. */
  beatIdx: number;
  speaking: boolean;
  /** word onset times local to the beat (ms) */
  wordTimes: number[];
  /** 100-JUDGE AUDIT (Part 8.2): the word TEXTS aligned 1:1 with wordTimes
   *  (same filter, same order) — the viseme estimator consumes the pair to
   *  shape the mouth per the active word. Beat-local, like wordTimes. */
  wordTexts: string[];
  /** P1-6 (report §12.6): word onset times local to the SCENE GROUP (ms) —
   *  the same onsets as wordTimes, in the g.t clock that poseAt consumes. */
  gWordTimes: number[];
  /** P1-6: the film-wide sentence currently being spoken (or last started):
   *  its manifest line id, the previous sentence's id, and ms since it began.
   *  poseAt keys the talk cycle to SENTENCES, not the wall clock. */
  sentenceId?: string;
  prevSentenceId?: string;
  sentenceT?: number;
  /** P2 U14: the active sentence's total duration — the long-hold
   *  interrupt's key (sentences >= 3.2s in chapters 1-3 fire the take). */
  sentenceDurMs?: number;
  channelName: string;
  nextVideoTitle: string;
  /** v8: this chapter's ambient wash tone (the chapter color journey).
   *  Scenes pass this to paintBg() so a 20-minute film travels through
   *  color instead of one flat white. Optional for backward compat. */
  chapterTone?: 'up' | 'down' | 'gold' | 'neutral';
  /** 100-JUDGE PANEL / Phase 4 item 4.3 — the beat's chapter index (0-based).
   *  The value-plane rotation keys to it (theme.valuePlaneFor), so a scene's
   *  material alternates with the chapter rhythm without per-beat script
   *  changes. */
  chapterIdx: number;
  /** REPORT-U1a (audit Part 3 upgrade 1 — CONTENT PHASES): the group's
   *  position inside its sceneKey run, mapped to a named content phase.
   *  Long tripod stages (chartJourney / recessionGauge / oddsSpread /
   *  fundSplit / aiDatacenter) branch on this so the image ADVANCES with
   *  the script instead of re-rendering one layout under caption churn:
   *  build = establish, annotate = land one data block, payoff = the beat's
   *  punch state, echo = a final content reframe. Short runs stay 'build'. */
  phase: 'build' | 'annotate' | 'payoff' | 'echo';
  /** REPORT-U1a: the group's 0-based index within its sceneKey run —
   *  drawers use it to pick WHICH annotation / stat block the current
   *  group owns. */
  phaseIdx: number;
}

export type SceneDrawer = (g: SceneCtx) => void;

// ── PHASE-0 (panel report §7-D2): the caption-vs-headline dedup registry ────
// The scene drawer DECLARES the big on-screen headline text the moment it
// draws it (hostSceneV2); drawCaptions consults this registry and stands
// down for any karaoke window whose words already sit on screen in the
// serif. The director resets the registry per frame, so a headline only
// ever suppresses captions on ITS OWN frame — scrub-safe, deterministic.
const DEDUP_THRESHOLD = 0.6; // ≥60% of the window's words on screen = duplicate

let headlineWords: string[] = [];

// J2 (visual review — THE ECHOED CHIP): the dedup compared the caption only
// against the CURRENT frame's declared headline — a caption echoing a chip
// that had already left the screen ("Same country Same year" under the
// "TWO COMPLETELY DIFFERENT STORIES." chip) passed the gate. A recent
// history (30s, pruned per declaration) lets the gate also stand down on
// captions that echo a RECENT chip, at a stricter 0.85 overlap so real
// narration never gets suppressed.
const RECENT_HEADLINE_MS = 30000;
const RECENT_THRESHOLD = 0.85;
const recentHeadlines: Array<{ words: string[]; until: number }> = [];

export function declareRecentHeadline(text: string, tMs: number): void {
  const words = text.split(/\s+/).map(normWord).filter(Boolean);
  if (!words.length) return;
  recentHeadlines.push({ words, until: tMs + RECENT_HEADLINE_MS });
  while (recentHeadlines.length && recentHeadlines[0].until < tMs) recentHeadlines.shift();
}

const normWord = (w: string): string => w.toLowerCase().replace(/[^a-z0-9%]/g, '');

export function resetHeadlineDedup(): void {
  headlineWords = [];
}

export function declareOnScreenHeadline(text: string): void {
  const words = text.split(/\s+/).map(normWord).filter(Boolean);
  if (words.length) headlineWords = words;
}

/** U-06/FL-11 (visual review): the declared headline's word count — the
 *  caption dedup gate lowers its floor for SHORT declared mottos (the
 *  scene's own slogan line), which share too few words with the caption
 *  window for the strict 0.9 long-headline rule to ever fire. */
export function declaredHeadlineWords(): number {
  return headlineWords.length;
}

export function captionDuplicatesHeadline(windowWords: string[], tMs?: number): boolean {
  const wsIn = windowWords.map(normWord).filter(Boolean);
  if (!wsIn.length) return false;
  // J2: the recent-chip pass (stricter overlap) runs first — a caption that
  // echoes a chip from the last 30s stands down even if the chip is gone.
  if (tMs !== undefined && recentHeadlines.length) {
    for (const rh of recentHeadlines) {
      if (rh.until < tMs) continue;
      const head = new Set(rh.words);
      let hits = 0;
      for (const w of wsIn) if (head.has(w)) hits++;
      if (hits / wsIn.length >= RECENT_THRESHOLD) return true;
    }
  }
  if (!headlineWords.length) return false;
  const ws = wsIn;
  const head = new Set(headlineWords);
  let hits = 0;
  for (const w of ws) if (head.has(w)) hits++;
  return hits / ws.length >= DEDUP_THRESHOLD;
}

// ── PANEL-12 / P2-6 (report §14.6): REACTION SHOTS ───────────────────────────
// The missing emotional grammar: three held-expression beats per film — on
// the twist (c8-fund), the paradox resolve (c7-paradox) and the final
// takeaway (c9-three). The camera pushes toward the host's head zone while
// faceScale renders at 1.4 and the talk envelope pauses. Keyed by sceneKey
// (NOT type — the takeaways chapters have four groups and only the payoff
// one gets the beat).
//
// `amp` is the camera push (calibrated per scene so the collision guard's
// exact-camera pass stays clean — see the tuning notes in director.ts).
// `px/py` is the push pivot: the host's chest zone, chosen so the head
// RISES into frame while the feet stay clear of the caption band.
export interface ReactionWindow {
  atFrac: number;
  durMs: number;
  amp: number;
  px: number;
  py: number;
}
export interface ReactionSpec {
  atFrac: number;
  durMs: number;
  amp: number;
  px: number;
  py: number;
  /** REPORT-U7: extra reaction windows for long stat-room beats. Each
   *  window fires its own camera push on the SAME clock grammar as the
   *  base spec; the interrupt scheduler sees them all through reactionAt().
   *  The audit's stat-room law: a designed event every <= 12 s. */
  windows?: ReactionWindow[];
}
export const REACTIONS: Record<string, ReactionSpec> = {
  // BLUEPRINT Phase 1+5 (report Table 7 + §11 Phase 5): the reaction
  // register rises from the 0.05-0.10 nudge ("a nudge, not a beat") to
  // the panel's numbers — paradox 0.22, fund (the twist) 0.28, three
  // 0.24 — and the windows tighten 2000 -> 1200ms ("a beat, not a
  // hold"). The scenes reframe their content during the window (content
  // recedes while the host comes forward), so the wide reading columns
  // no longer fight the push — see the scene drawers' reaction staging.
  'c7-paradox': { atFrac: 0.3, durMs: AMP.reactionWindowMs, amp: AMP.reactionAmp.paradox, px: 350, py: 550 },
  // P0-3 (audit Table 2): the twist reaction pivots ON the re-staged host
  // (x=1650, head breaking the 493 wall) — px 1700 keeps his whole envelope
  // inside the frame through the full 0.55 push (right edge 1842 → 1909).
  // CONTACT VERB edition: the host re-staged to x=1395 (hand braced ON the
  // 493 wall at 1350) — the pivot follows him (px 1420) so the twist
  // close-up frames host-braced-against-the-wall, hand planted.
  'c8-fund': { atFrac: 0.42, durMs: AMP.reactionWindowMs, amp: AMP.reactionAmp.fund, px: 1420, py: 560,
    windows: [{ atFrac: 0.75, durMs: AMP.reactionWindowMs, amp: 0.15, px: 1420, py: 560 }] }, // VFXW2-F40B-FUNDWIN: a late state change inside the 43s hold
  'c9-three': { atFrac: 0.4, durMs: AMP.reactionWindowMs, amp: AMP.reactionAmp.three, px: 500, py: 560 },
  // U8 (audit flaw 22 — THE EMOTION BUDGET): three reaction windows in
  // 19.9 minutes shipped long parked-page stretches. Two more windows join
  // at the NUDDLE register (amp ~0.15 vs the twist's 0.4): the record-high
  // numbers beat (c3-twin) and the debt-cards beat (c7-debt) — the film's
  // emotional peaks now land a camera answer every ~4 minutes. Pivots sit
  // on each scene's staged host chest (chartTwin host x1672/H0.66; the
  // debt cards' presenter column), and the interrupt scheduler yields to
  // these windows, so the two systems never stack.
  'c3-twin': { atFrac: 0.35, durMs: AMP.reactionWindowMs, amp: 0.15, px: 1699, py: 570 }, // pivot follows the U4 park (1699)
  // REPORT-U7 (Visual Audit upgrade plan — STAT-ROOM EVENT SCHEDULER): the
  // four long stat rooms take multi-window reaction schedules so a camera
  // answer lands every <= 12 s (the audit's benchmark law). Amplitudes ride
  // the NUDDLE register (0.15-0.2) — a designed beat, never a second twist.
  'c5-gauge': {
    atFrac: 0.12, durMs: AMP.reactionWindowMs, amp: 0.16, px: 960, py: 640,
    windows: [
      { atFrac: 0.42, durMs: AMP.reactionWindowMs, amp: 0.16, px: 960, py: 640 },  // Zandi's quote answers the dial
      { atFrac: 0.74, durMs: AMP.reactionWindowMs, amp: 0.20, px: 960, py: 640 },  // the 48% coin-flip reveal
    ],
  },
  'c6-ai': { atFrac: 0.30, durMs: AMP.reactionWindowMs, amp: 0.18, px: 700, py: 330,
    windows: [{ atFrac: 0.72, durMs: AMP.reactionWindowMs, amp: 0.15, px: 700, py: 330 }] }, // VFXW2-F32-AIWIN: a late reframe inside the 50.6s hold
  'c8-odds': { atFrac: 0.52, durMs: AMP.reactionWindowMs, amp: 0.18, px: 1230, py: 640,
    windows: [{ atFrac: 0.82, durMs: AMP.reactionWindowMs, amp: 0.15, px: 1230, py: 640 }] }, // VFXW2-F40-ODDSWIN: a late reframe after the inset
  'c7-debt': { atFrac: 0.4, durMs: AMP.reactionWindowMs, amp: 0.15, px: 1500, py: 560 },
  // VFXW2-F1: a designed camera beat inside the 18.9s cold open —
  // 8.2-18.9s held one presenting pose on a formed K (the Sprouts/After
  // Skool hook grammar: a new reveal every 3-5s in the first 30s).
  'c1-k-open': { atFrac: 0.55, durMs: AMP.reactionWindowMs, amp: 0.18, px: 960, py: 560 },
  // VFXU15-REACTIONS: the film's three longest beats had no designed
  // camera event — NUDDLE-register windows so the monologue gets a beat.
  // Pivots sit on each scene's staged host: barsCompare host x=196,
  // gasPump pump face (960, ~470), trioConverge host column x=1590.
  'c3-russell': { atFrac: 0.4, durMs: AMP.reactionWindowMs, amp: 0.15, px: 340, py: 560,
    windows: [{ atFrac: 0.78, durMs: AMP.reactionWindowMs, amp: 0.15, px: 340, py: 560 }] },
  'c5-pump': { atFrac: 0.45, durMs: AMP.reactionWindowMs, amp: 0.15, px: 960, py: 470 },
  'c4-trio': { atFrac: 0.38, durMs: AMP.reactionWindowMs, amp: 0.15, px: 1520, py: 560 },
  // G2 (visual review — THE EMOTION BUDGET IN THE MIDDLE): the film's
  // longest stretch without a designed camera beat ran 12:00-14:55
  // (chapter 5's bottom-of-the-K data runs). The anxiety strip (the
  // chapter's emotional peak — job-security confidence at a 2008-09 low)
  // takes two NUDDLE windows: the camera answers the data at the strip's
  // build and again at its payoff.
  'c7-anxiety': { atFrac: 0.32, durMs: AMP.reactionWindowMs, amp: 0.16, px: 1520, py: 560,
    windows: [{ atFrac: 0.68, durMs: AMP.reactionWindowMs, amp: 0.18, px: 1520, py: 560 }] },
};

/**
 * The reaction envelope 0..1 for this frame — a pure function of
 * (sceneKey, group time, group duration), so the camera push in
 * director.cameraV2 and the face/talk changes in the scene drawer key off
 * the SAME clock and can never drift apart. 320ms ease in / hold / 320ms
 * ease out; the window clamps to stay inside the group.
 */
function window4At(gt: number, d: number, atFrac: number, durMs: number): { p: number; start: number; dur: number } {
  const dur = Math.min(durMs, Math.max(900, d * 0.3));
  let start = Math.max(1400, d * atFrac);
  start = Math.min(start, Math.max(800, d - dur - 250));
  return { p: window4(gt, start, start + 320, start + dur - 320, start + dur), start, dur };
}

export function reactionAt(sceneKey: string, gt: number, d: number): number {
  const spec = REACTIONS[sceneKey];
  if (!spec) return 0;
  const base = window4At(gt, d, spec.atFrac, spec.durMs);
  let p = base.p;
  for (const w of spec.windows ?? []) {
    const wp = window4At(gt, d, w.atFrac, w.durMs).p;
    p = Math.max(p, wp);
  }
  return p;
}

/**
 * REPORT-U7 — the ACTIVE reaction window (or null): the director's
 * close-up block reads the pivot (px/py) and amplitude from the window
 * that is live at gt, so multi-window stat rooms push to the RIGHT
 * subject in each window (gauge needle -> 48% pill -> ...).
 */
export function activeReaction(sceneKey: string, gt: number, d: number): { amp: number; px: number; py: number } | null {
  const spec = REACTIONS[sceneKey];
  if (!spec) return null;
  const base = window4At(gt, d, spec.atFrac, spec.durMs);
  if (base.p > 0.01) return { amp: spec.amp, px: spec.px, py: spec.py };
  for (const w of spec.windows ?? []) {
    const wp = window4At(gt, d, w.atFrac, w.durMs);
    if (wp.p > 0.01) return { amp: w.amp, px: w.px, py: w.py };
  }
  return null;
}

/**
 * U-04 (VFX review F-22): the VO cite clock — the group-clock ms when the
 * beat's narration first speaks a token matching `token` (a pill label or
 * a gauge value). Matching: the token's first alpha run must prefix a
 * spoken word ('low' matches 'low-23,000s'), else the token's first digit
 * run must appear inside a spoken word ('17' matches 'peak +17%'). Returns
 * undefined when the narration never says it — callers keep their legacy
 * clock, so no call site can regress.
 */
export function citeGroupTimeFor(token: string, g: Pick<SceneCtx, 'wordTexts' | 'gWordTimes'>): number | undefined {
  const texts = g.wordTexts ?? [];
  const times = g.gWordTimes ?? [];
  const alpha = token.toLowerCase().match(/[a-z]+/);
  const digit = token.match(/\d[\d,.]*/);
  for (let i = 0; i < texts.length && i < times.length; i++) {
    const wt = texts[i].toLowerCase();
    if (alpha && wt.startsWith(alpha[0])) return times[i];
  }
  for (let i = 0; i < texts.length && i < times.length; i++) {
    if (digit && texts[i].includes(digit[0].replace(/,/g, '').replace(/\./g, ''))) return times[i];
  }
  return undefined;
}

/**
 * 100-JUDGE PANEL / Phase 1 item 3 — TAKE GRAMMAR (report §6 Phase 1):
 * the reaction window's absolute start time on the SAME clock
 * reactionAt() consumes — so the take() helper (the 2-frame hold +
 * 20% overshoot + blink + double-bounce) can fire at the window's own
 * start and the two envelopes can never drift apart. Returns -1 when
 * the scene has no reaction window (the caller skips the take).
 */
export function reactionStart(sceneKey: string, gt: number, d: number): number {
  const spec = REACTIONS[sceneKey];
  if (!spec) return -1;
  const base = window4At(gt, d, spec.atFrac, spec.durMs);
  if (gt >= base.start && gt <= base.start + base.dur) return base.start;
  for (const w of spec.windows ?? []) {
    const wp = window4At(gt, d, w.atFrac, w.durMs);
    if (gt >= wp.start && gt <= wp.start + wp.dur) return wp.start;
  }
  return -1;
}
