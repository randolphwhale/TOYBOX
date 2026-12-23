// The game's stylised ICE and SNOW, shared by every cold piece.
//   iceMat() / snowMat()   the two materials. Colour lives in the vertices, so always build the shapes with the helpers below.
//   iceSpike({...})        a hanging icicle: root at y = 0, tip at y = -len. Cut it with from / to to get a stub and a falling part that fit.
//   iceChunk({...})        a bevelled crystal lump or broken shard, standing on y = 0.
//   snowCap(w, h, d, {})   a plump pillow of snow lying on y = 0, its scalloped edge dripping below y = 0.
import { THREE, M, V3, TAU, clamp, mix, sstep, rng, skinGrid, paint, softBlobs } from '../worldkit.js';

// Ramp of the ice, deep to bright. Milky aqua, never grey.
export const ICE = { deep: 0x149fe6, mid: 0x3ecbf8, light: 0x93edff, edge: 0xe9fdff };
export const SNOW = { top: 0xf4f9ff, low: 0xc6e2fb };

const iceTex = () => paint('ice', 128, 256, [0.5, 1], (g, w, h) => { // broad soft vertical streaks, like frozen running water
  g.fillStyle = '#f1fafe'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 14, 16, 18, 46, ['#9fd8f4', '#ffffff'], 0.3);
  const R = rng(31); g.lineCap = 'round'; g.filter = 'blur(4px)';
  for (let i = 0; i < 7; i++) { const x = R() * w, y = R() * h, l = 40 + R() * 80; g.strokeStyle = R() < 0.4 ? 'rgba(120,205,245,0.2)' : 'rgba(255,255,255,0.6)'; g.lineWidth = 7 + R() * 8;
    for (const X of [x - w, x, x + w]) for (const Y of [y - h, y, y + h]) { g.beginPath(); g.moveTo(X, Y); g.lineTo(X + 3, Y + l); g.stroke(); } }
  g.filter = 'none'; });
