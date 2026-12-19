// fx_share. Small UI kit for the share dialogs and the Library, built for a sandboxed iframe:
//   * dialogs register with the modal stack (src/input/uiStack.js) so Esc closes the TOP one and nothing behind it, and they swallow
//     key presses so editor / Game Board shortcuts never fire under them
//   * copyText(): async clipboard -> execCommand('copy') -> false (callers then show the text selected in a box: "press Ctrl+C")
//   * saveFile(): <a download> on a Blob; inside an iframe the host may block downloads silently, so callers always offer
//     "Copy file text" next to it (canDownloadHint() says when to show that prominently)
//   * pickFile(): <input type=file>; readFileBytes(file) with a size cap
//   * shareToast(text, kind, {action, onAction, ms}): toasts above every overlay, with an optional button (Undo)
//   * codeBox(code, opts): the long-code display: head + tail preview, letters count, Copy, Copy link, Split into parts, Show all
import { h, esc } from '../dom.js';
import { icon } from '../icons.js';
import { openModal } from '../../input/uiStack.js';
import { splitParts } from '../../core/share/index.js';
import { ensureShareCss } from './css.js';

export const MAX_FILE_BYTES = 120 * 1024 * 1024;
let seq = 0;
export const inFrame = () => { try { return window.self !== window.top; } catch (e) { return true; } };
export const opaqueOrigin = () => { try { return String(window.origin || location.origin) === 'null'; } catch (e) { return true; } };
export const canDownloadHint = () => inFrame() || opaqueOrigin();
const prefersReducedMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

// ---------------------------------------------------------------- dialog
// openDialog({ title, icon, color, body, foot, wide, onClose, cls }) -> { el, body, foot, close(), setBody(...nodes), setFoot(...nodes) }
export function openDialog(o = {}) {
  ensureShareCss();
  const id = 'tbs-dialog-' + ++seq;
  const body = h('div', { class: 'tbs-dbody' }); const foot = h('div', { class: 'tbs-dfoot' });
  const x = h('button', { class: 'tbs-x', 'aria-label': 'Close', title: 'Close (Esc)', html: icon('close', 18), onclick: () => close() });
  const card = h('div', { class: 'tbs-dialog' + (o.wide ? ' wide' : '') + (o.cls ? ' ' + o.cls : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title || 'Dialog' },
    h('div', { class: 'tbs-dhead' }, h('div', { class: 'tbs-dico', style: { background: o.color || '#9b6bff' }, html: icon(o.icon || 'share', 20) }), h('h2', {}, o.title || ''), x), body, foot);
  const back = h('div', { class: 'tbs-back' + (prefersReducedMotion() ? '' : ' anim'), onpointerdown: (e) => { if (e.target === back && o.dismissable !== false) close(); } }, card);
  // keys typed in a dialog belong to the dialog (Tab stays inside it)
  back.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      const f = [...card.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled && el.offsetParent !== null);
      if (f.length) { const i = f.indexOf(document.activeElement); if (i < 0 || (!e.shiftKey && i === f.length - 1) || (e.shiftKey && i === 0)) { e.preventDefault(); f[i < 0 ? 0 : e.shiftKey ? f.length - 1 : 0].focus(); } }
    }
    if (e.key !== 'Escape') e.stopPropagation();
  });
  for (const ev of ['keyup', 'keypress', 'wheel']) back.addEventListener(ev, (e) => e.stopPropagation());
  (document.querySelector('#ui') || document.body).append(back);
  let open = true;
  const modal = (() => { try { return openModal(id, { back: () => close(), close: () => close(true), el: back, kind: 'share' }); } catch (e) { return null; } })();
  const fallbackEsc = (e) => { if (e.key === 'Escape' && open && !modal) { e.preventDefault(); close(); } };
  if (!modal) addEventListener('keydown', fallbackEsc, true);
  function close(fromStack) {
    if (!open) return; open = false;
    if (!fromStack) { try { modal?.close(); } catch (e) {} }
    removeEventListener('keydown', fallbackEsc, true);
    back.classList.add('out'); setTimeout(() => back.remove(), prefersReducedMotion() ? 0 : 140);
    try { o.onClose?.(); } catch (e) { console.warn('[share] onClose', e); }
  }
  const d = { el: card, back, body, foot, close, get open() { return open; },
    setBody: (...n) => { body.replaceChildren(...n.flat().filter(Boolean)); }, setFoot: (...n) => { foot.replaceChildren(...n.flat().filter(Boolean)); foot.classList.toggle('empty', !foot.children.length); } };
  d.setBody(o.body || []); d.setFoot(o.foot || []);
  setTimeout(() => { if (!open) return; (card.querySelector('[autofocus]') || x).focus({ preventScroll: true }); }, 40);
  return d;
}

