// Wave 1 Controls stream (V1-02). Every on-screen key name comes from here, so prompts follow the active scheme, the active
// input family (keys+mouse, two hands, gamepad) and the player's rebinding. Design: docs/design/controls.md section 7.
//   keyLabel(code) -> short label ('E', 'Space', 'LMB', 'Wheel ↑', '/', '←'); uses the browser's keyboard layout map when it has one
//   glyph(action, { context = 'foot', bindings?, family? }) -> label of the code shown for the family ('?' when unbound)
//   glyphInfo(action, opts) -> { kind: 'key'|'mouse'|'pad'|'none', code, label, wide, unbound }
//   glyphHTML(action, opts?) -> '<kbd class="tb-key ...">…</kbd>'  (opts.form: 'hold' | 'double' | 'mash'; opts.size: 'hud' | 'inline')
//   codeHTML(code, opts?) -> keycap for a raw code (Controls panel, menu hint bars)
//   '{crouch}+{attack}' without spaces: Shift with a mouse button is drawn as one picture (codeHTML(code, { shift: true }), key.shift)
//   glyphText(template, opts?) -> expands tokens: '{action} Talk', 'Hold {crouch} to slide', '{vehicle:action} Get out', '{menu:confirm}'
//   hintBar([[action, verb, ctx?], ...]) -> footer hint markup ('E Choose  Esc Back')
//   setGlyphBindings(bindings) ; getFamily() ; setFamily('km'|'th'|'pad') ; onGlyphChange(fn) -> unsubscribe
// Family slot rule: TH shows slot B if bound, else A; KM shows the mouse slot if bound, else A; pad shows the pad button.
import { getBindings, isMouseCode, MOUSE_LOOK_ACTIONS } from './Bindings.js';

import { KART_KEYS } from '../play/kartInput.js';
import { CUT, MOUSE, MOUSE_W, MOUSE_H, SHIFT_ROOM, pressed } from './mouseShape.js';

let live = null, unsubLive = null;
let family = 'km';
const subs = new Set();
const emit = () => { for (const f of subs) { try { f(family); } catch (e) {} } };
export function setGlyphBindings(b) {
  try { unsubLive?.(); } catch (e) {}
  live = b || null; unsubLive = live?.onChange?.(() => emit()) || null; emit();
}
const B = () => live || (live = getBindings(), unsubLive = live.onChange?.(() => emit()), live);
export function getFamily() {
  const s = B().scheme; if (s === 'km' && family === 'th') return 'km'; if (s === 'th' && family === 'km') return 'th';
  return family;
}
export function setFamily(f) {
  if (!['km', 'th', 'pad'].includes(f) || f === family) return;
  family = f;
  try { if (typeof document !== 'undefined' && document.body?.dataset) document.body.dataset.inputFamily = f; } catch (e) {}
  emit();
}
export function onGlyphChange(fn) { subs.add(fn); return () => subs.delete(fn); }

