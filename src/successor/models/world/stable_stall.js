// Stable Stall: a honey-wood stall under a fat scalloped thatch. Nodes the game looks up: 'stallHeart0..2' (bond lamps, the toes of the paw) and
// 'stallSign'; new ones: 'stallDoorL' / 'stallDoorR' (half doors, pivot on the hinge pin, 0 = shut, they fold in against the side walls).
import { Model, M, THREE, TAU, mix, rng, paint, lathe, ball, extrude, heartPts, circlePts, blade, warp } from '../worldkit.js';
import { profile, roofSheet, scallop, block, board, bar, wood } from './_workshop.js';

const HONEY = 0xf5b45c, PALE = 0xffd58c, DEEP = 0xd08542, CREAM = 0xfff3d6, BERRY = 0xd9437c, BERRY_L = 0xf2719f, IRON = 0x8fa3c8, HAY = 0xffd75e, HAY_D = 0xeeb93c, WATER = 0x62cdf5;
const F = 0.12, PX = 2.1, ZF = 1.56, ZB = -1.58; // floor top, posts
const EAVE = 2.42, ROOF = [[-EAVE, 2.5], [-2.12, 2.72], [-1.5, 3.06], [-0.75, 3.44], [-0.28, 3.61], [0, 3.645], [0.28, 3.61], [0.75, 3.44], [1.5, 3.06], [2.12, 2.72], [EAVE, 2.5]], TH = 0.26;

const straw = () => M(0xffffff, { tex: paint('stable_straw', 256, 256, 1, (g, w, h) => {
  g.fillStyle = '#fff6e0'; g.fillRect(0, 0, w, h); const R = rng(17); g.lineCap = 'round';
  for (let i = 0; i < 210; i++) { const x = R() * w, y = R() * h, l = 40 + R() * 70, b = (R() - 0.5) * 14, c = R(); g.strokeStyle = c < 0.5 ? `rgba(196,122,30,${0.12 + R() * 0.16})` : c < 0.62 ? 'rgba(160,140,60,0.14)' : 'rgba(255,255,240,0.55)'; g.lineWidth = 2.5 + R() * 4; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + b, y + oy + l / 2, x + ox, y + oy + l); g.stroke(); } } }) });
const T1 = (pts, seg, cos = 0.3) => lathe(pts, { seg, fillet: 0, cos });
const paw = (s) => [[-0.95, -0.35, 0.35], [-0.75, -0.85, 0.35], [0, -0.7, 0.4], [0.75, -0.85, 0.35], [0.95, -0.35, 0.35], [0.5, 0.72, 0.5], [-0.5, 0.72, 0.5]].map((p) => p.map((q) => q * s)); // soft three-lobed pad
// horseshoe, open side down
function shoe(R, w, a = 0.62) { const o = [], n = 12, P = (r, t) => [Math.sin(t) * r, -Math.cos(t) * r * 1.04, 0]; for (let i = 0; i <= n; i++) o.push(P(R + w / 2, mix(a, TAU - a, i / n))); o[0][2] = o[n][2] = 0.04; for (let i = n; i >= 0; i--) o.push([...P(R - w / 2, mix(a, TAU - a, i / n)).slice(0, 2), i % n ? 0 : 0.04]); return o; }

