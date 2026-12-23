import { THREE, Model, M, V3, lathe, tube, smooth, mergeGeos, mix, clamp, sstep, TAU, rng } from '../worldkit.js';
import { WOOD, rgba, atlas, grain, timber, innerShade, vgrad, lay } from './_furniture_paint.js';
// Third round: a joiner's table. Four boards held flat by a breadboard end at each side; the four square legs lean out, taper to the
// foot, and their wedged ends come up through the breadboards, so the joint can be read from above. Arched apron set back underneath.
const W = 1.5, H = 0.78, D = 1;
const HX = 0.739, HZ = 0.5, BB = 0.2, T = 0.09; // top: half length, half depth, breadboard width, thickness
const PZ = HZ - 0.011; // the boards stop a finger short of the breadboard ends
const LEG = { x: 0.634, z: 0.39, fx: 0.673, fz: 0.433, w: 0.14, f: 0.1 }; // centre at the top, at the foot; width at the top, at the foot
const RW = 0.2, CY = H + 0.006, DROP = 0.2; // runner: half width, height of its face, how far it hangs
const BLUE = '#6db4e6', RED = '#d9443c', GLAZE = '#2f62b8';

// ------------------------------------------------------------------ colour
const hex = (c) => '#' + new THREE.Color(c).getHexString();
const hsl = (c) => new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace);
const move = (c, dl, ds = 0, dh = 0) => { const q = hsl(c); return hex(new THREE.Color().setHSL((q.h + dh + 1) % 1, clamp(q.s + ds), clamp(q.l + dl), THREE.SRGBColorSpace)); };
function woods(base) { // the family wood, or the same set of tones moved to a maker's colour
  if (!base) return WOOD; const a = hsl(WOOD.panel.base), b = hsl(base), o = {};
  for (const [k, set] of Object.entries(WOOD)) { o[k] = {}; for (const [n, c] of Object.entries(set)) { const q = hsl(c), up = q.l > a.l; o[k][n] = hex(new THREE.Color().setHSL((q.h - a.h + b.h + 1) % 1, clamp(q.s * b.s / a.s), up ? 1 - (1 - q.l) * (1 - b.l) / (1 - a.l) : q.l * b.l / a.l, THREE.SRGBColorSpace)); } }
  return o;
}

