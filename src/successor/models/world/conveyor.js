// Conveyor Belt: chunky rubber slats run over the top, round two end drums and back underneath, between two bevelled toy rails.
// The belt is four rigid nodes (top, drumF, bottom, drumB). A quarter turn of a drum is exactly one slat, so in the time the runs slide
// one slat the drums turn 90 degrees, every slat lands where its neighbour began, and the loop closes without a jump. Speed is in m/s.
import { Model, M, heartPts, warp, C, V3, TAU, lathe, extrude, rbox, skinGrid, spread, sstep } from '../worldkit.js';

const TOP = 0.6, R = 0.257, CY = TOP - R, PITCH = R * Math.PI / 2, THICK = 0.105, RAIL = 0.18, SIZE = [2.3, TOP, 4];
const BELT = 0xff5c92, BELT_LOW = 0xc23a74, CREAM = 0xfff3d2, BLUE = 0x55bdf8, DEEP = 0x79a6ff, SET = 0.03, PETAL = 0xff5c92;

// Every measure that follows from the size: used by build, animate and hitbox alike.
function plan(o = {}) {
  const s = o.size || SIZE, w = Math.max(1, s[0]), d = Math.max(1.4, s[2]), run = d - 2 * 0.31, n = Math.max(1, Math.round(run / PITCH));
  return { w, d, run, n, p: run / n, belt: w - 2 * (RAIL + SET) - 0.05, speed: o.speed ?? 3 };
}

// One slat: a loaf-shaped bar along X, top at y = 0. Its ends are rounded too.
function slat(w, d, low) {
  const h = THICK, H = d / 2, sec = low ? [[-H, -h], [H, -h], [H, -0.05], [H - 0.05, -0.006], [-H + 0.05, -0.006], [-H, -0.05]]
    : [[-H + 0.02, -h], [H - 0.02, -h], [H, -h + 0.03], [H, -0.066], [H - 0.022, -0.03], [H - 0.07, -0.009], [0, 0], [-H + 0.07, -0.009], [-H + 0.022, -0.03], [-H, -0.066], [-H, -h + 0.03]];
  const X = low ? [[-w / 2, 1], [w / 2, 1]] : [[-w / 2, 0.76], [-w / 2 + 0.045, 1], [w / 2 - 0.045, 1], [w / 2, 0.76]], my = -h * 0.55;
  return skinGrid(sec.length, X.length - 1, (u, v) => { const [z, y] = sec[Math.round(u * sec.length) % sec.length], [x, k] = X[Math.round(v * (X.length - 1))], e = (1 - k) * 0.14; return V3(x, my + (y - my) * k, Math.sign(z) * Math.max(0, Math.abs(z) - e)); }, { capA: true, capB: true });
}
// Leave out the triangles on the hidden back of a badge that is pressed onto something (everything below -5 mm on one axis).
function trim(g, axis = 'getZ') {
  const P = g.attributes.position, keep = []; for (let i = 0; i < P.count; i += 3) if (Math.max(P[axis](i), P[axis](i + 1), P[axis](i + 2)) > -0.005) keep.push(i, i + 1, i + 2);
  g.setIndex(keep); return g.toNonIndexed();
}
// A raised arrow bar lying on the slat, pointing at +Z (dir 1) or -Z. The hidden underside is left out.
function chevron(w, dir) {
  const a = w / 2, rise = 0.235, t = 0.165, b = -(rise + t) / 2, g = extrude([[-a, b], [0, b + rise, 0.03], [a, b], [a, b + t], [0, b + rise + t], [-a, b + t]], 0.09, { bevel: 0.028, round: 0.045, steps: 1, bseg: 1 }).rotateX(Math.PI / 2);
  if (dir < 0) g.rotateY(Math.PI); // picture +Y became +Z
  return trim(g, 'getY');
}
const stadium = (len, r, k = 8) => { const o = []; for (const s of [1, -1]) for (let i = 0; i <= k; i++) { const a = (i / k - 0.5) * Math.PI; o.push([s * (len / 2 - r + Math.cos(a) * r), s * Math.sin(a) * r, 0]); } return o; };
// Four fat petals: looks the same after a quarter turn, which is all a drum turns before it loops.
const petals = (r) => Array.from({ length: 24 }, (_, i) => { const a = (i + 0.5) / 24 * TAU, q = r * (0.42 + 0.58 * Math.sqrt(Math.abs(Math.cos(a * 2)))); return [Math.cos(a) * q, Math.sin(a) * q, 0]; });