// one half door, hinge pin at the origin, leaf reaching along +x (s = 1) or -x (s = -1)
function halfDoor(m, name, s, wd, ir) {
  const n = m.node(name, [s * -2.0, F, ZF - 0.02]), L = 1.98, z = 0.0, top = (x) => 1.12 + 0.16 * Math.sin((x / L) * Math.PI / 2), N = 5, p = (L - 0.04) / N;
  for (let i = 0; i < N; i++) { const a = 0.04 + i * p, b = a + p - 0.012; m.add(extrude([[a, 0.1], [b, 0.1], [b, top(b)], [a, top(a)]].map(([x, y]) => [x * s, y, 0.03])[s > 0 ? 'slice' : 'reverse'](), 0.08, { bevel: 0.022, bseg: 1, steps: 1 }), wd, { in: n, p: [0, 0, z], tone: i % 2 ? BERRY_L : BERRY, shade: 1.12 }); }
  for (const f of [1, -1]) { const zz = z + f * 0.055, up = [0, 0, 1];
    if (f < 0 && s) { m.add(bar([[s * 0.16, 0.3, zz], [s * (L - 0.12), top(L) - 0.16, zz]], 0.08, 0.03, up), wd, { in: n, tone: CREAM }); continue; }
    m.add(bar([[s * 0.08, 0.24, zz], [s * (L - 0.05), 0.24, zz]], 0.07, 0.03, up), wd, { in: n, tone: CREAM }); m.add(bar(Array.from({ length: 5 }, (_, i) => { const x = mix(0.06, L - 0.04, i / 4); return [s * x, top(x) - 0.09, zz]; }), 0.07, 0.03, up), wd, { in: n, tone: CREAM });
    m.add(bar([[s * 0.16, 0.28, zz], [s * (L - 0.12), top(L) - 0.16, zz]], 0.06, 0.024, up), wd, { in: n, tone: CREAM }); }
  for (const y of [0.24, 0.98]) { m.add(T1([[0, -0.1], [0.06, -0.1], [0.06, 0.1], [0, 0.12]], 8, 0.5), ir, { in: n, p: [0, y, 0], tone: IRON }); }
  if (s > 0) m.add(extrude(heartPts(0.2, 12), 0.07, { bevel: 0, round: 0 }), wd, { in: n, p: [s * (L - 0.16), 0.72, 0.075], tone: PALE });
}
const swing = (opts, t) => (opts.door === 'shut' ? 0 : opts.door === 'move' ? 0.5 - 0.5 * Math.cos(Math.min(1, Math.max(0, ((t % 6) < 3 ? (t % 6) - 0.6 : 5.4 - (t % 6)) / 1.6)) * Math.PI) : 1);
function pose(g, k) { g.getObjectByName('stallDoorL').rotation.y = k * Math.PI / 2; g.getObjectByName('stallDoorR').rotation.y = -k * Math.PI / 2; }

