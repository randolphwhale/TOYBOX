// W3-INT / G0.5: chunk-boundary guard (CONTRACTS3 17 / 18 / 19, PLAN4 G0.5). Two checks:
// 1. Source graph: every src/** module gets the chunk vite.config.js gives it (dev/build/kitchunks.mjs planChunks: fr-<id>,
//    kit-<name> (kit engine + kit UI + kit part bodies), editor, extras, app). FAIL when an app-chunk module STATICALLY imports a
//    module of ANY lazy chunk: app.js would import that chunk at boot, and the cycle app <-> chunk throws "Cannot access 'X' before
//    initialization" in the build. Lazy code is reached only through ctx.kits.<name>, ensureKits() / ensurePacks() /
//    registry.ensureFor() or a dynamic import(). The @eager-begin blocks (Node only) are skipped, as the build does. Also checks
//    that vite.config.js still uses the shared plan.
// 2. Built graph (--build forces a fresh build; otherwise the newest of QA_DIST / --dist is used when present): app.js statically
//    imports nothing but three.js, every chunk named in the vite.config.js header exists (fixed names), and the static import graph
//    between the built chunks has no cycle.
// Usage: node dev/qa/w3_chunks.mjs [--json] [--build] [--dist DIR] [--no-dist]
import fs from 'fs';
import path from 'path';
import { ROOT, finish, log, flag, ensureDist, DIST, opt } from './lib.mjs';
import { kitNames, kitRe, srcGraph, planChunks } from '../build/kitchunks.mjs';

