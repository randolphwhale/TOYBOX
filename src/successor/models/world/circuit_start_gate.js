// Race Start Gate. One idea: a giant wooden runner stands over the track. Trainers and striped socks are the feet, wooden legs with
// ball knees are the posts, a huge pair of running shorts is the beam, and the race number pinned to them holds the start lamps.
//
// Nodes: lamp0, lamp1, lamp2 (setLamps(group, 0..3 | 'go')), barrier (hinged on the ground: rotation.x 0 up .. PI / 2 flat).
import { Model, THREE, M, C, V3, TAU, mix, clamp, rbox, loft, lathe, tube, extrude, ball, paint, spread, warp, skinGrid, sstep } from '../worldkit.js';
import { toy, goldMat, groundLine, lamps, setLamps, countdown, LAMP_VARIANTS, NAVY, CREAM } from './_racegates.js';

const BLUE = 0x3d8dff, ROSE = 0xff4f8b, MINT = 0x74e8b4, SKIN = 0xf2bd78;
const clearW = (o) => clamp(o.width ?? 8, 4, 24), postX = (W) => W / 2 + 0.35, SH = 1.2, HZ = 0.62, BH = 0.82;                 // hinge line, barrier height

function shoe(M0, s, X, pt) {
  const m = { add: (g, mat, o) => M0.add(g, mat, { ...o, p: [s * X + (o.p[0] - s * X) * SH, o.p[1] * SH, o.p[2] * SH], s: (Array.isArray(o.s) ? o.s : [1, 1, 1]).map((k) => k * SH) }) };
  const o = (t) => ({ p: [s * X, 0, 0], s: [s, 1, 1], tone: t });
  // rings along z (heel to toe): half width, top height
  const S = [[-0.6, 0.1, 0.3], [-0.54, 0.2, 0.44], [-0.3, 0.235, 0.52], [0, 0.235, 0.45], [0.28, 0.265, 0.34], [0.48, 0.25, 0.28], [0.6, 0.16, 0.2], [0.65, 0.05, 0.13]];
  const at = (v) => { const x = v * (S.length - 1), i = Math.min(S.length - 2, Math.floor(x)), f = x - i; return S[i].map((a, k) => mix(a, S[i + 1][k], f)); };
  m.add(skinGrid(12, 11, (u, v) => { const [z, w, h] = at(v), a = u * TAU, c = Math.cos(a), n = Math.sin(a), k = 1 / Math.pow(Math.abs(c) ** 2.6 + Math.abs(n) ** 2.6, 1 / 2.6); return V3(c * k * w, 0.12 + h / 2 + n * k * h / 2, z); }, { capA: true, capB: true }), pt, o(ROSE));
  // sole: thick, turned up at the toe, with a coloured cushion line
  const sole = (g0, h, y) => { const out = []; for (const [z, w] of [[-0.64, 0.12], [-0.56, 0.25], [-0.3, 0.275], [0, 0.265], [0.3, 0.3], [0.52, 0.28], [0.66, 0.16]]) out.push([w + g0, z]); const pts = [...out.map(([w, z]) => [w, z, 0]), ...out.slice().reverse().map(([w, z]) => [-w, z, 0])]; const g = extrude(pts, h, { bevel: 0.045, bseg: 1, steps: 1 }); g.rotateX(Math.PI / 2); g.translate(0, h / 2 + y, 0); return warp(g, (v) => { v.y += 0.09 * sstep(0.35, 0.7, v.z) * (v.y > 0.05 ? 1 : 0.55); }, 0.5); };
  m.add(sole(0, 0.2, 0), pt, o(CREAM)); m.add(sole(-0.01, 0.08, 0.17), pt, o(MINT));
  // toe cap, tongue, laces, side flash (a comet), heel tab
  m.add(skinGrid(12, 5, (u, v) => { const [z, w, h] = at(mix(4.35, 7, v) / 7), a = u * TAU, c = Math.cos(a), n = Math.sin(a), k = 1 / Math.pow(Math.abs(c) ** 2.6 + Math.abs(n) ** 2.6, 1 / 2.6); return V3(c * k * (w + 0.022), 0.12 + h / 2 + n * k * (h / 2 + 0.022), z + 0.022 * v); }, { capA: true, capB: true }), pt, o(CREAM));
  for (let i = 0; i < 3; i++) { const z = 0.03 + i * 0.105, y = 0.565 - i * 0.05; m.add(tube([[-0.17, y - 0.07, z - 0.02], [0, y, z], [0.17, y - 0.07, z - 0.02]], 0.036, 0.03, { seg: 5, rings: 4 }), pt, o(CREAM)); }
  for (const q of [-1, 1]) { m.add(tube([[0, 0.6, -0.02], [q * 0.13, 0.7, 0.04], [q * 0.2, 0.6, 0.12], [q * 0.08, 0.57, 0.06], [0, 0.6, -0.02]], 0.03, 0.03, { seg: 4, rings: 8 }), pt, o(CREAM)); }
  for (const q of [-1, 1]) m.add(extrude([[-0.3, 0.02, 0.02], [0.08, -0.09, 0.03], [0.17, 0.02, 0.06], [0.08, 0.12, 0.03]], 0.06, { bevel: 0.02, bseg: 1, steps: 2 }), pt, { p: [s * X + q * 0.236, 0.385, -0.14], r: [0, q * Math.PI / 2, 0], s: [-q, 1, 1], tone: CREAM });
  m.add(rbox(0.13, 0.26, 0.09, 0.035, { seg: 1 }), pt, { p: [s * X, 0.27, -0.585], r: [0.12, 0, 0], tone: MINT });
}

