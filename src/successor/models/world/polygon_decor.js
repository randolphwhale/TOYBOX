// Custom Decor, second round: whatever the maker draws in the Polygon Studio, as clean painted slabs with one soft bevel.
// opts.art = the studio's own artwork, unchanged: { layers: [{ pts: [[x, y], ...], color, z, depth, finish? }], pivot?, hit? } (see src/parts/polygonDecor.js).
// z is the middle of a layer and depth its thickness, in metres. opts.size = [w, h, d] resizes the drawing; the bevel keeps its size.
import { Model, THREE, V2, M, clamp, mix, smooth, metreUV } from '../worldkit.js';

// ------------------------------------------------------------------ sample drawings (same data as the studio's own examples)
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const flower = (x, y, r, n = 6, ratio = 0.58) => Array.from({ length: 2 * n }, (_, i) => { const a = i * Math.PI / n, b = r * (i % 2 ? ratio : 1); return [x + b * Math.sin(a), y + b * Math.cos(a)].map((v) => +v.toFixed(3)); });
const layer = (pts, color, z = 0, depth = 0.3) => ({ pts, color, z, depth });
const SUNWHEEL = { name: 'Sunwheel', layers: [
  layer(rect(-0.11, 0, 0.22, 2.45), '#397960', 0, 0.22),
  layer([[0, 0.65], [-0.82, 0.86], [-1, 1.43], [-0.53, 1.38], [0, 0.93]], '#87ca54', 0.12, 0.11),
  layer(flower(0, 2.45, 1.29, 10, 0.65), '#ffb42f', 0.18, 0.25), layer(flower(0, 2.45, 0.58, 9, 0.97), '#a65239', 0.36, 0.18), layer(flower(-0.17, 2.64, 0.13, 6, 1), '#ffe2a9', 0.47, 0.05)] };
const HUT = { name: 'Mountain hut', layers: [
  layer(rect(-1.38, 0, 2.76, 2), '#fff2bd', 0, 2), layer([[-1.83, 1.85], [0, 3.42], [1.83, 1.85]], '#e26054', 0, 2.36),
  layer(rect(-0.44, 0, 0.88, 1.28), '#73504d', 1.04, 0.12), layer(flower(0, 2.4, 0.31, 7, 1), '#77cdeb', 1.205, 0.07), layer(rect(0.21, 0.59, 0.12, 0.12), '#ffbf49', 1.13, 0.08)] };

