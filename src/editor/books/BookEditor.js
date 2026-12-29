// The book editor: a large window over the level editor for writing the books on a bookcase (or the one book on a lectern).
//
//   openBookEditor({ ed, ui, partId, single = false, bookId = null }) -> { el, close() } | null
//     single   the piece holds exactly one book: no shelf column
//     bookId   the book to open first (default: the first one)
//   spineEl(book, i, tag?) -> a drawn book spine, also used by the piece settings (section.js)
//
// Data: part.props.$books (src/systems/books.js). `books` below is what is on screen, `base` is what the level holds. They only
// differ while a typing burst is open. Lists and books are never changed in place, so undo steps can share the (long) texts.
//
// Undo: each step is one EditBooks command on the editor's own history. A typing burst ends after a pause, on blur, when another
// field is touched and when the window closes; every other action is a step of its own. A step that would change nothing is dropped.
// Ctrl+Z in here (also inside the text) walks that same history, but stops at the first step that is not about these books.
//
// While open it sits in ui.modal, so every "is a window open?" check in the editor holds, and opening another window closes it.
import { h, svg } from '../dom.js';
import { control } from '../PropsPanel.js';
import { PatchParts } from '../History.js';
import { openModal } from '../../input/uiStack.js';
import { SPINES, PAGE_STYLES, BOOK_COLORS, MAX_BOOKS, booksOf, newBook, hasContent, bookTitle } from '../../systems/books.js';

const COLOR_NAMES = ['Red', 'Orange', 'Gold', 'Green', 'Teal', 'Blue', 'Purple', 'Plum', 'Leather brown', 'Charcoal', 'Cream'];
const SPINE_PX = { thin: 22, medium: 32, thick: 47 };
const BURST_MS = 900, BURST_MAX = 15000; // a pause this long ends a typing step; nobody types longer than this into one step
const FIELDS = ['id', 'title', 'author', 'text', 'spine', 'color', 'page', 'signal'];
const sameBook = (a, b) => a === b || FIELDS.every((k) => a[k] === b[k]);
const sameBooks = (a, b) => a === b || (a.length === b.length && a.every((x, i) => sameBook(x, b[i])));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const plural = (n, w) => n.toLocaleString('en') + ' ' + w + (n === 1 ? '' : 's');
const still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

// One undo step. PatchParts so that undo selects the piece again; only $books is touched, whatever else happened to the piece.
export class EditBooks extends PatchParts {
  constructor(partId, before, after, label, selBefore, selAfter) {
    super([{ id: partId, patch: {} }], [{ id: partId, patch: {} }], label);
    this.partId = partId; this.was = before; this.now = after; this.selBefore = selBefore; this.selAfter = selAfter;
  }
  put(store, list) { store.patchParts([{ id: this.partId, patch: { props: { $books: list } } }]); }
  do(store) { this.put(store, this.now); }
  undo(store) { this.put(store, this.was); } // undefined removes the key again
}

function countWords(s) {
  let n = 0, inWord = false;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); const gap = c <= 32 || c === 160; if (!gap && !inWord) n++; inWord = !gap; }
  return n;
}

