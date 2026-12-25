// Wave 1 Controls stream (V1-02). The Controls panel: scheme picker, rebinding with conflict handling, sensitivities.
// Design: docs/design/controls.md section 6. Opened from Pause -> Controls and Title -> Controls (docs/HOOKS3.md).
//   openControls({ root?, tab?, onClose?, bindings? }) -> ControlsPanel   (one shared instance)
//   new ControlsPanel(root, { bindings? }); panel.open({ tab, onClose }); panel.close(); panel.visible
// Fully usable with keys alone (MenuNav timing: arrows / WASD move, Enter / Space / E choose, Q / R tabs, X resets a row,
// Esc / Backspace back) and with the mouse alone. Every change is saved at once (toybox.controls.v1).
// Capturing: choose a slot, press a key (mouse slot: click a button or roll the wheel). Esc cancels, Backspace / Delete clears,
// 6 s without input cancels. Browser keys are refused with a note. A clash shows inline: Swap / Replace / Cancel.
import { mirror, units } from './handheld/mirror.js';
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
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.tb-ctrl { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; pointer-events: auto; user-select: none; --hh: veil #2a2140 .5; } .tb-ctrl.tb-hidden { display: none; }
.tb-ctrl * { box-sizing: border-box; }
.tb-ctrl button { border: 0; background: none; padding: 0; cursor: pointer; font-size: inherit; } .tb-ctrl p { margin: 0; }
.tb-ctrl-card { width: min(624u, calc(100vw - 10u)); height: calc(100vh - 22u); margin-bottom: 8u; display: flex; flex-direction: column; padding: 0 16u 9u; --hh: cloth options; }
.tb-ctrl-head { display: flex; align-items: center; gap: 10u; padding: 6u 0 2u; } .tb-ctrl-head h2 { margin: 0; font-size: 21u; font-weight: 800; display: flex; align-items: center; gap: 7u; }
.tb-ctrl .tb-ico, .tb-ctrl-head svg { width: 20u; height: 20u; color: #1aa6a0; } .tb-ctrl svg { width: 14u; height: 14u; flex: none; } .tb-ctrl-head h2 svg { width: 21u; height: 21u; }
.tb-ctrl-saved { font-size: 15u; color: #2c7a2a; opacity: 0; transition: opacity .3s; display: flex; align-items: center; gap: 4u; } .tb-ctrl-saved.on { opacity: 1; }
.tb-ctrl .tb-ctrl-close { margin-left: auto; width: 24u; height: 25u; padding-bottom: 3u; display: grid; place-items: center; --hh: btn #f3dfb6 7; }
.tb-ctrl-tabs { display: flex; gap: 2u; align-items: flex-end; padding-bottom: 0; margin-bottom: 5u; --hh: line; }
.tb-ctrl .tb-ctrl-tabs button { height: 25u; padding: 5u 6u 0; display: flex; flex: 1 1 auto; align-items: center; justify-content: center; gap: 4u; font-size: 14u; color: #fff; white-space: nowrap; --k: blue; --hh: tab var(--k); } .tb-ctrl .tb-ctrl-tabs button.on { padding-top: 0; font-weight: 800; --hh: tab var(--k) on; } .tb-ctrl-tabs button svg { display: none; } .tb-ctrl-tabs button.on svg { display: block; }
.tb-ctrl-tabs button:nth-of-type(6n+2) { --k: leaf; } .tb-ctrl-tabs button:nth-of-type(6n+3) { --k: orange; } .tb-ctrl-tabs button:nth-of-type(6n+4) { --k: violet; } .tb-ctrl-tabs button:nth-of-type(6n+5) { --k: pink; } .tb-ctrl-tabs button:nth-of-type(6n) { --k: teal; }
.tb-ctrl-tabs .ro { display: none; } .tb-ctrl-tabs .tabkey { flex: none; padding-bottom: 3u; }
.tb-ctrl-body { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.tb-ctrl-kb { flex: none; display: flex; gap: 12u; align-items: flex-end; justify-content: center; padding: 4u 10u 5u; margin-bottom: 3u; --hh: sunk #c3def0 8; } .tb-ctrl-kb.tb-hidden, .tb-ctrl-card:has([data-tab=scheme].on) .tb-ctrl-kb { display: none; }
.tb-kb { display: flex; flex-direction: column; gap: 1u; } .tb-kb-row { display: flex; gap: 1u; }
.tb-kb-k { width: calc(19u * var(--w, 1) + 1u * (var(--w, 1) - 1)); height: 15u; font-size: 12u; line-height: 12u; text-align: center; overflow: hidden; white-space: nowrap; color: #b39f8c; --hh: btn #fbf1dc 3; }
.tb-kb-k.used { color: #fff; --hh: btn #4f9fe0 3; } .tb-kb-k.off { color: #a9bfcd; --hh: plain #b4d1e4 3; } .tb-kb-k.hl { color: #5b3a2b; --hh: btn gold 3; } .tb-kb-k.lit { color: #fff; --hh: btn leaf 3; }
.tb-kb-arrows { display: grid; grid-template-columns: repeat(3, 19u); grid-template-rows: 15u 15u; gap: 1u; align-self: flex-end; } .tb-kb-arrows .tb-kb-k { --w: 1; }
/* mb, not m2: .m2 is the team match on the play screen, and the clock steps aside for it */
.tb-kb-mouse { width: 38u; height: 54u; position: relative; align-self: center; } .tb-kb-mouse .m { position: absolute; --c: #fbf1dc; --hh: mouse var(--c); }
.tb-kb-mouse .mb0 { left: 0; top: 0; width: 19u; height: 23u; } .tb-kb-mouse .mb2 { right: 0; top: 0; width: 19u; height: 23u; } .tb-kb-mouse .body { left: 0; top: 23u; width: 38u; height: 31u; } .tb-kb-mouse .mb1 { left: 15u; top: 5u; width: 8u; height: 13u; --c: #e6d3ae; --hh: btn var(--c) 4; }
.tb-kb-mouse .m.used { --c: #4f9fe0; } .tb-kb-mouse .mb1.used { --c: #3a83c4; } .tb-kb-mouse .m.off { --c: #b4d1e4; } .tb-kb-mouse .m.hl { --c: gold; } .tb-kb-mouse .m.lit { --c: leaf; }
.tb-kb-legend { display: flex; flex-direction: column; gap: 4u; font-size: 13u; align-self: center; } .tb-kb-legend i { display: inline-block; width: 11u; height: 11u; margin-right: 5u; vertical-align: -1u; background: none !important; box-shadow: none !important; --hh: btn var(--c) 3; }
.tb-ctrl-list { flex: 1; min-height: 0; overflow-y: auto; padding: 2u 15u 6u 4u; margin-right: -8u; }
.tb-ctrl-colhead { position: sticky; top: -2u; z-index: 2; display: grid; grid-template-columns: 1fr 84u 84u 84u; gap: 6u; padding: 2u 6u 4u; font-size: 14u; --hh: btn #f3e6cb 5; } .tb-ctrl-colhead span { white-space: nowrap; display: flex; align-items: center; justify-content: center; gap: 4u; } .tb-ctrl-colhead span.dim { opacity: .5; }
.tb-ctrl-group { font-size: 16u !important; font-weight: 800; margin: 9u 6u 3u; }
.tb-ctrl-row { display: grid; grid-template-columns: 1fr 84u 84u 84u; gap: 6u; align-items: center; padding: 4u 6u 6u; --hh: line; } .tb-ctrl-row.cur { --hh: card #fffaf0 paper 6; }
.tb-ctrl-row .lbl b { display: flex; align-items: center; gap: 5u; font-size: 16u; font-weight: 800; } .tb-ctrl-row .lbl small { display: block; font-size: 14u; line-height: 1.05; color: #8f6d5b; margin-top: 2u; }
.tb-ctrl-row .lbl .req { font-size: 13u; font-weight: 400; color: #8f6d5b; padding: 1u 5u 2u; --hh: sunk #f3dfb6 4; } .tb-ctrl-row .lbl .chg { width: 9u; height: 9u; display: inline-block; --hh: badge gold; }
.tb-ctrl .tb-slot { height: 27u; display: flex; align-items: center; justify-content: center; gap: 3u; font-size: 14u; position: relative; --hh: sunk #fbf1dc 7; } .tb-ctrl .tb-slot.dim { opacity: .45; } .tb-ctrl .tb-slot.none { --hh: sunk #efe0c0 7; } .tb-ctrl .tb-slot.na { --hh: none; cursor: default; } .tb-ctrl .tb-slot.fixedcap { cursor: default; }
.tb-ctrl .tb-slot.nav-focus { --hh: btn #ffe28a 7; } .tb-ctrl .tb-slot.cap { --hh: btn gold 7; animation: tbSlotPulse .9s ease-in-out infinite; } .tb-slot.shake { animation: tbShake .32s; } .tb-ctrl .tb-slot.flash { --hh: btn #a6dd8e 7; }
.tb-ctrl-note { grid-column: 1 / -1; display: flex; align-items: center; gap: 7u; flex-wrap: wrap; margin: 2u 0 3u; padding: 6u 10u 8u; font-size: 15u; --hh: card #ffe9b8 paper 6; } .tb-ctrl-note.err { --hh: card #ffd3cc paper 6; }
.tb-ctrl .tb-act { height: 26u; padding: 0 10u 3u; font-size: 15u; display: inline-flex; align-items: center; gap: 5u; color: #5b3a2b; --hh: btn #f3dfb6 7; } .tb-ctrl .tb-act.go { color: #fff; --hh: btn leaf 7; } .tb-ctrl .tb-act.danger { color: #fff; --hh: btn pink 7; } .tb-ctrl .tb-act.armed { color: #fff; --hh: btn red 7; } .tb-ctrl .tb-act.nav-focus { color: #5b3a2b; --hh: btn gold 7; }
.tb-ctrl-foot { flex: none; display: flex; align-items: center; gap: 10u; padding: 6u 2u 0; font-size: 14u; }
.tb-ctrl-try { display: flex; align-items: center; gap: 5u; flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; color: #8f6d5b; } .tb-ctrl-try .idle { min-width: 0; display: flex; flex-wrap: wrap; gap: 5u; height: 20u; line-height: 20u; overflow: hidden; } .tb-ctrl-try .idle i { height: 20u; margin-right: -5u; } /* so the first words too drop whole when there is no room */ .tb-ctrl-try .chip { color: #fff; padding: 2u 8u 4u; --hh: btn leaf 6; } .tb-ctrl-try .chip.none { color: #5b3a2b; --hh: btn #e8d5af 6; }
.tb-ctrl .tb-ctrl-hints .tb-hintbar { gap: 11u; flex-wrap: nowrap; }
.tb-ctrl-tools { display: flex; gap: 8u; margin: 10u 6u 4u; }
.tb-schemes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8u; margin: 6u 2u 6u; }
.tb-ctrl .tb-scheme { text-align: left; padding: 8u 10u 12u; display: flex; flex-direction: column; gap: 5u; --hh: card #fffaf0 paper 8; } .tb-ctrl .tb-scheme.on { --hh: card #fffaf0 paper 8 | chosen teal 8; } .tb-ctrl .tb-scheme.nav-focus { --hh: card #fffaf0 paper 8 | chosen gold 8; }
.tb-scheme .art { height: 50u; display: grid; place-items: center; --hh: sunk #d8edf9 6; } .tb-ctrl .tb-scheme .art svg { width: 108u; height: 46u; }
.tb-scheme b { font-size: 16u; font-weight: 800; display: flex; align-items: center; gap: 6u; } .tb-scheme b .pill { font-size: 13u; font-weight: 400; color: #fff; padding: 2u 7u 4u; --hh: btn teal 6; } .tb-scheme small { font-size: 14u; line-height: 1.06; color: #8f6d5b; }
.tb-ctrl .tb-opt { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 10u; padding: 5u 6u 8u; --hh: line; } .tb-ctrl .tb-opt.cur { --hh: card #fffaf0 paper 6; }
.tb-ctrl .tb-opt .lbl b { font-size: 16u; font-weight: 800; display: block; } .tb-ctrl .tb-opt .lbl small { display: block; margin-top: 2u; font-size: 14u; line-height: 1.05; color: #8f6d5b; }
.tb-ctrl .tb-seg { display: flex; gap: 2u; padding: 3u; background: none; --hh: sunk #f7e6c2 9; } .tb-ctrl .tb-seg button { white-space: nowrap; height: 22u; padding: 0 9u 2u; font-size: 15u; color: #8f6d5b; display: flex; align-items: center; gap: 4u; } .tb-ctrl .tb-seg button.on { color: #fff; background: none; box-shadow: none; --hh: btn teal 7; } .tb-ctrl .tb-seg button.nav-focus { color: #5b3a2b; --hh: btn #ffe28a 7; } .tb-ctrl .tb-seg button.on.nav-focus { --hh: btn gold 7; }
.tb-ctrl .tb-slider { display: flex; align-items: center; gap: 9u; padding: 6u 8u; } .tb-ctrl .tb-slider .track { width: 150u; height: 7u; position: relative; background: none; --hh: sunk #ecd8ae 3; } .tb-ctrl .tb-slider .fill { position: absolute; left: 0; top: 0; bottom: 0; background: none; --hh: plain teal 3; } .tb-ctrl .tb-slider .knob { position: absolute; top: 50%; width: 18u; height: 18u; margin: -9u 0 0 -9u; background: none; box-shadow: none; --hh: badge red; } .tb-ctrl .tb-slider.nav-focus .knob { --hh: badge gold; } .tb-ctrl .tb-slider .val { min-width: 38u; font-size: 15u; text-align: right; }
.tb-ctrl .tb-ro { display: grid; grid-template-columns: 1fr auto; gap: 10u; align-items: center; padding: 5u 6u 7u; font-size: 16u; --hh: line; } .tb-ctrl .tb-ro.cur { --hh: card #fffaf0 paper 6; } .tb-ro .keys { display: flex; gap: 3u; flex-wrap: wrap; justify-content: flex-end; align-items: center; font-size: 14u; color: #8f6d5b; } .tb-ro small { display: block; margin-top: 2u; font-size: 14u; color: #8f6d5b; }
.tb-ctrl .tb-ctrl-intro { margin: 5u 6u 3u; font-size: 15u; line-height: 1.08; color: #8f6d5b; }
.tb-ctrl.tight .tb-ctrl-tabs button { padding-inline: 3u; font-size: 13u; } .tb-ctrl.tight .tb-ctrl-tabs button svg, .tb-ctrl.tight .tb-kb-legend, .tb-ctrl.tight .tb-ctrl-try, .tb-ctrl.tight .tabkey { display: none; } .tb-ctrl.tight .tb-kb-k { width: calc(16u * var(--w, 1) + 1u * (var(--w, 1) - 1)); } .tb-ctrl.tight :is(.tb-ctrl-row, .tb-ctrl-colhead) { grid-template-columns: 1fr 70u 70u 62u; }
@keyframes tbSlotPulse { 50% { transform: translateY(-1u); } }
@keyframes tbShake { 20% { transform: translateX(-5u); } 40% { transform: translateX(5u); } 60% { transform: translateX(-3u); } 80% { transform: translateX(3u); } }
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
    if (!cssDone) { cssDone = true; const st = document.createElement('style'); st.dataset.tb = 'controls-panel'; st.textContent = units(CSS); document.head.append(st); }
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
    mirror(this.el);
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
      if (title) this.list.append(h('div', { class: 'tb-ctrl-group' }, title));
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
    const legend = h('div', { class: 'tb-kb-legend', html: '<span><i style="--c:#4f9fe0"></i>in use</span><span><i style="--c:#fbf1dc"></i>free</span><span><i style="--c:gold"></i>this row</span><span><i style="--c:leaf"></i>pressed now</span>' });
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
  renderTryIdle() { this.tryEl.innerHTML = '<div class="idle"><i></i><span>Try any key</span><span>to see what it does here</span></div>'; }
  renderHints() {
    let s;
    if (this.prompt) s = '{menu:menuLeft}{menu:menuRight} Pick   {menu:confirm} Choose   {menu:back} Cancel';
    else if (this.capture) s = this.capture.slot === 'm' ? '{menu:back} Cancel   Click a mouse button or roll the wheel' : '{menu:back} Cancel   ' + codeHTML('Delete', { size: 'inline' }) + ' Clear';
    else {
      const f = this.focused();
      const verb = f?.classList.contains('tb-slot') ? 'Change' : f?.dataset.slider ? 'Adjust' : 'Choose';
      s = '{menu:menuUp}{menu:menuDown} Move   ' + (f?.dataset.slider ? '{menu:menuLeft}{menu:menuRight} Adjust   ' : '{menu:confirm} ' + verb + '   ')
        + (f?.classList.contains('tb-slot') && getFamily() !== 'pad' ? '{menu:alt2} Reset row   ' : '') + '{menu:tabPrev}{menu:tabNext} Tabs   {menu:back} Back';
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
