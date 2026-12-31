// fx_share. Wiring: drop-a-file-anywhere import, share links (#lvl= #game= #tb=), the window.__tbShare API (QA), and the entry
// points the editor shell calls (EditorUI's share section and its File-menu / command-palette commands).
//   installShare(ui)                 idempotent; called by EditorUI at startup
//   openLevelExport(ui|ed)           Share this level (code + file)
//   openGameExport(game, { notes })  Share a game (the Game Board's Share button)
//   openImportDialog(o)              Import (paste / file / drop): see ImportDialog.js
//   downloadLevelFile(ed)            one click: <name>.level.toybox
//   openAddToGame(ed)                add the editor's level to one of my games
//   openLibrary(tab?)                My levels / My games (src/ui/library/Library.js)
//   checkShareLink()                 a #lvl= / #game= / #tb= link opened the page: preview it in the import dialog
import { openExport, readPrefs } from './ExportDialog.js';
import { openImport } from './ImportDialog.js';
import { openDialog, shareToast, saveFile, h, icon, pickFile, readFileBytes } from './ui.js';
import { exportFile, levelEnvelope } from '../../core/share/index.js';
import { takeAchievements } from '../../game/achievements.js';
import { listGames } from '../../game/GameProject.js';
import { addLevelIntoGame, boardRef } from './actions.js';
import { openLibrary as openLib } from '../../ui/library/Library.js';
import { ensureShareCss } from './css.js';

let installed = false; let current = null;
const edOf = (x) => (x?.store ? x : x?.ed?.store ? x.ed : (typeof window !== 'undefined' ? window.app?.editor : null));
// the open level as it goes out by itself: with the achievements of its game that its rules give
export const levelAlone = (ed) => { const b = boardRef(); return takeAchievements(ed.store.toJSON(), b?.editingLevel?.() ? b.currentGame() : null); };
export function captureEditorView() {
  const app = typeof window !== 'undefined' ? window.app : null; const r = app?.renderer; if (!r || app.mode !== 'edit') return null;
  try {
    r.render(app.scene, app.camera);
    const src = r.domElement; const W = 384, H = 216; const c = document.createElement('canvas'); c.width = W; c.height = H;
    const sw = src.width, sh = src.height; let cw = sw, ch = sw * (H / W); if (ch > sh) { ch = sh; cw = sh * (W / H); }
    c.getContext('2d').drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H);
    const url = c.toDataURL('image/jpeg', 0.72); return url.length > 200 ? url : null;
  } catch (e) { return null; }
}
export function openLevelExport(x) {
  const ed = edOf(x); if (!ed) return null;
  const lvl = levelAlone(ed);
  if (!lvl.parts?.length) { shareToast('Place some parts first: there is nothing to share yet', 'info'); return null; }
  return (current = openExport({ kind: 'level', level: lvl, capture: captureEditorView }));
}
export function openGameExport(game, o = {}) { return (current = openExport({ kind: 'game', game, notes: o.notes || null })); }
export function openImportDialog(o = {}) { try { if (current?.open && current.el?.dataset.share === 'import') current.close(); } catch (e) {} return (current = openImport(o)); }
export function openLibrary(tab) { return openLib(tab); }
export async function downloadLevelFile(x) {
  const ed = edOf(x); if (!ed) return false; const lvl = levelAlone(ed);
  if (!lvl.parts?.length) { shareToast('Place some parts first: there is nothing to save yet', 'info'); return false; }
  const f = await exportFile(levelEnvelope(lvl, { author: readPrefs().author || '' }));
  const ok = saveFile(f.name, f.text, f.mime);
  shareToast(ok ? `Saving ${f.name}… (nothing arrived? Share ▸ Copy file text)` : 'This page cannot download files: use Share ▸ Copy file text', ok ? 'good' : 'info', { ms: 4200 });
  return ok;
}
export function openAddToGame(x) {
  const ed = edOf(x); if (!ed) return null; const lvl = levelAlone(ed);
  if (!lvl.parts?.length) { shareToast('Place some parts first', 'info'); return null; }
  const games = listGames(); const cur = boardRef()?.currentGame?.();
  if (!games.length) { shareToast('No games yet: open the Game Board to start one (or Make this level a game)', 'info', { ms: 3600 }); return null; }
  const sel = h('select', { class: 'tbs-select', autofocus: true }, games.map((g) => h('option', { value: g.id }, `${g.title} (${g.levels} level${g.levels === 1 ? '' : 's'})`)));
  if (cur) sel.value = cur.id;
  const d = openDialog({ title: 'Add this level to a game', icon: 'flag', color: '#4fb4ff', body: [h('p', { class: 'tbs-hint', style: { marginTop: 0 } }, `A copy of “${lvl.name}” becomes the last level of the game's last world. Your level stays in the editor.`), h('div', { class: 'tbs-row' }, sel)],
    foot: [h('button', { class: 'tbs-btn', onclick: () => d.close() }, 'Cancel'), h('button', { class: 'tbs-btn primary', 'data-act': 'add-to-game', onclick: () => { const r = addLevelIntoGame(sel.value, lvl); d.close(); shareToast(r.ok ? `Added “${lvl.name}” to ${r.title}` : 'Could not add it to that game', r.ok ? 'good' : 'bad'); } }, h('span', { html: icon('plus', 16) }), 'Add')] });
  return d;
}
// ---------------------------------------------------------------- links
export function checkShareLink() {
  let hash = ''; try { hash = location.hash || ''; } catch (e) { return false; }
  if (!/^#(lvl|game|tb)=/.test(hash)) return false;
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  openImportDialog({ text: hash });
  return true;
}
// ---------------------------------------------------------------- drop a file anywhere
function installDrop() {
  ensureShareCss();
  const ov = h('div', { class: 'tbs-dropov', 'aria-hidden': 'true' }, h('div', {}, h('span', { html: icon('import', 40) }), h('div', {}, 'Drop to import'), h('small', {}, 'A .toybox level or game file')));
  document.body.append(ov);
  let depth = 0;
  const isFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragenter', (e) => { if (!isFiles(e)) return; e.preventDefault(); depth++; ov.classList.add('on'); });
  addEventListener('dragover', (e) => { if (!isFiles(e)) return; e.preventDefault(); try { e.dataTransfer.dropEffect = 'copy'; } catch (er) {} ov.classList.add('on'); });
  addEventListener('dragleave', (e) => { if (!isFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) ov.classList.remove('on'); });
  addEventListener('drop', (e) => {
    depth = 0; ov.classList.remove('on');
    if (!isFiles(e)) return; e.preventDefault();
    const f = e.dataTransfer.files?.[0]; if (!f) return;
    if (e.dataTransfer.files.length > 1) shareToast('Opening the first file (one at a time)', 'info');
    openImportDialog({ file: f });
  });
}
export function installShare(ui) {
  if (installed || typeof window === 'undefined' || typeof document === 'undefined') return;
  installed = true;
  try { installDrop(); } catch (e) { console.warn('[share] drop', e); }
  window.__tbShareCapture = captureEditorView;
  window.__tbShare = { openLevelExport: () => openLevelExport(ui), openGameExport, openImport: openImportDialog, openLibrary, downloadLevelFile: () => downloadLevelFile(ui), openAddToGame: () => openAddToGame(ui), checkShareLink,
    importFile: async (file) => openImportDialog({ bytes: await readFileBytes(file), fileName: file.name }), pickAndImport: () => pickFile((f) => openImportDialog({ file: f })), current: () => current };
}
