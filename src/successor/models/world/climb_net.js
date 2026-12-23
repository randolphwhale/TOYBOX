// Climbing Net. One idea: a fat, soft rope net that hangs a little loose, laced with loops onto a chunky timber frame.
//
// Options (as in src/parts/climb.js): width, height (metres, any size), frame (false = only the net, to hang from something).
// The rope cell is always 0.6 m: a bigger net gets more ropes, never bigger ones. The climbing plane is local z = 0.
// Node `net` = the ropes that move. Its belly is modelled in +Z and its edges lie at z = 0, so scaling the node in Z makes the
// middle breathe in the wind while every lashing on the frame stays tied. That costs the game nothing.
import { Model, mats, M, C, V3, TAU, skinGrid, loft, lathe, ball, tube, clamp } from '../worldkit.js';

const CELL = 0.6, ROPE = 0.056, HEM = 0.066, POST = 0.155;
const dims = (o = {}) => { const s = o.size || []; return { W: clamp(o.width ?? s[0] ?? 3, 0.6, 32), H: clamp(o.height ?? s[1] ?? 4, 0.6, 32), frame: o.frame !== false }; };
// constant pitch, centred; the odd bit left over goes to the two outer cells
const lines = (a, b) => { const n = Math.max(1, Math.round((b - a) / CELL) - 1), c = (a + b) / 2; return Array.from({ length: n }, (_, i) => c + (i - (n - 1) / 2) * CELL); };

// Rope through exact points (one ring of `sides` at each), rope twist at a fixed size in metres.
function rope(pts, r, sides = 5, caps = false) {
  const n = pts.length - 1, f = pts.map((p, i) => { const T = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), S = V3(0, 0, 1).cross(T).normalize(); return [p, S, T.clone().cross(S)]; });
  const g = skinGrid(sides, n, (u, v) => { const [p, S, N] = f[Math.round(v * n)], a = u * TAU; return p.clone().addScaledVector(S, Math.cos(a) * r).addScaledVector(N, Math.sin(a) * r); }, { capA: caps, capB: caps });
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.25); return g;
}
// knot: a fat rounded lump with the same rope twist on it
const knot = (r, a, b, sx = 1, sy = 1, sz = 1) => { const g = ball(r, a, b, sx, sy, sz), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.25); return g; };
// lashing: a loop of rope round two things, in the plane across them
const loop = (rx, ry, r = 0.034, seg = 5) => { const g = tube(Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU; return [Math.sin(a) * rx, 0, Math.cos(a) * ry]; }), r, r, { closed: true, seg, rings: 8 }); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.25); return g; };

