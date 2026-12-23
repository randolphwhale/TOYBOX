// The TOYBOX tree. Every foliage mass is a soft ellipsoid wearing rings of chunky, shingled leaf tufts. The tufts borrow the mass's own
// round normals, so the crown is lit as a few big soft forms while its outline stays scalloped. One draw for leaves, one for wood.
import { Model, mats, M, C, THREE, V3, TAU, paint, rng, mix, clamp, sstep, loft, tube, ball, ring } from '../worldkit.js';

// Neutral leaf dabs (the kit's own are tinted green, which would muddy the pink and the autumn crowns). 1.2 m
const dabs = () => paint('tree-dabs', 256, 256, 1.2, (g, w, h) => {
  g.fillStyle = '#ece9e6'; g.fillRect(0, 0, w, h); const Q = rng(21);
  for (let i = 0; i < 300; i++) { const x = Q() * w, y = Q() * h, r = 14 + Q() * 9, a = Math.PI / 2 + (Q() - 0.5) * 1.6, l = Q(), c = l < 0.4 ? '#e8e5e3' : l < 0.78 ? '#f3f1ed' : '#ffffff';
    for (const X of [-w, 0, w]) for (const Y of [-h, 0, h]) { if (x + X < -30 || x + X > w + 30 || y + Y < -30 || y + Y > h + 30) continue; g.save(); g.translate(x + X, y + Y); g.rotate(a); for (const [k, f, o] of [[1.1, 'rgba(90,80,110,0.07)', 2], [1, c, 0]]) { g.fillStyle = f; g.beginPath(); g.ellipse(0, o, r * k, r * 0.46 * k, 0, 0, TAU); g.fill(); } g.restore(); } }
});
const K = (h) => new THREE.Color(h);
// low, middle, high colour of the crown, bark, and what hangs in it
const LOOK = {
  round: { cols: [0x0fa578, 0x45cc50, 0xecf84e], bark: 0xc07c46, fruit: 0xff4a36 },
  tall: { cols: [0x0a9688, 0x28c88c, 0xc8fa80], bark: 0xb0703f, fruit: 0 },
  blossom: { cols: [0xe0489a, 0xff8cc4, 0xffcfe6], bark: 0xa8694f, fruit: 0, fall: [0xffa6cc, 0xffd3e2] },
  autumn: { cols: [0xe2452a, 0xff8f24, 0xffe048], bark: 0xb87647, fruit: 0xc22a4a, fall: [0xff8a2a, 0xffc83a, 0xe8552a] },
};
// masses: centre and radii in metres (tree space). Biggest first: the big / medium / small rhythm of the crown.
const ROUND = [
  { c: [0.02, 3.0, -0.1], r: [0.84, 0.72, 0.78] },
  { c: [-0.7, 2.48, 0.14], r: [0.68, 0.56, 0.64] },
  { c: [0.74, 2.62, 0.04], r: [0.58, 0.52, 0.58] },
  { c: [0.16, 2.36, 0.62], r: [0.56, 0.45, 0.5] },
  { c: [0.12, 2.42, -0.68], r: [0.62, 0.5, 0.5] },
  { c: [-0.42, 3.36, 0.08], r: [0.42, 0.36, 0.42] },
];
const TALL = [
  { c: [0.0, 1.74, 0.0], r: [1.0, 0.72, 1.0], k: 0.62 },
  { c: [0.05, 2.58, 0.0], r: [0.8, 0.72, 0.8], k: 0.62 },
  { c: [0.03, 3.38, 0.0], r: [0.62, 0.68, 0.62], k: 0.62 },
  { c: [-0.06, 4.1, 0.0], r: [0.43, 0.66, 0.43], k: 0.62 },
];
const PIVOT = 1.6;

