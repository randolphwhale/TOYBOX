// Home Plot: a mown lawn laid out for a house. Tiny houses sit on the corner and gate posts; the stake sign is a house too.
import { Model, THREE, V3, M, TAU, clamp, mix, sstep, rng, spread, skinGrid, loft, tube, extrude, ball, heartPts, paint, softBlobs, metreUV, mats } from '../worldkit.js';
import { stoneMat, dye, riverStone, tuft, bloom } from './_homeyard.js';

const GATE = 2.4, OUT = 0.13; // gate opening; how far the border stands outside the inside size
const CREAM = 0xfff4e0, ROOF = 0xf63a5c, WOODC = 0xe2a566;
// the sign stands left of the gate; on a narrow plot it steps forward, between the posts
const signAt = (w, d) => { const g = GATE / 2 + 0.16, X = w / 2 + OUT, tight = X < 4; return [tight ? -(X + g) / 2 : -2.62, d / 2 + OUT + (tight ? 0.62 : 0.34)]; };
const dims = (o = {}) => { const s = o.size || [12, 0.9, 10]; return { w: clamp(s[0], 4, 32), d: clamp(s[2], 4, 32), fence: o.fence !== false }; };

// mown lawn: 1 m squares cut two ways, the grid the furniture snaps to. 2 x 2 m
const lawn = () => paint('homePlotLawn', 256, 256, 2, (g, w, h) => {
  g.fillStyle = '#a5e352'; g.fillRect(0, 0, w, h); g.fillStyle = '#86d243'; g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2);
  softBlobs(g, w, h, 14, 24, 20, 50, ['#c2f06a', '#74c43c'], 0.22); const R = rng(8); g.lineCap = 'round';
  for (let i = 0; i < 300; i++) { const x = R() * w, y = R() * h, a = (x < w / 2) === (y < h / 2); g.strokeStyle = R() < 0.5 ? 'rgba(84,170,48,0.28)' : 'rgba(222,255,140,0.32)'; g.lineWidth = 2.4; const l = 6 + R() * 7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (a ? l * 0.3 : l), y + (a ? l : l * 0.3)); g.stroke(); }
});
// eight-sided bar with bevelled long edges; rows = [y, half width, half thickness]
const bar = (rows, bev = 0.3, capA = rows[0][0] > 0.2) => skinGrid(8, rows.length - 1, (u, v) => { const [y, a, b] = rows[Math.round(v * (rows.length - 1))], i = Math.round(u * 8) % 8, e = Math.min(a, b) * bev, q = [[a, -b + e], [a, b - e], [a - e, b], [-a + e, b], [-a, b - e], [-a, -b + e], [-a + e, -b], [a - e, -b]][i]; return V3(q[0], y, q[1]); }, { capA: capA, capB: true });
const picket = (h, w) => bar([[0, w * 0.46, 0.045], [h - 0.15, w * 0.52, 0.055], [h - 0.05, w * 0.36, 0.05], [h, w * 0.1, 0.03]], 0.4);