const KIT_NAMES = kitNames(ROOT);
const KIT_RE = kitRe(KIT_NAMES);
const { graph, entries } = srcGraph(ROOT);
const plan = planChunks(graph, entries, KIT_RE);
const offenders = []; let edges = 0;
const rel = (f) => path.relative(ROOT, f);
// app modules the build really contains: statically reachable from main.js through app modules (test-only helpers are not)
const inApp = new Set(); { const st = [...entries]; while (st.length) { const f = st.pop(); if (inApp.has(f) || plan.get(f) !== 'app' || !graph.has(f)) continue; inApp.add(f); st.push(...graph.get(f).imports); } }
for (const [f, g] of graph) {
  const from = plan.get(f); if (from === 'app' && !inApp.has(f)) continue;
  for (const t of g.imports) {
    edges++;
    const to = plan.get(t); if (!to) continue;
    if (from === 'app' && to !== 'app') offenders.push(`${rel(f)} (app) statically imports ${rel(t)} (${to})`);
    if (from === 'front' && to !== 'front' && to !== 'app') offenders.push(`${rel(f)} (front) statically imports ${rel(t)} (${to}): the title would wait for that whole chunk`);
  }
}
// W5a-INFRA (V3_WAVE5 1.2): built-in games are JSON builders. src/games/** never imports engine / editor code; a game chunk statically
// imports no other lazy chunk except games.js / meadow.js; src/games/index.js (app) stays under 6 KB.
const GAMES_DIR = path.join(ROOT, 'src/games') + path.sep;
for (const [f, g] of graph) {
  if (!f.startsWith(GAMES_DIR)) continue;
  for (const t of [...g.imports, ...g.dyn]) {
    const r = rel(t);
    if (/^src\/(play|kits|franchises|editor)\//.test(r)) offenders.push(`${rel(f)} imports ${r} (src/games/** must not import src/play, src/kits, src/franchises, src/editor)`);
  }
  const from = plan.get(f);
  if (from && from.startsWith('game-')) for (const t of g.imports) { const to = plan.get(t); if (to && to !== 'app' && to !== from && to !== 'games' && to !== 'meadow') offenders.push(`${rel(f)} (${from}) statically imports ${rel(t)} (${to}): game chunks may import games.js / meadow.js only`); }
}
{ const gi = path.join(ROOT, 'src/games/index.js'); if (fs.existsSync(gi) && fs.statSync(gi).size > 6 * 1024) offenders.push(`src/games/index.js is ${fs.statSync(gi).size} B > 6 KB (it ships in app.js)`); }
const counts = {}; for (const c of plan.values()) counts[c] = (counts[c] || 0) + 1;
const cfg = fs.readFileSync(path.join(ROOT, 'vite.config.js'), 'utf8');
const cfgOk = /kitRe\(kitNames\(ROOT\)\)/.test(cfg) && /planChunks\(/.test(cfg) && KIT_NAMES.every((n) => KIT_RE.test(`/src/ui/${n}/x.js`));
if (!cfgOk) offenders.push('vite.config.js no longer uses kitRe(kitNames(ROOT)) + planChunks() from dev/build/kitchunks.mjs');
log(`w3_chunks: ${graph.size} files, ${edges} relative static imports; chunks ${Object.entries(counts).filter(([c]) => !c.startsWith('fr-')).map(([c, n]) => c + ' ' + n).join(', ')}`);

// ---- 2. the built chunks
let built = 'skipped';
// W5a: a fixed chunk the entry cannot reach yet (front / school / games / game-<id> before their streams wire them in) may be absent
const reachChunks = new Set(); { const seen = new Set(); const st = [...entries]; while (st.length) { const f = st.pop(); if (seen.has(f) || !graph.has(f)) continue; seen.add(f); reachChunks.add(plan.get(f)); st.push(...graph.get(f).imports, ...graph.get(f).dyn); } }
const W5_OPTIONAL = new Set(['front', 'school', 'games', 'game-<id>']);
const optionalChunk = (name) => W5_OPTIONAL.has(name) && ![...reachChunks].some((c) => (name.includes('<') ? c?.startsWith(name.slice(0, name.indexOf('<'))) : c === name));
const fixed = [...cfg.slice(0, cfg.indexOf('import ')).matchAll(/assets\/([a-z0-9<>-]+)\.js/g)].map((m) => m[1]);
if (!flag('no-dist')) {
  const dist = flag('build') ? ensureDist({ rebuild: true }) : (fs.existsSync(path.join(opt('dist', DIST), 'index.html')) ? opt('dist', DIST) : ensureDist());
  const dir = path.join(dist, 'assets');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
  const deps = new Map();
  for (const f of files) {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    const st = new Set([...s.matchAll(/(?:^|[;\n}])\s*(?:import|export)\s*(?:[\w$]+\s*,?\s*)?(?:\{[^}]*\}|\*\s*as\s*[\w$]+)?\s*(?:from\s*)?"\.\/([\w.-]+\.js)"/g)].map((m) => m[1]).filter((x) => x !== f));
    deps.set(f, [...st]);
  }
  const appDeps = (deps.get('app.js') || []).filter((x) => x !== 'three.js');
  if (appDeps.length) offenders.push(`built app.js statically imports ${appDeps.join(', ')} (only three.js allowed)`);
  for (const name of fixed) {
    if (name.includes('<')) { const pre = name.slice(0, name.indexOf('<')); if (!files.some((f) => f.startsWith(pre)) && !optionalChunk(name)) offenders.push(`no built chunk matches assets/${name}.js`); continue; }
    if (!files.includes(name + '.js') && !optionalChunk(name)) offenders.push(`fixed chunk assets/${name}.js missing from the build`);
  }
  const strays = files.filter((f) => !fixed.some((n) => (n.includes('<') ? f.startsWith(n.slice(0, n.indexOf('<'))) : f === n + '.js')));
  if (strays.length) offenders.push(`chunks not named in the vite.config.js header: ${strays.join(', ')}`);
  // cycle check (DFS, white / grey / black)
  const state = new Map(); const cycles = [];
  const dfs = (f, stack) => { state.set(f, 1); stack.push(f); for (const t of deps.get(f) || []) { if (state.get(t) === 1) cycles.push([...stack.slice(stack.indexOf(t)), t].join(' -> ')); else if (!state.get(t)) dfs(t, stack); } stack.pop(); state.set(f, 2); };
  for (const f of files) if (!state.get(f)) dfs(f, []);
  for (const c of cycles) offenders.push('static import cycle between built chunks: ' + c);
  built = `${files.length} built chunks (${dist}), app.js imports ${['three.js', ...appDeps].join(', ')}, ${cycles.length} cycle(s)`;
  log('built: ' + built);
  for (const f of files.filter((x) => (deps.get(x) || []).some((d) => d !== 'app.js' && d !== 'three.js'))) log(`  ${f} -> ${deps.get(f).join(' ')}`);
}
offenders.slice(0, 40).forEach((o) => log('  ' + o));
finish({ name: 'w3_chunks', status: offenders.length ? 'FAIL' : 'PASS', summary: offenders.length ? `${offenders.length} chunk-boundary problem(s)` : `no static import from app into a lazy chunk (${graph.size} files); ${built}`, metrics: { files: graph.size, edges, offenders: offenders.length, ...counts }, offenders });