// ---------------------------------------------------------------- toasts (above every overlay; optional action button)
let toastRoot = null;
export function shareToast(text, kind = '', o = {}) {
  ensureShareCss();
  if (!toastRoot || !toastRoot.isConnected) { toastRoot = h('div', { class: 'tbs-toasts', 'aria-live': 'polite' }); document.body.append(toastRoot); }
  const ic = kind === 'good' ? 'check' : kind === 'bad' ? 'warn' : 'sparkle';
  const el = h('div', { class: 'tbs-toast ' + kind }, h('span', { class: 'tbs-tico', html: icon(ic, 17) }), h('span', { class: 'tbs-ttext' }, text));
  let t = 0;
  const gone = () => { clearTimeout(t); el.classList.add('out'); setTimeout(() => el.remove(), 250); };
  if (o.action) el.append(h('button', { class: 'tbs-tact', onclick: () => { gone(); try { o.onAction?.(); } catch (e) { console.warn(e); } } }, o.action));
  el.append(h('button', { class: 'tbs-tx', 'aria-label': 'Dismiss', html: icon('close', 13), onclick: gone }));
  toastRoot.append(el); while (toastRoot.children.length > 4) toastRoot.firstChild.remove();
  t = setTimeout(gone, o.ms || (o.action ? 8000 : kind === 'bad' ? 5200 : 2600));
  el.addEventListener('pointerenter', () => clearTimeout(t)); el.addEventListener('pointerleave', () => { clearTimeout(t); t = setTimeout(gone, 2200); });
  return { close: gone, el };
}

// ---------------------------------------------------------------- clipboard / files
export async function copyText(text) {
  try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; } } catch (e) {}
  try {
    const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
    Object.assign(ta.style, { position: 'fixed', left: '-9999px', top: '0', opacity: '0' });
    document.body.append(ta); ta.select(); ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy'); ta.remove(); return !!ok;
  } catch (e) { return false; }
}
export async function readClipboard() { try { if (navigator.clipboard?.readText) return await navigator.clipboard.readText(); } catch (e) {} return null; }
// -> true when the browser was asked to download (it may still be blocked by the host page: offer Copy file text too)
export function saveFile(name, text, mime = 'application/json') {
  try {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: name, rel: 'noopener', style: { display: 'none' } });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 60000);
    return true;
  } catch (e) { return false; }
}
export function pickFile(onFile, accept = '.toybox,.json,.txt,.gz,application/json,text/plain') {
  const inp = h('input', { type: 'file', accept, style: { display: 'none' } });
  inp.addEventListener('change', () => { const f = inp.files?.[0]; inp.remove(); if (f) onFile(f); });
  document.body.append(inp);
  try { inp.click(); } catch (e) { inp.remove(); return false; }
  setTimeout(() => { if (inp.isConnected && !inp.files?.length) inp.remove(); }, 120000);
  return true;
}
export async function readFileBytes(file) {
  if (file.size > MAX_FILE_BYTES) { const e = new Error(`That file is ${Math.round(file.size / 1048576)} MB: too big to be a Toybox file`); e.code = 'tooBig'; throw e; }
  if (file.arrayBuffer) return new Uint8Array(await file.arrayBuffer());
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(new Uint8Array(r.result)); r.onerror = () => rej(r.error || new Error('Could not read the file')); r.readAsArrayBuffer(file); });
}