export default {
  id: 'climb_net', label: 'Climbing Net', family: 'Climbing', size: [3, 4, 0.2],
  build(opts = {}) {
    const { W, H, frame } = dims(opts), m = new Model(), net = m.node('net'), I = { in: net };
    const hemp = M(0xfff0cc, { tex: 'rope', glow: 0.14 }), wood = M(0xe89250, { tex: 'wood', glow: 0.08 }), paint = mats.paint(0x9a5cf0);
    const X = W / 2 - 0.085, T = H - 0.075, B = 0.145, big = W * H > 30, huge = W * H > 110; // long nets are seen from further off: fewer sides, never fewer ropes
    const belly = Math.min(0.16, 0.03 + 0.04 * Math.min(W, H)), sag = Math.min(0.1, 0.03 * H);
    // where a point of the flat net really hangs
    const hang = (x, y, dy = 0) => { const a = clamp(1 - (x / X) ** 2), v = clamp((y - B) / (T - B)), b = Math.sin(v * Math.PI); return V3(x, y - sag * a * Math.sqrt(b) + dy, belly * a * b); };
    const xs = lines(-X, X), ys = lines(B, T), R = [-X, ...xs, X], S = [B, ...ys, T];
    // between two knots a rope droops (rows) or wanders a little (uprights)
    const run = (stops, at, k) => { const o = []; stops.forEach((s, i) => { o.push(at(s, 0)); const e = stops[i + 1]; if (e != null && !huge) o.push(at((s + e) / 2, k(i))); }); return o; };
    for (const y of ys) m.add(rope(run(R, (x, d) => hang(x, y, d), () => -0.05), ROPE, big ? 4 : 5), hemp, I);
    xs.forEach((x, j) => m.add(rope(run(S, (y, d) => { const p = hang(x, y); p.x += d; return p; }, (i) => ((i + j) % 2 ? 0.018 : -0.018)), ROPE, big ? 4 : 5), hemp, I));
    ys.forEach((y, i) => xs.forEach((x, j) => { const p = hang(x, y); m.add(knot(0.125, huge ? 4 : big ? 5 : 7, huge ? 3 : big ? 4 : 5, 1, 0.88, 0.9), hemp, { ...I, p: [p.x, p.y, p.z], r: [0, 0, (i + j) % 2 ? 0.5 : -0.5], tone: 0xfff0d8 }); }));
    // hem: a fatter rope all round, its bottom edge hanging in a shallow curve
    const hemPts = (a, b, n, f) => Array.from({ length: n + 1 }, (_, i) => f(a + (b - a) * i / n));
    for (const s of [-1, 1]) m.add(rope(hemPts(B, T, Math.max(2, ys.length), (y) => V3(s * X, y, 0)), HEM, 6), hemp, { ...I, tone: 0xffecc8 });
    for (const y of [B, T]) m.add(rope(hemPts(-X, X, Math.max(2, xs.length + 1), (x) => V3(x, y, 0)), HEM, 6), hemp, { ...I, tone: 0xffecc8 });
    for (const s of [-1, 1]) for (const y of [B, T]) m.add(knot(0.14, 8, 5), hemp, { ...I, p: [s * X, y, 0], tone: 0xffecc8 });
    for (const y of ys) for (const s of [-1, 1]) m.add(knot(0.1, big ? 5 : 6, big ? 3 : 4, 0.9, 1, 1), hemp, { ...I, p: [s * X, y, 0], tone: 0xffecc8 });
    for (const x of xs) for (const y of [B, T]) m.add(knot(0.1, big ? 5 : 6, big ? 3 : 4, 1, 0.9, 1), hemp, { ...I, p: [x, y, 0], tone: 0xffecc8 });

    if (!frame) { // eyes to hang it by
      for (const x of [-X, ...xs, X]) m.add(loop(0.075, 0.1), hemp, { p: [x, H - 0.0, 0], r: [0, 0, Math.PI / 2] });
      return m.done({ ground: false });
    }
    const PX = W / 2 + 0.12, top = H + 0.3;
    for (const s of [-1, 1]) {
      const at = { p: [s * PX, 0, 0] };
      const n = Math.max(3, Math.round(H)), prof = Array.from({ length: n + 1 }, (_, i) => { const v = i / n, r = POST * (1 + 0.13 * (1 - v) ** 2 + 0.05 * Math.sin(i * 2.4 + s)); return [v * top, r, r, 0, 2.4, 0.012 * Math.sin(i * 1.9 + s * 2)]; });
      m.add(loft(prof, { seg: 10, rings: n, capA: false }), wood, at);
      m.add(lathe([[0.2, 0], [0.265, 0, 0.03], [0.265, 0.12, 0.05], [0.205, 0.2, 0.04], [0.205, 0.27, 0.03], [0.14, 0.28]], { seg: 12, steps: 1, cos: 0.2 }), paint, at);
      m.add(lathe([[0.13, 0], [0.225, 0, 0.03], [0.235, 0.1, 0.05], [0.14, 0.23, 0.08], [0, 0.26]], { seg: 12, steps: 1, cos: 0.2 }), paint, { p: [s * PX, top - 0.04, 0] });
      for (const y of ys) m.add(loop(0.24, 0.195, 0.036, big ? 4 : 5), hemp, { p: [s * (PX - 0.06), y, 0], r: [0, 0, s * 0.16] });
      m.add(loop(0.24, 0.2), hemp, { p: [s * (PX - 0.06), B + 0.23, 0], r: [0, 0, -s * 0.3] });
    }
    const n = Math.max(2, Math.round(W));
    m.add(tube(Array.from({ length: n + 1 }, (_, i) => [-PX + i * 2 * PX / n, H + 0.12, 0]), 0.13, 0.13, { seg: 9, rings: n, caps: false, up: V3(0, 1, 0) }), wood);
    for (const x of xs) m.add(loop(0.21, 0.168, 0.036, big ? 4 : 5), hemp, { p: [x, H + 0.055, 0], r: [0, 0, Math.PI / 2 + 0.16] });
    // the timber is still a little alive
    const leaf = mats.leaves(C.leafLight), lx = -PX + Math.min(0.42, W * 0.2);
    for (const [a, l] of [[0.8, 0.36], [-0.65, 0.28]]) m.add(tube([[0, 0, 0], [0, l * 0.5, 0.02], [0, l, 0.06]], (v) => 0.012 + 0.1 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.08)), 0.018, { seg: 6, rings: 5, up: V3(0, 0, 1) }), leaf, { p: [lx, H + 0.23, 0.02], r: [0, 0, a] });
    return m.done();
  },
  animate(group, t) {
    const n = group.getObjectByName('net'); if (!n) return;
    n.scale.z = 1 + 0.4 * Math.sin(t * 1.25) + 0.12 * Math.sin(t * 2.5 + 1);
  },
  variants: [{ label: 'Small', opts: { width: 1.5, height: 2 } }, { label: 'Large', opts: { width: 6, height: 6 } }, { label: 'Net only, no frame', opts: { frame: false } }],
  hitbox: (opts = {}) => { const { W, H, frame } = dims(opts); return [
    { type: 'box', size: [W, H, 1], pos: [0, 0, 0], sensor: true, note: 'climb it from the front or the back' },
    ...(frame ? [...[-1, 1].map((s) => ({ type: 'box', size: [0.34, H + 0.5, 0.34], pos: [s * (W / 2 + 0.12), 0, 0], note: 'post' })), { type: 'box', size: [W, 0.25, 0.26], pos: [0, H, 0], oneWay: true, note: 'top beam, stand on it; one way so that it never blocks the climb over the top' }] : []),
  ]; },
  notes: 'A thick, soft rope net with fat knots, laced onto a round timber frame that still grows two leaves. The middle of the net swells and settles in the wind while the edges stay tied. Climb it from both sides; the posts are solid and you can stand on the top beam. Any width and height: the ropes always stay 60 cm apart.',
};
