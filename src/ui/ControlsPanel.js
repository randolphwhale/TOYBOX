// Wave 1 Controls stream (V1-02). The Controls panel: scheme picker, rebinding with conflict handling, sensitivities.
// Design: docs/design/controls.md section 6. Opened from Pause -> Controls and Title -> Controls (docs/HOOKS3.md).
//   openControls({ root?, tab?, onClose?, bindings? }) -> ControlsPanel   (one shared instance)
//   new ControlsPanel(root, { bindings? }); panel.open({ tab, onClose }); panel.close(); panel.visible
// Fully usable with keys alone (MenuNav timing: arrows / WASD move, Enter / Space / E choose, Q / R tabs, X resets a row,
// Esc / Backspace back) and with the mouse alone. Every change is saved at once (toybox.controls.v1).
// Capturing: choose a slot, press a key (mouse slot: click a button or roll the wheel). Esc cancels, Backspace / Delete clears,
// 6 s without input cancels. Browser keys are refused with a note. A clash shows inline: Swap / Replace / Cancel.
import { h } from '../editor/dom.js';
import { icon } from '../editor/icons.js';
import { getBindings, ACTIONS, EDITOR_KEYS, MENU_DEFAULTS, refusalReason, isMouseCode, MOUSE_LOOK_ACTIONS, REQUIRED } from '../input/Bindings.js';
import { createKeyState, createMenuNav } from '../input/MenuNav.js';
import { codeHTML, keyLabel, glyphText, ensureGlyphStyles, getFamily } from '../input/glyphs.js';
import { openModal } from '../input/uiStack.js';
import { padKeys } from '../input/padKeys.js';
import { menuCodes } from './hud/menunav.js';

