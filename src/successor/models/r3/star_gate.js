import { Model, M, V3, TAU, THREE, clamp, mix, sstep, extrude, circlePts } from '../worldkit.js';
import { crisp, hue, lay, blend } from './_gates_craft.js';
import { stack, turned, skin, groovedPost, keep, split, cutStar, sheet, plate, at, amber, CREST, JOINTS, PLATE } from './_gates_star_gate.js';
// Third round, second pass. Dressed stone posts and beam with a blue frieze; a stone ring on the keystone holds a cut gold star on an axle;
// seven cast gold spears, clamped to two rails that run in grooves in the posts, stand in a slot in a stone sill and sink through it.
const STONE = 0xf6e0b4, GOLD = 0xffc021, TRIM = 0x3f5fc4;
const PX = 2.37, TOP = 3.1, SY = 4.2, RING = 0.74, HOLE = 0.565, DROP = 2.86, SILL = 0.05, GROOVE = 0.085, FLOOR = 0.17; // groove: half width, and how far its floor is from the middle of the post
const BX = [-1.74, -1.16, -0.58, 0, 0.58, 1.16, 1.74], tipY = (x) => 2.8 - 0.28 * (x / 1.74) ** 2;
function build({ state = 'closed', stars = 3, stone = STONE, gold = GOLD, trim = TRIM } = {}) {
  const Y = amber(gold), m = new Model(), st = M(0xffffff, { tex: sheet(stone, trim, gold), glow: 0.27 }), au = M(0xffffff, { kind: 'metal', reflect: 0.12, emissive: blend(blend(gold, 0x2a2440, 0.45), blend(gold, 0xe83c00, 0.72), Y), glow: 0.42 });
  // cast gold is painted by which way a face looks: pale towards the sky and the left, orange below and to the right, brown near the ground slot
  const pick = (cool, hot) => blend(cool, hot, Y), pale = pick(blend(gold, 0xffffff, 0.6), blend(gold, 0xfff39a, 0.8)), warm = pick(blend(gold, 0x40386e, 0.28), blend(gold, 0xf58a08, 0.6)), deep = pick(blend(gold, 0x2c2450, 0.6), blend(gold, 0x9c4210, 0.72)); // a yellow turns orange in shade, any other metal turns violet
  const ramp = (v) => (v > 0.5 ? blend(gold, pale, (v - 0.5) * 2.2) : v > 0 ? blend(warm, gold, v * 2) : blend(warm, deep, -v * 1.4));
  const cast = (g, y0 = -9, y1 = -8, lift = 0) => hue(g, (p, n) => blend(ramp(0.38 + lift + n.y * 0.6 - n.x * 0.62 + (Math.abs(n.z) - 0.7) * 0.25), deep, 0.6 * sstep(y1, y0, p.y)));
  // every stone face that looks up is pale and every one that looks down is mauve, so the chamfers draw the joints
  const cut = (k) => (q, f) => (f.y > 0.5 ? at('top', 0.5, 0.5) : f.y < -0.5 ? at('under', 0.5, 0.5) : k(q, f));
  // posts: footing and three stones in one piece with a groove for the rails, then the cap
  for (const s of [-1, 1]) {
    const o = { p: [s * PX, 0, 0] }, B = 0.47, C = 2.7, H = C - B, w = (y) => mix(0.31, 0.28, (y - B) / H), d = (y) => mix(0.38, 0.34, (y - B) / H), R = [[0, 0.37, 0.48, 0.05], [0.41, 0.37, 0.48, 0.05], [B, w(B), d(B), 0.06]];
    const ring = (y, k = 0, open = 1) => R.push([y, w(y) - k, d(y) - k, 0.06, open]);
    for (const j of JOINTS) { const y = B + j * H; ring(y - 0.028); ring(y, 0.026); ring(y + 0.028); } ring(2.2); ring(2.2, 0, 0); ring(C, 0, 0);
    const inSlot = (q) => Math.abs(q.z) < GROOVE + 1e-3 && -q.x * s < 0.4, u = (q, f, W, D) => (Math.abs(f.x) > Math.abs(f.z) ? 0.5 + q.z * Math.sign(-f.x) / D : 0.5 + q.x * Math.sign(f.z) / W);
    m.add(lay(groovedPost(R, s, { half: GROOVE, floor: FLOOR }), (q, f) => {
      if (inSlot(q) && (Math.abs(f.z) > 0.9 || f.y < -0.9 || (Math.abs(q.x) < FLOOR + 1e-3 && Math.abs(f.x) > 0.99))) return at('slot', 0.5, q.y / 2.2);
      return cut((q, f) => (q.y < B + 1e-4 && Math.abs(f.y) < 1e-3 ? at('foot', u(q, f, 0.74, 0.96), q.y / 0.41) : at(Math.abs(f.x) > Math.abs(f.z) ? 'side' : 'front', u(q, f, 0.62, 0.76), (q.y - B) / H)))(q, f);
    }), st, o);
    m.add(lay(stack([[C - 0.02, 0.305, 0.365, 0.05], [C + 0.08, 0.305, 0.365, 0.05], [C + 0.22, 0.37, 0.45, 0.05], [TOP, 0.37, 0.45, 0.05]]), cut((q, f) => at('cap', u(q, f, 0.74, 0.9), (q.y - C + 0.02) / 0.42))), st, o);
  }
  // beam: architrave, blue frieze set back, cornice
  const beam = [[0, 2.72, 0.42], [0.115, 2.72, 0.42], [0.115, 2.66, 0.36], [0.336, 2.66, 0.36], [0.37, 2.8, 0.49], [0.45, 2.8, 0.49], [0.48, 2.77, 0.46]].map(([y, ...r]) => [TOP + y, ...r]);
  m.add(lay(split(stack(beam)), cut((q, f) => at('beam', Math.abs(f.x) > 0.7 ? 0.87 + q.z * 0.25 : Math.abs(q.x) / 2.8, (q.y - TOP) / 0.48))), st);
  // keystone with the number
  const K0 = 2.98, K1 = 3.63, K2 = 3.665, kz = (y) => mix(0.47, 0.525, (y - K0) / (K1 - K0));
  m.add(lay(stack([[K0, 0.6, kz(K0), 0.03], [K1, 0.7, kz(K1), 0.03], [K2, 0.67, 0.49, 0.03]]), cut((q, f) => at('key', 0.5 + (Math.abs(f.x) > 0.7 ? q.z : q.x * Math.sign(f.z)) / 1.4, (q.y - K0) / (K2 - K0)))), st);
  { const h = 0.27, y = (K0 + K1) / 2, lean = Math.atan2(kz(K1) - kz(K0), K1 - K0), r = (a, z) => { const hw = (v) => PLATE * h * mix(0.93, 1, (v + h) / (2 * h)) + a, t = h + a; return [[-hw(-t), z, t], [hw(-t), z, t], [hw(t), z, -t], [-hw(t), z, -t]]; };
    const frame = crisp(skin([r(0.05, -0.02), r(0.05, 0.03), r(0.035, 0.045), r(0.006, 0.045), r(0, 0.012)], { capA: false, capB: false }), 0.6).rotateX(Math.PI / 2), face = skin([r(0, 0.012), r(0, 0.012)], { capA: false }).rotateX(Math.PI / 2); lay(face, (q) => [0.5 + q.x / (2 * h * PLATE), 0.5 + q.y / (2 * h)]);
    const P = M(0xffffff, { tex: plate(clamp(Math.round(stars) || 1, 1, 999), trim), glow: 0.75 });
    for (const s of [1, -1]) { const pl = { p: [0, y, s * kz(y)], r: s > 0 ? [lean, 0, 0] : [lean, Math.PI, 0], ao: false }; m.add(cast(frame.clone()), au, pl); m.add(face, P, pl); } }
  // crest: the ring of stones runs into its shoulders in one curve (a hollow arc that touches both the ring and the foot line)
  { const foot = -0.5, q = 0.75, cy = foot + q, cx = Math.sqrt((RING + q) ** 2 - cy * cy), a0 = Math.atan2(cy, cx), half = [];
    for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 - (Math.PI / 2 - a0) * i / 7; half.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q, 0]); }
    const arc = Array.from({ length: 19 }, (_, i) => { const a = a0 + i / 18 * (Math.PI - 2 * a0); return [Math.cos(a) * RING, Math.sin(a) * RING, 0]; }), side = [[1.56, CREST.y0, 0], [1.56, foot, 0], ...half];
    const g = keep(extrude([...side, ...arc, ...side.map(([x, y]) => [-x, y, 0]).reverse()], 0.46, { bevel: 0.035, round: 0, bseg: 1, holes: [circlePts(HOLE, 32).reverse()] }), (c, n) => (Math.abs(n.z) > 0.9 || Math.hypot(c.x, c.y) > HOLE + 0.06) && n.y > -0.9 && c.y > -0.6);
    m.add(lay(split(crisp(g)), (p, f) => (Math.abs(f.z) > 0.9 ? at('crest', Math.abs(p.x) / CREST.w, (p.y - CREST.y0) / CREST.h) : at('top', 0.5, 0.5))), st, { p: [0, SY, 0] }); }
  const band = (P) => turned(P, 32, { turn: Math.PI / 32 }).rotateX(Math.PI / 2), lip = [[0.63, 0.225], [0.605, 0.265], [0.53, 0.265]];
  for (const P of [lip, lip.map(([q, y]) => [q, -y]).reverse()]) m.add(cast(band(P)), au, { p: [0, SY, 0], ao: false });
  m.add(lay(band([[0.53, 0.265], [0.53, -0.265]]), (q) => at('blue', 0.5, 0.5 + q.z * 1.6)), st, { p: [0, SY, 0] });
  // sill
  m.add(lay(split(stack([[0, 2.19, 0.4, 0.01], [SILL - 0.015, 2.19, 0.4, 0.01], [SILL, 2.19, 0.37, 0.01]], { capA: false })), (q, f) => (f.y > 0.9 ? at('sill', Math.abs(q.x) / 2.19, 0.5 + q.z / 0.76) : at('top', 0.5, 0.5))), st);
  // bars
  const bars = m.node('bars'), leaf = m.node('leaf', [0, 0, 0], bars), b = { in: leaf };
  for (const x of BX) {
    const T = tipY(x), n = T - 0.44;
    m.add(cast(turned([[0.066, 0.005], [0.066, n - 0.02], [0.11, n + 0.025], [0.05, n + 0.09]], 6), 0, 1.2), au, { ...b, ao: false, p: [x, 0, 0] });
    m.add(cast(turned([[0.045, n + 0.07], [0.15, n + 0.2], [0.001, T]], 4, { cos: 0.95, flat: 0.62 }), -9, -8, 0.22), au, { ...b, ao: false, p: [x, 0, 0] });
  }
  for (const y of [0.6, 1.95]) {
    m.add(cast(stack([[-0.08, 2.16, 0.045, 0.01], [-0.06, 2.16, 0.065, 0.01], [0.06, 2.16, 0.065, 0.01], [0.08, 2.16, 0.045, 0.01]], { capA: false, capB: false })), au, { ...b, ao: false, p: [0, y, 0] });
    for (const x of BX) m.add(cast(turned([[0.118, -0.112], [0.165, 0], [0.118, 0.112]], 4, { cos: 0.95, turn: Math.PI / 4, capA: true, capB: true }).rotateX(Math.PI / 2)), au, { ...b, ao: false, p: [x, y, 0] });
  }
  // star on its axle
  const star = m.node('star', [0, SY, 0]), P = V3();
  let S = cutStar(0.47, 0.24, { peak: 0.19 }); { const p = S.attributes.position, c = []; for (let i = 0; i < p.count; i += 3) { P.set(0, 0, 0); for (let j = 0; j < 3; j++) P.add(V3(p.getX(i + j), p.getY(i + j), 0)); const face = Math.max(...[0, 1, 2].map((j) => Math.abs(p.getZ(i + j)))) > 0.15, a = (Math.atan2(P.y, P.x) - Math.PI / 2 + TAU * 2) / TAU * 10, lit = Math.floor(a) % 2 === 0; const h = new THREE.Color(face ? (lit ? pale : warm) : blend(gold, pale, 0.35)); for (let j = 0; j < 3; j++) c.push(h.r, h.g, h.b); } S.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
  m.add(S, au, { in: star, ao: false });
  m.add(turned([[0.035, -0.6], [0.035, -0.12]], 6), au, { in: star, ao: false, tone: warm });
  const g = m.done({ ao: 0.34 }); pose(g, state === 'open' ? 1 : 0); return g;
}
// k: 0 shut .. 1 open. The star gathers and spins on its axle; the spears strain upwards, then drop faster and faster. The tips vanish at LAND, and in the same
// moment the star stops and rebounds: that is the landing. The feet never leave the slot: the jump is a short lift inside the sill plus a stretch from the feet up.
export const LAND = 0.8;
export function pose(g, k, turn = 0) {
  const bars = g.getObjectByName('bars'), star = g.getObjectByName('star'), leaf = g.getObjectByName('leaf'); if (!bars || !star || !leaf) return; k = clamp(k);
  const wind = Math.sin(clamp(k / 0.12) * Math.PI) * 0.35, spin = sstep(0.07, LAND, k) * TAU * 2, r = clamp((k - LAND) / (1 - LAND)), pop = Math.sin(r * TAU) * (1 - r) * 0.16;
  star.rotation.y = turn - wind + spin + Math.sin(r * TAU * 1.5) * (1 - r) * 0.45; star.scale.set(1 + pop * 0.7, 1 + pop, 1 + pop);
  const up = Math.sin(clamp((k - 0.28) / 0.16) * Math.PI), d = clamp((k - 0.38) / (LAND - 0.38)), gone = k >= LAND;
  bars.position.y = up * 0.035 - DROP * d * d; leaf.scale.y = 1 + up * 0.028; leaf.visible = !gone; // sunk bars are hidden, so none hang below a thin floor
}
export default {
  id: 'star_gate', label: 'Star Gate', family: 'Level flow', size: [5.6, 4.94, 1.15], build, pose,
  animate(g, t, { state } = {}) {
    if (state === 'moving') { const u = t % 7; pose(g, u < 0.8 ? 0 : u < 2.8 ? (u - 0.8) / 2 : u < 4.6 ? 1 : 1 - (u - 4.6) / 2); return; }
    pose(g, state === 'open' ? 1 : 0, Math.sin(t * 1.3) * (state === 'open' ? 0.6 : 0.3));
  },
  variants: [{ label: 'Shut, 3 stars', opts: {} }, { label: 'Open', opts: { state: 'open' } }, { label: 'Opening and closing', opts: { state: 'moving' } }, { label: 'Shut, 120 stars', opts: { stars: 120 } }],
  palette: [{ key: 'stone', label: 'Stone', design: '#f6e0b4', shades: [] }, { key: 'gold', label: 'Gold', design: '#ffc021', shades: [] }, { key: 'trim', label: 'Trim', design: '#3f5fc4', shades: [] }],
  hitbox: ({ state } = {}) => [
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.74, TOP, 0.94], pos: [s * PX, 0, 0], note: 'post' })),
    { type: 'box', size: [5.56, 0.48, 0.94], pos: [0, TOP, 0], note: 'beam' },
    { type: 'box', size: [1.5, 1.36, 0.46], pos: [0, TOP + 0.48, 0], note: 'star ring' },
    { type: 'box', size: [2.4, 0.2, 0.46], pos: [0, TOP + 0.48, 0], note: 'shoulders of the ring' },
    ...(state === 'open' ? [] : [{ type: 'box', size: [4, TOP, 0.3], pos: [0, 0, 0], note: 'bars, solid only while shut' }]),
  ],
  blurb: 'A stone gate with gold bars that opens when you have enough stars; the number is on the blue plate. It keeps the old seven gold bars, pale stone and wide opening, and adds a gold star that spins when the bars sink into the floor.',
  notes: 'Two dressed stone posts carry a heavy beam with a blue band. A stone ring on top holds a cut gold star, and the plate below it shows how many stars you need. With enough stars, the star spins on its axle, the seven gold spears drop through a slot in the stone sill, and the star gives a little bounce as they land.',
};