function masses(kind, R) {
  const j = (a) => (R() - 0.5) * 2 * a;
  return (kind === 'tall' ? TALL : ROUND).map((m, i) => { const s = 1 + (i ? j(0.05) : 0), q = kind === 'tall' ? 0.03 : i ? 0.07 : 0.03; const w = kind === 'tall' ? 0.92 : 0.885; return { k: 0, ...m, c: V3((m.c[0] + j(q)) * w, m.c[1] + j(q * 0.6), (m.c[2] + j(q)) * w), r: V3(m.r[0] * w, m.r[1], m.r[2] * w).multiplyScalar(s) }; });
}
// a point on a mass; d = unit direction. k narrows the upper half, so an egg becomes a soft bell
const narrow = (m, y) => 1 - m.k * Math.max(0, y) ** 1.3;
const onMass = (m, d, out = 0) => { const w = narrow(m, d.y); return V3(m.c.x + d.x * (m.r.x * w + out), m.c.y + d.y * (m.r.y + out), m.c.z + d.z * (m.r.z * w + out)); };
const inside = (m, p, grow = 1) => { const y = (p.y - m.c.y) / m.r.y, w = narrow(m, clamp(y, 0, 1)); return Math.hypot((p.x - m.c.x) / (m.r.x * w), y, (p.z - m.c.z) / (m.r.z * w)) < grow; };
const normalAt = (m, d) => V3(d.x / m.r.x, d.y / m.r.y + m.k * 0.7 * Math.max(0, 1 - d.y) * (d.y > -0.2 ? 1 : 0), d.z / m.r.z).normalize();

function crown(M_, kind, R) {
  const pos = [], nor = [], col = [], uv = [], cols = LOOK[kind].cols.map(K), tmp = new THREE.Color();
  const lo = Math.min(...M_.map((m) => m.c.y - m.r.y)), hi = Math.max(...M_.map((m) => m.c.y + m.r.y));
  // light top, deep underside: the height in the whole crown, the height in its own mass, and which way it faces
  const shade = (m, p, n, k) => { const t = clamp((kind === 'tall' ? 0.14 : 0.26) * (p.y - lo) / (hi - lo) + (kind === 'tall' ? 0.62 : 0.44) * clamp((p.y - m.c.y) / m.r.y * 0.5 + 0.5) + 0.3 * (n.y * 0.5 + 0.5) + k); tmp.copy(cols[0]).lerp(cols[1], sstep(0, 0.55, t)).lerp(cols[2], sstep(0.5, 1.02, t) * 0.92); return [tmp.r, tmp.g, tmp.b]; };
  const put = (m, p, n, k) => { pos.push(p.x, p.y - PIVOT, p.z); { const y = n.y + 0.35, l = Math.hypot(n.x, y, n.z) || 1; nor.push(n.x / l, y / l, n.z / l); } /* leaning up: the far side stays fresh instead of muddy */ col.push(...shade(m, p, n, k)); };
  M_.forEach((m, mi) => {
    const others = M_.filter((o) => o !== m), g = new THREE.IcosahedronGeometry(1, 2), P = g.attributes.position, T = [V3(), V3(), V3()];
    for (let i = 0; i < P.count; i += 3) {
      const d = T.map((v, k) => v.fromBufferAttribute(P, i + k).normalize().clone()), q = d.map((v) => onMass(m, v)); if (others.some((o) => q.every((p) => inside(o, p, 0.97)))) continue;
      const flat = d[0].y + d[1].y + d[2].y > 1.9; // the cap is mapped from above, so the dabs do not pinch at the pole
      d.forEach((v, k) => { put(m, q[k], normalAt(m, v), -0.1); if (flat) uv.push(q[k].x, q[k].z); else uv.push(Math.atan2(v.x, v.z) * m.r.x, v.y * m.r.y * 1.4); });
      if (flat) continue; const w = uv.length - 6, per = TAU * m.r.x; for (const a of [2, 4]) { if (uv[w + a] - uv[w] > per / 2) uv[w + a] -= per; else if (uv[w] - uv[w + a] > per / 2) uv[w + a] += per; }
    }
    // rings of tufts: latitude, how far they lift off, size
    const big = (m.r.x + m.r.z) / 2, rings = kind === 'tall' ? mi ? [[-0.06, 0.52, 1.0], [0.42, 0.2, 1]] : [[-0.42, 0.3, 1], [0.02, 0.5, 1.1], [0.46, 0.2, 1.05]] : [[-0.36, 0.34, 1.08], [0.22, 0.28, 1.1], [0.86, 0.2, 1]];
    rings.forEach(([lat, lift, sz], ri) => {
      const L0 = 0.46 * sz * mix(0.8, 1.12, clamp((big - 0.45) / 0.45)), n = Math.max(5, Math.round(TAU * Math.cos(lat) * big * (1 - m.k * Math.max(0, Math.sin(lat))) / (L0 * 0.88)));
      for (let i = 0; i < n; i++) {
        const lon = (i + (ri % 2) * 0.5 + (R() - 0.5) * 0.28) / n * TAU + mi, la = lat + (R() - 0.5) * 0.12, d = V3(Math.sin(lon) * Math.cos(la), Math.sin(la), Math.cos(lon) * Math.cos(la)), N = normalAt(m, d), S = V3(Math.cos(lon), 0, -Math.sin(lon)), D = S.clone().cross(N).normalize(); if (D.y > 0) D.negate();
        const L = L0 * (0.92 + R() * 0.2), W = L * 0.55, base = onMass(m, d, -0.05), dir = D.clone().multiplyScalar(Math.cos(lift)).addScaledVector(N, Math.sin(lift)), up = N.clone().multiplyScalar(Math.cos(lift)).addScaledVector(D, -Math.sin(lift));
        const tip = base.clone().addScaledVector(dir, L); if (kind === 'tall' ? others.some((o) => o.c.y > m.c.y && inside(o, tip, 0.9)) : others.some((o) => inside(o, tip, 1.0))) continue;
        // [along, across, up]: plump, widest past the middle, soft point
        const at = (a, x, h) => base.clone().addScaledVector(dir, a * L).addScaledVector(S, x * W).addScaledVector(up, h * L);
        const O = [[0, -0.7], [0.42, -1], [0.74, -0.86], [0.94, -0.47], [1.01, 0], [0.94, 0.47], [0.74, 0.86], [0.42, 1], [0, 0.7]], C0 = [at(0.0, 0, 0.12), at(0.55, 0, 0.17)], shift = (R() - 0.5) * 0.09, u0 = R() * 3, v0 = R() * 3;
        const E = O.map(([a, x]) => at(a, x, -0.03 * a)), nE = O.map(([a, x]) => N.clone().addScaledVector(S, x * 0.38).addScaledVector(dir, a * 0.28).normalize()), nU = N.clone().multiplyScalar(-0.5).addScaledVector(D, 0.8).normalize();
        const V = (p, nn, a, x) => { put(m, p, nn, shift + mix(-0.28, 0.15, a)); uv.push(u0 + x * W, v0 + a * L); };
        const tri = (A, B, Q) => { for (const t of [A, B, Q]) V(...t); }, e = (k) => [E[k], nE[k], O[k][0], O[k][1]], c1 = [C0[1], N, 0.55, 0], c0 = [C0[0], N, 0, 0];
        for (let k = 0; k < 8; k++) tri(c1, e(k), e(k + 1)); tri(c1, c0, e(0)); tri(c1, e(8), c0);
        const mid = at(0.45, 0, -0.1), under = (p, a, x) => { put(m, p, nU, shift - 0.2); uv.push(u0 + x * W, v0 + a * L); };
        for (let k = 0; k < 8; k++) { under(mid, 0.45, 0); under(E[k + 1], ...O[k + 1]); under(E[k], ...O[k]); }
      }
    });
  });
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return g;
}

