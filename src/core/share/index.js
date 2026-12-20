// fx_share. Export / import of levels and whole games as text codes and .toybox files. Pure (no DOM): node tests run it as is.
//
// What travels: a level is its full JSON (parts with every '$' prop, settings, meta, level.ext: rules, vars, dialogues, cutscenes,
// camera, kart, battle, home, rpg quests and loot tables, songs, cards... every ext key, known or not). A game is the whole
// GameProject: every level (hubs included), worlds, unlocks, title screen, story (intro, outro, dialogues, cutscenes, quests),
// credits, options, collectibles, kits (systems + their settings) and the cover picture.
//
// Envelope (the JSON inside a code or a file):
//   { tb: 2, kind: 'level'|'game', meta: { title, author, made (ISO date), app: 'Toybox', cover?: data:image url }, data }
//   data = minifyLevel(level) for a level, the GameProject (levels already minified) for a game.
// Files (.toybox): readable  = {"format":"toybox-share", ...envelope} (plain JSON)
//                  compact   = the text code itself (big games: ~10x smaller); .gz files of either are read too.
// Import accepts: v2 codes, codes split into parts, links (#lvl= #game= #tb=), legacy TB0/TB1 level and TG0/TG1 game codes,
// readable files, compact files, raw level JSON (full or minified), raw GameProject JSON and Game Board storage records.
//
// API
//   levelEnvelope(level, meta?) / gameEnvelope(game, meta?) -> envelope
//   exportLevel(level, opts?) / exportGame(game, opts?) -> Promise<{ code, env, json }>   opts: { author, cover, title, compress, native }
//   exportFile(env, { compact }) -> Promise<{ name, text, mime, compact }>
//   readShare(input: string | ArrayBuffer | Uint8Array, { registry?, native?, maxOut? }) -> Promise<ShareItem>   throws ShareError
//     ShareItem = { kind, level?, game?, meta: {title, author, made, cover}, source: 'code'|'file'|'json'|'legacy', version,
//                   warnings: [text], unknown: {type: count}, hash, size: { code, json } }
//   describe(item, registry?) -> { title, author, kind, counts: {...}, lines: [text], franchises: [{id, label, n}], kits: [id],
//                                  sizeText, needsChunks: [franchise ids] }
//   canonLevel(level) / canonGame(game) -> canonical JSON string (deep-equality check after a round trip)
//   stableStringify(v), contentHash(kind, data) -> base36, fileNameFor(title, kind), friendlySize(chars)
//   re-exports: ShareError, CODE_VERSION, splitParts, joinParts, findCode, crc32
import { LevelStore, minifyLevel, unminifyLevel } from '../LevelStore.js';
import { validateGame, KITS } from '../../game/GameProject.js';
import { encodeCode, decodeCode, ShareError, CODE_VERSION, MAX_UNPACKED, crc32, splitParts, joinParts, findCode } from './codec.js';
import { sanitize, cleanString, reportText } from './sanitize.js';
import { gunzip, InflateError } from './deflate.js';
import { bundleMusic, expandMusic, musicWarnings } from './songBundles.js';

export { ShareError, CODE_VERSION, splitParts, joinParts, findCode, crc32 };
export const MAX_LEVELS = 2000;          // levels in one game
export const MAX_PARTS = 300000;         // parts in one level
export const LONG_CODE = 60000;          // past this many letters a code is offered in parts (chat apps cut long messages)
export const BIG_FILE = 1.5 * 1024 * 1024; // readable files past this are written compact by default

