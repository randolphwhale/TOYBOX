import { movementGuide } from './hud/movementGuide.js';
import {storyFor,openBook} from './StoryBook.js';
import { h } from '../editor/dom.js';
import { moveLabel } from '../play/player/moveset.js';
import { PhotoMode } from './photo.js';
import { createKeyState, createMenuNav } from '../input/MenuNav.js';
import { padKeys } from '../input/padKeys.js';
import { glyphInfo, shiftInfo, getFamily, onGlyphChange } from '../input/glyphs.js';
import { getBindings } from '../input/Bindings.js';
import { openStickerBook } from './hud/stickers.js';
import { openModal } from '../input/uiStack.js';
import { collectibleOf } from '../game/GameProject.js';
import { Pane, grid } from './handheld/pane.js';
import { C, calm as still, fill, face, under, rr, clipped, poly, drawKey, keyWidth } from './handheld/style.js';
import { dome, pom, brim, cloth, band, button as wool } from './handheld/clothes.js';
import { drawText, textWidth, fitText } from './handheld/letters.js';
import { movePicture, PIC } from './handheld/movePictures.js';
import { MOUSE, MOUSE_W, SHIFT_ROOM } from '../input/mouseShape.js';

// The pause menu: Lad's hat on a cloth with a few short pages, drawn on the picture's own pixels (ui/handheld/clothes.js).
//   new PauseOverlay(uiRoot, {onResume, onRestart, onExit, getApp?, exitLabel?}); show(); hide();
//   PAGES: Paused (resume, restart, moves, settings, exit, and Lad's map / journal / weapons / wardrobe / story / achievements when the level has them), Extras (photo,
//   mutators, edit level, ghost, helping hand), Mutators, Moves (two pages to flip between, Moves and Attacks: w, 2026-12-29). No setting stands here: they are all in Settings, each of them once (w,
//   2026-12-25; dev/qa/successor/oneSettings.test.mjs)
// Every line is a real <button> laid over its drawing (invisible, it only catches the mouse and names itself to screen readers).
// Keys: arrows / WASD move, Enter / Space / Q choose, Esc goes back a page and resumes on the first one,
// P resumes. The menu is a modal of src/input/uiStack.js, which owns Esc, the cursor and the pointer: closing it re-grabs the pointer, or shows
// a small "click to resume" chip when the browser refuses an Esc press. Controller: d-pad or stick, A or X choose, B goes back, Start resumes.
// The Moves page is GENERATED from the action map (input/Bindings.js + input/glyphs.js) for the active input family (keys + mouse / two
// hands / gamepad) and what Lad is doing (on foot / riding / climbing / swimming), so it is right after any rebinding.
const MUTATORS = [['lowGrav', 'Low gravity'], ['bigHeads', 'Big heads'], ['bouncy', 'Bouncy'], ['oneHit', 'One hit'], ['mirror', 'Mirror'], ['coinsplosion', 'Coinsplosion'], ['giantEnemies', 'Giant enemies'], ['tinyPlayer', 'Tiny hero']];
// key list rows: [label, actions[], joiner?] ('/' = alternatives, '' = one cluster)
const FOOT_KEYS = [['Move', ['up', 'left', 'down', 'right'], ''], ['Run', ['run']], ['Jump', ['jump']], ['Crouch / pound', ['crouch']], ['Interact', ['action']], ['Dive / roll', ['dive']], ['Spin', ['spin']], ['Attack / cast', ['attack']], ['Hold/throw', ['action'], '', '', 'grabFoe'], ['Put down', ['attack'], '', '', 'grabFoe'], ['Aim', ['aim']],
  ['Quick cast', ['cast']], ['Choose spell', ['spell1', 'spell6'], '–'], ['Change gear', ['swap']], ['Drop gear', ['drop']], ['Call mount', ['whistle']], ['Change clothes (hold)', ['swap']], ['Look', ['lookLeft', 'lookUp', 'lookDown', 'lookRight'], ''],
  ['Camera behind', ['recentre']], ['Zoom', ['zoomIn', 'zoomOut'], '/'], ['Retry (hold)', ['respawn'], '', 'global'], ['Editor', ['backToEditor'], '', 'global']];
const VEHICLE_KEYS = [['Throttle / brake', ['up', 'down'], '/'], ['Steer', ['left', 'right'], '/'], ['Hop / rise', ['jump']], ['Special / descend', ['crouch']], ['Use / fire', ['attack']],
  ['Trick', ['trick']], ['Horn', ['whistle']], ['Look back', ['lookBack']], ['Get out', ['action']], ['Look', ['lookLeft', 'lookUp', 'lookDown', 'lookRight'], ''],
  ['Zoom', ['zoomIn', 'zoomOut'], '/'], ['Retry (hold)', ['respawn'], '', 'global'], ['Editor', ['backToEditor'], '', 'global']];