// ------------------------------------------------------------------ the picture (512 x 512; the top gets most of it)
const S = 512, R = {
  top: [0, 0, 504, 340], under: [0, 344, 126, 168], leg: [130, 344, 166, 30], leg2: [130, 376, 166, 30], apron: [130, 408, 166, 30], edge: [130, 440, 166, 16], bbedge: [130, 458, 166, 16], batten: [130, 476, 166, 18],
  end: [130, 496, 60, 16], cloth: [300, 344, 212, 104], back: [300, 450, 60, 24], fringe: [300, 476, 20, 36], vase: [364, 450, 64, 62], petal: [432, 450, 34, 40], eye: [470, 450, 20, 20], leaf: [470, 474, 40, 18], stem: [432, 494, 34, 16], dark: [322, 476, 38, 36],
};
const px = (x) => (x + HX) / (2 * HX) * R.top[2], pz = (z) => (z + HZ) / (2 * HZ) * R.top[3], K = R.top[3] / (2 * HZ); // metres on the top -> pixels
function figure(g, x, y, w, h, wood, seed) { // the pointed arches of a flat-sawn board
  const r = rng(seed), cx = x + w * (0.2 + r() * 0.5), cy = y + h * (0.42 + r() * 0.16), L = w * (0.3 + r() * 0.2), dir = r() < 0.5 ? -1 : 1;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.lineCap = 'round';
  for (let i = 0; i < 4; i++) { const a = h * (0.09 + i * 0.105), tip = cx - dir * (L * (0.35 + i * 0.16)); g.strokeStyle = rgba(wood.dark, 0.2 - i * 0.025); g.lineWidth = 1.7; g.beginPath(); g.moveTo(cx + dir * w, cy - a * 1.5); g.bezierCurveTo(cx + dir * L * 0.4, cy - a, tip, cy - a * 0.75, tip, cy); g.bezierCurveTo(tip, cy + a * 0.75, cx + dir * L * 0.4, cy + a, cx + dir * w, cy + a * 1.5); g.stroke(); }
  g.restore();
}
function gap(g, x0, y0, x1, y1, wood) { // where two boards meet: soft shade, a fine dark line, a lit lip each side
  const v = x0 === x1, q = (o, w, c) => { g.fillStyle = c; v ? g.fillRect(x0 + o, y0, w, y1 - y0) : g.fillRect(x0, y0 + o, x1 - x0, w); };
  q(-4, 8, rgba(wood.dark, 0.12)); q(-2.5, 5, rgba(wood.dark, 0.16)); q(-3, 1.5, rgba(wood.light, 0.5)); q(1.5, 1.5, rgba(wood.light, 0.5)); q(-1.4, 2.8, rgba(wood.dark, 0.95));
}
function paintAll(g, w, runner, cloth, glaze) {
  const { panel, frame, deep } = w; g.fillStyle = panel.base; g.fillRect(0, 0, S, S);
  // top: four boards of different widths, each its own piece of tree
  const L = px(-HX + BB), Q = px(HX - BB), rows = [0, 0.24, 0.52, 0.765, 1], tone = [0.16, -0.22, -0.02, 0.24], NB = 4;
  for (let i = 0; i < NB; i++) { const y = rows[i] * 340, h = (rows[i + 1] - rows[i]) * 340; g.fillStyle = panel.base; g.fillRect(L, y, Q - L, h); g.fillStyle = rgba(tone[i] > 0 ? panel.light : panel.dark, Math.abs(tone[i])); g.fillRect(L, y, Q - L, h);
    grain(g, L, y, Q - L, h, { wood: panel, n: 7, seed: 21 + i, k: 1.15 }); figure(g, L, y, Q - L, h, panel, 5 + i * 7); }
  for (let i = 1; i < NB; i++) gap(g, L, Math.round(rows[i] * 340), Q, Math.round(rows[i] * 340), panel);
  for (const s of [0, 1]) { // breadboard ends, the leg ends standing in them
    const x = s ? Q : 0, bw = s ? 504 - Q : L; timber(g, x, 0, bw, 340, { wood: frame, along: 'y', n: 9, seed: 41 + s, k: 1.7, edge: 0 });
    for (const z of [-LEG.z, LEG.z]) { const c = LEG.w * K / 2, X = px(s ? LEG.x : -LEG.x), Y = pz(z);
      g.fillStyle = rgba(frame.dark, 0.25); g.fillRect(X - c - 2.5, Y - c - 2.5, c * 2 + 5, c * 2 + 5); g.fillStyle = frame.dark; g.fillRect(X - c - 0.8, Y - c - 0.8, c * 2 + 1.6, c * 2 + 1.6); g.save(); g.beginPath(); g.rect(X - c + 0.8, Y - c + 0.8, c * 2 - 1.6, c * 2 - 1.6); g.clip(); g.fillStyle = panel.base; g.fillRect(X - c, Y - c, c * 2, c * 2);
      g.lineWidth = 1.6; for (let i = 1; i < 9; i++) { g.strokeStyle = rgba(panel.dark, 0.3); g.beginPath(); g.arc(X - c * 1.5 * (s ? -1 : 1), Y + c * 1.7 * Math.sign(z), i * 7.6, 0, TAU); g.stroke(); }
      g.fillStyle = frame.dark; g.beginPath(); g.rect(X - c, Y - 5, c * 2, 10); g.fill(); g.fillStyle = panel.light; g.fillRect(X - c, Y - 3, c * 2, 6); // the wedge
      g.restore(); g.fillStyle = rgba(panel.light, 0.55); g.fillRect(X - c + 0.8, Y - c + 0.8, c * 2 - 1.6, 1.4); g.fillRect(X - c + 0.8, Y - c + 0.8, 1.4, c * 2 - 1.6); }
    gap(g, x + (s ? 0 : bw), 0, x + (s ? 0 : bw), 340, frame);
  }
  g.fillStyle = rgba(panel.light, 0.5); g.fillRect(0, 0, 504, 3); g.fillRect(0, 337, 504, 3); g.fillRect(0, 0, 3, 340); g.fillRect(501, 0, 3, 340); // worn, lit rim
  if (runner) for (const s of [-1, 1]) { const y = pz(s * RW), q = g.createLinearGradient(0, y - s * 2, 0, y + s * 9); q.addColorStop(0, rgba(panel.dark, 0.5)); q.addColorStop(1, rgba(panel.dark, 0)); g.fillStyle = q; g.fillRect(0, Math.min(y - s * 2, y + s * 9), 504, 11); } // the cloth's own shadow
  // underneath: the same boards unpolished, in the shade of the apron
  { const [x, y, W0, H0] = R.under; for (let i = 0; i < NB; i++) timber(g, x, y + rows[i] * H0, W0, (rows[i + 1] - rows[i]) * H0 + 1, { wood: frame, seed: 60 + i, n: 4, k: 1.2, edge: 0.08 }); for (let i = 1; i < NB; i++) { g.fillStyle = rgba(deep.dark, 0.9); g.fillRect(x, y + rows[i] * H0 - 1, W0, 2); } const b = BB / HX * W0; timber(g, x + W0 - b, y, b, H0, { wood: frame, along: 'y', seed: 66, n: 4, edge: 0 }); g.fillStyle = rgba(deep.dark, 0.8); g.fillRect(x + W0 - b - 1, y, 2, H0); innerShade(g, x, y, W0 - b, H0, { sides: 'tb', size: 34, color: '#4a1c14', a: 0.55 }); }
  // members: grain along x, light worn edges painted where the chamfers are
  const bar = (k, wood, seed, n) => { const [x, y, W0, H0] = R[k], e = H0 * 0.13; timber(g, x, y, W0, H0, { wood, seed, n, k: n > 3 ? 1.15 : 1.4, edge: 0 }); g.fillStyle = rgba(wood.light, 0.42); g.fillRect(x, y, W0, e); g.fillRect(x, y + H0 - e, W0, e); };
  bar('leg', frame, 71, 4); bar('leg2', frame, 72, 4); bar('apron', frame, 73, 4); bar('edge', panel, 74, 3); bar('bbedge', frame, 75, 3); bar('batten', panel, 76, 3);
  for (const k of ['leg', 'leg2']) { const [x, y, W0, H0] = R[k]; for (const [a, b, c, s] of [[1, 0.72, '#4a1c14', 0.62], [0, 0.12, '#4a1c14', 0.3]]) { const q = g.createLinearGradient(x + a * W0, 0, x + b * W0, 0); q.addColorStop(0, rgba(c, s)); q.addColorStop(1, rgba(c, 0)); g.fillStyle = q; g.fillRect(x, y, W0, H0); } } // u = 0 foot, 1 top
  innerShade(g, ...R.apron, { sides: 't', size: 17, color: '#4a1c14', a: 0.62 }); innerShade(g, ...R.apron, { sides: 'lr', size: 9, color: '#4a1c14', a: 0.4 });
  innerShade(g, ...R.edge, { sides: 'b', size: 9, color: panel.dark, a: 0.45 }); innerShade(g, ...R.bbedge, { sides: 'b', size: 9, color: frame.dark, a: 0.45 });
  { const [x, y, W0, H0] = R.end; g.fillStyle = frame.base; g.fillRect(x, y, W0, H0); g.save(); g.beginPath(); g.rect(x, y, W0, H0); g.clip(); g.strokeStyle = rgba(frame.dark, 0.24); g.lineWidth = 1.7; for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(x + W0 * 0.45, y + 34, 12 + i * 4, 0, TAU); g.stroke(); } g.restore(); g.fillStyle = rgba(frame.light, 0.3); g.fillRect(x, y, W0, 2); }
  // linen runner (half its length: left = middle of the table, right = hem). Shaded by hue: lighter towards sky, darker towards violet
  if (runner) { const lo = move(cloth, -0.17, 0.02, 0.03), hi = move(cloth, 0.13, 0.05, -0.012), cream = '#fff3d8', creamLo = '#d9b98c', [x, y, W0, H0] = R.cloth;
    const e = x + W0, dia = (cx, cy, a, b) => { g.beginPath(); g.moveTo(cx - a, cy); g.lineTo(cx, cy - b); g.lineTo(cx + a, cy); g.lineTo(cx, cy + b); g.fill(); };
    g.save(); g.beginPath(); g.rect(x, y, W0, H0); g.clip(); g.fillStyle = cloth; g.fillRect(x, y, W0, H0);
    g.fillStyle = rgba(lo, 0.17); for (let j = 0; j < H0; j += 4) g.fillRect(x, y + j, W0, 2); g.fillStyle = rgba(hi, 0.32); for (let i = x; i < e; i += 4) g.fillRect(i, y, 2, H0); // weave
    g.fillStyle = cream; g.fillRect(x + cu(0.625) * W0 - 3, y, 6, H0); // one plain bar on the table; the woven diamonds hang
    for (const c of [e - 53, e - 11]) g.fillRect(c, y, 4, H0); for (let i = 0; i < 3; i++) { const cy = y + H0 / 2 + (i - 1) * 27; g.fillStyle = cream; dia(e - 30, cy, 15, 12.5); g.fillStyle = cloth; dia(e - 30, cy, 6, 5); }
    g.fillStyle = cream; for (const j of [5, H0 - 11]) g.fillRect(x, y + j, W0, 6); g.fillStyle = rgba(lo, 0.5); for (const j of [11, H0 - 12]) g.fillRect(x, y + j, W0, 1); g.fillStyle = lo; g.fillRect(e - 4, y, 4, H0); // border stripes, stitched hem
    const d0 = cu(HALF - DROP) * W0; for (let j = 0; j < H0; j++) { const k = fold((j + 0.5) / H0 * 2 - 1), q = g.createLinearGradient(x + d0, 0, e, 0), c = k > 0 ? hi : lo, a = Math.abs(k) * (k > 0 ? 0.36 : 0.5); q.addColorStop(0, rgba(c, 0)); q.addColorStop(0.55, rgba(c, a)); q.addColorStop(1, rgba(c, a)); g.fillStyle = q; g.fillRect(x + d0, y + j, W0 - d0, 1.05); } // folds, painted where the mesh folds
    g.fillStyle = rgba(hi, 0.4); g.fillRect(x + d0 - 5, y, 5, H0); g.restore();
    g.fillStyle = lo; g.fillRect(...R.back); innerShade(g, ...R.back, { sides: 't', size: 14, color: move(cloth, -0.32, 0, 0.05), a: 0.6 });
    vgrad(g, ...R.fringe, [[0, creamLo], [0.25, cream], [1, '#f1d9ac']]); g.fillStyle = rgba('#a8713f', 0.35); for (let i = 3; i < 20; i += 6) g.fillRect(R.fringe[0] + i, R.fringe[1] + 10, 1.6, 26); }
  // glazed vase, daisy
  { const [x, y, W0, H0] = R.vase, dk = move(glaze, -0.14, 0, 0.03), lt = move(glaze, 0.16, 0, -0.02); vgrad(g, x, y, W0, H0, [[0, lt], [0.3, glaze], [0.75, glaze], [1, dk]]); g.fillStyle = '#fff3d8'; g.fillRect(x, y + H0 * 0.44, W0, 9); g.fillRect(x, y, W0, 4); g.fillStyle = rgba(dk, 0.35); g.fillRect(x, y + H0 * 0.44 + 9, W0, 2); }
  { const [x, y, W0, H0] = R.petal; vgrad(g, x, y, W0, H0, [[0, '#ffffff'], [0.55, '#fffaf0'], [1, '#f3c88e']]); g.fillStyle = rgba('#c98a6a', 0.35); g.fillRect(x + W0 / 2 - 1, y + H0 * 0.35, 2, H0 * 0.65); }
  { const [x, y, W0, H0] = R.eye, q = g.createRadialGradient(x + 10, y + 10, 1, x + 10, y + 10, 11); q.addColorStop(0, '#ffdc3a'); q.addColorStop(0.65, '#ffc21c'); q.addColorStop(1, '#d97a10'); g.fillStyle = q; g.fillRect(x, y, W0, H0); }
  { const [x, y, W0, H0] = R.leaf; vgrad(g, x, y, W0, H0, [[0, '#74cc42'], [0.48, '#52b340'], [0.52, '#93dc55'], [1, '#66bf3e']]); }
  vgrad(g, ...R.stem, [[0, '#5cb43c'], [1, '#2f8640']]); g.fillStyle = '#1c2a5c'; g.fillRect(...R.dark);
}

