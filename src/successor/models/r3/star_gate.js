import { Model, M, V3, TAU, THREE, clamp, mix, sstep, extrude, circlePts } from '../worldkit.js';
import { crisp, hue, lay, blend } from './_gates_craft.js';
import { stack, turned, cutStar, sheet, plate, at } from './_gates_star_gate.js';
// Third round. Dressed stone posts and beam with a blue frieze; a stone ring on the keystone holds a cut gold star on an axle;
// seven cast gold spears, clamped to two rails, stand in slots in a stone sill and sink through it.
const STONE = 0xf6e0b4, GOLD = 0xffc021, TRIM = 0x3f5fc4;
const PX = 2.37, SY = 4.44, HOLE = 0.63, DROP = 3.02, SILL = 0.05;
const BX = [-1.74, -1.16, -0.58, 0, 0.58, 1.16, 1.74], tipY = (x) => 2.96 - 0.3 * (x / 1.74) ** 2;
function build({ state = 'closed', stars = 3, stone = STONE, gold = GOLD, trim = TRIM } = {}) {
  const m = new Model(), st = M(0xffffff, { tex: sheet(stone, trim, gold), glow: 0.2 }), au = M(0xffffff, { kind: 'metal', reflect: 0.22, emissive: gold, glow: 0.3 });
  // cast gold is painted by which way a face looks: pale towards the sky and the left, orange below and to the right, brown near the ground slot
  const pale = blend(gold, 0xfff39a, 0.8), warm = blend(gold, 0xf58a08, 0.6), deep = blend(gold, 0x9c4210, 0.72);
  const ramp = (v) => (v > 0.5 ? blend(gold, pale, (v - 0.5) * 2.2) : v > 0 ? blend(warm, gold, v * 2) : blend(warm, deep, -v * 1.4));
  const cast = (g, y0 = -9, y1 = -8, lift = 0) => hue(g, (p, n) => blend(ramp(0.38 + lift + n.y * 0.6 - n.x * 0.62 + (Math.abs(n.z) - 0.7) * 0.25), deep, 0.6 * sstep(y1, y0, p.y)));
  // posts: footing, tapered shaft of three stones, cap
  for (const s of [-1, 1]) {
    const o = { p: [s * PX, 0, 0] }, face = (k) => (q, f) => (Math.abs(f.y) > 0.6 ? at('plain', 0.5 + q.x, 0.5 + q.z) : k(q, f)), side = (q, f) => (Math.abs(f.x) > Math.abs(f.z) ? 0.5 + q.z * Math.sign(-f.x) / 0.96 : 0.5 + q.x * Math.sign(f.z) / 0.74);
    m.add(lay(stack([[0, 0.37, 0.48, 0.05], [0.42, 0.37, 0.48, 0.05], [0.47, 0.32, 0.43, 0.05]], { capA: false }), face((q, f) => at('block', side(q, f), q.y / 0.47))), st, o);
    m.add(lay(stack([[0.47, 0.31, 0.38, 0.07], [2.8, 0.275, 0.335, 0.07]], { capA: false, capB: false }), face((q, f) => (f.x * -s > 0.9 ? at('slot', 0.5 + q.z / 0.64, 0.5) : at('shaft', side(q, f) * 1.1 - 0.05, (q.y - 0.47) / 2.33)))), st, o);
    m.add(lay(stack([[2.78, 0.3, 0.36, 0.05], [2.88, 0.3, 0.36, 0.05], [3.02, 0.37, 0.45, 0.05], [3.2, 0.37, 0.45, 0.05]]), face((q, f) => at('block', side(q, f), (q.y - 2.78) / 0.42))), st, o);
  }
  // beam: architrave, blue frieze set back, cornice
  const by = (y) => (y - 3.2) / 0.54, beam = [[3.2, 2.7, 0.4], [3.22, 2.72, 0.42], [3.33, 2.72, 0.42], [3.33, 2.66, 0.36], [3.57, 2.66, 0.36], [3.62, 2.8, 0.49], [3.7, 2.8, 0.49], [3.74, 2.76, 0.45]];
  m.add(lay(stack(beam), (q, f) => (Math.abs(f.y) > 0.8 ? at('plain', 0.5 + q.z, 0.5) : at('beam', Math.abs(f.x) > 0.7 ? 0.55 + q.z * 0.3 : Math.abs(q.x) / 2.8, by(q.y)))), st);
  // keystone with the number, and the ring of stones that holds the star
  m.add(lay(stack([[3.2, 0.5, 0.47, 0.03], [3.79, 0.64, 0.53, 0.03], [3.84, 0.61, 0.49, 0.03]]), (q, f) => (Math.abs(f.y) > 0.8 ? at('plain', 0.5 + q.x, 0.5) : at('block', 0.5 + (Math.abs(f.x) > 0.7 ? q.z : q.x) / 1.28, (q.y - 3.2) / 0.67))), st);
  const arc = Array.from({ length: 17 }, (_, i) => { const a = 0.1 + i / 16 * (Math.PI - 0.2); return [Math.cos(a) * 0.84, Math.sin(a) * 0.84, 0]; }), sweep = [[1.62, -0.72, 0], [1.62, -0.6, 0], [1.3, -0.54, 0], [1.08, -0.4, 0], [0.93, -0.18, 0]];
  const ringG = crisp(extrude([...sweep, ...arc, ...sweep.map(([x, y]) => [-x, y, 0]).reverse()], 0.46, { bevel: 0.035, round: 0, bseg: 1, holes: [circlePts(HOLE, 20).reverse()] }));
  m.add(lay(ringG, (q, f) => (Math.abs(f.z) > 0.6 ? at('crest', 0.5 + q.x / 3.3, 0.5 + q.y / 1.72) : at('plain', 0.5 + q.x * 0.25, 0.5 + q.z))), st, { p: [0, SY, 0] });
  const band = (P) => turned(P, 20, { turn: Math.PI / 20 }).rotateX(Math.PI / 2);
  const lip = [[0.7, 0.225], [0.67, 0.27], [0.58, 0.27], [0.565, 0.2]];
  for (const P of [lip, lip.map(([q, y]) => [q, -y]).reverse()]) m.add(cast(band(P)), au, { p: [0, SY, 0] });
  m.add(lay(band([[0.585, 0.22], [0.585, -0.22]]), (q) => at('blue', 0.5, 0.5 + q.z * 1.6)), st, { p: [0, SY, 0] });
  for (const s of [1, -1]) {
    const slope = Math.atan2(0.06, 0.62), pl = { p: [0, 3.51, s * 0.505], r: [slope * s * 1, 0, 0] };
    const frame = crisp(extrude([[-0.435, -0.25, 0], [0.435, -0.25, 0], [0.5, 0.25, 0], [-0.5, 0.25, 0]], 0.07, { bevel: 0.02, round: 0, bseg: 1 }));
    m.add(cast(frame), au, pl);
    const q = new THREE.PlaneGeometry(0.82, 0.41); if (s < 0) q.rotateY(Math.PI); q.translate(0, 0, s * 0.037); m.add(q, M(0xffffff, { tex: plate(clamp(Math.round(stars) || 1, 1, 999), trim, gold), glow: 0.25 }), { ...pl, ao: false });
  }
  // sill
  m.add(lay(stack([[0, 2.02, 0.4, 0.01], [SILL - 0.015, 2.02, 0.4, 0.01], [SILL, 2.02, 0.37, 0.01]], { capA: false }), (q, f) => (f.y > 0.9 ? at('sill', Math.abs(q.x) / 2.02, 0.5 + q.z / 0.76) : at('plain', 0.5, 0.3))), st);
  // bars
  const bars = m.node('bars'), leaf = m.node('leaf', [0, 0, 0], bars), b = { in: leaf };
  for (const x of BX) {
    const T = tipY(x), n = T - 0.44;
    m.add(cast(turned([[0.066, 0.02], [0.066, n - 0.03], [0.105, n], [0.105, n + 0.06], [0.05, n + 0.09]], 6), 0, 1.2), au, { ...b, p: [x, 0, 0] });
    m.add(cast(turned([[0.045, n + 0.07], [0.15, n + 0.2], [0.001, T]], 4, { cos: 0.95, flat: 0.62 }), -9, -8, 0.22), au, { ...b, p: [x, 0, 0] });
  }
  for (const y of [0.6, 2.05]) {
    m.add(cast(stack([[-0.08, 2.07, 0.045, 0.01], [-0.06, 2.07, 0.065, 0.01], [0.06, 2.07, 0.065, 0.01], [0.08, 2.07, 0.045, 0.01]])), au, { ...b, p: [0, y, 0] });
    for (const x of BX) m.add(cast(turned([[0.13, -0.135], [0.18, -0.095], [0.18, 0.095], [0.13, 0.135]], 4, { cos: 0.95, turn: Math.PI / 4, capA: true, capB: true }).rotateX(Math.PI / 2)), au, { ...b, p: [x, y, 0] });
  }
  // star on its axle
  const star = m.node('star', [0, SY, 0]), P = V3();
  let S = cutStar(0.53, 0.27, { peak: 0.21 }); { const p = S.attributes.position, c = []; for (let i = 0; i < p.count; i += 3) { P.set(0, 0, 0); for (let j = 0; j < 3; j++) P.add(V3(p.getX(i + j), p.getY(i + j), 0)); const face = Math.max(...[0, 1, 2].map((j) => Math.abs(p.getZ(i + j)))) > 0.15, a = (Math.atan2(P.y, P.x) - Math.PI / 2 + TAU * 2) / TAU * 10, lit = Math.floor(a) % 2 === 0; const h = new THREE.Color(face ? (lit ? pale : warm) : blend(gold, pale, 0.35)); for (let j = 0; j < 3; j++) c.push(h.r, h.g, h.b); } S.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
  m.add(S, au, { in: star, ao: false });
  m.add(turned([[0.035, -0.6], [0.035, -0.12]], 6), au, { in: star, ao: false, tone: warm });
  const g = m.done({ ao: 0.4 }); pose(g, state === 'open' ? 1 : 0); return g;
}
// k: 0 shut .. 1 open. The star gathers, spins on its axle and stops; the bars jump free of their seats, then drop faster and faster.
export function pose(g, k, turn = 0) {
  const bars = g.getObjectByName('bars'), star = g.getObjectByName('star'), leaf = g.getObjectByName('leaf'); if (!bars || !star) return; k = clamp(k);
  const wind = Math.sin(clamp(k / 0.12) * Math.PI) * 0.35, spin = sstep(0.08, 0.62, k) * TAU * 2;
  star.rotation.y = turn - wind + spin; star.scale.setScalar(1);
  const hop = Math.sin(clamp((k - 0.34) / 0.14) * Math.PI) * 0.09, d = clamp((k - 0.46) / 0.54), gone = k >= 1;
  bars.position.y = gone ? -DROP : hop - DROP * d * d; leaf.visible = !gone; // fully sunk bars are hidden, so none hang below a thin floor
}
export default {
  id: 'star_gate', label: 'Star Gate', family: 'Level flow', size: [5.6, 5.28, 1.13], build, pose,
  animate(g, t, { state } = {}) {
    if (state === 'moving') { const u = t % 6.4; pose(g, u < 0.8 ? 0 : u < 2.8 ? (u - 0.8) / 2 : u < 4.6 ? 1 : 1 - (u - 4.6) / 1.8); return; }
    pose(g, state === 'open' ? 1 : 0, Math.sin(t * 1.3) * (state === 'open' ? 0.6 : 0.3));
  },
  variants: [{ label: 'Closed', opts: {} }, { label: 'Open', opts: { state: 'open' } }, { label: 'Opening and closing', opts: { state: 'moving' } }, { label: '120 stars', opts: { stars: 120 } }],
  palette: [{ key: 'stone', label: 'Stone', design: '#f6e0b4', shades: [] }, { key: 'gold', label: 'Gold', design: '#ffc021', shades: [] }, { key: 'trim', label: 'Trim', design: '#3f5fc4', shades: [] }],
  hitbox: ({ state } = {}) => [
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.74, 3.2, 0.94], pos: [s * PX, 0, 0], note: 'post' })),
    { type: 'box', size: [5.56, 0.54, 0.94], pos: [0, 3.2, 0], note: 'beam' },
    { type: 'box', size: [1.7, 1.54, 0.46], pos: [0, 3.74, 0], note: 'star ring' },
    { type: 'box', size: [2.6, 0.18, 0.46], pos: [0, 3.74, 0], note: 'shoulders of the ring' },
    ...(state === 'open' ? [] : [{ type: 'box', size: [4, 3.2, 0.3], pos: [0, 0, 0], note: 'bars, solid only while shut' }]),
  ],
  notes: 'Two dressed stone posts carry a heavy beam with a blue band. A stone ring on top holds a cut gold star, and the plate below it shows how many stars you need. With enough stars, the star spins on its axle, then the seven gold spears jump loose and drop through slots in the stone sill.',
};
