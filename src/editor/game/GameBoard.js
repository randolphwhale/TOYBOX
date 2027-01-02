// V2-08 Game editor: the Game Board (editor_ux.md 12). Worlds, hubs and levels are cards; dragging from a card's arrow handle onto
// another card (or a world header) makes an unlock rule; everything on the board drags. Title / File select / Credits cards open the
// title designer; the Doctor checks the game; Play from here runs any level with a fresh, unlocked or test save; games are shared as
// codes and kept in a Library.
//
// Registered through the editor registries (no EditorUI edits): a float panel 'game' (Panels menu) and a tool 'game' (top bar), both
// open the board. LevelSettings.js shows "Make this a game" / "Game Board" and imports this module.
//
// API (all safe to call before the editor exists; `ed` defaults to window.app.editor):
//   openGameBoard(ed?, { view?: 'board'|'library', sheet?: 'doctor'|'title'|'saves'|'credits'|'settings'|'share' }) / closeGameBoard()
//   boardOpen() -> bool;  currentGame() -> GameProject|null;  editingLevel() -> levelId|null (the game level now in the editor)
//   newGame(starterId, o?) -> game (saved, opened);  makeLevelAGame(ed?) -> game (G2: the editor's level becomes 1-1 of World 1)
//   openGame(id) / closeGame();  editLevel(levelId) (puts it in the editor; Esc or the chip's Board button comes back)
//   playFrom(levelId, 'fresh'|'all'|'test');  playGame() (from the title, exactly as shipped)
//   installGameEditor(ed) (idempotent: store sync, editor chip, Esc-to-board; done automatically)
//   window.__tbGameBoard = the same API (QA)
import { viewState } from '../rulesView.js';
import { h } from '../dom.js';
import { viewGame } from './InspectGame.js';
import { icon } from '../icons.js';
import { registerPanel } from '../panels/registry.js';
import { registerTool } from '../tools/registry.js';
import { readSlots, readGameEditorState, writeGameEditorState, readTestSave, writeTestSave, deleteTestSave, storageUsage } from '../Storage.js';
import { LevelStore, minifyLevel, unminifyLevel, encodeShareCode, ensurePids } from '../../core/LevelStore.js';
import { levelAchievements, withoutAchievements } from '../../game/achievements.js';
import { validateGame, makeGame, getLevel, putLevel, levelStats, isHub, worldOf, findWorld, allLevelIds, levelIds, listGames, loadGame, saveGame, deleteGame,
  exportGameCode, importGameCode, describeNeeds, WORLD_COLORS, WORLD_SELECT, gameTotals } from '../../game/GameProject.js';
import { migrateSave } from '../../game/GameSave.js';
import { arrowsOf, addUnlock, removeArrow, setNeedKind, needsOf, NEED_KINDS, maxStarsFor, maxGotFor, maxWorldStars, knownFlags, primaryKind, unlockShort } from './UnlockRules.js';
import { runDoctor, doctorSummary, renderDoctor, addHubDoor, editStoredLevel } from './GameDoctorPanel.js';
import { openTitleDesigner } from './TitleDesigner.js';
import { LEVEL_STARTERS, buildHub, buildStarter, gameStarters, levelStarters } from './templates.js';
import { hex, logoHTML, ensureCss } from '../../ui/game/common.js';
import { openGameExport, openImportDialog } from '../share/install.js'; // fx_share: export / import dialogs
import { installNotes } from './notes.js'; // W5a I10: maker notes (pins, Notes panel, "Add a maker note")
import { registerSelectionAction } from '../tools/registry.js';
import { kindOf } from '../../game/GameProject.js';

const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
const clone = (o) => { try { return structuredClone(o); } catch (e) { return JSON.parse(JSON.stringify(o)); } };
const newLevelId = (game, base = 'l') => { let i = Object.keys(game.levels).length + 1; while (game.levels[base + i]) i++; return base + i; };
const SELECT_INFO = { hub: ['Hub level', 'Players walk through doors in a hub'], map: ['Map screen', 'Players pick levels on a map'], list: ['List', 'Players pick from a list'], order: ['In order', 'No select: the next level starts by itself'] };

// ------------------------------------------------------------------ state
const S = {
  ed: null, installed: false, game: null, editing: null, detached: false, stash: null, open: false, view: 'board', sheet: null,
  root: null, undo: [], redo: [], snap: null, saveT: 0, syncT: 0, docT: 0, findings: [], summary: { total: 0, byLevel: {} }, highlight: new Set(),
  loading: false, chip: null, pop: null, drag: null, toastEl: null, designer: null, focusCard: null,
};
const edOf = (ed) => ed || S.ed || (typeof window !== 'undefined' ? window.app?.editor : null) || null;
const appOf = () => (typeof window !== 'undefined' ? window.app : null);

// ------------------------------------------------------------------ persistence
function persist() { if (!S.game) return; clearTimeout(S.saveT); S.saveT = 0; const ok = saveGame(S.game); if (!ok && !S._warnedSave) { S._warnedSave = true; toast('Browser storage is full or blocked: copy the game code (Share) to keep this game', 'bad', 6000); } }
function schedulePersist() { clearTimeout(S.saveT); S.saveT = setTimeout(persist, 400); }
function writeState() { writeGameEditorState({ current: S.game?.id || null, editing: S.detached ? null : S.editing, stash: S.stash || null, view: S.view }); }
function commit(label = 'Edit game', o = {}) {
  if (!S.game) return;
  if (S.snap) { S.undo.push({ label, json: S.snap }); if (S.undo.length > 80) S.undo.shift(); S.redo.length = 0; }
  S.snap = JSON.stringify(S.game);
  schedulePersist(); setEditing();
  if (!o.quiet) scheduleDoctor();
  if (S.open && !o.noRender) render();
}
function resetHistory() { S.undo = []; S.redo = []; S.snap = S.game ? JSON.stringify(S.game) : null; }
function undo() { const u = S.undo.pop(); if (!u) return toast('Nothing to undo', '', 1000); S.redo.push({ label: u.label, json: JSON.stringify(S.game) }); S.game = validateGame(JSON.parse(u.json)).game; S.snap = u.json; afterHistory('Undo: ' + u.label); }
function redo() { const u = S.redo.pop(); if (!u) return toast('Nothing to redo', '', 1000); S.undo.push({ label: u.label, json: JSON.stringify(S.game) }); S.game = validateGame(JSON.parse(u.json)).game; S.snap = u.json; afterHistory('Redo: ' + u.label); }
function afterHistory(msg) {
  schedulePersist(); setEditing();
  if (S.editing && !S.game.levels[S.editing]) detach(); else if (S.editing) reloadEditorLevel(S.editing);
  scheduleDoctor(); render(); toast(msg, '', 1200);
}
function setEditing() { try { edOf()?.setEditingGame?.(S.game); } catch (e) {} }

// ------------------------------------------------------------------ editor link (the game level that sits in the editor)
function editorLevelJSON() { const ed = edOf(); try { return ed?.store?.toJSON?.() || null; } catch (e) { return null; } }
function flushEditor() {
  clearTimeout(S.syncT); S.syncT = 0;
  if (!S.game || !S.editing || S.detached || !S.game.levels[S.editing]) return false;
  const lvl = editorLevelJSON(); if (!lvl) return false;
  const name = S.game.levels[S.editing].name;
  putLevel(S.game, S.editing, lvl); S.game.levels[S.editing].name = lvl.name || name;
  persist(); return true;
}
function loadIntoEditor(level, label) {
  const ed = edOf(); if (!ed) return false;
  S.loading = true;
  try { ed.store.load(LevelStore.validate(clone(level)).level); ed.history?.clear?.(); ed.setLayer?.(0); ed.frameLevel?.(true); ed.ui?.refreshAll?.(); } catch (e) { console.error('[game board] load level', e); }
  S.loading = false;
  if (label) toast(label, 'good', 1400);
  return true;
}
function reloadEditorLevel(id) { if (S.editing === id && !S.detached) { const l = getLevel(S.game, id); if (l) loadIntoEditor(l); } }
export function editLevel(id) {
  const ed = edOf(); if (!S.game || !S.game.levels[id] || !ed) return false;
  if (S.editing && !S.detached) flushEditor();
  else if (!S.stash) { const cur = editorLevelJSON(); if (cur && cur.parts?.length) { try { S.stash = minifyLevel(cur); } catch (e) { S.stash = null; } } }
  const lvl = getLevel(S.game, id); if (!lvl) return false;
  S.editing = id; S.detached = false;
  loadIntoEditor(lvl);
  writeState(); setEditing();
  closeGameBoard({ keepState: true });
  syncChip();
  return true;
}
function detach(msg) {
  if (!S.editing) return;
  S.detached = true; writeState(); syncChip();
  if (msg) toast(msg, 'info', 3200);
}
function restoreStash() {
  if (!S.stash) return false;
  let lvl = null; try { lvl = unminifyLevel(S.stash); } catch (e) { lvl = null; }
  S.stash = null; if (lvl) loadIntoEditor(lvl, 'Your own level is back in the editor');
  return !!lvl;
}

export function installGameEditor(edArg) {
  viewState.game = () => (editingLevel() ? currentGame() : null); viewState.editGame = editGame; // the rules' lists also show what the whole game has (its outfits); species.js keeps enemy species in it
  const ed = edOf(edArg); if (!ed || S.installed || !hasDom()) { if (ed) S.ed = ed; return !!S.installed; }
  S.ed = ed; S.installed = true;
  try { installNotes(ed); } catch (e) { console.warn('[notes]', e); }
  // restore the open game and the editing link after a reload (the editor's autosave holds the level itself)
  const st = readGameEditorState();
  if (st.current) { const g = loadGame(st.current); if (g) { S.game = g; S.view = st.view === 'library' ? 'library' : 'board'; S.stash = st.stash || null; resetHistory(); if (st.editing && g.levels[st.editing]) { S.editing = st.editing; S.detached = false; } setEditing(); } }
  const kick = (ev) => (payload) => {
    if (S.loading || !S.editing || S.detached || !S.game) return;
    const app = appOf();
    if (ev === 'reset') {
      // a level arrived from somewhere else (travel in test play, Open a saved level, New level): stop mirroring it into the game
      const name = payload?.name ?? ed.store.getLevel?.()?.name; const mine = S.game.levels[S.editing]?.name;
      if (app?.mode === 'play' || (name && mine && name !== mine)) { detach(`This is no longer “${mine}”: the game keeps its last version`); return; }
    }
    if (app?.mode === 'play') return;
    clearTimeout(S.syncT); S.syncT = setTimeout(() => { if (flushEditor()) { scheduleDoctor(); syncChip(); } }, 700);
  };
  for (const ev of ['added', 'removed', 'changed', 'reset', 'settings', 'ext']) { try { ed.store.on(ev, kick(ev)); } catch (e) {} }
  addEventListener('keydown', onEditorKey, true);
  addEventListener('beforeunload', () => { try { flushEditor(); persist(); } catch (e) {} });
  syncChip();
  return true;
}
function onEditorKey(e) {
  if (S.open) return onBoardKey(e);
  const ed = edOf(); if (!ed?.active || !S.game || !S.editing || S.detached) return;
  if (e.code !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target; if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) return;
  if (ed.ui?.modal?.open || (ed.selection && ed.selection.size) || (ed.tool && ed.tool !== 'select') || ed.dragging || ed.gesture) return;
  if (document.querySelector('.tb-popover, .tb-pfloat:not(.tb-hidden)')) return;
  e.preventDefault(); e.stopImmediatePropagation(); openGameBoard(ed);
}

// ------------------------------------------------------------------ the editor chip ("Game › World › Level  [Board] [Play]")
function syncChip() {
  const ed = edOf(); if (!ed?.ui?.root || !hasDom()) return;
  ensureStyles();
  const show = !!(S.game && S.editing && S.game.levels[S.editing]);
  // gb-chip-on moves the gizmo bar / tool chips one row down: the chip owns the top-centre slot (it used to cover Move / Rotate / Size)
  ed.ui.root.classList.toggle('gb-chip-on', show);
  if (!show) { S.chip?.remove(); S.chip = null; return; }
  if (!S.chip) { S.chip = h('div', { class: 'gb-chip' }); ed.ui.root.append(S.chip); }
  const w = worldOf(S.game, S.editing); const code = levelCode(S.editing);
  S.chip.classList.toggle('detached', !!S.detached);
  S.chip.replaceChildren(...[
    h('span', { class: 'gb-chip-ico', style: { background: hex(w?.color ?? 0x9b6bff) }, html: icon('flag', 14) }),
    h('button', { class: 'gb-chip-crumb', 'data-tip': 'Open the Game Board', 'data-key': 'Esc', onclick: () => openGameBoard(ed) }, h('span', {}, (w?.name || 'World') + ' › '), h('b', {}, (code ? code + ' ' : '') + (S.game.levels[S.editing]?.name || ''))),
    S.detached ? h('button', { class: 'gb-chip-btn warn', 'data-tip': 'Put the game’s version of this level back into the editor', onclick: () => { S.detached = false; reloadEditorLevel(S.editing); writeState(); syncChip(); } }, h('span', { html: icon('restart', 13) }), 'Reopen level') : null,
    h('button', { class: 'gb-chip-btn', 'data-tip': 'Play from here', 'data-sub': 'Starts the game at this level with a fresh test save', onclick: () => playFrom(S.editing, 'fresh') }, h('span', { html: icon('play', 13) }), 'Play from here'),
    h('button', { class: 'gb-chip-btn primary', 'data-tip': 'Back to the Game Board', 'data-key': 'Esc', onclick: () => openGameBoard(ed) }, h('span', { html: icon('grid', 13) }), 'Board')].filter(Boolean));
}

