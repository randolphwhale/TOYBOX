import {makerOptions} from './parts/makerOptions.js';
import {registerTrim} from './gfx/trim.js';
// Integrator / S4 owns. Part registry built from the franchise aggregator (src/franchises/index.js).
// Each franchise module: { id, defs:[partDef], weapons:[], spells:[], costumes:[] }. Defs get def.franchise = module id
// (unless already set) and def.tier ??= 0, def.tags ??= []. define* results may sit in defs OR in weapons/spells arrays
// (anything with id + category is registered as a part; costume records go to defineCostume's map).
// API: getDef(id), allDefs(), byCategory({franchise}?) (palette-visible, grouped by CATEGORIES),
//      franchises() -> [{...FRANCHISES entry, count, byCategory:{cat:n}}], query({franchise, category, q, unlockedOnly}) -> defs,
//      search(q, {franchise, category}) -> defs ranked best-first (prefixes, synonyms, whole description words; typo /
//      subsequence matches only when the strict pass finds < 4),
//      score(def, q) -> number (0 = no match), counts({franchise, q}) -> {[category]: n},
//      getWeapon(id), getSpell(id), getCostume(id), getProjectile(id), getProp(id), getMount(id), getCraft(id),
//      allWeapons(), allSpells(), allCostumes(), allMounts(), allCrafts().
// W7 0C lazy chunks: in the browser non-meadow defs start as manifest stubs (def.stub = true) until their franchise chunk
// loads: await registry.ensureFor(level) before building a World; ensure(ids), isReady(level), onLoaded(fn) (see below).
// franchise filters accept an id string, an array or a Set of ids (empty / 'all' = every franchise).
// Everything is computed lazily and memoised (defs never change after import), so 1500+ defs stay cheap.
import { CATEGORIES, FRANCHISES } from './core/constants.js';
import { setRegistryForValidation } from './core/LevelStore.js';
import FRANCHISE_MODULES, { IS_EAGER, LAZY_FRANCHISES, loadFranchise, ensureShows, getShowcases, getSpecialShowcases } from './franchises/index.js';
import { IDS, EXT, DEPS } from './franchises/manifest.gen.js';
import * as API from './systems/api.js';
import { shelfOf } from './systems/rideGroups.js';
import { ensureKits, kitsFor, vendorItems } from './kits/load.js';
import { PACKS } from './packs/config.js';
import { packOf, ensurePacks, isPackLoaded, onPackLoaded, chunkPacks, loadedPacks } from './packs/index.js';
import { autoTile } from './terrain/index.js';
import { fitMeasures } from './parts/measures.js';
import { collection } from './core/Collection.js';
import { TOYPACKS, toypackOf, isToypackId, noteToypackDef } from './toypacks/index.js';

const defs = new Map();
const isPart = (d) => d && typeof d === 'object' && typeof d.id === 'string' && typeof d.category === 'string';
const flat = (a) => (Array.isArray(a) ? a.flat(3) : []);
let extra = []; // defs added by addDefs() (tests / late registration)
// W4 category remap (franchise files stay untouched): townsfolk -> 'characters', logic/cutscene/wave parts -> 'logic'.
// def.origCategory keeps the authored category for anything that wants it.
const LOGIC_RE = /^(logic_|camera_mark$|cutscene_trigger$|boss_intro_trigger$|wave_)/;
const CHAR_TAGS = new Set(['npc', 'townsfolk', 'vendor']);
export function remapCategory(d) {
  const c = d.category;
  if ((c === 'contraptions' || c === 'items') && LOGIC_RE.test(d.id)) return 'logic';
  if ((c === 'items' || c === 'contraptions') && Array.isArray(d.tags) && d.tags.some((t) => CHAR_TAGS.has(t)) && !/projector/.test(d.id)) return 'characters';
  return c;
}
function register(d, frId) {
  if (!isPart(d)) return false;
  if (defs.has(d.id)) { if (defs.get(d.id) !== d) console.warn('Duplicate part id', d.id); return false; }
  { const nc = remapCategory(d); if (nc !== d.category) { d.origCategory = d.category; d.category = nc; } }
  if (!d.franchise) d.franchise = frId;
  if (typeof d.label === 'string' && /\b(\w+) \1\b/i.test(d.label)) d.label = d.label.replace(/\b(\w+) \1\b/gi, '$1'); // 'Foam Block Block' -> 'Foam Block'
  if (d.tier == null) d.tier = 0;
  if (!Array.isArray(d.tags)) d.tags = [];
  registerTrim(d); makerOptions(d); fitMeasures(d); defs.set(d.id, d); return true;
}
function registerModule(mod) {
  if (!mod || typeof mod.id !== 'string') { console.warn('[registry] bad franchise module', mod); return; }
  const seen = new Set();
  for (const d of [...flat(mod.defs), ...flat(mod.weapons), ...flat(mod.spells)]) {
    if (seen.has(d)) continue; seen.add(d);
    const st = defs.get(d?.id);
    if (st && st.stub) { defs.delete(d.id); register(d, mod.id); upgradeStub(st, defs.get(d.id)); continue; }
    register(d, mod.id);
  }
}
for (const mod of [...FRANCHISE_MODULES]) registerModule(mod);
// successor toypacks: new pieces (adopted legacy ids need nothing here: toypackOf() claims them by id)
for (const p of TOYPACKS) for (const d of flat(p.defs)) { if (!isPart(d)) continue; d.toypack = p.id; if (register(d, d.franchise || 'meadow')) noteToypackDef(d, p.id); }

