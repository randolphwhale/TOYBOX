// Readable books: page geometry and pagination. Kept apart from the drawing (reader.js) so it can be tested on its own.
//
//   bookGeometry(w, h) -> sizes in px for a w x h screen: one page or two, page size, body font, text box per page style;
//       z = how much larger the whole book is drawn (all other sizes, w and h too, are before that)
//   createPaginator({ book, measure, lines }) -> cuts a book into pages, one page per next() call, so 200,000 characters never block:
//       pages    [{ kind: 'title' | 'text', size?, chunks, pos }]       pos = { b, o } (block, character) where the page starts
//       done     every page is known ; next() -> page | null ; ensure(i) -> page | null ; indexOf(pos) -> page index (pages on demand)
//       progress(i) -> 0..1 how far into the text page i starts (known before the last page is)
//     A chunk is a piece of one block: { type: 'heading' | 'para', b, start, end, text, cont, first, book, rtl }. The chunks of all
//     pages joined together are exactly the text of the blocks: nothing is dropped, trimmed or repeated.
//   createDomMeasure(doc, geo, style) -> the measure used in the browser; any object with page(chunks) and title(title, author) works
//       page(chunks) -> { i, o }   chunks 0..i-1 fit on one page, and o characters of chunk i
//       title(title, author) -> font size in px for the title page, or 0 when even the smallest does not fit
//   fillBody(el, chunks, geo) / fillTitle(el, title, author, size)   build the text of a page (text nodes only, never HTML). The
//       measure and the visible page share them and TEXT_CSS, so what was measured is what is drawn.
import { bookBlocks } from '../../systems/books.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// margins as a part of the page: top, bottom (of its height), outer, inner (of its width); lh = line height in font sizes
const BOX = {
  old: { top: 0.085, bottom: 0.115, outer: 0.115, inner: 0.12, lh: 1.5 },
  fancy: { top: 0.105, bottom: 0.125, outer: 0.152, inner: 0.125, lh: 1.5 },
  modern: { top: 0.12, bottom: 0.14, outer: 0.14, inner: 0.145, lh: 1.56 },
};
export function bookGeometry(w, h) {
  w = Math.max(240, w || 1280); h = Math.max(240, h || 720);
  const two = w >= 700 && w >= h, z = Math.min(w / 1280, h / 720);
  if (two && z >= 0.8 && (w !== 1280 || h !== 720)) { // wide screens draw the 1280 x 720 book larger, so a maker's pages break in the same places for everybody
    const g = bookGeometry(1280, 720), gw = w / z, gh = h / z; return { ...g, w: gw, h: gh, z, cx: gw / 2, cy: g.top + (gh - g.top - g.foot) / 2 };
  }
  const s = clamp(z, 0.5, 4);
  const top = Math.round((two ? 16 : 14) * Math.max(s, 0.7)), foot = Math.round(two ? 62 * clamp(s, 0.8, 2) : 118 * clamp(s, 0.8, 1.4));
  const coverH = h - top - foot; let W, H;
  if (two) { H = coverH / 1.05; W = Math.min(H * 0.84, (w - 268 * clamp(s, 0.6, 2)) / 2); H = Math.min(H, W / 0.72); }
  else { H = coverH / 1.05; W = Math.min(w * 0.86, H * 0.84); H = Math.min(H, W * 1.62); }
  W = Math.floor(W); H = Math.round(H);
  const font = +Math.max(two ? 15 : 16, Math.min(H * 0.032, W * 0.0475)).toFixed(2);
  const box = {};
  for (const k in BOX) {
    const b = BOX[k], lh = +(font * b.lh).toFixed(2), room = H * (1 - b.top - b.bottom), lines = Math.max(4, Math.floor(room / lh));
    box[k] = { lh, lines, width: +(W * (1 - b.outer - b.inner)).toFixed(2), height: lines * lh, top: Math.round(H * b.top + Math.max(0, room - lines * lh) / 2), inner: Math.round(W * b.inner) };
  }
  return { w, h, z: 1, two, per: two ? 2 : 1, W, H, font, box, u: H / 612, top, foot, cx: w / 2, cy: top + coverH / 2 };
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
export const FONTS = {
  old: '"Hoefler Text","Baskerville","Baskerville Old Face","Garamond","Times New Roman","Liberation Serif","Songti SC","SimSun","Yu Mincho",serif',
  fancy: '"Palatino Linotype","Palatino","Book Antiqua","URW Palladio L","P052","Bitstream Charter","Charter","Georgia","Songti SC","SimSun","Yu Mincho",serif',
  modern: '"Avenir Next","Seravek","Segoe UI","Inter","Helvetica Neue","Roboto","Noto Sans","Liberation Sans",sans-serif',
};
export const TEXT_CSS = `
.bk-body,.bk-tpage{position:absolute;box-sizing:border-box;margin:0;padding:0;font-family:var(--bk-ff);font-size:var(--bk-f);line-height:var(--bk-lh);font-weight:400;font-style:normal;font-variant:normal;letter-spacing:0;word-spacing:0;text-transform:none;text-indent:0;text-align:start;text-shadow:none;direction:ltr;color:var(--bk-ink);white-space:pre-wrap;overflow-wrap:anywhere;word-break:normal;hyphens:manual;line-break:auto;text-wrap:wrap;tab-size:2;font-kerning:normal;-webkit-text-size-adjust:none;text-size-adjust:none}
.bk-body *,.bk-tpage *{box-sizing:border-box}
.bk-p,.bk-h{display:block;margin:0;padding:0}
.bk-old .bk-p{text-indent:1.4em}.bk-old .bk-p.bk-cont,.bk-old .bk-p.bk-first{text-indent:0}
.bk-old .bk-p.bk-first::first-line{font-variant-caps:small-caps;letter-spacing:.045em}
.bk-fancy .bk-p:not(.bk-cont):not(.bk-first)::before{content:'\\00b6';color:var(--bk-rub);margin-inline-end:.28em;font-size:.92em;line-height:0}
.bk-modern .bk-p:not(.bk-cont)~.bk-p:not(.bk-cont),.bk-modern .bk-p.bk-cont~.bk-p{margin-top:calc(var(--bk-lh)*.5)}
.bk-h{clear:both;font-weight:700;text-align:center;padding:calc(var(--bk-lh)*.5) 0;color:var(--bk-rub)}
.bk-old .bk-h{font-size:1.3em;font-style:italic}
.bk-fancy .bk-h{font-size:1.34em}
.bk-modern .bk-h{font-size:1.32em;text-align:start;letter-spacing:-.012em}
.bk-ini{float:inline-start;position:relative;display:block;width:var(--n);height:var(--n);margin-inline-end:calc(var(--bk-f)*.62);line-height:var(--n);text-align:center;text-indent:0;white-space:pre;direction:ltr}
.bk-ini>b{position:absolute;inset:0;display:block;line-height:var(--n);font-weight:700;text-align:center}
.bk-ini>b>i{font-style:normal;font-size:.6em;vertical-align:.34em}
.bk-ini>s{font-size:0;text-decoration:none;position:absolute}
.bk-tpage{text-align:center}
.bk-tt{display:block;line-height:1.16;font-weight:700;color:var(--bk-tink);text-wrap:balance}
.bk-ta{display:block;font-size:1.12em;line-height:1.35;color:var(--bk-ink)}
.bk-orn{display:block;margin:calc(var(--bk-f)*.9) auto;height:calc(var(--bk-f)*1.5)}
.bk-modern .bk-tpage{text-align:start}.bk-modern .bk-orn{margin-left:0;height:calc(var(--bk-f)*.36)}
.bk-old .bk-ta{font-style:italic}`;

const el = (doc, tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text) e.appendChild(doc.createTextNode(text)); return e; };
let pen; // measures how wide a letter is, so W, a digit, an emoji or a quote with its letter all fill the painted square
function letterSize(doc, quote, text, n) {
  try {
    pen ||= doc.createElement('canvas').getContext('2d'); pen.font = '700 100px ' + FONTS.fancy;
    const m = pen.measureText(text || quote); const w = (Math.max(m.width, (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0)) || 60) + (text && quote ? pen.measureText(quote).width * 0.6 : 0);
    const up = m.actualBoundingBoxAscent || 70, dn = m.actualBoundingBoxDescent || 0, size = Math.min(1.05, 58 / w, 60 / (up + Math.max(0, dn)));
    return { size: size * n, shift: ((up - dn) / 200 - (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent || 66) / 200) * size * n };
  } catch (e) { return { size: n * 0.6, shift: 0 }; }
}
export function fillBody(root, chunks, geo, style, paint) {
  const doc = root.ownerDocument; const nodes = []; root.textContent = '';
  for (const c of chunks) {
    const e = el(doc, 'div', c.type === 'heading' ? 'bk-h' : 'bk-p' + (c.cont ? ' bk-cont' : '') + (c.first ? ' bk-first' : ''));
    if (c.rtl) e.style.direction = 'rtl';
    let base = 0, tile = null, body = c.text;
    if (style === 'fancy' && c.first) {
      const s = splitInitial(c.text);
      if (s.letter || s.quote) {
        const n = Math.min(c.book ? 5 : 4, Math.max(2, geo.box.fancy.lines >> 1)) * geo.box.fancy.lh, k = letterSize(doc, s.quote, s.letter, n);
        tile = el(doc, 'span', 'bk-ini'); tile.style.setProperty('--n', n - Math.round(geo.font * 0.3) + 'px'); tile.style.marginBottom = Math.round(geo.font * 0.3) + 'px';
        paint?.(tile, s.letter || s.quote, c);
        if (s.lead) tile.appendChild(el(doc, 's', '', s.lead));
        const b = el(doc, 'b'); b.style.fontSize = k.size.toFixed(1) + 'px'; b.style.transform = `translateY(${k.shift.toFixed(1)}px)`;
        if (s.quote) b.appendChild(s.letter ? el(doc, 'i', '', s.quote) : doc.createTextNode(s.quote)); if (s.letter) b.appendChild(doc.createTextNode(s.letter));
        tile.appendChild(b); if (s.space) tile.appendChild(el(doc, 's', '', s.space));
        e.appendChild(tile); body = s.rest; base = c.text.length - body.length;
      }
    }
    const t = doc.createTextNode(body); e.appendChild(t); root.appendChild(e); nodes.push({ e, t, base, tile });
  }
  return nodes;
}
export function fillTitle(root, title, author, size, ornament) {
  const doc = root.ownerDocument; root.textContent = '';
  const t = el(doc, 'div', 'bk-tt', title); t.style.fontSize = size + 'px'; if (isRtl(title)) t.style.direction = 'rtl'; root.appendChild(t);
  const o = el(doc, 'div', 'bk-orn'); ornament?.(o); root.appendChild(o);
  if (author) root.appendChild(el(doc, 'div', 'bk-ta', author));
}
export function pageVars(e, geo, style) {
  const b = geo.box[style]; e.style.setProperty('--bk-f', geo.font + 'px'); e.style.setProperty('--bk-lh', b.lh + 'px'); e.style.setProperty('--bk-ff', FONTS[style]);
}

