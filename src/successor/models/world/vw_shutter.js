// Room Shutter: shuts a room until every enemy is beaten. One idea: the doorway is a paper mouth. Four rows of card teeth and a set of big fangs telescope
// down from behind the lintel, one row out of the last, and bite onto a lower jaw that jumps up out of the wooden sill. A card lock face hangs on two strings in front:
// grumpy red while shut; when the room is clear it turns over to its smiling green side, and rides up with the shutter to sit on the lintel.
//
// opts.state: 'closed' (default) | 'open' | 'opening' (half way) | 'cycle' (gallery). Channel mode uses the same states.
// Nodes: row0..row3 (position.y), fangs (position.y), under (position.y), lock0 front / lock1 back (position.y, z; rotation.y 0 = red, PI = green), cord0..1 (scale.y), cross0/1 and smile0/1 (the printed sides: only the one that counts stays visible at rest).
import { THREE, Model, M, C, TAU, clamp, sstep, mix, rbox, tube, ball } from '../worldkit.js';
import { cutCard, paper, gouache, wood, board, lit, pin, arcPts, BRASS, KRAFT } from './_sidekit.js';

const HALF = Math.PI / 2, IN = 1.84, LINTEL = 3.0, TIP0 = 0.46, STEP = 0.42, UP = 2.78, FANG_UP = 2.6, JAW = 1.04, TOP = 1.9, LOCK = 1.24, FLOOR = 0.1;
const ROWS = [0xcfadff, 0xb58cfc, 0x9c6ef3, 0x8354e4], FRAME = 0x5548ee, FRAME2 = 0xff7fae, GUM = 0xe0407f, RED = 0xff4f45, GREEN = 0x3fcf5c, TOOTH = 0xfff1cc;
const zRow = (i) => 0.17 - i * 0.045;

