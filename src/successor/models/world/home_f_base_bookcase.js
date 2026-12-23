// Bookcase: a loaf-topped honey pine case with a painted mint back, packed with fat toy books. Somebody small lives in it.
// Nodes: `shelf0` (bottom) .. `shelf2` (top) = the books of one shelf, to hide when they are taken; `trinket0` / `trinket2` = the plant and the
// globe, which stay; `worm` = the bookworm (lives in a hole in the top book of the pile, so hide it with `shelf1`).
// opts.fill: 'full' | 'half' | 'empty'.
import { Model, THREE, M, V3, TAU, rbox, plank, tube, extrude, lathe, ball, ring, turnUV, sstep } from '../worldkit.js';
import { pine, cloth, BOOK, CREAM, GILT, row, pile } from './_books.js';

const arch = (x) => 1.585 + 0.115 * (1 - (x / 0.48) ** 2);
export const SHELF = [0.175, 0.665, 1.13];                                       // height of the three boards' tops
const FZ = 0.155, IN = 0.412;                                                   // where the spines line up; half width inside
const B = (w, h, color, look = 0, o = {}) => ({ w, h, d: 0.25, color: BOOK[color], look, ...o });

const FULL = [
  { left: [B(0.115, 0.36, 'berry', 3), B(0.09, 0.4, 'cream', 0, { trim: 0xf0525a, push: -0.012 }), B(0.1, 0.33, 'cherry', 1), B(0.075, 0.37, 'mint', 2, { trim: CREAM, push: 0.008 }), B(0.09, 0.34, 'honey', 0, { trim: 0xf0525a, lean: 0.17 })], right: [], trinket: true },
  { left: [B(0.08, 0.33, 'rose', 0, { trim: CREAM }), B(0.1, 0.36, 'plum', 1), B(0.09, 0.3, 'honey', 2, { trim: 0x5b76e6, push: 0.01 }), B(0.075, 0.33, 'sky', 3, { trim: CREAM, push: -0.01 })],
    pile: { x: 0.225, items: [B(0.09, 0.34, 'leaf', 0, { yaw: 0.05 }), B(0.075, 0.31, 'coral', 2, { trim: CREAM, yaw: -0.09 }), B(0.065, 0.27, 'berry', 1, { yaw: 0.12, dx: -0.01 })] } },
  { left: [], right: [B(0.1, 0.33, 'cherry', 0), B(0.085, 0.36, 'sky', 1, { trim: CREAM, push: -0.01 }), B(0.095, 0.3, 'leaf', 3), B(0.075, 0.345, 'rose', 2, { trim: CREAM }), B(0.08, 0.31, 'plum', 0, { lean: 0.2 })], globe: true },
];
const HALF = [
  { left: [B(0.115, 0.36, 'berry', 3), B(0.09, 0.4, 'cream', 0, { trim: 0xf0525a }), B(0.1, 0.33, 'cherry', 1, { lean: 0.24 })], right: [], trinket: true },
  { left: [], pile: { x: 0.2, items: [B(0.09, 0.34, 'leaf', 0, { yaw: 0.05 }), B(0.075, 0.31, 'coral', 2, { trim: CREAM, yaw: -0.09 })] } },
  { left: [], right: [B(0.1, 0.33, 'cherry', 0), B(0.085, 0.36, 'sky', 1, { trim: CREAM })], globe: true },
];