// ------------------------------------------------------------------ outline helpers
const area = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const edgeDist = (P, x, y) => { let d = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], u = b[0] - a[0], v = b[1] - a[1], t = clamp(((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1)); d = Math.min(d, Math.hypot(a[0] + u * t - x, a[1] + v * t - y)); } return d; };
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const simple = (P) => { const n = P.length; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (!i && j === n - 1) continue; const a = P[i], b = P[i + 1], c = P[j], d = P[(j + 1) % n]; if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return false; } return true; };
// Scissors never leave a needle point: every corner is rounded as far as its edges allow, long edges get a few extra points.
function outlineOf(src, maxEdge) {
  const P = area(src) < 0 ? [...src].reverse() : src, n = P.length, make = (R) => {
    const out = []; for (let i = 0; i < n; i++) { const p = P[i], a = P[(i - 1 + n) % n], b = P[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), turn = Math.abs(Math.atan2(side(a, p, b), (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1])));
      const k = Math.min(R, la * 0.47, lb * 0.47), st = clamp(Math.ceil(turn / 0.8), 1, 2), A = [mix(p[0], a[0], k / la), mix(p[1], a[1], k / la)], B = [mix(p[0], b[0], k / lb), mix(p[1], b[1], k / lb)];
      if (R <= 0 || turn < 0.5) out.push([p[0], p[1]]); else for (let j = 0; j <= st; j++) { const t = j / st, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]); } }
    const fine = []; out.forEach((p, i) => { const q = out[(i + 1) % out.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.004) return; const k = Math.ceil(l / maxEdge); for (let j = 0; j < k; j++) fine.push([mix(p[0], q[0], j / k), mix(p[1], q[1], j / k)]); }); return fine; };
  for (const R of [0.1, 0.05]) { const o = make(R); if (simple(o)) return o; } return make(0);
}
// Shrink an outline by b metres; b drops until the result is a clean loop. Returns [loop, b] with one point per outline point.
const offset = (P, b) => { const n = P.length; return P.map((p, i) => { const a = P[(i - 1 + n) % n], c = P[(i + 1) % n], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1; let x = -(p[1] - a[1]) / l1 - (c[1] - p[1]) / l2, y = (p[0] - a[0]) / l1 + (c[0] - p[0]) / l2; const l = Math.hypot(x, y) || 1, k = Math.min(1.8, 2 / l) * b / l; return [p[0] + x * k, p[1] + y * k]; }); };
function inset(P, b, least = 0.004) {
  for (; b > least; b *= 0.75) {
    const Q = offset(P, b);
    if (area(Q) > 0 && Q.every((q) => inside(P, q[0], q[1]) && edgeDist(P, q[0], q[1]) > b * 0.7) && simple(Q)) return [Q, b];
  } return null;
}
// ------------------------------------------------------------------ one slab
function shapeOf(q, i) {
  let P = outlineOf(q.pts, 99); const hair = inset(P, 0.0015 * (i + 1), 0.0005); if (hair) P = hair[0]; // a hair smaller per layer: shared edges never flicker
  const [In, b] = inset(P, Math.min(0.07, q.depth * 0.4)) || [P, 0]; return { q, P, In, b, front: q.z + q.depth / 2, back: q.z - q.depth / 2 };
}
const crosses = (A, B) => A.some((p) => inside(B, p[0], p[1])) || B.some((p) => inside(A, p[0], p[1])) || A.some((a, i) => { const b = A[(i + 1) % A.length]; return B.some((c, j) => { const d = B[(j + 1) % B.length]; return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0; }); });
// Neat stack: level faces of overlapping layers step apart, so they never flicker.
function stack(S) {
  for (const [face, dir] of [['front', 1], ['back', -1]]) { const L = [...S].sort((a, b) => (a[face] - b[face]) * dir); L.forEach((s, i) => { for (let j = 0; j < i; j++) if ((s[face] - L[j][face]) * dir < 0.015 && crosses(s.P, L[j].P)) s[face] = L[j][face] + 0.015 * dir; }); }
}
function slab(s) {
  const pos = [], tri = (a, b, c) => pos.push(...a, ...b, ...c), n = s.P.length, z = (P, h) => P.map((p) => [p[0], p[1], h]), R = s.b ? [z(s.In, s.back), z(s.P, s.back + s.b), z(s.P, s.front - s.b), z(s.In, s.front)] : [z(s.P, s.back), z(s.P, s.front)];
  for (let r = 0; r < R.length - 1; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = R[r][i], b = R[r][j], c = R[r + 1][i], d = R[r + 1][j]; tri(a, b, d); tri(a, d, c); }
  for (const t of THREE.ShapeUtils.triangulateShape(s.In.map((p) => V2(p[0], p[1])), [])) { const [a, b, c] = side(s.In[t[0]], s.In[t[1]], s.In[t[2]]) < 0 ? [t[0], t[2], t[1]] : t, F = R[R.length - 1]; tri(F[a], F[b], F[c]); tri(R[0][a], R[0][c], R[0][b]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); return smooth(g, 0.6);
}

// ------------------------------------------------------------------ whole drawing
const bounds = (L) => { const b = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]; for (const q of L) { for (const p of q.pts) for (const k of [0, 1]) { b[0][k] = Math.min(b[0][k], p[k]); b[1][k] = Math.max(b[1][k], p[k]); } b[0][2] = Math.min(b[0][2], q.z - q.depth / 2); b[1][2] = Math.max(b[1][2], q.z + q.depth / 2); } return b; };
function drawing(o = {}) { // scaled copy: the artwork itself is never changed
  const art = o.art || SUNWHEEL, src = art.layers.filter((q) => q.pts?.length > 2).map((q) => ({ ...q, z: q.z ?? 0, depth: q.depth ?? 0.3, color: q.color || '#43bbaa' })), pv = art.pivot || [0, 0, 0], b = bounds(src), k = o.size ? [0, 1, 2].map((i) => o.size[i] / (b[1][i] - b[0][i] || 1)) : [1, 1, 1];
  return { k, pv, art, layers: src.map((q) => ({ ...q, pts: q.pts.map(([x, y]) => [(x - pv[0]) * k[0], (y - pv[1]) * k[1]]), z: (q.z - pv[2]) * k[2], depth: q.depth * k[2] })) };
}
// White paint tinted per vertex, so a drawing costs one draw call per finish. No glow here: it would turn the colours grey.
const FINISH = { matte: () => M(0xffffff, { kind: 'gloss', reflect: 0.04 }), enamel: () => M(0xffffff, { kind: 'gloss', reflect: 0.16 }), alloy: () => M(0xffffff, { kind: 'metal' }), glow: (c) => M(c, { glow: 0.7 }) };

