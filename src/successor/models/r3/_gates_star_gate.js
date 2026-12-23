import { THREE, paint, picture, css, TAU } from '../worldkit.js';
import { blend, crisp } from './_gates_craft.js';
// Star Gate helpers: cut-stone stacks, cast-gold turnings, and the one painted sheet that covers all the stone.
const tri = (pos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); return g; };
// Skin over rings of points (every ring the same count, going round counter-clockwise seen from above), closed with flat caps.
export function skin(R, { capA = true, capB = true } = {}) {
  const o = [], n = R[0].length, same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-5, q = (a, b, c) => { if (!same(a, b) && !same(b, c) && !same(a, c)) o.push(...a, ...b, ...c); };
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const a = R[j][i], b = R[j][(i + 1) % n], c = R[j + 1][i], d = R[j + 1][(i + 1) % n]; q(a, b, d); q(a, d, c); }
  const T = R[R.length - 1]; for (let i = 1; i < n - 1; i++) { if (capA) q(R[0][0], R[0][i + 1], R[0][i]); if (capB) q(T[0], T[i], T[i + 1]); }
  return tri(o);
}
// Cut block: rings [y, half width, half depth, corner cut, x shift]; long corners get a flat chamfer.
export const stack = (S, o) => crisp(skin(S.map(([y, w, d, c = 0.03, x = 0]) => [[-w + c, d], [w - c, d], [w, d - c], [w, -d + c], [w - c, -d], [-w + c, -d], [-w, -d + c], [-w, d - c]].map(([a, b]) => [a + x, y, b])), o), 0.3);
// Gate post: like `stack`, with a groove cut into the side that faces the bars. s = which post (-1 left, 1 right); rings [y, half width, half depth, corner, cut?];
// the groove is 2 * half wide and its floor lies at `floor` from the middle of the post at every height. A ring with cut = 0 closes the groove off.
export const groovedPost = (S, s, { half, floor }) => crisp(skin(S.map(([y, w, d, c, cut = 1]) => {
  const N = cut ? floor : w, slot = [[w, half], [N, half], [N, -half], [w, -half]], P = [[-w + c, d], [w - c, d], [w, d - c], ...(s < 0 ? slot : []), [w, -d + c], [w - c, -d], [-w + c, -d], [-w, -d + c], ...(s > 0 ? slot.map(([a, b]) => [-a, -b]) : []), [-w, d - c]];
  return P.map(([a, b]) => [a, y, b]);
}), { capA: false, capB: false }), 0.3);
// Keep only the triangles for which fn(centre, normal) is true: parts buried in other stone are not drawn.
export function keep(g, fn) {
  if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Vector3(), ok = [];
  for (let i = 0; i < p.count; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); C.fromBufferAttribute(p, i + 2); M.copy(A).add(B).add(C).divideScalar(3); if (fn(M, B.sub(A).cross(C.sub(A)).normalize())) ok.push(i, i + 1, i + 2); }
  const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { const q = new Float32Array(ok.length * a.itemSize); ok.forEach((v, j) => { for (let c = 0; c < a.itemSize; c++) q[j * a.itemSize + c] = a.array[v * a.itemSize + c]; }); o.setAttribute(k, new THREE.BufferAttribute(q, a.itemSize)); } return o;
}
// Cut every triangle that crosses the middle (x = 0), so that a picture of the right half can be mirrored onto the left.
export function split(g) {
  if (g.index) g = g.toNonIndexed(); const K = ['position', 'normal'].map((k) => g.attributes[k].array), out = [[], []], n = g.attributes.position.count;
  const get = (i) => K.map((a) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]), put = (...v) => { for (const q of v) q.forEach((a, k) => out[k].push(...a)); }, sg = (v) => (Math.abs(v[0][0]) < 1e-5 ? 0 : Math.sign(v[0][0]));
  const mid = (a, b) => { const t = a[0][0] / (a[0][0] - b[0][0]); return a.map((p, k) => p.map((x, j) => (k === 0 && j === 0 ? 0 : x + (b[k][j] - x) * t))); };
  for (let i = 0; i < n; i += 3) { let T = [get(i), get(i + 1), get(i + 2)], S = T.map(sg); if (Math.min(...S) >= 0 || Math.max(...S) <= 0) { put(...T); continue; }
    const z = S.indexOf(0), r = z >= 0 ? z : S.findIndex((a) => S.filter((b) => b === a).length === 1); T = [T[r], T[(r + 1) % 3], T[(r + 2) % 3]]; const [a, b, c] = T;
    if (z >= 0) { const m = mid(b, c); put(a, b, m, a, m, c); } else { const p = mid(a, b), q = mid(a, c); put(a, p, q, p, b, c, p, c, q); } }
  const o = new THREE.BufferGeometry(); ['position', 'normal'].forEach((k, i) => o.setAttribute(k, new THREE.Float32BufferAttribute(out[i], 3))); o.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out[0].length / 3 * 2), 2)); return o;
}
// Turned metal: profile [radius, y], `seg` flat or round sides, squash in z.
export const turned = (P, seg = 8, { cos = 0.6, flat = 1, turn = 0, capA = false, capB = false } = {}) => crisp(skin(P.map(([r, y]) => Array.from({ length: seg }, (_, i) => { const a = i / seg * TAU + turn; return [Math.sin(a) * r, y, Math.cos(a) * r * flat]; })), { capA, capB }), cos);
// Faceted star facing +-Z: thin edge band, raised border, then ten cut facets meeting in one peak on each side.
export function cutStar(R, r, { edge = 0.04, lip = 0.09, peak = 0.2, inset = 0.8 } = {}) {
  const o = [], P = (i, k, z) => { const a = Math.PI / 2 + i / 10 * TAU, q = (i % 2 ? r : R) * k; return [Math.cos(a) * q, Math.sin(a) * q, z]; };
  for (let i = 0; i < 10; i++) {
    const j = i + 1; o.push(...P(i, 1, -edge), ...P(j, 1, -edge), ...P(j, 1, edge), ...P(i, 1, -edge), ...P(j, 1, edge), ...P(i, 1, edge));
    for (const s of [1, -1]) { const A = P(i, 1, s * edge), B = P(j, 1, s * edge), C = P(j, inset, s * lip), D = P(i, inset, s * lip), T = [0, 0, s * peak]; s > 0 ? o.push(...A, ...B, ...C, ...A, ...C, ...D, ...D, ...C, ...T) : o.push(...A, ...C, ...B, ...A, ...D, ...C, ...D, ...T, ...C); }
  }
  return tri(o);
}
// ---- the painted sheet, 512 x 512. Regions in pixels [x, y, w, h]. Crest, beam and sill hold the right half only; the left half mirrors it.
export const REG = { crest: [0, 0, 320, 288], front: [320, 0, 96, 288], side: [416, 0, 96, 288], beam: [0, 288, 512, 64], sill: [0, 352, 512, 64], key: [0, 416, 176, 96], foot: [176, 416, 96, 96], cap: [272, 416, 96, 96], top: [368, 416, 48, 48], under: [416, 416, 48, 48], blue: [368, 464, 96, 48], slot: [464, 416, 48, 96] };
export const at = (k, u, v) => { const [x, y, w, h] = REG[k], c = (a, n) => Math.max(1.2 / n, Math.min(1 - 1.2 / n, a)); return [(x + c(u, w) * w) / 512, 1 - (y + (1 - c(v, h)) * h) / 512]; }; // u, v from the lower left
export const FR = [0.25, 0.7]; // where the blue frieze sits on the beam region, from below
export const CREST = { w: 1.6, y0: -0.62, h: 1.38 }; // metres covered by the crest region, from the middle of the ring
export const JOINTS = [0.34, 0.655]; // joints of the shaft, from below
// Broad chisel planes, as corners from 0 to 1 across the block: one that catches the light, one that turns away.
const PLANES = [
  [[[0, 0], [0.66, 0], [0.4, 0.5], [0, 0.66]], [[0.5, 1], [0.7, 0.46], [1, 0.28], [1, 1]]],
  [[[0.24, 0], [1, 0], [1, 0.46], [0.6, 0.58]], [[0, 0.5], [0.44, 0.7], [0.36, 1], [0, 1]]],
  [[[0, 0], [1, 0], [1, 0.16], [0.34, 0.44], [0, 0.3]], [[0.2, 1], [0.62, 0.62], [1, 0.7], [1, 1]]],
];
// How yellow a colour is, 0 to 1: gold and sandstone shade towards orange; a maker's grey, blue or pink must not.
export const amber = (c) => { const q = new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace); return Math.max(0, Math.min(1, 1.6 - Math.abs(q.h - 0.12) / 0.06)) * Math.max(0, Math.min(1, q.s * 2.5 - 0.5)); };
export function sheet(stone, trim, gold) {
  const A = amber(stone), pick = (cool, hot) => blend(cool, hot, A), L = blend(stone, 0xfffdf0, 0.7), S1 = pick(blend(stone, 0x5c5688, 0.32), blend(stone, 0xd98e5c, 0.45)), S2 = blend(stone, 0x8c5c7c, 0.6), J = blend(stone, 0x5f3c5c, 0.8), TL = blend(trim, 0x7fd0ff, 0.42), TD = blend(trim, 0x1b1246, 0.5), GD = blend(blend(gold, 0x2c2450, 0.5), blend(gold, 0x9a4a10, 0.6), amber(gold)), GL = blend(gold, 0xfff6c0, 0.6);
  const TONE = [pick(blend(stone, 0x8c8ab4, 0.2), blend(stone, 0xffc26a, 0.42)), pick(blend(stone, 0xffffff, 0.12), blend(stone, 0xfff0c0, 0.4)), pick(blend(stone, 0x7a6c94, 0.22), blend(stone, 0xf2b890, 0.42))]; // honey, cream, rose: three stones out of one quarry
  return paint(`star_gate:sheet3:${stone}:${trim}:${gold}`, 512, 512, 1, (g) => {
    const box = (k, fn) => { const [x, y, w, h] = REG[k]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
    const fill = (c, x, y, w, h, a = 1) => { g.fillStyle = css(c, a); g.fillRect(x, y, w, h); };
    const poly = (c, P, a = 1) => { g.fillStyle = css(c, a); g.beginPath(); for (const [x, y] of P) g.lineTo(x, y); g.fill(); };
    const line = (c, k, P, a = 1) => { g.strokeStyle = css(c, a); g.lineWidth = k; g.beginPath(); for (const [x, y] of P) g.lineTo(x, y); g.stroke(); };
    const fade = (x0, y0, x1, y1, c, a, x, y, w, h) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, css(c, a)); q.addColorStop(1, css(c, 0)); g.fillStyle = q; g.fillRect(x, y, w, h); };
    // one dressed block: its own tone, a light plane, a plane in shade, a thin light arris above and a mauve one below
    const block = (x, y, w, h, tone, pl, { edge = 3, soft = 0.55 } = {}) => {
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const c = TONE[tone], [lit, dim] = PLANES[pl].map((P) => P.map(([a, b]) => [x + a * w, y + b * h]));
      fill(c, x, y, w, h); poly(blend(c, L, 0.5), lit); poly(blend(c, S1, 0.42), dim); fade(0, y + h, 0, y + h * 0.45, S1, soft, x, y, w, h);
      fill(L, x, y, w, edge); fill(L, x, y, 2, h, 0.7); fill(S2, x, y + h - edge, w, edge, 0.7); fill(S2, x + w - 2, y, 2, h, 0.45); g.restore();
    };
    fill(stone, 0, 0, 512, 512);
    // shaft: three stones; the shadow of the cap lies on the top one
    for (const [k, T, P] of [['front', [1, 0, 2], [0, 1, 2]], ['side', [1, 0, 2], [1, 2, 0]]]) box(k, (w, h) => { const c = [0, h * (1 - JOINTS[1]), h * (1 - JOINTS[0]), h]; for (let i = 0; i < 3; i++) block(0, c[i], w, c[i + 1] - c[i], T[i], P[i]); if (k === 'side') fill(0xff8a5c, 0, 0, w, h, 0.15 * A); fade(0, 6, 0, 34, S2, 0.85, 0, 0, w, 34); });
    box('beam', (w, h) => { const y0 = Math.round(h * (1 - FR[1])), y1 = Math.round(h * (1 - FR[0])), X = [0, 236, 384, w], Y = [0, 178, 330, w]; // x = 0 is the middle of the gate
      for (let i = 0; i < 3; i++) { block(X[i], 0, X[i + 1] - X[i], y0, [0, 1, 0][i], [2, 0, 1][i], { edge: 2 }); block(Y[i], y1, Y[i + 1] - Y[i], h - y1, [1, 2, 1][i], [0, 1, 2][i], { edge: 2 }); }
      for (const x of X.slice(1, 3)) fill(J, x - 1.5, 0, 3, y0); for (const x of Y.slice(1, 3)) fill(J, x - 1.5, y1, 3, h - y1);
      fill(trim, 0, y0, w, y1 - y0); fade(0, y0 + 5, 0, y0 + 17, TD, 0.9, 0, y0, w, y1 - y0); fill(TD, 0, y0, w, 5); fill(TL, 0, y1 - 4, w, 3, 0.75); });
    box('sill', (w, h) => { const X = [0, 104, 252, 404, w]; for (let i = 0; i < 4; i++) block(X[i], 0, X[i + 1] - X[i], h, [1, 0, 1, 2][i], [2, 1, 0, 2][i], { edge: 2, soft: 0.2 }); for (const x of X.slice(1, 4)) fill(J, x - 1.5, 0, 3, h);
      fill(GD, 0, h / 2 - 13, w, 26); fill(gold, 0, h / 2 - 13, w, 24); fill(GL, 0, h / 2 - 13, w, 1.5); fill(0x4a2a44, 0, h / 2 - 10, w, 20); fill(0x2e1a36, 0, h / 2 - 10, w, 8); });
    box('key', (w, h) => block(0, 0, w, h, 1, 0)); box('foot', (w, h) => block(0, 0, w, h, 2, 1)); box('cap', (w, h) => block(0, 0, w, h, 0, 2));
    box('top', (w, h) => fill(blend(stone, L, 0.6), 0, 0, w, h)); box('under', (w, h) => fill(blend(stone, S2, 0.75), 0, 0, w, h));
    // crest: a stone at the crown, one on each side of it, then two for the shoulder. Every joint is one narrow cut with a lit arris below it.
    box('crest', (w, h) => {
      const X = (x) => x / CREST.w * w, Y = (y) => (1 - (y - CREST.y0) / CREST.h) * h, ray = (a, q) => [X(Math.sin(a) * q), Y(Math.cos(a) * q)], a1 = 0.44, a2 = 1.27, xs = 1.02;
      const stoneAt = (tone, P, lit, dim) => { poly(TONE[tone], P); g.save(); g.beginPath(); for (const p of P) g.lineTo(...p); g.clip(); poly(blend(TONE[tone], L, 0.5), lit); poly(blend(TONE[tone], S1, 0.42), dim); g.restore(); };
      const O = [X(0), Y(0)], fan = (a, b) => [O, ray(a, 1.5), ray((a + b) / 2, 1.5), ray(b, 1.5)];
      stoneAt(1, fan(0, a1), fan(0, a1 * 0.45), fan(a1 * 0.8, a1)); stoneAt(0, fan(a1, a2), fan(a1, a1 + 0.3), fan(a2 - 0.26, a2));
      stoneAt(2, [O, ray(a2, 1.0), [X(xs), Y(0.3)], [X(xs), h], [0, h]], [ray(a2, 0.5), ray(a2, 1), [X(xs), Y(-0.12)], [X(xs), Y(-0.36)], [X(0.74), Y(-0.2)]], [[X(0.55), h], [X(0.78), Y(-0.36)], [X(xs), Y(-0.3)], [X(xs), h]]);
      stoneAt(1, [[X(xs), 0], [w, 0], [w, h], [X(xs), h]], [[X(xs), Y(-0.1)], [w, Y(-0.4)], [w, Y(-0.5)], [X(xs + 0.12), Y(-0.44)]], [[X(xs), h], [X(xs), Y(-0.5)], [w, Y(-0.53)], [w, h]]);
      fade(0, h, 0, h * 0.8, S2, 0.45, 0, h * 0.8, w, h * 0.2);
      for (const [P, dx, dy] of [[[ray(a1, 0.5), ray(a1, 1)], 2.6, 2], [[ray(a2, 0.5), ray(a2, 1)], 0.5, 3.4], [[[X(xs), Y(0.4)], [X(xs), h]], 3.4, 0]]) { line(L, 2.5, P.map(([x, y]) => [x + dx, y + dy])); line(J, 4.5, P); }
      g.strokeStyle = css(S2, 0.6); g.lineWidth = X(0.05); g.beginPath(); g.arc(O[0], O[1], X(0.645), 0, TAU); g.stroke(); // the gold ring's own shadow on the stone
    });
    box('slot', (w, h) => { const q = blend(stone, 0x5a3450, 0.78); fill(q, 0, 0, w, h); fade(0, 0, 0, h * 0.4, 0x3a2140, 0.7, 0, 0, w, h); });
    box('blue', (w, h) => { fill(trim, 0, 0, w, h); fade(0, 0, 0, h, TL, 0.4, 0, 0, w, h); });
  });
}
// The number plate: dark enamel, big plain sans serif figures three quarters of the plate high. A 1 is one straight bar with wide air round it, so 11 is not a Roman two.
export const PLATE = 1.88; // width / height
export const plate = (n, trim) => picture(`star_gate:n3:${n}:${trim}`, 240, 128, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, css(blend(trim, 0x120c3a, 0.75))); q.addColorStop(1, css(blend(trim, 0x120c3a, 0.4))); g.fillStyle = q; g.fillRect(0, 0, w, h);
  const s = String(n), cap = 96, bar = 25, fat = 5, size = (cap - fat) / 0.716; g.font = `bold ${size}px Arial, "Liberation Sans", Helvetica, sans-serif`; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  const C = [...s].map((c) => ({ c, w: c === '1' ? bar : g.measureText(c).width - 4 })), gap = (a, b) => (a.c === '1' && b.c === '1' ? 46 : a.c === '1' || b.c === '1' ? 20 : 7);
  let all = 0; C.forEach((c, i) => { c.x = all; all += c.w + (C[i + 1] ? gap(c, C[i + 1]) : 0); }); const k = Math.min(1, (w - 26) / all);
  g.fillStyle = g.strokeStyle = '#fffdf2'; g.lineWidth = fat; g.translate(w / 2 - all * k / 2, h / 2 + cap / 2); g.scale(k, 1);
  for (const { c, x } of C) { if (c === '1') g.fillRect(x, 1.5 - cap, bar, cap - 1.5); else { g.fillText(c, x - 2, -fat / 2); g.strokeText(c, x - 2, -fat / 2); } }
});