// ---------------------------------------------------------------- lazy franchise chunks (stream 0C, PLAN3 3.10)
// In the browser only meadow is loaded at boot; every other franchise is a stub record from manifest.gen.js (same id, label,
// category, franchise, tags, size, scaleMode, hidden, tier, description) so listing, search, counts and LevelStore validation
// work. A stub has no create / colliders; its buildMesh() returns null (editor grey box, empty thumbnail) and starts loading
// its chunk. When a chunk arrives each stub object is upgraded in place (Object.assign of the real def; .stub removed) and
// getDef() returns the real def, registry.version bumps and window gets a 'toybox:registry' event {detail:{franchise, ids}}.
// API: ensure(ids|id) -> Promise, ensureFor(level) -> Promise (the franchises a level's strings name + their DEPS),
//      franchisesFor(level) -> [ids not loaded yet], isReady(level) -> bool, isLoaded(id), loadedFranchises(), franchiseOf(id),
//      ensureAll(), onLoaded(fn) -> unsubscribe.
const ID2FR = new Map(); // lazy part / weapon / spell / costume ... id -> franchise
const DEP_OF = new Map(); // part id -> [franchises its code spawns]
// P3: in the browser meadow is a lazy chunk too (assets/meadow.js): loaded first (ensureFor / ensure / ensureAll chain on it), its
// defs go to the front of the registry (palette order as before); main.js awaits it before building the App
const loadedFr = new Set(IS_EAGER ? ['meadow'] : []);
if (IS_EAGER) for (const id of LAZY_FRANCHISES) loadedFr.add(id);
const listeners = new Set();
const stubHits = new Map(); // franchise -> times a stub was built (diagnostics: registry.stubHits())
function stubBuild() {
  const fr = this.franchise; stubHits.set(fr, (stubHits.get(fr) || 0) + 1);
  ensure(fr);
  return null;
}
function upgradeStub(st, real) {
  if (!st || !real || st === real) return;
  for (const k of Object.keys(st)) if (!(k in real)) delete st[k];
  Object.assign(st, real); delete st.stub;
}
try {
  for (const [k, v] of Object.entries(DEPS || {})) { const frs = k.split(','); for (const id of v) DEP_OF.set(id, frs); }
  for (const [fr, ids] of Object.entries(EXT || {})) for (const id of ids) ID2FR.set(id, fr);
  for (const [franchise, list] of Object.entries(IDS || {})) for (const id of String(list).split(' ')) {
    if (!id) continue;
    ID2FR.set(id, franchise);
    if (IS_EAGER || defs.has(id) || loadedFr.has(franchise)) continue;
    // G0.5: a bare stub (hidden, no label / category yet) until the editor attaches the meta (attachMeta) or the chunk loads
    defs.set(id, { id, label: id, category: 'stub', franchise, tags: [], tier: 0, hidden: true, stub: true, buildMesh: stubBuild });
  }
} catch (e) { console.warn('[registry] bad manifest.gen.js', e); }

