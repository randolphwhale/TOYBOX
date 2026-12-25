// Readable books: page geometry, laying out text and cutting it into pages. Kept apart from the drawing (draw.js) so it can be tested alone.
// Everything is in units of one picture pixel (ui/handheld/pane.js). A page has the same size and the same text on every screen, so a maker's
// pages break in the same places for everybody; a small screen shows one page at a time, or the book a little smaller.
//
//   PAGE, BOX[style]                          the page and its text box: { top, outer, inner, width, lines, pitch, size }
//   bookGeometry(w, h, u) -> { two, per, k, W, H, x, y }     for a screen of w x h units: k = how much smaller, x = the spine, y = top of the pages
//   createPaginator({ book, measure, lines }) -> cuts a book into pages, one page per next() call, so 200,000 characters never block:
//       pages    [{ kind: 'title' | 'text', size?, chunks, pos }]       pos = { b, o } (block, character) where the page starts
//       done     every page is known ; next() -> page | null ; ensure(i) -> page | null ; indexOf(pos) -> page index (pages on demand)
//       progress(i) -> 0..1 how far into the text page i starts (known before the last page is)
//     A chunk is a piece of one block: { type: 'heading' | 'para', b, start, end, text, cont, first, book, rtl }. The chunks of all
//     pages joined together are exactly the text of the blocks: nothing is dropped, trimmed or repeated.
//   layPage(chunks, style) -> { items, tiles, i, o }   where every letter stands: chunks 0..i-1 fit on the page, and o characters of chunk i.
//       items { t, x, y, size, role: 'text' | 'head' | 'mark', type } (type: written with the system's font), tiles { x, y, n, letter, quote }
//   layTitle(title, author, size) -> { items, h, broken, rule }           createMeasure(style) -> the measure for createPaginator
import { bookBlocks } from '../../systems/books.js';
import { textWidth, typeWidth } from '../handheld/letters.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const PAGE = { W: 250, H: 286, EDGE: 12 }; // EDGE: the cover and the edges of the other pages around it
const box = (top, outer, inner, lines, pitch = 15) => ({ top, outer, inner, lines, pitch, size: 0.8, width: PAGE.W - outer - inner });
export const BOX = { old: box(26, 25, 22, 15), fancy: box(28, 34, 24, 14), modern: box(30, 24, 24, 15) };
export function bookGeometry(w, h, u = 1) { // u: screen pixels per unit; below 1 (a narrow window in Console) one larger page is better than two tiny ones
  const two = u >= 0.9 && w >= PAGE.W * 2 + PAGE.EDGE * 2 + 4, foot = h >= 334 ? 34 : 8, wide = (two ? PAGE.W * 2 : PAGE.W) + PAGE.EDGE * 2, k = Math.min(Math.max(1, 1 / u), (h - foot - 8) / (PAGE.H + 18), (w - 6) / wide), y = Math.round(((h - foot) / k - PAGE.H) / 2);
  return { w, h, two, per: two ? 2 : 1, k, W: PAGE.W, H: PAGE.H, x: Math.round(two ? w / k / 2 : foot < 20 ? Math.max(PAGE.EDGE + 2, Math.min((w / k - PAGE.W) / 2, w / k - PAGE.W - PAGE.EDGE - 168 / k)) : (w / k - PAGE.W) / 2), y: Math.max(8, y), low: foot < 20 };
}

