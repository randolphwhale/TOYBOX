// Wave 1 Game-core stream (V1-09). Save files per game and slot (CONTRACTS3.md section 7).
// localStorage key STORAGE_KEYS.savePrefix + `${gameId}.${slot}` ('toybox.save.<gameId>.<slot>'); every access in try/catch with an
// in-memory mirror, so a sandbox that refuses storage still keeps saves for the session.
//
// SaveData = { v:1, flags:{[name]:bool}, vars:{[name]:number}, stars:{[levelId]:number}, got:{[levelId]:[$pid,...]},
//              cleared:{[levelId]:true}, inventory:{[item]:count}, party:[], cards:{}, home:{}, stats:{ best:{[levelId]:{time, coins}},
//              coins, deaths, clears, worlds:{} }, playtime:0 (s), at:{level, entrance}|null, finished:false, created, savedAt,
//              kinds:{[kind]:{[levelId]:[$pid]}}, fails:{[levelId]:n}, skipped:{[levelId]:true}, assist:{on} }   (W5a I3 / I6)
//
// saveKey(gameId, slot) -> string;  emptySave() -> SaveData;  migrateSave(obj) -> SaveData (fills missing fields, drops junk)
// readSave(gameId, slot) -> SaveData|null;  writeSave(gameId, slot, data) -> bool;  deleteSave(gameId, slot) -> bool
// listSaves(gameId, slots = 3) -> [SaveData|null]   (file select)
// + copySave(gameId, from, to) -> bool;  deleteAllSaves(gameId, slots = 3)
//
// createSaveApi({ gameId = null, slot = 0, data? } = {}) -> ctx.save
//   ctx.save = { active (true only inside a running game), gameId, slot, data,
//     getFlag(name) / setFlag(name, on = true),  getVar(name) / setVar(name, v) / addVar(name, d),
//     isGot(levelId, pid) / markGot(levelId, pid)   persistent collectibles ($pid); collected parts come back as ghosts
//     stars(levelId?) / addStar(levelId, n = 1),  clear(levelId) / isCleared(levelId),
//     commit() -> bool  (writes when active; a no-op outside a game),  reset()
//   + W5a: markGot(levelId, pid, kind?) (I3 typed collectibles: data.kinds[kind][levelId] = [pids]), gotBy(kind, levelId?) -> n,
//     I6 assist: fail(levelId) -> n / fails(levelId), skip(levelId) (cleared, no stars; data.skipped) / isSkipped, assistOn() / setAssist(on)
//     (data.assist.on: the player's per-save switch, off by default)
//   + gotCount(levelId?), setStars(levelId, n) (keeps the max), record(levelId, {time, coins}) -> {newTime, newCoins},
//     best(levelId) -> {time, coins}|null, give(item, n = 1) / take(item, n = 1) -> bool / count(item), addPlaytime(s),
//     setAt(levelId, entrance), stat(name) / bumpStat(name, d = 1), onChange(fn) -> off   (fn(kind, detail) after every change) }
//   Outside a game (editor test play) World uses createSaveApi() => active:false, in-memory only, so parts can call it freely.
import { STORAGE_KEYS } from '../core/constants.js';

const memStore = new Map();
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export const saveKey = (gameId, slot) => STORAGE_KEYS.savePrefix + gameId + '.' + (slot | 0);
export const emptySave = () => ({ v: 1, flags: {}, vars: {}, stars: {}, got: {}, cleared: {}, inventory: {}, party: [], cards: {}, home: {},
  stats: { best: {}, coins: 0, deaths: 0, clears: 0 }, playtime: 0, at: null, finished: false, created: 0, savedAt: 0,
  kinds: {}, fails: {}, skipped: {}, assist: { on: false } });

