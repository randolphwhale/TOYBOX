import { Model, M, THREE, V3, TAU, mix, clamp, sstep, lathe, tube, extrude, rectPts, picture, tint, css, rng, smooth } from '../worldkit.js';
import { plank, wood, iron, PINE } from './_scenery_craft.js';
// Third round. One family: a paved ring, a goods bench with one hollow for every item it can hold, and a gauge along its front. Four centrepieces.
// The game drives it with setStock(group, stock, progress, pop). Nodes: 'item0'..'item11' (goods on the bench), 'next' (the one being made), 'fill' (gauge, scale.x 0..1).
const WOOD = PINE, CREAM = 0xfff0cc, STONE = 0x98a0bd, STRAW = 0xffce62, IRON = 0x5a6683, SOIL = 0x9a6238; // main colours; every other shade comes from these or from the product colour
const PRODUCT = { bush: 0xe8264f, hive: 0xffb00a, mine: 0x2cc4f2, crate: 0x3a7bea }, NAMED = { berry: 0xe8264f, honey: 0xffb00a, gem: 0x2cc4f2, grape: 0x9a63e0 };
const LOOKS = Object.keys(PRODUCT), DARK = 0xb5846a, CZ = -0.28; // DARK: tone of the frame timber; CZ: where the centrepiece stands
const setup = (o = {}) => { const look = LOOKS.includes(o.look) ? o.look : 'bush', cap = clamp(Math.round(o.cap ?? 6), 1, 12); return { look, cap, stock: clamp(Math.round(o.stock ?? Math.ceil(cap / 2)), 0, cap), progress: clamp(o.progress ?? 0.55), pc: new THREE.Color(o.color ? NAMED[o.color] ?? o.color : PRODUCT[look]).getHex() }; };

// ------------------------------------------------------------------ painted surfaces
// One white-based sheet for ring, straw, stone, leaves and hollows; the colour comes from the vertices. Cells in pixels [x, y, w, h].
const S = 256, CELL = { facet: [0, 0, 128, 128], straw: [128, 0, 128, 128], slab: [0, 128, 128, 64], leaf: [0, 192, 64, 64], cup: [64, 192, 64, 64], plain: [136, 136, 40, 40] };
const at = ([x, y, w, h], u, v) => [(x + 1.5 + clamp(u) * (w - 3)) / S, 1 - (y + 1.5 + (1 - clamp(v)) * (h - 3)) / S];
const sheet = () => picture('md_producer_sheet', S, S, (g) => {
  const R = rng(17), cell = (c, fn) => { g.save(); g.beginPath(); g.rect(...c); g.clip(); g.translate(c[0], c[1]); fn(c[2], c[3]); g.restore(); };
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  const grad = (w, h, a, b) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, w, h); };
  cell(CELL.facet, (w, h) => { // one stone or crystal chip, as a triangle: pale worn edges, a soft inner fall of tone
    grad(w, h, '#f4f2f6', '#cdc6dc'); const tri = (k) => { g.beginPath(); g.moveTo(w / 2, k * 1.6); g.lineTo(w - k * 1.3, h - k); g.lineTo(k * 1.3, h - k); g.closePath(); };
    g.lineJoin = 'round'; for (const [l, a] of [[15, 0.3], [9, 0.45], [4, 0.9]]) { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = l; tri(0); g.stroke(); }
    g.fillStyle = 'rgba(120,104,150,0.16)'; g.beginPath(); g.moveTo(44, 84); g.lineTo(66, 70); g.lineTo(74, 88); g.closePath(); g.fill(); });
  cell(CELL.straw, (w, h) => { // one coil of straw rope, bound to its neighbour with a flat slanting stitch
    const q = g.createLinearGradient(0, 0, 0, h); for (const [t, c] of [[0, '#e0a064'], [0.14, '#fff4d6'], [0.45, '#ffffff'], [0.72, '#efc690'], [0.9, '#b87444'], [1, '#8e4c2e']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (let i = 0; i < 30; i++) { const y = R() * h, x = R() * w; g.strokeStyle = R() < 0.6 ? 'rgba(150,84,34,0.26)' : 'rgba(255,252,226,0.6)'; g.lineWidth = 2 + R() * 2; for (const dx of [-w, 0, w]) { g.beginPath(); g.moveTo(x + dx - 34, y + 7); g.quadraticCurveTo(x + dx, y - 3, x + dx + 34, y - 6); g.stroke(); } }
    for (const [l, c, dx] of [[15, 'rgba(140,74,30,0.4)', 2], [10, '#e0a462', 0], [4, '#f8d79c', -2]]) { g.strokeStyle = c; g.lineWidth = l; g.lineCap = 'butt'; g.beginPath(); for (const o of [-w / 4, w / 4]) { g.moveTo(w * 0.38 + dx + o, h + 6); g.quadraticCurveTo(w * 0.44 + dx + o, h * 0.45, w * 0.62 + dx + o, -6); } g.stroke(); } });
  cell(CELL.slab, (w, h) => { grad(w, h, '#ffffff', '#f0ebee'); for (const [l, a] of [[9, 0.12], [5, 0.2]]) { g.strokeStyle = `rgba(110,70,90,${a})`; g.lineWidth = l; g.strokeRect(6, 6, w - 12, h - 12); } g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(1, 1, w - 2, h - 2);
    g.fillStyle = 'rgba(110,70,90,0.13)'; for (const [x, y, a, b] of [[34, 26, 11, 5], [84, 40, 14, 5], [66, 18, 6, 3]]) { g.beginPath(); g.ellipse(x, y, a, b, 0.2, 0, 7); g.fill(); } });
  cell(CELL.leaf, (w, h) => { grad(w, h, '#f2f5ea', '#ffffff'); const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, 'rgba(60,120,60,0.2)'); q.addColorStop(0.3, 'rgba(60,120,60,0)'); q.addColorStop(0.7, 'rgba(60,120,60,0)'); q.addColorStop(1, 'rgba(60,120,60,0.2)'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,224,0.7)'; g.beginPath(); g.moveTo(w / 2 - 1, 4); g.lineTo(w / 2 + 1, 4); g.lineTo(w / 2 + 3, h - 16); g.lineTo(w / 2 - 3, h - 16); g.fill(); });
  cell(CELL.cup, (w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#5b2c1c'); q.addColorStop(0.6, '#8f5530'); q.addColorStop(1, '#b87840'); g.fillStyle = '#c98a4c'; g.fillRect(0, 0, w, h); g.fillStyle = q; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 6, 0, 7); g.fill(); g.strokeStyle = '#ffdca0'; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 4, 0.35, Math.PI - 0.35); g.stroke(); });
});
const PAINT = () => M(0xffffff, { tex: sheet(), side: THREE.DoubleSide, rim: 0.12 });

// Goods sheet, 128 px, in final colours: left half the body, right column lid, leaf or strap colours.
const goodsTex = (look, pc) => picture(`md_producer_goods_${look}_${pc}`, 128, 128, (g) => {
  const T = (l, s = 0, h = 0) => css(tint(pc, l, s, h)), ell = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
  g.fillStyle = T(0); g.fillRect(0, 0, 128, 128);
  if (look === 'bush') { g.fillStyle = T(-0.17, 0, -0.03); g.fillRect(0, 0, 96, 128); for (let r = 0; r < 5; r++) for (let i = -1; i < 5; i++) { const x = (i + (r % 2) * 0.5) * 24 + 12, y = 14 + r * 25; ell(x, y, 13, 14.5, T(-0.12 + (4 - r) * 0.02, 0, -0.015)); ell(x - 1.5, y - 2.5, 9.5, 10, T(-0.04 + (4 - r) * 0.018)); ell(x - 4, y - 6, 3.6, 3.2, T(0.2, 0, 0.01)); }
    g.fillStyle = '#58b83c'; g.fillRect(96, 0, 32, 128); const q = g.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, '#2c8a3c'); q.addColorStop(1, '#a4e858'); g.fillStyle = q; g.fillRect(96, 0, 32, 128); }
  if (look === 'hive') { const q = g.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, T(0.14, 0, 0.012)); q.addColorStop(0.5, T(0)); q.addColorStop(1, T(-0.12, 0, -0.025)); g.fillStyle = q; g.fillRect(0, 0, 96, 128);
    for (const x of [24, 72]) { g.fillStyle = 'rgba(120,50,10,0.3)'; g.fillRect(x - 12, 52, 24, 40); g.fillStyle = '#fff6df'; g.fillRect(x - 12, 49, 24, 38); g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(x + 17, 18, 4, 84); }
    g.fillStyle = '#fff3d8'; g.fillRect(96, 0, 32, 128); g.fillStyle = '#e2b98a'; for (let i = 0; i < 4; i++) g.fillRect(98 + i * 8, 0, 3, 128); g.fillStyle = '#c4503c'; g.fillRect(96, 22, 32, 10); }
  if (look === 'mine') { g.fillStyle = T(0); g.fillRect(0, 0, 128, 128); const q = g.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, T(0.2)); q.addColorStop(1, T(-0.06, 0, 0.02)); g.fillStyle = q; g.fillRect(0, 0, 64, 128); for (const [l, a] of [[14, 0.25], [6, 0.8]]) { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = l; g.strokeRect(0, 0, 64, 128); }
    g.fillStyle = T(0.3); g.fillRect(64, 0, 64, 64); const p = g.createLinearGradient(0, 64, 0, 128); p.addColorStop(0, T(0.05)); p.addColorStop(1, T(-0.18, 0, 0.03)); g.fillStyle = p; g.fillRect(64, 64, 64, 64); g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 5; g.strokeRect(64, 64, 64, 64); }
  if (look === 'crate') for (const [x, y, top] of [[0, 0, 0], [64, 0, 1], [64, 64, 2]]) { const c = [0xe2ad6a, 0xf3ca8c, 0xc48a4e][top]; g.save(); g.translate(x, y); g.fillStyle = css(c); g.fillRect(0, 0, 64, 64); g.strokeStyle = css(tint(c, 0.14, 0.1)); g.lineWidth = 6; g.strokeRect(0, 0, 64, 64); g.fillStyle = css(tint(c, -0.2, 0, -0.02)); g.fillRect(22, 0, 21, 64); g.fillStyle = T(0); g.fillRect(23, 0, 18, 64); g.fillStyle = T(0.16); g.fillRect(23, 0, 4, 64); if (top === 1) { g.fillStyle = css(tint(c, -0.2, 0, -0.02)); g.fillRect(0, 22, 64, 21); g.fillStyle = T(0.03); g.fillRect(0, 23, 64, 18); g.fillStyle = T(0.16); g.fillRect(0, 23, 64, 4); } g.restore(); }
});
const GOODS = (look, pc) => M(0xffffff, { tex: goodsTex(look, pc), kind: 'gloss', reflect: look === 'crate' ? 0.01 : look === 'mine' ? 0.05 : 0.04, glow: 0.14 });

