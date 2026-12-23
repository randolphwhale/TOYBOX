// Pine Bed, third round. A joiner's bed: four square posts, side rails let into them, upright boards under a dark cap rail that
// runs level out of the head posts and dips to one soft scoop. On it a striped mattress, a patchwork quilt, a turned-down sheet, two pillows.
// One 512 px atlas, three draw calls. Nodes: `mattress` (pivot under the mattress, squashed in y) with `pillow` inside.
// opts: state 'made' | 'up', quilt 'moon' | 'rose' | 'lilac', colors { wood, quilt, patch, linen }.
import { THREE, Model, V3, sstep, mix, rng } from '../worldkit.js';
import { WOOD, rgba, atlasMat, grain, timber, boards, innerShade } from './_furniture_paint.js';

const S = 512, BASE = 0.25, PERIOD = 3, PX = 0.33, PZ = 0.32; // PX x PZ = one patch in metres
const QUILT = { moon: '#3f74dc', rose: '#ef6486', lilac: '#8f62d6' }, PATCH = '#ffe9b6', LINEN = '#f3eadb';
// atlas rectangles, pixels, y down
const R = { quilt: [0, 0, 340, 240], fold: [0, 244, 336, 36], tick: [0, 284, 336, 34], linen: [0, 322, 200, 130], pillow: [204, 322, 132, 90], rail: [0, 456, 336, 26], cap: [0, 486, 336, 24], head: [340, 0, 172, 130], foot: [340, 134, 172, 46], post: [340, 184, 28, 240], knob: [372, 184, 60, 60], deep: [372, 248, 60, 60], blank: [204, 416, 132, 36] };

// ------------------------------------------------------------------ colours
const hsl = (c) => { const o = {}; new THREE.Color(c).getHSL(o); return o; };
const hex = (c) => '#' + c.getHexString();
const off = (c, h, s, l) => hex(new THREE.Color(c).offsetHSL(h, s, l));
const PINE = { frame: { base: '#d0903f', dark: '#7a4419', light: '#ffe3a3' }, panel: { base: '#f2bd68', dark: '#8c4f1f', light: '#fff0c4' }, cap: { base: '#a55c28', dark: '#5a2d15', light: '#f4bd77' }, deep: WOOD.deep }; // the family's wood a shade paler: pine
function woods(c) { // the family's wood, or the same set of tones moved to another colour
  if (!c) return PINE; const a = hsl(PINE.panel.base), b = hsl(c), out = {};
  for (const [k, t] of Object.entries(PINE)) { out[k] = {}; for (const [n, v] of Object.entries(t)) out[k][n] = off(v, b.h - a.h, b.s - a.s, (b.l - a.l) * 0.8); } return out;
}

