// Books as models: a row of the maker's own books on a shelf, and one book lying open. Used by the bookcases and the lectern.
// C is a furniture build context (ctxFor in furniture.js: k, add, box, sharp...). Lengths in metres. Book data: src/systems/books.js.
//   shelfBooks(C, books, {w, rows: [y...], z, h, d})   stands the maker's books on the shelves whose tops are at the given heights,
//       first row first, each with its own spine width and colour, and fills the rest with quiet filler books
//   openBook(C, book, {w, d}) -> Group                 an open book lying flat on y = 0, its spine along Z, read from +Z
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

const PAPER = { old: 0xe6cf9c, fancy: 0xf5e7c4, modern: 0xfbf9f3 };
// one page half in profile: it rises from the spine, then falls away to the edge
const lift = (t) => 0.012 + 0.05 * Math.sin(Math.min(1, t * 1.9 + 0.12) * Math.PI * 0.5) * (1 - 0.72 * Math.max(0, t - 0.25));
function sheet(side, w, d, t0, t1, z0, z1, up, solid) {
  const N = solid ? 12 : 5, pos = [], idx = [];
  for (let i = 0; i <= N; i++) { const t = t0 + ((t1 - t0) * i) / N, x = side * t * w, y = lift(t) + up; pos.push(x, y, z0, x, y, z1); if (solid) pos.push(x, 0.006, z0, x, 0.006, z1); }
  const quad = (a, b, c, e) => (side > 0 ? idx.push(a, b, c, b, e, c) : idx.push(a, c, b, b, c, e)), S = solid ? 4 : 2;
  for (let i = 0; i < N; i++) { const a = i * S, b = a + S; quad(a, a + 1, b, b + 1); if (solid) { quad(a + 1, a + 3, b + 1, b + 3); quad(a + 2, a, b + 2, b); } }
  if (solid) { const a = N * S; quad(a, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const flat = g.toNonIndexed(); g.dispose(); flat.computeVertexNormals(); flat.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((flat.attributes.position.count) * 2), 2));
  return flat;
}
export function openBook(C, book, { w = 0.5, d = 0.36 } = {}) {
  const k = C.k, g = k.group(), W = w / 2, page = book?.page || 'old', paper = PAPER[page] || PAPER.old, cover = num(book?.color || '#7a4a2a');
  const ink = page === 'modern' ? 0x6d7480 : 0x8a6a48, put = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); g.add(o); return o; };
  for (const s of [-1, 1]) {
    put(k.roundedBox(W + 0.012, 0.014, d + 0.03, 0.005, cover), s * (W + 0.012) / 2);
    g.add(k.mesh(sheet(s, W - 0.012, d, 0, 1, -d / 2, d / 2, 0.006, true), paper));
    const rows = 8; // printed lines that follow the curve of the page
    for (let i = 0; i < rows; i++) {
      const z = -d / 2 + d * (0.13 + (i * 0.75) / (rows - 1)), first = s < 0 && i < 3, end = i === rows - 1 || (i === 3 && s > 0) ? 0.55 : 0.88;
      if (s < 0 && page === 'fancy' && i === 0) g.add(k.mesh(sheet(s, W - 0.012, d, 0.68, 0.88, z - 0.008, z + d * 0.25, 0.0075), 0xb8342f));
      // on the left page the text starts at the outer edge
      const a = s > 0 ? 0.14 : 0.14 + (0.88 - end), b = s > 0 ? end : (page === 'fancy' && first ? 0.64 : 0.88);
      g.add(k.mesh(sheet(s, W - 0.012, d, a, b, z, z + d * 0.022, 0.0075), ink));
    }
  }
  if (page !== 'modern') { put(k.box(0.012, 0.004, d * 0.62, 0xb8342f), 0.006, 0.026, d * 0.24); } // ribbon marker
  g.traverse((m) => { if (m.isMesh) m.castShadow = false; });
  return g;
}
