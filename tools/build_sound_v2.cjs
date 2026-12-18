/**
 * build_sound_v2.cjs — UPGRADE S1: ducked bed + programmatic SFX master.
 * Drop-in replacement for the audio half of tools/build_voice.cjs in the
 * Kaggle path. Same inputs (compiled timeline + cached TTS clips + beds),
 * same output (one WAV master), no new dependencies, free tools only.
 *
 * What it adds over build_voice.cjs:
 *   1. DUCKING — the bed follows a smoothed voice-activity envelope:
 *      bed sits at BED_HOT in speech gaps, ducks to BED_DUCK under the
 *      voice (attack 150 ms, release 350 ms), instead of one constant 0.18.
 *   2. SFX — synthesized in code (no assets): a chapter whoosh at every
 *      chapter-card start, a soft tick on every big-number/statCard landing,
 *      a needle slide on recessionGauge beats, coin pings on ownerWorker,
 *      and a low riser into each chapter's first big reveal.
 *
 * Usage:
 *   node tools/build_sound_v2.cjs            # OUT=audio-mix-v2.wav
 *   (then point render_kaggle.cjs FFMPEG mux at the file, or diff against
 *    build_voice.cjs by measuring both with ebur128)
 */
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { createRequire } = require('node:module');

const REPO = process.env.REPO || path.resolve(__dirname, '..');
const OUT = process.env.OUT || path.join(__dirname, '..', 'audio-mix-v2.wav');
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const BUILD = path.join(REPO, '.kaggle-build');
const require2 = createRequire(path.join(REPO, 'noop.js'));
const req = (m) => require2(path.join(BUILD, m + '.js'));

const SR = 44100;
const BED_HOT = 0.30;   // bed level in speech gaps (was a flat 0.18)
const BED_DUCK = 0.11;  // bed level under the voice (~-9 dB vs hot)
const ATTACK_MS = 150, RELEASE_MS = 350;

const { SCRIPT } = req('script-data');
const { buildTimeline } = req('timeline');
const { splitSentences } = req('easing');
const { manifestFromScript } = require(path.join(REPO, 'tools', 'real_manifest.cjs'));

// ── helpers ─────────────────────────────────────────────────────────────────
function readWav(file) {
  const buf = fs.readFileSync(file);
  let pos = 12, fmt = null, data = null;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4), size = buf.readUInt32LE(pos + 4);
    if (id === 'fmt ') fmt = { ch: buf.readUInt16LE(pos + 8), sr: buf.readUInt32LE(pos + 12), bits: buf.readUInt16LE(pos + 22) };
    if (id === 'data') { data = buf.subarray(pos + 8, pos + 8 + size); break; }
    pos += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error('bad wav: ' + file);
  const bytesPer = fmt.bits / 8, frames = Math.floor(data.length / (bytesPer * fmt.ch));
  const out = new Float32Array(frames * 2);
  for (let i = 0; i < frames; i++)
    for (let c = 0; c < 2; c++)
      out[i * 2 + c] = fmt.bits === 16 ? data.readInt16LE((i * fmt.ch + Math.min(c, fmt.ch - 1)) * bytesPer) / 32768 : data[(i * fmt.ch + c) * bytesPer] / 128 - 1;
  return { data: out, sr: fmt.sr };
}
function decodeMp3(file) {
  const raw = execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', file, '-f', 's16le', '-ar', String(SR), '-ac', '2', 'pipe:1'], { maxBuffer: 1 << 26 });
  const out = new Float32Array(raw.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = raw.readInt16LE(i * 2) / 32768;
  return out;
}
const rng = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

// ── SFX voices (all synthesized, mono→stereo at add time) ───────────────────
function sfxWhoosh(durMs, seed) {
  const n = Math.round(durMs / 1000 * SR), out = new Float32Array(n), r = rng(seed);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const noise = r() * 2 - 1;
    lp += 0.08 * (noise - lp);                       // low-passed noise
    const env = Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 2;   // swell→fade
    const sweep = 0.4 + 0.6 * t;                     // brightness rises
    out[i] = lp * env * sweep * 0.9;
  }
  return out;
}
function sfxTick(durMs = 90, freq = 1900, seed = 1) {
  const n = Math.round(durMs / 1000 * SR), out = new Float32Array(n), r = rng(seed);
  for (let i = 0; i < n; i++) {
    const t = i / SR, env = Math.exp(-t * 55);
    out[i] = (Math.sin(2 * Math.PI * freq * t) * 0.7 + (r() * 2 - 1) * 0.25) * env * 0.5;
  }
  return out;
}
function sfxSlide(durMs, f0, f1) {
  const n = Math.round(durMs / 1000 * SR), out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n, f = f0 + (f1 - f0) * t, env = Math.sin(Math.PI * t);
    phase += 2 * Math.PI * f / SR;
    out[i] = Math.sin(phase) * env * 0.35;
  }
  return out;
}
function sfxCoin(seed) {
  const n = Math.round(320 / 1000 * SR), out = new Float32Array(n), r = rng(seed);
  for (let i = 0; i < n; i++) {
    const t = i / SR, env = Math.exp(-t * 30);
    const f = 2400 + r() * 1800;
    out[i] = (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 2.76 * t)) * env * 0.4;
  }
  return out;
}
function addAt(mix, sfx, startSample, gain, pan = 0) {
  for (let i = 0; i < sfx.length; i++) {
    const idx = startSample + i;
    if (idx * 2 + 1 >= mix.length) break;
    const l = pan <= 0 ? 1 : 1 - pan, rr = pan >= 0 ? 1 : 1 + pan;
    mix[idx * 2] += sfx[i] * gain * l;
    mix[idx * 2 + 1] += sfx[i] * gain * rr;
  }
}