// ------------------------------------------------------------------ geometry
// A square member with narrow chamfers: horizontal sections [y, w, d, chamfer, cx, cz] bottom to top; corners stay crisp.
// side(k, y, a, i): uv in pixels for side k (0 front, 1 right, 2 back, 3 left; .5 = the chamfer after it), a = 0..1 across. cap(x, z, top): uv for the ends.
function member(sec, side, cap, skip) {
  const P = [], U = [], ring = ([y, w, d, c, cx = 0, cz = 0]) => { const a = w / 2, b = d / 2; return [[-a + c, b], [a - c, b], [a, b - c], [a, -b + c], [a - c, -b], [-a + c, -b], [-a, -b + c], [-a, b - c]].map(([x, z]) => V3(cx + x, y, cz + z)); };
  const put = (v, u) => { P.push(v.x, v.y, v.z); U.push(u[0] / S, 1 - u[1] / S); }, G = sec.map(ring);
  for (let j = 0; j < G.length - 1; j++) for (let i = 0; i < 8; i++) { if (i / 2 === skip) continue; const n = (i + 1) % 8, k = i / 2, q = [[G[j][i], 0, j], [G[j][n], 1, j], [G[j + 1][n], 1, j + 1], [G[j + 1][i], 0, j + 1]]; for (const m of [0, 1, 2, 0, 2, 3]) put(q[m][0], side(k, q[m][0], q[m][1], q[m][2])); }
  for (const [r, top] of [[G[0], false], [G[G.length - 1], true]]) if (cap && cap(r[0], top)) for (let i = 1; i < 7; i++) for (const m of top ? [0, i, i + 1] : [0, i + 1, i]) put(r[m], cap(r[m], top));
  return geo(P, U, 0.92);
}
const geo = (P, U, cos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return smooth(g, cos); };
const at = ([x, y, w, h], u, v) => [x + 1 + clamp(u) * (w - 2), y + 1 + clamp(v) * (h - 2)];
const onTop = (p) => at(R.top, (p.x + HX) / (2 * HX), (p.z + HZ) / (2 * HZ)), IN = 1 - BB / HX, // the boards' share of the underside picture
  onUnder = (p, cx) => at(R.under, cx ? IN + (1 - IN) * clamp((Math.abs(p.x) - HX + BB) / BB, 0.05, 1) : IN * 0.99 * clamp(p.x / (HX - BB) / 2 + 0.5), (p.z + HZ) / (2 * HZ));