const toothed = (n, tip, valley, top, off = 0) => { // a card with n teeth along its lower edge, from -IN to IN
  const w = 2 * IN / n, o = []; for (let i = 0; i < n; i++) { const x = -IN + (i + off) * w; o.push([x, valley, 0.015], [x + w / 2, tip, 0.025]); } o.push([IN, valley, 0], [IN, top, 0], [-IN, top, 0]); return o;
};
function lockFace(m, node, id) { // the card is printed on both sides: red and cross, green and pleased
  const card = gouache(), body = [[-0.44, -0.4, 0.14], [0.44, -0.4, 0.14], [0.48, 0.24, 0.16], [-0.48, 0.24, 0.16]], cross = m.node('cross' + id, [0, 0, 0], node), smile = m.node('smile' + id, [0, 0, 0], node); let into = node; const put = (g, p, r = [0, 0, 0], o = {}) => m.add(g, card, { in: into, p, r, ...o });
  m.add(tube([[-0.26, 0.16, 0], [-0.27, 0.42, 0], [-0.16, 0.62, 0], [0, 0.68, 0], [0.16, 0.62, 0], [0.27, 0.42, 0], [0.26, 0.16, 0]], 0.075, 0.05, { seg: 6, rings: 9, up: new THREE.Vector3(0, 0, 1) }), M(BRASS, { kind: 'metal' }), { in: node });
  put(cutCard(body, { T: 0.12, rim: 0.045, steps: 2, tone: KRAFT, backTone: KRAFT }), [0, 0, 0]);
  const plate = [[-0.375, -0.335, 0.1], [0.375, -0.335, 0.1], [0.41, 0.175, 0.12], [-0.41, 0.175, 0.12]];
  const face = (s, happy) => { into = happy ? smile : cross; put(paper(plate, happy ? GREEN : RED, { T: 0.014, b: 0.004 }), [0, 0, 0.066 * s], [0, s > 0 ? 0 : Math.PI, 0], { shade: 1.1 }); const R = [0, s > 0 ? 0 : Math.PI, 0], at = (x, y, z) => [x * s, y, z * s];
    for (const e of [-1, 1]) {
      if (happy) put(tube([[-0.1, -0.03, 0], [-0.05, 0.05, 0], [0.05, 0.05, 0], [0.1, -0.03, 0]], 0.028, 0.02, { seg: 5, rings: 6, up: new THREE.Vector3(0, 0, 1) }), at(e * 0.2, 0.05, 0.075), R, { tone: C.navy });
      else { put(ball(0.115, 8, 6, 1, 1.1, 0.35), at(e * 0.2, 0.03, 0.055), R, { tone: 0xffffff }); put(ball(0.055, 6, 4, 1, 1.15, 0.4), at(e * 0.18, 0.01, 0.09), R, { tone: C.navy });
        put(paper([[-0.16, -0.045], [0.16, -0.045], [0.17, 0.05], [-0.17, 0.05]].map((p) => [...p, 0.03]), 0x8c1c34, { T: 0.05 }), at(e * 0.19, 0.12, 0.09), [0, R[1], e * 0.38]); } }
    if (happy) { put(paper([...arcPts(0, 0, 0.2, 0.2, Math.PI, TAU, 9)], C.navy), at(0, -0.1, 0.07), R); put(paper([...arcPts(0, 0, 0.1, 0.07, 0, TAU * 0.93, 9)], 0xff8f8f, { T: 0.02 }), at(0, -0.215, 0.083), R); }
    else put(paper([[-0.055, -0.15, 0.02], [0.055, -0.15, 0.02], [0.035, -0.02, 0], ...arcPts(0, 0.03, 0.065, 0.065, -0.7, Math.PI + 0.7, 7), [-0.035, -0.02, 0]], C.navy), at(0, -0.17, 0.07), R); // keyhole for a mouth
  };
  face(1, false); face(-1, true);
}
function build() {
  const m = new Model(), card = gouache(), brass = M(BRASS, { kind: 'metal' });
  // frame: slotted timber posts with a pink card behind and an indigo card in front of them
  for (const s of [-1, 1]) {
    for (const z of [-0.27, 0.27]) m.add(rbox(0.36, 3.36, 0.12, 0.035, { seg: 1 }), wood(), { p: [s * 2.02, 0, z] });
    m.add(rbox(0.12, 3.38, 0.5, 0.03, { seg: 1 }), wood(), { p: [s * 2.13, 0, 0], tone: 0xf0c49a });
    for (const k of [1, -1]) m.add(cutCard([[-0.25, 0, 0.03], [0.25, 0, 0.03], [0.22, 0.36, 0.1], [0.13, 0.62, 0.12], [0.13, 0.8, 0.05], [-0.13, 0.8, 0.05], [-0.13, 0.62, 0.12], [-0.22, 0.36, 0.1]], { T: 0.07, rim: 0.034, tone: FRAME }), card, { p: [s * 2.0, 0.02, k * 0.365], r: [0, k > 0 ? 0 : Math.PI, 0], shade: k > 0 ? 1 : 1.5 });
  }
  m.add(board(4.5, FLOOR, 0.8), wood()); m.add(new THREE.BoxGeometry(3.66, 0.012, 0.5), card, { p: [0, FLOOR, 0], tone: 0x8a5230, ao: false });
  // lintel: the upper lip. A cloudy pink crest card behind, the indigo lip in front, both sides alike
  const lip = [[-2.27, 2.94, 0.06], [-1.86, 2.88, 0.06], [-1.4, 2.97, 0.2], [0, 3.02, 0.4], [1.4, 2.97, 0.2], [1.86, 2.88, 0.06], [2.27, 2.94, 0.06], [2.27, 3.3, 0.12], [1.6, 3.38, 0.2], [0, 3.4, 0.5], [-1.6, 3.38, 0.2], [-2.27, 3.3, 0.12]];
  const crest = [[-2.12, 3.05, 0], [2.12, 3.05, 0]]; for (let i = 0; i <= 24; i++) { const x = 2.12 - i / 24 * 4.24, l = Math.abs(Math.sin(i / 24 * 6 * Math.PI)); crest.push([x, 3.36 + 0.07 * Math.cos(x * 0.72) + 0.15 * Math.sqrt(l), 0]); }
  for (const k of [1, -1]) {
    m.add(cutCard(lip, { T: 0.09, rim: 0.04, steps: 2, tone: FRAME }), card, { p: [0, 0, k * 0.325], r: [0, k > 0 ? 0 : Math.PI, 0], shade: k > 0 ? 1 : 1.5 });
    for (const x of [-2.02, 2.02]) pin(m, null, brass, x, 3.12, k * 0.36, 0.085 * k, x * 0.4);
  }
  for (const k of [1, -1]) m.add(cutCard(crest, { T: 0.06, rim: 0.034, tone: FRAME2, round: 0 }), card, { p: [0, 0, k * 0.245], r: [0, k > 0 ? 0 : Math.PI, 0], shade: k > 0 ? 1.1 : 1.6 });
  m.add(board(4.1, 0.06, 0.41, 0.02), wood(), { p: [0, 3.455, 0] });
  // four telescoping rows, then the jaws: pink gums with fat cream teeth that fit into each other
  for (let i = 0; i < 4; i++) { const n = m.node('row' + i, [0, 0, zRow(i)]);
    m.add(cutCard(toothed(9 + (i % 2), 0, 0.19, 0.67), { T: 0.042, rim: 0.026, b: 0.012, steps: 1, tone: ROWS[i], backTone: ROWS[i] }), card, { in: n, shade: lit(1.25, 1.6) }); }
  const f = m.node('fangs', [0, 0, 0]), u = m.node('under', [0, 0, 0]), n = 6, w = 2 * IN / n, lift = { shade: lit(1.3, 1.7) }, bright = { shade: lit(1.7, 1.9) };
  const gum = (up) => { const o = []; for (let i = 0; i <= 24; i++) { const c = Math.abs(Math.sin(i / 24 * n * Math.PI + (up ? 0 : HALF))); o.push([-IN + i / 24 * 2 * IN, up ? 0.5 + 0.12 * c : 0.52 - 0.12 * c, 0]); } return up ? [...o, [IN, 0.9, 0], [-IN, 0.9, 0]] : [...o.reverse(), [-IN, 0, 0], [IN, 0, 0]]; };
  m.add(cutCard(gum(true), { T: 0.04, rim: 0.03, b: 0.01, tone: GUM, backTone: GUM }), card, { in: f, p: [0, 0, -0.062], ...lift });
  m.add(cutCard(gum(false), { T: 0.04, rim: 0.03, b: 0.01, tone: GUM, backTone: GUM }), card, { in: u, p: [0, 0, -0.155], ...lift });
  const tooth = (a, c) => [[-a, c, 0.06], [-a * 0.9, c * 0.72, 0.15], [0, 0, 0.05], [a * 0.9, c * 0.72, 0.15], [a, c, 0.06]], card2 = { T: 0.045, rim: 0, b: 0.02, steps: 1, tone: TOOTH, back: TOOTH, edge: 0xffffff };
  for (let i = 0; i < n; i++) m.add(cutCard(tooth(w * 0.485, 0.66 + 0.04 * (i % 2)), card2), card, { in: f, p: [-IN + (i + 0.5) * w, 0.01, -0.017], ...bright });
  for (let i = 0; i <= n; i++) { const half = i === 0 || i === n, k = i ? 1 : -1; m.add(cutCard(half ? [[0, 0, 0], [0.03, 0.02, 0.02], [w * 0.44, 0.49, 0.15], [w * 0.485, 0.68, 0.06], [0, 0.68, 0]].map(([x, y, r]) => [-x * k, y, r]) : tooth(w * 0.485, 0.68), { ...card2, tone: 0xffdf9e, back: 0xffdf9e }), card, { in: u, p: [-IN + i * w, JAW, -0.11], r: [0, 0, 0], s: [1, -1, 1], ...bright }); }
  // lock faces, one for each side, on strings over two wooden pulleys
  for (const k of [0, 1]) {
    const s = k ? -1 : 1, L = m.node('lock' + k, [0, 1.5, 0.3 * s]); L.scale.setScalar(LOCK); lockFace(m, L, k);
    const cd = m.node('cord' + k, [0, 3.3, 0.4 * s]); for (const x of [-0.2, 0.2]) { m.add(tube([[x, 0, 0], [x, -1, 0]], 0.02, 0.02, { seg: 5, rings: 1, caps: false }), card, { in: cd, tone: 0xffe9bf, ao: false }); }
  }
  return m.done({ ao: 0.4 });
}
// k = 1 shut .. 0 open; f = the lock's turn (0 red .. 1 green)
function pose(group, k, f, t = 0, jolt = 0) {
  const g = (n) => group.getObjectByName(n), lead = mix(FANG_UP, TIP0, k); if (!g('fangs')) return;
  g('fangs').position.y = lead; for (let i = 0; i < 4; i++) g('row' + i).position.y = clamp(lead + 0.2, TIP0 + 0.7 + (3 - i) * STEP, UP); // each row is caught by the one above it
  const u = g('under'), e = sstep(0.6, 1, k); u.position.y = FLOOR - (JAW + 0.02) * (1 - e); u.visible = e > 0.01;
  const y = mix(2.96, TOP, k) + jolt, turn = f * Math.PI, z = 0.285 + 0.17 * sstep(2.2, 2.65, y) + 0.36 * Math.sin(turn);
  for (const s of [0, 1]) { g('cross' + s).visible = f < 0.98; g('smile' + s).visible = f > 0.02; const L = g('lock' + s), c = g('cord' + s), len = 3.3 - (y + 0.62 * LOCK); L.position.set(0, y, (s ? -1 : 1) * z); L.rotation.set(0, turn + (s ? Math.PI : 0), 0.035 * Math.sin(t * TAU / 2.5 + s), 'YXZ'); c.scale.y = Math.max(0.01, len); c.visible = len > 0.05 && (f < 0.02 || f > 0.98); }
}
export default {
  id: 'vw_shutter', label: 'Room Shutter', family: 'Side view kit', size: [4.4, 3.5, 0.7],
  build,
  animate(group, t, opts = {}) {
    const s = opts.state || 'closed'; if (s === 'open') return pose(group, 0, 1, t); if (s === 'opening') return pose(group, 0.5, 1, t); if (s !== 'cycle') return pose(group, 1, 0, t);
    // 6 s: slams at 0.6 with a bounce, holds; at 3 the lock turns over, the shutter rattles up from 3.6
    const q = t % 6, fall = clamp((q - 0.6) / 0.24), b = q - 0.84, bounce = b > 0 && b < 0.5 ? Math.exp(-b * 9) * Math.abs(Math.sin(b * 17)) : 0, up = clamp((q - 3.6) / 0.75), k = q < 3.6 ? fall * fall - bounce * 0.09 : 1 - sstep(0, 1, up);
    pose(group, clamp(k), q < 0.4 ? 1 - sstep(0.05, 0.4, q) : sstep(3.0, 3.5, q), t, b > 0 && b < 0.5 ? -bounce * 0.12 : 0);
  },
  variants: [
    { label: 'Shut: enemies left', opts: {} },
    { label: 'Slamming, then opening (6 s loop)', opts: { state: 'cycle' } },
    { label: 'Half way up', opts: { state: 'opening' } },
    { label: 'Open: room clear', opts: { state: 'open' } },
  ],
  hitbox: (opts = {}) => [{ type: 'box', size: [0.44, 3.4, 0.7], pos: [-2.02, 0, 0], note: 'post' }, { type: 'box', size: [0.44, 3.4, 0.7], pos: [2.02, 0, 0], note: 'post' }, { type: 'box', size: [3.6, 0.62, 0.7], pos: [0, 2.88, 0], note: 'lintel' }, { type: 'box', size: [4.5, 0.1, 0.8], pos: [0, 0, 0], note: 'sill' }, ...(!opts.state || opts.state === 'closed' ? [{ type: 'box', size: [3.6, 2.82, 0.6], pos: [0, 0.1, 0], note: 'the teeth: solid while shut' }] : [])],
  notes: 'A doorway that is a paper mouth. Rows of card teeth and a set of fangs telescope down from behind the lintel and bite onto a lower jaw that jumps up out of the sill. The lock hanging in front is cross and red while enemies are left; when the room is clear it turns over to its smiling green side and rides up with the shutter. Both sides look the same. The frame is always solid, the teeth only while shut.',
};