// in a kart (play/kartInput.js); it goes by itself
const KART_KEYS = [['Steer', ['steer']], ['Drift, charge a jump', ['drift']], ['Slow (twice: back)', ['brake']], ['Use item', ['item']], ['Look behind', ['look']], ['Horn', ['horn']],
  ['Trick in the air', ['trick']], ['Get out', ['action'], '', 'vehicle'], ['Retry (hold)', ['respawn'], '', 'global'], ['Editor', ['backToEditor'], '', 'global']];
// The Attacks page with empty hands (with a weapon in them it lists that weapon's moves instead: systems/weaponMoves.js): [move id (player/moveset.js), steps, a word in front]; a step is the actions pressed together. Moves the maker took away are left out.
const R = ['attack'], S = ['crouch', 'attack'];
const COMBOS = [['punchCombo', [R, R, R], 'Upper hook'], ['burstKick', [R, R, S]], ['downPunch', [R, S, R]], ['flipKick', [R, S, S]]];
const SINGLES = [['bigPunch', [R], 'Hold: big punch'], ['tornado', [['spin', 'attack']], 'Hold: whirl'], ['bigKick', [S], 'Hold: sky kick'], ['spinPunch', [['spin', 'attack']]], ['sweepKick', [S], 'Sweep, standing'], ['slideKick', [S], 'Slide, moving'], ['runPunch', [R], 'Punch, running'], ['flyKick', [['dive', 'attack']]],
  ['slap', [['tiptoe', 'spin']]], ['airPunch', [['jump'], R]], ['backKick', [['crouch', 'jump'], R]], ['spin', [['spin']], 'Spin']];