export function migrateSave(o) {
  const d = emptySave(); if (!isObj(o)) return d;
  for (const k of ['flags', 'vars', 'stars', 'got', 'cleared', 'inventory', 'cards', 'home', 'kinds', 'fails', 'skipped']) if (isObj(o[k])) d[k] = o[k];
  if (isObj(o.assist)) d.assist = { ...d.assist, ...o.assist, on: !!o.assist.on };
  if (Array.isArray(o.party)) d.party = o.party;
  if (isObj(o.stats)) d.stats = { ...d.stats, ...o.stats, best: isObj(o.stats.best) ? o.stats.best : {} };
  for (const [k, v] of Object.entries(d.got)) if (!Array.isArray(v)) delete d.got[k]; else d.got[k] = v.map(String);
  for (const [k, v] of Object.entries(d.stars)) if (!Number.isFinite(+v)) delete d.stars[k];
  d.playtime = Number.isFinite(+o.playtime) ? Math.max(0, +o.playtime) : 0;
  d.at = isObj(o.at) && typeof o.at.level === 'string' ? { level: o.at.level, entrance: typeof o.at.entrance === 'string' ? o.at.entrance : null } : null;
  d.finished = !!o.finished; d.created = +o.created || 0; d.savedAt = +o.savedAt || 0;
  for (const k of Object.keys(o)) if (!(k in d)) d[k] = o[k]; // kits may add their own top-level keys
  return d;
}
export function readSave(gameId, slot) {
  if (!gameId) return null;
  // the session mirror first: it always holds the latest write (a full or refusing storage keeps an OLDER copy on disk)
  const k = saveKey(gameId, slot); let s = memStore.get(k) ?? null;
  if (s == null) { try { s = localStorage.getItem(k); } catch (e) { s = null; } }
  if (!s) return null; try { const o = JSON.parse(s); return isObj(o) ? migrateSave(o) : null; } catch (e) { return null; }
}
export function writeSave(gameId, slot, data) {
  if (!gameId) return false;
  const k = saveKey(gameId, slot); const s = JSON.stringify({ ...data, created: data.created || Date.now(), savedAt: Date.now() }); memStore.set(k, s); // determinism-ok: save metadata
  try { localStorage.setItem(k, s); return true; } catch (e) { return false; }
}
// New Game Plus is a creation, never an update. Check actual storage again
// after the file picker, including malformed or pre-timestamp old saves. A
// refused write must leave the slot available instead of creating a mirror.
export function canCreateFile(gameId, slot) {
  if (!gameId || !Number.isInteger(slot) || slot < 0 || slot > 2) return false;
  const key = saveKey(gameId, slot);
  try { return !memStore.has(key) && localStorage.getItem(key) == null; }
  catch (err) { return false; }
}
export function createNewFile(gameId, slot, data) {
  if (!canCreateFile(gameId, slot)) return false;
  const key = saveKey(gameId, slot);
  try {
    const now = Date.now(); // determinism-ok: save metadata
    const text = JSON.stringify({ ...data, created: now, savedAt: now });
    localStorage.setItem(key, text);
    memStore.set(key, text);
    return true;
  } catch (err) { return false; }
}
export function deleteSave(gameId, slot) { const k = saveKey(gameId, slot); memStore.delete(k); try { localStorage.removeItem(k); } catch (e) {} return true; }
export function listSaves(gameId, slots = 3) { return Array.from({ length: slots }, (_, i) => readSave(gameId, i)); }
export function copySave(gameId, from, to) { const d = readSave(gameId, from); if (!d || from === to) return false; writeSave(gameId, to, d); return true; }
export function deleteAllSaves(gameId, slots = 3) { for (let i = 0; i < slots; i++) deleteSave(gameId, i); }