export default {
  id: 'stable_stall', label: 'Stable Stall', family: 'Racing', size: [4.4, 3.6, 3.4],
  build(opts = {}) {
    const m = new Model(), wd = wood(), st = straw(), pr = profile(ROOF), full = opts.stall !== 'empty', toy = M(0xffffff, { kind: 'gloss' }), R = rng(8);
    // ---- plank floor in a curb
    for (let i = 0; i < 7; i++) m.add(board(3.2, 0.602, 0.1, 'z', i + 1, 0.025), wd, { p: [(i - 3) * 0.6, F - 0.05, 0], tone: [0xffd48c, 0xffc266, 0xffd48c, 0xffca78][i % 4], shade: 1.1 });
    m.add(board(4.3, 0.2, F + 0.02, 'x', 9, 0.04), wd, { p: [0, 0.06, 1.62], tone: DEEP, s: [1, 0.6, 1.2] });
    // ---- posts: swelling at the foot, standing on stone shoes
    for (const s of [-1, 1]) for (const z of [ZF, ZB]) {
      m.add(warp(block(0.27, 2.72, 0.25, 0.05), (v) => { const k = 1 + 0.16 * Math.max(0, 1 - v.y / 0.9) ** 2; v.x *= k; v.z *= k; }, 0.9), wd, { p: [s * PX, 0, z], tone: HONEY });
      m.add(lathe([[0.22, 0], [0.24, 0.1], [0.19, 0.2], [0.1, 0.2]], { seg: 9, fillet: 0, cos: 0.2 }), wd, { p: [s * PX, 0, z], tone: CREAM });
      m.add(bar([[s * PX, 1.95, z], [s * (PX - 0.16), 2.4, z], [s * (PX - 0.62), 2.78, z]], 0.07, 0.08), wd, { tone: DEEP }); // curved brace
    }
    // rafters: front pair, back pair; a ridge pole pokes out at both ends
    for (const z of [ZF, ZB]) m.add(bar(Array.from({ length: 9 }, (_, i) => { const q = pr.at(mix(0.18, pr.L - 0.18, i / 8), -TH / 2 - 0.05); return [q[0], q[1], z]; }), 0.09, 0.1), wd, { tone: DEEP });
    m.add(bar([[0, 3.56, -1.86], [0, 3.56, 1.86]], 0.08, 0.08, [0, 1, 0]), wd, { tone: DEEP });
    // ---- thatch: one thick coat with scalloped eaves, a shorter coat on top, a ridge roll tied with berry ribbon
    const z0 = -1.8, z1 = 1.8, coat = (n, a, deep, th, off, tone, nz) => { const f = scallop(z0, z1, n, deep), p2 = { L: pr.L, at: (s, o = 0) => pr.at(s, o + off) }; m.add(roofSheet(p2, { z0, z1, s0: (z) => a - f(z), s1: (z) => pr.L - a + f(z), th, nz, rings: 7, nose: 0.05 }), st, { tone }); };
    coat(4, 0.36, 0.28, TH, 0, 0xffc04a, 16); coat(4, 1.4, 0.28, 0.17, 0.13, HAY, 16); coat(4, 2.4, 0.24, 0.17, 0.23, 0xffe88f, 16);
    for (const z of [-1.2, 0, 1.2]) m.add(bar(Array.from({ length: 6 }, (_, i) => { const q = pr.at(pr.L / 2 + (i / 5 - 0.5) * 1.02, 0.325); return [q[0], q[1], z]; }), 0.085, 0.03), wd, { tone: BERRY_L, shade: 1.15 });
    // ---- back wall: upright boards up into the gable, with a heart window
    const under = (x) => { const s = pr.sAt(x); return pr.at(s, -TH / 2 - 0.02)[1]; };
    { const N = 9, w = 3.96 / N; for (let i = 0; i < N; i++) { const a = -1.98 + i * w - 0.012, b = a + w + 0.024, c = (a + b) / 2, hole = i === 4 ? [heartPts(0.36, 14).map(([x, y]) => [x + c, y + 2.3, 0]).reverse()] : []; m.add(extrude([[a, F, 0.02], [b, F, 0.02], [b, under(b), 0], [c, under(c), 0], [a, under(a), 0]], 0.12, { bevel: 0.025, bseg: 1, steps: 1, holes: hole }), wd, { p: [0, 0, ZB - 0.02 + (i % 2) * 0.03], tone: [0xffbe62, 0xffd085, 0xffc672][i * 2 % 3], shade: 1.3 }); } }
    for (const y of [0.55, 1.75]) m.add(bar([[-1.95, y, ZB - 0.11], [1.95, y, ZB - 0.11]], 0.09, 0.035), wd, { tone: DEEP }); m.add(bar([[-1.8, 0.62, ZB - 0.1], [1.8, 1.68, ZB - 0.1]], 0.08, 0.025), wd, { tone: DEEP });
    // ---- side walls, waist high so you can see in; boards on the outside leave a pocket for the folded door
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) m.add(board(3.0, 0.4, 0.1, 'z', i + s * 5 + 20, 0.035), wd, { p: [s * 2.14, 0.34 + i * 0.41, 0], r: [0, 0, Math.PI / 2], tone: [0xffb653, 0xffc873, 0xffbe62][(i + (s > 0)) % 3], shade: 1.15 });
      m.add(bar([[s * 2.13, 1.44, ZB + 0.1], [s * 2.13, 1.44, ZF - 0.1]], 0.11, 0.055, [0, 1, 0]), wd, { tone: DEEP });
      m.add(bar([[s * 2.2, 0.2, -1.36], [s * 2.2, 1.32, 1.36]], 0.075, 0.03, [1, 0, 0]), wd, { tone: DEEP });
    }
    halfDoor(m, 'stallDoorL', 1, wd, toy); halfDoor(m, 'stallDoorR', -1, wd, toy);
    // ---- straw bed: a low rumpled heap, flat enough to walk over
    if (full) { m.add(warp(T1([[1.62, 0], [1.56, 0.05], [1.2, 0.1], [0.7, 0.085], [0, 0.1]], 26, -1), (v) => { const a = Math.atan2(v.z, v.x), r = Math.hypot(v.x, v.z), k = 1 + 0.07 * Math.sin(a * 5 + 1) + 0.05 * Math.sin(a * 9); v.x *= k; v.z *= k * 0.72; v.y += r < 1.5 && r > 0.1 ? 0.018 * Math.sin(a * 4 + r * 5) : 0; }, -1), st, { p: [0, F, 0.22], tone: HAY });
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + R() * 0.3, r = 1.45 + R() * 0.25; m.add(block(0.42, 0.035, 0.075, 0.012), st, { p: [Math.cos(a) * r, F + 0.035, 0.22 + Math.sin(a) * r * 0.72], r: [(R() - 0.5) * 0.2, R() * 6, 0.08], tone: i % 3 ? HAY : 0xffeaa0 }); } }
    // ---- hollow-log trough on two cradles
    { const x = -0.98, z = -1.2, y = F, sh = [[-0.3, 0.6], [-0.33, 0.34], [-0.2, 0.12], [0.2, 0.12], [0.33, 0.34], [0.3, 0.6], [0.21, 0.6], [0.23, 0.38], [0.14, 0.26], [-0.14, 0.26], [-0.23, 0.38], [-0.21, 0.6]];
      m.add(extrude(sh, 1.62, { bevel: 0.025, bseg: 1, steps: 1, round: 0.04 }).rotateY(Math.PI / 2), wd, { p: [x, y, z], tone: 0xe39a55 });
      for (const s of [-1, 1]) { m.add(extrude([[-0.27, 0.56], [-0.29, 0.34], [-0.17, 0.16], [0.17, 0.16], [0.29, 0.34], [0.27, 0.56]], 0.07, { bevel: 0, steps: 1 }).rotateY(Math.PI / 2), wd, { p: [x + s * 0.76, y, z], tone: PALE }); m.add(block(0.14, 0.2, 0.62, 0.04), wd, { p: [x + s * 0.48, y, z], tone: DEEP }); m.add(bar([[x + s * 0.48, y + 0.62, z + 0.33], [x + s * 0.48, y + 0.34, z + 0.36], [x + s * 0.48, y + 0.12, z + 0.23]], 0.045, 0.02), toy, { tone: IRON }); }
      m.add(new THREE.PlaneGeometry(1.5, 0.46).rotateX(-Math.PI / 2), M(0xffffff, { kind: 'gloss', reflect: 0.35 }), { p: [x, y + (full ? 0.52 : 0.34), z], tone: full ? WATER : 0x4aa6d8, ao: false, shade: 1.15 }); }
    // ---- hay rack: a curved crib on the back wall, hay bulging through the bars
    { const x = 1.02, z = ZB + 0.06, W = 1.5; const P = [[0.08, 0.78], [0.34, 0.98], [0.5, 1.28], [0.52, 1.6]];
      for (let i = 0; i < 6; i++) m.add(bar(P.map(([d, y]) => [x + (i / 5 - 0.5) * W, y, z + d]), 0.045, 0.045), wd, { tone: PALE });
      m.add(bar([[x - W / 2 - 0.08, 1.62, z + 0.52], [x + W / 2 + 0.08, 1.62, z + 0.52]], 0.065, 0.065, [0, 1, 0]), wd, { tone: DEEP }); m.add(bar([[x - W / 2 - 0.08, 0.78, z + 0.08], [x + W / 2 + 0.08, 0.78, z + 0.08]], 0.065, 0.065, [0, 1, 0]), wd, { tone: DEEP });
      for (const s of [-1, 1]) m.add(bar([[x + s * W / 2, 1.62, z], [x + s * W / 2, 1.62, z + 0.5]], 0.05, 0.05, [0, 1, 0]), wd, { tone: DEEP });
      if (full) { m.add(warp(ball(1, 14, 9), (v) => { const k = 1 + 0.09 * Math.sin(v.x * 9 + v.y * 3) + 0.06 * Math.sin(v.y * 11 + v.x * 4); v.x *= 0.74 * k; v.y = v.y * 0.44 * k; v.z = v.z * 0.27 * k + v.y * 0.32; }, -1), st, { p: [x, 1.42, z + 0.24], tone: HAY });
        for (let i = 0; i < 9; i++) m.add(blade(0.34 + R() * 0.14, 0.045, 0.14, 2), st, { p: [x + (i / 8 - 0.5) * 1.3, 1.68 + (i % 2) * 0.05, z + 0.2 + R() * 0.18], r: [0, (R() - 0.5) * 2, (R() - 0.5) * 1.1], tone: i % 2 ? 0xffeaa0 : HAY_D }); } }
    // a carrot somebody left on the rail for later
    { const o = { p: [2.13, 1.545, 0.72], r: [0, 0.5, Math.PI / 2] }; m.add(T1([[0, -0.24], [0.03, -0.2], [0.075, 0.1], [0.05, 0.15], [0, 0.15]], 8, 0), toy, { ...o, tone: 0xff8a2e }); for (const a of [-0.5, 0, 0.5]) m.add(ball(1, 5, 4, 0.035, 0.12, 0.025).translate(0, 0.1, 0).rotateZ(a).translate(0, 0.13, 0), toy, { ...o, tone: 0x5cc64a }); }
    // ---- sign over the arch: a horseshoe holding a paw; its three toes are the bond hearts
    const sg = m.node('stallSign', [0, 3.32, 1.9]);
    m.add(extrude(circlePts(0.55, 20), 0.1, { bevel: 0.03, bseg: 1 }), wd, { in: sg, tone: CREAM, ao: false }); m.add(extrude(shoe(0.55, 0.17), 0.14, { bevel: 0.035, bseg: 1, steps: 1 }), toy, { in: sg, p: [0, 0, 0.04], tone: IRON, shade: 1.15, ao: false });
    for (let i = 0; i < 6; i++) { const a = mix(1.0, TAU - 1.0, i / 5); m.add(ball(1, 6, 4, 0.036, 0.036, 0.02), toy, { in: sg, p: [Math.sin(a) * 0.55, -Math.cos(a) * 0.572, 0.115], tone: CREAM, ao: false }); }
    m.add(extrude(paw(0.27), 0.1, { bevel: 0.035, bseg: 1, steps: 3 }), wd, { in: sg, p: [0, -0.13, 0.08], tone: DEEP, ao: false });
    [[-0.26, 0.1, 0.4], [0, 0.245, 0], [0.26, 0.1, -0.4]].forEach(([x, y, a], i) => { const h = m.node('stallHeart' + i, [x, 3.32 + y, 1.99], undefined, [0, 0, a]); m.add(extrude(heartPts(0.26, 14), 0.1, { bevel: 0.035, bseg: 1 }), M(full ? 0xff5f94 : 0xb99a7c, { kind: 'glow' }), { in: h, ao: false, shade: (X, Y, Z, nx, ny) => 0.88 + 0.16 * ny }); });
    // daisies seeded in the thatch
    for (const [s, z, k] of [[1.62, 0.95, 1.7], [1.95, 1.32, 1.25]]) { const q = pr.at(s, 0.18), o = { p: [q[0], q[1], z], r: [0.12, 0, Math.atan2(q[3], q[2])], ao: false };
      for (let i = 0; i < 6; i++) m.add(ball(1, 5, 3, 0.075 * k, 0.026, 0.052 * k).translate(0.09 * k, 0.07, 0).rotateY(i / 6 * TAU), toy, { ...o, tone: 0xffffff }); m.add(ball(0.055 * k, 6, 4).translate(0, 0.09, 0), toy, { ...o, tone: 0xffc02e }); }
    const g = m.done({ ao: 0.42 }); pose(g, swing(opts, 0)); return g;
  },
  animate(group, t, opts = {}) {
    pose(group, swing(opts, t)); const lit = opts.stall !== 'empty';
    for (let i = 0; i < 3; i++) { const h = group.getObjectByName('stallHeart' + i); h.rotation.y = lit ? Math.sin(t * 2 + i) * 0.22 : 0; h.scale.setScalar(lit ? 1 + 0.06 * Math.max(0, Math.sin(t * 2.4 - i * 0.7)) : 0.9); }
  },
  variants: [{ label: 'Ready for a mount', opts: {} }, { label: 'Empty stall', opts: { stall: 'empty' } }, { label: 'Half doors shut', opts: { door: 'shut' } }, { label: 'Doors swinging', opts: { door: 'move' } }],
  hitbox: (opts = {}) => {
    const l = [{ type: 'box', size: [4.4, F, 3.4], pos: [0, 0, 0], note: 'floor' }, { type: 'box', size: [4.3, 2.75, 0.24], pos: [0, 0, ZB - 0.03], note: 'back wall' }, { type: 'box', size: [1.9, 0.62, 3.6], pos: [0, 3.22, 0], note: 'roof top' },
      ...[-1, 1].map((s) => ({ type: 'box', size: [0.28, 1.5, 3.3], pos: [s * 2.1, 0, 0], note: 'side wall with the folded door in it' })), ...[-1, 1].map((s) => ({ type: 'box', size: [0.28, 2.7, 0.28], pos: [s * PX, 0, ZF], note: 'front post' })),
      ...[-1, 1].map((s) => ({ type: 'box', size: [1.75, 0.34, 3.6], pos: [s * 1.62, 2.86, 0], rot: [0, 0, -s * 0.5], note: 'thatch slope' })), { type: 'box', size: [3.4, 0.6, 0.62], pos: [-0.1, F, -1.22], note: 'trough and hay rack' }, { type: 'box', size: [1.2, 0.9, 0.24], pos: [0, 2.8, 1.92], note: 'horseshoe sign' }];
    if (opts.door === 'shut') l.push({ type: 'box', size: [3.94, 1.3, 0.16], pos: [0, F, ZF], note: 'half doors, only while they are shut' });
    return l;
  },
  notes: 'A honey-wood stall under a fat scalloped thatch, with half doors that fold away against the side walls. The sign is a paw in a horseshoe, and its three toes are the bond hearts of your stabled mounts. Walls, posts, trough, rack and roof are solid; the doorway and the straw bed are clear.',
};