// ------------------------------------------------------------------ game lifecycle
function adopt(game, o = {}) {
  if (S.game && S.game.id !== game.id) { flushEditor(); persist(); if (S.editing) { S.editing = null; S.detached = false; restoreStash(); } }
  S.game = game; S.view = 'board'; S.highlight.clear(); resetHistory();
  if (o.save !== false) persist();
  writeState(); setEditing(); runDoctorNow(); syncChip();
  return game;
}
export function newGame(starterId = 'blank', o = {}) {
  const ed = edOf(); const author = o.author ?? (S.game?.author || '');
  const g = buildStarter(starterId, { ...o, author });
  adopt(g);
  toast(`${g.title} is ready: ${levelIds(g).length || 1} level${levelIds(g).length === 1 ? '' : 's'}, playable right now`, 'good', 2600);
  if (S.open) render(); else if (ed) openGameBoard(ed);
  return g;
}
// the open level belongs to a game now, which has taken over its achievements (GameProject.putLevel)
function listIsGames() { const store = edOf()?.store, l = store?.getLevel?.(); if (l && levelAchievements(l).length) { const x = withoutAchievements(l).ext; store.setExt({ achievements: undefined, ...(x.atlas ? { atlas: x.atlas } : {}) }); } }
// o.stay: keep the level open in the editor instead of going to the board (a door that is about to lead to a second level)
export function makeLevelAGame(edArg, o = {}) {
  const ed = edOf(edArg); const lvl = editorLevelJSON();
  if (!lvl || !lvl.parts?.length) { toast('Place some parts first: an empty level cannot become a game', 'info', 2400); return null; }
  try { ensurePids(lvl, (p) => !!ed?.def?.(p.type)?.persistId); } catch (e) {}
  const title = (lvl.name && lvl.name !== 'My Level' ? lvl.name : 'My Game').slice(0, 60);
  const g = makeGame({ title, levels: { l1: lvl }, worlds: [{ id: 'w1', name: 'World 1', levels: ['l1'], select: 'list', chain: !o.stay }], // levels joined by doors: the doors say where he can go
    titleScreen: { bg: 'l1', logo: title, style: 'chunky', particles: 'stars' }, credits: { sections: [{ title: 'Made by', names: ['You'] }] } });
  S.stash = null; adopt(g); S.editing = 'l1'; S.detached = false; writeState(); syncChip(); listIsGames();
  toast(`“${lvl.name}” is now level 1-1 of ${g.title}`, 'good', 2600);
  if (!o.stay) openGameBoard(ed);
  return g;
}
export function openGame(id) { flushEditor(); persist(); const g = loadGame(id); if (!g) { toast('That game could not be opened', 'bad'); return null; } adopt(g, { save: false }); render(); return g; }
export function closeGame() {
  flushEditor(); persist();
  if (S.editing) { S.editing = null; S.detached = false; restoreStash(); }
  S.game = null; S.view = 'library'; resetHistory(); writeState(); setEditing(); syncChip(); render();
}
export const currentGame = () => S.game;
// an edit to the game made while a level is open (Lad's moves). The level as it stands goes into the undo step first, so undoing this on
// the board does not take newer level edits with it.
export function editGame(label, fn) { if (!S.game) return; flushEditor(); S.snap = JSON.stringify(S.game); fn(S.game); commit(label, { quiet: true }); }
export const editingLevel = () => (S.detached ? null : S.editing);
export const boardOpen = () => S.open;

// ------------------------------------------------------------------ structure edits
function levelCode(id) {
  const g = S.game; if (!g) return ''; const wi = g.worlds.findIndex((w) => w.hub === id || w.levels.includes(id)); if (wi < 0) return '';
  const w = g.worlds[wi]; return w.hub === id ? 'Hub' : `${wi + 1}-${w.levels.indexOf(id) + 1}`;
}
const nameOf = (id) => findWorld(S.game, id)?.name || S.game?.levels?.[id]?.name || id;
function addLevelTo(worldId, level, label = 'Add level', o = {}) {
  const g = S.game; const w = findWorld(g, worldId) || g.worlds[0]; if (!w) return null;
  const id = newLevelId(g);
  let lvl = LevelStore.validate(clone(level)).level;
  try { ensurePids(lvl, (p) => !!edOf()?.def?.(p.type)?.persistId || p.type === 'bonus_star'); } catch (e) {}
  putLevel(g, id, lvl); g.levels[id].name = lvl.name || 'New Level';
  if (o.asHub) w.hub = id; else w.levels.push(id);
  // a hub world gets a door to the new level automatically
  if (!o.asHub && !o.noDoor && w.hub && w.select === 'hub') editStoredLevel(g, w.hub, (l) => addHubDoor(l, id, w.color, edOf()?.registry));
  if (S.editing === w.hub && !o.noDoor) reloadEditorLevel(w.hub);
  S.focusCard = id; commit(label);
  return id;
}
// a new level in the world of `beside`, for a door there that will lead to it
function addLevel({ beside } = {}) {
  if (!S.game) return null; flushEditor(); S.snap = JSON.stringify(S.game);
  return addLevelTo((worldOf(S.game, beside) || S.game.worlds[0])?.id, LEVEL_STARTERS[0].build({ name: uniqueName('New Level') }), 'Add level', { noDoor: true });
}
// change the pieces of another level of the game (the other end of a door)
function editLevelParts(id, label, fn) { editGame(label, (g) => editStoredLevel(g, id, (l) => fn(l.parts))); }
function uniqueName(base) { const names = new Set(Object.values(S.game.levels).map((e) => e.name)); if (!names.has(base)) return base; let i = 2; while (names.has(`${base} ${i}`)) i++; return `${base} ${i}`; }
function removeLevel(id) {
  const g = S.game; const nm = nameOf(id);
  for (const w of g.worlds) { if (w.hub === id) w.hub = null; w.levels = w.levels.filter((x) => x !== id); if (w.map?.nodes) delete w.map.nodes[id]; }
  delete g.levels[id];
  g.unlocks = (g.unlocks || []).filter((u) => u.target !== id).map((u) => { const n = { ...u.needs }; if (n.cleared) { const l = [].concat(n.cleared).filter((x) => x !== id); if (l.length) n.cleared = l.length === 1 ? l[0] : l; else delete n.cleared; } return { ...u, needs: n }; }).filter((u) => Object.keys(u.needs).length);
  if (g.titleScreen.bg === id) g.titleScreen.bg = null; if (g.start && String(g.start).replace(/^game:/, '').split('#')[0] === id) g.start = null; if (g.credits.after === id) g.credits.after = null;
  if (S.editing === id) { S.editing = null; S.detached = false; restoreStash(); syncChip(); }
  commit('Delete ' + nm); toast(`Deleted ${nm} (Ctrl+Z brings it back)`, '', 2200);
}
function moveLevel(id, worldId, index) {
  const g = S.game; const to = findWorld(g, worldId); if (!to) return;
  const from = worldOf(g, id);
  if (from) { if (from.hub === id) from.hub = null; else from.levels = from.levels.filter((x) => x !== id); }
  index = Math.max(0, Math.min(to.levels.length, index));
  to.levels.splice(index, 0, id);
  if (from && from !== to) moveDoor(id, from, to);
  commit(from === to ? 'Reorder levels' : `Move ${nameOf(id)} to ${to.name}`);
}
// a level that changes world takes its hub door along: off the old hub, onto the new one (when that world uses a hub)
function moveDoor(id, from, to) {
  const g = S.game; const reg = edOf()?.registry;
  if (from?.hub && g.levels[from.hub]) editStoredLevel(g, from.hub, (l) => { l.parts = l.parts.filter((p) => !(p.type === 'progress_door' && String(p.props?.target || '').replace(/^game:/, '').split('#')[0] === id) && !(p.type === 'entry_point' && p.props?.name === 'from-' + id)); });
  if (to?.hub && g.levels[to.hub] && to.select === 'hub') editStoredLevel(g, to.hub, (l) => { if (!l.parts.some((p) => p.type === 'progress_door' && String(p.props?.target || '') === id)) addHubDoor(l, id, to.color, reg); });
  for (const hid of [from?.hub, to?.hub]) if (hid) reloadEditorLevel(hid);
}
function setHub(worldId, id) {
  const g = S.game; const w = findWorld(g, worldId); if (!w) return;
  const from = worldOf(g, id); if (from) { if (from.hub === id) from.hub = null; else from.levels = from.levels.filter((x) => x !== id); }
  if (w.hub && w.hub !== id) w.levels.unshift(w.hub);
  w.hub = id; if (w.select !== 'hub') w.select = 'hub';
  g.unlocks = (g.unlocks || []).filter((u) => u.target !== id);
  commit(`${nameOf(id)} is now the hub of ${w.name}`);
}
function unHub(worldId) { const w = findWorld(S.game, worldId); if (!w?.hub) return; w.levels.unshift(w.hub); w.hub = null; if (w.select === 'hub') w.select = 'map'; commit('Make it a normal level'); }
function generateHub(worldId) {
  const g = S.game; const w = findWorld(g, worldId); if (!w) return;
  const id = newLevelId(g, 'hub');
  putLevel(g, id, LevelStore.validate(buildHub(g, worldId)).level); g.levels[id].name = `${w.name} Plaza`;
  if (w.hub) w.levels.unshift(w.hub);
  w.hub = id; w.select = 'hub'; S.focusCard = id;
  commit(`Build a hub for ${w.name}`); toast(`${w.name} Plaza: a door for each of its ${w.levels.length} levels`, 'good', 2200);
}
function addWorld() {
  const g = S.game; let i = g.worlds.length + 1; while (g.worlds.some((w) => w.id === 'w' + i)) i++;
  const prev = g.worlds[g.worlds.length - 1];
  const w = { id: 'w' + i, name: `World ${g.worlds.length + 1}`, hub: null, levels: [], select: prev?.select === 'hub' ? 'hub' : 'map', color: WORLD_COLORS[g.worlds.length % WORLD_COLORS.length], chain: true, map: { nodes: {}, style: 'dot', bg: '' } };
  g.worlds.push(w);
  addLevelTo(w.id, LEVEL_STARTERS[1].build({ name: uniqueName('New Course'), seed: Date.now() % 9973, themeIndex: g.worlds.length }), 'Add world');
  if (prev) addUnlock(g, prev.id, w.id);
  commit('Add ' + w.name);
}
function removeWorld(id) {
  const g = S.game; const w = findWorld(g, id); if (!w) return; if (g.worlds.length <= 1) return toast('A game needs at least one world', 'info');
  for (const l of [w.hub, ...w.levels].filter(Boolean)) { delete g.levels[l]; if (S.editing === l) { S.editing = null; restoreStash(); syncChip(); } }
  g.worlds = g.worlds.filter((x) => x !== w);
  g.unlocks = (g.unlocks || []).filter((u) => u.target !== id && (g.levels[u.target] || findWorld(g, u.target)));
  S.game = validateGame(g).game; commit('Delete ' + w.name); toast(`Deleted ${w.name} (Ctrl+Z brings it back)`, '', 2200);
}

// ------------------------------------------------------------------ play
export function playFrom(id, mode = 'fresh') {
  const app = appOf(); if (!app?.playGame || !S.game) { toast('Play needs the full app', 'info'); return null; }
  flushEditor(); persist();
  const f = runDoctor(S.game, { registry: edOf()?.registry }).filter((x) => x.severity === 'error' && x.level === id);
  if (f.length) toast('Heads up: ' + f[0].msg, 'info', 3000);
  const reopen = S.open; closeGameBoard({ keepState: true });
  const gid = S.game.id; let r = null;
  r = app.playGame(clone(S.game), { skipTitle: !!id, from: id || null, unlockAll: mode === 'all',
    onExit: () => { if (mode === 'test' && r?.save?.data) writeTestSave(gid, r.save.data); setTimeout(() => { if (reopen) openGameBoard(); syncChip(); }, 30); } });
  if (mode === 'test' && r?.save?.data) { const ts = readTestSave(gid); if (ts) Object.assign(r.save.data, migrateSave(ts)); }
  return r;
}
export function playGame() { return playFrom(null, 'title'); }

// ------------------------------------------------------------------ doctor
function runDoctorNow() { if (!S.game) { S.findings = []; S.summary = doctorSummary([]); return; } try { S.findings = runDoctor(S.game, { registry: edOf()?.registry, usage: storageUsage() }); } catch (e) { console.error('[doctor]', e); S.findings = []; } S.summary = doctorSummary(S.findings); }
function scheduleDoctor() { clearTimeout(S.docT); S.docT = setTimeout(() => { runDoctorNow(); if (S.open) { paintDoctorBadge(); paintCardDots(); if (S.sheet === 'doctor') openSheet('doctor'); } }, 250); }
const doctorCtx = () => ({ game: S.game, ui: { h, icon }, registry: edOf()?.registry, usage: storageUsage, toast,
  commit: (label) => commit(label, { noRender: true }), openLevel: (id) => editLevel(id), highlight: (ids) => { S.highlight = new Set(ids); closeSheet(); render(); setTimeout(() => { S.highlight.clear(); render(); }, 4000); },
  exportCode: () => openSheet('share'), levelChanged: (id) => reloadEditorLevel(id), addLevel: (wid) => addLevelTo(wid || S.game.worlds[0]?.id, LEVEL_STARTERS[0].build({ name: uniqueName('New Level') })),
  openRules: () => { try { edOf()?.ui?.openPanel?.('rules'); } catch (e) {} } });