const loadingFr = new Set();
const ensurePromises = new Map();
function loadOne(fr) {
  if (loadedFr.has(fr)) return Promise.resolve(true);
  if (fr !== 'meadow' && !LAZY_FRANCHISES.includes(fr)) return Promise.resolve(false);
  if (ensurePromises.has(fr)) return ensurePromises.get(fr);
  if (fr !== 'meadow' && !loadedFr.has('meadow')) { const p0 = loadOne('meadow').then((ok) => { ensurePromises.delete(fr); return ok ? loadOne(fr) : false; }); ensurePromises.set(fr, p0); return p0; }
  loadingFr.add(fr);
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  // G0.5: a franchise chunk that statically imports a pack's files (kit_quest factories, kart track pieces) registers that pack too
  const p = loadFranchise(fr).then((mod) => (mod ? ensurePacks(chunkPacks(fr === 'meadow' ? 'meadow' : 'fr-' + fr)).then(() => mod, () => mod) : mod)).then((mod) => {
    loadingFr.delete(fr); ensurePromises.delete(fr);
    if (!mod) return false;
    if (!loadedFr.has(fr)) {
      const before = new Set(defs.keys());
      if (fr === 'meadow') { const rest = [...defs]; defs.clear(); registerModule(mod); for (const [k, v] of rest) if (!defs.has(k)) defs.set(k, v); }
      else registerModule(mod);
      loadedFr.add(fr);
      for (const d of defs.values()) if (d.stub && !d.pack && d.franchise === fr) { console.warn('[registry] manifest lists ' + d.id + ' but franchise ' + fr + ' does not define it'); }
      gen++; allList = null; memo.clear();
      const ids = []; for (const d of defs.values()) if (d.franchise === fr) ids.push(d.id);
      const ms = typeof performance !== 'undefined' ? Math.round(performance.now() - t0) : 0;
      registry.lastLoads.push({ franchise: fr, ms, added: [...defs.keys()].filter((k) => !before.has(k)).length });
      for (const fn of [...listeners]) { try { fn({ franchise: fr, ids }); } catch (e) { console.error('[registry] listener', e); } }
      try { if (typeof window !== 'undefined' && typeof CustomEvent === 'function') window.dispatchEvent(new CustomEvent('toybox:registry', { detail: { franchise: fr, ids } })); } catch (e) {}
    }
    return true;
  }, (e) => { loadingFr.delete(fr); ensurePromises.delete(fr); console.error('[registry] could not load franchise chunk ' + fr, e); return false; });
  ensurePromises.set(fr, p); return p;
}
function ensure(ids) {
  const list = ids == null ? [] : typeof ids === 'string' ? [ids] : [...ids];
  const todo = list.filter((fr) => !loadedFr.has(fr));
  if (!todo.length) return Promise.resolve(true);
  return Promise.all(todo.map(loadOne)).then((r) => r.every(Boolean));
}
const PREFIX_RE = /^([a-z]+)_[a-z0-9_]+$/; const LAZY_SET = new Set(LAZY_FRANCHISES);
// every lazy franchise named by a level: part types, props, settings (any string equal to a known id) + their code deps
function franchisesFor(level, all = false, packs = null) {
  const out = new Set(); const seen = new Set(); let budget = 400000;
  const add = (fr) => { if (fr && (all || !loadedFr.has(fr))) out.add(fr); };
  if (!loadedFr.has('meadow')) out.add('meadow'); // P3: every level needs the meadow chunk (assets/meadow.js) first
  const visit = (v, depth) => {
    if (v == null || depth > 24 || --budget < 0) return; // deep enough for a piece inside a piece inside a piece
    if (typeof v === 'string') {
      if (packs) { const pk = packOf(v); if (pk && !isPackLoaded(pk)) packs.add(pk); }
      const fr = ID2FR.get(v); if (fr) add(fr); else if (!defs.has(v)) { const m = PREFIX_RE.exec(v); if (m && LAZY_SET.has(m[1])) add(m[1]); } // stale manifest: 'star_new_part'
      const dep = DEP_OF.get(v); if (dep) for (const f of dep) add(f); return;
    }
    if (typeof v !== 'object' || seen.has(v)) return; seen.add(v);
    if (Array.isArray(v)) { for (const x of v) visit(x, depth + 1); return; }
    if (v.props?.stock) for (const id of vendorItems(v.type, v.props.stock)) visit(id, depth + 1);
    for (const k in v) visit(v[k], depth + 1);
  };
  visit(level, 0);
  return [...out];
}
// G0.5 part packs a level needs (src/packs): part types / strings naming a pack part, plus the packs of the kits it uses
const KIT_PACK = Object.fromEntries(Object.entries(PACKS).filter(([, p]) => p.kit).map(([n, p]) => [p.kit, n]));
function packsFor(level) {
  const s = new Set(); franchisesFor(level, false, s);
  try { for (const k of kitsFor(level, true)) { const n = KIT_PACK[k]; if (n && !isPackLoaded(n)) s.add(n); } } catch (e) {}
  return [...s];
}
// a pack landed: swap its stubs for the real defs at the same palette position (stub objects are upgraded in place too)
onPackLoaded(({ pack, files }) => {
  const real = []; for (const ns of Object.values(files || {})) for (const d of flat(ns?.default)) if (isPart(d)) real.push(d);
  if (!real.length) return;
  const swap = new Map(); const fresh = [];
  for (const d of real) {
    try { autoTile(d); } catch (e) {}
    { const nc = remapCategory(d); if (nc !== d.category) { d.origCategory = d.category; d.category = nc; } }
    if (!d.franchise) d.franchise = 'meadow'; if (d.tier == null) d.tier = 0; if (!Array.isArray(d.tags)) d.tags = [];
    if (typeof d.label === 'string' && /\b(\w+) \1\b/i.test(d.label)) d.label = d.label.replace(/\b(\w+) \1\b/gi, '$1');
    registerTrim(d);makerOptions(d);fitMeasures(d);
    const st = defs.get(d.id);
    if (st && st.stub && st !== d) swap.set(d.id, [st, d]); else if (!st) fresh.push(d);
  }
  if (swap.size) { const all2 = [...defs]; defs.clear(); for (const [k, v] of all2) defs.set(k, swap.has(k) ? swap.get(k)[1] : v); }
  for (const [st, d] of swap.values()) upgradeStub(st, d);
  for (const d of fresh) register(d, 'meadow');
  for (const d of defs.values()) if (d.stub && d.pack === pack) console.warn('[registry] pack ' + pack + ' manifest lists ' + d.id + ' but the pack does not define it');
  gen++; allList = null; memo.clear();
  const ids = real.map((d) => d.id);
  registry.lastLoads.push({ pack, added: fresh.length, upgraded: swap.size });
  for (const fn of [...listeners]) { try { fn({ franchise: 'meadow', pack, ids }); } catch (e) { console.error('[registry] listener', e); } }
  try { if (typeof window !== 'undefined' && typeof CustomEvent === 'function') window.dispatchEvent(new CustomEvent('toybox:registry', { detail: { franchise: 'meadow', pack, ids } })); } catch (e) {}
});

