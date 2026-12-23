// Beach games family: one painted enamel for everything (colours live in the vertices), raked sand, puffy striped padding, a toy whistle,
// shells, inflatable palms and fat painted numbers. Used by match_controller, volley_net and volley_controller.
import { M, V3, TAU, THREE, mats, paint, css, rng, softBlobs, mix, clamp, lathe, tube, extrude, ball, circlePts, starPts, warp } from '../worldkit.js';

export const P = { cream: 0xfff3d8, sand: 0xffe6ae, sandDeep: 0xf3c981, coral: 0xff6a5a, coralDark: 0xe04a48, lagoon: 0x2fa8ec, lagoonDeep: 0x1e83d2, mint: 0x4fdcae, mintDark: 0x27b48c, red: 0xf0392f, blue: 0x2f7bee, honey: 0xf0b765, honeyDark: 0xd8913f, palm: 0x4cc74e, palmLight: 0x8fe05a, plum: 0x4a3a78, sun: 0xffd23a };
export const enamel = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.05 });
export const timber = () => mats.wood(0xf0b765);
export const paintV = (g, fn) => { const p = g.attributes.position, c = new Float32Array(p.count * 3), q = new THREE.Color(); for (let i = 0; i < p.count; i++) q.set(fn(p.getX(i), p.getY(i), p.getZ(i))).toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };

// ---------------------------------------------------------------- textures
// raked beach: long soft combed waves with pale crests, a few smooth patches. 2 m, runs along U
export const sandTex = () => paint('beachSand', 256, 256, 2, (g, w, h) => {
  g.fillStyle = '#fdf5e4'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 6, 26, 24, 70, ['#d9a35c', '#ffffff'], 0.16); g.lineCap = 'round';
  const n = 8; for (let i = 0; i < n; i++) { const y = i / n * h; for (const [o, c, lw] of [[0, 'rgba(200,132,58,0.26)', 9], [11, 'rgba(255,255,255,0.75)', 8]]) for (const q of [-h, 0, h]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (let x = -8; x <= w + 8; x += 8) { const Y = y + o + q + Math.sin(x / w * TAU) * 7 + Math.sin(x / w * TAU * 2 + 1) * 2; x < 0 ? g.moveTo(x, Y) : g.lineTo(x, Y); } g.stroke(); } }
  const R = rng(4); for (let i = 0; i < 40; i++) { g.fillStyle = R() < 0.5 ? 'rgba(190,120,60,0.35)' : 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(4 + R() * (w - 8), 4 + R() * (h - 8), 1 + R() * 1.4, 0, TAU); g.fill(); } });
// soft foam mat: metre tiles in two close tones with a rounded seam. 2 m
export const matTex = () => paint('beachMat', 256, 256, 2, (g, w, h) => {
  g.fillStyle = '#dfe9f0'; g.fillRect(0, 0, w, h); const s = w / 2; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { g.fillStyle = (i + j) % 2 ? '#ffffff' : '#eef5f8'; g.beginPath(); g.roundRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3, 14); g.fill(); }
  softBlobs(g, w, h, 11, 18, 24, 60, ['#8fb4cc', '#ffffff'], 0.1); });
// knotted cord net on nothing. 0.3 m
export const netTex = () => paint('beachNet', 64, 64, 0.3, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,0.13)'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.fillRect(0, h / 2 - 5, w, 10); g.fillRect(w / 2 - 5, 0, 10, h); g.beginPath(); g.arc(w / 2, h / 2, 10, 0, TAU); g.fill(); });

