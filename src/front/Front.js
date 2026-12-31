// W5a-FRONT (V3_WAVE5 section 2): the play-first front end. Chunk assets/front.js (src/front/**, <= 150 KB). Boot paints the title
// from here before the editor, play.js or the meadow chunk are in (src/main.js); App.attachFront() hands it the App once that exists.
//   createFront() -> Front (one per page; window.__tbFront for QA)
//   front.show(screen = 'menu', { boot?, params? })   full-screen front end ('title' | 'menu' | 'games' | 'make' | 'school' | 'sets' |
//                                                     'settings' | 'credits' | 'firstrun' | 'copy'); the App calls it via showFront()
//   front.hide()                                     (App.hideFront('edit') also activates the editor)
//   front.openOverlay('settings', { onClose })       the same screen over a running level (pause card > Settings)
//   front.go(id, params) / back() / toast(text, kind) / screen (current id) / visible / overlay
// Screens are functions (front, params) -> { el, start?() -> element to focus, onTab?(dir), hints?, backdrop?: gameId | 'title',
// dispose?(), onBack?() -> true when handled } registered in SCREENS (this file, games.js, settings.js, firstrun.js).
// Input: one domNav (ui/hud/menunav.js: MenuNav timing, geometric focus, uiStack modal 'front', mouse hover) over the whole root.
// Keys reach it only while the front end is the TOP modal (a Controls panel, the Library or the Sticker Book opened from here own
// the keys while they are up). Esc is routed by uiStack to the top modal (back); Backspace is back too. Every other key is kept from
// the editor underneath while the full front end is up. Hints are glyph keycaps for the live bindings (two hands: IJKL / arrows).
// The front end hides itself when anything else takes the screen (a game, a level, the editor): see watch().
// Static imports: app-chunk modules only (the chunk must paint without meadow / editor / play); those load through import().
import { legacyHidden } from '../successor/curation.js';
import { ensureFrontCss } from './css.js';
import { h, ic, fillIcons, loadIcons, hex, plural } from './dom.js';
import { readFront, writeFront, schoolProgress, lsGet } from './store.js';
import { domNav, hintHTML, menuKbd } from '../ui/hud/menunav.js';
import { top as uiTop } from '../input/uiStack.js';
import { onGlyphChange } from '../input/glyphs.js';
import { FRANCHISES } from '../core/constants.js';
import { sfx } from '../audio/Sfx.js';
import { listBuiltinGames, loadBuiltinGame, isBuiltin, builtinEntry } from '../games/index.js';
import { loadGame, getLevel } from '../game/GameProject.js';
import { gameSelectScreen, copyScreen } from './games.js';
import { settingsScreen } from './settings.js';
import { titleDemos } from './attract.js';
import { firstRunScreen } from './firstrun.js';
import { hills } from './backdrop.js';
import { mirror } from '../ui/handheld/mirror.js';
import { picture } from '../ui/handheld/pane.js';

const LOGO = [['T', '#ff5a5a'], ['O', '#ffb21a'], ['Y', '#34c768'], ['B', '#2ec4b6'], ['O', '#4d8dff'], ['X', '#9b6bff']];
const FLAGSHIP = 'tb-unboxing', CAMP = 'tb-school';
export const DEFAULT_HINTS = [[['up', 'down', 'left', 'right'], 'move'], ['confirm', 'choose'], ['back', 'back']];
export const logoEl = (small) => h('h1', { class: 'tbf-logo tb-title-logo' + (small ? ' small' : ''), 'aria-label': 'Toybox' }, LOGO.map(([ch, c], i) => h('span', { style: { '--c': c, '--i': i } }, ch)));

let FRONT = null;
export function createFront() { return FRONT || (FRONT = new Front()); }

