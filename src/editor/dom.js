import { icon } from './icons.js';
import { glyphText } from '../input/glyphs.js';
// P2: tooltip sub-lines (part descriptions) may carry key tokens such as '{action}': show the player's own keys
const subHTML = (s) => { try { return glyphText(esc(s)); } catch (e) { return esc(s); } };
// Stream F. Tiny DOM helpers shared by editor + HUD.
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sv === undefined || sv === null) continue; if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) { if (c === null || c === undefined || c === false) continue; el.append(c instanceof Node ? c : document.createTextNode(String(c))); }
  return el;
}
// a select whose choice is always read in full: a browser cuts a long one off, and how long it is depends on the player's font. The words
// are drawn by the box, which grows by a line when they need it; the real select lies over it unseen and still does everything
export function roomySelect(select) {
  const words = h('span', { 'aria-hidden': 'true' }), show = () => { words.textContent = select.selectedOptions[0]?.textContent || ''; };
  show(); select.addEventListener('change', show);
  return h('div', { class: 'tb-roomy' + (select.disabled ? ' off' : '') }, words, select);
}
export const svg = (name, size) => { const t = document.createElement('template'); t.innerHTML = icon(name, size); return t.content.firstChild; };
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const kbdHtml = (keys) => (keys ? keys.split(' ').map((k) => `<kbd>${esc(k)}</kbd>`).join('') : '');
// sliders / colour pickers / checkboxes keep focus after a drag: only the keys they use themselves count as "typing",
// so Delete, R, Ctrl+Z ... still work right after adjusting a slider in the props panel
const NON_TEXT = new Set(['range', 'checkbox', 'radio', 'color', 'button', 'submit', 'reset', 'file']);
const NON_TEXT_KEYS = /^(Arrow|Page|Home|End|Space|Enter|Tab)/;
// a part def's props entry should be {type, default, label, ...}; a few defs give the bare default value instead
export const propSpec = (s) => (s && typeof s === 'object' && !Array.isArray(s) ? s
  : { type: typeof s === 'boolean' ? 'bool' : typeof s === 'number' ? 'number' : Array.isArray(s) && s.length === 3 ? 'vec3' : 'text', default: s });
export const isTyping = (e) => {
  const t = e?.target && e.target !== window && e.target !== document ? e.target : document.activeElement; if (!t) return false;
  const tag = t.tagName;
  if (tag === 'INPUT' && NON_TEXT.has(String(t.type).toLowerCase())) return e?.code ? NON_TEXT_KEYS.test(e.code) : false;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!t.isContentEditable;
};

// Global tooltip: any element with data-tip="Text" data-key="Ctrl Z" data-sub="extra line"
export class Tooltip {
  constructor(root) {
    this.el = h('div', { class: 'tb-tip' }); root.append(this.el); this.cur = null; this.timer = null;
    this.over = (e) => {
      const t = e.target.closest?.('[data-tip]');
      if (t === this.cur) return; this.cur = t; clearTimeout(this.timer); this.el.classList.remove('show');
      if (!t) return;
      this.timer = setTimeout(() => this.show(t), 380);
    };
    this.down = () => { clearTimeout(this.timer); this.el.classList.remove('show'); };
    document.addEventListener('mouseover', this.over); document.addEventListener('pointerdown', this.down, true);
  }
  show(t) {
    if (!t.isConnected || t.offsetParent === null) return;
    const sub = t.dataset.sub ? `<small>${subHTML(t.dataset.sub)}</small>` : '';
    this.el.innerHTML = `<div>${esc(t.dataset.tip)}${sub}</div>${t.dataset.key ? `<span>${kbdHtml(t.dataset.key)}</span>` : ''}`;
    const r = t.getBoundingClientRect(); const tw = this.el.offsetWidth, th = this.el.offsetHeight;
    let x = r.left + r.width / 2 - tw / 2, y = r.bottom + 8;
    if (y + th > innerHeight - 8) y = r.top - th - 8;
    if (t.dataset.tipSide === 'right') { x = r.right + 10; y = r.top + r.height / 2 - th / 2; }
    x = Math.max(8, Math.min(innerWidth - tw - 8, x));
    // Avoid both the hovered control and any visible notifications.
    const blocks = [r,...Array.from(document.querySelectorAll('.tb-toasts .tb-toast,.tbpw-bubble,.tbm-prev'),n=>n.getBoundingClientRect()).filter(b=>b.width&&b.height)];
    const candidates = [[x,y],[x,r.top-th-10],[x,r.bottom+10],[r.left-tw-10,r.top],[r.right+10,r.top]];
    for(const b of blocks.slice(1))candidates.push([x,b.bottom+10],[x,b.top-th-10],[b.left-tw-10,y],[b.right+10,y]);
    let score=Infinity;
    for(let [a,b] of candidates){
      a=Math.max(8,Math.min(innerWidth-tw-8,a));
      b=Math.max(8,Math.min(innerHeight-th-8,b));
      const cost=blocks.reduce((n,v)=>n+Math.max(0,Math.min(a+tw+5,v.right)-Math.max(a-5,v.left))*Math.max(0,Math.min(b+th+5,v.bottom)-Math.max(b-5,v.top)),0);
      if(cost<score){score=cost;x=a;y=b}
      if(!cost)break;
    }
    this.el.style.left = x + 'px'; this.el.style.top = y + 'px'; this.el.classList.add('show');
  }
  hide() { clearTimeout(this.timer); this.cur = null; this.el.classList.remove('show'); }
  dispose() { document.removeEventListener('mouseover', this.over); document.removeEventListener('pointerdown', this.down, true); this.el.remove(); }
}