// A post that is a tiny house: square shaft, collar, a body with an arched door, a fat gabled roof. Front +Z.
function housePost(m, mat, x, z, ry, H, { chimney = false } = {}) {
  const K = 1.4, at = { p: [x, 0, z], r: [0, ry, 0], s: K }, put = (g, o) => m.add(g, mat, { ...at, ...o }), y = H / K - 0.42;
  put(bar([[0, 0.14, 0.14], [0.08, 0.135, 0.135], [0.14, 0.11, 0.11], [y - 0.06, 0.1, 0.1], [y, 0.17, 0.17], [y + 0.05, 0.17, 0.17]], 0.3), { tone: WOODC, shade: (a, b) => mix(0.78, 1.05, sstep(0, 0.3, b)) });
  put(extrude([[-0.145, y + 0.04], [0.145, y + 0.04], [0.145, y + 0.23], [0, y + 0.36], [-0.145, y + 0.23]], 0.27, { bevel: 0.025, steps: 0, bseg: 1, round: 0 }), { tone: CREAM });
  for (const s of [-1, 1]) { const g = bar([[-0.02, 0.2, 0.036], [0.27, 0.2, 0.036]], 0.6, true); g.rotateY(Math.PI / 2); g.translate(0, -0.27, 0); g.rotateZ(-s * 0.83); g.translate(0, y + 0.43, 0); put(g, { tone: s > 0 ? ROOF : 0xff5f78 }); }
  put(extrude([[-0.055, 0, 0.01], [0.055, 0, 0.01], [0.055, 0.13, 0.05], [-0.055, 0.13, 0.05]], 0.03, { bevel: 0, steps: 2 }), { p: [x, (y + 0.055) * K, z + 0.135 * K], tone: 0x9463e4 });
  if (chimney) put(bar([[y + 0.3, 0.035, 0.035], [y + 0.47, 0.035, 0.035]]), { p: [x + 0.14, 0, z], tone: WOODC });
}
function plainPost(m, mat, x, z, H0) {
  const s = 1.3, H = H0 / s;
  m.add(bar([[0, 0.12, 0.12], [0.07, 0.115, 0.115], [0.13, 0.085, 0.085], [H - 0.13, 0.08, 0.08]], 0.35), mat, { p: [x, 0, z], s, tone: WOODC, shade: (a, b) => mix(0.78, 1.05, sstep(0, 0.3, b)) });
  m.add(loft([[0, 0.1, 0.1, 0, 4], [0.04, 0.125, 0.125, 0, 4], [0.09, 0.1, 0.1, 0, 3], [0.15, 0.01, 0.01, 0, 2]], { seg: 8, rings: 4 }), mat, { p: [x, (H - 0.14) * s, z], s, tone: ROOF });
}
// The stake sign: a house cut from thick board. Sculpted, not printed.
function sign(m, mat, x, z) {
  let n = m.node('sign', [x, 0, z], null, [0, 0.1, 0.035]), put = (g, tone, o = {}) => m.add(g, mat, { in: n, tone, ...o }), Y = 0.62;
  const S = 1.22; { const p0 = put; put = (g, tone, o = {}) => p0(g, tone, { ...o, s: S, p: (o.p || [0, 0, 0]).map((v) => v * S) }); }
  put(bar([[0.015, 0.1, 0.075], [0.05, 0.1, 0.075], [0.3, 0.095, 0.07], [1.1, 0.085, 0.065]], 0.35), WOODC, { p: [0, 0, -0.1], shade: (a, b) => mix(0.72, 1.05, sstep(0, 0.4, b)) });
  put(extrude([[-0.5, Y, 0.07], [0.5, Y, 0.07], [0.5, Y + 0.5, 0.03], [0, Y + 0.93, 0.05], [-0.5, Y + 0.5, 0.03]], 0.14, { bevel: 0.035, steps: 2 }), CREAM, { shade: (a, b) => mix(0.92, 1.04, sstep(Y, Y + 0.6, b)) });
  // roof boards, thick and overhanging, with a scalloped second row
  for (const s of [-1, 1]) { const g = extrude([[-0.02, -0.085, 0.03], [0.78, -0.085, 0.05], [0.8, 0.085, 0.05], [-0.02, 0.085, 0.03]], 0.27, { bevel: 0.035, steps: 1 }); g.rotateZ(-0.715); if (s < 0) g.scale(-1, 1, 1); g.translate(0, Y + 1.0, 0.02);
    if (s < 0) { for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let j = 0; j < a.itemSize; j++) { const p = (i + 1) * a.itemSize + j, q = p + a.itemSize, t = a.array[p]; a.array[p] = a.array[q]; a.array[q] = t; } } put(g, s > 0 ? ROOF : 0xff5f78); }
  put(bar([[0, 0.075, 0.075], [0.3, 0.07, 0.07], [0.31, 0.1, 0.1], [0.38, 0.1, 0.1]], 0.3), WOODC, { p: [0.3, Y + 0.76, -0.005] });
  put(extrude([[-0.13, 0, 0.02], [0.13, 0, 0.02], [0.13, 0.36, 0.13], [-0.13, 0.36, 0.13]], 0.06, { bevel: 0.02, steps: 3, bseg: 1 }), 0x9463e4, { p: [0, Y + 0.05, 0.085] });
  put(ball(0.026, 8, 6), 0xffd23a, { p: [0.07, Y + 0.22, 0.125], ao: false });
  for (const s of [-1, 1]) { put(extrude([[-0.095, -0.095, 0.03], [0.095, -0.095, 0.03], [0.095, 0.095, 0.03], [-0.095, 0.095, 0.03]], 0.05, { bevel: 0.018, steps: 1, bseg: 1 }), 0xffffff, { p: [s * 0.315, Y + 0.27, 0.08] });
    put(extrude([[-0.06, -0.06, 0.02], [0.06, -0.06, 0.02], [0.06, 0.06, 0.02], [-0.06, 0.06, 0.02]], 0.03, { bevel: 0, steps: 1 }), 0x58c4f6, { p: [s * 0.315, Y + 0.27, 0.1] }); }
  put(extrude(heartPts(0.22, 14), 0.05, { bevel: 0.018, bseg: 1 }), ROOF, { p: [0, Y + 0.62, 0.08] });
  put(extrude(heartPts(0.34, 16), 0.05, { bevel: 0.018, bseg: 1 }), ROOF, { p: [0, Y + 0.4, -0.08] });
}
function pinwheel(m, mat, x, y, z) {
  const n = m.node('pinwheel', [x, y, z], null, [0, 0, 0]);
  for (let i = 0; i < 4; i++) { const g = extrude([[0, 0, 0], [0.2, 0.02, 0.02], [0.17, 0.17, 0.02], [0.02, 0.1, 0.03]], 0.024, { bevel: 0.006, steps: 1, bseg: 1 }), P = g.attributes.position; for (let j = 0; j < P.count; j++) P.setZ(j, P.getZ(j) + 0.35 * P.getX(j) * (0.2 - P.getY(j))); m.add(g, mat, { in: n, s: 1.7, r: [0, 0, i * Math.PI / 2], tone: i % 2 ? 0xfff4e0 : ROOF, ao: false }); }
  m.add(ball(0.055, 8, 6), mat, { in: n, p: [0, 0, 0.05], tone: 0xffd23a, ao: false });
}

