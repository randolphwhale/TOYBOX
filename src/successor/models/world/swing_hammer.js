// Swing hammer: a giant party mallet with a cheeky face, looped round a log axle in a timber gantry. See dev/models/BRIEF.md.
// Swings about X (towards +Z and -Z). Pivot height, arm length, angle and period are the old game's numbers.
import { THREE, Model, mats, M, C, V3, TAU, clamp, mix, sstep, loft, lathe, tube, rbox, extrude, circlePts, starPts, warp, skinGrid, lump } from '../worldkit.js';

const PIVOT = 4.8, LEN = 3.3, AMP = 65, PERIOD = 2.6;   // metres, metres, degrees, seconds
const R_FACE = 0.7, FACE_Z = 0.74, DOME = 0.17;          // striking face: radius, where it starts, how far it bulges
const domeZ = (r) => FACE_Z + DOME * (1 - Math.pow(clamp(r / R_FACE), 3.4));
const RX = [0, 0, Math.PI / 2], RZ = [Math.PI / 2, 0, 0]; // turn a lathe / loft from Y to X, from Y to Z

// cut away the hidden back of a raised emblem (it is sunk into the surface behind it), so triangles go where they are seen
const front = (g) => { g = g.index ? g.toNonIndexed() : g; g.computeBoundingBox(); const z0 = g.boundingBox.min.z + (g.boundingBox.max.z - g.boundingBox.min.z) * 0.49, P = g.attributes.position, keep = [];
  for (let i = 0; i < P.count; i += 3) if (Math.max(P.getZ(i), P.getZ(i + 1), P.getZ(i + 2)) > z0) keep.push(i, i + 1, i + 2);
  for (const k of Object.keys(g.attributes)) { const a = g.attributes[k], n = a.itemSize, o = new Float32Array(keep.length * n); keep.forEach((v, j) => { for (let q = 0; q < n; q++) o[j * n + q] = a.array[v * n + q]; }); g.setAttribute(k, new THREE.BufferAttribute(o, n)); } g.setIndex(null); return g; };

// superellipse point: a rounded square section
const sq = (u, rx, rz, e = 5) => { const a = u * TAU, s = Math.sin(a), c = Math.cos(a), r = 1 / Math.pow(Math.abs(s) ** e + Math.abs(c) ** e, 1 / e); return [s * r * rx, c * r * rz]; };
// where the post's centre line is, and its half sizes, at height y (it tapers and leans in a little)
const post = (y) => { const t = clamp((y - 0.36) / 3.9), flare = Math.pow(1 - t, 2.2); return { x: mix(1.87, 1.77, t), rx: 0.235 + 0.055 * flare, rz: 0.245 + 0.225 * flare }; };