// Keys pressed together, as one picture on the cream card: both mouse buttons filled in on one mouse, or the first key small over the lower left of the second
const isMouse = (k) => /^Mouse[012]$/.test(k.code || ''), isShift = (k) => /^Shift/.test(k.code || ''), SMALL = 0.74;
const aside = (k, b) => (isShift(k) ? SHIFT_ROOM + (isMouse(b) ? 0 : 5) : Math.round(keyWidth(k) * SMALL) - 6);
const togetherWidth = ([a, b, c]) => (c ? aside(a, b) + togetherWidth([b, c]) : !b ? keyWidth(a) : isMouse(a) && isMouse(b) ? MOUSE_W : aside(a, b) + keyWidth(b));
function drawTogether(g, [a, b, c], x, y) {
  if (!b) return drawKey(g, a, x, y);
  if (isMouse(a) && isMouse(b)) { [a, b].forEach((k) => clipped(g, (c) => c.rect(k.code === 'Mouse2' ? x + MOUSE_W / 2 : x - 2, y - 3, MOUSE_W / 2 + 2, 28), () => drawKey(g, k, x, y))); return MOUSE_W; }
  const room = aside(a, b); if (c) drawTogether(g, [b, c], x + room, y); else drawKey(g, b, x + room, y); g.save();
  if (isShift(a)) { const p = new Path2D(MOUSE.shift); g.translate(x + SHIFT_ROOM, y - 1); g.strokeStyle = C.cream; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke(p); g.fillStyle = C.ink; g.fill(p); }
  else { g.translate(x, y + 8); g.scale(SMALL, SMALL); fill(g, C.cream, rr(-3, -3, keyWidth(a) + 6, 27, 7)); drawKey(g, a, 0, 0); }
  g.restore(); return room + togetherWidth([b, c]);
}
// the picture of the move a line stands for, the same as everywhere else (ui/handheld/movePictures.js); lines that are no move have none
const MOVE_OF = { foot: { run: 'run', jump: 'jump', crouch: 'groundPound', spin: 'spin', attack: 'punch' }, swim: { jump: 'waterJump', spin: 'swimDash' }, climb: { jump: 'climbLeap' } }, PICS = 24;
const FAMILY_NAME = { km: 'Keys + mouse', th: 'Two hands on keys', pad: 'Gamepad' };
const TITLES = { main: 'Paused', extras: 'Extras', muts: 'Mutators', attacks: 'Attacks' }, PARENT = { extras: 'main', moves: 'main', attacks: 'main', muts: 'extras' };
export class PauseOverlay {
  constructor(root, handlers = {}) {
    this.root = root || document.body; this.handlers = handlers; this.photo = new PhotoMode(this.root); this.page = 'main'; this.from = {}; this.all = [];
    // o.say: the words when they are not the drawn ones; o.on: a wool button that is done up or not
    const B = (cls, label, fn, o = {}) => { const b = h('button', { class: ('pause-b ' + cls).trim(), onclick: () => fn() }, label); b.label = label; b.o = o; this.all.push(b); return b; };
    const to = (page) => () => this.open(page);
    this.resumeBtn = B('pause-resume', 'Resume', () => this.resume()); this.restartBtn = B('', 'Restart', () => { this.handlers.onRestart?.(); this.resume(); });
    this.exitBtn = B('pause-exit', 'Back to editor', () => { this.hide(); this.handlers.onExit?.(); });
    this.extraBtn = B('pause-extras', 'Extras', to('extras')); this.backBtn = B('pause-back', 'Back', () => this.backKey());
    // Lad's own things, when this level has them
    this.mapBtn = B('pause-map', 'Map', () => this.openMap()); this.journalBtn = B('pause-journal', 'Journal', () => this.openJournal());
    this.wearBtn = B('pause-wardrobe', 'Wardrobe', () => { this.resume(); this.app()?.world?.ctx?.wardrobe?.open(); }); this.storyBtn = B('', 'Story', () => openBook(this));
    this.achBtn = B('pause-achievements', 'Achievements', () => openStickerBook({ of: this.app()?.world?.ctx?.achievements, onClose: () => this._again() }));
    this.armsBtn = B('pause-weapons', 'Weapons', () => { this.resume(); this.app()?.world?.ctx?.equipment?.open?.(); });
    this.movesBtn = B('pause-moves', 'Moves', to('moves')); this.setBtn = B('pause-settings', 'Settings', () => this.openSettings()); // every setting lives there (src/front/settings.js, App.openSettings)
    // the arrows on the brim that flip between Moves and Attacks; left and right (Q and R too) do the same, so the chosen line never leaves Back
    this.flipBtns = [B('pause-flip', 'Page before', () => this.flip()), B('pause-flip', 'Next page', () => this.flip())];
    this.photoBtn = B('pause-photo', 'Photo', () => this.openPhoto()); this.mutBtn = B('', 'Mutators', to('muts'));
    this.editBtn = B('pause-edit', 'Edit level', () => this.editLevel()); // a built-in game makes a copy of the level first (App.editCurrentLevel)
    this.ghostBtn = B('pause-ghost', 'Record a ghost', () => { // up to two minutes; a ghost guide is added when the maker returns to the editor
      const app = this.app(); if (!app?.canRecordGhost) return;
      if (app.ghostCapture && !app.ghostCapture.stopped) app.ghostCapture.stop(); else app.ghostCapture = app.editor.recordGhost(app.world.ctx);
      this.resume();
    });
    // "Helping Hand" when the game offers it: after a few tries on a level it may be skipped (cleared without stars). Off by default, per save
    this.assistBtn = B('pause-assist', 'Helping Hand', () => this.toggleAssist(), { on: () => !!this.runner()?.assistOn?.() }); this.skipBtn = B('pause-skip', 'Skip level', () => this.skipLevel());
    this.mutChips = MUTATORS.map(([id, label]) => B('pause-mut', label, () => { const s = this.mutSel; if (s.has(id)) s.delete(id); else s.add(id); this.paint(); }, { on: () => this.mutSel?.has(id) }));
    this.goBtn = B('pause-go', 'Restart with these', () => this.applyMutators([...this.mutSel || []]));
    this.kindsEl = h('div', { class: 'pause-kinds' }); this.keysHead = h('div', { class: 'pause-keyshead' }); this.keys = h('div', { class: 'pause-keys' });
    this.pane = new Pane('pause-pane'); this.card = h('div', { class: 'pause-card', onclick: (e) => e.stopPropagation() }, ...this.all, h('div', { class: 'hh-text' }, this.kindsEl, this.keysHead, this.keys));
    this.el = h('div', { class: 'pause tb-hidden', role: 'dialog', 'aria-label': 'Paused', onclick: () => this.resume() }, this.pane.el, this.card); this.root.append(this.el);
    this.navRows = this.baseRows(); this.cur = [0, 0];
    this.card.addEventListener('mousemove', (e) => { const b = e.target.closest?.('button'); if (!b) return; for (let r = 0; r < this.navRows.length; r++) { const c = this.navRows[r].indexOf(b); if (c >= 0 && (r !== this.cur[0] || c !== this.cur[1])) this.focusAt(r, c); } });
    onGlyphChange(() => { if (this.visible) { this.fillLists(); } });
    // keyboard: capture + stop so menu keys never reach the game's input
    this.navKeys = createKeyState(null);
    this.pad = padKeys((c, on) => { if (c !== 'Start') this.navKeys.feed(c, on); else if (on && !this.storyModal) this._start = true; }, { 9: 'Start' });
    const handle = (e, down) => {
      if (!this.visible || !this.modal?.isTop) return;
      const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      this.navKeys.feed(e.code, down);
      if (/^(Arrow|Key[WASDEPQR]$|Enter|NumpadEnter|Space|Escape|Backspace)/.test(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    addEventListener('keydown', (e) => { if (!e.repeat) handle(e, true); else if (this.visible && this.modal?.isTop && /^(Arrow|Space|Enter)/.test(e.code)) e.preventDefault(); }, true);
    addEventListener('keyup', (e) => handle(e, false), true);
  }
  // per render frame while visible: menu nav + gamepad (the world, and so Input.poll, is stopped)
  _loop(t) {
    if (!this.visible) { this._raf = 0; return; }
    const dt = this._lt ? Math.min(0.1, (t - this._lt) / 1000) : 0; this._lt = t;
    if (this.modal?.isTop) this.pad.poll(); else this.pad.reset();
    if (this._start) { this._start = false; this._raf = 0; this.resume(); return; }
    const mine = !this.storyModal && !!this.modal?.isTop; // Controls / photo on top own the keys
    if(this.storyModal?.open && this.modal?.isTop){
      const d=this.storyModal,r=this.nav.update(dt);
      const choices=[...d.querySelectorAll('button:not(:disabled)')];
      const index=choices.indexOf(document.activeElement);
      if(r.back)d.close();
      else if(r.dy||r.dx)choices[(Math.max(0,index)+(r.dy||r.dx)+choices.length)%choices.length]?.focus();
      else if(r.confirm)choices[index]?.click();
    }
    if (mine) {
      const r = this.nav.update(dt);
      if (r.dy) { let nr = this.cur[0] + r.dy; nr = r.repeat ? Math.max(0, Math.min(this.navRows.length - 1, nr)) : (nr + this.navRows.length) % this.navRows.length; this.focusAt(nr, Math.min(this.cur[1], this.navRows[nr].length - 1)); }
      if ((r.dx && !r.repeat || r.tabPrev || r.tabNext) && this.flips()) this.flip();
      else if (r.dx) { const row = this.navRows[this.cur[0]]; const nc = this.cur[1] + r.dx; if (nc >= 0 && nc < row.length) this.focusAt(this.cur[0], nc); }
      if (r.confirm) this.focused()?.click();
      if (r.back) this.backKey();
      if (this.navKeys.isDown('KeyP') && !this._pHeld && this._pArmed) { this._pHeld = true; this.resume(); return; }
      if (!this.navKeys.isDown('KeyP')) { this._pHeld = false; this._pArmed = true; }
    }
    if (this.visible) this.paint();
    this._raf = requestAnimationFrame((tt) => this._loop(tt));
  }
  // Esc / Backspace / gamepad B: back a page, and resume from the first. The pointer comes back by itself, or (an Esc press is no user
  // activation) the stack shows its one-line "click to resume" chip instead of this menu.
  backKey() { if (this.storyModal) { this.storyModal.close(); return; } if (this.page !== 'main') this.open(PARENT[this.page], true); else this.resume(); }
  focused() { return this.navRows[this.cur[0]]?.[this.cur[1]]; }
  focusAt(r, c) { const was = this.focused(); was?.classList.remove('nav-focus'); this.cur = [r, c]; this.focused()?.classList.add('nav-focus'); if (was !== this.focused()) this._hop = performance.now(); this.paint(); }
  // opens the page a line is on and puts the focus there
  focusOn(b) { for (const p of Object.keys(PARENT).concat('main')) { const rows = this.rowsOf(p); for (let r = 0; r < rows.length; r++) if (b !== this.backBtn && rows[r].includes(b)) { this.open(p); this.focusAt(r, rows[r].indexOf(b)); return true; } } return false; }
  app() { try { return this.handlers.getApp?.() || (typeof window !== 'undefined' ? window.app : null); } catch (e) { return null; } }
  openPhoto() {
    const app = this.app();
    if (!app?.world) return;
    this.hide();
    if (!this.photo.open(app, { onClose: () => this.show() })) this.show();
  }
  _again() { if (!this.visible) return; this.renderKeys(); this.nav?.reset(); this.focusAt(this.cur[0], this.cur[1]); }
  // ---- pages: rows of buttons, as the keys walk them
  rowsOf(page) {
    const back = [this.backBtn];
    switch (page) {
      case 'extras': return [[this.photoBtn], this.mayMutate() && [this.mutBtn], this.inGame() ? [this.editBtn] : this.app()?.canRecordGhost && [this.ghostBtn], this.assist().offer && [this.assistBtn], back].filter(Boolean);
      case 'muts': return [0, 2, 4, 6].map((i) => this.mutChips.slice(i, i + 2)).concat([[this.goBtn], back]);
      case 'moves': case 'attacks': return [back];
      default: {
        const own = [this.mapHere() && this.mapBtn, (this.rpg() || this.app()?.world?.ctx?.journal?.any) && this.journalBtn, this.app()?.world?.ctx?.equipment?.hasMenu && this.armsBtn, this.mayChange() && this.wearBtn, storyFor(this.app()) && this.storyBtn, this.app()?.world?.ctx?.achievements?.list.length && this.achBtn].filter(Boolean);
        return [this.resumeBtn, this.assist().skip && this.skipBtn, this.restartBtn, this.movesBtn, this.setBtn, this.extraBtn, this.exitBtn].filter(Boolean).map((b, i) => (own[i] ? [b, own[i]] : [b]));
      }
    }
  }
  flips() { return (this.page === 'moves' || this.page === 'attacks') && this.canAttack(); } // riding, or with every attack taken away, there is only the one page
  flip() { if (!this.flips()) return; const to = this.page === 'moves' ? 'attacks' : 'moves', from = this.from[this.page]; this.open(to); this.from[to] = from; }
  // both lists, because the two pages are one size and the hat stays where it is; the page that shows comes last and leaves its words for screen readers
  fillLists() { if (this.page === 'attacks') { this.renderKeys(); this.listAttacks(); } else { if (this.canAttack()) this.listAttacks(); this.renderKeys(); } }
  baseRows() { return this.rowsOf(this.page); }
  open(page, back = false) {
    if (page === 'muts') { const cur = (this.app()?.world?.level?.settings || {}).mutators; this.mutSel = new Set(Array.isArray(cur) ? cur : []); }
    const f = this.focused(); f?.classList.remove('nav-focus'); if (!back) this.from[page] = f; const last = back ? this.from[this.page] : null;
    this.page = page; if (page === 'moves' || page === 'attacks') this.fillLists(); this.navRows = this.baseRows(); this._turn = performance.now();
    const on = new Set(this.navRows.flat()); if (this.flips()) this.flipBtns.forEach((b) => on.add(b)); for (const b of this.all) b.classList.toggle('tb-hidden', !on.has(b));
    const r = Math.max(0, this.navRows.findIndex((x) => x.includes(last))); this.focusAt(r, Math.max(0, this.navRows[r].indexOf(last)));
  }
  // in a game the maker decides whether players may change its rules
  mayMutate() { const r = this.runner(); return !r || r.game?.options?.playerChanges === true; }
  runner() { try { const r = this.app()?.runner; return r && !r.disposed ? r : null; } catch (e) { return null; } }
  assist() { const r = this.runner(); try { const offer = !!r?.assistOffer?.(); return { offer, skip: offer && !!r.canSkip?.() }; } catch (e) { return { offer: false, skip: false }; } }
  toggleAssist() { const r = this.runner(); if (!r?.setAssist) return; try { r.setAssist(!r.assistOn()); } catch (e) { console.error('[pause assist]', e); } this.paint(); }
  skipLevel() { const r = this.runner(); if (!r?.canSkip?.()) return; this.resume(); try { r.skipLevel(); } catch (e) { console.error('[pause skip]', e); } }
  inGame() { return !!this.runner(); }
  openSettings() { const a = this.app(); if (!a?.openSettings) return; a.openSettings({ onClose: () => this._again() }).catch((e) => console.error('[pause settings]', e)); }
  editLevel() { const a = this.app(); if (!a?.editCurrentLevel) return; this.hide(); try { a.editCurrentLevel(); } catch (e) { console.error('[pause edit]', e); } }
  quest() { try { return this.app()?.world?.ctx?.kits?.quest || null; } catch (e) { return null; } }
  mayChange() { return !!this.app()?.world?.ctx?.wardrobe?.mayChange(); }
  mapHere() { return !!this.app()?.world?.ctx?.journal?.has?.('map'); }
  openMap() { const J = this.app()?.world?.ctx?.journal; if (!J?.has('map')) return; this.resume(); J.open('map'); }
  rpg() { try { return this.app()?.world?.ctx?.kits?.rpg || null; } catch (e) { return null; } }
  openJournal() { const r = this.rpg(); if (!r?.openBook) { const J = this.app()?.world?.ctx?.journal; if (J?.any) { this.resume(); J.open(); } return; } this.resume(); try { r.openBook(); } catch (e) { console.error('[pause journal]', e); } }
  // restart the level being played with these mutators, in place: an Attic trip, a game level or a Level Link keeps going
  // (it used to write the editor's level and leave play, which ended the trip / game and replayed the editor's level)
  applyMutators(list) {
    const a = this.app(); if (!a?.world) return;
    const val = list.length ? list : undefined;
    const lv = a.world.level; if (lv) { lv.settings = lv.settings || {}; if (val) lv.settings.mutators = val; else delete lv.settings.mutators; a.world.ctx.settings = lv.settings; }
    // only this try: the level in the editor keeps the mutators its maker set in Level settings
    if (a.restartPlay) a.restartPlay(); else { this.hide(); a.exitPlay?.(); a.enterPlay?.(); }
  }
  // the key list for the active family and what Lad is doing, straight from the action map
  renderKeys() {
    const app = this.app(), player = app?.world?.player;
    const guide = movementGuide(player);
    const kart = !guide && !!player?.mounted?.kb?.drive, ctx = kart ? 'kart' : guide?.context || (player?.mounted || (!player && app?.world?.input?.context==='vehicle') ? 'vehicle' : 'foot');
    const fam = getFamily(); const inEditor = !app?.trip && !app?.runner;
    const rows = guide ? [...guide.rows,...FOOT_KEYS.filter(row=>['lookLeft','recentre','zoomIn','respawn','backToEditor'].includes(row[1][0]))]
      : kart ? KART_KEYS : ctx === 'vehicle' ? VEHICLE_KEYS : FOOT_KEYS;
    // with nothing in his hands there is no gear to drop, and with one thing none to change to (a power suit in reserve swaps on the same key)
    const gear = player?.loadout?.eq?.list?.length || 0, none = ([label]) => label === 'Drop gear' && !gear && !player?.loadout?.carry?.item || label === 'Change gear' && gear < 2 && !player?.suitReserve;
    this.moves = rows.filter((r) => (r[0] !== 'Editor' || inEditor) && !(player && ctx === 'foot' && none(r))).map(([label, acts, join = '', cx, pic]) => {
      const c = cx || ctx, run = acts[0] === 'run' && glyphInfo('run', { context: c }).unbound && getBindings().opts.doubleTapRun; // run by a double tap
      const one = acts.length === 4 && acts[0].startsWith('look') && fam !== 'th' && getBindings().scheme !== 'th';
      const infos = run ? [glyphInfo('up', { context: c })] : (one ? ['lookLeft'] : acts).map((a) => glyphInfo(a, { context: c }));
      const keys = infos.filter((x, i) => !i || x.label !== infos[i - 1].label); // a stick or the mouse is named once
      return { label: label === 'Editor' && this.handlers.exitLabel && /Attic/.test(this.handlers.exitLabel()) ? 'Attic' : label, keys, join, twice: run, pic: pic || MOVE_OF[c]?.[acts[0]] || '' };
    });
    this.movesTitle = guide?.title || (kart ? 'In a kart' : ctx === 'vehicle' ? 'Riding' : 'Moves'); this.keysHead.textContent = `${this.movesTitle} · ${FAMILY_NAME[fam] || ''}`;
    this.keys.replaceChildren(...this.moves.map((m) => h('div', {}, h('span', {}, m.label), ' ', h('span', {}, m.keys.map((k) => k.label).join(m.join ? ` ${m.join} ` : ' ') + (m.twice ? ' ×2' : ''))))); this._msig = this.keys.textContent;
  }
  armed() { return this.app()?.world?.player?.loadout?.attackList?.() || null; }
  canAttack() { const p = this.app()?.world?.player, A = this.armed(); return !!p && !p.mounted && (A ? A.combos.length + A.singles.length > 0 : [...COMBOS, ...SINGLES].some(([id]) => id !== 'spin' && p.moveEnabled?.(id) !== false)); }
  listAttacks() {
    const p = this.app()?.world?.player, row = ([id, steps, name]) => ({ id, label: name || moveLabel(id), steps: steps.map((s) => { const one = s.length === 2 && shiftInfo(s[0], s[1], { context: 'foot' }); return one ? [one] : s.map((a) => glyphInfo(a, { context: 'foot' })); }) }), can = ([id]) => p?.moveEnabled?.(id) !== false;
    const A = this.armed();
    this.combos = (A ? A.combos : COMBOS.filter(can)).map(row); this.singles = (A ? A.singles : SINGLES.filter(can)).map(row);
    this.atkHead = !A && this.combos.length ? 'Combos: press again each time a blow lands' : ''; this.keysHead.textContent = this.atkHead; // a weapon's page has no heading (w)
    this.keys.replaceChildren(...[...this.combos, ...this.singles].map((m) => h('div', {}, h('span', {}, m.label), ' ', h('span', {}, m.steps.map((s) => s.map((k) => (k.shift ? 'Shift and ' : '') + (k.code === 'Mouse2' ? 'right mouse' : k.code === 'Mouse0' ? 'left mouse' : k.label)).join(' and ')).join(' + '))))); this._msig = this.keys.textContent;
  }
  resume() { this.hide(); this.handlers.onResume?.(); }
  show() {
    if (this.photo?.active) return; this.mutSel = new Set();
    // R5: on an Attic trip the exit goes back to the Attic, not the editor (handlers.exitLabel from App)
    try { this.exitBtn.label = this.exitBtn.textContent = this.handlers.exitLabel?.() || 'Back to editor'; } catch (e) {}
    const take = this.app()?.ghostCapture; this.ghostBtn.label = this.ghostBtn.textContent = !take ? 'Record a ghost' : take.stopped ? 'Retake ghost' : 'Stop recording';
    this.storyBtn.label = this.storyBtn.textContent = storyFor(this.app())?.t.available().length ? 'Story •' : 'Story';
    let kinds = null; const g = this.runner()?.game; try { kinds = this.runner()?.kindTotals?.() || null; } catch (e) {}
    this.kinds = kinds && g ? Object.entries(kinds).filter(([, n]) => n > 0).map(([k, n]) => { const c = collectibleOf(g, k); return n + ' ' + c.label; }).join('   ') : ''; this.kindsEl.textContent = this.kinds;
    this._since = performance.now(); this.renderKeys();
    this.el.classList.remove('tb-hidden');
    // a pointer modal that stops the world: the cursor shows, the hero and the simulation wait, Esc resumes
    if (!this.modal?.open) this.modal = openModal('pause', { pointer: true, block: true, pause: true, el: this.el, back: () => this.backKey(), close: () => this.hide() });
    this.nav?.dispose(); this.navKeys.clear();
    this.nav = createMenuNav({ keys: this.navKeys, items: 0, id: 'pause', modal: false, sound: () => {} }); this.nav.open();
    this._pArmed = false; this._pHeld = true; this.from = {}; this.open('main'); this.focusAt(0, 0);
    this.pad.reset(); this._start = false; this._lt = 0; if (!this._raf && typeof requestAnimationFrame === 'function') this._raf = requestAnimationFrame((t) => this._loop(t));
  }
  hide() { this.el.classList.add('tb-hidden'); if (this.nav) { this.nav.close({ swallow: true }); } const m = this.modal; this.modal = null; m?.close(); }
  get visible() { return !this.el.classList.contains('tb-hidden'); }
  // ---- the drawing. Everything is placed in units (one pixel of the picture); a page too tall for a small window is drawn smaller
  _plan(G) {
    const attacks = this.page === 'attacks', moves = this.page === 'moves' || attacks, rows = this.navRows, n = rows.length, two = rows.some((r) => r.length > 1), flips = this.flips(), deepA = () => (this.combos.length + Math.ceil(this.singles.length / 2)) * 25 + 8 + (this.atkHead ? 20 : 0) + (this.combos.length ? 16 : 0), deepM = () => Math.ceil(this.moves.length / 2) * 23 + 8,
      list = flips ? Math.max(deepA(), deepM()) : attacks ? deepA() : moves ? deepM() : 0;
    const colW = two ? 212 : attacks || flips ? 580 : moves ? 476 + PICS * 2 : Math.min(300, Math.max(214, ...rows.map(([b]) => Math.ceil(textWidth(b.label, { size: 1.3 })) + 36 + (b.o.on ? 26 : 0)))), w = two ? colW * 2 + 12 : colW, small = n > 6 || moves, hat = small ? 44 : 60, top = hat + 38, pitch = moves ? 32 : Math.max(26, Math.min(38, Math.floor((G.H - top - 44) / n)));
    const height = 26 + list + n * pitch + 6, total = top + height + 12, k = Math.min(1, G.H / total, G.W / (w + 34)), x = Math.round((G.W / k - w) / 2), y = Math.round(Math.max(0, (G.H / k - total) / 2)) + top;
    return { moves, flips, rows, two, list, colW, w, hat, pitch, height, k, x, y, size: pitch >= 34 && !two ? 1.3 : pitch >= 30 ? 1.2 : 1.1, at: (r, c) => ({ x: x + c * (colW + 12), y: y + 24 + list + r * pitch }) };
  }
  paint() {
    if (!this.visible) return; const G = grid(), now = performance.now(), P = this._plan(G), f = this.focused(), age = now - this._since, turn = now - (this._turn || 0), hop = now - (this._hop || 0);
    const drop = age < 40 ? -26 : age < 80 ? -10 : age < 130 ? 4 : 0, tip = turn < 60 || (drop !== 0) ? 5 : hop < 60 ? 3 : hop < 110 ? -1 : 0, title = this.page === 'moves' ? this.movesTitle : TITLES[this.page];
    const hx = Math.min(P.w, 226) / 2 + 2, lay = [G.key, this.page, P.flips, P.rows.flat().length, P.k].join(); if (this._lay !== lay) { // the buttons over the drawing
      this._lay = lay; const u = G.u * P.k, px = (v) => v * u + 'px'; Object.assign(this.pane.el.style, { left: G.ox + 'px', top: G.oy + 'px' });
      Object.assign(this.card.style, { left: G.ox + P.x * u + 'px', top: G.oy + (P.y - 20) * u + 'px', width: px(P.w), height: px(P.height + 20) });
      P.rows.forEach((row, r) => row.forEach((b, c) => { const a = P.at(r, c); Object.assign(b.style, { left: px(a.x - P.x), top: px(a.y - P.y + 20), width: px(P.colW), height: px(P.pitch) }); }));
      if (P.flips) this.flipBtns.forEach((b, i) => Object.assign(b.style, { left: px(P.w / 2 + (i ? hx - 26 : -hx - 14)), top: px(2), width: px(40), height: px(34) }));
    }
    const state = P.rows.flat().map((b) => b.label + (b.o.on ? +!!b.o.on() : '')).join('|');
    const drift = still() ? 0 : Math.floor(age / 260), bob = still() || hop < 200 ? 0 : [0, -1, -1, 0][Math.floor(hop / 260) % 4]; // the pattern wanders, the chosen line breathes
    this.pane.draw(G.W, G.H, [lay, state, drift, bob, this.cur, drop, tip, title, this.kinds, P.moves && this._msig].join('~'), (g) => {
      g.save(); g.scale(P.k, P.k); g.translate(0, drop); const { x, y, w } = P, mid = Math.round(x + w / 2), hw = Math.min(w, 226);
      cloth(g, x, y, w, P.height, 18, this.page, drift); dome(g, mid, y - 6, hw - 8, P.hat); pom(g, mid, y - P.hat - 11 - tip, 13); brim(g, mid - hw / 2 - 14, y - 18, hw + 28, 34); drawText(g, title, mid, y - 11, { size: 1.3, weight: 3.3, align: 'center' });
      if (P.flips) for (const d of [-1, 1]) { const ax = mid + d * (hx - 6), ay = y - 2; fill(g, C.cream, poly([ax + d * 7, ay], [ax - d * 4, ay - 8], [ax - d * 4, ay + 8])); }
      if (this.page === 'attacks') this._drawAttacks(g, x, y + 26, w); else if (P.moves) this._drawMoves(g, x, y + 26, w);
      P.rows.forEach((row, r) => row.forEach((b, c) => {
        const a = P.at(r, c), on = b === f, bh = Math.min(34, P.pitch - 1), ty = a.y + (on ? bob : 0) + Math.round((bh - 5 - 14 * P.size) / 2), ink = on ? C.cream : C.ink; if (on) { a.y += bob; band(g, a.x - (c ? 4 : 12), a.y, P.colW + (c ? 8 : 16), bh); }
        const room = (P.two && row.length < 2 ? P.w : P.colW) - 34 - (b.o.on ? 26 : 0); drawText(g, fitText(b.label, room, { size: P.size }), a.x + 20, ty, { size: P.size, color: ink });
        if (b.o.on) wool(g, a.x + P.colW - 30, a.y + (bh - 5) / 2, !!b.o.on(), on ? C.redDark : C.grey);
      }));
      if (this.kinds && this.page === 'main' && y + P.height + 40 < G.H / P.k) { const t = fitText(this.kinds, G.W - 80), tw = textWidth(t) + 32, ky = Math.round(G.H / P.k) - 30; under(g, rr(mid - tw / 2, ky, tw, 24, 12), 1, 3); fill(g, C.tealDark, rr(mid - tw / 2, ky, tw, 24, 12)); face(g, C.teal, rr(mid - tw / 2, ky, tw, 21, 11), 'knit'); drawText(g, t, mid, ky + 3, { align: 'center' }); }
      g.restore();
    });
  }
  // how wide the left column of single attacks is: his own keep their place; a weapon's give each column the room its words need
  _attackSplit(w) {
    const usual = Math.round(w * 0.46); if (!this.armed()) return usual; const half = Math.ceil(this.singles.length / 2), gap = textWidth('+') + 12;
    const need = (rows) => Math.max(0, ...rows.map((m) => 62 + Math.ceil(textWidth(m.label)) + m.steps.reduce((n, s, i) => n + (i ? gap : 0) + togetherWidth(s), 0))), l = need(this.singles.slice(0, half)), r = need(this.singles.slice(half)); this.tight = l + r > w;
    return Math.max(Math.min(usual, w - r), l);
  }
  _drawAttacks(g, x, y, w) {
    // a plus is one press after the other; keys pressed together are one picture, laid over each other (w)
    const gap = textWidth('+') + 12, wide = (steps) => steps.reduce((n, s, i) => n + (i ? gap : 0) + togetherWidth(s), 0);
    const line = (m, cx, Y, col) => { let kx = cx + col - 14 - wide(m.steps); g.save(); g.translate(cx + 13, Y - 2); g.scale(23 / PIC, 23 / PIC); movePicture(g, m.id, 0, 0); g.restore(); drawText(g, fitText(m.label, kx - cx - 46), cx + 42, Y + 3, { color: C.ink });
      m.steps.forEach((s, i) => { if (i) { drawText(g, '+', kx + 6, Y + 3, { color: C.soft }); kx += gap; } kx += drawTogether(g, s, kx, Y); }); };
    const top = y + (this.atkHead ? 20 : 0); if (this.atkHead) drawText(g, this.atkHead, x + 16, y + 1, { color: C.redDark });
    this.combos.forEach((m, i) => line(m, x, top + i * 25, w));
    const Y = top + this.combos.length * 25 + (this.combos.length ? 16 : 0), half = Math.ceil(this.singles.length / 2), col = this._attackSplit(w); if (this.combos.length) fill(g, C.shade, rr(x + 16, Y - 11, w - 32, 2, 1));
    this.singles.forEach((m, i) => line(m, x + (i < half ? 0 : col), Y + (i % half) * 25, i < half ? col : w - col));
  }
  _drawMoves(g, x, y, w) {
    const half = Math.ceil(this.moves.length / 2), col = w / 2;
    this.moves.forEach((m, i) => {
      const cx = x + (i < half ? 0 : col), Y = y + (i % half) * 23, extra = m.twice ? textWidth('×2') + 4 : 0, jw = m.join ? textWidth(m.join) + 4 : 0; let kx = cx + col - 14 - extra - m.keys.reduce((s, k, j) => s + keyWidth(k) + (j ? 2 + jw : 0), 0);
      if (m.pic) { g.save(); g.translate(cx + 13, Y - 1); g.scale(21 / PIC, 21 / PIC); movePicture(g, m.pic, 0, 0); g.restore(); } drawText(g, fitText(m.label, kx - cx - 22 - PICS), cx + 16 + PICS, Y + 3, { color: C.ink }); if (m.twice) drawText(g, '×2', cx + col - 14, Y + 3, { color: C.ink, align: 'right' });
      m.keys.forEach((k, j) => { if (j && m.join) { drawText(g, m.join, kx + 1, Y + 3, { color: C.soft }); kx += jw; } kx += drawKey(g, k, kx, Y) + 2; });
    });
  }
}