const snowTex = () => paint('snow', 128, 128, 1.5, (g, w, h) => { g.fillStyle = '#fcfeff'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 23, 18, 16, 40, ['#c4def5', '#ffffff'], 0.22); });
// Ice and snow glow softly in their own painted colour, so the shaded side stays clean and bright instead of going grey.
const MATS = new Map();
function lit(key, make) {
  if (MATS.has(key)) return MATS.get(key); const base = make(), m = base.clone(); m.userData = { ...base.userData };
  m.onBeforeCompile = (s, r) => { base.onBeforeCompile(s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;'); };
  m.customProgramCacheKey = () => 'tbSelfLit' + m.type; MATS.set(key, m); return m;
}
export const iceMat = () => lit('ice', () => M(0xffffff, { kind: 'gloss', tex: iceTex(), reflect: 0.12, emissive: 0xc4ecff, glow: 0.58, rim: 0.5 }));
export const snowMat = () => lit('snow', () => M(0xffffff, { tex: snowTex(), emissive: 0x9cc6ff, glow: 0.3, rim: 0.2 }));

const paintVerts = (g, fn) => { const p = g.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color(), v = V3(); for (let i = 0; i < p.count; i++) { fn(c, v.fromBufferAttribute(p, i), i); c.toArray(a, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const col = (h) => new THREE.Color(h);

// Uneven polygon with rounded corners: three columns per facet (edge, middle, edge). Returns [angle, radius factor, isEdge].
function facetRing(n, seed) {
  const R = rng(seed * 131 + 7), w = Array.from({ length: n }, () => 0.75 + R() * 0.5), sum = w.reduce((a, b) => a + b), out = []; let a = 0;
  for (let i = 0; i < n; i++) { const W = w[i] / sum * TAU; for (const f of [0.13, 0.5, 0.87]) out.push([a + f * W, Math.cos(W / 2) / Math.cos((f - 0.5) * W), f !== 0.5, i]); a += W; }
  return out;
}
const facetTone = (i) => [0, 0.34, 0.1, 0.44, 0.2, 0.4, 0.06][i % 7]; // neighbouring facets differ, so the cut shows even in flat light

// len, r = size; flare = how much the root spreads; lean = [x, z] drift of the tip; jag = depth of the zigzag break where it is cut.
export function iceSpike({ len = 1, r = 0.25, facets = 6, twist = 0.9, flare = 0.45, lean = [0, 0], seed = 1, from = 0, to = 1, jag = 0.035, grow = 1, rings = 9, bulb = 0.13 } = {}) {
  const F = facetRing(facets, seed), R = rng(seed * 17 + 3), ph = R() * TAU, seg = F.length;
  const rad = (s) => r * (Math.pow(1 - s, 0.86) * (1 + 0.045 * Math.sin(s * 17 + ph)) + flare * Math.exp(-s * 13)) + 0.016 * sstep(0, 0.9, s);
  const zig = (i, s) => (s <= 0 || s >= 1 ? 0 : jag / len * [1, -0.35, -1, 0.5, 0.9, -0.8][i % 6]);
  const cut = (i, v) => { const a = from + zig(i, from), b = to + zig(i, to); return clamp(mix(a, b, v)); };
  const cap = from <= 0 && bulb > 0 ? 2 : 0, all = rings + cap; // the root closes in a round shoulder above y = 0, to tuck into whatever it hangs from
  const g = skinGrid(seg, all, (u, v) => { const i = Math.round(u * seg) % seg, [a, k] = F[i], j = Math.round(v * all), up = j < cap ? 1 - j / cap : 0, s = up ? 0 : cut(i, (j - cap) / rings), q = a + twist * s, x = rad(s) * k * grow * Math.cos(up * 1.15);
    if (up) return V3(Math.sin(q) * x, bulb * Math.sin(up * 1.15), Math.cos(q) * x);
    return V3(Math.sin(q) * x + lean[0] * s * s, -s * len, Math.cos(q) * x + lean[1] * s * s); }, { capA: true, capB: true });
  const D = col(ICE.deep), I = col(ICE.mid), L = col(ICE.light), E = col(ICE.edge), body = (seg + 1) * (all + 1);
  return paintVerts(g, (c, v, i) => { const s = clamp(-v.y / len);
    if (i >= body) { c.copy(L).lerp(E, 0.5); return; } // the broken face is bright and frosty
    const f = F[(i % (seg + 1)) % seg]; c.copy(D).lerp(I, sstep(0, 0.45, s)).lerp(L, sstep(0.35, 0.95, s)).lerp(L, facetTone(f[3]));
    if (f[2]) c.lerp(E, 0.42); });
}

// Broken piece or crystal: r wide, h tall; top = radius of the upper end (0.1 pointed, 0.8 blunt); tilt = slope of the broken top.
export function iceChunk({ r = 0.2, h = 0.4, top = 0.6, facets = 5, seed = 1, twist = 0.3, tilt = 0.25, bevel = 0.18 } = {}) {
  const F = facetRing(facets, seed), seg = F.length, prof = [[0, 1 - bevel], [0.1, 1], [0.5, mix(1, top, 0.42)], [0.88, top], [1, top * (1 - bevel * 1.6)]];
  const g = skinGrid(seg, 4, (u, v) => { const [a, k] = F[Math.round(u * seg) % seg], [y, q] = prof[Math.round(v * 4)], A = a + twist * y, x = Math.sin(A) * q * k * r, z = Math.cos(A) * q * k * r; return V3(x, y * h + tilt * x * sstep(0.4, 1, y), z); }, { capA: true, capB: true });
  const D = col(ICE.deep), L = col(ICE.light), E = col(ICE.edge), body = (seg + 1) * 5;
  return paintVerts(g, (c, v, i) => { if (i >= body) { c.copy(L).lerp(E, 0.55); return; } const f = F[(i % (seg + 1)) % seg]; c.copy(D).lerp(L, 0.25 + 0.5 * clamp(v.y / h)).lerp(L, facetTone(f[3])); if (f[2]) c.lerp(E, 0.5); });
}

// w, d = footprint (metres, before the small bulge); h = height of the pillow; drip = length of the longest tongue; pitch = metres per scallop.
export function snowCap(w, h, d, { drip = 0.16, pitch = 0.42, square = 4, seed = 1, puff = 0.05, bumps = 0.12, lobes = 0 } = {}) {
  const R = rng(seed * 53 + 11), per = 2 * (w + d) * 0.9, n = lobes || Math.max(5, Math.round(per / pitch)), W = Array.from({ length: n }, () => 0.72 + R() * 0.56), S = W.reduce((a, b) => a + b);
  const L = W.map((_, i) => (i % 2 ? 0.55 + R() * 0.45 : 0.12 + R() * 0.28)), seg = n * 8, ph = R() * TAU, ends = []; let acc = 0; for (const x of W) { ends.push([acc / S, (acc + x) / S]); acc += x; }
  const at = (i) => { const k = Math.floor(i / 8) % n, f = (i % 8) / 8, [a, b] = ends[k], e = Math.min(f, 1 - f) * 2, arch = sstep(0.04, 0.8, e) * 0.92 + 0.08 * e * (2 - e); return [mix(a, b, f), arch * (0.35 + L[k]), arch]; }; // position round the edge, tongue length, roundness
  // rings from the underside, round the fat lip, to the middle of the top: [radius, height (0..1 of h), how much of the drip]
  const P = [[0.8, 0.05, 0], [0.9, -0.02, 0.7], [0.965, -0.05, 1], [1.0, 0.0, 0.86], [1.012, 0.22, 0.42], [0.995, 0.5, 0.1], [0.94, 0.76, 0], [0.82, 0.92, 0], [0.58, 1.0, 0], [0.28, 1.03, 0], [0.02, 1.04, 0]], m = P.length - 1;
  // even steps along the outline of the rounded square
  const N = 256, O = [], arc = [0]; for (let i = 0; i <= N; i++) { const a = i / N * TAU, x = Math.sin(a), z = Math.cos(a), k = 1 / Math.pow(Math.abs(x) ** square + Math.abs(z) ** square, 1 / square); O.push([x * k * w / 2, z * k * d / 2]); if (i) arc.push(arc[i - 1] + Math.hypot(O[i][0] - O[i - 1][0], O[i][1] - O[i - 1][1])); }
  const edge = (t) => { const s = t * arc[N]; let i = 1; while (i < N && arc[i] < s) i++; const f = (s - arc[i - 1]) / (arc[i] - arc[i - 1]); return [mix(O[i - 1][0], O[i][0], f), mix(O[i - 1][1], O[i][1], f)]; };
  const cols = Array.from({ length: seg }, (_, i) => { const [t, len, arch] = at(i); return [edge(t), len, arch]; });
  const g = skinGrid(seg, m, (u, v) => { const [[ex, ez], len, arch] = cols[Math.round(u * seg) % seg], [r, y, q] = P[Math.round(v * m)], e = 1 + puff * (arch - 0.5) * sstep(0.5, 0.95, r) * (y < 0.9 ? 1 : 0.4), x = ex * r * e, z = ez * r * e;
    const bump = r < 0.95 && y > 0.7 ? bumps * h * (Math.sin(x * 4.1 + ph) * Math.cos(z * 3.6 + ph * 2)) * (1 - r * 0.6) : 0; return V3(x, y * h - q * drip * len + bump, z); }, { capA: true, capB: true });
  const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) + p.getY(i) * 0.7, p.getZ(i) + p.getY(i) * 0.7); // flat projection: no pinch in the middle
  const T = col(SNOW.top), B = col(SNOW.low); return paintVerts(g, (c, v) => c.copy(B).lerp(T, sstep(-drip, h * 0.45, v.y)));
}