function leg(m, s, X, pt, gold) {
  const p = [s * X, 0, -0.2], P = (t) => ({ p, tone: t });
  // sock: two stripes and a fat rolled cuff
  m.add(lathe([[0.22, 0.5], [0.235, 0.75], [0.225, 0.95], [0.265, 1.45], [0.265, 1.55]], { seg: 14, fillet: 0 }), pt, P(0xfffaf0));
  for (const [y, r, t] of [[1.0, 0.243, BLUE], [1.21, 0.262, ROSE]]) m.add(lathe([[0.2, 0], [r, 0], [r + 0.008, 0.12], [0.2, 0.12]], { seg: 14, fillet: 0 }), pt, { p: [p[0], y, p[2]], tone: t });
  m.add(lathe([[0.18, 1.46], [0.32, 1.46], [0.325, 1.68], [0.18, 1.68]], { seg: 14, fillet: 0.07, steps: 1 }), pt, P(0xfffaf0));
  // turned wooden shin, ball knee with a brass pin, thigh
  m.add(lathe([[0.21, 1.6], [0.235, 1.82], [0.17, 2.02], [0.1, 2.06]], { seg: 14, fillet: 0, cos: 0.2 }), pt, P(SKIN));
  m.add(ball(0.24, 12, 7), pt, { p: [p[0], 2.24, p[2]], tone: 0xe39a4e });
  for (const f of [-1, 1]) m.add(lathe([[0.09, 0], [0.09, 0.05], [0, 0.06]], { seg: 10, fillet: 0.02, steps: 1 }), gold, { p: [p[0], 2.24, p[2] + f * 0.21], r: [f * Math.PI / 2, 0, 0] });
  m.add(lathe([[0.1, 2.42], [0.19, 2.48], [0.27, 2.95], [0.27, 3.15]], { seg: 14, fillet: 0, cos: 0.2 }), pt, P(SKIN));
}

