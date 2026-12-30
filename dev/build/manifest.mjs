// Stream 0C: build-time part manifest. Run: node dev/build/manifest.mjs   (vite.config.js runs it at buildStart / dev start)
// Writes src/franchises/manifest.gen.js so the browser build can list, search and validate every part before the lazy
// franchise chunks (assets/fr-<id>.js) are loaded:
//   LAZY_IDS   franchise ids loaded on demand (palette order; meadow + _base stay in the core chunk)
//   IDS        {franchise: "id id ..."} every lazy part (G0.5: its metadata - label, category (after the registry's W4 remap),
//              origCategory, tags, size, scaleMode, hidden, tier, description, max, boss/isBoss/npc - is in manifest.meta.gen.js)
//   EXT        {franchise: [ids]} weapon / spell / costume / mount / craft / prop / projectile ids each lazy franchise registers
//   DEPS       {"fr1,fr2": [part ids]} parts whose source (own file + directly imported src/systems files) names parts of
//              other lazy franchises (e.g. athletics spawns champ_hurdle): ensureFor(level) loads those franchises too
//   G0.5 split (initial download):
//   src/franchises/manifest.meta.gen.js  META_JSON {id: [tags, description, rest]} + PROPS_JSON (assets/meta.js; registry.attachMeta)
//   src/franchises/manifest.shows.gen.js SHOWCASES_JSON [{franchise, level}] the lazy franchises' showcase levels and
//              SPECIALS_JSON {fileKey: [[exportKey, level]]} the special showcases of the pack files (assets/shows.js, ensureShows())
//   src/packs/manifest.gen.js  STUBS {fileKey: "id id ..."} the pack part ids (src/packs/config.js; the JSON-safe rest of each def is meta)
//              CHUNK_PACKS {chunk: [pack]} packs whose files a lazy chunk imports statically (loaded with it)
// Usage inside: node dev/build/manifest.mjs --api <franchise>  (child process: prints the API ids that franchise registers)
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { execFile } from 'child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(SRC, 'franchises/manifest.gen.js');
const imp = (p) => import(pathToFileURL(path.join(SRC, p)).href);

if (process.argv[2] === '--api') {
  // fresh process: importing one franchise module alone registers exactly its own API records
  const API = await imp('systems/api.js');
  const snap = () => new Set(['Weapons', 'Spells', 'Costumes', 'Mounts', 'Crafts', 'Props', 'Projectiles'].flatMap((k) => (API['all' + k]?.() || []).map((r) => r?.id)).filter((x) => typeof x === 'string'));
  const before = snap();
  const mod = (await imp('franchises/' + process.argv[3] + '/index.js')).default;
  const ids = [...snap()].filter((x) => !before.has(x));
  for (const c of [mod?.costumes, mod?.weapons, mod?.spells].flat(3)) if (c && typeof c.id === 'string') ids.push(c.id);
  process.stdout.write(JSON.stringify([...new Set(ids)]));
  process.exit(0);
}

const t0 = Date.now();
const quiet = console.warn; console.warn = () => {};
const { registry } = await imp('registry.js');
const FI = await imp('franchises/index.js');
console.warn = quiet;
const { FRANCHISES } = await imp('core/constants.js');
const { rideGroup } = await imp('systems/rideGroups.js');
const LAZY = FRANCHISES.map((f) => f.id).filter((id) => id !== 'meadow' && fs.existsSync(path.join(SRC, 'franchises', id, 'index.js')));

// ---- API ids per franchise (parallel child processes)
const run = (fr) => new Promise((res) => execFile(process.execPath, [fileURLToPath(import.meta.url), '--api', fr], { maxBuffer: 1 << 26 }, (e, out) => {
  if (e) { console.error('[manifest] api scan failed for', fr, e.message.slice(0, 300)); return res([fr, []]); }
  try { res([fr, JSON.parse(out)]); } catch (er) { res([fr, []]); }
}));
const EXT = Object.fromEntries(await Promise.all(LAZY.map(run)));
{ // an id that several franchises "register" comes from shared core code they all import: not a lazy id
  const n = new Map(); for (const ids of Object.values(EXT)) for (const id of ids) n.set(id, (n.get(id) || 0) + 1);
  for (const fr of Object.keys(EXT)) EXT[fr] = EXT[fr].filter((id) => n.get(id) === 1);
}

