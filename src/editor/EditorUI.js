import {Frustum,Matrix4} from 'three';
import { inForce } from './SystemsDisplays.js';
import {trialFor} from './tryPart.js';
import { CATEGORIES, SKIES } from '../core/constants.js';
import { shelfOf } from '../systems/rideGroups.js';
import { LevelStore } from '../core/LevelStore.js';
import { exportLevel as shareExportLevel, LONG_CODE } from '../core/share/index.js';
import { installShare, levelAlone, openLevelExport, openImportDialog, openLibrary, downloadLevelFile, openAddToGame, checkShareLink as shareCheckLink } from './share/install.js';
import { paletteMethods, isLocked, lockInfo, unlockAllOn, hex, glyph } from './Palette.js';
import { worldsMethods } from './Worlds.js';
import { getFranchise } from '../core/constants.js';
import './editor2.css';
import { icon } from './icons.js';
import { glyphText } from '../input/glyphs.js';
// P2: descriptions may name controls as key tokens ('{attack}', '{action}'): show them as the player's own keys
const descHTML = (s) => { try { return glyphText(esc(s)); } catch (e) { return esc(s); } };
import { h, esc, kbdHtml, Tooltip, Toasts, Modal, keysHtml, markHtml, popMenu, closeMenus, menuOpen, isTyping } from './dom.js';
import { getItem, setItem, readSlots, saveSlot, deleteSlot } from './Storage.js';
import { renderProps, humanKey } from './PropsPanel.js';
import { Minimap } from './Minimap.js';
import { GRID_SIZES } from './Editor.js';
import { titleMethods } from './TitleScreen.js';
import { openBuddy } from './Buddy.js';
import { openAchievementsMenu } from './achievements/AchievementsMenu.js';
import { setLegacyFilter } from './tools/registry.js';
import { legacyHidden } from '../successor/curation.js';
setLegacyFilter(legacyHidden);
import { fmtM } from './placing.js';
import { listSelectionActions, onSelectionActionsChange, registerTool, listTools, getTool, onToolsChange, registerCommand, listCommands, getCommand, onCommandsChange, runCommand, cmdEnabled, cmdChecked, matchScore, shortcutRows, keyConflicts } from './tools/registry.js';
import { uncoupleSelection, canUncoupleSelection, fitSelection, canFitSelection } from './uncoupleGravity.js';
import { registerPanel, listPanels, getPanel, onPanelsChange, panelVisible, panelBadge } from './panels/registry.js';
import { partGroups } from '../core/LevelStore.js';
import { hasFixedSizes } from '../parts/sizes.js';
import { listGames } from '../game/GameProject.js';
import { openMusicRoom } from './MusicRoom.js';
import { openMovesMenu } from './moves/MovesMenu.js';
import { openWeaponsMenu } from './weapons/WeaponsMenu.js';
import { openWardrobeMenu } from './wardrobe/WardrobeMenu.js';
import { openGameBoard, makeLevelAGame } from './game/GameBoard.js';

// Stream F. All editor DOM: top bar, palette, property panel host, status bar, coach card, modals, toasts.
export const CAT_STYLE = {
  land: { color: '#3fb950', bg: '#e3f8e6', icon: 'land' }, water: { color: '#1fa2f0', bg: '#e0f3ff', icon: 'water' },
  items: { color: '#e5a000', bg: '#fff4d6', icon: 'items' }, powerups: { color: '#e9559b', bg: '#ffe6f2', icon: 'powerups' },
  enemies: { color: '#ef4b4b', bg: '#ffe6e6', icon: 'enemies' }, contraptions: { color: '#8a5cf6', bg: '#efe8ff', icon: 'contraptions' },
  obstacles: { color: '#f07a1a', bg: '#ffeedd', icon: 'obstacles' }, karts: { color: '#16a99c', bg: '#dcf7f3', icon: 'vehicles' },
  gear: { color: '#d0433b', bg: '#ffe7e2', icon: 'gear' }, spells: { color: '#8f4fe0', bg: '#f1e6ff', icon: 'spells' },
  sports: { color: '#2b9a4a', bg: '#e1f6e3', icon: 'sports' }, rides: { color: '#b0713a', bg: '#f8eadb', icon: 'mounts' },
  characters: { color: '#d9587a', bg: '#ffe6ee', icon: 'characters' }, logic: { color: '#3f6fd8', bg: '#e4ecff', icon: 'logic' },
};
CAT_STYLE.favs = { color: '#f0a500', bg: '#fff4d6', icon: 'starFill' };
CAT_STYLE.templates = { color: '#e9559b', bg: '#ffe6f2', icon: 'template' };
CAT_STYLE.stamps = { color: '#ff8a1f', bg: '#fff0e0', icon: 'stamp' };
export const catStyle = (id) => CAT_STYLE[id] || { color: '#4d8dff', bg: '#e8f0ff', icon: 'place' };
const CAT_TIPS = {
  land: 'Point at the top of a part to stack on it; parts rest on slopes and hills automatically. Resizable parts stretch with the Size gizmo (3).',
  water: 'Stretch water with the Size gizmo to make lakes. The hero swims in it; boats and fish need it.',
  items: 'Collectibles float where you put them. A Goal Star lets you win.',
  powerups: 'Touch to gain an ability. You can also give the hero a starting powerup in Level settings.',
  enemies: 'Most enemies can be stomped. Give them some flat ground to walk on.',
  contraptions: 'Switches and doors on the same channel letter are linked. Moving parts show their path when selected.',
  obstacles: 'Hazards hurt the hero, so leave a safe path (and maybe a heart).',
  karts: 'For racing. Walk up to one and press {action} to get in. Drive into a Garage Bay to change it.',
  gear: 'Weapons & tools: the hero picks them up and can carry three: one in each hand and one on the back. Two if one of them takes both hands. Level settings has starting gear and the Weapons window.',
  spells: 'Spell cards add a spell to the hero\'s deck (up to 5). Picking up a duplicate levels it up.',
  sports: 'Balls and goals: kick or throw balls into goals to score. Add a Score objective in Level settings.',
  rides: 'For platforming and adventure. Each ride moves in its own way, so build the level around what it can do. Walk up to one and press {action} to get on.',
  characters: 'Every level needs Lad: he begins where he stands. Townsfolk chat, hand out quests and run shops. Select one to edit its lines, quest and what it wants.',
  logic: 'Gates, timers, sensors, cutscene cameras and enemy waves. Wire them up with channel letters: an output channel drives every input on the same letter.',
  templates: 'Places a whole group at once. Press R to rotate before placing; one Ctrl+Z removes the whole group.',
  stamps: 'Blueprint stamps place a whole group at once (one Ctrl+Z removes it). Make your own: select parts and press Save as stamp (Ctrl+Shift+S).',
};
// built-in tools (Editor.js implements them). "path" is shown as the Line brush: "path" always means motion now (editor_ux.md 3.2)
export const TOOL_INFO = {
  select: { label: 'Select', key: 'V', icon: 'select', color: '#4d8dff', tip: 'Select, move and resize parts', keywords: 'pick move gizmo arrow' },
  place: { label: 'Place', key: 'B', icon: 'place', color: '#34c768', tip: 'Click to place the picked part; drag for a row', keywords: 'build add put stamp' },
  paint: { label: 'Paint', key: 'N', icon: 'paint', color: '#9b6bff', tip: 'Drag to fill an area with the picked part', keywords: 'fill area floor' },
  path: { label: 'Line brush', key: 'L', icon: 'line', color: '#16a99c', tip: 'Click points: copies of the picked part follow the curve', keywords: 'path curve fence coins row line' },
  scatter: { label: 'Scatter', key: 'K', icon: 'scatter', color: '#c05cf0', tip: 'Drag to sprinkle a random mix of parts', keywords: 'trees rocks flowers random spray' },
  erase: { label: 'Erase', key: 'X', icon: 'erase', color: '#ff5a5a', tip: 'Click or drag over parts to remove them', keywords: 'delete remove rubber eraser' },
};
export const SKY_INFO = { day: { label: 'Day', icon: 'sun', bg: 'linear-gradient(180deg,#5ab8ff,#a8e0ff)' }, sunset: { label: 'Sunset', icon: 'sunset', bg: 'linear-gradient(180deg,#ff8a5c,#ffcf6e)' },
  night: { label: 'Night', icon: 'moon', bg: 'linear-gradient(180deg,#27306b,#5a4ea6)' }, space: { label: 'Space', icon: 'space', bg: 'linear-gradient(180deg,#05071a,#1f2a5c)' },
  nebula: { label: 'Nebula', icon: 'nebula', bg: 'linear-gradient(160deg,#3a1460,#c2477f 60%,#ff9a6b)' }, neon: { label: 'Neon', icon: 'neon', bg: 'linear-gradient(180deg,#14072b,#ff2fa8 120%)' },
  storm: { label: 'Storm', icon: 'storm', bg: 'linear-gradient(180deg,#3b4658,#7c8aa0)' }, undersea: { label: 'Undersea', icon: 'undersea', bg: 'linear-gradient(180deg,#0f6f8f,#29b6c8)' } };
const COACH_KEY = 'toybox.coach.v1';

export class EditorUI {
  constructor(ed, uiRoot) {
    this.ed = ed; this.uiRoot = uiRoot || document.body;
    this.root = h('div', { class: 'tb-editor tb-hidden' }); this.uiRoot.append(this.root);
    this.tooltip = new Tooltip(this.uiRoot); this.modal = new Modal(this.uiRoot); this.toasts = new Toasts(this.root);
    this.cat = 'land'; this.search = ''; this.paletteDrag = null; this.hoverDef = null;
    // never leave focus on a clicked button (Space/Enter would re-trigger it while building)
    this.uiRoot.addEventListener('click', (e) => { const b = e.target.closest?.('button'); if (b) setTimeout(() => b.blur(), 0); });
    this.tq = []; this.tRaf = 0; this.pumpThumbs = this.pumpThumbs.bind(this);
    this.buildTopbar(); this.buildToolRail(); this.buildPalette(); this.buildProps(); this.buildStatus(); this.buildOverlays();
    this.minimap = new Minimap(ed, this.root, (c) => catStyle(c).color);
    this.registerBuiltinCommands(); this.buildRegistered(); this.buildSmallScreenNotice(); this.installShellKeys();
    // QA / dev handle (dev/qa/v2_shell*.mjs register stand-in tools and panels through it; streams import the registries directly)
    try { globalThis.__tbShell = { ui: this, registerTool, registerPanel, registerCommand, listCommands, listTools, listPanels, shortcutRows, keyConflicts, matchScore }; } catch (e) {}
    for (const ev of ['added', 'removed', 'changed', 'reset', 'settings']) ed.store.on(ev, () => { this.setSaved(false); this.scheduleBudget(); this.refreshCrumb(); });
    this.refreshCrumb();
    onCommandsChange(() => { this.renderTopbarExtras(); this.layoutTopbar(); });
    try { this.topbarRO = new ResizeObserver(() => this.layoutTopbar()); this.topbarRO.observe(this.topbar); } catch (e) { addEventListener('resize', () => this.layoutTopbar()); }
    ed.autosave.onFlush = () => this.setSaved(true);
    ed.autosave.onFail = () => this.toast('Autosave failed: browser storage is full. Use Share → Copy code (or delete old saves) so you do not lose this level.', 'bad', 7000);
    // first category that has parts
    const cats = ed.registry.byCategory?.() || []; const first = cats.find((c) => c.defs.length); if (first) this.cat = first.id;
    this.refreshAll();
    let seen = false; try { seen = getItem(COACH_KEY) === '1'; } catch (e) {}
    const title = this.titleWillShow();
    if (!seen) { if (title) this.coachAfterTitle = true; else this.showCoach(); }
    if (title) this.showTitle(); // W4 home screen (TitleScreen.js)
    setTimeout(() => this.checkShareLink(), 400);
    // W5a-SCHOOL: Maker School (chunk school.js) on idle: Wing C help, Help > Maker School, resume of a lesson left half done
    if (!document.__qaStub) setTimeout(() => { import('../school/index.js').then((m) => m.installSchool(this.ed)).catch((e) => console.warn('[school] load', e)); }, 700);
    addEventListener('hashchange', () => { if (this.ed.active) this.checkShareLink(); });
  }
  show(v) {
    this.root.classList.toggle('tb-hidden', !v);
    if (!v) { this.modal.close(); this.tooltip.hide(); this.closeTitle?.(); this.closeCmdk?.(); closeMenus(); return; }
    requestAnimationFrame(() => { this.layoutTopbar(); this.syncPanelTabs?.(); });
  }
  toast(t, kind, ms) { this.toasts.show(t, kind, ms); }