// ------------------------------------------------------------------ thumbnails (top-down plan of the level, coloured by category)
const thumbCache = new WeakMap();
const CAT_COL = { land: '#7bc96f', items: '#ffd23f', enemies: '#ff5a6a', characters: '#ff9ad5', logic: '#9b6bff', contraptions: '#4fb4ff', obstacles: '#ff8a3d', vehicles: '#2ec4b6', water: '#4fd1ff', powerups: '#ffb0e0', gear: '#c9a46a', spells: '#b98aff', sports: '#ffa94d', mounts: '#8ad1a0' };
const SKY_FILL = { day: ['#bfe6ff', '#e9f7ff'], sunset: ['#ffb38a', '#ffe0b0'], night: ['#2b3570', '#4a4a8a'], space: ['#1a1440', '#2d2460'], nebula: ['#5a2a80', '#2a1a50'], neon: ['#3a1066', '#7a2aa0'], storm: ['#56606e', '#7a8494'], undersea: ['#0a5a8a', '#0a3a6a'] };
export function levelThumb(id, w = 240, hgt = 135) {
  const e = S.game?.levels?.[id]; if (!e || !hasDom()) return '';
  const hit = thumbCache.get(e); if (hit) return hit;
  let lvl = null; try { lvl = unminifyLevel(e.min); } catch (err) { return ''; }
  const c = document.createElement('canvas'); c.width = w; c.height = hgt; const x = c.getContext('2d'); if (!x) return '';
  const sky = SKY_FILL[lvl.settings?.sky] || SKY_FILL.day; const gr = x.createLinearGradient(0, 0, 0, hgt); gr.addColorStop(0, sky[0]); gr.addColorStop(1, sky[1]); x.fillStyle = gr; x.fillRect(0, 0, w, hgt);
  const reg = edOf()?.registry; const parts = lvl.parts || [];
  if (parts.length) {
    let a = Infinity, b = Infinity, cx = -Infinity, cz = -Infinity;
    const box = (p) => { const d = reg?.getDef?.(p.type); const s = d?.size || [1, 1, 1]; const sc = p.scale || [1, 1, 1]; return [Math.max(0.6, s[0] * sc[0]), Math.max(0.6, s[2] * sc[2]), s[1] * sc[1], d?.category || 'land']; };
    const info = parts.map((p) => [p, box(p)]);
    for (const [p, [bw, bd]] of info) { a = Math.min(a, p.pos[0] - bw / 2); cx = Math.max(cx, p.pos[0] + bw / 2); b = Math.min(b, p.pos[2] - bd / 2); cz = Math.max(cz, p.pos[2] + bd / 2); }
    const spanX = Math.max(8, cx - a), spanZ = Math.max(8, cz - b);
    // long levels lie along the card (a course running north becomes left-to-right)
    const turn = spanZ > spanX * 1.25; const fx = turn ? spanZ : spanX, fz = turn ? spanX : spanZ;
    const k = Math.min((w - 16) / fx, (hgt - 16) / fz);
    if (turn) { x.translate(w / 2, hgt / 2); x.rotate(-Math.PI / 2); x.translate(-hgt / 2, -w / 2); }
    const W2 = turn ? hgt : w, H2 = turn ? w : hgt;
    const ox = W2 / 2 - ((a + cx) / 2) * k, oz = H2 / 2 - ((b + cz) / 2) * k;
    // tall things last; land first so items sit on top
    info.sort((m, n) => (m[1][3] === 'land' ? 0 : 1) - (n[1][3] === 'land' ? 0 : 1) || m[0].pos[1] - n[0].pos[1]);
    const ys = parts.map((p) => p.pos[1]); const y0 = Math.min(...ys), y1 = Math.max(...ys, y0 + 1);
    for (const [p, [bw, bd, , cat]] of info) {
      const col = CAT_COL[cat] || '#b8c0d8'; const lift = (p.pos[1] - y0) / (y1 - y0);
      x.save(); x.translate(ox + p.pos[0] * k, oz + p.pos[2] * k); x.rotate(((p.yaw || 0) * Math.PI) / 180 + ((p.rot | 0) * Math.PI) / 2);
      const pw = bw * k, pd = bd * k;
      if (cat === 'land') { x.fillStyle = '#0002'; x.fillRect(-pw / 2 + 1.5, -pd / 2 + 2.5, pw, pd); x.fillStyle = col; x.globalAlpha = 0.75 + lift * 0.25; x.fillRect(-pw / 2, -pd / 2, pw, pd); x.globalAlpha = 1; x.fillStyle = '#ffffff40'; x.fillRect(-pw / 2, -pd / 2, pw, Math.min(2, pd)); }
      else { const r = Math.max(2, Math.min(5, Math.max(pw, pd) / 2)); x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fillStyle = col; x.fill(); x.lineWidth = 1; x.strokeStyle = '#0005'; x.stroke(); }
      if (p.type === 'start' || p.type === 'goal_star' || p.type === 'bonus_star' || p.type === 'progress_door') { x.font = '900 12px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.strokeStyle = '#0008'; x.lineWidth = 3; x.rotate(-(((p.yaw || 0) * Math.PI) / 180 + ((p.rot | 0) * Math.PI) / 2) + (turn ? Math.PI / 2 : 0)); const g = p.type === 'start' ? '▶' : p.type === 'progress_door' ? '⌂' : '★'; x.strokeText(g, 0, 0); x.fillText(g, 0, 0); }
      x.restore();
    }
  } else { x.fillStyle = '#0003'; x.font = '900 14px system-ui'; x.textAlign = 'center'; x.fillText('Empty level', w / 2, hgt / 2); }
  let url = ''; try { url = c.toDataURL('image/png'); } catch (err) { url = ''; }
  thumbCache.set(e, url); return url;
}

// ------------------------------------------------------------------ toast + popovers
function toast(msg, kind = '', ms = 1800) {
  if (!hasDom()) return;
  if (!S.open) { try { edOf()?.ui?.toast?.(msg, kind, ms); return; } catch (e) {} }
  if (!S.toastEl || !S.toastEl.isConnected) { S.toastEl = h('div', { class: 'gb-toasts' }); (S.root || document.body).append(S.toastEl); }
  const t = h('div', { class: 'gb-toast ' + kind }, msg); S.toastEl.append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
}
function closePop() { S.pop?.remove(); S.pop = null; }
function popAt(anchor, kids, o = {}) {
  closePop(); if (!S.root) return null;
  const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
  const el = h('div', { class: 'gb-pop ' + (o.cls || ''), onpointerdown: (e) => e.stopPropagation() }, kids);
  S.root.append(el);
  const pw = el.offsetWidth || 240, ph = el.offsetHeight || 200;
  let left = o.right ? r.right - pw : r.left; let top = r.bottom + 6;
  if (top + ph > innerHeight - 8) top = Math.max(8, r.top - ph - 6);
  left = Math.max(8, Math.min(innerWidth - pw - 8, left));
  el.style.left = left + 'px'; el.style.top = top + 'px';
  S.pop = el; return el;
}
const mi = (ic, label, fn, o = {}) => h('button', { class: 'gb-mi' + (o.danger ? ' danger' : '') + (o.on ? ' on' : ''), disabled: o.disabled || null, 'data-tip': o.tip || null, onclick: (e) => { if (o.arm && !e.currentTarget.dataset.armed) { e.currentTarget.dataset.armed = '1'; e.currentTarget.lastChild.textContent = o.arm; return; } if (!o.keep) closePop(); fn(e); } },
  h('span', { class: 'gb-mi-ico', html: icon(ic, 15) }), h('span', {}, label), o.sub ? h('small', {}, o.sub) : null);
const msep = (label) => h('div', { class: 'gb-msep' }, label || '');

// ------------------------------------------------------------------ open / close
export function openGameBoard(edArg, o = {}) {
  const ed = edOf(edArg); if (!ed || !hasDom()) return false;
  installGameEditor(ed); ensureStyles(); ensureCss();
  if (S.editing && !S.detached) flushEditor();
  if (!S.root) S.root = h('div', { class: 'gb-root', onpointerdown: () => closePop() });
  if (!S.root.isConnected) ed.ui.root.append(S.root);
  try { ed.cancelGesture?.(); ed.keys?.clear?.(); ed.cam?.keys?.clear?.(); } catch (e) {}
  S.open = true; S.view = o.view || (S.game ? S.view : 'library'); if (!S.game) S.view = 'library';
  S.root.classList.remove('gb-hidden'); S.root.classList.add('gb-in');
  runDoctorNow(); render();
  if (o.sheet && S.game) openSheet(o.sheet);
  writeState(); S.chip?.classList.add('gb-hidden');
  return true;
}
export function closeGameBoard(o = {}) {
  if (!S.open) return;
  closePop(); closeSheet(true); S.open = false; S.root?.classList.add('gb-hidden');
  if (!o.keepState) writeState();
  S.chip?.classList.remove('gb-hidden'); syncChip();
}
function onBoardKey(e) {
  const t = e.target; const typing = t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable);
  if (!S.root?.isConnected || S.root.classList.contains('gb-hidden')) return;
  // the game front end (Preview) or another overlay owns the keys
  if (appOf()?.mode === 'play' || edOf()?.ui?.modal?.open) return;
  if (typing) { if (e.code === 'Escape') { e.stopPropagation(); t.blur(); } return; }
  e.stopPropagation();
  const ctrl = e.ctrlKey || e.metaKey;
  if (e.code === 'Escape') { e.preventDefault(); if (S.pop) closePop(); else if (S.drag) cancelDrag(); else if (S.sheet) closeSheet(); else if (S.view === 'library' && S.game) { S.view = 'board'; render(); } else closeGameBoard(); return; }
  if (ctrl && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if (ctrl && e.code === 'KeyY') { e.preventDefault(); redo(); return; }
  if (ctrl && e.code === 'KeyS') { e.preventDefault(); flushEditor(); persist(); toast('Game saved', 'good', 1000); return; }
}

// ------------------------------------------------------------------ render
function render() {
  if (!S.open || !S.root) return;
  closePop();
  const sheet = S.sheetEl; // keep an open sheet across re-renders
  const top = renderTop();
  const main = S.view === 'library' || !S.game ? renderLibrary() : renderBoard();
  S.root.replaceChildren(top, main);
  if (sheet && S.sheet) S.root.append(sheet);
  if (S.toastEl) S.root.append(S.toastEl);
  if (S.view === 'board' && S.game) requestAnimationFrame(() => { drawArrows(); if (S.focusCard) { const c = S.root.querySelector(`[data-level="${S.focusCard}"]`); c?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); c?.classList.add('gb-new'); S.focusCard = null; } });
}
function renderTop() {
  const g = S.game; const lib = S.view === 'library' || !g;
  const kids = [h('button', { class: 'gb-btn gb-back', 'data-tip': 'Back to the level editor', 'data-key': 'Esc', onclick: () => closeGameBoard(), html: icon('exit', 16) + 'Editor' })];
  kids.push(h('div', { class: 'gb-brand', html: icon('flag', 18) + (lib ? '<b>Library</b>' : '<b>Game Board</b>') }));
  if (g && !lib) {
    const ti = h('input', { class: 'gb-title', type: 'text', value: g.title, maxlength: 60, 'aria-label': 'Game title', 'data-tip': 'Game title' });
    ti.addEventListener('change', () => { const old = g.title; g.title = ti.value.trim() || 'My Game'; if (g.titleScreen.logo === old) g.titleScreen.logo = g.title; commit('Rename game'); syncChip(); });
    ti.addEventListener('keydown', (e) => { if (e.key === 'Enter') ti.blur(); });
    const t = gameTotals(g);
    kids.push(ti, h('span', { class: 'gb-stat', 'data-tip': 'Totals, counted from every level' }, `${t.levels} level${t.levels === 1 ? '' : 's'} · ★ ${t.starsMax}` + (t.pidsMax - t.starsMax > 0 ? ` · ◆ ${Math.max(0, t.pidsMax - t.starsMax)}` : '')));
  }
  kids.push(h('div', { class: 'gb-spacer' }));
  if (g && !lib) {
    kids.push(h('button', { class: 'gb-icon', 'data-tip': 'Undo', 'data-key': 'Ctrl Z', disabled: !S.undo.length || null, onclick: undo, html: icon('undo', 17) }),
      h('button', { class: 'gb-icon', 'data-tip': 'Redo', 'data-key': 'Ctrl Y', disabled: !S.redo.length || null, onclick: redo, html: icon('redo', 17) }));
    kids.push(h('button', { class: 'gb-btn', 'data-tip': 'All your games', onclick: () => { flushEditor(); S.view = 'library'; closeSheet(true); render(); }, html: icon('folder', 16) + 'Library' }));
    kids.push(h('button', { class: 'gb-btn', 'data-tip': 'Game settings', 'data-sub': 'Title, author, kits, collectibles', onclick: () => openSheet('settings'), html: icon('gear', 16) + 'Settings' }));
    S.docBtn = h('button', { class: 'gb-btn gb-docbtn', 'data-tip': 'Game Doctor', 'data-sub': 'Checks that every level can be reached, started and won', onclick: () => openSheet('doctor') });
    paintDoctorBadge(); kids.push(S.docBtn);
    kids.push(h('button', { class: 'gb-btn', 'data-tip': 'Share', 'data-sub': 'Copy a game code anyone can import', onclick: () => openSheet('share'), html: icon('share', 16) + 'Share' }));
    kids.push(h('button', { class: 'gb-btn primary gb-play', 'data-tip': 'Play the game', 'data-sub': 'From the title screen, exactly as players will see it', onclick: (e) => popAt(e.currentTarget, [
      mi('play', 'Play from the title screen', () => playGame(), { sub: 'Uses the real save files' }),
      msep('Play from a level'),
      ...allLevelIds(g).slice(0, 14).map((id) => mi(isHub(g, id) ? 'map' : 'flag', `${levelCode(id)} ${nameOf(id)}`, () => playFrom(id, 'fresh'))),
    ], { right: true }), html: icon('play', 16) + 'Play' }));
  } else if (g) kids.push(h('button', { class: 'gb-btn primary', onclick: () => { S.view = 'board'; render(); }, html: icon('grid', 16) + 'Back to ' + g.title }));
  return h('div', { class: 'gb-top' }, kids);
}
function paintDoctorBadge() {
  const b = S.docBtn; if (!b) return; const s = S.summary;
  b.className = 'gb-btn gb-docbtn ' + (s.worst || 'ok');
  b.innerHTML = icon(s.worst ? 'warn' : 'check', 16) + 'Doctor' + (s.total ? `<i class="gb-badge">${s.total}</i>` : '');
}
function paintCardDots() {
  if (!S.root) return;
  S.root.querySelectorAll('[data-level]').forEach((c) => { const v = S.summary.byLevel[c.dataset.level]; c.querySelector('.gb-dot')?.remove(); if (v) c.querySelector('.gb-card-thumb')?.append(dotEl(c.dataset.level, v)); });
}
function dotEl(id, sev) {
  const msgs = S.findings.filter((f) => f.level === id && f.severity !== 'info').map((f) => f.msg);
  return h('button', { class: 'gb-dot ' + sev, 'data-tip': msgs[0] || 'Doctor', 'data-sub': msgs.length > 1 ? `+${msgs.length - 1} more · click to open the Doctor` : 'Click to open the Doctor', onclick: (e) => { e.stopPropagation(); openSheet('doctor'); }, html: icon('warn', 12) });
}