// ------------------------------------------------------------------ labels
const NAMES = { Space: 'Space', Enter: 'Enter', NumpadEnter: 'Enter', Escape: 'Esc', Backspace: 'Backspace', Delete: 'Del', Insert: 'Ins', Home: 'Home', End: 'End',
  ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', AltRight: 'AltGr', Tab: 'Tab', CapsLock: 'Caps',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Slash: '/', Backslash: '\\', Period: '.', Comma: ',', Semicolon: ';', Quote: "'",
  BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`', IntlBackslash: '<', Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'M4', Mouse4: 'M5',
  WheelUp: 'Wheel ↑', WheelDown: 'Wheel ↓', PageUp: 'PgUp', PageDown: 'PgDn', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .' };
let layout = null; // Map code -> printed legend (navigator.keyboard.getLayoutMap, Chrome)
try {
  const kb = typeof navigator !== 'undefined' ? navigator.keyboard : null;
  kb?.getLayoutMap?.().then((m) => { layout = m; emit(); }).catch(() => {});
} catch (e) {}
export function keyLabel(code) {
  if (!code) return '?';
  if (layout && /^(Key|Digit)|^(Slash|Period|Comma|Semicolon|Quote|Bracket|Minus|Equal|Backquote|Backslash|IntlBackslash)/.test(code)) {
    try { const v = layout.get(code); if (v && v.trim()) return v.length === 1 ? v.toUpperCase() : v; } catch (e) {}
  }
  if (NAMES[code]) return NAMES[code];
  let m = /^Key([A-Z])$/.exec(code); if (m) return m[1];
  m = /^Digit(\d)$/.exec(code); if (m) return m[1];
  m = /^Numpad(\d)$/.exec(code); if (m) return 'Num ' + m[1];
  return String(code);
}
// gamepad (standard mapping, as play/Input.js reads it)
const PAD = { jump: 'A', action: 'B', crouch: 'LB', run: 'X', spin: 'RB', attack: 'RT', aim: 'LT', cast: 'RT', swap: 'Y', drop: 'hold Y', whistle: 'R3', respawn: 'Back', pause: 'Start',
  spellPrev: 'D-pad ←', spellNext: 'D-pad →', zoomIn: 'D-pad ↑', zoomOut: 'D-pad ↓', up: 'L stick', down: 'L stick', left: 'L stick', right: 'L stick',
  lookLeft: 'R stick', lookRight: 'R stick', lookUp: 'R stick', lookDown: 'R stick', recentre: 'L3', trick: 'RB', lookBack: 'L3', tiptoe: 'L3',
  confirm: 'A', back: 'B', menuUp: 'D-pad', menuDown: 'D-pad', menuLeft: 'D-pad', menuRight: 'D-pad', tabPrev: 'LB', tabNext: 'RB' };

function pickCode(action, o = {}) {
  const ctx = o.context || 'foot'; const b = o.bindings || B();
  const fam = o.family || getFamily();
  if (ctx === 'menu') { const c = b.codesFor(action, 'menu'); return fam === 'th' ? c.find((x) => !/^Key[WASD]$/.test(x)) || c[0] : c[0] || null; }
  const s = b.slots(action, ctx);
  const fixed = b.codesFor(action, ctx).filter((c) => c !== s.a && c !== s.b && c !== s.m);
  const live = (k) => s[k] && b.slotLive(k) ? s[k] : null;
  const order = fam === 'th' ? ['b', 'a', 'm'] : ['m', 'a', 'b'];
  for (const k of order) { const c = live(k); if (c) return c; }
  return fixed[0] || null;
}
// a kart has keys of its own that nothing else uses and nobody can change yet (play/kartInput.js): '{kart:drift}'
const kartKey = (a, th) => (a === 'steer' ? (th ? 'ArrowRight' : 'MouseMove') : a === 'trick' ? (th ? KART_KEYS.drift[0] : 'MouseMove') : a === 'drift' ? KART_KEYS[th ? 'drift' : 'slide'][0] : a === 'item' ? KART_KEYS.item[th ? 1 : 0] : KART_KEYS[a]?.[0]);
const KART_PAD = { steer: 'L stick', trick: 'RB', brake: 'LT', drift: 'RB', item: 'X', look: 'Y', start: 'RT' };
export function glyphInfo(action, o = {}) {
  const fam = o.family || getFamily(); const ctx = o.context || 'foot';
  if (ctx === 'kart' && fam === 'pad' && KART_PAD[action]) return { kind: 'pad', code: null, label: KART_PAD[action], wide: KART_PAD[action].length > 2, unbound: false };
  if (ctx === 'kart') { const code = kartKey(action, fam === 'th'), label = code === 'MouseMove' ? 'Mouse' : keyLabel(code); return { kind: code === 'MouseMove' || isMouseCode(code) ? 'mouse' : 'key', code, label, wide: label.length > 1, unbound: false }; }
  if (fam === 'pad' && PAD[action]) return { kind: 'pad', code: null, label: PAD[action], wide: PAD[action].length > 2, unbound: false };
  if (fam !== 'th' && MOUSE_LOOK_ACTIONS.includes(action) && (o.bindings || B()).mouseLook) return { kind: 'mouse', code: 'MouseMove', label: 'Mouse', wide: true, unbound: false };
  const code = pickCode(action, { ...o, family: fam, context: ctx });
  if (!code) return { kind: 'none', code: null, label: '?', wide: false, unbound: true };
  const label = keyLabel(code);
  return { kind: isMouseCode(code) ? 'mouse' : 'key', code, label, wide: label.length > 1 && !/^[←→↑↓]$/.test(label), unbound: false };
}
export function glyph(action, o = {}) { return glyphInfo(action, o).label; }

// ------------------------------------------------------------------ keycap markup
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = (inner, w = 14, h = 14, vb = '0 0 14 14') => `<svg class="tb-key-ico" width="${w}" height="${h}" viewBox="${vb}" aria-hidden="true">${inner}</svg>`;
const ARROW = { ArrowUp: 'M7 3 L12 10 L2 10 Z', ArrowDown: 'M7 11 L12 4 L2 4 Z', ArrowLeft: 'M3 7 L10 2 L10 12 Z', ArrowRight: 'M11 7 L4 2 L4 12 Z' };
function mouseSvg(code, shift = false) {
  const on = pressed(code), more = { WheelUp: 'M8.5 13L11.2 16.6H5.8Z', WheelDown: 'M8.5 18L11.2 14.4H5.8Z', MouseMove: 'M-3 11L-0.4 8.4V13.6ZM20 11L17.4 8.4V13.6Z' }[code];
  const part = (k) => `<path d="${MOUSE[k]}" fill="${on === k ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`;
  const l = shift ? SHIFT_ROOM : code === 'MouseMove' ? 3 : 0, w = MOUSE_W + l + (code === 'MouseMove' ? 3 : 0);
  return svg((shift ? `<g style="clip-path:path(evenodd,'${CUT}')">` : '') + part('left') + part('right') + part('wheel') + part('body') + (shift ? `</g><path d="${MOUSE.shift}" fill="currentColor"/>` : '') + (more ? `<path d="${more}" fill="currentColor"/>` : ''), w, MOUSE_H, `${-l} 0 ${w} ${MOUSE_H}`);
}
const ENTER = svg('<path d="M11.5 2.5 V8 H3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 8 L6.2 5 M3 8 L6.2 11" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>');
const SHIFT = svg('<path d="M7 1.8 L12.4 7.6 H9.4 V12 H4.6 V7.6 H1.6 Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>');
const SPACE = svg('<path d="M1.5 6.5 V10 H12.5 V6.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>', 16, 14, '0 0 14 14');
export function codeHTML(code, o = {}) {
  ensureGlyphStyles();
  const cls = ['tb-key']; if (o.size === 'inline') cls.push('tb-key-sm'); if (o.form) cls.push('tb-key-' + o.form); if (o.cls) cls.push(o.cls);
  let inner;
  if (!code) { cls.push('tb-key-empty'); inner = '&nbsp;'; }
  else if (ARROW[code]) inner = svg(`<path d="${ARROW[code]}" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/>`, 12, 12);
  else if (code === 'MouseMove' || isMouseCode(code)) { cls.push('tb-key-mouse'); if (o.shift) cls.push('tb-key-shifted'); inner = mouseSvg(code, o.shift) + (/^Mouse[012]$/.test(code) ? `<span class="tb-key-say">${(o.shift ? 'Shift+' : '') + esc(keyLabel(code))}</span>` : `<span>${esc(code === 'MouseMove' ? 'Mouse' : keyLabel(code))}</span>`); }
  else if (code === 'Enter' || code === 'NumpadEnter') { cls.push('tb-key-wide'); inner = ENTER + '<span>Enter</span>'; }
  else if (code === 'ShiftLeft' || code === 'ShiftRight') { cls.push('tb-key-wide'); inner = SHIFT + `<span>${code === 'ShiftRight' ? 'R-Shift' : 'Shift'}</span>`; }
  else if (code === 'Space') { cls.push('tb-key-wide', 'tb-key-space'); inner = SPACE + '<span>Space</span>'; }
  else { const l = o.label || keyLabel(code); if (l.length > 1) cls.push('tb-key-wide'); inner = esc(l); }
  if (o.form === 'double') inner += '<i class="tb-key-x2">×2</i>';
  return `<kbd class="${cls.join(' ')}"${o.title ? ` title="${esc(o.title)}"` : ''}>${inner}</kbd>`;
}
export function glyphHTML(action, o = {}) {
  const g = glyphInfo(action, o);
  if (g.kind === 'pad') { ensureGlyphStyles(); return `<kbd class="tb-key tb-key-pad${g.wide ? ' tb-key-wide' : ''}${o.size === 'inline' ? ' tb-key-sm' : ''}">${esc(g.label)}</kbd>`; }
  if (g.unbound) return codeHTML(null, o) + (o.noUnboundNote ? '' : '<span class="tb-key-unbound">(unbound)</span>');
  return codeHTML(g.code, o);
}
// Shift held with a mouse button is one picture: a "{crouch}+{attack}" written without spaces, when the two are bound to those. Else null
const SHIFTED = /\{(?:(\w+):)?(\w+)\}\+\{(?:(\w+):)?(\w+)\}/g;
export function shiftInfo(a, b, o = {}, o2 = o) {
  const k = glyphInfo(a, o), m = glyphInfo(b, o2); if (!/^Shift(Left|Right)$/.test(k.code || '') || !/^Mouse[012]$/.test(m.code || '')) return null;
  return { ...m, shift: true, label: 'Shift+' + m.label, wide: true };
}
// '{action} Talk' / 'Hold {crouch} to slide down' / '{vehicle:action} Get out' / '{crouch}+{jump}' (o.html false -> plain '[E] Talk')
// Adjacent orbit directions represent distinct keys, but a single mouse or stick.
// Resolve at display time so rebinding never changes the stored sign or dialogue.
export function compactLookTokens(template, o = {}) {
  let text = String(template ?? '');
  // "{menuUp}{menuDown}" is one d-pad on a controller, not two
  if (text.includes('}{') && (o.family || getFamily()) === 'pad') text = text.replace(/(?:\{(?:\w+:)?\w+\}){2,}/g, (group) => { let last = null; return group.replace(/\{(?:(\w+):)?(\w+)\}/g, (m, ctx, a) => { const g = glyphInfo(a, { ...o, context: ctx || o.context || 'foot' }), l = g.kind === 'pad' ? g.label : null, same = l && l === last; last = l; return same ? '' : m; }); });
  if (!text.includes('{look')) return text;
  return text.replace(/\{look(?:Left|Right|Up|Down)\}(?:[ \t]+\{look(?:Left|Right|Up|Down)\})+/g, group => {
    const first = group.split(/\s/)[0];
    const g = glyphInfo(first.slice(1,-1), o);
    return g.code === 'MouseMove' || g.kind === 'pad' ? first : group;
  });
}
export function glyphText(template, o = {}) {
  const text = o.html === false ? compactLookTokens(template, o) : compactLookTokens(template, o).replace(SHIFTED, (m, c1, a, c2, b) => { const at = (c) => ({ ...o, context: c || o.context || 'foot' }), k = shiftInfo(a, b, at(c1), at(c2)); return k ? codeHTML(k.code, { size: 'inline', ...o, shift: true }) : m; });
  return text.replace(/\{(?:(\w+):)?(\w+)\}/g, (m, ctx, a) => {
    const oo = { ...o, context: ctx || o.context || 'foot' };
    const b = o.bindings || B();
    const known = oo.context === 'menu' ? b.codesFor(a, 'menu').length : b.describe(a, oo.context).label !== a;
    if (!known) return m;
    return o.html === false ? '[' + glyph(a, oo) + ']' : glyphHTML(a, { size: 'inline', noUnboundNote: true, ...oo });
  });
}
// the same tokens as pieces for the drawn interface (ui/handheld/paper.js layoutText): [{ t }, { t, fx: 'key', key: glyphInfo }]
export function glyphSegs(template, o = {}) {
  const text = compactLookTokens(template, o), out = []; let at = 0; const word = (t) => { if (t) out.push({ t, fx: '' }); };
  text.replace(/\{(?:(\w+):)?(\w+)\}/g, (m, ctx, a, i) => {
    const context = ctx || o.context || 'foot', b = o.bindings || B(); if (context === 'kart' ? !kartKey(a) : context === 'menu' ? !b.codesFor(a, 'menu').length : b.describe(a, context).label === a) return m;
    word(text.slice(at, i)); out.push({ t: a, fx: 'key', key: glyphInfo(a, { ...o, context }) }); at = i + m.length; return m;
  });
  word(text.slice(at));
  for (let i = 0; i + 2 < out.length; i++) if (out[i].key && out[i + 1].t === '+' && out[i + 2].key && /^Shift(Left|Right)$/.test(out[i].key.code || '') && /^Mouse[012]$/.test(out[i + 2].key.code || '')) out.splice(i, 3, { t: out[i].t + '+' + out[i + 2].t, fx: 'key', key: { ...out[i + 2].key, shift: true, label: 'Shift+' + out[i + 2].key.label, wide: true } });
  return out;
}
export function hintBar(items, o = {}) {
  ensureGlyphStyles();
  return `<div class="tb-hintbar">${items.filter(Boolean).map(([a, verb, ctx]) => `<span>${glyphHTML(a, { size: 'inline', context: ctx || (o.context ?? 'menu'), noUnboundNote: true })}${esc(verb)}</span>`).join('')}</div>`;
}

