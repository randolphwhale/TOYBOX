// Canyon: rock. A thick slab of sun-baked caprock, cut and chipped at the edge, over brick-red cliffs.
// Where the meadow is rounded, this is cut: straight chamfers, flat facets, and upright clefts that break the cliff into blocks.
import * as THREE from 'three';
import { canvas, rng, soften } from '../terrainPaint.js';
import { addBlade } from '../grassBlades.js';
import { chipped } from './chip.js';

const TOP = '#f2986c', V1 = '#c8553a', V2 = '#c4523a';
export const tiles = (W, H, fn) => { for (const x of [-W, 0, W]) for (const y of [-H, 0, H]) fn(x, y); };
export const blotches = (g, W, H, seed, n, r0, r1, cols, alpha, flat = 1) => { const R = rng(seed); // soft patches, wider than tall when flat < 1
  for (let i = 0; i < n; i++) { const x = R() * W, y = R() * H, r = r0 + R() * (r1 - r0), c = cols[(R() * cols.length) | 0]; tiles(W, H, (a, b) => { g.save(); g.translate(x + a, y + b); g.scale(1, flat); const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, c + alpha); q.addColorStop(1, c + '00'); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); }); } };

// Caprock: calm stone with a fine grain that has no direction
function top() {
  return canvas(512, 512, (g, S) => {
    g.fillStyle = TOP; g.fillRect(0, 0, S, S); blotches(g, S, S, 5, 70, 16, 46, ['#fdb088', '#de8458', '#f6a47a'], '30');
    const R = rng(12);
    for (let i = 0; i < 700; i++) { const x = R() * S, y = R() * S, r = 1.2 + R() * 2.6, k = 0.5 + R() * 0.5, a = R() * 3.14; g.fillStyle = R() < 0.55 ? 'rgba(255,214,176,0.16)' : 'rgba(150,62,30,0.11)'; tiles(S, S, (p, q) => { g.beginPath(); g.ellipse(x + p, y + q, r, r * k, a, 0, 6.2832); g.fill(); }); }
    soften(g, S, S, 0.8);
  });
}
// Hairline joints, painted: sharp at both ends, with a lit edge beside them
function cracks(g, W, H, seed, n, dark, light, long) {
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.2 + R() * 0.6) / n * W, y = R() * H, l = long[0] + R() * (long[1] - long[0]), w = 2.2 + R() * 2.2, pts = [[0, 0]]; let dx = 0; for (let k = 1; k <= 5; k++) pts.push([dx += (R() - 0.5) * 9, l * k / 5]);
    tiles(W, H, (p, q) => { for (const [off, col, m] of [[2.2, light, 0.7], [0, dark, 1]]) { const half = (k) => w * m * Math.sin(k / 5 * Math.PI) / 2; g.fillStyle = col; g.beginPath(); pts.forEach(([a, b], k) => g.lineTo(x + p + a + off - half(k), y + q + b)); for (let k = 5; k >= 0; k--) g.lineTo(x + p + pts[k][0] + off + half(k), y + q + pts[k][1]); g.closePath(); g.fill(); } });
  }
}
function stepped() { // on white: every layer brings its own colour
  return canvas(512, 512, (g, S) => { g.fillStyle = '#f6eeea'; g.fillRect(0, 0, S, S); blotches(g, S, S, 31, 60, 24, 80, ['#ffffff', '#dcc8c0'], '55', 0.45); cracks(g, S, S, 33, 3, 'rgba(110,40,34,0.40)', 'rgba(255,255,255,0.55)', [60, 180]); soften(g, S, S, 0.7); });
}
// Strata: level beds of brick and rust, now and then a pale one or a thin plum one
// plain: cut flat, the odd beds are left out, or a whole wide top could turn out plum
function strata(plain = false) {
  return canvas(plain ? 8 : 512, 2048, (g, S, H) => {
    const R = rng(24), reds = ['#c8553a', '#b94a32', '#d26443', '#c14f36', '#d76e4a', '#b2442f'], beds = []; let y = 0, k = 0, last = -1;
    while (y < H) { const kind = k % 5 === 3 ? 'pale' : k % 5 === 1 && R() < 0.6 ? 'plum' : ''; let c; do { c = (R() * reds.length) | 0; } while (c === last); last = c; const h = kind === 'pale' ? 26 + R() * 26 : kind === 'plum' ? 14 + R() * 12 : 46 + R() * 92; beds.push([y, h, kind === 'pale' && !plain ? '#eaa27c' : kind === 'plum' && !plain ? '#93404c' : reds[c]]); y += h; k++; }
    const sc = H / y;
    for (const [y0, h, col] of beds) { const Y = y0 * sc, D = h * sc, ph = R() * 6.28, amp = plain ? 0 : 2 + R() * 4; g.fillStyle = col; g.beginPath(); g.moveTo(0, Y + D + 8); for (let x = 0; x <= S; x += 8) g.lineTo(x, Y + (Math.sin(x / S * 6.2832 + ph) + 0.4 * Math.sin(x / S * 12.566 + ph * 2)) * amp); g.lineTo(S, Y + D + 8); g.closePath(); g.fill(); }
    if (plain) return; cracks(g, S, H, 35, 12, 'rgba(90,24,26,0.32)', 'rgba(255,196,150,0.25)', [90, 300]); soften(g, S, H, 0.8);
  });
}
// The slab lies in big flat plates with a darker joint between them. Over wide stretches the joints close up, so the ground stays calm.
// Worked out from the place on the piece, so it never repeats, stretches or slides. On ground that turns corners the plates are solid stones, cut through.
const PLATES = { key: 'canyonPlates', glsl: /* glsl */`
vec3 tbSeat(vec3 i){ float h = tbH(i + 3.0); return 0.08 + 0.84 * fract(h * vec3(1.0, 57.31, 113.7)); }
vec2 tbPlate(vec3 p, vec3 n){ // how far the nearest joint is, and a number for the plate
  vec3 i = floor(p), f = fract(p), a = vec3(0.0), b = vec3(0.0), id = vec3(0.0); float d1 = 99.0, d2 = 99.0;
#ifdef TB_TRI
  for (int z = -1; z <= 1; z++)
#else
  const int z = 0;
#endif
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 g = vec3(float(x), float(y), float(z)), r = g + tbSeat(i + g) - f;
#ifndef TB_TRI
    r.z = 0.0;
#endif
    float d = dot(r, r); if (d < d1) { d2 = d1; b = a; d1 = d; a = r; id = i + g; } else if (d < d2) { d2 = d; b = r; } }
  vec3 m = normalize(b - a); float d = dot(0.5 * (a + b), m);
#ifdef TB_TRI
  d /= max(0.3, length(m - n * dot(m, n))); // a joint that a wall cuts at a slant would look wide and smeared: measured along the wall it keeps its width
#endif
  return vec2(d, tbH(id + 21.0));
}
vec3 tbPaint(vec3 p, vec3 n, vec3 c){
#ifdef TB_TRI
  vec3 s = p;
#else
  vec3 s = vec3(p.xz, 0.0);
#endif
  float px = length(fwidth(s)) * 0.7, open = smoothstep(0.42, 0.66, tbN(s * 0.27 + 13.0)), wave = tbN(s * 0.9 + 5.0) - 0.5;
  vec2 a = tbPlate((s + wave * 0.35) * 0.33 + 0.5, n); float d = a.x / 0.33, w = 0.05 * open, far = min(1.0, 0.08 / px);
  float joint = open * far * (1.0 - smoothstep(w - px, w + px + 0.012, d)), lit = open * far * (1.0 - smoothstep(w + 0.04, w + 0.06 + px, d));
  c *= 1.0 + (a.y - 0.5) * vec3(0.06, 0.09, 0.11) * open;
  return mix(c * (1.0 + 0.09 * lit), c * vec3(0.74, 0.58, 0.57), joint);
}` };