function frame(m, s, wood, stone, metal, rope) {
  const X = (y) => s * post(y).x;
  // stone footing: a broad slab with a waisted block on top, hand cut (a little crooked)
  const cut = (seed) => (v) => { v.x += Math.sin(v.y * 7 + v.z * 5 + seed) * 0.012; v.z += Math.sin(v.x * 6 + seed * 2) * 0.014; v.y += v.y > 0.05 ? Math.sin(v.x * 5 + v.z * 4 + seed) * 0.012 : 0; };
  m.add(warp(rbox(0.86, 0.24, 1.06, 0.08, { seg: 1 }), cut(s), 0.3), stone, { p: [s * 1.87, 0, 0], tone: 0xe6e0d6 });
  m.add(warp(rbox(0.7, 0.26, 0.94, 0.08, { seg: 1 }), cut(s + 4), 0.3), stone, { p: [s * 1.87, 0.2, 0] });
  if (s < 0) for (const [x, y, z, r] of [[-1.52, 0.23, 0.42, 0.13], [-2.16, 0.44, -0.3, 0.12]]) m.add(lump(r, { amp: 0.1, detail: 1, sq: 0.55, seed: r * 100 }), stone, { p: [x, y, z], tone: C.leafLight }); // moss
  // the post
  const ys = [0.45, 0.8, 1.4, 2.1, 2.9, 3.6, 4.3];
  m.add(loft(ys.map((y) => { const p = post(y); return [y, p.rx, p.rz, 0, 5, s * p.x]; }), { seg: 16, rings: 4, capA: false, capB: false }), wood, { tone: C.wood });
  // iron shoe with rivets
  const shoe = (y, h, g, tone) => { const p = post(y); return m.add(loft([[0, g * 0.6, g * 0.6], [0.03, g, g], [h - 0.03, g, g], [h, g * 0.6, g * 0.6]].map(([dy, a, b]) => { const q = post(y + dy); return [y + dy, q.rx + a, q.rz + b, 0, 5, s * q.x]; }), { seg: 16, rings: 3 }), metal, { tone }); };
  shoe(0.4, 0.25, 0.055, C.goldDark);
  // carved chevrons, painted red, pointing up the post on both faces
  for (const f of [1, -1]) for (let i = 0; i < 3; i++) { const y = 1.25 + i * 0.4, p = post(y), w = 0.185 - i * 0.008;
    m.add(front(extrude([[-w, -0.13], [0, 0.02], [w, -0.13], [w, 0.05], [0, 0.2], [-w, 0.05]], 0.08, { bevel: 0.025, round: 0.03, bseg: 1, steps: 1 })), wood, { p: [s * p.x, y, f * (p.rz + 0.004)], r: [-0.05, f > 0 ? 0 : Math.PI, 0], tone: [C.red, C.orange, C.yellow][i] }); }
  // rope lashing: three fat coils
  { const y0 = 3.42, n = 3, h = 0.13; m.add(skinGrid(12, n * 3, (u, v) => { const y = y0 + v * n * h, k = 0.012 + 0.055 * Math.pow(Math.abs(Math.sin(v * n * Math.PI)), 0.6), p = post(y), [a, b] = sq(u, p.rx + k, p.rz + k, 4.4); return V3(s * p.x + a, y + a * 0.06 * s, b); }), rope);
    m.add(tube([[-0.05, 0.1, 0], [0.0, 0.02, 0.02], [0.02, -0.16, 0.0], [-0.02, -0.34, 0.02]], (v) => 0.042 + 0.018 * sstep(0.8, 1, v), undefined, { seg: 6, rings: 5 }), rope, { p: [s * post(3.4).x + s * 0.06, 3.46, post(3.4).rz + 0.04] });
    m.add(lump(0.095, { amp: 0.05, detail: 0, sq: 0.9 }), rope, { p: [s * post(3.5).x + s * 0.03, 3.54, post(3.5).rz + 0.07] }); }
  // head of the post: a fat rounded block that holds the axle
  m.add(loft([[4.1, 0.225, 0.235], [4.17, 0.285, 0.34], [4.32, 0.3, 0.4], [4.8, 0.3, 0.415], [5.04, 0.275, 0.36], [5.17, 0.21, 0.26], [5.215, 0.08, 0.1]].map(([y, a, b]) => [y, a, b, 0, 4.2, s * 1.77]), { seg: 16, rings: 7 }), wood, { tone: C.woodDark });
  // a pale peg driven through the head, front and back
  for (const f of [1, -1]) m.add(lathe([[0.12, 0], [0.105, 0.075, 0.03], [0, 0.09]], { seg: 9, steps: 1 }), wood, { p: [s * 1.77, PIVOT - 0.02, f * 0.4], r: [f * Math.PI / 2, 0, 0], tone: C.woodLight });
  // axle end cap: big domed nut on the outside
  m.add(lathe([[0.34, 0], [0.34, 0.1], [0.23, 0.11, 0.02], [0.21, 0.2, 0.05], [0, 0.225]], { seg: 16, fillet: 0.03, steps: 1 }), metal, { p: [s * 2.05, PIVOT, 0], r: [0, 0, -s * Math.PI / 2], tone: C.gold });
  // curved knee brace from the post up to the axle, held by a gold band
  m.add(tube([[s * 1.68, 3.98, 0], [s * 1.36, 4.1, 0], [s * 1.12, 4.34, 0], [s * 1.02, 4.66, 0]], (v) => 0.14 - 0.02 * v, 0.12, { seg: 12, rings: 5, up: V3(0, 0, 1), square: 4, caps: false }), wood, { tone: C.woodDark });
  m.add(lathe([[0.26, -0.11], [0.34, -0.11], [0.34, 0.11], [0.26, 0.11]], { seg: 16, fillet: 0.035, steps: 1 }), metal, { p: [s * 1.02, PIVOT, 0], r: RX, tone: C.goldDark });
}

// put a feature drawn in the face plane onto the domed striking face
const onFace = (g, x, y, turn = 0, lift = 0) => { g.rotateZ(turn); g.translate(x, y, 0); g.scale(1.13, 1.13, 1); return warp(g, (v) => { v.z += domeZ(Math.hypot(v.x, v.y)) + lift; }, 0.5); };
const oval = (rx, ry, d = 0.07, n = 16, b = 0.025) => front(extrude(circlePts(rx, n, 0, 0, ry), d, { bevel: b, bseg: 1 }));
const stroke = (pts, w, d = 0.04) => tube(pts.map(([x, y]) => [x, y, 0]), (v) => w * (0.72 + 0.28 * Math.sin(v * Math.PI)), d, { seg: 6, rings: 6, up: V3(0, 0, 1) });