// the top. Edge: tight chamfer above, long under-bevel below that keeps a thick top light. Boards and breadboards butt flat against each other.
const LIP = 0.008, UB = 0.024, FACE = H - T * 0.66, X0 = HX - BB;
function boards() { // one profile run along the table; its ends are buried in the breadboards
  const P = [], U = [], prof = [[PZ - UB, H - T], [PZ, FACE], [PZ, H - LIP], [PZ - LIP, H]], put = (x, z, y, u) => { P.push(x, y, z); U.push(u[0] / S, 1 - u[1] / S); }, quad = (q) => { for (const i of [0, 1, 2, 0, 2, 3]) put(...q[i]); };
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const c = ([z, y], x) => [x, z * s, y, i === 2 ? onTop(V3(x, y, z * s)) : at(R.edge, x / X0 / 2 + 0.5, (H - y) / T)], [a, b] = [prof[i], prof[i + 1]]; quad([c(a, -X0 * s), c(a, X0 * s), c(b, X0 * s), c(b, -X0 * s)]); }
  const flat = (y, z, up) => { const c = (x, q) => [x, q, y, up ? onTop(V3(x, y, q)) : onUnder(V3(x, y, q), 0)]; quad(up ? [c(-X0, z), c(X0, z), c(X0, -z), c(-X0, -z)] : [c(-X0, -z), c(X0, -z), c(X0, z), c(-X0, z)]); }; flat(H, PZ - LIP, true); flat(H - T, PZ - UB, false);
  return geo(P, U, 0.92);
}
function proud(sx) { // the breadboard's inner side: only the finger's width that stands proud of the boards is ever seen
  const P = [], U = [], prof = [[HZ - UB, H - T], [HZ, FACE], [HZ, H - LIP], [HZ - LIP, H]];
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const [a, b] = [prof[i], prof[i + 1]], q = [[a[0], a[1]], [b[0], b[1]], [b[0] - HZ + PZ, b[1]], [a[0] - HZ + PZ, a[1]]]; for (const m of s * sx > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { const o = at(R.bbedge, q[m][0] * s + 0.5, (H - q[m][1]) / T); P.push(sx * X0, q[m][1], q[m][0] * s); U.push(o[0] / S, 1 - o[1] / S); } }
  return geo(P, U, 0.92);
}
function breadboard(sx) {
  const q = (y, b) => [y, BB - b, D - 2 * b, 0.004, sx * (X0 + (BB - b) / 2)], side = (up) => (k, p) => (up ? onTop(p) : k % 2 === 1 ? at(R.bbedge, p.z + 0.5, (H - p.y) / T) : at(R.end, (Math.abs(p.x) - X0) / BB, (H - p.y) / T));
  return [member([q(H - T, UB), q(FACE, 0), q(H - LIP, 0)], side(false), (p, top) => (top ? null : onUnder(p, 1)), sx > 0 ? 3 : 1), member([q(H - LIP, 0), q(H, LIP)], side(true), (p, top) => (top ? onTop(p) : null), sx > 0 ? 3 : 1), proud(sx)];
}
function leg(sx, sz) {
  const { x, z, fx, fz, w, f } = LEG, c = (y) => { const t = 1 - y / H; return [sx * mix(x, fx, t), sz * mix(z, fz, t)]; }, y1 = H - 0.23, top = H - T + 0.004;
  return member([[0, f, f, 0.011, ...c(0)], [y1, w, w, 0.014, ...c(y1)], [top, w, w, 0.014, ...c(top)]],
    (k, p, a) => { const e = k % 1 !== 0; return at(Math.floor(k) % 2 ? R.leg2 : R.leg, p.y / top, e ? (a ? 0 : 0.13) * 0.8 : mix(0.13, 0.87, a)); }, (p, t) => (t ? null : at(R.end, 0.5 + (p.x - sx * fx) * 5, 0.5 + (p.z - sz * fz) * 5)));
}
// apron board between two legs: straight shoulders, one long shallow arch cut in the lower edge
function apron(len, turn, off) {
  const h = 0.142, up = H - T + 0.002, th = 0.032, N = 8, P = [], U = [], at0 = len / 2, sh = at0 - 0.115;
  const X = [-at0, ...Array.from({ length: N + 1 }, (_, i) => sh * Math.sin((i / N - 0.5) * Math.PI)), at0], Y = X.map((x) => up - h + (Math.abs(x) >= sh - 1e-6 ? 0 : 0.072 * (1 - Math.abs(x / sh) ** 2.4)));
  const put = (x, y, z, u, v) => { const q = turn ? [z, y, -x] : [x, y, z], o = at(R.apron, u, v); P.push(...q); U.push(o[0] / S, 1 - o[1] / S); };
  for (let i = 0; i < X.length - 1; i++) { const a = X[i], b = X[i + 1], ua = a / len + 0.5, ub = b / len + 0.5, ya = Y[i], yb = Y[i + 1], v = (y) => (up - y) / h * 0.86, c = 0.009;
    for (const s of [1, -1]) { const zf = off + s * th / 2, zi = zf - s * c, F = [[a, ya + c, zf, ua, v(ya + c)], [b, yb + c, zf, ub, v(yb + c)], [b, up, zf, ub, 0], [a, up, zf, ua, 0]], B = [[a, ya, zi, ua, 1], [b, yb, zi, ub, 1], [b, yb + c, zf, ub, 0.88], [a, ya + c, zf, ua, 0.88]]; for (const q of s * off > 0 ? [F, B] : [[[a, ya, zf, ua, v(ya)], [b, yb, zf, ub, v(yb)], F[2], F[3]]]) for (const m of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) put(...q[m]); }
    const lo = off - th / 2 + (off < 0 ? c : 0), hi = off + th / 2 - (off > 0 ? c : 0), q = [[a, ya, lo, ua, 0.75], [b, yb, lo, ub, 0.75], [b, yb, hi, ub, 0.95], [a, ya, hi, ua, 0.95]]; for (const m of [0, 1, 2, 0, 2, 3]) put(...q[m]); }
  return geo(P, U, 0.86);
}
// The runner: one sheet of linen, flat along the table, turned over the end and hanging in soft folds. t = -1..1 across.
const BEND = 0.02, FLAT = HX + 0.008 - BEND, HALF = FLAT + BEND * Math.PI / 2 + DROP;
const PLAIN = 0.38, cu = (s) => (s < PLAIN ? s / PLAIN * 0.17 : 0.17 + (s - PLAIN) / (HALF - PLAIN) * 0.83); // the plain middle needs few pixels, the woven end many
function fold(t) { return Math.cos(t * Math.PI * 2.5 + 0.35); }
function clothAt(s, t, inner) { // s = 0..HALF along the cloth from the middle
  const q = inner ? 0.006 : 0; let x, y, z = t * RW; if (s <= FLAT) return V3(s, CY - q, z); const a = (s - FLAT) / BEND;
  if (a <= Math.PI / 2) { x = FLAT + Math.sin(a) * (BEND - q); y = CY - BEND + Math.cos(a) * (BEND - q); return V3(x, y, z); }
  const d = s - FLAT - BEND * Math.PI / 2, v = d / DROP, k = sstep(0.2, 1, v); x = FLAT + BEND - q - k * 0.022 + k * 0.022 * fold(t); y = CY - BEND - d + k * 0.007 * fold(t); z *= 1 + 0.035 * k; return V3(x, y, z);
}
function runner() {
  const NT = 10, bend = [FLAT, FLAT + BEND * 0.8, FLAT + BEND * Math.PI / 2], drop = [0.45, 1].map((v) => bend[2] + v * DROP), Srow = [0, PLAIN, ...bend, ...drop];
  const P = [], U = [], put = (v, u, m) => { P.push(v.x * m, v.y, v.z); U.push(u[0] / S, 1 - u[1] / S); }, quad = (a, b, c, d, m) => { for (const q of m > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) put(q[0], q[1], m); };
  for (const m of [1, -1]) {
    const o = (s, t) => [clothAt(s, t), at(R.cloth, cu(s), (t + 1) / 2)], n = (s, t) => [clothAt(s, t, true), at(R.back, (t + 1) / 2, (s - FLAT) / (HALF - FLAT))];
    for (let i = 0; i < Srow.length - 1; i++) { const a = Srow[i], b = Srow[i + 1];
      if (i < 2) quad(o(a, -1), o(a, 1), o(b, 1), o(b, -1), m); else for (let j = 0; j < NT; j++) { const t = j / NT * 2 - 1, u = (j + 1) / NT * 2 - 1; quad(o(a, t), o(a, u), o(b, u), o(b, t), m); if (i > 3) quad(n(a, t), n(b, t), n(b, u), n(a, u), m); }
      for (const t of [-1, 1]) { const f = (s) => { const p = clothAt(s, t, true); if (s <= FLAT) p.y = H - 0.002; return [p, at(R.cloth, cu(s), t > 0 ? 1 : 0)]; }; t > 0 ? quad(o(a, t), f(a), f(b), o(b, t), m) : quad(o(a, t), o(b, t), f(b), f(a), m); } }
    for (let j = 0; j < 6; j++) { // fringe: short tassels tied under the hem, four-sided, wider at the cut end
      const p = clothAt(HALF - 0.004, (j + 0.5) / 6 * 2 - 1), c = [[0.006, 0.012, 0.006], [-0.056, 0.026, 0.011]].map(([y, w, d]) => [[d, -w], [d, w], [-d, w], [-d, -w]].map(([x, z]) => V3(p.x - 0.0045 + x, p.y + y, p.z + z)));
      for (let i = 0; i < 1; i++) for (let k = 0; k < 4; k++) { const n = (k + 1) % 4, u = (e, q) => at(R.fringe, e, q); quad([c[i + 1][k], u(0, i + 1)], [c[i][k], u(0, i)], [c[i][n], u(1, i)], [c[i + 1][n], u(1, i + 1)], m); }
      quad([c[1][0], at(R.fringe, 0, 1)], [c[1][1], at(R.fringe, 1, 1)], [c[1][2], at(R.fringe, 1, 1)], [c[1][3], at(R.fringe, 0, 1)], m); }
  }
  return [geo(P, U, 0.35)];
}