export class Toasts {
  constructor(parent, cls = 'tb-toasts', item = 'tb-toast') { this.el = h('div', { class: cls }); parent.append(this.el); this.item = item; }
  show(text, kind = '', ms = 2200) {
    const ic = kind === 'good' ? icon('check', 18) : kind === 'bad' ? icon('warn', 18) : kind === 'info' ? icon('sparkle', 18) : '';
    const t = h('div', { class: this.item + ' ' + kind, html: ic + `<span>${esc(text)}</span>` });
    this.el.append(t);
    if(this.item==='tb-toast')document.querySelector('.tb-tip.show')?.classList.remove('show');
    while (this.el.children.length > 4) this.el.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
  }
}

// Custom DOM modal (never alert/confirm/prompt).
export class Modal {
  constructor(root) { this.root = root; this.cur = null; }
  get open() { return !!this.cur; }
  show({ title, iconName = 'sparkle', color = 'var(--blue)', body, foot, size = '', onClose }) {
    this.close();
    const x = h('button', { class: 'tb-x', 'data-tip': 'Close', 'data-key': 'Esc', html: icon('close', 20), onclick: () => this.close() });
    const card = h('div', { class: 'tb-modal ' + size },
      h('div', { class: 'tb-modal-head' }, h('div', { class: 'tb-mico', style: { background: color }, html: icon(iconName, 22) }), h('h2', {}, title), x),
      h('div', { class: 'tb-modal-body' }, body), foot ? h('div', { class: 'tb-modal-foot' }, foot) : null);
    const back = h('div', { class: 'tb-modal-back', onpointerdown: (e) => { if (e.target === back) this.close(); } }, card);
    // keep Tab inside the dialog (it used to walk into the editor's top bar behind the veil)
    const trap = (e) => {
      if (e.key !== 'Tab' || this.cur?.back !== back) return;
      const f = [...card.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled && el.offsetParent !== null);
      if (!f.length) { e.preventDefault(); return; }
      const i = f.indexOf(document.activeElement);
      if (i < 0 || (!e.shiftKey && i === f.length - 1) || (e.shiftKey && i === 0)) { e.preventDefault(); f[i < 0 ? 0 : e.shiftKey ? f.length - 1 : 0].focus(); }
    };
    document.addEventListener('keydown', trap, true);
    this.root.querySelector('.tb-school-offer')?.remove();
    this.root.append(back); this.cur = { back, onClose, trap };
    setTimeout(() => card.querySelector('[autofocus]')?.focus(), 30);
    return card;
  }
  close() { const c = this.cur; if (!c) return; this.cur = null; document.removeEventListener('keydown', c.trap, true); c.back.remove(); c.onClose?.(); }
}

// ---------------------------------------------------------------- V2-02 shell helpers
// Key text -> HTML. Alternatives are separated by ' / ' (or '|'); inside one, key names become <kbd> and words stay text:
// keysHtml('Ctrl Z / Ctrl Shift Z') , keysHtml('Shift click'), keysHtml('Right-drag').
const KEYWORDS = new Set(['ctrl', 'shift', 'alt', 'cmd', 'esc', 'del', 'enter', 'tab', 'space', 'pgup', 'pgdn', 'end', 'home', 'backspace', 'wheel', 'lmb', 'rmb', 'mmb']);
const isKeyTok = (t) => t.length === 1 || /^f\d{1,2}$/i.test(t) || KEYWORDS.has(t.toLowerCase()) || /^[←→↑↓]$/.test(t);
export function keysHtml(keys) {
  if (!keys) return '';
  return String(keys).split(/\s+\/\s+|\|/).map((alt) => {
    const toks = alt.trim().split(/\s+/).filter((t) => t && t !== '+');
    return '<span class="tb-keys-alt">' + toks.map((t) => (isKeyTok(t) ? `<kbd>${esc(t)}</kbd>` : `<span class="tb-gest">${esc(t)}</span>`)).join('') + '</span>';
  }).join('<span class="tb-keys-or">or</span>');
}
// highlight matched character indexes (from matchScore hits) with <mark>
export function markHtml(text, hits) {
  const s = String(text ?? ''); if (!hits?.length) return esc(s);
  const set = new Set(hits); let out = '', open = false;
  for (let i = 0; i < s.length; i++) { const on = set.has(i); if (on !== open) { out += on ? '<mark>' : '</mark>'; open = on; } out += esc(s[i]); }
  return out + (open ? '</mark>' : '');
}