// ------------------------------------------------------------------------------------------------ spines
function luminance(hex) { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }
const spineTall = (id) => { let x = 7; for (const c of String(id)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return 132 + (x % 4) * 5; };
export function paintSpine(el, book, i = 0) {
  ensureCss();
  el.className = el.className.replace(/\bbke-(sp-\w+|pg-\w+|pale|blank|long)\b/g, '').replace(/\s+/g, ' ').trim();
  el.classList.add('bke-sp-' + book.spine, 'bke-pg-' + book.page);
  el.classList.toggle('bke-pale', luminance(book.color) > 0.6); el.classList.toggle('bke-blank', !hasContent(book));
  el.style.setProperty('--bk', book.color); el.style.setProperty('--tall', spineTall(book.id) + 'px');
  const t = el.querySelector('.bke-spine-t'); const name = book.title.trim() || (hasContent(book) ? bookTitle(book, i) : 'Blank');
  if (t.textContent !== name) t.textContent = name; el.classList.toggle('bke-long', name.length > 13);
}
export function spineEl(book, i = 0, tag = 'span', attrs = {}) {
  const el = h(tag, attrs, h('i', { class: 'bke-spine-b' }, h('span', { class: 'bke-spine-t' }))); el.classList.add('bke-spine');
  paintSpine(el, book, i); return el;
}

// ------------------------------------------------------------------------------------------------ the open-book preview
// The in-play reader draws it, so it is exactly what players will see. If its code cannot load, a plain sketch of the first lines
// stands in. The reader cuts a long book into pages in the background, so the page count can still grow after the first look.
const loadReader = () => Promise.all([import('../../ui/books/reader.js'), import('../../ui/books/stage.js').catch(() => null)]).then(([m, stage]) => (typeof m.bookPreview === 'function' ? { bookPreview: (el, book, o) => m.bookPreview(el, book, { stage: stage?.bookStage, ...o }) } : null), (e) => { console.warn('[books] preview', e); return null; });
const FOLLOW_MAX = 30000; // letters; in a longer book the preview does not jump to the end while you write there (too much to lay out)

class Preview {
  constructor(onPages) {
    this.host = h('div', { class: 'bke-book' }); this.onPages = onPages; this.cost = 0; this.id = null; this.t = 0; this.pollT = 0;
    this.reader = undefined; this.view = null; this.book = null; this.toEnd = false; this.dead = false;
    loadReader().then((m) => { if (this.dead) return; this.reader = m; this.draw(); });
  }
  get pages() { return this.view ? this.view.pages : 0; }
  get done() { return this.view ? this.view.done !== false : true; }
  get spread() { return this.view ? this.view.spread : 0; }
  get spreads() { return Math.max(1, Math.ceil(this.pages / 2)); }
  // soon: while typing. A book that takes longer to lay out waits for a longer pause, so typing never stutters.
  show(book, { soon = false, end = false } = {}) {
    clearTimeout(this.t); if (!book) { this.book = null; this.id = null; this.drop(); return; }
    const other = book.id !== this.id; if (!other && !soon && book === this.book && this.view) { this.onPages(); return; }
    this.book = book; this.id = book.id; this.toEnd = end && book.text.length < FOLLOW_MAX; if (other) this.view?.goTo(0);
    if (soon) this.t = setTimeout(() => this.draw(), clamp(this.cost * 5, 200, 2500)); else this.draw();
  }
  turn(d) { this.view?.goTo(clamp(this.spread + d, 0, this.spreads - 1)); this.onPages(); }
  drop() { clearTimeout(this.pollT); const v = this.view; this.view = null; try { v?.dispose(); } catch (e) { console.warn('[books] preview', e); } this.host.replaceChildren(); }
  draw() {
    if (this.dead || !this.book || this.reader === undefined || !this.host.isConnected || !this.host.clientWidth) return;
    clearTimeout(this.t); const t0 = performance.now();
    try {
      if (!this.reader) this.sketch(); else if (this.view) this.view.update(this.book); else this.view = this.reader.bookPreview(this.host, this.book, { spread: 0 });
      this.poll();
    } catch (e) { console.warn('[books] preview', e); this.drop(); this.reader = null; this.sketch(); this.onPages(); }
    this.cost = performance.now() - t0;
  }
  poll() {
    clearTimeout(this.pollT); if (this.dead) return;
    if (!this.done) this.pollT = setTimeout(() => this.poll(), 200); else if (this.toEnd && this.view) { this.toEnd = false; this.view.goTo(this.spreads - 1); }
    this.onPages();
  }
  sketch() {
    const b = this.book;
    this.host.replaceChildren(h('div', { class: 'bke-sketch bke-paper-' + b.page },
      h('div', {}, h('b', {}, b.title.trim() || 'Untitled book'), b.author.trim() ? h('span', {}, 'by ' + b.author.trim()) : null),
      h('div', {}, h('p', {}, b.text.trim().slice(0, 700) || 'The words you write show up here.'))));
  }
  dispose() { this.dead = true; clearTimeout(this.t); clearTimeout(this.pollT); this.drop(); }
}

// ------------------------------------------------------------------------------------------------ the window
export function openBookEditor({ ed, ui = ed?.ui, partId, single = false, bookId = null } = {}) {
  const store = ed?.store; const part = store?.get(partId);
  if (!part || !ui?.modal) return null;
  ensureCss(); ui.modal.close();
  const pieceName = ed.def?.(part.type)?.label || (single ? 'Lectern' : 'Bookcase');

  // ---- state
  const load = () => { const p = store.get(partId); const list = p ? booksOf(p) : []; return single ? list.slice(0, 1) : list; };
  let base = load(), fresh = true;                 // fresh: the level still holds the list as it was found (undo goes back to exactly that)
  const shown = () => (single && !base.length ? [newBook([])] : base); // a lectern always shows a book; it is stored with the first change
  let books = shown(), sel = books.some((b) => b.id === bookId) ? bookId : books[0]?.id ?? null, stepSel = sel;
  let pend = null, busy = false, closed = false, drag = null, showPreview = false;
  const at = () => books.findIndex((b) => b.id === sel); const cur = () => books[at()] || null;

  // ---- steps
  function commit(label) {
    clearTimeout(pend?.timer); pend = null;
    const blankLectern = single && !base.length;
    if (sameBooks(books, blankLectern ? shown() : base) || !store.get(partId)) { stepSel = sel; refreshSteps(); return false; }
    const before = fresh ? store.get(partId).props?.$books : base;
    busy = true; try { ed.history.push(new EditBooks(partId, before, books, label, stepSel, sel)); } finally { busy = false; }
    base = books; fresh = false; stepSel = sel; refreshSteps(); return true;
  }
  const flush = () => { if (pend) commit(pend.label); };
  // burst: edits with the same burst name on the same book fold into one step
  function edit(patch, label, burst = null) {
    const b = cur(); if (!b) return;
    const key = burst && burst + ':' + sel;
    if (pend && pend.key !== key) flush();
    const next = { ...cur(), ...patch }; if (sameBook(next, b)) return;
    books = books.map((x) => (x.id === sel ? next : x));
    if (!burst) commit(label);
    else {
      const now = performance.now(); if (!pend) { pend = { key, label, t0: now, timer: 0 }; refreshSteps(); }
      clearTimeout(pend.timer);
      if (now - pend.t0 > BURST_MAX) flush(); else pend.timer = setTimeout(flush, BURST_MS);
    }
  }
  const mine = (c) => c instanceof EditBooks && c.partId === partId;
  function step(back) {
    if (drag) return; flush();
    const H = ed.history, c = back ? H.top : H.redoStack[H.redoStack.length - 1];
    if (!mine(c)) { say(back ? 'Nothing more to undo here' : 'Nothing to redo'); return; }
    if (back) ed.undo(); else ed.redo();            // the level tells us through its 'changed' event
    if (closed) return;
    const want = back ? c.selBefore : c.selAfter; if (books.some((b) => b.id === want)) sel = want; stepSel = sel;
    say((back ? 'Undone: ' : 'Done again: ') + c.label.toLowerCase()); render();
  }
  // the level changed underneath (undo, or anything else that writes to this piece)
  function reload() {
    const list = load(); if (sameBooks(list, base)) return; stopDrag?.();
    clearTimeout(pend?.timer); pend = null; const i = Math.max(0, at());
    base = list; fresh = true; books = shown(); if (!books.some((b) => b.id === sel)) sel = books[Math.min(i, books.length - 1)]?.id ?? null;
    stepSel = sel; render();
  }

  // ---- actions
  function pick(id, focus = false) {
    if (id !== sel) { flush(); sel = id; stepSel = id; render(); textEl.scrollTop = 0; }
    if (focus) spines.get(sel)?.focus({ preventScroll: false });
  }
  function put(list, select, label) { flush(); books = list; const was = sel; stepSel = was; sel = select; commit(label); render(); }
  function add() {
    if (books.length >= MAX_BOOKS) { say(`This shelf is full: ${MAX_BOOKS} books is the most it holds`); return; }
    flush(); const b = newBook(books); const i = at(); put([...books.slice(0, i + 1 || books.length), b, ...books.slice(i + 1 || books.length)], b.id, 'Add a book');
    spines.get(sel)?.scrollIntoView({ block: 'nearest' }); titleEl.focus();
  }
  function duplicate(focus) {
    const b = cur(); if (!b) return; if (books.length >= MAX_BOOKS) { say(`This shelf is full: ${MAX_BOOKS} books is the most it holds`); return; }
    flush(); const c = { ...cur(), id: newBook(books).id }; const i = at();
    put([...books.slice(0, i + 1), c, ...books.slice(i + 1)], c.id, 'Duplicate a book'); say('Copied. You are now writing in the copy.', true);
    spines.get(sel)?.scrollIntoView({ block: 'nearest' }); if (focus) spines.get(sel)?.focus();
  }
  function remove(focus) {
    const b = cur(); if (!b) return; const i = at(); const list = books.filter((x) => x !== b);
    flush(); put(books.filter((x) => x.id !== b.id), (list[i] || list[i - 1])?.id ?? null, 'Delete a book');
    say(b.title.trim() ? `Deleted “${b.title.trim().slice(0, 40)}”` : 'Deleted the book', true);
    if (!books.length) firstBtn.focus(); else if (focus) spines.get(sel)?.focus();
  }
  function move(to, focus) {
    const i = at(); to = clamp(to, 0, books.length - 1); if (i < 0 || to === i) return false;
    flush(); const list = [...books]; const [b] = list.splice(i, 1); list.splice(to, 0, b);
    put(list, b.id, 'Move a book'); const el = spines.get(sel); el?.scrollIntoView({ block: 'nearest' }); if (focus) el?.focus({ preventScroll: true }); return true;
  }

  // ---- header
  const undoB = h('button', { class: 'bke-ib', 'aria-label': 'Undo', 'data-tip': 'Undo', 'data-key': 'Ctrl Z', onclick: () => step(true) }, svg('undo', 19));
  const redoB = h('button', { class: 'bke-ib', 'aria-label': 'Redo', 'data-tip': 'Redo', 'data-key': 'Ctrl Y', onclick: () => step(false) }, svg('redo', 19));
  function refreshSteps() {
    const H = ed.history; undoB.disabled = !(pend || mine(H.top)); redoB.disabled = !!pend || !mine(H.redoStack[H.redoStack.length - 1]);
  }
  const seg = [['Write', false, 'pencil'], ['Preview', true, 'story']].map(([t, v, ic]) => h('button', { 'aria-pressed': 'false', onclick: () => { showPreview = v; view(); } }, svg(ic, 15), t));
  function view() { card.classList.toggle('bke-showpv', showPreview); seg[0].setAttribute('aria-pressed', String(!showPreview)); seg[1].setAttribute('aria-pressed', String(showPreview)); preview.show(cur()); }
  const subEl = h('small');
  const head = h('header', { class: 'bke-head' }, h('div', { class: 'bke-mico' }, svg('story', 22)),
    h('div', { class: 'bke-ttl' }, h('h2', { id: 'bke-h' }, single ? 'Write the book' : 'Choose the books'), subEl),
    h('div', { class: 'bke-seg' }, seg), undoB, redoB,
    h('button', { class: 'bke-btn pri', 'data-tip': 'Back to the level', 'data-sub': 'Everything you write is already in the level.', 'data-key': 'Esc', onclick: () => ui.modal.close() }, svg('check', 17), 'Done'));

  // ---- shelf
  const spines = new Map();
  const row = h('div', { class: 'bke-row', role: 'listbox', 'aria-label': 'Books on this piece, in order', 'aria-orientation': 'horizontal' });
  const shelfBox = h('div', { class: 'bke-shelf' }, row);
  const addB = h('button', { class: 'bke-btn pri wide', 'data-tip': 'Add a book after this one', 'data-key': 'Ins', onclick: add }, svg('plus', 17), 'Add a book');
  const tool = (ic, tip, key, fn, cls = '') => h('button', { class: 'bke-ib ' + cls, 'aria-label': tip, 'data-tip': tip, 'data-key': key, onclick: fn }, svg(ic, 17));
  const leftB = tool('chevLeft', 'Move left', 'Alt ←', () => move(at() - 1)), rightB = tool('chevRight', 'Move right', 'Alt →', () => move(at() + 1));
  const dupB = tool('duplicate', 'Duplicate', 'Ctrl D', () => duplicate()), delB = tool('trash', 'Delete', 'Del', () => remove(), 'bad');
  const shelfCol = single ? null : h('aside', { class: 'bke-col bke-left' }, shelfBox, h('div', { class: 'bke-tools' }, leftB, rightB, dupB, delB), addB,
    h('p', { class: 'bke-note' }, 'Drag a book to move it.'));
  function drawShelf() {
    if (single) return;
    const old = new Map(); if (!still()) for (const [id, el] of spines) old.set(id, el.getBoundingClientRect());
    const focused = row.contains(document.activeElement);
    for (const [id, el] of spines) if (!books.some((b) => b.id === id)) { el.remove(); spines.delete(id); }
    books.forEach((b, i) => {
      let el = spines.get(b.id);
      if (!el) { el = spineEl(b, i, 'button', { role: 'option', 'data-id': b.id, onpointerdown: (e) => grab(e, b.id), onclick: () => pick(b.id), ondblclick: () => titleEl.focus() }); spines.set(b.id, el); if (old.size) el.classList.add('bke-new'); }
      drawSpine(b, i); if (row.children[i] !== el) row.insertBefore(el, row.children[i] || null);
    });
    for (const [id, r] of old) { // slide to the new place
      const el = spines.get(id); if (!el || drag?.id === id) continue; const n = el.getBoundingClientRect(); const dx = r.left - n.left, dy = r.top - n.top;
      if (Math.abs(dx) + Math.abs(dy) > 1) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 170, easing: 'cubic-bezier(.2,.8,.3,1)' });
    }
    if (focused && !row.contains(document.activeElement)) spines.get(sel)?.focus({ preventScroll: true });
    const i = at(), n = books.length;
    leftB.disabled = i <= 0; rightB.disabled = i < 0 || i >= n - 1; dupB.disabled = delB.disabled = i < 0;
  }
  function drawSpine(b, i) {
    const el = spines.get(b.id); if (!el) return; const on = b.id === sel;
    paintSpine(el, b, i); el.classList.toggle('on', on); el.setAttribute('aria-selected', String(on)); el.tabIndex = on ? 0 : -1;
    el.dataset.tip = bookTitle(b, i); el.setAttribute('aria-label', `${bookTitle(b, i)}, book ${i + 1} of ${books.length}`);
    el.dataset.sub = hasContent(b) ? (b.author.trim() ? 'by ' + b.author.trim() : `Book ${i + 1} of ${books.length}`) : 'Still blank: players cannot open it yet';
  }
  function drawSub() {
    const n = books.length, blank = books.filter((b) => !hasContent(b)).length;
    subEl.textContent = single ? pieceName : `${pieceName} · ${n ? plural(n, 'book') : 'no books yet'}${blank && n ? ` · ${blank} still blank` : ''}`;
  }
  // rows as the browser lays them out, worked out from the widths alone so the drop place never flickers while books slide about
  function slotAt(x, y, order) {
    const box = row.getBoundingClientRect(), cs = getComputedStyle(row), gap = parseFloat(cs.columnGap) || 0, W = row.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), rowH = spines.get(order[0])?.offsetHeight + parseFloat(cs.rowGap) || 140;
    const want = Math.max(0, Math.floor((y - box.top - parseFloat(cs.paddingTop)) / rowH)), px = x - box.left - parseFloat(cs.paddingLeft);
    let r = 0, cx = 0, i = 0;
    for (; i < order.length; i++) {
      const w = spines.get(order[i]).offsetWidth;
      if (cx > 0 && cx + w > W + 0.5) { if (r === want) return i; r++; cx = 0; }
      if (r === want && px < cx + w / 2) return i;
      cx += w + gap;
    }
    return i;
  }
  function grab(e, id) {
    if (e.button !== 0 || drag) return;
    pick(id); const el = spines.get(id); el.focus({ preventScroll: true });
    const r = el.getBoundingClientRect(); const start = books;
    const d = { id, x: e.clientX, y: e.clientY, live: false, ghost: null, raf: 0 };
    const place = () => {
      d.ghost.style.left = d.x - d.ox + 'px'; d.ghost.style.top = d.y - d.oy + 'px';
      const rest = books.filter((b) => b.id !== id); const to = slotAt(d.x, d.y, rest.map((b) => b.id));
      if (books[to]?.id !== id) { const b = books.find((q) => q.id === id); books = [...rest.slice(0, to), b, ...rest.slice(to)]; drawShelf(); }
    };
    const roll = () => { // near the top or bottom edge the shelf scrolls along
      const b = shelfBox.getBoundingClientRect(); const v = d.y < b.top + 34 ? -1 : d.y > b.bottom - 34 ? 1 : 0;
      if (v) { const s = shelfBox.scrollTop; shelfBox.scrollTop += v * 7; if (shelfBox.scrollTop !== s) place(); }
      d.raf = requestAnimationFrame(roll);
    };
    const go = (ev) => {
      if (ev.pointerId !== e.pointerId) return; d.x = ev.clientX; d.y = ev.clientY;
      if (!d.live) {
        if (Math.hypot(d.x - e.clientX, d.y - e.clientY) < 5) return;
        flush(); d.live = true; drag = d; d.ox = e.clientX - r.left; d.oy = e.clientY - r.top;
        d.ghost = el.cloneNode(true); d.ghost.classList.add('bke-ghost'); d.ghost.removeAttribute('data-tip'); d.ghost.style.width = r.width + 'px'; d.ghost.style.height = r.height + 'px';
        root.append(d.ghost); root.classList.add('bke-dragging'); el.classList.add('bke-held'); ui.tooltip?.hide?.(); d.raf = requestAnimationFrame(roll);
      }
      place();
    };
    const end = (keep) => {
      removeEventListener('pointermove', go, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', off, true); d.end = null; stopDrag = null;
      if (!d.live) return; cancelAnimationFrame(d.raf); drag = null; d.ghost.remove(); root.classList.remove('bke-dragging'); el.classList.remove('bke-held');
      if (closed) return; if (!keep) books = start; else commit('Move a book'); render();
    };
    const up = (ev) => { if (ev.pointerId === e.pointerId) end(true); }, off = () => end(false);
    addEventListener('pointermove', go, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', off, true); stopDrag = () => end(false);
  }
  let stopDrag = null;
  function spineKey(e) {
    const i = at(), n = books.length, k = e.key; if (i < 0) return false;
    const step = { ArrowLeft: -1, ArrowRight: 1 }[k];
    if (step && (e.altKey || e.ctrlKey || e.metaKey)) { move(i + step, true); return true; }
    if (step) { pick(books[clamp(i + step, 0, n - 1)].id, true); return true; }
    if (k === 'ArrowUp' || k === 'ArrowDown') { // the nearest book on the shelf above or below
      const a = spines.get(sel).getBoundingClientRect(), mid = a.left + a.width / 2; let best = null, bd = 1e9;
      const down = k === 'ArrowDown'; let line = null;
      for (const b of down ? books : [...books].reverse()) { const r = spines.get(b.id).getBoundingClientRect(); if (down ? r.top <= a.top + 8 : r.top >= a.top - 8) continue; if (line === null) line = r.top; if (Math.abs(r.top - line) > 8) break; const d = Math.abs(r.left + r.width / 2 - mid); if (d < bd) { bd = d; best = b; } }
      if (best) pick(best.id, true); return true;
    }
    if (k === 'Home' || k === 'End') { pick(books[k === 'Home' ? 0 : n - 1].id, true); return true; }
    if (k === 'Delete' || k === 'Backspace') { remove(true); return true; }
    if (k === 'Enter') { titleEl.focus(); titleEl.select(); return true; }
    return false;
  }

  // ---- the form
  const input = (key, label, ph) => {
    const el = h('input', { class: 'bke-in bke-in-' + key, type: 'text', placeholder: ph, autocomplete: 'off', maxlength: 200, 'aria-label': label });
    el.addEventListener('input', () => { edit({ [key]: el.value }, key === 'title' ? 'Book title' : 'Book author', key); if (!single) drawSpine(cur(), at()); drawSub(); preview.show(cur(), { soon: true }); });
    el.addEventListener('blur', flush); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); (key === 'title' ? authorEl : textEl).focus(); } });
    return el;
  };
  const titleEl = input('title', 'Title', 'Give it a title'), authorEl = input('author', 'Author (optional)', 'Who wrote it?');
  const look = (patch, label) => { edit(patch, label); render(); };
  // a row of picture buttons that acts as one Tab stop with arrow keys, like radio buttons
  const choices = (label, cls, items) => {
    const el = h('div', { class: cls, role: 'radiogroup', 'aria-label': label }, items);
    el.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; const b = [...el.querySelectorAll('[role=radio]')]; const i = b.indexOf(e.target);
      if (!d || i < 0) return; e.preventDefault(); const n = b[(i + d + b.length) % b.length]; n.focus(); n.click();
    });
    return el;
  };
  const mark = (el, on) => { el.classList.toggle('on', on); el.setAttribute('aria-checked', String(on)); };
  const oneStop = (els) => { const i = els.findIndex((e) => e.classList.contains('on')); els.forEach((e, k) => { e.tabIndex = k === Math.max(0, i) ? 0 : -1; }); };
  const thick = SPINES.map((s) => h('button', { class: 'bke-th', role: 'radio', 'data-v': s.value, onclick: () => look({ spine: s.value }, 'Book thickness') }, h('i', { style: { width: SPINE_PX[s.value] * 0.62 + 'px' } }), s.label));
  const dots = BOOK_COLORS.map((c, i) => h('button', { class: 'bke-dot', role: 'radio', 'data-v': c, 'aria-label': COLOR_NAMES[i] || c, 'data-tip': COLOR_NAMES[i] || c, style: { '--c': c }, onclick: () => look({ color: c }, 'Book colour') }));
  const anyColor = h('input', { type: 'color', 'aria-label': 'Any other colour', tabindex: 0 });
  anyColor.addEventListener('input', () => { edit({ color: anyColor.value }, 'Book colour', 'color'); drawColor(); if (!single) drawSpine(cur(), at()); preview.show(cur(), { soon: true }); });
  anyColor.addEventListener('change', flush);
  const anyDot = h('label', { class: 'bke-dot bke-any', 'data-tip': 'Any other colour' }, anyColor, svg('plus', 13));
  const papers = PAGE_STYLES.map((s) => h('button', { class: 'bke-pp', role: 'radio', 'data-v': s.value, 'data-tip': s.label + ' pages', 'data-sub': s.tip, onclick: () => look({ page: s.value }, 'Page style') },
    h('i', { class: 'bke-paper-' + s.value }, h('b', {}, 'O'), h('span', {}, s.value === 'fancy' ? 'nce upon' : 'nce upon a time')), s.label));
  function drawColor() {
    const b = cur(); if (!b) return; const own = !BOOK_COLORS.includes(b.color);
    dots.forEach((d) => mark(d, d.dataset.v === b.color)); oneStop(dots); anyDot.classList.toggle('on', own); anyDot.classList.toggle('dark', own && luminance(b.color) < 0.6);
    if (own) anyDot.style.setProperty('--c', b.color); else anyDot.style.removeProperty('--c');
    if (anyColor.value !== b.color) anyColor.value = b.color;
    card.style.setProperty('--bk', b.color);
  }

  // ---- the text
  const textEl = h('textarea', { class: 'bke-text', 'aria-label': 'The words in the book', placeholder: 'Write as much as you like.\n\nLeave an empty line to start a new paragraph.' });
  const countEl = h('span', { class: 'bke-count' }); let countT = 0;
  function count(soon) {
    clearTimeout(countT); if (soon) { countT = setTimeout(count, 180); return; }
    const b = cur(); if (!b) return; const n = countWords(b.text), p = preview.done ? preview.pages - 1 : 0; countEl.textContent = n ? plural(n, 'word') + (p > 0 ? ' · ' + plural(p, 'page') : '') : 'No words yet';
  }
  textEl.addEventListener('input', () => {
    const v = textEl.value; textEl.spellcheck = v.length < 30000; // checking the spelling of a whole novel on every key would stutter
    const was = hasContent(cur()); edit({ text: v }, 'Write in a book', 'text'); if (was !== hasContent(cur())) { if (!single) drawSpine(cur(), at()); drawSub(); }
    count(true); preview.show(cur(), { soon: true, end: textEl.selectionEnd >= v.length });
  });
  textEl.addEventListener('blur', flush);
  // put `block` on lines of its own at the cursor, then select part of it: [from, to] counted inside block
  function insertBlock(block, from, to, label) {
    if (!cur()) return; flush();
    const v = textEl.value, a = textEl.selectionStart, z = textEl.selectionEnd, before = v.slice(0, a).replace(/[ \t]+$/, ''), after = v.slice(z).replace(/^[ \t]+/, '');
    const pre = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'; const post = after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
    const next = before + pre + block + post + after; const o = before.length + pre.length;
    edit({ text: next }, label); textEl.value = next; textEl.focus();
    if (from === null) { const p = o + block.length + 2; textEl.setSelectionRange(p, p); } else textEl.setSelectionRange(o + from, o + to);
    reveal(); render();
  }
  // focus() after setSelectionRange does not scroll a textarea to the caret; a blur and focus round trip does
  function reveal() { textEl.blur(); textEl.focus(); }
  function addHeading() {
    const v = textEl.value, picked = v.slice(textEl.selectionStart, textEl.selectionEnd).trim(); const n = (v.match(/^#\s+\S/gm) || []).length + 1;
    const name = picked && picked.length < 90 && !picked.includes('\n') ? picked.replace(/^#+\s*/, '') : 'Chapter ' + n;
    if (picked && name !== picked && !picked.startsWith('#')) textEl.setSelectionRange(textEl.selectionEnd, textEl.selectionEnd); // never overwrite a long selection
    insertBlock('# ' + name, 2, 2 + name.length, 'Add a chapter heading');
  }
  function addBreak() { textEl.setSelectionRange(textEl.selectionEnd, textEl.selectionEnd); insertBlock('---', null, null, 'Add a new page'); }
  const keep = (e) => e.preventDefault(); // the buttons leave the cursor in the text alone
  const headB = h('button', { class: 'bke-btn sm', onpointerdown: keep, onmousedown: keep, onclick: addHeading, 'data-tip': 'Start a new chapter at the cursor', 'data-sub': 'Or begin a line with # and a space.' }, svg('bookmark', 14), 'Chapter');
  const breakB = h('button', { class: 'bke-btn sm', onpointerdown: keep, onmousedown: keep, onclick: addBreak, 'data-tip': 'Continue on a new page from the cursor', 'data-sub': 'Or write --- on a line of its own.' }, svg('newfile', 14), 'New page');

  // ---- the channel it turns on: the same coloured letters as everywhere else in the editor
  const sigBox = h('div', { class: 'bke-sigs' }); const sigNote = h('small', { class: 'bke-signote' });
  function drawSignal() {
    const b = cur(); const v = b?.signal || '';
    const f = sigBox.contains(document.activeElement) ? [...sigBox.querySelectorAll('button')].indexOf(document.activeElement) : -1;
    sigBox.replaceChildren(control({ type: 'channel', default: '' }, [v], { live() {}, commit: (x) => { edit({ signal: x }, 'What a book turns on'); drawSignal(); } }));
    const bs = [...sigBox.querySelectorAll('button')]; for (const x of bs) x.setAttribute('aria-pressed', String(x.classList.contains('on'))); if (f >= 0) bs[f]?.focus();
    sigNote.textContent = v ? `Doors, lifts and rules on channel ${v} react.` : 'Nothing yet. Pick a letter to open a door, for example.';
  }
  const lab = (t, extra, ...kids) => h('div', { class: 'bke-f' }, h('div', { class: 'bke-l' }, t, extra ? h('em', {}, extra) : null), kids);
  const form = h('section', { class: 'bke-col bke-form' },
    h('div', { class: 'bke-two' }, lab('Title', '', titleEl), lab('Author', 'optional', authorEl)),
    h('div', { class: 'bke-looks' }, lab('Thickness', '', choices('Thickness', 'bke-ths', thick)), lab('Colour', '', h('div', { class: 'bke-dots' }, choices('Colour', 'bke-dots0', dots), anyDot)), lab('Pages', '', choices('Pages', 'bke-pps', papers))),
    h('div', { class: 'bke-write' }, h('div', { class: 'bke-bar' }, h('div', { class: 'bke-l' }, 'Text'), headB, breakB, countEl), textEl),
    h('div', { class: 'bke-sig' }, h('div', { class: 'bke-l' }, 'When first opened, turn on', sigNote), sigBox));

  // ---- preview
  const prevB = h('button', { class: 'bke-ib', 'aria-label': 'Page back', 'data-tip': 'Page back', onclick: () => preview.turn(-1) }, svg('chevLeft', 19));
  const nextB = h('button', { class: 'bke-ib', 'aria-label': 'Page on', 'data-tip': 'Page on', onclick: () => preview.turn(1) }, svg('chevRight', 19));
  const pageEl = h('span', { class: 'bke-pages', 'aria-live': 'polite' });
  const preview = new Preview(() => {
    // numbered as printed on the pages: the title page has no number
    const n = preview.pages - 1, s = preview.spread, a = s * 2, b = Math.min(n, a + 1), of = preview.done ? ' of ' + n : '';
    prevB.disabled = s <= 0; nextB.disabled = s >= preview.spreads - 1; count();
    pageEl.textContent = n < 0 ? '' : a === 0 ? (n ? 'Title page and page 1' + of : 'Title page') : a === b ? `Page ${a}${of}` : `Pages ${a} and ${b}${of}`;
  });
  const pane = h('section', { class: 'bke-col bke-pv' }, h('div', { class: 'bke-l' }, 'How it looks when opened'), h('div', { class: 'bke-desk' }, preview.host), h('div', { class: 'bke-turn' }, prevB, pageEl, nextB));

  // ---- nothing on the shelf yet
  const firstBtn = h('button', { class: 'bke-btn pri big', onclick: add }, svg('plus', 18), 'Add the first book');
  const empty = h('section', { class: 'bke-empty' }, h('div', { class: 'bke-pile' }, h('i'), h('i'), h('i')),
    h('h3', {}, 'This shelf is waiting for its first book'), h('p', {}, 'A book can tell a story, hide a clue, or open a secret door the first time somebody reads it.'), firstBtn);

  // ---- little messages at the bottom of the window
  const snack = h('div', { class: 'bke-snack', role: 'status' }); let snackT = 0;
  function say(text, canUndo = false) {
    clearTimeout(snackT); snack.replaceChildren(text, canUndo ? h('button', { onclick: () => step(true) }, 'Undo') : ''); snack.classList.add('show');
    snackT = setTimeout(() => snack.classList.remove('show'), canUndo ? 5000 : 2200);
  }

  // ---- drawing
  function setValue(el, v) {
    if (el.value === v) return;
    if (el !== document.activeElement) { el.value = v; return; }
    const o = el.value; let a = 0, z = 0; const m = Math.min(o.length, v.length); // after undo the cursor goes to what changed
    while (a < m && o.charCodeAt(a) === v.charCodeAt(a)) a++;
    while (z < m - a && o.charCodeAt(o.length - 1 - z) === v.charCodeAt(v.length - 1 - z)) z++;
    const top = el.scrollTop; el.value = v; el.setSelectionRange(v.length - z, v.length - z); el.scrollTop = top;
  }
  function render() {
    if (closed) return; const b = cur();
    card.classList.toggle('bke-none', !b); drawShelf(); drawSub(); refreshSteps(); if (!b) { preview.show(null); return; }
    setValue(titleEl, b.title); setValue(authorEl, b.author); textEl.spellcheck = b.text.length < 30000; setValue(textEl, b.text);
    thick.forEach((x) => mark(x, x.dataset.v === b.spine)); oneStop(thick); papers.forEach((x) => mark(x, x.dataset.v === b.page)); oneStop(papers);
    drawColor(); drawSignal(); preview.show(b); count();
  }

  const card = h('div', { class: 'bke-card' + (single ? ' bke-single' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bke-h' }, head, h('div', { class: 'bke-main' }, shelfCol, form, pane, empty), snack);
  const root = h('div', { class: 'bke' }, card);

  // ---- keys and events
  const act = (e) => {
    const ctrl = (e.ctrlKey || e.metaKey) && !e.altKey, k = e.key.toLowerCase(), onSpine = row.contains(e.target);
    if (ctrl && k === 'z') { step(!e.shiftKey); return true; }
    if (ctrl && k === 'y') { step(false); return true; }
    if (ctrl && k === 's') { flush(); say('Everything you write is already in the level'); return true; }
    if (drag) return true;
    if (ctrl && k === 'd') { if (!single) duplicate(onSpine); return true; }
    if (k === 'insert' && !single && !e.shiftKey && !ctrl) { add(); return true; }
    return onSpine && spineKey(e);
  };
  const focusables = () => [...card.querySelectorAll('button, input, textarea')].filter((x) => !x.disabled && x.tabIndex >= 0 && x.getClientRects().length);
  root.addEventListener('keydown', (e) => {
    e.stopPropagation(); if (act(e)) { e.preventDefault(); return; }
    if (e.key === 'Tab') { const f = focusables(), i = f.indexOf(document.activeElement); if (i < 0 || (e.shiftKey ? i === 0 : i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0]?.focus(); } }
  });
  // 'click': the editor takes the focus off every clicked button (EditorUI), which would leave a clicked book deaf to the arrow keys
  for (const t of ['click', 'wheel', 'contextmenu', 'copy', 'cut', 'paste']) root.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  // the browser's own undo (right-click menu) would not know about our steps
  root.addEventListener('beforeinput', (e) => { if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); step(e.inputType === 'historyUndo'); } });
  root.addEventListener('pointerdown', (e) => { if (e.target === root) ui.modal.close(); });
  // focus can end up on the page itself (a click on empty space): the level underneath must not hear those keys either
  const stray = (e) => { if (root.contains(e.target) || !handle.isTop) return; e.stopImmediatePropagation(); if (act(e)) e.preventDefault(); else if (e.key === 'Tab') { e.preventDefault(); focusables()[0]?.focus(); } };
  const onHide = () => flush();
  const gone = () => { clearTimeout(pend?.timer); pend = null; ui.modal.close(); };
  const offs = [
    store.on('changed', (ps) => { if (!busy && ps.some((p) => p.id === partId)) reload(); }),
    store.on('removed', (ps) => { if (ps.some((p) => p.id === partId)) { gone(); ui.toast?.('That piece was deleted, so its books are closed', 'info', 2600); } }),
    store.on('reset', gone), ed.events?.on?.('leave', () => ui.modal.close()),
  ];
  addEventListener('keydown', stray, true); addEventListener('blur', onHide); addEventListener('pagehide', onHide); document.addEventListener('visibilitychange', onHide);
  const size = new ResizeObserver(() => { if (!closed && !preview.view) preview.draw(); });

  function teardown() {
    if (closed) return; stopDrag?.(); if (store.get(partId)) flush(); closed = true;
    clearTimeout(snackT); clearTimeout(countT); size.disconnect(); preview.dispose(); for (const off of offs) { if (typeof off === 'function') off(); }
    removeEventListener('keydown', stray, true); removeEventListener('blur', onHide); removeEventListener('pagehide', onHide); document.removeEventListener('visibilitychange', onHide);
    handle.close(); root.remove(); ui.tooltip?.hide?.(); ui.panelBusy = false; ui.schedulePanel?.(true);
  }
  ui.modal.root.querySelector('.tb-school-offer')?.remove(); ui.modal.root.append(root); ui.modal.cur = { back: root, onClose: teardown, trap: null };
  const handle = openModal('book-editor', { el: root, back: () => { if (drag) stopDrag?.(); else ui.modal.close(); }, close: () => ui.modal.close() });
  render(); view(); size.observe(pane);
  if (!books.length) firstBtn.focus(); else { spines.get(sel)?.scrollIntoView({ block: 'nearest' }); (single ? (cur().title ? textEl : titleEl) : spines.get(sel))?.focus({ preventScroll: true }); if (single && cur().title) textEl.setSelectionRange(0, 0); }
  return { el: root, close: () => { if (!closed) ui.modal.close(); } };
}

// ------------------------------------------------------------------------------------------------ styles
const CSS = `
.bke{position:fixed;inset:0;z-index:200;pointer-events:auto;display:grid;place-items:center;background:rgba(32,40,70,.42);backdrop-filter:blur(2px);font:600 13px var(--font);color:var(--ink);animation:tbFade .15s}
.bke *,.bke-spine,.bke-spine *{box-sizing:border-box}
.bke-card{--bk:#b8342f;position:relative;width:min(1420px,calc(100vw - 32px));height:min(900px,calc(100vh - 32px));display:flex;flex-direction:column;overflow:hidden;background:#fff;border-radius:24px;box-shadow:0 8px 0 rgba(42,50,82,.15),0 30px 80px rgba(20,30,60,.35);animation:tbPop .22s cubic-bezier(.3,1.5,.5,1)}
.bke-head{display:flex;align-items:center;gap:8px;padding:12px 16px 12px 18px;flex:none}
.bke-mico{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;color:#fff;background:#a8693a;flex:none}
.bke-ttl{flex:1;min-width:0;margin-left:4px}.bke-ttl h2{margin:0;font:900 20px/1.15 var(--font);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bke-ttl small{display:block;font:700 12px/1.3 var(--font);color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bke button{font-family:var(--font);color:inherit}
.bke-btn{height:38px;padding:0 14px;border:0;border-radius:12px;background:var(--soft);font:800 13.5px var(--font);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap;box-shadow:0 3px 0 #dfe5f3;transition:transform .08s,background .12s}
.bke-btn:hover{background:var(--soft2)}.bke-btn:active{transform:translateY(2px);box-shadow:0 1px 0 #dfe5f3}
.bke .bke-btn.pri{background:var(--blue2);color:#fff;box-shadow:0 3px 0 #2456b8}.bke .bke-btn.pri:hover{background:#3f7cf0}
.bke-btn.wide{width:100%}.bke-btn.big{height:46px;padding:0 22px;font-size:15px}.bke-btn.sm{height:28px;padding:0 10px;font-size:12px;border-radius:9px;gap:4px;box-shadow:none}
.bke-ib{width:38px;height:38px;border:0;border-radius:12px;background:var(--soft);display:grid;place-items:center;cursor:pointer;flex:none;transition:background .12s}
.bke .bke-ib{color:var(--ink2)}.bke .bke-ib:hover{background:var(--soft2);color:var(--ink)}.bke .bke-ib.bad:hover{background:#ffeded;color:var(--red2)}.bke .bke-ib:disabled{opacity:.35;cursor:default;background:var(--soft)}
.bke-seg{display:none;background:var(--soft);border-radius:12px;padding:3px;gap:3px}
.bke-seg button{border:0;background:transparent;height:32px;padding:0 12px;border-radius:10px;font:800 12.5px var(--font);cursor:pointer;display:flex;align-items:center;gap:5px;color:var(--ink2)}.bke .bke-seg button[aria-pressed=true]{background:#fff;color:var(--blue2);box-shadow:0 2px 0 rgba(42,50,82,.12)}
.bke-main{flex:1;min-height:0;display:grid;grid-template-columns:226px minmax(456px,1fr) minmax(330px,1fr);border-top:2px solid var(--line)}
.bke-single .bke-main{grid-template-columns:minmax(400px,1fr) minmax(400px,1.2fr)}
.bke-col{min-width:0;min-height:0;display:flex;flex-direction:column;gap:10px;padding:14px 16px}
.bke-l{font:800 12.5px/1.2 var(--font);color:var(--ink2)}.bke-l em{font:700 11.5px var(--font);font-style:normal;color:#737c9f;margin-left:5px}
.bke-note{margin:-2px 0 0;text-align:center;font:600 11.5px/1.3 var(--font);color:#6b7497}

.bke-left{background:var(--soft);padding:14px 12px 10px}
.bke-shelf{flex:1;min-height:0;overflow:hidden auto;scrollbar-width:thin;scrollbar-color:#a5764d #5d3a20;border-radius:14px;border:7px solid #8f5a32;border-bottom-width:0;background:#5d3a20;box-shadow:0 5px 0 #6f4425}
/* one shelf is 180px: 14 of air, 152 for the book, 14 of board (drawn by the background) */
.bke-row{min-height:100%;display:flex;flex-wrap:wrap;align-content:flex-start;align-items:flex-end;gap:28px 2px;padding:14px 7px 14px;
  background:repeating-linear-gradient(180deg,rgba(30,14,4,.55) 0,rgba(30,14,4,.0) 26px,rgba(30,14,4,0) 166px,#b57a48 166px,#9a6237 169px,#8f5a32 180px)}
.bke-spine{position:relative;display:block;flex:none;height:152px;padding:0;border:0;background:none;width:32px;text-align:left}
.bke-sp-thin{width:22px}.bke-sp-medium{width:32px}.bke-sp-thick{width:47px}
.bke-spine-b{position:absolute;left:0;right:0;bottom:0;height:var(--tall,140px);display:flex;align-items:center;justify-content:center;overflow:hidden;border-radius:4px 4px 2px 2px;font-style:normal;color:#fff;
  background:linear-gradient(90deg,rgba(0,0,0,.34),rgba(255,255,255,.2) 22%,rgba(255,255,255,.04) 58%,rgba(0,0,0,.32)),var(--bk);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -2px 0 rgba(0,0,0,.22);transition:transform .14s cubic-bezier(.3,1.5,.5,1)}
.bke-pale .bke-spine-b{color:#33291c}
.bke-spine-b::before,.bke-spine-b::after{content:'';position:absolute;left:0;right:0;height:5px;pointer-events:none}
.bke-spine-b::before{top:9px}.bke-spine-b::after{bottom:9px}
.bke-pg-old .bke-spine-b::before,.bke-pg-old .bke-spine-b::after{background:linear-gradient(180deg,rgba(255,255,255,.3),rgba(0,0,0,.3))}
.bke-pg-fancy .bke-spine-b::before,.bke-pg-fancy .bke-spine-b::after{border-block:1.5px solid #ffdf8a;height:6px}.bke-pale.bke-pg-fancy .bke-spine-b::before,.bke-pale.bke-pg-fancy .bke-spine-b::after{border-color:#a8781f}
.bke-pg-modern .bke-spine-b::before{display:none}.bke-pg-modern .bke-spine-b::after{bottom:0;height:12px;background:rgba(255,255,255,.28)}.bke-pale.bke-pg-modern .bke-spine-b::after{background:rgba(0,0,0,.2)}
.bke-spine-t{writing-mode:vertical-rl;text-orientation:sideways;max-height:calc(100% - 42px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:800 12px/1.2 var(--font);letter-spacing:.1px}
.bke-sp-thin .bke-spine-t{font-size:10.5px}.bke-sp-thick .bke-spine-t{font-size:13.5px;white-space:normal;max-width:2.5em;overflow-wrap:anywhere;text-align:center}.bke-sp-thick.bke-long .bke-spine-t{font-size:11.5px;max-height:calc(100% - 34px)}
.bke-blank .bke-spine-t{font-weight:700;font-style:italic;opacity:.8}
button.bke-spine{cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
.bke button.bke-spine:hover .bke-spine-b{transform:translateY(-3px)}
.bke button.bke-spine.on .bke-spine-b{transform:translateY(-7px);box-shadow:0 0 0 2px #fff,0 0 0 5px var(--sel),inset 0 -2px 0 rgba(0,0,0,.22)}
.bke button.bke-spine.on{z-index:1}.bke button.bke-spine:focus-visible{outline:0}.bke button.bke-spine:focus-visible .bke-spine-b{box-shadow:0 0 0 2px #fff,0 0 0 5px var(--blue)}
.bke-new .bke-spine-b{animation:bkeDrop .26s cubic-bezier(.3,1.4,.5,1)}@keyframes bkeDrop{from{opacity:0;transform:translateY(-26px)}}
.bke-held .bke-spine-b{opacity:.28}
.bke .bke-ghost{position:fixed;z-index:5;pointer-events:none;transform:rotate(4deg) scale(1.06);filter:drop-shadow(0 10px 10px rgba(20,10,0,.4))}
.bke-dragging,.bke-dragging *{cursor:grabbing!important}
.bke-tools{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.bke-tools .bke-ib{width:auto;height:34px;background:#fff}.bke .bke-tools .bke-ib:disabled{background:#fff}

.bke-form{overflow:hidden auto;scrollbar-width:thin}
.bke-f{display:flex;flex-direction:column;gap:5px;min-width:0}
.bke-two{display:grid;grid-template-columns:3fr 2fr;gap:12px;flex:none}
.bke-in,.bke-text{width:100%;border:2px solid var(--line);border-radius:12px;background:#fff;color:var(--ink);outline:0;transition:border-color .12s}
.bke-in{height:40px;padding:0 11px;font:700 14px var(--font)}.bke-in-title{font:800 16px var(--font)}
.bke-in:hover,.bke-text:hover{border-color:#cdd8f0}.bke-in:focus,.bke-text:focus{border-color:var(--blue)}
.bke-in::placeholder,.bke-text::placeholder{color:#7d86a8;font-weight:600}
.bke-looks{display:flex;flex-wrap:wrap;gap:10px 14px;flex:none}
.bke-ths,.bke-pps{display:flex;gap:5px}
.bke-th,.bke-pp{border:0;border-radius:12px;background:var(--soft);padding:6px 2px 5px;font:800 11px var(--font);cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px;height:70px;transition:background .12s}
.bke-th{width:51px}.bke-pp{width:58px;padding:5px 3px}
.bke .bke-th,.bke .bke-pp{color:var(--ink2)}.bke-th:hover,.bke-pp:hover{background:var(--soft2)}
.bke .bke-th.on,.bke .bke-pp.on{background:#eef4ff;color:var(--blue2);box-shadow:0 0 0 2.5px var(--blue) inset}
.bke-th i{height:40px;border-radius:3px 3px 1px 1px;background:linear-gradient(90deg,rgba(0,0,0,.34),rgba(255,255,255,.2) 25%,rgba(255,255,255,.04) 58%,rgba(0,0,0,.32)),var(--bk)}
.bke-dots{display:flex;align-items:flex-end}.bke-dots0{display:contents}
.bke-dots{display:grid;grid-template-columns:repeat(6,25px);gap:8px 6px;padding:3px 0 0 2px}
.bke-dot{width:25px;height:25px;padding:0;border:0;border-radius:50%;background:var(--c);cursor:pointer;box-shadow:inset 0 0 0 1.5px rgba(30,20,10,.16),inset 0 -3px 0 rgba(0,0,0,.12);transition:transform .1s;position:relative}
.bke-dot:hover{transform:scale(1.1)}.bke-dot.on{box-shadow:0 0 0 2px #fff,0 0 0 4.5px var(--blue)}
.bke-any{display:grid;place-items:center;color:var(--ink);background:var(--c,conic-gradient(#ff8f8f,#ffd37a,#b4e88a,#86e0dc,#94b4ff,#d9a0ff,#ff8f8f))}.bke-any.dark{color:#fff}
.bke-any input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;padding:0}.bke-any:focus-within{outline:3px solid var(--blue);outline-offset:2px}.bke-any svg{pointer-events:none}
.bke-pp i{width:52px;height:42px;border-radius:4px;overflow:hidden;font-style:normal;display:block;padding:4px 5px;text-align:left;color:#3b2b1a;box-shadow:0 1px 3px rgba(40,30,10,.25)}
.bke-pp i b{font:400 11px/1 Georgia,serif}.bke-pp i span{font:400 8px/1.25 Georgia,'Times New Roman',serif}
.bke-paper-old{background:radial-gradient(circle at 80% 90%,rgba(140,90,30,.35),transparent 55%),radial-gradient(circle at 5% 5%,rgba(150,100,40,.3),transparent 45%),#ecd9ae}
.bke-paper-fancy{background:#fdf5df;outline:1.5px solid #c99a35;outline-offset:-3px}
.bke-pp i.bke-paper-fancy{padding:6px}.bke-pp i.bke-paper-fancy b{float:left;font:700 17px/17px Georgia,serif;color:#fff;background:#b3283a;border-radius:3px;padding:0 3px;margin:0 3px 0 0}
.bke-paper-modern{background:#fff}.bke-pp i.bke-paper-modern b,.bke-pp i.bke-paper-modern span{font-family:system-ui,sans-serif;color:#222}.bke-pp i.bke-paper-modern span{font-size:7.2px}
.bke-write{flex:1 1 200px;min-height:190px;display:flex;flex-direction:column;gap:6px}
.bke-bar{display:flex;align-items:center;gap:6px;flex:none;min-height:28px}.bke-bar .bke-l{margin-right:6px}
.bke-count{margin-left:auto;font:700 12px var(--font);color:#6b7497;white-space:nowrap;font-variant-numeric:tabular-nums}
.bke-text{flex:1;min-height:0;resize:none;padding:13px 15px;font:500 15.5px/1.62 var(--font);scrollbar-width:thin;tab-size:4}
.bke-sig{flex:none;display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:14px;background:var(--soft)}
.bke-sig .bke-l{flex:1 0 176px;min-width:0}.bke-signote{display:block;margin-top:2px;font:600 11.5px/1.3 var(--font);color:#6b7497}
.bke-sigs{flex:0 1 230px}.bke .bke-sigs .tb-channels button{color:#fff;opacity:.62}.bke .bke-sigs .tb-channels button:hover{opacity:.9}.bke .bke-sigs .tb-channels button.on{opacity:1}

.bke-pv{background:#efe6d8;border-radius:0 0 22px 0}
.bke-pv>.bke-l{color:#6a5842}
.bke-desk{flex:1;min-height:0;display:grid;place-items:center}
.bke-book{position:relative;width:100%;height:100%;min-width:0;min-height:0}
.bke-turn{display:flex;align-items:center;justify-content:center;gap:12px;flex:none}.bke-turn .bke-ib{background:#fff}.bke .bke-turn .bke-ib:disabled{background:#fff}
.bke-pages{min-width:190px;text-align:center;font:800 13px var(--font);color:#5a4a36;font-variant-numeric:tabular-nums}
.bke-sketch{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);aspect-ratio:1.42;max-height:100%;display:grid;grid-template-columns:1fr 1fr;border-radius:8px;overflow:hidden;box-shadow:0 10px 24px rgba(60,40,10,.28);color:#3b2b1a;font-family:Georgia,serif}
.bke-sketch>div{padding:9% 8%;overflow:hidden;display:flex;flex-direction:column;justify-content:center;text-align:center;gap:8px}.bke-sketch>div+div{border-left:1px solid rgba(60,40,10,.22);justify-content:flex-start;text-align:left}
.bke-sketch b{font-size:19px;overflow-wrap:anywhere}.bke-sketch p{margin:0;font-size:12.5px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}

.bke-empty{display:none;grid-column:2/-1;place-content:center;justify-items:center;text-align:center;gap:10px;padding:24px}
.bke-empty h3{margin:8px 0 0;font:900 21px var(--font)}.bke-empty p{margin:0 0 10px;max-width:400px;font:600 14.5px/1.5 var(--font);color:var(--ink2)}
.bke-pile{display:grid;justify-items:center}.bke-pile i{height:25px;border-radius:5px 3px 3px 5px;background:linear-gradient(180deg,rgba(255,255,255,.28),transparent 35%,rgba(0,0,0,.2)),#2f66b3;width:138px;transform:translateX(-7px)}
.bke-pile i:nth-child(1){width:112px;background-color:#e2b23a;transform:translateX(6px) rotate(-3deg);margin-bottom:2px}.bke-pile i:nth-child(3){width:156px;background-color:#b8342f;transform:none}
.bke-none .bke-form,.bke-none .bke-pv{display:none!important}.bke-none .bke-empty{display:grid}.bke-none .bke-tools,.bke-none .bke-left>.bke-btn,.bke-none .bke-note{display:none}
.bke-snack{position:absolute;left:50%;bottom:20px;transform:translate(-50%,16px);opacity:0;pointer-events:none;transition:opacity .15s,transform .15s;background:var(--ink);color:#fff;border-radius:14px;padding:10px 16px;font:800 13.5px var(--font);box-shadow:0 8px 24px rgba(20,30,60,.35);display:flex;gap:12px;align-items:center;white-space:nowrap;max-width:90%}
.bke-snack.show{opacity:1;transform:translate(-50%,0);pointer-events:auto}.bke .bke-snack button{border:0;background:rgba(255,255,255,.18);color:#fff;border-radius:8px;padding:4px 10px;font:800 13px var(--font);cursor:pointer}.bke-snack button:hover{background:rgba(255,255,255,.3)}

@media (max-width:1039px){
  .bke-seg{display:flex}.bke-main{grid-template-columns:212px minmax(0,1fr)}.bke-single .bke-main{grid-template-columns:minmax(0,1fr)}
  .bke-pv{display:none}.bke-showpv .bke-form{display:none}.bke-showpv .bke-pv{display:flex}
}
@media (max-height:760px){.bke-card{height:calc(100vh - 20px)}.bke-head{padding-block:8px}.bke-col{padding-block:10px;gap:8px}.bke-th,.bke-pp{height:64px}.bke-th i{height:34px}.bke-pp i{height:37px}.bke-in{height:36px}.bke-write{min-height:150px}}
@media (max-width:760px){.bke-main{grid-template-columns:150px minmax(0,1fr)}.bke-ttl small,.bke-note{display:none}.bke-sig{flex-wrap:wrap}}

/* the "use a bigger window" note lies over the header buttons: it waits until this window is closed */
body[data-ui-modal~=book-editor] .tb-smallscreen{display:none!important}

.bks-row{display:flex;align-items:flex-end;gap:2px;height:64px;padding:0 7px;margin-bottom:9px;overflow:hidden;border:0;width:100%;border-radius:10px;background:linear-gradient(180deg,rgba(30,14,4,.5),transparent 40%),#5d3a20;border-bottom:6px solid #b57a48}
.bks-row .bke-spine{height:54px;width:auto;flex:none;cursor:pointer}.bks-row .bke-spine-b{height:calc(var(--tall)*.35);border-radius:2px 2px 1px 1px}
.bks-row .bke-sp-thin{width:11px}.bks-row .bke-sp-medium{width:16px}.bks-row .bke-sp-thick{width:24px}.bks-row .bke-spine-t{display:none}
.bks-row .bke-spine-b::before{top:5px;height:2px!important;border-width:1px 0 0!important}.bks-row .bke-spine-b::after{bottom:5px;height:2px!important;border-width:1px 0 0!important}
.bks-row .bke-spine:hover .bke-spine-b{transform:translateY(-3px)}
.bks-more{margin:0 0 14px 5px;color:#ffe9cc;font:800 12px var(--font);white-space:nowrap}
`;
function ensureCss() { if (typeof document === 'undefined' || document.getElementById('bke-css')) return; document.head.append(h('style', { id: 'bke-css' }, CSS)); }
