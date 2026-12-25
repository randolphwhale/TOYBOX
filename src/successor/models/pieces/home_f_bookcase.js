// A sturdy pine case with a dark inside that makes a few bright books pop. Two plain side boards run to the floor, one thick top board lies over them,
// the shelves sit a little behind the front edge, and the plinth is set back under the lowest one. One 256 px sheet, one draw for the case and one per shelf of books.
// Nodes: `shelf0` (bottom) .. `shelf3` (top) = everything standing on one shelf, to hide when it is taken. opts.fill: 'full' | 'half' | 'empty'.
import { THREE, Model, V3, mix, clamp } from '../worldkit.js';
import { WOOD, atlasMat, rgba, grain, seam } from './_furniture_paint.js';

// For game code that stands its own books here. y = the top of each shelf board, bottom first; all in metres from the bottom centre of the case.
// Books stand with their backs against z = `back`; `clear` is the free height over a board.
export const SHELVES = { y: [0.16, 0.53, 0.9, 1.27], clear: 0.33, width: 0.82, back: -0.165, front: 0.165, depth: 0.33, board: 0.04 };
const { y: SY, back: BK, front: FR, board: BD } = SHELVES, IN = 0.41, OUT = 0.47, SF = 0.178, TOP = 1.69, Z0 = -0.2, C = 0.009; // inside, outside and front of the side boards, underside of the top, back of everything, bevel
const DESIGN = { wood: '#e6b272', inside: '#80502f', books: '#ea5240', books2: '#22b0ac' }, GOLD = '#ffc440', CREAM = '#ffecb4';

// ------------------------------------------------------------------ colours: every shade keeps its distance from the maker's colour
const hsl = (c) => new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace);
function shift(hex, from, to) {
  if (!to || to === from) return hex; const s = hsl(hex), a = hsl(from), b = hsl(to), l = s.l > a.l ? 1 - (1 - s.l) * (1 - b.l) / (1 - a.l) : s.l * b.l / a.l;
  return '#' + new THREE.Color().setHSL((s.h + b.h - a.h + 2) % 1, clamp(s.s * b.s / Math.max(a.s, 0.05)), clamp(l), THREE.SRGBColorSpace).getHexString();
}

// ------------------------------------------------------------------ the sheet
const A = 256, R = { side: [0, 0, 60, 256], back: [62, 0, 92, 256], top: [156, 0, 100, 48], plain: [156, 50, 100, 12], page: [156, 64, 30, 30] };
const CLOTH = ['red', 'teal', 'gold'], cloth = (c, band) => [156 + (CLOTH.indexOf(c) * 2 + (band ? 1 : 0)) * 16, 100, 16, 100];
function paintSheet(g, c = {}) {
  const box = (r, col) => { g.fillStyle = col; g.fillRect(...r); }, pine = Object.fromEntries(Object.entries(WOOD.panel).map(([k, v]) => [k, shift(k === 'base' ? DESIGN.wood : v, DESIGN.wood, c.wood)]));
  const inside = c.inside || DESIGN.inside, deep = { base: inside, dark: shift('#4a2816', DESIGN.inside, c.inside), light: shift('#a06a3c', DESIGN.inside, c.inside) };
  box([0, 0, A, A], pine.base);
  grain(g, ...R.side, { wood: pine, along: 'y', n: 3, seed: 5, k: 1.6 }); grain(g, ...R.top, { wood: pine, n: 3, seed: 4, k: 1.6 });
  box(R.back, deep.base); const [x, y, w, h] = R.back; for (let i = 1; i < 4; i++) seam(g, x + w * i / 4, y, x + w * i / 4, y + h, deep);
  box(R.page, '#ffe09a');
  for (const [k, col] of [['red', c.books || DESIGN.books], ['teal', c.books2 || DESIGN.books2], ['gold', GOLD]]) for (const b of [0, 1]) { const r = cloth(k, b); box(r, col); if (b) box([r[0], r[1] + 20, r[2], 24], CREAM); }
}

