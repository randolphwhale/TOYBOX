// Shared by the dining table and the stove: rounded slabs (table tops, plump doors), gingham cloth that drapes, honey pine and cream.
import { THREE, V3, M, C, TAU, paint, smooth, rng, mix, clamp } from '../worldkit.js';

export const HONEY = 0xffc36c, CREAM = 0xfff0d2, BLUE = 0x6f9bff, ROSE = 0xff6f91, MINT = 0x6fce8c;
export const pine = () => M(HONEY, { tex: 'wood', glow: 0.1, emissive: 0xd08a40 });
// cream and coloured enamel share one material: give the colour as `tone`
export const enamel = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.05, glow: 0.09, emissive: 0xfff0d8 });
export const brass = () => M(0xffc24a, { kind: 'metal', reflect: 0.35, glow: 0.1 });

// Soft check: cloth colour, half tone where bands run alone, cream between. Tile = two bands.
export const gingham = (col, tile = 0.12) => { const c = new THREE.Color(col), k = (a) => '#' + new THREE.Color(0xfff6e4).lerp(c, a).getHexString();
  return paint(`kw_gingham${c.getHex()}_${tile}`, 64, 64, tile, (g) => { g.fillStyle = k(0.12); g.fillRect(0, 0, 64, 64); g.fillStyle = k(0.6); g.fillRect(0, 0, 32, 64); g.fillRect(0, 0, 64, 32); g.fillStyle = k(1); g.fillRect(0, 0, 32, 32); }); };
export const cloth = (col, tile) => M(0xffffff, { tex: gingham(col, tile), side: THREE.DoubleSide, glow: 0.12, emissive: col });

// Rounded slab lying in x/y with its face at z = T. r corner radius, b edge rounding, puff = swell of the face.
// two: also rounded behind (table top). boards: y positions of grooves; ends: width of the cross boards at both ends.
export function slab(W, H, T, { r = 0.1, b = 0.05, puff = 0, two = false, boards = null, ends = 0, nx = 2, ny = 2, gw = 0.016, gd = 0.013, seed = 1, arc = [0, 0.134, 0.5, 1] } = {}) {
  const k = two ? T / 2 : T, edge = [...arc.map((q) => q * b), b + 0.02], R = rng(seed), uniq = (a) => a.sort((p, q) => p - q).filter((x, i, l) => !i || x - l[i - 1] > 1e-4);
  const mid = (half, n, inn) => Array.from({ length: n + 1 }, (_, i) => mix(-half + inn, half - inn, i / n));
  const V = []; for (const e of [...edge, r]) V.push(-H / 2 + e, H / 2 - e); const gs = boards || [], plain = uniq([...V, ...(gs.length ? [] : mid(H / 2, ny, Math.max(r, b + 0.02)))]);
  for (const g of gs) V.push(g - gw - 0.012, g - gw, g, g + gw, g + gw + 0.012);
  const rows = gs.length ? uniq(V) : plain, cut = (v) => { const dv = H / 2 - Math.abs(v); return W / 2 - (dv >= r ? 0 : r - Math.sqrt(Math.max(0, r * r - (r - dv) ** 2))); };
  const xe = ends ? W / 2 - ends : 0, inner = ends ? [-xe - gw - 0.012, -xe - gw, -xe, -xe + gw, -xe + gw + 0.012, 0, xe - gw - 0.012, xe - gw, xe, xe + gw, xe + gw + 0.012] : mid(W / 2, nx, r + 0.02);
  const cols = (v, front) => { const m = cut(v); return [...edge.map((e) => -m + e), ...(front ? inner : [0]), ...edge.map((e) => m - e).reverse()]; };
  const dist = (x, y) => { const qx = Math.abs(x) - W / 2 + r, qy = Math.abs(y) - H / 2 + r; return -(Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r); };
  const groove = (x, y) => { let q = 0; if (ends) q = Math.max(q, 1 - Math.abs(Math.abs(x) - xe) / gw); if (!ends || Math.abs(x) < xe) for (const g of gs) q = Math.max(q, 1 - Math.abs(y - g) / gw); return clamp(q); };
  const pos = [], uv = [], col = [], tones = Array.from({ length: gs.length + 3 }, () => mix(0.9, 1.04, R())), offs = tones.map(() => [R() * 3, R() * 3]);
  const at = (x, y, front) => { const d = clamp(dist(x, y), 0, b), q = 1 - d / b, g = front ? groove(x, y) : 0; return [x, y, (front ? 1 : -1) * (k * Math.sqrt(Math.max(0, 1 - q * q)) - g * gd + (front ? puff * (1 - (2 * x / W) ** 2) * (1 - (2 * y / H) ** 2) : 0)) + (two ? T / 2 : 0), g]; };
  for (const front of two ? [true, false] : [true]) { const vs = front ? rows : plain; for (let j = 0; j < vs.length - 1; j++) { const A = cols(vs[j], front), B = cols(vs[j + 1], front);
    for (let i = 0; i < A.length - 1; i++) { const q = [at(A[i], vs[j], front), at(A[i + 1], vs[j], front), at(B[i + 1], vs[j + 1], front), at(B[i], vs[j + 1], front)], cy = (vs[j] + vs[j + 1]) / 2, cx = (A[i] + B[i + 1]) / 2;
      const end = ends && Math.abs(cx) > xe, id = end ? gs.length + (cx > 0 ? 1 : 2) : gs.filter((g) => cy > g).length;
      for (const n of front ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { const p = q[n]; pos.push(p[0], p[1], p[2]); end || !boards ? uv.push(p[0] + offs[id][0], p[1] + offs[id][1]) : uv.push(p[1] + offs[id][0], p[0] + offs[id][1]); const s = (boards ? tones[id] : 1) * (1 - 0.45 * p[3]); col.push(s, s * (1 - 0.1 * p[3]), s * (1 - 0.2 * p[3])); } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return smooth(g, 0.3);
}
// Open sheet of cloth: pt(u, v) with u, v in 0..1; UVs in metres from size [w, l]. seen from both sides with a DoubleSide material.
export function sheet(nu, nv, pt, [w, l]) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = pt(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push((i / nu - 0.5) * w, (j / nv - 0.5) * l); if (i < nu && j < nv) { const a = j * (nu + 1) + i; idx.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return smooth(g, 0);
}