function hammer(m, arm, wood, metal, gloss) {
  const put = (g, mat, tone, o = {}) => m.add(g, mat, { in: arm, tone, ...o });
  // eye of the hammer: a fat wooden ring round the axle with gold rims
  put(lathe([[0.41, -0.26], [0.475, 0, 0.2], [0.41, 0.26]], { seg: 20, steps: 2 }), gloss, C.red, { r: RX });
  for (const s of [-1, 1]) put(lathe([[0.25, -0.06], [0.45, -0.06], [0.45, 0.06], [0.25, 0.06]], { seg: 20, fillet: 0.03, steps: 1 }), metal, C.gold, { p: [s * 0.27, 0, 0], r: RX });
  // handle: swells where it is held, narrows, then flares into the head
  put(loft([[-0.36, 0.2, 0.2], [-0.7, 0.19, 0.19], [-1.15, 0.165, 0.17], [-1.7, 0.17, 0.175], [-2.2, 0.205, 0.21], [-2.6, 0.25, 0.26]].map(([y, a, b]) => [y, a, b, 0, 3]).reverse(), { seg: 14, rings: 5, capA: false, capB: false }), wood, C.woodLight);
  put(loft([[-0.74, 0.18, 0.18], [-0.7, 0.24, 0.24], [-0.5, 0.27, 0.27], [-0.38, 0.27, 0.27]].map((r) => [...r, 0, 3]), { seg: 16, rings: 4, capB: false }), metal, C.gold);
  // head: a barrel of twelve staves lying along the swing
  const N = 12, belly = (z) => 0.85 - 0.11 * Math.pow(Math.abs(z) / 0.74, 2.2);
  const barrel = skinGrid(N * 3, 2, (u, v) => { const z = mix(-0.58, 0.58, v), q = (u * N) % 1, edge = q < 0.01 || q > 0.99, a = (Math.floor(u * N + 0.001) + (edge ? 0 : q < 0.5 ? 0.13 : 0.87) + 0.5) / N * TAU, r = belly(z) - (edge ? 0.055 : 0); return V3(Math.sin(a) * r, Math.cos(a) * r, z); });
  put(barrel, gloss, C.red, { p: [0, -LEN, 0], shade: (x, y, z) => (Math.hypot(x, y) < belly(z) - 0.03 ? 0.42 : 1.08) });
  for (const s of [-1, 1]) {
    // broad end band and a slim inner hoop
    put(lathe([[0.77, 0.5], [0.84, 0.5, 0.03], [0.855, 0.64, 0], [0.82, 0.795, 0.06], [0.675, 0.81, 0], [0.655, 0.73]], { seg: 24, steps: 1 }), metal, C.gold, { p: [0, -LEN, 0], r: [s * Math.PI / 2, 0, 0] });
    // rounded striking face
    const prof = [[R_FACE, FACE_Z - 0.02]]; for (const k of [1, 0.94, 0.84, 0.68, 0.42, 0]) prof.push([R_FACE * k, domeZ(R_FACE * k)]);
    put(lathe(prof, { seg: 26, fillet: 0, cos: -1 }), gloss, 0xfff4d8, { shade: 1.12, p: [0, -LEN, 0], r: [s * Math.PI / 2, 0, 0] });
    // riveted star on each flank, bent to the barrel
    put(warp(front(extrude(starPts(0.38, 0.21), 0.12, { bevel: 0.035, round: 0.05, steps: 1, bseg: 1 })), (v) => { const r = Math.hypot(v.x, v.y); v.z -= 0.08 * r * r + v.y * v.y * 0.56; }, 0.5), metal, C.gold, { p: [s * 0.865, -LEN, 0], r: [0, s * Math.PI / 2, 0] });
  }
  // ferrule where the handle enters, and the peg that pokes out underneath
  put(loft([[-2.6, 0.37, 0.37], [-2.5, 0.375, 0.375], [-2.4, 0.33, 0.33], [-2.31, 0.24, 0.25]].map((r) => [...r, 0, 3]), { seg: 14, rings: 4 }), metal, C.gold);
  put(lathe([[0, -0.92], [0.15, -0.92], [0.2, -0.8], [0.2, -0.7]], { seg: 14, fillet: 0.04, steps: 1 }), wood, C.woodLight, { p: [0, -LEN, 0] });

  // the cheeky face. Front: a wink, a lopsided grin and a stuck out tongue
  const F = (g, tone) => put(g, gloss, tone, { p: [0, -LEN, 0] }), B = (g, tone) => put(g, gloss, tone, { p: [0, -LEN, 0], r: [0, Math.PI, 0] });
  F(onFace(oval(0.09, 0.145), -0.21, 0.15), C.ink); F(onFace(oval(0.034, 0.046, 0.05, 12, 0.015), -0.18, 0.21, 0, 0.03), C.white);
  F(onFace(stroke([[-0.14, -0.05], [-0.06, 0.05], [0.06, 0.05], [0.14, -0.05]], 0.042), 0.23, 0.14, 0.12), C.ink);
  F(onFace(stroke([[-0.12, -0.02], [0, 0.03], [0.12, 0]], 0.04), -0.22, 0.39, 0.2), C.redDark);
  for (const s of [-1, 1]) F(onFace(oval(0.085, 0.06, 0.04, 14, 0.015), s * 0.41, -0.05), C.pink);
  F(onFace(front(extrude([[-0.27, -0.01, 0.03], [-0.16, -0.17, 0.09], [0.06, -0.27, 0.12], [0.24, -0.12, 0.1], [0.29, 0.08, 0.03], [0, 0, 0.2]], 0.07, { bevel: 0.02, steps: 3, bseg: 1 })), 0, -0.14), 0x7a1430);
  F(onFace(front(extrude([[-0.1, 0.1, 0.03], [-0.115, -0.14, 0.11], [0.115, -0.14, 0.11], [0.1, 0.1, 0.03]], 0.1, { bevel: 0.035, steps: 3 })), 0.09, -0.36, 0.14, 0.03), 0xff5f8a);
  // Back: the morning after. Screwed up eyes, a wobbly mouth and a sticking plaster
  for (const s of [-1, 1]) B(onFace(tube([[-0.11, 0.11, 0], [0.07, 0.01, 0], [0.09, 0, 0], [0.07, -0.01, 0], [-0.11, -0.11, 0]], 0.04, 0.04, { seg: 5, rings: 10, up: V3(0, 0, 1) }), s * 0.22, 0.08, s > 0 ? Math.PI : 0), C.ink);
  B(onFace(stroke([[-0.2, -0.03], [-0.1, 0.05], [0, -0.03], [0.1, 0.05], [0.2, -0.03]], 0.04), 0, -0.25), 0x7a1430);
  for (const s of [-1, 1]) B(onFace(oval(0.085, 0.06, 0.04, 14, 0.015), s * 0.41, -0.12), C.pink);
  for (const s of [-1, 1]) B(onFace(warp(rbox(0.34, 0.13, 0.06, 0.028, { seg: 1 }), (v) => { v.y -= 0.065; }, 0.3), 0.27, 0.37, -0.45 + s * Math.PI / 4, s > 0 ? 0.025 : 0), s > 0 ? 0xffb877 : 0xf0a060);
}