const TABS = [
  { id: 'scheme', label: 'Scheme', ic: 'keyboard' },
  { id: 'foot', label: 'On foot', ic: 'boots', ctx: 'foot' },
  { id: 'vehicle', label: 'Vehicles', ic: 'vehicles', ctx: 'vehicle' },
  { id: 'swimclimb', label: 'Swim & climb', ic: 'water', ctx: 'swim' },
  { id: 'camera', label: 'Camera', ic: 'camera' },
  { id: 'menu', label: 'Menus', ic: 'grid', ro: true },
  { id: 'editor', label: 'Editor', ic: 'pencil', ro: true },
];
const SWIM_ROWS = ['up', 'jump', 'crouch', 'spin', 'attack'], CLIMB_ROWS = ['up', 'down', 'left', 'right', 'jump', 'crouch', 'action', 'spin'];
const KB_ROWS = [
  [['Backquote', 1], ['Digit1', 1], ['Digit2', 1], ['Digit3', 1], ['Digit4', 1], ['Digit5', 1], ['Digit6', 1], ['Digit7', 1], ['Digit8', 1], ['Digit9', 1], ['Digit0', 1], ['Minus', 1], ['Equal', 1], ['Backspace', 2]],
  [['Tab', 1.5], ['KeyQ', 1], ['KeyW', 1], ['KeyE', 1], ['KeyR', 1], ['KeyT', 1], ['KeyY', 1], ['KeyU', 1], ['KeyI', 1], ['KeyO', 1], ['KeyP', 1], ['BracketLeft', 1], ['BracketRight', 1], ['Backslash', 1.5]],
  [['CapsLock', 1.75], ['KeyA', 1], ['KeyS', 1], ['KeyD', 1], ['KeyF', 1], ['KeyG', 1], ['KeyH', 1], ['KeyJ', 1], ['KeyK', 1], ['KeyL', 1], ['Semicolon', 1], ['Quote', 1], ['Enter', 2.25]],
  [['ShiftLeft', 2.25], ['KeyZ', 1], ['KeyX', 1], ['KeyC', 1], ['KeyV', 1], ['KeyB', 1], ['KeyN', 1], ['KeyM', 1], ['Comma', 1], ['Period', 1], ['Slash', 1], ['ShiftRight', 2.75]],
  [['ControlLeft', 1.5], ['MetaLeft', 1.25], ['AltLeft', 1.25], ['Space', 6.25], ['AltRight', 1.25], ['ControlRight', 1.5]],
];
const KB_SHORT = { Backquote: '`', Backspace: '⌫', Tab: 'Tab', CapsLock: 'Caps', Enter: 'Enter', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', MetaLeft: '⌘', AltLeft: 'Alt', Space: '', AltRight: 'Alt', ControlRight: 'Ctrl' };
const SCHEME_CARDS = [
  { id: 'auto', title: 'Both at once', sub: 'Keys + mouse and two hands both work. Prompts follow what you touch.', art: 'both' },
  { id: 'km', title: 'Keys + Mouse', sub: 'Left hand on WASD, mouse to look. Left button spins, right attacks, middle aims.', art: 'km' },
  { id: 'th', title: 'Two Hands on Keys', sub: 'No mouse needed: right hand orbits the camera, spins and attacks from the keyboard.', art: 'th' },
];

const CSS = `
.tb-ctrl { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; background: rgba(26, 32, 66, 0.55); backdrop-filter: blur(4px); pointer-events: auto; font-family: var(--font); color: var(--ink); animation: tbFade .18s; }
.tb-ctrl * { box-sizing: border-box; }
.tb-ctrl-card { width: min(1000px, calc(100vw - 32px)); height: min(680px, calc(100vh - 32px)); background: #fff; border-radius: 28px; display: flex; flex-direction: column; overflow: hidden;
  box-shadow: 0 8px 0 rgba(0,0,0,.14), 0 30px 80px rgba(0,0,0,.35); animation: tbPop .28s cubic-bezier(.3,1.5,.5,1); }
.tb-ctrl-head { display: flex; align-items: center; gap: 14px; padding: 16px 18px 0 24px; }
.tb-ctrl-head h2 { margin: 0; font: 900 26px var(--font); display: flex; align-items: center; gap: 10px; }
.tb-ctrl-head h2 .tb-ico { color: var(--blue); }
.tb-ctrl-saved { font: 800 12px var(--font); color: var(--play2); opacity: 0; transition: opacity .3s; display: flex; align-items: center; gap: 4px; }
.tb-ctrl-saved.on { opacity: 1; }
.tb-ctrl-close { margin-left: auto; width: 40px; height: 40px; border: 0; border-radius: 13px; background: var(--soft); color: var(--ink2); display: grid; place-items: center; cursor: pointer; }
.tb-ctrl-close:hover { background: var(--soft2); color: var(--ink); }
.tb-ctrl-tabs { display: flex; gap: 6px; padding: 12px 18px 10px 20px; border-bottom: 2px solid var(--line); align-items: center; }
.tb-ctrl-tabs button { border: 0; background: transparent; border-radius: 12px; height: 38px; padding: 0 12px; display: flex; align-items: center; gap: 6px; font: 800 14px var(--font); color: var(--ink2); cursor: pointer; transition: background .12s, color .12s; }
.tb-ctrl-tabs button:hover { background: var(--soft); color: var(--ink); }
.tb-ctrl-tabs button.on { background: var(--ink); color: #fff; box-shadow: 0 3px 0 #12182e; }
.tb-ctrl-tabs .ro { font-size: 10px; font-weight: 800; opacity: .7; margin-left: -2px; }
.tb-ctrl-tabs .tabkey { margin: 0 4px; opacity: .85; }
.tb-ctrl-body { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.tb-ctrl-kb { flex: none; display: flex; gap: 14px; align-items: flex-end; justify-content: center; padding: 12px 18px 10px; background: linear-gradient(180deg, #f6f8fe, #eef2fb); border-bottom: 2px solid var(--line); }
.tb-kb { display: flex; flex-direction: column; gap: 3px; }
.tb-kb-row { display: flex; gap: 3px; }
.tb-kb-k { --u: 25px; width: calc(var(--u) * var(--w, 1) + 3px * (var(--w, 1) - 1)); height: 22px; border-radius: 5px; background: #fff; box-shadow: 0 2px 0 #d5dcee; font: 800 9.5px/22px var(--font); color: #a2aac6; text-align: center; overflow: hidden; white-space: nowrap; transition: background .12s, color .12s, transform .08s; }
.tb-kb-k.used { background: #dfe7ff; color: var(--blue2); box-shadow: 0 2px 0 #b9c8f5; }
.tb-kb-k.off { background: repeating-linear-gradient(135deg, #f1f3f9 0 4px, #e8ebf4 4px 8px); color: #c3c9dc; box-shadow: none; }
.tb-kb-k.hl { background: var(--sun); color: var(--ink); box-shadow: 0 2px 0 var(--sun2); transform: translateY(-1px); }
.tb-kb-k.lit { background: var(--play); color: #fff; box-shadow: 0 2px 0 var(--play2); }
.tb-kb-arrows { display: grid; grid-template-columns: repeat(3, 25px); grid-template-rows: 22px 22px; gap: 3px; align-self: flex-end; }
.tb-kb-arrows .tb-kb-k { --w: 1; }
.tb-kb-mouse { width: 52px; height: 74px; position: relative; align-self: center; }
.tb-kb-mouse .m { position: absolute; background: #fff; box-shadow: 0 2px 0 #d5dcee; transition: background .12s; }
/* mb, not m2: .m2 is the team match on the play screen, and the clock steps aside for it */
.tb-kb-mouse .mb0 { left: 0; top: 0; width: 25px; height: 30px; border-radius: 26px 4px 4px 4px; }
.tb-kb-mouse .mb2 { right: 0; top: 0; width: 25px; height: 30px; border-radius: 4px 26px 4px 4px; }
.tb-kb-mouse .body { left: 0; top: 33px; width: 52px; height: 41px; border-radius: 4px 4px 26px 26px; }
.tb-kb-mouse .mb1 { left: 21px; top: 6px; width: 10px; height: 16px; border-radius: 5px; background: #e9edf7; box-shadow: none; z-index: 1; }
.tb-kb-mouse .m.used { background: #dfe7ff; } .tb-kb-mouse .m.hl { background: var(--sun); } .tb-kb-mouse .m.lit { background: var(--play); } .tb-kb-mouse .m.off { background: #eceff6; }
.tb-kb-legend { display: flex; flex-direction: column; gap: 5px; font: 800 11px var(--font); color: var(--ink2); align-self: center; min-width: 116px; }
.tb-kb-legend i { display: inline-block; width: 12px; height: 12px; border-radius: 4px; vertical-align: -2px; margin-right: 6px; }
.tb-ctrl-list { flex: 1; min-height: 0; overflow-y: auto; padding: 8px 18px 14px 22px; scroll-behavior: smooth; }
.tb-ctrl-list::-webkit-scrollbar { width: 10px; } .tb-ctrl-list::-webkit-scrollbar-thumb { background: #dfe4f2; border-radius: 10px; border: 2px solid #fff; }
.tb-ctrl-colhead { position: sticky; top: -8px; z-index: 2; display: grid; grid-template-columns: 1fr 128px 128px 128px; gap: 8px; padding: 10px 8px 6px; background: #fff; font: 900 11px var(--font); color: var(--ink3); text-transform: uppercase; letter-spacing: .7px; }
.tb-ctrl-colhead span { text-align: center; display: flex; align-items: center; justify-content: center; gap: 5px; }
.tb-ctrl-colhead span.dim { opacity: .45; }
.tb-ctrl-group { font: 900 12px var(--font); color: var(--ink3); text-transform: uppercase; letter-spacing: .8px; margin: 12px 8px 4px; }
.tb-ctrl-row { display: grid; grid-template-columns: 1fr 128px 128px 128px; gap: 8px; align-items: center; padding: 5px 8px; border-radius: 14px; transition: background .1s; }
.tb-ctrl-row:hover, .tb-ctrl-row.cur { background: var(--soft); }
.tb-ctrl-row .lbl b { display: flex; align-items: center; gap: 6px; font: 800 14.5px var(--font); }
.tb-ctrl-row .lbl small { display: block; font: 700 12px/1.3 var(--font); color: var(--ink2); margin-top: 1px; }
.tb-ctrl-row .lbl .req { font: 800 10px var(--font); color: var(--ink3); background: #eef1f8; border-radius: 6px; padding: 1px 5px; }
.tb-ctrl-row .lbl .chg { width: 7px; height: 7px; border-radius: 4px; background: var(--sun2); display: inline-block; }
.tb-slot { height: 40px; border: 0; border-radius: 12px; background: #fff; box-shadow: 0 0 0 2px var(--line) inset; display: flex; align-items: center; justify-content: center; gap: 4px; cursor: pointer; font: 800 12px var(--font); color: var(--ink3); transition: transform .08s, box-shadow .12s, background .12s; position: relative; }
.tb-slot:hover { box-shadow: 0 0 0 2px #c9d3ee inset; background: #fbfcff; }
.tb-slot.dim { opacity: .42; }
.tb-slot.none::before { content: '—'; font-size: 15px; color: #c2c8dc; }
.tb-slot.na { background: transparent; box-shadow: none; cursor: default; }
.tb-slot.na::before { content: ''; }
.tb-slot.fixedcap { cursor: default; }
.tb-slot.cap { background: #fff7d6; box-shadow: 0 0 0 2.5px var(--sun) inset; color: var(--ink); animation: tbSlotPulse .9s ease-in-out infinite; }
.tb-slot.shake { animation: tbShake .32s; }
.tb-slot.flash { animation: tbSlotOk .5s; }
.nav-focus.tb-slot, .tb-ctrl .nav-focus { outline: 3px solid var(--blue); outline-offset: 2px; z-index: 1; }
.tb-ctrl-note { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 2px 0 4px; padding: 8px 12px; border-radius: 12px; background: #fff3e0; font: 800 13px var(--font); color: #8a4b00; animation: tbFade .15s; }
.tb-ctrl-note.err { background: #ffeded; color: var(--red2); }
.tb-ctrl-note .tb-act { height: 32px; padding: 0 12px; font-size: 13px; }
.tb-ctrl-note .tb-act.go { background: var(--blue); color: #fff; box-shadow: 0 3px 0 var(--blue2); }
.tb-ctrl-foot { flex: none; display: flex; align-items: center; gap: 12px; padding: 10px 18px 12px 22px; border-top: 2px solid var(--line); background: #fbfcff; }
.tb-ctrl-try { display: flex; align-items: center; gap: 6px; flex: 1; min-width: 0; overflow: hidden; font: 800 12px var(--font); color: var(--ink3); white-space: nowrap; }
.tb-ctrl-try .chip { background: var(--play); color: #fff; border-radius: 10px; padding: 3px 9px; animation: tbPop .2s; }
.tb-ctrl-try .chip.none { background: #e8ebf4; color: var(--ink2); }
.tb-ctrl-hints { color: var(--ink2); }
.tb-ctrl-tools { display: flex; gap: 8px; margin: 14px 8px 4px; }
.tb-ctrl-tools .tb-act { height: 38px; padding: 0 14px; }
.tb-ctrl-tools .tb-act.armed { background: var(--red); color: #fff; box-shadow: 0 3px 0 var(--red2); }
.tb-schemes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 12px 4px 6px; }
.tb-scheme { border: 0; text-align: left; border-radius: 20px; padding: 12px 14px 14px; background: var(--soft); cursor: pointer; display: flex; flex-direction: column; gap: 6px; box-shadow: 0 0 0 2.5px transparent inset; transition: transform .1s, box-shadow .12s, background .12s; }
.tb-scheme:hover { background: var(--soft2); transform: translateY(-1px); }
.tb-scheme.on { background: #eaf1ff; box-shadow: 0 0 0 3px var(--blue) inset; }
.tb-scheme .art { height: 78px; border-radius: 14px; background: #fff; display: grid; place-items: center; }
.tb-scheme b { font: 900 16px var(--font); display: flex; align-items: center; gap: 8px; }
.tb-scheme b .pill { font: 800 10px var(--font); background: var(--play); color: #fff; border-radius: 7px; padding: 2px 6px; }
.tb-scheme small { font: 700 12.5px/1.35 var(--font); color: var(--ink2); }
.tb-opt { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 12px; padding: 9px 8px; border-radius: 14px; }
.tb-opt:hover { background: var(--soft); }
.tb-opt .lbl b { font: 800 14.5px var(--font); display: block; } .tb-opt .lbl small { font: 700 12px var(--font); color: var(--ink2); }
.tb-seg { display: flex; gap: 4px; background: var(--soft); padding: 4px; border-radius: 13px; }
.tb-seg button { white-space: nowrap; border: 0; height: 32px; padding: 0 12px; border-radius: 10px; background: transparent; font: 800 13px var(--font); color: var(--ink2); cursor: pointer; display: flex; align-items: center; gap: 5px; }
.tb-seg button.on { background: #fff; color: var(--ink); box-shadow: 0 2px 0 #dfe5f3; }
.tb-slider { display: flex; align-items: center; gap: 10px; border: 0; background: transparent; cursor: pointer; padding: 4px 6px; border-radius: 12px; }
.tb-slider .track { width: 220px; height: 10px; border-radius: 6px; background: #e6eaf5; position: relative; }
.tb-slider .fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 6px; background: linear-gradient(90deg, var(--blue), #7aa8ff); }
.tb-slider .knob { position: absolute; top: 50%; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%; background: #fff; box-shadow: 0 2px 0 #c9d3ee, 0 0 0 2px var(--blue) inset; }
.tb-slider .val { min-width: 44px; font: 900 14px var(--font); color: var(--ink); text-align: right; }
.tb-ro { display: grid; grid-template-columns: 1fr auto; gap: 12px; align-items: center; padding: 7px 8px; border-radius: 12px; font: 800 14px var(--font); }
.tb-ro .keys { display: flex; gap: 4px; flex-wrap: wrap; justify-content: flex-end; align-items: center; font: 800 12px var(--font); color: var(--ink2); }
.tb-ro .keys .or { color: var(--ink3); margin: 0 2px; }
.tb-ro small { display: block; font: 700 12px var(--font); color: var(--ink2); }
.tb-ctrl-intro { margin: 10px 8px 2px; font: 700 13px/1.4 var(--font); color: var(--ink2); }
@keyframes tbSlotPulse { 50% { box-shadow: 0 0 0 4px var(--sun) inset; } }
@keyframes tbShake { 20% { transform: translateX(-5px); } 40% { transform: translateX(5px); } 60% { transform: translateX(-3px); } 80% { transform: translateX(3px); } }
@keyframes tbSlotOk { 0% { background: #d9f7e3; box-shadow: 0 0 0 2.5px var(--play) inset; } 100% { background: #fff; } }
@media (max-height: 700px) { .tb-ctrl-kb { padding: 8px 18px 6px; } .tb-kb-k { height: 19px; line-height: 19px; --u: 23px; } .tb-kb-arrows { grid-template-columns: repeat(3, 23px); grid-template-rows: 19px 19px; } .tb-kb-mouse { transform: scale(.85); } .tb-ctrl-row { padding: 3px 8px; } .tb-slot { height: 36px; } }
`;
let cssDone = false;
const ART = {
  km: `<svg width="150" height="64" viewBox="0 0 150 64"><rect x="4" y="16" width="96" height="40" rx="8" fill="#e9eefa"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${10 + i * 11}" y="22" width="9" height="8" rx="2" fill="#fff"/>`).join('')}${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${14 + i * 11}" y="33" width="9" height="8" rx="2" fill="${i < 3 ? '#4d8dff' : '#fff'}"/>`).join('')}<rect x="25" y="44" width="40" height="7" rx="2" fill="#fff"/><rect x="21" y="22" width="9" height="8" rx="2" fill="#4d8dff"/><rect x="116" y="14" width="26" height="40" rx="13" fill="#e9eefa"/><path d="M116 30 H142 M129 14 V30" stroke="#fff" stroke-width="2.5"/><path d="M117 29 V26 A12 12 0 0 1 129 15 V29 Z" fill="#4d8dff"/></svg>`,
  th: `<svg width="150" height="64" viewBox="0 0 150 64"><rect x="4" y="14" width="142" height="42" rx="8" fill="#e9eefa"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => `<rect x="${10 + i * 11.5}" y="20" width="9.5" height="8" rx="2" fill="#fff"/>`).join('')}${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `<rect x="${14 + i * 11.5}" y="31" width="9.5" height="8" rx="2" fill="${i < 3 ? '#4d8dff' : i > 6 ? '#ffb21a' : '#fff'}"/>`).join('')}<rect x="25.5" y="20" width="9.5" height="8" rx="2" fill="#4d8dff"/><rect x="40" y="42" width="56" height="8" rx="2" fill="#fff"/><rect x="108" y="42" width="9.5" height="8" rx="2" fill="#ffb21a"/><rect x="119.5" y="42" width="9.5" height="8" rx="2" fill="#ffb21a"/><rect x="131" y="42" width="9.5" height="8" rx="2" fill="#ffb21a"/><rect x="119.5" y="31" width="9.5" height="8" rx="2" fill="#ffb21a"/></svg>`,
};
ART.both = `<svg width="150" height="64" viewBox="0 0 150 64"><g transform="translate(-2 9) scale(.7)">${ART.th.replace(/<\/?svg[^>]*>/g, '')}</g><text x="104" y="40" font-size="16" font-weight="900" fill="#8f97b8" font-family="system-ui">+</text><rect x="120" y="14" width="24" height="38" rx="12" fill="#e9eefa"/><path d="M120 29 H144 M132 14 V29" stroke="#fff" stroke-width="2.2"/><path d="M121 28 V25 A11 11 0 0 1 132 15 V28 Z" fill="#4d8dff"/></svg>`;