// Small things that stand about on the slab: a dry sage tuft, or a flat stone or two. Only tufts cling to a wall.
const SAGE = ['#8fb27a', '#a3bd80', '#7fa57c'], STONE = ['#d9704e', '#e58a62', '#c25d45'], col = new THREE.Color();
export const tuft = (cols = SAGE, high = 1) => (B, { p, n, R }, u, v) => {
  const from = B.col.length, count = 5 + (R() * 3 | 0), turn = R() * 6.28, big = 0.85 + 0.4 * R(); col.set(cols[R() * cols.length | 0]);
  for (let i = 0; i < count; i++) { const a = turn + i / count * 6.2832 + (R() - 0.5) * 0.7, c = Math.cos(a), s = Math.sin(a), face = u.map((x, k) => x * c + v[k] * s), side = [n[1] * face[2] - n[2] * face[1], n[2] * face[0] - n[0] * face[2], n[0] * face[1] - n[1] * face[0]]; addBlade(B, p.map((x, k) => x + face[k] * 0.03), side, face, n, (0.2 + 0.1 * R()) * big * high, 0.1, 0.35 + 0.3 * R(), 0.35 + 0.5 * R()); }
  for (let i = from; i < B.col.length; i += 3) { const k = Math.min(1.2, B.col[i] * 0.85); B.col[i] = col.r * k; B.col[i + 1] = col.g * k; B.col[i + 2] = col.b * k; }
};
export const stones = (cols = STONE) => (B, { p, n, R }, u, v) => {
  const count = R() < 0.55 ? 1 : 2; let at = [0, 0];
  for (let i = 0; i < count; i++) {
    const r = (i ? 0.1 : 0.17) + 0.08 * R(), h = r * (0.36 + 0.22 * R()), sides = 5, turn = R() * 6.28, long = 0.7 + 0.3 * R(); col.set(cols[R() * cols.length | 0]);
    const P = (a, k, up) => { const x = at[0] + Math.cos(a) * r * k, y = at[1] + Math.sin(a) * r * k * long; return p.map((q, j) => q + u[j] * x + v[j] * y + n[j] * up); };
    const low = [], top = []; for (let k = 0; k < sides; k++) { const a = turn + (k + (R() - 0.5) * 0.5) / sides * 6.2832; low.push(P(a, 1, -0.03)); top.push(P(a + 0.1, 0.7, h * (0.85 + 0.3 * R()))); }
    const tri = (a, b, c) => { const x = b.map((q, j) => q - a[j]), y = c.map((q, j) => q - a[j]), m = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...m) || 1; for (const q of [a, b, c]) { B.idx.push(B.pos.length / 3); B.pos.push(...q); B.nor.push(...m.map((t) => t / l)); B.col.push(col.r, col.g, col.b); } };
    for (let k = 0; k < sides; k++) { const o = (k + 1) % sides; tri(low[k], low[o], top[o]); tri(low[k], top[o], top[k]); if (k > 0 && k < sides - 1) tri(top[0], top[k], top[o]); }
    const a = R() * 6.28; at = [Math.cos(a) * 0.24, Math.sin(a) * 0.24];
  }
};
// draws: [[share, draw], ...]. Only the first one clings to a wall
export const scatter = (draws) => (B, spot) => { const { n, R } = spot, a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let u = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]]; const l = Math.hypot(...u); u = u.map((x) => x / l); const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]; let r = R(); for (const [share, draw] of draws) if ((r -= share) < 0 || n[1] < 0.6) return draw(B, spot, u, v); };
const litter = scatter([[0.45, tuft()], [0.55, stones()]]);
let litterMat = null;
export const litterMaterial = () => (litterMat ||= new THREE.MeshLambertMaterial({ vertexColors: true }));

