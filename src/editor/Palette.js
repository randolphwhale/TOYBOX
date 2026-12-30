// S4 owns; rebuilt for v3 by Wave 2 stream V2-03 (Palette and props). Palette (left panel) for ~2,700 parts today, ~6,500 after
// the content waves, across 16 Toy Sets (franchises). Mixed into EditorUI.prototype (see EditorUI.js; these methods win over
// same-named class methods such as refreshRecent).
// - Toy Sets chips ("All" + 16, multi-select, persisted in localStorage 'toybox.ui.v1' {franchises:[...]}); a chip loads its
//   lazy chunk at once and the header shows a "Loading <set>…" pill until it lands
// - category rail with counts that follow the Toy Sets filter (and the search while searching); Favourites and Recent first
// - search: ranked (registry.search: prefixes, synonyms, typo tolerance) + maker words (PAL_SYN: "lift" finds elevators,
//   "climb" ladders / nets / poles…) + filters typed in the box: in:<set> (or set:), cat:<category>, #tag, is:fav, is:recent.
//   ↓ from the box walks the grid with the arrow keys, Enter places, Esc goes back; nothing found -> did-you-mean chips
// - favourites: star on a tile, right-click a tile, or the button in the part info; Recent keeps the last 24 parts
// - virtualised grid: only visible rows (+1 slack) exist in the DOM; tiles cached; scales to 10k defs
// - thumbnails only for tiles on screen (IntersectionObserver), 3 per frame, LRU + optional persistent cache (gfx/thumbnails.js);
//   stub tiles (chunk not loaded yet) shimmer and ask for their chunk; empty renders get an icon tile, never a blank square
// - Kit parts shelf: when the open game's systems (while editing its level) or level.settings.kits switch kits on, a rail
//   entry lists their parts (KIT_SHELVES / kitOf: def.kit, def.kits, tag 'kit:<k>', else id patterns); follows store 'settings'
// - locked tiles (core/Collection.js, read defensively): silhouette + padlock; "Unlock everything" toggle
// Pure helpers exported for tests: parseQuery(q), expandSynonyms(words), PAL_SYN, RECENT_MAX, suggestFor(q, defs), KIT_SHELVES, kitOf(def).
import { inForce } from './SystemsDisplays.js';
import { isToypackId } from '../toypacks/index.js';
import { CATEGORIES, FRANCHISES, getFranchise } from '../core/constants.js';
import * as COL from '../core/Collection.js';
import { makeThumbnail, peekThumbnail, loadThumbnail, thumbnailStats } from '../gfx/thumbnails.js';
import { icon } from './icons.js';
import { h, esc } from './dom.js';
import { getItem, setItem } from './Storage.js';
import { scoreDef } from '../registry.js';
import { shelfOf } from '../systems/rideGroups.js';
import { ensureKits, isKitLoaded } from '../kits/load.js';

