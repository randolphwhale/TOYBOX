// Readable books: the in-play reader, in cut paper on the picture's own pixels. A bookcase opens a close-up of its shelves; a picked book
// comes up closed, and opens. A lectern opens its one book directly. Looks: draw.js, text and pages: layout.js, book data: systems/books.js.
//
//   openReader({ ctx, books, mode: 'shelf' | 'book', index, title, style: { wood, inside }, onOpenBook(book, i), onClose() })
//       stage: bookStage of stage.js, the bookcase and the book as real models; without it they are drawn flat
//       -> { close(), isOpen, el, covers } or null without a DOM. A menunav panel (uiStack modal, the world waits, Esc / Backspace goes back).
//          covers: nothing of the world shows behind it, so App.js need not draw it
//   bookPreview(el, book, { spread = 0 }) -> { update(book), pages, dispose(), spread, spreads, done, goTo(spread) }
//       the same open book, no input, scaled to fit el. `pages` counts the pages cut so far: a very long book goes on in the background
//       until `done`.
// From back to front: the real shelf, a drawing on the picture's own pixels (the letters on the books, or everything if there is no real shelf),
// the real book, the keys at the foot. The real ones are shown straight from the graphics card, never copied (stage.js). Over it all lie invisible buttons for the mouse (spines, the two pages, the keys at the foot), and the words
// of the open pages and of the chosen book are in the page as plain text (.bk-page, .bk-label) for screen readers and the checks.
import { keepCanvas } from '../../gfx/keepPictures.js';
import { padKeys } from '../../input/padKeys.js';
import { panelNav, manualKeys, domLoop, menuCodes, menuGlyph, MENU_ACTIONS } from '../hud/menunav.js';
import { onGlyphChange } from '../../input/glyphs.js';
import { normalizeBook, bookTitle } from '../../systems/books.js';
import { PAGE, BOX, bookGeometry, createPaginator, createMeasure } from './layout.js';
import { drawPage, drawBoards, drawCover, drawCoverArt, drawSpine, drawShelf as drawBay, drawFloorShadow, drawLip, spineTitle, carve, CASE } from './draw.js';
import { Pane, grid } from '../handheld/pane.js';
import { C, calm, tone, flat as shade } from '../handheld/style.js';
import { drawText, textWidth, fitText } from '../handheld/letters.js';
import { strip, stripSize } from '../handheld/notices.js';
import { say } from '../handheld/sign.js';

const { W, H, EDGE } = PAGE, CURL = 21;
const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
let heavy = 0; // pictures of a moving book in a row that took over a twentieth of a second. After three the pages turn faster on this computer
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const hash = (s) => { let n = 2166136261; for (let i = 0; i < Math.min(s.length, 400); i++) n = Math.imul(n ^ s.charCodeAt(i), 16777619); return n >>> 0; };
const CSS = `
.bk-root{position:absolute;inset:0;z-index:70;overflow:hidden;pointer-events:auto;user-select:none;-webkit-user-select:none;touch-action:none;cursor:default;background:rgba(28,36,80,.5)}
.bk-pane{position:absolute;pointer-events:none}
.bk-root button{position:absolute;margin:0;padding:0;border:0;opacity:0;cursor:pointer}
.bk-view{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden}`;
function ensureCss() { if (document.getElementById('bk-css')) return; const s = document.createElement('style'); s.id = 'bk-css'; s.textContent = CSS; document.head.append(s); }

