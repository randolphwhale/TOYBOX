// Stream F. localStorage wrapper with in-memory fallback (sandboxed iframes may throw).
import { minifyLevel, unminifyLevel } from '../core/LevelStore.js';
const mem = new Map();
export const AUTOSAVE_KEY = 'toybox.autosave';
export const SLOTS_KEY = 'toybox.levels.v1';
// fx_share: after a refused write (quota full / storage blocked) the disk still holds the OLDER value: reading it back would silently
// undo the change (a level saved to the Library vanished from it). Keys whose last write failed read from memory until a write succeeds.
const stale = new Set();
export function getItem(k) { if (stale.has(k)) return mem.get(k); try { const v = localStorage.getItem(k); if (v !== null) return v; } catch (e) {} return mem.has(k) ? mem.get(k) : null; }
export function setItem(k, v) { mem.set(k, v); try { localStorage.setItem(k, v); stale.delete(k); return true; } catch (e) { stale.add(k); return false; } }

// W5: slots are stored minified ({min}: the share-code layout, ~3x smaller) so big levels fit in the ~5 MB quota;
// old {level} slots still load. readSlots() gives every slot a .level getter.
function rawSlots() { try { const o = JSON.parse(getItem(SLOTS_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
export function readSlots() {
  const o = rawSlots();
  for (const v of Object.values(o)) if (v && v.min && !v.level) { let lv = null; Object.defineProperty(v, 'level', { enumerable: false, configurable: true, get: () => { if (!lv) { try { lv = unminifyLevel(v.min); } catch (e) { lv = { version: 1, name: 'Broken save', settings: {}, parts: [] }; } } return lv; } }); }
  return o;
}
export function writeSlots(o) { return setItem(SLOTS_KEY, JSON.stringify(o)); }
// -> true when it really reached localStorage (false = storage full / blocked: the save only lives until reload)
export function saveSlot(name, level) {
  const s = rawSlots(); let min; try { min = minifyLevel(level); } catch (e) { min = null; }
  s[name] = min ? { min, savedAt: Date.now(), count: level.parts?.length ?? 0 } : { level, savedAt: Date.now(), count: level.parts?.length ?? 0 };
  return writeSlots(s);
}
export function deleteSlot(name) { const s = rawSlots(); delete s[name]; writeSlots(s); }

export class Autosaver {
  constructor(store, delay = 2000) {
    this.store = store; this.delay = delay; this.t = null; this.enabled = true;
    const kick = () => this.schedule();
    for (const ev of ['added', 'removed', 'changed', 'reset', 'settings', 'ext']) { try { store.on(ev, kick); } catch (e) {} } // 'ext': dialogues, cutscenes, rules, ext.player (HOOKS3 Wave 2, done by V2-08)
  }
  schedule() { if (!this.enabled) return; clearTimeout(this.t); this.t = setTimeout(() => this.flush(), this.delay); }
  // W5: a level too big for the quota is autosaved minified instead; onFail tells the UI once when even that fails
  flush() {
    clearTimeout(this.t); this.t = null; let ok = false;
    try { const lvl = this.store.toJSON(); ok = setItem(AUTOSAVE_KEY, JSON.stringify(lvl)); if (!ok) ok = setItem(AUTOSAVE_KEY, JSON.stringify(minifyLevel(lvl))); } catch (e) {}
    if (ok) this.failed = false; else if (!this.failed) { this.failed = true; this.onFail?.(); }
    this.onFlush?.();
  }
}

// editor preferences: snapping, recent parts, favourites, minimap
export const PREFS_KEY = 'toybox.editor.prefs.v1';
export function loadPrefs() { try { const o = JSON.parse(getItem(PREFS_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
export function savePrefs(o) { try { setItem(PREFS_KEY, JSON.stringify(o)); } catch (e) {} }

// W3-19 Blueprint stamps saved from a multi-selection: [{id, label, parts:[{type,pos(relative),rot,yaw,scale,props}], savedAt, thumb?}]
export const STAMPS_KEY = 'toybox.stamps.v1';
export function readStamps() { try { const a = JSON.parse(getItem(STAMPS_KEY) || '[]'); return Array.isArray(a) ? a.filter((s) => s && s.id && Array.isArray(s.parts)) : []; } catch (e) { return []; } }
export function writeStamps(list) { try { return setItem(STAMPS_KEY, JSON.stringify(list.slice(0, 60))); } catch (e) { return false; } }

// V2-08 Game editor (src/editor/game/*). Which game is open on the Game Board, which of its levels sits in the editor right now,
// and the maker's own level parked while game levels are edited (restored when the game is closed):
//   'toybox.gameeditor.v1' = { current: gameId|null, editing: levelId|null, stash: <minified level>|null, view: 'board'|'library' }
export const GAME_EDITOR_KEY = 'toybox.gameeditor.v1';
export function readGameEditorState() {
  try { const o = JSON.parse(getItem(GAME_EDITOR_KEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; }
}
export function writeGameEditorState(patch) {
  const o = { ...readGameEditorState(), ...patch };
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return setItem(GAME_EDITOR_KEY, JSON.stringify(o));
}
// "My test save" for Play from here: one per game, never touches the real save slots.  'toybox.testsave.<gameId>' = SaveData
export const TEST_SAVE_PREFIX = 'toybox.testsave.';
export function readTestSave(gameId) {
  if (!gameId) return null;
  try { const o = JSON.parse(getItem(TEST_SAVE_PREFIX + gameId) || 'null'); return o && typeof o === 'object' ? o : null; } catch (e) { return null; }
}
export function writeTestSave(gameId, data) { if (!gameId) return false; try { return setItem(TEST_SAVE_PREFIX + gameId, JSON.stringify(data)); } catch (e) { return false; } }
export function deleteTestSave(gameId) { if (!gameId) return; mem.delete(TEST_SAVE_PREFIX + gameId); stale.delete(TEST_SAVE_PREFIX + gameId); try { localStorage.removeItem(TEST_SAVE_PREFIX + gameId); } catch (e) {} }
// Rough browser-storage use (characters of every toybox.* key, counted as 2 bytes each like browsers do) against the usual
// ~5 MB quota. -> { used (bytes), quota, frac 0..1, games (bytes of the games key), reachable (false = storage blocked: memory only) }
export const STORAGE_QUOTA = 5 * 1024 * 1024;
export function storageUsage() {
  let used = 0, games = 0, reachable = true;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i); if (!k) continue; const v = localStorage.getItem(k) || '';
      const n = (k.length + v.length) * 2; used += n; if (k === 'toybox.games.v1' || k.startsWith('toybox.game.')) games += n;
    }
  } catch (e) { reachable = false; for (const [k, v] of mem) used += (k.length + String(v).length) * 2; }
  return { used, quota: STORAGE_QUOTA, frac: Math.min(1, used / STORAGE_QUOTA), games, reachable };
}