const LAYERS = [ // hard beds stand out as ledges, weak ones sink back: [thickness, inset, colour]
  [1.45, 0.02, '#c4523a'], [0.55, 0.14, '#e08a66'], [1.7, 0.0, '#b84733'], [0.95, 0.16, '#a04852'], [1.3, 0.05, '#cf6245']];
const LEAN = [0, 0.03, 0.02, 0.07, 0];

export const brokenLip = (t, lobes) => { const n = lobes * 2, x = t * n, i = Math.floor(x), f = x - i, h = (k) => ((k % n) * 7 % 11) / 11 * 0.55 + (k & 1 ? 0.45 : 0); return h(i) + (h((i + 1) % n) - h(i)) * Math.min(1, Math.max(0, (f - 0.62) / 0.38)); }; // broken off in steps

export default {
  id: 'canyon', label: 'Canyon', words: { cover: 'Caprock', earth: 'Cliff' },
  design: { cover: TOP, earth: { v1: V1, v2: V2 } },
  shape: { overhang: 0.2, capT: 0.5, capR: 0.2, capBevel: 0.13, bodyR: 0.3, bodyBevel: 0.09 },
  lipShade: 0.62, sideTop: 1.05, sideBottom: 0.84,
  cover: { paint: top, patch: 5, tint: { warm: [1.05, 1.03, 0.98], cool: [0.94, 0.94, 0.97], soft: [0.22, 0.78] }, material: { flat: true, paint: PLATES }, ...chipped({ joints: 1.6, depth: 0.12, wide: 0.13, wobble: 0.13, often: 0.35 }) },
  sides: {
    tint: { warm: [1.05, 1.0, 0.95], cool: [0.9, 0.86, 0.9], freq: [1 / 7, 1 / 2.5, 1 / 7] }, glow: 0x4a1a12, material: { flat: true },
    ...chipped({ joints: 1.6, depth: 0.2, wide: 0.13, wobble: 0.12, often: 0.5, lean: (layer, t) => (layer < 0 ? 0 : LEAN[layer] * t) }),
    v1: { paint: () => strata(), plain: () => strata(true) }, v2: { paint: stepped, layers: LAYERS },
  },
  curved: { flat: false }, // round land is worn smooth
  hang: brokenLip,
  blades: { density: 0.05, draw: litter, material: litterMaterial },
};
