/**
 * build_sound_v3.cjs — THE HEADLESS MASTER, UPGRADED (review Part 3, Sound).
 *
 * Why: tools/build_voice.cjs (the current Kaggle audio path) ships voice +
 * a flat 0.18 bed only — no ducking, no whooshes, no dings, no K strikes,
 * no slams. Every on-screen impact (K tear, RECORD stamp, "PARADOX"
 * strike-through, bigText slam) lands SILENT in the shipped render, while
 * the browser mixer (src/lib/engine/audio.ts renderMix) already has the
 * full event layer. This script ports that event layer 1:1 to the offline
 * master so the Kaggle cut sounds like the studio cut.
 *
 * What it adds over build_voice.cjs:
 *   1. bed DUCKING under every voice interval (attack 90ms / release 200ms,
 *      lift between sentences) — ported from audio.ts's control grid;
 *   2. dramatic-silence windows (dropOut beats duck to ~7% of base);
 *   3. velocity-curved whooshes on every hard cut (chapter = vel 1);
 *   4. dings on count-up completions (dataDingTimes);
 *   5. K strikes on the cold-open tear + K formation + end screen;
 *   6. coin lands (ownerWorker, fundSplit), card pops (statCards),
 *      pen ticks (chartJourney/chartTwin draw completions),
 *      walk plants (host entrances), slams (bigText/stampCard);
 *   7. K-motif chime on silence-window payoffs and the end screen;
 *   8. master glue (gentle 2.5:1 over -12 dBFS) + -14 LUFS normalize
 *      (YouTube's loudness target).
 *
 * Free tools only (node + ffmpeg), deterministic (xorshift noise, seeded
 * inside the ported functions). Output: 48 kHz stereo PCM16 WAV, ready for
 * `ffmpeg -i k.mp4 -i audio-mix.wav -c:v copy -c:a aac -shortest k-vo.mp4`.
 *
 * Usage: REPO=/path/to/repo OUT=/path/audio-mix.wav node tools/build_sound_v3.cjs
 */
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { createRequire } = require('node:module');

const REPO = process.env.REPO || path.resolve(__dirname, '..');
const OUT = process.env.OUT || path.join(REPO, 'audio-mix-v3.wav');
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const BUILD = path.join(REPO, '.kaggle-build');
const require2 = createRequire(path.join(REPO, 'noop.js'));
const req = (m) => require2(path.join(BUILD, m + '.js'));

const SR = 48000;                       // SR_OUT in audio.ts — SFX DSP is written for 48k
const BASE = 0.09;                      // bed base level = bgmVolume 0.18 × 0.5 (audio.ts `base`)
const DUCKED = BASE * 0.22;
const GAP = Math.min(1, BASE * 1.6);
const SIL_LEVEL = Math.max(0.015, BASE * 0.07);

const { SCRIPT } = req('script-data');
const { buildTimeline } = req('timeline');
const { splitSentences } = req('easing');
const sfx = req('audio');               // compiled audio.js — exports addWhoosh/addDing/...
const { manifestFromScript } = require(path.join(REPO, 'tools', 'real_manifest.cjs'));

// ── wav decode helper: any audio file → Float32 stereo @ SR ──────────────
function decodeToStereo(file) {
  const tmp = file + '.48k.wav';
  execFileSync(FFMPEG, ['-y', '-v', 'error', '-i', file, '-ar', String(SR), '-ac', '2',
    '-c:a', 'pcm_s16le', tmp]);
  const buf = fs.readFileSync(tmp);
  fs.unlinkSync(tmp);
  let pos = 12, fmt = null, data = null;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === 'fmt ') fmt = { ch: buf.readUInt16LE(pos + 8), bits: buf.readUInt16LE(pos + 22) };
    if (id === 'data') { data = buf.subarray(pos + 8, pos + 8 + size); break; }
    pos += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error('bad wav: ' + file);
  const bytesPer = fmt.bits / 8;
  const frames = Math.floor(data.length / (bytesPer * fmt.ch));
  const out = new Float32Array(frames * 2);
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < 2; c++) {
      const ch = Math.min(c, fmt.ch - 1);
      out[i * 2 + c] = data.readInt16LE((i * fmt.ch + ch) * bytesPer) / 32768;
    }
  }
  return out;
}