// ------------------------------------------------------------------ paint
function blobs(g, x, y, w, h, list) { for (const [cx, cy, r, c, a] of list) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const X = x + cx * w, Y = y + cy * h, q = g.createRadialGradient(X, Y, 0, X, Y, r); q.addColorStop(0, rgba(c, a)); q.addColorStop(1, rgba(c, 0)); g.fillStyle = q; g.fillRect(x, y, w, h); g.restore(); } }
const MOTIF = { // sewn-on shapes, drawn round (0, 0), about 34 px across
  moon(g, c) { g.rotate(-0.5); g.beginPath(); g.arc(0, 0, 17, 0.85, 6.2832 - 0.85, false); g.arc(9.5, 0, 12.9, 6.2832 - 1.65, 1.65, true); g.closePath(); g.fillStyle = c; g.fill(); },
  rose(g, c, d) { g.fillStyle = c; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832 - 1.57; g.beginPath(); g.arc(Math.cos(a) * 7.6, Math.sin(a) * 7.6, 6.6, 0, 7); g.fill(); } g.fillStyle = d; g.beginPath(); g.arc(0, 0, 4.4, 0, 7); g.fill(); },
  lilac(g, c, d) { g.strokeStyle = c; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 6); g.quadraticCurveTo(1, 14, 4, 19); g.stroke(); g.fillStyle = c; for (const [x, a] of [[-6, 0.7], [8, -0.7]]) { g.beginPath(); g.ellipse(x, 14, 7, 3, a, 0, 7); g.fill(); } // a sprig: florets in a cone, two leaves
    const F = [[0, -16, 3.6], [-4.6, -10, 4.2], [4.6, -10, 4.2], [-8.6, -2.6, 4.6], [0, -3.4, 4.8], [8.6, -2.6, 4.6], [-4.6, 4, 4.4], [4.6, 4, 4.4]]; for (const [x, y, r] of F) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } g.fillStyle = d; for (const [x, y] of F) { g.beginPath(); g.arc(x, y, 1.4, 0, 7); g.fill(); } },
};
function painter(kind, c) {
  const W = woods(c.wood), Q = c.quilt, A = c.patch, L = c.linen, qd = off(Q, 0.025, -0.02, -0.2), ql = off(Q, -0.02, 0, 0.13), ad = off(A, -0.03, -0.25, -0.2), ld = off(L, 0.55, -0.55, -0.16);
  return (g) => {
    g.fillStyle = W.panel.base; g.fillRect(0, 0, S, S);
    { // quilt: 5 x 4 patches, each painted plump
      const [X, Y] = R.quilt, n = R.quilt[2] / 5, o = R.quilt[3] / 4;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) {
        const x = X + i * n, y = Y + j * o, on = (i + j) % 2 === 1, b = on ? Q : A, d = on ? qd : ad; g.fillStyle = b; g.fillRect(x, y, n, o);
        blobs(g, x, y, n, o, [[0.42, 0.36, 38, on ? ql : '#ffffff', on ? 0.6 : 0.6]]); innerShade(g, x, y, n, o, { size: 13, color: d, a: 0.45 });
        if (on) { g.strokeStyle = rgba('#ffffff', 0.45); g.lineWidth = 1.6; g.setLineDash([4, 3.6]); g.strokeRect(x + 7, y + 7, n - 14, o - (j === 3 ? 19 : 14)); g.setLineDash([]);
          for (const [e, c0, c1] of [[2, rgba(qd, 0.5), rgba(qd, 0)], [0, A, off(A, -0.02, 0.1, -0.22)]]) { g.save(); g.translate(x + n / 2, y + o / 2 + e); g.scale(1.1, 1); MOTIF[kind](g, c0, c1); g.restore(); } }
      }
      g.strokeStyle = rgba(qd, 0.75); g.lineWidth = 1.8; for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(X + i * n, Y); g.lineTo(X + i * n, Y + 4 * o); g.stroke(); } for (let j = 1; j < 4; j++) { g.beginPath(); g.moveTo(X, Y + j * o); g.lineTo(X + 5 * n, Y + j * o); g.stroke(); }
      for (const q of [[X, Y, 6, 240], [X + 334, Y, 6, 240], [X, Y + 235, 340, 5]]) { g.fillStyle = qd; g.fillRect(...q); }
    }
    { const [x, y, w, h] = R.fold; g.fillStyle = L; g.fillRect(x, y, w, h); g.fillStyle = rgba(ql, 0.34); g.fillRect(x, y, w, h); innerShade(g, x, y, w, h, { sides: 't', size: 12, color: ld, a: 0.55 }); g.fillStyle = Q; g.fillRect(x, y + h - 12, w, 6); g.fillStyle = rgba(ql, 0.6); g.fillRect(x, y + h - 12, w, 1.5); innerShade(g, x, y, w, h, { sides: 'b', size: 5, color: ld, a: 0.7 }); }
    { const [x, y, w, h] = R.tick; g.fillStyle = L; g.fillRect(x, y, w, h); for (let i = 0; i < 28; i++) { g.fillStyle = rgba(Q, 0.5); g.fillRect(x + i * 12 + 4, y, 4, h); } innerShade(g, x, y, w, h, { sides: 'b', size: 14, color: ld, a: 0.8 }); g.fillStyle = L; g.fillRect(x, y, w, 5); g.fillStyle = rgba(ld, 0.9); g.fillRect(x, y + 5, w, 1.5); }
    { const [x, y, w, h] = R.linen; g.fillStyle = L; g.fillRect(x, y, w, h); blobs(g, x, y, w, h, [[0.5, 0.45, 60, ld, 0.35]]); g.lineCap = 'round'; const r = rng(4); for (let i = 0; i < 9; i++) { const a = x + 20 + r() * (w - 60), b = y + 15 + r() * (h - 30); g.strokeStyle = rgba(ld, 0.35); g.lineWidth = 3; g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a + 18, b - 7 + r() * 14, a + 34, b + r() * 8); g.stroke(); } }
    { const [x, y, w, h] = R.pillow; g.fillStyle = L; g.fillRect(x, y, w, h); innerShade(g, x, y, w, h, { size: 14, color: ld, a: 0.55 }); g.lineCap = 'round'; for (const [a, b, c, d] of [[0.07, 0.14, 0.24, 0.3], [0.93, 0.14, 0.76, 0.3], [0.07, 0.86, 0.24, 0.72], [0.93, 0.86, 0.76, 0.72], [0.34, 0.06, 0.38, 0.22], [0.66, 0.94, 0.62, 0.78], [0.42, 0.52, 0.58, 0.47]]) { g.strokeStyle = rgba(ld, 0.5); g.lineWidth = 4; g.beginPath(); g.moveTo(x + a * w, y + b * h); g.quadraticCurveTo(x + (a + c) / 2 * w + 3, y + (b + d) / 2 * h - 2, x + c * w, y + d * h); g.stroke(); } g.strokeStyle = Q; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3); }
    g.fillStyle = off(L, 0.55, -0.4, -0.05); g.fillRect(...R.blank);
    timber(g, ...R.rail, { wood: W.frame, along: 'x', seed: 3 }); innerShade(g, ...R.rail, { sides: 'b', size: 12, a: 0.35 }); timber(g, ...R.cap, { wood: W.cap, along: 'x', seed: 8, edge: 0.5 });
    boards(g, ...R.head, { n: 7, wood: W.panel, seed: 5 }); innerShade(g, ...R.head, { sides: 'lr', size: 12, a: 0.5 });
    boards(g, ...R.foot, { n: 7, wood: W.panel, seed: 9 }); innerShade(g, ...R.foot, { sides: 'lrt', size: 9, a: 0.5 });
    { const [x, y, w, h] = R.post; timber(g, x, y, w, h, { wood: W.frame, along: 'y', seed: 6 }); innerShade(g, x, y, w, h, { sides: 'b', size: 40, a: 0.3 });
      for (const q of [0.27, 0.195]) { const a = x + w / 2, b = y + h * (1 - q); g.fillStyle = rgba(W.frame.dark, 0.5); g.beginPath(); g.arc(a, b, 3.8, 0, 7); g.fill(); g.fillStyle = W.cap.base; g.beginPath(); g.arc(a, b, 2.8, 0, 7); g.fill(); g.fillStyle = rgba(W.cap.light, 0.7); g.beginPath(); g.arc(a - 0.8, b - 0.8, 1.1, 0, 7); g.fill(); } } // two pegs hold each rail
    { const [x, y, w, h] = R.knob; timber(g, x, y, w, h, { wood: W.cap, seed: 2, edge: 0.5 }); }
    g.fillStyle = W.deep.dark; g.fillRect(...R.deep);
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
// sawn timber: a box with one narrow chamfer, flat faces, 44 triangles. Centred in x and z, from y0 to y1. top = narrowing of the upper end
// open: axis (0 x, 1 y, 2 z) whose two ends are buried in another member and left out: 16 triangles
function beam(w, y0, y1, d, c = 0.012, { top = 1, open = -1 } = {}) {
  const pos = [], nor = [], idx = [], H = [w / 2, (y1 - y0) / 2, d / 2], id = (ax, s) => (ax * 2 + (s > 0 ? 0 : 1)) * 4, at = {};
  for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) { if (ax === open) continue; const a = (ax + 1) % 3, b = (ax + 2) % 3, base = pos.length / 3, I = (k) => H[k] - (k === open ? 0 : c);
    for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = [0, 0, 0], n = [0, 0, 0], g = [0, 0, 0]; v[ax] = s * H[ax]; v[a] = p * I(a); v[b] = q * I(b); n[ax] = s; g[ax] = s; g[a] = p; g[b] = q; at[ax + ':' + g] = pos.length / 3; const k = v[1] > 0 ? top : 1; pos.push(v[0] * k, v[1] + (y0 + y1) / 2, v[2] * k); nor.push(...n); }
    s > 0 ? idx.push(base, base + 1, base + 2, base, base + 2, base + 3) : idx.push(base, base + 2, base + 1, base, base + 3, base + 2); }
  const tri = (i, j, k) => { const v = (m) => V3(pos[m * 3], pos[m * 3 + 1] - (y0 + y1) / 2, pos[m * 3 + 2]), A = v(i), n = v(j).sub(A).cross(v(k).sub(A)); n.dot(A) > 0 ? idx.push(i, j, k) : idx.push(i, k, j); };
  for (let e = 0; e < 3; e++) { const a = (e + 1) % 3, b = (e + 2) % 3; if (a === open || b === open) continue; for (const p of [1, -1]) for (const q of [1, -1]) { const k = (ax, t) => { const g = [0, 0, 0]; g[a] = p; g[b] = q; g[e] = t; return at[ax + ':' + g]; }; tri(k(a, -1), k(a, 1), k(b, 1)); tri(k(a, -1), k(b, 1), k(b, -1)); } }
  if (open < 0) for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) tri(...[0, 1, 2].map((ax) => at[ax + ':' + [x, y, z]]));
  return mesh(pos, nor, idx);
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

