"use strict";
/**
 * The score, as DATA — single source of truth for the three bed renderers
 * (audit P2-1): the deterministic DSP fallback in audio.ts, the MIDI
 * exporter (midi-export.ts), and the offline soundfont bed render
 * (sf2.ts + scripts/render-bed.ts).
 *
 * v6 (audit P2-1): the exact musical content of the v5 DSP score — same
 * chords, same arpeggio rolls, same rng call order — but expressed as
 * ScoreNote[] so the same notes can be played by real GeneralUser GS
 * instruments instead of sine tables. "Same notes, real instruments."
 *
 * Pure data + pure functions. No browser APIs, no audio buffers — runs
 * identically in the studio page, the render harness, and node scripts.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.THEME_DUR = exports.THEME_BARS = exports.DRUM_KEYS = exports.GM_MAP = exports.CHAPTER_MOODS = exports.MOODS = exports.PROGRESSIONS = exports.CHORDS = exports.LOOP_LEN = exports.LOOP_DUR = exports.LOOP_BARS = exports.BAR = exports.BEAT = exports.BPM = exports.SR_BGM = void 0;
exports.midiOf = midiOf;
exports.levelFor = levelFor;
exports.midiVelocityFor = midiVelocityFor;
exports.moodScore = moodScore;
exports.scaledScore = scaledScore;
exports.themeScore = themeScore;
exports.themeCoda = themeCoda;
const easing_1 = require("./easing");
exports.SR_BGM = 24000;
exports.BPM = 92;
exports.BEAT = 60 / exports.BPM;
exports.BAR = exports.BEAT * 4;
exports.LOOP_BARS = 4;
exports.LOOP_DUR = exports.BAR * exports.LOOP_BARS; // ≈ 10.435 s
exports.LOOP_LEN = Math.round(exports.LOOP_DUR * exports.SR_BGM);
// ── Note vocabulary ──────────────────────────────────────────────────────────
const NOTE_VALUES = {
    C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5,
    'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11,
};
/** 'C3' → MIDI 48 (C4 = 60). Unknown names fall back to 60. */
function midiOf(note) {
    const m = note.match(/^([A-G]#?)(-?\d)$/);
    if (!m)
        return 60;
    return NOTE_VALUES[m[1]] + (Number(m[2]) + 1) * 12;
}
exports.CHORDS = {
    C: { root: 'C3', notes: ['C3', 'G3', 'E4', 'B4'] },
    Cmaj9: { root: 'C2', notes: ['C3', 'G3', 'E4', 'D5'] },
    GonB: { root: 'B2', notes: ['B2', 'D3', 'G3', 'B4'] },
    Am7: { root: 'A2', notes: ['A2', 'E3', 'G3', 'C4'] },
    F: { root: 'F2', notes: ['F2', 'C3', 'A3', 'E4'] },
    Fmaj9: { root: 'F2', notes: ['F2', 'C3', 'A3', 'G4'] },
    G6: { root: 'G2', notes: ['G2', 'D3', 'B3', 'E4'] },
    Dm7: { root: 'D2', notes: ['D3', 'A3', 'C4', 'F4'] },
    G7: { root: 'G2', notes: ['G2', 'F3', 'B3', 'D4'] },
};
exports.PROGRESSIONS = {
    sparse: ['Cmaj9', 'G6', 'Am7', 'Fmaj9'],
    bright: ['C', 'GonB', 'Am7', 'F'],
    reflective: ['Am7', 'Fmaj9', 'Cmaj9', 'G6'],
    curious: ['Dm7', 'G7', 'Cmaj9', 'Cmaj9'],
    lift: ['F', 'G6', 'Am7', 'C'],
    resolve: ['F', 'G6', 'Cmaj9', 'Cmaj9'],
};
/** All distinct moods used by the chapter map (bed render covers these). */
exports.MOODS = ['sparse', 'bright', 'reflective', 'curious', 'lift', 'resolve'];
// v2 (PATCH 8): remapped for the 9-chapter edit. Order: ch1 sparse, ch3
// bright, ch4 reflective, ch5 curious, ch6 lift, ch7 reflective, ch8
// curious, ch9 lift, ch10 resolve.
exports.CHAPTER_MOODS = [
    'sparse', 'bright', 'reflective', 'curious', 'lift', 'reflective', 'curious', 'lift', 'resolve',
];
function levelFor(mood, vol) {
    const base = 0.5 * vol;
    switch (mood) {
        case 'sparse': return base * 0.6;
        case 'reflective': return base * 0.85;
        case 'curious': return base * 0.9;
        case 'bright': return base;
        case 'lift': return base * 1.1;
        case 'resolve': return base * 0.95;
    }
}
/**
 * General MIDI mapping for the soundfont render (audit P2-1: "same notes,
 * real instruments"): felt-piano arpeggio → Acoustic Grand, warm pad →
 * String Ensemble, synth bass → Fingered Electric Bass, DSP shaker/kick →
 * the GM drum kit (bank 128). The engine's own K-motif chimes and whooshes
 * are NOT part of this map — they stay hand-drawn DSP on top of the bed.
 */
exports.GM_MAP = {
    pad: { bank: 0, program: 48, drum: false }, // String Ensemble 1
    piano: { bank: 0, program: 0, drum: false }, // Acoustic Grand
    bass: { bank: 0, program: 33, drum: false }, // Electric Bass (finger)
    shaker: { bank: 128, program: 0, drum: true }, // GM kit · closed hi-hat (key 42)
    kick: { bank: 128, program: 0, drum: true }, // GM kit · bass drum 1 (key 36)
};
/** Percussion keys for the drum voices (ignored for melodic voices). */
exports.DRUM_KEYS = {
    shaker: 42, // Closed Hi-Hat
    kick: 36, // Bass Drum 1
};
/** DSP score velocity → musical MIDI velocity (1..127), per voice. */
function midiVelocityFor(n) {
    let v;
    switch (n.voice) {
        case 'pad':
            v = 30 + n.vel * 90;
            break; // soft string bed
        case 'piano':
            v = 40 + n.vel * 260;
            break; // expressive arpeggio
        case 'bass':
            v = 45 + n.vel * 180;
            break;
        case 'shaker':
            v = 25 + n.vel * 350;
            break;
        case 'kick':
            v = 50 + n.vel * 200;
            break;
    }
    return Math.max(1, Math.min(127, Math.round(v)));
}
/**
 * One 4-bar loop of a mood as note events — the exact musical content the
 * v5 DSP bed plays (identical rng consumption order for note choice, so
 * the arpeggios roll identically). Deterministic per (mood, variant).
 */
function moodScore(mood, variant) {
    const notes = [];
    const rng = (0, easing_1.seededRandom)(variant * 977 + mood.length * 131 + 17);
    const prog = exports.PROGRESSIONS[mood];
    const eighth = exports.BEAT * 0.5;
    // the DSP renderer draws its shaker noise from the same seeded stream
    // (2880 draws per 0.12 s hit); consume those draws here in the same
    // order so the arpeggio rolls below see the identical stream state.
    const NOISE_DRAWS_PER_HIT = Math.round(0.12 * exports.SR_BGM);
    const burnShakerNoise = (hits) => {
        for (let h = 0; h < hits; h++)
            for (let i = 0; i < NOISE_DRAWS_PER_HIT; i++)
                rng();
    };
    for (let bar = 0; bar < exports.LOOP_BARS; bar++) {
        const barT = bar * exports.BAR;
        const chordName = prog[bar % 4];
        const chord = exports.CHORDS[chordName];
        // pad — full bar, every chord tone (relative gains exactly as the v5
        // DSP bed applied them: lv · 0.34)
        chord.notes.forEach((n) => {
            notes.push({ voice: 'pad', midi: midiOf(n), startSec: barT, durSec: exports.BAR * 1.02, vel: 0.34, pan: 0 });
        });
        // bass — the root (lv · 0.42)
        notes.push({ voice: 'bass', midi: midiOf(chord.root), startSec: barT, durSec: exports.BAR * 0.92, vel: 0.42, pan: 0 });
        // drum bed per mood (same hit placement + gains as the DSP score)
        if (mood === 'bright' || mood === 'lift') {
            notes.push({ voice: 'kick', midi: exports.DRUM_KEYS.kick, startSec: barT, durSec: 0.3, vel: 0.4, pan: 0 });
            notes.push({ voice: 'kick', midi: exports.DRUM_KEYS.kick, startSec: barT + exports.BEAT * 2, durSec: 0.3, vel: 0.32, pan: 0 });
            for (let e = 0; e < 8; e++) {
                const accent = e % 2 === 0 ? 0.9 : 0.5;
                notes.push({ voice: 'shaker', midi: exports.DRUM_KEYS.shaker, startSec: barT + e * eighth, durSec: 0.12, vel: 0.34 * accent, pan: 0 });
            }
            burnShakerNoise(8);
        }
        else if (mood === 'curious') {
            notes.push({ voice: 'shaker', midi: exports.DRUM_KEYS.shaker, startSec: barT + exports.BEAT * 2, durSec: 0.12, vel: 0.26, pan: 0 });
            burnShakerNoise(1);
        }
        // felt-piano arpeggio — the melody of the bed
        const arpNotes = [...chord.notes.slice(1), chord.notes[1]];
        const density = mood === 'sparse' ? 0.4 : mood === 'reflective' ? 0.62 : 0.85;
        for (let step = 0; step < 8; step++) {
            if (rng() < density) {
                const ni = (step + bar + variant) % arpNotes.length;
                let note = arpNotes[ni];
                if (rng() < 0.15) {
                    note = note.replace(/(\d)$/, (d) => String(Number(d) + 1));
                }
                const swing = (rng() - 0.5) * 0.03;
                const vel = 0.42 + rng() * 0.26;
                const pan = (rng() - 0.5) * 1.2;
                // clamp: swing can push a bar-0/step-0 note BEFORE the loop start —
                // a negative start meant the note entered mid-envelope at sample 0
                // with no attack (a click at every loop seam; it survived unnoticed
                // in the v5 DSP bed and the louder piano sample exposed it)
                const startSec = Math.max(0, barT + step * eighth + swing);
                notes.push({ voice: 'piano', midi: midiOf(note), startSec, durSec: 2.1, vel, pan });
            }
        }
    }
    // All velocities were recorded explicitly at push time (the exact v5
    // relative gains) — scaledScore applies the mood/volume level.
    return notes;
}
/** Absolute DSP velocities for a mood loop at a given mix volume. */
function scaledScore(mood, variant, vol) {
    const lv = levelFor(mood, vol);
    return moodScore(mood, variant).map((n) => ({ ...n, vel: n.vel * lv }));
}
// ── P1-3 (report): the SHOW THEME — 8 bars, stated three times ──────────────
// The panel's P1-3: "compose one 8-bar recurring theme, state it at cold
// open, twist, end screen." The theme QUOTES the K-motif chime (E4→C5→E5 —
// the brand sound the audience already hears on every chapter card) as its
// opening gesture, then answers it with a falling resolution. Same key and
// chord language as the beds (A-minor relative / C-major), 92 BPM, fully
// deterministic — pure data, no rng, so every statement is identical.
exports.THEME_BARS = 8;
exports.THEME_DUR = exports.BAR * exports.THEME_BARS; // ≈ 20.9 s
/** The theme's own progression — a minor-question → major-answer arc. */
const THEME_PROGRESSION = ['Am7', 'Fmaj9', 'Cmaj9', 'G6', 'Am7', 'Fmaj9', 'Cmaj9', 'Cmaj9'];
/** [midi, bar, beat, durBeats, vel, pan] — the melody, phrase by phrase. */
const THEME_MELODY = [
    // phrase 1 — the K-motif quote, calm: E4 … C5
    [64, 0, 0, 2, 0.46, -0.15],
    [72, 0, 2, 2, 0.42, 0.20],
    // phrase 1 answer — the chime's top note, then settling: E5 D5 C5
    [76, 1, 0, 1.5, 0.48, 0.10],
    [74, 1, 1.5, 0.5, 0.36, -0.20],
    [72, 1, 2, 2, 0.42, 0.15],
    // phrase 2 — descending: B4 G4 E4
    [71, 2, 0, 1, 0.40, -0.10],
    [67, 2, 1, 1, 0.38, 0.20],
    [64, 2, 2, 2, 0.42, 0.00],
    // lift into the second half: D4 E4 G4
    [62, 3, 0, 2, 0.40, -0.20],
    [64, 3, 2, 1, 0.38, 0.10],
    [67, 3, 3, 1, 0.40, 0.20],
    // phrase 3 — the question returns higher: A4 C5 B4
    [69, 4, 0, 2, 0.46, -0.10],
    [72, 4, 2, 1, 0.40, 0.20],
    [71, 4, 3, 1, 0.38, -0.15],
    // settles: A4 G4
    [69, 5, 0, 2, 0.44, 0.10],
    [67, 5, 2, 2, 0.38, -0.20],
    // phrase 4 — the walk home: E4 … G4 A4
    [64, 6, 0, 2, 0.42, 0.00],
    [67, 6, 2, 0.5, 0.36, 0.20],
    [69, 6, 2.5, 0.5, 0.38, 0.25],
    // resolution — C5 held over Cmaj9
    [72, 7, 0, 4, 0.50, 0.00],
];
/**
 * The theme as note events, truncated to `bars` (2 = the signature quote,
 * 4 = the A-phrase statement, 8 = the full arc). Melody in the felt-piano
 * voice, soft pad chords, single-note bass, off-beat shaker in the back
 * half only — the theme is a foreground gesture over the bed, never a
 * second bed.
 */
function themeScore(bars = exports.THEME_BARS) {
    const notes = [];
    const nBars = Math.max(1, Math.min(exports.THEME_BARS, bars));
    for (let bar = 0; bar < nBars; bar++) {
        const barT = bar * exports.BAR;
        const chord = exports.CHORDS[THEME_PROGRESSION[bar]];
        // pad — chord tones, one bar, soft support (melody-forward balance:
        // four summed tones must not exceed the melody's own level)
        chord.notes.forEach((n) => {
            notes.push({ voice: 'pad', midi: midiOf(n), startSec: barT, durSec: exports.BAR * 1.02, vel: 0.10, pan: 0 });
        });
        // bass — the root
        notes.push({ voice: 'bass', midi: midiOf(chord.root), startSec: barT, durSec: exports.BAR * 0.92, vel: 0.18, pan: 0 });
        // shaker — bars 5-8 only, off-beats, light
        if (bar >= 4) {
            notes.push({ voice: 'shaker', midi: exports.DRUM_KEYS.shaker, startSec: barT + exports.BEAT * 1.5, durSec: 0.12, vel: 0.18, pan: 0 });
            notes.push({ voice: 'shaker', midi: exports.DRUM_KEYS.shaker, startSec: barT + exports.BEAT * 3.5, durSec: 0.12, vel: 0.13, pan: 0 });
        }
    }
    // melody — the phrases, cut at the requested bar count
    for (const [midi, bar, beat, durBeats, vel, pan] of THEME_MELODY) {
        const startSec = bar * exports.BAR + beat * exports.BEAT;
        if (startSec >= nBars * exports.BAR - 0.05)
            continue;
        notes.push({ voice: 'piano', midi, startSec, durSec: durBeats * exports.BEAT, vel, pan });
    }
    return notes;
}
/** The coda — bar 8 alone (the held C5 over Cmaj9): appended after a 4-bar
 *  statement so the end screen both quotes the theme AND resolves it. */
function themeCoda() {
    return themeScore(exports.THEME_BARS).filter((n) => n.startSec >= 7 * exports.BAR - 0.05)
        .map((n) => ({ ...n, startSec: n.startSec - 7 * exports.BAR }));
}
