// Third round, calmer. Two square posts on plain stone feet carry one beam. A gold drum turns round the middle of the beam and holds a steel
// rod and a big red mallet, with a gold band at each end and a white emblem on both striking faces.
import { THREE, Model, TAU, paint, rng, mix, clamp, wrapDraw, M } from '../worldkit.js';
const PIVOT = 4.8, LEN = 3.3, AMP = 65, PERIOD = 2.6, NOD = 5;  // the game's numbers: metres, metres, degrees, seconds
const POST = 1.8, HALF = 0.92, R = 0.87, BEAM = 0.27;            // post centre, half length and radius of the mallet, half thickness of the beam
const WOOD = '#c08547', STONE = '#a7a3b4', RED = '#e6322e', GOLD = '#ffc020', STEEL = '#c3cddf', WHITE = '#fffaf0';
const SIDE = [0, 0, Math.PI / 2], ALONG = [Math.PI / 2, 0, 0], F32 = THREE.Float32BufferAttribute;

// ---------- the crate's wood, 256 px = 2 m along the grain: two board strips, a strip for the worn edges, and end grain.
// Stored relative to the main colour (texture x material x GAIN), so the material alone recolours it and edges can still be lighter
const GAIN = 3, ROW = [[2, 74], [82, 154]], EDGE = 165, END = [2, 178, 74];
const woodTex = () => paint('swingWood4', 256, 256, 0, (g, w) => {
  const m = new THREE.Color(WOOD), c = (hex, a = 1) => { const q = new THREE.Color(hex); q.setRGB(...['r', 'g', 'b'].map((k) => clamp(q[k] / (m[k] * GAIN)))); const n = q.getHex(); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
  const r = rng(12), DARK = '#6b3a17', LIGHT = '#ffdf9c'; g.fillStyle = c(WOOD); g.fillRect(0, 0, w, 256);
  for (const [y0, y1] of ROW) for (let i = 0; i < 4; i++) { // long soft lenses, light and dark by turns
    const y = y0 + (y1 - y0) * (i + 0.5) / 4, x = r() * w, l = 75 + r() * 40, b = (r() - 0.5) * 5;
    for (const [k, a] of [[8, 0.07], [5, 0.08], [2.5, 0.09]]) wrapDraw(g, w, 999, () => { g.fillStyle = c(i % 2 ? LIGHT : DARK, a); g.beginPath(); g.moveTo(x - l, y); g.quadraticCurveTo(x, y + b - k, x + l, y); g.quadraticCurveTo(x, y + b + k, x - l, y); g.fill(); });
  }
  g.fillStyle = c('#d79c58'); g.fillRect(0, EDGE - 7, w, 14);
  const [x, y, s] = END; g.fillStyle = c('#cf9550'); g.fillRect(0, y - 4, s + 8, s + 8); g.strokeStyle = c(DARK, 0.2); g.lineWidth = 3.5; for (const k of [0.13, 0.27, 0.41]) { g.beginPath(); g.arc(x + s * 0.5, y + s * 0.5, s * k, 0, 7); g.stroke(); }
});
const LIFT = 1.25; // keeps the gold clean on the shaded side
let MAT; // solid: one white gloss, coloured in the vertices, for the gold, the steel and the emblem
const mats = () => (MAT ||= { wood: M(WOOD, { tex: woodTex(), rim: 0.12, glow: 0.75 }), stone: M(STONE, { rim: 0.12 }), red: M(RED, { kind: 'gloss', reflect: 0.03, rim: 0.12, glow: 0.12 }), solid: M('#ffffff', { kind: 'gloss', reflect: 0.02, rim: 0.12 }) });

// ---------- a sawn block standing on y = 0: half sizes at the foot and the top, flat faces, narrow flat chamfers. row: which board strip the wood starts on
function block(h, [x0, z0], [x1, z1], c, row = -1) {
  const P = [], U = [], ys = [0, c, h - c, h], px = (a, b) => [a / 256, 1 - b / 256];
  const put = (p, u) => { for (const i of p.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) { P.push(...p[i]); U.push(...u[i]); } };
  const ring = (y, e) => { const t = y / h, x = mix(x0, x1, t) - e, z = mix(z0, z1, t) - e, d = e ? 0 : c; return [[-x + d, y, z], [x - d, y, z], [x, y, z - d], [x, y, -z + d], [x - d, y, -z], [-x + d, y, -z], [-x, y, -z + d], [-x, y, z - d]]; };
  const rings = [ring(0, c), ring(c, 0), ring(h - c, 0), ring(h, c)], s = (y) => (y / 2 + Math.max(row, 0) * 0.37) * 256;
  for (let j = 0; j < 3; j++) for (let k = 0; k < 8; k++) {
    const n = (k + 1) % 8, p = [rings[j][k], rings[j][n], rings[j + 1][n], rings[j + 1][k]], [r0, r1] = ROW[((k >> 1) + Math.max(row, 0)) % 2], face = j === 1 && k % 2 === 0;
    if (k % 2 && j !== 1) { const q = j ? [p[0], p[1], p[2]] : [p[0], p[2], p[3]]; put(q, q.map((v) => px(s(v[1]), EDGE))); continue; }
    put(p, face ? [px(s(ys[j]), r0), px(s(ys[j]), r1), px(s(ys[j + 1]), r1), px(s(ys[j + 1]), r0)] : p.map((v) => px(s(v[1]), EDGE)));
  }
  for (const top of [false, true]) { const q = [0, 2, 4, 6].map((k) => rings[top ? 3 : 0][k]); if (!top) q.reverse(); put(q, q.map(([x, , z]) => px(END[0] + END[2] * (0.5 + x / x1 / 2), END[1] + END[2] * (0.5 + z / z1 / 2)))); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new F32(P, 3)); g.setAttribute('uv', new F32(U, 2)); g.computeVertexNormals(); return g;
}
// ---------- a turned part round Y from [radius, y] points: smooth round the axis, crisp at every step of the profile
function turned(prof, seg) {
  const P = [], N = [];
  for (let k = 0; k < prof.length - 1; k++) {
    const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], l = Math.hypot(r1 - r0, y1 - y0), nr = (y1 - y0) / l, ny = (r0 - r1) / l, at = (r, y, i) => { const a = i / seg * TAU, s = Math.sin(a), c = Math.cos(a); P.push(s * r, y, c * r); N.push(s * nr, ny, c * nr); };
    for (let i = 0; i < seg; i++) { if (r0) { at(r0, y0, i); at(r0, y0, i + 1); at(r1, y1, i + 1); } if (r1) { at(r0, y0, i); at(r1, y1, i + 1); at(r1, y1, i); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new F32(P, 3)); g.setAttribute('normal', new F32(N, 3)); g.setAttribute('uv', new F32(P.length / 3 * 2, 2)); return g;
}

function build() {
  const m = new Model(), T = mats(), arm = m.node('arm', [0, PIVOT, 0]), head = m.node('head', [0, -LEN, 0], arm);
  for (const s of [1, -1]) {
    m.add(block(0.34, [0.45, 0.58], [0.4, 0.53], 0.05), T.stone, { p: [s * POST, 0, 0] });
    m.add(block(PIVOT - BEAM - 0.3, [0.27, 0.36], [0.23, 0.25], 0.035, s > 0 ? 0 : 1), T.wood, { p: [s * POST, 0.32, 0], shade: GAIN });
    // the mallet's ends: a gold band, a red face a little inside it, a white emblem
    const q = { in: head, r: [s * Math.PI / 2, 0, 0] };
    m.add(turned([[0.76, 0.64], [R, 0.64], [R, 0.87], [R - 0.05, HALF], [0.7, HALF], [0.7, 0.87]], 20), T.solid, { ...q, tone: GOLD, shade: LIFT });
    m.add(turned([[0.7, 0.87], [0, 0.87]], 20), T.red, q);
    m.add(turned([[0.49, 0.86], [0.47, 0.905], [0, 0.905]], 5).translate(0, 0, -0.05).rotateY(s > 0 ? 0 : Math.PI), T.solid, { ...q, tone: WHITE, shade: 1.55, ao: false });
  }
  m.add(block(4.5, [BEAM, BEAM], [BEAM, BEAM], 0.04, 1), T.wood, { p: [2.25, PIVOT, 0], r: SIDE, shade: GAIN });
  m.add(turned([[BEAM, -0.3], [0.38, -0.3], [0.43, -0.25], [0.43, 0.25], [0.38, 0.3], [BEAM, 0.3]], 14), T.solid, { in: arm, r: SIDE, tone: GOLD, shade: LIFT });
  m.add(block(LEN - 0.9, [0.11, 0.11], [0.11, 0.11], 0.03), T.solid, { in: arm, p: [0, -LEN + 0.6, 0], tone: STEEL, shade: 1.45 });
  m.add(turned([[0.79, -0.65], [0.79, 0.65]], 20), T.red, { in: head, r: ALONG });
  return m.done({ ao: 0.3 });
}
export default {
  id: 'swing_hammer', label: 'Swing Hammer', family: 'Hazards', size: [4.2, 5.2, 1], build,
  // opts.angle (degrees), opts.period and opts.phase (seconds), like the old piece
  // The arm is the game's own sine, exactly. The mallet nods on its rod by up to NOD degrees, a moment behind: it tips on past the end of
  // each swing and settles as it falls. It turns about its own centre, the centre of the hit shape too, so its rim is never more than 8 cm from that shape
  animate(g, t, { angle = AMP, period = PERIOD, phase = 0 } = {}) {
    const w = (t + phase) / period * TAU, k = Math.PI / 180, arm = g.getObjectByName('arm'), head = g.getObjectByName('head');
    arm.rotation.x = angle * k * Math.sin(w); if (head) head.rotation.x = NOD * k * Math.min(1, angle / AMP) * Math.sin(w - 0.5);
  },
  variants: [{ label: 'Normal', opts: {} }],
  palette: [{ key: 'mallet', label: 'Mallet', design: RED, shades: [] }, { key: 'wood', label: 'Timber', design: WOOD, shades: [] }, { key: 'brass', label: 'Bands and hub', design: GOLD, shades: [] }, { key: 'stone', label: 'Stone feet', design: STONE, shades: [] }],
  hitbox: [...[-1, 1].flatMap((s) => [{ type: 'box', size: [0.88, 0.34, 1.14], pos: [s * POST, 0, 0], note: 'stone foot' }, { type: 'box', size: [0.52, 4.19, 0.64], pos: [s * POST, 0.34, 0], note: 'post' }]), { type: 'box', size: [4.5, 0.54, 0.54], pos: [0, PIVOT - BEAM, 0], note: 'beam' },
    { type: 'cylinder', size: [R, 2 * HALF], pos: [0, PIVOT - LEN, -HALF], rot: ALONG, hurts: true, node: 'arm', note: 'mallet head: knocks Lad away, moves with the arm (shown at rest)' }],
  blurb: 'A giant red mallet swings from a plain timber gallows and knocks you back. The gold bands, steel rod, gold hub, stone feet and white emblem of the old one are here.',
  notes: 'The mallet hangs from a gold hub on the beam and nods a little at the end of each swing. The timing, reach and lane width are the old ones. The posts, feet and beam are solid, and the mallet knocks Lad away. Gold, steel and the white emblem share one white material and take their colour from the vertices.',
};