function casework(m) {
  const wood = pine(), soft = M(0xffffff, { tex: 'paint', glow: 0.26, emissive: 0xb0ecc4 }), up = [];
  // the case is one rounded loaf-shaped frame, with a plinth that has a little arch cut under it
  for (let i = 0; i <= 8; i++) { const x = 0.4 - i * 0.1; up.push([x, arch(x), 0.02]); }
  const outer = [[-0.465, 0.09, 0.01], [0.465, 0.09, 0.01], [0.485, 1.56, 0.07], ...up, [-0.485, 1.56, 0.07]];
  const top = []; for (let i = 0; i <= 6; i++) { const x = 0.33 - i * 0.11; top.push([x, arch(x) - 0.115, 0.02]); }
  const hole = [[-0.415, SHELF[0], 0.012], [0.415, SHELF[0], 0.012], [0.418, 1.47, 0.09], ...top, [-0.418, 1.47, 0.09]];
  m.add(extrude(outer, 0.38, { bevel: 0.022, bseg: 2, holes: [hole], steps: 2 }), wood);
  m.add(turnUV(extrude([[-0.5, 0, 0.03], [-0.33, 0, 0.03], [-0.27, 0.055, 0.05], [0.27, 0.055, 0.05], [0.33, 0, 0.03], [0.5, 0, 0.03], [0.485, 0.135, 0.03], [-0.485, 0.135, 0.03]], 0.42, { bevel: 0.022, bseg: 1, steps: 2 })), wood, { tone: 0xffe6c8 });
  // crown: a fat rail bent over the top
  const pts = []; for (let i = 0; i <= 8; i++) { const x = -0.5 + i * 0.125; pts.push([x, arch(x) + 0.03, 0]); }
  m.add(tube(pts, (v) => 0.235 - 0.03 * Math.max(0, Math.abs(v * 2 - 1) * 12 - 11), (v) => 0.042 - 0.018 * Math.max(0, Math.abs(v * 2 - 1) * 12 - 11), { seg: 12, rings: 14, square: 5 }), wood, { tone: 0xffe2c0 });
  // raised side panels, so the sides are as nice as the front
  for (const s of [-1, 1]) m.add(rbox(0.03, 1.2, 0.235, 0.012, { seg: 1 }), wood, { p: [s * 0.468, 0.245, 0], r: [0, 0, s * -0.012], tone: 0xfff3dc });
  // boards with a round nose
  for (const y of SHELF.slice(1)) m.add(plank(0.87, 0.35, 0.055, { r: 0.024, seed: y * 10 | 0 }).rotateX(Math.PI / 2), wood, { p: [0, y - 0.0275, 0.012], tone: 0xfff0d8 });
  // painted back: soft mint matchboards
  for (let i = 0; i < 5; i++) m.add(rbox(0.171, 1.49, 0.03, 0.012, { seg: 1 }), soft, { p: [-0.346 + i * 0.173, 0.13, -0.158], tone: i % 2 ? 0xbdf7da : 0xd2ffe6 });
  m.add(new THREE.BoxGeometry(0.85, 1.48, 0.016), soft, { p: [0, 0.875, -0.158], tone: 0x8fd4b4 });
  // emblem: a little open book riding on the crown
  for (const s of [-1, 1]) m.add(extrude([[0, -0.05, 0.004], [0.05, -0.028, 0.03], [0.115, -0.045, 0.012], [0.115, 0.06, 0.012], [0.05, 0.078, 0.03], [0, 0.05, 0.004]], 0.05, { bevel: 0.012, bseg: 1, steps: 2 }), soft, { p: [0, arch(0) - 0.02, 0.225], r: [0, s > 0 ? -0.22 : Math.PI + 0.22, 0], tone: CREAM });
  m.add(ball(0.028, 8, 6, 1, 1.5, 0.8), soft, { p: [0, arch(0) - 0.02, 0.235], tone: 0xff7d86 });
}
function plant(m, p) { // a fat sprout in a painted pot
  const n = m.node('trinket0', p), mat = cloth(), I = { in: n };
  m.add(lathe([[0, 0], [0.055, 0, 0.012], [0.078, 0.1, 0.01], [0.09, 0.1, 0.012], [0.09, 0.14, 0.014], [0.07, 0.14, 0.01], [0.066, 0.122], [0, 0.122]], { seg: 12, steps: 1 }), mat, { ...I, tone: 0xff9a78 });
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, k = i % 2 ? 0.85 : 1.1; m.add(tube([[0, 0.1, 0], [0.03 * k, 0.19 * k, 0], [0.085 * k, 0.25 * k, 0]], (v) => 0.006 + 0.034 * Math.sin(Math.min(1, v * 1.05) * Math.PI) ** 0.8, (v) => 0.004 + 0.014 * Math.sin(v * Math.PI), { seg: 6, rings: 5 }), mat, { ...I, r: [0, a, 0], tone: i % 2 ? 0x8fdc5a : 0x5cc252 }); }
}
function globe(m, p) { // globe on a turned foot, tipped in its brass hoop
  const n = m.node('trinket2', p), mat = cloth(), I = { in: n };
  m.add(lathe([[0, 0], [0.075, 0, 0.012], [0.078, 0.025, 0.014], [0.025, 0.045, 0.02], [0.02, 0.09]], { seg: 12, steps: 1 }), mat, { ...I, tone: 0xf0a050 });
  const c = V3(0, 0.185, 0), g = ball(0.095, 14, 9), P = g.attributes.position, col = [], S = new THREE.Color(0x58b8f4), L = new THREE.Color(0x74cc4e), q = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const v = V3().fromBufferAttribute(P, i).normalize(), k = Math.sin(v.x * 3.1 + v.y * 2.2 + 0.4) + Math.sin(v.z * 3.6 - v.x * 1.7 + 0.6) + Math.sin(v.y * 3.3 + v.z * 2 + 1); q.copy(S).lerp(L, sstep(0.1, 0.4, k)); col.push(q.r, q.g, q.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); m.add(g, mat, { ...I, p: c.toArray(), r: [0, 1.5, 0.35] });
  const pts = []; for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 - 0.45 + i / 8 * Math.PI; pts.push([Math.cos(a) * 0.112, 0.185 + Math.sin(a) * 0.112, 0]); }
  m.add(tube(pts, 0.012, 0.009, { seg: 6, rings: 12, up: V3(0, 0, 1) }), mat, { ...I, tone: GILT });
}
function worm(m, p) { // the bookworm
  const n = m.node('worm', p); n.scale.setScalar(1.3); const mat = cloth(), I = { in: n, ao: false }, G = 0xff9fb4;
  m.add(tube([[0, -0.034, 0], [0, -0.008, 0], [0, 0.02, 0.004]], (v) => 0.04 + 0.004 * Math.sin(v * 22), undefined, { seg: 10, rings: 4, up: V3(0, 0, 1) }), mat, { ...I, tone: G });
  m.add(ball(0.056, 12, 8, 1, 0.92, 0.95), mat, { ...I, p: [0, 0.055, 0.012], tone: 0xffb0c0 });
  m.add(ring(-0.004, 0.036, 0.036, 0.012, 0.012, { seg: 6, rings: 12 }), mat, { ...I, tone: 0xff7f9a });
  for (const s of [-1, 1]) { const at = (x, y, z) => ({ ...I, r: [0, s * 0.42, 0], p: [s * x, y, z] });
    m.add(ball(0.021, 8, 6, 1, 1, 0.5), mat, { ...at(0.0235, 0.064, 0.056), tone: 0xffffff }); m.add(ball(0.0115, 7, 5, 1, 1.25, 0.5), mat, { ...at(0.0215, 0.063, 0.0645), tone: 0x2b2a48 });
    m.add(ring(0, 0.024, 0.024, 0.005, 0.005, { seg: 4, rings: 10 }).rotateX(Math.PI / 2), mat, { ...at(0.0245, 0.064, 0.063), tone: 0x3f6cf0 }); }
  m.add(tube([[-0.014, 0.034, 0.063], [0, 0.028, 0.067], [0.014, 0.034, 0.063]], 0.0035, 0.0035, { seg: 4, rings: 4 }), mat, { ...I, tone: 0xb03a5c });
}
function pose(group, t) { // up it comes, a look to each side, and down again: 7 s
  const w = group.getObjectByName('worm'); if (!w) return; const k = (t % 7) / 7, up = sstep(0.02, 0.1, k) * (1 - sstep(0.8, 0.86, k));
  w.position.y = w.userData.y0 - 0.2 * (1 - up) + 0.004 * Math.sin(k * TAU * 6) * up; w.rotation.y = 0.75 * (sstep(0.2, 0.27, k) - 2 * sstep(0.42, 0.52, k) + sstep(0.66, 0.73, k)); w.rotation.z = -0.1 * Math.sin(k * TAU * 2) * up;
}

