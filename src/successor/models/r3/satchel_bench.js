// Round 3, third pass: a plain joiner's bench. The back legs run on up and carry a painted board under one straight rail; the maker's satchel is the accent.
// Nodes: benchBody (all of it), benchHammer (pivot = end of the handle; it RESTS at rotation.z = -0.3 and a turn to either side lifts the head), benchLamp (bulb).
import { Model, M, V3, lathe, extrude, tube, loft, turnUV, THREE } from '../worldkit.js';
import { lay } from './_furniture_paint.js';
import { S, R, COLORS, picture, crisp, wrap, beam, hide, keep, front } from './_furniture_satchel.js';
const TOP = 1.06, PX = 1.08, ZB = -0.58, FACE = -0.56, REST = -0.3, HUB = [0.79, TOP + 0.028, 0.36]; // hammer pivot: its head stands on the mat's right edge
const flat = (g, r) => lay(g, r, [S, S], () => [0.5, 0.5]); // one plain colour
const cut = (pts, d, bevel, r, holes) => flat(crisp(front(extrude(pts, d, { bevel, round: 0, steps: 0, bseg: 1, holes }))), r); // a flat shape sawn from sheet, without its back
function bench(m, o) {
  const put = (g, p) => m.add(g, o.wood, { ...o.at, p });
  for (const s of [-1, 1]) { put(beam(0.2, 0.92, 0.2, R.frame, { r: 0.016, skip: '-y+y' }), [s * PX, 0, 0.34]); put(beam(0.18, 2.12, 0.16, R.frame, { r: 0.016, skip: '-y+y' }), [s * PX, 0, ZB]); }
  for (let i = 0; i < 3; i++) put(beam(2.6, 0.16, 0.36, R.oak[i], { r: 0.014 }), [0, TOP - 0.16, -0.4 + i * 0.36]); // three thick boards
  put(beam(1.99, 0.09, 0.92, R.oak[1], { r: 0, face: { '+y': R.end, '-y': R.end } }), [0, 0.2, -0.12]); // shelf
  for (let i = 0; i < 5; i++) put(front(beam(0.4, 1.1, 0.05, R.paint[i % 2], { r: 0.01 }), 0.3), [-0.8 + i * 0.4, 1.03, FACE - 0.025]);
  put(beam(2.1, 1.14, 0.03, R.deep, { r: 0, skip: '-x+x-y+y+z' }), [0, 1.0, FACE - 0.035]); // back of the board
  put(beam(2.48, 0.17, 0.22, R.frame, { r: 0.016 }), [0, 2.1, ZB + 0.01]);
  put(flat(beam(0.88, 0.018, 0.46, R.mat, { r: 0, skip: '-y' }), R.mat), [-0.03, TOP, 0.24]); // work mat: the free place
}
const peg = (m, o, x, y, len, r) => m.add(flat(lathe([[r, 0], [r, len], [0, len]], { seg: 7, fillet: 0 }).rotateX(Math.PI / 2), R.brass), o.metal, { ...o.at, p: [x, y, FACE], ao: false });
function tools(m, o) {
  const z = FACE + 0.045, A = { ...o.at, ao: false };
  { const p = [0.2, 1.82, z], n = 5, teeth = []; for (let i = n - 1; i >= 0; i--) teeth.push([0.075 + 0.055 * (1 - (i + 0.9) / n), -0.04 - 0.62 * (i + 0.9) / n], [0.045 + 0.055 * (1 - i / n), -0.04 - 0.62 * i / n]); // saw
    m.add(cut([[-0.122, -0.055], [-0.09, -0.66], ...teeth, [0.1, -0.005]], 0.02, 0, R.steel), o.metal, { ...A, p });
    m.add(cut([[-0.15, -0.07], [0.15, 0.0], [0.185, 0.2], [0.09, 0.27], [-0.12, 0.23]], 0.07, 0.014, R.dark, [[[-0.08, 0.035], [-0.065, 0.165], [0.075, 0.19], [0.11, 0.165], [0.09, 0.075]]]), o.wood, { ...A, p }); peg(m, o, 0.2, p[1] + 0.155, 0.12, 0.022); }
  { const h = [[0.045, -0.12], [0.045, -0.5], [0.12, -0.58], [0.12, -0.7], [0.055, -0.75], [0.055, -0.62], [-0.055, -0.62], [-0.055, -0.75], [-0.12, -0.7], [-0.12, -0.58], [-0.045, -0.5], [-0.045, -0.12], [-0.105, -0.055], [-0.105, 0.045], [-0.045, 0.1], [0.045, 0.1], [0.105, 0.045], [0.105, -0.055]].reverse(); // spanner
    m.add(cut(h, 0.045, 0.01, R.steel, [[[-0.05, -0.03], [-0.05, 0.03], [0, 0.058], [0.05, 0.03], [0.05, -0.03], [0, -0.058]]]), o.metal, { ...A, p: [0.67, 1.95, z] }); peg(m, o, 0.67, 1.985, 0.1, 0.02); }
}
function satchel(m, o) {
  const W = 0.45, put = (g, mat, p = [0, 0, 0], ao = true) => m.add(g.translate(...p).rotateY(0.08), mat, { ...o.at, p: [-0.5, TOP, -0.3], ao }); // turned a little
  const body = loft([[0, 0.41, 0.16, 0, 9], [0.3, 0.425, 0.165, 0, 9], [0.57, 0.4, 0.12, 0, 9]], { seg: 16, rings: 2, capA: false });
  put(wrap(body, (cx, cy, cz, nx, ny, nz) => [R.bag, (x, y) => [x / 0.86 + 0.5, y / 0.57]]), o.wood);
  put(hide([[0.4, -0.172, W], [0.55, -0.15, W], [0.6, -0.09, W], [0.61, 0.01, W], [0.59, 0.11, W], [0.53, 0.175, W], [0.42, 0.205, W], [0.23, 0.21, W * 0.985], [0.18, 0.208, W * 0.88]], 0.034, R.flap), o.wood);
  for (const x of [-0.22, 0.22]) { // two straps, each through a plain brass buckle
    put(beam(0.1, 0.28, 0.07, R.dark, { r: 0, skip: '-z+y', end: R.dark }), o.wood, [x, 0.08, 0.189]);
    put(flat(beam(0.15, 0.115, 0.045, R.brass, { r: 0.012, skip: '-z' }), R.brass), o.metal, [x, 0.215, 0.226], false);
    put(flat(new THREE.PlaneGeometry(0.08, 0.05), R.dark), o.wood, [x, 0.2725, 0.2495], false); }
  const up = 0.93, band = tube([[-0.36, 0.45, -0.19], [-0.31, 0.62, -0.19], [-0.17, 0.8, -0.19], [0, up, -0.19], [0.17, 0.8, -0.19], [0.31, 0.62, -0.19], [0.36, 0.45, -0.19]], 0.038, 0.015, { seg: 4, rings: 10, up: V3(-1, 0.1, 0), square: 8, caps: false });
  put(flat(turnUV(band), R.dark), o.wood, [0, 0, 0], false); peg(m, o, -0.515, TOP + up - 0.045, 0.2, 0.035);
}
function lamp(m, b, o) { // a work lamp on a short arm: one shade, one bulb
  const X = PX, Z = -0.24, Y = 1.74;
  m.add(beam(0.07, 0.07, 0.36, R.frame, { r: 0, skip: '-z' }), o.wood, { ...o.at, p: [X, 1.94, -0.34], ao: false });
  m.add(flat(lathe([[0, 0.03], [0.18, 0], [0.06, 0.17], [0.05, 0.21]], { seg: 10, fillet: 0 }), R.shade), o.wood, { ...o.at, p: [X, Y, Z], ao: false });
  m.add(flat(keep(new THREE.SphereGeometry(0.095, 8, 6), (n, c) => c.y < 0.03), R.glow), o.glow, { in: m.node('benchLamp', [X, Y, Z], b), ao: false, shadow: false });
}
export default {
  id: 'satchel_bench', label: 'Satchel Bench', family: 'Cards, arcade, stealth and crafting', size: [2.6, 2.27, 1.4],
  palette: [{ key: 'wood', label: 'Wood', design: COLORS.wood }, { key: 'board', label: 'Painted board', design: COLORS.board }, { key: 'leather', label: 'Leather', design: COLORS.leather }],
  build(opts = {}) {
    const tex = picture(opts.colors), m = new Model(), b = m.node('benchBody'), o = { at: { in: b }, wood: M(0xffffff, { tex, glow: 0.1 }), metal: M(0xffffff, { tex, kind: 'metal', glow: 0.12, reflect: 0.3 }), glow: M(0xffffff, { tex, glow: 0.35 }) };
    bench(m, o); tools(m, o); satchel(m, o); lamp(m, b, o);
    // The hammer stands on its face, handle end on the bench. The game swings benchHammer.rotation.z to BOTH sides of REST,
    // so the hammer itself hangs in a child that turns every swing past REST into another lift: three taps, none through the top.
    const h = m.node('benchHammer', HUB, b, [0, -0.35, REST]), q = m.node('benchHammerLift', [0, 0, 0], h), E = { in: q, r: [0, 0, 0.025], ao: false };
    q.updateMatrix = function () { this.rotation.z = -2 * Math.max(0, h.rotation.z - REST); THREE.Object3D.prototype.updateMatrix.call(this); };
    m.add(flat(lathe([[0, 0], [0.04, 0], [0.028, 0.5]], { seg: 6, fillet: 0 }).rotateZ(Math.PI / 2), R.dark), o.wood, E);
    m.add(flat(crisp(extrude([[-0.062, -0.135], [0.062, -0.135], [0.062, 0.04], [0.02, 0.135], [-0.02, 0.135], [-0.062, 0.04]], 0.124, { bevel: 0.012, round: 0, steps: 0, bseg: 1 })).translate(-0.5, 0, 0), R.steel), o.metal, E);
    return m.done({ ao: 0.4 });
  },
  animate(g, t, { state } = {}) {
    g.getObjectByName('benchLamp').scale.setScalar(1 + Math.sin(t * 3) * 0.03); if (state !== 'making') return;
    const k = Math.max(0, 0.5 - (t % 1.1)) / 0.5; g.getObjectByName('benchHammer').rotation.z = REST - Math.sin(k * Math.PI * 3) * 0.9 * k; // the game's own swing (Bench.step)
  },
  variants: [{ label: 'Resting', opts: {} }, { label: 'Making something', opts: { state: 'making' } }],
  hitbox: [{ type: 'box', size: [2.6, TOP, 1.08], pos: [0, 0, -0.04], note: 'bench, stand on it' }, { type: 'box', size: [2.48, 1.21, 0.22], pos: [0, TOP, ZB + 0.01], note: 'back board' }, { type: 'box', size: [0.94, 0.61, 0.42], pos: [-0.5, TOP, -0.28], note: 'satchel' }],
  blurb: "A plain joiner's workbench with the maker's leather satchel hanging from its painted tool board. The sign, the box of stones, the vice and the small fittings are gone, so the satchel is the first thing you see.",
  notes: "A plain joiner's bench: a thick top, four square legs and a lower shelf. The back legs run on up and hold a painted board with a saw and a spanner. The leather satchel hangs there by its strap, there is a small work lamp at the side, and the pale mat in the middle is where the thing you make appears.",
};