// ------------------------------------------------------------------ flat boards with crisp edges: polygons with their own picture place and brightness
class Skin {
  constructor() { this.p = []; this.t = []; this.c = []; }
  // P: counter-clockwise from outside. r: a rectangle of the sheet. uv(x, y, z) -> 0..1, v down. k(x, y, z): brightness; shade leans to red-brown
  add(P, r, uv = () => [0.5, 0.5], k = () => 1) {
    for (let i = 1; i < P.length - 1; i++) for (const q of [P[0], P[i], P[i + 1]]) { const [u, v] = uv(...q), s = k(...q); this.p.push(...q); this.t.push((r[0] + 1 + clamp(u) * (r[2] - 2)) / A, 1 - (r[1] + 1 + clamp(v) * (r[3] - 2)) / A); this.c.push(s, s ** 1.2, s ** 1.35); }
    return this;
  }
  // The big faces stay flat; only the narrow bevel turns the light (each corner takes the normal of its largest face).
  geo() {
    const g = new THREE.BufferGeometry(), p = this.p, F = [], at = new Map(), key = (i) => [0, 1, 2].map((j) => Math.round(p[i * 3 + j] * 1e4)).join();
    for (let i = 0; i < p.length / 3; i += 3) { const [a, b, c] = [0, 1, 2].map((j) => V3().fromArray(p, (i + j) * 3)), n = b.sub(a).cross(c.sub(a)), s = n.length(); F.push([n.divideScalar(s || 1), s]); for (let j = 0; j < 3; j++) { const k = key(i + j); (at.get(k) || at.set(k, []).get(k)).push(F.length - 1); } }
    const N = []; for (let i = 0; i < p.length / 3; i++) { const me = F[(i / 3) | 0][0], n = V3(); for (const f of at.get(key(i))) if (F[f][0].dot(me) > 0.3) n.addScaledVector(F[f][0], F[f][1] ** 2); N.push(...n.normalize().toArray()); }
    for (const [k, v, s] of [['position', p, 3], ['normal', N, 3], ['uv', this.t, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); return g;
  }
}
const loop = (x, z0, z1, y) => [[-x, y, z1], [x, y, z1], [x, y, z0], [-x, y, z0]]; // seen from above
const mirror = (P, s) => (s > 0 ? P : [P[0], ...P.slice(1).reverse()].map(([x, y, z]) => [-x, y, z]));

function carcass() {
  const UP = TOP + 0.012, k = new Skin(), up = (x, y, z) => [(z - Z0) / (SF - Z0), 1 - y / TOP], bays = SY.map((y, i) => [y - BD, i < 3 ? SY[i + 1] - BD : TOP]), ys = [0, ...bays.map((b) => b[0]), TOP]; // each part of a wall ends where its neighbours do, so no pinholes
  const dusk = (y0, y1) => (x, y) => (y > (y0 + y1) / 2 ? 0.6 : 1); // each shelf shades what is below it
  for (const s of [-1, 1]) {
    const q = (P, ...a) => k.add(mirror(P, s), ...a), wall = (x0, z0, x1, z1, y0 = 0, y1 = TOP) => [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]];
    q(wall(OUT, SF - C, OUT, Z0, 0, UP), R.side, up); q(wall(OUT - C, SF, OUT, SF - C), R.plain); q([[OUT - C, 0, SF], [OUT - C, TOP, SF], ...ys.map((y) => [IN + C, y, SF]).reverse()], R.plain); for (let i = 0; i < 5; i++) q(wall(IN, SF - C, IN + C, SF, ys[i], ys[i + 1]), R.plain); q(wall(OUT, Z0, IN, Z0, 0, UP), R.plain); q(wall(IN, Z0, IN, Z0 + 0.012, 0, UP), R.plain);
    for (const [a, b] of bays) q(wall(IN, BK, IN, SF - C, a, b), R.back, () => [0.12, 0.5], (x, y, z) => dusk(a, b)(x, y) * (z > 0 ? 1.15 : 0.8));
    q(wall(IN, 0.13, IN, SF - C, 0, 0.12), R.plain, undefined, () => 0.6); q([[IN, 0, Z0], [OUT, 0, Z0], [OUT, 0, SF], [IN, 0, SF]], R.plain);
  }
  for (const [a, b] of bays) k.add([[-IN, a, BK], [IN, a, BK], [IN, b, BK], [-IN, b, BK]], R.back, (x, y) => [(x + IN) / 0.82, 1 - y / TOP], dusk(a, b));
  k.add([[IN, 0, Z0 + 0.012], [-IN, 0, Z0 + 0.012], [-IN, TOP, Z0 + 0.012], [IN, TOP, Z0 + 0.012]], R.back, (x, y) => [(IN - x) / 0.82, 1 - y / TOP]);
  for (const y of SY) { // a shelf: top, front, two bevels, underside
    const e = 0.007, f = (y0, z0, y1, z1) => [[-IN, y0, z0], [IN, y0, z0], [IN, y1, z1], [-IN, y1, z1]];
    k.add(f(y, FR - e, y, BK), R.plain, undefined, (x, yy, z) => (z > 0 ? 1 : 0.5)); k.add(f(y - e, FR, y, FR - e), R.plain); k.add(f(y - BD + e, FR, y - e, FR), R.plain); k.add(f(y - BD, FR - e, y - BD + e, FR), R.plain); k.add(f(y - BD, BK, y - BD, FR - e), R.back, () => [0.12, 0.5], () => 0.7);
  }
  k.add([[-IN, 0, 0.13], [IN, 0, 0.13], [IN, 0.12, 0.13], [-IN, 0.12, 0.13]], R.plain, undefined, (x, y) => (y > 0.06 ? 0.45 : 0.72)); k.add(loop(IN, Z0 + 0.012, 0.13, 0).reverse(), R.back, () => [0.12, 0.5]); // plinth and floor
  { // the top board
    const c = 0.012, r = (d, y) => loop(0.5 - d, Z0 + d, 0.2 - d, y), L = [r(c, TOP), r(0, TOP + c), r(0, 1.8 - c), r(c, 1.8)];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const n = (i + 1) % 4; k.add([L[j][i], L[j][n], L[j + 1][n], L[j + 1][i]], R.plain); }
    k.add(L[3], R.top, (x, y, z) => [x + 0.5, (z + 0.2) / 0.4]); k.add(L[0].slice().reverse(), R.back, () => [0.12, 0.5], () => 0.8);
  }
  return k.geo();
}