// Honey, 64 x 128: deep amber at both edges, a clear golden middle, one soft highlight down the left
const honeyTex = (pc) => picture('md_producer_honey_' + pc, 64, 128, (g) => {
  const q = g.createLinearGradient(0, 0, 64, 0); for (const [t, l, h] of [[0, -0.24, -0.055], [0.13, -0.17, -0.045], [0.3, -0.03, -0.012], [0.55, 0, 0], [0.76, -0.05, -0.016], [0.88, -0.17, -0.045], [1, -0.24, -0.055]]) q.addColorStop(t, css(tint(pc, l, 0, h))); g.fillStyle = q; g.fillRect(0, 0, 64, 128);
  const d = g.createLinearGradient(0, 96, 0, 128); d.addColorStop(0, css(tint(pc, -0.16, 0, -0.04), 0)); d.addColorStop(1, css(tint(pc, -0.16, 0, -0.04), 0.9)); g.fillStyle = d; g.fillRect(0, 96, 64, 32);
  g.lineCap = 'round'; g.strokeStyle = 'rgba(255,250,214,0.95)'; g.lineWidth = 6; g.beginPath(); g.moveTo(22, 52); g.lineTo(22, 98); g.stroke();
});

// ------------------------------------------------------------------ small builders
// A run of thick liquid along stops [x, y, z, half width]: half round, its flat side on the wood. Stops turn from flat (z grows) to hanging (y falls).
function drip(stops, thick = 0.05) {
  const n = 6, P = [], T = [], pts = stops.map(([x, y, z, w], i) => { const A = stops[Math.max(0, i - 1)], B = stops[Math.min(stops.length - 1, i + 1)], a = Math.atan2(A[1] - B[1], B[2] - A[2]), k = Math.min(1, w / 0.05 + 0.02) * thick; return Array.from({ length: n + 1 }, (_, j) => { const f = (j / n - 0.5) * Math.PI; return [x + Math.sin(f) * w, y + Math.cos(a) * Math.cos(f) * k, z + Math.sin(a) * Math.cos(f) * k]; }); });
  for (let i = 0; i < pts.length - 1; i++) for (const [r, c] of [[0, 1], [1, 0], [1, 1], [0, 1], [0, 0], [1, 0]]) { P.push(...pts[i + r][(1 - c) * n]); T.push(c * 0.06, 0.5); } // its back, seen where it hangs free
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < n; j++) for (const [r, c] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { P.push(...pts[i + r][j + c]); T.push((j + c) / n, 1 - (i + r) / (pts.length - 1)); }
  return smooth(soup(P, T), 0);
}
const soup = (P, T, C) => { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('uv', new F(T, 2)); if (C) g.setAttribute('color', new F(C, 3)); g.computeVertexNormals(); return g; };
// corner uv for each face of a turned shape: map(row, seg) -> [cell, u0, u1, v0, v1]; rows: [radius, y] from the bottom up. Flat or smooth normals.
function turned(rows, seg, map, { flat = false, turn = 0, tip = [0, 0] } = {}) {
  const P = [], T = [], N = [], pt = (r, i) => { const a = (i + turn) / seg * TAU, k = r === rows.length - 1 ? 1 : 0; return [Math.sin(a) * rows[r][0] + tip[0] * k, rows[r][1], Math.cos(a) * rows[r][0] + tip[1] * k]; };
  const nr = (r, i) => { const a = (i + turn) / seg * TAU, A = rows[Math.max(0, r - 1)], B = rows[Math.min(rows.length - 1, r + 1)]; const n = V3(Math.sin(a) * (B[1] - A[1]), A[0] - B[0], Math.cos(a) * (B[1] - A[1])); return n.normalize().toArray(); };
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < seg; i++) { const uv = map(r, i), q = [[r, i, 0, 0], [r, i + 1, 1, 0], [r + 1, i + 1, 1, 1], [r + 1, i, 0, 1]];
    for (const k of [[0, 1, 2], [0, 2, 3]]) { if (rows[r][0] < 1e-4 && k[1] === 1) continue; if (rows[r + 1][0] < 1e-4 && k[1] === 2) continue; for (const j of k) { const [a, b, u, v] = q[j]; P.push(...pt(a, b)); N.push(...nr(a, b)); const w = rows[a][0] < 1e-4 ? 0.5 : u; T.push(...uv(w, v)); } } }
  const g = soup(P, T); if (!flat) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
