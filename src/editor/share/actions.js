// fx_share. What an imported (or library) level / game can be used for. Everything goes through the App, the Editor and the Game
// Board's public API (window.app, window.__tbGameBoard), so the share UI never reaches into their internals.
//   playLevel(level), playGame(game), openLevelInEditor(level, label), openGameOnBoard(id)
//   addLevelIntoGame(gameId, level, { worldId }) -> { ok, levelId, title }
//   remixed(level, item) -> copy of the level with meta.parent (remix credit: where it came from)
import { validateGame, loadGame, saveGame, addLevelToGame } from '../../game/GameProject.js';
import { LevelStore } from '../../core/LevelStore.js';
import { shareToast } from './ui.js';

const clone = (v) => { try { return structuredClone(v); } catch (e) { return JSON.parse(JSON.stringify(v)); } };
export const appRef = () => (typeof window !== 'undefined' ? window.app : null) || null;
export const edRef = () => appRef()?.editor || null;
export const boardRef = () => (typeof window !== 'undefined' ? window.__tbGameBoard : null) || null;
const closeOverlays = () => { try { window.__tbLibrary?.close?.(); } catch (e) {} try { if (boardRef()?.boardOpen?.()) boardRef().closeGameBoard?.(); } catch (e) {} };

export function remixed(level, item) {
  const l = clone(level);
  if (item?.hash) l.meta = { ...(l.meta || {}), parent: item.hash, parentName: item.meta?.title || l.name, ...(item.meta?.author ? { parentAuthor: item.meta.author } : {}) };
  return l;
}
export function playLevel(level) {
  const app = appRef(); if (!app) return false;
  const v = LevelStore.validate(clone(level)).level;
  if (!v.parts.length) { shareToast('That level is empty: nothing to play', 'info'); return false; }
  closeOverlays();
  try { if (app.mode === 'play') app.exitPlay(); } catch (e) {}
  try { app.enterPlay({ level: v }); return true; } catch (e) { console.error('[share] play level', e); shareToast('Could not start that level: ' + e.message, 'bad'); return false; }
}
export function playGame(game) {
  const app = appRef(); if (!app?.playGame) return false;
  closeOverlays();
  try { if (app.mode === 'play' && !app.front) app.exitPlay(); } catch (e) {}
  try { app.playGame(validateGame(clone(game)).game); return true; } catch (e) { console.error('[share] play game', e); shareToast('Could not start that game: ' + e.message, 'bad'); return false; }
}
export function openLevelInEditor(level, label = 'Open level') {
  const app = appRef(); const ed = edRef(); if (!ed) return false;
  closeOverlays();
  try { if (app?.mode === 'play') app.exitPlay(); } catch (e) {}
  try { ed.replaceLevel(LevelStore.validate(clone(level)).level, label); ed.frameLevel?.(true); ed.sound?.('stamp'); return true; } catch (e) { console.error('[share] open level', e); shareToast('Could not open that level: ' + e.message, 'bad'); return false; }
}
export function openGameOnBoard(id) {
  const b = boardRef(); if (!b) return false;
  try { if (appRef()?.mode === 'play') appRef().exitPlay(); } catch (e) {}
  try { window.__tbLibrary?.close?.(); } catch (e) {}
  try { if (b.currentGame?.()?.id !== id) b.openGame?.(id); b.openGameBoard?.(edRef(), { view: 'board' }); return true; } catch (e) { console.error('[share] open game', e); return false; }
}
export function addLevelIntoGame(gameId, level, o = {}) {
  const b = boardRef(); const cur = b?.currentGame?.();
  if (cur && cur.id === gameId && typeof b.addLevelTo === 'function') {
    const id = b.addLevelTo(o.worldId || cur.worlds[cur.worlds.length - 1]?.id, level);
    return { ok: !!id, levelId: id, title: cur.title };
  }
  const g = loadGame(gameId); if (!g) return { ok: false };
  const id = addLevelToGame(g, level, { worldId: o.worldId });
  saveGame(g);
  return { ok: true, levelId: id, title: g.title };
}
