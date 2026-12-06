/**
 * real_manifest.cjs — A8/U-01 shared helper: build the REAL TTS manifest.
 *
 * The browser studio keys TTS clips by sentence id (`ci-bi-si`), but the
 * cache (153 clips in .render-assets/tts) was generated from an earlier
 * script revision — 7 of the current 150 sentences split or read
 * differently, so id-keying collapses the timeline (13.5 min vs the
 * repo's ~20). This helper keys by NORMALIZED SENTENCE TEXT instead:
 *   1. exact normalized match;
 *   2. 24-char prefix match (punctuation drift);
 *   3. synthetic word-estimate fallback (estWords parity with the repo
 *      harness) for genuinely rewritten sentences.
 * Returns { lines, matched, estimated } — `lines` feeds buildTimeline()
 * directly (durations + per-word onsets for the karaoke captions).
 */
const fs = require('fs');
const path = require('path');

const norm = (s) => s.toLowerCase().replace(/["“”'’.,!?;:\u2014\u2013-]/g, '').replace(/\s+/g, ' ').trim();

function estWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const out = []; let t = 0;
  for (const w of words) { const d = Math.min(650, 180 + w.length * 38); out.push({ t: Math.round(t), d: Math.round(d), w }); t += d + 45; }
  return { words: out, durMs: Math.round(t) };
}

function buildRealManifest(REPO) {
  const dir = path.join(REPO, '.render-assets', 'tts');
  const clips = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      if (j.text) clips.push({
        text: norm(j.text),
        id: j.id,
        file: path.join(dir, f.replace(/\.json$/, '.mp3')),
        durMs: Math.round((j.estDuration || 0) * 1000),
        words: (j.words || []).map((w) => ({ t: w.t, d: w.d, w: w.w })),
      });
    } catch { /* skip */ }
  }
  return { clips, norm };
}

function manifestFromScript(REPO, SCRIPT, splitSentences) {
  const { clips, norm } = buildRealManifest(REPO);
  const lines = {};
  let matched = 0, estimated = 0;
  SCRIPT.forEach((c, ci) => c.beats.forEach((b, bi) => {
    splitSentences(b.vo).forEach((text, si) => {
      const n = norm(text);
      let clip = clips.find((x) => x.text === n)
        || clips.find((x) => n.length >= 24 && x.text.startsWith(n.slice(0, 24)));
      if (clip) {
        matched++;
        lines[`${ci}-${bi}-${si}`] = { key: `${ci}-${bi}-${si}`, durationMs: clip.durMs, words: clip.words, file: clip.file };
      } else {
        estimated++;
        const est = estWords(text);
        lines[`${ci}-${bi}-${si}`] = { key: `${ci}-${bi}-${si}`, durationMs: est.durMs, words: est.words };
      }
    });
  }));
  return { lines, matched, estimated, clips };
}

module.exports = { buildRealManifest, manifestFromScript, estWords, norm };