// Sawn stick: four long chamfers, square ends (28 triangles). Same painted boards as plank(), for the parts nobody sees end on.
function stick(len, wide, thick, { axis = 'y', seed = 1, bevel = 0.02 } = {}) {
  const R = rng(seed * 131 + 7), c = (R() * 4) | 0, off = R(), b = bevel, W = wide / 2, D = thick / 2, L = len / 2, P = [], T = [], N = [], U = (k) => (c * 56 + 1.5 + k * 53) / 256, E = (k) => (226 + k * 28) / 256;
  const sec = [[W - b, D, 0, 1], [b - W, D, 0, 1], [-W, D - b, -1, 0], [-W, b - D, -1, 0], [b - W, -D, 0, -1], [W - b, -D, 0, -1], [W, b - D, 1, 0], [W, D - b, 1, 0]], put = (q, y, n, uv) => { P.push(q[0], y, q[1]); N.push(...n); T.push(...uv); };
  for (let i = 0; i < 8; i++) { const A = sec[i], B = sec[(i + 1) % 8], side = A[2] && B[2]; for (const [q, y] of [[A, -L], [B, L], [B, -L], [A, -L], [A, L], [B, L]]) put(q, y, [q[2], 0, q[3]], side ? [E(0.5 + q[1] / thick), 0.52 + 0.46 * (y + L) / len] : [U(0.5 + q[0] / wide), y / 1.6 + off]); }
  for (const s of [-1, 1]) for (let i = 1; i < 7; i++) for (const k of s < 0 ? [0, i, i + 1] : [0, i + 1, i]) put(sec[k], s * L, [0, s, 0], [E(0.5 + sec[k][1] / thick), 0.03 + 0.44 * (0.5 + sec[k][0] / wide)]);
  const g = soup(P, T); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); if (axis === 'x') g.rotateZ(-Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2); return g;
}
// A wall of n upright boards, w x h, facing +Z: the seams are painted (2 triangles a board)
function boards(w, h, n, seed = 0, dark = 0.62) {
  const P = [], T = [], C = []; for (let i = 0; i < n; i++) { const x0 = -w / 2 + i * w / n, x1 = x0 + w / n, c = (i + seed) % 4, u = [(c * 56 + 1.5) / 256, (c * 56 + 54.5) / 256], o = ((i * 0.37 + seed * 0.21) % 1);
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { P.push(x ? x1 : x0, y * h, 0); T.push(u[x], y * h / 1.6 + o); const k = y ? dark + 0.12 : dark; C.push(k, k * 0.94, k * 0.9); } } return soup(P, T, C);
}
const add = (m, g, c, o = {}) => m.add(g, PAINT(), { tone: c, ...o });

// Solid cut out by planes [direction, distance, flag]: every face as a polygon
function hull(planes) {
  const L = planes.map(([n, d, cut]) => ({ n: V3(...n).normalize(), d, cut })), out = [];
  for (const f of L) { const a = Math.abs(f.n.y) > 0.9 ? V3(1, 0, 0) : V3(0, 1, 0), x = a.clone().cross(f.n).normalize(), y = f.n.clone().cross(x), o = f.n.clone().multiplyScalar(f.d); let q = [[-3, -3], [3, -3], [3, 3], [-3, 3]].map(([u, v]) => o.clone().addScaledVector(x, u).addScaledVector(y, v));
    for (const h of L) if (h !== f) { const r = []; q.forEach((p, i) => { const w = q[(i + 1) % q.length], s = p.dot(h.n) - h.d, t = w.dot(h.n) - h.d; if (s <= 0) r.push(p); if (s * t < 0) r.push(p.clone().lerp(w, s / (s - t))); }); q = r; if (q.length < 3) break; }
    q = q.filter((p, i) => p.distanceTo(q[(i + 1) % q.length]) > 0.012); if (q.length > 2) out.push({ ...f, q }); }
  return out;
}

// ------------------------------------------------------------------ the goods, about 27 cm, standing on y = 0
const cell128 = (x, y, w, h) => (u, v) => [(x + 1 + u * (w - 2)) / 128, 1 - (y + 1 + (1 - v) * (h - 2)) / 128];
function goodsGeo(look, small = false) {
  if (look === 'bush') { const n = 6, rows = small ? [[0, 0], [0.115, 0.07], [0.12, 0.185], [0, 0.235]] : [[0, 0], [0.088, 0.035], [0.13, 0.125], [0.105, 0.205], [0, 0.235]], b = turned(rows, n, (r, i) => (u, v) => [(i + u) / n * 0.74, (small ? [0, 0.3, 0.75, 1] : [0, 0.16, 0.5, 0.82, 1])[r + v]]), P = [], T = [];
    // five leaves cut from one cap: joined at the crown, folded down over the shoulder of the fruit
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, s = (d, r, y, u, v) => [[Math.sin(a + d) * r, y, Math.cos(a + d) * r], u, v], mid = s(0, 0, 0.254, 0.88, 0.05), L = s(-TAU / 10, 0.052, 0.236, 0.78, 0.3), N = s(TAU / 10, 0.052, 0.236, 0.98, 0.3), K = s(0, 0.1, 0.217, 0.88, 0.6), tip = s(0, small ? 0.124 : 0.129, small ? 0.186 : 0.164, 0.88, 0.97);
      for (const [p, u, v] of small ? [mid, L, tip, mid, tip, N] : [mid, L, K, mid, K, N, L, tip, K, K, tip, N]) { P.push(...p); T.push(u, v); } } return join(b, soup(P, T)); }
  if (look === 'hive') { const n = 8; return join(turned([[0.1, 0], [0.126, 0.035], [0.118, 0.19]], n, (r, i) => (u, v) => [(i + u) / n * 0.74, [0, 0.12, 1][r + v]], { turn: 0.5 }), turned([[0.13, 0.172], [0.106, 0.235], [0, 0.262]], n, (r, i) => cell128(96, r * 34, 32, 32), { turn: 0.5 })); }
  if (look === 'mine') return turned([[0, 0], [0.13, 0.145], [0.083, 0.212], [0, 0.212]], 6, (r) => (r === 0 ? (u, v) => cell128(64, 64, 64, 64)(u, v) : r === 1 ? cell128(0, 0, 64, 128) : (u, v) => cell128(70, 6, 50, 50)(u, v)), { flat: true, turn: 0.5 });
  return join(turned([[0.155, 0], [0.17, 0.2], [0.15, 0.225]], 4, (r) => (u, v) => cell128(0, 0, 64, 64)(u, r ? 0.9 + v * 0.1 : v * 0.9), { flat: true, turn: 0.5 }), (() => { const s = 0.106, y = 0.225, P = [], T = []; for (const [x, z] of [[-1, 1], [1, 1], [1, -1], [-1, 1], [1, -1], [-1, -1]]) { P.push(x * s, y, z * s); T.push(...cell128(64, 0, 64, 64)(x * 0.5 + 0.5, 0.5 - z * 0.5)); } return soup(P, T); })());
}
const join = (...l) => { const o = {}; for (const k of ['position', 'normal', 'uv']) o[k] = l.flatMap((g) => [...g.attributes[k].array]); const g = soup(o.position, o.uv); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.normal, 3)); return g; };