// Running shorts, one skin from hem to hem over the track. Each control row: outer point, inner point (right half, x from the leg's centre).
function shorts(m, X, pt, cloth) {
  const E = X, Z = -0.1, k = E / 4.35, half = [[[E + 0.5, 2.92], [E - 0.62, 2.92]], [[E + 0.38, 3.3], [E - 0.62 - 0.18 * k, 3.2]], [[E + 0.14, 3.8], [E - 0.62 - 0.63 * k, 3.52]], [[E - 0.3 * k, 4.34], [E - 0.62 - 1.28 * k, 3.78]], [[E - 1.0 * k, 4.78], [E - 0.62 - 2.08 * k, 3.95]], [[E * 0.4, 4.9], [E * 0.2, 4.03]]];
  const rows = [...half, [[0, 4.9], [0, 4.03]], ...half.slice().reverse().map(([a, b]) => [[-a[0], a[1]], [-b[0], b[1]]])], A = new THREE.CatmullRomCurve3(rows.map((r) => V3(...r[0], 0))), B = new THREE.CatmullRomCurve3(rows.map((r) => V3(...r[1], 0)));
  const rings = Math.max(26, Math.round(E * 6.5)), wide = (t) => 0.38 + 0.1 * sstep(0.3, 0, Math.min(t, 1 - t));
  m.add(skinGrid(12, rings, (u, t) => { const a = A.getPoint(t), b = B.getPoint(t), c = a.clone().add(b).multiplyScalar(0.5), h = a.sub(b).multiplyScalar(0.5), q = u * TAU, x = Math.cos(q), y = Math.sin(q), r = 1 / Math.pow(Math.abs(x) ** 2.9 + Math.abs(y) ** 2.9, 1 / 2.9);
    const e = Math.min(t, 1 - t), crease = 1 + 0.07 * Math.sin(u * TAU * 3 + 1 + t * 9) * sstep(0.34, 0.12, e) * sstep(0.03, 0.1, e); return c.addScaledVector(h, x * r).add(V3(0, 0, Z + y * r * wide(t) * crease)); }, { capA: true, capB: true }), cloth, { tone: BLUE });
  for (const s of [-1, 1]) {
    m.add(loft([[0, 0.55, 0.47, 0, 2.9], [0.03, 0.595, 0.515, 0, 2.9], [0.15, 0.59, 0.51, 0, 2.9], [0.18, 0.53, 0.45, 0, 2.9]], { seg: 18, rings: 3 }), cloth, { p: [s * (E - 0.06), 2.86, Z], tone: CREAM });
    // side stripe: up the outside of the leg and over the hip
    m.add(tube([0.0, 0.04, 0.1, 0.17, 0.24, 0.32].map((t) => { const p = A.getPoint(t); return [-s * -Math.abs(p.x), p.y, Z]; }), 0.17, 0.05, { seg: 6, rings: 9, up: V3(s, 0, 0), square: 3.5 }), cloth, { tone: CREAM });
  }
  // gathered waistband along the top, with the two ends of its cord
  const L = 2 * (E - 1.0 * k) - 0.1; m.add(rbox(L, 0.27, 0.72, 0.1), cloth, { p: [0, 4.73, Z], tone: ROSE });
  for (const { x } of spread(L - 0.3, 0.36)) if (Math.abs(x) > 1.62) m.add(extrude([[-0.06, 0], [0.06, 0], [0.06, 0.29], [-0.06, 0.29]], 0.77, { bevel: 0.045, round: 0.03, bseg: 1, steps: 1 }), cloth, { p: [x, 4.725, Z], tone: 0xff86b2 });
  // the two ends of the waist cord, each with a brass tip, hang beside the race number
  for (const f of [-1, 1]) for (const [x, l, d] of [[1.72, 0.52, 0.04], [1.9, 0.38, 0.1], [-1.72, 0.44, -0.04], [-1.9, 0.56, -0.1]]) if (Math.abs(x) < L / 2 - 0.1) { const z = Z + f * 0.41; m.add(tube([[x, 4.84, Z + f * 0.36], [x, 4.7, z + f * 0.03], [x + d, 4.7 - l, z]], 0.042, 0.042, { seg: 5, rings: 4, up: V3(1, 0, 0), caps: false }), cloth, { tone: CREAM }); m.add(ball(0.07, 6, 4, 1, 1.2, 1), pt, { p: [x + d, 4.66 - l, z], tone: ROSE }); }
}

function bib(m, pt, gold) {
  const w = 3.0, h = 0.9, y = 4.4;
  for (const s of [-1, 1]) {
    m.add(extrude([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], 0.09, { bevel: 0.035, round: 0.14, bseg: 1, steps: 2 }), pt, { p: [0, y, -0.1 + s * 0.41], tone: 0xfffaf0 });
    for (const q of [-1, 1]) for (const e of [-1, 1]) m.add(ball(0.055, 6, 4, 1, 1, 0.7), gold, { p: [q * (w / 2 - 0.11), y + e * (h / 2 - 0.11), -0.1 + s * 0.455] });
  }
  const n = m.node('board', [0, 0, -0.1]); lamps(m, { y, z: 0.455, r: 0.32, gap: 0.92, rimMat: pt, rimTone: NAVY, parent: n });
}