// ---------------------------------------------------------------- the board
function renderBoard() {
  const g = S.game;
  const flow = h('div', { class: 'gb-flow' });
  // front end column
  const ts = g.titleScreen;
  const titleCard = h('div', { class: 'gb-fe gb-fe-title', 'data-tip': 'Title screen', 'data-sub': 'Click to design it: logo, backdrop, music', onclick: () => openSheet('title') },
    h('div', { class: 'gb-fe-prev', style: { background: `url(${levelThumb(ts.bg || g.worlds[0]?.hub || levelIds(g)[0])}) center/cover, #2a1846` } },
      h('div', { class: 'tbg gb-mini-logo', html: logoHTML({ ...ts }, ts.logo || g.title) })), h('b', {}, 'Title screen'), h('small', {}, ts.pressStart !== false ? `“${ts.prompt || 'Press Enter'}”` : 'Straight to the menu'));
  const filesCard = h('div', { class: 'gb-fe', 'data-tip': 'Save files', 'data-sub': 'Slots, lives, when the game saves', onclick: () => openSheet('saves') },
    h('div', { class: 'gb-fe-slots' }, (g.saveSlots ? Array.from({ length: g.saveSlots }, (_, i) => h('i', {}, String(i + 1))) : [h('em', {}, 'Arcade')])),
    h('b', {}, g.saveSlots ? `File select · ${g.saveSlots} slot${g.saveSlots === 1 ? '' : 's'}` : 'No saving'), h('small', {}, g.options.dying?.lives ? `${g.options.dying.lives} ${g.options.dying.lives === 1 ? 'life' : 'lives'}` : g.options.dying?.coins ? `${g.options.dying.coins} coins a death` : 'Retry freely'));
  flow.append(h('div', { class: 'gb-col gb-col-fe' }, titleCard, h('div', { class: 'gb-fe-arrow', html: icon('down', 16) }), filesCard));
  g.worlds.forEach((w, wi) => flow.append(renderWorld(w, wi)));
  flow.append(h('div', { class: 'gb-col gb-col-add' }, h('button', { class: 'gb-addworld', onclick: addWorld, 'data-tip': 'Add a world', 'data-sub': 'Starts with one course; opens with 60 % of the previous world’s stars', html: icon('plus', 22) + '<span>World</span>' })));
  const fin = g.credits.after || levelIds(g)[levelIds(g).length - 1];
  flow.append(h('div', { class: 'gb-col gb-col-fe' }, h('div', { class: 'gb-fe gb-fe-credits', 'data-tip': 'Credits', 'data-sub': 'Names, story pages, the finale', onclick: () => openSheet('credits') },
    h('div', { class: 'gb-fe-roll' }, ...(g.credits.sections.length ? g.credits.sections.slice(0, 3).map((s) => h('span', {}, h('b', {}, s.title || 'Thanks'), ' ', s.names.slice(0, 2).join(', '))) : [h('span', {}, 'Made with Toybox')])),
    h('b', {}, 'Credits'), h('small', {}, fin ? `After ${nameOf(fin)}` : 'After the last level'))));
  const canvas = h('div', { class: 'gb-canvas' }, flow, h('div', { class: 'gb-pills' }));
  canvas.prepend(svgEl('svg', { class: 'gb-arrows' }));
  canvas.prepend(h('div', { class: 'gb-help' }, h('span', { html: icon('link', 14) }), 'Drag a card’s blue handle onto another card or a world header to make an unlock · drag cards to reorder or into a Hub slot · double-click a card to build it'));
  const main = h('div', { class: 'gb-main' }, canvas);
  return main;
}
function renderWorld(w, wi) {
  const g = S.game; const col = hex(w.color);
  const head = h('div', { class: 'gb-whead', 'data-drop-world': w.id, style: { '--wc': col } },
    h('span', { class: 'gb-wnum' }, String(wi + 1)),
    h('div', { class: 'gb-wname' }, h('b', { 'data-tip': 'Double-click to rename', ondblclick: (e) => renameInline(e.currentTarget, w.name, (v) => { w.name = v; commit('Rename world'); }) }, w.name),
      h('div', { class: 'gb-wsub' }, h('button', { class: 'gb-wsel', 'data-tip': 'How players pick levels here', 'data-sub': SELECT_INFO[w.select]?.[1], onclick: (e) => { e.stopPropagation(); selectMenu(e.currentTarget, w); } }, SELECT_INFO[w.select]?.[0] || w.select, h('span', { html: icon('caret', 11) })), lockChip(w.id))),
    h('button', { class: 'gb-icon gb-wmenu', 'data-tip': 'World options', 'data-sub': 'Colour, order, hub, gate, delete', onclick: (e) => { e.stopPropagation(); worldMenu(e.currentTarget, w, wi); } }, '⋯'),
    h('span', { class: 'gb-handle gb-whandle', 'data-from': w.id, 'data-tip': 'Drag onto a world header or a level', 'data-sub': 'It opens once enough stars come from this world', onpointerdown: (e) => startArrowDrag(e, w.id), html: icon('link', 13) }));
  // hub slot
  let hub;
  if (w.hub && g.levels[w.hub]) hub = h('div', { class: 'gb-hubslot has' }, renderCard(w.hub, w, true));
  else hub = h('div', { class: 'gb-hubslot', 'data-drop-hub': w.id },
    h('div', { class: 'gb-hubempty' }, h('span', { html: icon('map', 18) }), h('div', {}, h('b', {}, 'Hub'), h('small', {}, w.select === 'hub' ? 'Drop a level here, or…' : 'Optional: a place to walk between levels')),
      w.levels.length ? h('button', { class: 'gb-btn small', 'data-tip': 'Build one for me', 'data-sub': 'A plaza in this world’s colour with a door to each level', onclick: () => generateHub(w.id), html: icon('sparkle', 13) + 'Build one for me' }) : null));
  const list = h('div', { class: 'gb-levels', 'data-world': w.id });
  w.levels.forEach((id, i) => {
    if (i > 0 && w.chain && !needsOf(g, id).cleared && !(g.unlocks || []).some((u) => u.target === id)) list.append(h('div', { class: 'gb-chain', 'data-tip': 'In order', 'data-sub': `Opens after ${nameOf(w.levels[i - 1])} is cleared. Turn off in the world options.`, html: icon('down', 12) + '<span>in order</span>' }));
    list.append(renderCard(id, w, false));
  });
  if (!w.levels.length) list.append(h('div', { class: 'gb-emptycol' }, 'No levels yet'));
  const add = h('button', { class: 'gb-addlevel', onclick: (e) => addLevelMenu(e.currentTarget, w), html: icon('plus', 16) + 'Level' });
  return h('div', { class: 'gb-col gb-world', 'data-world-col': w.id, style: { '--wc': col } }, head, hub, list, add);
}
function lockChip(id) {
  const n = needsOf(S.game, id); if (!Object.keys(n).length) return null;
  return h('button', { class: 'gb-lock', 'data-tip': describeNeeds(S.game, n) || 'Locked', 'data-sub': 'Click to change what it needs', onclick: (e) => { e.stopPropagation(); unlockEditor(e.currentTarget, id, null); }, html: icon('lock', 11) + `<span>${unlockShort(S.game, n)}</span>` });
}
function renderCard(id, w, asHub) {
  const g = S.game; const st = levelStats(g, id) || { name: id, starsMax: 1, pids: [], stars: [], entrances: [] };
  const treasures = Math.max(0, st.pids.length - st.stars.length);
  const isStart = g.start && String(g.start).replace(/^game:/, '').split('#')[0] === id;
  const card = h('div', { class: 'gb-card' + (asHub ? ' hub' : '') + (S.editing === id && !S.detached ? ' editing' : '') + (S.highlight.has(id) ? ' hl' : ''), 'data-level': id, 'data-drop-level': id, tabindex: 0,
    ondblclick: () => editLevel(id), onpointerdown: (e) => startCardDrag(e, id), onkeydown: (e) => { if (e.key === 'Enter') editLevel(id); } },
  h('div', { class: 'gb-card-thumb', style: { backgroundImage: `url(${levelThumb(id)})` } },
    h('span', { class: 'gb-code' }, asHub ? 'HUB' : levelCode(id)),
    isStart ? h('span', { class: 'gb-startflag', 'data-tip': 'New games start here' }, '▶ Start') : null,
    S.editing === id && !S.detached ? h('span', { class: 'gb-editflag' }, 'In the editor') : null,
    S.summary.byLevel[id] ? dotEl(id, S.summary.byLevel[id]) : null),
  h('div', { class: 'gb-card-body' },
    h('b', { class: 'gb-card-name', title: st.name }, st.name),
    h('div', { class: 'gb-card-stats' },
      h('span', { 'data-tip': asHub ? 'Bonus stars in the hub' : `Stars: 1 for clearing + ${st.stars.length} bonus` }, '★ ' + (asHub ? st.stars.length : st.starsMax)),
      treasures ? h('span', { 'data-tip': 'Saved-forever collectibles' }, '◆ ' + treasures) : null,
      st.entrances.length ? h('span', { 'data-tip': 'Entrances: ' + st.entrances.map((e) => e.name).join(', ') }, '⇥ ' + st.entrances.length) : null,
      asHub ? null : lockChip(id)),
    h('div', { class: 'gb-card-acts' },
      h('button', { class: 'gb-mini', 'data-tip': 'Build this level', 'data-key': 'Enter', onclick: (e) => { e.stopPropagation(); editLevel(id); }, html: icon('pencil', 13) + 'Edit' }),
      h('button', { class: 'gb-mini', 'data-tip': 'Play from here', onclick: (e) => { e.stopPropagation(); playMenu(e.currentTarget, id); }, html: icon('play', 13) }),
      h('button', { class: 'gb-mini gb-more', 'data-tip': 'More', 'data-sub': 'Hub, rename, duplicate, move, delete', onclick: (e) => { e.stopPropagation(); cardMenu(e.currentTarget, id, w, asHub); } }, '⋯'))),
  asHub ? null : h('span', { class: 'gb-handle', 'data-from': id, 'data-tip': 'Drag to unlock something', 'data-sub': 'Drop on a level: it opens once this one is cleared', onpointerdown: (e) => startArrowDrag(e, id), html: icon('link', 13) }));
  return card;
}

// ---------------------------------------------------------------- menus
function playMenu(anchor, id) {
  const ts = readTestSave(S.game.id);
  popAt(anchor, [msep('Play from ' + nameOf(id)),
    mi('play', 'Fresh save', () => playFrom(id, 'fresh'), { sub: 'As a brand-new player would' }),
    mi('unlock', 'Everything unlocked', () => playFrom(id, 'all'), { sub: 'Every door and level open' }),
    mi('save', 'My test save', () => playFrom(id, 'test'), { sub: ts ? `Keeps progress between tests · ★ ${Object.values(ts.stars || {}).reduce((a, n) => a + (+n || 0), 0)}` : 'Keeps progress between tests' }),
    ts ? mi('trash', 'Reset my test save', () => { deleteTestSave(S.game.id); toast('Test save reset', '', 1200); }, { arm: 'Click again to reset' }) : null].filter(Boolean));
}
function cardMenu(anchor, id, w, asHub) {
  const g = S.game;
  popAt(anchor, [
    mi('pencil', 'Edit level', () => editLevel(id), { sub: 'Esc comes back here' }),
    mi('play', 'Play from here…', () => setTimeout(() => playMenu(anchor, id), 0)),
    msep(),
    asHub ? mi('flag', 'Make it a normal level', () => unHub(w.id)) : mi('map', 'Use as hub', () => setHub(w.id, id), { sub: `The walkable hub of ${w.name}` }),
    mi('pencil', 'Rename', () => { const b = S.root.querySelector(`[data-level="${id}"] .gb-card-name`); if (b) renameInline(b, g.levels[id].name, (v) => { g.levels[id].name = v; editStoredLevel(g, id, (l) => { l.name = v; }); g.levels[id].name = v; reloadEditorLevel(id); commit('Rename level'); syncChip(); }); }),
    mi('duplicate', 'Duplicate', () => { const l = getLevel(g, id); if (!l) return; l.name = uniqueName(l.name + ' copy'); for (const p of l.parts) if (p.props?.$pid) p.props.$pid = p.props.$pid + '-c'; addLevelTo(w.id, l, 'Duplicate level'); }),
    g.worlds.length > 1 && !asHub ? msep('Move to') : null,
    ...(g.worlds.length > 1 && !asHub ? g.worlds.filter((x) => x !== w).map((x) => mi('globe', x.name, () => moveLevel(id, x.id, x.levels.length))) : []),
    msep(),
    mi('flag', 'New games start here', () => { g.start = g.start === id ? null : id; commit(g.start ? `Game starts at ${nameOf(id)}` : 'Game starts in the first world'); }, { on: g.start === id }),
    mi('camera', 'Use as title backdrop', () => { g.titleScreen.bg = id; commit('Title backdrop'); }, { on: g.titleScreen.bg === id }),
    asHub ? null : mi('info', 'Mission card…', () => setTimeout(() => missionEditor(anchor, id), 0), { sub: 'A one-line mission and medal times on its door' }),
    msep(),
    mi('trash', 'Delete level', () => removeLevel(id), { danger: true, arm: 'Click again to delete', keep: false }),
  ].filter(Boolean));
}
// W5a I5: the level's mission line (door card, map, LevelClear) and medal times in seconds (LevelClear; the challenge kit reads them)
function missionEditor(anchor, id) {
  const e = S.game.levels[id]; if (!e) return;
  const bl = h('textarea', { class: 'gb-input', rows: 2, maxlength: 240, placeholder: 'Ride the clockwork lift to the roof garden' }); bl.value = e.blurb || '';
  const num = (k) => { const i = h('input', { class: 'gb-input gb-narrow', type: 'number', min: 0, step: 0.5, value: e.medals?.[k] ?? '', placeholder: '-' }); i.addEventListener('keydown', (ev) => ev.stopPropagation()); return i; };
  const ins = { gold: num('gold'), silver: num('silver'), bronze: num('bronze') };
  bl.addEventListener('keydown', (ev) => ev.stopPropagation());
  const save = () => {
    const t = bl.value.trim(); if (t) e.blurb = t.slice(0, 240); else delete e.blurb;
    const m = {}; for (const k of ['gold', 'silver', 'bronze']) { const v = +ins[k].value; if (ins[k].value !== '' && v > 0) m[k] = v; }
    if (Object.keys(m).length) e.medals = m; else delete e.medals; commit('Mission card');
  };
  popAt(anchor, [h('div', { class: 'gb-pop-form', style: { padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '280px' } },
    h('b', {}, 'Mission card: ' + nameOf(id)), bl,
    h('div', { class: 'gb-row', style: { gap: '6px', alignItems: 'center' } }, h('small', {}, 'Medals (s):'), h('small', {}, 'Gold'), ins.gold, h('small', {}, 'Silver'), ins.silver, h('small', {}, 'Bronze'), ins.bronze),
    h('button', { class: 'gb-btn primary', onclick: () => { save(); closePop(); } }, 'Save'))], { keep: true });
}
// W5a I3: which collectible kind a persistent part ($pid) counts toward (game.collectibles; Stars and plain treasures by default)
try {
  registerSelectionAction({ id: 'collectKind', icon: 'star', tip: 'Counts as', sub: 'Which collectible of your game this counts toward', color: '#2ec4b6', order: 95,
    when: (ed, parts) => !!S.game?.collectibles?.length && parts.length > 0 && parts.every((p) => p.props?.$pid != null && p.props.$pid !== '' && p.type !== 'bonus_star'),
    run: (ed, parts, btn) => {
      const cur = kindOf(parts[0]) || '';
      const set = (k) => { const before = parts.map((p) => ({ id: p.id, patch: { props: { $kind: p.props.$kind } } })); const after = parts.map((p) => ({ id: p.id, patch: { props: { $kind: k || undefined } } }));
        try { if (ed.history?.push) ed.history.push({ label: 'Counts as', do: (st) => st.patchParts(after), undo: (st) => st.patchParts(before) }); else ed.store.patchParts(after); } catch (e) { console.warn('[kind]', e); } toast(k ? 'Counts as ' + (S.game.collectibles.find((c) => c.id === k)?.label || k) : 'Counts as a treasure'); };
      popAt(btn, [mi('coin', 'Treasure (no kind)', () => set(''), { on: !cur }), ...S.game.collectibles.map((c) => mi('star', `${c.icon} ${c.label}`, () => set(c.id), { on: cur === c.id }))]);
    } });
} catch (e) { /* headless */ }
function selectMenu(anchor, w) {
  popAt(anchor, [msep('Players pick levels with'), ...WORLD_SELECT.map((s) => mi({ hub: 'map', map: 'globe', list: 'layers', order: 'down' }[s], SELECT_INFO[s][0], () => {
    w.select = s; if (s === 'order') w.chain = true; commit('Level select: ' + SELECT_INFO[s][0]);
    if (s === 'hub' && !w.hub && w.levels.length) toast('Tip: Build a hub for me makes a plaza with a door per level', 'info', 2600);
  }, { sub: SELECT_INFO[s][1], on: w.select === s }))]);
}
function worldMenu(anchor, w, wi) {
  const g = S.game;
  popAt(anchor, [
    mi('pencil', 'Rename', () => { const b = S.root.querySelector(`[data-world-col="${w.id}"] .gb-wname b`); if (b) renameInline(b, w.name, (v) => { w.name = v; commit('Rename world'); }); }),
    h('div', { class: 'gb-swrow' }, WORLD_COLORS.map((c) => h('button', { class: c === w.color ? 'on' : '', style: { background: hex(c) }, 'aria-label': 'Colour', onclick: () => { w.color = c; closePop(); commit('World colour'); } }))),
    mi('down', 'Levels open in order', () => { w.chain = !w.chain; commit(w.chain ? 'Levels open in order' : 'Levels open freely'); }, { on: w.chain, sub: w.chain ? 'On: each level opens after the one before' : 'Off: every level is open (unless an arrow says otherwise)' }),
    w.hub ? mi('sparkle', 'Add missing doors to the hub', () => { const hub = getLevel(g, w.hub); const have = new Set(hub.parts.filter((p) => p.type === 'progress_door').map((p) => String(p.props?.target || ''))); const lack = w.levels.filter((x) => !have.has(x)); if (!lack.length) return toast('Every level already has a door', '', 1400); editStoredLevel(g, w.hub, (l) => { for (const t of lack) addHubDoor(l, t, w.color, edOf()?.registry); }); reloadEditorLevel(w.hub); commit('Add doors to the hub'); toast(`Added ${lack.length} door${lack.length === 1 ? '' : 's'}`, 'good'); })
      : mi('sparkle', 'Build a hub for me', () => generateHub(w.id), { disabled: !w.levels.length }),
    wi > 0 ? mi('lock', 'Gate this world', () => { const r = addUnlock(g, g.worlds[wi - 1].id, w.id); toast(r.msg, r.ok ? 'good' : 'info', 2200); if (r.ok) commit('Gate ' + w.name); }, { sub: 'Needs 60 % of the previous world’s stars' }) : null,
    Object.keys(needsOf(g, w.id)).length ? mi('unlock', 'Always open', () => { setNeedKind(g, w.id, null); commit('Open ' + w.name); }) : null,
    msep(),
    mi('trash', `Delete world (${w.levels.length + (w.hub ? 1 : 0)} levels)`, () => removeWorld(w.id), { danger: true, arm: 'Click again to delete it all', disabled: g.worlds.length <= 1 }),
  ].filter(Boolean));
}
function addLevelMenu(anchor, w) {
  const g = S.game; const seed = (Date.now() % 100000) + w.levels.length * 31;
  const slots = (() => { try { return Object.entries(readSlots()).sort((a, b) => (b[1].savedAt || 0) - (a[1].savedAt || 0)).slice(0, 8); } catch (e) { return []; } })();
  const cur = editorLevelJSON(); const curIsGame = S.editing && !S.detached;
  popAt(anchor, [
    msep('Add a level to ' + w.name),
    ...levelStarters().map((t) => mi(t.icon, t.label, () => addLevelTo(w.id, t.build({ name: uniqueName(t.id === 'pad' ? 'New Level' : t.label), seed, themeIndex: g.worlds.indexOf(w) }), 'Add ' + t.label), { sub: t.blurb })),
    mi('import', 'From a code or file…', () => openImportDialog({ mode: 'intoGame', target: { gameTitle: g.title, worldName: w.name, onLevel: (lvl) => addLevelTo(w.id, { ...lvl, name: uniqueName(lvl.name || 'Imported level') }, 'Add imported level') } }), { sub: 'Paste a level code, or open a .toybox file' }),
    !curIsGame && cur?.parts?.length ? msep('From the editor') : null,
    !curIsGame && cur?.parts?.length ? mi('pencil', `“${cur.name}” (in the editor now)`, () => { const id = addLevelTo(w.id, cur, 'Add editor level'); if (id) { S.editing = id; S.detached = false; listIsGames(); S.stash = null; writeState(); syncChip(); render(); } }, { sub: 'It becomes part of the game' }) : null,
    slots.length ? msep('From my saved levels') : null,
    ...slots.map(([name, v]) => mi('folder', name, () => { const l = v.level; if (!l) return toast('That save cannot be read', 'bad'); addLevelTo(w.id, { ...clone(l), name: uniqueName(l.name || name) }, 'Add saved level'); }, { sub: `${v.count ?? v.level?.parts?.length ?? 0} parts` })),
    levelIds(g).length ? msep('Duplicate of') : null,
    ...allLevelIds(g).slice(0, 8).map((id) => mi('duplicate', `${levelCode(id)} ${nameOf(id)}`, () => { const l = getLevel(g, id); l.name = uniqueName(l.name + ' copy'); for (const p of l.parts) if (p.props?.$pid) p.props.$pid = p.props.$pid + '-c'; addLevelTo(w.id, l, 'Duplicate level'); })),
  ].filter(Boolean), { cls: 'gb-pop-tall' });
}
function renameInline(el, value, onDone) {
  const inp = h('input', { class: 'gb-rename', type: 'text', value, maxlength: 48 });
  el.replaceWith(inp); inp.focus(); inp.select();
  let done = false;
  const fin = (ok) => { if (done) return; done = true; const v = inp.value.trim(); if (ok && v && v !== value) onDone(v); else render(); };
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') fin(true); else if (e.key === 'Escape') fin(false); });
  inp.addEventListener('blur', () => fin(true));
  inp.addEventListener('pointerdown', (e) => e.stopPropagation());
}