// ------------------------------------------------------------------ shared base
const SHELF = [0.47, 1.36], STEP = [0.66, 1.08], PITCH = 0.262, GAUGE = { y: 0.285, z: 1.615, w: 1.34, h: 0.1 };
const rowsOf = (cap) => (cap > 6 ? [Math.ceil(cap / 2), Math.floor(cap / 2)] : [cap]);
export const slotOf = (i, cap) => { const r = rowsOf(cap), back = i >= r[0], n = r[back ? 1 : 0], k = back ? i - r[0] : i; return [(k - (n - 1) / 2) * PITCH, (back ? STEP : SHELF)[0] + 0.004, (back ? STEP : SHELF)[1]]; };
function ring(m, pc) { // paving laid flush in the turf: long slabs in the product colour, short pale ones between them
  const N = 10, R0 = 1.62, R1 = 1.9, H = 0.05, B = 0.025;
  for (let i = 0; i < N * 2; i++) { const long = i % 2 === 0, full = TAU / N, a0 = (i >> 1) * full + (long ? -0.36 : 0.36) * full, a1 = (i >> 1) * full + (long ? 0.36 : 0.64) * full, g0 = 0.014, st = long ? 2 : 1, P = [], T = [], h = H - (long ? 0 : 0.008);
    const p = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r], quad = (q, uv) => { for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...q[k]); T.push(...at(CELL.slab, ...uv[k])); } }, A = a0 + g0 / 1.8, Z = a1 - g0 / 1.8, b = B / 1.76;
    for (let j = 0; j < st; j++) { const u0 = j / st, u1 = (j + 1) / st, x0 = mix(A + b, Z - b, u0), x1 = mix(A + b, Z - b, u1), y0 = mix(A, Z, u0), y1 = mix(A, Z, u1);
      quad([p(x0, R1 - B, h), p(x1, R1 - B, h), p(x1, R0 + B, h), p(x0, R0 + B, h)], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]);
      quad([p(y0, R1, 0), p(y1, R1, 0), p(x1, R1 - B, h), p(x0, R1 - B, h)], [[u0, 0], [u1, 0], [u1, 0.03], [u0, 0.03]]); quad([p(y1, R0, 0), p(y0, R0, 0), p(x0, R0 + B, h), p(x1, R0 + B, h)], [[u1, 0], [u0, 0], [u0, 0.03], [u1, 0.03]]); }
    quad([p(A, R0, 0), p(A, R1, 0), p(A + b, R1 - B, h), p(A + b, R0 + B, h)], [[0, 0], [1, 0], [1, 0.03], [0, 0.03]]); quad([p(Z, R1, 0), p(Z, R0, 0), p(Z - b, R0 + B, h), p(Z - b, R1 - B, h)], [[0, 0], [1, 0], [1, 0.03], [0, 0.03]]);
    add(m, soup(P, T), long ? pc : CREAM, { ao: false }); }
}
function bench(m, cap, pc) {
  const W = wood(WOOD), two = cap > 6, y = SHELF[0];
  for (const x of [-0.72, 0.72]) { m.add(stick(y - 0.07, 0.4, 0.11, { seed: 2 + x }), W, { p: [x, (y - 0.07) / 2, SHELF[1]], r: [0, Math.PI / 2, 0], tone: DARK }); if (two) m.add(stick(STEP[0] - 0.07, 0.2, 0.11, { seed: 5 + x }), W, { p: [x, (STEP[0] - 0.07) / 2, STEP[1] - 0.02], r: [0, Math.PI / 2, 0], tone: DARK }); }
  m.add(plank(1.74, 0.36, 0.07, { axis: 'x', seed: 3, col: 1 }), W, { p: [0, y - 0.035, SHELF[1] + 0.02], r: [-Math.PI / 2, 0, 0] });
  if (two) { m.add(stick(1.66, 0.27, 0.07, { axis: 'x', seed: 8 }), W, { p: [0, STEP[0] - 0.035, STEP[1]], r: [-Math.PI / 2, 0, 0] }); }
  m.add(stick(1.56, 0.24, 0.05, { axis: 'x', seed: 6 }), W, { p: [0, GAUGE.y, GAUGE.z - 0.05], tone: DARK });
  // gauge: an iron frame with a dark slot; the bar runs inside it from the left
  const { w, h } = GAUGE; m.add(extrude(rectPts(w + 0.1, h + 0.08), 0.06, { bevel: 0.012, round: 0, holes: [rectPts(w, h).reverse()], bseg: 1 }), iron(IRON), { p: [0, GAUGE.y, GAUGE.z], ao: false });
  m.add(new THREE.PlaneGeometry(w + 0.02, h + 0.02), iron(IRON), { p: [0, GAUGE.y, GAUGE.z - 0.022], tone: 0x40304a, ao: false });
  for (let i = 0; i < cap; i++) { const [x, yy, z] = slotOf(i, cap), P = [], T = [], n = 8, r = 0.118; for (let k = 0; k < n; k++) for (const a of [null, k, k + 1]) { const q = a == null ? [0, 0] : [Math.sin(a / n * TAU), Math.cos(a / n * TAU)]; P.push(q[0] * r, 0, q[1] * r); T.push(...at(CELL.cup, 0.5 + q[0] * 0.5, 0.5 - q[1] * 0.5)); } add(m, soup(P, T), 0xffffff, { p: [x, yy + 0.011, z], ao: false }); }
  const f = m.node('fill', [-w / 2, GAUGE.y, GAUGE.z]), bar = extrude(rectPts(w, h - 0.012), 0.05, { bevel: 0.018, round: 0, bseg: 1 }).translate(w / 2, 0, -0.012); m.add(bar, M(pc, { kind: 'gloss', glow: 0.45, reflect: 0.03 }), { in: f, ao: false, shadow: false });
}