// ------------------------------------------------------------------ text helpers
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const LETTER = /\p{L}/u;
const isRtl = (t) => RTL.test(LETTER.exec(t)?.[0] || '');
const JOINS = /[\p{M}\u200d\ufe0f\udc00-\udfff\u{1f3fb}-\u{1f3ff}]/u;
let seg; const segmenter = () => { if (seg === undefined) { try { seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' }); } catch (e) { seg = null; } } return seg; };
export function graphemes(t) { const s = segmenter(); return s ? Array.from(s.segment(t), (x) => x.segment) : Array.from(t); }
// never cut inside one drawn character (surrogate pairs, accents, joined emoji): the nearest safe place at or before o
export function safeCut(text, o) {
  if (o <= 0 || o >= text.length) return clamp(o, 0, text.length);
  if (!JOINS.test(text[o]) && !JOINS.test(text.slice(o, o + 2)) && text[o - 1] !== '\u200d') return o;
  let from = Math.max(0, o - 48); while (from > 0 && /[\udc00-\udfff\p{M}\u200d\ufe0f]/u.test(text[from])) from--;
  let at = from; for (const g of graphemes(text.slice(from, o + 48))) { if (at + g.length > o) return at; at += g.length; }
  return o;
}
// the letter that gets painted: opening quotes or brackets stay with their letter, then any one character whatever its script
export function splitInitial(text) {
  const m = /^(\s*)((?:["'\u201c\u2018\u201d\u2019\u201e\u201a\u00ab\u2039\u00bf\u00a1([{\u300c\u300e\u3010\u300a\u3008](?=\S)){0,3})/u.exec(text);
  const lead = m[1], quote = m[2]; const rest = text.slice(lead.length + quote.length);
  let g = graphemes(rest.slice(0, 64))[0] || ''; if (!g.trim()) g = '';
  const after = rest.slice(g.length); const space = /^[^\S\n]*/.exec(after)[0];
  return { lead, quote, letter: g, space, rest: after.slice(space.length) };
}

// ------------------------------------------------------------------ pagination
export function createPaginator({ book, measure, lines = 18 }) {
  const title = (book.title || '').trim(), author = (book.author || '').trim();
  let blocks = bookBlocks(book.text); const pages = [];
  if (title) {
    const size = measure.title(title, author);
    if (size) pages.push({ kind: 'title', size, title, author, chunks: [], pos: { b: -1, o: 0 } });
    else blocks = [{ type: 'heading', text: title }, author && { type: 'para', text: author }, blocks.length && { type: 'break' }, ...blocks].filter(Boolean); // a title longer than a page simply runs on
  }
  const offs = []; let total = 0; for (const b of blocks) { offs.push(total); total += (b.text || '').length; }
  const rtl = blocks.map((b) => (b.text ? isRtl(b.text) : false));
  const opener = blocks.findIndex((b) => b.type === 'para' && b.first);
  let b = 0, o = 0, cap = 900, done = false;
  const chunk = (i, start, end) => ({ type: blocks[i].type, b: i, start, end, text: blocks[i].text.slice(start, end), cont: start > 0, first: !!blocks[i].first && start === 0, book: i === opener && start === 0, rtl: rtl[i] });
  const finish = () => { done = true; if (!pages.length) pages.push({ kind: 'text', chunks: [], pos: { b: 0, o: 0 } }); return null; };

  function next() {
    if (done) return null;
    while (b < blocks.length && (blocks[b].type === 'break' || (blocks[b].type === 'heading' && !blocks[b].text))) { b++; o = 0; }
    if (b >= blocks.length) return finish();
    const pos = { b, o }; let list, fit, stop;
    for (;;) { // lay out a little more than a page; take a bigger bite when all of it fitted
      list = []; let n = 0, i = b, at = o; stop = true;
      for (; i < blocks.length && blocks[i].type !== 'break'; i++, at = 0) {
        if (n >= cap || list.length > lines + 1) { stop = false; break; }
        const len = blocks[i].text.length, end = Math.min(len, at + cap - n);
        list.push(chunk(i, at, end)); n += end - at; if (end < len) { stop = false; break; }
      }
      fit = measure.page(list);
      if (fit.i < list.length || stop) break;
      cap *= 2;
    }
    let { i, o: cut } = fit;
    if (i < list.length) cut = safeCut(list[i].text, cut);
    const whole = i >= list.length;
    if (!whole && !cut) while (i > 1 && list[i - 1].type === 'heading') i--; // a heading never sits alone at the foot of a page
    if (!whole && i === 0 && !cut) { const c = list[0]; cut = (graphemes(c.text.slice(0, 64))[0] || c.text).length; } // always move on
    const out = list.slice(0, i);
    if (!whole && cut) { const c = list[i]; out.push(chunk(c.b, c.start, c.start + cut)); }
    const last = out[out.length - 1];
    if (last.end >= blocks[last.b].text.length) { b = last.b + 1; o = 0; } else { b = last.b; o = last.end; }
    let used = 0; for (const c of out) used += c.end - c.start;
    if (!whole) cap = clamp(Math.round(used * 1.35) + 120, 240, 8000);
    const page = { kind: 'text', chunks: out, pos }; pages.push(page);
    while (b < blocks.length && blocks[b].type === 'break') { b++; o = 0; }
    if (b >= blocks.length) finish();
    return page;
  }
  const before = (p, q) => p.b < q.b || (p.b === q.b && p.o <= q.o);
  const ensure = (i) => { while (pages.length <= i && !done) next(); return pages[i] || null; };
  if (!blocks.length) finish();
  return {
    pages, blocks, next, ensure, titled: pages[0]?.kind === 'title', get done() { return done; },
    indexOf(pos) {
      if (!pos) return 0;
      while (!done && (!pages.length || before(pages[pages.length - 1].pos, pos))) next();
      let lo = 0, hi = pages.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (before(pages[m].pos, pos)) lo = m; else hi = m - 1; }
      return lo;
    },
    progress(i) { const p = pages[i]; if (!p) return 1; if (!total || p.pos.b < 0) return 0; return clamp((offs[p.pos.b] + p.pos.o) / total, 0, 1); },
  };
}

// ------------------------------------------------------------------ the text of a page
const widths = new Map(); // of a letter at size 1, with the gap after it
const wide = (c) => { let w = widths.get(c); if (w === undefined) { if (widths.size > 4000) widths.clear(); widths.set(c, w = textWidth(c) + 1); } return w; };
const ALONE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Extended_Pictographic}\u3000-\u303f\uff00-\uffef]/u, CLINGS = /^[\u3001\u3002\uff0c\uff0e\uff01\uff1f\u300d\u300f\uff09\u2026]/;
const plain = /^[\x20-\x7e\u2018-\u201d\u2013\u2014]*$/;
// breaks a text into lines. room(line) -> [from, to]; stop: no more lines than this are wanted. Returns { items, lines, broken }; an item knows its line and its place (n) in the text
export function run(text, size, room, { rtl = false, stop = 1e9, first = 0 } = {}) {
  const items = []; let line = 0, [x0, x1] = room(0), x = x0 + first, gap = 0, broken = false, any = false;
  const next = () => { line++; [x0, x1] = room(line); x = x0; gap = 0; any = false; };
  const put = (t, n, w, type) => { items.push({ t, n, line, x: rtl ? x0 + x1 - x - w : x, size, ...(type ? { type } : {}) }); x += w; any = true; };
  const word = (t, n) => {
    if (rtl) { const w = typeWidth(t) * size; if (any && x + gap + w > x1) next(); else if (any) x += gap; gap = 0; if (w <= x1 - x0) { put(t, n, w, true); return; } } // letters that join are written whole
    const list = plain.test(t) ? t : graphemes(t); let w = 0; if (!rtl) { for (let i = 0; i < list.length && w <= x1 - x0; i++) w += wide(list[i]) * size; if (any && x + gap + w - size > x1) next(); else if (any) x += gap; gap = 0; }
    for (const c of list) { if (line >= stop) return; const cw = wide(c) * size; if (any && x + cw - size > x1) { next(); broken = true; } put(c, n, cw, rtl); n += c.length; }
  };
  for (const m of text.matchAll(/\n|[^\S\n]+|\S+/g)) {
    if (line >= stop) break; const t = m[0], n = m.index;
    if (t === '\n') { next(); continue; } if (!t.trim()) { gap += [...t].length * 6.5 * size; if (!any) { x += gap - 6.5 * size; gap = 0; } continue; }
    if (rtl || !ALONE.test(t)) { word(t, n); continue; }
    let from = 0, cur = ''; const flush = (at) => { if (cur) word(cur, n + from); from = at; cur = ''; }; let at = 0; // in these scripts a line may break after any letter
    for (const c of graphemes(t)) { if (cur && (ALONE.test(c) || ALONE.test(cur)) && !CLINGS.test(c)) flush(at); cur += c; at += c.length; } flush(at);
  }
  return { items, lines: line + 1, broken };
}
const HEAD = 1.1, HEAD_PITCH = 20;
export function layPage(chunks, style) {
  const B = BOX[style], W = B.width, H = B.lines * B.pitch, items = [], tiles = []; let y = 0, prev = null;
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i], head = c.type === 'heading', top = y; if (head) y += y ? 9 : 2; else if (style === 'modern' && prev === 'para' && !c.cont) y += 6;
    const pitch = head ? HEAD_PITCH : B.pitch, size = head ? HEAD : B.size; let text = c.text, base = 0, tile = null, first = 0;
    if (!head && style === 'fancy' && c.first && !c.rtl) { const s = splitInitial(c.text); if (s.letter || s.quote) { const n = c.book ? 4 : 3; if (y + n * pitch > H) return { items, tiles, i, o: 0 }; tile = { x: 0, y, n: n * pitch - 3, letter: s.letter || s.quote, quote: s.letter ? s.quote : '', rows: n, book: c.book }; tiles.push(tile); text = s.rest; base = c.text.length - text.length; } }
    if (!head && !tile && !c.cont && !c.first && style !== 'modern') first = style === 'fancy' ? 12 : 14;
    const r = run(text, size, (l) => (tile && l < tile.rows ? [tile.n + 7, W] : [0, W]), { rtl: c.rtl, first, stop: Math.ceil((H - y) / pitch) + 1 });
    if (first && style === 'fancy' && y + pitch <= H) items.push({ t: '\u2022', x: c.rtl ? W - 8 : 1, y: y + 1, size: 1.1, role: 'mark' });
    const end = [], centred = head && style !== 'modern'; if (centred) for (const it of r.items) { const e = (end[it.line] ??= [1e9, 0]); e[0] = Math.min(e[0], it.x); e[1] = Math.max(e[1], it.x + (it.type ? typeWidth(it.t) : wide(it.t)) * size); }
    for (const it of r.items) {
      const at = y + it.line * pitch; if (at + pitch > H + 1) return { items, tiles, i, o: it.line || base ? base + it.n : 0, y: top };
      items.push({ ...it, x: it.x + (centred ? (W - end[it.line][0] - end[it.line][1]) / 2 : 0), y: at, role: head ? 'head' : 'text' });
    }
    y += Math.max(r.lines, tile?.rows || 0) * pitch; if (head) y += 7; prev = c.type; if (y > H + pitch && i + 1 < chunks.length) return { items, tiles, i: i + 1, o: 0 };
  }
  return { items, tiles, i: chunks.length, o: 0 };
}
export function layTitle(title, author, size, style) {
  const W = BOX[style].width, items = [], add = (text, z, y, role) => {
    const rtl = isRtl(text), pitch = Math.round(z * 18), tight = (w) => run(text, z, () => [0, w], { rtl }), full = tight(W); let w = W; if (full.lines > 1 && !full.broken) while (w > W * 0.5 && tight(w - 8).lines === full.lines && !tight(w - 8).broken) w -= 8; // lines of about the same length
    const r = tight(w), end = []; for (const it of r.items) { const e = (end[it.line] ??= [1e9, 0]); e[0] = Math.min(e[0], it.x); e[1] = Math.max(e[1], it.x + (it.type ? typeWidth(it.t) : wide(it.t)) * z); }
    for (const it of r.items) items.push({ ...it, x: it.x + (style === 'modern' ? 0 : (W - end[it.line][0] - end[it.line][1]) / 2), y: y + it.line * pitch, role }); return { h: r.lines * pitch, broken: r.broken };
  };
  const a = add(title, size, 0, 'title'), b = author ? add(author, 0.95, a.h + 26, 'text') : { h: 0 }; return { items, h: a.h + 26 + b.h, rule: a.h + 9, broken: a.broken };
}
export function createMeasure(style) {
  const B = BOX[style], room = B.lines * B.pitch;
  return {
    page: (chunks) => layPage(chunks, style),
    title(title, author) { const long = Math.max(...title.split(/\s+/).map((w) => w.length)) > 40; for (let s = 2.4; s >= 1; s -= 0.2) { const t = layTitle(title, author, s, style); if (t.h <= room && (s < 1.2 || long || !t.broken)) return +s.toFixed(1); } return 0; },
  };
}