// G0.5: tags / descriptions of the franchise stubs and everything but the listing fields of the pack stubs (props schema, hints ...)
// sit in src/franchises/manifest.meta.gen.js, which the editor chunk imports and hands over here once (search, tooltips, Props panel).
let metaDone = false;
function attachMeta(meta) {
  if (metaDone || !meta) return 0; metaDone = true;
  let rows, props; try { rows = JSON.parse(meta.META_JSON || '{}'); props = JSON.parse(meta.PROPS_JSON || '[]').map((p) => JSON.stringify(p)); } catch (e) { console.warn('[registry] bad manifest.meta.gen.js', e); return 0; }
  let n = 0;
  for (const d of defs.values()) {
    if (!d.stub) continue; const r = rows[d.id]; if (!r) continue; n++;
    const [tags, description, rest] = r;
    if (Array.isArray(tags)) d.tags = tags;
    if (description) d.description = description;
    if (rest) { // the manifest's fields replace the bare-stub placeholders (label = id, category 'stub', hidden)
      if (!rest.hidden) delete d.hidden;
      for (const [k, v] of Object.entries(rest)) {
        if (k === 'stub' || k === 'pack' || k === 'kit' || k === 'buildMesh') continue;
        if (k === 'props' && v && typeof v === 'object') { const o = {}; for (const [pk, ix] of Object.entries(v)) { try { o[pk] = JSON.parse(props[ix]); } catch (e) {} } d.props = o; } else d[k] = v;
      }
    }
  }
  gen++; allList = null; memo.clear();
  return n;
}