  // ---------------- top bar ----------------
  btn(name, label, tip, key, onclick, cls = '') {
    return h('button', { class: 'tb-btn ' + cls, 'data-tip': tip, 'data-key': key, onclick }, h('span', { html: icon(name, 22) }), h('span', { class: 'tb-lbl' }, label));
  }
  // Top bar (editor_ux.md 3.1): [Menu] [game > level name] | undo redo | snap layer sky ... [Level | modes] ... [registered] [Search] [?] [More] [Test here] [Play].
  // Everything that does not fit at the current width moves into the "More" overflow menu (lowest priority first); nothing ever pushes Play off.
  buildTopbar() {
    const ed = this.ed;
    this.menuBtn = h('button', { class: 'tb-menubtn', 'data-tip': 'Menu', 'data-sub': 'New, open, save, share, browse, panels and help', 'aria-haspopup': 'menu', html: icon('menu', 22), onclick: (e) => { e.stopPropagation(); this.toggleMainMenu(); } });
    this.nameInput = h('input', { type: 'text', maxlength: 60, spellcheck: 'false', 'aria-label': 'Level name',
      onchange: (e) => ed.setName(e.target.value), onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.target.value = ed.store.getLevel().name; e.target.blur(); } } });
    this.crumbGame = h('button', { class: 'tb-crumb-game tb-hidden', 'data-tip': 'Game', 'data-sub': 'The game this level belongs to', onclick: () => this.openGameCrumb() });
    const name = h('label', { class: 'tb-name', 'data-tip': 'Level name', 'data-sub': 'Click to rename' }, this.nameInput, h('span', { html: icon('pencil', 15) }));
    this.crumb = h('div', { class: 'tb-crumb' }, this.crumbGame, name);
    this.undoBtn = this.ibtn('undo', 'Undo', 'Ctrl Z', () => ed.undo());
    this.redoBtn = this.ibtn('redo', 'Redo', 'Ctrl Y', () => ed.redo());
    this.snapBtn = this.btn('magnet', 'Snap', 'Snap to grid on/off', 'G', () => ed.toggleSnap(), 'tb-snap');
    this.snapCaret = h('button', { class: 'tb-snapcaret', 'data-tip': 'Grid size & snap axes', html: icon('caret', 16), onclick: (e) => { e.stopPropagation(); this.toggleSnapPop(); } });
    const snapWrap = h('div', { class: 'tb-snapwrap' }, this.snapBtn, this.snapCaret);
    // the slice: the yellow grid new pieces go on. Click the number to type any height
    this.layerVal = h('b', {}, '0.0 m');
    const sliceVal = h('div', { class: 'tb-layer-val', role: 'button', tabindex: '0', 'aria-label': 'Slice height: click to type one', onclick: () => this.editSlice(sliceVal), onkeydown: (e) => { if (e.target === sliceVal && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); this.editSlice(sliceVal); } } }, h('small', {}, 'Slice'), this.layerVal);
    const layer = h('div', { class: 'tb-layer', 'data-tip': 'Slice (the height you build on)', 'data-sub': 'New pieces go here when nothing is under the pointer; hold Alt to stay on it. Shift + [ ] moves it freely, Alt + [ ] five steps. Click the number to type a height.', 'data-key': '[ ]' },
      sliceVal,
      h('div', { class: 'tb-layer-btns' }, h('button', { class: 'tb-mini', 'data-tip': 'Slice up', 'data-key': ']', html: icon('up', 15), onclick: () => ed.stepSlice(1) }), h('button', { class: 'tb-mini', 'data-tip': 'Slice down', 'data-key': '[', html: icon('down', 15), onclick: () => ed.stepSlice(-1) })));
    this.skyBtns = {};
    this.skyBtn = h('button', { class: 'tb-skybtn', 'data-tip': 'Sky', 'data-sub': 'Pick from 8 skies (also in Level settings)', onclick: (e) => { e.stopPropagation(); this.toggleSkyPop(); } });
    const sky = h('div', { class: 'tb-sky tb-sky2' }, this.skyBtn);
    this.modeSwitch = h('div', { class: 'tb-modes tb-hidden', role: 'tablist', 'aria-label': 'Workspace' });
    this.extrasEl = h('div', { class: 'tb-extras' });
    this.searchBtn = h('button', { class: 'tb-searchbtn', 'data-tip': 'Find anything', 'data-sub': 'Tools, actions, parts, settings, panels, levels and help in one search', 'data-key': 'Ctrl K', onclick: () => this.openCmdk() },
      h('span', { html: icon('search', 18) }), h('span', { class: 'tb-lbl' }, 'Find anything…'), h('span', { class: 'tb-searchkeys', html: '<kbd>Ctrl</kbd><kbd>K</kbd>' }));
    this.helpBtn = this.ibtn('help', 'Help & shortcuts', '?', () => this.openHelp());
    this.moreBtn = h('button', { class: 'tb-morebtn tb-hidden', 'data-tip': 'More', 'data-sub': 'Controls that do not fit at this window size', 'aria-haspopup': 'menu', html: icon('more', 22), onclick: (e) => { e.stopPropagation(); this.toggleOverflowMenu(); } });
    this.testBtn = h('button', { class: 'tb-testhere', 'data-tip': 'Test from here', 'data-sub': 'Play starting at the green pin (the middle of your view)', 'data-key': 'Shift P',
      onmouseenter: () => ed.scene3d.setSpawnMarker(ed.spawnPoint()), onmouseleave: () => ed.scene3d.setSpawnMarker(null), onclick: () => ed.playFromHere() },
    h('span', { html: icon('testhere', 22) }), h('span', { class: 'tb-lbl' }, 'Test here'));
    const play = h('button', { class: 'tb-play', 'data-tip': 'Play your level', 'data-key': 'P', onclick: () => ed.play() }, h('span', { html: icon('play', 24) }), 'Play');
    play.dataset.tb = 'cmd:play.play'; this.testBtn.dataset.tb = 'cmd:play.here'; // W5a-SCHOOL S1 anchors
    this.topbar = h('div', { class: 'tb-topbar tb-topbar3' },
      this.menuBtn, this.crumb, h('div', { class: 'tb-sep' }), this.undoBtn, this.redoBtn, h('div', { class: 'tb-sep tb-ov-sep' }),
      snapWrap, layer, sky, h('div', { class: 'tb-spacer' }), this.modeSwitch, h('div', { class: 'tb-spacer' }),
      this.extrasEl, this.searchBtn, this.helpBtn, this.moreBtn, this.testBtn, play);
    // overflow candidates: [element, priority (lower hides first), menu items when hidden]
    this.overflow = [
      { el: sky, prio: 10, items: () => [{ label: 'Sky…', icon: 'sun', sub: SKY_INFO[inForce(ed.store.getLevel()).sky]?.label || 'Day', run: () => this.toggleSkyPop(this.moreBtn) }] },
      { el: layer, prio: 20, items: () => [{ label: 'Slice up', icon: 'up', keys: ']', sub: fmtM(ed.layerY) + ' m now', run: () => ed.stepSlice(1) }, { label: 'Slice down', icon: 'down', keys: '[', run: () => ed.stepSlice(-1) }] },
      { el: this.helpBtn, prio: 30, items: () => [{ label: 'Help & shortcuts', icon: 'help', keys: '? / F1', run: () => this.openHelp() }] },
      { el: snapWrap, prio: 40, items: () => [{ label: ed.snap ? 'Snap to grid: on' : 'Snap to grid: off', icon: 'magnet', keys: 'G', checked: ed.snap, run: () => ed.toggleSnap() }, { label: 'Grid size & axes…', icon: 'grid', run: () => this.toggleSnapPop(this.moreBtn) }] },
      { el: this.searchBtn, prio: 50, items: () => [{ label: 'Find anything…', icon: 'search', keys: 'Ctrl K / /', run: () => this.openCmdk() }] },
    ];
    this.root.append(this.topbar);
  }
  ibtn(name, tip, key, onclick, cls = '') { return h('button', { class: 'tb-ibtn ' + cls, 'data-tip': tip, 'data-key': key, 'aria-label': tip, onclick, html: icon(name, 22) }); }
  // registered commands with topbar:{priority, label} -> buttons in the right zone (before Find)
  renderTopbarExtras() {
    const cmds = listCommands((c) => c.topbar);
    this.extraBtns = cmds.map((c) => {
      const tb = typeof c.topbar === 'object' ? c.topbar : {};
      const b = h('button', { class: 'tb-xbtn' + (cmdChecked(c, this.ed) ? ' on' : ''), 'data-cmd': c.id, 'data-tip': c.label, 'data-sub': c.tip || undefined, 'data-key': c.keys || undefined, disabled: !cmdEnabled(c, this.ed),
        onclick: () => { runCommand(c, this.ed, this); this.refreshTopbarExtras(); } }, h('span', { html: icon(c.icon || 'sparkle', 20) }), h('span', { class: 'tb-lbl' }, tb.label || c.label));
      b._cmd = c; return { el: b, prio: tb.priority ?? 45, extra: true, items: () => [{ label: c.label, icon: c.icon, keys: c.keys, checked: cmdChecked(c, this.ed), disabled: !cmdEnabled(c, this.ed), run: () => runCommand(c, this.ed, this) }] };
    });
    this.extrasEl.replaceChildren(...this.extraBtns.map((x) => x.el));
  }
  refreshTopbarExtras() { for (const x of this.extraBtns || []) { const c = x.el._cmd; x.el.classList.toggle('on', cmdChecked(c, this.ed)); x.el.disabled = !cmdEnabled(c, this.ed); } }
  // hide the lowest-priority items until the bar fits; they reappear in the More menu
  layoutTopbar() {
    const tb = this.topbar; if (!tb || !tb.isConnected || this.root.classList.contains('tb-hidden')) { this._layoutPending = true; return; }
    this._layoutPending = false;
    const cands = [...this.overflow, ...(this.extraBtns || [])].sort((a, b) => a.prio - b.prio);
    for (const c of cands) c.el.classList.remove('tb-ov-hidden');
    tb.classList.remove('tb-tight');
    const over = () => tb.scrollWidth > tb.clientWidth + 1;
    if (over()) tb.classList.add('tb-tight'); // first squeeze labels, then move things into More
    const hidden = [];
    for (const c of cands) { if (!over()) break; c.el.classList.add('tb-ov-hidden'); hidden.push(c); }
    this.ovHidden = hidden;
    this.moreBtn.classList.toggle('tb-hidden', !hidden.length);
    if (hidden.length && over()) { const c = cands.find((x) => !hidden.includes(x)); if (c) { c.el.classList.add('tb-ov-hidden'); hidden.push(c); } }
  }
  toggleOverflowMenu() {
    if (menuOpen() && this._menuKind === 'more') { closeMenus(); return; }
    const items = (this.ovHidden || []).slice().sort((a, b) => b.prio - a.prio).flatMap((c) => c.items());
    if (!items.length || !this.moreBtn.offsetParent) return;
    this._menuKind = 'more';
    popMenu(this.uiRoot, this.moreBtn, [{ title: 'More', items }], { align: 'right', width: 260, onClose: () => { this._menuKind = null; } });
  }
  // game breadcrumb (editor_ux.md 3.1): shown while a game is being edited (ed.editingGame)
  // Level / Game switch: with a game open the crumb is "<game> >" (opens the Game Board); without one it offers "Make this a game"
  refreshCrumb() {
    const g = this.ed.editingGame;
    this.crumbGame.classList.remove('tb-hidden'); this.crumbGame.classList.toggle('tb-crumb-make', !g);
    this.crumbGame.dataset.tip = g ? 'Game' : 'Make this a game'; this.crumbGame.dataset.sub = g ? 'The game this level belongs to: open the Game Board' : 'Turn this level into a game with a title screen, worlds and save files';
    this.crumbGame.innerHTML = g ? icon('game', 16) + `<span>${esc(g.title || 'My Game')}</span>` + icon('chevRight', 14) : icon('game', 16) + '<span class="tb-crumb-plus">+</span>';
  }
  openGameCrumb() {
    if (!this.ed.editingGame) { try { makeLevelAGame(this.ed); return; } catch (e) { console.warn('[EditorUI] make a game', e); } }
    try { openGameBoard(this.ed); return; } catch (e) { console.warn('[EditorUI] game board', e); }
    const gm = listPanels('mode').find((p) => /game/i.test(p.id)) || getPanel('game'); if (gm) { this.openPanel(gm.id); return; }
    const c = getCommand('game.open') || getCommand('game.board'); if (c) runCommand(c, this.ed, this);
  }
  // ---------------- tool rail (editor_ux.md 3.2): vertical, left edge, icon + key letter; built-ins then registered tools by group ----------------
  buildToolRail() {
    this.toolBtns = {}; this.customToolBtns = {};
    this.toolRail = h('div', { class: 'tb-toolrail', role: 'toolbar', 'aria-label': 'Tools', 'aria-orientation': 'vertical' });
    this.toolModes = h('div', { class: 'tb-toolmodes tb-hidden', role: 'toolbar', 'aria-label': 'Tool options' });
    this.root.append(this.toolRail, this.toolModes);
    this.renderToolButtons(false);
  }
  railBtn(id, t) {
    const b = h('button', { class: 'tb-railbtn', 'data-tool': id, 'data-tip': t.label, 'data-sub': t.tip || undefined, 'data-key': t.key || t.keyLabel || undefined, 'data-tip-side': 'right', 'aria-label': t.label,
      style: { '--tc': t.color || '#4d8dff' }, onclick: () => this.ed.setTool(id) },
    h('span', { html: icon(t.icon || 'place', 22) }), (t.key || t.keyLabel) ? h('i', {}, t.key || t.keyLabel) : null);
    b.dataset.tb = 'tool:' + id; // W5a-SCHOOL S1 anchor
    return b;
  }
  renderToolButtons(refresh = true) {
    const ed = this.ed;
    const groups = new Map([['build', Object.entries(TOOL_INFO).map(([id, t]) => [id, t, true])]]);
    for (const t of listTools()) { if (t.rail === false) continue; const g = t.group || 'shape'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push([t.id, t, false]); }
    const kids = []; this.toolBtns = {}; this.customToolBtns = {};
    for (const [g, list] of groups) {
      if (!list.length) continue;
      if (kids.length) kids.push(h('div', { class: 'tb-railsep' }));
      for (const [id, t, builtin] of list) { const b = this.railBtn(id, t); (builtin ? this.toolBtns : this.customToolBtns)[id] = b; kids.push(b); }
    }
    this.toolRail.replaceChildren(...kids);
    this.root.classList.toggle('tb-rail-long', kids.length > 13);
    if (ed.tool && !TOOL_INFO[ed.tool] && !getTool(ed.tool)) ed.tool = 'select';
    if (refresh) this.refreshTools();
  }
  // sub-mode chips of the active registered tool (tool.modes / tool.mode(ed) / tool.setMode(id, ed)), at the top of the view
  refreshToolModes() {
    const ed = this.ed, t = TOOL_INFO[ed.tool] ? null : getTool(ed.tool);
    const modes = t && Array.isArray(t.modes) ? t.modes : null;
    this.toolModes.classList.toggle('tb-hidden', !modes?.length); this.root.classList.toggle('tb-modes-on', !!modes?.length);
    if (!modes?.length) { this._modesKey = ''; return; }
    let cur = null; try { cur = t.mode?.(ed) ?? null; } catch (e) {}
    const key = t.id + '|' + modes.map((m) => m.id).join(',') + '|' + cur;
    if (key === this._modesKey) return; this._modesKey = key;
    this.toolModes.style.setProperty('--tc', t.color || '#4d8dff');
    this.toolModes.replaceChildren(h('span', { class: 'tb-toolmodes-lbl', html: icon(t.icon || 'place', 16) + esc(t.label) }),
      ...modes.map((m) => h('button', { class: 'tb-iconbtn' + (m.id === cur ? ' on' : ''), 'data-tip': m.label, 'data-sub': m.tip || undefined, 'data-key': m.key || undefined,
        onclick: () => this.setToolMode(t, m.id), html: (m.icon ? icon(m.icon, 16) : '') + esc(m.label) + (m.key ? ` <kbd>${esc(m.key)}</kbd>` : '') })));
  }
  setToolMode(t, id) {
    try { t.setMode?.(id, this.ed); } catch (e) { console.warn('[EditorUI] setMode failed', t.id, e); }
    this._modesKey = ''; this.refreshToolModes(); this.refreshStatus();
  }
  // ---------------- palette: see Palette.js (mixed in below; it owns refreshRecent) ----------------
  catStyle(id) { return catStyle(id); }
  setInfo(def, sticky = false) {
    const ed = this.ed;
    if (sticky) this.stickyInfo = def; else if (!def && this.stickyInfo) def = this.stickyInfo;
    if (def && !sticky && this.stickyInfo && def !== this.stickyInfo) this.stickyInfo = null;
    const d = def || (ed.tool !== 'select' && ed.placeType ? ed.def(ed.placeType) : null);
    this.info.classList.toggle('empty', !d);
    if (!d) { this.info.innerHTML = `<b>Pick a part</b><p>Click a tile, then click in the world to place it. Drag in the world to paint a row.</p>`; return; }
    const s = d.size || [1, 1, 1]; const fr = (!d.isTemplate || d.isStamp) && getFranchise(d.franchise); const locked = isLocked(d);
    const li = locked ? lockInfo(d) : null;
    this.info.classList.toggle('locked', locked);
    this.info.replaceChildren(h('b', {}, d.label || d.id),
      locked ? h('p', { class: 'tb-info-lock', html: icon('lock', 14) + `Locked: collect <b>${li.left || li.need}</b> more ${esc(li.fr?.label ?? '')} token${(li.left || li.need) === 1 ? '' : 's'} (${li.have}/${li.need})` }) : h('p', {}, d.description || ''),
      h('div', { class: 'tb-info-meta' }, fr ? h('span', { class: 'tb-chip tb-chip-fr', style: { '--fr': hex(fr.color) } }, glyph(fr) + ' ' + fr.label) : null,
        h('span', { class: 'tb-chip' }, `${s[0]} × ${s[2]} m`), d.max ? h('span', { class: 'tb-chip' }, `max ${d.max}`) : null,
        (d.scaleMode && d.scaleMode !== 'none') || d.measures ? h('span', { class: 'tb-chip' }, hasFixedSizes(d) ? 'S / Normal / L / XL' : 'resizable') : null, d.isTemplate ? h('span', { class: 'tb-chip' }, `${d.parts.length} parts`) : null,
        locked ? h('button', { class: 'tb-chip tb-chip-btn', onclick: () => { this.stickyInfo = null; this.toggleUnlockAll(); }, html: icon('unlock', 12) + 'Unlock everything' }) : null,
        h('button', { class: 'tb-chip tb-chip-btn', onclick: () => this.openPartInfo(d), html: icon('qmark', 12) + 'More' })));
  }
  flashPalette() { this.palette.animate([{ boxShadow: '0 0 0 4px #4d8dff' }, { boxShadow: '0 0 0 0 #4d8dff' }], { duration: 700 }); }
  // ---------------- property panel ----------------
  buildProps() {
    this.propsScroll = h('div', { class: 'tb-props-scroll' }); this.propsActions = h('div', { class: 'tb-actions' });
    this.props = h('div', { class: 'tb-props' }, this.propsScroll, this.propsActions); this.root.append(this.props);
    this.panelBusy = false; this.panelRaf = 0;
  }
  schedulePanel(force = false) {
    if (this.panelBusy && !force) return;
    if (this.panelRaf) return;
    this.panelRaf = requestAnimationFrame(() => { this.panelRaf = 0; this.renderPanel(); });
  }
  renderPanel() {
    if (this.paletteDrag?.keep) return; // a piece on its way to an Inside slot: see Editor.onUp
    // keep focus if the user is typing in the panel
    if (this.props.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type !== 'range') return;
    const st = this.propsScroll.scrollTop; renderProps(this, this.ed); this.propsScroll.scrollTop = st;
    this.syncPanelTabs();
  }
  // ---------------- status bar ----------------
  buildStatus() {
    this.toolChip = h('span', { class: 'tb-toolchip' }); this.hint = h('div', { class: 'tb-hint' });
    this.sCursor = h('span', { class: 'tb-scursor' }); this.sLayer = h('span', { class: 'tb-slayer' }); this.sCount = h('span'); this.sSaved = h('span', { class: 'tb-saved' });
    this.budgetPill = h('button', { class: 'tb-budget green', 'data-tip': 'Level budget', 'data-sub': 'How heavy the level is', onclick: () => this.openBudget() });
    this.status = h('div', { class: 'tb-status' }, this.toolChip, this.hint, h('div', { class: 'tb-sinfo' }, this.sCursor, this.sLayer, this.sCount, this.budgetPill, this.sSaved));
    setTimeout(() => this.refreshBudget(), 1200);
    this.root.append(this.status); this.setSaved(true);
  }
  setSaved(ok) { this.sSaved.className = 'tb-saved' + (ok ? '' : ' pending'); this.sSaved.innerHTML = ok ? icon('check', 15) + 'Autosaved' : icon('clock', 15) + 'Saving…'; }
  hintFor() {
    const ed = this.ed, k = (s) => kbdHtml(s), S = '<span class="sep">•</span>';
    if (ed.ptr?.kind === 'paint') return ed.ptr.area ? `Drag to grow the area ${S} release to place ${S} ${k('Esc')} cancel` : `Drag to paint a row ${S} release to place ${S} ${k('Esc')} cancel`;
    if (ed.ptr?.kind === 'marquee') return `Release to select everything in the box ${S} hold ${k('Shift')} to add`;
    if (ed.ptr?.kind === 'move' && ed.ptr.started) return `Moving ${S} it goes on whatever you point at ${S} hold ${k('Alt')} to stay at this height ${S} ${k('Shift')} off-grid`;
    if (ed.spaceDown) return 'Drag to pan the view';
    if (this.mode && this.mode !== 'level') { const p = getPanel(this.mode); return `${esc(p?.title || 'Workspace')} ${S} click <b>&nbsp;Level&nbsp;</b> in the top bar or press ${k('Esc')} to go back to building`; }
    const t = ed.tool;
    const ct = TOOL_INFO[t] ? null : getTool(t);
    if (ct) { try { const hh = typeof ct.hint === 'function' ? ct.hint(ed) : ct.hint; if (hh) return /Esc/.test(hh) ? hh : hh + ` ${S} ${k('Esc')} done`; } catch (e) {} return `${esc(ct.tip || ct.label)} ${S} ${k('Esc')} done`; } // a hint that already says what Esc does ("Esc cancel") keeps it
    if (t === 'place' || t === 'paint') {
      const lbl = ed.placeName() || 'part';
      if (ed.keyPlace) return `${k('←')}${k('→')}${k('↑')}${k('↓')} move ${S} ${k('Shift')}${k('↑')}${k('↓')} height ${S} ${k('Alt')} finer ${S} ${k('Enter')} place <b>&nbsp;${esc(lbl)}&nbsp;</b> ${S} ${k('R')} rotate ${S} ${k('Esc')} done`;
      const bad = ed.maxReached(ed.placeType) ? `<b style="color:var(--red2)">Only ${ed.def(ed.placeType)?.max} allowed: select the existing one to move it</b>${S}` : '';
      return `${bad}${t === 'paint' ? 'Drag to fill an area with' : 'Click to place'} <b>&nbsp;${esc(lbl)}&nbsp;</b>${t === 'place' ? `${S} drag for a row` : ''} ${S} ${k('R')} rotate ${S} ${k('[')}${k(']')} slice ${S} ${k('Alt')} stay on slice ${S} ${k('Shift')} free ${S} ${k('←')}${k('→')} place by keys ${S} ${k('Esc')} done`;
    }
    if (t === 'path') { const n = ed.pathPts?.length || 0; return n ? `Click to add points ${S} ${k('Enter')} or double-click to place ${S} ${k('Backspace')} undo point ${S} ${k('-')}${k('=')} spacing ${S} ${k('R')} turn ${S} ${k('Esc')} cancel` : `Path brush: click to start a path of <b>&nbsp;${esc(ed.def(ed.placeType)?.label ?? 'parts')}&nbsp;</b> ${S} ${k('Shift')} free ${S} ${k('Esc')} done`; }
    if (t === 'scatter') return ed.ptr?.kind === 'scatter' ? `Scattering… release to finish (one undo step)` : `Drag to scatter ${S} click palette parts to add them to the mix ${S} ${k('-')}${k('=')} radius ${S} ${k('Esc')} done`;
    if (t === 'erase') return `Click or drag over parts to remove them ${S} ${k('Ctrl Z')} undo ${S} ${k('Esc')} done`;
    if (ed.selection.size) return `Drag to move ${S} ${k('1')}${k('2')}${k('3')} move/rotate/scale ${S} ${k('R')} rotate ${S} ${k('Ctrl D')} duplicate ${S} ${k('Del')} delete ${S} ${k('F')} focus`;
    if (ed.hoverId) return `Click to select ${S} ${k('Shift')} + click to add ${S} double-click to focus ${S} ${k('Alt')} + click to copy its type`;
    return `Pick a part on the left to build ${S} ${k('Shift')} drag to box-select ${S} right-drag orbit ${S} wheel zoom ${S} ${k('W')}${k('A')}${k('S')}${k('D')} pan`;
  }
  refreshStatus() {
    const ed = this.ed, ti = toolInfo(ed.tool);
    this.toolChip.style.background = ti.color; this.toolChip.innerHTML = icon(ti.icon, 16) + ti.label;
    const hint = this.hintFor(); if (hint !== this._hint) { this._hint = hint; this.hint.innerHTML = hint; }
    const c = ed.cursorWorld; this.sCursor.innerHTML = c && ed.mouse.in ? `x <b>${+c[0].toFixed(2)}</b> y <b>${+c[1].toFixed(2)}</b> z <b>${+c[2].toFixed(2)}</b>` : '';
    this.sLayer.innerHTML = `Slice <b>${fmtM(ed.layerY)} m</b>`;
  }
  refreshStats() {
    const n = this.ed.store.parts.length; this.sCount.innerHTML = `<b>${n}</b> part${n === 1 ? '' : 's'}`; this.viewHint.classList.toggle('tb-hidden', n > 0 || !!this.coach || this.ed.tool !== 'select');
    const sub = this.viewHint.querySelector('.tb-vh-sub'); if (sub) sub.textContent = 'Pick a part on the left, then click down here to place it.';
  }
  // ---------------- overlays ----------------
  buildOverlays() {
    this.marq = h('div', { class: 'tb-marquee tb-hidden' }); this.root.append(this.marq);
    const hasSample = (this.ed.sampleLevel?.parts?.length ?? 0) > 0;
    this.viewHint = h('div', { class: 'tb-viewhint tb-hidden' },
      h('div', { class: 'tb-vh-arrow', html: '<svg width="70" height="40" viewBox="0 0 70 40" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M66 30C50 8 30 6 8 14"/><path d="M18 4 7 14l12 8"/></svg>' }),
      h('div', { class: 'tb-vh-title' }, 'Your world is empty!'),
      h('div', { class: 'tb-vh-sub' }, 'Pick a part on the left, then click down here to place it.'),
      h('div', { class: 'tb-vh-btns' },
        h('button', { class: 'tb-act primary', onclick: () => { this.cat = 'templates'; this.search = ''; this.searchInput.value = ''; this.renderGrid(); this.flashPalette(); } }, h('span', { html: icon('template', 18) }), 'Start from a template'),
        hasSample ? h('button', { class: 'tb-act', onclick: () => this.loadSample() }, h('span', { html: icon('sparkle', 18) }), 'Open the sample level') : null));
    this.root.append(this.viewHint);
    // floating toolbar next to the selection
    const cb = (ic, tip, key, fn, cls = '') => h('button', { class: 'tb-ctxbtn ' + cls, 'data-tip': tip, 'data-key': key, html: icon(ic, 18), onclick: fn });
    this.ctxBar = h('div', { class: 'tb-ctxbar tb-hidden' },
      cb('rotate', 'Rotate 90°', 'R', () => this.ed.rotateSel(1)),
      cb('up', 'Raise 0.5 m', 'PgUp', () => this.ed.raise(0.5)), cb('down', 'Lower 0.5 m', 'PgDn', () => this.ed.raise(-0.5)),
      cb('drop', 'Drop to ground', 'End', () => this.ed.dropToGround()),
      cb('duplicate', 'Duplicate', 'Ctrl D', () => this.ed.duplicate()),
      cb('stamp', 'Save as stamp', 'Ctrl Shift S', () => this.openSaveStamp(), 'tb-ctx-stamp'),
      cb('qmark', 'What is this?', '', () => { const p = this.ed.selectedParts()[0]; if (p) this.openPartInfo(this.ed.def(p.type)); }, 'tb-ctx-info'),
      (this.ctxExtra = h('span', { class: 'tb-ctx-extra' })),
      h('span', { class: 'tb-ctxsep' }),
      cb('trash', 'Delete', 'Del', () => this.ed.deleteSelection(), 'danger'));
    this.root.append(this.ctxBar);
    this.hoverTagEl = h('div', { class: 'tb-hovertag tb-hidden' }); this.root.append(this.hoverTagEl);
    this.snapPop = null;
    this.gizmoBtns = {};
    const gm = [['translate', 'move', 'Move', '1'], ['rotate', 'rotate', 'Rotate', '2'], ['scale', 'scale', 'Size', '3']];
    this.gizmoBar = h('div', { class: 'tb-gizmobar tb-hidden' }, gm.map(([m, ic, l, k]) => (this.gizmoBtns[m] = h('button', { class: 'tb-iconbtn', 'data-tip': l + ' gizmo', 'data-key': k, onclick: () => this.ed.setGizmoMode(m), html: icon(ic, 17) + l + ` <kbd>${k}</kbd>` }))),
      h('button', { class: 'tb-iconbtn', 'data-tip': 'Focus camera on selection', 'data-key': 'F', html: icon('focus', 17) + 'Focus', onclick: () => this.ed.focusSelection() }));
    this.root.append(this.gizmoBar);
  }
  placeCtxBar(x, y) {
    const el = this.ctxBar;
    if (x === null || x === undefined) { if (!el.classList.contains('tb-hidden')) el.classList.add('tb-hidden'); return; }
    if (el.classList.contains('tb-hidden')) { el.classList.remove('tb-hidden'); const one = this.ed.selection.size === 1; el.querySelector('.tb-ctx-info').classList.toggle('tb-hidden', !one); el.querySelector('.tb-ctx-stamp').classList.toggle('tb-hidden', one); }
    this.syncSelectionActions();
    const w = el.offsetWidth, hh = el.offsetHeight;
    const pr = this.palette.getBoundingClientRect(), rr = this.props.getBoundingClientRect();
    const minX = (pr.width ? pr.right : 0) + 8, maxX = (rr.width ? rr.left : innerWidth) - 8 - w;
    const nx = Math.max(minX, Math.min(maxX, x - w / 2)), ny = Math.max(140, Math.min(innerHeight - 60 - hh, y - hh - 22));
    el.style.transform = `translate(${Math.round(nx)}px, ${Math.round(ny)}px)`;
  }
  // registered selection actions (tools/registry.js registerSelectionAction): rebuilt when the selection or the registry changes
  syncSelectionActions() {
    if (!this.ctxExtra) return;
    if (!this._selActOff) this._selActOff = onSelectionActionsChange(() => { this._selActKey = null; });
    const parts = this.ed.selectedParts(); const key = parts.map((p) => p.id + ':' + p.type).join(',');
    if (key === this._selActKey) return; this._selActKey = key;
    const acts = listSelectionActions(this.ed, parts);
    this.ctxExtra.replaceChildren(...acts.map((a) => h('button', { class: 'tb-ctxbtn tb-ctx-reg', 'data-act': a.id, 'data-tip': a.tip, 'data-sub': a.sub || undefined, 'data-key': a.key || undefined,
      style: a.color ? { '--kc': a.color } : undefined, html: icon(a.icon, 18),
      onclick: (e) => { e.stopPropagation(); try { a.run(this.ed, this.ed.selectedParts(), e.currentTarget); } catch (err) { console.warn('[EditorUI] selection action failed', a.id, err); } } })));
  }
  hoverTag(text, x, y, kind = '') {
    const el = this.hoverTagEl;
    if (!text) { el.classList.add('tb-hidden'); return; }
    if (el._t !== text) { el._t = text; el.textContent = text; }
    el.className = 'tb-hovertag ' + kind;
    el.style.transform = `translate(${Math.round(x + 16)}px, ${Math.round(y + 18)}px)`;
  }
  updateOverlays(dt) {
    this.minimap?.update(dt);
    for (const id of this.openPanels || []) { const p = getPanel(id), v = this.panelViews?.get(id); if (p?.update && v?.built) { try { p.update(dt, v.body, this.ed); } catch (e) { console.warn('[EditorUI] panel update failed', id, e); } } }
  }
  // ---------------- docked panels (panels/registry.js): Inspector tabs (right), drawer (bottom), windows (float), workspaces (mode) ----------------
  buildRegistered() {
    this.panelViews = new Map(); this.openPanels = new Set(); this.mode = 'level';
    // right dock: Inspector tab strip on top of the properties column ("Part" + registered tabs; hidden until one exists)
    this.propsTabs = h('div', { class: 'tb-ptabs tb-hidden', role: 'tablist', 'aria-label': 'Inspector' }); this.props.prepend(this.propsTabs);
    this.rightBodies = h('div', { class: 'tb-pdock-right tb-hidden' }); this.props.insertBefore(this.rightBodies, this.propsActions);
    // bottom dock: drawer between palette and inspector, above the status bar; drag the grip to resize (height remembered)
    this.bottomGrip = h('div', { class: 'tb-pgrip', 'data-tip': 'Drag to resize', onpointerdown: (e) => this.dragDrawer(e) });
    this.bottomTabs = h('div', { class: 'tb-pdrawer-tabs' });
    this.bottomClose = h('button', { class: 'tb-mini tb-pdrawer-x', 'data-tip': 'Close the drawer', html: icon('down', 15), onclick: () => { for (const q of listPanels('bottom')) this.closePanel(q.id); } });
    this.bottomDock = h('div', { class: 'tb-pdock-bottom tb-hidden' }, this.bottomGrip, h('div', { class: 'tb-pdrawer-head' }, this.bottomTabs, this.bottomClose));
    this.root.append(this.bottomDock);
    try { const hgt = +JSON.parse(getItem('toybox.shell.v1') || '{}').drawerH; if (hgt > 80) this.bottomDock.style.setProperty('--dh', hgt + 'px'); } catch (e) {}
    // mode dock: whole workspaces (Game board, Story) behind the top-bar mode switch
    this.modeHost = h('div', { class: 'tb-modehost tb-hidden' }); this.root.append(this.modeHost);
    this.zTop = 6;
    onToolsChange(() => { this.renderToolButtons(); this.layoutTopbar(); }); onPanelsChange(() => this.renderPanels());
    this.renderTopbarExtras(); this.renderPanels();
  }
  renderPanels() {
    const all = listPanels();
    for (const [id, v] of this.panelViews) if (!getPanel(id) || getPanel(id) !== v.def) { if (this.openPanels.has(id)) this.closePanel(id); if (this.mode === id) this.setMode('level'); v.el.remove(); v.tab?.remove(); this.panelViews.delete(id); }
    for (const p of all) {
      if (this.panelViews.has(p.id)) continue;
      const body = h('div', { class: 'tb-pbody' });
      const v = { def: p, body, built: false, el: null, tab: null };
      const tabKids = () => [p.icon ? h('span', { html: icon(p.icon, 15) }) : null, h('span', { class: 'tb-ptab-t' }, p.title), h('em', { class: 'tb-ptab-badge tb-hidden' })];
      if (p.dock === 'right') {
        v.el = h('div', { class: 'tb-ppanel tb-hidden', 'data-panel': p.id, role: 'tabpanel' }, body); this.rightBodies.append(v.el);
        v.tab = h('button', { class: 'tb-ptab' + (p.icon ? '' : ' noico'), role: 'tab', 'data-panel': p.id, 'data-tip': p.title, 'data-sub': p.tip || undefined, 'data-key': p.keys || undefined, onclick: () => this.openPanel(p.id) }, ...tabKids());
      } else if (p.dock === 'bottom') {
        v.tab = h('button', { class: 'tb-pdrawer-tab', role: 'tab', 'data-panel': p.id, 'data-tip': p.title, 'data-sub': p.tip || undefined, 'data-key': p.keys || undefined, onclick: () => this.togglePanel(p.id) }, ...tabKids());
        v.el = h('div', { class: 'tb-ppanel tb-hidden', 'data-panel': p.id, role: 'tabpanel' }, body);
        this.bottomDock.append(v.el);
      } else if (p.dock === 'mode') {
        v.el = h('div', { class: 'tb-modepanel tb-hidden', 'data-panel': p.id }, body); this.modeHost.append(v.el);
      } else {
        const head = h('div', { class: 'tb-pfloat-head' }, p.icon ? h('span', { html: icon(p.icon, 16) }) : null, h('b', {}, p.title),
          h('button', { class: 'tb-mini', 'data-tip': 'Close', 'data-key': 'Esc', html: icon('close', 14), onclick: () => this.closePanel(p.id) }));
        v.el = h('div', { class: 'tb-pfloat tb-hidden', 'data-panel': p.id, onpointerdown: (e) => { e.stopPropagation(); v.el.style.zIndex = ++this.zTop; } }, head, body);
        this.dragPanel(v.el, head); this.root.append(v.el);
      }
      v.el.dataset.tb = 'panelbody:' + p.id; if (v.tab) v.tab.dataset.tb = 'panel:' + p.id; // W5a-SCHOOL S1 anchors
      this.panelViews.set(p.id, v);
    }
    // tab strips and the mode switch, in registration order
    const right = listPanels('right'), bottom = listPanels('bottom'), modes = listPanels('mode');
    this.partTab ||= h('button', { class: 'tb-ptab props', role: 'tab', 'data-tip': 'Part', 'data-sub': 'Settings of the selected part (level settings when nothing is selected)', onclick: () => { for (const q of listPanels('right')) this.closePanel(q.id); } }, h('span', { html: icon('sliders', 15) }), h('span', { class: 'tb-ptab-t' }, 'Part'));
    this.propsTabs.replaceChildren(...(right.length ? [this.partTab, ...right.map((q) => this.panelViews.get(q.id).tab)] : []));
    this.propsTabs.classList.toggle('tb-hidden', !right.length); this.props.classList.toggle('tb-has-tabs', !!right.length);
    this.bottomTabs.replaceChildren(...bottom.map((q) => this.panelViews.get(q.id).tab));
    this.bottomDock.classList.toggle('tb-hidden', !bottom.length); this.root.classList.toggle('tb-has-drawer', !!bottom.length);
    this.modeSwitch.replaceChildren(...(modes.length ? [h('button', { class: 'tb-modebtn', role: 'tab', 'data-mode': 'level', 'data-tip': 'Level', 'data-sub': 'Build the level', onclick: () => this.setMode('level') }, h('span', { html: icon('place', 17) }), h('span', { class: 'tb-lbl' }, 'Level')),
      ...modes.map((q) => h('button', { class: 'tb-modebtn', role: 'tab', 'data-mode': q.id, 'data-tip': q.title, 'data-sub': q.tip || undefined, 'data-key': q.keys || undefined, onclick: () => this.setMode(q.id) }, h('span', { html: icon(q.icon || 'game', 17) }), h('span', { class: 'tb-lbl' }, q.title)))] : []));
    this.modeSwitch.classList.toggle('tb-hidden', !modes.length);
    for (const b of this.modeSwitch.children) if (b.dataset?.mode) b.dataset.tb = 'mode:' + b.dataset.mode; // W5a-SCHOOL S1 anchors
    this.syncPanelTabs(); this.layoutTopbar();
  }
  panelOpen(id) { return !!this.openPanels?.has(id) || this.mode === id; }
  togglePanel(id) { return this.panelOpen(id) ? this.closePanel(id) : this.openPanel(id); }
  buildPanel(v) {
    if (v.built) return; v.built = true;
    try { v.def.build(v.body, this.ed); } catch (e) { console.warn('[EditorUI] panel build failed', v.def.id, e); v.body.replaceChildren(h('div', { class: 'tb-empty', html: icon('warn', 26) + 'This panel failed to load. The rest of the editor still works.' })); }
  }
  openPanel(id) {
    const v = this.panelViews?.get(id); if (!v) return false;
    const p = v.def;
    if (p.dock === 'mode') return this.setMode(id);
    if (this.mode !== 'level') this.setMode('level');
    if (p.dock !== 'float') for (const q of listPanels(p.dock)) if (q.id !== id && this.openPanels.has(q.id)) this.closePanel(q.id); // one per dock
    this.buildPanel(v);
    v.el.classList.remove('tb-hidden'); this.openPanels.add(id);
    if (p.dock === 'right') { this.propsScroll.classList.add('tb-hidden'); this.propsActions.classList.add('tb-hidden'); this.rightBodies.classList.remove('tb-hidden'); }
    if (p.dock === 'bottom') { this.bottomDock.classList.add('open'); this.root.classList.add('tb-drawer-open'); }
    if (p.dock === 'float') {
      v.el.style.zIndex = ++this.zTop;
      if (!v.el.style.left) { const n = listPanels('float').filter((q) => this.openPanels.has(q.id)).length; const pr = this.props.getBoundingClientRect(); v.el.style.left = Math.round((pr.left || innerWidth) - 360 - n * 22) + 'px'; v.el.style.top = 96 + n * 22 + 'px'; }
      this.clampFloat(v.el);
    }
    try { p.onShow?.(v.body, this.ed); } catch (e) { console.warn('[EditorUI] panel onShow failed', id, e); }
    this.syncPanelTabs(); return true;
  }
  closePanel(id) {
    const v = this.panelViews?.get(id); if (!v) return false;
    if (v.def.dock === 'mode') { if (this.mode === id) return this.setMode('level'); return false; }
    if (!this.openPanels.has(id)) return false;
    v.el.classList.add('tb-hidden'); this.openPanels.delete(id);
    const p = v.def;
    if (p.dock === 'right' && !listPanels('right').some((q) => this.openPanels.has(q.id))) { this.propsScroll.classList.remove('tb-hidden'); this.propsActions.classList.remove('tb-hidden'); this.rightBodies.classList.add('tb-hidden'); }
    if (p.dock === 'bottom' && !listPanels('bottom').some((q) => this.openPanels.has(q.id))) { this.bottomDock.classList.remove('open'); this.root.classList.remove('tb-drawer-open'); }
    try { p.onHide?.(v.body, this.ed); } catch (e) { console.warn('[EditorUI] panel onHide failed', id, e); }
    this.syncPanelTabs(); return true;
  }
  // switch workspace: 'level' (the 3D editor) or a mode panel id. Returns true when the mode changed / is current.
  setMode(id) {
    id = id || 'level';
    const v = id === 'level' ? null : this.panelViews?.get(id);
    if (id !== 'level' && (!v || v.def.dock !== 'mode')) return false;
    const prev = this.mode; if (prev === id) return true;
    if (prev !== 'level') { const pv = this.panelViews.get(prev); if (pv) { pv.el.classList.add('tb-hidden'); try { pv.def.onHide?.(pv.body, this.ed); } catch (e) { console.warn('[EditorUI] mode onHide failed', prev, e); } } }
    this.mode = id;
    if (v) { this.ed.cancelGesture?.(); this.buildPanel(v); v.el.classList.remove('tb-hidden'); try { v.def.onShow?.(v.body, this.ed); } catch (e) { console.warn('[EditorUI] mode onShow failed', id, e); } }
    this.modeHost.classList.toggle('tb-hidden', !v); this.root.classList.toggle('tb-mode-on', !!v);
    this.closePopovers(); this.syncPanelTabs(); return true;
  }
  syncPanelTabs() {
    const ed = this.ed;
    for (const [id, v] of this.panelViews || []) {
      if (!v.tab) continue;
      const vis = panelVisible(v.def, ed);
      v.tab.classList.toggle('tb-hidden', !vis);
      if (!vis && this.openPanels.has(id)) { this.closePanel(id); continue; }
      v.tab.classList.toggle('on', this.openPanels.has(id)); v.tab.setAttribute('aria-selected', String(this.openPanels.has(id)));
      const b = panelBadge(v.def, ed), em = v.tab.querySelector('.tb-ptab-badge'); if (em) { em.classList.toggle('tb-hidden', b == null); em.textContent = b == null ? '' : String(b); }
    }
    const rightOpen = listPanels('right').some((q) => this.openPanels?.has(q.id));
    this.partTab?.classList.toggle('on', !rightOpen); this.partTab?.setAttribute('aria-selected', String(!rightOpen));
    if (this.partTab) this.partTab.querySelector('.tb-ptab-t').textContent = this.ed.selection?.size ? 'Part' : 'Level';
    // too many tabs for the column: inactive tabs show their icon only (the tooltip names them)
    if (this.propsTabs && !this.propsTabs.classList.contains('tb-hidden') && this.propsTabs.offsetParent) {
      this.propsTabs.classList.remove('tb-ptabs-compact');
      if (this.propsTabs.scrollWidth > this.propsTabs.clientWidth + 1) this.propsTabs.classList.add('tb-ptabs-compact');
      this.propsTabs.querySelector('.tb-ptab.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
    for (const b of this.modeSwitch?.children || []) { const on = b.dataset.mode === this.mode; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }
  }
  dragPanel(win, handle) {
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      const sx = e.clientX, sy = e.clientY, r = win.getBoundingClientRect();
      const move = (ev) => { win.style.left = (r.left + ev.clientX - sx) + 'px'; win.style.top = (r.top + ev.clientY - sy) + 'px'; this.clampFloat(win); };
      const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
      addEventListener('pointermove', move); addEventListener('pointerup', up); e.preventDefault();
    });
  }
  clampFloat(win) {
    const w = win.offsetWidth || 340; const x = parseFloat(win.style.left) || 0, y = parseFloat(win.style.top) || 0;
    win.style.left = Math.round(Math.max(8, Math.min(innerWidth - Math.min(w, 120), x))) + 'px'; win.style.top = Math.round(Math.max(80, Math.min(innerHeight - 60, y))) + 'px';
  }
  dragDrawer(e) {
    if (e.button !== 0) return; e.preventDefault();
    const dock = this.bottomDock, sy = e.clientY, h0 = dock.getBoundingClientRect().height;
    const move = (ev) => { const hh = Math.max(120, Math.min(innerHeight * 0.7, h0 + (sy - ev.clientY))); dock.style.setProperty('--dh', Math.round(hh) + 'px'); };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up);
      try { const o = JSON.parse(getItem('toybox.shell.v1') || '{}'); o.drawerH = parseFloat(dock.style.getPropertyValue('--dh')) || 0; setItem('toybox.shell.v1', JSON.stringify(o)); } catch (err) {} };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  }
  // ---------------- v3 (0A): laptops only. A polite notice when the window is too narrow (< 900 px); CSS shows / hides it ----------------
  buildSmallScreenNotice() {
    if (document.querySelector('.tb-smallscreen')) return;
    let gone = false; try { gone = sessionStorage.getItem('toybox.smallscreen.ok') === '1'; } catch (e) {}
    if (gone) return;
    const el = h('div', { class: 'tb-smallscreen', role: 'status' },
      h('span', { html: icon('help', 20) }),
      h('div', {}, h('b', {}, 'Toybox likes a bigger window'), h('span', {}, 'It is made for laptop and desktop screens with a keyboard and mouse. Widen this window (at least 900 px) for the best fit.')),
      h('button', { class: 'tb-act', onclick: () => { el.remove(); try { sessionStorage.setItem('toybox.smallscreen.ok', '1'); } catch (e) {} } }, 'Got it'));
    // Hide with the editor. A player shrinking the window or changing
    // zoom mid-game must still be able to read HUD and battle controls.
    this.root.append(el);
  }
  closePopovers() {
    if (closeMenus()) return true;
    if (this.skyPop) { this.skyPop.remove(); this.skyPop = null; document.removeEventListener('pointerdown', this._skyAway, true); return true; }
    if (this.snapPop) { this.snapPop.remove(); this.snapPop = null; document.removeEventListener('pointerdown', this._popAway, true); this.refreshTools(); return true; } return false; }
  toggleSkyPop(anchor) {
    if (this.closePopovers()) return;
    const ed = this.ed; const cur = inForce(ed.store.getLevel()).sky || 'day';
    const r = (anchor && anchor.offsetParent ? anchor : this.skyBtn.offsetParent ? this.skyBtn : this.moreBtn).getBoundingClientRect();
    this.skyPop = h('div', { class: 'tb-popover tb-skypop', style: { left: Math.max(8, Math.min(innerWidth - 300, r.left - 120)) + 'px', top: r.bottom + 10 + 'px' } },
      h('div', { class: 'tb-pop-lbl' }, 'Sky'),
      h('div', { class: 'tb-skycards tb-skycards2' }, SKIES.map((s) => h('button', { class: cur === s ? 'on' : '', style: { background: SKY_INFO[s]?.bg }, onclick: () => { ed.setSettings({ sky: s }, 'Sky'); this.closePopovers(); }, html: icon(SKY_INFO[s]?.icon ?? 'sun', 20) + (SKY_INFO[s]?.label ?? s) }))),
      h('button', { class: 'tb-act', style: { width: '100%', height: '34px', marginTop: '10px', fontSize: '13px' }, onclick: () => { this.closePopovers(); this.showSkySettings(); } }, 'All sky settings'));
    this.root.append(this.skyPop);
    this._skyAway = (e) => { if (this.skyPop && !this.skyPop.contains(e.target) && !this.skyBtn.contains(e.target)) this.closePopovers(); };
    document.addEventListener('pointerdown', this._skyAway, true);
  }
  toggleSnapPop(anchor) {
    if (this.closePopovers()) return;
    const ed = this.ed;
    const body = h('div', { class: 'tb-pop' });
    const render = () => {
      body.replaceChildren(
        h('div', { class: 'tb-pop-row' }, h('b', {}, 'Snap to grid'), h('button', { class: 'tb-toggle' + (ed.snap ? ' on' : ''), 'aria-pressed': String(!!ed.snap), 'data-tip': ed.snap ? 'Snap to grid: on' : 'Snap to grid: off', onclick: () => { ed.toggleSnap(); render(); } })),
        h('div', { class: 'tb-pop-lbl' }, 'Grid size'),
        h('div', { class: 'tb-seg' }, GRID_SIZES.map((g) => h('button', { class: ed.gridSize === g && ed.snap ? 'on' : '', onclick: () => { ed.setGridSize(g); render(); } }, (g === 0.5 ? '½' : String(g)) + ' m'))),
        h('div', { class: 'tb-pop-lbl' }, 'Snap these axes'),
        h('div', { class: 'tb-seg axes' }, ['x', 'y', 'z'].map((a) => h('button', { class: 'ax-' + a + (ed.snapAxes[a] ? ' on' : ''), disabled: !ed.snap, onclick: () => { ed.setSnapAxis(a, !ed.snapAxes[a]); render(); } }, a.toUpperCase() + (a === 'y' ? ' height' : '')))),
        h('p', { class: 'tb-pop-note', html: `Hold ${kbdHtml('Shift')} while placing or dragging to ignore snapping. Heights snap in ½ m steps.` }));
    };
    render();
    const r = (anchor && anchor.offsetParent ? anchor : this.snapCaret.offsetParent ? this.snapCaret : this.moreBtn).getBoundingClientRect();
    this.snapPop = h('div', { class: 'tb-popover', style: { left: Math.max(8, Math.min(innerWidth - 270, r.left - 120)) + 'px', top: r.bottom + 10 + 'px' } }, body);
    this.root.append(this.snapPop); this.snapCaret.classList.add('on');
    this._popAway = (e) => { if (this.snapPop && !this.snapPop.contains(e.target) && !this.snapCaret.contains(e.target)) this.closePopovers(); };
    document.addEventListener('pointerdown', this._popAway, true);
  }
  openPartInfo(d) {
    if (!d) return;
    const ed = this.ed; const s = d.size || [1, 1, 1]; const cs = catStyle(shelfOf(d));
    const catLabel = d.isStamp ? (d.userStamp ? 'Your stamp' : 'Blueprint stamp') : d.category === 'templates' ? 'Template' : CATEGORIES.find((c) => c.id === shelfOf(d))?.label ?? d.category;
    const props = Object.entries(d.props || {}).map(([k, p]) => p?.label || humanKey(k)).filter(Boolean);
    const big = this.thumbEl(d, 120); big.classList.add('tb-info-big');
    const inLevel = ed.store.parts.filter((p) => p.type === d.id).length;
    const frd = (!d.isTemplate || d.isStamp) && getFranchise(d.franchise); const lockedD = isLocked(d);
    const chips = [frd ? h('span', { class: 'tb-chip tb-chip-fr', style: { '--fr': hex(frd.color) } }, glyph(frd) + ' ' + frd.label) : null, lockedD ? h('span', { class: 'tb-chip', html: icon('lock', 12) + `Locked: ${lockInfo(d).left || lockInfo(d).need} more tokens` }) : null,
      h('span', { class: 'tb-chip', style: { background: cs.bg, color: cs.color } }, catLabel), h('span', { class: 'tb-chip' }, `${+s[0].toFixed(1)} × ${+s[2].toFixed(1)} m, ${+s[1].toFixed(1)} m tall`),
      (d.scaleMode && d.scaleMode !== 'none') || d.measures ? h('span', { class: 'tb-chip' }, hasFixedSizes(d) ? 'S / Normal / L / XL' : 'resizable') : null, d.max ? h('span', { class: 'tb-chip' }, `max ${d.max} per level`) : null,
      inLevel ? h('span', { class: 'tb-chip' }, `${inLevel} in this level`) : null];
    const parts = d.isTemplate ? Object.entries(d.parts.reduce((o, p) => { o[p.type] = (o[p.type] || 0) + 1; return o; }, {})).map(([t, n]) => `${n} × ${ed.def(t)?.label ?? t}`) : null;
    const fav = ed.favs.has(d.id);
    const selected=ed.selectedParts().find(p=>p.type===d.id);
    const trial=!lockedD&&!d.isStamp&&!d.isTemplate&&!d.hidden&&ed.def(d.id) ? trialFor(d,selected) : null;
    this.modal.show({ title: d.label || d.id, iconName: 'info', color: cs.color,
      body: h('div', { class: 'tb-partinfo' }, h('div', { class: 'tb-pi-top' }, big, h('div', {}, h('p', { class: 'tb-pi-desc', html: descHTML(d.description || 'No description yet.') }), h('div', { class: 'tb-info-meta' }, chips))),
        trial ? h('div',{class:'tb-pi-sec'},h('button',{class:'tb-act tb-try-part',onclick:()=>{
          this.modal.close();ed.cancelGesture();ed.autosave.flush();if(ed.preview?.on)ed.setPreview(false);
          ed.deps.onPlay?.({level:trial.level});
        }},h('span',{html:icon('play',16)}),selected?'Try selected part':'Try this part'),
        h('p',{html:descHTML(trial.help)+' Test on a separate floor. Backspace returns to your level.'})):null,
        d.userStamp ? h('div', { class: 'tb-pi-sec' }, h('b', {}, 'Name'), h('input', { class: 'tb-text tb-stamp-rename', type: 'text', maxlength: 40, value: d.label })) : null,
        parts ? h('div', { class: 'tb-pi-sec' }, h('b', {}, 'Contains'), h('p', {}, parts.join(', '))) : null,
        props.length ? h('div', { class: 'tb-pi-sec' }, h('b', {}, 'Settings you can change'), h('p', {}, props.join(' • '))) : null,
        CAT_TIPS[shelfOf(d)] ? h('div', { class: 'tb-tipcard', html: icon('sparkle', 18) + '<div>' + descHTML(CAT_TIPS[shelfOf(d)]) + '</div>' }) : null),
      foot: [d.userStamp ? h('button', { class: 'tb-act danger', onclick: (e) => { const b = e.currentTarget; if (!b.dataset.armed) { b.dataset.armed = '1'; b.lastChild.textContent = 'Click again to delete'; return; } ed.deleteStamp(d.id); this.modal.close(); this.toast('Deleted stamp “' + d.label + '”', '', 1600); } }, h('span', { html: icon('trash', 18) }), h('span', {}, 'Delete stamp')) : null,
        d.userStamp ? h('button', { class: 'tb-act', onclick: () => { const nm = this.modal.cur?.back.querySelector('.tb-stamp-rename'); if (nm) { ed.renameStamp(d.id, nm.value); this.modal.close(); this.toast('Renamed', 'good', 1000); } } }, h('span', { html: icon('pencil', 18) }), 'Rename') : null,
        h('button', { class: 'tb-act', onclick: () => { ed.toggleFav(d.id); this.modal.close(); } }, h('span', { html: icon(fav ? 'starFill' : 'starOutline', 18) }), fav ? 'Unfavourite' : 'Favourite'),
        inLevel && !d.isTemplate ? h('button', { class: 'tb-act', onclick: () => { this.modal.close(); ed.selectType(d.id); } }, h('span', { html: icon('select', 18) }), 'Select all') : null,
        lockedD ? h('button', { class: 'tb-act primary', onclick: () => { this.modal.close(); this.toggleUnlockAll(); } }, h('span', { html: icon('unlock', 18) }), 'Unlock everything')
          : h('button', { class: 'tb-act primary', onclick: () => { this.modal.close(); ed.pickType(d.id); } }, h('span', { html: icon('place', 18) }), 'Build with it')] });
  }
  marquee(on, x0, y0, x1, y1) {
    this.marq.classList.toggle('tb-hidden', !on); if (!on || x0 === undefined) return;
    Object.assign(this.marq.style, { left: Math.min(x0, x1) + 'px', top: Math.min(y0, y1) + 'px', width: Math.abs(x1 - x0) + 'px', height: Math.abs(y1 - y0) + 'px' });
  }
  refreshGizmoBar() {
    const ed = this.ed, parts = ed.selectedParts();
    this.gizmoBar.classList.toggle('tb-hidden', !(ed.tool === 'select' && parts.length)); this.root.classList.toggle('tb-gz-on', ed.tool === 'select' && parts.length > 0);
    // multi-select Size box: any selection that can be resized or spread (Editor.canScaleSelection)
    const canScale = typeof ed.canScaleSelection === 'function' ? !!ed.canScaleSelection() : parts.length === 1 && (ed.def(parts[0].type)?.scaleMode ?? 'none') !== 'none';
    for (const [m, b] of Object.entries(this.gizmoBtns)) { b.classList.toggle('on', ed.gizmoMode === m && (m !== 'scale' || canScale)); b.disabled = m === 'scale' && !canScale; b.style.opacity = b.disabled ? 0.4 : ''; }
  }
  // ---------------- refresh ----------------
  refreshAll() { this.refreshLevel(); this.refreshTools(); this.refreshHistory(); this.refreshLayer(); this.renderGrid(); this.refreshStats(); this.refreshStatus(); this.schedulePanel(true); }
  refreshTools() {
    const ed = this.ed;
    for (const [id, b] of Object.entries(this.toolBtns)) b.classList.toggle('on', ed.tool === id);
    for (const [id, b] of Object.entries(this.customToolBtns || {})) b.classList.toggle('on', ed.tool === id);
    this.refreshToolModes(); this.refreshTopbarExtras(); this.syncPanelTabs();
    this.snapBtn.classList.toggle('on', ed.snap); this.snapBtn.querySelector('.tb-lbl').textContent = ed.snap ? `Snap ${ed.gridSize === 0.5 ? '½' : ed.gridSize}m` : 'Snap off';
    this.snapCaret.classList.toggle('on', !!this.snapPop); this.refreshGizmoBar(); this.refreshStatus(); if (this.viewHint) this.refreshStats();
    for (const t of this.grid.querySelectorAll('.tb-tile')) t.classList.toggle('on', ed.tool !== 'select' && t.dataset.id === ed.placeType);
    this.setInfo(null);
  }
  refreshPalette() { this.renderGrid(); }
  refreshHistory() { this.undoBtn.disabled = !this.ed.history.canUndo; this.redoBtn.disabled = !this.ed.history.canRedo;
    const u = this.ed.history.undoStack.at(-1), r = this.ed.history.redoStack.at(-1);
    this.undoBtn.dataset.tip = u ? 'Undo: ' + u.label : 'Undo'; this.redoBtn.dataset.tip = r ? 'Redo: ' + r.label : 'Redo'; }
  refreshLayer() { this.layerVal.textContent = fmtM(this.ed.layerY) + ' m'; this.refreshStatus(); }
  // type a slice height in place of the number
  editSlice(host) {
    if (host.querySelector('input')) return;
    const input = h('input', { type: 'text', inputmode: 'decimal', class: 'tb-slice-in', value: String(this.ed.layerY), 'aria-label': 'Slice height in metres' });
    let open = true;
    const close = (save) => { if (!open) return; open = false; const v = parseFloat(input.value.replace(',', '.')); input.replaceWith(this.layerVal); if (save && Number.isFinite(v)) this.ed.setLayer(v, true); };
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); close(true); } if (e.key === 'Escape') close(false); });
    input.addEventListener('blur', () => close(true));
    this.layerVal.replaceWith(input); input.focus(); input.select();
  }
  refreshLevel() {
    const lvl = this.ed.store.getLevel();
    if (document.activeElement !== this.nameInput) this.nameInput.value = lvl.name;
    const sky = inForce(lvl).sky, sk = SKY_INFO[sky] ? sky : 'day';
    if (this.skyBtn) { this.skyBtn.style.background = SKY_INFO[sk].bg; this.skyBtn.innerHTML = icon(SKY_INFO[sk].icon, 20); this.skyBtn.dataset.tip = 'Sky: ' + SKY_INFO[sk].label; }
    this.renderGrid(); this.schedulePanel(true); this.refreshStats?.();
  }

  // ---------------- coach card ----------------
  // W5a-SCHOOL S2: the static 4-step card is retired; first visit (and Help > How to build) offers the First Level lesson instead
  showCoach() {
    try { setItem(COACH_KEY, '1'); } catch (e) {}
    import('../school/index.js').then((m) => { m.installSchool(this.ed); m.offerFirstLesson(this.ed); }).catch((e) => console.warn('[school] load', e));
  }
  showCoachCard() {
    if (this.coach) return;
    const art = (inner) => `<svg width="86" height="52" viewBox="0 0 86 52" fill="none" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
    const steps = [
      ['Pick a part', 'Choose from the palette on the left', art('<rect x="6" y="6" width="22" height="22" rx="6" fill="#e3f8e6" stroke="#3fb950" stroke-width="2.5"/><rect x="32" y="6" width="22" height="22" rx="6" fill="#fff" stroke="#c9d6f5" stroke-width="2.5"/><rect x="58" y="6" width="22" height="22" rx="6" fill="#fff" stroke="#c9d6f5" stroke-width="2.5"/><path d="M14 22l6-8 4 5" stroke="#3fb950" stroke-width="2.5"/><path d="M20 30l14 16 3-7 7-2z" fill="#2a3252" stroke="#fff" stroke-width="2"/>')],
      ['Click to place', 'Drag to paint a row. Stack on top!', art('<path d="M43 10l18 9-18 9-18-9z" fill="#6cd24a" stroke="#3fae35" stroke-width="2.5"/><path d="M25 19v12l18 9 18-9V19" fill="#c98a4b" stroke="#a86d36" stroke-width="2.5"/><path d="M43 28v12" stroke="#a86d36" stroke-width="2.5"/><path d="M8 44h70" stroke="#c9d6f5" stroke-width="2.5" stroke-dasharray="4 5"/>')],
      ['Look around', 'Right-drag orbit, wheel zoom, WASD pan', art('<rect x="30" y="4" width="26" height="40" rx="13" fill="#fff" stroke="#2a3252" stroke-width="2.5"/><path d="M43 4v14" stroke="#2a3252" stroke-width="2.5"/><path d="M43 4h13v14H43z" fill="#4d8dff" opacity=".85"/><path d="M14 30a28 16 0 0 0 58 0" stroke="#4d8dff" stroke-width="2.5"/><path d="M68 25l4 5-6 2" stroke="#4d8dff" stroke-width="2.5"/>')],
      ['Press Play', 'Run & jump through your level', art('<rect x="16" y="10" width="54" height="32" rx="12" fill="#34c768"/><path d="M38 18v16l13-8z" fill="#fff"/><path d="M16 38h54" stroke="#23a553" stroke-width="4"/>')],
    ];
    const close = () => { this.coachClosedAt = performance.now(); this.coach?.remove(); this.coach = null; try { setItem(COACH_KEY, '1'); } catch (e) {} this.refreshStats(); };
    const hasSample = (this.ed.sampleLevel?.parts?.length ?? 0) > 0;
    this.coach = h('div', { class: 'tb-coach tb-coach2', onpointerdown: (e) => e.stopPropagation(), onclick: (e) => e.stopPropagation() },
      h('button', { class: 'tb-x', html: icon('close', 18), 'data-tip': 'Hide tips', onclick: close }),
      h('h3', { html: icon('sparkle', 22) + 'How to build' }), h('p', {}, 'Make a world in four easy steps. You can reopen this from Help any time.'),
      h('div', { class: 'tb-steps' }, steps.map(([b, s, a], i) => h('div', { class: 'tb-step' }, h('span', { class: 'num' }, String(i + 1)), h('div', { class: 'art', html: a }), h('b', {}, b), h('small', {}, s)))),
      h('div', { class: 'tb-coach-foot' }, h('span', { class: 'note', html: `Tip: press ${kbdHtml('?')} for every shortcut` }),
        hasSample ? h('button', { class: 'tb-act', onclick: () => { close(); this.loadSample(); } }, h('span', { html: icon('sparkle', 18) }), 'Try the sample level') : null,
        h('button', { class: 'tb-act go', onclick: close }, h('span', { html: icon('check', 18) }), "Got it, let's build!")));
    this.coachShownAt = performance.now(); this.root.append(this.coach); this.refreshStats();
  }
  loadSample() {
    const s = this.ed.sampleLevel;
    if (!s?.parts?.length) { this.toast('The sample level is not available yet', 'info'); return; }
    this.ed.replaceLevel(structuredClone(s), 'Load sample'); this.modal.close(); this.toast('Loaded “' + (s.name || 'Sample') + '” (Ctrl+Z to undo)', 'good', 2400);
  }

  // ---------------- modals ----------------
  openNew() {
    const ed = this.ed, board = window.__tbGameBoard, g = board?.editingLevel?.() ? board.currentGame() : null;
    if (g) { // a level of a game is open: another one in that game, or one of its own
      const add = () => { const id = board.addLevel({ beside: board.editingLevel() }); this.modal.close(); if (id) board.editLevel(id); };
      const own = () => { board.closeGame(); board.closeGameBoard?.(); ed.replaceLevel({ version: 1, name: 'My Level', settings: { sky: 'day', killY: -30, timeLimit: 0 }, parts: [] }, 'New level'); this.modal.close(); this.toast('Fresh start! Your game is saved', 'good'); };
      this.modal.show({ title: '+ Level', iconName: 'newfile', color: '#ff9a2e', size: 'small',
        body: h('div', { class: 'tb-confirm' }, h('p', {}, `Add it to “${g.title}” and doors there can lead to it. A level of its own connects to no other level until you turn it into a game.`)),
        foot: [h('button', { class: 'tb-act', onclick: () => this.modal.close() }, 'Cancel'), h('button', { class: 'tb-act', onclick: own }, 'On its own'),
          h('button', { class: 'tb-act primary', autofocus: true, onclick: add }, h('span', { html: icon('plus', 18) }), 'In this game')] });
      return;
    }
    const n = ed.store.parts.length; const hasSample = (ed.sampleLevel?.parts?.length ?? 0) > 0;
    this.modal.show({ title: 'Start something new?', iconName: 'newfile', color: '#ff9a2e', size: 'small',
      body: h('div', { class: 'tb-confirm' }, h('div', { class: 'tb-big-ico', html: icon('warn', 34) }),
        h('p', { html: n ? `This clears the <b>${n} part${n === 1 ? '' : 's'}</b> in “${esc(ed.store.getLevel().name)}”.<br>Save it first if you want to keep it. You can also undo with ${kbdHtml('Ctrl Z')}.` : 'Your current level is empty.' })),
      foot: [h('button', { class: 'tb-act', onclick: () => this.modal.close() }, 'Cancel'),
        hasSample ? h('button', { class: 'tb-act primary', onclick: () => this.loadSample() }, h('span', { html: icon('sparkle', 18) }), 'Sample level') : null,
        h('button', { class: 'tb-act danger', autofocus: true, onclick: () => { ed.replaceLevel({ version: 1, name: 'My Level', settings: { sky: 'day', killY: -30, timeLimit: 0 }, parts: [] }, 'New level'); this.modal.close(); this.toast('Fresh start! (Ctrl+Z to undo)', 'good'); } }, h('span', { html: icon('newfile', 18) }), 'Empty level')] });
  }
  openSave() {
    const ed = this.ed; const field = h('input', { class: 'tb-text', type: 'text', value: ed.store.getLevel().name, maxlength: 60, autofocus: true, placeholder: 'Slot name', onkeydown: (e) => { if (e.key === 'Enter') doSave(); } });
    const list = h('div', { class: 'tb-slots' });
    const doSave = () => {
      const name = field.value.trim() || ed.store.getLevel().name || 'My Level';
      const exists = !!readSlots()[name];
      if (exists && !saveBtn.dataset.confirm) { saveBtn.dataset.confirm = '1'; saveBtn.lastChild.textContent = 'Overwrite “' + name.slice(0, 14) + '”?'; saveBtn.classList.add('danger'); saveBtn.classList.remove('primary'); return; }
      const ok = saveSlot(name, levelAlone(ed)); this.modal.close();
      if (ok) this.toast('Saved “' + name + '” — open it any time from Load', 'good', 2600);
      else this.toast('Browser storage is full: “' + name + '” is only kept until you close the page. Delete old saves (Load) or use Share → Copy code to keep it.', 'bad', 6000);
    };
    const saveBtn = h('button', { class: 'tb-act primary', onclick: doSave }, h('span', { html: icon('save', 18) }), h('span', {}, 'Save'));
    field.addEventListener('input', () => { delete saveBtn.dataset.confirm; saveBtn.lastChild.textContent = 'Save'; saveBtn.classList.add('primary'); saveBtn.classList.remove('danger'); });
    const slots = Object.entries(readSlots()).sort((a, b) => (b[1].savedAt || 0) - (a[1].savedAt || 0));
    list.append(...(slots.length ? slots.map(([nm, s]) => h('div', { class: 'tb-slot', style: { cursor: 'pointer' }, onclick: () => { field.value = nm; field.dispatchEvent(new Event('input')); field.focus(); } },
      h('div', { class: 'tb-slot-ico', html: icon('save', 20) }), h('div', { class: 'tb-slot-name' }, h('b', {}, nm), h('small', {}, `${s.count ?? s.level?.parts?.length ?? 0} parts • ${fmtDate(s.savedAt)}`)), h('small', { style: { color: 'var(--ink3)', fontWeight: 700 } }, 'overwrite')))
      : [h('div', { class: 'tb-empty' }, 'No saved levels yet.')]));
    this.modal.show({ title: 'Save level', iconName: 'save', color: 'var(--blue)', body: [h('div', { class: 'tb-field' }, field, saveBtn), h('div', { class: 'tb-sec-title' }, 'Your saves'), list] });
    setTimeout(() => field.select(), 40);
  }
  openLoad() {
    const ed = this.ed; const list = h('div', { class: 'tb-slots' });
    const render = () => {
      const slots = Object.entries(readSlots()).sort((a, b) => (b[1].savedAt || 0) - (a[1].savedAt || 0));
      const rows = slots.map(([nm, s]) => {
        const del = h('button', { class: 'tb-x', 'data-tip': 'Delete save', html: icon('trash', 18), onclick: (e) => {
          e.stopPropagation(); if (!del.dataset.armed) { del.dataset.armed = '1'; del.style.background = '#ffeded'; del.style.color = 'var(--red2)'; del.dataset.tip = 'Click again to delete'; this.tooltip.show(del); return; }
          deleteSlot(nm); this.tooltip.hide(); render(); } });
        return h('div', { class: 'tb-slot' }, h('div', { class: 'tb-slot-ico', html: icon('folder', 20) }),
          h('div', { class: 'tb-slot-name' }, h('b', {}, nm), h('small', {}, `${s.count ?? s.level?.parts?.length ?? 0} parts • ${fmtDate(s.savedAt)}`)),
          h('button', { class: 'tb-act primary', onclick: () => { const v = LevelStore.validate(s.level); ed.replaceLevel(v.level, 'Load ' + nm); this.modal.close(); this.toast('Loaded “' + nm + '” (Ctrl+Z to undo)', 'good'); } }, 'Load'), del);
      });
      list.replaceChildren(...(rows.length ? rows : [h('div', { class: 'tb-empty', html: icon('folder', 30) + 'No saved levels yet.<br>Use <b>Save</b> to keep your work in a slot.' })]));
    };
    render();
    const s = ed.sampleLevel;
    const sample = h('div', { class: 'tb-slot' }, h('div', { class: 'tb-slot-ico', html: icon('sparkle', 20), style: { color: '#e09a00' } }),
      h('div', { class: 'tb-slot-name' }, h('b', {}, s?.name || 'Sample level'), h('small', {}, s?.parts?.length ? `${s.parts.length} parts • built-in example` : 'Coming soon')),
      h('button', { class: 'tb-act go', disabled: !s?.parts?.length, style: { opacity: s?.parts?.length ? 1 : 0.5 }, onclick: () => this.loadSample() }, 'Open'));
    const nSc = (this.showcases?.().length || 0) + (this.specialShowcases?.().length || 0);
    const scBtn = nSc ? h('div', { class: 'tb-slot' }, h('div', { class: 'tb-slot-ico', html: icon('flag', 20), style: { color: '#2ec4b6' } }),
      h('div', { class: 'tb-slot-name' }, h('b', {}, 'Showcase levels'), h('small', {}, `${nSc} built-in level${nSc === 1 ? '' : 's'} from the worlds`)),
      h('button', { class: 'tb-act go', onclick: () => this.openWorlds('showcase', null) }, 'Browse')) : null;
    this.modal.show({ title: 'Load level', iconName: 'folder', color: '#2ec4b6', body: [h('div', { class: 'tb-sec-title' }, 'Example'), sample, scBtn, h('div', { class: 'tb-sec-title', style: { marginTop: '14px' } }, 'Your saves'), list] });
  }
  // ---------------- W3-18 share codes -> fx_share (src/editor/share, src/core/share): versioned, checksummed codes + .toybox files ----------------
  async copyText(text, ta) {
    let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { try { if (ta) { ta.focus(); ta.select(); ok = document.execCommand('copy'); } } catch (e2) {} }
    if (!ok && ta) { ta.focus(); ta.select(); }
    return ok;
  }
  // 'export' | 'json': the share dialog (code, link, parts, file); 'import': paste / open / drop a code or file
  openShare(tab = 'export') { installShare(this); return tab === 'import' ? openImportDialog({}) : openLevelExport(this); }
  // a #lvl= / #game= / #tb= link opened the page: preview it in the import dialog (never replaces the level silently)
  checkShareLink() { installShare(this); return shareCheckLink(); }
  // ---------------- W3-19 blueprint stamps ----------------
  openSaveStamp() {
    const ed = this.ed; const parts = ed.selectedParts();
    if (parts.length < 2) { this.toast(parts.length ? 'Select two or more parts to make a stamp (drag a box around them)' : 'Select some parts first: drag a box around them', 'info', 2200); return; }
    const field = h('input', { class: 'tb-text', type: 'text', maxlength: 40, autofocus: true, placeholder: 'Name your stamp', value: suggestStampName(ed, parts), onkeydown: (e) => { if (e.key === 'Enter') go(); } });
    const kinds = Object.entries(parts.reduce((o, p) => { o[p.type] = (o[p.type] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]);
    const go = () => {
      const d = ed.saveStamp(field.value); if (!d) return;
      this.modal.close(); this.cat = 'stamps'; this.search = ''; if (this.searchInput) this.searchInput.value = ''; this.renderGrid(); this.flashPalette();
      setTimeout(() => { const t = this.grid.querySelector(`[data-id="${CSS.escape(d.id)}"]`); t?.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1 }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }, 60);
      this.toast(`Saved stamp “${d.label}” in My Toys`, 'good', 2200);
    };
    this.modal.show({ title: 'Save as stamp', iconName: 'stamp', color: '#ff8a1f', size: 'small',
      body: h('div', {}, h('p', { style: { margin: '0 0 10px' } }, `Turn these ${parts.length} parts into a reusable stamp. Find it under `, h('b', {}, 'My Toys'), ' in the palette and place copies with one click.'),
        h('div', { class: 'tb-field' }, field), h('div', { class: 'tb-info-meta', style: { marginTop: '10px' } }, kinds.slice(0, 6).map(([t, n]) => h('span', { class: 'tb-chip' }, `${n} × ${ed.def(t)?.label ?? t}`)), kinds.length > 6 ? h('span', { class: 'tb-chip' }, `+${kinds.length - 6} more`) : null)),
      foot: [h('button', { class: 'tb-act', onclick: () => this.modal.close() }, 'Cancel'), h('button', { class: 'tb-act primary', onclick: go }, h('span', { html: icon('stamp', 18) }), 'Save stamp')] });
    setTimeout(() => field.select(), 40);
  }
}
Object.assign(EditorUI.prototype, paletteMethods, worldsMethods, titleMethods);
function toolInfo(id) {
  if (TOOL_INFO[id]) return TOOL_INFO[id];
  const t = getTool(id); return t ? { label: t.label, icon: t.icon || 'place', color: t.color || '#4d8dff' } : TOOL_INFO.select;
}
function suggestStampName(ed, parts) {
  const n = {}; for (const p of parts) { const l = ed.def(p.type)?.label; if (l) n[l] = (n[l] || 0) + 1; }
  const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return top ? (top[0] + ' set').slice(0, 40) : 'My stamp';
}
function fmtDate(t) { if (!t) return ''; try { const d = new Date(t); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }

// ======================================================================================================================
// V2-02 Editor shell: built-in commands, Menu, command palette (Ctrl+K or /), generated help + shortcut sheet, budget meter.
// Commands live in tools/registry.js so other streams add their own (registerCommand); everything below lists whatever is
// registered at the moment it opens, so nothing here goes stale.
// ======================================================================================================================
const SHELL_KEY = 'toybox.shell.v1';
const readShell = () => { try { const o = JSON.parse(getItem(SHELL_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
const writeShell = (patch) => { try { setItem(SHELL_KEY, JSON.stringify({ ...readShell(), ...patch })); } catch (e) {} };
// mouse / gesture rows of the shortcut sheet (not commands: drags and clicks handled by Editor.js)
const GESTURES = [
  { group: 'Mouse & camera', rows: [['Orbit the view', 'Right-drag / Alt drag'], ['Pan the view', 'Middle-drag / Space drag / Shift right-drag'], ['Pan with keys (Shift = faster)', 'W A S D'],
    ['Zoom', 'Wheel'], ['Focus the selection', 'F / Double-click']] },
  { group: 'Selecting', rows: [['Select a part', 'Click'], ['Add or remove a part', 'Shift click / Ctrl click'], ['Box select', 'Drag empty space, or Shift drag anywhere'], ['Copy a part\u2019s type (eyedropper)', 'I / Alt click'],
    ['Back to Select, deselect', 'Esc / Right-click'], ['Nudge the selection', '← → ↑ ↓'], ['Nudge it up or down', 'Shift ↑ / Shift ↓'], ['Nudge by 0.1 m', 'Alt with the arrow keys']] },
  { group: 'Building', rows: [['Place off-grid', 'Shift (held)'], ['Stay on the slice, whatever is in the way', 'Alt (held)'], ['Paint a row', 'Drag (Place tool)'], ['Keep a dragged piece at its height', 'Alt (held while dragging)'],
    ['Move the piece you are placing', '← → ↑ ↓'], ['Raise or lower it', 'Shift ↑ / Shift ↓'], ['Place it', 'Enter'], ['Orbit while placing (trackpad)', 'Alt Shift drag']] },
  { group: 'Line brush & Scatter', rows: [['Finish the line', 'Enter / Double-click'], ['Remove the last point', 'Backspace'], ['Cancel the line', 'Esc'], ['Spacing or scatter radius', '- / =']] },
  { group: 'Play', rows: [['Back to the editor', 'Backspace'], ['Rule log while playing', 'F9']] },
];
const KIND = {
  tool: { label: 'Tools', icon: 'select', color: '#4d8dff', w: 34 }, cmd: { label: 'Actions', icon: 'sparkle', color: '#8a5cf6', w: 26 }, panel: { label: 'Panels', icon: 'panelRight', color: '#16a99c', w: 22 },
  setting: { label: 'Settings', icon: 'sliders', color: '#f07a1a', w: 14 }, part: { label: 'Parts', icon: 'place', color: '#34c768', w: 6 }, level: { label: 'Levels & games', icon: 'flag', color: '#2ec4b6', w: 4 },
  group: { label: 'Groups & rules', icon: 'group', color: '#3f6fd8', w: 10 }, help: { label: 'Help', icon: 'help', color: '#e5a000', w: 0 },
};
const FILTERS = [['all', 'All'], ['act', 'Actions'], ['part', 'Parts'], ['setting', 'Settings'], ['level', 'Levels'], ['help', 'Help']];
const FILTER_KINDS = { act: ['tool', 'cmd', 'panel', 'group'], part: ['part'], setting: ['setting'], level: ['level'], help: ['help'] };

const shellMethods = {
  // ---------------- built-in commands (mirror Editor.js keys; display text only, Editor.js handles the keys) ----------------
  registerBuiltinCommands() {
    if (this._cmdsDone) return; this._cmdsDone = true;
    const ed = this.ed, ui = this, sel = () => ed.selection.size > 0;
    const C = (id, group, label, icon, run, o = {}) => registerCommand({ id, group, label, icon, run, builtin: true, ...o });
    let o = 0; const ord = () => (o += 1);
    // File
    C('file.new', 'File', '+ Level', 'newfile', () => ui.openNew(), { order: ord(), tip: 'Start an empty level, in the open game or on its own', keywords: 'new level add blank fresh clear start' });
    C('file.newGame', 'File', '+ Game', 'game', () => openGameBoard(ed, { view: 'library' }), { order: ord(), tip: 'Start a game: levels that connect, with worlds, saves and an ending', keywords: 'new game add start' });
    C('file.open', 'File', 'Open a saved level…', 'folder', () => ui.openLoad(), { order: ord(), keywords: 'load slot saves' });
    C('file.save', 'File', 'Save to a slot…', 'save', () => ui.openSave(), { order: ord(), keys: 'Ctrl S' });
    C('file.share', 'File', 'Share / export this level…', 'share', () => ui.openShare('export'), { order: ord(), tip: 'A code or link to send to a friend, or a .toybox file', keywords: 'export link send code file download save backup' });
    C('file.import', 'File', 'Import a level or game…', 'import', () => ui.openShare('import'), { order: ord(), tip: 'Paste a code or link, or open a .toybox file (or drop it on the window)', keywords: 'import open code link json paste file load friend' });
    C('file.library', 'File', 'My levels & games…', 'folder', () => openLibrary('levels'), { order: ord(), tip: 'Your saved levels and games: play, rename, duplicate, share, delete', keywords: 'library saves manage collection games levels' });
    C('file.download', 'File', 'Download this level as a file', 'save', () => downloadLevelFile(ed), { order: ord(), keywords: 'export file backup toybox save disk', menu: false });
    C('file.addToGame', 'File', 'Add this level to a game…', 'flag', () => openAddToGame(ed), { order: ord(), keywords: 'game world copy insert', menu: false });
    C('file.shareGame', 'File', 'Share / export the open game…', 'share', () => { const b = window.__tbGameBoard; b?.flush?.(); const g = b?.currentGame?.(); if (g) window.__tbShare?.openGameExport(structuredClone(g)); }, { order: ord(), keywords: 'game export code file download backup', enabled: () => !!window.__tbGameBoard?.currentGame?.(), menu: false });
    C('file.sample', 'File', 'Open the sample level', 'sparkle', () => ui.loadSample(), { order: ord(), enabled: () => (ed.sampleLevel?.parts?.length ?? 0) > 0, menu: false });
    // Edit
    C('edit.undo', 'Edit', 'Undo', 'undo', () => ed.undo(), { order: ord(), keys: 'Ctrl Z', enabled: () => ed.history.canUndo });
    C('edit.redo', 'Edit', 'Redo', 'redo', () => ed.redo(), { order: ord(), keys: 'Ctrl Y / Ctrl Shift Z', enabled: () => ed.history.canRedo });
    C('edit.duplicate', 'Edit', 'Duplicate', 'duplicate', () => ed.duplicate(), { order: ord(), keys: 'Ctrl D', enabled: sel });
    C('edit.copy', 'Edit', 'Copy', 'copy', () => ed.copy(), { order: ord(), keys: 'Ctrl C', enabled: sel });
    C('edit.paste', 'Edit', 'Paste', 'paste', () => ed.paste(), { order: ord(), keys: 'Ctrl V', enabled: () => !!ed.clipboard?.length });
    C('edit.delete', 'Edit', 'Delete selection', 'trash', () => ed.deleteSelection(), { order: ord(), keys: 'Del / Backspace', enabled: sel, keywords: 'remove erase' });
    C('edit.selectAll', 'Edit', 'Select all', 'selectAll', () => ed.selectAll(), { order: ord(), keys: 'Ctrl A' });
    C('edit.deselect', 'Edit', 'Deselect', 'close', () => ed.clearSelection(), { order: ord(), keys: 'Esc', enabled: sel, menu: false });
    C('edit.stamp', 'Edit', 'Save selection as a stamp…', 'stamp', () => ui.openSaveStamp(), { order: ord(), keys: 'Ctrl Shift S', enabled: () => ed.selection.size > 1, keywords: 'blueprint prefab template' });
    // Build (keys only; listed in the palette and the sheet, not the Menu)
    const B = (id, label, icon, run, keys, x = {}) => C(id, 'Build', label, icon, run, { order: ord(), keys, menu: false, ...x });
    B('build.rotate', 'Rotate 90°', 'rotate', () => ed.rotateSel(1), 'R / Shift R');
    B('build.turnL', 'Turn 15° left', 'rotateL', () => ed.yawSel(-15), 'Q');
    B('build.turnR', 'Turn 15° right', 'rotate', () => ed.yawSel(15), 'E');
    B('build.raise', 'Raise 0.5 m', 'up', () => ed.raise(0.5), 'PgUp', { enabled: sel });
    B('build.lower', 'Lower 0.5 m', 'down', () => ed.raise(-0.5), 'PgDn', { enabled: sel });
    B('build.drop', 'Drop to the ground', 'drop', () => ed.dropToGround(), 'End', { enabled: sel });
    B('build.layerUp', 'Slice up 0.5 m', 'up', () => ed.stepSlice(1), ']', { keywords: 'height level layer grid' });
    B('build.layerDown', 'Slice down 0.5 m', 'down', () => ed.stepSlice(-1), '[', { keywords: 'height level layer grid' });
    B('build.sliceFineUp', 'Slice up 0.1 m', 'up', () => ed.stepSlice(1, 'fine'), 'Shift ]', { keywords: 'height free fine layer grid' });
    B('build.sliceFineDown', 'Slice down 0.1 m', 'down', () => ed.stepSlice(-1, 'fine'), 'Shift [', { keywords: 'height free fine layer grid' });
    B('build.sliceJumpUp', 'Slice up five steps', 'up', () => ed.stepSlice(1, 'jump'), 'Alt ]', { keywords: 'height fast layer grid' });
    B('build.sliceJumpDown', 'Slice down five steps', 'down', () => ed.stepSlice(-1, 'jump'), 'Alt [', { keywords: 'height fast layer grid' });
    B('build.snap', 'Snap to grid', 'magnet', () => ed.toggleSnap(), 'G', { checked: () => ed.snap, keywords: 'grid align' });
    B('build.gizmoMove', 'Move gizmo', 'move', () => { ed.setTool('select'); ed.setGizmoMode('translate'); }, '1');
    B('build.gizmoRotate', 'Rotate gizmo', 'rotate', () => { ed.setTool('select'); ed.setGizmoMode('rotate'); }, '2');
    B('build.gizmoSize', 'Size gizmo', 'scale', () => { ed.setTool('select'); ed.setGizmoMode('scale'); }, '3', { keywords: 'scale resize stretch' });
    // View
    C('view.find', 'View', 'Find anything…', 'search', () => ui.openCmdk(), { order: ord(), keys: 'Ctrl K / /', palette: false });
    C('view.focus', 'View', 'Focus the selection', 'focus', () => ed.focusSelection(), { order: ord(), keys: 'F', keywords: 'frame zoom to center' });
    C('view.level', 'View', 'Level settings', 'flag', () => ui.showLevelSettings(), { order: ord(), tip: 'Sky, gravity, goals, hero, music and more', keywords: 'options sky gravity goal hero music weather' });
    C('view.sounds', 'View', 'Editor sounds', 'sound', () => ed.toggleSounds(), { order: ord(), checked: () => ed.prefs.sounds !== false, keywords: 'audio mute' });
    C('view.unlock', 'View', 'Show every part (unlock all)', 'unlock', () => ui.toggleUnlockAll(), { order: ord(), checked: () => unlockAllOn(), keywords: 'locked tokens all parts' });
    // editor core (V2-01): groups, lock / hide / isolate, layers, mirror / grow, settings clipboard, the Preview clock, games
    C('edit.group', 'Edit', 'Group selection', 'group', () => ed.groupSelection(), { order: ord(), keys: 'Ctrl G', enabled: sel, keywords: 'name set bundle tag' });
    C('edit.ungroup', 'Edit', 'Ungroup', 'group', () => ed.ungroupSelection(), { order: ord(), keys: 'Ctrl Shift G', enabled: () => !!ed.selectionGroup?.(), keywords: 'split break' });
    C('edit.fitfield', 'Edit', 'Fit Gravity Shape to what it surrounds', 'group', () => fitSelection(ed), { order: ord(), enabled: () => canFitSelection(ed), keywords: 'gravity field size pull resize' });
    C('edit.uncouple', 'Edit', 'Uncouple gravity fields', 'group', () => uncoupleSelection(ed), { order: ord(), enabled: () => canUncoupleSelection(ed), keywords: 'planet pull split separate gravity shape' });
    C('edit.lock', 'Edit', 'Lock selection', 'lock', () => ed.lockSelection(), { order: ord(), keys: 'Ctrl L', enabled: sel, keywords: 'freeze pin click through' });
    C('edit.unlockAll', 'Edit', 'Unlock all parts', 'unlock', () => ed.unlockAll(), { order: ord(), keys: 'Ctrl Shift L', keywords: 'unfreeze' });
    C('edit.copySettings', 'Edit', 'Copy settings', 'copy', () => ed.copySettings(), { order: ord(), keys: 'Ctrl Shift C', enabled: () => ed.selection.size === 1, keywords: 'properties style eyedropper', menu: false });
    C('edit.pasteSettings', 'Edit', 'Paste settings', 'paste', () => ed.pasteSettings(), { order: ord(), keys: 'Ctrl Shift V', enabled: () => !!ed.settingsClip && sel(), keywords: 'properties style apply', menu: false });
    B('build.mirrorX', 'Mirror left / right', 'scale', () => ed.mirrorSelection('x'), '', { enabled: sel, keywords: 'flip symmetry' });
    B('build.mirrorZ', 'Mirror front / back', 'scale', () => ed.mirrorSelection('z'), '', { enabled: sel, keywords: 'flip symmetry' });
    B('build.grow', 'Grow ×2', 'grow', () => ed.scaleSelectionBy(2), '', { enabled: sel, keywords: 'scale bigger double size' });
    B('build.shrink', 'Shrink ×½', 'scale', () => ed.scaleSelectionBy(0.5), '', { enabled: sel, keywords: 'scale smaller half size' });
    C('view.hide', 'View', 'Hide selection while building', 'eyeOff', () => ed.hideSelection(), { order: ord(), keys: 'H', enabled: sel });
    C('view.isolate', 'View', 'Isolate selection', 'eye', () => ed.isolateSelection(), { order: ord(), keys: 'Shift H', enabled: sel, keywords: 'solo only' });
    C('view.showAll', 'View', 'Show everything', 'eye', () => ed.showAll(), { order: ord(), keys: 'Alt H', keywords: 'unhide reveal' });
    C('view.layers', 'Panels', 'Layers', 'outliner', () => ui.togglePanel?.('outliner'), { order: ord(), keys: 'Ctrl O', keywords: 'outliner groups tree hide lock' });
    C('view.preview', 'View', 'Preview movers', 'preview', () => ed.togglePreview(), { order: ord(), keys: 'Space', checked: () => !!ed.preview?.on, keywords: 'animate run time clock motion', topbar: { priority: 30, label: 'Preview' } });
    C('game.make', 'File', 'Make this level a game', 'game', () => makeLevelAGame(ed), { order: ord(), enabled: () => !ed.editingGame, keywords: 'project title screen worlds save files' });
    C('game.board', 'File', 'Game Board', 'game', () => openGameBoard(ed), { order: ord(), enabled: () => !!ed.editingGame, keywords: 'project worlds levels unlocks' });
    // Play
    C('play.play', 'Play', 'Play from where Lad stands', 'play', () => ed.play(), { order: ord(), keys: 'P', menu: false, keywords: 'test run' });
    C('play.here', 'Play', 'Test from here', 'testhere', () => ed.playFromHere(), { order: ord(), keys: 'Shift P', menu: false, keywords: 'test run spawn' });
    // Browse (Toy Sets = the franchise browser; "World" now means a world of the maker's game)
    C('browse.showcase', 'Browse', 'Showcase levels', 'flag', () => ui.openWorlds('showcase', null), { legacy: true, order: ord(), tip: 'Built-in levels from every Toy Set to play or remix', keywords: 'examples demo play remix' });
    C('browse.toysets', 'Browse', 'Toy Sets', 'toybox', () => ui.openWorlds('worlds'), { legacy: true, order: ord(), tip: 'Every franchise and its part pack', keywords: 'franchise worlds sets packs' });
    C('browse.guide', 'Browse', 'Field Guide', 'map', () => ui.openWorlds('guide'), { order: ord(), tip: 'Every part you have spotted while playing', keywords: 'collection encyclopedia' });
    C('browse.buddy', 'Browse', 'Build Buddy', 'sparkles', () => openBuddy(ed), { legacy: true, order: ord(), tip: 'Ready-made set pieces for any Toy Set', keywords: 'recipes generate set piece helper' });
    C('browse.daily', 'Browse', 'Play the Daily Box', 'dice', () => import('../systems/boxgen.js').then((m) => m.playDailyBox(ui)).catch((e) => console.error('[boxgen]', e)), { order: ord(), tip: 'A fresh generated level every day', keywords: 'random generated challenge' });
    C('browse.title', 'Browse', 'Title screen', 'home', () => ui.showTitle?.(), { order: ord(), keywords: 'home main menu attic games' });
    // Help
    C('sky.settings', 'Level', 'Sky settings', 'sun', () => ui.showSkySettings(), { order: ord(), keywords: 'day night weather time clock calendar days countdown season skybox' });
    C('sky.skybox', 'Level', 'Open skybox editor', 'land', () => ui.ed.openSkybox(), { order: ord(), keywords: 'sky scenery hills clouds background horizon' });
    C('music.room', 'Level', 'Music Room', 'music', () => openMusicRoom(ui.ed), { order: ord(), keywords: 'song tune soundtrack melody compose instrument' });
    C('wardrobe.menu', 'Level', "Lad's wardrobe", 'costume', () => openWardrobeMenu(ui.ed, { scope: 'level' }), { order: ord(), keywords: 'clothes outfit costume hat class weapon dress wear' });
    C('achievements.menu', 'Level', 'Achievements', 'trophy', () => openAchievementsMenu(ui.ed), { order: ord(), keywords: 'stickers rewards trophies badges feats goals game' });
    C('weapons.menu', 'Level', 'Weapons', 'gear', () => openWeaponsMenu(ui.ed, { scope: 'level' }), { order: ord(), keywords: 'gear carry own durability uses break wear out heavy buff effect inventory loadout dying' });
    C('moves.menu', 'Level', "Lad's moves", 'motion', () => openMovesMenu(ui.ed, { scope: 'level' }), { order: ord(), keywords: 'moveset jump run spin punch crouch abilities follow-ups ruler' });
    C('level.deathZones', 'Level', 'Death zones', 'volume', () => ui.ed.setTool('deathzones'), { order: ord(), keywords: 'fall floor walls ceiling kill bottom pit' });
    C('help.sheet', 'Help', 'Help & shortcuts', 'help', () => ui.openHelp(), { order: ord(), keys: '? / F1', keywords: 'keys cheat sheet controls hotkeys' });
    C('help.coach', 'Help', 'First Level lesson', 'sparkle', () => ui.showCoach(), { order: ord(), keywords: 'tutorial tips intro how to build school' });
    C('help.controls', 'Help', 'Settings…', 'settings', () => Promise.resolve(globalThis.app?.openSettings?.()).catch((e) => console.error('[settings]', e)), { order: ord(), tip: 'Controls, camera, sound and display, the same as in play', keywords: 'game controls rebind keyboard mouse bindings sound volume camera display' });
  },
  showLevelSettings() { this.setMode('level'); for (const q of listPanels('right')) this.closePanel(q.id); this.ed.clearSelection(); this.schedulePanel(true); requestAnimationFrame(() => { this.propsScroll.scrollTop = 0; this.flashEl(this.props); }); },
  showSkySettings() {
    (this.ed.prefs.skyFolds ||= {}).all = true; this.ed.savePrefs(); this.showLevelSettings();
    setTimeout(() => { const el = this.props?.querySelector('.tbsky'); if (el) { this.propsScroll.scrollTop += el.getBoundingClientRect().top - this.propsScroll.getBoundingClientRect().top - 8; } }, 80);
  },
  flashEl(el) { el?.animate?.([{ boxShadow: '0 0 0 4px #4d8dff' }, { boxShadow: '0 0 0 0 rgba(77,141,255,0)' }], { duration: 700 }); },
  // ---------------- Menu (one button at far left: everything that used to crowd the top bar) ----------------
  toggleMainMenu() {
    if (menuOpen() && this._menuKind === 'main') { closeMenus(); return; }
    const ed = this.ed;
    const item = (c) => ({ id: c.id, label: c.label, icon: c.icon, keys: c.keys, sub: c.tip && c.group === 'Browse' ? null : null, disabled: !cmdEnabled(c, ed), checked: cmdChecked(c, ed), run: () => runCommand(c, ed, this) });
    const groups = new Map();
    for (const c of listCommands((x) => x.menu !== false && x.group)) { if (!groups.has(c.group)) groups.set(c.group, []); groups.get(c.group).push(item(c)); }
    const panels = [...listPanels().filter((p) => (p.dock !== 'right' && p.dock !== 'bottom') || panelVisible(p, ed)).map((p) => ({ label: p.title, icon: p.icon || (p.dock === 'bottom' ? 'panelBottom' : p.dock === 'mode' ? 'game' : p.dock === 'float' ? 'window' : 'panelRight'),
      keys: p.keys, checked: this.panelOpen(p.id), run: () => this.togglePanel(p.id) })), ...(groups.get('Panels') || [])];
    groups.delete('Panels');
    const order = ['File', 'Edit', 'View', 'Browse', 'Help'];
    const sec = (g) => ({ title: g, items: groups.get(g) || [] });
    const cols = [[sec('File'), sec('Edit')], [sec('Browse'), panels.length ? { title: 'Panels', items: panels } : null], [sec('View'), sec('Help'), ...[...groups.keys()].filter((g) => !order.includes(g)).map(sec)]];
    this._menuKind = 'main';
    const m = popMenu(this.uiRoot, this.menuBtn, cols.flat().filter(Boolean), { columns: 3, cls: 'tb-mainmenu', onClose: () => { this._menuKind = null; this.menuBtn.classList.remove('on'); } });
    // lay the sections out as three columns
    const secs = [...m.el.querySelectorAll('.tb-menu-sec')]; let k = 0;
    const colEls = cols.map((c) => { const col = h('div', { class: 'tb-menu-col' }); for (const s of c) if (s && s.items.length) col.append(secs[k++]); return col; }).filter((c) => c.children.length);
    m.el.replaceChildren(...colEls); this.menuBtn.classList.add('on');
    const r = this.menuBtn.getBoundingClientRect(); m.el.style.left = Math.max(8, Math.min(innerWidth - m.el.offsetWidth - 8, r.left)) + 'px';
  },
  // ---------------- keys the shell owns: Ctrl+K / '/' palette, '?' / F1 help, tool sub-mode digits ----------------
  installShellKeys() {
    this._shellKey = (e) => {
      if (!this.ed.active || e.defaultPrevented) return;
      if (this.cmdk && !this.cmdk.classList.contains('tb-hidden')) return; // the palette handles its own keys
      if (this.title || menuOpen() || this.modal.open) return;
      const ctrl = e.ctrlKey || e.metaKey;
      // Ctrl+K / Ctrl+Shift+P, '/' and Shift+/ (help) are Editor.onKey keys; only other keyboard layouts' '?' / '/' are caught here
      if (isTyping(e) || ctrl || e.altKey) return;
      if (e.code !== 'Slash' && e.key === '?') { e.preventDefault(); e.stopImmediatePropagation(); this.openHelp(); return; }
      if (e.code !== 'Slash' && e.key === '/') { e.preventDefault(); e.stopImmediatePropagation(); this.openCmdk(); return; }
      if (this.mode !== 'level' && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.setMode('level'); return; }
      if (this.mode !== 'level') return; // a workspace is up: the 3D editor's shortcuts sleep
      // Esc closes the top floating window first
      if (e.code === 'Escape') { const open = listPanels('float').filter((p) => this.openPanels.has(p.id)); if (open.length) { const top = open.sort((a, b) => (+this.panelViews.get(b.id).el.style.zIndex || 0) - (+this.panelViews.get(a.id).el.style.zIndex || 0))[0]; e.preventDefault(); e.stopImmediatePropagation(); this.closePanel(top.id); return; } }
      // sub-mode keys of the active registered tool
      const t = TOOL_INFO[this.ed.tool] ? null : getTool(this.ed.tool);
      if (t?.modes && !e.repeat) { const m = t.modes.find((x) => x.key && ('Digit' + x.key === e.code || 'Key' + String(x.key).toUpperCase() === e.code)); if (m) { e.preventDefault(); e.stopImmediatePropagation(); this.setToolMode(t, m.id); } }
    };
    addEventListener('keydown', this._shellKey, true);
  },
  // ---------------- command palette ----------------
  buildCmdk() {
    if (this.cmdk) return;
    this.cmdkInput = h('input', { type: 'text', class: 'tb-cmdk-input', spellcheck: 'false', autocomplete: 'off', placeholder: 'Find a tool, action, part, setting or help topic…', 'aria-label': 'Find anything',
      oninput: () => { this.cmdkSel = 0; this.renderCmdk(); }, onkeydown: (e) => this.cmdkKey(e) });
    this.cmdkChips = h('div', { class: 'tb-cmdk-chips', role: 'tablist' });
    this.cmdkList = h('div', { class: 'tb-cmdk-list', role: 'listbox' });
    this.cmdkFoot = h('div', { class: 'tb-cmdk-foot', html: '<span><kbd>↑</kbd><kbd>↓</kbd> choose</span><span><kbd>Enter</kbd> go</span><span><kbd>Tab</kbd> filter</span><span><kbd>Esc</kbd> close</span>' });
    const card = h('div', { class: 'tb-cmdk-card', role: 'dialog', 'aria-label': 'Find anything' },
      h('label', { class: 'tb-cmdk-head' }, h('span', { html: icon('search', 22) }), this.cmdkInput, h('kbd', { class: 'tb-cmdk-esc' }, 'Esc')), this.cmdkChips, this.cmdkList, this.cmdkFoot);
    this.cmdk = h('div', { class: 'tb-cmdk tb-hidden', onpointerdown: (e) => { if (e.target === this.cmdk) this.closeCmdk(); } }, card);
    this.uiRoot.append(this.cmdk);
  },
  openCmdk(query = '', filter = 'all') {
    if (!this.ed.active) return;
    this.buildCmdk(); closeMenus(); this.closePopovers(); this.tooltip.hide();
    this.cmdkFilter = filter; this.cmdkSel = 0; this.cmdkInput.value = query; this._cmdkCtx = this.cmdkContext();
    this.cmdk.classList.remove('tb-hidden'); this.cmdk.classList.add('in');
    this.renderCmdk();
    this.cmdkInput.focus(); this.cmdkInput.select();
  },
  closeCmdk() { if (!this.cmdk || this.cmdk.classList.contains('tb-hidden')) return false; this.cmdk.classList.add('tb-hidden'); this.cmdkInput.blur(); this._cmdkCtx = null; return true; },
  cmdkKey(e) {
    const n = this._cmdkItems?.length || 0;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (this.cmdkInput.value) { this.cmdkInput.value = ''; this.cmdkSel = 0; this.renderCmdk(); } else this.closeCmdk(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (n) { this.cmdkSel = (this.cmdkSel + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; this.syncCmdkSel(); } return; }
    if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); if (n) { this.cmdkSel = Math.max(0, Math.min(n - 1, this.cmdkSel + (e.key === 'PageDown' ? 8 : -8))); this.syncCmdkSel(); } return; }
    if (e.key === 'Tab') { e.preventDefault(); const i = FILTERS.findIndex((f) => f[0] === this.cmdkFilter); this.cmdkFilter = FILTERS[(i + (e.shiftKey ? -1 : 1) + FILTERS.length) % FILTERS.length][0]; this.cmdkSel = 0; this.renderCmdk(); return; }
    if (e.key === 'Enter') { e.preventDefault(); this.runCmdkItem(this._cmdkItems?.[this.cmdkSel]); return; }
    e.stopPropagation();
  },
  // snapshot taken when the palette opens: settings rows of the panel, groups, rules
  cmdkContext() {
    const ed = this.ed, ctx = { rows: [], groups: [], rules: [] };
    try {
      const where = ed.selection.size ? (ed.selection.size === 1 ? (ed.def(ed.selectedParts()[0]?.type)?.label || 'Part') : 'Selection') : 'Level';
      const seen = new Set();
      for (const lab of this.propsScroll.querySelectorAll('.tb-row > label, .tb-row-col > label')) {
        const t = lab.textContent.replace(/\s+/g, ' ').trim(); if (!t || t.length > 40 || seen.has(t)) continue; seen.add(t);
        ctx.rows.push({ label: t, where, el: lab.closest('.tb-row') || lab });
      }
    } catch (e) {}
    try {
      const counts = new Map(); for (const p of ed.store.parts) for (const g of partGroups(p)) counts.set(g, (counts.get(g) || 0) + 1);
      ctx.groups = [...counts].map(([name, n]) => ({ name, n }));
      ctx.rules = (ed.store.getLevel().ext?.rules || []).map((r, i) => ({ id: r.id || String(i), name: r.name || r.title || (r.when?.on ? 'When ' + r.when.on : 'Rule ' + (i + 1)) }));
    } catch (e) {}
    return ctx;
  },
  cmdkItems(q) {
    const ed = this.ed, out = []; const ql = q.trim();
    const push = (kind, o) => {
      const hits = []; const s = ql ? matchScore(ql, o.label, hits) : 1;
      const s2 = ql && o.keywords ? matchScore(ql, o.keywords) * 0.7 : 0;
      const sc = Math.max(s, s2); if (ql && !sc) return;
      out.push({ kind, ...o, hits: s >= s2 ? hits : [], score: sc + (KIND[kind]?.w || 0) + (o.boost || 0) });
    };
    // tools (+ their sub-modes)
    for (const [id, t] of Object.entries(TOOL_INFO)) push('tool', { id: 'tool:' + id, label: t.label, sub: t.tip, icon: t.icon, color: t.color, keys: t.key, keywords: 'tool ' + (t.keywords || ''), on: ed.tool === id, run: () => ed.setTool(id) });
    for (const t of listTools()) {
      push('tool', { id: 'tool:' + t.id, label: t.label, sub: t.tip || 'Tool', icon: t.icon, color: t.color, keys: t.keyLabel, keywords: 'tool ' + (t.keywords || ''), on: ed.tool === t.id, run: () => ed.setTool(t.id) });
      for (const m of t.modes || []) push('tool', { id: 'tool:' + t.id + ':' + m.id, label: t.label + ': ' + m.label, sub: m.tip || t.label + ' tool option', icon: m.icon || t.icon, color: t.color, keys: m.key, keywords: t.keywords, boost: -6,
        run: () => { if (ed.tool !== t.id) ed.setTool(t.id); this.setToolMode(t, m.id); } });
    }
    // commands
    for (const c of listCommands((x) => x.palette !== false)) push('cmd', { id: 'cmd:' + c.id, label: c.label, sub: c.tip || c.group, icon: c.icon, keys: c.keys, keywords: c.keywords, disabled: !cmdEnabled(c, ed), on: cmdChecked(c, ed), run: () => runCommand(c, ed, this) });
    // panels and workspaces
    for (const p of listPanels()) {
      const vis = p.dock !== 'right' && p.dock !== 'bottom' ? true : panelVisible(p, ed);
      push('panel', { id: 'panel:' + p.id, label: p.title, sub: p.tip || ({ right: 'Inspector tab', bottom: 'Drawer', float: 'Window', mode: 'Workspace' }[p.dock]), icon: p.icon || 'panelRight', keys: p.keys, keywords: 'panel open show ' + (p.keywords || ''),
        disabled: !vis, on: this.panelOpen(p.id), run: () => this.openPanel(p.id) });
    }
    if (listPanels('mode').length) push('panel', { id: 'panel:level', label: 'Level', sub: 'Back to building the level', icon: 'place', keywords: 'workspace editor 3d', on: this.mode === 'level', run: () => this.setMode('level') });
    // settings: rows of the inspector right now, skies, grid sizes
    for (const r of this._cmdkCtx?.rows || []) push('setting', { id: 'row:' + r.where + ':' + r.label, label: r.label, sub: r.where + ' setting', icon: 'sliders', keywords: r.where, run: () => this.gotoRow(r) });
    for (const sk of SKIES) push('setting', { id: 'sky:' + sk, label: 'Sky: ' + (SKY_INFO[sk]?.label || sk), sub: 'Level setting', icon: SKY_INFO[sk]?.icon || 'sun', keywords: 'sky weather background', boost: -4, on: ed.store.getLevel().settings.sky === sk, run: () => ed.setSettings({ sky: sk }, 'Sky') });
    for (const g of GRID_SIZES) push('setting', { id: 'grid:' + g, label: 'Grid size ' + (g === 0.5 ? '½' : g) + ' m', sub: 'Snap', icon: 'grid', keywords: 'snap grid', boost: -6, on: ed.snap && ed.gridSize === g, run: () => ed.setGridSize(g) });
    // groups and rules of this level
    for (const g of this._cmdkCtx?.groups || []) push('group', { id: 'group:' + g.name, label: g.name, sub: `Group • ${g.n} part${g.n === 1 ? '' : 's'} • select them`, icon: 'group', keywords: 'group select', run: () => this.selectGroup(g.name) });
    for (const r of this._cmdkCtx?.rules || []) push('group', { id: 'rule:' + r.id, label: r.name, sub: 'Rule', icon: 'logic', keywords: 'rule when then logic', run: () => this.openRule(r.id) });
    // parts, levels and help only once something is typed (they would drown the list)
    if (ql.length >= 2) {
      let defs = []; try { defs = (ed.registry.search?.(ql) || []).filter((d) => !d.hidden).slice(0, 10); } catch (e) {}
      const tpl = [...(ed.tplDefs?.values() || []), ...(ed.stampDefs?.values() || [])].filter((d) => matchScore(ql, d.label));
      [...tpl.slice(0, 4), ...defs].forEach((d, i) => {
        const hits = []; matchScore(ql, d.label || d.id, hits); const locked = isLocked(d); const cs = catStyle(shelfOf(d));
        out.push({ kind: 'part', id: 'part:' + d.id, label: d.label || d.id, sub: (locked ? 'Locked • ' : '') + (d.isTemplate ? (d.isStamp ? 'Stamp' : 'Template') : (CATEGORIES.find((c) => c.id === shelfOf(d))?.label || d.category)) + (getFranchise(d.franchise) ? ' • ' + getFranchise(d.franchise).label : ''),
          def: d, color: cs.color, icon: cs.icon, hits, score: 70 - i * 3 + (matchScore(ql, d.label) > 100 ? 25 : 0), locked, run: () => (locked ? this.lockedClick?.(d) : ed.pickType(d.id)) });
      });
      const scs = (() => { try { return [...(this.specialShowcases?.() || []), ...(this.showcases?.() || [])]; } catch (e) { return []; } })();
      let n = 0; for (const sc of scs) { if (n >= 5) break; const nm = sc.label || (typeof sc.level === 'function' ? null : sc.level?.name) || sc.modeLabel || sc.key || ''; if (!nm || !matchScore(ql, nm)) continue; n++;
        push('level', { id: 'sc:' + nm + n, label: nm, sub: 'Showcase level • play it', icon: 'flag', keywords: 'showcase play', run: () => { if (this.loadShowcase?.(sc)) setTimeout(() => ed.play(), 80); } }); }
      for (const [nm, sl] of Object.entries(readSlots())) push('level', { id: 'slot:' + nm, label: nm, sub: `Your save • ${sl.count ?? sl.level?.parts?.length ?? 0} parts • open it`, icon: 'folder', keywords: 'save open load', run: () => { const v = LevelStore.validate(sl.level); ed.replaceLevel(v.level, 'Load ' + nm); this.toast('Loaded “' + nm + '” (Ctrl+Z to undo)', 'good'); } });
      try { for (const g of listGames()) push('level', { id: 'game:' + g.id, label: g.title, sub: `Your game • ${g.levels} level${g.levels === 1 ? '' : 's'} • play it`, icon: 'game', keywords: 'game play', run: () => this.playMyGame?.(g.id) }); } catch (e) {}
      for (const grp of this.helpRows()) for (const r of grp.rows) push('help', { id: 'help:' + grp.group + ':' + r.label, label: r.label, sub: grp.group, icon: 'help', keys: r.keys, run: () => this.openHelp(r.label) });
    }
    return out;
  },
  renderCmdk() {
    const ql = this.cmdkInput.value, f = this.cmdkFilter || 'all';
    let items = this.cmdkItems(ql);
    if (f !== 'all') items = items.filter((x) => FILTER_KINDS[f].includes(x.kind));
    // dedupe by id, then rank: with no query show recents first, then tools and the Menu's actions
    const seen = new Set(); items = items.filter((x) => (seen.has(x.id) ? false : seen.add(x.id)));
    const counts = {}; for (const x of items) counts[x.kind] = (counts[x.kind] || 0) + 1;
    this.cmdkChips.replaceChildren(...FILTERS.map(([id, lbl]) => { const n = id === 'all' ? items.length : (FILTER_KINDS[id] || []).reduce((a, k) => a + (counts[k] || 0), 0);
      return h('button', { class: 'tb-cmdk-chip' + (f === id ? ' on' : ''), role: 'tab', onmousedown: (e) => e.preventDefault(), onclick: () => { this.cmdkFilter = id; this.cmdkSel = 0; this.renderCmdk(); this.cmdkInput.focus(); } }, lbl, ql && id !== 'all' ? h('small', {}, String(n)) : null); }));
    let sections;
    if (!ql.trim()) {
      const rec = (readShell().recent || []).map((id) => items.find((x) => x.id === id)).filter(Boolean).slice(0, 6);
      const rest = items.filter((x) => !rec.includes(x) && (x.kind === 'tool' && !x.id.split(':')[2] || x.kind === 'panel' || (x.kind === 'cmd' && getCommand(x.id.slice(4))?.menu !== false) || f !== 'all'));
      sections = [rec.length ? ['Recent', rec] : null, ...['tool', 'cmd', 'panel', 'setting', 'group', 'level', 'help'].map((k) => [KIND[k].label, rest.filter((x) => x.kind === k)])].filter((s) => s && s[1].length);
    } else {
      items.sort((a, b) => b.score - a.score || (a.disabled ? 1 : 0) - (b.disabled ? 1 : 0));
      const top = items.slice(0, 60);
      const byKind = new Map(); for (const x of top) { if (!byKind.has(x.kind)) byKind.set(x.kind, []); byKind.get(x.kind).push(x); }
      // the best hit always comes first in its own row ("Top hit"), then sections in order of their best score
      const best = top[0]; sections = best ? [['Top hit', [best]]] : [];
      for (const [k, list] of byKind) { const l = list.filter((x) => x !== best).slice(0, k === 'part' ? 10 : k === 'help' ? 6 : 8); if (l.length) sections.push([KIND[k].label, l]); }
    }
    const flat = []; const kids = [];
    for (const [title, list] of sections) {
      kids.push(h('div', { class: 'tb-cmdk-sec' }, title));
      for (const x of list) {
        const i = flat.length; flat.push(x);
        const k = KIND[x.kind] || KIND.cmd;
        const ico = x.def ? this.thumbEl(x.def, 34) : h('span', { class: 'tb-cmdk-ico', style: { '--c': x.color || k.color }, html: icon(x.icon || k.icon, 18) });
        kids.push(h('div', { class: 'tb-cmdk-row' + (x.disabled ? ' off' : '') + (x.on ? ' cur' : '') + (x.locked ? ' locked' : ''), role: 'option', 'data-i': i,
          onmousemove: () => { if (this.cmdkSel !== i) { this.cmdkSel = i; this.syncCmdkSel(false); } }, onmousedown: (e) => e.preventDefault(), onclick: () => this.runCmdkItem(x) },
        ico, h('div', { class: 'tb-cmdk-txt' }, h('b', { html: markHtml(x.label, x.hits) }), x.sub ? h('small', {}, x.sub) : null),
        x.on ? h('span', { class: 'tb-cmdk-on', html: icon('check', 15) }) : null,
        x.keys ? h('span', { class: 'tb-cmdk-keys', html: keysHtml(x.keys) }) : h('span', { class: 'tb-cmdk-kind' }, k.label.replace(/s$/, '').replace(/ & .*/, ''))));
      }
    }
    if (!flat.length) kids.push(h('div', { class: 'tb-cmdk-empty', html: icon('search', 28) + `<b>Nothing called “${esc(ql)}”</b><span>Try another word: a tool (“erase”), a part (“coin”), a setting (“gravity”) or a key (“undo”).</span>` }));
    this._cmdkItems = flat; this.cmdkSel = Math.min(this.cmdkSel || 0, Math.max(0, flat.length - 1));
    this.cmdkList.replaceChildren(...kids); this.cmdkList.scrollTop = 0; this.syncCmdkSel();
  },
  syncCmdkSel(scroll = true) {
    for (const r of this.cmdkList.querySelectorAll('.tb-cmdk-row')) { const on = +r.dataset.i === this.cmdkSel; r.classList.toggle('sel', on); r.setAttribute('aria-selected', String(on)); if (on && scroll) r.scrollIntoView({ block: 'nearest' }); }
  },
  runCmdkItem(x) {
    if (!x) return;
    if (x.disabled) { this.toast(x.kind === 'panel' ? `“${x.label}” is not available for this selection` : `“${x.label}” needs ${/select|dupl|copy|delete|raise|lower|drop|stamp/i.test(x.id) ? 'a selection first' : 'something else first'}`, 'info', 1800); return; }
    const rec = [x.id, ...(readShell().recent || []).filter((id) => id !== x.id)].slice(0, 12); writeShell({ recent: rec });
    this.closeCmdk();
    try { x.run(); } catch (e) { console.warn('[cmdk] run failed', x.id, e); this.toast('That did not work: ' + (e.message || e), 'bad'); }
  },
  gotoRow(r) {
    this.setMode('level'); for (const q of listPanels('right')) this.closePanel(q.id);
    let el = r.el; if (!el?.isConnected) { this.renderPanel(); el = [...this.propsScroll.querySelectorAll('.tb-row')].find((x) => x.querySelector('label')?.textContent.replace(/\s+/g, ' ').trim() === r.label); }
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('tb-row-flash'); setTimeout(() => el.classList.remove('tb-row-flash'), 1400);
    const inp = el.querySelector('input:not([type=range]), select, textarea, button'); if (inp) setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch (e) {} }, 250);
  },
  selectGroup(name) {
    const ed = this.ed; const ids = ed.store.parts.filter((p) => partGroups(p).includes(name)).map((p) => p.id);
    if (!ids.length) return; ed.setTool('select'); ed.setSelection(ids); ed.focusSelection(); this.toast(`Selected group “${name}” (${ids.length})`, 'good', 1400);
  },
  openRule(id) {
    const p = getPanel('rules') || listPanels().find((q) => /rule/i.test(q.id)); if (!p) { this.toast('Rules are edited in the Rules panel', 'info'); return; }
    this.openPanel(p.id); try { window.dispatchEvent(new CustomEvent('toybox:rule-focus', { detail: { id } })); } catch (e) {}
  },
  // ---------------- help & shortcut sheet: generated from the tool rail + command registry + gesture list ----------------
  helpRows() {
    const tools = Object.values(TOOL_INFO).map((t) => ({ label: t.label, key: t.key }));
    return shortcutRows({ tools, extra: GESTURES });
  },
  openHelp(filter = '') {
    const conflicts = keyConflicts();
    const grid = h('div', { class: 'tb-sheet' });
    const field = h('input', { class: 'tb-text tb-sheet-find', type: 'text', placeholder: 'Filter: type a word or a key (“undo”, “Shift”)…', spellcheck: 'false', value: filter, oninput: () => render() });
    const render = () => {
      const q = field.value.trim();
      const groups = this.helpRows().map((g) => ({ ...g, rows: g.rows.filter((r) => !q || matchScore(q, r.label + ' ' + g.group) || r.keys.toLowerCase().includes(q.toLowerCase())) })).filter((g) => g.rows.length);
      grid.replaceChildren(...(groups.length ? groups.map((g) => h('section', { class: 'tb-sheet-grp' }, h('h4', {}, g.group),
        g.rows.map((r) => h('div', { class: 'tb-sheet-row' }, h('span', {}, r.label), h('span', { class: 'tb-sheet-keys', html: keysHtml(r.keys) })))))
        : [h('div', { class: 'tb-empty', html: icon('search', 26) + 'No shortcut matches “' + esc(q) + '”.' })]));
    };
    render();
    const body = h('div', { class: 'tb-help' },
      h('div', { class: 'tb-tipcard tb-help-nutshell', html: icon('sparkle', 20) + '<div><b>Building in a nutshell:</b> pick a tool on the left rail, pick a part in the palette, click in the world to place it, then press the big green <b>Play</b>. Lost? Press <kbd>Ctrl</kbd><kbd>K</kbd> (or <kbd>/</kbd>) and type what you want. Everything autosaves.</div>' }),
      conflicts.length ? h('div', { class: 'tb-help-warn', html: icon('warn', 16) + 'Key clashes: ' + conflicts.map((c) => `<b>${esc(c.key)}</b> (${esc(c.ids.join(', '))}: ${esc(c.reason)})`).join('; ') }) : null,
      field, grid);
    this.modal.show({ title: 'Help & shortcuts', iconName: 'help', color: '#ffb21a', size: 'wide tb-helpmodal', body,
      foot: [h('button', { class: 'tb-act', onclick: (e) => { this.ed.toggleSounds(); e.currentTarget.lastChild.textContent = this.ed.prefs.sounds === false ? 'Sounds: off' : 'Sounds: on'; } }, h('span', { html: icon('sound', 18) }), h('span', {}, this.ed.prefs.sounds === false ? 'Sounds: off' : 'Sounds: on')),
        h('button', { class: 'tb-act', onclick: () => { this.modal.close(); runCommand('help.controls', this.ed, this); } }, h('span', { html: icon('settings', 18) }), 'Settings'),
        h('button', { class: 'tb-act', onclick: () => { this.modal.close(); import('../school/index.js').then((m) => { m.installSchool(this.ed); m.openSchoolBook(this.ed); }); } }, h('span', { html: icon('sparkle', 18) }), 'Maker School'),
        h('button', { class: 'tb-act', onclick: () => { this.modal.close(); this.showTitle?.(); } }, h('span', { html: icon('home', 18) }), 'Title screen'),
        h('button', { class: 'tb-act primary', onclick: () => this.modal.close() }, 'Close')] });
    setTimeout(() => { if (filter) { field.focus(); field.select(); } }, 40);
  },
  // ---------------- budget meter (editor_ux.md 11.2): status-bar pill, green / amber 70 % / red 100 % of the tightest budget ----------------
  scheduleBudget() { clearTimeout(this._budT); this._budT = setTimeout(() => this.refreshBudget(), 600); },
  budgets() {
    const ed = this.ed, parts = ed.store.parts, lvl = ed.store.getLevel();
    let movers = 0, patches = 0; for (const p of parts) { if (p.props?.$motion) movers++; if (p.type === 'terrain_patch') patches++; }
    let store = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); store += (k?.length || 0) + (localStorage.getItem(k)?.length || 0); } } catch (e) {}
    const shareLen = this._shareLen ?? null;
    return [
      { id: 'parts', label: 'Parts', v: parts.length, amber: 3000, red: 6000, why: 'Suggested for load time. Larger areas are allowed.', fmt: (v) => v.toLocaleString() },
      { id: 'movers', label: 'Moving things', v: movers, amber: 250, red: 500, why: 'Simulation time', fmt: (v) => v.toLocaleString() },
      { id: 'patches', label: 'Sculpt patches', v: patches, amber: 48, red: 96, why: 'Collision memory', fmt: (v) => v.toLocaleString() },
      { id: 'rules', label: 'Rules', v: (lvl.ext?.rules || []).length, amber: 200, red: 400, why: 'Rule checks each frame', fmt: (v) => v.toLocaleString() },
      shareLen == null ? null : { id: 'share', label: 'Share code size', v: shareLen, amber: LONG_CODE, red: LONG_CODE * 10, why: 'Long codes go in parts or as a file', fmt: (v) => (v / 1000).toFixed(1) + ' k' },
      { id: 'storage', label: 'Browser storage used', v: store * 2, amber: 3e6, red: 4.5e6, why: 'Browser quota (about 5 MB)', fmt: (v) => (v / 1e6).toFixed(2) + ' MB' },
    ].filter(Boolean);
  },
  refreshBudget() {
    if (!this.budgetPill) return;
    const bs = this.budgets(); const lv = (b) => (b.v >= b.red ? 2 : b.v >= b.amber ? 1 : 0);
    const worst = bs.reduce((w, b) => (lv(b) > lv(w) || (lv(b) === lv(w) && b.v / b.red > w.v / w.red) ? b : w), bs[0]);
    const lvl = ['green', 'amber', 'red'][lv(worst)]; const pct = Math.round((worst.v / worst.red) * 100);
    this.budgetPill.className = 'tb-budget ' + lvl;
    this.budgetPill.innerHTML = icon('gauge', 15) + `<span>${lvl === 'green' ? 'Budget OK' : esc(worst.label) + ' ' + pct + '%'}</span>`;
    this.budgetPill.dataset.sub = `Tightest: ${worst.label} ${worst.fmt(worst.v)} of ${worst.fmt(worst.red)}. Click for the breakdown.`;
    // share code size: real compression, debounced (async)
    clearTimeout(this._shareT);
    this._shareT = setTimeout(() => { const lv = this.ed.store.toJSON(); shareExportLevel(lv).then(({ code: c }) => { const n = c.length; if (n !== this._shareLen) { this._shareLen = n; this.refreshBudget(); } }).catch(() => {}); }, 2500);
  },
  openBudget() {
    const ed = this.ed; const bs = this.budgets();
    const row = (b) => { const f = Math.min(1, b.v / b.red); const cls = b.v >= b.red ? 'red' : b.v >= b.amber ? 'amber' : 'green';
      return h('div', { class: 'tb-bud-row ' + cls }, h('div', { class: 'tb-bud-top' }, h('b', {}, b.label), h('span', {}, b.fmt(b.v) + ' / ' + b.fmt(b.red))),
        h('div', { class: 'tb-bud-bar' }, h('i', { style: { width: (f * 100).toFixed(1) + '%' } }), h('em', { style: { left: (b.amber / b.red * 100).toFixed(1) + '%' } })), h('small', {}, b.why)); };
    const tris=[],byType=new Map(),camera=ed.camera||ed.scene3d.camera;
    camera?.updateMatrixWorld?.();
    const frustum=camera?.isCamera&&new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    let total=0,inView=0;
    for(const e of ed.scene3d.entries.values()){
      let n=0;
      // mergeStatic keeps source geometry for the editor and clears its layers.
      (e.model||e.holder)?.traverseVisible(o=>{
        if(!o.isMesh||!o.geometry||!o.layers.mask||o.material?.visible===false)return;
        const g=o.geometry;
        n+=(g.index?.count??g.attributes.position?.count??0)/3*(o.isInstancedMesh?o.count:1);
      });
      if(!n)continue;
      const type=e.part.type;
      total+=n;tris.push({id:e.part.id,type,n});
      if(!e.hidden&&(!frustum||frustum.intersectsBox(ed.scene3d.boxFor(e))))inView+=n;
      let group=byType.get(type);
      if(!group){group={type,n:0,count:0};byType.set(type,group)}
      group.n+=n;group.count++;
    }
    const fmt=n=>Math.round(n).toLocaleString();
    const heavy=tris.sort((a,b)=>b.n-a.n).slice(0,6);
    const groups=[...byType.values()].sort((a,b)=>b.n-a.n).slice(0,6);
    const body=h('div',{class:'tb-bud'},bs.map(row),
      h('div',{class:'tb-bud-row'},
        h('div',{class:'tb-bud-top'},h('b',{},'Triangles in this area'),h('span',{},fmt(total))),
        h('div',{class:'tb-bud-top'},h('b',{},'In camera view ≈'),h('span',{},fmt(inView))),
        h('div',{class:'tb-bud-bar'},h('i',{style:{width:(total?100*inView/total:0).toFixed(1)+'%'}})),
        h('small',{},'The bar shows the share in view. There is no area triangle cap. Counts include whole models even when partly hidden. Shadows, effects and active enemies also affect frame rate.')),
      groups.length?h('div',{class:'tb-bud-heavy'},h('b',{},'Largest totals by piece type'),groups.map(g=>h('div',{},h('span',{},(ed.def(g.type)?.label||g.type)+' × '+g.count),h('span',{},fmt(g.n))))):null,
      heavy.length?h('div',{class:'tb-bud-heavy'},h('b',{},'Largest individual pieces'),heavy.map(t=>h('div',{},h('span',{},ed.def(t.type)?.label||t.type),h('span',{},fmt(t.n))))):null,
      h('p',{class:'tb-pop-note'},'For big worlds, playtest the busiest view. Separately loaded areas keep interiors and distant districts out of the current scene.'));
    this.modal.show({ title: 'Level budget', iconName: 'gauge', color: '#2b9a4a', body,
      foot: [heavy.length ? h('button', { class: 'tb-act', onclick: () => { this.modal.close(); ed.setTool('select'); ed.setSelection(heavy.map((t) => t.id)); ed.focusSelection(); } }, h('span', { html: icon('select', 18) }), 'Show me what is heavy') : null,
        h('button', { class: 'tb-act primary', onclick: () => this.modal.close() }, 'Close')] });
  },
};
Object.assign(EditorUI.prototype, shellMethods);