export class ControlsPanel {
  constructor(root, o = {}) {
    this.root = root || (typeof document !== 'undefined' ? document.getElementById('ui') || document.body : null);
    this.b = o.bindings || getBindings();
    this.tab = 'scheme'; this.focusMem = {}; this.rows = []; this.cur = [0, 0]; this.capture = null; this.prompt = null; this.armT = 0;
    if (!cssDone) { cssDone = true; const st = document.createElement('style'); st.dataset.tb = 'controls-panel'; st.textContent = CSS; document.head.append(st); }
    ensureGlyphStyles();
    this.build();
    this._onKey = (e) => this.onKey(e, true); this._onKeyUp = (e) => this.onKey(e, false);
    this._onMouse = (e) => this.onMouseCapture(e); this._onWheel = (e) => this.onWheelCapture(e); this._onClick = (e) => { if (this._eatClick) { this._eatClick = false; e.stopPropagation(); e.preventDefault(); } };
    this.unsub = this.b.onChange(() => { if (this.visible) this.flashSaved(); });
  }
  get visible() { return !!this.el?.isConnected && !this.el.classList.contains('tb-hidden'); }

  build() {
    this.tabBtns = TABS.map((t) => h('button', { class: 'tb-ctrl-tab', 'data-tab': t.id, onclick: () => this.setTab(t.id), html: icon(t.ic, 17) + `<span>${t.label}</span>` + (t.ro ? '<span class="ro">view</span>' : '') }));
    this.saved = h('span', { class: 'tb-ctrl-saved', html: icon('check', 14) + 'Saved' });
    this.kb = h('div', { class: 'tb-ctrl-kb' });
    this.list = h('div', { class: 'tb-ctrl-list' });
    this.tryEl = h('div', { class: 'tb-ctrl-try' });
    this.hintEl = h('div', { class: 'tb-ctrl-hints' });
    this.card = h('div', { class: 'tb-ctrl-card', onclick: (e) => e.stopPropagation() },
      h('div', { class: 'tb-ctrl-head' }, h('h2', { html: icon('keyboard', 28) + 'Controls' }), this.saved,
        h('button', { class: 'tb-ctrl-close', 'aria-label': 'Close', onclick: () => this.close(), html: icon('close', 20) })),
      this.tabsEl = h('div', { class: 'tb-ctrl-tabs' }, this.tabPrevKey = h('span', { class: 'tabkey' }), this.tabBtns, this.tabNextKey = h('span', { class: 'tabkey' })),
      h('div', { class: 'tb-ctrl-body' }, this.kb, this.list),
      h('div', { class: 'tb-ctrl-foot' }, this.tryEl, this.hintEl));
    this.el = h('div', { class: 'tb-ctrl tb-hidden', role: 'dialog', 'aria-label': 'Controls', onmousedown: (e) => { if (e.target === this.el) this._bgDown = true; }, onclick: (e) => { if (e.target === this.el && this._bgDown && !this.capture) this.close(); this._bgDown = false; } }, this.card);
    this.list.addEventListener('mousemove', (e) => {
      if (this.capture || this.prompt) return;
      const p = [e.clientX, e.clientY]; if (this._mxy && Math.hypot(p[0] - this._mxy[0], p[1] - this._mxy[1]) < 4) return; this._mxy = p;
      const t = e.target.closest?.('[data-nav]'); if (!t) return; const pos = this.findPos(t); if (pos) this.setFocus(pos[0], pos[1], false);
    });
  }

