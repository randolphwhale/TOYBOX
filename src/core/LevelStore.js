import { Events } from './Events.js';
import { LEVEL_EXT_VERSION, LEVEL_EXT_KEYS, LEVEL_EXT_ARRAYS, isExtProp } from './constants.js';
import { upgradeFurniture } from '../systems/furniture.js';
import { renameHeroes } from './heroIds.js';
import { sortPieces, sortPart } from '../systems/pieceEra.js';
// Level JSON: { version:1, name, settings:{sky,killY,timeLimit}, meta?:{}, ext?:{v:3, rules, vars, dialogues, cutscenes, camera, kart, battle, home},
//   parts:[{id,type,pos:[x,y,z],rot:0..3,yaw:deg,scale:[x,y,z],props:{}}] }
// v3 (stream 0B, CONTRACTS3.md section 1): part.props keys starting with '$' ($motion, $group, $hidden, $pid, $ai, $tags, and any future
// '$' key) and level.ext pass through validate / load / toJSON / addParts / clonePart / minify / unminify unchanged. Part ids are NOT
// stable (unminify renumbers them, paste re-ids): cross-part references are by NAME ($group, path_track name, channel), never id.
let registryRef = null;
export function setRegistryForValidation(reg) { registryRef = reg; }
export function emptyLevel(name = 'My Level') { return { version: 1, name, settings: { sky: 'day', killY: -30, timeLimit: 0 }, parts: [] }; }
const deepClone = (v) => { try { return structuredClone(v); } catch (e) { try { return JSON.parse(JSON.stringify(v)); } catch (e2) { return undefined; } } };
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
// Deep copy of a part keeping only the format fields (id,type,pos,rot,yaw,scale,props); props (incl. every '$' key) are deep-cloned.
export const clonePart = (p) => ({ id: p.id, type: p.type, pos: [...p.pos], rot: p.rot | 0, yaw: p.yaw || 0, scale: p.scale ? [...p.scale] : [1, 1, 1], props: (isObj(p.props) && deepClone(p.props)) || {} });
// level.ext -> normalised deep copy: {v:3} + every LEVEL_EXT_KEYS entry (arrays for 'rules', plain objects for the rest). Unknown keys
// are kept (forward compatible). Returns null for a missing / non-object ext.
export function normalizeExt(ext) {
  if (!isObj(ext)) return null;
  const o = deepClone(ext) || {};
  o.v = LEVEL_EXT_VERSION;
  for (const k of LEVEL_EXT_KEYS) {
    if (LEVEL_EXT_ARRAYS.includes(k)) { if (!Array.isArray(o[k])) o[k] = []; }
    else if (!isObj(o[k])) o[k] = {};
  }
  return o;
}
// Ensure level.ext exists (normalised) and return it. Mutates level.
// Same object across calls (fills missing keys in place).
export function ensureExt(level) {
  if (!level) return null;
  if (!isObj(level.ext)) level.ext = {};
  const o = level.ext; o.v = LEVEL_EXT_VERSION;
  for (const k of LEVEL_EXT_KEYS) { if (LEVEL_EXT_ARRAYS.includes(k)) { if (!Array.isArray(o[k])) o[k] = []; } else if (!isObj(o[k])) o[k] = {}; }
  return o;
}
// Only the '$' extension props of a part ({} when none), and the inverse (plain def props, what the props panel edits).
export function extProps(part) { const o = {}; const p = part?.props; if (isObj(p)) for (const k in p) if (isExtProp(k)) o[k] = p[k]; return o; }
export function plainProps(part) { const o = {}; const p = part?.props; if (isObj(p)) for (const k in p) if (!isExtProp(k)) o[k] = p[k]; return o; }
// $group as an array of names ('' / missing -> [])
export function partGroups(part) { const g = part?.props?.$group; return (Array.isArray(g) ? g : g == null || g === '' ? [] : [g]).map(String).filter(Boolean); }
// Persistent ids for saves (GameSave got[levelId] lists $pid). Gives every part matching pred(part, def) without a $pid a fresh one.
// Returns the number assigned. Mutates the level (call through the editor so it is undoable / saved).
export function ensurePids(level, pred = () => true) {
  const used = new Set(); let n = 0;
  for (const p of level?.parts || []) if (p?.props?.$pid) used.add(String(p.props.$pid));
  for (const p of level?.parts || []) {
    if (!p || p.props?.$pid || !pred(p, registryRef?.getDef?.(p.type))) continue;
    let id; do { id = Math.floor(Math.random() * 2176782336).toString(36).padStart(6, '0'); } while (used.has(id));
    used.add(id); p.props = isObj(p.props) ? p.props : {}; p.props.$pid = id; n++;
  }
  return n;
}