// ------------------------------------------------------------------ books
// One book standing on y = 0 from x = 0 to w, spine at z = 0: cloth boards standing proud of a sunk block of pages.
// lying: the foot and the open side are drawn too, because they can be seen.
function book([w, h, d, col, band, lean], lying) {
  const k = new Skin(), r = cloth(col, band), b = 0.018, t = 0.015, sink = 0.014, v = (x, y) => [0.5, 1 - y / h], cl = (P) => k.add(P, r, v, (x, y) => mix(0.82, 1, y / h)), zi = -b - 0.012, S = [[0, -b], [b, 0], [w - b, 0], [w, -b]], end = lying ? -d + sink : -d;
  for (let i = 0; i < 3; i++) { const [a, za] = S[i], [e, ze] = S[i + 1]; cl([[a, 0, za], [e, 0, ze], [e, h, ze], [a, h, za]]); }
  cl([[w, 0, -b], [w, 0, -d], [w, h, -d], [w, h, -b]]); cl([[0, 0, -d], [0, 0, -b], [0, h, -b], [0, h, -d]]);
  for (const [y, m] of lying ? [[h, 1], [0, -1]] : [[h, 1]]) {
    const f = (P) => (m > 0 ? P : P.slice().reverse()), yi = y - m * sink;
    cl(f([...S.map(([x, z]) => [x, y, z]), [w - t, y, zi], [t, y, zi]])); cl(f([[0, y, -b], [t, y, zi], [t, y, -d], [0, y, -d]])); cl(f([[w, y, -b], [w, y, -d], [w - t, y, -d], [w - t, y, zi]]));
    cl(f([[t, y, zi], [w - t, y, zi], [w - t, yi, zi], [t, yi, zi]])); cl(f([[t, y, -d], [t, y, zi], [t, yi, zi], [t, yi, -d]])); cl(f([[w - t, y, zi], [w - t, y, -d], [w - t, yi, -d], [w - t, yi, zi]]));
    k.add(f([[t, yi, zi], [w - t, yi, zi], [w - t, yi, end], [t, yi, end]]), R.page);
  }
  if (lean) cl([[0, 0, -b], [0, 0, -d], [w, 0, -d], [w, 0, -b], [w - b, 0, 0], [b, 0, 0]]); // one side of its foot is off the shelf
  if (lying) { k.add([[w - t, sink, end], [t, sink, end], [t, h - sink, end], [w - t, h - sink, end]], R.page); for (const [x, e] of [[0, t], [w - t, w]]) cl([[e, 0, -d], [x, 0, -d], [x, h, -d], [e, h, -d]]); for (const [x, s] of [[t, 1], [w - t, -1]]) { const P = [[x, 0, end], [x, 0, -d], [x, h, -d], [x, h, end]]; cl(s > 0 ? P : P.reverse()); } }
  return k.geo();
}
// standing books from the left: [width, height, depth, cloth, band, lean]; a leaning book rests its head on the one before it
const FULL = [
  { row: [[0.15, 0.29, 0.24, 'teal'], [0.13, 0.25, 0.22, 'gold'], [0.145, 0.295, 0.24, 'red', 1], [0.13, 0.27, 0.22, 'teal', 0, 0.22]] },
  { pile: [[0.12, 0.33, 0.24, 'teal', 1], [0.105, 0.28, 0.22, 'red']] },
  { row: [[0.145, 0.285, 0.24, 'red'], [0.13, 0.245, 0.22, 'gold'], [0.15, 0.295, 0.24, 'teal', 1], [0.125, 0.265, 0.23, 'red']] },
  {},
];
const HALF = [{ row: FULL[0].row.slice(0, 3) }, { pile: FULL[1].pile }, {}, {}];