// ------------------------------------------------------------------ styles (white on ink caps; inline variant)
let styled = false;
export function ensureGlyphStyles() {
  if (styled || typeof document === 'undefined' || !document.head || document.__qaStub) return;
  styled = true;
  const st = document.createElement('style'); st.dataset.tb = 'glyphs';
  st.textContent = `
kbd.tb-key { display: inline-flex; align-items: center; justify-content: center; gap: 3px; min-width: 26px; height: 26px; padding: 0 6px; box-sizing: border-box;
  border-radius: 7px; border: 0; background: #2a3252; color: #fff; box-shadow: 0 2px 0 #12182e, inset 0 1px 0 rgba(255,255,255,0.16);
  font: 800 13px/1 var(--font, system-ui); letter-spacing: 0; vertical-align: middle; white-space: nowrap; position: relative; margin: 0 1px 2px; }
kbd.tb-key.tb-key-sm { min-width: 20px; height: 20px; padding: 0 5px; border-radius: 6px; font-size: 11px; box-shadow: 0 2px 0 #12182e; margin-bottom: 2px; }
kbd.tb-key.tb-key-wide { padding: 0 8px; }
kbd.tb-key.tb-key-space { min-width: 58px; }
kbd.tb-key .tb-key-ico { display: block; flex: none; }
kbd.tb-key.tb-key-sm .tb-key-ico { width: 11px; height: 11px; }
kbd.tb-key.tb-key-mouse .tb-key-ico { width: auto; height: 19px; }
kbd.tb-key.tb-key-sm.tb-key-mouse .tb-key-ico { width: auto; height: 16px; }
kbd.tb-key .tb-key-say { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
kbd.tb-key span { display: block; }
kbd.tb-key.tb-key-empty { background: transparent; color: #8f97b8; box-shadow: none; border: 1.5px dashed #b9c1dc; }
kbd.tb-key.tb-key-pad { border-radius: 13px; background: #3c4570; }
kbd.tb-key.tb-key-hold::after { content: ''; position: absolute; inset: -4px; border-radius: 10px; border: 2px solid rgba(255,198,26,0.9); clip-path: inset(0 0 0 0); animation: tbKeyHold 1.2s linear infinite; }
kbd.tb-key.tb-key-mash { animation: tbKeyMash 0.32s ease-in-out infinite alternate; }
kbd.tb-key .tb-key-x2 { position: absolute; right: -8px; top: -7px; font: 900 9px/1 var(--font, system-ui); font-style: normal; background: #ffc61a; color: #2a3252; border-radius: 6px; padding: 2px 3px; }
kbd.tb-key.tb-key-sm .tb-key-x2 { position: static; padding: 1px 2px; border-radius: 4px; } /* small keys: beside the letter, not over it */
.tb-key-unbound { margin-left: 4px; font: 700 11px var(--font, system-ui); color: #8f97b8; }
.tb-hintbar { display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: center; font: 800 12px var(--font, system-ui); color: inherit; }
.tb-hintbar > span { display: inline-flex; align-items: center; gap: 5px; }
@keyframes tbKeyHold { 0% { clip-path: inset(0 100% 0 0); } 100% { clip-path: inset(0 0 0 0); } }
@keyframes tbKeyMash { from { transform: translateY(0); } to { transform: translateY(-3px); } }
`;
  document.head.append(st);
}
// How to run, for the key lists: a movement key marked x2 (a double tap), or the run key / pad button where there is one
export function runHTML(opts = {}) {
  return glyphInfo('run', opts).unbound && B().opts.doubleTapRun ? glyphHTML('up', { ...opts, form: 'double' }) : glyphHTML('run', opts);
}
