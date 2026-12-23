import { booksOf } from './books.js';
// The lectern's designed colours, for its model (kits/home/models/remade.js) and its palette (parts/kit_home.js).
// Wood: honey, or the darker woods of the old Colours choice. Book: the colour of the maker's own book, or red.
const WOODS = ['#eeb06a', '#c48a52', '#7a5236'];
export const lecternWood = (part) => WOODS[+part?.props?.variant || 0] || WOODS[0];
export const lecternBook = (part) => booksOf(part)[0]?.color || '#f0464f';
export const LECTERN_PALETTE = [{ key: 'wood', label: 'Wood', design: lecternWood }, { key: 'book', label: 'Book', design: lecternBook, shades: [] }];