// ------------------------------------------------------------------ one book lying open. d: the canvas pixels per unit to draw the pages at
function createBook(book, geo, model = null) { // model: the real book of stage.js, or null to draw it flat
  const cut = createPaginator({ book, measure: createMeasure(book.page), lines: BOX[book.page].lines }), { per, two } = geo, made = new Map();
  let at = 0, turn = null, scale = 1; const has = (d) => (d < 0 ? at > 0 : !!cut.ensure(at + per)), thick = 2 + Math.min(6, book.text.length / 4000);
  function page(i, side, more) { // a page as a picture, kept while it is near
    const key = [i, side, more, scale].join(); let c = made.get(key); if (c) return c; c = document.createElement('canvas'); c.width = Math.ceil(W * scale); c.height = Math.ceil(H * scale); const g = c.getContext('2d'), p = i == null ? null : cut.ensure(i);
    if (g?.scale) { g.scale(scale, scale); drawPage(g, p, i == null ? 0 : i + (cut.titled ? 0 : 1), book.page, side, more); } made.set(key, keepCanvas(c)); if (made.size > 12) made.delete(made.keys().next().value); return c;
  }
  const sheets = new Map(), print = (i, side, k) => { // a page for the real book: only its paper and its words
    const key = [i, side, k].join(); let c = sheets.get(key); if (c) return c; c = document.createElement('canvas'); c.width = Math.ceil(W * k); c.height = Math.ceil(H * k); const g = c.getContext('2d'); g.scale(c.width / W, c.height / H); drawPage(g, i == null ? null : cut.ensure(i), i == null ? 0 : i + (cut.titled ? 0 : 1), book.page, side, 0, true); sheets.set(key, c); if (sheets.size > 12) sheets.delete(sheets.keys().next().value); return c;
  };
  let cover = null; const front = () => { if (cover) return cover; const w = W + EDGE - 5, ht = H + 18, k = 3; cover = document.createElement('canvas'); cover.width = w * k; cover.height = ht * k; const g = cover.getContext('2d'); g.scale(k, k); drawCoverArt(g, book, w, ht); return cover; };
  function real(hover, open, px) { // the same book as a model: what stage.js has to show
    const p = cut.progress(at), k = Math.min(4, px * 2), curl = (d) => (has(d) ? 18 + (hover === (d < 0 ? 'l' : 'r') ? 8 : 0) : 0), right = two ? 1 : 0, o = { book, two, left: 1 + thick * p, right: 1 + thick * (1 - (cut.done && at + per >= cut.pages.length ? 1 : p)), open, cover: front() };
    if (!turn) Object.assign(o, { L: two ? print(at, 'l', k) : null, R: print(at + right, 'r', k), curl: open === 1 ? { l: two ? curl(-1) : 0, r: curl(1) } : null });
    else { const { dir, to } = turn, e = 0.35 * turn.t + 0.65 * ease(turn.t), a = (dir > 0 ? e : 1 - e) * 180, from = dir > 0 ? at : to, next = dir > 0 ? to : at; Object.assign(o, { L: two ? print(from, 'l', k) : null, R: print(next + right, 'r', k), leaf: two || a < 92 ? { a, front: print(from + right, 'r', k), back: two ? print(next, 'l', k) : print(null, 'l', k) } : null }); }
    return o;
  }
  const flat = (g, i, side, more = 0) => g.drawImage(page(i, side, more), side === 'l' ? -W : 0, 0, W, H);
  function leaf(g, c, side, a) { // a sheet standing at the angle a (0 flat on its side .. 90 upright): narrower, a little nearer to the eye, shaded
    const n = 12, q = Math.cos((a * Math.PI) / 180), up = Math.sin((a * Math.PI) / 180), sw = W / n, s = side === 'l' ? -1 : 1, K = c.width / W;
    for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, lift = up * f * f * 13, x = s > 0 ? k * sw * q : -(k + 1) * sw * q, src = s > 0 ? k * sw : W - (k + 1) * sw; g.drawImage(c, src * K, 0, sw * K, c.height, x, -lift, sw * q + 0.6, H + lift * 1.6); }
    g.globalAlpha = 0.3 * up; shade(g, '#24102a', (p) => { p.moveTo(0, 0); p.lineTo(s * W * q, -up * 12); p.lineTo(s * W * q, H + up * 8); p.lineTo(0, H); }); g.globalAlpha = 1;
  }
  const end = () => { if (turn) { at = turn.to; turn = null; } };
  return {
    cut, geo, book, has, get at() { return at; }, get turning() { return !!turn; }, get shown() { return at; }, get turnKey() { return turn ? turn.dir + ':' + turn.t.toFixed(3) : ''; },
    show(i) { turn = null; at = i; }, endTurn: end,
    startTurn(dir, dur) { end(); if (!has(dir)) return false; const to = at + dir * per; if (!dur) at = to; else turn = { dir, to, t: 0, dur }; return true; },
    tick(dt) { if (turn && (turn.t += dt / turn.dur) >= 1) end(); },
    show3d(px, hover, open) { if (model) try { return model.draw(px, real(hover, open, px)); } catch (e) { console.error('[book]', e); model = null; } return null; }, // in the model's own canvas
    // from the spine at 0, 0. px: canvas pixels per unit; hover: the side the mouse is on; open: 0 closed .. 1 lying open
    draw(g, px, hover = '', open = 1) {
      if (model) { try { model.copy(g, px, real(hover, open, px)); return; } catch (e) { console.error('[book]', e); model = null; } } // whatever goes wrong with the model, the book can still be read
      scale = px; const p = cut.progress(at), l = 1 + thick * p, r = 1 + thick * (1 - (cut.done && at + per >= cut.pages.length ? 1 : p)), curl = (d) => (has(d) ? CURL + (hover === (d < 0 ? 'l' : 'r') ? 7 : 0) : 0), right = two ? 1 : 0;
      if (open < 1) { // the cover swings over: first its front, then its inside with the left page on it
        const a = open * 180, q = Math.cos((Math.min(a, 180 - a) * Math.PI) / 180), cw = W + EDGE; drawBoards(g, book, two, 0, r, a > 90 && two ? q : 0); flat(g, at + right, 'r'); g.save();
        if (a <= 90) { g.transform(q, 0, 0, 1, 0, -8); g.transform(1, -0.05 * (1 - q), 0, 1, 0, 0); drawCover(g, book, cw, H + 16); } else if (two) leaf(g, page(at, 'l', 0), 'l', 180 - a); g.restore(); return;
      }
      drawBoards(g, book, two, l, r);
      if (!turn) { if (two) flat(g, at, 'l', curl(-1)); flat(g, at + right, 'r', curl(1)); return; }
      const { dir, to } = turn, e = 0.35 * turn.t + 0.65 * ease(turn.t), a = (dir > 0 ? e : 1 - e) * 180, from = dir > 0 ? at : to, next = dir > 0 ? to : at; // the sheet goes from the right (0) to the left (180)
      if (two) flat(g, from, 'l'); flat(g, next + right, 'r'); g.globalAlpha = 0.22 * Math.cos((Math.min(a, 180 - a) * Math.PI) / 180); shade(g, '#24102a', (c) => c.rect(a < 90 ? 0 : two ? -W : 0, 0, a < 90 || two ? W : 0, H)); g.globalAlpha = 1;
      if (a < 90) leaf(g, page(from + right, 'r', 0), 'r', a); else if (two) leaf(g, page(next, 'l', 0), 'l', 180 - a);
    },
    work(ms) { if (cut.done) return false; const t = performance.now(); while (!cut.done && performance.now() - t < ms) cut.next(); return !cut.done; }, // determinism-ok: ui time slice
    dispose() { turn = null; made.clear(); sheets.clear(); },
  };
}
const words = (p) => (p.kind === 'title' ? [p.title, p.author] : p.chunks.map((c) => c.text));