export const UI_KEY = 'toybox.ui.v1';
export const RECENT_MAX = 24;
const COLS = 3;
export const glyph = (f) => (f?.glyph ? f.glyph + '\uFE0E' : '?'); // text presentation (no colour emoji)
export const hex = (n) => '#' + ((n ?? 0x888888) >>> 0).toString(16).padStart(6, '0').slice(-6);
export function readUiPrefs() { try { const o = JSON.parse(getItem(UI_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
export function writeUiPrefs(patch) { try { setItem(UI_KEY, JSON.stringify({ ...readUiPrefs(), ...patch })); } catch (e) {} }

// ---- collection access (S2 owns Collection.js; never let it break the palette)
export function col() { try { return COL.collection?.() || null; } catch (e) { return null; } }
export const tierTokens = () => (Array.isArray(COL.TIER_TOKENS) ? COL.TIER_TOKENS : [0, 5, 15, 30]);
export function isLocked(d) {
  if (!d || d.isTemplate || !d.tier) return false;
  const c = col(); if (!c) return false;
  try { return !c.isUnlocked(d); } catch (e) { return false; }
}
export function lockInfo(d) {
  const c = col(); const need = tierTokens()[d?.tier | 0] ?? 0; let have = 0;
  try { have = c?.tokens?.(d.franchise) | 0; } catch (e) {}
  return { need, have, left: Math.max(0, need - have), fr: getFranchise(d?.franchise) };
}
export function unlockAllOn() { try { return !!col()?.unlockAll; } catch (e) { return false; } }
export function setUnlockAll(v) { const c = col(); if (!c) return false; try { c.unlockAll = !!v; return true; } catch (e) { return false; } }

// ---- search helpers (pure)
// Maker words -> words parts are actually named with. registry.search already knows object synonyms (sword / blade, car / kart…);
// these cover how people describe what they want to BUILD. A query word with an entry also searches each listed word.
export const PAL_SYN = {
  lift: 'elevator platform', elevator: 'lift', stairs: 'staircase stair steps', stair: 'staircase steps', steps: 'stair staircase', slope: 'ramp incline',
  incline: 'ramp slope', hill: 'mound ramp', wall: 'fence barrier', barrier: 'wall fence gate', hazard: 'spike saw laser lava fire crusher', trap: 'spike saw pit crusher',
  danger: 'spike saw lava', collectible: 'coin gem star token', pickup: 'coin heart gem', climb: 'ladder net pole rope vine bars', climbing: 'ladder net pole rope vine',
  ladder: 'climb', vine: 'rope ladder', rope: 'vine', zone: 'trigger territory volume', area: 'zone trigger territory', volume: 'zone trigger territory',
  camera: 'cam', cam: 'camera', switch: 'button lever plate', button: 'switch plate', lever: 'switch', plate: 'switch button pressure', pressure: 'plate',
  spawn: 'start checkpoint', save: 'checkpoint', moving: 'platform elevator conveyor', mover: 'track platform', path: 'track rail', track: 'path rail road ribbon',
  rail: 'track grind', bouncy: 'spring trampoline bounce', launcher: 'cannon spring catapult', cannon: 'launcher', person: 'npc townsfolk', people: 'npc townsfolk',
  sign: 'signpost board', text: 'sign signpost', note: 'sign', timer: 'clock countdown', clock: 'timer', floor: 'block ground platform tile', ground: 'floor block grass',
  block: 'cube brick', cube: 'block', fence: 'wall railing', bridge: 'plank', tunnel: 'pipe tube', pipe: 'tunnel tube', tube: 'pipe tunnel', island: 'land terrain',
  mountain: 'cliff peak hill', cliff: 'wall rock', win: 'goal star finish', end: 'goal finish', race: 'kart checkpoint ring lap', fight: 'arena battle boss', pet: 'pal',
  pal: 'pet', furniture: 'chair table bed sofa shelf', decor: 'decoration flower plant', plant: 'flower bush tree', bush: 'shrub hedge', flower: 'plant',
  light: 'lamp lantern torch', pool: 'water', lake: 'water', ocean: 'water sea', river: 'water stream', wind: 'fan gust', fan: 'wind', ice: 'slippery frozen',
  slippery: 'ice', sticky: 'glue honey', heal: 'heart', life: 'heart', shield: 'armor armour', weapon: 'sword blaster bow hammer', npc: 'townsfolk villager',
  hub: 'door portal level', level: 'door portal', exit: 'door goal portal', entrance: 'door entry', gem: 'crystal jewel', secret: 'hidden', hidden: 'secret',
  terrain: 'land shape', shape: 'terrain land', group: 'formation', spinner: 'spin rotating', rotating: 'spin spinner', spin: 'rotating spinner',
};
const WORD = /[^a-z0-9#:]+/;
export function expandSynonyms(words) {
  const alts = [];
  words.forEach((w, i) => { const s = PAL_SYN[w]; if (s) for (const a of s.split(' ')) if (a && a !== w) alts.push(words.map((x, j) => (j === i ? a : x))); });
  return alts.slice(0, 10);
}
// "in:frost cat:enemies #boss spiky is:fav" -> {text: 'spiky', fr: ['frost'], cat: 'enemies', tags: ['boss'], fav: true}
const OLD_CATS = { vehicle: 'rides', vehicles: 'rides', mount: 'rides', mounts: 'rides' }; // cat:mounts, from before Karts and Rides
export function parseQuery(q, franchises = FRANCHISES, categories = CATEGORIES) {
  const out = { text: '', fr: [], cat: '', tags: [], fav: false, recent: false, raw: String(q || '') };
  const rest = [];
  const frBy = (s) => franchises.find((f) => f.id === s || String(f.label).toLowerCase().replace(/[^a-z0-9]/g, '') === s || String(f.label).toLowerCase().split(/\s+/).includes(s) || f.id.startsWith(s) && s.length >= 3);
  const catBy = (s0) => { const s = OLD_CATS[s0] || s0; return categories.find((c) => c.id === s || String(c.label).toLowerCase() === s || c.id.startsWith(s) && s.length >= 3 || String(c.label).toLowerCase().startsWith(s) && s.length >= 3); };
  for (const tok of String(q || '').toLowerCase().split(/\s+/).filter(Boolean)) {
    let m;
    if ((m = /^(in|set|toyset|world|fr):(.+)$/.exec(tok))) { const f = frBy(m[2].replace(/[^a-z0-9]/g, '')); if (f) out.fr.push(f.id); continue; }
    if ((m = /^(cat|category|c):(.+)$/.exec(tok))) { const c = catBy(m[2]); if (c) out.cat = c.id; continue; }
    if ((m = /^#(.+)$/.exec(tok))) { out.tags.push(m[1]); continue; }
    if (tok === 'is:fav' || tok === 'is:favourite' || tok === 'is:favorite' || tok === 'fav:') { out.fav = true; continue; }
    if (tok === 'is:recent') { out.recent = true; continue; }
    rest.push(tok);
  }
  out.text = rest.join(' ').split(WORD).filter(Boolean).join(' ');
  return out;
}
// nearest label words for a query that found nothing ("did you mean"), by edit distance <= 2 on words of 4+ letters
function edit(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
export function suggestFor(q, defs, max = 4) {
  const t = String(q || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
  if (!t.length) return [];
  const seen = new Map();
  for (const d of defs) {
    if (d.hidden) continue;
    for (const w of String(d.label || '').toLowerCase().split(/[^a-z0-9]+/)) {
      if (w.length < 3 || seen.has(w)) continue;
      const e = Math.min(...t.map((x) => edit(x, w))); if (e <= (w.length >= 6 ? 2 : 1)) seen.set(w, e);
    }
  }
  return [...seen.entries()].sort((a, b) => a[1] - b[1] || a[0].length - b[0].length).slice(0, max).map((x) => x[0]);
}

// ---- styles owned by the palette (editor2.css belongs to the Shell stream)
const PAL_CSS = `
.tb-pal-load{display:none;align-items:center;gap:5px;margin:0 12px 6px;padding:3px 8px;border-radius:9px;background:#eef3ff;color:#3d63c9;font:800 11px var(--font)}
.tb-pal-load.show{display:flex}
.tb-pal-load i{width:11px;height:11px;border-radius:50%;border:2px solid #b9cbf6;border-top-color:#3d63c9;animation:tbSpin .8s linear infinite;flex:none}
@keyframes tbSpin{to{transform:rotate(360deg)}}
.tb-thumb.stub{position:relative;overflow:hidden}
.tb-thumb.stub::after{content:'';position:absolute;inset:0;background:linear-gradient(100deg,transparent 20%,rgba(255,255,255,.55) 50%,transparent 80%);animation:tbShimmer 1.2s ease-in-out infinite}
@keyframes tbShimmer{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
.tb-thumb.icon{flex-direction:column;gap:1px;color:#fff;font:900 9px/1 var(--font);text-transform:uppercase;letter-spacing:.4px;box-shadow:inset 0 -4px 0 rgba(0,0,0,.12)}
.tb-thumb.icon span{opacity:.9;max-width:92%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-tile.kbd{box-shadow:0 0 0 3px var(--blue) inset,0 3px 0 #c9d6f5!important}
.tb-qhint{display:flex;flex-wrap:wrap;gap:4px;margin:0 12px 6px}
.tb-qhint button{border:0;border-radius:8px;height:22px;padding:0 7px;background:var(--soft);color:var(--ink2);font:800 10.5px var(--font);cursor:pointer;display:inline-flex;align-items:center;gap:3px}
.tb-qhint button:hover{background:var(--soft2);color:var(--ink)}
.tb-qhint button.on{background:var(--ink);color:#fff}
.tb-qhint button i{font-style:normal;width:14px;height:14px;border-radius:5px;display:grid;place-items:center;color:#fff;font:900 8.5px/1 var(--font)}
.tb-empty .tb-dym{display:flex;flex-wrap:wrap;justify-content:center;gap:5px;margin-top:8px}
.tb-empty .tb-dym button{border:0;border-radius:9px;height:26px;padding:0 9px;background:#fff;color:var(--blue2);font:800 12px var(--font);cursor:pointer;box-shadow:0 0 0 1.5px var(--line) inset}
.tb-recent-all{border:0;flex:none;height:30px;padding:0 6px;border-radius:9px;background:transparent;color:var(--ink3);font:800 10px var(--font);cursor:pointer}
.tb-recent-all:hover{background:var(--soft2);color:var(--ink)}
`;
let cssDone = false;
function injectCss() { if (cssDone || typeof document === 'undefined' || !document.head) return; cssDone = true; try { document.head.append(h('style', { id: 'tb-v203-palette' }, PAL_CSS)); } catch (e) {} }
const hayMap = new WeakMap();
function nameHay(d) { let s = hayMap.get(d); if (s === undefined) { s = (String(d.label || '') + ' ' + d.id + ' ' + (d.tags || []).join(' ')).toLowerCase(); hayMap.set(d, s); } return s; }
const RECENT_STYLE = { color: '#5b6488', bg: '#eef0f7', icon: 'clock' };
const KITS_STYLE = { color: '#b0479a', bg: '#fbeaf6', icon: 'gear' };
// Game kits (game.systems / level.settings.kits, V2-08) -> a "Kit parts" shelf. A def joins a kit by def.kit / def.kits / tag
// 'kit:<k>' (for new content), else by the id patterns below (today's parts).
export const KIT_SHELVES = {
  kart: { label: 'Kart racing', re: /^(circuit_|garage_|kart$|race_ring$|finish_line$|race_finish$|boost_ring$|travel_landing_pad$)/ },
  battle: { label: 'Pet battles', re: /^(pal_|hatch_|gear_pal_|arena_|team_flag$)/ },
  rpg: { label: 'RPG', re: /^(npc_|shop_|vendor_stall$|quest_|mana_|realm_(heart|mana)_potion$|realm_grand_elixir$|tinker_|fusion_)/ },
  cards: { label: 'Trading cards', re: /^(sticker_|boxgen_)/ },
  home: { label: 'Home & cosy', re: /^(hub_(rug|lamp|crate_stack|banner)$|pal_house$|campfire$|night_lamp$|sunflower$|flowers$|bush$|fun_jukebox$|stable_(hay_bale|rail_fence)$)/ },
  challenge: { label: 'Challenge', re: /^(style_|bonus_star$|rule_timer$|star_gate$|progress_door$|time_clock$|checkpoint$|var_display$|counter_display$)/ },
};
export function kitOf(d) {
  if (!d) return [];
  const own = [].concat(d.kit || [], d.kits || [], (d.tags || []).filter((t) => typeof t === 'string' && t.startsWith('kit:')).map((t) => t.slice(4)));
  if (own.length) return own.filter((k) => KIT_SHELVES[k]);
  return Object.keys(KIT_SHELVES).filter((k) => KIT_SHELVES[k].re.test(d.id || ''));
}

export const paletteMethods = {
  initPaletteState() {
    injectCss();
    const p = readUiPrefs();
    this.frFilter = new Set((Array.isArray(p.franchises) ? p.franchises : []).filter((id) => getFranchise(id) || isToypackId(id)));
    this.frLoading = new Set(); // before ensureFr: a saved Toy Sets filter used to throw here at boot ("reading 'add'")
    if (this.frFilter.size) this.ensureFr([...this.frFilter]); // 0C: the saved Toy Sets chips' chunks
    this.vDefs = []; this.vKey = ''; this.vRange = [-1, -1]; this.rowH = 0; this.tileCache = new Map(); this.kIdx = -1;
    // Recent: the Editor's list (ed.recent, 24 deep, saved in its prefs; filled when a part is placed) is the source of truth;
    // this._recents is only a fallback for an editor without one
    const ed = this.ed;
    this._recents = (Array.isArray(p.recent) ? p.recent : []).filter((x) => typeof x === 'string').slice(0, RECENT_MAX);
    this.frLoading ||= new Set();
    try { ed?.registry?.onLoaded?.(({ franchise }) => { this.frLoading.delete(franchise); this.refreshLoadPill(); }); } catch (e) {}
    this.thumbIO = typeof IntersectionObserver === 'function' ? new IntersectionObserver((ents) => {
      // keep on-screen order (top-left first): queue the batch at the front in DOM order, not reversed one by one
      const batch = []; for (const en of ents) if (en.isIntersecting) { this.thumbIO.unobserve(en.target); const d = en.target._def; if (d && !batch.includes(d)) batch.push(d); }
      for (let i = batch.length - 1; i >= 0; i--) this.requestThumb(batch[i]);
    }, { rootMargin: '60px' }) : null;
    addEventListener('resize', () => { this.rowH = 0; this.renderWindow(true); });
    // idle: load the chunks your favourites and recent parts live in, so those tiles are real at once
    const warmFr = () => { const frs = new Set(); for (const id of [...(ed?.favs || []), ...this.recentIds()]) { const d = ed?.def?.(id); if (d?.stub && d.franchise) frs.add(d.franchise); } if (frs.size) this.ensureFr([...frs], true); };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(warmFr, { timeout: 5000 }); else setTimeout(warmFr, 2500);
  },
  // ---- lazy Toy Set chunks
  ensureFr(ids, quiet = false) {
    const reg = this.ed?.registry; if (!reg?.ensure) return;
    const todo = ids.filter((id) => id && reg.isLoaded && !reg.isLoaded(id));
    if (!todo.length) return;
    if (!quiet) for (const id of todo) this.frLoading.add(id);
    this.refreshLoadPill();
    try { const pr = reg.ensure(todo); pr?.then?.(() => { for (const id of todo) this.frLoading.delete(id); this.refreshLoadPill(); }, () => { for (const id of todo) this.frLoading.delete(id); this.refreshLoadPill(); this.toast?.('Could not load some parts: try again in a moment', 'info', 2000); }); } catch (e) {}
  },
  refreshLoadPill() {
    if (!this.loadPill) return;
    const ids = [...(this.frLoading || [])].filter((id) => !this.ed.registry.isLoaded?.(id));
    this.loadPill.classList.toggle('show', ids.length > 0);
    if (ids.length) this.loadPill.replaceChildren(h('i'), `Loading ${ids.map((id) => getFranchise(id)?.label || id).slice(0, 2).join(', ')}${ids.length > 2 ? ` +${ids.length - 2}` : ''}…`);
  },
  frFilterArg() { return this.frFilter.size ? this.frFilter : null; },
  setFrFilter(ids, label) {
    this.ensureFr([...(ids || [])]); // 0C: a Toy Set chip loads its chunk at once
    this.frFilter = new Set(ids); writeUiPrefs({ franchises: [...this.frFilter] });
    this.renderChips(); this.renderGrid();
    if (label) this.toast(label, 'info', 1300);
  },
  toggleFr(id) {
    if (id === 'all') return this.setFrFilter([]);
    const s = new Set(this.frFilter); if (s.has(id)) s.delete(id); else s.add(id);
    if (s.size === FRANCHISES.length) s.clear();
    this.setFrFilter(s);
  },
  // ---- recent
  recentIds() { return Array.isArray(this.ed?.recent) ? this.ed.recent.slice(0, RECENT_MAX) : this._recents || []; },
  pushRecent(id, render = true) {
    if (!id) return;
    if (typeof this.ed?.addRecent === 'function') { this.ed.addRecent(id); return; }
    this._recents = [id, ...(this._recents || []).filter((x) => x !== id)].slice(0, RECENT_MAX);
    writeUiPrefs({ recent: this._recents });
    if (render) this.refreshRecent();
  },
  // a piece taken off the shelf since it was last used or starred is not offered again (the stored lists are left alone)
  offeredDefs(ids) { return [...ids].map((id) => this.ed.def(id)).filter((d) => d && !(d.hidden && d.category !== 'stub')); },
  recentDefs() { return this.offeredDefs(this.recentIds()); },
  refreshRecent() {
    if (!this.recentRow) return;
    const ed = this.ed; const defs = this.recentDefs().slice(0, 8);
    const show = defs.length && !String(this.search || '').trim() && this.cat !== 'recent';
    this.recentRow.classList.toggle('tb-hidden', !show); if (!show) return;
    this.recentRow.replaceChildren(h('span', { class: 'tb-recent-lbl', html: icon('clock', 14) + 'Recent' }),
      ...defs.map((d) => h('button', { class: 'tb-recent-item' + (ed.placeType === d.id && ed.tool !== 'select' ? ' on' : ''), 'data-tip': d.label || d.id, 'data-sub': d.isTemplate ? 'Template' : 'Recently used • right-click to favourite', onclick: () => ed.pickType(d.id),
        oncontextmenu: (e) => { e.preventDefault(); if (!d.isTemplate) ed.toggleFav(d.id); } }, this.thumbEl(d, 34))),
      ...(this.recentIds().length > 8 ? [h('button', { class: 'tb-recent-all', 'data-tip': `All ${this.recentIds().length} recent parts`, onclick: () => this.showCat('recent') }, 'All')] : [])); // (replaceChildren prints a bare null as text)
  },
  palCatStyle(id) { return id === 'recent' ? RECENT_STYLE : id === 'kits' ? KITS_STYLE : this.catStyle(id); },
  // kits switched on for what is being edited: the open game's systems while editing one of its levels, else level.settings.kits
  activeKits() {
    let sys = null, rows = null; try { rows = inForce(this.ed.store.getLevel()).systems; } catch (e) {} // turned on in Systems & displays
    try { const GB = window.__tbGameBoard; const g = GB?.currentGame?.(); if (g && GB.editingLevel?.()) sys = g.systems; } catch (e) {}
    if (!sys) { try { sys = this.ed.store?.getLevel?.()?.settings?.kits; } catch (e) {} }
    if (!this._kitSub && this.ed.store?.on) { // Level Settings writes kits through the store's 'settings' event
      this._kitSub = true; this._kitSig = '';
      try { this.ed.store.on('settings', () => { const sig = this.activeKits().join(); if (sig !== this._kitSig) { this._kitSig = sig; this.renderGrid(); } }); } catch (e) {}
    }
    const on = Array.isArray(sys) ? new Set(sys) : sys && typeof sys === 'object' ? new Set(Object.keys(sys).filter((k) => sys[k])) : null; // ['kart'] or { kart: true }
    const kits = Object.keys(KIT_SHELVES).filter((k) => on?.has(k) || rows?.[k]?.on === true);
    this._kitSig = kits.join(); return kits;
  },
  kitDefs(kits = this.activeKits()) {
    if (!kits.length) return [];
    const ks = new Set(kits); return this.paletteDefs().filter((d) => kitOf(d).some((k) => ks.has(k)));
  },
  showCat(id) { this.cat = id; if (this.search) { this.search = ''; this.searchInput.value = ''; this.clearBtn.classList.add('tb-hidden'); } this.renderGrid(); },
  buildPalette() {
    this.initPaletteState();
    this.chips = h('div', { class: 'tb-frchips', role: 'toolbar', 'aria-label': 'Toy Sets filter' });
    this.rail = h('div', { class: 'tb-rail' });
    this.searchInput = h('input', { type: 'text', placeholder: 'Search parts…', spellcheck: 'false', 'aria-label': 'Search parts', 'data-tip': 'Search every part', 'data-sub': 'Try words like lift, climb or hazard. Filters: in:frost, cat:enemies, #tag, is:fav. ↓ walks the results, Enter places',
      oninput: (e) => { this.search = e.target.value; this.kIdx = -1; this.clearBtn.classList.toggle('tb-hidden', !this.search); this.scheduleGrid(); },
      onkeydown: (e) => this.searchKey(e) });
    this.clearBtn = h('button', { class: 'tb-hidden', 'aria-label': 'Clear search', html: icon('close', 16), onclick: () => { this.searchInput.value = ''; this.search = ''; this.renderGrid(); this.clearBtn.classList.add('tb-hidden'); this.searchInput.focus(); } });
    this.palTitle = h('div', { class: 'tb-pal-title' });
    this.lockBtn = h('button', { class: 'tb-pal-hbtn', onclick: () => this.toggleUnlockAll() });
    const worlds = h('button', { class: 'tb-pal-hbtn', 'data-tip': 'Browse Toy Sets', 'data-sub': 'Every set of parts, the Toy box, showcase levels and the Field Guide', html: icon('globe', 18), onclick: () => this.openWorlds() });
    this.vSpacer = h('div', { class: 'tb-vspacer' });
    this.vWin = h('div', { class: 'tb-vwin' });
    this.grid = h('div', { class: 'tb-grid tb-vgrid', tabindex: '-1', onscroll: () => this.onGridScroll(), onkeydown: (e) => this.gridKey(e) }, this.vSpacer, this.vWin);
    this.info = h('div', { class: 'tb-info' });
    this.recentRow = h('div', { class: 'tb-recent' });
    this.loadPill = h('div', { class: 'tb-pal-load', role: 'status', 'aria-live': 'polite' });
    this.qHint = h('div', { class: 'tb-qhint tb-hidden' });
    this.stampBar = h('div', { class: 'tb-stampbar tb-hidden' }, h('button', { class: 'tb-stampbar-btn', 'data-tip': 'Save the selected parts as a stamp', 'data-key': 'Ctrl Shift S', onclick: () => this.openSaveStamp(), html: icon('plus', 15) + 'Stamp the selection' }));
    this.palette = h('div', { class: 'tb-palette tb-palette2' }, this.chips,
      h('div', { class: 'tb-pal-body' }, this.rail,
        h('div', { class: 'tb-pal-main' }, h('div', { class: 'tb-pal-head' }, h('div', { class: 'tb-pal-titlerow' }, this.palTitle, this.lockBtn, worlds),
          h('label', { class: 'tb-search' }, h('span', { html: icon('search', 18) }), this.searchInput, this.clearBtn)), this.loadPill, this.qHint, this.recentRow, this.stampBar, this.grid, this.info)));
    this.root.append(this.palette);
    this.renderChips(); this.refreshLoadPill();
    // warm the search index while idle so the first keystroke is instant
    const warm = () => { try { this.ed.registry.search?.('warmup'); } catch (e) {} };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(warm, { timeout: 3000 }); else setTimeout(warm, 1500);
  },
  // ---- keyboard: search box and grid
  searchKey(e) {
    if (e.key === 'Escape') { if (this.search) { e.target.value = ''; this.search = ''; this.clearBtn.classList.add('tb-hidden'); this.renderGrid(); } else e.target.blur(); e.stopPropagation(); return; }
    if (e.key === 'Enter') { const i = this.kIdx >= 0 ? this.kIdx : this.vDefs.findIndex((x) => !isLocked(x)); const d = this.vDefs[i]; if (d) { if (isLocked(d)) this.lockedClick(d); else this.ed.pickType(d.id); } e.target.blur(); return; }
    if (e.key === 'ArrowDown' && this.vDefs.length) { e.preventDefault(); this.setKIdx(Math.max(0, this.kIdx)); this.grid.focus({ preventScroll: true }); }
  },
  gridKey(e) {
    if (this.kIdx < 0 || !this.vDefs.length) return;
    const n = this.vDefs.length; let i = this.kIdx;
    if (e.key === 'ArrowRight') i++; else if (e.key === 'ArrowLeft') i--; else if (e.key === 'ArrowDown') i += COLS; else if (e.key === 'ArrowUp') { if (i < COLS) { this.setKIdx(-1); this.searchInput.focus(); e.preventDefault(); e.stopPropagation(); return; } i -= COLS; }
    else if (e.key === 'Enter' || e.key === ' ') { const d = this.vDefs[i]; if (d) { if (isLocked(d)) this.lockedClick(d); else { this.ed.pickType(d.id); this.setKIdx(-1); this.grid.blur(); } } e.preventDefault(); e.stopPropagation(); return; } // the arrow keys move the piece now
    else if (e.key === 'Escape') { this.setKIdx(-1); this.searchInput.focus(); e.preventDefault(); e.stopPropagation(); return; }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { this.setKIdx(-1); this.searchInput.focus(); return; } // typing goes back to the box
    else return;
    e.preventDefault(); e.stopPropagation();
    this.setKIdx(Math.max(0, Math.min(n - 1, i)));
  },
  setKIdx(i) {
    this.kIdx = i;
    for (const el of this.vWin.querySelectorAll('.tb-tile.kbd')) el.classList.remove('kbd');
    if (i < 0) { this.setInfo(null); return; }
    const rh = this.measureRow() || 112; const row = Math.floor(i / COLS);
    const top = row * rh, bot = top + rh; const g = this.grid;
    if (top < g.scrollTop) g.scrollTop = top; else if (bot > g.scrollTop + g.clientHeight) g.scrollTop = bot - g.clientHeight + 4;
    this.renderWindow(true);
    const d = this.vDefs[i]; const el = d && this.tileCache.get(d.id); if (el) el.classList.add('kbd');
    if (d) this.setInfo(d);
  },
  renderChips() {
    const frs = this.ed.registry.franchises?.() || FRANCHISES.map((f) => ({ ...f, count: 0 }));
    const any = this.frFilter.size > 0;
    const all = h('button', { class: 'tb-frchip all' + (any ? '' : ' on'), 'data-tip': 'All Toy Sets', 'data-sub': 'Show parts from every set', onclick: () => this.toggleFr('all') }, 'All');
    this.chips.replaceChildren(all, ...frs.map((f) => h('button', {
      class: 'tb-frchip' + (this.frFilter.has(f.id) ? ' on' : '') + (any && !this.frFilter.has(f.id) ? ' dim' : ''), style: { '--fr': hex(f.color), '--fr2': hex(f.accent) },
      'data-tip': f.label, 'data-sub': `${f.count} parts • click to ${this.frFilter.has(f.id) ? 'hide' : 'show'} • double-click: only this set`, 'aria-pressed': String(this.frFilter.has(f.id)), 'aria-label': f.label,
      onclick: (e) => { if (e.detail > 1) return; this.toggleFr(f.id); }, ondblclick: () => this.setFrFilter([f.id], 'Only ' + f.label),
    }, h('span', {}, glyph(f)))));
  },
  toggleUnlockAll() {
    const v = !unlockAllOn();
    if (!setUnlockAll(v)) { this.toast('Collection is not available yet', 'info'); return; }
    this.toast(v ? 'Everything unlocked for building' : 'Locked parts need tokens again', 'good', 1600);
    this.renderGrid(); if (this.modal.open && this.worldsOpen) this.openWorlds(this.worldsTab);
  },
  refreshLockBtn() {
    const on = unlockAllOn(); const c = col();
    this.lockBtn.classList.toggle('tb-hidden', !c);
    this.lockBtn.classList.toggle('on', on);
    this.lockBtn.innerHTML = icon(on ? 'unlock' : 'lock', 18);
    this.lockBtn.dataset.tip = on ? 'Unlock everything: ON' : 'Unlock everything: off';
    this.lockBtn.dataset.sub = on ? 'Click to use your token unlocks again' : 'Click to build with every part, even ones you have not unlocked';
  },
  // ---- thumbnails: only for tiles that are on screen
  thumbEl(def, size = 64) {
    if (!def) return h('div', { class: 'tb-thumb' });
    const url = peekThumbnail(def.id);
    const cs = this.palCatStyle(shelfOf(def));
    const dim = size === 64 ? {} : { width: size + 'px', height: size + 'px' }; // 64 = palette tile: CSS sizes it (52 px in the compact layout)
    if (url === undefined) {
      const el = h('div', { class: 'tb-thumb loading' + (def.stub ? ' stub' : ''), dataset: { thumb: def.id, size: String(size) }, style: { background: cs.bg, color: cs.color, ...dim }, html: icon(def.icon && def.isTemplate ? def.icon : cs.icon, Math.round(size * 0.42)) });
      el._def = def;
      if (this.thumbIO) this.thumbIO.observe(el); else this.requestThumb(def);
      return el;
    }
    if (url) return h('div', { class: 'tb-thumb', style: { background: cs.bg, ...dim } }, h('img', { src: url, alt: '', draggable: 'false', style: dim }));
    // nothing to draw (editor-only marker, empty mesh): an icon tile in the category colour, never a blank square
    return h('div', { class: 'tb-thumb icon', style: { background: `linear-gradient(160deg, ${cs.color}cc, ${cs.color})`, ...dim }, html: icon(def.icon || cs.icon, Math.round(size * 0.4)) + (size >= 48 ? `<span>${esc(String(def.label || def.id).split(/\s+/)[0])}</span>` : '') });
  },
  requestThumb(def, front = true) {
    if (peekThumbnail(def.id) !== undefined) return;
    if (def.stub) { // tile redraws when the chunk lands (a franchise chunk, or the kit chunk a kit part meshes from)
      if (def.pack) { try { this.ed?.registry?.ensurePacks?.([def.pack])?.catch?.(() => {}); } catch (e) {} return; } // G0.5 part pack (its kit comes along)
      if (def.kit && !isKitLoaded(def.kit)) { try { ensureKits([def.kit])?.catch?.(() => {}); } catch (e) {} return; }
      this.ensureFr([def.franchise], true); return;
    }
    const i = this.tq.indexOf(def);
    if (i >= 0) { if (!front || i === 0) return; this.tq.splice(i, 1); }
    if (front) this.tq.unshift(def); else this.tq.push(def);
    if (this.tq.length > 600) this.tq.length = 600;
    if (!this.tRaf) this.tRaf = requestAnimationFrame(this.pumpThumbs);
  },
  swapThumb(d) { for (const el of document.querySelectorAll(`[data-thumb="${CSS.escape(d.id)}"]`)) el.replaceWith(this.thumbEl(d, +el.dataset.size || 64)); },
  pumpThumbs() {
    this.tRaf = 0;
    // never compete with play mode for the GPU: wait until the editor is back
    if (!this.ed.active) { this.tRaf = setTimeout(() => { this.tRaf = 0; this.pumpThumbs(); }, 600); return; }
    const t0 = performance.now(); let n = 0;
    while (this.tq.length && n < 3 && performance.now() - t0 < 12) {
      const d = this.tq.shift();
      const els = document.querySelectorAll(`[data-thumb="${CSS.escape(d.id)}"]`);
      if (!els.length || peekThumbnail(d.id) !== undefined) { if (els.length) this.swapThumb(d); continue; } // scrolled away: skip
      // persistent cache first (async, no GPU); render only on a miss
      if (loadThumbnail && !d._thumbTried) { d._thumbTried = true; loadThumbnail(d).then((url) => { if (url) this.swapThumb(d); else this.requestThumb(d); }); continue; }
      try { makeThumbnail(d, this.ed.deps.renderer); } catch (e) {}
      n++;
      this.swapThumb(d);
    }
    if (this.tq.length && !this.tRaf) this.tRaf = requestAnimationFrame(this.pumpThumbs);
  },
  thumbStats() { try { return thumbnailStats(); } catch (e) { return null; } },
  paletteDefs() { return (this.ed.registry.byCategory?.({ franchise: this.frFilterArg() }) || []).flatMap((c) => c.defs); },
  railCats() {
    const cats = this.ed.registry.byCategory?.({ franchise: this.frFilterArg() }) || CATEGORIES.map((c) => ({ ...c, defs: [] }));
    const kits = this.activeKits();
    return [{ id: 'favs', label: 'Favourites', short: 'Faves', defs: this.offeredDefs(this.ed.favs) },
      { id: 'recent', label: 'Recent', short: 'Recent', defs: this.recentDefs() },
      ...(kits.length ? [{ id: 'kits', label: 'Kit parts', short: 'Kits', kits, defs: this.kitDefs(kits) }] : []), ...cats,
      { id: 'templates', label: 'Templates', short: 'Templates', defs: [...this.ed.tplDefs.values()] },
      { id: 'stamps', label: 'My Toys', short: 'My Toys', defs: this.stampDefsFiltered() }];
  },
  // user stamps first (newest first), then built-in blueprint stamps of the sets shown in the palette
  stampDefsFiltered() {
    const all = this.ed.stampList?.() || []; const fs = this.frFilter;
    const mine = all.filter((d) => d.userStamp).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
    return [...mine, ...all.filter((d) => !d.userStamp && (!fs.size || fs.has(d.franchise)))];
  },
  renderRail(cats = this.railCats(), sc = null) {
    const q = String(this.search || '').trim();
    const SHORT = { contraptions: 'Gadgets', obstacles: 'Hazards', powerups: 'Powers', gear: 'Gear', sports: 'Sports', characters: 'People', logic: 'Logic' };
    const META = new Set(['favs', 'recent', 'kits', 'templates', 'stamps']);
    this.rail.replaceChildren(...cats.map((c) => {
      if (c.id === 'recent' && !c.defs.length) return null;
      const cs = this.palCatStyle(c.id);
      const n = sc && !META.has(c.id) ? sc[c.id] || 0 : c.defs.length;
      const sub = c.id === 'favs' ? (n ? `${n} favourite${n === 1 ? '' : 's'}` : 'Star parts (or right-click a tile) to keep them here') : c.id === 'recent' ? `The last ${n} part${n === 1 ? '' : 's'} you used` : c.id === 'kits' ? `${n} part${n === 1 ? '' : 's'} for the kits switched on: ${c.kits.map((k) => KIT_SHELVES[k].label).join(', ')}` : c.id === 'templates' ? 'Ready-made groups of parts' : c.id === 'stamps' ? 'Blueprint stamps: yours and each set\'s. Select parts and press Ctrl+Shift+S to make one'
        : `${n} part${n === 1 ? '' : 's'}${q ? ' match your search' : this.frFilter.size ? ' in the chosen Toy Sets' : ''}`;
      return h('button', { class: 'tb-cat cat-' + c.id + (c.id === this.cat && !q ? ' on' : '') + (n || c.id === 'favs' ? '' : ' empty'), style: { '--cat': cs.color, '--cat-bg': cs.bg }, 'data-tip': c.label, 'data-sub': sub, 'data-tip-side': 'right',
        onclick: () => { if (q && !META.has(c.id)) { this.setQueryToken('cat', c.id); return; } this.showCat(c.id); } },
      h('span', { class: 'tb-cat-ico', html: icon(cs.icon, 22) }), h('span', { class: 'tb-cat-lbl' }, c.short || SHORT[c.id] || (c.label.length > 9 ? c.label.slice(0, 8) + '.' : c.label)), n ? h('span', { class: 'tb-count' }, String(n)) : null);
    }).filter(Boolean));
  },
  // replace (or add) a filter token in the search box: cat:<id> while searching narrows the results to one category
  setQueryToken(kind, val) {
    const toks = String(this.search || '').split(/\s+/).filter((t) => t && !t.startsWith(kind + ':'));
    if (val) toks.push(kind + ':' + val);
    this.search = toks.join(' ') + ' '; this.searchInput.value = this.search; this.clearBtn.classList.toggle('tb-hidden', !this.search.trim()); this.renderGrid();
  },
  // ranked search with filters and maker synonyms. Returns {defs, pq, counts}
  searchDefs(q) {
    const reg = this.ed.registry; const pq = parseQuery(q);
    const fr = pq.fr.length ? new Set(pq.fr) : this.frFilterArg();
    if (pq.fr.length) this.ensureFr(pq.fr, true);
    const toks = pq.text ? pq.text.split(' ') : [];
    let list;
    if (toks.length) {
      list = reg.search ? reg.search(pq.text, { franchise: fr }) : [];
      // maker words: "lift" also finds elevators, "climb" ladders, nets, poles... (after the direct matches, at most 80 more)
      const alts = expandSynonyms(toks);
      if (alts.length) {
        const pool = (reg.byCategory?.({ franchise: fr }) || []).flatMap((c) => c.defs);
        const ck = pq.text + '|' + (fr ? [...fr].sort().join(',') : '*') + '|' + pool.length + '|' + (reg.version ?? 0);
        this.synCache = this.synCache || new Map();
        let add = this.synCache.get(ck);
        if (!add) {
          const have = new Set(list); add = [];
          const words = [...new Set(alts.flat())].filter((w) => !toks.includes(w) || alts.every((a) => a.includes(w)));
          for (const d of pool) {
            if (have.has(d)) continue;
            const hay = nameHay(d); if (!words.some((w) => hay.includes(w))) continue; // cheap prefilter: names, ids, tags
            let best = 0; for (const alt of alts) { const sc = scoreDef(d, alt, false); if (sc > best) best = sc; } if (best > 0) add.push([best, d]);
          }
          add.sort((x, y) => y[0] - x[0]); add = add.slice(0, 80).map((x) => x[1]);
          if (this.synCache.size > 40) this.synCache.clear(); this.synCache.set(ck, add);
        }
        const have = new Set(list); for (const d of add) if (!have.has(d)) list.push(d);
      }
    } else list = (reg.byCategory?.({ franchise: fr }) || []).flatMap((c) => c.defs);
    if (pq.tags.length) list = list.filter((d) => pq.tags.every((t) => (d.tags || []).some((x) => String(x).toLowerCase().startsWith(t)) || String(d.id).includes(t)));
    if (pq.fav) list = list.filter((d) => this.ed.favs.has(d.id));
    if (pq.recent) { const r = new Set(this.recentIds()); list = list.filter((d) => r.has(d.id)); }
    const counts = {}; for (const d of list) { const s = shelfOf(d); counts[s] = (counts[s] || 0) + 1; }
    if (pq.cat) list = list.filter((d) => shelfOf(d) === pq.cat);
    // templates and stamps whose names match
    let extra = [];
    if (toks.length && !pq.cat && !pq.tags.length && !pq.fav) { const tq = pq.text; extra = [...this.ed.tplDefs.values(), ...this.stampDefsFiltered()].filter((d) => String(d.label).toLowerCase().includes(tq)); }
    return { defs: [...list, ...extra], pq, counts };
  },
  renderQueryHints(pq, q) {
    if (!this.qHint) return;
    if (!q) { this.qHint.classList.add('tb-hidden'); return; }
    const chips = [];
    for (const id of pq.fr) { const f = getFranchise(id); if (f) chips.push(h('button', { class: 'on', 'data-tip': 'Searching only ' + f.label, 'data-sub': 'Click to search every set', onclick: () => { this.setQueryToken('in', ''); } }, h('i', { style: { background: hex(f.color) } }, glyph(f)), f.label, h('span', { html: icon('close', 10) }))); }
    if (pq.cat) { const c = CATEGORIES.find((x) => x.id === pq.cat); chips.push(h('button', { class: 'on', 'data-tip': 'Only ' + (c?.label || pq.cat), 'data-sub': 'Click to search every category', onclick: () => this.setQueryToken('cat', '') }, c?.label || pq.cat, h('span', { html: icon('close', 10) }))); }
    for (const t of pq.tags) chips.push(h('button', { class: 'on' }, '#' + t));
    if (pq.fav) chips.push(h('button', { class: 'on', onclick: () => this.setQueryToken('is', '') }, h('span', { html: icon('starFill', 10) }), 'Favourites'));
    if (!pq.fr.length && this.frFilter.size) chips.push(h('button', { 'data-tip': 'The Toy Sets filter is on', 'data-sub': 'Click to search every set', onclick: () => this.setFrFilter([]) }, 'In ' + this.frFilter.size + ' set' + (this.frFilter.size === 1 ? '' : 's'), h('span', { html: icon('close', 10) })));
    this.qHint.replaceChildren(...chips);
    this.qHint.classList.toggle('tb-hidden', !chips.length);
  },
  scheduleGrid() { if (this.gridRaf) return; this.gridRaf = requestAnimationFrame(() => { this.gridRaf = 0; this.renderGrid(); }); },
  renderGrid() {
    const t0 = performance.now();
    const cats = this.railCats(); const q = String(this.search || '').trim(); let defs, title, sc = null, pq = null;
    const frs = [...this.frFilter].map(getFranchise).filter(Boolean);
    const frNote = frs.length ? h('span', { class: 'tb-pal-frs' }, frs.map((f) => h('i', { style: { background: hex(f.color) } }, glyph(f)))) : null;
    if (q) {
      const r = this.searchDefs(q); defs = r.defs; sc = r.counts; pq = r.pq;
      title = [h('span', {}, 'Search'), h('small', {}, `${defs.length} found`), pq.fr.length ? null : frNote];
    } else {
      if ((this.cat === 'recent' && !this.recentIds().length) || (this.cat === 'kits' && !cats.some((x) => x.id === 'kits'))) this.cat = 'favs';
      const c = cats.find((x) => x.id === this.cat) || { label: this.cat, defs: [] }; defs = c.defs;
      if (!['favs', 'templates', 'stamps', 'recent'].includes(c.id)) { const open = [], locked = []; for (const d of defs) (isLocked(d) ? locked : open).push(d); defs = locked.length ? open.concat(locked) : defs; }
      const cs = this.palCatStyle(this.cat);
      title = [h('span', { html: icon(cs.icon, 20), style: { color: cs.color } }), h('span', { class: 'tb-pal-tname' }, c.label), h('small', {}, `${defs.length}`), c.id !== 'favs' && c.id !== 'templates' && c.id !== 'recent' ? frNote : null];
    }
    this.palTitle.replaceChildren(...title.filter(Boolean));
    this.renderRail(cats, sc); this.refreshRecent(); this.refreshLockBtn(); this.renderQueryHints(pq || {}, q);
    this.stampBar.classList.toggle('tb-hidden', !!q || this.cat !== 'stamps');
    if (this.cat === 'stamps' && !q) this.stampBar.firstChild.classList.toggle('ready', this.ed.selection.size > 1);
    const key = (q ? 'q:' + q : 'c:' + this.cat) + '|' + [...this.frFilter].join(',');
    const sameView = key === this.vKey;
    this.vDefs = defs; this.vKey = key; this.tileCache.clear();
    if (!sameView) { this.grid.scrollTop = 0; this.kIdx = -1; }
    if (!defs.length) {
      const where = this.frFilter.size && !(pq && pq.fr.length) ? ' in the chosen Toy Sets' : '';
      const msg = q ? `No parts match “${esc(q)}”${where}` : this.cat === 'favs' ? 'No favourites yet.<br>Click a part\'s <b>☆ star</b> (or right-click its tile) to keep it here.' : `No parts in this category${where}`;
      this.vSpacer.style.height = '0px';
      const dym = q ? suggestFor(pq?.text || q, this.ed.registry.allDefs?.() || []) : [];
      this.vWin.replaceChildren(h('div', { class: 'tb-empty', html: icon(q ? 'search' : this.cat === 'favs' ? 'starOutline' : 'place', 32) + msg },
        dym.length ? h('div', { class: 'tb-dym' }, h('small', { style: { width: '100%', font: '700 11px var(--font)', color: 'var(--ink3)' } }, 'Did you mean'), dym.map((w) => h('button', { onclick: () => { this.search = w; this.searchInput.value = w; this.clearBtn.classList.remove('tb-hidden'); this.renderGrid(); } }, w))) : null,
        where ? h('button', { class: 'tb-act', style: { margin: '10px auto 0' }, onclick: () => this.setFrFilter([]) }, 'Search every Toy Set') : null,
        q ? h('button', { class: 'tb-act', style: { margin: '8px auto 0' }, onclick: () => { this.searchInput.value = ''; this.search = ''; this.clearBtn.classList.add('tb-hidden'); this.renderGrid(); this.searchInput.focus(); } }, 'Clear search') : null));
      this.vWin.style.transform = ''; this.vRange = [-1, -1];
    } else this.renderWindow(true);
    if (this.kIdx < 0) this.setInfo(null);
    this.lastGridMs = performance.now() - t0;
  },
  measureRow() {
    if (this.rowH) return this.rowH;
    const t = this.vWin.querySelector('.tb-tile');
    if (!t || !t.offsetHeight) return 0;
    const gap = parseFloat(getComputedStyle(this.vWin).rowGap) || 8;
    this.rowH = t.offsetHeight + gap; this.rowGap = gap;
    return this.rowH;
  },
  onGridScroll() { if (this.scrollRaf) return; this.scrollRaf = requestAnimationFrame(() => { this.scrollRaf = 0; this.renderWindow(false); }); },
  renderWindow(force) {
    const defs = this.vDefs; if (!defs.length || !this.grid) return;
    const rows = Math.ceil(defs.length / COLS);
    let rh = this.measureRow();
    if (!rh) { // first paint: render a few rows to measure, then re-render
      this.vWin.replaceChildren(...defs.slice(0, COLS).map((d) => this.tileEl(d)));
      for (const el of this.vWin.children) if (el.dataset?.id) el.dataset.tb = 'palette:' + el.dataset.id; // W5a-SCHOOL S1 anchor
      rh = this.measureRow() || 112;
    }
    const st = this.grid.scrollTop, ch = this.grid.clientHeight || 500;
    const first = Math.max(0, Math.floor(st / rh) - 1), last = Math.min(rows - 1, Math.ceil((st + ch) / rh) + 1);
    this.vSpacer.style.height = Math.max(0, rows * rh - (this.rowGap || 8)) + 'px';
    if (!force && first === this.vRange[0] && last === this.vRange[1]) return;
    this.vRange = [first, last];
    const kids = [];
    for (let i = first * COLS; i < Math.min(defs.length, (last + 1) * COLS); i++) {
      const d = defs[i]; let el = this.tileCache.get(d.id);
      if (!el) { el = this.tileEl(d); this.tileCache.set(d.id, el); }
      el.dataset.tb = 'palette:' + d.id; // W5a-SCHOOL S1 anchor
      el.classList.toggle('kbd', i === this.kIdx);
      kids.push(el);
    }
    if (this.tileCache.size > 240) { const keep = new Set(kids); for (const [k, v] of this.tileCache) if (!keep.has(v)) this.tileCache.delete(k); }
    this.vWin.style.transform = `translateY(${first * rh}px)`;
    this.vWin.replaceChildren(...kids);
  },
  tileEl(d) {
    const ed = this.ed;
    const maxed = d.max && ed.store.parts.filter((p) => p.type === d.id).length >= d.max;
    const fav = ed.favs.has(d.id); const locked = isLocked(d);
    const fr = (!d.isTemplate || d.isStamp) && getFranchise(d.franchise);
    const favBtn = d.isTemplate ? null : h('span', { class: 'tb-tile-fav' + (fav ? ' on' : ''), role: 'button', 'data-tip': fav ? 'Remove from favourites' : 'Add to favourites', 'data-sub': 'Or right-click the tile', html: icon(fav ? 'starFill' : 'starOutline', 15),
      onpointerdown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); ed.toggleFav(d.id); } });
    const infoBtn = h('span', { class: 'tb-tile-info', role: 'button', 'data-tip': 'What does this do?', html: icon('qmark', 15),
      onpointerdown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); this.openPartInfo(d); } });
    let lockEl = null;
    if (locked) { const li = lockInfo(d); lockEl = h('span', { class: 'tb-tile-lock', html: icon('lock', 18) + (li.left ? `<small>${li.left}</small>` : '') }); }
    return h('button', { class: 'tb-tile' + (d.isTemplate ? ' tpl' : '') + (ed.placeType === d.id && ed.tool !== 'select' ? ' on' : '') + (maxed ? ' maxed' : '') + (locked ? ' locked' : ''), dataset: { id: d.id }, 'aria-label': d.label || d.id,
      onclick: () => { if (locked) return this.lockedClick(d); if (ed.placeType === d.id && (ed.tool === 'place' || ed.tool === 'paint')) return; ed.pickType(d.id); },
      oncontextmenu: (e) => { e.preventDefault(); if (!d.isTemplate) ed.toggleFav(d.id); },
      onpointerdown: (e) => { if (!locked && e.button === 0) this.paletteDrag = { id: d.id, x: e.clientX, y: e.clientY, moved: false, keep: ed.selection.size && this.propsScroll.querySelector('[data-inside-drop]') ? [...ed.selection] : null }; },
      onmouseenter: () => this.setInfo(d), onmouseleave: () => this.setInfo(null) },
    this.thumbEl(d), h('span', { class: 'tb-tile-label' }, d.label || d.id), d.max ? h('span', { class: 'tb-badge' }, 'max ' + d.max) : null,
    d.isTemplate ? h('span', { class: 'tb-badge tpl' + (d.isStamp ? ' stamp' : '') + (d.userStamp ? ' mine' : ''), 'data-tip': d.parts.length + ' parts' }, d.userStamp ? 'yours' : d.parts.length + (d.isStamp ? '' : ' parts')) : null,
    fr ? h('span', { class: 'tb-tile-fr', style: { background: hex(fr.color) }, 'aria-label': fr.label }, glyph(fr)) : null, lockEl, favBtn, infoBtn);
  },
  lockedClick(d) {
    const li = lockInfo(d);
    this.setInfo(d, true);
    this.toast(`${d.label} is locked: find ${li.left || li.need} more ${li.fr?.label ?? ''} token${(li.left || li.need) === 1 ? '' : 's'} (or turn on Unlock everything)`, 'info', 2600);
  },
};
