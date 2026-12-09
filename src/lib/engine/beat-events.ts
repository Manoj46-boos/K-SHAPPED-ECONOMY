/**
 * U3 (visual-quality market review §5.2) — THE DATA-EVENT CLOCK.
 *
 * The long-hold scenes land all their content inside the first ~6 s and
 * then ride grain + captions for 30–50 s. pivots.ts already moves the
 * CHARACTER on a ≤8.2 s law; nothing moved the DATA. This module gives
 * every drawer one deterministic, scrub-safe clock: one event per spoken
 * sentence, ≥2.8 s apart, skipping the beat's first 900 ms — "a purposeful
 * visible change every 3–5 s", the cadence the retention research calls
 * for. Each scene maps the fired count onto an element it ALREADY owns
 * (re-ring, re-stamp, LED sweep, road pulse) — no new layout, no new
 * collision risk, nothing pulses forever.
 */

export interface EventClock {
  /** group-relative event times (ms) */
  events: number[];
  /** how many events have fired by group-time t */
  fired(t: number): number;
  /** the group-relative time of the most recent fired event (-1 if none) */
  lastAt(t: number): number;
}

export function eventClock(gWordTimes: number[], minGapMs = 2800, skipFirstMs = 900): EventClock {
  const events: number[] = [];
  let prev = -Infinity;
  for (const wt of gWordTimes) {
    if (wt < skipFirstMs) continue;
    if (events.length === 0 || wt - prev >= minGapMs) {
      events.push(wt);
      prev = wt;
    }
  }
  return {
    events,
    fired(t: number): number {
      let k = 0;
      for (const e of events) {
        if (t >= e) k++;
        else break;
      }
      return k;
    },
    lastAt(t: number): number {
      let at = -1;
      for (const e of events) {
        if (t >= e) at = e;
        else break;
      }
      return at;
    },
  };
}