// ---------------------------------------------------------------- memo caches
let gen = 0; const memo = new Map();
const cached = (key, fn) => { const k = gen + '|' + key; if (!memo.has(k)) { if (memo.size > 300) memo.clear(); memo.set(k, fn()); } return memo.get(k); };
let allList = null;
const all = () => (allList ||= [...defs.values()]);

const frSet = (f) => {
  if (f == null || f === 'all' || f === '') return null;
  const s = f instanceof Set ? f : new Set(Array.isArray(f) ? f : [f]);
  return s.size && !s.has('all') ? s : null;
};
const frKey = (fs) => (fs ? [...fs].sort().join(',') : '*');
// successor: legacy pieces (no toypack) stay registered but are hidden from browsing unless the Legacy library is shown
let showLegacy = false;
const packOfDef = (d) => d.toypack || toypackOf(d.id);
const visible = (d, fs) => { if (d.hidden) return false; const p = packOfDef(d); if (!p && !showLegacy) return false; return !fs || (p ? fs.has(p) : fs.has(d.franchise)); };

// ---------------------------------------------------------------- search
const FR_BY_ID = new Map(FRANCHISES.map((f) => [f.id, f]));
const CAT_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
const idx = new WeakMap();
const words = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
function indexOf(d) {
  let e = idx.get(d); if (e) return e;
  const fr = FR_BY_ID.get(d.franchise); const cat = CAT_BY_ID.get(shelfOf(d));
  const label = String(d.label || d.id).toLowerCase();
  const lw = words(label);
  const tw = [...words(d.id), ...(d.tags || []).flatMap(words), ...words(cat?.label), ...words(d.category)];
  const fw = [...words(fr?.label), ...words(d.franchise)];
  const hay = [label, d.id, (d.tags || []).join(' '), String(d.description || '').toLowerCase(), cat?.label?.toLowerCase() || '', fr?.label?.toLowerCase() || '', d.franchise || ''].join(' ');
  const dw = words(d.description);
  e = { label, lw, tw, fw, hay, dw, name: [label, d.id, (d.tags || []).join(' ')].join(' '), all: [...new Set([...lw, ...tw, ...fw, ...dw])] };
  idx.set(d, e); return e;
}
const subseq = (t, s) => { let i = 0; for (let j = 0; j < s.length && i < t.length; j++) if (s[j] === t[i]) i++; return i === t.length; };
// true when a and b are within one edit (insert / delete / substitute / adjacent swap)
function near1(a, b) {
  const la = a.length, lb = b.length; if (Math.abs(la - lb) > 1) return false;
  let i = 0; while (i < la && i < lb && a[i] === b[i]) i++;
  if (i === la || i === lb) return true;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
// W5 synonyms: a query word also finds parts named with these words ('sword' finds cutlasses and glaives, 'gun' blasters...)
const SYN_SRC = {
  sword: 'blade sabre saber cutlass rapier katana glaive scimitar claymore greatsword longsword broadsword falchion dagger knife',
  gun: 'blaster pistol rifle popper launcher shooter musket blunderbuss gatling revolver zapper sprayer cannon',
  blaster: 'gun pistol rifle zapper', ball: 'football soccer dodgeball basketball volleyball kickball baseball beachball pinball bowling puck orb',
  horse: 'steed pony mustang stallion destrier mare trotter charger unicorn bronco colt',
  ship: 'boat sloop galleon raft frigate schooner vessel starship spaceship cruiser submarine hull',
  boat: 'ship sloop raft canoe kayak dinghy galleon submarine ferry', car: 'kart buggy truck cart racer jeep taxi van hotrod roadster',
  kart: 'car buggy racer', truck: 'lorry van car', plane: 'jet glider biplane aircraft airship', bike: 'bicycle bmx motorbike scooter hoverbike cycle',
  dog: 'hound pup puppy husky wolf', cat: 'kitten kitty feline lion tiger', bird: 'gull crow owl parrot eagle duck chicken cockerel penguin crane',
  gem: 'jewel crystal diamond ruby emerald sapphire shard', jewel: 'gem crystal diamond', money: 'coin cash gold', key: 'keycard',
  house: 'home cottage hut cabin chalet igloo shack tent', home: 'house cottage hut', tree: 'palm pine oak birch willow',
  rock: 'stone boulder pebble', stone: 'rock boulder', magic: 'spell wand staff', health: 'heart potion', life: 'heart potion',
  jump: 'spring trampoline bounce launch', bounce: 'spring trampoline bouncy', trampoline: 'bounce spring bouncy',
  water: 'lake sea ocean river pool pond', lava: 'magma', fire: 'flame burn torch blaze', bomb: 'explosive tnt dynamite grenade',
  hammer: 'mallet maul', axe: 'hatchet', bow: 'crossbow archery', staff: 'wand rod scepter sceptre', wand: 'staff rod scepter sceptre',
  ghost: 'spook phantom specter spectre wraith spirit yokai wisp', robot: 'bot mech droid android automaton', dragon: 'drake wyrm wyvern',
  teleport: 'portal warp', portal: 'teleporter warp', door: 'gate', gate: 'door', spike: 'spikes thorn', platform: 'floor ledge',
  npc: 'townsfolk villager vendor', shop: 'vendor store stall merchant', goal: 'finish win', finish: 'goal', start: 'spawn', checkpoint: 'respawn',
  fish: 'shark eel angler puffer', mount: 'ride rideable steed', ride: 'mount vehicle', vehicle: 'ride kart car', train: 'locomotive loco monorail tram',
  ice: 'frozen snow frost', snow: 'ice frost', lamp: 'light lantern', light: 'lamp lantern torch', chest: 'treasure loot',
  box: 'crate chest', crate: 'box', skeleton: 'bones skull', zombie: 'undead ghoul', knight: 'soldier guard', monster: 'enemy',
  enemy: 'monster baddie', baddie: 'enemy', villain: 'enemy boss', boss: 'villain', spaceship: 'ship starship fighter', rocket: 'missile',
  hat: 'costume', armor: 'armour', armour: 'armor', heal: 'heart potion', potion: 'elixir', sea: 'water ocean', road: 'street', street: 'road',
};
const SYN = new Map(Object.entries(SYN_SRC).map(([k, v]) => [k, v.split(' ')]));
const DESC_SUFFIX = ['', 's', 'es', 'ed', 'ing', 'y'];
function strongScore(t, e) {
  // whole words beat partial prefixes ('car' ranks Monorail Car and karts above Cardboard Box)
  for (let i = 0; i < e.lw.length; i++) if (e.lw[i] === t) return i === 0 ? 105 : 100;
  const syn = SYN.get(t);
  if (syn) for (const a of syn) for (const w of e.lw) if (w === a) return 75;
  if (e.label.startsWith(t)) return 72;
  for (const w of e.lw) if (w.startsWith(t)) return 68;
  for (const w of e.tw) if (w.startsWith(t)) return 55;
  // franchise names only on a whole word (or a long prefix), so 'king' does not pull in all of Crumb Kingdom
  for (const w of e.fw) if (w === t || (t.length >= 5 && w.startsWith(t))) return 45;
  if (t.length >= 4 && e.name.includes(t)) return 40; // 'sword' in 'greatsword', 'ball' in 'dodgeball'
  if (syn) for (const a of syn) { for (const w of e.lw) if (a.length >= 4 && w.startsWith(a)) return 50; for (const w of e.tw) if (w === a) return 42; if (a.length >= 5 && e.name.includes(a)) return 38; }
  if (t.length >= 3) for (const w of e.dw) { if (w.length >= t.length && w.length <= t.length + 3 && w.startsWith(t) && DESC_SUFFIX.includes(w.slice(t.length))) return 30; }
  return 0;
}
function fuzzyScore(t, e) {
  if (t.length >= 4) {
    for (const w of e.all) { if (near1(t, w) || (w.length > t.length && near1(t, w.slice(0, t.length)))) return 18; }
  }
  if (t.length >= 3 && subseq(t, e.label.replace(/[^a-z0-9]/g, ''))) return 10;
  if (t.length >= 3 && e.hay.includes(t)) return 8;
  return 0;
}
const tokenScore = (t, e, fuzzy) => strongScore(t, e) || (fuzzy ? fuzzyScore(t, e) : 0);
// fuzzy = false: only real word matches (prefixes, synonyms, whole description words); typo / subsequence matches need fuzzy
export function scoreDef(d, q, fuzzy = true) {
  const toks = Array.isArray(q) ? q : words(q);
  if (!toks.length) return 1;
  const e = indexOf(d); let total = 0;
  for (const t of toks) { const s = tokenScore(t, e, fuzzy); if (!s) return 0; total += s; }
  if (e.label === toks.join(' ')) total += 60;
  if (d.isTemplate) total -= 5;
  return total;
}
// ranked matches: strict word matches first; typo-tolerant matches only when the strict pass finds almost nothing
function rankedMatches(toks, fs, category) {
  const out = [];
  for (const d of all()) { if (!visible(d, fs) || (category && shelfOf(d) !== category)) continue; const s = toks.length ? scoreDef(d, toks, false) : 1; if (s > 0) out.push([s, d]); }
  if (toks.length && out.length < 4) {
    const have = new Set(out.map((x) => x[1]));
    for (const d of all()) { if (have.has(d) || !visible(d, fs) || (category && shelfOf(d) !== category)) continue; const s = scoreDef(d, toks, true); if (s > 0) out.push([s, d]); }
  }
  out.sort((a, b) => b[0] - a[0] || String(a[1].label).localeCompare(String(b[1].label)));
  return out.map((x) => x[1]);
}

export const registry = {
  async showcaseLevel(name) {
    await Promise.all([loadOne('meadow'), ensureShows()]);
    const entry = [...getShowcases(), ...getSpecialShowcases()].find(s => s.level?.name === name || s.key === name);
    if (!entry) throw new Error('Unknown showcase ' + name);
    return structuredClone(entry.level);
  },
  getDef: (id) => defs.get(id),
  allDefs: () => all().slice(),
  // palette-visible defs grouped by category (hidden defs like projectiles are excluded); optional franchise filter
  byCategory: (opts = {}) => { const fs = frSet(opts?.franchise); return cached('bc:' + frKey(fs), () => { const on = {}; for (const d of all()) if (visible(d, fs)) (on[shelfOf(d)] ||= []).push(d); return CATEGORIES.map((c) => ({ ...c, defs: on[c.id] || [] })); }); },
  // browsing shelves: the toypacks, then (with the Legacy library shown) the 16 legacy worlds as "Legacy" shelves
  franchises: () => cached('fr', () => {
    const shelf = (f, test, extra) => { let count = 0; const byCategory = {}; for (const d of all()) if (!d.hidden && test(d)) { count++; const s = shelfOf(d); byCategory[s] = (byCategory[s] || 0) + 1; } return { ...f, ...extra, count, byCategory }; };
    const packs = TOYPACKS.map((p) => shelf(p, (d) => packOfDef(d) === p.id, { toypack: true }));
    if (!showLegacy) return packs;
    return [...packs, ...FRANCHISES.map((f) => shelf(f, (d) => d.franchise === f.id && !packOfDef(d), { legacy: true, label: 'Legacy: ' + f.label }))];
  }),
  // successor: show or hide the legacy library in every browsing view (palette, search, counts). Loading never depends on it.
  setShowLegacy: (v) => { v = !!v; if (v === showLegacy) return false; showLegacy = v; gen++; return true; },
  showLegacy: () => showLegacy,
  toypackOf: (id) => { const d = defs.get(id); return d ? packOfDef(d) : toypackOf(id); },
  isLegacy: (id) => { const d = defs.get(id); return !(d ? packOfDef(d) : toypackOf(id)); },
  query: ({ franchise, category, q, unlockedOnly } = {}) => {
    const fs = frSet(franchise); let col = null;
    if (unlockedOnly) { try { col = collection(); } catch (e) { col = null; } }
    const toks = words(q);
    return (toks.length ? rankedMatches(toks, fs, category) : all().filter((d) => visible(d, fs) && (!category || shelfOf(d) === category))).filter((d) => !col || col.isUnlocked(d));
  },
  // ranked search across label / description / tags / franchise / category
  search: (q, { franchise, category } = {}) => {
    const toks = words(q); const fs = frSet(franchise);
    return cached('s:' + toks.join(' ') + ':' + frKey(fs) + ':' + (category || ''), () => rankedMatches(toks, fs, category));
  },
  score: (d, q) => scoreDef(d, q),
  counts: ({ franchise, q } = {}) => {
    const fs = frSet(franchise); const toks = words(q);
    return cached('c:' + frKey(fs) + ':' + toks.join(' '), () => { const o = {}; for (const d of (toks.length ? registry.search(q, { franchise }) : all().filter((x) => visible(x, fs)))) { const s = shelfOf(d); o[s] = (o[s] || 0) + 1; } return o; });
  },
  // tests / late registration (e.g. puppeteer perf runs with synthetic defs). Returns how many were added.
  addDefs: (list, franchise = 'meadow') => { let n = 0; for (const d of flat(list)) if (register(d, franchise)) { n++; extra.push(d); } if (n) { gen++; allList = null; } return n; },
  removeDefs: (ids) => { let n = 0; for (const id of ids) { const d = defs.get(id); if (d && extra.includes(d)) { defs.delete(id); n++; } } if (n) { extra = extra.filter((d) => defs.has(d.id)); gen++; allList = null; } return n; },
  get version() { return gen; },
  // ---- lazy franchise chunks (see the block comment above registerModule)
  ensure: (ids) => ensure(ids),
  ensureFor: (level) => loadOne('meadow').then(() => Promise.all([ensure(franchisesFor(level)), ensureKits(level), ensurePacks(packsFor(level))])),
  ensureAll: () => loadOne('meadow').then(() => Promise.all([ensure(LAZY_FRANCHISES), ensurePacks(Object.keys(PACKS))])).then((r) => r.every(Boolean)),
  franchisesFor: (level) => franchisesFor(level),
  isReady: (level) => franchisesFor(level).length === 0 && kitsFor(level).length === 0 && packsFor(level).length === 0,
  attachMeta: (meta) => attachMeta(meta),
  // G0.5 part packs (src/packs/index.js)
  packsFor: (level) => packsFor(level), ensurePacks: (names) => ensurePacks(names), isPackLoaded: (n) => isPackLoaded(n), loadedPacks: () => loadedPacks(), packOf: (id) => packOf(id),
  isLoaded: (fr) => isToypackId(fr) || loadedFr.has(fr),
  isLoading: (fr) => loadingFr.has(fr),
  loadedFranchises: () => [...loadedFr],
  franchiseOf: (id) => defs.get(id)?.franchise || ID2FR.get(id) || null,
  isStub: (d) => !!(typeof d === 'string' ? defs.get(d) : d)?.stub,
  onLoaded: (fn) => { if (typeof fn !== 'function') return () => {}; listeners.add(fn); return () => listeners.delete(fn); },
  lastLoads: [],
  stubHits: () => Object.fromEntries(stubHits),
  getWeapon: API.getWeapon, getSpell: API.getSpell, getCostume: API.getCostume, getProjectile: API.getProjectile,
  getProp: API.getProp, getMount: API.getMount, getCraft: API.getCraft,
  allWeapons: () => API.allWeapons?.() || [], allSpells: () => API.allSpells?.() || [], allCostumes: () => API.allCostumes?.() || [],
  allMounts: () => API.allMounts?.() || [], allCrafts: () => API.allCrafts?.() || [],
};
setRegistryForValidation(registry);
