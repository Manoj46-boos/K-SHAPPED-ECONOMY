"use strict";
/**
 * beat-tone.ts — U3 (audit Part 3, flaw 13): EMOTIONAL CONGRUENCE.
 *
 * The film's presenter kept the salesroom smile (the talk cycle's 0.25-0.35
 * default) through delinquency records, debt cards and recession odds —
 * the #1 "narrated slideshow" tell for the high-RPM finance audience
 * (benchmark: premium animated explainers re-key the presenter's register
 * to the content; Alan Becker's method — body language carries meaning).
 *
 * One deterministic keyword scan of the beat's VO drives a tone class;
 * Stickman.poseAt consumes the module state (set per frame by the director,
 * the same pattern as theme.setRoomLook) and damps the smile / lifts the
 * inner brow on bad-news and tense beats. Good-news beats keep the warm
 * register. Zero new poses, zero call-site changes — every drawer inherits
 * the congruence because every host passes through poseAt.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.BROW_FLOOR = exports.SMILE_CEILING = void 0;
exports.toneOf = toneOf;
const TONE_WORDS = {
    good: [
        'record highs', 'ripped', 'best year', 'climbed', 'recovery', 'up about',
        'growth', 'soared', 'gains', 'profit', 'margins', 'bonus', 'wins',
    ],
    bad: [
        'cratered', 'worst', 'delinquen', 'past due', 'fell', 'debt', 'recession',
        'struggl', 'behind', 'hang', 'layoff', 'shut down', 'worth less',
        'not a paycheck', 'running out', 'record number', 'credit-card',
        'credit card', 'missed', 'evict', 'harder to find',
    ],
    tense: [
        'twist', 'paradox', 'contested', 'overstated', 'fingertips', 'odds',
        'warning', 'danger', 'nagging', 'anxiety', 'asked 72', 'disagree',
    ],
};
function toneOf(vo) {
    const s = vo.toLowerCase();
    if (TONE_WORDS.good.some((w) => s.includes(w)))
        return 'good';
    if (TONE_WORDS.bad.some((w) => s.includes(w)))
        return 'bad';
    if (TONE_WORDS.tense.some((w) => s.includes(w)))
        return 'tense';
    return 'neutral';
}
/** Smile ceiling per tone — the presenter matches the room's news. */
exports.SMILE_CEILING = {
    bad: 0.02,
    tense: 0.08,
    neutral: 1, // no damping — the pose's own register
    good: 1,
};
/** Inner-brow concern floor (deg, positive = concerned inner-up). */
exports.BROW_FLOOR = {
    bad: 12,
    tense: 8,
    neutral: 0,
    good: 0,
};
