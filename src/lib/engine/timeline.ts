/**
 * Timeline builder — turns the script + audio manifest into a frame-accurate
 * edit decision list: beats, chapter cards, caption lines, VO intervals.
 */

import { BeatSpec, ChapterSpec, SCRIPT } from './script-data';
import { splitSentences } from './easing';
import { CaptionLine } from './textfx';
import { BeatRetention, beatRetention } from './analytics';

export interface SentenceSeg {
  lineId: string;
  /** absolute ms in the final video */
  startMs: number;
  audioDurMs: number;
  /** word timings relative to sentence start (ms) */
  words: { t: number; d: number; w: string }[];
  text: string;
}

export interface TimelineBeat {
  chapter: number;
  chapterTitle: string;
  beatIndex: number;
  beat: BeatSpec;
  startMs: number;
  endMs: number;
  sentences: SentenceSeg[];
  /** local ms when speech is active */
  speakStartMs: number;
  speakEndMs: number;
  /** v6 (audit P2-3): measured audience retention for this beat, logged
   *  back from YouTube Studio by scripts/ingest-analytics.mjs. Present
   *  only after a retention CSV has been ingested. */
  retention?: BeatRetention;
}

export interface Timeline {
  durationMs: number;
  fps: number;
  totalFrames: number;
  beats: TimelineBeat[];
  chapterCards: { startMs: number; endMs: number; index: number; title: string; chapter: number }[];
  chapters: { index: number; title: string; promise?: string; startMs: number; endMs: number }[];
  captionLines: CaptionLine[];
  voIntervals: { start: number; end: number }[];
  /** v2 (PATCH 7/8): ms of every hard cut = start of each scene group.
   *  Used by the mixer to place whoosh transitions. */
  cutTimes: number[];
  /** v2 (PATCH 7/8): ms 1.4s after each data scene starts — when counters
   *  finish easing. Used by the mixer to place confirmation dings. */
  dataDingTimes: number[];
  /** v8 (panel P0-5): dramatic-silence windows — beats flagged `dropOut`
   *  get ~1.2s where the BGM ducks to near-zero right before the payoff
   *  line lands. Silence is the loudest VFX in a 20-minute underscored
   *  film; the mix never went quiet once before this. */
  silenceWindows: { start: number; end: number }[];
}

export interface AudioManifestEntry {
  key: string;
  durationMs: number;
  words: { t: number; d: number; w: string }[];
}

export interface AudioManifest {
  lines: Record<string, AudioManifestEntry>;
}

const SENTENCE_GAP = 110;
const BEAT_LEAD_IN = 70;
// v2 (PATCH 8): 1250ms hid the host while the next VO had already started —
// words with no face. 900ms + the built-in 380ms fade keeps the pace up and
// the presenter visible sooner.
const CHAPTER_CARD_DUR = 1500; // U4 (upgrade pack): the divider's full choreography needs the dwell
const END_SCREEN_HOLD = 6500;

/**
 * v3 (panel P0-6) — punctuation-aware pause after a sentence (ms).
 * SENTENCE_GAP was a constant 110ms; real narrators breathe. A full stop
 * gets a real breath, a clause half a beat, and dramatic landings (the
 * twist, the paradox line) get a held beat before the payoff. Deterministic.
 */
export function gapAfter(sentence: string): number {
  const s = sentence.replace(/[""''\u201d\u2019]+$/u, '').trim();
  let gap = 110; // base inter-sentence gap (v2 behaviour)
  if (/[.!?]/.test(s.slice(-2))) {
    gap += 260; // full stop: a real breath
  } else if (/[,;:\u2014\u2013]/.test(s.slice(-2))) {
    gap += 90; // clause: half a beat
  }
  // dramatic landings: the lines the script built for payoff
  if (
    /[.!?]$/.test(s) &&
    /\b(twist|stark|paradox|record|ever|know|behind|hanging|flip)\b/i.test(s)
  ) {
    gap += 240;
  }
  return gap;
}

