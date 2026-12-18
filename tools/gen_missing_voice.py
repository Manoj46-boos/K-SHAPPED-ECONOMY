#!/usr/bin/env python3
"""
gen_missing_voice.py — UPGRADE A1 (the silent-sentences fix).

The Kaggle manifest matched 147 of 150 sentences; 3 sentences in chapter 5
have no cached clip, so the narration goes silent while the karaoke captions
keep highlighting words (9:14, 9:43, 9:47 in the shipped cut). This script
fills the gaps with the same free Microsoft Edge neural voices the repo
already uses, writing BOTH files the manifest matcher needs:
  <sha>.mp3                    — the audio (44.1 kHz is not required; any mp3)
  <sha>.json                   — { id, text, voice, estDuration, words[{t,d,w}] }
The <sha> filename is arbitrary — real_manifest.cjs keys by NORMALIZED TEXT,
so any unique name works. Word onsets come from edge-tts's WordBoundary
events so the karaoke captions stay word-accurate.

Free, no API key, runs on Kaggle:  pip install edge-tts
Usage:  python tools/gen_missing_voice.py
"""
import asyncio, json, os, re, hashlib, subprocess

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(REPO, ".render-assets", "tts")
VOICES = {  # same voices the browser studio uses for quoted economists
    "narrator": "en-US-AndrewMultilingualNeural",
    "quote": "en-US-BrianMultilingualNeural",
}

def norm(s):
    return re.sub(r'["\u201c\u201d\u2019.,!?;:\u2014\u2013-]', "", s.lower()).strip()

# The 3 sentences the shipped manifest could not match (dumped from
# real_manifest.cjs on 2026-12-18). Keep in sync with script-data.ts.
MISSING = [
    # Exact texts dumped from the compiled script-data via real_manifest.cjs
    # (matched 147 + estimated 3). Voices carry the beat's own voice props.
    {"text": "The K-shape narrative is somewhat overstated.", "voice": "en-US-GuyMultilingualNeural", "rate": "-4%"},
    {"text": "Lower-income consumers are hanging on by their fingertips.", "voice": "en-US-BrianMultilingualNeural", "rate": "-4%"},
    {"text": "At his most alarmed point, in that same spring, as the Iran conflict escalated, Zandi\u2019s own recession model briefly hit 48% \u2014 practically a coin flip.", "voice": "en-US-AndrewMultilingualNeural", "rate": "-6%"},
]

async def synth(item, mp3_path):
    import edge_tts
    tts = edge_tts.Communicate(item["text"], item["voice"], rate=item.get("rate", "+0%"))
    words, t0 = [], None
    with open(mp3_path, "wb") as f:
        async for chunk in tts.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                if t0 is None:
                    t0 = chunk["offset"] / 1e7  # 100-ns ticks -> seconds
                start = (chunk["offset"] / 1e7) - (t0 or 0)
                dur = chunk["duration"] / 1e7
                words.append({"t": round(start * 1000), "d": round(dur * 1000), "w": chunk["text"]})
    return words

def probe_duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "csv=p=0", path], capture_output=True, text=True).stdout.strip()
    return float(out or 0)

async def main():
    os.makedirs(OUT, exist_ok=True)
    import asyncio as _aio
    for item in MISSING:
        key = hashlib.sha1(norm(item["text"]).encode()).hexdigest()[:12]
        mp3 = os.path.join(OUT, f"gapfill-{key}.mp3")
        js = os.path.join(OUT, f"gapfill-{key}.json")
        words = None
        for attempt in range(4):  # the service occasionally closes the stream (1007); back off and retry
            try:
                words = await synth(item, mp3)
                break
            except Exception as e:
                if attempt == 3:
                    print(f"FAILED after 4 attempts: {item['text'][:50]}... ({e})")
                    raise
                await _aio.sleep(3 + attempt * 4)
        dur = probe_duration(mp3)
        json.dump({"id": f"gapfill-{key}", "text": item["text"], "voice": item["voice"],
                   "estDuration": round(dur, 3), "words": words}, open(js, "w"), indent=1)
        print(f"wrote {os.path.basename(mp3)}  {dur:.2f}s  {len(words)} word onsets")
    print("done — re-run the render; real_manifest.cjs will match by text.")

asyncio.run(main())