// ---------------------------------------------------------------- unlock popover (G8)
function unlockEditor(anchor, target, arrow) {
  const g = S.game; const n = needsOf(g, target); const kind = arrow?.kind === 'chain' ? 'cleared' : primaryKind(n) || 'cleared';
  const src = arrow?.from || [].concat(n.cleared || [])[0] || null;
  const wrap = h('div', { class: 'gb-unlock' });
  const draw = () => {
    const cur = needsOf(g, target); const k = primaryKind(cur) || 'cleared';
    const kinds = h('div', { class: 'gb-kinds' }, NEED_KINDS.map((x) => h('button', { class: x.id === k ? 'on' : '', 'data-tip': x.tip, onclick: () => {
      const def = x.id === 'stars' ? Math.max(1, Math.min(maxStarsFor(g, target), Math.ceil(maxStarsFor(g, target) * 0.5))) : x.id === 'got' ? Math.max(1, Math.min(maxGotFor(g, target), 5)) : x.id === 'flag' ? (knownFlags(g)[0] || 'met the king') : null;
      setNeedKind(g, target, x.id, def, src); commit('Unlock needs: ' + x.label, { noRender: true }); draw(); drawArrows(); repaintLocks(); } }, h('span', { html: icon(x.icon, 14) }), x.label)));
    const val = [];
    if (k === 'stars' || k === 'got') {
      const max = k === 'stars' ? maxStarsFor(g, target) : maxGotFor(g, target);
      const num = h('input', { class: 'gb-input gb-num', type: 'number', min: 1, max: Math.max(1, max), value: cur[k] });
      num.addEventListener('change', () => { const v = Math.max(1, Math.round(+num.value || 1)); setNeedKind(g, target, k, v, src); commit('Unlock count', { noRender: true }); draw(); drawArrows(); repaintLocks(); });
      num.addEventListener('keydown', (e) => e.stopPropagation());
      val.push(h('div', { class: 'gb-row' }, h('span', {}, k === 'stars' ? 'Stars ≥' : 'Treasures ≥'), num, h('small', { class: cur[k] > max ? 'bad' : '' }, `of ${max} in the game`)));
    } else if (k === 'worldStars') {
      const sel = h('select', { class: 'gb-select' }, g.worlds.filter((x) => x.id !== target).map((x) => h('option', { value: x.id, selected: cur.worldStars?.world === x.id }, x.name)));
      const max = maxWorldStars(g, cur.worldStars?.world);
      const num = h('input', { class: 'gb-input gb-num', type: 'number', min: 1, max: Math.max(1, max), value: cur.worldStars?.n || 1 });
      const apply = () => { setNeedKind(g, target, 'worldStars', { world: sel.value, n: +num.value }, src); commit('Unlock count', { noRender: true }); draw(); drawArrows(); repaintLocks(); };
      sel.addEventListener('change', apply); num.addEventListener('change', apply); num.addEventListener('keydown', (e) => e.stopPropagation());
      val.push(h('div', { class: 'gb-row' }, num, h('small', {}, `of ${max} ★ from`), sel));
    } else if (k === 'flag') {
      const dl = h('datalist', { id: 'gb-flags' }, knownFlags(g).map((f) => h('option', { value: f })));
      const t = h('input', { class: 'gb-input', type: 'text', value: [].concat(cur.flag || [])[0] || '', list: 'gb-flags', placeholder: 'e.g. met the king' });
      t.addEventListener('change', () => { setNeedKind(g, target, 'flag', t.value, src); commit('Unlock flag', { noRender: true }); drawArrows(); repaintLocks(); });
      t.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') t.blur(); });
      val.push(h('div', { class: 'gb-col1' }, t, dl, h('small', {}, 'Set it with a rule: "remember …" (any level)')));
    } else if (k === 'world') {
      const sel = h('select', { class: 'gb-select' }, g.worlds.filter((x) => x.id !== target && !x.levels.includes(target)).map((x) => h('option', { value: x.id, selected: cur.world === x.id }, x.name)));
      sel.addEventListener('change', () => { setNeedKind(g, target, 'world', sel.value, src); commit('Unlock world', { noRender: true }); drawArrows(); repaintLocks(); });
      val.push(h('div', { class: 'gb-row' }, h('span', {}, 'Every level of'), sel));
    } else if (k === 'cleared') {
      const cl = [].concat(cur.cleared || []);
      val.push(h('small', {}, cl.length ? 'Opens when ' + cl.map(nameOf).join(' and ') + (cl.length > 1 ? ' are' : ' is') + ' cleared' : 'Drag an arrow from a level card to pick which level'));
    }
    wrap.replaceChildren(h('div', { class: 'gb-unlock-head' }, h('span', { html: icon('lock', 15) }), h('b', {}, nameOf(target)), h('small', {}, describeNeeds(g, needsOf(g, target)) || 'Always open')),
      kinds, ...val,
      h('div', { class: 'gb-row gb-unlock-foot' },
        arrow && !arrow.implicit ? h('button', { class: 'gb-btn small danger', onclick: () => { removeArrow(g, arrow); closePop(); commit('Remove unlock'); }, html: icon('trash', 13) + 'Remove this arrow' }) : null,
        Object.keys(needsOf(g, target)).length ? h('button', { class: 'gb-btn small', onclick: () => { setNeedKind(g, target, null); closePop(); commit('Always open'); }, html: icon('unlock', 13) + 'Always open' }) : null,
        h('div', { class: 'gb-spacer' }), h('button', { class: 'gb-btn small primary', onclick: () => { closePop(); render(); } }, 'Done')));
  };
  draw();
  popAt(anchor, [wrap], { cls: 'gb-pop-unlock' });
}
function repaintLocks() { /* pills and lock chips are cheap to rebuild with the next render; keep the popover open meanwhile */ drawArrows(); }

// ---------------------------------------------------------------- arrows
function svgEl(tag, attrs = {}) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; }
function relRect(el, base) { const r = el.getBoundingClientRect(), b = base.getBoundingClientRect(); return { l: r.left - b.left, t: r.top - b.top, r: r.right - b.left, b: r.bottom - b.top, w: r.width, h: r.height }; }
function anchorOf(id, base) {
  const card = S.root.querySelector(`[data-level="${CSS.escape(id)}"]`); if (card) return { el: card, ...relRect(card, base), kind: 'level' };
  const head = S.root.querySelector(`[data-drop-world="${CSS.escape(id)}"]`); if (head) return { el: head, ...relRect(head, base), kind: 'world' };
  return null;
}
function drawArrows() {
  const base = S.root?.querySelector('.gb-canvas'); if (!base) return;
  const svg = base.querySelector('.gb-arrows'); const pills = base.querySelector('.gb-pills');
  svg.setAttribute('width', base.scrollWidth); svg.setAttribute('height', base.scrollHeight);
  svg.replaceChildren(); pills.replaceChildren();
  const defs = svgEl('defs');
  for (const [id, col] of [['gbA', '#4d8dff'], ['gbAh', '#ff9a2e'], ['gbAd', '#ff5a6a']]) { const m = svgEl('marker', { id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }); m.append(svgEl('path', { d: 'M0,0 L10,5 L0,10 z', fill: col })); defs.append(m); }
  svg.append(defs);
  for (const a of arrowsOf(S.game)) {
    if (a.implicit || !a.from) continue;
    const A = anchorOf(a.from, base), B = anchorOf(a.to, base); if (!A || !B) continue;
    const hl = S.highlight.has(a.to) || S.highlight.has(a.from);
    let x1 = A.r, y1 = A.t + A.h / 2, x2 = B.l, y2 = B.t + Math.min(B.h / 2, 40), d;
    const sameCol = Math.abs(A.l - B.l) < 30;
    if (A.kind === 'world' && B.kind === 'world' && B.l - A.r < 90) continue; // neighbouring world headers: the lock chip on the target says it
    if (sameCol) { x1 = A.r; x2 = B.r; y2 = B.t + B.h / 2; const bulge = 46 + Math.min(80, Math.abs(y2 - y1) * 0.18); d = `M${x1},${y1} C${x1 + bulge},${y1} ${x2 + bulge},${y2} ${x2 + 3},${y2}`; }
    else if (x2 < x1) { x2 = B.r; const mid = Math.max(x1, x2) + 50; d = `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2 + 3},${y2}`; }
    else { const dx = Math.max(40, (x2 - x1) * 0.5); d = `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2 - 3},${y2}`; }
    const col = hl ? '#ff5a6a' : a.kind === 'cleared' ? '#4d8dff' : '#ff9a2e';
    svg.append(svgEl('path', { d, class: 'gb-arrow-shadow' }));
    svg.append(svgEl('path', { d, class: 'gb-arrow' + (hl ? ' hl' : ''), stroke: col, 'marker-end': `url(#${hl ? 'gbAd' : a.kind === 'cleared' ? 'gbA' : 'gbAh'})` }));
    // label pill at the curve's middle
    const p = svg.lastChild; let mx = (x1 + x2) / 2, my = (y1 + y2) / 2; try { const L = p.getTotalLength(); const pt = p.getPointAtLength(L / 2); mx = pt.x; my = pt.y; } catch (e) {}
    const pill = h('button', { class: 'gb-pill ' + (a.kind === 'cleared' ? 'blue' : 'orange') + (hl ? ' hl' : ''), style: { left: mx + 'px', top: my + 'px' }, 'data-tip': a.tip || 'Unlock', 'data-sub': 'Click to change what it needs', onclick: (e) => { e.stopPropagation(); unlockEditor(e.currentTarget, a.to, a); } },
      h('span', { html: icon(a.kind === 'cleared' ? 'check' : a.kind === 'world' ? 'globe' : 'star', 11) }), a.kind === 'cleared' ? 'cleared' : a.label);
    pills.append(pill);
  }
}