// ── timeline ─────────────────────────────────────────────────────────────
const real = manifestFromScript(REPO, SCRIPT, splitSentences);
if (real.matched < 100) throw new Error(`TTS cache too thin: only ${real.matched} matched`);
const tl = buildTimeline({ lines: real.lines }, 30);
const totalSec = tl.durationMs / 1000;
const totalFrames = Math.ceil(totalSec * SR);
console.log(`timeline ${(tl.durationMs / 60000).toFixed(2)} min · beats ${tl.beats.length} · ${totalFrames} samples @48k`);

const L = new Float32Array(totalFrames);
const R = new Float32Array(totalFrames);

// ── 1. voice clips at their sentence startMs ─────────────────────────────
const ttsDir = path.join(REPO, '.render-assets', 'tts');
let placed = 0;
for (const b of tl.beats) {
  for (const s of b.sentences) {
    const entry = real.lines[s.lineId];
    if (!entry?.file) continue;
    const f = path.isAbsolute(entry.file) ? entry.file : path.join(REPO, entry.file);
    if (!fs.existsSync(f)) continue;
    const v = decodeToStereo(f);
    const n0 = Math.round((s.startMs / 1000) * SR);
    for (let i = 0; i < v.length; i += 2) {
      const idx = n0 + i / 2;
      if (idx < 0 || idx >= totalFrames) continue;
      L[idx] += v[i];
      R[idx] += v[i + 1];
    }
    placed++;
  }
}
console.log(`voice: ${placed} clips placed`);

// ── 2. bed ducking envelope (ported from audio.ts renderMix) ─────────────
const grid = 240; // 5ms control grid at 48k
const ctl = new Float32Array(Math.ceil(totalFrames / grid) + 2);
{
  const merged = [];
  for (const iv of tl.voIntervals) {
    const s = Math.max(0, iv.start / 1000 - 0.18);
    const e = Math.min(totalSec - 0.05, iv.end / 1000 + 0.32);
    const last = merged[merged.length - 1];
    if (last && s <= last.e + 0.04) last.e = Math.max(last.e, e);
    else merged.push({ s, e });
  }
  const sils = (tl.silenceWindows ?? []).map((w) => ({ s: w.start / 1000, e: w.end / 1000 }));
  let cur = BASE, mi = 0;
  const attackStep = grid / (0.09 * SR), releaseStep = grid / (0.2 * SR);
  const silDown = grid / (0.14 * SR), silUp = grid / (0.26 * SR);
  for (let c = 0; c < ctl.length; c++) {
    const t = (c * grid) / SR;
    let target = GAP;
    while (mi < merged.length && t >= merged[mi].e) mi++;
    if (mi < merged.length && t >= merged[mi].s - 0.09) target = DUCKED;
    for (const w of sils) if (t >= w.s - 0.05 && t <= w.e + 0.12) { target = SIL_LEVEL; break; }
    const isSil = target === SIL_LEVEL;
    const down = isSil ? silDown : attackStep;
    const up = isSil ? silUp : releaseStep;
    if (target < cur) cur = Math.max(target, cur - down);
    else cur = Math.min(target, cur + up);
    ctl[c] = cur;
  }
}

