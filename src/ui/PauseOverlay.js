import { movementGuide } from './hud/movementGuide.js';
import {storyFor,openBook} from './StoryBook.js';
import { icon } from '../editor/icons.js';
import { h } from '../editor/dom.js';
import { PhotoMode } from './photo.js';
import { openControls } from './ControlsPanel.js';
import { getBindings } from '../input/Bindings.js';
import { createKeyState, createMenuNav } from '../input/MenuNav.js';
import { glyphHTML, glyphText, runHTML, getFamily, onGlyphChange, ensureGlyphStyles } from '../input/glyphs.js';
import { openModal } from '../input/uiStack.js';
import { sfx } from '../audio/Sfx.js';
import { mixerControls } from '../audio/mixerUi.js';
import { collectibleOf } from '../game/GameProject.js';

// Stream F / W3-editor; v3 Controls stream (V1-02) owns. Shown when play pauses. new PauseOverlay(uiRoot, {onResume, onRestart, onExit, getApp?, exitLabel?});
// show(); hide(). Extras: Photo mode (ui/photo.js), a mutator toggle list that restarts the level with settings.mutators changed,
// and Controls (ui/ControlsPanel.js: scheme, rebinding, sensitivities).
// v3: the key list is GENERATED from the action map (input/Bindings.js + input/glyphs.js) for the active input family
// (keys + mouse / two hands / gamepad) and the hero's context (on foot / in a vehicle), so it is right after any rebinding.
// Keyboard: the card is a menu (input/MenuNav.js): arrows / WASD move the focus, Enter / Space / E choose (Resume is focused
// first), P resumes; Esc resumes (F2: the card is a modal of src/input/uiStack.js, which owns Esc, the cursor and the pointer:
// closing it re-grabs the pointer, or shows a small "click to resume" chip when the browser refuses an Esc press).
// Gamepad: A / Start resume once released-then-pressed. Photo mode and Controls open as modals on top of the card.
const MUTATORS = [['lowGrav', 'Low gravity'], ['bigHeads', 'Big heads'], ['bouncy', 'Bouncy'], ['oneHit', 'One hit'], ['mirror', 'Mirror'], ['coinsplosion', 'Coinsplosion'], ['giantEnemies', 'Giant enemies'], ['tinyPlayer', 'Tiny hero']];
const CSS = `
#ui .pause-card { max-height: calc(100vh - 24px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
#ui .pause-card.muts-open .pause-keys, #ui .pause-card.muts-open .pause-keyshead { display: none; }
.pause-extra { display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 8px; margin-top: 10px; }
.pause-extra .tb-act { padding: 0 8px; white-space: nowrap; }
.pause-snd.off { opacity: .8; }
.pause-extra2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 8px; margin-top: 8px; }
.pause-extra2 .tb-act { height: 38px; padding: 0 8px; white-space: nowrap; }
.pause-assist.on { background: linear-gradient(180deg,#5fe08f,#34c768) !important; color: #fff !important; box-shadow: 0 4px 0 #23a052 !important; }
.pause-kinds { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 12px; margin-top: 8px; font-weight: 800; font-size: 13px; line-height: 1.2; color: var(--ink2); }
.pause-kinds:empty { display: none; }
.pause-vol { margin-top: 10px; padding: 10px 12px; border-radius: 16px; background: #f6f3ff; color: var(--ink2); animation: tbFade .2s; }
.pause-extra .tb-act { height: 42px; }
.pause-photo { background: linear-gradient(180deg,#b48bff,#8a5cf6) !important; color: #fff !important; box-shadow: 0 4px 0 #6b3fd0 !important; }
.pause-ctrl { background: linear-gradient(180deg,#5d9bff,#3f7cf0) !important; color: #fff !important; box-shadow: 0 4px 0 #2a5fc9 !important; }
.pause-muts { margin-top: 10px; padding: 10px; border-radius: 16px; background: #f6f3ff; animation: tbFade .2s; }
.pause-muts-chips { display: flex; flex-wrap: wrap; gap: 5px; }
.pause-muts-chips button { border: 0; border-radius: 10px; padding: 5px 9px; background: #fff; color: var(--ink2); font: 800 12px var(--font); cursor: pointer; box-shadow: 0 0 0 2px #e4dcff inset; transition: transform .1s; }
.pause-muts-chips button:hover { transform: translateY(-1px); }
.pause-muts-chips button.on { background: #8a5cf6; color: #fff; box-shadow: 0 2px 0 #6b3fd0; }
.pause-muts-foot { display: flex; align-items: center; gap: 8px; margin-top: 8px; font: 700 12px var(--font); color: var(--ink2); }
.pause-muts-foot .tb-act { margin-left: auto; height: 34px; }
.pause-pad { margin-top: 8px; font: 700 11.5px var(--font); color: var(--ink2); text-align: center; line-height: 1.4; }
.pause-card > p kbd { vertical-align: 1px; }
.pause-card .nav-focus { outline: 3px solid var(--blue); outline-offset: 3px; }
.pause-keyshead { display: flex; align-items: center; gap: 8px; margin-top: 16px; font: 900 11px var(--font); color: var(--ink3); text-transform: uppercase; letter-spacing: .7px; }
.pause-keyshead span:last-child { margin-left: auto; text-transform: none; letter-spacing: 0; font-weight: 700; font-size: 11.5px; }
.pause-keys.pause-keys { margin-top: 6px; }
.pause-keys div > span:last-child { display: flex; gap: 2px; align-items: center; flex-wrap: nowrap; }
.pause-keys .or { font: 800 10px var(--font); color: var(--ink3); margin: 0 2px; }
@media (max-height: 640px) { .pause-keys { grid-template-columns: 1fr 1fr 1fr !important; gap: 0 12px !important; font-size: 11.5px !important; } }
@media (max-height: 720px) { .pause-card { padding: 16px 22px 16px; } .pause-card h2 { font-size: 26px; } .pause-card > p { margin-bottom: 10px; } .pause-resume { height: 50px; font-size: 19px; } .pause-keys { gap: 1px 18px; font-size: 12px; } .pause-keyshead { margin-top: 10px; } }
`;
// key list rows: [label, actions[], joiner?] ('/' = alternatives, '' = one cluster)
const FOOT_KEYS = [['Move', ['up', 'left', 'down', 'right'], ''], ['Run', ['run']], ['Jump', ['jump']], ['Crouch / pound', ['crouch']], ['Interact', ['action']], ['Spin', ['spin']], ['Attack / cast', ['attack']], ['Aim', ['aim']],
  ['Quick cast', ['cast']], ['Pick / put away spell', ['spell1', 'spell6'], '–'], ['Swap gear (hold: drop)', ['swap']], ['Call mount', ['whistle']], ['Change clothes', ['wardrobe']], ['Look', ['lookLeft', 'lookUp', 'lookDown', 'lookRight'], ''],
  ['Camera behind', ['recentre']], ['Zoom', ['zoomIn', 'zoomOut'], '/'], ['Retry (hold)', ['respawn'], '', 'global'], ['Editor', ['backToEditor'], '', 'global']];
