// fx_share. Library data: the saved level slots (src/editor/Storage.js, 'toybox.levels.v1') and the saved games
// (src/game/GameProject.js, 'toybox.games.v1') behind one small API. Every write goes through those modules, so their in-memory
// fallbacks (sandboxed iframes where localStorage throws) apply here too. Deletes are undoable for the session (trash).
//
// Levels  listLevels() -> [{ key, name, parts, savedAt, size, level (getter) }];  getLevel(key);  uniqueLevelName(base)
//         saveLevel(name, level, { replace }) -> { key, persisted };  renameLevel(key, name) -> { ok, key, msg }
//         duplicateLevel(key) -> key;  removeLevel(key) -> token;  findLevelConflict(level) -> { sameName, sameContent }
// Games   listGamesFull() -> [{ id, title, author, savedAt, levels, size }];  getGame(id);  renameGame(id, title) -> bool
//         duplicateGameById(id) -> id;  removeGame(id) -> token;  addGame(game, { replace }) -> { id, persisted, replaced }
//         findGameConflict(game) -> { sameId: title|null, sameContent: id|null }
// Both    restore(token) -> { ok, key|id };  trash() -> tokens (newest first);  usage() -> storageUsage();  levelHash(level), gameHash(game)
import { readSlots, writeSlots, storageUsage } from '../../editor/Storage.js';
import { listGames, loadGame, saveGame, deleteGame, duplicateGame, validateGame } from '../../game/GameProject.js';
import { LevelStore, minifyLevel } from '../../core/LevelStore.js';
import { contentHash } from '../../core/share/index.js';

const clone = (v) => { try { return structuredClone(v); } catch (e) { return JSON.parse(JSON.stringify(v)); } };
const board = () => (typeof window !== 'undefined' ? window.__tbGameBoard : null) || null;
const boardGameId = () => { try { return board()?.currentGame?.()?.id || null; } catch (e) { return null; } };
const TRASH = [];
const pushTrash = (t) => { TRASH.unshift(t); if (TRASH.length > 30) TRASH.pop(); return t; };
export const trash = () => TRASH.slice();
export const usage = () => { try { return storageUsage(); } catch (e) { return { used: 0, quota: 5 * 1048576, frac: 0, reachable: false }; } };
// can this page still write to browser storage? (a tiny probe: full quotas and blocked storage both say no)
export function canWrite() { try { localStorage.setItem('toybox.probe', '1'); localStorage.removeItem('toybox.probe'); return true; } catch (e) { return false; } }
export const levelHash = (level) => { try { return contentHash('level', minifyLevel(LevelStore.validate(clone(level)).level)); } catch (e) { return ''; } };
export const gameHash = (game) => { try { return contentHash('game', { ...validateGame(clone(game)).game, id: undefined }); } catch (e) { return ''; } };

// ---------------------------------------------------------------- levels
export function listLevels() {
  const o = readSlots();
  return Object.entries(o).filter(([, v]) => v && typeof v === 'object').map(([key, v]) => ({
    key, name: key, parts: v.count ?? v.level?.parts?.length ?? 0, savedAt: v.savedAt || 0, size: (() => { try { return JSON.stringify(v.min || v.level || {}).length; } catch (e) { return 0; } })(),
    get level() { return v.level || null; },
  }));
}
export function getLevel(key) { const v = readSlots()[key]; const l = v?.level; return l ? LevelStore.validate(clone(l)).level : null; }
export function uniqueLevelName(base, taken = null) {
  const have = taken || new Set(Object.keys(readSlots()));
  const b = String(base || 'My Level').trim().slice(0, 60) || 'My Level';
  if (!have.has(b)) return b;
  const stem = b.replace(/\s*\(\d+\)$/, ''); let i = 2; while (have.has(`${stem} (${i})`)) i++;
  return `${stem} (${i})`.slice(0, 64);
}
function writeSlot(o, key, level, savedAt) {
  let min = null; try { min = minifyLevel(level); } catch (e) {}
  o[key] = min ? { min, savedAt: savedAt || Date.now(), count: level.parts?.length ?? 0 } : { level, savedAt: savedAt || Date.now(), count: level.parts?.length ?? 0 };
}
export function saveLevel(name, level, { replace = false } = {}) {
  const o = readSlots(); const key = replace ? String(name).trim().slice(0, 64) || 'My Level' : uniqueLevelName(name, new Set(Object.keys(o)));
  const l = clone(level); l.name = key;
  writeSlot(o, key, l);
  return { key, persisted: writeSlots(o) };
}
export function renameLevel(key, name) {
  const o = readSlots(); const v = o[key]; if (!v) return { ok: false, msg: 'That level is gone' };
  const nn = String(name || '').trim().slice(0, 64); if (!nn) return { ok: false, msg: 'A name needs at least one letter' };
  if (nn === key) return { ok: true, key };
  if (o[nn]) return { ok: false, msg: `You already have a level called “${nn}”` };
  const lvl = v.level ? clone(v.level) : null; if (!lvl) return { ok: false, msg: 'That save cannot be read' };
  lvl.name = nn;
  // keep the order of the object (and so of an unsorted list): rebuild it with the new key in place
  const out = {}; for (const [k, val] of Object.entries(o)) { if (k === key) writeSlot(out, nn, lvl, v.savedAt); else out[k] = val; }
  writeSlots(out); return { ok: true, key: nn };
}
export function duplicateLevel(key) {
  const l = getLevel(key); if (!l) return null;
  return saveLevel(key.replace(/\s*\(\d+\)$/, '') + ' copy', l).key;
}
export function removeLevel(key) {
  const o = readSlots(); const v = o[key]; if (!v) return null;
  const entry = { min: v.min, level: v.min ? undefined : v.level, savedAt: v.savedAt, count: v.count };
  delete o[key]; writeSlots(o);
  return pushTrash({ kind: 'level', key, name: key, entry, at: Date.now() });
}
export function findLevelConflict(level) {
  const name = String(level?.name || '').trim(); const h = levelHash(level);
  let sameContent = null; const all = listLevels();
  for (const s of all) { if (s.parts !== (level?.parts?.length ?? -1)) continue; try { if (levelHash(s.level) === h) { sameContent = s.key; break; } } catch (e) {} }
  return { sameName: all.some((s) => s.key === name) ? name : null, sameContent };
}

