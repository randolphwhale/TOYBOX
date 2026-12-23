// Shared by the two rings you fly through: race_ring and dogfight_slalom_gate.
// One language of states for both: waiting = cream and violet, calm; next = sunny yellow and hot pink, lit up; passed = dusty lilac, a mint tick instead of the number.
import { M, THREE, V3, TAU, extrude, lathe, tube, starPts, picture, css } from '../worldkit.js';

export const STATES = ['waiting', 'next', 'passed'];
export const PAL = {
  waiting: { a: 0xfffaf0, b: 0x7d5cf0, deep: 0x5b3fd0, rim: 0x8a6bf5, trim: 0xffd9a0, glow: 0.1 },
  next: { a: 0xffe23a, b: 0xff3d86, deep: 0xd81f73, rim: 0xffc21f, trim: 0xfff3c0, glow: 0.34 },
  passed: { a: 0xdad6f0, b: 0xaaa1d6, deep: 0x8a80ba, rim: 0xa59ccf, trim: 0xd4cde6, glow: 0.08 },
};
export const stateOf = (o) => (STATES.includes(o?.state) ? o.state : 'waiting');

// Roles: every mesh remembers which part it is, so a state change only swaps materials. table(state) -> { role: material }
export function tagRoles(group, table) { group.traverse((m) => { if (m.isMesh) for (const [k, v] of Object.entries(table)) if (m.material === v) m.userData.role = k; }); return group; }
export function swapRoles(group, table) { group.traverse((m) => { if (m.isMesh && table[m.userData.role]) m.material = table[m.userData.role]; }); }