export default {
  id: 'conveyor', label: 'Conveyor Belt', family: 'Contraptions', size: SIZE,
  build(opts = {}) {
    const { w, d, run, n, p, belt, speed } = plan(opts), dir = speed < 0 ? -1 : 1, m = new Model();
    const rubber = M(0xffffff, { tex: 'paint' }), enamel = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.03 });
    const paint = (g, tone, o = {}) => m.add(g, enamel, { tone, ...o });

    // ---- belt
    const nodes = { top: m.node('top', [0, TOP, 0]), drumF: m.node('drumF', [0, CY, run / 2]), bottom: m.node('bottom', [0, CY - R, 0]), drumB: m.node('drumB', [0, CY, -run / 2]) };
    const full = slat(belt, PITCH - 0.022), low = slat(belt, PITCH - 0.022, true), marks = spread(belt, 1.45), cw = Math.min(1.0, marks[0].p - 0.24), chev = chevron(cw, dir);
    const shade = (x, y) => (1 - 0.3 * sstep(0.2, 0.0, belt / 2 - Math.abs(x))) * (0.5 + 0.5 * sstep(-0.07, -0.012, y));
    const bar = (node, o) => { m.add(full, rubber, { in: node, tone: BELT, shade, ao: false, ...o }); };
    const barWith = (node, a, z) => { // slat + its arrows, at angle a round a drum, or flat at z on a run (a = 0 top, PI bottom)
      const c = Math.cos(a), s = Math.sin(a), at = z == null ? (q) => [0, c * (R + q), s * (R + q)] : (q) => [0, c * q, z];
      bar(node, { p: at(0), r: [a, 0, 0] });
      for (const k of marks) { const q = at(-0.012); q[0] = k.x; m.add(chev, rubber, { in: node, tone: CREAM, ao: false, p: q, r: [a, 0, 0] }); }
    };
    for (let k = 0; k < n; k++) {
      barWith(nodes.top, 0, -run / 2 + k * p);
      if (k === 0 || k === n - 1) barWith(nodes.bottom, Math.PI, run / 2 - k * p); // the two that can be glimpsed under the ends match the drum slats exactly
      else m.add(low, rubber, { in: nodes.bottom, tone: BELT_LOW, ao: false, p: [0, 0, run / 2 - k * p], r: [Math.PI, 0, 0] });
    }
    for (const a of [0, 1]) { barWith(nodes.drumF, a * Math.PI / 2); barWith(nodes.drumB, Math.PI + a * Math.PI / 2); }
    // what shows between the slats: the bed and the drums themselves
    m.add(rbox(belt, 0.3, run, 0.02, { seg: 1 }), rubber, { tone: 0x8c2356, p: [0, CY - 0.15, 0] });
    for (const s of [-1, 1]) m.add(lathe([[R - THICK - 0.01, -belt / 2], [R - THICK - 0.01, belt / 2]], { seg: 12, fillet: 0 }), rubber, { tone: 0x8c2356, ao: false, p: [0, CY, s * run / 2], r: [0, 0, Math.PI / 2] });

    // ---- rails: fat rounded side plates, a deeper inlay, a row of roller caps
    const rail = extrude(stadium(d, 0.29), RAIL, { bevel: 0.055, bseg: 2 }), inlay = trim(extrude(stadium(d - 0.16, 0.205), 0.05, { bevel: 0.015, bseg: 1 }));
    const cap = lathe([[0.13, 0], [0.13, 0.04], [0.095, 0.072], [0, 0.085]], { seg: 12, fillet: 0, cos: 0 });
    const foot = warp(rbox(0.32, 0.2, 0.5, 0.06, { seg: 1 }), (v) => { v.z *= 1 - v.y * 0.9; }, 0.2);
    const caps = spread(run - 0.42, 0.62), feet = spread(d - 0.7, 1.7, 2);
    for (const s of [-1, 1]) {
      const F = s * (w / 2 - SET), X = F - s * RAIL / 2;
      paint(rail, BLUE, { p: [X, 0.355, 0], r: [0, Math.PI / 2, 0] });
      paint(inlay, DEEP, { p: [F - s * 0.012, 0.35, 0], r: [0, s * Math.PI / 2, 0] });
      if (run > 1) for (const c of caps) if (c.n > 2 && c.i === c.n >> 1) paint(trim(extrude(heartPts(0.33, 20), 0.09, { bevel: 0.03, round: 0, bseg: 1 })), BELT, { p: [F + s * 0.045, 0.335, c.x], r: [0, s * Math.PI / 2, 0] }); else paint(cap, CREAM, { p: [F + s * 0.01, 0.35, c.x], r: [0, 0, -s * Math.PI / 2] });
      for (const f of feet) paint(foot, C.gold, { p: [X + s * 0.03, 0, f.x] });
      for (const k of ['drumF', 'drumB']) { // big flower caps on the drum axles: they turn with the belt
        const c = { in: nodes[k], ao: false };
        m.add(lathe([[0.215, 0], [0.215, 0.05], [0.185, 0.075], [0, 0.075]], { seg: 16, fillet: 0 }), rubber, { tone: CREAM, ...c, p: [F, 0, 0], r: [0, 0, -s * Math.PI / 2] });
        m.add(trim(extrude(petals(0.17), 0.06, { bevel: 0.02, round: 0, bseg: 1 })), rubber, { tone: PETAL, ...c, p: [F + s * 0.07, 0, 0], r: [0, s * Math.PI / 2, 0] });
        m.add(lathe([[0.06, 0], [0.05, 0.03], [0, 0.04]], { seg: 8, fillet: 0.02, steps: 1, cos: 0 }), rubber, { tone: C.gold, ...c, p: [F + s * 0.09, 0, 0], r: [0, 0, -s * Math.PI / 2] });
      }
    }
    return m.done();
  },
  animate(g, t, opts = {}) {
    const { p, speed } = plan(opts), s = (((speed * t) % p) + p) % p, a = s / p * Math.PI / 2, N = (k) => g.getObjectByName(k);
    N('top').position.z = s; N('bottom').position.z = -s; N('drumF').rotation.x = a; N('drumB').rotation.x = a;
  },
  variants: [
    { label: 'Forward', opts: { speed: 3 } }, { label: 'Reversed', opts: { speed: -3 } },
    { label: 'Short', opts: { size: [2.3, 0.6, 2], speed: 3 } }, { label: 'Long', opts: { size: [2.3, 0.6, 9], speed: 3 } }, { label: 'Wide', opts: { size: [5.2, 0.6, 4], speed: 3 } },
  ],
  hitbox: (opts = {}) => { const { w, d, speed } = plan(opts); return [{ type: 'box', size: [w, TOP, d], pos: [0, 0, 0], conveyor: [0, speed], note: 'solid, carries you along the arrows' }]; },
  notes: 'A toy factory belt: chunky pink rubber slats with raised cream arrows roll over the top, wrap round the end drums and go back underneath, between fat sky blue rails with roller caps and one heart button on each side. The belt slides and the flower wheels at the ends turn with it, and negative speed flips the arrows and the motion. The whole piece is solid; the top carries Pip along the arrows, and longer or wider belts get more slats, caps, feet and arrow lanes.',
};
