/**
 * build_voice.cjs — offline audio master for the Kaggle render (A8/U-01).
 *
 * Builds ONE mixed track (voice + music bed) from the repo's own assets:
 *   1. the 153 real TTS clips cached in .render-assets/tts/*.json/.mp3
 *      (keyed `ci-bi-si` — the same ids the timeline discovers), each
 *      placed at its sentence's absolute startMs from buildTimeline();
 *   2. the repo's own soundfont beds (public/beds/sf2-<mood>-<v>.wav)
 *      tiled per chapter mood (score.ts CHAPTER_MOODS), mixed at 0.18 —
 *      the level the browser studio's ducking targets under speech.
 *
 * Output: /kaggle/working/audio-mix.wav (44.1 kHz stereo PCM16).
 * Free tools only: node + ffmpeg (for mp3 decode). No manual editing.
 */
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { createRequire } = require('node:module');

const REPO = process.env.REPO || path.resolve(__dirname, '..');
const OUT = process.env.OUT || path.join(__dirname, '..', 'audio-mix.wav');
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const BUILD = path.join(REPO, '.kaggle-build');
const require2 = createRequire(path.join(REPO, 'noop.js'));
const req = (m) => require2(path.join(BUILD, m + '.js'));

const SR = 44100;
const BED_LEVEL = 0.18; // the browser pipeline's under-voice bed level

const { SCRIPT } = req('script-data');
const { buildTimeline } = req('timeline');
const { splitSentences } = req('easing');
const { manifestFromScript } = require(path.join(REPO, 'tools', 'real_manifest.cjs'));

// 1) REAL manifest — sentence-TEXT matched against the cached clips
function loadRealManifest() {
  return manifestFromScript(REPO, SCRIPT, splitSentences);
}

// 2) WAV reader (PCM16 stereo/mono) — the beds are repo-local WAVs
function readWav(file) {
  const buf = fs.readFileSync(file);
  let pos = 12;
  let fmt = null, data = null;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === 'fmt ') fmt = { ch: buf.readUInt16LE(pos + 8), sr: buf.readUInt32LE(pos + 12), bits: buf.readUInt16LE(pos + 22) };
    if (id === 'data') { data = buf.subarray(pos + 8, pos + 8 + size); break; }
    pos += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error('bad wav: ' + file);
  const bytesPer = fmt.bits / 8;
  const frames = Math.floor(data.length / (bytesPer * fmt.ch));
  // to stereo f32 at target SR is done by caller if sr differs; beds are 44.1k
  const out = new Float32Array(frames * 2);
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < 2; c++) {
      const ch = Math.min(c, fmt.ch - 1);
      const off = (i * fmt.ch + ch) * bytesPer;
      out[i * 2 + c] = fmt.bits === 16 ? data.readInt16LE(off) / 32768 : data[off] / 128 - 1;
    }
  }
  return { data: out, sr: fmt.sr };
}

// 3) decode one mp3 to stereo f32 via ffmpeg
function decodeMp3(file) {
  const raw = execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', file, '-f', 's16le', '-ar', String(SR), '-ac', '2', 'pipe:1'], { maxBuffer: 1 << 26 });
  const n = raw.length >> 1;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = raw.readInt16LE(i * 2) / 32768;
  return out;
}

function main() {
  const { lines, matched, estimated } = loadRealManifest();
  if (matched < 100) throw new Error(`real TTS manifest looks wrong (${matched} matched)`);
  const tl = buildTimeline({ lines }, 30);
  const totalMs = tl.durationMs;
  const totalSamples = Math.ceil((totalMs / 1000) * SR) * 2;
  console.log(`timeline ${(totalMs / 60000).toFixed(2)} min · ${tl.beats.length} beats · ${matched} real clips + ${estimated} estimated`);
  const mix = new Float32Array(totalSamples);

  // voice clips at their sentence startMs (the manifest carries each file)
  let placed = 0;
  for (const b of tl.beats) {
    for (const s of b.sentences) {
      const entry = lines[s.lineId];
      const clipFile = entry && entry.file;
      if (!clipFile || !fs.existsSync(clipFile)) continue;
      const pcm = decodeMp3(clipFile);
      const start = Math.round((s.startMs / 1000) * SR) * 2;
      for (let i = 0; i < pcm.length && start + i < mix.length; i++) mix[start + i] += pcm[i];
      placed++;
    }
  }
  console.log(`placed ${placed} voice clips`);

  // bed per chapter mood (score.ts CHAPTER_MOODS), tiled variants 0..3
  const moods = ['sparse', 'bright', 'reflective', 'curious', 'lift', 'reflective', 'curious', 'lift', 'resolve'];
  const bedCache = {};
  const bedsDir = path.join(REPO, 'public', 'beds');
  tl.chapters.forEach((ch, i) => {
    const mood = moods[Math.min(i, moods.length - 1)];
    const start = Math.round((ch.startMs / 1000) * SR) * 2;
    const end = Math.round(((ch.endMs || totalMs) / 1000) * SR) * 2;
    let cursor = start, v = 0;
    while (cursor < end && cursor < mix.length) {
      const f = path.join(bedsDir, `sf2-${mood}-${v % 4}.wav`);
      if (!fs.existsSync(f)) break;
      if (!bedCache[f]) bedCache[f] = readWav(f);
      const wav = bedCache[f];
      const n = Math.min(wav.data.length, end - cursor, mix.length - cursor);
      for (let i = 0; i < n; i++) mix[cursor + i] += wav.data[i] * BED_LEVEL;
      cursor += n;
      v++;
    }
  });

  // write WAV (stereo s16, peak-safe)
  let peak = 0;
  for (let i = 0; i < mix.length; i += 997) peak = Math.max(peak, Math.abs(mix[i]));
  const gain = peak > 0.985 ? 0.985 / peak : 1;
  const outBuf = Buffer.alloc(44 + mix.length * 2);
  outBuf.write('RIFF', 0); outBuf.writeUInt32LE(36 + mix.length * 2, 4); outBuf.write('WAVE', 8);
  outBuf.write('fmt ', 12); outBuf.writeUInt32LE(16, 16); outBuf.writeUInt16LE(1, 20);
  outBuf.writeUInt16LE(2, 22); outBuf.writeUInt32LE(SR, 24); outBuf.writeUInt32LE(SR * 4, 28);
  outBuf.writeUInt16LE(4, 32); outBuf.writeUInt16LE(16, 34);
  outBuf.write('data', 36); outBuf.writeUInt32LE(mix.length * 2, 40);
  for (let i = 0; i < mix.length; i++) {
    let v = Math.max(-1, Math.min(1, mix[i] * gain));
    outBuf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(OUT, outBuf);
  console.log(`audio mix written: ${OUT} · peak ${peak.toFixed(2)} · gain ${gain.toFixed(2)}`);
}

main();
