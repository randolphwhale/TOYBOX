// Round 3: a scissor lift. Tread plate set in a yellow channel frame, hazard angle plates folded over the front and back edges,
// four corner castings with a lamp each, a turntable arrow in the deck, and a folding scissor on a geared shaft underneath.
import { Model, M, lathe, extrude, THREE, gearPts, arrowPts, smooth, spread, clamp, mix, sstep, TAU } from '../worldkit.js';
import { enamel, plate, dye, blend, plain, beam, sheetPlate, YEL, AMB, INK, STEEL, DARK } from './_platforms_elevator.js';
const TOP = 0.5, DECK = 0.465, PIN = 0.31, FOLD = 0.2; // walkable top, tread plate, height of the upper scissor pins, pin to pin when folded
const dims = (o = {}) => { const s = o.size || [3, 0.5, 3]; return [Math.max(1.2, s[0]), Math.max(1.2, s[2])]; };
function plan(opts) {
  const [w, d] = dims(opts), k = clamp(Math.min(w, d) / 2.4, 0.6, 1), cs = 0.54 * k, n = Math.max(1, Math.round(w / 3.4)), units = spread(w, w / n).map((q) => q.x);
  const A = Math.min(0.94, n > 1 ? 0.94 : w / 2 - cs - 0.02), q = A / 0.94, zs = Math.max(0.16, d / 2 - 0.3 - 0.28 * q); // A: half the reach of a scissor, zs: its two planes
  return { w, d, k, cs, units, A, q, zs, open: 0.92 * q };
}
// The one way to drive it. open 0 folded .. 1 fully out; aim 0 arrow up .. 1 arrow down; lit: corner lamps on; roll: gear angle in radians.
// The gears ride on the middle shaft; folded, they hang a little lower so they clear the deck.
export function pose(g, { open = 0, aim = 0, lit = false, roll = 0 } = {}) {
  const { full, gears } = g.userData.lift, s = mix(FOLD / full, 1, open), at = (n) => g.getObjectByName(n);
  at('scissor').scale.y = s; at('mark').rotation.y = -Math.PI * aim; at('lamps_on').visible = lit;
  for (const n of gears) { const o = at(n); o.position.y = Math.min(0.37 - g.userData.lift.R, PIN - full * s / 2); o.rotation.z = -roll; }
}
const lying = (o, h, y, r = {}) => { const g = extrude(o, h, { bevel: 0.02, bseg: 1, steps: 1, round: 0, ...r }); g.rotateX(-Math.PI / 2); g.translate(0, y + h / 2, 0); return plain(smooth(g, 0.8)); };
const slab = (w, h, d) => lying([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], h, 0);
const bar = (l, h, t) => plain(smooth(extrude([[-l / 2 + h * 0.3, -h / 2], [l / 2 - h * 0.3, -h / 2], [l / 2, -h * 0.2], [l / 2, h * 0.2], [l / 2 - h * 0.3, h / 2], [-l / 2 + h * 0.3, h / 2], [-l / 2, h * 0.2], [-l / 2, -h * 0.2]], t, { bevel: 0.016, bseg: 1, round: 0 }), 0.8)); // scissor arm, clipped ends
const rib1 = () => new THREE.BoxGeometry(0.07, 0.2, 0.08).translate(0, 0.1, 0);
const gold = (x, y, z, nx, ny) => (ny > 0.9 ? YEL : ny > 0.3 ? '#fff09a' : ny < -0.5 ? '#e07f10' : blend(AMB, YEL, y / 0.2)); // enamel: pale on the bevel, amber towards the foot
const iron = (x, y, z, nx, ny) => (ny > 0.3 ? '#6f7a9e' : ny < -0.5 ? '#454a6e' : DARK);
function build(opts = {}) {
  const { w, d, k, cs, units, A, q, zs, open } = plan(opts), m = new Model(), E = enamel(), hw = w / 2, hd = d / 2;
  // --- frame: a channel (flange, recessed web, flange) on all four sides
  const chan = (t) => [[-0.25, t], [-0.075, t], [-0.05, t - 0.025], [-0.05, 0.36], [-0.12, 0.32], [-0.12, 0.17], [-0.06, 0.145], [-0.06, 0.075], [-0.08, 0.055], [-0.25, 0.055], [-0.25, 0.4]];
  const web = (x, y, z, nx, ny, nz) => (z < -0.1 && z > -0.2 && Math.abs(ny) < 0.6 ? '#ffa21a' : ny < -0.4 ? '#e07f10' : ny > 0.4 && ny < 0.9 ? '#fff09a' : y < 0.2 ? '#ffb814' : YEL);
  const hz = [[-0.36, DECK - 0.01], [-0.36, 0.488], [-0.345, TOP], [-0.055, TOP], [-0.02, 0.465], [-0.02, 0.215], [-0.05, 0.2], [-0.12, 0.2]], arc = 0.75, Lx = w - 2 * cs + 0.06, Lz = d - 2 * cs + 0.06, turns = Math.max(2, Math.round(Lx * arc / 0.5));
  for (const s of [1, -1]) {
    const o = { p: [0, 0, s * hd], r: [0, s > 0 ? 0 : Math.PI, 0] };
    m.add(dye(beam(Lx, chan(0.48)), web), E, o);
    m.add(dye(beam(Lx, hz, { u: turns * 0.5 / Lx, v: (t) => clamp(0.49 - (t - 0.02) * arc * 0.96, 0.01, 0.49) }), (x, y, z, nx, ny) => (ny > 0.3 && ny < 0.95 ? '#fff6e0' : y < 0.3 ? '#e3b9c4' : '#ffffff')), E, o);
    m.add(dye(beam(Lz, chan(TOP)), web), E, { p: [s * hw, 0, 0], r: [0, s * Math.PI / 2, 0] });
  }
  const rib = (len) => spread(len, 0.75, 2).slice(1).map((r) => r.x - r.p / 2); // stiffeners stand in the open channel of the two plain sides
  for (const s of [1, -1]) for (const z of rib(Lz)) m.add(dye(plain(rib1()), gold), E, { p: [s * (hw - 0.09), 0.15, z], ao: false });
  // --- corner castings: cut outer corner, dark foot, lamp in a collar
  const c = cs / 2, cut = 0.17 * k, out = (r) => [[-r, -r], [r - cut, -r], [r, -r + cut], [r, r], [-r, r]], lit = m.node('lamps_on');
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const at = [sx * (hw - c), 0, sz * (hd - c)], r = [0, sx > 0 ? (sz > 0 ? 0 : Math.PI / 2) : sz > 0 ? -Math.PI / 2 : Math.PI, 0];
    m.add(dye(lying(out(c), 0.445, 0.055, { bevel: 0.028 }), gold), E, { p: at, r }); m.add(dye(lying(out(c - 0.06), 0.07, 0), iron), E, { p: at, r });
    m.add(dye(plain(lathe([[0.19 * k, 0], [0.17 * k, 0.035], [0.12 * k, 0.035]], { seg: 10, fillet: 0, cos: 0.8 })), iron), E, { p: [at[0], TOP - 0.002, at[2]], ao: false });
    const dome = (R, h) => lathe([[R, 0], [R * 0.97, h * 0.4], [R * 0.68, h * 0.83], [0, h]], { seg: 10, fillet: 0, cos: -1 });
    m.add(dye(plain(dome(0.13 * k, 0.15 * k)), (x, y, z, nx, ny) => blend('#ff4d06', '#ffa024', y / (0.14 * k)), 1.35), E, { p: [at[0], TOP + 0.02, at[2]], ao: false });
    m.add(dome(0.14 * k, 0.165 * k), M(0xffe56b, { kind: 'glow' }), { p: [at[0], TOP + 0.02, at[2]], in: lit, ao: false, shadow: false, shade: (x, y) => 0.82 + 0.4 * clamp(y / (0.12 * k)) });
  }
  // --- deck: tread plate above, a dark ribbed belly below
  const iw = w - 0.4, id = d - 0.6; m.add(dye(sheetPlate(iw, id, DECK, 2 / 3), (x, y, z) => { const e = Math.min(iw / 2 - Math.abs(x), id / 2 - Math.abs(z)); return e < 0.05 ? '#a9aed0' : Math.sin((x + z) * 1.5 + 0.6) > 0.3 ? '#ffffff' : '#dfe3ee'; }), plate(), { ao: false });
  m.add(plain(sheetPlate(w - 0.44, d - 0.44, 0.4, 9, false)), E, { tone: '#6a6f9c', ao: false });
  // a wide deck is laid in panels, always an odd number so that the mark has a panel of its own; flat battens cover the joints
  const panels = (len) => 1 + 2 * Math.max(0, Math.round((len / 2.6 - 1) / 2)), nx = panels(iw), nz = panels(id);
  const batten = (len) => { const g = new THREE.BoxGeometry(len, 0.03, 0.1); return dye(plain(g), (x, y, z, a, ny) => (ny > 0.5 ? '#c3cbdd' : '#4e5680')); };
  for (let i = 1; i < nx; i++) m.add(batten(id), E, { p: [iw * (i / nx - 0.5), DECK, 0], r: [0, Math.PI / 2, 0], ao: false });
  for (let i = 1; i < nz; i++) m.add(batten(iw), E, { p: [0, DECK + 0.006, id * (i / nz - 0.5)], ao: false });
  // --- turntable mark
  const R = clamp(Math.min(iw / nx, id / nz, 2.3) * (nx * nz > 1 ? 0.38 : 0.34), 0.28, 0.76), f = R / 0.76;
  m.add(dye(plain(lathe([[R + 0.09, DECK - 0.01], [R + 0.075, DECK + 0.02], [R + 0.015, DECK + 0.02], [R, DECK + 0.005], [0, DECK + 0.005]], { seg: 24, fillet: 0, cos: 0.85 })), (x, y, z) => (Math.hypot(x, z) < R + 0.005 ? INK : '#e6eaf4')), E, { ao: false });
  m.add(dye(lying(arrowPts(1.02 * f, 1.1 * f, 0.42), 0.05, 0, { bevel: 0.016 }), (x, y, z, nx, ny) => (ny > 0.9 ? YEL : '#ffe88f')), E, { in: m.node('mark', [0, DECK - 0.018, 0]), ao: false, shadow: false });
  // --- scissor: built fully open, folded by squashing it. Two planes of crossed arms, shafts across, two skids to stand on
  const S = m.node('scissor', [0, PIN, 0]), tilt = Math.atan2(open / 2, A), L = Math.hypot(open, 2 * A), th = Math.max(0.065, 0.09 * q), pin = Math.max(0.035, 0.055 * q), gears = [];
  units.forEach((x, i) => {
    for (const s of [1, -1]) {
      for (const e of [1, -1]) m.add(dye(bar(L + 0.16 * q, 0.18 * q, th), (a, b, z, nx, ny) => (ny > 0.3 ? '#fff09a' : ny < -0.3 ? '#e07f10' : e * s > 0 ? YEL : AMB)), E, { in: S, p: [x, -open / 2, s * zs + e * th * 0.58], r: [0, 0, e * tilt], ao: false });
      m.add(dye(slab(2 * A + 0.3 * q, 0.1 * q, 0.26 * q), iron), E, { in: S, p: [x, -open - 0.12 * q, s * zs], ao: false });
      m.add(dye(slab(0.18 * q, 0.07 * q, 2 * zs), iron), E, { in: S, p: [x + s * A * 0.8, -open - 0.1 * q, 0], ao: false });
      for (const y of [0, -open]) m.add(dye(plain(new THREE.CylinderGeometry(pin, pin, 2 * zs + 0.26 * q, 7).rotateX(Math.PI / 2)), () => '#8d97b8'), E, { in: S, p: [x + s * A, y, 0], ao: false });
    }
    const name = i ? 'gears' + (i + 1) : 'gears', G = m.node(name, [x, 0, 0]), steel = M(0x98a5c8, { kind: 'metal', tex: 'metal', reflect: 0.35 }); gears.push(name);
    for (const s of [1, -1]) m.add(extrude(gearPts(0.34 * q, 8, 0.085 * q), 0.13 * q, { bevel: 0.016, bseg: 1, steps: 1, round: 0 }), steel, { in: G, p: [0, 0, s * (zs + 0.18 * q)], ao: false });
    m.add(new THREE.CylinderGeometry(0.08 * q, 0.08 * q, 2 * zs + 0.56 * q, 8).rotateX(Math.PI / 2), steel, { in: G, ao: false, tone: '#ffdc8c', shade: 1.7 });
  });
  const g = m.done({ ground: false, ao: 0.3 }); g.userData.lift = { full: open, gears, R: 0.34 * q }; pose(g); return g;
}
export default {
  id: 'elevator', label: 'Elevator', family: 'Contraptions', size: [3, 0.5, 3], build, pose,
  // 7 s: wait, lamps warn, rise, wait at the top while the arrow turns, sink, settle
  animate(g, t) {
    const u = ((t % 7) + 7) % 7, up = sstep(0.9, 2.9, u), dn = sstep(4.4, 6.2, u), move = up - dn, going = (u > 0.5 && u < 2.9) || (u > 4 && u < 6.2);
    pose(g, { open: move, roll: move * TAU * 0.75, aim: sstep(3.1, 3.6, u) - sstep(6.4, 6.9, u), lit: going && (u * 3.2) % 1 < 0.6 });
  },
  variants: [{ label: 'Standard 3 x 3 m', opts: {} }, { label: 'Small 1.5 x 1.5 m', opts: { size: [1.5, 0.5, 1.5] } }, { label: 'Long 7 x 2 m', opts: { size: [7, 0.5, 2] } }, { label: 'Big 6 x 6 m', opts: { size: [6, 0.5, 6] } }],
  hitbox: (opts = {}) => { const [w, d] = dims(opts); return [{ type: 'box', size: [w, 0.5, d], note: 'solid, stand on it' }]; },
  // what a maker may recolour; `shades` follow their main colour. The hazard band is painted with body + stripe.
  palette: [
    { key: 'body', label: 'Frame', design: YEL, shades: [AMB, '#fff09a', '#ffb814', '#ffa21a', '#e07f10', '#ffe88f'] },
    { key: 'stripe', label: 'Stripes and disc', design: INK, shades: [] },
    { key: 'deck', label: 'Steel', design: STEEL, shades: ['#98a5c8', '#8d97b8', '#c3cbdd', '#e6eaf4'] },
    { key: 'iron', label: 'Feet and skids', design: DARK, shades: ['#6f7a9e', '#454a6e', '#6a6f9c', '#4e5680'] },
  ],
  paletteKeeps: ['#ff4d06', '#ffa024', '#ffe56b'], // corner lamps
  notes: 'A scissor lift: steel tread plate in a yellow frame, black and yellow hazard plates folded over the front and back edges, a big arrow, and an orange lamp on each corner. When it rises, crossed arms with two gears unfold underneath, and they fold away when it comes home. The arrow turns round to show the way it will go next, and the lamps blink while it moves. Everything Build 42 had is still there, and long or wide lifts get more panels and more scissors instead of stretching.',
};