// ------------------------------------------------------------------ centrepieces
const LOOK = {
  bush(m, pc) { // a berry bush in a square timber tub
    const W = wood(WOOD), H = 0.5, X = 0.76, Z = 0.56;
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, side = k % 2, d = side ? X : Z, w = (side ? Z : X) * 2;
      m.add(boards(w - 0.1, H - 0.1, side ? 4 : 5, k, 0.8), W, { p: [Math.sin(a) * (d - 0.04), 0.08, CZ + Math.cos(a) * (d - 0.04)], r: [0, a, 0] }); m.add(stick(w - 0.1, 0.15, 0.13, { axis: 'x', seed: k + 2 }), W, { p: [Math.sin(a) * d, H - 0.04, CZ + Math.cos(a) * d], r: [0, a, 0], tone: DARK });
      m.add(stick(H + 0.12, 0.17, 0.17, { seed: k + 7 }), W, { p: [(k & 1 ? 1 : -1) * X, (H + 0.12) / 2, CZ + (k & 2 ? 1 : -1) * Z], tone: DARK }); }
    add(m, soup([-X, 0, Z, X, 0, Z, X, 0, -Z, -X, 0, Z, X, 0, -Z, -X, 0, -Z], Array.from({ length: 6 }, () => at(CELL.plain, 0.5, 0.5)).flat()), SOIL, { p: [0, H - 0.09, CZ] });
    const c = m.node('crown', [0, H - 0.1, CZ]);
    for (const [x, z, R, h, rows] of DOMES) { add(m, leaves([x, z, R, h, rows]), 0xffffff, { in: c, ao: false }); const g = turned([[R * 0.9, 0.17], [R * 0.9, h * 0.44], [R * 0.68, h * 0.74], [0, h * 0.93]], 8, () => () => at(CELL.plain, 0.5, 0.5)), p = g.attributes.position; // the dark inside of the bush, drawn in to pass through the tub
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.18) p.setXYZ(i, clamp(p.getX(i) + x, -X + 0.1, X - 0.1) - x, 0.02, clamp(p.getZ(i) + z, -Z + 0.1, Z - 0.1) - z); g.computeVertexNormals(); add(m, g, DEEP, { in: c, p: [x, 0, z], ao: false }); }
    const small = goodsGeo('bush', true); for (const [l, a, k, s] of BERRIES) { m.add(small, GOODS('bush', pc), { in: c, ...hang(l, a, k, s), s, ao: false }); }
  },
  hive(m, pc) { // a straw skep on a bee bench, honey running out of its door
    const W = wood(WOOD), T = 0.56, z0 = CZ, face = (r, i) => (u, v) => at(CELL.straw, u, (r % 2) * 0.5 + v * 0.5);
    for (const x of [-0.5, 0.5]) { m.add(stick(T - 0.08, 1.1, 0.14, { seed: 3 + x }), W, { p: [x, (T - 0.08) / 2, z0], r: [0, Math.PI / 2, 0], tone: DARK }); }
    m.add(stick(0.9, 0.16, 0.07, { axis: 'x', seed: 9 }), W, { p: [0, 0.25, z0 + 0.3], tone: DARK });
    for (let i = 0; i < 3; i++) m.add(plank(1.56 + [0.04, 0, 0.06][i], 0.51, 0.08, { axis: 'x', seed: i + 1, col: i }), W, { p: [[0.01, -0.01, 0][i], T - 0.04, z0 - 0.5 + i * 0.515], r: [-Math.PI / 2, 0, 0] });
    const n = 7, R = (t) => 0.665 * Math.pow(1 - Math.pow(t, 2.3), 0.52), rows = []; for (let i = 0; i < n; i++) { const t = i / n; if (!i) rows.push([R(0) - 0.02, 0]); rows.push([R(t + 0.5 / n) + 0.035, (i + 0.45) * 0.175], [Math.max(0.1, R(t + 1 / n)) - 0.012, (i + 1) * 0.175]); }
    const lean = (v) => { v.x += 0.05 * v.y * v.y * 0.5; return v; }, body = turned(rows, 14, face); { const p = body.attributes.position, v = V3(); for (let i = 0; i < p.count; i++) { lean(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z); } } add(m, body, STRAW, { p: [0, T, z0] });
    const top = lean(V3(0, n * 0.175, 0)); add(m, turned([[0.12, -0.03], [0.15, 0.04], [0.09, 0.1], [0, 0.12]], 8, face), tint(STRAW, -0.03), { p: [top.x, T + top.y, z0] });
    // door: a dark arch in a collar of straw
    const d = 0.19, arch = [[-d, 0], [-d, 0.13], [-0.12, 0.27], [0, 0.32], [0.12, 0.27], [d, 0.13], [d, 0]], zf = (y) => 0.68 - 0.03 * y / 0.32, P = [], U = []; for (let i = 1; i < 6; i++) for (const k of [0, i + 1, i]) { P.push(arch[k][0], arch[k][1], zf(arch[k][1]) + 0.05); U.push(...at(CELL.plain, 0.5, 0.5)); } add(m, soup(P, U), 0x5a2a18, { p: [0, T, z0], ao: false });
    add(m, tube(arch.map(([x, y]) => [x * 1.12, y * 1.1, zf(y) + 0.045]), 0.05, 0.055, { seg: 5, rings: 9, caps: false, up: V3(0, 0, 1) }), tint(STRAW, 0.06), { p: [0, T, z0], ao: false });
    { const g = m.items.at(-1).g.attributes.uv; for (let i = 0; i < g.count; i++) g.setXY(i, ...at(CELL.straw, (g.getX(i) * 3) % 1, 0.35 + (g.getY(i) * 2 % 1) * 0.3)); }
    // honey: it wells out of the door, folds over the front board and hangs there as one heavy drop, with a smaller run beside it
    const e = z0 + 0.79, honey = M(0xffffff, { tex: honeyTex(pc), kind: 'gloss', reflect: 0.012, glow: 0.1, rim: 0.05 });
    m.add(drip([[0, T - 0.005, z0 + 0.66, 0.13], [0, T - 0.005, z0 + 0.72, 0.16], [0, T - 0.005, e - 0.03, 0.17], [0, T - 0.03, e, 0.16], [0, T - 0.1, e, 0.1], [0, T - 0.18, e, 0.072], [0, T - 0.25, e, 0.082], [0, T - 0.31, e, 0.095], [0, T - 0.355, e, 0.078], [0, T - 0.385, e, 0.04], [0, T - 0.395, e, 0]]), honey, { p: [0.02, 0, 0], ao: false });
    m.add(drip([[0, T - 0.005, e - 0.07, 0.03], [0, T - 0.005, e - 0.03, 0.06], [0, T - 0.03, e, 0.06], [0, T - 0.1, e, 0.045], [0, T - 0.15, e, 0.052], [0, T - 0.18, e, 0.035], [0, T - 0.19, e, 0]], 0.03), honey, { p: [-0.15, 0, 0], ao: false });
    for (let k = 0; k < 2; k++) { const b = m.node('bee' + k), s = CELL.plain, o = { in: b, ao: false }, uv = () => () => at(s, 0.5, 0.5); const g = turned([[0, -0.15], [0.07, -0.11], [0.1, -0.03], [0.1, 0.05], [0.07, 0.12], [0, 0.15]], 7, uv), c = new Float32Array(g.attributes.position.count * 3); const YB = new THREE.Color(0xffc21c), BK = new THREE.Color(0x3a2434); for (let i = 0; i < c.length / 3; i += 3) { const y = (g.attributes.position.getY(i) + g.attributes.position.getY(i + 1) + g.attributes.position.getY(i + 2)) / 3; const q = y > 0.1 || (y > -0.05 && y < 0.04) || y < -0.11 ? BK : YB; for (let j = 0; j < 3; j++) q.toArray(c, (i + j) * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); add(m, g, 0xffffff, { ...o, r: [Math.PI / 2, 0, 0] });
      for (const sx of [-1, 1]) add(m, turned([[0, 0], [0.055, 0.08], [0.06, 0.15], [0, 0.2]], 5, uv), 0xffffff, { ...o, p: [sx * 0.03, 0.07, 0.02], r: [-0.35, 0, -sx * 0.75], s: [1, 1, 0.25] }); }
  },
  mine(m, pc) { // a boulder split by the crystals growing in it
    const top = new THREE.Color(tint(STONE, 0.1, 0.02)), base = new THREE.Color(tint(STONE, -0.02)), low = new THREE.Color(tint(STONE, -0.17, 0.05, 0.02)), edge = new THREE.Color(tint(STONE, 0.2, 0.06)), inn = new THREE.Color(tint(pc, -0.3, -0.12, 0.06)), rind = new THREE.Color(tint(pc, 0.12, -0.05, 0.02));
    const rock = (planes, pos) => { const P = [], T = [], C = []; for (const f of hull(planes)) { if (f.n.y < -0.9) continue; const c = V3(); f.q.forEach((v) => c.add(v)); c.divideScalar(f.q.length); const inset = f.q.map((v) => v.clone().lerp(c, Math.min(0.4, (f.cut ? 0.1 : 0.035) / v.distanceTo(c))));
        const put = (v, col) => { P.push(...v.toArray()); T.push(...at(CELL.facet, 0.5 + (v.x + v.z * 0.6) * 0.3, 0.5 + (v.y - 0.4) * 0.4)); col.toArray(C, C.length); }, k = f.cut ? inn : low.clone().lerp(base, sstep(-0.35, 0.45, f.n.y)).lerp(top, sstep(0.45, 0.95, f.n.y)), foot = (v) => (v.y < 0.02 ? 0.72 : 1), E = f.cut ? rind : k.clone().lerp(edge, 0.6);
        f.q.forEach((v, i) => { const j = (i + 1) % f.q.length, w = f.q[j]; for (const [x, col] of [[v, E], [w, E], [inset[j], k], [v, E], [inset[j], k], [inset[i], k]]) put(x, col.clone().multiplyScalar(foot(x))); if (i > 0 && j > 0) for (const x of [inset[0], inset[i], inset[j]]) put(x, k.clone().multiplyScalar(foot(x))); }); }
      add(m, soup(P, T, C), 0xffffff, { p: pos }); };
    // [direction, distance, cut?]: each boulder is chiselled by planes, so its facets are few, large and crisp
    rock([[[1, 0.42, 0.28], 0.3, 1], [[-1, 0.1, 0.25], 0.62], [[-0.7, 0.75, 0.3], 0.74], [[-0.15, 1, -0.1], 0.93], [[-0.35, 0.3, 1], 0.6], [[-0.75, -0.25, 0.8], 0.64], [[0.25, 0.75, 0.75], 0.78], [[-0.4, 0.5, -1], 0.66], [[-1, 0.35, -0.55], 0.68], [[0.5, 0.15, -1], 0.6], [[0, -1, 0], 0]], [-0.4, 0, CZ - 0.05]);
    rock([[[-1, 0.6, 0.28], 0.3, 1], [[1, 0.12, 0.15], 0.56], [[0.75, 0.8, 0.2], 0.62], [[0.1, 1, 0.05], 0.66], [[0.3, 0.35, 1], 0.56], [[0.85, -0.1, 0.75], 0.6], [[0.45, 0.5, -1], 0.6], [[-0.35, 0.2, -1], 0.6], [[1, 0.2, -0.7], 0.62], [[0, -1, 0], 0]], [0.46, 0, CZ + 0.02]);
    rock([[[0.05, 1, 0.1], 0.2], [[1, 0.5, 0.2], 0.42], [[-1, 0.4, 0.5], 0.5], [[0.3, 0.45, 1], 0.64], [[-0.5, 0.4, 1], 0.62], [[-0.2, 0.35, -1], 0.7], [[0.7, 0.5, -1], 0.7], [[0, -1, 0], 0]], [0.02, 0, CZ + 0.02]); // the bed the crystals stand in
    rock([[[0, 1, 0.15], 0.2], [[1, 0.5, 0.2], 0.2], [[-1, 0.4, 0.5], 0.19], [[0.2, 0.4, 1], 0.17], [[-0.2, 0.4, -1], 0.19], [[0, -1, 0], 0]], [-0.62, 0, CZ + 0.86]);
    const ratio = (c) => { const q = new THREE.Color(c), b = new THREE.Color(pc); return new THREE.Color(...['r', 'g', 'b'].map((k) => Math.min(1.25, (q[k] + 0.02) / (b[k] + 0.02)))); }, col = new THREE.Color(1, 1, 1), pale = new THREE.Color(1.12, 1.12, 1.12), deep = ratio(tint(pc, -0.2, 0.1, 0.05));
    for (const [x, z, h, w, rz, rx, tw] of CRYSTALS) { const g = turned([[w * 0.82, 0.1], [w, h * 0.74], [0, h]], 6, (r) => (r ? cell128(0, 0, 64, 100) : cell128(0, 44, 64, 84)), { flat: true, turn: tw, tip: [w * 0.25, w * 0.15] }), p = g.attributes.position, C = []; for (let i = 0; i < p.count; i++) { const k = p.getY(i) / h; const f = Math.floor(i / 6) % 6; (k < 0.5 ? deep.clone().lerp(col, k * 2) : col.clone().lerp(pale, k * 2 - 1)).multiplyScalar([1, 0.82, 0.94, 0.74, 0.9, 0.8][k > 0.74 && i >= 36 ? Math.floor((i - 36) / 3) % 6 : f]).toArray(C, i * 3); } g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); m.add(g, GOODS('mine', pc), { p: [x, -0.02, CZ + z], r: [rx, 0, rz], ao: false }); }
  },
  crate(m, pc, cap) { // a screw press on a crate: it squeezes boards into a parcel and slides it down the chute
    const W = wood(WOOD), H = 0.86, X = 0.62, Z = 0.46;
    for (const [w, d, a] of [[1.24, Z, 0], [0.92, X, Math.PI / 2], [1.24, Z, Math.PI], [0.92, X, -Math.PI / 2]]) m.add(boards(w - 0.06, H - 0.1, w > 1 ? 5 : 4, w > 1 ? 1 : 2, 0.86), W, { p: [Math.sin(a) * (d - 0.03), 0.05, CZ + Math.cos(a) * (d - 0.03)], r: [0, a, 0] });
    for (const x of [-1, 1]) { for (const z of [-1, 1]) m.add(stick(H, 0.17, 0.17, { seed: 3 + x + z * 2 }), W, { p: [x * (X - 0.02), H / 2, CZ + z * (Z - 0.02)], tone: DARK }); m.add(stick(0.8, 0.14, 0.1, { axis: 'z', seed: 4 + x }), W, { p: [x * X, 0.09, CZ], r: [0, 0, Math.PI / 2], tone: DARK }); m.add(plank(1.14, 0.26, 0.15, { seed: 12 + x }), W, { p: [x * 0.6, H + 0.57, CZ - 0.02], r: [0, Math.PI / 2, 0], tone: DARK }); }
    for (const z of [-1, 1]) m.add(stick(1.12, 0.14, 0.1, { axis: 'x', seed: 6 + z }), W, { p: [0, 0.09, CZ + z * Z], tone: DARK });
    m.add(plank(1.44, 1.08 / 2, 0.08, { axis: 'x', seed: 2 }), W, { p: [0, H, CZ - 0.27], r: [-Math.PI / 2, 0, 0] }); m.add(plank(1.44, 0.54, 0.08, { axis: 'x', seed: 5 }), W, { p: [0, H, CZ + 0.27], r: [-Math.PI / 2, 0, 0] });
    m.add(plank(1.62, 0.26, 0.32, { axis: 'x', seed: 7 }), W, { p: [0, 1.9, CZ - 0.02], tone: DARK });
    const A = [H + 0.03, CZ + 0.5], B = chuteEnd(cap), len = Math.hypot(A[0] - B[0], B[1] - A[1]), tilt = Math.atan2(B[1] - A[1], A[0] - B[0]), mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; // the chute runs from the bed to the bench
    m.add(plank(len, 0.44, 0.05, { seed: 21, col: 1 }), W, { p: [0, mid[0], mid[1]], r: [-tilt, 0, 0] }); for (const x of [-0.24, 0.24]) { m.add(rail(len, 3 + x, (y) => (H + 0.034 - mid[0] - 0.04 + y * Math.sin(tilt)) / Math.cos(tilt)), W, { p: [x, mid[0] + 0.04, mid[1] + 0.01], r: [-tilt, Math.PI / 2, 0], order: 'XYZ', tone: DARK }); m.add(stick(0.68, 0.1, 0.08, { seed: 5 + x }), W, { p: [x * 0.72, 0.42, 0.47], r: [0.93, 0, 0], tone: DARK }); }
    const IR = iron(IRON), s = m.node('screw', [0, 0, CZ - 0.02]); s.position.y = 1.5;
    m.add(lathe([[0.2, 2.03], [0.17, 2.12], [0.1, 2.12]], { seg: 10, fillet: 0, cos: 0.8 }), IR, { p: [0, 0, CZ - 0.02], ao: false });
    m.add(lathe([[0.075, 0], [0.075, 0.86], [0.12, 0.88], [0.12, 1.02], [0, 1.04]], { seg: 8, fillet: 0, cos: 0.7 }), IR, { in: s, ao: false, shade: (x, y) => 1 }); for (let i = 0; i < 5; i++) m.add(lathe([[0.075, -0.045], [0.105, 0], [0.075, 0.045]], { seg: 8, fillet: 0, cos: 0.9 }), IR, { in: s, p: [0, 0.14 + i * 0.13, 0], r: [0.1, 0, 0], ao: false });
    m.add(lathe([[0.035, -0.5], [0.035, 0.5]], { seg: 6, fillet: 0 }), IR, { in: s, p: [0, 0.95, 0], r: [0, 0, Math.PI / 2], ao: false }); for (const x of [-1, 1]) m.add(lathe([[0, -0.1], [0.07, -0.08], [0.085, 0.03], [0.05, 0.09], [0, 0.1]], { seg: 8, fillet: 0, cos: 0 }), M(tint(pc, 0.02), { kind: 'gloss', reflect: 0.12, glow: 0.08 }), { in: s, p: [x * 0.5, 0.95, 0], r: [0, 0, -x * Math.PI / 2], ao: false });
    const pl = m.node('plate', [0, 1.5, CZ - 0.02]); m.add(stick(0.92, 0.56, 0.13, { axis: 'x', seed: 4 }), W, { in: pl, p: [0, -0.06, 0], r: [-Math.PI / 2, 0, 0], tone: DARK }); m.add(lathe([[0.19, 0], [0.15, 0.09], [0.08, 0.09]], { seg: 10, fillet: 0, cos: 0.8 }), IR, { in: s, p: [0, -0.04, 0], ao: false }); // collar: rides with the screw, 4 cm above the plate's own origin
  },
};
// The bush is three rounded domes, in metres from the soil up: [x, z, radius, height, rows of leaves [start 0..1 down the dome, how many, length, turn]].
// Leaves are the size of those on the approved meadow bushes (about half a metre), so a bigger bush has more of them, not bigger ones.
const DOMES = [[0.02, -0.1, 0.66, 1.42, [[0.56, 8, 0.54, 0.5], [0.37, 8, 0.5], [0.18, 6, 0.48, 0.5], [0, 5, 0.48]]], [-0.56, 0.15, 0.48, 0.86, [[0.42, 7, 0.46], [0.19, 5, 0.44, 0.5], [0, 5, 0.4]]], [0.56, 0.13, 0.5, 1.02, [[0.42, 7, 0.5, 0.5], [0.19, 5, 0.46], [0, 5, 0.42, 0.3]]]];
const DEEP = 0x1f7a40, RAMP = [0x248a42, 0x46b84c, 0x66d04c, 0x92e655, 0xb8f566].map((c) => new THREE.Color(c)), PROF = [[0, 1], [0.32, 0.975], [0.6, 0.88], [0.83, 0.69], [0.97, 0.42], [1, 0.06]];
const sunny = (k) => { const q = clamp(k) * 3.999, i = q | 0; return RAMP[i].clone().lerp(RAMP[i + 1], q - i); };
// point on a dome: s = 0 at the top, 1 at the ground; beyond 1 it runs straight on. Gives [radius, height, slope of the outward normal].
function onDome([, , R, h], s) {
  const L = [0]; for (let i = 1; i < PROF.length; i++) L.push(L[i - 1] + Math.hypot((PROF[i][0] - PROF[i - 1][0]) * R, (PROF[i][1] - PROF[i - 1][1]) * h)); const d = s * L.at(-1); let i = 0; while (i < L.length - 2 && d > L[i + 1]) i++;
  const t = (d - L[i]) / (L[i + 1] - L[i]), A = PROF[i], B = PROF[i + 1]; return [mix(A[0], B[0], t) * R, mix(A[1], B[1], t) * h, Math.atan2((B[0] - A[0]) * R, (A[1] - B[1]) * h), L.at(-1)];
}
function leaves(dome) {
  const [x, z, , , rows] = dome, len = onDome(dome, 0)[3], P = [], C = [], T = [], dark = new THREE.Color(DEEP), buried = (p) => DOMES.some((o) => o[0] !== x && ((p[0] - o[0]) ** 2 + (p[2] - o[1]) ** 2) / (o[2] * 1.06) ** 2 + (Math.max(0, p[1]) / (o[3] * 1.0)) ** 2 < 1);
  for (const [u0, n, long, turn = 0] of rows) for (let i = 0; i < n; i++) { const a0 = (i + turn) / n * TAU, W = TAU / n * 0.62, steps = u0 ? [0, 0.62, 1] : [0, 0.38, 0.74, 1], base = sunny((onDome(dome, u0 + long * 0.45 / len)[1] + 0.02) / 1.38), grid = [];
    for (const t of steps) for (let q = 0; q < 5; q++) { const s = q / 2 - 1, down = t * (1 - 0.42 * s * s), fan = mix(0.86, 1.04, sstep(0, 0.4, t)) - 0.3 * sstep(0.65, 1, t), [r, y] = onDome(dome, u0 + down * long / len), out = r * (1.03 + 0.1 * (1 - s * s) * Math.sin(Math.PI * (0.15 + t * 0.75)) + 0.05 * t), a = a0 + s * W * fan;
      grid.push({ p: [x + Math.sin(a) * out, y, z + Math.cos(a) * out], c: base.clone().lerp(dark, u0 ? 0.5 * (1 - sstep(0, 0.7, t)) : 0).toArray(), t: at(CELL.leaf, q / 4, 1 - t) }); }
    if (grid.every((v) => buried(v.p))) continue;
    for (let j = 0; j < steps.length - 1; j++) for (let q = 0; q < 4; q++) { const A = j * 5 + q; for (const tri of [[A, A + 5, A + 1], [A + 1, A + 5, A + 6]]) { if (!u0 && j === 0 && tri[1] === A + 5 && tri[2] === A + 1) continue; for (const k of tri) { P.push(...grid[k].p); C.push(...grid[k].c); T.push(...grid[k].t); } } } }
  return smooth(soup(P, T, C), 0.2);
}
// where a berry of size s hangs: dome l, turn a, k of the way down; it leans out with the leaves and sits a third deep in them
function hang(l, a, k, s = 1) { const D = DOMES[l], [r, y, up] = onDome(D, k), lean = 0.3 + 0.55 * (1 - up / 1.6), n = [Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)], g = r * 1.035 + 0.01, b = 0.12 * s; return { p: [D[0] + Math.sin(a) * g + n[0] * 0.02 - Math.sin(a) * Math.sin(lean) * b, y + n[1] * 0.05 - Math.cos(lean) * b, D[1] + Math.cos(a) * g + n[2] * 0.02 - Math.cos(a) * Math.sin(lean) * b], r: [lean, a, 0] }; }
const BERRIES = [[0, 0.42, 0.3, 1], [0, -0.7, 0.36, 1], [1, 0.3, 0.42, 1.05], [1, -1.2, 0.56, 1], [2, 0.5, 0.56, 1.05], [2, 1.5, 0.42, 1], [0, 2.7, 0.44, 1.05], [0, -2.5, 0.3, 1], [1, -2.4, 0.6, 1]], NEXTB = [0, -0.05, 0.56];
const CRYSTALS = [[0.02, -0.12, 1.86, 0.235, 0.06, -0.06, 0.2], [0.3, -0.02, 1.35, 0.185, -0.42, 0.05, 0.6], [-0.22, 0.02, 1.42, 0.18, 0.34, 0.08, 0.1], [0.16, 0.26, 0.98, 0.155, -0.18, 0.34, 0.4], [-0.12, 0.34, 0.72, 0.13, 0.28, 0.5, 0.8], [0.36, 0.3, 0.74, 0.13, -0.62, 0.42, 0.3], [0.05, -0.44, 1.2, 0.17, -0.16, -0.42, 0.5]];