export class LevelStore {
  constructor(level = emptyLevel()) { this.events = new Events(); this._idc = 1; this.load(level); }
  on(n, f) { return this.events.on(n, f); }
  getLevel() { return this.level; }
  get parts() { return this.level.parts; }
  get(id) { return this.byId.get(id); }
  nextId() { let id; do { id = 'p' + this._idc++; } while (this.byId.has(id)); return id; }
  load(json) {
    const { level } = LevelStore.validate(json);
    this.level = level; this.byId = new Map(level.parts.map((p) => [p.id, p]));
    for (const p of level.parts) { const n = parseInt(String(p.id).slice(1)); if (n >= this._idc) this._idc = n + 1; }
    this.events.emit('reset', level);
  }
  toJSON() { return structuredClone(this.level); }
  addParts(parts) {
    const added = parts.map((p) => {
      const c = sortPart(clonePart(p));
      // Fix size-dependent defaults before the first resize, just as when opening a level.
      registryRef?.getDef?.(c.type)?.settle?.(c);
      if (!c.id || this.byId.has(c.id)) c.id = this.nextId();
      this.level.parts.push(c);
      this.byId.set(c.id, c);
      return c;
    });
    this.events.emit('added', added); return added;
  }
  removeParts(ids) {
    const set = new Set(ids); const removed = this.level.parts.filter((p) => set.has(p.id));
    this.level.parts = this.level.parts.filter((p) => !set.has(p.id)); for (const id of ids) this.byId.delete(id);
    this.events.emit('removed', removed); return removed;
  }
  // patch: partial {pos,rot,yaw,scale,props} ; props are merged shallowly
  patchParts(list) {
    const changed = [];
    for (const { id, patch } of list) {
      const p = this.byId.get(id); if (!p) continue;
      for (const k of ['pos', 'rot', 'yaw', 'scale']) if (patch[k] !== undefined) p[k] = Array.isArray(patch[k]) ? [...patch[k]] : patch[k];
      if (patch.props) { p.props = { ...p.props, ...structuredClone(patch.props) }; for (const k in patch.props) if (patch.props[k] === undefined) delete p.props[k]; } // undefined deletes a key (e.g. '$hidden')
      changed.push(p);
    }
    this.events.emit('changed', changed); return changed;
  }
  setSettings(patch) { Object.assign(this.level.settings, patch); this.events.emit('settings', this.level.settings); }
  setName(name) { this.level.name = name; this.events.emit('settings', this.level.settings); }
  // v3 level.ext. getExt() -> the live ext (created + normalised on first call). setExt(patch): shallow-merge top-level keys
  // (deep-cloned; undefined deletes) and emit 'ext' (ext). Undo: editor code wraps ext edits in a ReplaceLevel command (toJSON before/after).
  getExt() { return ensureExt(this.level); }
  setExt(patch = {}) {
    const ext = ensureExt(this.level);
    for (const k in patch) { if (k === 'v') continue; if (patch[k] === undefined) delete ext[k]; else ext[k] = deepClone(patch[k]); }
    ensureExt(this.level); this.events.emit('ext', ext); return ext;
  }
  static validate(json) {
    const errors = []; let src = json;
    if (typeof src === 'string') { try { src = JSON.parse(src); } catch (e) { return { ok: false, errors: ['Not valid JSON: ' + e.message], level: emptyLevel() }; } }
    if (!src || typeof src !== 'object' || !Array.isArray(src.parts)) return { ok: false, errors: ['Missing "parts" array'], level: emptyLevel() };
    const level = emptyLevel(typeof src.name === 'string' ? src.name : 'My Level');
    // an area that follows its level keeps only what it changes itself (game/forPlay.js): no defaults may fill the gaps
    if (src.settings?.inherit === 'level') level.settings = { ...src.settings }; else Object.assign(level.settings, src.settings || {});
    if (src.meta && typeof src.meta === 'object' && !Array.isArray(src.meta)) { try { level.meta = structuredClone(src.meta); } catch (e) {} }
    if (src.ext != null) { const ext = normalizeExt(src.ext); if (ext) level.ext = ext; else errors.push('Ignored malformed "ext"'); }
    const seen = new Set();
    for (const p of src.parts) {
      if (!p || typeof p.type !== 'string' || !Array.isArray(p.pos)) { errors.push('Skipped malformed part'); continue; }
      if (registryRef && !registryRef.getDef(p.type)) { errors.push('Unknown part type "' + p.type + '" skipped'); continue; }
      const c = clonePart({ ...p, id: p.id && !seen.has(p.id) ? String(p.id) : null });
      if (!c.id) c.id = 'p' + (seen.size + 100000);
      registryRef?.getDef(c.type)?.settle?.(c); // a measure that older levels left to the piece's size
      seen.add(c.id); level.parts.push(c);
    }
    renameHeroes(level); // the classic hero's old id
    sortPieces(level, registryRef?.isLegacy); // legacy levels keep the legacy tree and bush, successor levels the new ones
    upgradeFurniture(level); // levels from before furniture could be plain keep what theirs did
    return { ok: errors.length === 0, errors, level };
  }
}

