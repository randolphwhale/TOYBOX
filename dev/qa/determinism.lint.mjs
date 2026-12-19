// W5a-INFRA (I12). Determinism lint: Math.random / performance.now / Date.now in sim paths.
// Usage: node dev/qa/determinism.lint.mjs [--update] [--list]
//
// Rules
//   * Sim paths (SIM_DIRS) must draw randomness from ctx.rng (or an entity's fork: this.rng / this.rand()) and time from
//     ctx.time / accumulated dt. Wall-clock and Math.random reads change replays, goldens and g_route results.
//   * A line may opt out with a trailing comment `// determinism-ok: <why>` (visual-only jitter, sound pitch, perf
//     timers, editor caches, save metadata). The reason is required.
//   * UI_FILES are allowlisted whole (presentation / perf / input timing; never read by the sim step).
//   * Legacy hits are frozen in dev/qa/determinism.baseline.json (file -> count). The lint FAILS when a file gains hits
//     (new code must be clean) or when a STRICT file has any unmarked hit. --update rewrites the baseline after a cleanup
//     (counts may only go down; --update refuses to raise one unless --force).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASELINE = path.join(ROOT, 'dev/qa/determinism.baseline.json');
const SIM_DIRS = ['src/play', 'src/parts', 'src/franchises', 'src/kits', 'src/systems', 'src/game', 'src/games', 'src/collision',
  'src/logic', 'src/motion', 'src/water', 'src/terrain', 'src/minigames'];
// whole-file allowlist: presentation, perf meters and input timing only
const UI_FILES = [
  /^src\/play\/camera\//, /^src\/play\/Input\.js$/, /^src\/play\/staticBatch\.js$/, /^src\/play\/GameState\.js$/,
  /\/ui\//, /\/hud\//, /\/editor\//, /\.editor\.js$/, /\/gfx\//, /\/fx\.js$/, /\/particles?\.js$/,
];
// I12 sites: must stay clean (no unmarked hit at all)
const STRICT = ['src/parts/mech_util.js', 'src/franchises/_base/logic.js', 'src/play/Signals.js', 'src/parts/enemies_base.js',
  'src/play/World.js', 'src/game/GameRunner.js', 'src/game/GameProject.js', 'src/game/GameSave.js', 'src/games/_shared/build.js'];
const RE = /Math\.random\s*\(|performance\.now\s*\(|Date\.now\s*\(/g;
const OK = /determinism-ok\s*:\s*\S/;

const args = new Set(process.argv.slice(2));
const walk = (d, out = []) => {
  let ents = []; try { ents = fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }); } catch (e) { return out; }
  for (const e of ents) { const r = d + '/' + e.name; if (e.isDirectory()) walk(r, out); else if (/\.m?js$/.test(e.name)) out.push(r); }
  return out;
};
const stripComment = (line) => { const i = line.indexOf('//'); return i < 0 ? line : line.slice(0, i); };

const hits = {}; const strictBad = [];
for (const f of SIM_DIRS.flatMap((d) => walk(d)).sort()) {
  if (UI_FILES.some((re) => re.test(f))) continue;
  const lines = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n');
  lines.forEach((line, i) => {
    const code = stripComment(line); if (!RE.test(code)) return; RE.lastIndex = 0;
    if (OK.test(line)) return;
    // perf timers bracketed by "t0" are measurement, not sim: still counted unless marked
    (hits[f] ||= []).push(i + 1);
    if (STRICT.includes(f)) strictBad.push(`${f}:${i + 1}: ${line.trim().slice(0, 120)}`);
  });
}
// World.js perf meter (frame timing only) is the one documented exception in a strict file
const WORLD_PERF = (l) => /World\.js:\d+: (const t0 = typeof performance|if \(t0\) \{ const ms = performance\.now\(\))/.test(l);
const strictFail = strictBad.filter((l) => !WORLD_PERF(l));

const counts = Object.fromEntries(Object.entries(hits).map(([f, l]) => [f, l.length]));
let base = {}; try { base = JSON.parse(fs.readFileSync(BASELINE, 'utf8')); } catch (e) { /* first run */ }

if (args.has('--update')) {
  const raised = Object.entries(counts).filter(([f, n]) => n > (base[f] ?? 0));
  if (raised.length && Object.keys(base).length && !args.has('--force')) {
    console.log('refusing to raise baseline (use --force):'); for (const [f, n] of raised) console.log(`  ${f}: ${base[f] ?? 0} -> ${n}`);
    process.exit(1);
  }
  fs.writeFileSync(BASELINE, JSON.stringify(counts, null, 1) + '\n');
  console.log(`baseline written: ${Object.keys(counts).length} files, ${Object.values(counts).reduce((a, b) => a + b, 0)} hits`);
  process.exit(0);
}

const grew = Object.entries(counts).filter(([f, n]) => n > (base[f] ?? 0));
const shrank = Object.entries(base).filter(([f, n]) => (counts[f] ?? 0) < n);
if (args.has('--list')) for (const [f, l] of Object.entries(hits)) console.log(`${f}: ${l.join(',')}`);
const total = Object.values(counts).reduce((a, b) => a + b, 0);
console.log(`determinism.lint: ${Object.keys(counts).length} files, ${total} legacy hits (baseline ${Object.values(base).reduce((a, b) => a + b, 0)})`);
if (shrank.length) console.log(`  ${shrank.length} file(s) improved: run with --update to lower the baseline`);
let fail = false;
for (const l of strictFail) { console.log('  STRICT ' + l); fail = true; }
for (const [f, n] of grew) { console.log(`  NEW ${f}: ${base[f] ?? 0} -> ${n} (lines ${hits[f].join(',')}): use ctx.rng / ctx.time, or mark "// determinism-ok: why"`); fail = true; }
console.log(fail ? 'FAIL' : 'PASS');
process.exit(fail ? 1 : 0);