// ------------------------------------------------------------------ what the game drives
// Where the item being made is at progress q (0..1): it grows on the bush, fills on the sill, grows in the split, or is pressed and slides down the chute.
function making(look, q, cap) {
  if (look === 'bush') { const s = Math.max(0.001, sstep(0, 1, q) * 1.05), { p, r } = hang(...NEXTB, s); return { p: [p[0], 0.4 + p[1], CZ + p[2]], r: r[0], s }; }
  if (look === 'hive') return { p: [0.42, 0.56, CZ + 0.62], r: 0, s: sstep(0, 0.9, q) };
  if (look === 'mine') return { p: [0.1, 0.11, CZ + 0.62], r: 0.4, s: sstep(0, 1, q) * 1.2 }; // its point stands in the bed rock, in front of the crystals
  const k = sstep(0.86, 1, q), [by, bz] = chuteEnd(cap), end = bz - 0.2, z = mix(CZ + 0.02, end, k * k), fall = (0.89 - by) / (bz - 0.22); return { p: [0, z < 0.2 ? 0.905 : 0.925 - (z - 0.2) * fall, z], r: Math.atan(fall) * sstep(0.12, 0.3, z), s: 0.25 + 0.75 * sstep(0, 0.3, q) };
}
const chuteEnd = (cap) => (cap > 6 ? [0.69, 0.92] : [0.55, 1.0]); // height and depth of the chute's lower end: it stops short of the raised second row
// Side rail of the chute (local -x is up, -y the lower end). The upper end is cut level with the press bed, given by top(x); the lower end slants down to the chute's own floor.
const rail = (len, seed, top) => { const g = stick(len, 0.15, 0.05, { seed }), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setY(i, y < 0 ? y + 0.2 * clamp(0.5 - x / 0.15) : Math.min(y, top(x))); } g.computeVertexNormals(); return g; };
const press = (q) => 0.24 * (1 - sstep(0.1, 0.62, q)) + 0.24 * sstep(0.68, 0.84, q); // how far the plate is lifted
function show(g, stock, progress, pop = 1) {
  const { cap, look } = g.userData.producer, n = clamp(Math.round(stock), 0, cap), full = n >= cap, q = full ? 1 : clamp(progress);
  for (let i = 0; i < 12; i++) { const it = g.getObjectByName('item' + i); if (!it) continue; const [x, y, z] = slotOf(i, cap), last = i === n - 1 && pop < 1; it.visible = i < n; it.position.set(x, y, z); it.rotation.set(0, [0.2, -0.35, 0.1, 0.4, -0.15, 0.3][i % 6] * ({ crate: 0.07, hive: 0.6 }[look] ?? 1), 0); it.scale.setScalar(1);
    if (last) { const a = making(look, 1, cap), u = clamp(pop / 0.55), e = clamp((pop - 0.55) / 0.45), b = e > 0 ? Math.exp(-5 * e) * Math.cos(e * 15) : 0; it.position.set(mix(a.p[0], x, u), mix(a.p[1], y, u) + 1.7 * u * (1 - u), mix(a.p[2], z, u)); it.rotation.x = a.r * (1 - u) + (u < 1 ? Math.sin(u * Math.PI) * 0.7 : 0); it.scale.set(1 + 0.26 * b, 1 - 0.3 * b, 1 + 0.26 * b); if (u < 1) it.scale.setScalar(1); } }
  const nx = g.getObjectByName('next'), k = making(look, q, cap); nx.visible = !full && q > 0.02; nx.position.set(...k.p); nx.rotation.set(k.r, 0, 0); nx.scale.setScalar(Math.max(0.001, k.s));
  if (look === 'crate') { const l = full ? 0.24 : press(q); g.getObjectByName('plate').position.y = 1.29 + l; const s = g.getObjectByName('screw'); s.position.y = 1.33 + l; s.rotation.y = 0.5 - l * 13; }
  g.getObjectByName('fill').scale.x = Math.max(0.001, q);
}
// stock 0..cap, progress 0..1 of the next item. pop 0..1 plays the newest item hopping from the centrepiece into its hollow (about 0.6 s); leave it out for a still.
export function setStock(group, stock, progress = 0, pop = 1) { group.userData.driven = true; group.userData.progress = progress; show(group, stock, progress, pop); }

