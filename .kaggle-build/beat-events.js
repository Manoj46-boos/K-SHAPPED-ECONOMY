"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.eventClock = eventClock;
function eventClock(gWordTimes, minGapMs = 2800, skipFirstMs = 900) {
    const events = [];
    let prev = -Infinity;
    for (const wt of gWordTimes) {
        if (wt < skipFirstMs)
            continue;
        if (events.length === 0 || wt - prev >= minGapMs) {
            events.push(wt);
            prev = wt;
        }
    }
    return {
        events,
        fired(t) {
            let k = 0;
            for (const e of events) {
                if (t >= e)
                    k++;
                else
                    break;
            }
            return k;
        },
        lastAt(t) {
            let at = -1;
            for (const e of events) {
                if (t >= e)
                    at = e;
                else
                    break;
            }
            return at;
        },
    };
}