// ------------------------------------------------------------------ vase with a daisy (its own node)
const VX = -0.37;
function vase(m, mat, gloss) {
  const n = m.node('vase', [VX, CY - 0.001, 0]); n.scale.setScalar(1.2);
  const v = lathe([[0, 0], [0.046, 0], [0.05, 0.01], [0.074, 0.044], [0.08, 0.077], [0.067, 0.115], [0.038, 0.153], [0.036, 0.17], [0.052, 0.192], [0.044, 0.195], [0.03, 0.172], [0, 0.17]], { seg: 10, fillet: 0, cos: 0.1 });
  m.add(lay(v, R.vase, [S, S], (x, y, z) => [Math.atan2(x, z) / TAU + 0.5, y / 0.195]), gloss, { in: n, shade: (x, y) => (Math.hypot(x, 0) < 1 && y < 0.18 && y > 0.169 ? 0.45 : 1) });
  const st = tube([[0, 0.165, 0], [0.004, 0.24, 0.006], [0.02, 0.318, 0.026]], 0.0085, 0.0085, { seg: 5, rings: 3 }); m.add(lay(st, R.stem, [S, S]), mat, { in: n });
  // petals: thin folded kites, closed below, cupped a little
  const petal = (l, w, lift) => { const A = V3(0, 0, 0.014), Bz = l * 0.62, L = V3(-w, lift * 0.5, Bz), Q = V3(w, lift * 0.5, Bz), E0 = V3(-w * 0.62, lift * 0.9, l * 0.88), E1 = V3(w * 0.62, lift * 0.9, l * 0.88), E2 = V3(0, lift, l), C = V3(0, lift * 0.5 - 0.006, Bz), U = [], P = [], u = (p) => at(R.petal, p.x / w / 2 + 0.5, 1 - p.z / l);
    for (const [a, b, c] of [[A, L, C], [A, C, Q], [L, E0, C], [C, E1, Q], [E0, E2, C], [C, E2, E1]]) for (const f of [0, 1]) for (const p of f ? [a, c, b] : [a, b, c]) { P.push(p.x, p.y - f * 0.004, p.z); const o = u(p); U.push(o[0] / S, 1 - o[1] / S); } const g = geo(P, U, 0.5), N = g.attributes.normal; for (let i = 0; i < N.count; i++) if (N.getY(i) < 0) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); return g; }; // thin petals let light through: both faces are lit alike
  const F = m.node('flower', [0.021, 0.322, 0.028], n, [0.62, 0.45, 0]);
  const fl = []; for (let i = 0; i < 7; i++) fl.push(petal(0.074, 0.029, 0.016).rotateY(i / 7 * TAU)); m.add(mergeGeos(fl), mat, { in: F });
  const eye = lathe([[0.028, 0], [0.027, 0.012], [0.015, 0.021], [0, 0.023]], { seg: 8, fillet: 0, cos: 0 }); m.add(lay(eye, R.eye, [S, S], (x, y, z) => [0.5 + x * 17, 0.5 + z * 17]), mat, { in: F });
  const cup = lathe([[0, -0.022], [0.022, 0.001]], { seg: 6, fillet: 0, cos: 0 }); m.add(lay(cup, R.leaf, [S, S]), mat, { in: F });
  for (const [a, l] of [[-1.9, 0.1], [1.35, 0.085]]) { const q = petal(l, 0.026, 0.055); lay(q, R.leaf, [S, S], (x, y, z) => [z / l, 0.5 + x / 0.052]); m.add(q, mat, { in: n, p: [0.002, 0.182, 0.002], r: [0, a, 0] }); }
}