function build(opts = {}) {
  const o = setup(opts), m = new Model(); ring(m, o.pc); bench(m, o.cap, o.pc); LOOK[o.look](m, o.pc, o.cap);
  const g = m.done({ ao: 0.5 }); g.userData.producer = { look: o.look, cap: o.cap };
  // all loose goods are one instanced mesh that follows the nodes item0.. and next, so moving, scaling or hiding a node is enough
  const nodes = Array.from({ length: o.cap + 1 }, (_, i) => { const n = new THREE.Group(); n.name = i < o.cap ? 'item' + i : 'next'; n.userData.node = true; g.add(n); return n; }), geo = goodsGeo(o.look); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
  const inst = new THREE.InstancedMesh(geo, GOODS(o.look, o.pc), nodes.length); inst.name = 'goods'; inst.castShadow = inst.receiveShadow = true; inst.frustumCulled = false; const base = inst.updateMatrixWorld;
  inst.updateMatrixWorld = function (force) { let n = 0; for (const d of nodes) if (d.visible) { d.updateMatrix(); this.setMatrixAt(n++, d.matrix); } this.count = n; this.instanceMatrix.needsUpdate = true; base.call(this, force); };
  g.add(inst); show(g, o.stock, o.progress); animate(g, 0, opts); return g;
}
// Demo loop (4.8 s): the next item is finished, hops into its hollow, waits, and is picked up again. Once the game has called setStock only the idle movement plays.
function animate(g, t, opts = {}) {
  const o = setup(opts), u = ((t % 4.8) + 4.8) % 4.8; let live = g.userData.progress ?? 0;
  if (!g.userData.driven) { if (o.stock >= o.cap) { show(g, o.stock, 1); live = 1; } else if (u < 2.4) { live = mix(o.progress, 1, sstep(0.8, 2.4, u)); show(g, o.stock, live); } else { live = u < 4.4 ? 0 : o.progress * sstep(4.4, 4.8, u); show(g, o.stock + 1, live, clamp((u - 2.4) / 0.7)); if (u > 4.3) { const it = g.getObjectByName('item' + o.stock), k = (u - 4.3) / 0.5; it.position.y += 0.8 * k; it.scale.setScalar(Math.max(0.001, 1 - k * k)); } } }
  const c = g.getObjectByName('crown'); if (c) { const s = 0.012 * Math.sin(t * TAU / 2.4); c.scale.set(1 + s, 1 - s, 1 + s); }
  for (let k = 0; k < 2; k++) { const b = g.getObjectByName('bee' + k); if (!b) continue; const a = (t / 4.8 + k * 0.42) * TAU * (k ? -1 : 1), r = k ? 0.98 : 0.92, f = (q) => V3(Math.sin(q) * r, (k ? 1.72 : 1.2) + 0.1 * Math.sin(q * 3 + k), CZ + Math.cos(q) * r * 0.95), p = f(a), h = f(a + (k ? -0.05 : 0.05)); b.position.copy(p); b.rotation.set(-0.15, Math.atan2(h.x - p.x, h.z - p.z), 0.12 * Math.sin(t * TAU * 5)); }
}