const clone = (v) => { try { return structuredClone(v); } catch (e) { return JSON.parse(JSON.stringify(v)); } };
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const enc = (s) => new TextEncoder().encode(s);
export function stableStringify(v) {
  if (Array.isArray(v)) return '[' + v.map((x) => (x === undefined ? 'null' : stableStringify(x))).join(',') + ']';
  if (isObj(v)) return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
// content identity: a level's name and meta (remix credit, author) do not count, so a renamed or re-shared copy is still "the same level"
export const contentHash = (kind, data) => crc32(enc(kind + ':' + stableStringify(kind === 'level' && data ? { ...data, n: undefined, m: undefined } : data))).toString(36);
export function friendlySize(n) { return n < 1000 ? `${n} letters` : n < 1e6 ? `${(n / 1000).toFixed(n < 1e4 ? 1 : 0)}k letters` : `${(n / 1e6).toFixed(1)} million letters`; }
export function fileNameFor(title, kind) {
  const slug = String(title || (kind === 'game' ? 'my-game' : 'my-level')).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'toybox';
  return `${slug}.${kind === 'game' ? 'game' : 'level'}.toybox`;
}

// ---------------------------------------------------------------- export
function cleanMeta(m = {}) {
  const o = { title: cleanString(String(m.title || '').slice(0, 120)).trim(), author: cleanString(String(m.author || '').slice(0, 80)).trim(), made: typeof m.made === 'string' ? m.made.slice(0, 40) : new Date().toISOString(), app: 'Toybox' };
  if (typeof m.cover === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(m.cover)) o.cover = m.cover;
  if (typeof m.note === 'string' && m.note.trim()) o.note = cleanString(m.note.slice(0, 600)).trim();
  return o;
}
export function levelEnvelope(level, meta = {}) {
  const v = LevelStore.validate(clone(level)).level;
  return { tb: CODE_VERSION, kind: 'level', meta: cleanMeta({ title: meta.title || v.name, author: meta.author ?? v.meta?.author ?? '', cover: meta.cover, note: meta.note }), data: minifyLevel(v) };
}
export function gameEnvelope(game, meta = {}) {
  const g = validateGame(clone(game)).game;
  return { tb: CODE_VERSION, kind: 'game', meta: cleanMeta({ title: meta.title || g.title, author: meta.author ?? g.author ?? '', cover: meta.cover || g.cover, note: meta.note }), data: g };
}
async function exportEnv(env, opts = {}) {
  // the cover lives in game.cover already: do not send the same picture twice
  const e = env.kind === 'game' && env.meta.cover && env.meta.cover === env.data.cover ? { ...env, meta: { ...env.meta, cover: undefined } } : env;
  const packed=opts.dedupeMusic===false?e:bundleMusic(e,stableStringify);
  const json = JSON.stringify(packed);
  const code = await encodeCode(env.kind, json, { compress: opts.compress !== false, native: opts.native !== false });
  return {code,env,json,bundledMusic:packed.musicBundle===1};
}
export const exportLevel = (level, opts = {}) => exportEnv(levelEnvelope(level, opts), opts);
export const exportGame = (game, opts = {}) => exportEnv(gameEnvelope(game, opts), opts);
export async function exportFile(env, { compact = null, native = true, dedupeMusic = true } = {}) {
  const name = fileNameFor(env.meta?.title, env.kind);
  if(!compact){
    const text = JSON.stringify({ format: 'toybox-share', ...(dedupeMusic?bundleMusic(env,stableStringify):env) });
    if(compact===false||text.length<=BIG_FILE)return {name,text,mime:'application/json',compact:false};
  }
  const { code } = await exportEnv(env, { native, dedupeMusic });
  return { name, text: code + '\n', mime: 'text/plain', compact: true };
}

// ---------------------------------------------------------------- import
const toBytes = (x) => (x instanceof Uint8Array ? x : ArrayBuffer.isView(x) ? new Uint8Array(x.buffer, x.byteOffset, x.byteLength) : new Uint8Array(x));
async function gunzipAny(bytes, maxOut, native) {
  if (native && typeof DecompressionStream === 'function') {
    try { const st = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')); const out = new Uint8Array(await new Response(st).arrayBuffer()); if (out.length > maxOut) throw new ShareError('tooBig', 'That file is too big to open safely'); return out; } catch (e) { if (e instanceof ShareError) throw e; }
  }
  try { return gunzip(bytes, maxOut); } catch (e) { throw new ShareError(e instanceof InflateError && e.code === 'tooBig' ? 'tooBig' : e.code === 'truncated' ? 'truncated' : 'corrupt', e.code === 'truncated' ? 'The file is cut off: download it again' : 'The file is damaged'); }
}
function parseJSON(text) {
  try { return JSON.parse(text); }
  catch (e) {
    const msg = String(e.message || '');
    if (/end of (JSON )?input|Unterminated|Unexpected end/i.test(msg)) throw new ShareError('truncated', 'This is cut off before the end: copy or download the whole thing again');
    throw new ShareError('corrupt', 'This is damaged: it is not readable Toybox data');
  }
}
// what is this object? -> { kind, data, meta, version }
function classify(o, hint) {
  if (!isObj(o)) throw new ShareError('notToybox', 'This is not a Toybox level or game');
  if (o.format === 'toybox-share' || (o.tb != null && 'data' in o && (o.kind === 'level' || o.kind === 'game' || +o.tb > CODE_VERSION))) {
    const v = +o.tb || 0;
    if (v > CODE_VERSION) throw new ShareError('newer', `This was made by a newer version of Toybox (format ${v}). Update Toybox to open it.`, { version: v });
    if (o.kind !== 'level' && o.kind !== 'game') throw new ShareError('unsupported', 'This holds something this Toybox does not know');
    if (!isObj(o.data)) throw new ShareError('corrupt', 'This is damaged: the ' + o.kind + ' inside is missing');
    return { kind: o.kind, data: o.data, meta: isObj(o.meta) ? o.meta : {}, version: v };
  }
  if (o.format === 'toybox-game') return { kind: 'game', data: o, meta: {}, version: 1 };
  if (isObj(o.game) && o.game.format === 'toybox-game') return { kind: 'game', data: o.game, meta: {}, version: 1 };
  if (Array.isArray(o.p) && Array.isArray(o.t)) return { kind: 'level', data: o, meta: {}, version: 1 };
  if (Array.isArray(o.parts)) return { kind: 'level', data: o, meta: {}, version: 1 };
  throw new ShareError('notToybox', hint ? `This ${hint} code holds no readable ${hint}` : 'This is JSON, but not a Toybox level or game');
}
// level data (full or minified) -> { level, unknown, warnings }
function prepLevel(data, where = '') {
  const warnings = []; const unknown = {};
  let lvl = data;
  if (Array.isArray(data.p) && Array.isArray(data.t)) {
    const o = { ...data, t: data.t.map((t) => (typeof t === 'string' ? t : '?')), p: data.p.filter((r) => Array.isArray(r) && Number.isInteger(r[0])) };
    if (o.p.length !== data.p.length) warnings.push(`${where}${data.p.length - o.p.length} damaged part${data.p.length - o.p.length === 1 ? '' : 's'} skipped`);
    try { lvl = unminifyLevel(o); } catch (e) { throw new ShareError('corrupt', `${where}The level inside is damaged`); }
  }
  if (Array.isArray(lvl.parts) && lvl.parts.length > MAX_PARTS) { warnings.push(`${where}only the first ${MAX_PARTS.toLocaleString()} of ${lvl.parts.length.toLocaleString()} parts were kept`); lvl = { ...lvl, parts: lvl.parts.slice(0, MAX_PARTS) }; }
  const v = LevelStore.validate(lvl);
  let malformed = 0;
  for (const e of v.errors) { const m = /^Unknown part type "(.*)" skipped$/.exec(e); if (m) unknown[m[1]] = (unknown[m[1]] || 0) + 1; else if (/malformed part/.test(e)) malformed++; else warnings.push(where + e); }
  if (malformed) warnings.push(`${where}${malformed} damaged part${malformed === 1 ? '' : 's'} skipped`);
  warnings.push(...musicWarnings(v.level,where));
  return { level: v.level, unknown, warnings };
}
export async function readShare(input, { native = true, maxOut = MAX_UNPACKED } = {}) {
  let text; let source = 'code';
  if (input && typeof input === 'object' && (input instanceof ArrayBuffer || ArrayBuffer.isView(input))) {
    let b = toBytes(input); source = 'file';
    if (b.length > maxOut * 1.4) throw new ShareError('tooBig', 'That file is too big to open safely');
    if (b[0] === 0x1f && b[1] === 0x8b) b = await gunzipAny(b, maxOut, native);
    text = new TextDecoder('utf-8').decode(b);
  } else text = String(input ?? '');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  if (!text.trim()) throw new ShareError('empty', source === 'file' ? 'That file is empty' : 'Paste a code first');
  let json, hint = null, version = 0, legacy = false, codeChars = 0;
  const t = text.trim();
  if (t[0] === '{') { json = t; if (source !== 'file') source = 'json'; if (json.length > maxOut) throw new ShareError('tooBig', 'That is too big to open safely'); }
  else {
    const d = await decodeCode(text, { maxOut, native });
    json = d.json; hint = d.kind; version = d.version; legacy = d.legacy; codeChars = d.codeChars;
    if (legacy) source = 'legacy';
  }
  const raw = parseJSON(json);
  const c = classify(raw, hint);
  const s = sanitize(c.data); const sm = sanitize(c.meta);
  const warnings = reportText(s.report); const unknown = {};
  const meta = { title: typeof sm.value.title === 'string' ? sm.value.title.slice(0, 120) : '', author: typeof sm.value.author === 'string' ? sm.value.author.slice(0, 80) : '', made: typeof sm.value.made === 'string' ? sm.value.made.slice(0, 40) : '', cover: typeof sm.value.cover === 'string' && sm.value.cover.startsWith('data:image/') ? sm.value.cover : null, note: typeof sm.value.note === 'string' ? sm.value.note.slice(0, 600) : '' };
  const item = { kind: c.kind, meta, source, version: c.version || version, legacy, warnings, unknown, size: { code: codeChars, json: json.length } };
  const addUnknown = (u) => { for (const k in u) unknown[k] = (unknown[k] || 0) + u[k]; };
  if (c.kind === 'level') {
    const r = prepLevel(s.value); item.level = r.level; warnings.push(...r.warnings); addUnknown(r.unknown);
    if (!item.level.parts.length) throw new ShareError(Object.keys(unknown).length ? 'unsupported' : 'corrupt', Object.keys(unknown).length ? `None of the parts in this level exist in this Toybox (${Object.keys(unknown).slice(0, 4).join(', ')}…)` : 'This level is empty (it has no parts)');
    if (!meta.title) meta.title = item.level.name;
    if (!meta.author && typeof item.level.meta?.author === 'string') meta.author = item.level.meta.author.slice(0, 80);
    item.hash = contentHash('level', minifyLevel(item.level));
  } else {
    const ids = isObj(s.value.levels) ? Object.keys(s.value.levels) : [];
    if (ids.length > MAX_LEVELS) throw new ShareError('tooBig', `This game has ${ids.length} levels: the most Toybox opens is ${MAX_LEVELS}`);
    if(raw.kind==='game'&&raw.musicBundle!==undefined){
      if(raw.musicBundle!==1)throw new ShareError('newer','This project uses an unfamiliar music bundle version.');
      expandMusic(s.value,{maxBytes:maxOut-enc(json).length,usedNodes:s.report.nodes});
    }
    const v = validateGame(s.value);
    const g = v.game;
    if (!Object.keys(g.levels).length) throw new ShareError('noLevels', 'This game has no levels in it');
    for (const id of Object.keys(g.levels)) {
      const e = g.levels[id];
      const r = prepLevel(e.min, `${e.name || id}: `);
      e.min = minifyLevel(r.level); e.name = String(e.name || r.level.name || id).slice(0, 120);
      warnings.push(...r.warnings); addUnknown(r.unknown);
    }
    for (const err of v.errors) if (!/no levels/.test(err)) warnings.push(err);
    item.game = g;
    if (!meta.title) meta.title = g.title;
    if (!meta.author) meta.author = g.author || '';
    if (!meta.cover && g.cover) meta.cover = g.cover;
    item.hash = contentHash('game', { ...g, id: undefined });
  }
  const nu = Object.values(unknown).reduce((a, n) => a + n, 0);
  if (nu) warnings.unshift(`${nu} part${nu === 1 ? '' : 's'} of ${Object.keys(unknown).length} kind${Object.keys(unknown).length === 1 ? '' : 's'} this Toybox does not have will be left out (${Object.keys(unknown).slice(0, 3).join(', ')}${Object.keys(unknown).length > 3 ? '…' : ''})`);
  item.warnings = [...new Set(warnings)];
  return item;
}

// ---------------------------------------------------------------- preview
const keysOf = (o) => (isObj(o) ? Object.keys(o).length : Array.isArray(o) ? o.length : 0);
function extCounts(ext, c) {
  if (!isObj(ext)) return;
  c.rules += Array.isArray(ext.rules) ? ext.rules.length : 0;
  c.dialogues += keysOf(ext.dialogues); c.cutscenes += keysOf(ext.cutscenes); c.songs += keysOf(ext.songs);
  if (isObj(ext.rpg)) { c.quests += keysOf(ext.rpg.quests); c.loot += keysOf(ext.rpg.loot); }
}
export function describe(item, registry = null) {
  const c = { levels: 0, worlds: 0, hubs: 0, parts: 0, rules: 0, dialogues: 0, cutscenes: 0, songs: 0, quests: 0, loot: 0, unlocks: 0, story: 0 };
  const types = new Map(); const kits = new Set();
  const scan = (lvl) => {
    c.parts += lvl.parts.length;
    for (const p of lvl.parts) types.set(p.type, (types.get(p.type) || 0) + 1);
    extCounts(lvl.ext, c);
    if (isObj(lvl.ext)) for (const k of KITS) { const x = lvl.ext[k]; if (x && (Array.isArray(x) ? x.length : isObj(x) ? Object.keys(x).length : true)) kits.add(k); }
  };
  if (item.kind === 'level') { c.levels = 1; scan(item.level); }
  else {
    const g = item.game; c.worlds = g.worlds.length; c.hubs = g.worlds.filter((w) => w.hub).length; c.levels = Object.keys(g.levels).length - c.hubs; c.unlocks = g.unlocks.length;
    for (const id of Object.keys(g.levels)) { try { scan(unminifyLevel(g.levels[id].min)); } catch (e) {} }
    c.dialogues += keysOf(g.story?.dialogues); c.cutscenes += keysOf(g.story?.cutscenes); c.quests += keysOf(g.story?.quests);
    c.story = (g.story?.intro?.length || 0) + (g.story?.outro?.length || 0);
    for (const k of Object.keys(g.systems || {})) kits.add(k);
    if (isObj(g.systems?.rpg)) { c.quests += keysOf(g.systems.rpg.quests); c.loot += keysOf(g.systems.rpg.loot); }
  }
  for (const t of types.keys()) { const m = /^(rpg|card|kart|battle|home|challenge)_/.exec(t); if (m) kits.add(m[1] === 'card' ? 'cards' : m[1]); }
  // franchises the content uses (each one is a chunk Toybox loads before playing)
  const fr = new Map();
  for (const [t, n] of types) { let f = null; try { f = registry?.franchiseOf?.(t) || null; } catch (e) {} if (f) fr.set(f, (fr.get(f) || 0) + n); }
  let frInfo = []; try { frInfo = registry?.franchises?.() || []; } catch (e) {}
  const label = (id) => { const f = frInfo.find((x) => x.id === id); return f?.label || f?.name || id[0].toUpperCase() + id.slice(1); };
  const franchises = [...fr].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, label: label(id), n }));
  const lines = [];
  const add = (n, one, many) => { if (n) lines.push(`${n.toLocaleString()} ${n === 1 ? one : many}`); };
  if (item.kind === 'game') { add(c.worlds, 'world', 'worlds'); add(c.levels, 'level', 'levels'); add(c.hubs, 'hub', 'hubs'); add(c.unlocks, 'unlock rule', 'unlock rules'); }
  add(c.parts, 'part', 'parts'); add(c.rules, 'rule', 'rules'); add(c.dialogues, 'conversation', 'conversations'); add(c.cutscenes, 'cutscene', 'cutscenes');
  add(c.quests, 'quest', 'quests'); add(c.loot, 'loot table', 'loot tables'); add(c.songs, 'song', 'songs'); add(c.story, 'story page', 'story pages');
  const size = item.size?.code || item.size?.json || 0;
  return { title: item.meta?.title || (item.kind === 'game' ? item.game.title : item.level.name), author: item.meta?.author || '', kind: item.kind, counts: c, lines, franchises, kits: [...kits].sort(), sizeText: size ? friendlySize(size) : '', made: item.meta?.made || '' };
}

// ---------------------------------------------------------------- canonical forms (round-trip checks)
function canonLevelObj(level) {
  const a = LevelStore.validate(clone(level)).level;
  return minifyLevel(LevelStore.validate(unminifyLevel(minifyLevel(a))).level);
}
export const canonLevel = (level) => stableStringify(canonLevelObj(level));
export function canonGame(game) {
  const g = validateGame(clone(game)).game;
  for (const id of Object.keys(g.levels)) { const e = g.levels[id]; e.min = canonLevelObj(unminifyLevel(e.min)); }
  return stableStringify(g);
}