// ---------------------------------------------------------------- games
export function listGamesFull() {
  return listGames().map((g) => ({ ...g, size: 0 }));
}
export function getGame(id) {
  const cur = board()?.currentGame?.(); if (cur && cur.id === id) { try { board().flush?.(); } catch (e) {} return validateGame(clone(cur)).game; }
  return loadGame(id);
}
export function renameGame(id, title) {
  const t = String(title || '').trim().slice(0, 60); if (!t) return false;
  const b = board(); const cur = b?.currentGame?.();
  if (cur && cur.id === id) { const old = cur.title; cur.title = t; if (cur.titleScreen?.logo === old) cur.titleScreen.logo = t; try { b.flush?.(); b.render?.(); } catch (e) {} return true; }
  const g = loadGame(id); if (!g) return false;
  const old = g.title; g.title = t; if (g.titleScreen.logo === old) g.titleScreen.logo = t;
  saveGame(g); return true;
}
export function duplicateGameById(id) {
  const g = getGame(id); if (!g) return null;
  const c = duplicateGame(g, { title: (g.title.replace(/\s*\(copy( \d+)?\)$/, '') + ' (copy)').slice(0, 60) });
  saveGame(c); return c.id;
}
function rawRecord(id) { const g = getGame(id); return g ? { game: g } : null; }
export function removeGame(id) {
  const rec = rawRecord(id); if (!rec) return null;
  if (boardGameId() === id) { try { board().closeGame?.(); } catch (e) {} }
  deleteGame(id);
  return pushTrash({ kind: 'game', id, name: rec.game.title, entry: rec, at: Date.now() });
}
export function addGame(game, { replace = false } = {}) {
  let g = validateGame(clone(game)).game;
  const exists = listGames().some((x) => x.id === g.id);
  if (exists && !replace) g = duplicateGame(g, { title: uniqueGameTitle(g.title) });
  const wasOpen = exists && replace && boardGameId() === g.id;
  if (wasOpen) { try { board().closeGame?.(); } catch (e) {} }
  const persisted = saveGame(g);
  if (wasOpen) { try { board().openGame?.(g.id); } catch (e) {} }
  return { id: g.id, game: g, persisted, replaced: exists && replace };
}
export function uniqueGameTitle(base) {
  const have = new Set(listGames().map((g) => g.title)); const b = String(base || 'My Game').trim() || 'My Game';
  if (!have.has(b)) return b; const stem = b.replace(/\s*\(\d+\)$/, ''); let i = 2; while (have.has(`${stem} (${i})`)) i++; return `${stem} (${i})`;
}
export function findGameConflict(game) {
  const list = listGames(); const same = list.find((x) => x.id === game?.id);
  const h = gameHash(game); let sameContent = null;
  for (const x of list) { const lv = Object.keys(game?.levels || {}).length; if (x.levels !== lv) continue; const g = getGame(x.id); if (g && gameHash(g) === h) { sameContent = x.id; break; } }
  return { sameId: same ? same.title : null, sameContent, sameContentTitle: sameContent ? list.find((x) => x.id === sameContent)?.title : null };
}

// ---------------------------------------------------------------- undo
export function restore(token) {
  if (!token) return { ok: false };
  const i = TRASH.indexOf(token); if (i >= 0) TRASH.splice(i, 1);
  if (token.kind === 'level') {
    const o = readSlots(); const key = o[token.key] ? uniqueLevelName(token.key, new Set(Object.keys(o))) : token.key;
    const e = token.entry; o[key] = e.min ? { min: e.min, savedAt: e.savedAt, count: e.count } : { level: e.level, savedAt: e.savedAt, count: e.count };
    if (key !== token.key && o[key].min) o[key].min = { ...o[key].min, n: key };
    writeSlots(o); return { ok: true, key };
  }
  const g = token.entry.game; if (listGames().some((x) => x.id === g.id)) g.id = g.id + '-r' + Date.now().toString(36).slice(-3);
  saveGame(g); return { ok: true, id: g.id };
}