export default {
  id: 'swing_hammer', label: 'Swing Hammer', family: 'Hazards', size: [4.2, 5.2, 1],
  build() {
    const m = new Model(), wood = mats.wood(0xffffff), stone = mats.stone(0xf0e6d0), metal = M(0xffffff, { kind: 'metal' }), gloss = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.025 }), rope = mats.rope(0xf0cd8c);
    for (const s of [-1, 1]) frame(m, s, wood, stone, metal, rope);
    // the axle: one round log from post to post, fattest at the ends
    m.add(loft([[-1.95, 0.27, 0.27], [-1.2, 0.26, 0.26], [0, 0.235, 0.235], [1.2, 0.26, 0.26], [1.95, 0.27, 0.27]], { seg: 14, rings: 2, capA: false, capB: false }), wood, { p: [0, PIVOT, 0], r: RX, tone: C.wood });
    hammer(m, m.node('arm', [0, PIVOT, 0]), wood, metal, gloss);
    return m.done();
  },
  // opts.angle (degrees), opts.period and opts.phase (seconds), like the old piece
  animate(group, t, { angle = AMP, period = PERIOD, phase = 0 } = {}) {
    group.getObjectByName('arm').rotation.x = angle * Math.PI / 180 * Math.sin((t + phase) / period * TAU);
  },
  hitbox: [
    ...[-1, 1].flatMap((s) => [
      { type: 'box', size: [0.86, 0.46, 1.06], pos: [s * 1.87, 0, 0], note: 'stone footing' },
      { type: 'box', size: [0.58, 4.74, 0.76], pos: [s * 1.8, 0.46, 0], note: 'post' },
    ]),
    { type: 'box', size: [3.1, 0.5, 0.5], pos: [0, 4.55, 0], note: 'axle log' },
    { type: 'cylinder', size: [0.85, 1.82], pos: [0, PIVOT - LEN, -0.91], rot: RZ, hurts: true, node: 'arm', note: 'mallet head: knocks Pip away, moves with the arm (shown at rest)' },
  ],
  notes: 'A giant toy mallet looped round a log axle in a timber gantry. It winks and sticks out its tongue on the front; the back of its head has a sore face and a sticking plaster. '
    + 'The whole hammer swings forwards and back on the old timing. The posts, footings and axle are solid, and the mallet head knocks Pip away.',
};