export default {
  id: 'home_f_bookcase', label: 'Bookcase', family: 'Furniture', size: [1, 1.8, 0.4],
  build(opts = {}) {
    const c = opts.colors, key = c ? '_' + Object.keys(DESIGN).map((n) => c[n] || '').join('_') : '', mat = atlasMat('bookcase' + key, A, A, (g) => paintSheet(g, c), { rim: 0.08, glow: 0.06 }), m = new Model();
    m.add(carcass(), mat); const set = { full: FULL, half: HALF }[opts.fill ?? 'full'];
    if (set) set.forEach(({ row = [], pile = [] }, i) => {
      const n = m.node('shelf' + i, [0, SY[i], 0]), z = 0.13; let x = -IN + 0.012, y = 0;
      for (const b of row) { const [w, h, , , , a = 0] = b, foot = a ? x + h * Math.sin(a) : x; m.add(book(b), mat, { in: n, p: [foot, 0, z], r: [0, 0, a] }); x = (a ? foot + w * Math.cos(a) : x + w) + 0.004; }
      pile.forEach((b, j) => { const [w, h, d] = b; m.add(book(b, true), mat, { in: n, p: j ? [0.33 - h, y, z - d - 0.01] : [0.35 - h, y + w, z], r: j ? [0, Math.PI, Math.PI / 2] : [0, 0, -Math.PI / 2] }); y += w; });
    });
    return m.done({ ao: 0 });
  },
  palette: [{ key: 'wood', label: 'Wood', design: DESIGN.wood }, { key: 'inside', label: 'Inside', design: DESIGN.inside }, { key: 'books', label: 'Books', design: DESIGN.books }, { key: 'books2', label: 'More books', design: DESIGN.books2 }],
  variants: [{ label: 'Full', opts: { fill: 'full' } }, { label: 'Half full', opts: { fill: 'half' } }, { label: 'Empty', opts: { fill: 'empty' } }],
  blurb: 'A sturdy pine bookcase with a dark inside, so a few thick, bright books stand out. The globe, the panels, the carved edges and the shaped feet are gone, and there is empty space on the shelves again.',
  hitbox: [{ type: 'box', size: [0.94, 1.69, 0.378], pos: [0, 0, -0.011], note: 'case' }, { type: 'box', size: [1, 0.11, 0.4], pos: [0, 1.69, 0], note: 'top board, flat on top' }],
  notes: 'A plain pine bookcase with one thick top board, a dark inside and four shelves. It holds a few thick cloth books, with one leaning and two lying flat. The books on each shelf can be taken away on their own; the top shelf is left empty.',
};