// ---------------------------------------------------------------- toys
// one puffy band of padding, r at the waist, from y = 0 to h
export const puffRing = (r, h, seg = 12) => lathe([[r * 0.88, 0], [r * 1.01, h * 0.2], [r * 1.01, h * 0.8], [r * 0.88, h]], { seg, fillet: 0, cos: 0.2 });
// striped padded sleeve; cols alternate. adds to m
export function padding(m, x, z, y0, y1, r, cols, { seg = 12, pitch = 0.26, node } = {}) { const n = Math.max(2, Math.round((y1 - y0) / pitch)), h = (y1 - y0) / n; for (let i = 0; i < n; i++) m.add(puffRing(r, h + 0.004, seg), enamel(), { p: [x, y0 + i * h, z], tone: cols[i % cols.length], in: node }); }
// Whistle, side view in the XY plane, mouth to +X; the drum (radius 0.3) is centred on the origin. About 1.05 long and `d` deep.
export function whistle(m, node, { s = 1, d = 0.38, body = P.mint, lip = P.cream, pea = P.coral, p = [0, 0, 0], r = [0, 0, 0] } = {}) {
  const E = enamel(), out = []; for (let i = 0; i <= 12; i++) { const a = mix(97, 372, i / 12) * Math.PI / 180; out.push([Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0]); }
  const body2 = [...out, [0.44, 0.1, 0.06], [0.5, 0.11, 0], [0.5, 0.3, 0], [0.2, 0.3, 0.02], [0.13, 0.13, 0.03], [0.02, 0.16, 0.03]];
  const g = new THREE.Matrix4().compose(V3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V3(s, s, s)), put = (geo, tone, q = [0, 0, 0], rr = [0, 0, 0]) => { const h = geo.index ? geo.toNonIndexed() : geo; h.applyMatrix4(new THREE.Matrix4().compose(V3(...q), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rr)), V3(1, 1, 1))); h.applyMatrix4(g); m.add(h, E, { in: node, tone }); };
  put(extrude(body2, d, { bevel: 0.05, bseg: 1, steps: 1 }), body);
  put(extrude([[0.47, 0.095, 0.03], [0.8, 0.135, 0.04], [0.8, 0.29, 0.04], [0.47, 0.32, 0.03]], d * 0.98, { bevel: 0.05, bseg: 1, steps: 1 }), lip);
  put(ball(0.105, 8, 6), pea, [0.085, 0.17, 0]);
  for (const f of [1, -1]) { put(extrude(circlePts(0.17, 12), 0.05, { bevel: 0.022, bseg: 1 }), lip, [0, -0.02, f * d / 2]); put(ball(0.075, 8, 4, 1, 1, 0.55), pea, [0, -0.02, f * (d / 2 + 0.02)]); }
  put(tube(Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU; return [Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0]; }), 0.028, 0.028, { closed: true, seg: 5, rings: 8, up: V3(0, 0, 1) }), P.coral, [-0.365, 0.06, 0]);
}
// scallop shell lying on y = 0, fan to +Z, about 2r across
export function shell(r = 0.2, seg = 22) { const g = ball(1, seg, seg > 20 ? 5 : 4); return warp(g, (v) => { const a = Math.atan2(v.x, v.z), k = 1 + 0.09 * Math.cos(a * 11) * clamp(0.6 + v.z), q = clamp((v.z + 1) / 1.1); v.x *= k * mix(0.34, 1, q ** 0.7); v.z *= k; v.y = Math.max(0, v.y) * (0.36 + 0.1 * Math.cos(a * 11)); v.multiplyScalar(r); }, 0.2); }
export const starfish = (r = 0.22) => extrude(starPts(r, r * 0.45, 5).map(([a, b], i) => [a, b, i % 2 ? r * 0.1 : r * 0.3]), 0.08, { bevel: 0.035, bseg: 1, steps: 1 }).rotateX(-Math.PI / 2);
// inflatable palm: a stack of flared striped cuffs with a crown of puffy leaves and two coral coconuts
export function palm(m, x, z, y0, y1, { r = 0.17, cols = [P.honey, P.cream], face = 0, seed = 1, leaf = 0.62, node, leaves = 7 } = {}) {
  const E = enamel(), n = Math.max(3, Math.round((y1 - y0) / 0.29)), h = (y1 - y0) / n, R = rng(seed);
  m.add(lathe([[0, 0], [r * 1.75, 0], [r * 1.7, 0.08], [r * 1.15, 0.15]], { seg: 12, fillet: 0.04, steps: 1 }), E, { p: [x, y0, z], tone: P.coral });
  for (let i = 0; i < n; i++) { const q = r * mix(1.05, 0.86, i / n); m.add(lathe([[q * 0.76, 0], [q * 1.04, h * 0.62], [q * 1.06, h * 0.9], [q * 0.7, h * 1.02]], { seg: 11, fillet: 0, cos: 0.4 }), E, { p: [x, y0 + 0.05 + i * h * 0.97, z], tone: cols[i % 2], r: [0, i, 0] }); }
  for (let i = 0; i < leaves; i++) { const a = face + (i + 0.5) / leaves * TAU, L = leaf * (0.92 + R() * 0.16), up = L * (0.34 + 0.09 * (i % 2)), c = Math.sin(a), s = Math.cos(a);
    const g = tube([[c * 0.03, 0, s * 0.03], [c * L * 0.42, up, s * L * 0.42], [c * L * 0.8, up * 0.75, s * L * 0.8], [c * L * 1.02, up * 0.05, s * L * 1.02]], (v) => L * 0.25 * Math.pow(Math.sin(Math.PI * clamp(v * 0.93 + 0.07)), 0.7) * (Math.round(v * 9) % 2 ? 1.1 : 0.74) + 0.012, (v) => 0.045 * (1 - v * 0.6), { seg: 4, rings: 9, caps: false });
    m.add(g, E, { p: [x, y1 + 0.03, z], tone: i % 2 ? P.palm : P.palmLight, in: node }); }
  for (const s of [-1, 1]) m.add(ball(r * 0.48, 8, 6), E, { p: [x + s * r * 0.6, y1 - 0.02, z + 0.7 * r * s], tone: P.coral });
}

