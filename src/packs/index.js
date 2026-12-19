// G0.5 part packs (src/packs/config.js): palette part files whose bodies load on demand with a lazy chunk (the kit packs ride in
// assets/kit-<kit>.js with their kit engine, the wave-6/7 _base systems in assets/extras.js). The app chunk keeps:
//   - a bare stub def per part (ids in src/packs/manifest.gen.js, written by dev/build/manifest.mjs; every other JSON-safe field of
//     the real def - label, category, tags, size, props schema, description, icon ... - is attached by the editor from
//     manifest.meta.gen.js) + stub: true, pack, kit; buildMesh() starts the load and returns null (grey box / shimmering tile);
//   - the rule / editor registrations of each pack (src/packs/heads/*.js).
// The registry upgrades the stubs in place when a pack lands (src/registry.js onPackLoaded) and registry.ensureFor(level) /
// isReady(level) include the packs a level names (part types, plus the kit packs of the kits it uses).
// API: packStubs(fileKey) -> [stub defs] (browser) | null (Node), ensurePacks(names) -> Promise, isPackLoaded(name), packOf(id),
//      packNames(), onPackLoaded(fn({pack, files: {fileKey: namespace}})) -> unsubscribe, packNS(fileKey) (./ns.js).
// Node (tests, dev scripts): the @eager block imports every body, so all packs are loaded and nothing is a stub.
import { PACKS, PACK_NAMES, FILE_PACK } from './config.js';
import { NS, packNS } from './ns.js';
import { STUBS, CHUNK_PACKS } from './manifest.gen.js';
import './heads/challenge.js';
import './heads/kart.js';
import './heads/quest.js';
import './heads/rpg.js';
import './heads/home.js';
import './heads/battle.js';
import './heads/cards.js';
import './heads/view.js';
import './heads/mode.js';
import './heads/puzzle.js';

export { packNS, PACK_NAMES };
// Literal import() calls so rollup emits each body into its fixed chunk (vite.config.js / dev/build/kitchunks.mjs).
const LOADERS = {
  kart: () => import('./body/kart.js'), battle: () => import('./body/battle.js'), cards: () => import('./body/cards.js'),
  home: () => import('./body/home.js'), rpg: () => import('./body/rpg.js'), challenge: () => import('./body/challenge.js'),
  quest: () => import('./body/quest.js'), view: () => import('./body/view.js'), mode: () => import('./body/mode.js'),
  puzzle: () => import('./body/puzzle.js'), extras: () => import('./body/extras.js'),
};
/* @eager-begin: Node only. vite.config.js replaces everything up to @eager-end with `const EAGER = null;` */
import * as b_kart from './body/kart.js';
import * as b_battle from './body/battle.js';
import * as b_cards from './body/cards.js';
import * as b_home from './body/home.js';
import * as b_rpg from './body/rpg.js';
import * as b_challenge from './body/challenge.js';
import * as b_quest from './body/quest.js';
import * as b_view from './body/view.js';
import * as b_mode from './body/mode.js';
import * as b_puzzle from './body/puzzle.js';
import * as b_extras from './body/extras.js';
const EAGER = { kart: b_kart, battle: b_battle, cards: b_cards, home: b_home, rpg: b_rpg, challenge: b_challenge, quest: b_quest, view: b_view, mode: b_mode, puzzle: b_puzzle, extras: b_extras };
/* @eager-end */
export const IS_EAGER = !!EAGER;
const loaded = new Set();
const loading = new Map();
const listeners = new Set(), extensions = new Set();
const fill = (ns) => { for (const [k, v] of Object.entries(ns || {})) if (FILE_PACK[k]) NS.set(k, v); };
if (EAGER) for (const n of PACK_NAMES) { fill(EAGER[n]); loaded.add(n); }