// Keyboard-friendly dropdown menu. popMenu(root, anchorEl | {left, top, bottom, right}, sections, opts) -> {el, close}
//   sections: [{ title?, items: [{ label, icon?, keys?, sub?, disabled?, checked?, run(), id? }] }]
//   opts: { columns: 1|2|3, width, align: 'left'|'right', onClose, cls }
// Arrow keys move (Left / Right jump columns), Enter / Space run, Esc closes, a click outside closes. One menu at a time.
let curMenu = null;
export function closeMenus() { if (curMenu) { curMenu.close(); return true; } return false; }
export function menuOpen() { return !!curMenu; }
export function popMenu(root, anchor, sections, opts = {}) {
  closeMenus();
  const items = [];
  const cols = Math.max(1, opts.columns || 1);
  const secEls = sections.filter((s) => s && s.items?.length).map((s) => h('div', { class: 'tb-menu-sec' },
    s.title ? h('div', { class: 'tb-menu-title' }, s.title) : null,
    s.items.map((it) => {
      const b = h('button', { class: 'tb-menu-item' + (it.checked ? ' checked' : '') + (it.danger ? ' danger' : ''), role: 'menuitem', disabled: !!it.disabled, 'data-id': it.id || null,
        onclick: () => { if (it.disabled) return; close(); try { it.run?.(); } catch (e) { console.warn('[menu]', e); } } },
        h('span', { class: 'tb-menu-ico', html: it.checked ? icon('check', 17) : icon(it.icon || 'chevRight', 17) }),
        h('span', { class: 'tb-menu-lbl' }, h('b', {}, it.label), it.sub ? h('small', {}, it.sub) : null),
        it.keys ? h('span', { class: 'tb-menu-keys', html: keysHtml(it.keys) }) : null);
      items.push(b); return b;
    })));
  const el = h('div', { class: 'tb-menu ' + (opts.cls || ''), role: 'menu', style: { '--cols': cols, width: opts.width ? opts.width + 'px' : null }, onpointerdown: (e) => e.stopPropagation() }, secEls);
  root.append(el);
  // position: under the anchor, kept on screen
  const r = anchor?.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor?.left ?? 20, right: anchor?.right ?? 20, top: anchor?.top ?? 20, bottom: anchor?.bottom ?? 20 };
  const w = el.offsetWidth, hh = el.offsetHeight;
  let x = opts.align === 'right' ? r.right - w : r.left; x = Math.max(8, Math.min(innerWidth - w - 8, x));
  let y = r.bottom + 8; if (y + hh > innerHeight - 8) y = Math.max(8, r.top - hh - 8);
  el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
  const prevFocus = document.activeElement;
  const enabled = () => items.filter((b) => !b.disabled);
  const focusAt = (b) => { if (b) b.focus({ preventScroll: false }); };
  const keys = (e) => {
    const list = enabled(); const i = list.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(true); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); focusAt(list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length] || list[0]); return; }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault(); e.stopImmediatePropagation(); if (cols < 2 || i < 0) return;
      const cur = list[i].getBoundingClientRect(); const dir = e.key === 'ArrowRight' ? 1 : -1;
      let best = null, bd = Infinity;
      for (const b of list) { const rb = b.getBoundingClientRect(); const dx = (rb.left - cur.left) * dir; if (dx < 20) continue; const d = dx + Math.abs(rb.top - cur.top) * 2; if (d < bd) { bd = d; best = b; } }
      focusAt(best); return;
    }
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); e.stopImmediatePropagation(); focusAt(e.key === 'Home' ? list[0] : list[list.length - 1]); return; }
    if (e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); focusAt(list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length]); return; }
    if (!e.ctrlKey && !e.metaKey && !/^(Enter| )$/.test(e.key)) e.stopImmediatePropagation(); // no editor shortcuts under an open menu
  };
  const away = (e) => { if (!el.contains(e.target) && !(anchor?.contains && anchor.contains(e.target))) close(); };
  const close = (refocus) => {
    if (curMenu?.el !== el) return; curMenu = null;
    removeEventListener('keydown', keys, true); document.removeEventListener('pointerdown', away, true); removeEventListener('resize', onRz);
    el.classList.add('out'); setTimeout(() => el.remove(), 120);
    if (refocus && prevFocus?.focus && prevFocus.isConnected) try { prevFocus.focus({ preventScroll: true }); } catch (e) {}
    opts.onClose?.();
  };
  const onRz = () => close();
  addEventListener('keydown', keys, true); setTimeout(() => document.addEventListener('pointerdown', away, true), 0); addEventListener('resize', onRz);
  curMenu = { el, close };
  if (opts.focus !== false) requestAnimationFrame(() => focusAt(enabled()[0]));
  return curMenu;
}