// ---- part metadata
const KEEP = ['label', 'category', 'origCategory', 'franchise', 'tags', 'size', 'scaleMode', 'hidden', 'tier', 'description', 'max', 'boss', 'isBoss', 'npc'];
const DEFS = [];
const ID2FR = new Map();
// a part lives in a lazy chunk only when a lazy franchise module brings it (some _base parts say franchise 'champ' etc. but sit
// in the core chunk with meadow)
const flat = (a) => (Array.isArray(a) ? a.flat(3) : []);
const coreIds = new Set();
for (const mod of FI.FRANCHISE_MODULES) if (mod?.id === 'meadow') for (const d of [...flat(mod.defs), ...flat(mod.weapons), ...flat(mod.spells)]) if (d?.id) coreIds.add(d.id);
for (const d of registry.allDefs()) {
  if (!LAZY.includes(d.franchise) || coreIds.has(d.id)) continue;
  const o = { id: d.id };
  for (const k of KEEP) {
    const v = d[k]; if (v == null || typeof v === 'function') continue;
    if (k === 'hidden' && !v) continue; if (k === 'tier' && !v) continue; if (k === 'tags' && !v.length) continue;
    if ((k === 'boss' || k === 'isBoss' || k === 'npc') && !v) continue;
    o[k] = v;
  }
  DEFS.push(o); ID2FR.set(d.id, d.franchise);
}
for (const [fr, ids] of Object.entries(EXT)) for (const id of ids) if (!ID2FR.has(id)) ID2FR.set(id, fr);

