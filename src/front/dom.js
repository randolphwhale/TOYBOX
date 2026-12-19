// W5a-FRONT: tiny DOM helpers for the front end (src/front/**). The editor's h() lives in the meadow chunk; the front end must paint
// before that chunk is in, so it carries its own (same call shape: h(tag, attrs, ...children)).
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const hex = (n, d = '#888888') => (typeof n === 'number' && Number.isFinite(n) ? '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6) : typeof n === 'string' && n ? n : d);
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sv == null) continue; if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  const add = (c) => { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(add); else el.append(c instanceof Node ? c : document.createTextNode(String(c))); };
  kids.forEach(add);
  return el;
}
// icons come from the editor's icon set (src/editor/icons.js, meadow chunk: loaded at boot right after the front end). Until it is in,
// an icon slot is an empty box of the right size; fillIcons(root) paints every [data-ic] once the set has landed.
let ICON = null, iconP = null;
export function loadIcons() { return (iconP ||= import('../editor/icons.js').then((m) => (ICON = m.icon), () => { iconP = null; return null; })); }
export function ic(name, size = 22) { return h('span', { class: 'tbf-ic', 'data-ic': name, 'data-sz': size, style: { width: size + 'px', height: size + 'px' }, html: ICON ? ICON(name, size) : '' }); }
export function fillIcons(root) {
  const paint = () => { if (!ICON || !root) return; for (const el of root.querySelectorAll('[data-ic]')) if (!el.firstChild) { try { el.innerHTML = ICON(el.dataset.ic, +el.dataset.sz || 22); } catch (e) {} } };
  if (ICON) paint(); else loadIcons().then(paint);
}
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const ago = (t) => { if (!t) return ''; const s = (Date.now() - t) / 1000; if (s < 90) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; const d = Math.round(s / 86400); return d === 1 ? 'yesterday' : d + ' days ago'; };