// ---------------------------------------------------------------- W3-18 share codes
// Level -> minified JSON with a part-type dictionary -> deflate-raw (CompressionStream) -> base64url, prefixed 'TB1.'.
// Browsers without CompressionStream write 'TB0.' (same JSON, uncompressed). decodeShareCode accepts a bare code,
// a link containing '#lvl=<code>' or raw level JSON. Imported levels get meta.parent = shareHash(code) (remix credit).
export const SHARE_MAX_CHARS = 200000;
const r3 = (v) => Math.round((+v || 0) * 1000) / 1000;
const b64u = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (str) => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4)); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
async function pipe(bytes, Stream, fmt) { const st = new Blob([bytes]).stream().pipeThrough(new Stream(fmt)); return new Uint8Array(await new Response(st).arrayBuffer()); }
export function shareHash(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }
export function minifyLevel(level) {
  const types = []; const ti = new Map();
  const parts = (level.parts || []).map((p,partsIndex) => {
    if (!ti.has(p.type)) { ti.set(p.type, types.length); types.push(p.type); }
    const sc = p.scale || [1, 1, 1]; const props = p.props && Object.keys(p.props).length ? p.props : 0;
    const row = [ti.get(p.type), r3(p.pos[0]), r3(p.pos[1]), r3(p.pos[2]), p.rot | 0, r3(p.yaw || 0), r3(sc[0] ?? 1), r3(sc[1] ?? 1), r3(sc[2] ?? 1), props];
    const dflt = [null, null, null, null, 0, 0, 1, 1, 1, 0];
    // Scoped state needs stable placement identities when the maker reorders a level.
    if(p.id&&p.id!=='p'+(partsIndex+1))row[10]=p.id;
    while (row.length > 4 && row[row.length - 1] === dflt[row.length - 1]) row.pop();
    return row;
  });
  const o = { v: 1, n: level.name || 'My Level', s: level.settings || {}, t: types, p: parts };
  if (level.meta && Object.keys(level.meta).length) o.m = level.meta;
  if (level.ext && typeof level.ext === 'object') o.x = level.ext; // v3
  return o;
}
export function unminifyLevel(o) {
  if (!o || !Array.isArray(o.p) || !Array.isArray(o.t)) throw new Error('Not a Toybox level code');
  const parts = o.p.map((r, i) => ({ id: typeof r[10]==='string'?r[10]:'p' + (i + 1), type: o.t[r[0]], pos: [r[1] || 0, r[2] || 0, r[3] || 0], rot: r[4] | 0, yaw: r[5] || 0, scale: [r[6] ?? 1, r[7] ?? 1, r[8] ?? 1], props: r[9] && typeof r[9] === 'object' ? r[9] : {} }));
  const lvl = { version: 1, name: typeof o.n === 'string' ? o.n : 'Shared level', settings: o.s && typeof o.s === 'object' ? o.s : {}, parts };
  if (o.m && typeof o.m === 'object') lvl.meta = o.m;
  if (o.x && typeof o.x === 'object' && !Array.isArray(o.x)) lvl.ext = normalizeExt(o.x); // v3
  return lvl;
}
export async function encodeShareCode(level) {
  const json = JSON.stringify(minifyLevel(level)); const bytes = new TextEncoder().encode(json);
  if (typeof CompressionStream === 'function') { try { return 'TB1.' + b64u(await pipe(bytes, CompressionStream, 'deflate-raw')); } catch (e) {} }
  return 'TB0.' + b64u(bytes);
}
// -> { level, hash } ; throws Error with a friendly message
export async function decodeShareCode(text) {
  let s = String(text || '').trim();
  if (!s) throw new Error('Paste a level code first');
  if (s.length > SHARE_MAX_CHARS * 1.5) throw new Error('That code is too big (over 200 kB). Try sharing a smaller level.');
  const at = s.indexOf('lvl='); if (at >= 0) s = s.slice(at + 4);
  s = s.replace(/\s+/g, '');
  try { s = decodeURIComponent(s); } catch (e) {}
  if (s[0] === '{') return { level: JSON.parse(s), hash: shareHash(s) };
  const m = /^TB([01])\.([A-Za-z0-9_-]+)$/.exec(s);
  if (!m) throw new Error('That does not look like a Toybox level code (they start with “TB1.”)');
  let bytes; try { bytes = unb64u(m[2]); } catch (e) { throw new Error('The code is damaged: some letters are missing or changed'); }
  if (m[1] === '1') {
    if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot unpack compressed codes');
    try { bytes = await pipe(bytes, DecompressionStream, 'deflate-raw'); } catch (e) { throw new Error('The code is damaged or cut off: copy the whole thing'); }
  }
  let o; try { o = JSON.parse(new TextDecoder().decode(bytes)); } catch (e) { throw new Error('The code is damaged: could not read the level inside'); }
  return { level: unminifyLevel(o), hash: shareHash(m[2]) };
}