export default {
  id: 'home_plot', label: 'Home Plot', family: 'Furniture', size: [12, 0.9, 10],
  build(opts = {}) {
    const { w, d, fence } = dims(opts), m = new Model(), t = M(0xffffff, { rim: 0.22, emissive: 0xc4a894, glow: 0.23 }), stone = stoneMat(), R = rng(71), X = w / 2 + OUT, Z = d / 2 + OUT, big = w + d > 34;
    const L = new THREE.PlaneGeometry(w + 0.24, d + 0.24, Math.min(24, Math.round(w)), Math.min(24, Math.round(d))).rotateX(-Math.PI / 2); metreUV(L); { const u = L.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) + w / 2, u.getY(i) + d / 2); }
    m.add(L, M(0xffffff, { tex: lawn(), offset: 2 }), { p: [0, 0.02, 0], ao: false, shadow: false });
    // border sides: [start, end, yaw] with the gate left open at the front
    const back = [[-X, -Z], [X, -Z]], left = [[-X, -Z], [-X, Z]], right = [[X, -Z], [X, Z]], g = GATE / 2 + 0.16, fl = [[-X, Z], [-g, Z]], fr = [[g, Z], [X, Z]];
    const along = ([a, b], pitch, fn) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), ang = Math.atan2(-dz, dx); if (l < 0.5) return; for (const s of spread(l - 0.3, pitch)) { const k = 0.5 + s.x / l; fn(a[0] + dx * k, a[1] + dz * k, ang, s.p, s.i, s.n); } };
    const stones = (side, k = 1) => along(side, big ? 0.8 : 0.6, (x, z, a, p, i) => { const h = (i % 3 === 1 ? 0.27 : 0.2) + R() * 0.04, ww = p * (0.98 + R() * 0.1); m.add(riverStone(ww, h * k, 0.38 + R() * 0.08, R, { seg: big ? 7 : 8, rings: 3, pal: [0, 1, 2, 3, 0, 2][Math.floor(R() * 6)] }), stone, { p: [x, 0, z], r: [0, a + (R() - 0.5) * 0.14, 0] }); });
    const mids = (side, fn) => { const l = Math.hypot(side[1][0] - side[0][0], side[1][1] - side[0][1]), n = Math.max(1, Math.round(l / 3)), P = Array.from({ length: n + 1 }, (_, i) => [mix(side[0][0], side[1][0], i / n), mix(side[0][1], side[1][1], i / n)]); P.slice(1, -1).forEach((p) => plainPost(m, t, p[0], p[1], 0.95)); for (let i = 0; i < n; i++) fn(P[i], P[i + 1]); };
    if (fence) for (const [q, side] of [[0, back], [1, left], [2, right]]) {
      const inn = q === 0 ? 1 : 0;
      mids(side, (a, b) => {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2, out = q === 2 ? 1 : -1; // pickets on the outside, rails towards the lawn... flipped at the back so its good side faces in
        const face = q === 0 ? 1 : out, nx = q === 0 ? 0 : face, nz = q === 0 ? 1 : 0;
        for (const y of [0.24, 0.5]) { const r = bar([[0, 0.06, 0.035], [l, 0.06, 0.035]], 0.5); r.translate(0, -l / 2, 0); r.rotateZ(Math.PI / 2); m.add(r, t, { p: [cx - nx * 0.045, y, cz - nz * 0.045], r: [0, yaw, 0], tone: 0xe9b67c }); }
        for (const s of spread(l - 0.24, big ? 0.78 : 0.57)) { const h = 0.68 + 0.08 * Math.cos((s.i + 0.5 - s.n / 2) / s.n * Math.PI) + (R() - 0.5) * 0.03, dx = Math.cos(yaw) * s.x, dz = -Math.sin(yaw) * s.x; m.add(picket(h, big ? 0.5 : 0.385), t, { p: [cx + dx + nx * 0.035, 0.03, cz + dz + nz * 0.035], r: [0, yaw, (R() - 0.5) * 0.07], tone: [CREAM, 0xfffaf0, 0xffecd0, 0xfff4e0][Math.floor(R() * 4)], shade: (x, y) => mix(0.82, 1.03, sstep(0, 0.3, y)) }); }
      });
    } else for (const side of [back, left, right]) { stones(side); mids(side, (a, b) => rope(m, a, b)); }
    stones(fl); stones(fr);
    for (const [x, z, r] of [[-X, -Z, 0], [X, -Z, 0], [-X, Z, 0], [X, Z, 0], [-g, Z, 0], [g, Z, 0]]) housePost(m, t, x, z, r, Math.abs(x) === g ? 1.35 : 1.2, { chimney: x === -X });
    if (!fence) for (const s of [fl, fr]) if (Math.abs(s[1][0] - s[0][0]) > 1.2) rope(m, s[0], s[1]);
    // stepping stones through the gate
    [[-0.12, Z + 0.52, 0.86, 0.58], [0.14, Z - 0.16, 0.98, 0.62], [-0.08, Z - 0.88, 0.8, 0.56]].forEach(([x, z, a, b], i) => m.add(riverStone(a, 0.055, b, R, { seg: 12, rings: 3, pal: [0, 2, 1][i] }), stone, { p: [x, 0.005, z], r: [0, (R() - 0.5) * 0.5, 0] }));
    const [sx, sz] = signAt(w, d); sign(m, t, sx, sz);
    m.add(tube([[g, 1.25, Z], [g, 1.66, Z + 0.02]], 0.026, 0.026, { seg: 5, rings: 1 }), t, { tone: WOODC }); pinwheel(m, t, g, 1.64, Z + 0.06);
    // a few flowers where the mower never quite reaches
    for (const [x, z, k] of [[-w / 2 + 0.3, -d / 2 + 0.28, 0], [w / 2 - 0.32, -d / 2 + 0.3, 1], [w / 2 - 0.3, d / 2 - 0.3, 2], [sx - 0.5, sz + 0.06, 0], [sx + 0.42, sz + 0.1, 1]]) { tuft(m, t, x, z, 0.24, R, { n: 3 }); const s = k ? [[0.1, 0.1, 0.24], [-0.12, 0.04, 0.17]] : [[0.1, 0.08, 0.24]]; s.forEach(([a, b, h], i) => { m.add(tube([[x + a * 0.4, 0, z + b * 0.4], [x + a, h, z + b]], 0.013, 0.013, { seg: 4, rings: 1, caps: false }), t, { tone: 0x4fb832, ao: false }); bloom(m, t, null, [x + a, h, z + b], [a, 1, 0.5], 0.1, { petals: 5, petal: (i + k) % 2 ? [0xffd9ea, 0xffffff] : [0xff6fae, 0xffb6d6], fine: false }); }); }
    return m.done({ ao: 0.42, reach: 0.25 });
  },
  animate(group, t) {
    const s = group.getObjectByName('sign'), p = group.getObjectByName('pinwheel'); if (s) s.rotation.z = 0.035 + 0.018 * Math.sin(t * TAU / 3.2); if (p) p.rotation.z = -(t * 2.2 + 0.5 * Math.sin(t * 1.1));
  },
  variants: [
    { label: 'Picket fence, 12 x 10 m', opts: {} },
    { label: 'Stones and rope (fence off)', opts: { fence: false } },
    { label: 'Small 6 x 5 m', opts: { size: [6, 0.9, 5] } },
    { label: 'Big 20 x 16 m', opts: { size: [20, 0.9, 16] } },
  ],
  hitbox: (opts = {}) => {
    const { w, d, fence } = dims(opts), X = w / 2 + OUT, Z = d / 2 + OUT, g = GATE / 2 + 0.16, h = fence ? 0.72 : 0.22, t = fence ? 0.2 : 0.36, note = fence ? 'picket fence' : 'low stones, step or hop over', fw = X - g;
    return [{ type: 'box', size: [2 * X, h, t], pos: [0, 0, -Z], note }, { type: 'box', size: [t, h, 2 * Z], pos: [-X, 0, 0], note }, { type: 'box', size: [t, h, 2 * Z], pos: [X, 0, 0], note },
      ...[-1, 1].map((s) => ({ type: 'box', size: [fw, 0.22, 0.36], pos: [s * (g + fw / 2), 0, Z], note: 'low stones, step or hop over' })), ...[-1, 1].map((s) => ({ type: 'box', size: [0.38, 1.3, 0.38], pos: [s * g, 0, Z], note: 'gate post' })), { type: 'box', size: [1.4, 1.9, 0.3], pos: [signAt(w, d)[0], 0, signAt(w, d)[1]], note: 'sign' }];
  },
  notes: 'Your own patch of freshly mown lawn, cut in one metre squares so furniture lines up. The corner and gate posts are tiny houses, and the stake sign is a little house with a heart that says: home goes here. The sign sways and a pinwheel turns by the gate. Fence, posts and sign are solid, the stones are low enough to hop, and the whole inside and the gate stay free to walk.',
};
function rope(m, a, b) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), sag = Math.min(0.2, l * 0.07), y = 0.72, P = Array.from({ length: 5 }, (_, i) => { const k = i / 4; return [mix(a[0], b[0], k), y - sag * 4 * k * (1 - k), mix(a[1], b[1], k)]; });
  m.add(tube(P, 0.05, 0.05, { seg: 6, rings: 7 }), mats.rope(0xf3cf92), {}); 
}
