// fx_share. The Library: "My levels" and "My games" in one screen. Cards with a picture, Play straight from the card, open in the
// editor / on the Game Board, share (code or file), rename in place, duplicate, add a level to a game, delete with Undo (and a
// "Recently deleted" list for the session), sort and search, import (paste, open a file, or drop one anywhere), storage meter.
//   openLibrary(tab = 'levels'|'games') -> api;  window.__tbLibrary = { open, close, refresh, isOpen, tab }
import { h, icon, shareToast, pickFile, ago, plural } from '../../editor/share/ui.js';
import { openModal } from '../../input/uiStack.js';
import * as S from './store.js';
import { levelThumb } from './thumb.js';
import { getLevel as gameLevel } from '../../game/GameProject.js';
import { playLevel, playGame, openLevelInEditor, openGameOnBoard, addLevelIntoGame, boardRef } from '../../editor/share/actions.js';
import { openExport } from '../../editor/share/ExportDialog.js';
import { openImport } from '../../editor/share/ImportDialog.js';
import { getItem, setItem } from '../../editor/Storage.js';
import { hex } from '../game/common.js';
import { ensureLibraryCss } from './css.js';
import { isBuiltin } from '../../games/index.js';

const PREF = 'toybox.library.v1';
const prefs = () => { try { const o = JSON.parse(getItem(PREF) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
const savePrefs = (p) => { try { setItem(PREF, JSON.stringify({ ...prefs(), ...p })); } catch (e) {} };
const reg = () => { try { return window.app?.editor?.registry || null; } catch (e) { return null; } };
const L = { root: null, tab: 'levels', q: '', sort: prefs().sort || 'recent', modal: null, menu: null, io: null, builtin: false };
// W5a-FRONT: "Built-in" filter chip (games tab): only copies made from built-in games (makeEditCopy marks them game.copyOf = {id, scope})
const copyOfCache = new Map(); // id -> { at, of }
function builtinCopyOf(x) {
  const c = copyOfCache.get(x.id); if (c && c.at === x.savedAt) return c.of;
  let of = null; try { const g = S.getGame(x.id); of = g?.copyOf && isBuiltin(g.copyOf.id) ? g.copyOf.id : null; } catch (e) {}
  copyOfCache.set(x.id, { at: x.savedAt, of }); return of;
}

export function isOpen() { return !!L.root?.isConnected; }
export function openLibrary(tab) {
  ensureLibraryCss();
  if (tab === 'games' || tab === 'levels') L.tab = tab; else L.tab = prefs().tab || 'levels';
  if (!isOpen()) {
    L.root = h('div', { class: 'tbl-root', role: 'dialog', 'aria-label': 'Library' });
    L.root.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); L.root.querySelector('.tbl-search')?.focus(); } });
    for (const ev of ['keyup', 'keypress', 'wheel']) L.root.addEventListener(ev, (e) => e.stopPropagation());
    L.root.addEventListener('pointerdown', (e) => { if (L.menu && !L.menu.contains(e.target)) closeMenu(); });
    (document.querySelector('#ui') || document.body).append(L.root);
    try { L.modal = openModal('library', { back: () => { if (L.menu) closeMenu(); else close(); }, close: () => close(true), el: L.root, kind: 'library' }); } catch (e) { L.modal = null; }
  }
  render();
  return api;
}
export function close(fromStack) {
  if (!isOpen()) return;
  closeMenu(); try { L.io?.disconnect(); } catch (e) {} L.io = null;
  if (!fromStack) { try { L.modal?.close(); } catch (e) {} }
  L.modal = null; const r = L.root; L.root = null; r.classList.add('out'); setTimeout(() => r.remove(), 140);
}
export function refresh() { if (isOpen()) render(); }
const api = { open: openLibrary, close: () => close(), refresh, isOpen, get tab() { return L.tab; } };
if (typeof window !== 'undefined') window.__tbLibrary = api;