// ---------------------------------------------------------------- painted numbers: flat ribbons with round ends
const arc = (cx, cy, rx, ry, a, b, n = 9) => Array.from({ length: n }, (_, i) => { const t = mix(a, b, i / (n - 1)) * Math.PI / 180; return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]; });
// box x -0.32..0.32, y -0.5..0.5 (stroke centres)
const G = {
  0: [arc(0, 0, 0.31, 0.5, 90, 450, 21)], 1: [[[-0.2, 0.3], [0.05, 0.5], [0.05, -0.5]]], 2: [[...arc(0, 0.2, 0.3, 0.3, 165, -28, 10), [-0.29, -0.5], [0.32, -0.5]]],
  3: [arc(-0.02, 0.25, 0.27, 0.25, 155, -90, 10), arc(-0.02, -0.24, 0.32, 0.26, 90, -155, 11)], 4: [[[0.1, 0.5], [-0.33, -0.18], [0.34, -0.18]], [[0.14, 0.12], [0.14, -0.5]]],
  5: [[[0.27, 0.5], [-0.22, 0.5], [-0.27, 0.06], ...arc(-0.01, -0.18, 0.31, 0.32, 105, -150, 11)]], 6: [arc(0, -0.18, 0.31, 0.32, 90, 450, 17), [[0.16, 0.5], [-0.12, 0.24], [-0.27, 0], [-0.31, -0.18]]], 7: [[[-0.3, 0.5], [0.31, 0.5], [-0.07, -0.5]]],
  8: [arc(0, 0.26, 0.25, 0.24, 90, 450, 15), arc(0, -0.24, 0.31, 0.26, 90, 450, 17)], 9: [arc(0, 0.18, 0.31, 0.32, 90, 450, 17), [[-0.16, -0.5], [0.12, -0.24], [0.27, 0], [0.31, 0.18]]], ':': [[[0, 0.2], [0, 0.22]], [[0, -0.2], [0, -0.22]]], '-': [[[-0.25, 0], [0.25, 0]]],
};
function ribbon(pts, w, out) {
  const n = pts.length, loop = n > 3 && Math.hypot(pts[0][0] - pts[n - 1][0], pts[0][1] - pts[n - 1][1]) < 1e-3, L = [], tri = (a, b, c) => out.push(a[0], a[1], 0, b[0], b[1], 0, c[0], c[1], 0);
  for (let i = 0; i < n; i++) { const p = pts[i], a = pts[loop && !i ? n - 2 : Math.max(0, i - 1)], b = pts[loop && i === n - 1 ? 1 : Math.min(n - 1, i + 1)]; const d = (u, v) => { const x = v[0] - u[0], y = v[1] - u[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; }; const d0 = i || loop ? d(a, p) : d(p, b), d1 = i < n - 1 || loop ? d(p, b) : d0; let nx = -(d0[1] + d1[1]), ny = d0[0] + d1[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; const k = w / Math.max(0.55, -nx * d1[1] + ny * d1[0]); L.push([[p[0] + nx * k, p[1] + ny * k], [p[0] - nx * k, p[1] - ny * k]]); }
  for (let i = 0; i < n - 1; i++) { tri(L[i][1], L[i + 1][1], L[i + 1][0]); tri(L[i][1], L[i + 1][0], L[i][0]); }
  if (!loop) for (const p of [pts[0], pts[n - 1]]) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, b = (i + 1) / 10 * TAU; tri(p, [p[0] + Math.cos(a) * w, p[1] + Math.sin(a) * w], [p[0] + Math.cos(b) * w, p[1] + Math.sin(b) * w]); }
}
const flat = (pos) => { const g = new THREE.BufferGeometry(), n = pos.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i % 3 === 2 ? 1 : 0)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2)); return g; };
// text centred on the origin, facing +Z: h = height of the figures, w = half stroke, both in metres
export function figures(text, h, w, { squeeze = 1, gap = 0.1 } = {}) { const out = [], wid = (c) => (c === ':' ? 0.04 : c === '1' ? 0.36 : 0.64), H = h - 2 * w, all = [...text].reduce((s, c) => s + wid(c) * H * squeeze + 2 * w + gap * h, -gap * h); let x = -all / 2; for (const c of text) { const cw = wid(c) * H * squeeze + 2 * w; for (const s of G[c] || []) ribbon(s.map(([a, b]) => [x + cw / 2 + (a + (c === '1' ? 0.07 : 0)) * H * squeeze, b * H]), w, out); x += cw + gap * h; } return flat(out); }
// keep the triangles on one side of y = 0 (side 1 above, -1 below)
export function clipY(g, side) { g = g.index ? g.toNonIndexed() : g; const A = ['position', 'normal', 'uv'].map((k) => g.attributes[k]), out = [[], [], []], y = (i) => side * A[0].getY(i), get = (i) => A.map((a) => Array.from(a.array.slice(i * a.itemSize, (i + 1) * a.itemSize))), cut = (p, q, t) => p.map((v, k) => v.map((e, j) => mix(e, q[k][j], t)));
  for (let i = 0; i < A[0].count; i += 3) { const poly = []; for (let j = 0; j < 3; j++) { const a = i + j, b = i + (j + 1) % 3, ya = y(a), yb = y(b); if (ya >= 0) poly.push(get(a)); if ((ya >= 0) !== (yb >= 0)) poly.push(cut(get(a), get(b), ya / (ya - yb))); } for (let j = 1; j < poly.length - 1; j++) for (const v of [poly[0], poly[j], poly[j + 1]]) v.forEach((e, k) => out[k].push(...e)); }
  const o = new THREE.BufferGeometry(); ['position', 'normal', 'uv'].forEach((k, n) => o.setAttribute(k, new THREE.Float32BufferAttribute(out[n], n === 2 ? 2 : 3))); return o; }
