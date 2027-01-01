// The wood of the picket fence w approved: paint and grain, pickets, rails and posts. The gallery's fence and the one in the game share it.
import { THREE, V3, M, paint, rng, tint, css, mix, clamp } from '../worldkit.js';
export const WHITE = 0xfaf1df, WOOD = 0xe2a65c;
export const PITCH = 0.4, SPAN = 2, TILE = 2;             // metres: picket slot, post to post, one repeat of the texture
const S = 128, BOARDS = [[0, 40], [40, 40]], FRAME = [80, 40], PLAIN = [120, 8]; export { BOARDS, FRAME, PLAIN }; // texture columns: two boards, posts and rails, bare colour
const tex = (natural, base = natural ? WOOD : WHITE) => paint('fence_' + (natural ? 'wood' : 'paint') + base, S, S, 0, (g) => {
  const dark = natural ? tint(base, -0.2, 0, -0.03) : base === WHITE ? 0xb9a9c4 : tint(base, -0.18), r = rng(natural ? 12 : 5), a = natural ? 0.42 : 0.15;
  g.fillStyle = css(base); g.fillRect(0, 0, S, S);
  // Grain: three long, broad streaks a board. No knots, cracks or nails.
  for (const [x0, w] of [...BOARDS, FRAME]) for (let i = 0; i < 3; i++) { const x = x0 + w * (0.27 + 0.23 * i + (r() - 0.5) * 0.1), l = 60 + r() * 40, y = r() * S, q = 1.6 + r() * 1.6, sw = (r() - 0.5) * 3;
    for (const yy of [y - S, y]) { g.fillStyle = css(dark, a); g.beginPath(); g.moveTo(x, yy); g.quadraticCurveTo(x + sw - q, yy + l / 2, x, yy + l); g.quadraticCurveTo(x + sw + q, yy + l / 2, x, yy); g.fill(); } }
}, { repeat: true });
// The paint glows a little through its texture, which keeps the shaded side a pale lilac white, not grey.
export const mat = (natural, base) => { const m = M(0xffffff, natural ? { tex: tex(true, base), glow: 0.1, rim: 0.12 } : { tex: tex(false, base), emissive: base === undefined || base === WHITE ? 0xe8d8f4 : base, glow: 0.4, rim: 0.16 }); if (!natural) m.emissiveMap = m.map; return m; };

// Little builder: flat faces with a brightness per corner.
export class Geo { constructor(tone) { this.tone = tone; this.p = []; this.n = []; this.t = []; this.c = []; }
  face(q, n) { const v = q.map((o) => V3(...o.p)), flip = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).dot(n) < 0;
    for (let i = 1; i < q.length - 1; i++) for (const k of flip ? [0, i + 1, i] : [0, i, i + 1]) { this.p.push(...q[k].p); this.n.push(n.x, n.y, n.z); this.t.push(...q[k].t); this.c.push(...this.tone.map((x) => x * (q[k].c ?? 1))); } }
  done() { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.t, 2], ['color', this.c, 3]]) g.setAttribute(k, new F(a, s)); return g; } }
export const U = ([x, w], k) => (x + 1 + clamp(k) * (w - 2)) / S, foot = (y) => mix(0.8, 1, clamp(y / 0.25)); // one soft shade at the ground, nothing else