export default {
  id: 'home_f_base_bookcase', label: 'Bookcase', family: 'Furniture', size: [1, 1.8, 0.4],
  build(opts = {}) {
    const m = new Model(), set = { full: FULL, half: HALF }[opts.fill ?? 'full']; casework(m);
    if (set) set.forEach((s, i) => {
      const n = m.node('shelf' + i, [0, SHELF[i], 0]), y = 0.001, put = (l) => { for (const b of l) m.add(b.geo, cloth(), { in: n, p: b.p, r: b.r }); };
      put(row(s.left || [], { x0: -IN, y, z: FZ })); put(row(s.right || [], { x0: IN, dir: -1, y, z: FZ })); if (s.pile) put(pile(s.pile.items, { x: s.pile.x, y, z: FZ - 0.005 }));
      if (s.trinket) plant(m, [0.27, SHELF[0], 0.05]); if (s.globe) globe(m, [-0.27, SHELF[2], 0.05]);
    });
    if (set === FULL) { worm(m, [0.235, SHELF[1] + 0.25, 0.005]); m.add(lathe([[0, 0], [0.085, 0, 0.002], [0.08, 0.006, 0.002], [0, 0.0045]], { seg: 14, steps: 1 }), cloth(), { in: m.root.getObjectByName('shelf1'), p: [0.235, 0.2305, 0.005], tone: 0x35407f, ao: false }); /* the hole it ate */ }
    const g = m.done({ ao: 0.5 }); g.traverse((o) => { if (o.isMesh && o.parent !== g) o.receiveShadow = false; }); /* what stands on the shelves stays bright */ const w = g.getObjectByName('worm'); if (w) w.userData.y0 = w.position.y; pose(g, 1.2); return g;
  },
  animate: pose,
  variants: [{ label: 'Full', opts: { fill: 'full' } }, { label: 'Half full', opts: { fill: 'half' } }, { label: 'Empty', opts: { fill: 'empty' } }],
  hitbox: [
    { type: 'box', size: [1, 1.62, 0.42], pos: [0, 0, 0], note: 'case' },
    { type: 'box', size: [0.94, 0.09, 0.44], pos: [0, 1.62, 0], note: 'crown' },
    { type: 'box', size: [0.56, 0.05, 0.44], pos: [0, 1.71, 0], note: 'top of the arch' },
  ],
  notes: 'A round-topped bookcase in honey pine with a painted mint back, filled with fat toy books that lean and pile up, a globe and a potted sprout. A shy bookworm with blue glasses pops out of the hole it ate in the top book, looks both ways and ducks down again. The whole case is solid and you can stand on its gently arched top; the books of each shelf can be taken away on their own.',
};