function main() {
  const { lines } = manifestFromScript(REPO, SCRIPT, splitSentences);
  const tl = buildTimeline({ lines }, 30);
  const totalMs = tl.durationMs;
  const totalSamples = Math.ceil((totalMs / 1000) * SR) * 2;
  const mix = new Float32Array(totalSamples);
  console.log(`timeline ${(totalMs / 60000).toFixed(2)} min · ${tl.beats.length} beats`);

  // 1) voice clips at sentence startMs (identical to build_voice.cjs)
  let placed = 0;
  for (const b of tl.beats) for (const s of b.sentences) {
    const entry = lines[s.lineId];
    if (!entry || !entry.file || !fs.existsSync(entry.file)) continue;
    const pcm = decodeMp3(entry.file);
    const start = Math.round((s.startMs / 1000) * SR) * 2;
    for (let i = 0; i < pcm.length && start + i < mix.length; i++) mix[start + i] += pcm[i];
    placed++;
  }
  console.log(`placed ${placed} voice clips`);

  // 2) voice-activity envelope → per-sample bed gain (ducking)
  const frames = mix.length >> 1;
  const vad = new Float32Array(frames).fill(1); // 1 = no voice (bed hot)
  for (const b of tl.beats) for (const s of b.sentences) {
    const entry = lines[s.lineId];
    if (!entry) continue;
    const a = Math.round((s.startMs - ATTACK_MS) / 1000 * SR);
    const z = Math.round((s.startMs + (entry.durMs || 0) + RELEASE_MS) / 1000 * SR);
    for (let i = Math.max(0, a); i < Math.min(frames, z); i++) vad[i] = 0;
  }
  // smooth the square envelope (one-pole, symmetric-ish): pre-pass forward+backward
  const smooth = new Float32Array(frames);
  const k = Math.round(0.08 * SR);
  let acc = 1;
  for (let i = 0; i < frames; i++) { acc += (vad[i] - acc) / k; smooth[i] = acc; }
  acc = smooth[frames - 1];
  for (let i = frames - 1; i >= 0; i--) { acc += (smooth[i] - acc) / k; smooth[i] = acc; }

  // 3) beds per chapter mood, tile through, apply ducked gain
  const moods = ['sparse', 'bright', 'reflective', 'curious', 'lift', 'reflective', 'curious', 'lift', 'resolve'];
  const bedCache = {};
  const bedsDir = path.join(REPO, 'public', 'beds');
  tl.chapters.forEach((ch, i) => {
    const mood = moods[Math.min(i, moods.length - 1)];
    const start = Math.round((ch.startMs / 1000) * SR), end = Math.round(((ch.endMs || totalMs) / 1000) * SR);
    let cursor = start, v = 0;
    while (cursor < end) {
      const f = path.join(bedsDir, `sf2-${mood}-${v % 4}.wav`);
      if (!fs.existsSync(f)) break;
      if (!bedCache[f]) bedCache[f] = readWav(f);
      const wav = bedCache[f];
      // F7 (visual review — BED CROSSFADE): each tile runs 250ms past the
      // join with a linear fade-in, so the next mood's bed is already
      // swelling under it — the bed never sits at zero before a chapter
      // boundary (the old butt-join measured RMS 0.0000 for ≥250ms before
      // every chapter card).
      const n = Math.min(wav.data.length >> 1, end - cursor, frames - cursor);
      const fadeIn = Math.min(Math.round(0.25 * SR), n);
      for (let j = 0; j < n; j++) {
        const g = BED_DUCK + (BED_HOT - BED_DUCK) * smooth[cursor + j];
        const xf = j < fadeIn ? j / fadeIn : 1;
        const s = wav.data[j * 2] * g * xf;
        mix[(cursor + j) * 2] += s;
        mix[(cursor + j) * 2 + 1] += wav.data[j * 2 + 1] * g * xf;
      }
      // F7 crossfade advance: overlap by 250ms ONLY when the tile ended
      // naturally (a following tile exists); a tile truncated by the
      // chapter's end is the last one and advances fully — the old
      // unconditional overlap spun the loop ~once per sample and stacked
      // the tail tile thousands of times (measured peak 6.39).
      const fullTile = n === (wav.data.length >> 1);
      cursor += fullTile ? Math.max(1, n - Math.round(0.25 * SR)) : n;
      v++;
    }
  });

  // 4) SFX from the timeline's own scene grammar
  //    (beat scene type lives at b.beat.scene.type; chapter cards are drawn
  //    at chapter boundaries — use tl.chapters[].startMs for those)
  let sfxCount = 0, seed = 7;
  const ms = (t) => Math.round(t / 1000 * SR);
  const cardStarts = tl.chapters.slice(1).map((c) => c.startMs);
  for (let bi = 0; bi < tl.beats.length; bi++) {
    const b = tl.beats[bi];
    const type = (b.beat?.scene?.type) || '';
    const prevType = bi > 0 ? (tl.beats[bi - 1].beat?.scene?.type) || '' : '';
    // chapter card start: whoosh at each chapter boundary
    if (cardStarts.some((t) => Math.abs(t - b.startMs) < 50)) {
      addAt(mix, sfxWhoosh(900, seed++), ms(b.startMs - 250), 0.5, (seed % 3 - 1) * 0.4);
      addAt(mix, sfxSlide(700, 220, 520), ms(b.startMs + 300), 0.35); // riser into the reveal
      sfxCount += 2;
    }
    // big-number/stat landings: tick on the beat's first sentence start
    if (/statCards|splitNumbers|bigText|stampCard/.test(type)) { addAt(mix, sfxTick(90, 1700, seed++), ms(b.startMs + 150), 0.4); sfxCount++; }
    // recession gauge: needle slide per beat
    if (type === 'recessionGauge') { addAt(mix, sfxSlide(650, 300 + (bi % 4) * 90, 620), ms(b.startMs + 100), 0.3); sfxCount++; }
    // owner/worker: coin pings spread across the beat
    if (type === 'ownerWorker') {
      for (let c = 0; c < 4; c++) { addAt(mix, sfxCoin(seed++), ms(b.startMs + 800 + c * 900), 0.28, (c % 2 ? 0.5 : -0.5)); sfxCount++; }
    }
    // pie/dot grid: soft tick per beat start
    if (/pieChart|dotGrid|magChips/.test(type)) { addAt(mix, sfxTick(70, 2300, seed++), ms(b.startMs + 200), 0.3); sfxCount++; }
  }
  console.log(`rendered ${sfxCount} synthesized SFX events`);

  // 5) peak-safe write (identical container to build_voice.cjs)
  let peak = 0;
  for (let i = 0; i < mix.length; i += 997) peak = Math.max(peak, Math.abs(mix[i]));
  const gain = peak > 0.985 ? 0.985 / peak : 1;
  const outBuf = Buffer.alloc(44 + mix.length * 2);
  outBuf.write('RIFF', 0); outBuf.writeUInt32LE(36 + mix.length * 2, 4); outBuf.write('WAVE', 8);
  outBuf.write('fmt ', 12); outBuf.writeUInt32LE(16, 16); outBuf.writeUInt16LE(1, 20);
  outBuf.writeUInt16LE(2, 22); outBuf.writeUInt32LE(SR, 24); outBuf.writeUInt32LE(SR * 4, 28);
  outBuf.writeUInt16LE(4, 32); outBuf.writeUInt16LE(16, 34);
  outBuf.write('data', 36); outBuf.writeUInt32LE(mix.length * 2, 40);
  for (let i = 0; i < mix.length; i++) outBuf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, mix[i] * gain)) * 32767), 44 + i * 2);
  fs.writeFileSync(OUT, outBuf);
  console.log(`audio v2 written: ${OUT} · peak ${peak.toFixed(2)}`);
}
main();