// ---------------------------------------------------------------- drag: cards and arrows (pointer events, works with mouse and pen)
function cancelDrag() { const d = S.drag; if (!d) return; d.ghost?.remove(); d.line?.remove(); d.marker?.remove(); S.root?.querySelectorAll('.gb-over,.gb-dragsrc').forEach((x) => x.classList.remove('gb-over', 'gb-dragsrc')); S.root?.classList.remove('gb-dragging', 'gb-linking'); S.drag = null; removeEventListener('pointermove', onDragMove, true); removeEventListener('pointerup', onDragUp, true); }
function startCardDrag(e, id) {
  if (e.button !== 0 || e.target.closest('button, input, select, .gb-handle')) return;
  const card = e.currentTarget; const r = card.getBoundingClientRect();
  S.drag = { type: 'card', id, sx: e.clientX, sy: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, card, started: false, drop: null };
  addEventListener('pointermove', onDragMove, true); addEventListener('pointerup', onDragUp, true);
}
function startArrowDrag(e, from) {
  if (e.button !== 0) return; e.stopPropagation(); e.preventDefault();
  const base = S.root.querySelector('.gb-canvas'); const svg = base.querySelector('.gb-arrows');
  const src = e.currentTarget.getBoundingClientRect(); const b = base.getBoundingClientRect();
  const line = svgEl('path', { class: 'gb-arrow live', stroke: '#4d8dff', 'marker-end': 'url(#gbA)' }); svg.append(line);
  S.drag = { type: 'arrow', from, x0: src.left + src.width / 2 - b.left, y0: src.top + src.height / 2 - b.top, base, line, target: null, started: true };
  S.root.classList.add('gb-linking');
  addEventListener('pointermove', onDragMove, true); addEventListener('pointerup', onDragUp, true);
}
function onDragMove(e) {
  const d = S.drag; if (!d) return;
  if (d.type === 'arrow') {
    const b = d.base.getBoundingClientRect(); const x = e.clientX - b.left, y = e.clientY - b.top;
    const dx = Math.max(30, Math.abs(x - d.x0) * 0.45);
    d.line.setAttribute('d', `M${d.x0},${d.y0} C${d.x0 + dx},${d.y0} ${x - dx},${y} ${x},${y}`);
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const t = el?.closest?.('[data-drop-level], [data-drop-world]'); const id = t ? t.dataset.dropLevel || t.dataset.dropWorld : null;
    S.root.querySelectorAll('.gb-over').forEach((x) => x !== t && x.classList.remove('gb-over'));
    if (t && id !== d.from) { t.classList.add('gb-over'); d.target = id; } else d.target = null;
    autoScroll(e);
    return;
  }
  if (!d.started) { if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return; d.started = true; d.card.classList.add('gb-dragsrc'); S.root.classList.add('gb-dragging');
    d.ghost = d.card.cloneNode(true); d.ghost.classList.add('gb-ghost'); d.ghost.style.width = d.card.offsetWidth + 'px'; S.root.append(d.ghost);
    d.marker = h('div', { class: 'gb-insert' }); }
  d.ghost.style.left = e.clientX - d.ox + 'px'; d.ghost.style.top = e.clientY - d.oy + 'px';
  // drop target: a hub slot, or an insertion point in a world's level list
  const el = document.elementFromPoint(e.clientX, e.clientY);
  S.root.querySelectorAll('.gb-over').forEach((x) => x.classList.remove('gb-over'));
  d.drop = null; d.marker.remove();
  const hubSlot = el?.closest?.('[data-drop-hub]');
  if (hubSlot) { hubSlot.classList.add('gb-over'); d.drop = { hub: hubSlot.dataset.dropHub }; }
  else {
    const col = el?.closest?.('[data-world-col]');
    if (col) {
      const list = col.querySelector('.gb-levels'); const cards = [...list.querySelectorAll(':scope > .gb-card')];
      let idx = cards.length; for (let i = 0; i < cards.length; i++) { const r = cards[i].getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) { idx = i; break; } }
      const wid = col.dataset.worldCol; const w = findWorld(S.game, wid);
      // index among the world's levels (the dragged card itself may be in this list)
      const ids = cards.map((c) => c.dataset.level); const before = ids.slice(0, idx).filter((x) => x !== d.id).length;
      d.drop = { world: wid, index: before };
      if (cards[idx]) list.insertBefore(d.marker, cards[idx]); else list.append(d.marker);
      void w;
    }
  }
  autoScroll(e);
}
function autoScroll(e) { const m = S.root.querySelector('.gb-main'); if (!m) return; const r = m.getBoundingClientRect(); const edge = 60; if (e.clientX > r.right - edge) m.scrollLeft += 14; else if (e.clientX < r.left + edge) m.scrollLeft -= 14; if (e.clientY > r.bottom - edge) m.scrollTop += 12; else if (e.clientY < r.top + edge + 10) m.scrollTop -= 12; }
function onDragUp() {
  const d = S.drag; if (!d) return;
  if (d.type === 'arrow') {
    const target = d.target; const from = d.from; cancelDrag();
    if (target) { const r = addUnlock(S.game, from, target); toast(r.msg, r.ok ? 'good' : 'info', r.ok ? 2200 : 2800); if (r.ok) commit('Unlock ' + nameOf(target)); else drawArrows(); }
    else drawArrows();
    return;
  }
  const drop = d.drop; const id = d.id; const started = d.started; cancelDrag();
  if (!started || !drop) return;
  if (drop.hub) { setHub(drop.hub, id); return; }
  const w = worldOf(S.game, id);
  if (w && w.id === drop.world && w.levels.indexOf(id) === drop.index && w.hub !== id) return; // dropped where it was
  moveLevel(id, drop.world, drop.index);
}

// ---------------------------------------------------------------- side sheet (doctor, title designer, share)
function closeSheet(silent) { S.designer?.dispose?.(); S.designer = null; S.sheetEl?.remove(); S.sheetEl = null; S.sheet = null; if (!silent && S.open) render(); }
function openSheet(kind) {
  if (!S.game || !S.root) return;
  S.designer?.dispose?.(); S.designer = null; S.sheetEl?.remove();
  S.sheet = kind;
  const wide = ['title', 'saves', 'credits', 'settings'].includes(kind);
  const titles = { doctor: ['Game Doctor', 'warn'], title: ['Title screen', 'star'], saves: ['Save files & options', 'save'], credits: ['Credits & story', 'music'], settings: ['Game settings', 'gear'], share: ['Share this game', 'share'] };
  const [tt, ic] = titles[kind] || ['', 'info'];
  const body = h('div', { class: 'gb-sheet-body' });
  const el = h('div', { class: 'gb-sheet' + (wide ? ' wide' : ''), onpointerdown: (e) => e.stopPropagation() },
    h('div', { class: 'gb-sheet-head' }, h('span', { html: icon(ic, 18) }), h('b', {}, tt), h('div', { class: 'gb-spacer' }), h('button', { class: 'gb-icon', 'data-tip': 'Close', 'data-key': 'Esc', onclick: () => closeSheet(), html: icon('close', 16) })), body);
  S.sheetEl = el; S.root.append(el);
  if (kind === 'doctor') { runDoctorNow(); paintDoctorBadge(); paintCardDots(); renderDoctor(body, doctorCtx(), { findings: S.findings, onChange: () => { runDoctorNow(); paintDoctorBadge(); render(); } }); }
  else if (wide) {
    S.designer = openTitleDesigner(body, { game: S.game, ui: { h, icon }, toast, thumb: (id) => levelThumb(id, 480, 270), commit: (label) => commit(label, { noRender: true }),
      levelOptions: () => allLevelIds(S.game).map((id) => ({ value: id, label: `${levelCode(id)} ${nameOf(id)}` })), preview: () => playGame(),
      onTitle: () => { syncChip(); const t = S.root.querySelector('.gb-title'); if (t) t.value = S.game.title; } }, { tab: kind });
  } else if (kind === 'share') renderShare(body);
}
// fx_share: the Share sheet hands over to the share dialog (code, parts, link, .toybox file, single levels); the Doctor's verdict rides along
function renderShare() {
  const g = S.game; flushEditor(); persist(); runDoctorNow();
  const sum = S.summary;
  const notes = sum.errors ? h('div', { class: 'tbs-note bad' }, h('span', { html: icon('warn', 16) }), h('div', {}, h('b', {}, `The Doctor found ${sum.errors} problem${sum.errors === 1 ? '' : 's'} that would break the game. `), h('button', { class: 'tbs-link', onclick: () => { window.__tbShare?.current?.()?.close?.(); openSheet('doctor'); } }, 'Open the Doctor')))
    : h('div', { class: 'tbs-note good' }, h('span', { html: icon('check', 16) }), h('div', {}, h('b', {}, 'Ready to share. '), 'The Doctor found nothing that would break it.'));
  closeSheet(true); if (S.open) render();
  openGameExport(clone(g), { notes });
}
function copyText(text, msg) {
  const ok = () => toast(msg, 'good', 2000);
  try { if (navigator.clipboard?.writeText) { navigator.clipboard.writeText(text).then(ok, () => fallback()); return; } } catch (e) {}
  fallback();
  function fallback() { const t = h('textarea', { style: { position: 'fixed', left: '-9999px' } }); t.value = text; document.body.append(t); t.select(); let done = false; try { done = document.execCommand('copy'); } catch (e) {} t.remove(); if (done) ok(); else toast('Select the code and press Ctrl+C to copy it', 'info', 2600); }
}