function trunk(m, kind, R, look) {
  const bark = mats.bark(look.bark), tall = kind === 'tall', ph = R() * TAU, H = tall ? 1.5 : 1.42, w = tall ? 0.23 : 0.25;
  // five root toes swell out of the foot and melt into the trunk
  const toe = (u, v, y) => { const a = u * TAU + ph, k = Math.pow(clamp(1 - y / 0.62), 2.1); return 1 + k * (0.95 * Math.pow(0.5 + 0.5 * Math.cos(a * 5 + Math.sin(a) * 0.5), 1.5) - 0.12) + 0.05 * Math.sin(a * 3 + y * 3); };
  const lean = tall ? 0.03 : -0.1, wood = (y) => mix(0.9, 1.12, sstep(0, 0.5, y)) * mix(1, 0.72, sstep(tall ? 0.9 : 1.45, tall ? 1.3 : 2.05, y));
  m.add(loft(tall ? [[-0.05, 0.36, 0.36, 0, 2, 0.02], [0.07, 0.36, 0.36, 0, 2, 0.02], [0.24, 0.3, 0.3, 0, 2, 0.02], [0.6, w, w, 0, 2, lean], [1.6, w * 0.9, w * 0.9]]
    : [[-0.05, 0.36, 0.36, 0, 2, 0.03], [0.07, 0.36, 0.36, 0, 2, 0.03], [0.24, 0.31, 0.31, 0, 2, 0.02], [0.52, 0.255, 0.25, 0, 2, lean * 0.4], [0.86, 0.25, 0.235, 0, 2, lean], [1.1, 0.27, 0.22, 0, 2, lean * 0.8], [1.24, 0.12, 0.1, 0, 2, lean * 0.6]], { seg: 28, rings: 11, f: toe, capA: false }), bark, { shade: (x, y) => wood(y), ao: false });
  if (tall) return;
  // the fork: each limb starts slim inside the trunk, swells as it leaves it, then tapers into its own foliage mass
  const limb = (pts, a) => m.add(tube(pts, (v) => a * mix(0.75 + 0.3 * sstep(0, 0.3, v), 0.62, sstep(0.35, 1, v)), undefined, { seg: 10, rings: 7, caps: false }), bark, { shade: (x, y) => wood(y), ao: false });
  limb([[-0.1, 0.72, 0], [-0.21, 1.12, 0.02], [-0.46, 1.5, 0.08], [-0.66, 1.86, 0.12], [-0.68, 2.3, 0.14]], 0.205);
  limb([[-0.06, 0.74, 0], [0.09, 1.14, 0.01], [0.38, 1.5, 0.02], [0.62, 1.9, 0.04], [0.66, 2.4, 0.06]], 0.185);
  limb([[-0.07, 0.85, -0.02], [-0.03, 1.2, -0.12], [0.06, 1.6, -0.42], [0.1, 2.1, -0.6]], 0.16);
  // a round knot on the front
  m.add(ring(0, 0.075, 0.095, 0.034, 0.034, { n: 8, seg: 6, rings: 10 }), bark, { p: [-0.05, 0.66, 0.245], r: [Math.PI / 2 - 0.05, 0, 0], tone: 0xffe2c4, ao: false });
  m.add(ball(0.08, 10, 4, 1, 1.2, 0.3), bark, { p: [-0.05, 0.66, 0.235], tone: 0x9a5a3c, ao: false });
}
// five round petals, gently cupped, facing +Z
function flower(r) {
  const P = [], Q = [[0, 0.3], [0.13, 0.86], [0.34, 1.02], [0.5, 1.06], [0.66, 1.02], [0.87, 0.86]], pt = (i, k) => { const [u, q] = Q[k], a = (i + u) / 5 * TAU; return [Math.sin(a) * q * r, Math.cos(a) * q * r, q * q * r * 0.3]; };
  for (let i = 0; i < 5; i++) for (let k = 0; k < 6; k++) P.push([0, 0, 0], k < 5 ? pt(i, k + 1) : pt(i + 1, 0), pt(i, k));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.flatMap((p) => { const n = V3(p[0], p[1], r * 1.4).normalize(); return [n.x, n.y, n.z]; }), 3)); return g;
}