class Front {
  constructor() {
    ensureFrontCss();
    this.app = null; this.visible = false; this.overlay = false; this.stack = []; this.cur = null; this.nav = null; this.capture = null;
    this.bgKey = null; this.raf = 0;
    this.root = h('div', { class: 'tbf tbf-hidden', role: 'application', 'aria-label': 'Toybox' });
    this.dio = diorama(); this.veil = h('div', { class: 'tbf-veil' });
    this.stage = h('div', { class: 'tbf-stage' }); this.hints = h('div', { class: 'tbf-hints' });
    this.root.append(this.dio, this.veil, this.stage, this.hints);
    this.drawn = mirror(this.root, { under: (g, G, k) => { const a = this.overlay ? 0 : +getComputedStyle(this.dio).getPropertyValue('--shown') || 0; if (a <= 0) return; g.save(); g.globalAlpha = a; hills(g, G.W, G.H, k); g.restore(); } });
    this.root.addEventListener('click', (e) => { if (e.target.closest?.('button')) this.sound('confirm'); });
    for (const ev of ['pointerdown', 'wheel', 'contextmenu']) this.root.addEventListener(ev, (e) => e.stopPropagation()); // never reaches the editor canvas
    (document.getElementById('ui') || document.body).append(this.root);
    const onKey = (e) => {
      if (!this.visible || !this.nav) return;
      const t = uiTop(); if (!t || t.id !== 'front') return; // a panel opened from here (Controls, Library, Sticker Book) owns the keys
      if (e.type === 'keydown' && this.cur?.wake?.(e)) return;
      if (this.capture && this.capture(e)) { if (e.type === 'keyup') this.nav.onKey(e, false); e.preventDefault(); e.stopImmediatePropagation(); return; } // releases always reach the menu keys (no stuck key)
      if (this.nav.onKey(e, e.type === 'keydown')) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if ((!this.overlay || this.app?.mode === 'edit') && e.type === 'keydown' && !/^(Tab|F5|F11|F12)$/.test(e.code) && !e.ctrlKey && !e.metaKey) e.stopImmediatePropagation(); // no editor shortcut under the menus
    };
    addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true);
    onGlyphChange(() => { if (this.visible) this.paintHints(); });
    loadIcons().then(() => fillIcons(this.root));
    try { window.__tbFront = this; } catch (e) {}
  }
  get screen() { return this.stack[this.stack.length - 1]?.id || null; }
  attach(app) {
    this.app = app;
    if (this.visible && !this.overlay) { const k = this.bgKey; this.bgKey = null; this.setBackdrop(k || 'title'); }
  }
  sound(name) { const P = { move: [1.25, 0.32], confirm: [1.6, 0.5], back: [0.85, 0.42], error: [0.55, 0.45] }[name] || [1, 0.4]; try { sfx.unlock?.(); sfx.play('ui', { pitch: P[0], volume: P[1] }); } catch (e) {} }

  // ---------------------------------------------------------------- visibility
  show(screen = 'menu', o = {}) {
    this.closeOverlayState();
    picture.menu = true; this.root.classList.remove('tbf-hidden'); this.visible = true; this.bgKey = null;
    const fr = readFront();
    if (screen === 'title' || screen === 'menu') this.stack = [];
    else this.stack = [{ id: 'menu', params: {} }];
    if (screen === 'firstrun' && !this.stack.length) this.stack = [{ id: 'menu', params: {} }];
    this.firstRunPending = !fr.firstRun?.done;
    this.push(screen, o.params || {});
    this.ensureNav(); this.watch();
  }
  hide() {
    if (!this.visible) return;
    const wasOverlay = this.overlay, cb = this.onOverlayClose;
    picture.menu = false; this.visible = false; this.cur?.dispose?.(); this.cur = null; this.capture = null;
    this.root.classList.add('tbf-hidden'); this.stage.replaceChildren();
    this.nav?.stop(); this.nav = null; cancelAnimationFrame(this.raf); this.raf = 0;
    this.closeOverlayState();
    if (wasOverlay) { try { cb?.(); } catch (e) { console.error(e); } }
  }
  closeOverlayState() { this.overlay = false; this.onOverlayClose = null; this.root.classList.remove('overlay'); }
  // the same screens over a running level (pause card, the editor's Help, a rule that asks how you play). Back from the first screen closes it and calls o.onClose.
  openOverlay(screen = 'settings', o = {}) {
    if (this.visible && !this.overlay) { this.go(screen, o.params || {}); return this; }
    this.visible = true; this.overlay = true; this.onOverlayClose = o.onClose || null;
    this.root.classList.remove('tbf-hidden'); this.root.classList.add('overlay');
    this.stack = []; this.push(screen, o.params || {}); this.ensureNav();
    return this;
  }
  ensureNav() {
    if (this.nav) { this.nav.focus?.(this.startEl() || null, false); return; }
    this.nav = domNav(this.root, { id: 'front', pause: this.overlay, immediate: true, selector: 'button:not([disabled]),[data-nav]', start: () => this.startEl(), onBack: () => this.back(), onTab: (d) => this.cur?.onTab?.(d), onMove: () => this.sound('move') });
  }
  startEl() { try { return this.cur?.start?.() || this.stage.querySelector('[autofocus]') || this.stage.querySelector('button:not([disabled])'); } catch (e) { return null; } }
  // the front end steps aside when anything else takes the screen (a game, a level started by the Library, the editor); the CSS
  // diorama fades out once the live level backdrop is in
  watch() {
    cancelAnimationFrame(this.raf);
    const tick = () => {
      this.raf = 0; if (!this.visible || this.overlay) return;
      const a = this.app;
      if (a && (a.editor?.active || a.runner || (a.mode === 'play' && a.world && !a.front))) { const ed = a.editor?.active; this.hide(); if (ed) { try { a.editor.ui?.titleClosed?.(); } catch (e) {} } return; }
      this.root.classList.toggle('live', !!a?.frontBackdropLive?.());
      const f = this.nav?.current; if (f !== this.lastFocus) { this.lastFocus = f; try { this.cur?.onFocus?.(f); } catch (e) {} }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- screens
  push(id, params = {}) { this.stack.push({ id, params }); this.render(); }
  go(id, params = {}) { this.push(id, params); }
  replace(id, params = {}) { this.stack.pop(); this.push(id, params); }
  back() {
    if (this.cur?.onBack?.() === true) return;
    this.sound('back');
    if (this.stack.length > 1) { this.stack.pop(); this.render(); return; }
    if (this.overlay) { this.hide(); return; }
    if (this.screen === 'menu') { this.stack = [{ id: 'title', params: {} }]; this.render(); }
  }
  render() {
    const top = this.stack[this.stack.length - 1]; if (!top) return;
    try { this.cur?.dispose?.(); } catch (e) {}
    this.capture = null;
    const make = SCREENS[top.id] || SCREENS.menu;
    let sc;
    try { sc = make(this, top.params || {}); } catch (e) { console.error('[front] screen ' + top.id, e); sc = { el: h('div', { class: 'tbf-card narrow' }, h('b', {}, 'Something went wrong here.'), h('button', { class: 'tb-act', onclick: () => this.back() }, 'Back')) }; }
    this.cur = sc;
    this.stage.replaceChildren(h('div', { class: 'tbf-screen', 'data-screen': top.id }, sc.el));
    fillIcons(this.stage); this.paintHints();
    if (!this.overlay && sc.backdrop !== undefined) this.setBackdrop(sc.backdrop);
    if (this.nav) { const s = this.startEl(); if (s) this.nav.focus(s, false); }
  }
  rerender() { const keep = this.nav?.current; const top = this.stack[this.stack.length - 1]; if (!top) return; try { this.cur?.dispose?.(); } catch (e) {} const sc = SCREENS[top.id](this, top.params || {}); this.cur = sc; this.stage.firstChild?.replaceChildren(sc.el); fillIcons(this.stage); this.paintHints(); if (keep && !keep.isConnected) requestAnimationFrame(() => { const c = this.nav?.current; this.nav?.focus(c && c.isConnected ? c : this.startEl(), false); }); }
  paintHints() { try { this.hints.innerHTML = hintHTML(this.cur?.hints || DEFAULT_HINTS); } catch (e) { this.hints.textContent = ''; } }
  toast(text, kind = '', ms = 2600) {
    this.toastEl?.remove(); const el = (this.toastEl = h('div', { class: 'tbf-toast ' + kind, role: 'status' }, text)); this.root.append(el);
    setTimeout(() => { if (this.toastEl === el) { el.remove(); this.toastEl = null; } }, ms);
  }

  // ---------------------------------------------------------------- backdrop (the live diorama behind the menus)
  titleGameId() { const l = readFront().lastGame; return l && (isBuiltin(l) || loadGame(l)) ? l : FLAGSHIP; }
  setBackdrop(key) {
    if (!key || this.overlay) return;
    if (!this.app) { this.bgKey = key; return; }
    if (key === this.bgKey) return; this.bgKey = key;
    clearTimeout(this.bgT); this.bgT = setTimeout(() => this.loadBackdrop(key), this.app.frontBackdropLive?.() ? 350 : 0);
  }
  async loadBackdrop(key) {
    let level = null;
    try {
      const id = key === 'title' ? this.titleGameId() : key;
      const g = isBuiltin(id) ? await loadBuiltinGame(id) : loadGame(id);
      if (this.bgKey !== key || !this.visible) return;
      level = backdropLevel(g);
    } catch (e) { console.warn('[front] backdrop', e); }
    if (!level) { try { level = this.app.store.getLevel(); } catch (e) {} }
    if (this.bgKey === key && this.visible) this.app.frontBackdrop(level);
  }

  // ---------------------------------------------------------------- actions shared by screens
  whenApp() { return this.app ? Promise.resolve(this.app) : new Promise((res) => { const t = setInterval(() => { if (this.app) { clearInterval(t); res(this.app); } }, 50); }); }
  busy(text, p) { this.toast(text, '', 60000); const done = () => { this.toastEl?.remove(); this.toastEl = null; }; p.then(done, done); return p; }
  // play a game (built-in or the maker's) from the front end; leaving it comes back to Game Select
  playGame(id, o = {}) {
    const get = isBuiltin(id) ? loadBuiltinGame(id) : Promise.resolve(loadGame(id));
    return this.busy('Opening the toy box\u2026', Promise.all([get, this.whenApp()])).then(([g]) => {
      if (!g) { this.toast('That game could not be opened', 'bad'); return; }
      writeFront({ lastGame: id, lastPlayedAt: Date.now() });
      this.hide(); this.app.playGame(g, { toFront: o.back || 'games' });
    }, (e) => { console.error('[front] play', e); this.toast('That game could not start: ' + (e.message || e), 'bad', 4000); });
  }
  // a level from the front end (showcases, the Attic): leaving it comes back to `back`
  playLevel(level, back = 'sets') { this.whenApp().then((app) => { this.hide(); app.enterPlay({ level, toFront: back }); }); }
  // hand the screen to the editor, then run fn(editor, editorUI) once it is built
  toEditor(fn) {
    return this.whenApp().then((app) => {
      this.hide(); app.hideFront('edit');
      const ready = app.editor ? Promise.resolve(app.editor) : app.loadEditor();
      let pill = null; const t = setTimeout(() => { pill = h('div', { class: 'tb-loadpill', role: 'status' }, 'Opening the editor\u2026'); document.body.append(pill); }, 150);
      return ready.then((ed) => { clearTimeout(t); pill?.remove(); try { ed.ui?.titleClosed?.(); } catch (e) {} if (fn) setTimeout(() => { try { fn(ed, ed.ui); } catch (e) { console.error('[front] editor action', e); } }, 30); return ed; },
        (e) => { clearTimeout(t); pill?.remove(); console.error('[front] editor', e); });
    });
  }
  // Maker School (W5a-SCHOOL): globalThis.__tbSchool = { open({ track?, lesson? }), progress() -> {done, total} } once its chunk is in
  openSchool(o = {}) {
    return this.toEditor(() => {
      const S = globalThis.__tbSchool;
      if (S?.open) { try { S.open(o); return; } catch (e) { console.error('[front] school', e); } }
      try { window.app?.editor?.ui?.toast?.('Maker School lessons are being written: they will open from here.', 'info', 3600); } catch (e) {}
    });
  }
}

// ------------------------------------------------------------------ helpers
function diorama() {
  return h('div', { class: 'tbf-dio', 'aria-hidden': 'true' });
}
export function backdropLevel(g) {
  if (!g) return null;
  const id = (g.titleScreen?.bg && g.levels[g.titleScreen.bg] ? g.titleScreen.bg : null) || g.worlds?.[0]?.hub || g.worlds?.[0]?.levels?.[0] || Object.keys(g.levels || {})[0];
  return id ? getLevel(g, id) : null;
}
function autosaveInfo() {
  try { const s = lsGet('toybox.autosave'); if (!s) return null; const o = JSON.parse(s); const parts = Array.isArray(o?.parts) ? o.parts.length : Array.isArray(o?.p) ? o.p.length : 0; if (!parts) return null; return { name: o.name || o.n || 'My Level', parts }; } catch (e) { return null; }
}
const row = (cls, color, icon, title, sub, onclick, extra = {}) => h('button', { class: 'tbf-row ' + cls, style: { '--b': color }, onclick, ...extra }, h('span', { class: 'ico' }, ic(icon, 26)), h('span', { class: 'tx' }, h('b', {}, title), sub ? h('small', {}, sub) : null));
const head = (F, title, icon, extra) => h('div', { class: 'tbf-head' }, h('button', { class: 'tb-act tbf-back', onclick: () => F.back() }, ic('chevLeft', 18), 'Back'), h('h2', {}, ic(icon, 26), title), h('span', { class: 'sp' }), extra || null);
function ring(done, total, size = 44) {
  const r = size / 2 - 4, c = 2 * Math.PI * r, k = total ? Math.min(1, done / total) : 0;
  return h('span', { class: 'tbf-ring', html: `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="5"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(c * k).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg><b>${Math.round(k * 100)}%</b>` });
}
export function schoolInfo() {
  let p = null; try { p = globalThis.__tbSchool?.progress?.(); } catch (e) {}
  if (!p) p = schoolProgress();
  return { done: p.done || 0, total: p.total || 51 }; // 11 Hero Camp lessons + 34 Maker's Trail lessons + 6 tours (V3_WAVE5 3.1)
}

// ------------------------------------------------------------------ screens: title, main menu, Make, Maker School, Toy Sets, Credits
const SCREENS = {
  title(F) {
    const press = h('button', { class: 'tbf-press', autofocus: true, onclick: () => {
      if (F.firstRunPending) F.stack = [{ id: 'menu', params: {} }, { id: 'firstrun', params: {} }];
      else F.stack = [{ id: 'menu', params: {} }];
      F.render();
    } }, 'Press ', h('span', { html: hintKey('confirm') }), ' to start');
    const el = h('div', { class: 'tbf-title' }, logoEl(false), h('p', { class: 'tbf-tag' }, 'Make anything, play everything'), press);
    if (!F.root.querySelector('.tbf-version')) F.root.append(h('span', { class: 'tbf-version' }, 'Toybox Builder'));
    const demos = titleDemos(F);
    return { el, wake:demos.wake, start: () => press, hints: [], backdrop: 'title', dispose() { demos.dispose(); F.root.querySelector('.tbf-version')?.remove(); } };
  },
  menu(F) {
    const sc = schoolInfo(); const save = autosaveInfo(); const n = legacyHidden() ? 0 : listBuiltinGames().length;
    const tile = (cls, color, icon, title, sub, onclick, extra) => h('button', { class: 'tbf-tile ' + cls, style: { '--b': color }, onclick, 'data-tile': cls }, h('span', { class: 'ico' }, ic(icon, 34)), h('span', { class: 'tx' }, h('b', {}, title), h('small', {}, sub)), extra || null);
    const play = tile('play', '#ff8a1f', 'play', 'Play', n ? `${n} games on the shelf, and yours` : 'Your own games and levels', () => F.go('games'));
    const tiles = h('div', { class: 'tbf-tiles' },
      play,
      tile('make', '#34c768', 'place', 'Make', save ? `Continue “${save.name}”, start a level or a game` : 'Build a level or a whole game', () => F.go('make')),
      tile('school', '#4d8dff', 'sparkles', 'Maker School', sc.done ? `${sc.done} of ${sc.total} lessons done` : 'Learn to play, then learn to build', () => F.go('school'), sc.done ? ring(sc.done, sc.total) : null),
      legacyHidden() ? null : tile('sets', '#d9503f', 'toybox', 'Toy Sets', `${FRANCHISES.length} sets, the Attic and every showcase`, () => F.go('sets')),
      tile('settings', '#9b6bff', 'settings', 'Settings', 'Controls, camera, sound, display, data', () => F.go('settings')),
      tile('credits', '#2ec4b6', 'trophy', 'Credits', 'Who made Toybox, and how', () => F.go('credits')));
    const guide = h('button', { class: 'tbf-link', 'data-link': 'guide', onclick: () => F.toEditor((ed, ui) => ui.openWorlds?.('guide')) }, ic('map', 17), h('span', { class: 'gtx', html: guideText(guideSeen) }));
    fieldGuideCount(F, guide);
    const foot = h('div', { class: 'tbf-foot' }, guide,
      h('button', { class: 'tbf-link', 'data-link': 'stickers', onclick: () => import('../ui/hud/stickers.js').then((m) => m.openStickerBook({})).catch((e) => { console.error(e); F.toast('The Sticker Book could not open', 'bad'); }) }, ic('star', 17), 'Sticker Book'),
      h('button', { class: 'tbf-link', 'data-link': 'daily', onclick: () => F.toEditor((ed, ui) => import('../systems/boxgen.js').then((m) => m.playDailyBox(ui))) }, ic('dice', 17), 'Daily Box'));
    const el = h('div', { class: 'tbf-menu' }, logoEl(true), tiles, foot);
    return { el, start: () => play, backdrop: 'title', hints: [[['up', 'down', 'left', 'right'], 'move'], ['confirm', 'choose'], ['back', 'title']] };
  },
  make(F) {
    const save = autosaveInfo();
    const GB = () => { try { return window.__tbGameBoard || null; } catch (e) { return null; } };
    const fresh = () => F.toEditor((ed, ui) => { const had = ed.store.parts.length; ed.replaceLevel({ version: 1, name: 'My Level', settings: { sky: 'day', killY: -30, timeLimit: 0 }, parts: [] }, 'New level'); ui?.toast?.('Fresh start! Pick a part on the left and click to place it' + (had ? ' (Ctrl+Z brings your old level back)' : ''), 'good', had ? 3600 : 2600); });
    const rows = h('div', { class: 'tbf-rows' },
      row('primary', '#34c768', 'place', save ? `Continue “${save.name}”` : 'Start building', save ? `${plural(save.parts, 'part')}: right where you left it` : 'Open the editor with a starter level', () => F.toEditor(), { autofocus: true }),
      row('', '#4d8dff', 'newfile', '+ Level', 'One level of its own. You can turn it into a game later', fresh),
      row('', '#9b6bff', 'game', '+ Game', 'Levels that connect: doors between them, worlds, saves, an ending', () => F.toEditor((ed) => { const b = GB(); if (b?.openGameBoard) b.openGameBoard(ed, { view: 'library' }); })),
      row('', '#ff8a1f', 'folder', 'My Library', 'Every level and game you saved, imported or copied', () => F.toEditor(() => import('../ui/library/Library.js').then((m) => m.openLibrary('games')))));
    const el = h('div', { class: 'tbf-card narrow' }, head(F, 'Make', 'place'), rows);
    return { el, backdrop: 'title' };
  },
  school(F) {
    const sc = schoolInfo();
    const camp = builtinEntry(CAMP);
    const rows = h('div', { class: 'tbf-rows' },
      row('primary', '#52c76a', 'boots', 'Hero Camp', 'Play lessons: every move, in either control mode (about 3 minutes each)', () => F.playGame(CAMP, { back: 'school' }), { autofocus: true, 'data-wing': 'camp' }),
      row('', '#4d8dff', 'pencil', 'Maker’s Trail', 'Build lessons in the real editor: your own level is kept safe', () => F.openSchool({ wing: 'trail' }), { 'data-wing': 'trail' }),
      row('', '#ff8a1f', 'help', 'Take It Apart', 'Guided tours of built-in levels and their maker notes', () => F.openSchool({ wing: 'tours' }), { 'data-wing': 'tours' }));
    const el = h('div', { class: 'tbf-card narrow' }, head(F, 'Maker School', 'sparkles', h('small', {}, `${sc.done} of ${sc.total} done`)), h('p', { class: 'tbf-sub' }, camp ? camp.tagline + '. Nothing is locked behind lessons: skip any of them.' : 'Nothing is locked behind lessons: skip any of them.'), rows);
    return { el, backdrop: CAMP };
  },
  sets(F) {
    const withUi = (fn) => F.toEditor((ed, ui) => fn(ui, ed));
    // showcases are read through the editor (Worlds.js); a set's showcase plays without touching the level in the editor
    const playSet = (fr) => F.whenApp().then((app) => (app.editor ? Promise.resolve(app.editor) : app.loadEditor())).then((ed) => {
      const ui = ed.ui; const scs = [...(ui.specialShowcases?.() || []), ...(ui.showcases?.() || [])];
      const pick = fr === '*' ? (() => { const pool = scs.filter((s) => s.mode !== 'hubShowcase'); return pool[(Math.random() * pool.length) | 0]; })() : fr === 'attic' ? scs.find((s) => s.mode === 'hubShowcase') : scs.find((s) => s.franchise === fr && !s.mode) || scs.find((s) => s.franchise === fr);
      const lvl = pick ? (typeof pick.level === 'function' ? pick.level() : pick.level) : null;
      if (!lvl) { F.toast('That Toy Set has no showcase yet', 'bad'); return; }
      F.playLevel(structuredClone(lvl), 'sets');
    }, (e) => { console.error(e); F.toast('The showcases could not load', 'bad'); });
    const strip = h('div', { class: 'tbf-chips', style: { gap: '6px', justifyContent: 'center', margin: '4px 0 12px' } }, FRANCHISES.map((f) =>
      h('button', { class: 'tbf-btn', style: { '--c': hex(f.color), padding: '0 12px 0 5px', height: '38px' }, 'data-fr': f.id, title: f.blurb || '', onclick: () => playSet(f.id) },
        h('i', { style: { width: '28px', height: '28px', borderRadius: '9px', display: 'grid', placeItems: 'center', fontStyle: 'normal', color: '#fff', background: hex(f.color), boxShadow: 'inset 0 -3px 0 rgba(0,0,0,.2)' } }, (f.glyph || '?') + '\uFE0E'), f.label)));
    const rows = h('div', { class: 'tbf-rows two' },
      row('primary', '#d9503f', 'attic', 'Enter the Attic', 'A toy box for every Toy Set: walk in to play', () => playSet('attic'), { autofocus: true }),
      row('', '#f2a400', 'dice', 'Surprise me', 'A random showcase from any set', () => playSet('*')),
      row('', '#4d8dff', 'flag', 'All showcases', 'Browse every built-in level and open one in the editor', () => withUi((ui) => ui.openWorlds?.('showcase'))),
      row('', '#34c768', 'toybox', 'Part packs', 'Every Toy Set and the parts it brings to the editor', () => withUi((ui) => ui.openWorlds?.('worlds'))));
    const el = h('div', { class: 'tbf-card mid' }, head(F, 'Toy Sets & Showcases', 'toybox'), h('p', { class: 'tbf-sub' }, 'Pick a set to play its showcase level.'), strip, rows);
    return { el, backdrop: 'title' };
  },
  credits(F, p) {
    const games = listBuiltinGames();
    const roll = (sections, title) => {
      const inner = h('div', { class: 'in' }, h('p', { class: 'big' }, title), sections.map((s) => [h('h3', {}, s.title), ...(s.names || []).map((n) => h('p', {}, n))]), h('p', { class: 'big' }, 'Thanks for playing!'));
      const n = sections.reduce((a, s) => a + 1 + (s.names?.length || 0), 0); inner.style.setProperty('--dur', Math.max(18, n * 1.6) + 's');
      return h('div', { class: 'tbf-roll' }, inner);
    };
    let body;
    if (p.game) {
      const g = p.game;
      const secs = (g.credits?.sections || []).filter((s) => s && (s.title || s.names?.length));
      body = roll(secs.length ? secs : [{ title: 'Made by', names: [g.author || 'Toybox'] }, { title: 'Made with', names: ['The Toybox editor: the same one you have'] }], g.title);
    } else {
      body = roll([
        { title: 'Game design and building', names: ['The Toybox makers'] },
        { title: 'Toy Sets', names: FRANCHISES.map((f) => f.label) },
        { title: 'Built-in games', names: games.map((g) => g.title) },
        { title: 'Tools', names: ['three.js', 'Vite', 'A browser', 'A lot of playtesting'] },
        { title: 'Made with', names: ['The same editor you have: open any built-in level and press Edit a copy'] },
      ], 'TOYBOX');
    }
    const links = p.game ? null : h('div', { class: 'tbf-chips', style: { gap: '6px', marginTop: '12px', justifyContent: 'center' } }, h('span', { class: 'tbf-note', style: { width: '100%', textAlign: 'center' } }, 'Credits of each game:'),
      games.map((g) => h('button', { class: 'tbf-btn', 'data-credits': g.id, onclick: () => loadBuiltinGame(g.id).then((full) => F.go('credits', { game: full }), () => F.toast('That game could not load', 'bad')) }, g.title)));
    const el = h('div', { class: 'tbf-card mid' }, head(F, p.game ? p.game.title + ': credits' : 'Credits', 'trophy'), body, links);
    return { el, start: () => el.querySelector('.tbf-back'), backdrop: 'title' };
  },
  games: gameSelectScreen,
  copy: copyScreen,
  settings: settingsScreen,
  firstrun: firstRunScreen,
};
export function hintKey(action) { try { return menuKbd(action); } catch (e) { return 'Enter'; } }
// Field Guide n / total (needs the registry with the editor's part metadata and the collection; filled in when the editor is in)
// the count comes late: its place is kept from the start, so that nothing beside it moves
let guideSeen = null;
const guideText = (c) => `Field Guide <span class="n"${c ? '' : ' style="visibility:hidden"'}><b>${c ? c[0] : 0}</b>/${c ? c[1] : '0000'}</span>`;
function fieldGuideCount(F, btn) {
  F.whenApp().then((app) => app.editorReady || app.loadEditor()).then(async (ed) => {
    const P = await import('../editor/Palette.js'); const c = P.col?.(); let seen = 0, total = 0;
    for (const d of ed.registry.allDefs?.() || []) { if (d.hidden || !d.franchise) continue; total++; if (c?.isSeen?.(d.id)) seen++; }
    const t = btn.querySelector('.gtx'); if (t && total) t.innerHTML = guideText(guideSeen = [seen, total]);
  }).catch(() => {});
}