export default {
  id: 'md_producer', label: 'Producer', family: 'Signs and shops', size: [3.8, 2.5, 3.8],
  build, animate,
  variants: [{ label: 'Berry bush', opts: { look: 'bush', stock: 4, progress: 0.6 } }, { label: 'Beehive', opts: { look: 'hive', stock: 3, progress: 0.45 } }, { label: 'Gem rock', opts: { look: 'mine', stock: 4, progress: 0.7 } }, { label: 'Workshop press', opts: { look: 'crate', stock: 3, progress: 0.4 } }, { label: 'Bush, empty', opts: { look: 'bush', stock: 0, progress: 0.1 } }, { label: 'Bush, full, holds 12', opts: { look: 'bush', cap: 12, stock: 12, progress: 1 } }],
  hitbox: (opts = {}) => { const { look, cap } = setup(opts); return [
    { type: 'box', size: [1.74, 0.47, 0.4], pos: [0, 0, 1.38], note: 'goods bench' }, ...(cap > 6 ? [{ type: 'box', size: [1.66, 0.66, 0.27], pos: [0, 0, 1.08], note: 'raised second step' }] : []),
    ...{ bush: [{ type: 'box', size: [1.48, 0.6, 1.48], pos: [0, 0, CZ], note: 'timber tub' }, { type: 'cylinder', size: [0.88, 0.75], pos: [0, 0.6, CZ], note: 'bush' }, { type: 'cylinder', size: [0.52, 0.46], pos: [0, 1.35, CZ - 0.1], note: 'crown' }],
      hive: [{ type: 'box', size: [1.6, 0.56, 1.54], pos: [0, 0, CZ], note: 'bee bench' }, { type: 'cylinder', size: [0.69, 0.75], pos: [0, 0.56, CZ], note: 'skep' }, { type: 'cylinder', size: [0.45, 0.55], pos: [0.03, 1.31, CZ], note: 'skep top' }],
      mine: [{ type: 'box', size: [0.95, 0.9, 1.2], pos: [-0.5, 0, CZ - 0.05], note: 'left half' }, { type: 'box', size: [0.85, 0.62, 1.1], pos: [0.55, 0, CZ + 0.02], note: 'right half' }, { type: 'cylinder', size: [0.3, 1.75], pos: [0, 0, CZ - 0.08], note: 'tall crystal' }],
      crate: [{ type: 'box', size: [1.44, 0.9, 1.08], pos: [0, 0, CZ], note: 'crate' }, ...[-0.6, 0.6].map((x) => ({ type: 'box', size: [0.15, 1, 0.26], pos: [x, 0.9, CZ - 0.02], note: 'cheek' })), { type: 'box', size: [0.53, 0.22, 0.38], pos: [0, cap > 6 ? 0.67 : 0.63, 0.45], note: 'chute, upper half' }, { type: 'box', size: [0.53, 0.2, cap > 6 ? 0.28 : 0.36], pos: [0, cap > 6 ? 0.62 : 0.52, cap > 6 ? 0.78 : 0.82], note: 'chute, lower half' }, { type: 'box', size: [1.62, 0.27, 0.32], pos: [0, 1.77, CZ - 0.02], note: 'head beam' }] }[look],
    { type: 'cylinder', size: [1.9, 2], pos: [0, 0, 0], sensor: true, note: 'step inside the ring to collect' }]; },
  blurb: 'A stand that makes berries, honey, gems or parcels by itself and lines them up on a bench until you collect them. New: a rounder berry bush with leaves like the meadow bushes, berries with proper leaf caps, thick honey, a gem that grows out of the rock, and neatly stacked parcels.',
  notes: 'One family of four: a berry bush in a timber tub, a straw beehive on its bench, a boulder split open by crystals, and a screw press that turns out parcels. The bench in front has one hollow for every item it can hold, so you see at a glance how full it is, and the bar along its edge shows when the next one is due. Walk inside the paved ring to collect everything. The centrepiece and the bench are solid; the goods, the bees, the honey and the press handle are walk-through.',
  palette: [{ key: 'product', label: 'Product', design: '#e8264f' }, { key: 'wood', label: 'Wood', design: '#dea75f' }, { key: 'stone', label: 'Stone', design: '#98a0bd' }, { key: 'straw', label: 'Straw', design: '#ffce62' }],
};
