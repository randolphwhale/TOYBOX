// Books as models: a row of the maker's own books on a shelf. Used by the bookcases.
// C is a furniture build context (ctxFor in furniture.js: k, add, box, sharp...). Lengths in metres. Book data: src/systems/books.js.
//   shelfBooks(C, books, {w, rows: [y...], z, h, d})   stands the maker's books on the shelves whose tops are at the given heights,
//       first row first, each with its own spine width and colour, and fills the rest with quiet filler books
import * as THREE from 'three';
import { spineWidth } from '../../../systems/books.js';

const GAP = 0.007, FILLER = [0x8d6a58, 0x6f7f8c, 0x7c8a6a, 0xa58a62, 0x7d6a86, 0xb7a98e];
const GILT = 0xe9c46a, CREAM = 0xf4e7c6;
const num = (c) => (typeof c === 'string' ? parseInt(c.slice(1), 16) : c); // the kit reads strings as names of its own colours
const light = (hex) => { const c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.6 + c.b * 0.1 > 0.55; };

function standing(C, { w, h, d, color, x, y, z, bands }) {
  C.box(w, h, d, color, x, y, z);
  if (!bands) return;
  const c = light(color) ? 0x7a5230 : GILT; // two bands and a title plate, so a spine reads as a spine
  for (const k of [0.13, 0.83]) C.sharp(w * 0.96, 0.009, 0.004, c, x, y + h * k, z + d / 2);
  if (w > 0.045) C.sharp(w * 0.62, h * 0.2, 0.004, light(color) ? 0x7a5230 : CREAM, x, y + h * 0.5, z + d / 2);
}
export function shelfBooks(C, books, { w, rows, z = 0, h = 0.26, d = 0.18 }) {
  const need = books.reduce((s, b) => s + spineWidth(b) + GAP, 0), room = w * rows.length * 0.94;
  const squeeze = Math.min(1, room / Math.max(need, 1e-6)); // sixty thick books still fit: the spines get slimmer
  let i = 0, n = 0;
  for (const y of rows) {
    let x = -w / 2;
    while (i < books.length) {
      const b = books[i], bw = spineWidth(b) * squeeze; if (x + bw > w / 2) break;
      standing(C, { w: bw, h: h * (0.86 + ((i * 53) % 7) * 0.02), d, color: num(b.color), x: x + bw / 2, y, z: z + 0.03, bands: true });
      x += bw + GAP * squeeze; i++;
    }
    for (; x < w / 2 - 0.03; n++) { // filler stands further back than the books that can be read
      const bw = Math.min(0.036 + ((n * 37) % 5) * 0.008, w / 2 - x);
      standing(C, { w: bw, h: h * (0.7 + ((n * 41) % 6) * 0.03), d: d * 0.9, color: FILLER[(n * 5) % FILLER.length], x: x + bw / 2, y, z: z - 0.02 });
      x += bw + GAP;
    }
  }
}

// more than the two main shelves hold
export const manyBooks = (books, w) => books.reduce((s, b) => s + spineWidth(b) + GAP, 0) > w * 2 * 0.94;