export default {
  id: 'home_f_base_dining_table', label: 'Dining Table', family: 'Furniture', size: [W, H, D],
  palette: [{ key: 'wood', label: 'Wood', design: WOOD.panel.base }, { key: 'runner', label: 'Runner', design: BLUE }, { key: 'vase', label: 'Vase', design: GLAZE }],
  build(opts = {}) {
    const m = new Model(), on = opts.runner !== false, col = opts.colors || {}, cl = hex(col.runner ?? opts.color ?? BLUE), gz = hex(col.vase ?? GLAZE), wd = col.wood ? hex(col.wood) : null;
    const pic = atlas(`dining3:${wd}:${on ? cl + gz : ''}`, S, S, (g) => paintAll(g, woods(wd), on, cl, gz)), mat = M(0xffffff, { tex: pic, glow: 0.1 });
    for (const g of [boards(), ...breadboard(-1), ...breadboard(1)]) m.add(g, mat);
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(leg(x, z), mat);
    const APR = 0.036, c = (k, f) => mix(LEG[k], LEG[f], 0.13); for (const s of [-1, 1]) { m.add(apron(2 * c('x', 'fx') - 0.05, false, s * (c('z', 'fz') + APR)), mat); m.add(apron(2 * c('z', 'fz') - 0.05, true, s * (c('x', 'fx') + APR)), mat); }
    const bt = member([[-0.36, 0.03, 0.12, 0.008], [0.36, 0.03, 0.12, 0.008]], (k, p, a) => at(R.batten, p.y / 0.72 + 0.5, k % 1 ? 0 : mix(0.13, 0.87, a))); // batten that keeps the boards flat, screwed on underneath
    bt.rotateX(Math.PI / 2).rotateZ(Math.PI / 2); m.add(bt, mat, { p: [0, H - T - 0.013, 0] });
    if (on) { for (const g of runner()) m.add(g, mat); vase(m, mat, M(0xffffff, { tex: pic, kind: 'gloss', glow: 0.08 })); }
    return m.done({ ao: 0 });
  },
  variants: [{ label: 'Blue runner', opts: { runner: true, color: BLUE } }, { label: 'Red runner', opts: { runner: true, color: RED } }, { label: 'Bare wood', opts: { runner: false } }],
  hitbox: (opts = {}) => [
    { type: 'box', size: [W, T, D], pos: [0, H - T, 0], note: 'top, flat at 0.78 m' },
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({ type: 'box', size: [0.14, H - T, 0.14], pos: [x * 0.653, 0, z * 0.411], note: 'leg' })),
    ...(opts.runner !== false ? [{ type: 'cylinder', size: [0.096, 0.235], pos: [VX, H, 0], note: 'vase; the flower is walk-through' }] : []),
  ],
  blurb: 'A sturdy joiner\'s table with a blue linen runner and a daisy in a glazed vase; the wedged ends of its legs show in the top. The legs and top are now thicker, the runner is plainer, and the flower is bigger.',
  notes: 'A joiner\'s table: four thick boards held flat by a cross-piece at each end, on four square legs that lean out and taper. The wedged ends of the legs show in the top, where you look down on them. It wears a blue linen runner with a fringe and a small glazed vase with a daisy, and the bare wood version has neither, so the whole top is free.',
};
