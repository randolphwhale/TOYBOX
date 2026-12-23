// Round 3: a hoist deck. Tread plate set in a yellow channel frame, hazard angle plates folded over the front and back edges, four corner
// castings with a lamp each, a lift indicator (one triangle up, one down) in the deck, and one geared drive hung under the belly.
import { Model, M, lathe, extrude, THREE, smooth, spread, clamp, sstep } from '../worldkit.js';
import { enamel, plate, strip, PUSH, dye, blend, plain, bare, beam, sheetPlate, capsule, tri, YEL, AMB, INK, STEEL, DARK } from './_platforms_elevator.js';
const TOP = 0.5, DECK = 0.465, BELLY = 0.4; // walkable top, tread plate, underside of the deck
const dims = (o = {}) => { const s = o.size || [3, 0.5, 3]; return [Math.max(1.2, s[0]), Math.max(1.2, s[2])]; };
function plan(opts) {
  const [w, d] = dims(opts), min = Math.min(w, d), k = clamp(min / 2.4, 0.6, 1), hin = 0.36 * clamp(min / 2.4, 0.68, 1); // hin: how far the hazard plate reaches in over the deck
  const X = w / 2 - 0.25, Z = d / 2 - hin, F = Math.min(X, Z), R = Math.min(F - 0.11, F * 0.4 + 0.3), wide = X / Z > 1.6, deep = Z / X > 1.6; // F: free half width of the deck
  return { w, d, k, hin, X, Z, R, wide, deep, ex: wide ? 0.82 * R : 0, ez: deep ? 0.63 * R : 0, cs: 0.54 * k, gr: clamp(0.22 + 0.07 * min, 0.32, 0.46) };
}
// The one way to drive it. dir: 1 up, -1 down (while it waits: the way it will go next), 0 both triangles dim. moving: the lamps flash.
// travel: metres climbed since the start (falls again on the way down), turns the gear without slip. time: seconds, for the flashing only.
export function pose(g, { dir = 1, moving = false, travel = 0, time = 0 } = {}) {
  const at = (n) => g.getObjectByName(n);
  at('up_on').visible = dir > 0; at('down_on').visible = dir < 0; at('lamps_on').visible = moving && (((time * 2.5) % 1) + 1) % 1 < 0.6; at('gear').rotation.z = -travel / g.userData.lift.gearRadius;
}
const lying = (o, h, y, r = {}) => { const g = extrude(o, h, { bevel: 0.02, bseg: 1, steps: 1, round: 0, ...r }); g.rotateX(-Math.PI / 2); g.translate(0, y + h / 2, 0); return plain(smooth(g, 0.8)); };
const rib1 = () => new THREE.BoxGeometry(0.07, 0.2, 0.08).translate(0, 0.1, 0);
const gold = (x, y, z, nx, ny) => (ny > 0.9 ? YEL : ny > 0.3 ? '#fff09a' : ny < -0.5 ? '#e07f10' : blend(AMB, YEL, y / 0.2)); // enamel: pale on the bevel, amber towards the foot
const iron = (x, y, z, nx, ny) => (ny > 0.3 ? '#6f7a9e' : ny < -0.5 ? '#454a6e' : DARK);
function build(opts = {}) {
  const { w, d, k, hin, X, Z, R, wide, deep, ex, ez, cs, gr } = plan(opts), m = new Model(), E = enamel(), P = plate(), hw = w / 2, hd = d / 2;
  // --- frame: a channel (flange, recessed web, flange) on all four sides
  const chan = (t) => [[-0.25, t], [-0.075, t], [-0.05, t - 0.025], [-0.05, 0.36], [-0.12, 0.32], [-0.12, 0.17], [-0.06, 0.145], [-0.06, 0.075], [-0.08, 0.055], [-0.25, 0.055], [-0.25, 0.4]];
  const web = (x, y, z, nx, ny, nz) => (z < -0.1 && z > -0.2 && Math.abs(ny) < 0.6 ? '#ffa21a' : ny < -0.4 ? '#e07f10' : ny > 0.4 && ny < 0.9 ? '#fff09a' : y < 0.2 ? '#ffb814' : YEL);
  const hz = [[-hin, DECK - 0.01], [-hin, 0.488], [-hin + 0.015, TOP], [-0.055, TOP], [-0.02, 0.465], [-0.02, 0.215], [-0.05, 0.2], [-0.12, 0.2]], arc = 0.75, Lx = w - 2 * cs + 0.06, Lz = d - 2 * cs + 0.06, turns = Math.max(2, Math.round(Lx * arc / 0.5));
  for (const s of [1, -1]) {
    const o = { p: [0, 0, s * hd], r: [0, s > 0 ? 0 : Math.PI, 0] };
    m.add(dye(beam(Lx, chan(0.48)), web), E, o);
    m.add(dye(beam(Lx, hz, { u: turns * 0.5 / Lx, v: (t) => clamp(0.49 - (t + 0.34 - hin) * arc * 0.96, 0.01, 0.49) }), (x, y, z, nx, ny) => (ny > 0.3 && ny < 0.95 ? '#fff6e0' : y < 0.3 ? '#e3b9c4' : '#ffffff')), E, o);
    m.add(dye(beam(Lz, chan(TOP)), web), E, { p: [s * hw, 0, 0], r: [0, s * Math.PI / 2, 0] });
  }
  const rib = (len) => spread(len, 0.75, 2).slice(1).map((r) => r.x - r.p / 2); // stiffeners stand in the open channel of the two plain sides
  for (const s of [1, -1]) for (const z of rib(Lz)) m.add(dye(plain(rib1()), gold), E, { p: [s * (hw - 0.09), 0.15, z], ao: false });
  // --- corner castings: cut outer corner, dark foot, lamp in a collar. Unlit the glass is deep red-orange, lit it burns white in an orange rim
  const c = cs / 2, cut = 0.17 * k, out = (r) => [[-r, -r], [r - cut, -r], [r, -r + cut], [r, r], [-r, r]], glow = M(0xffffff, { kind: 'glow', offset: PUSH }), lit = m.node('lamps_on');
  const dome = (r, h) => lathe([[r, 0], [r * 0.97, h * 0.4], [r * 0.68, h * 0.83], [0, h]], { seg: 10, fillet: 0, cos: -1 });
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const at = [sx * (hw - c), 0, sz * (hd - c)], r = [0, sx > 0 ? (sz > 0 ? 0 : Math.PI / 2) : sz > 0 ? -Math.PI / 2 : Math.PI, 0], on = { in: lit, ao: false, shadow: false };
    m.add(dye(lying(out(c), 0.445, 0.055, { bevel: 0.028 }), gold), E, { p: at, r }); m.add(dye(strip(lying(out(c - 0.06), 0.07, 0), (c, n) => n.y > 0.3), iron), E, { p: at, r });
    m.add(dye(plain(lathe([[0.205 * k, 0], [0.185 * k, 0.035], [0.12 * k, 0.035]], { seg: 10, fillet: 0, cos: 0.8 })), (x, y, z, nx, ny) => (ny > 0.5 ? '#454a6e' : DARK)), E, { p: [at[0], TOP - 0.002, at[2]], ao: false });
    m.add(dye(plain(dome(0.13 * k, 0.15 * k)), (x, y) => blend('#a5200a', '#ee5a14', y / (0.14 * k))), E, { p: [at[0], TOP + 0.02, at[2]], ao: false });
    m.add(dye(dome(0.142 * k, 0.17 * k), (x, y) => (y < 0.03 * k ? '#ff6a00' : y < 0.1 * k ? '#ff9420' : '#fffae0'), 1), glow, { p: [at[0], TOP + 0.02, at[2]], ...on });
    m.add(dye(lathe([[0.19 * k, 0], [0.13 * k, 0.001]], { seg: 10, fillet: 0 }), () => '#ff5a0a', 1), glow, { p: [at[0], TOP + 0.04, at[2]], ...on });
  }
  // --- deck. Up to about 3 m it is one sheet; a longer or wider one gets a plain steel panel round the sign and tread panels beyond it
  const cx = X - ex - R > 0.95 ? ex + R + 0.32 : 0, cz = Z - ez - R > 0.95 ? ez + R + 0.32 : 0, HX = X + 0.05, HZ = Z + 0.05, small = Math.min(w, d) < 2;
  const deck = (x0, x1, z0, z1, tread) => {
    const a = x1 - x0, b = z1 - z0, g = sheetPlate(a, b, DECK, tread ? 2 / 3 : 0.4);
    m.add(dye(tread ? g : bare(g), (x, y, z) => (Math.min(a / 2 - Math.abs(x), b / 2 - Math.abs(z)) < 0.05 ? '#b3b9d6' : tread ? '#eef0f7' : blend('#d3d9ea', '#ffffff', 0.5 + 0.5 * Math.sin((x + z) * 1.9 + 0.5)))), P, { p: [(x0 + x1) / 2, 0, (z0 + z1) / 2], ao: false });
  };
  const batten = (len, x, z, turn) => m.add(dye(strip(plain(new THREE.BoxGeometry(len, 0.03, 0.1)), (c, n) => n.y < -0.5), (a, y, b, nx, ny) => (ny > 0.5 ? '#a9b1cc' : '#8790b2')), E, { p: [x, DECK + (turn ? 0 : 0.006), z], r: [0, turn ? Math.PI / 2 : 0, 0], ao: false });
  // a run of tread panels from a to b, with a batten on every joint
  const run = (a, b, z0, z1) => { const n = Math.max(1, Math.round((b - a) / 4.2)); for (let i = 0; i < n; i++) { deck(a + (b - a) * i / n, a + (b - a) * (i + 1) / n, z0, z1, true); if (i) batten(z1 - z0, a + (b - a) * i / n, (z0 + z1) / 2, true); } };
  const mz = cz || HZ, mx = cx || HX; deck(-mx, mx, -mz, mz, !cx && !cz && !small);
  if (cx) for (const s of [1, -1]) { run(s > 0 ? cx : -HX, s > 0 ? HX : -cx, -mz, mz); batten(2 * mz, s * cx, 0, true); }
  if (cz) for (const s of [1, -1]) { run(-HX, HX, s > 0 ? cz : -HZ, s > 0 ? HZ : -cz); batten(2 * HX, 0, s * cz, false); }
  // --- lift indicator: a dark disc in a pale ring (a capsule on a long deck), one triangle up and one down. Nothing here ever turns
  m.add(dye(capsule([[R + 0.09, DECK - 0.01], [R + 0.075, DECK + 0.02], [R + 0.015, DECK + 0.02], [R, DECK + 0.005], [0, DECK + 0.005]], ex, ez, R > 1 ? 44 : 32), (x, y, z) => (Math.hypot(Math.max(0, Math.abs(x) - ex), Math.max(0, Math.abs(z) - ez)) < R + 0.005 ? INK : '#e6eaf4')), E, { ao: false });
  const [b, h, base] = wide || deep ? [0.76 * R, 1.34 * R, -0.56 * R] : [0.66 * R, 0.79 * R, 0.075 * R], t = 0.085 * R, rd = 0.05 * R;
  for (const s of [1, -1]) {
    const o = { p: [-s * ex, 0, -s * ez], r: [0, s > 0 ? 0 : Math.PI, 0], ao: false }, on = m.node(s > 0 ? 'up_on' : 'down_on'), T = (q, y, hh) => strip(lying(tri(b, h, base, q), hh, y, { round: rd, steps: 1, bevel: 0.008 }), (c, n) => n.y < -0.3); // the underside lies in the disc
    m.add(dye(T(0, DECK - 0.01, 0.026), () => '#8a80ad'), E, o); m.add(dye(T(t, DECK - 0.01, 0.031), () => '#5a4f80'), E, o);
    m.add(dye(T(-0.02 * R, DECK - 0.01, 0.036), () => '#ff9a12', 1), glow, { ...o, in: on, shadow: false }); m.add(dye(T(t, DECK, 0.032), () => '#ffe94a', 1), glow, { ...o, in: on, shadow: false });
  }
  // --- belly: a violet-grey pan with broad ribs across it
  const under = (x, y, z, nx, ny) => (ny < -0.5 ? '#8987b8' : '#807eb0'), lift = (x, y, z, nx, ny) => 1 + 0.6 * Math.max(0, -ny);
  m.add(plain(sheetPlate(w - 0.44, d - 0.44, BELLY, 1.2, false)), E, { tone: '#6b6999', shade: lift, ao: false });
  for (const q of spread(d - 0.5, 1.3, 2)) m.add(dye(strip(plain(new THREE.BoxGeometry(w - 0.46, 0.12, 0.3)), (c, n) => n.y > 0.5 || Math.abs(n.x) > 0.5), under), E, { p: [0, BELLY - 0.055, q.x], shade: lift, ao: false });
  // --- drive: a dark gear case hung from the belly, a gear at each end of its shaft
  drive(m, E, { gr, hd, lift, small });
  const g = m.done({ ground: false, ao: 0.3 }); g.userData.lift = { gearRadius: gr * 0.88 }; pose(g); return g;
}
function drive(m, E, { gr, hd, lift, small }) {
  const f = gr / 0.4, cy = -0.09 * f, face = hd - 0.36, far = face > 1.5, S = M(0xc3cce4, { kind: 'metal', reflect: 0.35, offset: PUSH }), G = m.node('gear', [0, cy, 0]), gt = 0.17 * f;
  const dark = (x, y, z, nx, ny, nz) => (Math.abs(nz) > 0.9 ? '#4a4b78' : Math.abs(nz) > 0.3 ? '#9a9cca' : ny < -0.4 ? '#5f5f92' : '#55568a');
  // case: a wide plate behind each gear and a narrow keel between them; a deep deck gets a short keel at each end and the bare shaft between.
  // A small lift has room for the keel only: one plain case with a gear at each end
  const y0 = cy - 0.22 * f, y1 = 0.31, back = face - gt - 0.03, len = far ? 0.7 : 2 * back - 0.1;
  const block = (a, y, l, z, buried) => m.add(dye(strip(plain(smooth(extrude([[-a * 0.55, y], [a * 0.55, y], [a, y + a * 0.45], [a, y1], [-a, y1], [-a, y + a * 0.45]], l, { bevel: 0.025, bseg: 1, round: 0 }), 0.95)), (c, n) => n.y > 0.3 || (buried && Math.abs(n.z) > 0.3)), dark), E, { p: [0, 0, z], shade: lift, ao: false });
  if (small) block(gr * 0.72, y0 + 0.04, 2 * back, 0); else for (const s of [1, -1]) block(gr + 0.19 * f, y0, 0.12, s * (back - 0.06));
  if (!small && len > 0.08) for (const s of far ? [1, -1] : [0]) block(0.27 * f, y0 + 0.05, len, s * (back - 0.06 - len / 2), !far);
  if (far) m.add(new THREE.CylinderGeometry(0.11 * f, 0.11 * f, 2 * back - 1.5, 8).rotateX(Math.PI / 2), S, { in: G, ao: false, tone: '#8b90bd' });
  for (const s of [1, -1]) {
    const o = { in: G, p: [0, 0, s * (face - gt / 2)], r: [0, s > 0 ? 0 : Math.PI, 0], ao: false }, h = gt / 2;
    m.add(wheel(cog(gr), gt, 0.02), S, { ...o, shade: (x, y, z, nx, ny, nz) => (nz > 0.9 ? 1.12 : nz > 0.3 ? 1.5 : 0.8) });
    for (let i = 0; i < 4; i++) { const q = (i + 0.5) * Math.PI / 2; m.add(new THREE.CircleGeometry(gr * 0.135, 8).translate(Math.cos(q) * gr * 0.5, Math.sin(q) * gr * 0.5, h + 0.005), S, { ...o, tone: '#4b4a78' }); }
    m.add(new THREE.RingGeometry(gr * 0.2, gr * 0.3, 12).translate(0, 0, h + 0.005), S, { ...o, tone: '#6d6fa4' });
    m.add(new THREE.CylinderGeometry(gr * 0.17, gr * 0.22, gt * 0.3, 8, 1).rotateX(Math.PI / 2).translate(0, 0, h + gt * 0.14), S, { ...o, shade: 1.4 });
    // cheeks: two upright guides of the case that hold the gear between them, as the shoes of a lift car do
    if (small) continue;
    const sw = 0.16 * f, y2 = cy - 0.2 * f; for (const x of [1, -1]) m.add(dye(strip(plain(smooth(extrude([[-sw / 2, y2 + 0.06 * f], [-sw / 2 + 0.06 * f, y2], [sw / 2 - 0.06 * f, y2], [sw / 2, y2 + 0.06 * f], [sw / 2, y1], [-sw / 2, y1]], gt + 0.1, { bevel: 0.025, bseg: 1, round: 0 }), 0.8)), (c, n) => n.y > 0.3), dark), E, { p: [x * (gr + 0.12 * f), 0, s * (face - gt / 2 - 0.02)], shade: lift, ao: false });
  }
}
// gear outline: eight broad, blunt teeth
const cog = (R, n = 8) => Array.from({ length: n * 4 }, (_, i) => { const a = (Math.floor(i / 4) + [0.02, 0.12, 0.44, 0.54][i % 4]) / n * Math.PI * 2, r = i % 4 === 0 || i % 4 === 3 ? R * 0.77 : R; return [Math.cos(a) * r, Math.sin(a) * r]; });
// Gear body: bevelled on the face you see, a plain edge at the back, which turns 3 cm from the case.
function wheel(o, t, b) {
  const g = extrude(o, t, { bevel: b, bseg: 1, steps: 1, round: 0 }), q = strip(g, (c, n) => n.z < -0.3), p = q.attributes.position, back = THREE.ShapeUtils.triangulateShape(o.map((v) => new THREE.Vector2(...v)), []);
  for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) p.setZ(i, -t / 2);
  const P = [], N = [], U = []; for (const f of back) for (const i of [f[0], f[2], f[1]]) { P.push(...o[i], -t / 2); N.push(0, 0, -1); U.push(...o[i]); }
  const out = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) out.setAttribute(k, new THREE.Float32BufferAttribute([...q.attributes[k].array, ...a], n)); return out;
}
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
    { key: 'body', label: 'Frame', design: YEL, shades: [AMB, '#fff09a', '#ffb814', '#ffa21a', '#e07f10'] },
    { key: 'stripe', label: 'Stripes and disc', design: INK, shades: [] },
    { key: 'deck', label: 'Steel', design: STEEL, shades: ['#c3cce4', '#e6eaf4', '#b3b9d6', '#a9b1cc', '#8790b2'] },
    { key: 'iron', label: 'Drive and underside', design: DARK, shades: ['#6f7a9e', '#454a6e', '#4a4b78', '#9a9cca', '#5f5f92', '#55568a', '#8987b8', '#807eb0', '#6b6999', '#8b90bd', '#4b4a78', '#6d6fa4'] },
  ],
  paletteKeeps: ['#a5200a', '#ee5a14', '#ff6a00', '#ff9420', '#fffae0', '#ff5a0a', '#8a80ad', '#5a4f80', '#ff9a12', '#ffe94a'], // corner lamps, indicator
  notes: 'A hoist deck: steel tread plate in a yellow frame, black and yellow hazard plates folded over the front and back edges, and an orange lamp on each corner. One drive hangs underneath, a big steel gear held between two dark guides, and it turns as the lift climbs and sinks. A lift indicator in the deck lights its up or its down triangle, and the lamps flash while it moves. The grey deck, yellow frame, hazard stripes, four lamps, mark and gear all come from Build 42. Long or wide lifts get more panels and a larger sign instead of stretching; small ones carry the gears on a plain case.',
};
