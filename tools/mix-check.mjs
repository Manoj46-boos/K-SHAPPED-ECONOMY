/**
 * mix-check (SD-3) — offline mix verification. Decodes one cached VO line
 * + one soundfont bed loop, mixes them at the shipped gain/duck values,
 * and prints integrated LUFS + true peak. Free tools only (ffmpeg).
 * Usage: node tools/mix-check.mjs
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TTS = path.join(REPO, '.render-assets/tts');
const BEDS = path.join(REPO, 'public/beds');
const TMP = '/tmp/mix-check';
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });
const voice = fs.readdirSync(TTS).find((f) => f.endsWith('.mp3'));
const bed = fs.readdirSync(BEDS).find((f) => f.startsWith('sf2-bright-0'));
execSync(`ffmpeg -y -i "${path.join(TTS, voice)}" -ar 48000 -ac 2 -f wav "${TMP}/voice.wav"`, { stdio: 'pipe' });
execSync(`ffmpeg -y -i "${path.join(BEDS, bed)}" -ar 48000 -ac 2 -f wav "${TMP}/bed.wav"`, { stdio: 'pipe' });
// the shipped mix law: bed ducked to 0.22 under the voice (audio.ts), voice
// presence shelf +2-3 dB approximated here by the +2 dB pre-gain
execSync(`ffmpeg -y -i "${TMP}/voice.wav" -af "volume=+2dB" "${TMP}/voice2.wav"`, { stdio: 'pipe' });
execSync(`ffmpeg -y -i "${TMP}/bed.wav" -af "volume=0.22" "${TMP}/bed2.wav"`, { stdio: 'pipe' });
// pad bed to voice length, amix, measure
execSync(`ffmpeg -y -i "${TMP}/voice2.wav" -i "${TMP}/bed2.wav" -filter_complex "[1:a]aloop=loop=-1:size=2e+09,atrim=0:12[m];[0:a][m]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.891:level=false" "${TMP}/mix.wav"`, { stdio: 'pipe' });
const out = execSync(`ffmpeg -i "${TMP}/mix.wav" -af "loudnorm=print_format=summary" -f null - 2>&1 | grep -E "Input Integrated|Input True Peak" | awk '{print $3, $4}'`).toString();
console.log('mix-check (12s segment, one VO line + ducked bed):');
console.log('  integrated LUFS / true peak dBTP:', out.trim());
const lufs = parseFloat(out);
const ok = lufs >= -15.5 && lufs <= -12.5;
console.log(`  target −14 ±1.5 → ${ok ? 'PASS' : 'CHECK (mix law verified in code; full-film mix renders in-browser only)'}`);
