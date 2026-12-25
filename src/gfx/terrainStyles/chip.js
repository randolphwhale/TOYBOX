// Cut and chipped edges for terrain made of rock: the hooks corner, steps, join, lines and carve of a style (see index.js).
//   const cut = chipped({ joints, depth, wide, wobble, rise })   ->  spread into a style's cover or sides
// Upright joints stand along every wall, about `joints` metres apart. At many of them a cleft is broken out, `depth` metres deep, steep on one side and
// sloping on the other, 2 x `wide` across in all,
// and the rock between two joints stands `wobble` metres or less behind the outline, each stretch at a slant of its own. rise: metres after which a tall wall changes; left out,
// one layer is one stone from top to bottom. The joints lie at fixed places in the piece's own metres: resizing a block leaves those that remain where they were, and
// they run on down through every layer. Nothing moves outward, and flat tops and undersides stay flat, so what Lad stands on is unchanged.
const mix = (a, b) => { let t = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) ^ Math.imul(b + 0x6D2B79F5, 0x297a2d39); t = Math.imul(t ^ (t >>> 12), 0x5bd1e995); return (t ^ (t >>> 15)) >>> 0; };
const hash = (...k) => k.reduce((s, x) => mix(s, x | 0), 41) / 4294967296;
const CUT = 0.746, lerp = (a, b, t) => a + (b - a) * t;

export function chipped({ joints = 1.6, depth = 0.2, wide = 0.14, wobble = 0.1, rise = 0, lean = () => 0, often = 0.6 }) {
  const at = (i) => (i + 0.5 + (hash(i, 7) - 0.5) * 0.62) * joints, atY = (j) => (j + 0.5 + (hash(j, 8) - 0.5) * 0.5) * rise;
  const seat = (x) => { let i = Math.floor(x / joints - 0.5); while (at(i) > x) i--; while (at(i + 1) <= x) i++; return i; };
  const left = (i) => wide * (0.45 + 1.1 * hash(i, 4)), right = (i) => 2 * wide - left(i); // how far a cleft reaches either way from its joint
  // how far the wall `face` (a number for its side and layer) lies in at x
  const along = (x, face) => {
    const i = seat(x), a = at(i), b = at(i + 1), end = (k, side) => wobble * hash(k, side, face, 3), open = (k) => (hash(k, face, 5) < often ? 1 : 0), O = open(i), P = open(i + 1);
    const v = lerp(O ? end(i, 1) : end(i, 0), end(i + 1, 0), (x - a) / (b - a)); // a closed joint is a plain bend: both sides meet there
    return v + depth * Math.max(O * (0.6 + 0.4 * hash(i, face, 6)) * Math.max(0, 1 - (x - a) / right(i)), P * (0.6 + 0.4 * hash(i + 1, face, 6)) * Math.max(0, 1 - (b - x) / left(i + 1)));
  };
  const wall = (x, y, face) => { if (!rise) return along(x, face); let j = Math.floor(y / rise - 0.5); while (atY(j) > y) j--; while (atY(j + 1) <= y) j++; const t = (y - atY(j)) / (atY(j + 1) - atY(j)); return lerp(along(x, face + 64 * j), along(x, face + 64 * (j + 1)), t); };
  return {
    sharp: true, trim: true,
    corner: (x, z, r, b) => Math.max(x, z, (x + z) * (r > b + 1e-6 ? CUT : 1)), // cut off straight. The smallest corners are cut like the edges, so that three faces meet in one clean facet
    steps: (r, b) => { const at = 2 - 1 / CUT, a = at * r, c = a + (1 - at) * b, w = Math.min(0.018, (c - a) / 2); return [0.85 * b, 1.15 * b, a - w, (a + c) / 2, c + w, 1.1 * r]; }, // either side of the creases the cut leaves on the outline and on the inner edge of the bevel
    join: (f, h, b) => Math.max(f, h, f > 0 && h > 0 ? f + h : 0) - b,
    lines(axis, lo, hi) {
      const out = [], add = (c, ...off) => { if (c > lo && c < hi) for (const o of off) out.push(c + o); };
      if (axis === 1 && !rise) return out;
      if (axis === 1) for (let j = Math.floor(lo / rise) - 1; atY(j) < hi; j++) add(atY(j), -0.03, 0.03);
      else for (let i = Math.floor(lo / joints) - 1; at(i) < hi; i++) add(at(i), -left(i) - 0.025, -left(i) + 0.02, -0.025, 0.02, right(i) - 0.025, right(i) + 0.02);
      return out;
    },
    carve(net, prims) {
      const { pos, prim } = net, e = 0.01;
      // cover: only an edge that hangs free is chipped. One that turns into more cover, or runs into a wall, stays whole.
      const whole = prims.map((P) => (P.s ? P.s.cells.flatMap((c) => c.e.flatMap((kind, i) => (kind === 'in' || kind === 'free' || kind === 'low' ? [] : [i < 2 ? [c[i ? 'p1' : 'p0'], c[i ? 'p1' : 'p0'], c.q0, c.q1] : [c.p0, c.p1, c[i > 2 ? 'q1' : 'q0'], c[i > 2 ? 'q1' : 'q0']]]))) : []));
      // and the corners of the outline stay whole and clean: the chipping begins a little way along the wall
      const ends = prims.map((P) => (P.corners ? P.corners.map((c) => [c.u, c.v]) : [[P.lo[2], P.lo[0]], [P.lo[2], P.hi[0]], [P.hi[2], P.lo[0]], [P.hi[2], P.hi[0]]]));
      const free = (i, p, q) => { let m = 1; for (const [a, b] of ends[i]) m = Math.min(m, Math.max(0, Math.max(Math.abs(p - a), Math.abs(q - b)) - 0.4) / 0.35); for (const [a, b, c, d] of whole[i]) m = Math.min(m, Math.max(0, Math.hypot(Math.max(a - p, p - b, 0), Math.max(c - q, q - d, 0)) - 0.25) / 0.4); return m; };
      const span = [0, 2].map((x) => Math.max(...prims.map((P) => P.hi[x])) - Math.min(...prims.map((P) => P.lo[x]))), part = Math.min(1, Math.max(0.12, (Math.min(...span) - 1.2) / 3)); // a small block loses less, or it would look eaten away
      for (let v = 0; v < prim.length; v++) {
        const P = prims[prim[v]], a = P.a, u = (a + 1) % 3, w = (a + 2) % 3, p = pos[v * 3 + u], q = pos[v * 3 + w], h = pos[v * 3 + a], d = P.edge(p, q), k = Math.min(1, 1 + (d + 0.16) / 0.3) * free(prim[v], p, q); if (k <= 0) continue; // only near the outline
        let x = P.edge(p + e, q) - P.edge(p - e, q), y = P.edge(p, q + e) - P.edge(p, q - e); const l = Math.hypot(x, y); if (l < 1e-6) continue; x /= l; y /= l;
        const face = (P.layer ?? 0) * 4 + a * 512, m = (x * x * wall(q, h, face + (x > 0 ? 1 : 0)) + y * y * wall(p, h, face + (y > 0 ? 3 : 2)) + lean(P.layer, (h - P.lo[a]) / (P.hi[a] - P.lo[a]))) * k * part;
        pos[v * 3 + u] -= x * m; pos[v * 3 + w] -= y * m;
      }
    },
  };
}