// A picket: flat board, one straight cut to a point, a narrow chamfer round the front.
export function picket(w, h, t, z, col, v0, tone) {
  const g = new Geo(tone), a = w / 2, y0 = 0.035, B = 0.014, s = h - w * 0.56, O = [[a, y0], [a, s], [0, h], [-a, s], [-a, y0]], n = 5, F = z + t;
  const E = O.map((p, i) => { const q = O[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
  const I = O.map((p, i) => { const e = E[(i + 4) % n], f = E[i], b0 = i ? B : 0, b1 = i < 4 ? B : 0, d = e[0] * f[1] - e[1] * f[0]; return [p[0] + (b1 * e[1] - b0 * f[1]) / d, p[1] + (b0 * f[0] - b1 * e[0]) / d]; });
  const k = (p, zz, c = 1, C = col) => ({ p: [p[0], p[1], zz], t: [U(C, 0.5 + p[0] / w), p[1] / TILE + v0], c: c * foot(p[1]) });
  g.face(I.map((p) => k(p, F)), V3(0, 0, 1)); g.face(O.map((p) => k(p, z)), V3(0, 0, -1));
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, e = E[i], zf = i < 4 ? F - B : F, c = e[1] > 0.3 ? 1.04 : 0.92;
    if (i < 4) g.face([k(O[i], zf, 1.03, PLAIN), k(O[j], zf, 1.03, PLAIN), k(I[j], F, 1.03, PLAIN), k(I[i], F, 1.03, PLAIN)], V3(e[0], e[1], 1).normalize());
    g.face([k(O[i], z, c, PLAIN), k(O[j], z, c, PLAIN), k(O[j], zf, c, PLAIN), k(O[i], zf, c, PLAIN)], V3(e[0], e[1], 0)); }
  return g.done();
}
// A rail: plain sawn bar whose ends sit inside the posts.
export function rail(x0, x1, y, h, z0, z1, tone) {
  const g = new Geo(tone), side = (ya, za, ka, yb, zb, kb, n, c = 1) => { const q = (x, yy, zz, k) => ({ p: [x, yy, zz], t: [U(FRAME, k), (x - x0) / TILE], c }); g.face([q(x0, ya, za, ka), q(x1, ya, za, ka), q(x1, yb, zb, kb), q(x0, yb, zb, kb)], n); };
  side(y, z1, 0, y + h, z1, 0.6, V3(0, 0, 1)); side(y, z0, 1, y + h, z0, 0.4, V3(0, 0, -1)); side(y + h, z0, 0.4, y + h, z1, 0.6, V3(0, 1, 0), 1.03); side(y, z0, 0.9, y, z1, 1, V3(0, -1, 0), 0.85); return g.done();
}
// A post: square, narrow chamfers, the top cut to a low point so rain runs off. The same from all four sides, and its shade depends only on the height above the ground,
// so the posts of two neighbours or of a corner fall exactly together, also when one fence is taller.
const TOP = 0.075;
export function post(w, h, tone) {
  const g = new Geo(tone), a = w / 2, b = 0.016, y1 = h - TOP, ys = [0, 0.25, y1], rot = ([x, y, z], i) => [[x, y, z], [z, y, -x], [-x, y, -z], [-z, y, x]][i], N = (n, i) => V3(...rot(n, i)).normalize();
  for (let i = 0; i < 4; i++) { const P = (x, y, z, u, C = FRAME, c = 1) => ({ p: rot([x, y, z], i), t: [U(C, u), y / TILE], c: c * foot(y) });
    for (let j = 1; j < 3; j++) { const [lo, hi] = [ys[j - 1], ys[j]];
      g.face([P(b - a, lo, a, 0), P(a - b, lo, a, 1), P(a - b, hi, a, 1), P(b - a, hi, a, 0)], N([0, 0, 1], i));
      g.face([P(a - b, lo, a, 0, PLAIN), P(a, lo, a - b, 1, PLAIN), P(a, hi, a - b, 1, PLAIN), P(a - b, hi, a, 0, PLAIN)], N([1, 0, 1], i)); }
    g.face([P(b - a, y1, a, 0, PLAIN), P(a - b, y1, a, 1, PLAIN), P(0, h, 0, 0.5, PLAIN)], N([0, a, TOP], i)); g.face([P(a - b, y1, a, 0, PLAIN), P(a, y1, a - b, 1, PLAIN), P(0, h, 0, 0.5, PLAIN)], N([1, 2 * a / TOP, 1], i));
    g.face([P(0, 0, 0, 0.5, PLAIN), P(b - a, 0, a, 0, PLAIN), P(a - b, 0, a, 1, PLAIN), P(a, 0, a - b, 1, PLAIN)], V3(0, -1, 0)); }
  return g.done();
}
