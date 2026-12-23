// Second round, plain: a bright lawn inside a fat white picket fence, with one sign shaped like a house beside the gate.
import { Model, THREE, lathe, tube, smooth, spread, clamp, sstep, TAU } from '../worldkit.js';
import { woodMat, plain, shine, RED, GRAPE, WHITE } from './_plain.js';
import { slab, POST } from './_p_village.js';
const GATE = 2.4, OUT = 0.13, GX = GATE / 2 + 0.16, FH = 0.85, KERB = 0.24; // gate opening; how far the border stands outside the inside size
const dims = (o = {}) => { const s = o.size || [12, 0.9, 10]; return { w: clamp(s[0], 4, 32), d: clamp(s[2], 4, 32), fence: o.fence !== false }; };
const signAt = (w, d) => [-Math.max(GX + 1.05, Math.min(2.75, w / 2 - 0.4)), d / 2 + OUT + 0.55]; // left of the gate, a step in front of the border
// one fat picket in 22 triangles: flat face, soft bevel, broad point
function picket(w, h, t) {
  const a = w / 2, b = 0.05, O = [[-a, 0], [a, 0], [a, h - 0.17], [0, h], [-a, h - 0.17]], I = [[-a + b, 0], [a - b, 0], [a - b, h - 0.2], [0, h - 0.06], [-a + b, h - 0.2]], pos = [], z = t / 2, V = (p, q) => [p[0], p[1], q];
  const quad = (p, q, r, s) => pos.push(...p, ...q, ...r, ...p, ...r, ...s);
  for (let i = 1; i < 5; i++) { const j = (i + 1) % 5; quad(V(O[i], -z), V(O[j], -z), V(O[j], z - b), V(O[i], z - b)); quad(V(O[i], z - b), V(O[j], z - b), V(I[j], z), V(I[i], z)); }
  for (let i = 1; i < 4; i++) { pos.push(...V(I[0], z), ...V(I[i], z), ...V(I[i + 1], z)); pos.push(...V(O[0], -z), ...V(O[i + 1], -z), ...V(O[i], -z)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return smooth(g, 0.6);
}
function sign(m, x, z) {
  const n = m.node('sign', [x, 0, z]), toy = shine(WHITE, { glow: 0 }), o = { in: n, ao: false };
  m.add(lathe([[0.16, 0], [0.11, 0.9]], { seg: 8, fillet: 0, steps: 1, cos: 0.2 }), woodMat(POST), o);
  m.add(slab([[-0.5, 0.72, 0.1], [0.5, 0.72, 0.1], [0.56, 1.35, 0], [0, 1.8, 0], [-0.56, 1.35, 0]], 0.3, { bevel: 0.06, steps: 1 }), toy, { ...o, tone: 0xfff0cc });
  m.add(slab([[-0.8, 1.2, 0.09], [-0.68, 1.1, 0.09], [0, 1.66, 0.1], [0.68, 1.1, 0.09], [0.8, 1.2, 0.09], [0.12, 1.96, 0.12], [-0.12, 1.96, 0.12]], 0.44, { bevel: 0.07, steps: 1 }), toy, { ...o, tone: RED });
  m.add(slab([[-0.15, 0.78, 0], [0.15, 0.78, 0], [0.15, 1.24, 0.14], [-0.15, 1.24, 0.14]], 0.38, { bevel: 0, steps: 2 }), toy, { ...o, tone: GRAPE }); // the door shows on both sides
}
export default {
  id: 'home_plot', label: 'Home Plot', family: 'Furniture', size: [12, 0.9, 10],
  build(opts = {}) {
    const { w, d, fence } = dims(opts), m = new Model(), X = w / 2 + OUT, Z = d / 2 + OUT, white = shine(0xfffaf0, { glow: 0.2 }), wood = woodMat(POST), o = { ao: false };
    m.add(new THREE.PlaneGeometry(2 * X, 2 * Z).rotateX(-Math.PI / 2), plain(0x8fe04c, { offset: 2 }), { ...o, p: [0, 0.02, 0], shadow: false });
    // sides: middle, yaw, length. The outside of the fence faces out
    const sides = [[0, -Z, Math.PI, 2 * X], [-X, 0, -TAU / 4, 2 * Z], [X, 0, TAU / 4, 2 * Z]], fx = (X + GX) / 2, front = [[-fx, Z, 0, X - GX], [fx, Z, 0, X - GX]], bar = (l, h, t) => tube([[-l / 2, h / 2, 0], [l / 2, h / 2, 0]], t / 2, h / 2, { seg: 8, rings: 1, square: 5, caps: false });
    if (fence) for (const [x, z, a, l] of sides) {
      const g = picket(0.62, FH, 0.14), s = Math.sin(a), c = Math.cos(a);
      m.add(bar(l, 0.17, 0.12), wood, { ...o, p: [x - s * 0.1, 0.36, z - c * 0.1], r: [0, a, 0] });
      for (const q of spread(l - 0.4, 0.95)) m.add(g, white, { ...o, p: [x + c * q.x, 0, z - s * q.x], r: [0, a, 0], shade: (_, y) => 0.86 + 0.18 * sstep(0, 0.35, y) });
    }
    for (const [x, z, a, l] of fence ? front : [...sides, ...front]) m.add(bar(l, KERB, 0.26), wood, { ...o, p: [x, 0, z], r: [0, a, 0] });
    const post = lathe([[0.2, 0], [0.15, 0.9], [0.22, 1.02], [0.17, 1.18], [0, 1.25]], { seg: 8, fillet: 0, steps: 1, cos: 0.2 });
    for (const [x, z] of [[-X, -Z], [X, -Z], [-X, Z], [X, Z], [-GX, Z], [GX, Z]]) m.add(post, wood, { ...o, p: [x, 0, z] });
    sign(m, ...signAt(w, d)); return m.done({ ao: 0 });
  },
  animate(group, t) { const s = group.getObjectByName('sign'); if (s) s.rotation.z = 0.03 * Math.sin(t * TAU / 3); },
  variants: [{ label: 'Picket fence, 12 x 10 m', opts: {} }, { label: 'Low kerb (fence off)', opts: { fence: false } }, { label: 'Small 6 x 5 m', opts: { size: [6, 0.9, 5] } }, { label: 'Big 20 x 16 m', opts: { size: [20, 0.9, 16] } }],
  hitbox: (opts = {}) => {
    const { w, d, fence } = dims(opts), X = w / 2 + OUT, Z = d / 2 + OUT, h = fence ? FH - 0.03 : KERB, t = fence ? 0.24 : 0.26, note = fence ? 'picket fence' : 'low kerb, step over', fw = X - GX, [sx, sz] = signAt(w, d);
    return [{ type: 'box', size: [2 * X, h, t], pos: [0, 0, -Z], note }, ...[-1, 1].flatMap((s) => [{ type: 'box', size: [t, h, 2 * Z], pos: [s * X, 0, 0], note }, { type: 'box', size: [fw, KERB, 0.26], pos: [s * (GX + fw / 2), 0, Z], note: 'low kerb, step over' }, { type: 'cylinder', size: [0.18, 1.24], pos: [s * GX, 0, Z], note: 'gate post' }]),
      { type: 'box', size: [1.2, 1.2, 0.36], pos: [sx, 0.72, sz], note: 'sign' }, { type: 'cylinder', size: [0.13, 0.75], pos: [sx, 0, sz], note: 'sign post' }];
  },
  notes: 'A bright patch of lawn inside a fat white picket fence, with one sign shaped like a house beside the gate. It says: home goes here. Any size works: a longer side gets more pickets, and the gate stays 2.4 m wide. Fence and sign are solid, and the low kerb at the front is easy to step over.',
};
