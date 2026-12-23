// Pine Bed, third round, second pass: less detail. A joiner's bed: four square posts, rails let into them, broad boards under a dark
// cap rail that dips to one soft scoop. On it a white mattress, one thick quilt in one colour, its turned-down edge, two pillows.
// One 256 px atlas, three draw calls. Nodes: `mattress` (pivot under the mattress, squashed in y) with `pillow` inside.
// opts: state 'made' | 'up', quilt 'moon' (blue) | 'rose' | 'lilac', colors { wood, quilt, linen }.
import { THREE, Model, V3, sstep, mix } from '../worldkit.js';
import { rgba, atlasMat, seam, innerShade } from './_furniture_paint.js';

const S = 256, BASE = 0.25, PERIOD = 3, SQ = 0.38; // SQ = one quilted square in metres
const QUILT = { moon: '#3f74dc', rose: '#ef6486', lilac: '#8f62d6' }, LINEN = '#fbf1df';
// atlas rectangles, pixels, y down
const R = { quilt: [0, 0, 128, 96], pillow: [0, 98, 64, 44], linen: [66, 98, 28, 20], fold: [66, 120, 28, 22], deep: [96, 98, 30, 44], rail: [0, 144, 160, 20], cap: [0, 166, 160, 14], head: [130, 0, 126, 88], foot: [130, 90, 126, 44], post: [234, 136, 22, 118] };

// ------------------------------------------------------------------ colours and paint
const hsl = (c) => { const o = {}; new THREE.Color(c).getHSL(o); return o; };
const off = (c, h, s, l) => '#' + new THREE.Color(c).offsetHSL(h, s, l).getHexString();
const PINE = { frame: { base: '#d0903f', dark: '#7a4419', light: '#ffe3a3' }, panel: { base: '#f2bd68', dark: '#8c4f1f', light: '#fff0c4' }, cap: { base: '#a55c28', dark: '#5a2d15', light: '#f4bd77' } }; // the family's wood a shade paler: pine
function woods(c) { // pine, or the same set of tones moved to another colour
  if (!c) return PINE; const a = hsl(PINE.panel.base), b = hsl(c), out = {};
  for (const [k, t] of Object.entries(PINE)) { out[k] = {}; for (const [n, v] of Object.entries(t)) out[k][n] = off(v, b.h - a.h, b.s - a.s, (b.l - a.l) * 0.8); } return out;
}
// one long grain stroke down a board, pointed at both ends. For a board lying down, the canvas is turned
function stroke(g, x, y0, y1, c) { g.fillStyle = rgba(c, 0.3); g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + 2.6, (y0 + y1) / 2, x, y1); g.quadraticCurveTo(x - 0.6, (y0 + y1) / 2, x, y0); g.fill(); }
function painter(c) {
  const W = woods(c.wood), Q = c.quilt, L = c.linen, qd = off(Q, 0.02, 0, -0.14), ld = off(L, 0.55, -0.5, -0.16);
  const flat = (g, r, col) => { g.fillStyle = col; g.fillRect(...r); };
  const planks = (g, r) => { flat(g, r, W.panel.base); const [x, y, w, h] = r, t = w / 4; for (let i = 0; i < 4; i++) stroke(g, x + (i + [0.3, 0.68, 0.36, 0.64][i]) * t, y + h * (i % 2 ? 0.1 : 0.35), y + h * (i % 2 ? 0.62 : 0.92), W.panel.dark); for (let i = 1; i < 4; i++) seam(g, x + i * t, y, x + i * t, y + h, W.panel); };
  return (g) => {
    flat(g, [0, 0, S, S], W.panel.base);
    { flat(g, R.quilt, Q); const [x, y, w, h] = R.quilt; // one cloth: soft creases in its own colour, where the shape dips too
      g.strokeStyle = qd; for (const [lw, a] of [[5, 0.12], [2, 0.38]]) { g.lineWidth = lw; g.globalAlpha = a; g.beginPath(); for (const k of [-1.5, -0.5, 0.5, 1.5]) { const X = x + w * U(k * SQ); g.moveTo(X, y); g.lineTo(X, y + h); } for (const k of [1, 2]) { g.moveTo(x, y + h * k * 0.3); g.lineTo(x + w, y + h * k * 0.3); } g.stroke(); } g.globalAlpha = 1; }
    flat(g, R.linen, L); flat(g, R.fold, off(L, -0.012, 0, -0.07)); flat(g, R.pillow, L); innerShade(g, ...R.pillow, { size: 7, color: ld, a: 0.4 }); flat(g, R.deep, W.cap.dark);
    flat(g, R.rail, W.frame.base); { const [x, y] = R.rail; g.save(); g.transform(0, 1, 1, 0, 0, 0); stroke(g, y + 7, x + 12, x + 92, W.frame.dark); stroke(g, y + 13, x + 74, x + 146, W.frame.dark); g.restore(); } flat(g, R.cap, W.cap.base);
    planks(g, R.head); innerShade(g, ...R.head, { sides: 'lr', size: 5, a: 0.35 }); planks(g, R.foot); innerShade(g, ...R.foot, { sides: 'lr', size: 5, a: 0.35 });
    flat(g, R.post, W.frame.base); stroke(g, R.post[0] + 7, R.post[1] + 14, R.post[1] + 74, W.frame.dark); stroke(g, R.post[0] + 15, R.post[1] + 56, R.post[1] + 106, W.frame.dark);
  };
}