export function bookPreview(el, book, { spread = 0, stage = null } = {}) {
  if (!hasDom() || !el) return { update() {}, pages: 0, spreads: 0, spread: 0, done: true, goTo() {}, dispose() {} };
  ensureCss(); const geo = bookGeometry(640, 360), canvas = document.createElement('canvas'), view = h('div', 'bk-view', canvas), bw = (W + EDGE) * 2 + 40, bh = H + 56; if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.append(view);
  const real = stage?.() || null, model = real?.open(); let bk = null, timer = 0, dead = false, want = Math.max(0, spread | 0);
  const draw = () => {
    if (!bk || dead) return; el.style.minHeight = el.clientWidth && el.clientHeight < 24 ? (el.clientWidth * bh) / bw + 'px' : el.style.minHeight; const k = Math.min(view.clientWidth / bw, view.clientHeight / bh), r = globalThis.devicePixelRatio || 1; if (!(k > 0)) return;
    canvas.width = Math.ceil(bw * k * r); canvas.height = Math.ceil(bh * k * r); canvas.style.width = canvas.width / r + 'px'; canvas.style.height = canvas.height / r + 'px'; const g = canvas.getContext('2d'); g.setTransform(k * r, 0, 0, k * r, (bw / 2) * k * r, 22 * k * r); bk.draw(g, k * r); view.setAttribute('role', 'img'); view.setAttribute('aria-label', [0, 1].map((i) => bk.cut.pages[bk.at + i]).map((q) => (q ? (q.kind === 'title' ? [q.title, q.author] : q.chunks.map((c) => c.text)).filter(Boolean).join(' ') : '')).join(' ').trim()); keepCanvas(canvas);
  };
  const work = () => { timer = 0; if (!dead && bk?.work(6)) timer = setTimeout(work, 16); else draw(); };
  const go = (s) => { want = Math.max(0, s | 0); let i = want * 2; if (!bk.cut.ensure(i)) i = Math.max(0, (bk.cut.pages.length - 1) >> 1) * 2; bk.show(i); draw(); };
  const update = (b) => { if (dead) return; clearTimeout(timer); timer = 0; bk?.dispose(); bk = createBook(normalizeBook(b || {}), geo, model); go(want); if (bk.work(8)) timer = setTimeout(work, 16); };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(draw) : null; update(book); ro?.observe(el);
  return {
    update, get pages() { return bk ? bk.cut.pages.length : 0; }, get spreads() { return Math.ceil(this.pages / 2); }, get spread() { return bk ? bk.at / 2 : 0; }, get done() { return !bk || bk.cut.done; },
    goTo(s) { if (!dead) go(s); }, dispose() { if (dead) return; dead = true; clearTimeout(timer); ro?.disconnect(); bk?.dispose(); view.remove(); bk = null; real?.dispose(); },
  };
}