export function buildTimeline(manifest: AudioManifest, fps: number): Timeline {
  const beats: TimelineBeat[] = [];
  const chapterCards: Timeline['chapterCards'] = [];
  const captionLines: CaptionLine[] = [];
  const voIntervals: { start: number; end: number }[] = [];

  let now = 0;
  SCRIPT.forEach((chapter: ChapterSpec, ci: number) => {
    const startOfChapter = now;
    if (ci > 0) {
      chapterCards.push({
        startMs: now,
        endMs: now + CHAPTER_CARD_DUR,
        index: ci,
        title: chapter.title,
        chapter: ci,
      });
      now += CHAPTER_CARD_DUR;
    }
    chapter.beats.forEach((beat: BeatSpec, bi: number) => {
      const sentences: SentenceSeg[] = [];
      // v3 (panel P0-6): the split chunks were computed then discarded — they
      // align with sentIdxs (both come from the same upstream split that
      // produced the TTS cache keys `${ci}-${bi}-${si}`) and now drive the
      // punctuation-aware gaps.
      // R3 FIX (F36 — the dead gap system): chunks were the VO split on
      // newlines, but the TTS manifest indexes SENTENCES — chunks[si] was
      // undefined past the first newline-free sentence, so nearly every
      // mid-beat gap collapsed to the flat 110ms and the script's designed
      // breathing (full stops, dramatic landings) never fired. Split with
      // the SAME sentence splitter the manifest pipeline uses.
      const chunks = splitSentences(beat.vo)
        .map((sx) => sx.trim())
        .filter(Boolean);
      // sentence segmentation happens upstream (client sends per-sentence ids);
      // here we discover them from the manifest by beat-prefixed ids.
      const prefix = `${ci}-${bi}-`;
      const sentIdxs: number[] = [];
      let k = 0;
      while (manifest.lines[`${prefix}${k}`]) {
        sentIdxs.push(k);
        k++;
      }
      let local = BEAT_LEAD_IN;
      let lastGap = SENTENCE_GAP;
      for (const si of sentIdxs) {
        const entry = manifest.lines[`${prefix}${si}`];
        sentences.push({
          lineId: `${prefix}${si}`,
          startMs: now + local,
          audioDurMs: entry.durationMs,
          words: entry.words,
          // R3 FIX (F38): sentence text was dropped — downstream consumers
          // (pose solver, dedup, novelty audit) got blank strings.
          text: chunks[si] ?? '',
        });
        const gap = chunks[si] !== undefined ? gapAfter(chunks[si]) : SENTENCE_GAP;
        lastGap = gap;
        local += entry.durationMs + gap;
      }
      const speakDur = Math.max(0, local - BEAT_LEAD_IN - lastGap);
      const pause = beat.pauseAfter ?? 350;
      const isEndScreen = beat.scene.type === 'endScreen';
      // R3 FIX (F37): no minimum meant a cache-miss beat collapsed to
      // ~420ms — a flash cut with no captions. 2200ms floors a readable
      // beat; the end screen keeps its own hold.
      const beatDur = Math.max(
        BEAT_LEAD_IN + speakDur + pause + (isEndScreen ? END_SCREEN_HOLD : 0),
        isEndScreen ? END_SCREEN_HOLD : 2200,
      );
      beats.push({
        chapter: ci,
        chapterTitle: chapter.title,
        beatIndex: bi,
        beat,
        startMs: now,
        endMs: now + beatDur,
        sentences,
        speakStartMs: BEAT_LEAD_IN,
        speakEndMs: BEAT_LEAD_IN + speakDur,
        // v6 (audit P2-3): measured retention rides on the beat, so the
        // studio (and any render-time tooling) can see where viewers left
        retention: beatRetention(chapter.id, bi),
      });
      if (sentences.length) {
        voIntervals.push({ start: now + BEAT_LEAD_IN, end: now + BEAT_LEAD_IN + speakDur });
        for (const s of sentences) {
          captionLines.push({
            start: s.startMs,
            end: s.startMs + s.audioDurMs,
            words: s.words.map((w) => ({ t: s.startMs + w.t, d: w.d, w: w.w })),
          });
        }
      }
      now += beatDur;
    });
  });

  // ── Visual-review upgrade U2 (retention pacing — THE ACT SPLITTER) ────
  // The measured defect (A1): 24 of 56 beats hold ONE staging over 22 s —
  // the worst three run 44-57 s (aiDatacenter 56.9 s, oddsSpread 50.9 s,
  // fundSplit 44.0 s) — while the retention bar re-hooks every 10-20 s.
  // Fix: any beat longer than MAX_ACT_MS with 2+ sentences splits at the
  // sentence seam nearest its midpoint into ACT 1 / ACT 2 of the SAME
  // continuous scene (same sceneKey — no hard cut, no audio re-cut: the
  // voiceover plays exactly as synthesized, so the film keeps its full
  // length and language). Act 2 is a real beat boundary, so the director
  // fires its act-entry camera move (director.ts), and drawers can read
  // g.beat.act === 2 for a sub-scene state. Deterministic: pure function
  // of the sentence clock. Duration is unchanged (19.83 min in, 19.83 out).
  const MAX_ACT_MS = 22000;
  {
    const splitBeats: typeof beats = [];
    for (const b of beats) {
      const dur = b.endMs - b.startMs;
      if (dur <= MAX_ACT_MS || b.sentences.length < 2) {
        splitBeats.push(b);
        continue;
      }
      const mid = b.startMs + dur / 2;
      let best = 1;
      for (let i2 = 1; i2 < b.sentences.length; i2++) {
        if (Math.abs(b.sentences[i2].startMs - mid) < Math.abs(b.sentences[best].startMs - mid)) best = i2;
      }
      const a1 = b.sentences.slice(0, best);
      const a2 = b.sentences.slice(best);
      if (!a1.length || !a2.length) {
        splitBeats.push(b);
        continue;
      }
      const splitMs = a2[0].startMs;
      const lastA1 = a1[a1.length - 1];
      const lastA2 = a2[a2.length - 1];
      splitBeats.push({
        ...b,
        endMs: splitMs,
        sentences: a1,
        speakStartMs: b.speakStartMs,
        speakEndMs: Math.max(b.speakStartMs, lastA1.startMs + lastA1.audioDurMs - b.startMs),
        beat: { ...b.beat, act: 1 },
      });
      splitBeats.push({
        ...b,
        startMs: splitMs,
        sentences: a2,
        // act 2's speech clock is relative to ITS start: clamp the lead-in
        // to the first sentence's own offset (the seam lands mid-speech of
        // the original beat by construction — the seam IS a sentence start).
        speakStartMs: Math.max(0, a2[0].startMs - splitMs),
        speakEndMs: Math.max(a2[0].startMs - splitMs, lastA2.startMs + lastA2.audioDurMs - splitMs),
        beat: { ...b.beat, act: 2 },
      });
    }
    beats.length = 0;
    beats.push(...splitBeats);
  }

  // chapter ranges
  // R7 (visual audit report — THE DIVIDER PAYLOAD): each chapter carries
  // its PROMISE — the chapter's first spoken sentence — so the divider can
  // state what the chapter delivers instead of only naming it (the audit's
  // swipe-window fix: nine dead dividers become nine re-hooks).
  const chapters = SCRIPT.map((c, ci) => {
    const first = beats.find((b) => b.chapter === ci)!;
    const lastBeats = beats.filter((b) => b.chapter === ci);
    const last = lastBeats[lastBeats.length - 1];
    const firstSentence = splitSentences(c.beats[0]?.vo ?? '')
      .map((s) => s.trim()).filter(Boolean)[0] ?? '';
    return { index: ci, title: c.title, promise: firstSentence, startMs: first.startMs, endMs: last.endMs };
  });

  const durationMs = Math.ceil(now + 400); // breathing room

  // ── v2 (PATCH 8): export hard-cut + data-moment times for the mixer ──
  // hard cuts = the start of every scene GROUP (consecutive beats sharing a
  // sceneKey are one continuous scene — no cut inside them)
  const cutTimes: number[] = [];
  for (let i = 0; i < beats.length; i++) {
    const prevKey = i > 0 ? beats[i - 1].beat.scene.sceneKey : null;
    if (beats[i].beat.scene.sceneKey !== prevKey && beats[i].startMs > 0) {
      cutTimes.push(beats[i].startMs);
    }
  }
  // data moments = 1.4s after each counting scene starts (counters settle)
  // U2: act-2 continuations skip the ding — the counter settled on act 1.
  const dataDingTimes: number[] = [];
  for (const b of beats) {
    if (b.beat.act === 2) continue;
    if (['statCards', 'recessionGauge', 'barsCompare'].includes(b.beat.scene.type)) {
      dataDingTimes.push(b.startMs + 1400);
    }
  }

  // v8 (panel P0-5): dramatic-silence windows. A beat flagged `dropOut`
  // ducks the bed to ~4% for the 1.4s BEFORE its payoff sentence — the
  // underline-the-twist trick every great editor uses. The payoff itself
  // slams back in at full gap level.
  const silenceWindows: { start: number; end: number }[] = [];
  for (const b of beats) {
    if (b.beat.dropOut) {
      const silenceDur = Math.min(1400, Math.max(400, (b.speakEndMs - b.speakStartMs) * 0.35));
      const payoffStart = b.startMs + b.speakStartMs;
      silenceWindows.push({ start: Math.max(0, payoffStart - silenceDur), end: payoffStart });
    }
  }

  return {
    durationMs,
    fps,
    totalFrames: Math.ceil((durationMs / 1000) * fps),
    beats,
    chapterCards,
    chapters,
    captionLines,
    voIntervals,
    cutTimes,
    dataDingTimes,
    silenceWindows,
  };
}

/** Binary search for the beat covering time t (chapter cards overlay beats). */
export function beatAt(tl: Timeline, tMs: number): TimelineBeat | null {
  const beats = tl.beats;
  let lo = 0;
  let hi = beats.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const b = beats[mid];
    if (tMs < b.startMs) hi = mid - 1;
    else if (tMs >= b.endMs) lo = mid + 1;
    else return b;
  }
  return beats.length ? beats[Math.min(beats.length - 1, Math.max(0, lo))] : null;
}

export function chapterAt(tl: Timeline, tMs: number): number {
  let c = 0;
  for (const ch of tl.chapters) {
    if (tMs >= ch.startMs) c = ch.index;
  }
  return c;
}

/** Builds the YouTube chapter list from real rendered timings. */
export function youtubeChapters(tl: Timeline): string {
  return tl.chapters
    .map((c) => {
      const s = Math.floor(c.startMs / 1000);
      const m = Math.floor(s / 60);
      const sec = String(s % 60).padStart(2, '0');
      return `${m}:${sec} ${c.title.replace(/[""]/g, '"')}`;
    })
    .join('\n');
}