// ------------------------------------------------------------------ geometry
// give every triangle its place on the atlas: fn(x, y, z, face normal) -> [rect, u, v], v = 0 at the bottom of the rectangle
function wrap(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, uv = new Float32Array(p.count * 2), a = V3(), b = V3(), c = V3(), n = V3();
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); n.copy(b).sub(a).cross(c.clone().sub(a)).normalize();
    [a, b, c].forEach((q, k) => { const [r, u, v] = fn(q.x, q.y, q.z, n); uv[(i + k) * 2] = (r[0] + 0.7 + Math.min(1, Math.max(0, u)) * (r[2] - 1.4)) / S; uv[(i + k) * 2 + 1] = 1 - (r[1] + r[3] - 0.7 - Math.min(1, Math.max(0, v)) * (r[3] - 1.4)) / S; }); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
const mesh = (pos, nor, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); if (!nor) g.computeVertexNormals(); return g; };
// sawn timber: a box with one narrow chamfer, flat faces, 44 triangles. Centred in x and z, from y0 to y1.
// foot: stands square on something, so the lower edges have no chamfer, and there is no underside unless `under`
// open: axis (0 x, 1 y, 2 z) whose two ends are buried in another member and left out: 16 triangles
function beam(w, y0, y1, d, c = 0.012, { open = -1, foot = false, under = false } = {}) {
  const pos = [], nor = [], idx = [], H = [w / 2, (y1 - y0) / 2, d / 2], id = (ax, s) => (ax * 2 + (s > 0 ? 0 : 1)) * 4, at = {};
  for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) { if (ax === open) continue; const a = (ax + 1) % 3, b = (ax + 2) % 3, base = pos.length / 3, I = (k) => H[k] - (k === open ? 0 : c);
    for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = [0, 0, 0], n = [0, 0, 0], g = [0, 0, 0]; v[ax] = s * H[ax]; v[a] = p * I(a); v[b] = q * I(b); n[ax] = s; g[ax] = s; g[a] = p; g[b] = q; at[ax + ':' + g] = pos.length / 3; if (foot && g[1] < 0) v[1] = -H[1]; pos.push(v[0], v[1] + (y0 + y1) / 2, v[2]); nor.push(...n); }
    s > 0 ? idx.push(base, base + 1, base + 2, base, base + 2, base + 3) : idx.push(base, base + 2, base + 1, base, base + 3, base + 2); }
  const tri = (i, j, k) => { const v = (m) => V3(pos[m * 3], pos[m * 3 + 1] - (y0 + y1) / 2, pos[m * 3 + 2]), A = v(i), n = v(j).sub(A).cross(v(k).sub(A)); n.dot(A) > 0 ? idx.push(i, j, k) : idx.push(i, k, j); };
  for (let e = 0; e < 3; e++) { const a = (e + 1) % 3, b = (e + 2) % 3; if (a === open || b === open) continue; for (const p of [1, -1]) for (const q of [1, -1]) { const k = (ax, t) => { const g = [0, 0, 0]; g[a] = p; g[b] = q; g[e] = t; return at[ax + ':' + g]; }; tri(k(a, -1), k(a, 1), k(b, 1)); tri(k(a, -1), k(b, 1), k(b, -1)); } }
  if (open < 0) for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) tri(...[0, 1, 2].map((ax) => at[ax + ':' + [x, y, z]]));
  const keep = []; for (let i = 0; i < idx.length; i += 3) if (!foot || under || !idx.slice(i, i + 3).every((k) => pos[k * 3 + 1] <= y0 + 1e-6)) keep.push(...idx.slice(i, i + 3));
  return mesh(pos, nor, keep);
}
// rail bent along y = f(x): chamfered section, t deep (z) and h high, hanging under the curve
function bent(f, x1, h, t, n, c = 0.012) {
  const sec = [[-t / 2, -h], [t / 2, -h], [t / 2, -c], [t / 2 - c, 0], [-t / 2 + c, 0], [-t / 2, -c]], pos = [], nor = [], idx = [];
  for (let k = 0; k < 6; k++) { const A = sec[k], B = sec[(k + 1) % 6], dz = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dz, dy), base = pos.length / 3;
    for (let i = 0; i <= n; i++) { const x = mix(-x1, x1, i / n), e = 1e-3, m = (f(x + e) - f(x - e)) / 2 / e, q = Math.hypot(1, m), T = [-m / q, 1 / q]; for (const [z, y] of [A, B]) { pos.push(x + T[0] * y, f(x) + T[1] * y, z); nor.push(T[0] * -dz / l * -1 * -1, T[1] * -dz / l, dy / l); } }
    for (let i = 0; i < n; i++) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const g = mesh(pos, nor, idx); return fixWinding(g);
}
function fixWinding(g) { const p = g.attributes.position, n = g.attributes.normal, ix = g.index.array, a = V3(), b = V3(), c = V3(), m = V3(); for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]); c.fromBufferAttribute(p, ix[i + 2]); m.fromBufferAttribute(n, ix[i]); if (b.sub(a).cross(c.sub(a)).dot(m) < 0) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } } return g; }
// boards under a curve, front and back faces
function infill(f, x1, y0, t, n) {
  const pos = [], nor = [], idx = []; for (const s of [1, -1]) { const base = pos.length / 3; for (let i = 0; i <= n; i++) { const x = mix(-x1, x1, i / n); pos.push(x, y0, s * t / 2, x, f(x), s * t / 2); nor.push(0, 0, s, 0, 0, s); } for (let i = 0; i < n; i++) { const a = base + i * 2; s > 0 ? idx.push(a, a + 2, a + 3, a, a + 3, a + 1) : idx.push(a, a + 3, a + 2, a, a + 1, a + 3); } } return mesh(pos, nor, idx);
}
// cloth: rows x cols of points, smooth, facing up. uv given per point as [u, v] on a rectangle
function cloth(rows, cols, pt, rect) {
  const pos = [], idx = [], uv = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const [x, y, z, u, v] = pt(i, j); pos.push(x, y, z); uv.push((rect[0] + 0.7 + u * (rect[2] - 1.4)) / S, 1 - (rect[1] + 0.7 + v * (rect[3] - 1.4)) / S); }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1; idx.push(a, c, d, a, d, b); }
  const g = mesh(pos, null, idx); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
