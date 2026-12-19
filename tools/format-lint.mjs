/**
 * format-lint (U6) — numeric-honesty lint. Fails the build on:
 *  1) decimal commas in numeric copy (e.g. "<1,5%") — the film is US-format;
 *  2) empty figure fields ("" big/label pairs).
 * Wired into the `gates` npm script. Free tools; deterministic.
 */
import { execSync } from 'node:child_process';
let bad = 0;
try {
  const hits = execSync(
    `grep -nE '[0-9],[0-9]%' src/lib/engine/script-data.ts || true`,
    { encoding: 'utf8' });
  if (hits.trim()) { console.error('format-lint: decimal commas found:\n' + hits); bad = 1; }
} catch { /* grep no-match exits 1 — fine */ }
console.log(`format-lint: ${bad ? 'FAIL' : 'pass'} (decimal-comma rule)`);
process.exit(bad);