export const disc = (r, a0 = 0, a1 = TAU, n = 28) => { const out = []; const k = Math.max(1, Math.ceil((a1 - a0) / TAU * n)); for (let i = 0; i < k; i++) { const a = a0 + (a1 - a0) * i / k, b = a0 + (a1 - a0) * (i + 1) / k; out.push(0, 0, 0, Math.sin(b) * r, Math.cos(b) * r, 0, Math.sin(a) * r, Math.cos(a) * r, 0); } return flat(out); }; // clockwise from the top
export const strip = (a, b, w) => { const out = []; ribbon([a, b], w, out); return flat(out); };
export const put = (g, x = 0, y = 0, z = 0, ry = 0) => { const q = g.clone(); q.translate(x, y, z); if (ry) q.rotateY(ry); return q; };
// drop the triangles that look straight back: for things fixed flat on a face, nobody ever sees them
export function noBack(g) { g = g.index ? g.toNonIndexed() : g; const A = ['position', 'normal', 'uv'], n = g.attributes.normal, out = [[], [], []]; for (let i = 0; i < n.count; i += 3) if (n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2) > -2.2) A.forEach((k, j) => { const a = g.attributes[k]; out[j].push(...a.array.slice(i * a.itemSize, (i + 3) * a.itemSize)); }); const o = new THREE.BufferGeometry(); A.forEach((k, j) => o.setAttribute(k, new THREE.Float32BufferAttribute(out[j], j === 2 ? 2 : 3))); return o; }
