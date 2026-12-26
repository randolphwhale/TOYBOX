// Beach, sandcastle: the whole land is a castle someone built from damp sand. Stepped: turned out of buckets, with round towers at the
// corners, battlements under the edge, arched windows and shells pressed into the walls. Strata: a drip castle, wet sand trickled through the fingers.
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import * as B from './beachKit.js';
const { lin, glsl3, mix, smooth, TAU } = B;

const DAMP = { v1: '#eabf86', v2: '#edc48c' }, LAYERS = [[1.15, 0.02, '#edc48c'], [1.4, 0.0, '#e6ba80'], [1.0, 0.03, '#f3cf9b'], [1.25, 0.01, '#e9bf87'], [1.1, 0.03, '#e1b378']];
// Packed damp sand: smooth, with a few pinholes and grains. White = the layer's own colour.
function packed(tone = null, H = 512) {
  const one = canvas(512, 512, (g, S) => { g.fillStyle = '#f0ece6'; g.fillRect(0, 0, S, S); softField(g, S, 91, 46, 30, 90, ['#ffffff', '#ddd2c4'], '48'); const R = rng(92);
    for (let i = 0; i < 150; i++) { const x = R() * S, y = R() * S, r = 0.9 + R() * 1.5; B.wrapped(S, S, x, y, 5, (X, Y) => { g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.arc(X + 0.8, Y + 1.2, r, 0, TAU); g.fill(); g.fillStyle = 'rgba(150,108,64,0.28)'; g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill(); }); }
    soften(g, S, S, 0.9); if (tone) { g.globalCompositeOperation = 'multiply'; g.fillStyle = tone; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'; } });
  return H === 512 ? one : canvas(512, H, (g) => { for (let y = 0; y < H; y += 512) g.drawImage(one, 0, y); });
}
const crumbs = () => canvas(512, 512, (g, S) => { g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); softField(g, S, 95, 60, 26, 80, ['#989088', '#6a6460'], '40'); });
// Drips on round land: strings of soft drops, each lit above and dark round its foot
const dripSkin = { key: 'dripskin', glsl: B.UP(8) + /* glsl */`vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float up = smoothstep(0.75, 0.95, abs(n.y)), s = tbUp(), id = mod(floor(s), 8.0), y = vTbI.y * 16.0 / 0.5 + 5.0 * tbH(vec3(id, 3.0, 1.0)), j = floor(y); y = fract(y) * 2.0 - 1.0; float x = fract(s) * 2.0 - 1.0, h = tbH(vec3(id, j, 7.0)), d = x * x + y * y * 0.8, far = min(1.0, fwidth(s) * 1.5);
  vec3 o = c * (0.92 + 0.18 * h) * mix(mix(vec3(1.12, 1.1, 1.08), vec3(0.46, 0.38, 0.31), smoothstep(0.25, 1.5, d - 0.22 * y)), vec3(0.88), far); return mix(o, c, up); }` };
const behind = { key: 'dripback', glsl: /* glsl */`vec3 tbPaint(vec3 p, vec3 n, vec3 c){ return c * mix(vec3(1.0), vec3(0.55, 0.48, 0.42), ${B.BEHIND} * (1.0 - smoothstep(0.75, 0.95, abs(n.y)))); }` };

const DARK = lin('#6e4527'), FLAGS = ['#ef4b4b', '#2f9fe0', '#ffc22e', '#37b27a'].map(lin), WHITE = lin('#fff8ea');
// a drum turned out of a bucket: wider at the foot, with a raised band round its top
function drum(W, x, z, r, y0, y1, seg = 14) { const h = y1 - y0, ring = (y, k) => Array.from({ length: seg }, (_, i) => { const a = (i + 0.5) / seg * TAU; return [x + Math.cos(a) * k, y, z + Math.sin(a) * k]; }), b = Math.min(0.24, h * 0.3), c = [0.72, 0.8, 0.98, 0.84, 1.06, 1.14, 1.14];
  W.loft([ring(y0, r * 0.98), ring(y0 + 0.05, r * 1.0), ring(y1 - b, r * 0.9), ring(y1 - b + 0.045, r * 1.0), ring(y1 - 0.05, r * 0.985), ring(y1, r * 0.92)], [[x, y0, z], [x, y1, z]], (n) => { const k = n < 0 ? 0.7 : c[Math.min(6, n)]; return [k, k * 0.985, k * 0.96]; }); }
function box(W, w, s, y, hs, hy, ho, out, tone = 1) { const c = [0, y, 0], h = [0, hy, 0]; c[w.k] = s; h[w.k] = hs; c[w.o] = w.plane + w.sg * (out - ho); h[w.o] = ho; W.stone(c, h, (r) => [1, 0.98, 0.95].map((v) => v * tone * [0.7, 0.74, 0.9, 1.05, 1.1, 1.1][r + 1]), { seg: 8, pw: 6, rows: [-0.985, -0.8, 0.8, 0.985] }); }
function windowAt(W, K, w, s, y, k = 1) { // an arch pressed into the wall, with a rolled rim
  const P = (u, v, o) => { const x = [0, y + v * k, 0]; x[w.k] = s + u * k; x[w.o] = w.plane + w.sg * o; return x; }, arch = [[-0.2, -0.32]]; for (let i = 0; i <= 8; i++) { const a = Math.PI * (1 - i / 8); arch.push([Math.cos(a) * 0.2, 0.06 + Math.sin(a) * 0.24]); } arch.push([0.2, -0.32]);
  K.loft([arch.map(([u, v]) => P(u, v, -0.1)), arch.map(([u, v]) => P(u, v, 0.012))], [P(0, 0, -0.1), P(0, 0, 0.012)], (n, i) => DARK.map((v) => v * (n < 1 ? 0.6 : 1)));
  W.rod(arch.map(([u, v]) => P(u * 1.12, v * 1.06, 0.015)), arch.map(() => 0.055 * k), () => [1.12, 1.1, 1.06], { seg: 6 }); W.rod([P(-0.3, -0.36, 0.02), P(0.3, -0.36, 0.02)], [0.06 * k, 0.06 * k], () => [1.12, 1.1, 1.06], { seg: 6 }); }

function moulded(q) {
  const W = new B.Kit(), K = new B.Kit(), done = new Set(), z = B.fit(q), OUT = 0.13 * z ** 0.5, r = 0.52 * z;
  for (const w of B.walls(q, 0.05)) { const high = w.y1 - w.y0, bare = w.top;
    if (high > 0.55 * z) for (const [on, s, sg] of [[w.ca, w.a, 1], [w.cb, w.b, -1]]) if (on && w.b - w.a > 1.7 * z) { const x = []; x[w.k] = s + sg * (r - OUT); x[w.o] = w.plane - w.sg * (r - OUT); const id = x[0].toFixed(1) + ',' + x[2].toFixed(1) + ',' + w.y1.toFixed(1); if (done.has(id)) continue; done.add(id);
      const n = Math.max(1, Math.round(high / 1.25)); for (let i = 0; i < n; i++) drum(W, x[0], x[2], r, w.y0 + high * i / n, w.y0 + high * (i + 1) / n - (bare && i === n - 1 ? 0.02 : -0.01)); }
    const near = (on) => (on && w.b - w.a > 1.7 * z ? 2 * r - OUT + 0.08 * z : 0.04), a = w.a + near(w.ca), b = w.b - near(w.cb); if (b - a < 0.2 || high < 0.3) continue;
    // battlements: a course of teeth under the edge
    const n = Math.max(1, Math.round((b - a) / (0.58 * z))), top = w.y1 - (bare ? 0.03 : -0.02), tall = Math.min(0.42 * z, high * 0.4); for (let i = 0; i < n; i++) box(W, w, a + (i + 0.5) * (b - a) / n, top - tall / 2, Math.min(0.17 * z, (b - a) / n * 0.3), tall / 2, 0.16 * z, 0.12 * z ** 0.5);
    if (high > 1.5) for (const [f, t] of B.pieces(a, b, 2.1, w.k * 3 + (w.sg > 0 ? 1 : 0))) { const R = B.chance(f, w.plane, w.k, 6), s = (f + t) / 2; if (t - f < 0.9) continue; const what = R(), y = w.y1 - tall - 0.55 - Math.min(1.2, high - 1.5) * 0.5 * R(); if (y - 0.45 < w.y0) continue;
      const out = [0, 0, 0]; out[w.o] = w.sg; const at = (u, v, o) => { const x = [0, y + v, 0]; x[w.k] = s + u; x[w.o] = w.plane + w.sg * o; return x; };
      if (what < 0.5) windowAt(W, K, w, s, y); else if (what < 0.8) { for (const u of t - f > 1.6 ? [-0.36, 0.36] : [0]) B.shell(K, B.stand(at(u, 0, 0), out, Math.PI / 2 + u * 0.4), R, 1.75); } else B.starfish(K, B.stand(at(0, 0, 0), out, R() * TAU), R, 1.5); } }
  return [W.wall(q.materials.side(DAMP.v2), 'towers', q.base, 4), K.mesh(B.smallMaterial(), 'shells')];
}
function dripped(q) { // trickled sand: every trickle is a string of drops grown together, thicker towards its foot
  const W = new B.Kit(), done = new Set(), z0 = B.fit(q), OUT = 0.17 * z0 ** 0.5;
  const trickle = (x, z, r, y0, y1, R, out) => { const id = x.toFixed(1) + ',' + z.toFixed(1) + ',' + y1.toFixed(1); if (done.has(id)) return; done.add(id); const seg = 9, rings = [], tone = [], turn = R() * 6, t0 = 0.92 + 0.16 * R(); let dx = 0, dz = 0;
    for (let y = y0, i = 0; y < y1 - 0.01 && i < 99; i++) { let b = y + (0.3 + 0.5 * R() ** 1.5) * z0; if (y1 - b < 0.25 * z0) b = y1; const k = r * (0.88 + 0.2 * R()), px = (R() - 0.5) * 0.4 * r, pz = (R() - 0.5) * 0.4 * r; dx = px; dz = pz; for (const [f, g, c] of [[0.04, 0.98, 0.72], [0.3, 1.06, 0.98], [0.86, 0.88, 1.12]]) { const v = mix(y, b, f); rings.push(Array.from({ length: seg }, (_, j) => { const w = turn + j / seg * TAU; return [x + dx + Math.cos(w) * k * g, v, z + dz + Math.sin(w) * k * g]; })); tone.push(c * t0); } y = b; }
    W.loft(rings, [[x + dx, y0, z + dz], [x + dx, y1, z + dz]], (m, j) => { const w = turn + j / seg * TAU, d = m < 0 || m >= rings.length ? 1 : mix(0.4, 1, smooth(-0.35, 0.7, Math.cos(w) * out[0] + Math.sin(w) * out[1])), c = (tone[Math.min(tone.length - 1, Math.max(0, m))] || 1) * d; return [c, c * mix(0.9, 1, d), c * mix(0.8, 1, d)]; }); };
  for (const w of B.walls(q, 0.05)) { const n = w.o ? [0, w.sg] : [w.sg, 0], P = (s, r, d) => { const x = []; x[w.k] = s; x[w.o] = w.plane + w.sg * (OUT - r - d); return x; }, y1 = w.y1 - (w.top ? 0.05 : 0), c = 0.36 * z0;
    for (const [on, s, sg] of [[w.ca, w.a, 1], [w.cb, w.b, -1]]) if (on) { const x = P(s + sg * (c - OUT), c, 0); trickle(x[0], x[2], c, w.y0, y1, B.chance(x[0], x[2], 4), w.k ? [w.sg * 0.8, -sg * 0.8] : [-sg * 0.8, w.sg * 0.8]); }
    const a = w.ca ? w.a + 2 * c - OUT : w.a + (w.ha ? 0.26 * z0 : 0), b = w.cb ? w.b - 2 * c + OUT : w.b - (w.hb ? 0.26 * z0 : 0); if (b - a > 0.15) for (const [f, t] of B.pieces(a, b, 0.58 * z0, w.k * 5 + (w.sg > 0 ? 1 : 0))) { const R = B.chance(f, w.plane, 8), r = (t - f) / 2 * 1.75, x = P((f + t) / 2, r, 0.07 * z0 * R()); trickle(x[0], x[2], r, w.y0, y1, R, n); } }
  return [W.wall(q.materials.side(), 'drips', q.base, 16)];
}
function flag(K, put, R) { // a paper flag on a stick, only where it can stand up
  if (put(0, 1, 0)[1] - put(0, 0, 0)[1] < 0.8) return;
  const c = FLAGS[R() * FLAGS.length | 0], h = 0.62 + 0.12 * R(); K.rod([put(0, -0.05, 0), put(0, h, 0)], [0.017, 0.015], () => WHITE, { seg: 5 }); const t = 0.008, tri = [[0.01, h - 0.02], [0.33, h - 0.14], [0.01, h - 0.26]]; K.loft([tri.map(([x, y]) => put(x, y, -t)), tri.map(([x, y]) => put(x, y, t))], [put(0.11, h - 0.14, -t), put(0.11, h - 0.14, t)], (n, i) => c.map((v) => v * (i === 0 ? 1.1 : 0.95))); }
export default {
  id: 'beachcastle', label: 'Beach: sandcastle', words: { cover: 'Dry sand', earth: 'Damp sand' },
  design: { cover: '#fff0cd', earth: DAMP }, lipShade: 0.74, sideTop: 1.05, sideBottom: 0.88, row: true, shape: { overhang: 0.16 },
  cover: B.cover({ id: 'castle', base: '#fff2d6', light: '#fffcee', dark: '#f4e0b6', wash: 0.8 }),
  sides: { tint: { warm: [1.04, 1.0, 0.95], cool: [0.93, 0.92, 0.91], freq: [1 / 6, 1 / 2, 1 / 6] }, glow: '#3a2814', grain: crumbs, material: { shade: [1, 1, 1], ink: B.UV },
    v1: { paint: () => packed(DAMP.v1, 2048), plain: () => B.picture(8, 8, () => [234, 191, 134]), material: { paint: behind } }, v2: { paint: () => packed(), layers: LAYERS } },
  vary: { label: 'Castle', v2: { label: 'Moulded' }, v1: { label: 'Dripped', sides: { crisp: { paint: dripSkin } } } },
  blades: B.litter([[2.2, (K, p, R) => B.shell(K, p, R, 1.25)], [1, (K, p, R) => B.starfish(K, p, R, 1.1)], [0.7, flag], [1, (K, p, R) => B.pebbles(K, p, R, ['#f4e4cf', '#d8b48c', '#b9c4c8'].map(lin), 1)]], { density: 0.08 }),
  dress: (q) => (q.mode === 'v1' ? dripped(q) : moulded(q)).filter(Boolean),
};