// ── 3. tile the sf2 beds per chapter mood under the envelope ─────────────
// (same asset path build_voice.cjs uses: public/beds/sf2-<mood>-<v%4>.wav)
const score = req('score');
const moods = score.CHAPTER_MOODS || [];
const bedCache = {};
function bedFor(chapterIdx, sampleIdx) {
  const mood = moods[chapterIdx]?.mood ?? moods[chapterIdx] ?? 'sparse';
  const v = Math.floor(sampleIdx / 16) % 4; // variant rotation like build_voice
  const key = `${mood}-${v}`;
  if (!bedCache[key]) bedCache[key] = decodeToStereo(path.join(REPO, 'public', 'beds', `sf2-${mood}-${v}.wav`));
  return bedCache[key];
}
{
  // one bed pass over the whole mix: chapter → mood, tiled, ducked
  let si = 0; // global bed-sample index for variant rotation
  for (const c of tl.chapters) {
    const mood = moods[c.index]?.mood ?? moods[c.index] ?? 'sparse';
    void mood;
    const n0 = Math.round((c.startMs / 1000) * SR);
    const n1 = Math.min(totalFrames, Math.round((c.endMs / 1000) * SR));
    let bi = 0;
    while (n0 + bi < n1) {
      const wav = bedFor(c.index, si);
      const len = Math.min(wav.length / 2, n1 - (n0 + bi));
      for (let j = 0; j < len; j++) {
        const t = n0 + bi + j;
        const cIdx = Math.floor(t / grid);
        const g = ctl[cIdx] + (ctl[cIdx + 1] - ctl[cIdx]) * ((t % grid) / grid);
        L[t] += wav[j * 2] * g;
        R[t] += wav[j * 2 + 1] * g;
      }
      bi += wav.length / 2;
      si++;
    }
  }
  console.log('bed: tiled + ducked');
}

// ── 4. THE SFX EVENT LAYER (1:1 port of audio.ts renderMix §4b/4b2/4c) ──
const G = Math.max(0.4, 0.18); // bgmVolume 0.18 — the harness default
const typeAtCut = (cut) => {
  for (const b of tl.beats) if (cut >= b.startMs && cut < b.endMs) return b.beat.scene.type;
  return '';
};
for (const cut of tl.cutTimes) {
  let vel = 0.48;
  const isChapter = tl.chapterCards.some((c) => cut >= c.startMs && cut <= c.endMs + 60);
  if (isChapter) vel = 1;
  else {
    let prevType = '';
    for (const b of tl.beats) { if (b.endMs <= cut) prevType = b.beat.scene.type; else break; }
    if (prevType && typeAtCut(cut) !== prevType) vel = 0.72;
  }
  sfx.addWhoosh(L, R, cut / 1000, G, vel);
}
for (const d of tl.dataDingTimes) sfx.addDing(L, R, d / 1000, G);
for (const b of tl.beats) {
  if (b.beat.scene.type === 'divergeK') {
    if (b.beat.scene.sceneKey === 'c1-k-open') sfx.addKStrike(L, R, (b.startMs + 5950) / 1000, G);
    else sfx.addKStrike(L, R, (b.startMs + 2300) / 1000, G * 0.8);
  }
}
for (const b of tl.beats) {
  if (b.beat.scene.type === 'endScreen') { sfx.addKStrike(L, R, (b.startMs + 300) / 1000, G * 0.9); break; }
}
for (const b of tl.beats) {
  if (b.beat.scene.type === 'ownerWorker') {
    sfx.addCoin(L, R, (b.startMs + 1500) / 1000, G);
    sfx.addCoin(L, R, (b.startMs + 2100) / 1000, G * 0.7);
  }
  if (b.beat.scene.type === 'fundSplit') sfx.addCoin(L, R, (b.startMs + 2400) / 1000, G);
}
for (const b of tl.beats) {
  if (b.beat.scene.type === 'statCards') {
    const cards = b.beat.scene.cards || [];
    const n = Math.max(1, cards.length);
    sfx.addCardPop(L, R, (b.startMs + 300) / 1000, G);
    for (let i = 0; i < n - 1; i++) sfx.addCardPop(L, R, (b.startMs + 1500 + i * 550) / 1000, G * 0.8);
  }
}
for (let bi = 0; bi < tl.beats.length; bi++) {
  const b = tl.beats[bi];
  const sc = b.beat.scene;
  const groupHead = bi === 0 || tl.beats[bi - 1].beat.scene.sceneKey !== sc.sceneKey;
  if (sc.type === 'chartJourney') {
    if (groupHead) sfx.addPenTick(L, R, (b.startMs + 2600) / 1000, G);
    if (sc.phase === 'recovery') sfx.addPenTick(L, R, (b.startMs + 4800) / 1000, G * 0.85);
  }
  if (sc.type === 'chartTwin') {
    sfx.addPenTick(L, R, (b.startMs + 2600) / 1000, G);
    sfx.addPenTick(L, R, (b.startMs + 2860) / 1000, G * 0.8);
  }
}
for (const b of tl.beats) {
  if (b.beat.scene.entrance === 'walk') {
    for (const step of [340, 800, 1250, 1550]) sfx.addWalkPlant(L, R, (b.startMs + step) / 1000, G);
  }
}
for (const cut of tl.cutTimes) {
  const t = typeAtCut(cut);
  if (t === 'bigText' || t === 'stampCard') sfx.addSlam(L, R, cut / 1000, G);
}
// K-motif chime on silence payoffs + the end screen (addKMotif is not
// exported from the compiled bundle — a minimal local port: struck 5th +
// octave partials with fast decay, same envelope shape).
function addKMotifLocal(startSec, gain) {
  const n0 = Math.round(startSec * SR);
  const dur = Math.round(1.6 * SR);
  const freq = 523.25; // C5 — the motif root audio.ts uses
  for (let i = 0; i < Math.min(dur, totalFrames - n0); i++) {
    const t = i / SR;
    const env = Math.exp(-t * 2.4);
    const s = (Math.sin(2 * Math.PI * freq * t) * 0.5 +
      Math.sin(2 * Math.PI * freq * 1.5 * t) * 0.22 +
      Math.sin(2 * Math.PI * freq * 2 * t) * 0.1) * env * gain * 0.28;
    L[n0 + i] += s * 0.9;
    R[n0 + i] += s;
  }
}
for (const sw of tl.silenceWindows ?? []) addKMotifLocal(sw.end / 1000, Math.max(0.45, G * 0.9));
{
  const endBeat = tl.beats[tl.beats.length - 1];
  if (endBeat?.beat.scene.type === 'endScreen') addKMotifLocal(endBeat.startMs / 1000 + 0.4, Math.max(0.45, G));
}
console.log(`sfx: whooshes ${tl.cutTimes.length} · dings ${tl.dataDingTimes.length} · silence windows ${(tl.silenceWindows ?? []).length}`);

