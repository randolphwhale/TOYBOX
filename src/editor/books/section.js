// "Books" in the piece settings: shown for a bookcase or lectern (def.books: 'shelf' | 'single') once "Readable books" is on.
// The Editor registers it when it starts. The writing itself happens in BookEditor.js.
import { h, svg } from '../dom.js';
import { registerPropSection } from '../PropsPanel.js';
import { booksOf, hasContent, bookTitle } from '../../systems/books.js';
import { openBookEditor, spineEl } from './BookEditor.js';

const kindOf = (c, p) => c.ed.def?.(p.type)?.books;
const isSingle = (c, p) => kindOf(c, p) === 'single';
const heldBy = (c, p) => { const l = booksOf(p); return isSingle(c, p) ? l.slice(0, 1) : l; };
const count = (n) => (n ? n + (n === 1 ? ' book' : ' books') : 'No books yet');
const ROOM = 200; // px of spines that fit in the little shelf
const WIDE = { thin: 13, medium: 18, thick: 26 };

function summary(c) {
  if (c.multi) return count(c.parts.reduce((n, p) => n + heldBy(c, p).length, 0));
  const list = heldBy(c, c.parts[0]); return isSingle(c, c.parts[0]) ? (list.some(hasContent) ? bookTitle(list[0]) : 'Not written yet') : count(list.length);
}

export const registerBooksSection = () => registerPropSection({
  id: 'books', title: 'Books', icon: 'story', order: 2, color: '#a8693a',
  appliesTo: (c) => c.parts.length > 0 && c.parts.every((p) => ['shelf', 'single'].includes(kindOf(c, p)) && p.props?.readable === true),
  isOn: () => true, // starts unfolded
  summary,
  render(el, c) {
    if (c.multi) {
      el.append(h('p', { class: 'tb-xnote' }, `These ${c.parts.length} pieces each keep their own books. Select just one of them to choose or write its books.`));
      return;
    }
    const p = c.parts[0], single = isSingle(c, p), list = heldBy(c, p), blank = list.filter((b) => !hasContent(b)).length;
    const open = (bookId) => openBookEditor({ ed: c.ed, ui: c.ui, partId: p.id, single, bookId });
    if (list.length && !single) {
      let used = 0, n = 0; while (n < list.length && used + WIDE[list[n].spine] <= ROOM) used += WIDE[list[n++].spine];
      el.append(h('div', { class: 'bks-row' }, list.slice(0, n).map((b, i) => spineEl(b, i, 'button', { 'data-tip': bookTitle(b, i), 'data-sub': 'Click to open this book', 'aria-label': 'Open ' + bookTitle(b, i), onclick: () => open(b.id) })),
        n < list.length ? h('span', { class: 'bks-more' }, '+' + (list.length - n)) : null));
    }
    if (!list.length) el.append(h('p', { class: 'tb-xnote' }, single ? 'Nothing is written here yet. Players can read it once it has some words.' : 'No books yet. Add some, and players can take them off the shelf and read them.'));
    else if (blank) el.append(h('p', { class: 'tb-xnote' }, single ? 'The book is still blank, so players cannot open it yet.' : blank === list.length ? 'The books are still blank, so players cannot open them yet.' : `${blank} of them ${blank === 1 ? 'is' : 'are'} still blank, so players cannot open ${blank === 1 ? 'it' : 'them'} yet.`));
    el.append(h('button', { class: 'tb-act primary', style: { width: '100%', marginTop: '8px' }, onclick: () => open(null) }, svg(single ? 'pencil' : 'story', 17), single ? 'Write the book' : 'Choose the books'));
  },
});