const headCurve = (x) => 0.69 + 0.17 * sstep(0.04, 0.5, Math.abs(x)), // broad shoulders and one scoop, so there is room for a hat
  footCurve = (x) => 0.485 + 0.12 * x * x;
function build({ state = 'made', quilt = 'moon', colors = {} } = {}) {
  const kind = QUILT[quilt] ? quilt : 'moon', col = { quilt: QUILT[kind], patch: PATCH, linen: LINEN, ...Object.fromEntries(Object.entries(colors || {}).filter(([, v]) => v)) };
  const mat = atlasMat('pine_bed3:' + [kind, col.wood || '', col.quilt, col.patch, col.linen].join(), S, S, painter(kind, col)), m = new Model(), up = state === 'up';
  // --- frame
  const px = 0.6715, pz = 0.9215, W = 0.135, post = (h) => wrap(beam(W, 0, h, W, 0.012, { open: 1 }), (x, y, z, n) => [R.post, Math.abs(n.x) > Math.abs(n.z) ? z / W + 0.5 : x / W + 0.5, y]);
  const cap = (y) => wrap(beam(0.157, y, y + 0.055, 0.157, 0.013, { top: 0.7 }), (x, y2, z, n) => [R.knob, x / 0.16 + 0.5, n.y > 0.5 ? z / 0.16 + 0.5 : (y2 - y) / 0.13]);
  for (const s of [1, -1]) { m.add(post(0.95), mat, { p: [s * px, 0, -pz] }); m.add(cap(0.945), mat, { p: [s * px, 0, -pz] }); m.add(post(0.565), mat, { p: [s * px, 0, pz] }); m.add(cap(0.563), mat, { p: [s * px, 0, pz] });
    m.add(wrap(beam(0.06, 0.15, 0.31, 1.78, 0.012, { open: 2 }), (x, y, z, n) => [R.rail, z / 1.8 + 0.5, Math.abs(n.y) > 0.5 ? x / 0.17 + 0.5 : (y - 0.15) / 0.16]), mat, { p: [s * 0.688, 0, 0] }); }
  for (const [f, z, r, top, n] of [[headCurve, -pz, R.head, 1, 16], [footCurve, pz, R.foot, 0.56, 6]]) {
    m.add(wrap(bent(f, 0.665, 0.07, 0.095, n), (x, y, q, N) => [R.cap, x / 1.4 + 0.5, Math.abs(N.z) > 0.6 ? (y - f(x)) / 0.085 + 0.9 : q / 0.1 + 0.5]), mat, { p: [0, 0, z] });
    m.add(wrap(infill((x) => f(x) - 0.03, 0.64, 0.2, 0.035, n / 2), (x, y, q, N) => [r, (N.z > 0 ? x : -x) / 1.28 + 0.5, (y - 0.2) / (top - 0.2)]), mat, { p: [0, 0, z] });
    m.add(wrap(beam(1.29, 0.15, 0.25, 0.075, 0.012, { open: 0 }), (x, y, q, n) => [R.rail, x / 1.8 + 0.5, Math.abs(n.y) > 0.5 ? q / 0.1 + 0.5 : (y - 0.15) / 0.1]), mat, { p: [0, 0, z] });
  }
  m.add(wrap(new THREE.BoxGeometry(1.32, 0.04, 1.8).translate(0, 0.222, 0), () => [R.deep, 0.5, 0.5]), mat); // the slatted base, in shadow
  // --- bedding
  const bed = m.node('mattress', [0, BASE, 0]), B = (y) => y - BASE, T = 0.53;
  m.add(wrap(beam(1.19, 0, 0.21, 1.66, 0.035), (x, y, z, n) => (n.y > 0.6 ? [R.linen, z / 1.75 + 0.5, x / 1.24 + 0.5] : [R.tick, Math.abs(n.x) > Math.abs(n.z) ? z / 1.8 + 0.5 : x / 1.8 + 0.5, y / 0.21])), mat, { in: bed, p: [0, 0, -0.015], ao: false });
  const half = [PX / 2, PX, PX * 1.5, 0.58, PX * 2, 0.74, PX * 2.5, PX * 2.5], AX = [...half.map((a) => -a).reverse(), 0, ...half], NC = AX.length, tuck = (i) => i === 0 || i === NC - 1, U = (a) => a / PX / 5 + 0.5;
  const FX = AX.filter((a) => Math.abs(a) !== PX / 2 && Math.abs(a) !== 0.74);
  const from = up ? 3 : 0, plump = (i) => ![5, 7, 9, 11].includes(i);
  m.add(cloth(11 - from, NC, (i, j0) => { const j = j0 + from, a = AX[i], lie = [0.022, 0.075, 0.11][j - 8] ?? 0; // the last row of patches goes over the foot of the mattress
    const z = j < 8 ? j * PZ / 2 - 0.345 : [0.838, 0.866, 0.868][j - 8], v = j < 8 ? j / 8 : [0.927, 0.973, 1][j - 8], y = T - lie + (j < 8 ? 0.024 * (j % 2 ? 1 : 0.35) * (plump(i) ? 1 : 0.2) : 0);
    const wave = Math.sin(z * 9 + Math.sign(a) * 1.3), [x, Y] = over(a, y, (j > 8 ? -0.012 : 0) + 0.007 * wave * sstep(0.6, 0.8, Math.abs(a)), 0.012 * wave); return [tuck(i) ? x * 0.95 : x, B(tuck(i) ? Y + 0.004 : Math.max(Y, 0.33)), z, U(a), v]; }, R.quilt), mat, { in: bed, ao: false, shade: (x, y) => 0.8 + 0.2 * sstep(0.08, 0.26, y) });
  { const zs = up ? [[0.2, -0.004, 1], [0.196, 0.03, 0.97], [0.1, 0.06, 0.66], [0.0, 0.055, 0.4], [-0.07, 0.01, 0.2], [-0.075, -0.07, 0]] : [[-0.27, -0.004, 1], [-0.274, 0.02, 0.97], [-0.36, 0.034, 0.6], [-0.45, 0.028, 0.3], [-0.488, -0.004, 0.1], [-0.49, -0.07, 0]]; zs.reverse();
    m.add(cloth(6, FX.length, (i, j) => { const a = FX[i], tuck = (k) => k === 0 || k === FX.length - 1, [z, l, v] = zs[j], [x, Y] = over(a, T, l, -0.01 + 0.01 * Math.sin(a * 9)); return [tuck(i) ? x * 0.95 : x, B(Math.max(Y, 0.337 + 0.008 * Math.sin(z * 14))), z + (up ? 0.045 * Math.sin(a * 3) : 0), U(a), v]; }, R.fold), mat, { in: bed, ao: false, shade: (x, y) => 0.84 + 0.16 * sstep(0.08, 0.26, y) }); }
  // --- pillows: plump, fuller at the back, pinched corners, a dent where the head goes. The belly sinks 2 cm into the sheet, so its buried middle is left open
  const pil = m.node('pillow', [0, B(0.46), -0.66], bed), w = 0.585, d = 0.38, N = 8, O = 6;
  const pt = (i, j) => { const a = i / N * 2 - 1, b = j / O * 2 - 1, A = Math.sin(a * 1.5708), D = Math.sin(b * 1.5708); return [A * w / 2 * (1 - 0.05 * (1 - D * D)), 0.008 + (0.145 - 0.025 * D) * Math.pow((1 - A ** 4) * (1 - D ** 4), 0.6) - 0.045 * Math.exp(-(A * A * 5 + D * D * 5)), D * d / 2 * (1 - 0.09 * (1 - A * A)), i / N, j / O]; };
  for (const s of [1, -1]) { const g = up && s > 0 ? { p: [0.29, 0, 0.03], r: [0.03, 0.22, 0] } : { p: [s * 0.305, 0, 0], r: [0.03, s * -0.07, 0] }; m.add(cloth(O + 1, N + 1, pt, R.pillow), mat, { in: pil, ao: false, ...g });
    const rim = []; for (let i = 0; i < N; i++) rim.push(pt(i, 0)); for (let j = 0; j < O; j++) rim.push(pt(N, j)); for (let i = N; i > 0; i--) rim.push(pt(i, O)); for (let j = O; j > 0; j--) rim.push(pt(0, j));
    const L = rim.length, pos = [], idx = []; rim.forEach((q) => pos.push(q[0], q[1], q[2])); for (let i = 0; i < L; i += 2) pos.push(rim[i][0] * 0.8, rim[i][1] - 0.026, rim[i][2] * 0.8);
    for (let i = 0; i < L; i += 2) { const a = i, b = a + 1, c = (i + 2) % L, A = L + i / 2, C = L + (i / 2 + 1) % (L / 2); idx.push(A, a, b, A, b, C, C, b, c); } m.add(wrap(mesh(pos, null, idx), () => [R.blank, 0.5, 0.5]), mat, { in: pil, ao: false, ...g }); }
  return m.done({ ao: 0.4 });
}
export default {
  id: 'home_f_base_pine_bed', label: 'Pine Bed', family: 'Furniture', size: [1.5, 1, 2], build,
  palette: [{ key: 'wood', label: 'Wood', design: PINE.panel.base }, { key: 'quilt', label: 'Quilt', design: QUILT.moon }, { key: 'patch', label: 'Pale patches', design: PATCH }, { key: 'linen', label: 'Sheet and pillows', design: LINEN }],
  animate(g, t) { // somebody lands on it: the bedding sinks, springs back and settles
    const k = ((t % PERIOD) + PERIOD) % PERIOD, q = k < 0.1 ? -0.3 * sstep(0, 0.1, k) : -0.3 * Math.exp(-4 * (k - 0.1)) * Math.cos(12 * (k - 0.1)) * (1 - sstep(1.8, 2.7, k));
    const b = g.getObjectByName('mattress'), p = g.getObjectByName('pillow'); if (b) b.scale.y = 1 + q; if (p) p.position.y = 0.21 + Math.max(0, q) * 0.06;
  },
  variants: [{ label: 'Moon quilt', opts: {} }, { label: 'Moon quilt, just got up', opts: { state: 'up' } }, { label: 'Rose quilt', opts: { quilt: 'rose' } }, { label: 'Lilac quilt', opts: { quilt: 'lilac' } }],
  hitbox: [
    { type: 'box', size: [1.4, 0.54, 1.7], pos: [0, 0, 0], bouncy: true, note: 'bedding: bounces Pip gently, a ground pound bounces him higher' },
    { type: 'box', size: [1.5, 0.7, 0.15], pos: [0, 0, -0.925], note: 'headboard, the scoop' },
    { type: 'box', size: [0.47, 0.87, 0.15], pos: [-0.515, 0, -0.925], note: 'headboard, left shoulder' }, { type: 'box', size: [0.47, 0.87, 0.15], pos: [0.515, 0, -0.925], note: 'headboard, right shoulder' },
    { type: 'box', size: [1.5, 0.54, 0.15], pos: [0, 0, 0.925], note: 'footboard' },
  ],
  blurb: 'A pine bed with a patchwork moon quilt and two pillows. The headboard is now a full, curved one, the pillows sit properly on the sheet, and the last row of patches folds over the foot.',
  notes: 'A joiner\'s pine bed: four pegged posts and upright boards, with a dark cap rail that runs out level from the head posts and dips in the middle, where a sleeper\'s hat rests. A striped mattress, a patchwork quilt with moons, roses or lilac sprigs sewn on, a turned-down sheet and two pillows lie on it. The bedding sinks and springs back when somebody lands on it, and the quilt is pushed down when somebody has just got up.',
};