// section of bedding lying over the mattress. a = metres along the cloth from the middle, T = top height, lift = how far outside. Returns [x, y]
function over(a, T, lift = 0, hem = 0) {
  const s = Math.sign(a) || 1, q = Math.abs(a), K = [[0, 0, 0], [0.33, 0.33, 0.006], [0.495, 0.492, 0.016], [0.58, 0.572, 0.038], [0.66, 0.63, 0.09], [0.74, 0.657, 0.15], [0.825, 0.668, 0.215]]; let i = 0; while (i < K.length - 2 && q > K[i + 1][0]) i++;
  const t = (q - K[i][0]) / (K[i + 1][0] - K[i][0]), k = sstep(0.4, 0.75, q); return [s * (mix(K[i][1], K[i + 1][1], t) + lift * k), T - mix(K[i][2], K[i + 1][2], t) + lift * (1 - k) + hem * sstep(0.7, 0.825, q)];
}

const U = (a) => a / 1.65 + 0.5; // across the quilt, metres from the middle to 0..1
const headCurve = (x) => 0.7 + 0.16 * sstep(0.04, 0.52, Math.abs(x)), // broad shoulders and one scoop, so there is room for a hat
  footCurve = (x) => 0.485 + 0.1 * x * x;
function build({ state = 'made', quilt = 'moon', colors = {} } = {}) {
  const col = { quilt: QUILT[quilt] || QUILT.moon, linen: LINEN, ...Object.fromEntries(Object.entries(colors || {}).filter(([, v]) => v)) };
  const mat = atlasMat('pine_bed4:' + [col.wood || '', col.quilt, col.linen].join(), S, S, painter(col)), m = new Model(), up = state === 'up';
  // --- frame
  const px = 0.6715, pz = 0.9215, W = 0.145, post = (h) => wrap(beam(W, 0, h, W, 0.02, { foot: true, under: true }), (x, y, z, n) => [R.post, Math.abs(n.x) > Math.abs(n.z) ? z / W + 0.5 : x / W + 0.5, n.y > 0.5 ? 1 : y]);
  for (const s of [1, -1]) { m.add(post(1), mat, { p: [s * px, 0, -pz] }); m.add(post(0.615), mat, { p: [s * px, 0, pz] });
    m.add(wrap(beam(0.06, 0.15, 0.31, 1.78, 0.012, { open: 2 }), (x, y, z, n) => [R.rail, z / 1.8 + 0.5, Math.abs(n.y) > 0.5 ? x / 0.17 + 0.5 : (y - 0.15) / 0.16]), mat, { p: [s * 0.688, 0, 0] }); }
  for (const [f, z, r, top, n] of [[headCurve, -pz, R.head, 0.9, 10], [footCurve, pz, R.foot, 0.56, 4]]) {
    m.add(wrap(bent(f, 0.62, 0.075, 0.1, n), () => [R.cap, 0.5, 0.5]), mat, { p: [0, 0, z] });
    m.add(wrap(infill((x) => f(x) - 0.03, 0.62, 0.2, 0.035, n), (x, y, q, N) => [r, (N.z > 0 ? x : -x) / 1.24 + 0.5, (y - 0.2) / (top - 0.2)]), mat, { p: [0, 0, z] });
    m.add(wrap(beam(1.24, 0.15, 0.25, 0.08, 0.012, { open: 0 }), (x, y, q, n) => [R.rail, x / 1.8 + 0.5, Math.abs(n.y) > 0.5 ? q / 0.1 + 0.5 : (y - 0.15) / 0.1]), mat, { p: [0, 0, z] });
  }
  m.add(wrap(new THREE.BoxGeometry(1.32, 0.04, 1.8).translate(0, 0.222, 0), () => [R.deep, 0.5, 0.5]), mat); // the slatted base, in shadow
  // --- bedding
  const bed = m.node('mattress', [0, BASE, 0]), B = (y) => y - BASE, T = 0.53;
  m.add(wrap(beam(1.19, 0, 0.21, 1.66, 0.035, { foot: true }), () => [R.linen, 0.5, 0.5]), mat, { in: bed, p: [0, 0, -0.015], ao: false });
  const half = [SQ / 2, SQ, SQ * 1.5, 0.66, 0.74, 0.825], AX = [...half.map((a) => -a).reverse(), 0, ...half], NC = AX.length, tuck = (i, n) => i === 0 || i === n - 1;
  const crease = (i) => [3, 5, 7, 9].includes(i), from = up ? 2 : 0; // three squares across, three down, and the hanging sides
  m.add(cloth(9 - from, NC, (i, j0) => { const j = j0 + from, a = AX[i], z = j < 6 ? j * SQ / 2 - 0.345 : [0.815, 0.862, 0.868][j - 6], v = j < 6 ? j * 0.15 : [0.92, 0.96, 1][j - 6]; // the last row goes over the foot of the mattress
    const puff = j < 6 && j > from && !crease(i) && Math.abs(a) < 0.6 && j % 2 ? 0.026 : 0, [x, y] = over(a, T - ([0.012, 0.07, 0.11][j - 6] ?? 0) + puff, Math.abs(a) > 0.6 && j < 7 && j % 2 ? 0.01 : 0);
    return [tuck(i, NC) ? x * 0.955 : x, B(Math.max(y, 0.325)), z, U(a), v]; }, R.quilt), mat, { in: bed, ao: false, shade: (x, y) => 0.82 + 0.18 * sstep(0.08, 0.24, y) });
  { const FX = AX.filter((a) => a !== 0), n = FX.length; // the turned-down edge
    const zs = up ? [[-0.075, -0.07], [-0.07, 0.02], [0, 0.052], [0.196, 0.05], [0.202, -0.004]] : [[-0.49, -0.07], [-0.485, 0.008], [-0.44, 0.034], [-0.274, 0.034], [-0.268, -0.004]];
    m.add(cloth(5, n, (i, j) => { const a = FX[i], [z, l] = zs[j], [x, y] = over(a, T, l); return [tuck(i, n) ? x * 0.955 : x, B(Math.max(y, 0.322)), z + (up ? 0.045 * Math.sin(a * 3) : 0), 0.5, 0.5]; }, R.fold), mat, { in: bed, ao: false, shade: (x, y) => 0.86 + 0.14 * sstep(0.08, 0.24, y) }); }
  // --- pillows: plump, fuller at the back, a dent where the head goes. The rim sinks 1 cm into the mattress, so there is no underside
  const pil = m.node('pillow', [0, B(0.46), -0.635], bed), w = 0.55, d = 0.35, N = 6, O = 4;
  const pt = (i, j) => { const A = Math.sin((i / N - 0.5) * Math.PI), D = Math.sin((j / O - 0.5) * Math.PI); return [A * w / 2 * (1 - 0.04 * (1 - D * D)), 0.008 + (0.145 - 0.025 * D) * Math.pow((1 - A ** 4) * (1 - D ** 4), 0.6) - 0.035 * Math.exp(-(A * A * 5 + D * D * 5)), D * d / 2 * (1 - 0.06 * (1 - A * A)), i / N, j / O]; };
  for (const s of [1, -1]) { const g = { in: pil, ao: false, ...(up && s > 0 ? { p: [0.266, -0.018, 0.03], r: [0.02, 0.1, 0] } : { p: [s * 0.284, -0.018, 0], r: [0.02, s * -0.04, 0] }) };
    m.add(cloth(O + 1, N + 1, pt, R.pillow), mat, g); }
  return m.done({ ao: 0.4 });
}
export default {
  id: 'home_f_base_pine_bed', label: 'Pine Bed', family: 'Furniture', size: [1.5, 1, 2], build,
  palette: [{ key: 'wood', label: 'Wood', design: PINE.panel.base }, { key: 'quilt', label: 'Quilt', design: QUILT.moon }, { key: 'linen', label: 'Sheet and pillows', design: LINEN }],
  animate(g, t) { // somebody lands on it: the bedding sinks, springs back and settles
    const k = ((t % PERIOD) + PERIOD) % PERIOD, q = k < 0.1 ? -0.3 * sstep(0, 0.1, k) : -0.3 * Math.exp(-4 * (k - 0.1)) * Math.cos(12 * (k - 0.1)) * (1 - sstep(1.8, 2.7, k));
    const b = g.getObjectByName('mattress'), p = g.getObjectByName('pillow'); if (b) b.scale.y = 1 + q; if (p) p.position.y = 0.21 + Math.max(0, q) * 0.06;
  },
  variants: [{ label: 'Blue quilt', opts: {} }, { label: 'Blue quilt, just got up', opts: { state: 'up' } }, { label: 'Rose quilt', opts: { quilt: 'rose' } }, { label: 'Lilac quilt', opts: { quilt: 'lilac' } }],
  hitbox: [
    { type: 'box', size: [1.4, 0.54, 1.7], pos: [0, 0, 0], bouncy: true, note: 'bedding: bounces Pip gently, a ground pound bounces him higher' },
    { type: 'box', size: [1.5, 0.7, 0.15], pos: [0, 0, -0.925], note: 'headboard, the scoop' },
    { type: 'box', size: [0.47, 0.87, 0.15], pos: [-0.515, 0, -0.925], note: 'headboard, left shoulder' }, { type: 'box', size: [0.47, 0.87, 0.15], pos: [0.515, 0, -0.925], note: 'headboard, right shoulder' },
    { type: 'box', size: [1.5, 0.54, 0.15], pos: [0, 0, 0.925], note: 'footboard' },
  ],
  blurb: 'A plain pine bed with one thick quilt and two pillows. The dark rail along the top is kept from the old bed, and the headboard now dips in the middle.',
  notes: 'A joiner\'s pine bed: four square posts, broad boards, and a dark cap rail that dips in the middle, where a sleeper\'s hat rests. A white mattress, a thick quilt in one colour with a turned-down edge, and two pillows lie on it. The quilt is blue, rose or lilac. The bedding sinks and springs back when somebody lands on it, and the quilt is pushed down when somebody has just got up.',
};
