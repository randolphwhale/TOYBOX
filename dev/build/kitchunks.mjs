// Kit chunk rule shared by vite.config.js (manualChunks) and dev/qa/w3_chunks.mjs (static-import guard), CONTRACTS3 18 / 19:
// src/kits/<name>/** AND src/ui/<name>/** go to assets/kit-<name>.js for every name in KIT_NAMES (src/kits/load.js). The names are
// read from load.js as text (importing it would pull every kit engine in Node), so a new kit needs no edit here.
import fs from 'fs'; import path from 'path';
export function kitNames(root) {
  const src = fs.readFileSync(path.join(root, 'src/kits/load.js'), 'utf8');
  const m = /export const KIT_NAMES\s*=\s*\[([^\]]*)\]/.exec(src);
  if (!m) throw new Error('src/kits/load.js: KIT_NAMES not found');
  return [...m[1].matchAll(/['"]([a-z0-9]+)['"]/g)].map((x) => x[1]);
}
// group 1 = kit engine folder, group 2 = kit UI folder
export const kitRe = (names) => new RegExp('/src/(?:kits/([a-z0-9]+)|ui/(' + names.join('|') + '))/');

// ---------------------------------------------------------------- G0.5 chunk plan (shared by vite.config.js and dev/qa/w3_chunks.mjs)
// Fixed lazy chunks (besides three / app): meadow, play, fr-<id>, kit-<name>, editor, extras (+ W5a: front, school, games, game-<id>). explicitChunk(file) gives the chunk of a
// ROOT file by path; planChunks() then puts every other src module into the one lazy chunk that alone reaches it:
//   app-reachable   = static imports from the entry (main.js) without entering a root  -> app
//   else reached (static or dynamic imports) from the roots of exactly one lazy chunk C -> C
//   else reached by two or more lazy chunks                                             -> meadow (P3: was app)
//   else (unreached)                                                                    -> app
// meadow (src/franchises/meadow/**: the meadow part files and the game systems they share with the play engine) is loaded first at
// boot (registry.ensureFor always includes it) and never imports another lazy chunk, so every lazy chunk may import it statically.
// play = src/play/bundle.js (World, HUD, pause card, game runner, hub travel; App.loadPlay()). So a helper only the editor imports
// joins assets/editor.js, a helper the editor and the HUD share joins assets/meadow.js. Franchise chunks (fr-<id>) never absorb
// shared helpers (their 400 KB budget). Pack roots (src/packs/config.js): kit part bodies -> kit-<kit>, the wave-6/7 _base systems
// -> extras.
import { PACKS } from '../../src/packs/config.js';
const PACK_CHUNK = new Map(); // 'src/<path>' -> chunk (pack part files and src/packs/body/<pack>.js)
for (const [name, p] of Object.entries(PACKS)) { PACK_CHUNK.set('src/packs/body/' + name + '.js', p.chunk); for (const f of Object.values(p.files)) PACK_CHUNK.set('src/' + f, p.chunk); }
const FR_RE = /\/src\/franchises\/([a-z0-9]+)\//;
export function explicitChunk(file, kitRx) {
  const n = file.split('?')[0].split('\\').join('/');
  const i = n.lastIndexOf('/src/'); if (i < 0) return null;
  const pc = PACK_CHUNK.get(n.slice(i + 1)); if (pc) return pc;
  const fr = FR_RE.exec(n); if (fr && fr[1] === 'meadow') return 'meadow';
  if (fr && !['_base', '_shared'].includes(fr[1])) return 'fr-' + fr[1];
  if (n.endsWith('/src/play/arena.js') || n.endsWith('/src/play/pulseMesh.js')) return 'meadow'; // Shared by lazy franchise fights, imports orbital physics.
  if (n.endsWith('/src/ui/ControlsPanel.js')) return 'meadow'; // The list of keys opens from Settings (front) alone, and the front chunk holds nothing the title does not need.
  if (/\/src\/play\/bundle\.js$/.test(n)) return 'play';
  if (n.endsWith('/src/successor/curation.js')) return 'app'; // the title uses it: in meadow it made the title wait for that whole chunk
  const kit = kitRx.exec(n); if (kit) return 'kit-' + (kit[1] || kit[2]);
  if (/\/src\/editor\/Editor\.js$/.test(n)) return 'editor';
  return waveFiveChunk(n);
}
// W5a-INFRA (V3_WAVE5 1.2, CONTRACTS3 20): front / school / built-in game roots by path. src/games/index.js (registry) stays in app;
// src/games/_fixture/** is dev only (never reached by the build). Unboxing worlds get one chunk each.
export const GAME_CHUNK_RE = /\/src\/games\/([a-z0-9]+)\/(?:(w[1-8])\/)?/;
function waveFiveChunk(n) {
  if (/\/src\/front\//.test(n)) return 'front';
  if (/\/src\/school\//.test(n)) return 'school';
  if (/\/src\/games\/_shared\//.test(n)) return 'games';
  const g = GAME_CHUNK_RE.exec(n); if (g) return 'game-' + g[1] + (g[1] === 'unboxing' && g[2] ? '-' + g[2] : '');
  return null;
}
// chunks whose shared helpers go to games.js (never meadow.js: V3_WAVE5 1.2)
const isGameChunk = (c) => c === 'games' || c.startsWith('game-');
// Node-only `/* @eager-begin ... @eager-end */` blocks (several per file allowed): the block that defines `const EAGER` becomes
// `const EAGER = null;`, the others (plain imports) vanish. Returns null when the file has no well-formed block.
export function stripEager(code) {
  let out = '', i = 0, n = 0;
  for (;;) {
    const a = code.indexOf('/* @eager-begin', i); if (a < 0) break;
    const b = code.indexOf('/* @eager-end */', a); if (b < 0) return null;
    const blk = code.slice(a, b); out += code.slice(i, a) + (/\bconst EAGER\b/.test(blk) ? 'const EAGER = null;\n' : ''); i = b + '/* @eager-end */'.length; n++;
  }
  return n ? out + code.slice(i) : null;
}
// graph: Map(file -> {imports: [file], dyn: [file]}) over src modules; entries: [file]. Returns Map(file -> chunk name).
export function planChunks(graph, entries, kitRx) {
  const out = new Map(); const root = new Map();
  for (const f of graph.keys()) { const c = explicitChunk(f, kitRx); if (c) { root.set(f, c); out.set(f, c); } }
  const appR = new Set(); const st = [...entries];
  while (st.length) { const f = st.pop(); if (appR.has(f) || root.has(f) || !graph.has(f)) continue; appR.add(f); for (const t of graph.get(f).imports) st.push(t); }
  // origins: lazy chunks reaching a module by static imports (strong) or through a dynamic import() somewhere on the way (weak)
  const strong = new Map(), weak = new Map(); const add = (m, f, c) => { if (!m.has(f)) m.set(f, new Set()); m.get(f).add(c); };
  const byChunk = new Map(); for (const [f, c] of root) { if (!byChunk.has(c)) byChunk.set(c, []); byChunk.get(c).push(f); }
  for (const [c, rs] of byChunk) {
    if (c.startsWith('fr-')) continue; // franchise chunks never absorb shared helpers
    const seen = new Map(); const s = [];
    for (const r of rs) { for (const t of graph.get(r).imports) s.push([t, true]); for (const t of graph.get(r).dyn) s.push([t, false]); }
    while (s.length) {
      const [f, st] = s.pop(); if (root.has(f) || appR.has(f) || !graph.has(f)) continue;
      const was = seen.get(f); if (was === true || (was === false && !st)) continue; seen.set(f, st);
      add(st ? strong : weak, f, c);
      const g = graph.get(f); for (const t of g.imports) s.push([t, st]); for (const t of g.dyn) s.push([t, false]);
    }
  }
  for (const f of graph.keys()) {
    if (out.has(f)) continue;
    let o = strong.get(f) || weak.get(f);
    // shared by several lazy chunks but statically importing roots of exactly one (systems/boxgen.js -> _base/w6_boxgen.js): join
    // that one, since app.js must never import a lazy chunk statically
    if (o && o.size > 1) { const rc = new Set(graph.get(f).imports.map((t) => root.get(t)).filter((c) => c && c !== 'app')); if (rc.size === 1) o = rc; }
    // W5a: shared only by built-in game chunks (and games.js) -> games.js
    if (o && o.size > 1 && [...o].every(isGameChunk)) o = new Set(['games']);
    // P3: shared by several lazy chunks -> meadow (always loaded first; a lazy chunk may import it, never the other way round)
    out.set(f, o && o.size === 1 ? [...o][0] : o && o.size > 1 ? 'meadow' : 'app');
  }
  return out;
}
// regex import graph of src/** (Node side; @eager blocks stripped as the build does). Returns {graph, entries}.
export function srcGraph(root) {
  const SRC = path.join(root, 'src'); const files = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.m?js$/.test(e.name)) files.push(p); } })(SRC);
  const ST = /(?:^|\n)\s*(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g;
  const DY = /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
  const graph = new Map();
  for (const f of files) {
    let src = fs.readFileSync(f, 'utf8'); src = stripEager(src) ?? src;
    const res = (s) => (s.startsWith('.') ? path.resolve(path.dirname(f), s) : null);
    const imports = [...src.matchAll(ST)].map((m) => res(m[1] || m[2])).filter((x) => x && /\.m?js$/.test(x));
    const dyn = [...src.matchAll(DY)].map((m) => res(m[1])).filter((x) => x && /\.m?js$/.test(x));
    graph.set(f, { imports, dyn });
  }
  return { graph, entries: [path.join(SRC, 'main.js')] };
}