  open(o = {}) {
    if (!this.el.isConnected) this.root.append(this.el);
    this.onClose = o.onClose || null;
    this.el.classList.remove('tb-hidden');
    this.keys = createKeyState(null);
    this.nav = createMenuNav({ keys: this.keys, items: 0, bindings: this.b, id: 'controls', onTab: (d) => this.cycleTab(d), sound: o.sound });
    this.nav.open();
    // a controller walks the panel like the keys do. Slots are for keys: while one waits, B takes that back and nothing else counts
    this.pad = padKeys((c, on) => { if (!this.capture) this.keys.feed(c, on); else if (on && c === 'Escape') this.backKey(); }, { 4: menuCodes('tabPrev')[0], 5: menuCodes('tabNext')[0], 9: 'Escape' });
    // F2: a modal of the shared stack (cursor free, play input neutral, world paused in play; Esc = backKey, never the pause menu)
    this.modal = openModal('controls', { pointer: true, block: true, pause: true, el: this.el, back: () => this.backKey(), close: () => this.close() });
    addEventListener('keydown', this._onKey, true); addEventListener('keyup', this._onKeyUp, true);
    addEventListener('mousedown', this._onMouse, true); addEventListener('wheel', this._onWheel, { capture: true, passive: false }); addEventListener('click', this._onClick, true);
    this.setTab(o.tab || this.tab || 'scheme');
    this.lastT = 0; const loop = (t) => { if (!this.visible) { if (this.nav) this.close(); return; } /* removed with its host (title overlay): release the menu */ const dt = this.lastT ? Math.min(0.1, (t - this.lastT) / 1000) : 0; this.lastT = t; this.tick(dt); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
    return this;
  }
  close() {
    if (!this.visible && !this.nav) return; // still open in spirit when the host removed our element: release keys + menu guard
    this.cancelCapture(true); this.prompt = null;
    this.el.classList.add('tb-hidden');
    removeEventListener('keydown', this._onKey, true); removeEventListener('keyup', this._onKeyUp, true);
    removeEventListener('mousedown', this._onMouse, true); removeEventListener('wheel', this._onWheel, { capture: true }); removeEventListener('click', this._onClick, true);
    cancelAnimationFrame(this.raf); this.nav?.close(); this.nav?.dispose(); this.nav = null;
    const m = this.modal; this.modal = null; m?.close();
    this.focusMem[this.tab] = this.cur.slice();
    const cb = this.onClose; this.onClose = null; try { cb?.(); } catch (e) { console.error(e); }
  }

  // Esc (from the modal stack): cancel a key capture, then a clash prompt, then close
  backKey() {
    if (this.capture) { this.cancelCapture(false); this.nav?.reset(); return; }
    if (this.prompt) { this.prompt = null; this.capture = null; this.rerender(); return; }
    this.close();
  }

  // ---------------------------------------------------------------- tabs
  cycleTab(d) { if (this.capture || this.prompt) return; const i = TABS.findIndex((t) => t.id === this.tab); this.setTab(TABS[(i + d + TABS.length) % TABS.length].id); }
  setTab(id) {
    if (this.capture) this.cancelCapture(true);
    this.prompt = null;
    if (this.tab && this.rows.length) this.focusMem[this.tab] = this.cur.slice();
    this.tab = id;
    this.tabBtns.forEach((b) => b.classList.toggle('on', b.dataset.tab === id));
    this.render();
    const m = this.focusMem[id] || [0, 0]; this.setFocus(Math.min(m[0], this.rows.length - 1), m[1], false);
    this.list.scrollTop = 0; if (this.focusMem[id]) this.scrollToFocus();
  }
  render() {
    const t = TABS.find((x) => x.id === this.tab);
    this.rows = []; this.list.replaceChildren();
    this.tabPrevKey.innerHTML = glyphText('{menu:tabPrev}'); this.tabNextKey.innerHTML = glyphText('{menu:tabNext}');
    if (t.id === 'scheme') this.renderScheme();
    else if (t.ctx) this.renderBinds(t);
    else if (t.id === 'camera') this.renderCamera();
    else if (t.id === 'menu') this.renderMenus();
    else if (t.id === 'editor') this.renderEditor();
    this.renderKb(); this.renderHints();
  }
  addRow(els) { const r = els.filter(Boolean); r.forEach((e) => e.setAttribute('data-nav', '')); if (r.length) this.rows.push(r); return r; }
  findPos(el) { for (let r = 0; r < this.rows.length; r++) { const c = this.rows[r].indexOf(el); if (c >= 0) return [r, c]; } return null; }
  focused() { return this.rows[this.cur[0]]?.[this.cur[1]] || null; }
  setFocus(r, c, scroll = true) {
    if (!this.rows.length) return;
    r = Math.max(0, Math.min(this.rows.length - 1, r)); c = Math.max(0, Math.min(this.rows[r].length - 1, c));
    const prev = this.focused(); prev?.classList.remove('nav-focus'); prev?.closest('.tb-ctrl-row, .tb-opt, .tb-ro')?.classList.remove('cur');
    this.cur = [r, c]; this.wantCol = c;
    const el = this.focused(); el.classList.add('nav-focus'); el.closest('.tb-ctrl-row, .tb-opt, .tb-ro')?.classList.add('cur');
    if (scroll) this.scrollToFocus();
    this.renderKbHighlight(); this.renderHints();
  }
  scrollToFocus() {
    const el = this.focused(); if (!el) return; const box = el.closest('.tb-ctrl-row, .tb-opt, .tb-ro, .tb-schemes, .tb-ctrl-tools') || el;
    const r = box.getBoundingClientRect(), p = this.list.getBoundingClientRect(); const m = r.height * 0.9 + 6, head = this.tab !== 'scheme' && TABS.find((t) => t.id === this.tab)?.ctx ? 40 : 0;
    if (r.top - m - head < p.top) this.list.scrollTop += r.top - m - head - p.top; else if (r.bottom + m > p.bottom) this.list.scrollTop += r.bottom + m - p.bottom;
  }

  // ---------------------------------------------------------------- scheme tab
  renderScheme() {
    const b = this.b;
    this.list.append(h('p', { class: 'tb-ctrl-intro' }, 'Play with two hands on the keyboard, or one on the keyboard and one on the mouse. Both work at the same time unless you pick one.'));
    const cards = SCHEME_CARDS.map((c) => h('button', { class: 'tb-scheme' + (b.scheme === c.id ? ' on' : ''), 'data-scheme': c.id, onclick: () => { b.setScheme(c.id); this.rerender(); } },
      h('div', { class: 'art', html: ART[c.art] }), h('b', { html: c.title + (b.scheme === c.id ? '<span class="pill">On</span>' : '') }), h('small', {}, c.sub)));
    this.list.append(h('div', { class: 'tb-schemes' }, cards)); this.addRow(cards);
    const seg = (items, cur, on) => { const btns = items.map(([v, label, ic]) => h('button', { class: cur === v ? 'on' : '', onclick: () => { on(v); this.rerender(); }, html: (ic ? icon(ic, 14) : '') + label })); return [h('div', { class: 'tb-seg' }, btns), btns]; };
    const opt = (title, sub, ctrl) => h('div', { class: 'tb-opt' }, h('div', { class: 'lbl' }, h('b', {}, title), h('small', {}, sub)), ctrl);
    let [s1, b1] = seg([['arrows', 'Arrow keys'], ['ijkl', 'I J K L']], b.thPreset, (v) => b.setPreset(v));
    this.list.append(opt('Two-hands camera keys', b.thPreset === 'ijkl' ? 'I J K L orbit, U spins, H attacks, semicolon aims, O interacts. Best on keyboards where arrows + Space jam.' : 'Arrows orbit, comma spins, slash attacks, full stop aims, Enter interacts, Right Shift puts the camera behind you.', s1)); this.addRow(b1);
    const [r2, rb2] = seg([[true, 'On'], [false, 'Off']], b.opts.doubleTapRun, (v) => b.setOpt('doubleTapRun', v));
    this.list.append(opt('Double-tap to run', 'Tap a movement key twice and hold it: you run until you stop', r2)); this.addRow(rb2);
    const [r1, rb1] = seg([[false, 'Hold'], [true, 'Toggle']], b.opts.runToggle, (v) => b.setOpt('runToggle', v));
    this.list.append(opt('Run key', 'Only if you give Run a key under On foot: hold it, or press it once to run until you stop', r1)); this.addRow(rb1);
    const [s2, b2] = seg([[null, 'Automatic'], ['hold', 'Hold'], ['toggle', 'Toggle']], b.opts.aimMode, (v) => b.setOpt('aimMode', v));
    this.list.append(opt('Aim', 'Automatic: hold with the mouse, toggle with two hands', s2)); this.addRow(b2);
    const [s3, b3] = seg([[true, 'Hold'], [false, 'Instant']], b.opts.holdRetry, (v) => b.setOpt('holdRetry', v));
    this.list.append(opt('Retry from checkpoint', 'Hold the key for a moment so a stray tap never warps you back', s3)); this.addRow(b3);
    this.addTools(['all']);
  }
  rerender() { const c = this.cur.slice(); this.render(); this.setFocus(c[0], c[1], false); }

  // ---------------------------------------------------------------- binding tabs
  renderBinds(t) {
    const b = this.b; const fam = b.scheme;
    const head = h('div', { class: 'tb-ctrl-colhead' }, h('span', { style: { justifyContent: 'flex-start' } }, 'Action'),
      h('span', { html: icon('keyboard', 14) + 'Keys' }), h('span', { class: fam === 'km' ? 'dim' : '', html: icon('hand', 14) + 'Two hands' }), h('span', { class: fam === 'th' ? 'dim' : '', html: icon('mouse', 14) + 'Mouse' }));
    this.list.append(head);
    const ctxs = t.id === 'swimclimb' ? [['swim', SWIM_ROWS, 'Swimming'], ['climb', CLIMB_ROWS, 'Climbing']] : [[t.ctx, null, null]];
    for (const [ctx, only, title] of ctxs) {
      if (title) this.list.append(h('div', { class: 'tb-ctrl-group', style: { fontSize: '13px', color: 'var(--ink)' } }, title));
      let group = '';
      const acts = (only || ACTIONS[ctx]).concat(ctx === 'foot' ? ACTIONS.global.filter((a) => a !== 'backToEditor' && a !== 'ruleLog') : []);
      for (const a of acts) {
        const cx = ACTIONS[ctx].includes(a) ? ctx : 'global';
        const d = b.describe(a, cx);
        if (!only && d.group !== group) { group = d.group; this.list.append(h('div', { class: 'tb-ctrl-group' }, group)); }
        this.renderBindRow(a, cx, d);
      }
    }
    this.addTools(['tab', 'all']);
  }
  renderBindRow(a, ctx, d) {
    const b = this.b; const s = b.slots(a, ctx);
    const changed = !b.isDefault(a, ctx);
    const slotBtn = (k) => {
      const code = s[k];
      const mouseLook = k === 'm' && MOUSE_LOOK_ACTIONS.includes(a);
      const el = h('button', { class: 'tb-slot', 'data-slot': k, title: k === 'm' ? 'Mouse button or wheel' : k === 'b' ? 'Two-hands key (right hand)' : 'Key' });
      if (mouseLook) { el.classList.add('fixedcap'); el.innerHTML = codeHTML('MouseMove', { size: 'inline' }); el.dataset.fixed = '1'; }
      else if (code) el.innerHTML = codeHTML(code, { size: 'inline' });
      else el.classList.add('none');
      if (!b.slotLive(k)) el.classList.add('dim');
      el.addEventListener('click', () => { const p = this.findPos(el); if (p) this.setFocus(p[0], p[1], false); this.activateSlot(el); });
      return el;
    };
    const fixed = b.codesFor(a, ctx).filter((c) => c !== s.a && c !== s.b && c !== s.m);
    const row = h('div', { class: 'tb-ctrl-row', 'data-action': a, 'data-ctx': ctx },
      h('div', { class: 'lbl' }, h('b', {}, d.label, REQUIRED[a] ? h('span', { class: 'req' }, 'needed') : null, changed ? h('span', { class: 'chg', title: 'Changed from the default' }) : null,
        fixed.length ? h('span', { class: 'req', html: 'also ' + fixed.map((c) => codeHTML(c, { size: 'inline' })).join('') }) : null), h('small', {}, d.desc)));
    const els = ['a', 'b', 'm'].map(slotBtn);
    row.append(...els); this.list.append(row);
    els.forEach((e) => { e.dataset.action = a; e.dataset.ctx = ctx; });
    this.addRow(els);
    return row;
  }
  activateSlot(el) {
    if (!el?.classList.contains('tb-slot') || el.dataset.fixed) return;
    this.startCapture(el.dataset.action, el.dataset.ctx, el.dataset.slot, el);
  }

  // ---------------------------------------------------------------- capture
  startCapture(action, ctx, slot, el) {
    this.cancelCapture(true); this.clearNote();
    this.capture = { action, ctx, slot, el, t: 0, shift: null };
    el.classList.add('cap'); el.classList.remove('none'); el.innerHTML = slot === 'm' ? '<span>Click or scroll…</span>' : '<span>Press a key…</span>';
    this.renderHints();
  }
  cancelCapture(silent) {
    const c = this.capture; if (!c) return; this.capture = null;
    if (!silent) this.rerender(); else { c.el?.classList.remove('cap'); }
    this.renderHints();
  }
  tryBind(code) {
    const c = this.capture; if (!c) return;
    const why = refusalReason(code);
    if (why) return this.refuse(why);
    if (c.slot === 'm' && !isMouseCode(code)) return this.refuse('This slot takes a mouse button or the wheel');
    if (c.slot !== 'm' && isMouseCode(code)) return this.refuse('Mouse buttons go in the Mouse column');
    const r = this.b.check(c.action, code, { context: c.ctx, slot: c.slot });
    if (!r.ok) return this.refuse(r.reason);
    if (r.conflicts.length) return this.askConflict(c, code, r.conflicts);
    this.commit(c, code, 'force');
  }
  commit(c, code, mode) {
    const r = this.b.assign(c.action, code, { context: c.ctx, slot: c.slot, mode });
    this.capture = null; this.prompt = null;
    const pos = this.cur.slice(); this.render(); this.setFocus(pos[0], pos[1]);
    if (!r.ok) { this.note(r.reason, true); return; }
    const el = this.focused(); el?.classList.add('flash'); setTimeout(() => el?.classList.remove('flash'), 520);
    if (r.conflicts?.length && mode === 'replace') this.note(r.conflicts.map((x) => this.b.describe(x.action, x.context).label).join(', ') + ' now has an empty slot', false);
  }
  refuse(msg) {
    const el = this.capture?.el; if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
    this.note(msg, true);
  }
  askConflict(c, code, conflicts) {
    const first = conflicts[0]; const other = this.b.describe(first.action, first.context);
    const where = first.context !== c.ctx && first.context !== 'global' ? ` (${first.context === 'vehicle' ? 'in vehicles' : 'in ' + first.context})` : '';
    const more = conflicts.length > 1 ? ` and ${conflicts.length - 1} more` : '';
    const row = c.el.closest('.tb-ctrl-row');
    const swap = h('button', { class: 'tb-act go', onclick: () => this.commit(c, code, 'swap'), html: icon('rotate', 14) + 'Swap' });
    const repl = h('button', { class: 'tb-act', onclick: () => this.commit(c, code, 'replace'), html: 'Replace' });
    const cancel = h('button', { class: 'tb-act', onclick: () => { this.prompt = null; this.capture = null; this.rerender(); }, html: 'Cancel' });
    const note = h('div', { class: 'tb-ctrl-note' }, h('span', { html: `${codeHTML(code, { size: 'inline' })} is already <b>${other.label}</b>${where}${more}.` }), swap, repl, cancel);
    this.clearNote(); row.append(note); this._note = note;
    c.el.classList.remove('cap'); c.el.innerHTML = codeHTML(code, { size: 'inline' });
    this.capture = null; // the prompt owns the keyboard now
    this.prompt = { c, code, btns: [swap, repl, cancel], i: 0 };
    this.paintPrompt();
    this.renderHints();
  }
  paintPrompt() { const p = this.prompt; if (!p) return; p.btns.forEach((b, i) => b.classList.toggle('nav-focus', i === p.i)); }
  note(msg, err) {
    this.clearNote();
    const row = (this.capture?.el || this.focused())?.closest('.tb-ctrl-row, .tb-opt');
    const n = h('div', { class: 'tb-ctrl-note' + (err ? ' err' : ''), html: icon(err ? 'warn' : 'info', 16) }, msg);
    if (row) row.append(n); else this.list.prepend(n);
    this._note = n; clearTimeout(this._noteT); this._noteT = setTimeout(() => { if (this._note === n) this.clearNote(); }, 3200);
  }
  clearNote() { this._note?.remove(); this._note = null; }

  // ---------------------------------------------------------------- camera tab
  renderCamera() {
    const b = this.b;
    this.list.append(h('p', { class: 'tb-ctrl-intro' }, 'How fast the camera turns, for the mouse and for the orbit keys. Changes apply right away.'));
    const slider = (title, sub, key, lo, hi, step) => {
      const v = b.opts[key]; const k = (v - lo) / (hi - lo);
      const el = h('button', { class: 'tb-slider', 'data-slider': key, html: `<span class="track"><span class="fill" style="width:${k * 100}%"></span><span class="knob" style="left:${k * 100}%"></span></span><span class="val">${v.toFixed(2)}×</span>` });
      el.dataset.lo = lo; el.dataset.hi = hi; el.dataset.step = step;
      el.addEventListener('pointerdown', (e) => {
        const tr = el.querySelector('.track').getBoundingClientRect();
        const set = (x) => { const u = Math.max(0, Math.min(1, (x - tr.left) / tr.width)); b.setOpt(key, Math.round((lo + u * (hi - lo)) / step) * step); this.paintSlider(el); };
        set(e.clientX); const mv = (ev) => set(ev.clientX), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
        addEventListener('pointermove', mv); addEventListener('pointerup', up);
      });
      this.list.append(h('div', { class: 'tb-opt' }, h('div', { class: 'lbl' }, h('b', {}, title), h('small', {}, sub)), el)); this.addRow([el]);
    };
    const toggle = (title, sub, key) => {
      const btns = [[false, 'Off'], [true, 'On']].map(([v, l]) => h('button', { class: b.opts[key] === v ? 'on' : '', onclick: () => { b.setOpt(key, v); this.rerender(); } }, l));
      this.list.append(h('div', { class: 'tb-opt' }, h('div', { class: 'lbl' }, h('b', {}, title), h('small', {}, sub)), h('div', { class: 'tb-seg' }, btns))); this.addRow(btns);
    };
    slider('Mouse sensitivity', 'How far the camera turns per inch of mouse travel', 'mouseSens', 0.2, 3, 0.05);
    slider('Orbit key speed', 'Two hands: how fast the orbit keys turn the camera (they start gentle and speed up while held)', 'keyLook', 0.5, 2, 0.05);
    toggle('Invert left / right', 'Flip the horizontal look direction', 'invertX');
    toggle('Invert up / down', 'Flip the vertical look direction (flight-stick style)', 'invertY');
    toggle('Hide the cursor with two hands', 'The pointer fades after 2 seconds when you are not using the mouse', 'cursorHide');
    this.addTools(['camera']);
  }
  paintSlider(el) {
    const key = el.dataset.slider, lo = +el.dataset.lo, hi = +el.dataset.hi; const v = this.b.opts[key]; const k = (v - lo) / (hi - lo);
    el.querySelector('.fill').style.width = k * 100 + '%'; el.querySelector('.knob').style.left = k * 100 + '%'; el.querySelector('.val').textContent = v.toFixed(2) + '×';
  }
  nudgeSlider(el, d, big) { const step = +el.dataset.step * (big ? 5 : 1); this.b.setOpt(el.dataset.slider, Math.round((this.b.opts[el.dataset.slider] + d * step) / +el.dataset.step) * +el.dataset.step); this.paintSlider(el); }

  // ---------------------------------------------------------------- read-only tabs
  renderMenus() {
    this.list.append(h('p', { class: 'tb-ctrl-intro' }, 'Every menu works the same way, with either hand, the mouse, or both. A tap moves one step; holding moves steadily.'));
    for (const a of ACTIONS.menu) {
      const d = this.b.describe(a, 'menu'); const codes = this.b.codesFor(a, 'menu');
      const el = h('div', { class: 'tb-ro' }, h('div', {}, d.label, h('small', {}, d.desc)), h('div', { class: 'keys', html: codes.map((c) => codeHTML(c, { size: 'inline' })).join('') }));
      this.list.append(el); this.addRow([el]);
    }
    const el = h('div', { class: 'tb-ro' }, h('div', {}, 'Quick pick', h('small', {}, 'Choose the Nth option in dialogue and short lists')), h('div', { class: 'keys', html: codeHTML('Digit1', { size: 'inline' }) + '…' + codeHTML('Digit9', { size: 'inline' }) }));
    this.list.append(el); this.addRow([el]);
  }
  renderEditor() {
    this.list.append(h('p', { class: 'tb-ctrl-intro' }, 'Keys for building levels. They are listed here so you can see every key the game uses.'));
    let g = '';
    for (const [group, label, keys] of EDITOR_KEYS) {
      if (group !== g) { g = group; this.list.append(h('div', { class: 'tb-ctrl-group' }, group)); }
      const caps = keys.split(' / ').map((alt) => alt.split(', ').map((k) => /^(drag|wheel|right-drag|middle-drag|double-click)$/.test(k) ? `<span>${k}</span>` : k.split(' + ').map((x) => /^(click|right-click|drag|Arrow keys)$/.test(x) ? `<span>${x}</span>` : `<kbd class="tb-key tb-key-sm${x.length > 1 ? ' tb-key-wide' : ''}">${x.replace(/[<&]/g, '')}</kbd>`).join('<span>+</span>')).join('<span>,</span>')).join('<span class="or">/</span>');
      const el = h('div', { class: 'tb-ro' }, h('div', {}, label), h('div', { class: 'keys', html: caps })); this.list.append(el); this.addRow([el]);
    }
  }
  addTools(which) {
    const btns = [];
    if (which.includes('tab')) btns.push(this.armBtn('Reset this tab', () => { const t = TABS.find((x) => x.id === this.tab); if (t.id === 'swimclimb') this.b.resetContext('swimclimb'); else this.b.resetContext(t.ctx); }));
    if (which.includes('camera')) btns.push(this.armBtn('Reset camera options', () => { for (const k of ['mouseSens', 'keyLook']) this.b.setOpt(k, 1); for (const k of ['invertX', 'invertY']) this.b.setOpt(k, false); this.b.setOpt('cursorHide', true); }));
    if (which.includes('all')) btns.push(this.armBtn('Reset everything', () => this.b.reset(), true));
    this.list.append(h('div', { class: 'tb-ctrl-tools' }, btns)); this.addRow(btns);
  }
  // two-step inline button: first press arms ("Sure? Press again"), reverts after 3 s
  armBtn(label, fn, danger) {
    const el = h('button', { class: 'tb-act' + (danger ? ' danger' : ''), html: icon('restart', 15) + label });
    el.addEventListener('click', () => {
      if (el.classList.contains('armed')) { fn(); const p = this.cur.slice(); this.render(); this.setFocus(p[0], p[1]); this.note('Back to the defaults', false); return; }
      el.classList.add('armed'); el.innerHTML = icon('warn', 15) + 'Sure? Press again';
      setTimeout(() => { if (el.isConnected) { el.classList.remove('armed'); el.innerHTML = icon('restart', 15) + label; } }, 3000);
    });
    return el;
  }

  // ---------------------------------------------------------------- keyboard diagram
  ctxForTab() { const t = TABS.find((x) => x.id === this.tab); return t?.ctx || (this.tab === 'menu' ? 'menu' : 'foot'); }
  renderKb() {
    const t = TABS.find((x) => x.id === this.tab);
    if (t.id === 'editor' || t.id === 'camera') { this.kb.classList.add('tb-hidden'); return; }
    this.kb.classList.remove('tb-hidden');
    const key = (code, w) => h('div', { class: 'tb-kb-k', 'data-code': code, style: { '--w': w }, title: keyLabel(code) }, KB_SHORT[code] ?? keyLabel(code));
    const kb = h('div', { class: 'tb-kb' }, KB_ROWS.map((r) => h('div', { class: 'tb-kb-row' }, r.map(([c, w]) => key(c, w)))));
    const arrows = h('div', { class: 'tb-kb-arrows' }, h('span'), key('ArrowUp', 1), h('span'), key('ArrowLeft', 1), key('ArrowDown', 1), key('ArrowRight', 1));
    const mouse = h('div', { class: 'tb-kb-mouse', title: 'Mouse' }, h('div', { class: 'm mb0', 'data-code': 'Mouse0' }), h('div', { class: 'm mb2', 'data-code': 'Mouse2' }), h('div', { class: 'm mb1', 'data-code': 'Mouse1' }), h('div', { class: 'm body', 'data-code': 'MouseMove' }));
    const legend = h('div', { class: 'tb-kb-legend', html: '<span><i style="background:#dfe7ff"></i>in use</span><span><i style="background:#fff;box-shadow:0 0 0 1.5px #d5dcee inset"></i>free</span><span><i style="background:var(--sun)"></i>this row</span><span><i style="background:var(--play)"></i>pressed now</span>' });
    this.kb.replaceChildren(kb, arrows, mouse, legend);
    this.kbKeys = new Map(); for (const el of this.kb.querySelectorAll('[data-code]')) this.kbKeys.set(el.dataset.code, el);
    this.renderKbUsage(); this.renderKbHighlight();
  }
  renderKbUsage() {
    if (!this.kbKeys) return;
    const b = this.b; const ctx = this.ctxForTab(); const used = new Set();
    const schemeView = this.tab === 'scheme' ? (this.focused()?.dataset.scheme || b.scheme) : null;
    if (ctx === 'menu') { for (const a of ACTIONS.menu) for (const c of b.codesFor(a, 'menu')) used.add(c); }
    else {
      const ctxs = this.tab === 'swimclimb' ? ['swim', 'climb'] : [ctx];
      for (const cx of ctxs) for (const u of b.usage(cx, { allSlots: true })) {
        if (schemeView === 'km' && u.slot === 'b' || schemeView === 'th' && u.slot === 'm') continue;
        if (!schemeView && !b.slotLive(u.slot) && u.slot !== 'fixed') continue;
        used.add(u.code);
      }
      if ((schemeView || b.scheme) !== 'th') used.add('MouseMove');
    }
    for (const [code, el] of this.kbKeys) {
      el.classList.toggle('used', used.has(code) || (code === 'Mouse1' && (used.has('WheelUp') || used.has('WheelDown'))));
      el.classList.toggle('off', !!refusalReason(code) && !/^Mouse|MouseMove/.test(code) && !used.has(code));
    }
  }
  renderKbHighlight() {
    if (!this.kbKeys) return;
    for (const el of this.kbKeys.values()) el.classList.remove('hl');
    if (this.tab === 'scheme') { this.renderKbUsage(); return; }
    const f = this.focused(); const row = f?.closest('.tb-ctrl-row');
    let codes = [];
    if (row) { const s = this.b.slots(row.dataset.action, row.dataset.ctx); codes = [s.a, s.b, s.m, ...this.b.codesFor(row.dataset.action, row.dataset.ctx)].filter(Boolean); if (MOUSE_LOOK_ACTIONS.includes(row.dataset.action)) codes.push('MouseMove'); }
    else if (this.tab === 'menu' && f) { const i = this.rows.findIndex((r) => r[0] === f); const a = ACTIONS.menu[i]; if (a) codes = this.b.codesFor(a, 'menu'); }
    for (const c of codes) { this.kbKeys.get(c === 'WheelUp' || c === 'WheelDown' ? 'Mouse1' : c)?.classList.add('hl'); }
  }
  lightKey(code, on) { const el = this.kbKeys?.get(code === 'WheelUp' || code === 'WheelDown' ? 'Mouse1' : code); el?.classList.toggle('lit', on); }
  showTry(code) {
    const ctx = this.ctxForTab(); const acts = ctx === 'menu' ? this.b.actionsFor(code, 'menu') : this.b.actionsFor(code, ctx === 'swim' ? 'swim' : ctx);
    const names = acts.map((a) => this.b.describe(a, ACTIONS[ctx]?.includes(a) ? ctx : 'global').label);
    this.tryEl.innerHTML = `<span>Try it:</span>${codeHTML(code, { size: 'inline' })}` + (names.length ? names.map((n) => `<span class="chip">${n}</span>`).join('') : '<span class="chip none">not used here</span>');
    clearTimeout(this._tryT); this._tryT = setTimeout(() => this.renderTryIdle(), 2200);
  }
  renderTryIdle() { this.tryEl.innerHTML = '<span>Try it: press any key to see what it does here</span>'; }
  renderHints() {
    let s;
    if (this.prompt) s = '{menu:menuLeft}{menu:menuRight} Pick   {menu:confirm} Choose   {menu:back} Cancel';
    else if (this.capture) s = this.capture.slot === 'm' ? '{menu:back} Cancel   Click a mouse button or roll the wheel' : '{menu:back} Cancel   ' + codeHTML('Delete', { size: 'inline' }) + ' Clear';
    else {
      const f = this.focused();
      const verb = f?.classList.contains('tb-slot') ? 'Change' : f?.dataset.slider ? 'Adjust' : 'Choose';
      s = '{menu:menuUp}{menu:menuDown} Move   ' + (f?.dataset.slider ? '{menu:menuLeft}{menu:menuRight} Adjust   ' : '{menu:confirm} ' + verb + '   ')
        + (f?.classList.contains('tb-slot') ? '{menu:alt2} Reset row   ' : '') + '{menu:tabPrev}{menu:tabNext} Tabs   {menu:back} Back';
    }
    this.hintEl.innerHTML = '<div class="tb-hintbar">' + glyphText(s).split('   ').map((x) => `<span>${x}</span>`).join('') + '</div>';
    if (!this.tryEl.innerHTML) this.renderTryIdle();
  }
  flashSaved() { this.saved.classList.add('on'); clearTimeout(this._savedT); this._savedT = setTimeout(() => this.saved.classList.remove('on'), 1200); }

  // ---------------------------------------------------------------- input
  onKey(e, down) {
    if (!this.visible) return;
    // the panel owns the keyboard while open: nothing reaches the game, the pause card or the editor
    e.stopImmediatePropagation();
    if (e.code !== 'F5' && e.code !== 'F12' && !(e.ctrlKey && e.code === 'KeyR')) e.preventDefault();
    const code = e.code;
    if (!down) this.keys.feed(code, false); // releases always count (the key that started a capture is let go during it)
    if (this.capture) { if (!e.repeat) this.captureKey(code, down, e); return; }
    this.keys.feed(code, down);
    if (down && !e.repeat) { this.lightKey(code, true); this.showTry(code); }
    if (!down) this.lightKey(code, false);
    if (down && !e.repeat && (code === 'Delete') && this.focused()?.classList.contains('tb-slot')) this.clearFocusedSlot();
  }
  captureKey(code, down, e) {
    const c = this.capture;
    if (down && code === 'Escape') { this.cancelCapture(false); this.keys.feed(code, true); this.nav?.reset(); return; }
    if (down && (code === 'Backspace' || code === 'Delete')) { this.capture = null; this.clearSlot(c); return; }
    if (c.slot === 'm') { if (down) this.refuse('This slot takes a mouse button or the wheel'); return; }
    if (code === 'ShiftLeft' || code === 'ShiftRight') { if (down) c.shift = code; else if (c.shift === code) { this.tryBind(code); this.nav?.reset(); } return; }
    if (!down) return;
    c.shift = null;
    if (/^(Control|Alt|Meta|OS)/.test(code) || e.ctrlKey || e.altKey || e.metaKey) return this.refuse('Modifier keys are kept free for the browser');
    this.keys.feed(code, true); this.tryBind(code);
    this.nav?.reset(); // the captured key must be released before it navigates / confirms
  }
  clearFocusedSlot() { const f = this.focused(); if (!f?.dataset.action || f.dataset.fixed) return; this.clearSlot({ action: f.dataset.action, ctx: f.dataset.ctx, slot: f.dataset.slot }); }
  clearSlot(c) {
    const r = this.b.clear(c.action, c.ctx, c.slot);
    const p = this.cur.slice(); this.render(); this.setFocus(p[0], p[1]);
    if (!r.ok) this.note(r.reason, true);
  }
  onMouseCapture(e) {
    if (!this.visible || !this.capture || this.capture.slot !== 'm') return;
    if (!this.card.contains(e.target) && e.target !== this.el) return;
    e.preventDefault(); e.stopPropagation(); this._eatClick = true;
    this.tryBind('Mouse' + e.button);
  }
  onWheelCapture(e) {
    if (!this.visible || !this.capture || this.capture.slot !== 'm') return;
    e.preventDefault(); e.stopPropagation();
    if (Math.abs(e.deltaY) < 1) return;
    this.tryBind(e.deltaY < 0 ? 'WheelUp' : 'WheelDown');
  }
  tick(dt) {
    if (this.modal?.isTop) this.pad.poll(); else this.pad.reset();
    if (!this.nav) return;
    if (this.capture) { this.capture.t += dt; if (this.capture.t > 6) { this.cancelCapture(false); this.note('No key pressed: nothing changed', false); } return; }
    const r = this.nav.update(dt);
    if (this.prompt) {
      const p = this.prompt;
      if (r.dx || r.dy) { p.i = (p.i + (r.dx || r.dy) + 3) % 3; this.paintPrompt(); }
      if (r.confirm) p.btns[p.i].click();
      if (r.back) { this.prompt = null; this.capture = null; this.rerender(); }
      return;
    }
    const f = this.focused();
    if (r.dy) {
      // a fresh tap at either end wraps; a held repeat stops at the end
      let nr = this.cur[0] + r.dy;
      if (nr < 0 || nr >= this.rows.length) nr = r.repeat ? Math.max(0, Math.min(this.rows.length - 1, nr)) : (nr + this.rows.length) % this.rows.length;
      if (nr !== this.cur[0]) { const want = this.wantCol ?? this.cur[1]; this.setFocus(nr, want); this.wantCol = want; }
    }
    if (r.dx) {
      if (f?.dataset.slider) this.nudgeSlider(f, r.dx, r.shift);
      else { const row = this.rows[this.cur[0]] || []; let nc = this.cur[1] + r.dx; if (nc >= 0 && nc < row.length) this.setFocus(this.cur[0], nc); }
    }
    if (r.confirm && f) { if (f.classList.contains('tb-slot')) this.activateSlot(f); else if (!f.dataset.slider) f.click(); }
    if (r.alt2 && f?.dataset.action) { this.b.resetAction(f.dataset.action, f.dataset.ctx === 'global' ? 'global' : f.dataset.ctx); const p = this.cur.slice(); this.render(); this.setFocus(p[0], p[1]); this.note(this.b.describe(f.dataset.action, f.dataset.ctx).label + ': back to the default', false); }
    if (r.back) this.close();
    if (r.pick >= 0 && this.tab === 'scheme' && r.pick < 3) { this.b.setScheme(SCHEME_CARDS[r.pick].id); this.rerender(); }
  }
}

let shared = null;
// Open the Controls panel (one shared instance). From the pause card, the title screen or the editor's help.
export function openControls(o = {}) {
  if (!shared || (o.root && shared.root !== o.root)) shared = new ControlsPanel(o.root, { bindings: o.bindings });
  try { if (typeof window !== 'undefined') window.__tbControls = shared; } catch (e) {} // QA harnesses
  return shared.open(o);
}
export function controlsOpen() { return !!shared?.visible; }
