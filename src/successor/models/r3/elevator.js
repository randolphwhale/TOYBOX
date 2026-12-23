// Round 3, calmed: a hoist deck. A plain steel deck in a one-piece yellow frame, broad hazard stripes on the front and back edges, a lamp on
// each corner, one triangle up and one down on the steel, and a chunky gear underneath.
import { Model, M, lathe, extrude, THREE, smooth, clamp, sstep } from '../worldkit.js';
import { enamel, steel, frame, PUSH, dye, plain, sheetPlate, tri, YEL, AMB, INK, STEEL, DARK } from './_platforms_elevator.js';
const TOP = 0.5, DECK = 0.46, BELLY = 0.25; // walkable top, steel deck, underside
const dims = (o = {}) => { const s = Array.isArray(o.size) ? o.size : [3, 0.5, 3]; return [Math.max(1.2, s[0]), Math.max(1.2, s[2])]; };
// The one way to drive it. dir: 1 up, -1 down (while it waits: the way it will go next), 0 both triangles dim. moving: the lamps flash.
// travel: metres climbed since the start (falls again on the way down), turns the gear without slip. time: seconds, for the flashing only.
export function pose(g, { dir = 1, moving = false, travel = 0, time = 0 } = {}) {
  const at = (n) => g.getObjectByName(n);
  at('up_on').visible = dir > 0; at('down_on').visible = dir < 0; at('lamps_on').visible = moving && (((time * 2.5) % 1) + 1) % 1 < 0.6; at('gear').rotation.z = -travel / g.userData.lift.gearRadius;
}
const lying = (o, h, y) => plain(extrude(o, h, { bevel: 0.01, bseg: 1, steps: 1, round: 0.04 }).rotateX(-Math.PI / 2).translate(0, y + h / 2, 0));
function build(opts = {}) {
  const [w, d] = dims(opts), k = clamp(Math.min(w, d) / 2.6, 0.62, 1), f = 0.32 * k, hw = w / 2, hd = d / 2, X = hw - f, Z = hd - f; // f: frame width, X and Z: half the open deck
  const m = new Model(), E = enamel(), glow = M(0xffffff, { kind: 'glow', offset: PUSH }), quiet = { ao: false, shadow: false };
  // --- frame, deck, underside
  const rim = frame(w, d, f, [[f, DECK - 0.02], [f, TOP - 0.015], [f - 0.015, TOP], [0.03, TOP], [0, TOP - 0.03], [0, 0.085], [0.03, 0.055], [f, 0.055], [f, BELLY]], Math.max(2, Math.round(2 * X / (0.6 + 0.16 * X))));
  let i = 0; m.add(dye(rim, (x, y, z, nx, ny) => (rim.userData.hazard(i++) ? '#ffffff' : ny < -0.5 ? AMB : YEL)), E, { ao: false });
  m.add(sheetPlate(2 * X, 2 * Z, DECK), steel(), { ao: false, shade: (x, y, z) => 1.06 - 0.1 * (z / Z + x / X) / 2 });
  m.add(dye(sheetPlate(2 * X, 2 * Z, BELLY, false), () => DARK), E, { ao: false, shade: 2.2 });
  // --- corner lamps, set straight on the frame
  const dome = (r, h) => lathe([[r, 0], [r * 0.94, h * 0.45], [r * 0.62, h * 0.85], [0, h]], { seg: 10, fillet: 0, cos: -1 }), lit = m.node('lamps_on'), r = 0.11 * k, q = f * 0.61; // the whole foot of a lamp stands on the frame
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const p = [sx * (hw - q), TOP - 0.01, sz * (hd - q)];
    m.add(dye(plain(dome(r, r * 1.15)), () => '#ee4a14'), E, { p, ao: false }); m.add(dye(dome(r * 1.07, r * 1.25), () => '#fff0b0', 1), glow, { p, in: lit, ...quiet });
  }
  // --- lift indicator: up and down one above the other, side by side on a long deck
  const wide = X / Z > 1.6, deep = Z / X > 1.6, R = Math.min(Math.min(X, Z) * 0.75, 0.35 + Math.min(X, Z) * 0.4), side = wide || deep, b = (side ? 0.86 : 0.78) * R, h = (side ? 1.05 : 0.8) * R, base = side ? -h / 2 : 0.09 * R;
  for (const s of [1, -1]) {
    const o = { p: [wide ? -s * 1.02 * R : 0, 0, deep ? -s * 0.62 * R : 0], r: [0, s > 0 ? 0 : Math.PI, 0] };
    m.add(dye(lying(tri(b, h, base), 0.03, DECK - 0.012), () => INK), E, { ...o, ao: false });
    m.add(dye(lying(tri(b, h, base, -0.012), 0.04, DECK - 0.01), () => '#ffd21f', 1), glow, { ...o, in: m.node(s > 0 ? 'up_on' : 'down_on'), ...quiet });
  }
  // --- drive: the same plain gear near the front and the back edge, as in Build 42, each on an axle in one dark hanger behind it
  const gr = clamp(0.24 + 0.075 * Math.min(w, d), 0.33, 0.55), cy = Math.min(-0.03, 0.42 - gr), gt = 0.45 * gr, z0 = Z - 0.04 - gt / 2, a = 0.3 * gr, S = steel(), G = m.node('gear', [0, cy, 0]);
  const arm = [[-a * 0.5, cy - a], [a * 0.5, cy - a], [a, cy - a * 0.5], [a * 1.4, BELLY + 0.02], [-a * 1.4, BELLY + 0.02], [-a, cy - a * 0.5]];
  for (const s of [1, -1]) {
    m.add(extrude(cog(gr), gt, { bevel: 0.025, bseg: 1, steps: 1, round: 0 }), S, { in: G, p: [0, 0, s * z0], ao: false });
    m.add(dye(plain(new THREE.CylinderGeometry(0.2 * gr, 0.2 * gr, gt + 0.12, 8).rotateX(Math.PI / 2)), () => DARK), E, { p: [0, cy, s * z0], ao: false });
    m.add(dye(plain(smooth(extrude(arm, 0.14, { bevel: 0.02, bseg: 1, round: 0 }), 0.9)), () => DARK), E, { p: [0, 0, s * (z0 - gt / 2 - 0.09)], ao: false, shade: 1.25 });
  }
  const g = m.done({ ground: false, ao: 0 }); g.userData.lift = { gearRadius: gr * 0.88 }; pose(g); return g;
}
// gear outline: eight broad, blunt teeth
const cog = (R, n = 8) => Array.from({ length: n * 4 }, (_, i) => { const a = (Math.floor(i / 4) + [0.02, 0.12, 0.44, 0.54][i % 4]) / n * Math.PI * 2, r = i % 4 === 0 || i % 4 === 3 ? R * 0.77 : R; return [Math.cos(a) * r, Math.sin(a) * r]; });
export default {
  id: 'elevator', label: 'Elevator', family: 'Contraptions', size: [3, 0.5, 3], build, pose,
  // 7 s: wait with the up triangle lit, climb with lamps flashing, wait with the down triangle lit, sink, settle
  animate(g, t) {
    const u = ((t % 7) + 7) % 7, up = u > 0.9 && u < 2.9, dn = u > 4.4 && u < 6.4;
    pose(g, { dir: u < 3.4 || u > 6.8 ? 1 : -1, moving: up || dn, travel: 3 * (sstep(0.9, 2.9, u) - sstep(4.4, 6.4, u)), time: u - (dn ? 4.4 : 0.9) });
  },
  variants: [{ label: 'Standard 3 x 3 m', opts: {} }, { label: 'Small 1.5 x 1.5 m', opts: { size: [1.5, 0.5, 1.5] } }, { label: 'Long 7 x 2 m', opts: { size: [7, 0.5, 2] } }, { label: 'Big 6 x 6 m', opts: { size: [6, 0.5, 6] } }],
  hitbox: (opts = {}) => { const [w, d] = dims(opts); return [{ type: 'box', size: [w, 0.5, d], note: 'solid, stand on it' }]; },
  // what a maker may recolour; `shades` follow their main colour. The hazard band is painted with body + stripe.
  palette: [
    { key: 'body', label: 'Frame', design: YEL, shades: [AMB] },
    { key: 'stripe', label: 'Stripes and mark', design: INK, shades: [] },
    { key: 'deck', label: 'Steel', design: STEEL, shades: [] },
    { key: 'iron', label: 'Hanger and underside', design: DARK, shades: [] },
  ],
  paletteKeeps: ['#ee4a14', '#fff0b0', '#ffd21f'], // corner lamps, lit triangle
  blurb: 'A lift. The arrow for the way it is heading lights up, and the gear below turns as it travels.',
  notes: 'A hoist deck: a plain steel plate in a yellow frame, with broad black and yellow stripes on the front and back edges and a red-orange lamp on each corner. A big plain gear hangs under the front and the back edge and turns as the lift climbs and sinks. Two triangles on the deck show the direction, the lit one in yellow, and the lamps flash while it moves. The grey deck, yellow frame, stripes, four lamps, mark and gear all come from Build 42.',
};