// Many copies of one small sculpt in one draw call; poses are set by the piece each frame.
export function copies(name, parent, geo, mat, n, shade = () => 1) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, c = shade ? new Float32Array(P.count * 3) : g.attributes.color.array;
  if (shade) for (let i = 0; i < P.count; i++) { const k = shade(P.getX(i), P.getY(i), P.getZ(i)); const l = Array.isArray(k) ? k : [k, k, k]; c.set(l, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const im = new THREE.InstancedMesh(g, mat, n); im.name = name; im.frustumCulled = false; im.castShadow = mat.type !== 'MeshBasicMaterial'; im.receiveShadow = im.castShadow; parent.add(im); return im;
}

// ------------------------------------------------------------------ number medal
const DIG = { // strokes in a box 0.6 wide, 1 high, centred
  0: [[[0, 0.5], [-0.28, 0.27], [-0.28, -0.27], [0, -0.5], [0.28, -0.27], [0.28, 0.27], 0]], 1: [[[-0.2, 0.28], [0.05, 0.5]], [[0.05, 0.5], [0.05, -0.5]]],
  2: [[[-0.27, 0.26], [-0.12, 0.47], [0.15, 0.46], [0.27, 0.22], [0.08, -0.12], [-0.27, -0.47]], [[-0.27, -0.47], [0.3, -0.47]]],
  3: [[[-0.26, 0.36], [-0.02, 0.5], [0.24, 0.34], [0.18, 0.1], [-0.05, 0.03]], [[-0.05, 0.03], [0.22, -0.04], [0.28, -0.28], [0.02, -0.5], [-0.28, -0.36]]],
  4: [[[0.12, 0.5], [-0.32, -0.16]], [[-0.32, -0.16], [0.34, -0.16]], [[0.14, 0.14], [0.14, -0.5]]],
  5: [[[0.25, 0.47], [-0.2, 0.47]], [[-0.2, 0.47], [-0.24, 0.05]], [[-0.24, 0.05], [0.06, 0.12], [0.28, -0.14], [0.12, -0.46], [-0.27, -0.42]]],
  6: [[[0.2, 0.48], [-0.12, 0.3], [-0.28, -0.1], [-0.14, -0.46], [0.16, -0.46], [0.28, -0.2], [0.12, 0.03], [-0.22, -0.06]]],
  7: [[[-0.28, 0.47], [0.27, 0.47]], [[0.27, 0.47], [0.02, 0.02], [-0.08, -0.5]]],
  8: [[[0, 0.5], [-0.22, 0.27], [0, 0.03], [0.22, 0.27], 0], [[0, 0.03], [-0.28, -0.23], [0, -0.5], [0.28, -0.23], 0]],
  9: [[[-0.2, -0.48], [0.12, -0.3], [0.28, 0.1], [0.14, 0.46], [-0.16, 0.46], [-0.28, 0.2], [-0.12, -0.03], [0.22, 0.06]]],
};
export function strokes(list, s, w, t) { // rounded raised lines
  return list.map((l) => { const closed = l[l.length - 1] === 0, p = (closed ? l.slice(0, -1) : l).map(([x, y]) => V3(x * s, y * s, 0)), n = closed ? 12 : p.length < 3 ? 4 : 9;
    if (!closed) { const a = p[0], b = p[p.length - 1], e = w * 0.6; p[0] = a.clone().add(a.clone().sub(p[1]).setLength(e)); p[p.length - 1] = b.clone().add(b.clone().sub(p[p.length - 2]).setLength(e)); }
    const W = (v) => w * (closed ? 1 : v < 0.01 || v > 0.99 ? 0.45 : 1); return tube(p, W, t, { closed, seg: 6, rings: n, up: V3(0, 0, 1) }); });
}
export const digits = (n, h, w, t) => { const s = String(n), k = s.length > 1 ? 0.8 : 1; return [...s].flatMap((c, i) => strokes(DIG[c], h * k, w * k, t).map((g) => g.translate((i - (s.length - 1) / 2) * h * 0.72 * k, 0, 0))); };
export const TICK = [[[-0.36, 0.0], [-0.1, -0.3]], [[-0.1, -0.3], [0.38, 0.36]]];
// A plump scalloped medal, the same from both sides, in node `badge`; nodes `number` and `tick` take turns on it.
export function medal(m, mat, R, index, pos, { petals = 10, tones = {}, parent } = {}) {
  const b = m.node('badge', pos, parent), T = { rim: 0xffffff, face: 0xffffff, ink: 0x4a1fa0, ...tones };
  const N = petals * 6, o = Array.from({ length: N }, (_, i) => { const a = i / N * TAU, r = R * (0.86 + 0.14 * Math.sqrt(Math.abs(Math.cos(a * petals / 2)))); return [Math.sin(-a) * r, Math.cos(a) * r, 0]; });
  m.add(extrude(o, R * 0.36, { bevel: R * 0.1, bseg: 1 }), mat, { in: b, tone: T.rim, shade: 1.25, ao: false });
  const num = m.node('number', [0, 0, 0], b), tick = m.node('tick', [0, 0, 0], b);
  for (const f of [0, 1]) { const r = [0, f * Math.PI, 0], z = (f ? -1 : 1) * R * 0.18;
    m.add(lathe([[R * 0.76, 0], [R * 0.72, R * 0.07], [R * 0.6, R * 0.05], [0, R * 0.05]], { seg: 20, fillet: R * 0.02, steps: 1 }).rotateX(Math.PI / 2), mat, { in: b, p: [0, 0, z], r, tone: T.face, shade: 1.35, ao: false });
    for (const g of digits(index, R * 0.92, R * 0.145, R * 0.09)) m.add(g, mat, { in: num, p: [0, 0, z * 1.32], r, tone: T.ink, ao: false });
    for (const g of strokes(TICK, R * 1.05, R * 0.14, R * 0.1)) m.add(g, mat, { in: tick, p: [0, 0, z * 1.32], r, tone: 0x20c98a, ao: false }); }
  return b;
}
// Four-pointed twinkle
export const twinkle = (r) => extrude(starPts(r, r * 0.34, 4), r * 0.3, { bevel: r * 0.1, round: r * 0.06, steps: 1, bseg: 1 });
// Sheet of warm light in the opening of the next ring: clear in the middle, bright at the rim. A disc of radius R.
export function film(R) {
  const t = picture('airring-film', 256, 256, (g, w, h) => { const q = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); q.addColorStop(0, css(0xfff6b0, 0)); q.addColorStop(0.6, css(0xfff2a0, 0.12)); q.addColorStop(0.84, css(0xffe45a, 0.5)); q.addColorStop(1, css(0xffc83a, 0.95)); g.fillStyle = q; g.fillRect(0, 0, w, h); });
  return [new THREE.CircleGeometry(R, 36), M(0xffffff, { kind: 'glow', tex: t, opacity: 0.9, side: THREE.DoubleSide })];
}