// ---------------------------------------------------------------- stubs (browser)
let rows = null; const ID2PACK = new Map(); const stubCache = new Map();
function readRows() {
  if (rows) return rows;
  rows = {}; for (const [key, list] of Object.entries(STUBS || {})) rows[key] = String(list).split(' ').filter(Boolean);
  for (const [key, list] of Object.entries(rows)) for (const id of list) ID2PACK.set(id, FILE_PACK[key]);
  return rows;
}
function stubBuild() { ensurePacks([this.pack]); return null; }
export function packStubs(fileKey) {
  if (EAGER) return null;
  if (stubCache.has(fileKey)) return stubCache.get(fileKey);
  const pack = FILE_PACK[fileKey], kit = PACKS[pack]?.kit || null;
  // bare stub: label / category / size / props ... arrive with the editor's meta (registry.attachMeta) or the real def
  const out = (readRows()[fileKey] || []).map((id) => { const st = { id, label: id, category: 'stub', franchise: 'meadow', hidden: true, stub: true, pack, buildMesh: stubBuild }; if (kit) st.kit = kit; return st; });
  stubCache.set(fileKey, out); return out;
}
export const packOf = (id) => (readRows(), ID2PACK.get(id) || null);
export const isPackLoaded = (n) => loaded.has(n);
export const packNames = () => PACK_NAMES.slice();
export const loadedPacks = () => [...loaded];
// Collect franchise additions before the registry consumes the pack, even
// when a lazy franchise finished loading after the registry subscribed.
export function extendPack(fn) { extensions.add(fn); return () => extensions.delete(fn); }
export function onPackLoaded(fn) { if (typeof fn !== 'function') return () => {}; listeners.add(fn); return () => listeners.delete(fn); }

// ---------------------------------------------------------------- loading
// a pack also brings its kit engine (same chunk) and the packs its chunk imports statically (CHUNK_PACKS, e.g. quest -> challenge)
const kitLoader = (kit) => import('../kits/load.js').then((L) => L.ensureKits([kit]));
function loadOne(n) {
  if (loaded.has(n) || !LOADERS[n]) return Promise.resolve(loaded.has(n));
  if (loading.has(n)) return loading.get(n);
  const kit = PACKS[n].kit;
  const p = Promise.all([LOADERS[n](), kit ? kitLoader(kit) : null]).then(([ns]) => {
    loading.delete(n);
    if (loaded.has(n)) return true;
    fill(ns); loaded.add(n);
    const files = {}; for (const k of Object.keys(PACKS[n].files)) files[k] = ns[k];
    for (const fn of [...extensions,...listeners]) { try { fn({ pack: n, files }); } catch (e) { console.error('[packs] listener', e); } }
    try { if (typeof window !== 'undefined' && typeof CustomEvent === 'function') window.dispatchEvent(new CustomEvent('toybox:pack', { detail: { pack: n } })); } catch (e) {}
    return ensurePacks(CHUNK_PACKS?.[PACKS[n].chunk] || []).then(() => true);
  }, (e) => { loading.delete(n); console.error('[packs] could not load pack ' + n, e); return false; });
  loading.set(n, p); return p;
}
export function ensurePacks(names) {
  const list = (names == null ? [] : typeof names === 'string' ? [names] : [...names]).filter((n) => n && !loaded.has(n) && LOADERS[n]);
  if (!list.length) return Promise.resolve(true);
  return Promise.all(list.map(loadOne)).then((r) => r.every(Boolean));
}
// packs a lazy chunk imports statically (a franchise chunk that uses the quest kit's factories, ...): load them alongside
export const chunkPacks = (chunk) => (CHUNK_PACKS?.[chunk] || []).filter((n) => !loaded.has(n));
// a kit engine loaded on its own (ensureKits) evaluates its pack files too: register them
if (!EAGER && typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('toybox:kit', (e) => { const k = e?.detail?.kit; for (const n of PACK_NAMES) if (PACKS[n].kit === k) ensurePacks([n]); });
}