// ------------------------------------------------------------------ the reader
const ROW = CASE.bay, TALL = 156, WIDE = { thin: 30, medium: 42, thick: 56 }, PAD = 22, HEX = /^#[0-9a-f]{6}$/i; // PAD: free space at both ends of a shelf
export function openReader(o = {}) {
  if (!hasDom()) return null;
  ensureCss(); const { ctx } = o, given = Array.isArray(o.books) ? o.books : [], books = given.map((b, i) => normalizeBook(b || {}, i)), shelf = o.mode !== 'book', wood = HEX.test(o.style?.wood) ? o.style.wood : '#d39a5c', inner = HEX.test(o.style?.inside) ? o.style.inside : HEX.test(o.style?.wood) ? tone(wood, -0.5) : '#74472a', still = calm(), pull = books.map(() => 0); const models = o.stage?.() || null; let model = models?.open() || null, shown = {}, stage = shelf ? models?.shelf({ wood, inside: inner }) || null : null; // pull: how far each book has come out
  if (!shelf && !books.length) return null;
  const play = (name, pitch = 1, volume = 0.5) => { try { ctx?.audio?.play?.(name, { pitch, volume }); } catch (e) {} };
  let sel = clamp(o.index | 0, 0, Math.max(0, books.length - 1)), view = null, state = shelf ? 'shelf' : 'book', open = 0, want = 0, anchor = null, closed = false, scrollY = 0, scrollTo = 0, S = null, geo, G, gridKey = '', wheelT = 0, hover = '', mouse = null, nudge = 0, clock = 0, foot = null, footKey = '';

  const root = h('div', 'bk-root'), pane = new Pane('bk-pane'), feet = new Pane('bk-pane'), hits = h('div', 'bk-hits'), side = { l: h('button', 'bk-side l'), r: h('button', 'bk-side r') }, label = h('div', 'bk-label hh-text'), text = h('div', 'bk-text hh-text'), keysEl = h('div', 'bk-foot');
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', o.title || (shelf ? 'Bookcase' : bookTitle(books[sel]))); side.l.dataset.act = 'prev'; side.r.dataset.act = 'next'; side.l.ariaLabel = 'Page back'; side.r.ariaLabel = 'Page on';
  for (const m of [stage, model]) if (m) { m.el.classList.add('bk-pane'); m.el.addEventListener('webglcontextrestored', () => { stage?.reset(); shown = {}; pane.redraw(); }); }
  root.append(...(stage ? [stage.el] : []), pane.el, ...(model ? [model.el] : []), feet.el, hits, side.l, side.r, keysEl, label, text);
  const put = (el, x, y, w, ht) => { Object.assign(el.style, { left: G.ox + x * G.u + 'px', top: G.oy + y * G.u + 'px', width: w * G.u + 'px', height: ht * G.u + 'px' }); el.box = [x, y, w, ht]; };

  // ---- shelf
  function buildShelf() { // close up: the case fills the page, the chosen shelf stands in the middle of it
    const inner = Math.round(Math.min(G.W - CASE.side * 2, 860)), x = Math.round((G.W - inner) / 2), wide = books.map((b) => WIDE[b.spine]), rows = [[]], long = (row) => row.reduce((n, i) => n + wide[i] + 2, -2); let used = 0; books.forEach((b, i) => { if (used + wide[i] > Math.min(inner, 640) - PAD * 2) { rows.push([]); used = 0; } rows.at(-1).push(i); used += wide[i] + 2; });
    const base = Math.round(G.H / 2 + CASE.lip * 0.5 + TALL / 2 - 14), left = Math.round((G.W - Math.max(...rows.map(long))) / 2), at = [];
    rows.forEach((row, r) => { let bx = left; for (const i of row) { const tall = Math.round(TALL * (0.86 + ((hash(books[i].id + books[i].title + i) % 1000) / 1000) * 0.14)); at[i] = { x: bx, y: base + r * ROW - tall, w: wide[i], h: tall, r }; bx += wide[i] + 2; } });
    S = { rows, at, x, inner, base, max: (rows.length - 1) * ROW }; stage?.reset();
    hits.replaceChildren(...books.map((b, i) => { const s = h('button', 'bk-spine'); s.dataset.act = 'spine'; s.dataset.i = i; s.ariaLabel = bookTitle(b, i); return s; })); pick(sel, true, true);
  }
  const placeHits = () => { [...hits.children].forEach((s, i) => { const a = S.at[i], y = a.y - scrollY; put(s, a.x, y, a.w, a.h); s.style.display = y + a.h > 8 && y < G.H - 34 ? '' : 'none'; }); };
  const rowOf = (i) => S.at[i]?.r || 0;
  function aim(snap) { scrollTo = clamp(rowOf(sel) * ROW, 0, S.max); if (snap || still) scrollY = scrollTo; placeHits(); }
  function pick(i, follow = true, quiet = false) {
    if (!books.length) { label.textContent = 'Nothing to read here'; return; }
    const moved = i !== sel; sel = i; [...hits.children].forEach((s, k) => s.classList.toggle('bk-on', k === i)); if (follow) aim(quiet); label.textContent = [bookTitle(books[i], i), books[i].author.trim()].filter(Boolean).join(', '); if (moved && !quiet) play('ui_hover', 0.92 + (i % 6) * 0.05, 0.5);
  }
  function drawSign(g, y, k) { // the chosen book's name, cut into the front edge of its shelf
    const b = books[sel], name = b ? bookTitle(b, sel) : 'Nothing to read here', author = b?.author.trim() || '', room = Math.min(S.inner, G.W) - 40;
    const by = author ? fitText(author, room * 0.4, { size: 0.85 }) : '', bw = by ? textWidth(by, { size: 0.85 }) + 14 : 0; let size = 1.3; while (size > 0.9 && textWidth(name, { size }) + bw > room) size -= 0.1;
    const t = fitText(name, room - bw, { size }), tw = textWidth(t, { size }), tx = Math.round((G.W - tw - bw) / 2), ty = Math.round(y + (CASE.lip * k) / 2 - 7.5 * size); carve(g, wood, t, tx, ty, { size, weight: 3.3 }); if (by) carve(g, wood, by, tx + tw + 14, Math.round(ty + 13 * (size - 0.85)), { size: 0.85 });
  }
  const lay = (el, x, y) => Object.assign(el.style, { left: G.ox + x * G.px + 'px', top: G.oy + y * G.px + 'px', width: el.width * G.px + 'px', height: el.height * G.px + 'px', imageRendering: G.sharp ? 'pixelated' : 'auto', display: '' }); // a model's canvas on the picture's own pixels
  function drawShelf(g, px) {
    const eye = Math.round(S.base - TALL - 78), r0 = Math.floor((scrollY - S.base) / ROW) - 1, rows = Array.from({ length: Math.ceil(G.H / ROW) + 3 }, (_, i) => ({ y: S.base + (r0 + i) * ROW - scrollY })), sign = S.base + rowOf(sel) * ROW - scrollY;
    const light = G.W / 2; // the lamp hangs still: then only the books that move are drawn anew. Their neighbours make room
    const seen = S.at.map((a, i) => ({ book: books[i], x: a.x + 4 * ((pull[i - 1] && S.at[i - 1].r === a.r ? pull[i - 1] : 0) - (pull[i + 1] && S.at[i + 1].r === a.r ? pull[i + 1] : 0)), y: a.y - scrollY - pull[i] * 15, w: a.w, h: a.h, out: pull[i], hide: i === sel && !!view })).filter((b) => b.y < G.H + 40 && b.y + b.h > -60).sort((p, q) => p.out - q.out);
    const show = () => { try { return stage?.draw(px, { W: G.W, H: G.H, x: S.x, inner: S.inner, rows, books: seen, lip: CASE.lip, eye, light }); } catch (e) { console.error('[bookcase]', e); stage.el.remove(); stage = null; return null; } }, c = show(); // whatever goes wrong with the models, the books can still be read
    if (c) { // the letters lie over the picture, on the page's own pixels, so they stay crisp
      lay(c, 0, 0); if (!view) { const [, y, k] = stage.at(0, sign, 12); drawSign(g, y, k); }
      for (const b of seen) { if (b.hide) continue; const [x, y, k] = stage.at(b.x, b.y, b.out * stage.OUT); g.save(); g.translate(x, y); g.scale(k, k); spineTitle(g, b.book, b.w, b.h); g.restore(); }
      return;
    }
    shade(g, tone(wood, -0.2), (c) => c.rect(0, 0, G.W, G.H)); for (const { y } of rows) { drawBay(g, wood, inner, S.x, y, S.inner); drawLip(g, wood, S.x, y, S.inner); }
    for (const b of seen) { if (b.hide) continue; drawFloorShadow(g, b.x, b.y + b.h + b.out * 15, b.w, b.out); g.save(); g.translate(b.x, b.y); drawSpine(g, b.book, b.w, b.h, b.out); g.restore(); }
    if (!view) drawSign(g, sign, 1);
  }

  // ---- book
  function openBook(i) {
    sel = i; view?.dispose(); view = createBook(books[i], geo, model); view.show(0); anchor = null; state = 'book'; want = 1; open = still ? 1 : 0; play('ui_open', 0.95, 0.5); play('whoosh', 1.25, 0.3); tell(); hints(); try { o.onOpenBook?.(given[i], i); } catch (e) { console.error('[book reader]', e); }
  }
  function tell() { // the open pages in words, and the pages to click
    const on = state === 'book' && view; side.l.style.display = side.r.style.display = on ? '' : 'none'; hits.style.display = on ? 'none' : ''; if (!on) { text.replaceChildren(); return; }
    const list = []; for (let k = 0; k < geo.per; k++) { const p = view.cut.ensure(view.at + k); if (p) { const e = h('div', 'bk-page', ...words(p).map((t) => h('div', '', t))); e.dataset.page = view.at + k; list.push(e); } } text.replaceChildren(...list);
    const k = geo.k, y = geo.y * k; put(side.l, geo.two ? (geo.x - W) * k : geo.x * k, y, (geo.two ? W : W * 0.32) * k, H * k); put(side.r, geo.two ? geo.x * k : (geo.x + W * 0.32) * k, y, (geo.two ? W : W * 0.68) * k, H * k);
  }
  function shut() { if (!view || want === 0) return; view.endTurn(); want = 0; play('ui_back', 0.9, 0.5); hints(); if (still) { open = 0; stowed(); } } // back to its shelf, or away
  function stowed() { view.dispose(); view = null; if (!shelf) { close(); return; } state = 'shelf'; play('furniture_place', 1.3, 0.35); tell(); hints(); }
  function turnPage(d, repeat) {
    if (!view || want === 0) return; open = 1; const busy = view.turning; view.endTurn();
    if (view.startTurn(d, still ? 0 : repeat ? 0.17 : busy || heavy > 2 ? 0.3 : 0.5)) { anchor = view.cut.pages[view.at + d * (still ? 0 : geo.per)]?.pos || null; play('ui_page', 0.92 + (view.at % 5) * 0.04, 0.7); if (still) tell(); return; }
    if (!repeat) { play('ui_error', 1.2, 0.18); if (!still) nudge = d * 0.2; }
  }
  function hints() { // the keys at the foot, the ones a hand is on: each can be clicked
    const reading = (state === 'book' && want === 1) || !shelf, key = (...a) => a.map((x) => ({ t: menuGlyph(x), fx: 'key', key: { label: menuGlyph(x) } })), item = (keys, word, act) => ({ words: say([...keys.flatMap((k, i) => (i ? [{ t: ' ' }, k] : [k])), { t: ' ' + word }], 1e4, { color: C.ink }), act, word });
    const list = reading ? [item(key('left', 'right'), 'Turn', ''), item(key('back'), shelf ? 'Back' : 'Close', 'back')] : [books.length ? item(key('confirm'), 'Read', 'read') : null, item(key('back'), 'Leave', 'back')].filter(Boolean);
    const size = stripSize(list.map((i) => i.words)), low = reading && geo.low, x = Math.round(low ? G.W - size.w - 6 : (G.W - size.w) / 2), y = Math.round(G.H - size.h - 1); foot = { list, size, x, y }; footKey = [reading, menuGlyph('confirm'), menuGlyph('back'), menuGlyph('left')].join();
    keysEl.replaceChildren(...list.map((it, i) => { const b = h('button', 'bk-key', it.word); if (it.act) b.dataset.act = it.act; else b.disabled = true; put(b, x + 6 + size.at[i][0], y, it.words.w + 8, size.h); return b; }));
  }
  function layout() {
    G = grid(); gridKey = G.key; geo = bookGeometry(G.W, G.H, G.u); for (const p of [pane, feet]) Object.assign(p.el.style, { left: G.ox + 'px', top: G.oy + 'px' }); shown = {}; if (shelf) buildShelf();
    if (view) { const b = view.book; view.dispose(); view = createBook(b, geo, model); let i = view.cut.indexOf(anchor); i -= i % geo.per; view.show(i); open = want ? 1 : 0; } tell(); hints();
  }
  const back = () => { if (state === 'book') shut(); else { play('ui_back', 0.85, 0.5); close(); } };
  function paint() {
    const rise = shelf || !view ? 0.4 : 0.25, lift = view ? 1 - ease(open / rise) : 0, q = view ? ease((open - rise) / (1 - rise)) : 0, shake = nudge ? Math.round(Math.sin(nudge * 40) * 3) : 0;
    const k = geo.k, bx = geo.x + shake - (geo.two ? Math.round((W / 2) * (1 - q)) : 0), by = geo.y + Math.round((lift * G.H) / k), look = view ? [view.book.id, view.at, view.turnKey, q.toFixed(3), view.cut.done, hover].join() : '';
    if (model) { // moving the book across the screen costs nothing: only a book that changes is drawn
      if (!view) model.el.style.display = 'none'; else { const at = [bx, by].join(); if (look !== shown.look) { const s = view.show3d(G.K * k, hover, q); if (!s) { model.el.remove(); model = null; } else shown = { look }; } if (model && at !== shown.at) { shown.at = at; lay(model.el, Math.round((bx - W - model.M) * k * G.K), Math.round((by - model.M) * k * G.K)); } }
    }
    pane.draw(G.W, G.H, [state, sel, scrollY, pull.map((p) => p.toFixed(2)).join(), view ? [Math.min(1, open * 2.5).toFixed(3), model ? '' : [look, bx, by].join()].join() : ''].join('|'), (g, Q) => {
      if (shelf) { drawShelf(g, Q.K); if (view) { g.globalAlpha = 0.55 * ease(open * 2.5); shade(g, '#24305a', (c) => c.rect(0, 0, G.W, G.H)); g.globalAlpha = 1; } }
      if (view && !model) { g.save(); g.scale(k, k); g.translate(bx, by); view.draw(g, Q.K * k, hover, q); g.restore(); }
    });
    feet.draw(G.W, G.H, footKey, (g) => { g.translate(foot.x, foot.y); strip(g, foot.list.map((i) => i.words), foot.size); });
  }

  // ---- input
  const keys = manualKeys(), nav = panelNav({ keys, id: 'book-reader', pause: true, el: root }), codes = new Set(MENU_ACTIONS.flatMap((a) => menuCodes(a)));
  const onKey = (e) => { if (codes.has(e.code)) { e.preventDefault(); if (!e.repeat) keys.feed(e.code, e.type === 'keydown'); } e.stopPropagation(); e.stopImmediatePropagation(); };
  const onBlur = () => keys.clear(), pad = padKeys((c, on) => keys.feed(c, on), { 9: 'Escape' }); // a controller: A or X to read, B or Start to go back
  function steer(k) {
    if (k.back) { back(); return; }
    if (state === 'book') { const d = k.dx || (k.tabNext ? 1 : k.tabPrev ? -1 : k.confirm ? 1 : 0); if (d) turnPage(d, k.rx && !!k.dx); return; }
    if (!books.length) return; const n = books.length, rows = S.rows; if (k.confirm) { openBook(sel); return; }
    const d = k.dx || (k.tabNext ? 1 : k.tabPrev ? -1 : 0); if (d) { const j = sel + d; pick(k.rx && k.dx ? clamp(j, 0, n - 1) : (j + n) % n); return; }
    if (k.dy && rows.length > 1) { const r = rowOf(sel), rr = k.ry ? clamp(r + k.dy, 0, rows.length - 1) : (r + k.dy + rows.length) % rows.length, mid = (i) => S.at[i].x + S.at[i].w / 2, x = mid(sel); if (rr !== r) pick(rows[rr].reduce((a, b) => (Math.abs(mid(b) - x) < Math.abs(mid(a) - x) ? b : a))); }
  }
  const actOf = (e) => e.target.closest?.('[data-act]'), unit = (e) => { const r = root.getBoundingClientRect(); return [(e.clientX - r.left - G.ox) / G.u, (e.clientY - r.top - G.oy) / G.u]; };
  const onClick = (e) => {
    e.stopPropagation(); const t = actOf(e), a = t?.dataset.act;
    if (a === 'back') back(); else if (a === 'read') { if (state === 'shelf') openBook(sel); } else if (a === 'prev') turnPage(-1); else if (a === 'next') turnPage(1);
    else if (a === 'spine') { if (state === 'shelf') { pick(+t.dataset.i, false); openBook(sel); } }
    else { const [x, y] = unit(e), k = geo.k, f = keysEl.contains(e.target); if (f) return; if (state === 'book' ? x < (geo.x - (geo.two ? W : 0) - EDGE) * k || x > (geo.x + W + EDGE) * k || y < (geo.y - 8) * k || y > (geo.y + H + 8) * k : x < S.x || x > S.x + S.inner) back(); }
  };
  const onMove = (e) => {
    if (mouse && Math.abs(e.clientX - mouse[0]) + Math.abs(e.clientY - mouse[1]) <= 4) return; const first = !mouse; mouse = [e.clientX, e.clientY]; const t = actOf(e), a = t?.dataset.act;
    if (state === 'shelf') { hover = ''; if (a === 'spine' && !first && +t.dataset.i !== sel) pick(+t.dataset.i, false); return; } hover = a === 'next' ? 'r' : a === 'prev' ? 'l' : '';
  };
  const onWheel = (e) => { e.preventDefault(); e.stopPropagation(); if (state === 'shelf') { if (wheelT <= 0 && Math.abs(e.deltaY) > 4) { wheelT = 0.12; scrollTo = clamp(scrollTo + Math.sign(e.deltaY) * ROW, 0, S.max); } } else if (wheelT <= 0 && Math.abs(e.deltaY) > 4) { wheelT = 0.24; turnPage(Math.sign(e.deltaY)); } };
  const hold = (e) => { e.stopPropagation(); if (e.type === 'mousedown') e.preventDefault(); }, noMenu = (e) => { e.preventDefault(); e.stopPropagation(); };

  // ---- every frame
  let told = 0, clocked = 0, moved = false;
  function tick(dt) {
    const now = performance.now(), real = dt < 0.1 ? dt : Math.max(dt, Math.min(0.6, (now - clocked) / 1000)), was = view && moved; clocked = now; // the menus' clock stops at a tenth of a second a picture: a slow computer would turn the pages in slow motion, and seem deaf to the keys
    if (closed) return; if (!nav.isOpen) { close(); return; } // the world was torn down under us
    if (grid().key !== gridKey) { view?.endTurn(); layout(); }
    clock += dt; wheelT -= dt; for (let i = 0; i < pull.length; i++) { const to = i === sel ? 1 : 0; pull[i] = still || Math.abs(to - pull[i]) < 0.01 ? to : pull[i] + (to - pull[i]) * (1 - Math.exp(-dt * 16)); } if (nudge) { nudge = Math.sign(nudge) * Math.max(0, Math.abs(nudge) - dt); if (Math.abs(nudge) < 0.01) nudge = 0; } pad.poll(); steer(nav.update(dt)); if (closed) return;
    if (scrollTo !== scrollY) { const d = scrollTo - scrollY; scrollY += Math.sign(d) * Math.max(1, Math.min(Math.abs(d), Math.round(Math.abs(d) * Math.min(1, dt * 13)))); placeHits(); }
    if (was && heavy < 3) heavy = real > 0.05 ? heavy + 1 : 0; const step = was ? real : Math.min(dt, 0.02); moved = !!view && (open !== want || view.turning); // the first picture of a move shows its beginning
    if (view && open !== want) { open = want ? Math.min(1, open + step / (shelf ? 0.8 : 0.6)) : Math.max(0, open - step / 0.45); if (!open && !want) stowed(); if (closed) return; }
    if (view) { view.tick(step); if (view.at !== told) { told = view.at; tell(); } if (!view.turning && open === want) view.work(5); }
    paint();
  }
  let loop = null; const offGlyphs = onGlyphChange(() => { if (!closed) hints(); });
  function close() {
    if (closed) return; closed = true; loop?.stop(); offGlyphs();
    globalThis.removeEventListener('keydown', onKey, true); globalThis.removeEventListener('keyup', onKey, true); globalThis.removeEventListener('blur', onBlur);
    try { nav.dispose(); } catch (e) {} keys.clear(); view?.dispose(); view = null; models?.dispose(); root.remove(); try { o.onClose?.(); } catch (e) { console.error('[book reader]', e); }
  }
  (document.getElementById('ui') || document.body).appendChild(root);
  globalThis.addEventListener('keydown', onKey, true); globalThis.addEventListener('keyup', onKey, true); globalThis.addEventListener('blur', onBlur);
  root.addEventListener('click', onClick); root.addEventListener('mousemove', onMove); root.addEventListener('wheel', onWheel, { passive: false }); root.addEventListener('pointerdown', hold); root.addEventListener('mousedown', hold); root.addEventListener('contextmenu', noMenu);
  nav.open(); layout(); if (!shelf) openBook(sel); else play('ui_open', 1, 0.5); paint();
  loop = domLoop(tick);
  return { close, get isOpen() { return !closed; }, el: root, covers: shelf, __qa: { get stage() { return stage; }, again() { stage?.reset(); pane.redraw(); paint(); }, get view() { return view; }, get state() { return state; }, get sel() { return sel; }, get open() { return open; }, get shelf() { return S; }, get scroll() { return scrollY; }, get geo() { return geo; } } };
}
