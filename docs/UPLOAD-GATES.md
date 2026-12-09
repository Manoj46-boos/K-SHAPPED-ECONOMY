# Upload gates — the law (U19)

Nothing ships without all five gates green. The gates already exit
non-zero on violation; `tools/upload-gates.sh` binds them into one
pre-upload sequence and that exit is **respected, never waived**.

| # | Gate | Command | Law |
| --- | --- | --- | --- |
| 1 | Feed twin | `node tools/frame-dump.mjs --feed` | Run on EVERY visual change — the 320px twin must render error-free (the phone is the audience). |
| 2 | Novelty | `node tools/novelty-audit.mjs` | No beat's framing repeats above the repetition band. |
| 3 | Collision guard | `node tools/gate-check.mjs` | Zero new violations; the sweep is the referee on every camera/layout change. |
| 4 | Full harness | `node tools/render-check.mjs` | 40-frame harness + feed twins + every metric/scale-law/occupancy/silhouette gate. |
| 5 | Style audit | `node tools/style-audit.mjs` | Zero raw hex color literals outside `theme.ts` — every painted color goes through the PALETTE tokens (R3/U7). |

```sh
sh tools/upload-gates.sh   # all five, in order, stops at the first red gate
```

R3 (F30) — the guard runs in production too: the Kaggle render
(`tools/kaggle_render.mjs`) now draws every frame with the collision
guard enabled. It writes `<out>.render-guard.json` next to the finished
mp4 (first 200 violations with t / scene / kind / severity / rects, plus
`criticalCount` and `total`), logs a warning every 500 frames while the
critical count grows, and exits 3 when any critical violation fired —
the mp4 is still complete; the operator reads the summary and decides.

## After the first upload

```sh
node tools/ingest-analytics.mjs   # pull retention by timestamp
```

Fix every retention cliff of **2.5%/min** with a **prop pop** or a
**camera move** at the exact timestamp the cliff fires — then re-run the
gates before re-upload (U19, K-Shaped Economy Visual Quality Market
Review §3.4).