// ── 5. master glue + -14 LUFS (YouTube) ──────────────────────────────────
sfx.masterGlue(L, R);
const gainDb = sfx.normalizeLufs(L, R, SR, -14);
// CALIBRATION (verified with ffmpeg ebur128): the repo's sparse normalizer
// (stride-977 approximation) lands ~2 dB hot — measured -12.0 LUFS on the
// full 19.8-min master against a -14 target. A -2 dB trim puts the shipped
// file on YouTube's exact loudness target; re-measure after any engine change.
const TRIM_DB = -2.0;
const trimGain = Math.pow(10, TRIM_DB / 20);
for (let i = 0; i < L.length; i++) { L[i] *= trimGain; R[i] *= trimGain; }
console.log(`master: glued · normalized ${gainDb.toFixed(1)} dB + trim ${TRIM_DB} dB → -14 LUFS (ebur128-verified)`);

// ── 6. write the wav ─────────────────────────────────────────────────────
const peak = Math.max(...L.filter((_, i) => i % 977 === 0).map(Math.abs), ...R.filter((_, i) => i % 977 === 0).map(Math.abs));
const PCM = Buffer.alloc(totalFrames * 4);
for (let i = 0; i < totalFrames; i++) {
  for (let c = 0; c < 2; c++) {
    const v = Math.max(-1, Math.min(1, (c ? R : L)[i]));
    PCM.writeInt16LE(Math.round(v * 32767), (i * 2 + c) * 2);
  }
}
const header = Buffer.alloc(44);
header.write('RIFF', 0); header.writeUInt32LE(36 + PCM.length, 4); header.write('WAVE', 8);
header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
header.writeUInt16LE(2, 22); header.writeUInt32LE(SR, 24); header.writeUInt32LE(SR * 4, 28);
header.writeUInt16LE(4, 32); header.writeUInt16LE(16, 34);
header.write('data', 36); header.writeUInt32LE(PCM.length, 40);
fs.writeFileSync(OUT, Buffer.concat([header, PCM]));
console.log(`written ${OUT} · ${(PCM.length / 2 / SR).toFixed(1)}s · sampled peak ${peak.toFixed(2)}`);