function build(opts = {}) {
  const kind = LOOK[opts.kind] ? opts.kind : 'round', look = LOOK[kind], R = rng(((opts.seed ?? 1) * 7919 + 13) | 0), m = new Model();
  trunk(m, kind, R, look);
  const top = m.node('crown', [0, PIVOT, 0]), Ms = masses(kind, R); m.add(crown(Ms, kind, R), M(0xffffff, { tex: dabs(), rim: 0.1 }), { in: top });
  const spot = (i, lon, lat, out) => { const d = V3(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat)), p = onMass(Ms[i], d, out); p.y -= PIVOT; return p; };
  if (look.fruit) for (const [i, lon, lat] of [[1, -0.35, -0.1], [2, 0.75, 0.05], [0, 0.1, 0.32], [4, 2.7, 0], [0, 3.6, 0.35]]) {
    const p = spot(i, lon + (R() - 0.5) * 0.3, lat, 0.09); m.add(ball(0.14, 10, 7, 1, 0.94, 1), M(look.fruit, { tex: 'paint' }), { in: top, p: p.toArray(), ao: false });
    m.add(tube([[0, 0.11, 0], [0.01, 0.2, -0.02]], 0.022, 0.022, { seg: 5, rings: 1 }), mats.bark(look.bark), { in: top, p: p.toArray(), ao: false });
  }
  // blossom: little cream flowers all over the crown. Both seasonal trees drop a few petals or leaves at their feet
  if (kind === 'blossom') { const F = flower(0.125), dot = ball(0.045, 6, 4, 1, 1, 0.7), mt = M(0xffffff, { tex: 'paint', side: THREE.DoubleSide }), X = new THREE.Matrix4();
    for (const [i, lon, lat] of [[0, 0.5, 0.75], [0, -0.75, 0.5], [0, 3.9, 0.55], [1, -0.5, 0.4], [1, 0.25, -0.05], [2, 0.7, 0.45], [2, 0.1, -0.15], [3, 0.2, 0.35], [3, -0.35, -0.2], [4, 3.0, 0.3], [5, 0.0, 0.5]]) {
      const la = lat + (R() - 0.5) * 0.15, lo = lon + (R() - 0.5) * 0.25, p = spot(i, lo, la, 0.075), n = normalAt(Ms[i], V3(Math.sin(lo) * Math.cos(la), Math.sin(la), Math.cos(lo) * Math.cos(la))), q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), n); X.compose(p, q, V3(1, 1, 1));
      m.add(F.clone().applyMatrix4(X), mt, { in: top, tone: 0xfff8f0, ao: false, shadow: false }); m.add(dot.clone().translate(0, 0, 0.02).applyMatrix4(X), mt, { in: top, tone: 0xffc83a, ao: false, shadow: false }); } }
  if (look.fall) for (let i = 0; i < 7; i++) { const a = (i + R() * 0.6) / 7 * TAU, d = 0.6 + R() * 0.4; m.add(ball(0.095, 7, 4, 0.72, 0.16, 1.1), M(0xffffff, { tex: 'paint' }), { p: [Math.sin(a) * d, 0.022, Math.cos(a) * d], r: [0.12, R() * TAU, 0.1], tone: look.fall[i % look.fall.length], ao: false, shadow: false }); }
  const out = m.done({ ao: 0.3 }); // the crown carries its own painted shade: hard cast shadows between tufts would chop the big soft forms up
  for (const c of top.children) c.receiveShadow = false; return out;
}

