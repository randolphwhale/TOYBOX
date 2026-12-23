// Third round: shared surfaces for the signs, shops and scenery. The wood is painted like the approved Wooden Crate: every board has its own light edge,
// dark seam side and long soft grain, laid across the WHOLE width of the board, so a plank reads as a cut plank and never as brown clay.
import { THREE, V3, M, lathe, extrude, paint, rng, tint, css, mix, clamp } from '../worldkit.js';
export const OAK = 0xb0783e, PINE = 0xdea75f, WALNUT = 0x8a5230; // frame, board and dark timber of the approved crate family
const hue = (c, l, s = 0, h = 0) => css(tint(c, l, s, h)), COLS = 4, SIZE = 256, CW = 56, METRES = 1.6;
// Atlas: four different boards side by side (56 px each, the grain along V, 1.6 m a repeat), then a 32 px strip: lower half cut end grain, upper half plank edge.
export const woodTex = (c = PINE, { grain = 1, edge = 1 } = {}) => paint(`craftwood_${new THREE.Color(c).getHexString()}_${grain}_${edge}`, SIZE, SIZE, 0, (g, S) => {
  const r = rng(41), dark = (a) => css(tint(c, -0.3, 0.06, -0.025), a), light = (a) => css(tint(c, 0.2, 0.14, 0.018), a);
  const lens = (x, y, l, w, sway, col) => { for (const yy of [y - S, y, y + S]) { g.fillStyle = col; g.beginPath(); g.moveTo(x, yy); g.quadraticCurveTo(x + sway - w, yy + l * 0.45, x, yy + l); g.quadraticCurveTo(x + sway + w, yy + l * 0.55, x, yy); g.fill(); } };
  for (let i = 0; i < COLS; i++) {
    const x0 = i * CW; g.save(); g.beginPath(); g.rect(x0, 0, CW, S); g.clip();
    g.fillStyle = hue(c, [0, 0.025, -0.02, 0.012][i], 0, [0, 0.006, -0.006, 0.003][i]); g.fillRect(x0, 0, CW, S);
    for (let k = 0; k < 7; k++) { const x = x0 + 7 + (k + 0.5 + (r() - 0.5) * 0.6) * (CW - 14) / 7, l = 90 + r() * 120, y = r() * S, sw = (r() - 0.5) * 5; for (const [w, a] of [[4.4, 0.07], [2.8, 0.09], [1.4, 0.12]]) lens(x, y, l, w, sw, k % 2 ? light(a * grain) : dark(a * 1.25 * grain)); }
    if (i % 2) { const y = 60 + i * 34, x = x0 + CW * (i === 1 ? 0.36 : 0.62); for (const [rx, ry, a] of [[7, 13, 0.12], [4.6, 9, 0.16], [2.4, 5, 0.3]]) { g.fillStyle = dark(a * grain); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); } } // one soft knot on two of the four boards
    for (const [w, a] of [[8, 0.1], [4.5, 0.18], [2, 0.3]]) { g.fillStyle = light(a * edge); g.fillRect(x0, 0, w, S); g.fillStyle = dark(a * 0.85 * edge); g.fillRect(x0 + CW - w, 0, w, S); }
    g.restore();
  }
  const x0 = COLS * CW, w = S - x0; g.fillStyle = hue(c, 0.085, -0.04); g.fillRect(x0, 0, w, S / 2); // canvas top half = v above 0.5
  for (let k = 0; k < 4; k++) { g.strokeStyle = dark(0.2 * grain); g.lineWidth = 2; g.beginPath(); g.moveTo(x0 + 4 + k * 8, 0); g.lineTo(x0 + 5 + k * 8, S / 2); g.stroke(); }
  g.fillStyle = hue(c, 0.1, -0.05); g.fillRect(x0, S / 2, w, S / 2); g.lineWidth = 2.2; for (let k = 1; k < 5; k++) { g.strokeStyle = dark(0.3 * grain); g.beginPath(); g.ellipse(x0 + w / 2, S * 0.75, k * 3.4, k * 13, 0, 0, 7); g.stroke(); }
}, { repeat: true });
export const wood = (c = PINE, o = {}) => M(0xffffff, { tex: woodTex(c, o), glow: 0.1, rim: 0.12 });
// A sawn plank with narrow crisp chamfers (default 2 cm) and painted edges. Centred on the origin, length along `axis` ('x', 'y' or 'z'), broad face to +-Z
// (axis 'z': broad face to +-Y). col 0..3 picks the painted board, seed slides the grain. ends: [bottom, top] half-width factor; cut: extra rise of the top end at +x (slanted saw cut).
export function plank(len, wide, thick, { axis = 'y', bevel = 0.02, seed = 1, col = null, ends = [1, 1], cut = 0, bow = 0, rows = 1 } = {}) {
  const R = rng(seed * 131 + 7), c = col ?? (R() * COLS) | 0, off = R(), b = Math.min(bevel, wide * 0.3, thick * 0.3), P = [], N = [], T = [], L = len / 2, W = wide / 2, D = thick / 2;
  const U = (k) => (c * CW + 1.5 + clamp(k) * (CW - 3)) / SIZE, E = (k) => (COLS * CW + 2 + clamp(k) * (SIZE - COLS * CW - 4)) / SIZE;
  const bend = (x, y, z) => { const v = (y + L) / len, w = mix(ends[0], ends[1], v); return [x * w, y + cut * v * x / wide, z + bow * (1 - (2 * v - 1) ** 2)]; };
  const face = (q) => { const p = q.map((o) => V3(...bend(...o.p))), n = q.reduce((a, o) => a.add(V3(...o.n)), V3()), area = V3(); for (let i = 1; i < p.length - 1; i++) area.add(p[i].clone().sub(p[0]).cross(p[i + 1].clone().sub(p[0]))); const flip = area.dot(n) < 0; for (let i = 1; i < q.length - 1; i++) for (const k of flip ? [0, i + 1, i] : [0, i, i + 1]) { P.push(p[k].x, p[k].y, p[k].z); N.push(...V3(...q[k].n).normalize().toArray()); T.push(...q[k].t); } };
  // section: eight corners round the plank; flat faces keep flat normals, the chamfer blends between them
  const sec = [[W - b, D, 0, 1], [b - W, D, 0, 1], [-W, D - b, -1, 0], [-W, b - D, -1, 0], [b - W, -D, 0, -1], [W - b, -D, 0, -1], [W, b - D, 1, 0], [W, D - b, 1, 0]];
  const ys = [-L + b, ...Array.from({ length: rows - 1 }, (_, i) => -L + len * (i + 1) / rows), L - b], uOf = ([x, z, nx]) => (nx ? E(0.5 + z / thick) : U(0.5 + x / wide)), vOf = (y, side) => (side ? 0.52 + 0.46 * (y + L) / len : y / METRES + off);
  for (let i = 0; i < 8; i++) { const A = sec[i], B = sec[(i + 1) % 8], side = A[2] !== 0 && B[2] !== 0; for (let j = 0; j < ys.length - 1; j++) { const k = (q, y) => ({ p: [q[0], y, q[1]], n: [q[2], 0, q[3]], t: side ? [uOf(q), vOf(y, true)] : [U(0.5 + q[0] / wide), vOf(y)] }); face([k(A, ys[j]), k(B, ys[j]), k(B, ys[j + 1]), k(A, ys[j + 1])]); } }
  for (const s of [-1, 1]) { const inn = (q) => [q[0] - Math.sign(q[0]) * b, q[1] - Math.sign(q[1]) * b * (q[2] ? 0 : 1)], y0 = s * (L - b), y1 = s * L, top = sec.map((q) => { const [x, z] = inn(q); return { p: [x, y1, z], n: [0, s, 0], t: [E(0.5 + z / thick), 0.03 + 0.44 * (0.5 + x / wide)] }; });
    face(top); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, k = (q) => ({ p: [q[0], y0, q[1]], n: [q[2], 0, q[3]], t: [U(0.5 + q[0] / wide), vOf(y0)] }); face([k(sec[i]), k(sec[j]), { ...top[j], t: [U(0.5 + sec[j][0] / wide), vOf(y1)] }, { ...top[i], t: [U(0.5 + sec[i][0] / wide), vOf(y1)] }]); } }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(T, 2));
  if (axis === 'x') g.rotateZ(-Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2); return g;
}
// Numerals are plain sans serif, and w's "1" is one straight bar: no flag at the top, no foot. Outline for extrude(), h high, centred.
export const onePts = (h = 0.6, w = h * 0.27) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
// Metals with a clear painted reflection. Keep edges narrow and crisp so the reflection breaks on them.
export const goldMetal = () => M(0xffc02e, { kind: 'metal', reflect: 0.42, glow: 0.12 }), iron = (c = 0x5a6683) => M(c, { kind: 'metal', reflect: 0.34, glow: 0.06 }), enamel = (c) => M(c, { kind: 'gloss', reflect: 0.14, glow: 0.06 });
// The approved coin: a thick rounded yellow rim that shines, a deeper golden field and one pale straight bar for the 1. Faces +-Z, centred. o goes to m.add.
export function coin(m, R, o = {}, { seg = 18, both = true } = {}) {
  const D = R * 0.17, at = { ao: false, ...o }, half = [[0, D * 0.5, 0], [R * 0.7, D * 0.5, 0], [R * 0.76, D * 0.92, R * 0.03], [R * 0.9, D, R * 0.06], [R, D * 0.55, R * 0.08]], back = both ? half.map(([r, y, f]) => [r, -y, f]) : [[0, -D, 0], [R * 0.9, -D, R * 0.06], [R, -D * 0.55, R * 0.08]];
  const g = lathe([...back, ...half.slice().reverse()], { seg, fillet: 0, steps: 2, cos: 0.6 }), P = g.attributes.position; // the field is a deeper gold than the rim
  const c = new Float32Array(P.count * 3).fill(1), f = new THREE.Color(0xffdaff); for (let i = 0; i < P.count; i++) if (Math.hypot(P.getX(i), P.getZ(i)) < R * 0.71 && (both || P.getY(i) > 0)) c.set([f.r, f.g, f.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); m.add(g.rotateX(Math.PI / 2), M(0xffd31a, { kind: 'gloss', reflect: 0.12, glow: 0.16 }), at);
  for (const s of both ? [1, -1] : [1]) m.add(extrude(onePts(R * 0.92, R * 0.27), D * 0.5, { bevel: R * 0.03, round: R * 0.02, steps: 1, bseg: 1 }).translate(0, 0, s * D * 0.7), M(0xfff07a, { kind: 'gloss', reflect: 0.06, glow: 0.25 }), { ...at, shadow: false });
}