// ---------------------------------------------------------------- render
function render() {
  const levels = S.listLevels(); const games = S.listGamesFull();
  const tabBtn = (id, label, n, ic) => h('button', { class: 'tbl-tab' + (L.tab === id ? ' on' : ''), role: 'tab', 'aria-selected': L.tab === id ? 'true' : 'false', 'data-tab': id, onclick: () => { L.tab = id; savePrefs({ tab: id }); render(); } }, h('span', { html: icon(ic, 17) }), label, h('i', {}, String(n)));
  const search = h('input', { class: 'tbl-search', type: 'search', placeholder: 'Search…', value: L.q, 'aria-label': 'Search' });
  search.addEventListener('input', () => { L.q = search.value; paintGrid(); });
  const sort = h('select', { class: 'tbl-select', 'aria-label': 'Sort' }, [['recent', 'Newest first'], ['name', 'Name A–Z'], ['size', 'Biggest first']].map(([v, t]) => h('option', { value: v, selected: L.sort === v || null }, t)));
  sort.addEventListener('change', () => { L.sort = sort.value; savePrefs({ sort: L.sort }); paintGrid(); });
  const top = h('div', { class: 'tbl-top' },
    h('div', { class: 'tbl-brand', html: icon('toybox', 22) + '<b>Library</b>' }),
    h('div', { class: 'tbl-tabs', role: 'tablist' }, tabBtn('levels', 'My levels', levels.length, 'land'), tabBtn('games', 'My games', games.length, 'game')),
    L.tab === 'games' ? h('button', { class: 'tbs-btn small' + (L.builtin ? ' primary' : ''), 'data-act': 'builtin', 'aria-pressed': L.builtin ? 'true' : 'false', title: 'Only the copies you made of built-in games', onclick: () => { L.builtin = !L.builtin; render(); } }, h('span', { html: icon('toybox', 14) }), 'Built-in') : null,
    h('div', { class: 'tbl-spacer' }), search, sort,
    h('button', { class: 'tbs-btn', 'data-act': 'import', onclick: () => openImport({}) }, h('span', { html: icon('import', 16) }), 'Import'),
    h('button', { class: 'tbs-btn', 'data-act': 'open-file', onclick: () => pickFile((f) => openImport({ file: f })) }, h('span', { html: icon('folder', 16) }), 'Open file'),
    h('button', { class: 'tbs-x', 'aria-label': 'Close library', title: 'Close (Esc)', html: icon('close', 18), onclick: () => close() }));
  const grid = h('div', { class: 'tbl-grid', role: 'list' });
  const main = h('div', { class: 'tbl-main' }, L.tab === 'levels' ? currentStrip() : null, grid);
  L.root.replaceChildren(top, main, foot());
  L.grid = grid; paintGrid();
}
function currentStrip() {
  const ed = window.app?.editor; const lvl = (() => { try { return ed?.store?.toJSON?.(); } catch (e) { return null; } })();
  if (!lvl?.parts?.length) return null;
  const inGame = boardRef()?.editingLevel?.();
  return h('div', { class: 'tbl-strip' }, h('span', { html: icon('pencil', 16) }), h('div', { class: 'tbl-strip-t' }, h('b', {}, 'In the editor now: ', `“${lvl.name}”`), h('small', {}, `${plural(lvl.parts.length, 'part')}${inGame ? ' · a level of the game on the Game Board' : ''}`)),
    h('button', { class: 'tbs-btn small', 'data-act': 'save-current', onclick: () => { const r = S.saveLevel(lvl.name, lvl, { replace: true }); shareToast(`Saved “${r.key}” in My levels`, r.persisted ? 'good' : 'info'); render(); } }, h('span', { html: icon('save', 14) }), 'Save here'),
    h('button', { class: 'tbs-btn small', onclick: () => openExport({ kind: 'level', level: lvl, capture: window.__tbShareCapture }) }, h('span', { html: icon('share', 14) }), 'Share'));
}
function sortList(list, kind) {
  const q = L.q.trim().toLowerCase();
  const out = q ? list.filter((x) => (kind === 'level' ? x.name : `${x.title} ${x.author || ''}`).toLowerCase().includes(q)) : list.slice();
  const name = (x) => (kind === 'level' ? x.name : x.title).toLowerCase();
  if (L.sort === 'name') out.sort((a, b) => name(a).localeCompare(name(b)));
  else if (L.sort === 'size') out.sort((a, b) => (kind === 'level' ? b.parts - a.parts : b.levels - a.levels) || b.savedAt - a.savedAt);
  else out.sort((a, b) => b.savedAt - a.savedAt);
  return out;
}
function paintGrid() {
  const grid = L.grid; if (!grid) return;
  try { L.io?.disconnect(); } catch (e) {}
  L.io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { L.io.unobserve(e.target); e.target.__paint?.(); } }, { root: L.root.querySelector('.tbl-main'), rootMargin: '200px' }) : null;
  const kind = L.tab === 'games' ? 'game' : 'level';
  const all = kind === 'game' ? S.listGamesFull() : S.listLevels();
  const list = sortList(kind === 'game' && L.builtin ? all.filter(builtinCopyOf) : all, kind);
  if (kind === 'game' && L.builtin && !list.length) { grid.replaceChildren(h('div', { class: 'tbl-empty' }, h('span', { html: icon('toybox', 34) }), h('b', {}, 'No copies of built-in games yet'), h('p', {}, 'On the main menu, Play > a game > Edit a copy makes your own version of a built-in game.'), h('button', { class: 'tbs-link', onclick: () => { L.builtin = false; render(); } }, 'Show all my games'))); return; }
  if (!all.length) { grid.replaceChildren(empty(kind)); return; }
  if (!list.length) { grid.replaceChildren(h('div', { class: 'tbl-empty' }, h('span', { html: icon('search', 34) }), h('b', {}, `Nothing matches “${L.q}”`), h('button', { class: 'tbs-link', onclick: () => { L.q = ''; render(); } }, 'Clear the search'))); return; }
  grid.replaceChildren(...list.map((x) => (kind === 'game' ? gameCard(x) : levelCard(x))));
}
function empty(kind) {
  return h('div', { class: 'tbl-empty' }, h('span', { html: icon(kind === 'game' ? 'game' : 'save', 40) }),
    h('b', {}, kind === 'game' ? 'No games yet' : 'No saved levels yet'),
    h('p', {}, kind === 'game' ? 'Start one on the Game Board, or import a game code or file a friend sent you.' : 'Save the level in the editor here, or import a level code or file a friend sent you.'),
    h('div', { class: 'tbs-row', style: { justifyContent: 'center' } },
      h('button', { class: 'tbs-btn primary', onclick: () => openImport({}) }, h('span', { html: icon('import', 16) }), 'Import a code or file'),
      kind === 'game' && boardRef() ? h('button', { class: 'tbs-btn', onclick: () => { close(); boardRef().openGameBoard?.(window.app?.editor, { view: 'library' }); } }, h('span', { html: icon('grid', 16) }), 'Open the Game Board') : null));
}
function thumbEl(paint, extra) {
  const el = h('div', { class: 'tbl-thumb' }, extra);
  el.__paint = () => { const u = paint(); if (u) el.style.backgroundImage = `url("${u}")`; };
  if (L.io) L.io.observe(el); else setTimeout(el.__paint, 0);
  return el;
}
function nameEl(text, onRename) {
  const b = h('b', { class: 'tbl-name', title: 'Click to rename', tabindex: '0', role: 'button' }, text);
  const go = () => {
    const inp = h('input', { class: 'tbl-rename', type: 'text', value: text, maxlength: 60, 'aria-label': 'New name' });
    b.replaceWith(inp); inp.focus(); inp.select(); let done = false;
    const end = (ok) => { if (done) return; done = true; const v = inp.value.trim(); if (ok && v && v !== text) { const r = onRename(v); if (r !== true) { shareToast(r || 'Could not rename it', 'info'); render(); return; } shareToast(`Renamed to “${v}”`, 'good'); render(); } else inp.replaceWith(b); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') end(true); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } });
    inp.addEventListener('blur', () => end(true));
  };
  b.addEventListener('click', go); b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); go(); } });
  return b;
}
const size = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
function levelCard(x) {
  const lvl = () => S.getLevel(x.key);
  const play = () => { const l = lvl(); if (l) playLevel(l); else shareToast('That save cannot be read', 'bad'); };
  const card = h('div', { class: 'tbl-card', role: 'listitem', 'data-key': x.key },
    thumbEl(() => { const l = x.level; return l ? levelThumb(l, { registry: reg(), key: 'lib:' + x.key + ':' + x.savedAt }) : ''; }, h('button', { class: 'tbl-play', 'aria-label': `Play ${x.name}`, html: icon('play', 26), onclick: play })),
    h('div', { class: 'tbl-meta' }, nameEl(x.name, (v) => { const r = S.renameLevel(x.key, v); return r.ok ? true : r.msg; }), h('small', {}, `${plural(x.parts, 'part')} · ${ago(x.savedAt) || 'saved'} · ${size(x.size)}`)),
    h('div', { class: 'tbl-acts' },
      h('button', { class: 'tbs-btn small go', 'data-act': 'play', onclick: play }, h('span', { html: icon('play', 14) }), 'Play'),
      h('button', { class: 'tbs-btn small', 'data-act': 'edit', onclick: () => { const l = lvl(); if (l && openLevelInEditor(l, 'Open ' + x.name)) shareToast(`Opened “${x.name}” (Ctrl+Z brings back what was there)`, 'good'); } }, h('span', { html: icon('pencil', 14) }), 'Edit'),
      h('button', { class: 'tbs-x tbl-more', title: 'Share: code or file', 'aria-label': 'Share', 'data-act': 'share', html: icon('share', 16), onclick: () => { const l = lvl(); if (l) openExport({ kind: 'level', level: l }); } }),
      h('button', { class: 'tbs-x tbl-more', 'aria-label': 'More', 'data-act': 'more', html: icon('more', 16), onclick: (e) => menu(e.currentTarget, [
        ['pencil', 'Rename', () => card.querySelector('.tbl-name')?.click()],
        ['duplicate', 'Duplicate', () => { const k = S.duplicateLevel(x.key); if (k) { shareToast(`Made “${k}”`, 'good'); render(); } }],
        S.listGamesFull().length ? ['flag', 'Add to a game…', () => addToGameMenu(e.target, lvl())] : null,
        ['trash', 'Delete', () => del(S.removeLevel(x.key)), 'danger'],
      ]) })));
  return card;
}
function gameCard(x) {
  const g0 = () => S.getGame(x.id);
  let full = null; const get = () => (full = full || g0());
  const play = () => { const g = get(); if (g) playGame(g); else shareToast('That game cannot be read', 'bad'); };
  const onBoard = boardRef()?.currentGame?.()?.id === x.id;
  const card = h('div', { class: 'tbl-card game' + (onBoard ? ' on' : ''), role: 'listitem', 'data-id': x.id },
    thumbEl(() => { const g = get(); if (!g) return ''; if (g.cover) return g.cover; const id = g.titleScreen?.bg || g.worlds[0]?.hub || g.worlds[0]?.levels[0]; const l = id ? gameLevel(g, id) : null; return l ? levelThumb(l, { registry: reg(), key: 'libg:' + x.id + ':' + x.savedAt }) : ''; },
      [h('div', { class: 'tbl-logo', style: (() => { const g = get(); return { color: hex(g?.titleScreen?.color ?? 0xffc61a) }; })() }, get()?.titleScreen?.logo || x.title), h('button', { class: 'tbl-play', 'aria-label': `Play ${x.title}`, html: icon('play', 26), onclick: play })]),
    h('div', { class: 'tbl-meta' }, nameEl(x.title, (v) => (S.renameGame(x.id, v) ? true : 'Could not rename it')),
      h('small', {}, `${plural(x.levels, 'level')}${x.author ? ' · by ' + x.author : ''} · ${ago(x.savedAt) || 'saved'}${onBoard ? ' · open on the Game Board' : ''}`)),
    h('div', { class: 'tbl-acts' },
      h('button', { class: 'tbs-btn small go', 'data-act': 'play', onclick: play }, h('span', { html: icon('play', 14) }), 'Play'),
      h('button', { class: 'tbs-btn small', 'data-act': 'board', onclick: () => openGameOnBoard(x.id) }, h('span', { html: icon('grid', 14) }), 'Board'),
      h('button', { class: 'tbs-x tbl-more', title: 'Share: code or file', 'aria-label': 'Share', 'data-act': 'share', html: icon('share', 16), onclick: () => { const g = get(); if (g) openExport({ kind: 'game', game: g }); } }),
      h('button', { class: 'tbs-x tbl-more', 'aria-label': 'More', 'data-act': 'more', html: icon('more', 16), onclick: (e) => menu(e.currentTarget, [
        ['pencil', 'Rename', () => card.querySelector('.tbl-name')?.click()],
        ['duplicate', 'Duplicate', () => { const id = S.duplicateGameById(x.id); if (id) { shareToast('Made a copy', 'good'); render(); } }],
        ['trash', 'Delete', () => del(S.removeGame(x.id)), 'danger'],
      ]) })));
  return card;
}
function del(token) {
  if (!token) return;
  render();
  shareToast(`Deleted “${token.name}”`, '', { action: 'Undo', onAction: () => { const r = S.restore(token); if (r.ok) { shareToast(`“${token.name}” is back`, 'good'); refresh(); } } });
}
function addToGameMenu(anchor, level) {
  if (!level) return;
  const games = S.listGamesFull();
  menu(anchor, games.slice(0, 12).map((g) => ['flag', g.title, () => { const r = addLevelIntoGame(g.id, level); shareToast(r.ok ? `Added “${level.name}” to ${r.title}` : 'Could not add it', r.ok ? 'good' : 'bad'); render(); }]));
}
function menu(anchor, items) {
  closeMenu();
  const m = h('div', { class: 'tbl-menu', role: 'menu' }, items.filter(Boolean).map(([ic, label, fn, cls]) => h('button', { class: 'tbl-mi ' + (cls || ''), role: 'menuitem', onclick: () => { closeMenu(); fn(); } }, h('span', { html: icon(ic, 15) }), label)));
  L.root.append(m); L.menu = m;
  const r = anchor.getBoundingClientRect(); const mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(innerWidth - mw - 8, r.right - mw)) + 'px';
  m.style.top = (r.bottom + mh + 8 > innerHeight ? r.top - mh - 6 : r.bottom + 6) + 'px';
  m.querySelector('button')?.focus();
}
function closeMenu() { L.menu?.remove(); L.menu = null; }
function foot() {
  const u = S.usage(); const tr = S.trash(); const full = u.reachable !== false && !S.canWrite();
  const bar = h('div', { class: 'tbl-meter', title: 'Browser storage used by Toybox' }, h('i', { style: { width: Math.round(u.frac * 100) + '%', background: u.frac > 0.85 ? '#ef5a5a' : u.frac > 0.6 ? '#ffb020' : '#52c76a' } }));
  return h('div', { class: 'tbl-foot' },
    full ? h('span', { class: 'tbs-chip bad', title: 'New saves only last until you close the page. Delete old saves, or download files (Share ▸ File) to keep your work.' }, 'Browser storage is full') : u.reachable === false ? h('span', { class: 'tbs-chip warn', title: 'This page cannot use browser storage: download files (Share ▸ File) to keep your work' }, 'Storage blocked: saves last until you close the page')
      : h('div', { class: 'tbl-store' }, bar, h('small', {}, `${size(u.used)} of about ${size(u.quota)} used`)),
    h('span', { class: 'tbs-hint', style: { margin: 0, flex: 1 } }, 'Tip: drop a .toybox file anywhere to import it.'),
    tr.length ? h('button', { class: 'tbs-btn small', 'data-act': 'trash', onclick: (e) => menu(e.currentTarget, tr.slice(0, 12).map((t) => ['undo', `Bring back “${t.name}” (${t.kind})`, () => { const r = S.restore(t); if (r.ok) { shareToast(`“${t.name}” is back`, 'good'); render(); } }])) }, h('span', { html: icon('trash', 14) }), `Recently deleted (${tr.length})`) : null);
}