// ---------------------------------------------------------------- library (games, starters, import)
function renderLibrary() {
  const games = listGames();
  const cur = S.game?.id;
  const cards = games.map((gm) => {
    const full = gm.id === cur ? S.game : null; const g = full || loadGame(gm.id);
    const ts = g?.titleScreen || {}; const bg = g ? (S.game && g.id === S.game.id ? levelThumb(ts.bg || g.worlds[0]?.hub || levelIds(g)[0]) : '') : '';
    return h('div', { class: 'gb-libcard' + (gm.id === cur ? ' on' : ''), onclick: () => { if (gm.id === cur) { S.view = 'board'; render(); } else openGame(gm.id); } },
      h('div', { class: 'gb-libcover', style: { background: bg ? `url(${bg}) center/cover` : `linear-gradient(160deg, ${hex(ts.color2 ?? 0x9b6bff)}, #2a1846)` } }, h('div', { class: 'tbg gb-mini-logo', html: logoHTML(ts, ts.logo || gm.title) })),
      h('div', { class: 'gb-libmeta' }, h('b', {}, gm.title), h('small', {}, `${gm.levels} level${gm.levels === 1 ? '' : 's'}${gm.author ? ' · by ' + gm.author : ''} · ${ago(gm.savedAt)}`)),
      h('button', { class: 'gb-icon gb-libdel', 'data-tip': 'Delete this game', onclick: (e) => { e.stopPropagation(); const b = e.currentTarget; if (!b.dataset.armed) { b.dataset.armed = '1'; b.classList.add('armed'); b.innerHTML = icon('trash', 14) + ' Sure?'; return; } if (gm.id === cur) closeGame(); deleteGame(gm.id); toast(`Deleted ${gm.title}`, '', 1600); render(); }, html: icon('trash', 14) }));
  });
  const starters = h('div', { class: 'gb-starters' }, gameStarters().map((s) => h('button', { class: 'gb-starter', style: { '--sc': s.color }, onclick: () => newGame(s.id) },
    h('span', { class: 'gb-starter-ico', html: icon(s.icon, 22) }), h('b', {}, s.label), h('small', {}, s.blurb),
    s.kits.length ? h('span', { class: 'gb-starter-kits' }, s.kits.map((k) => h('i', {}, k))) : null)));
  const imp = h('textarea', { class: 'gb-input', rows: 3, placeholder: 'Paste a game or level code (TB2.…), or drop a .toybox file anywhere' });
  imp.addEventListener('keydown', (e) => e.stopPropagation());
  const impMsg = h('div', { class: 'gb-impmsg' });
  const doImport = () => { openImportDialog({ text: imp.value }); imp.value = ''; }; // fx_share: preview, conflicts, play / add / one level
  const lvlNow = editorLevelJSON();
  return h('div', { class: 'gb-main gb-lib' },
    h('section', {}, h('h2', {}, 'Your games'), games.length ? h('div', { class: 'gb-libgrid' }, cards) : h('p', { class: 'gb-hint' }, 'No games yet: start one below. Games are saved in this browser; share them as codes.')),
    h('section', {}, h('h2', {}, 'Start a new game'), h('p', { class: 'gb-hint' }, 'Every starter is complete and playable before you change anything.'), starters),
    h('section', { class: 'gb-lib-row' },
      h('div', { class: 'gb-libbox' }, h('h3', { html: icon('import', 17) + 'Import a game or level' }), imp, h('div', { class: 'gb-row' }, h('button', { class: 'gb-btn primary', onclick: () => doImport(), html: icon('import', 14) + 'Import…' }), h('button', { class: 'gb-btn', onclick: () => window.__tbShare?.pickAndImport?.(), html: icon('folder', 14) + 'Open a file…' }), h('button', { class: 'gb-btn', onclick: () => window.__tbLibrary?.open?.('games'), html: icon('grid', 14) + 'Library' })), impMsg),
      h('div', { class: 'gb-libbox' }, h('h3', { html: icon('flag', 17) + 'Make my level a game' }), h('p', { class: 'gb-hint' }, lvlNow?.parts?.length && !(S.editing && !S.detached) ? `“${lvlNow.name}” becomes level 1-1 of World 1. Add more levels, a hub and a title screen around it.` : 'Build a level in the editor first, then turn it into the first level of a game.'),
        h('button', { class: 'gb-btn', disabled: !(lvlNow?.parts?.length) || (S.editing && !S.detached) || null, onclick: () => makeLevelAGame(), html: icon('sparkle', 14) + 'Make this a game' }),
        S.game ? h('button', { class: 'gb-btn', 'data-tip': 'Close the game', 'data-sub': 'Your own level comes back into the editor', onclick: () => closeGame(), html: icon('close', 14) + 'Close ' + S.game.title }) : null)));
}
const ago = (t) => { if (!t) return 'never saved'; const s = Math.max(0, (Date.now() - t) / 1000); return s < 90 ? 'just now' : s < 5400 ? `${Math.round(s / 60)} min ago` : s < 129600 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`; };

// ------------------------------------------------------------------ styles
let cssDone = false;
function ensureStyles() {
  if (cssDone || !hasDom()) return; cssDone = true;
  const s = document.createElement('style'); s.id = 'gb-css'; s.textContent = BOARD_CSS; document.head.append(s);
}
const BOARD_CSS = `
.gb-root{position:fixed;inset:0;z-index:70;display:flex;flex-direction:column;background:radial-gradient(circle at 1px 1px,#c9d3ee 1px,transparent 1.5px) 0 0/22px 22px,linear-gradient(180deg,#eef3ff,#f7f3ff);font-family:var(--font,system-ui);color:var(--ink,#2a3252);user-select:none;-webkit-user-select:none}
.gb-root.gb-in{animation:gbIn .22s ease-out}
@keyframes gbIn{from{opacity:0;transform:scale(.985)}to{opacity:1;transform:none}}
.gb-hidden{display:none!important}
.gb-root button{font:inherit;color:inherit;border:0;background:none;cursor:pointer}
.gb-top{flex:none;display:flex;align-items:center;gap:8px;height:56px;padding:0 12px;background:#fffffff2;box-shadow:0 1px 0 #e3e8f5,0 4px 18px #2a325214;z-index:3}
.gb-brand{display:flex;align-items:center;gap:6px;font:900 15px var(--font);color:#9b6bff;padding:0 6px}
.gb-brand b{color:var(--ink)}
.gb-title{font:900 16px var(--font);color:var(--ink);border:0;background:transparent;border-radius:10px;padding:6px 10px;width:220px;outline:none;box-shadow:inset 0 0 0 2px transparent}
.gb-title:hover{box-shadow:inset 0 0 0 2px #e3e8f5}.gb-title:focus{box-shadow:inset 0 0 0 2px #4d8dff;background:#fff}
.gb-stat{font:800 12px var(--font);color:var(--ink3);background:#f1f4fb;border-radius:999px;padding:5px 10px;white-space:nowrap}
.gb-spacer{flex:1}
.gb-btn{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 13px;border-radius:12px;background:#f1f4fb;font:900 13px var(--font)!important;color:var(--ink)!important;box-shadow:inset 0 -2px 0 #0000000d;white-space:nowrap;transition:transform .08s,background .12s}
.gb-btn:hover{background:#e6ebf8}.gb-btn:active{transform:translateY(1px)}
.gb-btn.primary{background:linear-gradient(180deg,#5c9bff,#3d7cf0);color:#fff!important;box-shadow:inset 0 -3px 0 #0002,0 3px 10px #3d7cf055}
.gb-btn.primary:hover{background:linear-gradient(180deg,#6ba5ff,#4686f5)}
.gb-btn.danger{color:#d8344a!important}
.gb-btn.small{height:28px;padding:0 9px;font-size:12px!important;border-radius:9px}
.gb-btn.on{background:#e3eeff;color:#3d7cf0!important}
.gb-btn[disabled]{opacity:.45;pointer-events:none}
.gb-icon{display:inline-grid;place-items:center;width:34px;height:34px;border-radius:11px;color:var(--ink2)!important}
.gb-icon:hover{background:#f1f4fb}.gb-icon[disabled]{opacity:.35;pointer-events:none}
.gb-docbtn.ok{color:#2a9d57!important}.gb-docbtn.warn{color:#c77a00!important;background:#fff4dc}.gb-docbtn.error{color:#d8344a!important;background:#ffe6ea}
.gb-badge{font-style:normal;display:inline-grid;place-items:center;min-width:19px;height:19px;padding:0 5px;border-radius:999px;background:currentColor;margin-left:2px}
.gb-badge{color:inherit}.gb-docbtn .gb-badge{background:#d8344a;color:#fff}.gb-docbtn.warn .gb-badge{background:#e69500}
.gb-main{flex:1;overflow:auto;position:relative}
.gb-canvas{position:relative;min-width:max-content;min-height:100%;padding:22px 30px 70px}
.gb-flow{display:flex;align-items:flex-start;gap:58px;position:relative;z-index:1}
.gb-arrows{position:absolute;left:0;top:0;pointer-events:none;z-index:2;overflow:visible}
.gb-arrow{fill:none;stroke-width:3;stroke-linecap:round;opacity:.9}
.gb-arrow.live{stroke-dasharray:7 6;animation:gbDash .5s linear infinite}
.gb-arrow.hl{stroke-width:4.5}
.gb-arrow-shadow{fill:none;stroke:#fff;stroke-width:7;stroke-linecap:round;opacity:.85}
@keyframes gbDash{to{stroke-dashoffset:-13}}
.gb-pills{position:absolute;inset:0;pointer-events:none;z-index:3}
.gb-pill{position:absolute;transform:translate(-50%,-50%);pointer-events:auto;display:inline-flex;align-items:center;gap:3px;height:22px;padding:0 8px;border-radius:999px;font:900 11px var(--font)!important;color:#fff!important;box-shadow:0 0 0 2px #fff,0 3px 8px #2a325233;white-space:nowrap}
.gb-pill.blue{background:#4d8dff}.gb-pill.orange{background:#ff9a2e}.gb-pill.hl{background:#ff5a6a;animation:gbPulse .8s ease-in-out infinite}
.gb-pill:hover{transform:translate(-50%,-50%) scale(1.1)}
@keyframes gbPulse{50%{transform:translate(-50%,-50%) scale(1.15)}}
.gb-col{display:flex;flex-direction:column;gap:10px;width:236px;flex:none}
.gb-col-fe{width:196px;padding-top:6px}
.gb-world{background:#ffffffb8;border-radius:22px;padding:10px;box-shadow:0 0 0 2px #fff,0 8px 24px #2a32521a;backdrop-filter:blur(2px)}
.gb-whead{position:relative;display:flex;align-items:center;gap:8px;padding:8px 8px 8px 10px;border-radius:15px;background:linear-gradient(180deg,color-mix(in srgb,var(--wc) 22%,#fff),color-mix(in srgb,var(--wc) 10%,#fff));box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--wc) 35%,transparent);flex-wrap:wrap}
.gb-whead.gb-over{box-shadow:inset 0 0 0 3px #4d8dff,0 0 0 5px #4d8dff44}
.gb-wnum{display:grid;place-items:center;width:28px;height:28px;border-radius:10px;background:var(--wc);color:#fff;font:900 15px var(--font);box-shadow:inset 0 -3px 0 #0002;flex:none}
.gb-wname{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.gb-wname b{font:900 15px var(--font);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:text}
.gb-wsub{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.gb-wsel{display:inline-flex;align-items:center;gap:2px;font:800 11px var(--font)!important;color:var(--ink2)!important;align-self:flex-start;border-radius:6px;padding:1px 3px 1px 0}
.gb-wsel:hover{color:#3d7cf0!important}
.gb-wmenu{width:28px;height:28px;font:900 18px var(--font)!important;line-height:1}
.gb-more{font:900 16px var(--font)!important;line-height:1;padding:0 9px}
.gb-hubslot{border-radius:16px}
.gb-hubempty{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px;border-radius:16px;border:2px dashed color-mix(in srgb,var(--wc) 45%,#c9d3ee);color:var(--ink2);background:#ffffff80}
.gb-hubempty>span{color:var(--wc)} .gb-hubempty b{font:900 13px var(--font)} .gb-hubempty small{display:block;font:700 11px var(--font);color:var(--ink3)}
.gb-hubempty>div{flex:1;min-width:120px}
.gb-hubslot.gb-over .gb-hubempty{border-color:#4d8dff;background:#eaf2ff}
.gb-levels{display:flex;flex-direction:column;gap:8px;min-height:40px}
.gb-emptycol{padding:14px;text-align:center;font:800 12px var(--font);color:var(--ink3);border:2px dashed #dfe5f3;border-radius:14px}
.gb-chain{display:flex;align-items:center;justify-content:center;gap:3px;height:12px;margin:-4px 0;font:800 10px var(--font);color:var(--ink3)}
.gb-insert{height:4px;border-radius:3px;background:#4d8dff;box-shadow:0 0 0 3px #4d8dff33;margin:-2px 0}
.gb-card{position:relative;border-radius:16px;background:#fff;box-shadow:0 0 0 2px #e9edf7,0 4px 0 #dfe5f3,0 6px 16px #2a325214;cursor:grab;transition:transform .12s,box-shadow .12s;outline:none}
.gb-card:hover{transform:translateY(-2px);box-shadow:0 0 0 2px color-mix(in srgb,var(--wc) 55%,#e9edf7),0 6px 0 #dfe5f3,0 10px 22px #2a325222}
.gb-card:focus-visible{box-shadow:0 0 0 3px #4d8dff}
.gb-card.hub{box-shadow:0 0 0 3px color-mix(in srgb,var(--wc) 70%,#fff),0 4px 0 #dfe5f3,0 6px 16px #2a325214}
.gb-card.editing{box-shadow:0 0 0 3px #2ec4b6,0 4px 0 #dfe5f3}
.gb-card.hl{animation:gbHl .7s ease-in-out 4;box-shadow:0 0 0 3px #ff5a6a}
@keyframes gbHl{50%{transform:scale(1.04)}}
.gb-card.gb-over{box-shadow:0 0 0 3px #4d8dff,0 0 0 7px #4d8dff33!important;transform:scale(1.02)}
.gb-card.gb-dragsrc{opacity:.35}
.gb-card.gb-new{animation:gbNew .6s cubic-bezier(.2,1.6,.4,1)}
@keyframes gbNew{from{transform:scale(.6);opacity:0}}
.gb-ghost{position:fixed!important;z-index:90;pointer-events:none;transform:rotate(-3deg) scale(1.03)!important;box-shadow:0 18px 40px #2a325244!important;opacity:.95}
.gb-card-thumb{position:relative;height:84px;border-radius:14px 14px 0 0;background:#dfe9ff center/cover no-repeat;overflow:hidden}
.gb-card.hub .gb-card-thumb{height:96px}
.gb-code{position:absolute;left:7px;top:7px;font:900 11px var(--font);background:#fff;color:var(--ink);border-radius:8px;padding:3px 7px;box-shadow:0 2px 0 #0002}
.gb-card.hub .gb-code{background:var(--wc);color:#fff}
.gb-startflag{position:absolute;right:7px;top:7px;font:900 10.5px var(--font);background:#2a9d57;color:#fff;border-radius:8px;padding:3px 7px}
.gb-editflag{position:absolute;left:7px;bottom:7px;font:900 10px var(--font);background:#2ec4b6;color:#fff;border-radius:8px;padding:2px 7px}
.gb-dot{position:absolute;right:7px;bottom:7px;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;color:#fff!important;box-shadow:0 0 0 2px #fff;animation:gbPop .4s cubic-bezier(.2,1.6,.4,1)}
.gb-dot.error{background:#ff5a6a}.gb-dot.warn{background:#ffae2e}
@keyframes gbPop{from{transform:scale(0)}}
.gb-card-body{padding:8px 10px 9px;display:flex;flex-direction:column;gap:5px}
.gb-card-name{font:900 14px var(--font);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gb-card-stats{display:flex;gap:6px;flex-wrap:wrap;align-items:center;font:800 11.5px var(--font);color:var(--ink2)}
.gb-card-stats>span{background:#f4f6fc;border-radius:7px;padding:2px 6px}
.gb-card-acts{display:flex;gap:4px}
.gb-mini{display:inline-flex;align-items:center;gap:3px;height:26px;padding:0 8px;border-radius:9px;background:#f1f4fb;font:900 11.5px var(--font)!important;color:var(--ink2)!important}
.gb-mini:hover{background:#e3eeff;color:#3d7cf0!important}
.gb-mini:first-child{flex:1;justify-content:center}
.gb-lock{display:inline-flex;align-items:center;gap:3px;height:21px;padding:0 7px;border-radius:7px;background:#fff1dc!important;color:#b26a00!important;font:900 11px var(--font)!important}
.gb-lock:hover{background:#ffe3b8!important}
.gb-handle{position:absolute;right:-13px;top:46px;display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:#4d8dff;color:#fff;box-shadow:0 0 0 3px #fff,0 3px 8px #3d7cf066;cursor:crosshair;z-index:4;opacity:0;transition:opacity .12s,transform .12s}
.gb-card:hover .gb-handle,.gb-whead:hover .gb-handle,.gb-linking .gb-handle{opacity:1}
.gb-handle:hover{transform:scale(1.15)}
.gb-whandle{top:50%;margin-top:-13px;background:#ff9a2e;box-shadow:0 0 0 3px #fff,0 3px 8px #ff9a2e66}
.gb-linking .gb-card,.gb-linking .gb-whead{cursor:crosshair}
.gb-dragging,.gb-dragging *{cursor:grabbing!important}
.gb-addlevel{display:flex;align-items:center;justify-content:center;gap:5px;height:40px;border-radius:14px;border:2px dashed #c9d3ee!important;color:var(--ink2)!important;font:900 13px var(--font)!important}
.gb-addlevel:hover{border-color:#4d8dff!important;color:#3d7cf0!important;background:#f4f8ff!important}
.gb-col-add{width:110px;padding-top:6px}
.gb-addworld{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;height:120px;border-radius:20px;border:2px dashed #c9d3ee!important;color:var(--ink2)!important;font:900 13px var(--font)!important}
.gb-addworld:hover{border-color:#9b6bff!important;color:#9b6bff!important;background:#faf6ff!important}
.gb-fe{position:relative;border-radius:18px;background:#fff;box-shadow:0 0 0 2px #e9edf7,0 4px 0 #dfe5f3,0 6px 16px #2a325214;padding:8px;cursor:pointer;display:flex;flex-direction:column;gap:3px;transition:transform .12s}
.gb-fe:hover{transform:translateY(-2px)}
.gb-fe>b{font:900 13.5px var(--font);padding:0 3px}.gb-fe>small{font:700 11px var(--font);color:var(--ink3);padding:0 3px}
.gb-fe-prev{position:relative;height:100px;border-radius:12px;overflow:hidden;display:grid;place-items:center}
.gb-fe-prev:after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,#1a0f2e55,#1a0f2e99)}
.gb-mini-logo{position:relative!important;inset:auto!important;z-index:1;pointer-events:none;background:none}
.gb-mini-logo .logo{font-size:23px!important;white-space:normal!important;line-height:1}
.gb-mini-logo .logo .l{animation:none!important}
.gb-fe-arrow{display:grid;place-items:center;color:var(--ink3);height:12px}
.gb-fe-slots{display:flex;gap:6px;justify-content:center;align-items:center;height:56px;border-radius:12px;background:linear-gradient(180deg,#3b2370,#20123a)}
.gb-fe-slots i{font-style:normal;display:grid;place-items:center;width:34px;height:40px;border-radius:9px;background:#ffffff1c;color:#ffd23f;font:900 15px var(--font);box-shadow:inset 0 0 0 2px #ffffff26}
.gb-fe-slots em{font:900 13px var(--font);color:#ffe9c9;font-style:normal}
.gb-fe-roll{height:80px;border-radius:12px;background:linear-gradient(180deg,#20123a,#3b2370);color:#ffe9c9;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:4px;font:700 11px var(--font);padding:6px;text-align:center;overflow:hidden}
.gb-fe-roll b{color:#fff}
.gb-help{position:sticky;left:30px;display:inline-flex;align-items:center;gap:6px;margin:0 0 14px;padding:6px 12px;border-radius:999px;font:700 12px var(--font);color:var(--ink2);background:#ffffffc0;box-shadow:0 0 0 1px #e3e8f5}
.gb-help span{color:#4d8dff}
.gb-pop{position:fixed;z-index:95;min-width:230px;max-width:340px;max-height:min(520px,80vh);overflow:auto;background:#fff;border-radius:16px;box-shadow:0 0 0 1px #e3e8f5,0 16px 40px #2a325233;padding:6px;animation:gbPopIn .14s ease-out}
@keyframes gbPopIn{from{opacity:0;transform:translateY(-4px) scale(.98)}}
.gb-mi{display:grid;grid-template-columns:22px 1fr;align-items:center;column-gap:8px;width:100%;text-align:left;padding:7px 9px;border-radius:10px;font:800 13px var(--font)!important;color:var(--ink)!important}
.gb-mi small{grid-column:2;font:700 11px var(--font);color:var(--ink3)}
.gb-mi:hover{background:#f1f5ff}.gb-mi.on{background:#eaf2ff;color:#3d7cf0!important}
.gb-mi.danger{color:#d8344a!important}.gb-mi.danger:hover{background:#ffeef0}
.gb-mi[disabled]{opacity:.4;pointer-events:none}
.gb-mi-ico{display:grid;place-items:center;color:var(--ink2)}
.gb-msep{font:900 10.5px var(--font);letter-spacing:.06em;text-transform:uppercase;color:var(--ink3);padding:8px 10px 3px;border-top:1px solid #eef1f8;margin-top:3px}
.gb-msep:first-child{border-top:0;margin-top:0}
.gb-msep:empty{padding:0;margin:4px 0}
.gb-swrow{display:flex;gap:5px;padding:6px 10px}
.gb-swrow button{width:24px;height:24px;border-radius:8px;box-shadow:inset 0 0 0 2px #0002}
.gb-swrow button.on{box-shadow:0 0 0 2px #fff,0 0 0 4px #4d8dff}
.gb-pop-unlock{width:360px;max-width:360px;padding:12px}
.gb-unlock{display:flex;flex-direction:column;gap:10px}
.gb-unlock-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.gb-unlock-head b{font:900 15px var(--font)}.gb-unlock-head small{width:100%;font:700 12px var(--font);color:var(--ink2)}
.gb-kinds{display:grid;grid-template-columns:1fr 1fr;gap:5px}
.gb-kinds button{display:flex;align-items:center;gap:5px;padding:7px 8px;border-radius:10px;background:#f4f6fc;font:800 12px var(--font)!important;text-align:left}
.gb-kinds button.on{background:#eaf2ff;color:#3d7cf0!important;box-shadow:inset 0 0 0 2px #4d8dff}
.gb-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.gb-row small.bad{color:#d8344a}
.gb-col1{display:flex;flex-direction:column;gap:5px}
.gb-unlock small{font:700 11.5px var(--font);color:var(--ink3)}
.gb-unlock-foot{border-top:1px solid #eef1f8;padding-top:10px;flex-wrap:nowrap}
.gb-input,.gb-select{font:800 13px var(--font);color:var(--ink);background:#f4f6fc;border:0;border-radius:10px;padding:8px 10px;outline:none;box-shadow:inset 0 0 0 2px transparent;width:100%;box-sizing:border-box;user-select:text}
.gb-select{width:auto;max-width:100%;cursor:pointer}
.gb-input:focus,.gb-select:focus{box-shadow:inset 0 0 0 2px #4d8dff;background:#fff}
textarea.gb-input{resize:vertical;font-weight:700;line-height:1.35}
.gb-num{width:76px}.gb-narrow{width:52px;text-align:center}
.gb-rename{font:900 14px var(--font);border:0;border-radius:8px;padding:3px 6px;box-shadow:inset 0 0 0 2px #4d8dff;outline:none;width:100%;box-sizing:border-box}
.gb-seg{display:inline-flex;gap:3px;background:#f1f4fb;border-radius:12px;padding:3px;flex-wrap:wrap}
.gb-seg button{padding:6px 10px;border-radius:9px;font:800 12px var(--font)!important;color:var(--ink2)!important}
.gb-seg button.on{background:#fff;color:#3d7cf0!important;box-shadow:0 1px 3px #2a325226}
.gb-sheet{position:absolute;right:0;top:56px;bottom:0;width:440px;max-width:94vw;z-index:20;background:#fff;box-shadow:-10px 0 40px #2a325229;display:flex;flex-direction:column;animation:gbSheet .22s cubic-bezier(.2,1,.3,1)}
.gb-sheet.wide{width:min(1120px,96vw)}
@keyframes gbSheet{from{transform:translateX(40px);opacity:0}}
.gb-sheet-head{display:flex;align-items:center;gap:8px;height:52px;padding:0 10px 0 16px;border-bottom:1px solid #eef1f8;flex:none;color:#9b6bff}
.gb-sheet-head b{font:900 16px var(--font);color:var(--ink)}
.gb-sheet-body{flex:1;overflow:auto;padding:16px;min-height:0;user-select:text}
.gb-sheet.wide .gb-sheet-body{overflow:hidden;display:flex;flex-direction:column}
.gb-doc-head{display:flex;align-items:center;gap:12px;padding:12px;border-radius:16px;margin-bottom:12px}
.gb-doc-head.ok{background:#e6f7ec;color:#1f7a45}.gb-doc-head.warn{background:#fff4dc;color:#9a5d00}.gb-doc-head.error{background:#ffe9ec;color:#b3263a}
.gb-doc-head>div{flex:1}.gb-doc-head b{display:block;font:900 16px var(--font)}.gb-doc-head small{font:700 12px var(--font);opacity:.85}
.gb-doc-list{display:flex;flex-direction:column;gap:8px}
.gb-doc-line{display:grid;grid-template-columns:26px 1fr;gap:4px 8px;padding:10px;border-radius:14px;background:#f7f8fc;box-shadow:inset 3px 0 0 #c9d3ee}
.gb-doc-line.error{box-shadow:inset 3px 0 0 #ff5a6a}.gb-doc-line.warn{box-shadow:inset 3px 0 0 #ffae2e}
.gb-doc-dot{display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:#c9d3ee;color:#fff}
.gb-doc-line.error .gb-doc-dot{background:#ff5a6a}.gb-doc-line.warn .gb-doc-dot{background:#ffae2e}
.gb-doc-msg{font:800 13px var(--font);line-height:1.3}.gb-doc-msg small{display:block;font:700 11px var(--font);color:var(--ink3);margin-top:2px}
.gb-doc-acts{grid-column:2;display:flex;gap:6px;flex-wrap:wrap}
.gb-doc-acts .gb-btn{height:28px;font-size:12px!important;padding:0 9px}
.gb-fix{background:#e3eeff!important;color:#3d7cf0!important}
.gb-doc-empty{display:flex;flex-direction:column;align-items:center;gap:8px;padding:30px;color:#ffc61a;font:900 15px var(--font)}
.gb-doc-empty span{color:var(--ink2)}
.gb-note{display:flex;gap:10px;align-items:flex-start;padding:12px;border-radius:14px;margin-bottom:14px;font:700 13px var(--font)}
.gb-note.good{background:#e6f7ec;color:#1f7a45}.gb-note.bad{background:#ffe9ec;color:#b3263a}
.gb-codebox{font:700 11.5px ui-monospace,Menlo,monospace!important;word-break:break-all}
.gb-codesize{color:var(--ink3);font:700 12px var(--font)}
.gb-hint{font:700 12.5px var(--font);color:var(--ink2);margin:4px 0 10px;line-height:1.4}
.gb-toasts{position:absolute;left:50%;bottom:28px;transform:translateX(-50%);z-index:99;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}
.gb-toast{background:#2a3252;color:#fff;font:800 13px var(--font);padding:9px 16px;border-radius:14px;box-shadow:0 8px 24px #2a325244;animation:gbToast .22s cubic-bezier(.2,1.5,.4,1);max-width:560px;text-align:center}
.gb-toast.good{background:#2a9d57}.gb-toast.bad{background:#d8344a}.gb-toast.info{background:#3d7cf0}
.gb-toast.out{opacity:0;transform:translateY(6px);transition:all .25s}
@keyframes gbToast{from{opacity:0;transform:translateY(10px) scale(.95)}}
.gb-lib{padding:24px 34px 60px}
.gb-lib section{max-width:1180px;margin:0 auto 26px}
.gb-lib h2{font:900 20px var(--font);margin:0 0 10px}
.gb-libgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}
.gb-libcard{position:relative;background:#fff;border-radius:18px;overflow:hidden;box-shadow:0 0 0 2px #e9edf7,0 6px 16px #2a325214;cursor:pointer;transition:transform .12s}
.gb-libcard:hover{transform:translateY(-3px)}.gb-libcard.on{box-shadow:0 0 0 3px #4d8dff,0 6px 16px #2a325214}
.gb-libcover{position:relative;height:120px;display:grid;place-items:center;overflow:hidden}
.gb-libcover:after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,#1a0f2e33,#1a0f2e88)}
.gb-libmeta{padding:9px 12px 11px}.gb-libmeta b{display:block;font:900 14px var(--font)}.gb-libmeta small{font:700 11.5px var(--font);color:var(--ink3)}
.gb-libdel{position:absolute;right:6px;top:6px;background:#ffffffd8!important;opacity:0;transition:opacity .12s;width:auto;padding:0 8px;z-index:2}
.gb-libcard:hover .gb-libdel{opacity:1}.gb-libdel.armed{opacity:1;color:#d8344a!important;font:900 12px var(--font)!important}
.gb-starters{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
.gb-starter{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:5px;text-align:left;padding:14px;border-radius:18px;background:#fff!important;box-shadow:0 0 0 2px #e9edf7,0 4px 0 #dfe5f3;transition:transform .12s,box-shadow .12s;min-height:132px}
.gb-starter:hover{transform:translateY(-3px);box-shadow:0 0 0 3px var(--sc),0 6px 0 #dfe5f3}
.gb-starter b{font:900 15px var(--font)}.gb-starter small{font:700 12px var(--font);color:var(--ink2);line-height:1.35}
.gb-starter-ico{display:grid;place-items:center;width:40px;height:40px;border-radius:13px;background:var(--sc);color:#fff;box-shadow:inset 0 -3px 0 #0002}
.gb-starter-kits{display:flex;gap:4px;margin-top:auto;flex-wrap:wrap}.gb-starter-kits i{font:900 10px var(--font);font-style:normal;background:#f1f4fb;color:var(--ink2);border-radius:6px;padding:2px 6px;text-transform:uppercase;letter-spacing:.04em}
.gb-lib-row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.gb-libbox{background:#fff;border-radius:18px;padding:14px 16px;box-shadow:0 0 0 2px #e9edf7;display:flex;flex-direction:column;gap:8px;align-items:flex-start}
.gb-libbox h3{display:flex;align-items:center;gap:6px;font:900 15px var(--font);margin:0;color:var(--ink)}
.gb-impmsg{font:800 12.5px var(--font);color:var(--ink2);display:flex;gap:6px;align-items:center;flex-wrap:wrap}.gb-impmsg.bad{color:#d8344a}
.tb-editor.gb-chip-on .tb-gizmobar,.tb-editor.gb-chip-on .tb-toolmodes{top:calc(var(--body-top) + 44px)}
.gb-chip{position:absolute;left:calc(50% + 30px);top:80px;transform:translateX(-50%);max-width:46vw;overflow:hidden;z-index:40;display:flex;align-items:center;gap:6px;padding:4px 5px 4px 6px;border-radius:999px;background:#fffffff2;box-shadow:0 0 0 2px #e3e8f5,0 6px 18px #2a325222;font:800 12.5px var(--font);color:var(--ink);white-space:nowrap;animation:gbChipIn .25s ease-out}
@keyframes gbChipIn{from{opacity:0;transform:translateX(-50%) translateY(-6px)}to{opacity:1;transform:translateX(-50%)}}
.gb-chip.detached{box-shadow:0 0 0 2px #ffae2e,0 6px 18px #2a325222}
.gb-chip button{border:0;background:none;font:inherit;color:inherit;cursor:pointer}
.gb-chip-ico{display:grid;place-items:center;width:24px;height:24px;border-radius:50%;color:#fff}
.gb-chip-crumb{max-width:420px;overflow:hidden;text-overflow:ellipsis;padding:3px 4px;border-radius:8px}
.gb-chip-crumb:hover{background:#f1f4fb}.gb-chip-crumb span{color:var(--ink3)}
.gb-chip-btn{display:inline-flex;align-items:center;gap:4px;height:28px;padding:0 10px;border-radius:999px;background:#f1f4fb!important;font:900 12px var(--font)!important}
.gb-chip-btn:hover{background:#e3eeff!important;color:#3d7cf0!important}
.gb-chip-btn.primary{background:#4d8dff!important;color:#fff!important}
.gb-chip-btn.warn{background:#fff1dc!important;color:#b26a00!important}
`;

// ------------------------------------------------------------------ registration (panels / tools registries; no EditorUI edits)
if (hasDom()) {
  registerPanel({ id: 'game', title: 'Game', icon: 'flag', dock: 'float', order: 40,
    build(el, ed) { installGameEditor(ed); paintLauncher(el, ed); },
    onShow(el, ed) { paintLauncher(el, ed); } });
  registerTool({ id: 'game', label: 'Game', icon: 'flag', order: 90, tip: 'Game Board: worlds, hubs, unlocks, title screen', color: '#9b6bff',
    activate(ed) { setTimeout(() => { try { ed.setTool('select'); } catch (e) {} openGameBoard(ed); }, 0); },
    deactivate() {} });
  // pick up the editor once the app exists (restores the open game and the editor chip after a reload)
  let tries = 0; const boot = () => { const ed = edOf(); if (ed?.ui?.root) { installGameEditor(ed); return; } if (++tries < 80) setTimeout(boot, 150); };
  setTimeout(boot, 0);
  window.__tbGameBoard = { viewGame, openGameBoard, closeGameBoard, boardOpen, currentGame, editingLevel, newGame, makeLevelAGame, addLevel, editLevelParts, openGame, closeGame, editLevel, playFrom, playGame, undo, redo,
    addUnlock: (a, b) => { const r = addUnlock(S.game, a, b); if (r.ok) commit('Unlock'); return r; }, state: S, render, openSheet, flush: () => { flushEditor(); persist(); },
    addLevelTo: (wid, level) => (S.game ? addLevelTo(wid || S.game.worlds[S.game.worlds.length - 1]?.id, { ...level, name: uniqueName(level?.name || 'Imported level') }, 'Add level') : null) }; // fx_share
}
function paintLauncher(el, ed) {
  const g = S.game;
  el.replaceChildren(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', padding: '4px', minWidth: '240px' } },
    g ? h('div', {}, h('b', {}, g.title), h('div', { style: { font: '700 12px var(--font)', color: 'var(--ink3)' } }, `${levelIds(g).length} levels · ${S.summary.total ? S.summary.total + ' Doctor notes' : 'Doctor: all clear'}`)) : h('div', { style: { font: '700 12px var(--font)', color: 'var(--ink2)' } }, 'Turn levels into a whole game: worlds, hubs, unlocks and a title screen.'),
    h('button', { class: 'tb-act primary', onclick: () => { ed.ui?.closePanel?.('game'); openGameBoard(ed); }, html: icon('grid', 16) + (g ? ' Open the Game Board' : ' Open the Library') }),
    !g ? h('button', { class: 'tb-act', onclick: () => { ed.ui?.closePanel?.('game'); makeLevelAGame(ed); }, html: icon('sparkle', 16) + ' Make this level a game' }) : null));
}
export { levelCode, runDoctorNow };