export function createSaveApi(o = {}) {
  const gameId = o.gameId ?? null, slot = o.slot | 0;
  let data = o.data ? migrateSave(o.data) : (gameId && readSave(gameId, slot)) || emptySave();
  const subs = new Set();
  const changed = (kind, detail) => { for (const f of [...subs]) { try { f(kind, detail); } catch (e) { console.error('[save listener]', e); } } };
  const api = {
    get active() { return !!gameId; }, gameId, slot, get data() { return data; },
    getFlag: (n) => !!data.flags[n],
    setFlag: (n, on = true) => { on = !!on; if (!!data.flags[n] !== on) { data.flags[n] = on; changed('flag', { name: n, on }); } return on; },
    getVar: (n) => (Number.isFinite(data.vars[n]) ? data.vars[n] : 0),
    setVar: (n, v) => { v = +v || 0; data.vars[n] = v; changed('var', { name: n, value: v }); return v; },
    addVar: (n, d) => api.setVar(n, api.getVar(n) + (+d || 0)),
    isGot: (lvl, pid) => pid != null && pid !== '' && (data.got[lvl] || []).includes(String(pid)),
    markGot: (lvl, pid, kind = null) => {
      if (pid == null || pid === '') return false; const a = data.got[lvl] || (data.got[lvl] = []);
      if (a.includes(String(pid))) return false; a.push(String(pid));
      if (kind) { const byL = (data.kinds[kind] || (data.kinds[kind] = {})); (byL[lvl] || (byL[lvl] = [])).push(String(pid)); }
      changed('got', { level: lvl, pid: String(pid), kind: kind || null }); return true;
    },
    gotBy: (kind, lvl = null) => { const byL = data.kinds?.[kind] || {}; return lvl == null ? Object.values(byL).reduce((n, a) => n + (Array.isArray(a) ? a.length : 0), 0) : (byL[lvl] || []).length; },
    // W5a I6 assist: failures per level (deaths / lost tries this file), skipped levels (cleared without stars), the player's switch
    fail: (lvl) => { data.fails[lvl] = (+data.fails[lvl] || 0) + 1; changed('fail', { level: lvl, n: data.fails[lvl] }); return data.fails[lvl]; },
    fails: (lvl) => +data.fails?.[lvl] || 0,
    skip: (lvl) => { data.skipped[lvl] = true; if (!data.cleared[lvl]) { data.cleared[lvl] = true; changed('cleared', { level: lvl, skipped: true }); } },
    isSkipped: (lvl) => !!data.skipped?.[lvl],
    assistOn: () => !!data.assist?.on,
    setAssist: (on) => { data.assist = { ...(data.assist || {}), on: !!on }; changed('assist', { on: !!on }); return !!on; },
    gotCount: (lvl) => (lvl == null ? Object.values(data.got).reduce((s, a) => s + a.length, 0) : (data.got[lvl] || []).length),
    stars: (lvl) => (lvl == null ? Object.values(data.stars).reduce((s, n) => s + (+n || 0), 0) : +data.stars[lvl] || 0),
    addStar: (lvl, n = 1) => { data.stars[lvl] = (+data.stars[lvl] || 0) + n; changed('stars', { level: lvl, stars: data.stars[lvl] }); return data.stars[lvl]; },
    setStars: (lvl, n) => { n = Math.max(+data.stars[lvl] || 0, +n || 0); if (n !== (+data.stars[lvl] || 0)) { data.stars[lvl] = n; changed('stars', { level: lvl, stars: n }); } return n; },
    clear: (lvl) => { if (!data.cleared[lvl]) { data.cleared[lvl] = true; changed('cleared', { level: lvl }); } },
    isCleared: (lvl) => !!data.cleared[lvl],
    best: (lvl) => data.stats.best?.[lvl] || null,
    record: (lvl, r = {}) => {
      const b = data.stats.best[lvl] || (data.stats.best[lvl] = {}); const out = { newTime: false, newCoins: false };
      if (Number.isFinite(r.time) && r.time > 0 && (!(b.time > 0) || r.time < b.time)) { out.newTime = b.time > 0; b.time = Math.round(r.time * 100) / 100; }
      if (Number.isFinite(r.coins) && r.coins > (b.coins || 0)) { out.newCoins = (b.coins || 0) > 0; b.coins = r.coins; }
      return out;
    },
    count: (item) => +data.inventory[item] || 0,
    give: (item, n = 1) => { data.inventory[item] = api.count(item) + (+n || 1); changed('inventory', { item, n: data.inventory[item] }); return data.inventory[item]; },
    take: (item, n = 1) => { const c = api.count(item); if (c < n) return false; data.inventory[item] = c - n; if (!data.inventory[item]) delete data.inventory[item]; changed('inventory', { item, n: c - n }); return true; },
    stat: (n) => +data.stats[n] || 0,
    bumpStat: (n, d = 1) => (data.stats[n] = (+data.stats[n] || 0) + d),
    addPlaytime: (s) => { if (Number.isFinite(s) && s > 0 && s < 5) data.playtime += s; return data.playtime; },
    setAt: (level, entrance = null) => { data.at = level ? { level, entrance: entrance || null } : null; },
    onChange: (f) => { subs.add(f); return () => subs.delete(f); },
    commit: () => {api._capture?.();return gameId ? writeSave(gameId, slot, data) : false},
    reset: () => { data = emptySave(); changed('reset', null); },
  };
  return api;
}

// '1:05:09' / '12:04' playtime text for file cards
export function fmtPlaytime(s) {
  s = Math.max(0, Math.floor(+s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
}
