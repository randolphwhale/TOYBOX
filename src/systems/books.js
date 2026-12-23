// Readable books: the data shared by the bookcase, the lectern, the book editor and the in-play reader. Pure data, no DOM and no
// three.js, so it can be used from any chunk and tested in Node.
//
// A piece stores its books in part.props:
//   readable : bool    Pip can read the books on it (off: it is only furniture)
//   $books   : [Book]  what the maker wrote ('$' keys pass through validate, copy, undo and share codes unchanged)
// Book: { id, title, author, text, spine: 'thin'|'medium'|'thick', color: '#rrggbb', page: 'old'|'fancy'|'modern', signal }
//   text    as long as the maker likes. A blank line starts a new paragraph, "# " at the start of a line makes a chapter heading,
//           and a line holding only "---" starts a new page.
//   signal  optional channel that turns on the first time this book is opened (a clue that opens a door).
export const SPINES = [
  { value: 'thin', label: 'Thin', width: 0.034 },
  { value: 'medium', label: 'Medium', width: 0.055 },
  { value: 'thick', label: 'Thick', width: 0.085 },
];
export const PAGE_STYLES = [
  { value: 'old', label: 'Old', tip: 'Yellowed, worn paper' },
  { value: 'fancy', label: 'Fancy', tip: 'A fairytale manuscript with a big painted first letter' },
  { value: 'modern', label: 'Modern', tip: 'Clean white paper and plain print' },
];
export const BOOK_COLORS = ['#b8342f', '#d9772b', '#e2b23a', '#5f9e47', '#2f8f83', '#2f66b3', '#6b4aa8', '#b34a84', '#7a4a2a', '#3a3f4c', '#e9dfc6'];
export const MAX_BOOKS = 60; // on one piece; the text itself has no limit

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const pick = (list, v, d) => (list.some((o) => o.value === v) ? v : d);
export const spineWidth = (book) => SPINES.find((s) => s.value === book?.spine)?.width ?? SPINES[1].width;

export function normalizeBook(b, i = 0) {
  if (!isObj(b)) return null;
  const color = /^#[0-9a-f]{6}$/i.test(b.color) ? b.color.toLowerCase() : BOOK_COLORS[i % BOOK_COLORS.length];
  return {
    id: text(b.id) || 'b' + (i + 1), title: text(b.title), author: text(b.author), text: text(b.text).replace(/\r\n?/g, '\n'),
    spine: pick(SPINES, b.spine, 'medium'), color, page: pick(PAGE_STYLES, b.page, 'old'), signal: text(b.signal).trim(),
  };
}
export function normalizeBooks(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.slice(0, MAX_BOOKS).map(normalizeBook).filter(Boolean).map((b, i) => {
    if (seen.has(b.id)) { let n = i + 1; while (seen.has('b' + n)) n++; b.id = 'b' + n; }
    seen.add(b.id); return b;
  });
}
export function newBook(list = []) {
  const used = new Set(list.map((b) => b?.id)); let n = 1; while (used.has('b' + n)) n++;
  return normalizeBook({ id: 'b' + n, spine: SPINES[(n * 2) % 3].value, page: list[list.length - 1]?.page || 'old' }, n - 1);
}
export const booksOf = (part) => normalizeBooks(part?.props?.$books);
// a book with neither a title nor any text has nothing to show
export const hasContent = (b) => !!(b && (b.title.trim() || b.text.trim()));
export const isReadable = (part) => part?.props?.readable === true && booksOf(part).some(hasContent);
export const bookTitle = (b, i = 0) => b?.title?.trim() || (i ? `Untitled book ${i + 1}` : 'Untitled book');

// text -> blocks the reader lays out: {type: 'heading'|'para'|'break', text, first}. `first` marks the paragraph that opens the
// book or a chapter, which is where the fancy style paints its big initial letter.
export function bookBlocks(src) {
  const out = []; let para = []; let opening = true;
  const flush = () => { if (!para.length) return; out.push({ type: 'para', text: para.join('\n'), first: opening }); opening = false; para = []; };
  for (const line of text(src).replace(/\r\n?/g, '\n').split('\n')) {
    const t = line.trim();
    if (!t) { flush(); continue; }
    if (/^-{3,}$/.test(t)) { flush(); if (out.length && out[out.length - 1].type !== 'break') out.push({ type: 'break' }); continue; }
    if (/^#\s+/.test(t)) { flush(); out.push({ type: 'heading', text: t.replace(/^#\s+/, '') }); opening = true; continue; }
    para.push(line.trimEnd());
  }
  flush();
  while (out.length && out[out.length - 1].type === 'break') out.pop();
  return out;
}
