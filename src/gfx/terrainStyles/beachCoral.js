// Beach, coral: blush sand on an old reef. Stepped: round heads of star coral. Strata: brain coral, one winding maze of ridges.
// Branching corals, tube sponges and sea fans still grow on the sides.
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import * as B from './beachKit.js';
const { lin, glsl3, mix, smooth, TAU } = B;

const REEF = { v1: '#ffbe80', v2: '#ffa39a' };
// Star coral: pale little stars all over, no two the same size, none cut or overlapping. White = the head's own colour.
function stars() {
  return canvas(512, 512, (g, S) => { g.fillStyle = '#e2d9d8'; g.fillRect(0, 0, S, S); softField(g, S, 101, 40, 30, 90, ['#f2ecea', '#cdbfc2'], '44'); const R = rng(103), put = [];
    for (let i = 0; i < 6000; i++) { const r = 10 + 8 * R(), x = R() * S, y = R() * S; if (put.some(([a, b, c]) => { let dx = Math.abs(a - x), dy = Math.abs(b - y); dx = Math.min(dx, S - dx); dy = Math.min(dy, S - dy); return Math.hypot(dx, dy) < c + r + 3; })) continue; put.push([x, y, r, R() * TAU]); }
    for (const [x, y, r, t] of put) B.wrapped(S, S, x, y, 24, (X, Y) => { g.fillStyle = 'rgba(255,255,255,0.75)'; for (let k = 0; k < 6; k++) { const a = t + k / 6 * TAU; g.beginPath(); g.ellipse(X + Math.cos(a) * r * 0.45, Y + Math.sin(a) * r * 0.45, r * 0.42, r * 0.17, a, 0, TAU); g.fill(); } });
    soften(g, S, S, 1.2); });
}
// Brain coral, grown as the real one grows: every spot helps its near neighbours and holds back those a little further off. From noise that
// settles into ridges of one width that wind and fork without end. at(f): -1 deep in a groove, 1 on top of a ridge. One tile is 4 m wide.
function maze(w, h, seed, at) {
  if (typeof document === 'undefined') return null;
  const X = 128, Y = Math.round(128 * h / w), R = rng(seed); let f = Float32Array.from({ length: X * Y }, () => R() * 2 - 1);
  const blur = (src, r) => { let a = src; for (let pass = 0; pass < 2; pass++) { const b = new Float32Array(X * Y), c = new Float32Array(X * Y), k = 1 / (2 * r + 1);
    for (let y = 0; y < Y; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * X + (x + X) % X]; for (let x = 0; x < X; x++) { b[y * X + x] = s * k; s += a[y * X + (x + r + 1) % X] - a[y * X + (x - r + X) % X]; } }
    for (let x = 0; x < X; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[((y + Y) % Y) * X + x]; for (let y = 0; y < Y; y++) { c[y * X + x] = s * k; s += b[((y + r + 1) % Y) * X + x] - b[((y - r + Y) % Y) * X + x]; } } a = c; } return a; };
  for (let n = 0; n < 36; n++) { const near = blur(f, 1), far = blur(f, 4); f = f.map((_, i) => Math.tanh(5 * (near[i] - far[i]) + 0.06)); } f = blur(f, 1); let top = 0; for (const v of f) top = Math.max(top, Math.abs(v));
  const get = (x, y) => f[((y + Y) % Y) * X + (x + X) % X] / top;
  return B.picture(w, h, (u, v) => { const x = u * X - 0.5, y = v * Y - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j; return at(mix(mix(get(i, j), get(i + 1, j), a), mix(get(i, j + 1), get(i + 1, j + 1), a), b)); });
}
const RIDGE = [255, 190, 128], CREST = [255, 222, 170], PIT = [236, 104, 122];
const brain = () => maze(512, 2048, 107, (f) => { const a = smooth(-0.6, 0.05, f), b = smooth(0.1, 0.8, f); return RIDGE.map((v, i) => mix(mix(PIT[i], v, a), CREST[i], b)); });
const brainFlat = () => maze(512, 512, 109, (f) => { const a = smooth(-0.6, 0.05, f), k = 92 + 38 * a + 14 * smooth(0.15, 1, f); return [mix(124, k, a), k * mix(0.86, 1, a), k * mix(1.06, 0.95, a)]; }); // mid grey changes nothing
const starFlat = () => canvas(512, 512, (g, S) => { g.drawImage(stars(), 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#909090'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'; });
const back = { key: 'coralback', glsl: /* glsl */`vec3 tbPaint(vec3 p, vec3 n, vec3 c){ return c * mix(vec3(1.0), vec3(0.66, 0.40, 0.52), ${B.BEHIND} * (1.0 - smoothstep(0.75, 0.95, abs(n.y)))); }` };
// Where the shared material fades from one copy of the tile to the other, two mazes lie over each other: pull that apart into one crisp maze again
const crisp = { key: 'maze', glsl: /* glsl */`vec3 tbPaint(vec3 p, vec3 n, vec3 c){ const vec3 a = ${glsl3('#ec687a')}, b = ${glsl3('#ffbe80')}; float t = clamp(dot(c - a, b - a) / dot(b - a, b - a), 0.0, 1.0), k = 1.0 - smoothstep(0.75, 0.95, abs(n.y)); return c * mix(vec3(1.0), mix(a, b, smoothstep(0.28, 0.66, t)) / mix(a, b, t), k); }` };
const headSkin = { key: 'coralskin', glsl: B.CELLS + /* glsl */`vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float up = smoothstep(0.75, 0.95, abs(n.y)); vec2 g = vec2(vTbI.x * 3.0, vTbI.y * 3.4); vec4 v = tbCells(g, vec2(3.0, 64.0), 0.45); float fe = fwidth(g.x) + fwidth(g.y), h = tbH(vec3(v.zw, 7.0));
  vec3 t = h < 0.22 ? vec3(1.0, 0.78, 1.28) : h < 0.42 ? vec3(1.0, 1.32, 0.82) : h < 0.62 ? vec3(1.0) : h < 0.78 ? vec3(1.0, 1.68, 0.82) : h < 0.88 ? vec3(0.78, 1.0, 2.2) : vec3(1.0, 0.76, 0.70), o = c * t * mix(vec3(0.62, 0.42, 0.50), vec3(1.06), smoothstep(0.0, 0.45, v.y)); o = mix(o, c * vec3(0.45, 0.2, 0.28), (1.0 - smoothstep(0.02, 0.08 + fe, v.y)) * 0.2 / (0.2 + fe)); return mix(o, c, up); }` };
const glowing = { key: 'reef', glsl: /* glsl */`vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ float k = dot(lit, vec3(0.3, 0.59, 0.11)) / max(0.05, dot(c, vec3(0.3, 0.59, 0.11))); return lit * mix(vec3(1.12, 0.94, 0.96), vec3(1.0), smoothstep(0.4, 1.0, k)); }` }; // shaded coral stays rosy
const TONES = ['#ff9f97', '#ffb98e', '#ff93ad', '#ffcf8c', '#ffa8a0', '#ff8f84', '#ffb3b8', '#e2a4e0'].map((h) => lin(h).map((v, i) => v / lin(REEF.v2)[i]));

const HUES = [['#ff4f7d', '#ffc0cc'], ['#ffb52e', '#fff0b0'], ['#a867e0', '#e6c8ff'], ['#ff7a3d', '#ffd9b0'], ['#25b8b0', '#c0f5e6']].map((q) => q.map(lin)), tipped = ([a, b], k) => a.map((v, i) => mix(v, b[i], smooth(0.55, 1, k)));
const add = (p, d, l) => p.map((v, i) => v + d[i] * l);
// Round heads grown together over the wall, big and small, each a dome of its own colour
function heads(q) {
  const W = new B.Kit(), done = new Set(), TINT = B.tonesFor(q, TONES), z = B.fit(q), OUT = 0.12 * z ** 0.5, shade = [0.5, 0.62, 0.8, 1.04, 1.14, 1.14], tone = (R) => { const t = TINT[R() * TINT.length | 0], k = 0.94 + 0.1 * R(); return (r) => t.map((v) => v * k * shade[r + 1]); };
  for (const w of B.walls(q, 0.1)) { const high = w.y1 - w.y0, put = (s, y, o) => { const x = [0, y, 0]; x[w.k] = s; x[w.o] = w.plane + w.sg * o; return x; }, top = w.top ? 0.02 : 0;
    for (const [on, s, sg] of [[w.ca, w.a, 1], [w.cb, w.b, -1]]) if (on) { const r = 0.44 * z, n = Math.max(1, Math.round(high / z)), x = put(s + sg * (r - OUT), 0, OUT - r); for (let i = 0; i < n; i++) { const id = [x[0].toFixed(1), x[2].toFixed(1), i, w.y1.toFixed(1)].join(); if (done.has(id)) continue; done.add(id); const R = B.chance(x[0], x[2], i, 7), k = 0.96 + 0.08 * R(); W.stone([x[0], w.y0 + high * (i + 0.5) / n - top / 2, x[2]], [r * k, high / n / 2 + 0.06 - top, r * k], tone(R), { seg: 10, pw: 2.3, rows: [-0.86, -0.4, 0.4, 0.86] }); } }
    const step = 0.92 * z, a = w.a + (w.ca ? 0.42 * z : 0.05), b = w.b - (w.cb ? 0.42 * z : 0.05); if (b - a < 0.2) continue; for (let i = Math.floor(a / step) - 1; i * step < b + 0.4; i++) for (let j = 0; j * step * 0.8 < high; j++) { const R = B.chance(i, j, w.plane, w.k * 2 + w.sg), r0 = (0.5 + 0.26 * R()) * z, rx = Math.min(r0, (b - a) / 2), ry = Math.min(r0 * (0.86 + 0.14 * R()), high / 2 + 0.03); let s = (i + 0.5 * (j & 1) + 0.25 + 0.5 * R()) * step, y = w.y0 + (j + 0.45 + 0.2 * R()) * step * 0.8; if (s < a - 0.35 * z || s > b + 0.35 * z) continue;
      s = Math.min(b - rx + 0.04, Math.max(a + rx - 0.04, s)); y = Math.min(w.y1 - ry - top, Math.max(w.y0 + ry - 0.04, y)); const out = (0.1 + 0.07 * R()) * z ** 0.5, seg = 11, turn = R() * 6, ring = (f, o) => Array.from({ length: seg }, (_, q2) => { const t = turn + q2 / seg * TAU; return put(s + Math.cos(t) * rx * f, y + Math.sin(t) * ry * f, o); });
      W.loft([ring(0.97, -0.12), ring(1, -0.02), ring(0.84, out * 0.55), ring(0.5, out * 0.92)], [put(s, y, -0.13), put(s, y, out)], tone(R)); } }
  return W.wall(q.materials.side(REEF.v2), 'coral-heads', q.base, 4);
}
function branch(K, at, out, R, hue, size) { // a bushy coral: stems that fork twice and end in pale round tips
  const side = B.unit(B.cross(out, [0, 1, 0])), grow = (p, d, l, r, deep, k0) => { const bend = B.unit(add(d, [0, 1, 0], 0.35)), mid = add(p, d, l * 0.5), end = add(mid, bend, l * 0.5), k1 = k0 + (1 - k0) * (deep ? 0.45 : 1); K.rod([p, mid, end], [r, r * 0.86, r * (deep ? 0.8 : 0.86)], (t) => tipped(hue, mix(k0, k1, t)), { seg: 5, ends: 0.8 });
    if (deep) { const n = deep > 1 ? 3 : 2, w = R() * TAU; for (let i = 0; i < n; i++) { const a = w + i / n * TAU, u = B.cross(bend, side), e = B.unit([0, 1, 2].map((j) => bend[j] + 0.75 * (side[j] * Math.cos(a) + u[j] * Math.sin(a)))); grow(add(end, bend, -r * 0.4), e, l * (0.62 + 0.2 * R()), r * 0.74, deep - 1, k1); } } };
  grow(add(at, out, -0.1), B.unit([out[0], 0.55, out[2]]), 0.26 * size, 0.062 * size, 2, 0); }
function tubes(K, at, out, R, hue, size) { // tube sponges: open pipes standing close, tall and short
  const side = B.unit(B.cross(out, [0, 1, 0])), n = 3 + (R() * 2 | 0); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.15 * size, h = (0.32 + 0.34 * R()) * size, r = (0.065 + 0.02 * R()) * size, foot = [0, 1, 2].map((j) => at[j] + side[j] * o + out[j] * -0.04), lean = [0, 1, 2].map((j) => side[j] * o * 0.7 + out[j] * (0.16 + 0.06 * R()) * size), seg = 8;
    const ring = (y, k) => Array.from({ length: seg }, (_, q) => { const a = q / seg * TAU; return [0, 1, 2].map((j) => foot[j] + lean[j] * y + (j === 1 ? h * y : 0) + side[j] * Math.cos(a) * r * k + (j === 1 ? 0 : out[j]) * Math.sin(a) * r * k); }), c = [0, 0.1, 0.55, 1, 0.9, 0.1];
    const mid = (y) => foot.map((v, j) => v + lean[j] * y + (j === 1 ? h * y : 0)); K.loft([ring(0, 0.8), ring(0.45, 0.95), ring(0.92, 1.18), ring(1, 1.05), ring(0.98, 0.68), ring(0.8, 0.6)], [mid(0), mid(0.8)], (k) => (k >= 5 ? hue[0].map((v) => v * 0.35) : tipped(hue, c[Math.max(0, k)]))); } }
function fan(K, at, out, R, hue, size) { // a sea fan: stems that fork and fork again, all in one plane
  const side = B.unit(B.cross(out, [0, 1, 0])), up = B.unit([out[0] * 0.7, 1, out[2] * 0.7]), grow = (p, a, l, r, deep, k0) => { const d = up.map((v, j) => v * Math.cos(a) + side[j] * Math.sin(a)), end = add(p, d, l), k1 = k0 + 0.25; K.rod([p, end], [r, r * 0.82], (t) => tipped(hue, mix(k0, k1, t)), { seg: 5, ends: 0.8, flat: 0.7 }); if (deep) for (const s of deep > 2 ? [-0.62, 0, 0.62] : [-0.4, 0.36]) grow(add(end, d, -r * 0.5), a + s * (0.85 + 0.3 * R()), l * (0.78 + 0.16 * R()), r * 0.8, deep - 1, k1); };
  grow(add(at, out, -0.06), 0, 0.17 * size, 0.045 * size, 3, 0); }
function dress(q) {
  const K = new B.Kit(), GROW = [branch, branch, tubes, fan];
  B.alongWalls(q, { every: 1.7, least: 0.85, end: 0.8, chance: 0.85, salt: 5 }, ({ at, s, R, out, foot, r }) => { const size = Math.min(1.35, 0.72 + r.drop * 0.2) * (0.85 + 0.3 * R()), low = R() < 0.62, y = low ? foot + 0.1 : foot + Math.max(0.3, r.drop * (0.3 + 0.35 * R())), hue = HUES[R() * HUES.length | 0], make = GROW[R() * GROW.length | 0]; make(K, at(s, y, 0.08), out, R, hue, low ? size : size * 0.8); });
  return [q.mode === 'v2' ? heads(q) : null, K.mesh(B.smallMaterial(), 'corals')].filter(Boolean);
}
const bit = (K, put, R) => { const hue = HUES[R() * 4 | 0], w = R() * TAU; for (let i = 0; i < 3; i++) { const a = w + i * 2.1, l = 0.1 + 0.07 * R(); K.rod([put(0, 0.025, 0), put(Math.cos(a) * l * 0.6, 0.04, Math.sin(a) * l * 0.6), put(Math.cos(a + 0.3) * l, 0.06, Math.sin(a + 0.3) * l)], [0.034, 0.028, 0.022], (t) => tipped(hue, t), { seg: 5 }); } }; // a broken twig of coral
export default {
  id: 'beachcoral', label: 'Beach: coral', words: { cover: 'Sand', earth: 'Coral' },
  design: { cover: '#fff2e4', earth: REEF }, lipShade: 0.8, sideTop: 1.05, sideBottom: 0.88, row: true, shape: { overhang: 0.18, bodyR: 0.4, bodyBevel: 0.24 },
  cover: B.cover({ id: 'coral', base: '#fff2e4', light: '#fffcf6', dark: '#ffdfcc', dent: '206,140,112', damp: 'vec3(0.92, 0.70, 0.62)', wash: 0.8, shade: 'vec3(1.14, 0.96, 0.90)', warm: [1.03, 0.975, 0.95], cool: [0.97, 0.965, 0.94] }),
  sides: { tint: { warm: [1.02, 1.06, 0.98], cool: [0.97, 0.88, 0.98], freq: [1 / 5, 1 / 3, 1 / 5] }, glow: '#4a1c1c', material: { shade: [1, 1, 1], ink: B.UV, finish: glowing },
    v1: { paint: brain, plain: () => B.picture(8, 8, () => [255, 186, 132]), material: { paint: crisp } }, v2: { paint: stars, layers: [[99, 0.06, REEF.v2]], material: { paint: back } } },
  vary: { label: 'Coral', v2: { label: 'Star coral', sides: { grain: starFlat, crisp: { paint: headSkin } } }, v1: { label: 'Brain coral', sides: { grain: brainFlat } } },
  blades: B.litter([[2, (K, p, R) => B.shell(K, p, R, 1.25)], [1.6, bit], [1.4, (K, p, R) => B.starfish(K, p, R, 1.15)]], { density: 0.1 }),
  dress,
};