export default {
  id: 'tree', label: 'Tree', family: 'Scenery', size: [2.4, 4, 2.4], build,
  animate(group, t, opts = {}) {
    const c = group.getObjectByName('crown'); if (!c) return; const s = (opts.seed ?? 1) * 1.7, k = opts.kind === 'tall' ? 0.7 : 1;
    c.rotation.z = Math.sin(t * 1.25 + s) * 0.022 * k; c.rotation.x = Math.sin(t * 0.95 + s * 1.3) * 0.016 * k; const b = Math.sin(t * 2.1 + s) * 0.007; c.scale.set(1 + b, 1 - b, 1 + b);
  },
  variants: [{ label: 'Round', opts: { kind: 'round' } }, { label: 'Tall', opts: { kind: 'tall' } }, { label: 'Blossom', opts: { kind: 'blossom', seed: 2 } }, { label: 'Autumn', opts: { kind: 'autumn', seed: 3 } }, { label: 'Round, another seed', opts: { kind: 'round', seed: 5 } }],
  hitbox: (o = {}) => o.kind === 'tall'
    ? [{ type: 'cylinder', size: [0.3, 1.25], note: 'trunk' }, { type: 'cylinder', size: [0.85, 1.35], pos: [0, 1.25, 0], note: 'lower branches, solid' }, { type: 'cylinder', size: [0.55, 1.5], pos: [0, 2.6, 0], note: 'upper branches, solid' }]
    : [{ type: 'cylinder', size: [0.3, 1.9], note: 'trunk' }, { type: 'cylinder', size: [0.8, 0.3], pos: [-0.05, 3.38, -0.05], oneWay: true, note: 'stand on the crown, jump up through it' }],
  notes: 'A friendly tree with flared roots, a forked trunk with a round knot, and a crown of big overlapping leaf clusters: sunny on top, deep and cool below. The crown sways and breathes softly. The trunk is solid, and you can jump up through the crown of the round trees and stand on top. The tall one is a layered fir with solid branches.',
};