// ---------------------------------------------------------------- W7-01 Level Links: saved-slot lookup
// Slots live in localStorage 'toybox.levels.v1' as { [name]: {min|level, savedAt, count} } (see editor/Storage.js).
// Pass `slots` (e.g. Storage.readSlots(), which also sees the in-memory fallback) or let it read localStorage itself.
export const SLOTS_STORAGE_KEY = 'toybox.levels.v1';
function rawSavedSlots(slots) {
  if (slots && typeof slots === 'object') return slots;
  try { const o = JSON.parse(localStorage.getItem(SLOTS_STORAGE_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
}
function slotLevel(v) {
  if (!v || typeof v !== 'object') return null;
  try { if (v.level && Array.isArray(v.level.parts)) return v.level; if (v.min) return unminifyLevel(v.min); } catch (e) {}
  return null;
}
// -> [{name, count, savedAt}] newest first
export function listSavedLevels(slots) {
  const o = rawSavedSlots(slots);
  return Object.entries(o).filter(([, v]) => v && typeof v === 'object').map(([name, v]) => ({ name, count: v.count ?? 0, savedAt: v.savedAt ?? 0 })).sort((a, b) => b.savedAt - a.savedAt);
}
// Find a saved level by slot name (exact, then case/space-insensitive, then by the level's own name). -> level JSON clone | null
export function findSavedLevel(name, slots) {
  const want = String(name ?? '').trim(); if (!want) return null;
  const o = rawSavedSlots(slots); const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  let hit = Object.prototype.hasOwnProperty.call(o, want) ? o[want] : null;
  if (!hit) { const n = norm(want); const k = Object.keys(o).find((k2) => norm(k2) === n); if (k) hit = o[k]; }
  let lvl = slotLevel(hit);
  if (!lvl) { const n = norm(want); for (const v of Object.values(o)) { const l = slotLevel(v); if (l && norm(l.name) === n) { lvl = l; break; } } }
  if (!lvl) return null;
  try { return structuredClone(lvl); } catch (e) { return JSON.parse(JSON.stringify(lvl)); }
}
