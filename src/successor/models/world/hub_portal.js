import { Model, THREE, V2, TAU, mix, smooth, extrude, rbox, ball, warp } from '../worldkit.js';
// Second round, plain: one plump toy box with its lid thrown open, an arched doorway in the front and a turning swirl inside.
import { shine, plain, boardMat, GOLD, WHITE } from './_plain.js';
const W = 3.2, D = 2.6, H = 3.0, RIM = 0.3, FLOOR = 0.2, DW = 1.12, SPRING = 1.72, TOP = 2.58, BACK = 0.25, OPEN = -1.2, HINGE = [0, H + RIM, -1.3];
const arch = (hw, y0, spring, top) => { const o = [[-hw, y0, 0], [hw, y0, 0]]; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; o.push([Math.cos(a) * hw, spring + Math.sin(a) * (top - spring), 0]); } return o; };
// one fat comma of the swirl, flat, facing +Z
function comma(R) {
  const a = [], b = []; for (let i = 0; i <= 8; i++) { const t = i / 8, r = mix(0.05, R, t), q = t * 1.9, w = mix(1.0, 0.1, t ** 0.75); a.push(V2(Math.cos(q - w) * r, Math.sin(q - w) * r)); b.push(V2(Math.cos(q + w) * r, Math.sin(q + w) * r)); }
  return new THREE.ShapeGeometry(new THREE.Shape([...a, ...b.reverse()]));
}
function build({ color = 0x4fd36a, shut = false } = {}) {
  const m = new Model(), paint = shine(color, { glow: 0.24 }), toy = shine(WHITE, { glow: 0.26, emissive: 0xffa820 }), CREAM = 0xfff2cc; // one warm paint for everything that is not the box colour
  // the box: wider at the top, with the doorway cut through the front
  const bow = [[1.38, 0], [1.54, 0.7], [1.6, 1.5], [1.57, 2.3], [1.48, H]], door = arch(DW, 0, SPRING, TOP).slice(1); // plump sides
  const box = extrude([[-DW, 0, 0], [-1.38, 0, 0.1], ...bow.slice(1).map(([x, y]) => [-x, y, 0]), ...bow.slice().reverse().map(([x, y]) => [x, y, y ? 0 : 0.1]), ...door].reverse(), D - 0.1, { bevel: 0.1, bseg: 1, steps: 1 });
  m.add(smooth(box, 0.8), paint, { shade: (x, y) => mix(0.84, 1.04, y / H), ao: false });
  m.add(rbox(2 * DW + 0.24, TOP + 0.12, 0.1, 0.01, { seg: 1 }), paint, { p: [0, 0, 0.096 - D / 2], shade: (x, y) => mix(0.84, 1.04, y / H), ao: false }); // closes the back
  m.add(rbox(2 * DW + 0.2, FLOOR, 1.4, 0.06, { seg: 1 }), toy, { tone: CREAM, p: [0, 0, 0.5], ao: false });
  // the gold rim and the light in the open box
  const rim = extrude([[-W / 2 - 0.08, -D / 2 - 0.06, 0.2], [W / 2 + 0.08, -D / 2 - 0.06, 0.2], [W / 2 + 0.08, D / 2 + 0.06, 0.2], [-W / 2 - 0.08, D / 2 + 0.06, 0.2]], RIM, { bevel: 0.09, bseg: 1, steps: 2, holes: [[[-1.3, -1, 0], [-1.3, 1, 0], [1.3, 1, 0], [1.3, -1, 0]]] });
  rim.rotateX(-Math.PI / 2); m.add(rim, toy, { tone: GOLD, p: [0, H + RIM / 2, 0] });
  // the lid, hinged at the back: a fat dome, cream inside
  const lid = m.node('lid', HINGE, m.root, [shut ? 0 : OPEN, 0, 0]), L = D + 0.12, side = [];
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; side.push([-Math.cos(a) * L / 2, 0.1 + Math.sin(a) ** 0.75 * 0.72, 0]); }
  const dome = extrude([[L / 2, 0, 0.04], ...side.reverse(), [-L / 2, 0, 0.04]], W + 0.16, { bevel: 0.12, bseg: 1, steps: 1 }); dome.rotateY(-Math.PI / 2);
  m.add(dome, paint, { in: lid, p: [0, 0, L / 2], ao: false });
  if (!shut) m.add(rbox(W - 0.4, 0.1, L - 0.5, 0.04, { seg: 1 }), plain(0xffedb4, { glow: 0.55 }), { in: lid, p: [0, -0.06, L / 2], ao: false });
  if (shut) { // nothing inside yet: a little board door
    m.add(extrude(arch(DW + 0.04, FLOOR - 0.04, SPRING, TOP + 0.04), 0.2, { bevel: 0.03, bseg: 1 }), boardMat(), { p: [0, 0, 1.02] });
    m.add(ball(0.15, 10, 6), toy, { tone: GOLD, p: [0.72, 1.35, 1.2] }); return m.done({ ao: 0.3 });
  }
  const flat = { ao: false };
  m.add(new THREE.PlaneGeometry(2.6, 2.6), plain(0x7a4be0, { glow: 0.55 }), { shadow: false, ...flat, p: [0, 1.4, BACK] });
  const sw = m.node('swirl', [0, 1.4, BACK + 0.04]);
  for (let i = 0; i < 3; i++) m.add(comma(1.06), plain(0xffeb8f, { glow: 0.6 }), { shadow: false, in: sw, ...flat, r: [0, 0, i / 3 * TAU] });
  // a floor for the top of the box, and one ball in it
  m.add(rbox(2.66, 0.1, 2.06, 0.01, { seg: 1 }), toy, { tone: CREAM, p: [0, H - 0.02, 0] });
  m.add(ball(0.62, 12, 8), toy, { tone: 0xe8203c, p: [-0.6, H + 0.42, 0.2], ao: false });
  return m.done({ ao: 0.3 });
}
export default {
  id: 'hub_portal', label: 'Toy Box Portal', family: 'Level flow', size: [3.2, 3.52, 2.6], build,
  animate(g, t, opts = {}) {
    if (opts.shut) return; const l = g.getObjectByName('lid'), s = g.getObjectByName('swirl');
    if (l) l.rotation.x = OPEN + Math.sin(t * TAU / 3) * 0.05; if (s) { s.rotation.z = -t * TAU / 6; s.scale.setScalar(1 + Math.sin(t * TAU / 3) * 0.04); }
  },
  variants: [{ label: 'Green', opts: {} }, { label: 'Sky', opts: { color: 0x3f9bf0 } }, { label: 'Orange', opts: { color: 0xff9a3c } }, { label: 'Shut (no level inside yet)', opts: { shut: true } }],
  hitbox: (opts = {}) => [
    { type: 'box', size: [2 * DW, FLOOR, D], pos: [0, 0, 0], note: 'floor' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [W / 2 - DW, H, D], pos: [s * (W / 2 + DW) / 2, 0, 0], note: 'side wall' })),
    { type: 'box', size: [W + 0.1, H + RIM - TOP, D + 0.1], pos: [0, TOP, 0], note: 'top, stand on it' },
    opts.shut ? { type: 'box', size: [2 * DW, TOP, 2.4], pos: [0, 0, -0.1], note: 'shut door' } : { type: 'box', size: [2 * DW, TOP, D / 2 + BACK], pos: [0, 0, (BACK - D / 2) / 2], note: 'back wall' },
    ...(opts.shut ? [{ type: 'box', size: [W, 0.8, D], pos: [0, H + RIM, 0], note: 'shut lid' }] : [{ type: 'box', size: [W, 0.8, D], pos: [0, HINGE[1] - Math.sin(OPEN) * 1.36, HINGE[2] + Math.cos(OPEN) * 1.36], rot: [OPEN, 0, 0], note: 'open lid' }, { type: 'sphere', size: [0.62], pos: [-0.6, H + 0.42, 0.2], note: 'ball' }]),
  ],
  notes: 'A plump toy box with its lid thrown open and a ball inside. Walk through the arch in the front and into the turning swirl. The lid rocks gently. The box takes the colour of the world inside it, and a box with no level yet is shut with a small board door.',
};