export default {
  id: 'polygon_decor', label: 'Custom Decor', family: 'Scenery', size: [2.58, 3.74, 0.61],
  build(opts = {}) {
    const m = new Model(), S = drawing(opts).layers.map(shapeOf); stack(S);
    for (const s of S) { const f = Object.hasOwn(FINISH, s.q.finish || '') ? s.q.finish : 'matte'; m.add(slab(s), FINISH[f](s.q.color), { tone: f === 'glow' ? 0xffffff : s.q.color, shade: f === 'glow' ? 1 : (x, y, z, nx, ny, nz) => (nz < -0.6 ? 1.6 : 1.35) }); }
    return m.done({ ao: 0.4 });
  },
  variants: [
    { label: 'Sunflower (the default drawing)', opts: {} },
    { label: 'Mountain hut', opts: { art: HUT } },
    { label: 'Small sunflower', opts: { size: [1.1, 1.6, 0.4] } },
    { label: 'Big wide sunflower', opts: { size: [5.2, 5.6, 1] } },
  ],
  hitbox: (opts = {}) => {
    const { layers, art, k, pv } = drawing(opts), h = art.hit; // a hitbox chosen in the studio wins
    if (h && h.kind !== 'none' && h.kind) { const pos = [(h.x - pv[0]) * k[0], (h.y - pv[1]) * k[1], (h.z - pv[2]) * k[2]]; return [h.kind === 'box' ? { type: 'box', size: [h.w * k[0], h.h * k[1], h.d * k[2]], pos } : { type: 'cylinder', size: [h.w / 2 * Math.max(k[0], k[2]), h.h * k[1]], pos }]; }
    // otherwise the biggest layers are solid; the very biggest, if far from square, is cut into three bands that follow its outline
    const L = layers.map((q) => { const b = bounds([q]), w = b[1][0] - b[0][0], t = b[1][1] - b[0][1]; return { q, b, t, v: w * t, full: Math.abs(area(q.pts)) / (w * t) }; }).sort((a, b) => b.v - a.v), out = [], note = 'fitted to a drawn layer';
    for (const { q, b, t, v, full } of L) { const n = full > 0.85 || out.length ? 1 : 3; if (v < L[0].v * 0.05 || out.length + n > 7) continue; const inBig = out.length && L[0].b[0][0] <= b[0][0] && L[0].b[1][0] >= b[1][0] && L[0].b[0][1] <= b[0][1] && L[0].b[1][1] >= b[1][1]; if (inBig && b[1][2] - L[0].b[1][2] < 0.2) continue;
      for (let i = 0; i < n; i++) { const y0 = b[0][1] + t * i / n, xs = []; for (const f of [0.25, 0.5, 0.75]) { const y = y0 + t * f / n, c = []; q.pts.forEach((p, k) => { const e = q.pts[(k + 1) % q.pts.length]; if ((p[1] > y) !== (e[1] > y)) c.push(mix(p[0], e[0], (y - p[1]) / (e[1] - p[1]))); }); if (c.length) xs.push([Math.min(...c), Math.max(...c)]); }
        if (!xs.length) continue; const lo = xs.reduce((a, x) => a + x[0], 0) / xs.length, hi = xs.reduce((a, x) => a + x[1], 0) / xs.length; out.push({ type: 'box', size: [Math.max(0.05, hi - lo), t / n * (n > 1 && i === n - 1 ? 0.8 : 1), q.depth], pos: [(lo + hi) / 2, y0, q.z], note }); } }
    return out;
  },
  notes: 'Whatever you draw in the Polygon Studio becomes clean, shiny painted slabs with one soft bevelled edge. It reads the drawing exactly as the studio saves it, so old designs all work, and the bevel keeps its size when the piece is stretched. The big layers are solid, unless the maker picked a hitbox in the studio, which then wins.',
};