function barrier(m, W, pt, gold) {
  const L = W - 0.2, b = m.node('barrier', [0, 0.095, HZ]), I = { in: b };
  m.add(tube([[-L / 2, 0, 0], [L / 2, 0, 0]], 0.05, 0.05, { seg: 8, rings: 1 }), gold, I);
  const slats = spread(L - 0.1, 1.3);
  for (const { x } of slats) m.add(rbox(0.12, BH - 0.2, 0.07, 0.03, { seg: 1 }), pt, { ...I, p: [x, 0, 0], tone: CREAM });
  // the board: slanted rose and cream stripes, painted
  const y0 = BH - 0.38;
  m.add(rbox(L, 0.35, 0.13, 0.05, { seg: 2 }), M(0xffffff, { tex: stripes(), kind: 'gloss', reflect: 0.05 }), { ...I, p: [0, y0, 0] });
  for (const s of [-1, 1]) m.add(rbox(0.16, 0.38, 0.17, 0.05), pt, { ...I, p: [s * (L / 2 - 0.02), y0 - 0.04, 0], tone: NAVY });
}
const stripes = () => paint('start-stripes', 128, 64, [0.7, 0.35], (g, w, h) => { g.fillStyle = '#fff6e4'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff5b93'; for (const o of [-128, 0, 128]) { g.beginPath(); g.moveTo(o, h); g.lineTo(o + 64, h); g.lineTo(o + 128, 0); g.lineTo(o + 64, 0); g.fill(); } });

// go: seconds since green. The barrier slaps down in 0.35 s, bounces once and lies flat.
const fall = (go) => { if (go < 0) return 0; const a = clamp(go / 0.32); if (a < 1) return a * a; const b = clamp((go - 0.32) / 0.28); return 1 - 0.1 * Math.sin(b * Math.PI) * (1 - b * 0.4); };
export function pose(group, state, pop = 0, go = 9) {
  setLamps(group, state, pop); group.getObjectByName('barrier').rotation.x = (state === 'go' ? fall(go) : 0) * Math.PI / 2;
}

export default {
  id: 'circuit_start_gate', label: 'Race Start Gate', family: 'Racing', size: [9, 5, 1],
  build(opts = {}) {
    const m = new Model(), pt = toy(), gold = goldMat(), cloth = M(0xffffff, { tex: 'cloth', glow: 0.03 }), W = clearW(opts), X = postX(W);
    for (const s of [-1, 1]) { shoe(m, s, X, pt); leg(m, s, X, pt, gold); }
    shorts(m, X, pt, cloth); bib(m, pt, gold); barrier(m, W, pt, gold); groundLine(m, W - 0.1, 0.36, BLUE, pt, -0.02);
    const g = m.done(); pose(g, opts.state === 'count' ? 0 : opts.state ?? 0); return g;
  },
  pose, setLamps,
  animate(group, t, opts = {}) {
    if (opts.state !== 'count') return pose(group, opts.state ?? 0);
    const c = countdown(t); pose(group, c.state, c.pop, c.go); if (c.u > 7.3) { setLamps(group, 0); group.getObjectByName('barrier').rotation.x = (1 - sstep(7.3, 7.95, c.u)) * Math.PI / 2; }
  },
  variants: LAMP_VARIANTS.map((v) => ({ ...v, label: v.label === 'Go!' ? 'Go! Barrier down' : v.label })),
  hitbox: (opts = {}) => { const W = clearW(opts), X = postX(W); return [
    ...[-1, 1].flatMap((s) => [{ type: 'box', size: [0.68, 0.62, 1.54], pos: [s * X, 0, 0.02], note: 'shoe' }, { type: 'cylinder', size: [0.28, 2.5], pos: [s * X, 0.5, -0.2], note: 'leg' }, { type: 'box', size: [1.14, 0.95, 0.96], pos: [s * (X - 0.06), 2.86, -0.1], note: 'leg of the shorts' }, { type: 'box', size: [1.1, 0.85, 0.8], pos: [s * (X - 0.85), 3.68, -0.1], note: 'hip' }]),
    { type: 'box', size: [W * 0.76, 0.95, 0.8], pos: [0, 4.05, -0.1], note: 'shorts, solid so you can stand on them' },
    ...(opts.state === 'go' ? [] : [{ type: 'box', size: [W - 0.1, BH + 0.05, 0.2], pos: [0, 0, HZ], note: 'barrier, solid only while it is up' }]),
  ]; },
  notes: 'A giant wooden runner stands over the track: trainers, striped socks, wooden legs with ball knees, and enormous running shorts for the beam. The race number pinned to the shorts holds the three start lamps, on both sides. On go the lamps turn green and the striped barrier slaps down flat on its hinge. The legs, shoes and shorts are solid; the barrier is solid only while it is up.',
};