// Lays pages out in a hidden box outside the book (never inside something scaled or turning).
export function createDomMeasure(doc, geo, style) {
  const host = el(doc, 'div', 'bk-measure bk-' + style), body = el(doc, 'div', 'bk-body'), tp = el(doc, 'div', 'bk-tpage'); host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:0;top:0;width:10px;height:10px;overflow:hidden;visibility:hidden;pointer-events:none;contain:strict;z-index:-1';
  const box = geo.box[style]; body.style.width = tp.style.width = box.width + 'px'; body.style.left = body.style.top = tp.style.left = tp.style.top = '0';
  pageVars(host, geo, style); host.append(body, tp); doc.body.appendChild(host);
  const range = doc.createRange();
  // the foot of the line that character k stands on (characters without a box of their own share the one before)
  const foot = (t, k, z) => {
    for (let j = k; j >= 0 && j > k - 64; j--) {
      range.setStart(t, j); range.setEnd(t, j + 1); const rs = range.getClientRects();
      if (rs.length) { const r = rs[rs.length - 1]; return r.bottom + (box.lh * z - r.height) / 2; }
    }
    return -Infinity;
  };
  return {
    page(chunks) {
      const nodes = fillBody(body, chunks, geo, style); const r0 = body.getBoundingClientRect(), z = r0.width / box.width || 1, limit = r0.top + box.height * z + 1;
      for (let i = 0; i < nodes.length; i++) {
        const { e, t, base, tile } = nodes[i];
        if (tile && tile.getBoundingClientRect().bottom > limit) return { i, o: 0 };
        if (e.getBoundingClientRect().bottom <= limit) continue;
        let lo = 0, hi = t.length; while (lo < hi) { const m = (lo + hi) >> 1; if (foot(t, m, z) > limit) hi = m; else lo = m + 1; }
        if (lo < t.length) return { i, o: lo ? base + lo : 0 };
      }
      return { i: nodes.length, o: 0 };
    },
    title(title, author) {
      const max = Math.round(geo.W * 0.135), min = Math.round(geo.font * 1.1), room = box.height * 0.94;
      const long = Math.max(...title.split(/\s+/).map((w) => w.length));
      const ok = (s) => { fillTitle(tp, title, author, s); return tp.offsetHeight <= room && (s === min || long > 40 || !breaks(tp.firstChild, s)); };
      for (let s = max; ; s = Math.max(min, Math.floor(s * 0.92))) { if (ok(s)) return s; if (s <= min) return 0; }
    },
    dispose() { range.detach?.(); host.remove(); body.textContent = tp.textContent = ''; },
  };
  // is a word of the title cut in two at this size? (then a smaller size reads better)
  function breaks(e, size) {
    const t = e.firstChild; if (!t) return false; const s = t.data, re = /[\p{L}\p{N}\p{P}]+/gu; let m;
    while ((m = re.exec(s))) {
      if (m[0].length < 5 || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(m[0])) continue;
      range.setStart(t, m.index); range.setEnd(t, m.index + m[0].length); if (range.getBoundingClientRect().height > size * 1.7 && !/[-\u2013\u2014/]/.test(m[0])) return true;
    }
    return false;
  }
}