// ---- soft dependencies: which lazy franchises does the code behind a part name?
// Per part: the text of its own functions + the string data inside the def, closed over the top-level helpers of its file that
// it names (two rounds). Part ids of lazy franchises in that text count, and so do those named by a directly imported
// src/systems file when the text uses one of the bindings imported from it (athletics -> champ_hurdle, hatchery -> eggs...).
// Showcase levels exported by the same file are not reached, so the types they place do not count.
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } };
const litFr = (txt) => { const s = new Set(); for (const m of txt.matchAll(/['"`]([a-z][a-z0-9_]{2,})['"`]/g)) { const fr = ID2FR.get(m[1]); if (fr) s.add(fr); } return s; };
const fileInfo = new Map();
function infoOf(file) {
  if (fileInfo.has(file)) return fileInfo.get(file);
  const txt = read(file); const lines = txt.split('\n');
  const decls = []; // [name, text]
  let cur = null;
  for (const ln of lines) {
    const m = /^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:class|function\*?|const|let|var)\s+([A-Za-z_$][\w$]*)/.exec(ln);
    if (m) { cur = [m[1], ln]; decls.push(cur); } else if (cur) cur[1] += '\n' + ln;
  }
  const systems = []; // [names[], franchises]
  for (const m of txt.matchAll(/import\s+([^;]*?)\s+from\s+['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const f = path.resolve(path.dirname(file), m[2]);
    if (!f.startsWith(path.join(SRC, 'systems') + path.sep)) continue;
    const frs = litFr(read(f)); if (!frs.size) continue;
    const names = [...m[1].matchAll(/(?:\bas\s+)?([A-Za-z_$][\w$]*)/g)].map((x) => x[1]).filter((x) => x !== 'as');
    systems.push([names, frs]);
  }
  const info = { decls, systems }; fileInfo.set(file, info); return info;
}
function defText(d) {
  const out = []; const seen = new Set();
  const visit = (v, depth) => {
    if (v == null || depth > 4) return;
    if (typeof v === 'function') { try { out.push(String(v)); } catch (e) {} return; }
    if (typeof v === 'string') { out.push(JSON.stringify(v)); return; }
    if (typeof v !== 'object' || seen.has(v)) return; seen.add(v);
    for (const k of Object.keys(v)) { let x; try { x = v[k]; } catch (e) { continue; } visit(x, depth + 1); }
  };
  visit(d, 0); return out.join('\n');
}
const hasWord = (txt, w) => new RegExp('(^|[^\\w$])' + w.replace(/\$/g, '\\$') + '([^\\w$]|$)').test(txt);
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : []));
const defFiles = [...walk(path.join(SRC, 'parts')), ...walk(path.join(SRC, 'franchises'))].filter((f) => !/manifest\.gen\.js$/.test(f) && f !== path.join(SRC, 'franchises', 'index.js'));
const depOf = new Map(); // def id -> Set(franchise)
const isPart = (d) => d && typeof d === 'object' && typeof d.id === 'string' && typeof d.category === 'string';
const collect = (v, out, depth = 0) => { if (depth > 3 || !v) return; if (Array.isArray(v)) { for (const x of v) collect(x, out, depth + 1); return; } if (isPart(v)) out.push(v); };
const doneDefs = new Set();
for (const f of defFiles) {
  let ns; try { ns = await import(pathToFileURL(f).href); } catch (e) { continue; }
  const found = []; for (const k of Object.keys(ns)) { let v; try { v = ns[k]; } catch (e) { continue; } collect(v, found); }
  if (!found.length) continue;
  const info = infoOf(f);
  for (const d of found) {
    const real = registry.getDef(d.id); if (!real || doneDefs.has(d.id)) continue; doneDefs.add(d.id);
    let txt = defText(real); const used = new Set();
    for (let round = 0; round < 2; round++) {
      let add = '';
      for (const [name, body] of info.decls) if (!used.has(name) && hasWord(txt, name)) { used.add(name); add += '\n' + body; }
      if (!add) break; txt += add;
    }
    const frs = litFr(txt);
    for (const [names, sf] of info.systems) if (names.some((n) => hasWord(txt, n))) for (const x of sf) frs.add(x);
    const s = new Set(); for (const fr of frs) if (fr !== real.franchise && LAZY.includes(fr)) s.add(fr);
    if (s.size) depOf.set(d.id, s);
  }
}
const DEPS = {};
for (const [id, s] of depOf) { const k = [...s].sort().join(','); (DEPS[k] ||= []).push(id); }

// ---- showcases of lazy franchises (resolved exactly as getShowcases() does in eager mode)
const SHOWCASES = FI.getShowcases().filter((s) => LAZY.includes(s.franchise)).map((s) => ({ franchise: s.franchise, level: JSON.parse(JSON.stringify(s.level)) }));

// ---- G0.5 part packs: stub defs, chunk -> pack deps, special showcases of the pack files
const { PACKS, FILE_PACK } = await imp('packs/config.js');
const PK = await imp('packs/index.js');
const plain = (v) => v === null || typeof v !== 'object' || Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null;
const jsonSafe = (d) => { try { return JSON.parse(JSON.stringify(d, function (k, v) { return typeof v === 'function' || typeof v === 'symbol' || !plain(v) ? undefined : v; })); } catch (e) { const o = {}; for (const k of ['id', 'label', 'category', 'franchise', 'tags', 'size', 'description', 'hidden', 'tier', 'scaleMode', 'icon']) if (d[k] != null && typeof d[k] !== 'function') o[k] = d[k]; return o; } };
// app chunk: the fields listing / validation / play-side lookups read; the rest (tags, description, props schema, hints ...) goes to the
// editor-only meta file (prop schemas interned: many pieces share them)
const STUBS = {}; const PACK_META = {}; const PROPS = []; const PROP_IX = new Map();
const internProp = (v) => { const j = JSON.stringify(v); if (!PROP_IX.has(j)) { PROP_IX.set(j, PROPS.length); PROPS.push(v); } return PROP_IX.get(j); };
for (const key of Object.keys(FILE_PACK)) {
  const ns = PK.packNS(key); if (!ns) { console.error('[manifest] pack file not loaded: ' + key); continue; }
  STUBS[key] = flat(ns.default).filter(isPart).map((d0) => {
    const d = jsonSafe(registry.getDef(d0.id) || d0); const rest = {};
    for (const [k, v] of Object.entries(d)) if (!['id', 'tags', 'description'].includes(k)) rest[k] = v;
    if (rest.props && typeof rest.props === 'object') { const pr = {}; for (const [k, v] of Object.entries(rest.props)) pr[k] = internProp(v); rest.props = pr; }
    PACK_META[d.id] = [d.tags || [], d.description || '', rest];
    return d.id;
  }).join(' ');
}
const { srcGraph, planChunks, kitRe, kitNames } = await import(pathToFileURL(path.join(ROOT, 'dev/build/kitchunks.mjs')).href);
const CHUNK_PACKS = {};
{
  const { graph, entries } = srcGraph(ROOT); const plan = planChunks(graph, entries, kitRe(kitNames(ROOT)));
  const CH2PACK = Object.fromEntries(Object.entries(PACKS).map(([n, p]) => [p.chunk, n]));
  for (const [f, g] of graph) {
    const c = plan.get(f); if (!c || c === 'app') continue;
    for (const t of g.imports) { const tc = plan.get(t); const pk = CH2PACK[tc]; if (pk && tc !== c) (CHUNK_PACKS[c] ||= new Set()).add(pk); }
  }
  for (const k of Object.keys(CHUNK_PACKS)) CHUNK_PACKS[k] = [...CHUNK_PACKS[k]].sort();
}
const SPECIALS = {};
for (const sc of FI.getSpecialShowcases()) { if (!FILE_PACK[sc.src]) continue; (SPECIALS[sc.src] ||= []).push([sc.mode, JSON.parse(JSON.stringify(sc.level))]); }

// ---- write
const META = { ...PACK_META };
for (const d of DEFS) { const rest = {}; for (const k of ['label', 'category', 'origCategory', 'size', 'scaleMode', 'hidden', 'tier', 'max', 'boss', 'isBoss', 'npc']) if (d[k] != null) rest[k] = d[k]; if (rideGroup(registry.getDef(d.id)) === 'kart') rest.rideGroup = 'kart'; META[d.id] = [d.tags || [], d.description || '', rest]; }
const IDS = {}; for (const d of DEFS) (IDS[d.franchise] ||= []).push(d.id); for (const k of Object.keys(IDS)) IDS[k] = IDS[k].join(' ');
const HDR = '// GENERATED by dev/build/manifest.mjs (stream 0C / G0.5). Do not edit: vite regenerates it on every build / dev start.';
const outputs = [
  [OUT, [HDR,
    '// Metadata of the lazily loaded franchise chunks (see the header of dev/build/manifest.mjs for the fields).',
    'export const LAZY_IDS = ' + JSON.stringify(LAZY) + ';',
    '// IDS: {franchise: "id id ..."} every lazy part (a stub in the registry until its chunk loads). Labels, categories, sizes, tags,',
    '// descriptions: manifest.meta.gen.js (assets/meta.js, with the editor); showcase levels: manifest.shows.gen.js (assets/shows.js).',
    'export const IDS = ' + JSON.stringify(IDS) + ';',
    'export const EXT = ' + JSON.stringify(EXT) + ';',
    'export const DEPS = ' + JSON.stringify(DEPS) + ';',
    '']],
  [path.join(SRC, 'franchises/manifest.meta.gen.js'), [HDR,
    '// Editor-side stub metadata, attached by registry.attachMeta(): {id: [tags, description, rest]} for the lazy franchise parts (rest:',
    '// label, category, size ...) and the pack parts (rest: every other JSON-safe field; rest.props = {name: index into PROPS_JSON}).',
    'export const META_JSON = ' + JSON.stringify(JSON.stringify(META)) + ';',
    'export const PROPS_JSON = ' + JSON.stringify(JSON.stringify(PROPS)) + ';', '']],
  [path.join(SRC, 'franchises/manifest.shows.gen.js'), [HDR,
    '// Showcase levels the app chunk does not carry (assets/shows.js, loaded by ensureShows() in src/franchises/index.js).',
    'export const SHOWCASES_JSON = ' + JSON.stringify(JSON.stringify(SHOWCASES)) + ';',
    'export const SPECIALS_JSON = ' + JSON.stringify(JSON.stringify(SPECIALS)) + ';', '']],
  [path.join(SRC, 'packs/manifest.gen.js'), [HDR,
    '// Part packs (src/packs/config.js): STUBS {fileKey: "id id ..."} (the rest of each stub: manifest.meta.gen.js), CHUNK_PACKS {chunk: [pack]}.',
    'export const STUBS = ' + JSON.stringify(STUBS) + ';',
    'export const CHUNK_PACKS = ' + JSON.stringify(CHUNK_PACKS) + ';', '']],
];
let kb = 0, same = 0;
for (const [file, ls] of outputs) { const text = ls.join('\n'); kb += text.length / 1024; if (read(file) === text) same++; else fs.writeFileSync(file, text); }
console.log(`[manifest] ${DEFS.length} lazy defs, ${Object.values(EXT).flat().length} ext ids, ${depOf.size} parts with deps (${Object.keys(DEPS).join(' | ') || '-'}), ${SHOWCASES.length} showcases, ${Object.values(STUBS).flat().length} pack stubs, ${kb.toFixed(0)} KB${same === outputs.length ? ' (unchanged)' : ''} in ${Date.now() - t0} ms`);
process.exit(0);