const VEHICLE_KEYS = [['Throttle / brake', ['up', 'down'], '/'], ['Steer', ['left', 'right'], '/'], ['Hop / rise', ['jump']], ['Special / descend', ['crouch']], ['Use / fire', ['attack']],
  ['Trick', ['trick']], ['Horn', ['whistle']], ['Look back', ['lookBack']], ['Get out', ['action']], ['Look', ['lookLeft', 'lookUp', 'lookDown', 'lookRight'], ''],
  ['Zoom', ['zoomIn', 'zoomOut'], '/'], ['Retry (hold)', ['respawn'], '', 'global'], ['Editor', ['backToEditor'], '', 'global']];
const FAMILY_NAME = { km: 'Keys + mouse', th: 'Two hands on keys', pad: 'Gamepad' };
let cssDone = false;
export class PauseOverlay {
  constructor(root, handlers = {}) {
    this.root = root || document.body; this.handlers = handlers;
    if (!cssDone) { cssDone = true; const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); }
    ensureGlyphStyles();
    this.photo = new PhotoMode(this.root);
    this.mutBox = h('div', { class: 'pause-muts tb-hidden' });
    this.mutBtn = h('button', { class: 'tb-act', onclick: () => this.toggleMutators(), html: icon('dice', 18) + 'Mutators' });
    this.resumeBtn = h('button', { class: 'pause-resume', onclick: () => this.resume(), html: icon('play', 26) + 'Resume' });
    this.restartBtn = h('button', { class: 'tb-act', onclick: () => { this.handlers.onRestart?.(); this.resume(); }, html: icon('restart', 18) + 'Restart' });
    this.exitBtn = h('button', { class: 'tb-act primary', onclick: () => { this.hide(); this.handlers.onExit?.(); }, html: icon('exit', 18) + 'Back to editor' });
    this.photoBtn = h('button', { class: 'tb-act pause-photo', 'data-tip': 'Photo mode', 'data-sub': 'Freeze the action, fly the camera and take a picture', onclick: () => this.openPhoto(), html: icon('camera', 18) + 'Photo' });
    this.ctrlBtn = h('button', { class: 'tb-act pause-ctrl', 'data-tip': 'Controls', 'data-sub': 'Pick keys + mouse or two hands on keys, change any key, set camera speed', onclick: () => this.openControls(), html: icon('keyboard', 18) + 'Controls' });
    this.sndBtn = h('button', { class: 'tb-act pause-snd', 'data-tip': 'Sound', 'data-sub': 'Turn the game sounds and music on or off', onclick: () => { sfx.setMuted(!sfx.muted); this.paintSound(); } });
    this.paintSound();
    // W3: Volume opens the mixer (W3-11 mixerControls: Master / Music / Effects / Interface + mute); Journal shows when the RPG
    // kit runs in this level (ctx.kits.rpg.openBook, the same book its own key opens)
    this.volBox = h('div', { class: 'pause-vol tb-hidden' }); this.mixer = null;
    this.volBtn = h('button', { class: 'tb-act pause-volbtn', 'data-tip': 'Volume', 'data-sub': 'Music, effects and interface volume', onclick: () => this.toggleVolume(), html: icon('sliders', 18) + 'Volume' });
    this.mapBtn = h('button', { class: 'tb-act pause-map tb-hidden', 'data-tip': 'Map', 'data-sub': 'Rooms found, gates, items and warps', onclick: () => this.openMap(), html: icon('map', 18) + 'Map' });
    this.wearBtn = h('button', { class: 'tb-act pause-wardrobe tb-hidden', 'data-tip': 'Wardrobe', 'data-sub': 'Change what Lad is wearing', onclick: () => { this.resume(); this.app()?.world?.ctx?.wardrobe?.open(); }, html: icon('costume', 18) + 'Wardrobe' });
    this.storyBtn=h('button',{class:'tb-act tb-hidden',onclick:()=>openBook(this)},'Story');
    this.journalBtn = h('button', { class: 'tb-act pause-journal tb-hidden', 'data-tip': 'Journal', 'data-sub': 'Character, skills, bag, quests, map and party', onclick: () => this.openJournal(), html: icon('bookmark', 18) + 'Journal' });
    // W5a-FRONT: the unified Settings screen (src/front/settings.js, App.openSettings) and V3_WAVE5 I11 "Open this level in the editor"
    // (App.editCurrentLevel: a built-in game makes a one-level copy first; shown while a game runs)
    this.setBtn = h('button', { class: 'tb-act pause-settings', 'data-tip': 'Settings', 'data-sub': 'Controls, camera, sound, display, game options and data', onclick: () => this.openSettings(), html: icon('settings', 18) + 'Settings' });
    this.ghostBtn = h('button', { class: 'tb-act', 'data-tip': 'Add a Ghost Guide when you return to the editor', 'data-sub': 'Records up to two minutes. Restart discards this take.', onclick: () => {
      const app = this.app();
      if (!app?.canRecordGhost) return;
      if (app.ghostCapture && !app.ghostCapture.stopped) app.ghostCapture.stop();
      else app.ghostCapture = app.editor.recordGhost(app.world.ctx);
      this.resume();
    } });
    this.editBtn = h('button', { class: 'tb-act pause-edit tb-hidden', 'data-tip': 'Open this level in the editor', 'data-sub': 'A built-in game makes your own copy of this level first', onclick: () => this.editLevel(), html: icon('pencil', 18) + 'Edit level' });
    // W5a I6 / I3 (W5a-INFRA requests): "Helping Hand" switch when the game offers one, a skip button once runner.canSkip(), and the
    // per-kind collectible totals (runner.kindTotals, labels from collectibleOf). The row only shows while a game runs.
    this.assistBtn = h('button', { class: 'tb-act pause-assist', 'data-tip': 'Helping Hand', 'data-sub': 'After a few tries on a level you may skip it (no stars). Off by default, per save file', onclick: () => this.toggleAssist(), html: icon('hand', 18) + 'Helping Hand' });
    this.skipBtn = h('button', { class: 'tb-act pause-skip tb-hidden', 'data-tip': 'Helping Hand: skip this level', 'data-sub': 'Marks it cleared without stars: come back for them any time', onclick: () => this.skipLevel(), html: icon('chevRight', 18) + 'Skip this level' });
    this.kindsEl = h('div', { class: 'pause-kinds' });
    this.assistRow = h('div', { class: 'pause-extra2 pause-assistrow tb-hidden' }, this.assistBtn, this.skipBtn);
    this.sub = h('p', {});
    this.keysHead = h('div', { class: 'pause-keyshead' });
    this.keys = h('div', { class: 'pause-keys' });
    const card = h('div', { class: 'pause-card', onclick: (e) => e.stopPropagation() },
      h('h2', {}, 'Paused'), this.sub, this.resumeBtn,
      h('div', { class: 'pause-row' }, this.restartBtn, this.exitBtn),
      h('div', { class: 'pause-extra' }, this.ctrlBtn, this.photoBtn, this.mutBtn, this.sndBtn),
      this.mutBox, h('div', { class: 'pause-extra2' }, this.storyBtn, this.wearBtn, this.journalBtn, this.mapBtn, this.volBtn, this.setBtn, this.editBtn, this.ghostBtn), this.assistRow, this.kindsEl, this.volBox, this.keysHead, this.keys,
      this.padKeys = h('div', { class: 'pause-pad tb-hidden' }, 'Gamepad: A jump · B/X interact · LB crouch · RT attack · LT aim · RB cast · Y swap (hold: drop) · Back retry · Start pause'));
    this.card = card;
    this.navRows = this.baseRows();
    this.cur = [0, 0];
    this.el = h('div', { class: 'pause tb-hidden', onclick: () => this.resume() }, card);
    this.root.append(this.el);
    card.addEventListener('mousemove', (e) => { const b = e.target.closest?.('button'); if (!b) return; for (let r = 0; r < this.navRows.length; r++) { const c = this.navRows[r].indexOf(b); if (c >= 0 && (r !== this.cur[0] || c !== this.cur[1])) this.focusAt(r, c); } });
    onGlyphChange(() => { if (this.visible) this.renderKeys(); });
    // keyboard: capture + stop so menu keys never reach the game's input
    this.navKeys = createKeyState(null);
    const handle = (e, down) => {
      if (!this.visible || !this.modal?.isTop) return;
      const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      this.navKeys.feed(e.code, down);
      if (/^(Arrow|Key[WASDEP]$|Enter|NumpadEnter|Space|Escape|Backspace)/.test(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    addEventListener('keydown', (e) => { if (!e.repeat) handle(e, true); else if (this.visible && this.modal?.isTop && /^(Arrow|Space|Enter)/.test(e.code)) e.preventDefault(); }, true);
    addEventListener('keyup', (e) => handle(e, false), true);
  }
  // per render frame while visible: menu nav + gamepad (the world, and so Input.poll, is stopped)
  _loop(t) {
    if (!this.visible) { this._raf = 0; return; }
    const dt = this._lt ? Math.min(0.1, (t - this._lt) / 1000) : 0; this._lt = t;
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
      if (r.dx) { const row = this.navRows[this.cur[0]]; const nc = this.cur[1] + r.dx; if (nc >= 0 && nc < row.length) this.focusAt(this.cur[0], nc); }
      if (r.confirm) this.focused()?.click();
      if (r.back) this.backKey();
      if (this.navKeys.isDown('KeyP') && !this._pHeld && this._pArmed) { this._pHeld = true; this.resume(); return; }
      if (!this.navKeys.isDown('KeyP')) { this._pHeld = false; this._pArmed = true; }
    }
    let pad = null; try { for (const g of navigator.getGamepads?.() || []) if (g && g.connected !== false && g.buttons) { pad = g; break; } } catch (e) {}
    this.padKeys?.classList.toggle('tb-hidden', !pad);
    if (pad && mine && !this.storyModal) {
      const on = !!(pad.buttons[9]?.pressed);
      if (on && this._padArmed) { this._padArmed = false; this._raf = 0; this.resume(); return; }
      if (!on) this._padArmed = true;
    }
    this._raf = requestAnimationFrame((tt) => this._loop(tt));
  }
  // Esc / Backspace / gamepad B on the card: resume. The pointer comes back by itself, or (an Esc press is no user activation) the
  // stack shows its one-line "click to resume" chip instead of this full card.
  backKey() { if(this.storyModal){this.storyModal.close();return} this.resume(); }
  focused() { return this.navRows[this.cur[0]]?.[this.cur[1]]; }
  focusAt(r, c) { this.focused()?.classList.remove('nav-focus'); this.cur = [r, c]; this.focused()?.classList.add('nav-focus'); }
  app() { try { return this.handlers.getApp?.() || (typeof window !== 'undefined' ? window.app : null); } catch (e) { return null; } }
  openPhoto() {
    const app = this.app();
    if (!app?.world) return;
    this.hide();
    if (!this.photo.open(app, { onClose: () => this.show() })) this.show();
  }
  openControls(tab) {
    const c = this.cur.slice();
    openControls({ tab, root: this.root, onClose: () => { if (this.visible) { this.renderKeys(); this.nav?.reset(); this.focusAt(c[0], c[1]); } } });
  }
  paintSound() { const off = !!sfx.muted; this.sndBtn.classList.toggle('off', off); this.sndBtn.innerHTML = icon(off ? 'mute' : 'sound', 18) + (off ? 'Muted' : 'Sound'); }
  baseRows() { return [[this.resumeBtn], [this.restartBtn, this.exitBtn], [this.ctrlBtn, this.photoBtn, ...(this.mayMutate() ? [this.mutBtn] : []), this.sndBtn], [...(storyFor(this.app())?[this.storyBtn]:[]),...(this.mayChange() ? [this.wearBtn] : []), ...(this.rpg() ? [this.journalBtn] : []), ...(this.quest() ? [this.mapBtn] : []), this.volBtn, this.setBtn, ...(this.inGame() ? [this.editBtn] : this.app()?.canRecordGhost ? [this.ghostBtn] : [])], ...this.assistRows()]; }
  // in a game the maker decides whether players may change its rules
  mayMutate() { const r = this.runner(); return !r || r.game?.options?.playerChanges === true; }
  runner() { try { const r = this.app()?.runner; return r && !r.disposed ? r : null; } catch (e) { return null; } }
  assistRows() { const r = this.runner(); if (!r?.assistOffer?.()) return []; let skip = false; try { skip = !!r.canSkip?.(); } catch (e) {} return [[this.assistBtn, ...(skip ? [this.skipBtn] : [])]]; }
  paintAssist() {
    const r = this.runner(); let offer = null, on = false, skip = false, kinds = null;
    try { offer = r?.assistOffer?.() || null; on = !!r?.assistOn?.(); skip = !!r?.canSkip?.(); kinds = r?.kindTotals?.() || null; } catch (e) {}
    this.mutBtn.classList.toggle('tb-hidden', !this.mayMutate());
    this.assistRow.classList.toggle('tb-hidden', !offer); this.skipBtn.classList.toggle('tb-hidden', !skip);
    this.assistBtn.classList.toggle('on', on); this.assistBtn.innerHTML = icon('hand', 18) + 'Helping Hand: ' + (on ? 'on' : 'off');
    const g = r?.game; const parts = kinds && g ? Object.entries(kinds).filter(([, n]) => n > 0).map(([k, n]) => { const c = collectibleOf(g, k); return `<span>${String(c.icon || '').length <= 2 ? c.icon : ''} ${n} ${c.label}</span>`; }) : [];
    this.kindsEl.innerHTML = parts.join(''); this.kindsEl.classList.toggle('tb-hidden', !parts.length);
  }
  toggleAssist() { const r = this.runner(); if (!r?.setAssist) return; const c = this.cur.slice(); try { r.setAssist(!r.assistOn()); } catch (e) { console.error('[pause assist]', e); } this.paintAssist(); this.navRows = this.baseRows(); this.focusAt(c[0], Math.min(c[1], (this.navRows[c[0]] || [0]).length - 1)); }
  skipLevel() { const r = this.runner(); if (!r?.canSkip?.()) return; this.resume(); try { r.skipLevel(); } catch (e) { console.error('[pause skip]', e); } }
  inGame() { try { const r = this.app()?.runner; return !!(r && !r.disposed); } catch (e) { return false; } }
  openSettings() {
    const a = this.app(); if (!a?.openSettings) { this.openControls(); return; }
    const c = this.cur.slice();
    a.openSettings({ onClose: () => { if (this.visible) { this.renderKeys(); this.paintSound(); this.nav?.reset(); this.focusAt(c[0], c[1]); } } }).catch((e) => console.error('[pause settings]', e));
  }
  editLevel() { const a = this.app(); if (!a?.editCurrentLevel) return; this.hide(); try { a.editCurrentLevel(); } catch (e) { console.error('[pause edit]', e); } }
  quest() { try { return this.app()?.world?.ctx?.kits?.quest || null; } catch (e) { return null; } }
  mayChange() { return !!this.app()?.world?.ctx?.wardrobe?.mayChange(); }
  openMap() { const q = this.quest(); if (!q?.openMap) return; this.resume(); try { q.openMap(); } catch (e) { console.error('[pause map]', e); } }
  rpg() { try { return this.app()?.world?.ctx?.kits?.rpg || null; } catch (e) { return null; } }
  openJournal() { const r = this.rpg(); if (!r?.openBook) return; this.resume(); try { r.openBook(); } catch (e) { console.error('[pause journal]', e); } }
  toggleVolume() {
    const open = this.volBox.classList.contains('tb-hidden');
    if (open && !this.mixer) { this.mixer = mixerControls({ compact: true }); if (this.mixer) this.volBox.append(this.mixer); }
    this.volBox.classList.toggle('tb-hidden', !open); this.volBtn.classList.toggle('on', open);
  }
  toggleMutators() {
    const open = this.mutBox.classList.contains('tb-hidden');
    this.mutBox.classList.toggle('tb-hidden', !open); this.mutBtn.classList.toggle('on', open); this.card.classList.toggle('muts-open', open);
    if (open) this.renderMutators(); else this._navMut(null);
  }
  // S4 sweep: the mutator chips and "Restart with these" join the keyboard menu while the box is open (they were mouse-only)
  _navMut(chips, go) {
    // the chips sit right under the row holding the Mutators button (DOM order too); the Journal / Volume row stays last
    const rows = this.baseRows(), base = rows.slice(0, 3);
    if (chips) { for (let i = 0; i < chips.length; i += 4) base.push(chips.slice(i, i + 4)); base.push([go]); }
    base.push(...rows.slice(3));
    const f = this.focused(); this.navRows = base;
    const r = this.cur[0] < base.length ? this.cur[0] : 2; this.cur = [r, Math.min(this.cur[1], base[r].length - 1)];
    if (f && !f.isConnected) this.focusAt(this.cur[0], this.cur[1]); else this.focused()?.classList.add('nav-focus');
  }
  renderMutators() {
    const app = this.app(); const cur = (app?.world?.level?.settings || app?.store?.getLevel?.().settings)?.mutators;
    const startSet = new Set(Array.isArray(cur) ? cur : []); const sel = this.mutSel || (this.mutSel = new Set(startSet));
    const changed = () => sel.size !== startSet.size || [...sel].some((m) => !startSet.has(m));
    const go = h('button', { class: 'tb-act go', disabled: !changed(), style: { opacity: changed() ? 1 : 0.5 }, html: icon('restart', 16) + 'Restart with these', onclick: () => this.applyMutators([...sel]) });
    const chips = MUTATORS.map(([id, label]) => h('button', { class: sel.has(id) ? 'on' : '', onclick: () => { if (sel.has(id)) sel.delete(id); else sel.add(id); this.renderMutators(); } }, label));
    this.mutBox.replaceChildren(h('div', { class: 'pause-muts-chips' }, chips),
      h('div', { class: 'pause-muts-foot' }, h('span', {}, sel.size ? `${sel.size} mutator${sel.size === 1 ? '' : 's'}` : 'Pick silly rules, then restart'), go));
    if (this.visible) this._navMut(chips, go);
  }
  // restart the level being played with these mutators, in place: an Attic trip, a game level or a Level Link keeps going
  // (it used to write the editor's level and leave play, which ended the trip / game and replayed the editor's level)
  applyMutators(list) {
    const a = this.app(); if (!a?.world) return;
    this.mutSel = null;
    const val = list.length ? list : undefined;
    const lv = a.world.level; if (lv) { lv.settings = lv.settings || {}; if (val) lv.settings.mutators = val; else delete lv.settings.mutators; a.world.ctx.settings = lv.settings; }
    // only this try: the level in the editor keeps the mutators its maker set in Level settings
    this.mutBox.classList.add('tb-hidden'); this.mutBtn.classList.remove('on'); this.card.classList.remove('muts-open'); this._navMut(null);
    if (a.restartPlay) a.restartPlay(); else { this.hide(); a.exitPlay?.(); a.enterPlay?.(); }
  }
  // the key list for the active family and the hero's context, straight from the action map
  renderKeys() {
    const app = this.app(), player = app?.world?.player;
    const guide = movementGuide(player);
    const ctx = guide?.context || (player?.mounted || (!player && app?.world?.input?.context==='vehicle') ? 'vehicle' : 'foot');
    const fam = getFamily(); const inEditor = !app?.trip && !app?.runner;
    const rows = guide ? [...guide.rows,...FOOT_KEYS.filter(row=>['lookLeft','recentre','zoomIn','respawn','backToEditor'].includes(row[1][0]))]
      : ctx === 'vehicle' ? VEHICLE_KEYS : FOOT_KEYS;
    const cap = (a, cx) => glyphHTML(a, { context: cx, size: 'inline', noUnboundNote: true });
    this.keys.replaceChildren(...rows.filter(([label]) => label !== 'Editor' || inEditor).map(([label, acts, join = '', cx]) => {
      const c = cx || ctx;
      let html;
      if (acts.length === 4 && acts[0].startsWith('look') && fam !== 'th' && getBindings().scheme !== 'th') html = cap('lookLeft', c);
      else if (acts[0] === 'run') html = runHTML({ context: c, size: 'inline', noUnboundNote: true });
      else html = acts.map((a) => cap(a, c)).join(join ? `<span class="or">${join}</span>` : '');
      return h('div', {}, h('span', {}, label === 'Editor' && this.handlers.exitLabel && /Attic/.test(this.handlers.exitLabel()) ? 'Attic' : label), h('span', { html }));
    }));
    this.keysHead.innerHTML = `<span>${guide?.title || (ctx === 'vehicle' ? 'Riding' : 'On foot')} · ${FAMILY_NAME[fam] || ''}</span><span>${glyphText('Change keys in Controls')}</span>`;
    const lock = getBindings().scheme !== 'th';
    void lock;
    this.sub.innerHTML = `Take a breather! ${glyphHTML('confirm', { context: 'menu', size: 'inline' })} or ${glyphHTML('back', { context: 'menu', size: 'inline' })} resumes`;
  }
  resume() { this.hide(); this.handlers.onResume?.(); }
  show() {
    if (this.photo?.active) return; this.mutSel = null;
    // R5: on an Attic trip the exit goes back to the Attic, not the editor (handlers.exitLabel from App)
    try { const lbl = this.handlers.exitLabel?.() || 'Back to editor'; this.exitBtn.innerHTML = icon('exit', 18) + lbl; } catch (e) {}
    this.mutBox.classList.add('tb-hidden'); this.mutBtn.classList.remove('on'); this.card.classList.remove('muts-open'); this.paintAssist(); this.navRows = this.baseRows(); // each pause starts with the box shut
    this.ghostBtn.classList.toggle('tb-hidden', !this.app()?.canRecordGhost);
    const take = this.app()?.ghostCapture;
    this.ghostBtn.textContent = !take ? 'Record a ghost' : take.stopped ? 'Retake ghost' : 'Stop recording';
    const story=storyFor(this.app());this.storyBtn.classList.toggle('tb-hidden',!story);
    this.storyBtn.textContent=story?.t.available().length?'Story •':'Story';
    this.wearBtn.classList.toggle('tb-hidden', !this.mayChange()); this.journalBtn.classList.toggle('tb-hidden', !this.rpg()); this.mapBtn.classList.toggle('tb-hidden', !this.quest()); this.editBtn.classList.toggle('tb-hidden', !this.inGame()); this.volBox.classList.add('tb-hidden'); this.volBtn.classList.remove('on');
    this.renderKeys(); this.paintSound();
    this.el.classList.remove('tb-hidden');
    // a pointer modal that stops the world: the cursor shows, the hero and the simulation wait, Esc resumes
    if (!this.modal?.open) this.modal = openModal('pause', { pointer: true, block: true, pause: true, el: this.el, back: () => this.backKey(), close: () => this.hide() });
    this.nav?.dispose(); this.navKeys.clear();
    this.nav = createMenuNav({ keys: this.navKeys, items: 0, id: 'pause', modal: false, sound: () => {} }); this.nav.open();
    this._pArmed = false; this._pHeld = true; this.focusAt(0, 0);
    this._padArmed = false; this._lt = 0; if (!this._raf && typeof requestAnimationFrame === 'function') this._raf = requestAnimationFrame((t) => this._loop(t));
  }
  hide() { this.el.classList.add('tb-hidden'); if (this.nav) { this.nav.close({ swallow: true }); } const m = this.modal; this.modal = null; m?.close(); }
  get visible() { return !this.el.classList.contains('tb-hidden'); }
}