// ---------------------------------------------------------------- the code box (long codes stay usable)
// opts: { link?: (code) => url, kind: 'level'|'game', partSize = 6000 }
const PREVIEW = 1400;
export function codeBox(code, o = {}) {
  ensureShareCss();
  const n = code.length; const long = n > PREVIEW * 2;
  const full = h('textarea', { class: 'tbs-codefull', readonly: true, spellcheck: 'false', 'aria-label': 'The whole code' }); full.value = code;
  const preview = h('div', { class: 'tbs-codeprev', tabindex: '0', title: 'Click to select the whole code' },
    long ? [h('span', {}, code.slice(0, PREVIEW)), h('span', { class: 'tbs-codegap' }, ` … ${(n - PREVIEW - 220).toLocaleString()} more letters … `), h('span', {}, code.slice(-220))] : code);
  const showFull = (sel = true) => { preview.classList.add('tbs-hidden'); full.classList.remove('tbs-hidden'); if (sel) { full.focus(); full.select(); } more.classList.add('tbs-hidden'); };
  preview.addEventListener('click', () => showFull(true));
  full.classList.add('tbs-hidden');
  const more = long ? h('button', { class: 'tbs-link', onclick: () => showFull(true) }, 'Show the whole code') : h('span');
  const status = h('div', { class: 'tbs-codestat' });
  const chatOk = n <= 4000; const longish = n > 60000;
  status.append(h('span', { class: 'tbs-chip' }, `${n.toLocaleString()} letters`),
    h('span', { class: 'tbs-chip ' + (chatOk ? 'good' : longish ? 'warn' : '') }, chatOk ? 'Fits in a chat message' : longish ? 'Long: send it in parts or as a file' : 'Fine for e-mail and most chats'));
  const flash = (btn, ok, label) => {
    const lab = btn.querySelector('.lab'); lab.textContent = ok ? 'Copied!' : 'Press Ctrl+C'; btn.classList.toggle('copied', ok);
    setTimeout(() => { if (btn.isConnected) { lab.textContent = label; btn.classList.remove('copied'); } }, 1700);
  };
  const copyBtn = h('button', { class: 'tbs-btn primary', 'data-act': 'copy-code' }, h('span', { html: icon('copy', 16) }), h('span', { class: 'lab' }, 'Copy code'));
  copyBtn.addEventListener('click', async () => {
    const ok = await copyText(code); flash(copyBtn, ok, 'Copy code');
    if (!ok) { showFull(true); shareToast('Your browser blocked copying here: the code is selected, press Ctrl+C (⌘C on a Mac)', 'info', { ms: 4200 }); }
    else shareToast(o.kind === 'game' ? 'Game code copied: paste it to a friend' : 'Level code copied: paste it to a friend', 'good');
  });
  const linkBtn = o.link ? h('button', { class: 'tbs-btn', 'data-act': 'copy-link', title: 'A link that opens this in Toybox (some sites drop the part after #: the code always works)' }, h('span', { html: icon('link', 16) }), h('span', { class: 'lab' }, 'Copy link')) : null;
  linkBtn?.addEventListener('click', async () => {
    const url = o.link(code); const ok = await copyText(url); flash(linkBtn, ok, 'Copy link');
    if (!ok) { full.value = url; showFull(true); } else shareToast('Link copied', 'good');
  });
  const parts = splitParts(code, o.partSize || 6000);
  const partsWrap = h('div', { class: 'tbs-parts tbs-hidden' });
  const partsBtn = parts.length > 1 ? h('button', { class: 'tbs-btn', 'data-act': 'parts', title: 'For chat apps that cut long messages: send each part as its own message. Toybox puts them back together in any order.' }, h('span', { html: icon('menu', 16) }), h('span', { class: 'lab' }, `Copy in ${parts.length} parts`)) : null;
  partsBtn?.addEventListener('click', () => {
    if (!partsWrap.classList.contains('tbs-hidden')) { partsWrap.classList.add('tbs-hidden'); return; }
    partsWrap.replaceChildren(h('p', { class: 'tbs-hint' }, 'Send each part as its own message. Your friend pastes all of them into Import, in any order.'),
      ...parts.map((p, i) => { const b = h('button', { class: 'tbs-btn small' }, h('span', { html: icon('copy', 14) }), h('span', { class: 'lab' }, 'Copy'));
        b.addEventListener('click', async () => { const ok = await copyText(p); flash(b, ok, 'Copy'); if (ok) row.classList.add('done'); else { full.value = p; showFull(true); } });
        const row = h('div', { class: 'tbs-part' }, h('b', {}, `Part ${i + 1} of ${parts.length}`), h('small', {}, `${p.length.toLocaleString()} letters`), b); return row; }));
    partsWrap.classList.remove('tbs-hidden');
  });
  const el = h('div', { class: 'tbs-codebox' }, preview, full, h('div', { class: 'tbs-coderow' }, status, more), h('div', { class: 'tbs-btnrow' }, partsBtn, linkBtn, copyBtn), partsWrap);
  return { el, copy: () => copyBtn.click() };
}
export function chip(text, cls = '', tip = '') { return h('span', { class: 'tbs-chip ' + cls, title: tip || null }, text); }
export const plural = (n, one, many = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export function ago(t) { if (!t) return ''; const s = Math.max(0, (Date.now() - t) / 1000); return s < 90 ? 'just now' : s < 5400 ? `${Math.round(s / 60)} min ago` : s < 129600 ? `${Math.round(s / 3600)} h ago` : s < 86400 * 60 ? `${Math.round(s / 86400)} days ago` : new Date(t).toLocaleDateString(); }
export { h, esc, icon };
