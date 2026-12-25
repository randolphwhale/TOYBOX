// What the beach styles share: pale sand, the small things lying on it, and a kit for closed little models in metres.
// Beach sand is ivory and nearly smooth, with soft dents and the curved lines the last waves left. It has no wind ripples and is lighter
// than the sides under it: that keeps it apart from the desert (agreed between the two, 2026-12-25).
import * as THREE from 'three';
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { terrainMaterial } from '../terrainMaterial.js';

export const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export const glsl3 = (hex) => `vec3(${lin(hex).map((v) => v.toFixed(4)).join()})`;
export const wrapped = (S, H, x, y, r, draw) => { for (const ox of [-S, 0, S]) for (const oy of [-H, 0, H]) if (x + ox > -r && x + ox < S + r && y + oy > -r && y + oy < H + r) draw(x + ox, y + oy); };
// A picture worked out point by point, u and v from 0 to 1: at(u, v) -> [r, g, b] in 0..255. It must repeat at its borders.
export function picture(w, h, at) { return canvas(w, h, (g) => { const im = g.createImageData(w, h), d = im.data; for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) { const p = at((x + 0.5) / w, (y + 0.5) / h); d[k] = p[0]; d[k + 1] = p[1]; d[k + 2] = p[2]; d[k + 3] = 255; } g.putImageData(im, 0, 0); }); }

// ---- the sand ----
// Trodden and dried again: soft shallow dents, each a warm hollow with a lit rim beside it, and scattered grains of shell
export function sandTile({ base, light, dark, dent = '176,132,72', seed = 4 }) {
  return canvas(512, 512, (g, S) => {
    g.fillStyle = base; g.fillRect(0, 0, S, S); softField(g, S, seed, 44, 60, 130, [light, dark], '26');
    const R = rng(seed + 9);
    for (let i = 0; i < 64; i++) { const x = R() * S, y = R() * S, r = 18 + R() * 26, a = R() * 3.14, k = 0.6 + R() * 0.35, d = r * 0.36;
      wrapped(S, S, x, y, 60, (X, Y) => { g.fillStyle = `rgba(${dent},0.075)`; g.beginPath(); g.ellipse(X, Y, r, r * k, a, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,253,240,0.17)'; g.beginPath(); g.ellipse(X + d, Y + d, r * 0.86, r * k * 0.8, a, 0, TAU); g.fill(); }); }
    soften(g, S, S, 7);
    for (let i = 0; i < 420; i++) { const x = R() * S, y = R() * S, r = 0.7 + R() * 0.9; g.fillStyle = R() < 0.5 ? `rgba(${dent},0.22)` : 'rgba(255,255,250,0.55)'; wrapped(S, S, x, y, 3, (X, Y) => { g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill(); }); }
    soften(g, S, S, 0.6);
  });
}
// Where the last waves stopped: long curved lines that come and go, crisp on the landward side, damp and fading on the other. Worked out from
// noise in the world, so they never repeat and run on from block to block. Only on ground that faces up.
const swash = (key, damp, line, k) => ({ key: 'swash' + key, glsl: /* glsl */`
float tbSw(vec2 q){ q += 0.42 * vec2(sin(q.y * 2.3 + 1.0), sin(q.x * 1.9 + 4.0)); return tbN(vec3(q.x, 5.5, q.y)); }
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float up = smoothstep(0.75, 0.95, n.y); if (up <= 0.0) return c;
  vec2 q = vTbW.xz * 0.135; float f = tbSw(q), here = smoothstep(0.32, 0.62, tbN(vTbW * 0.19 + 19.0)) * up;
  vec2 d = vec2(tbSw(q + vec2(0.02, 0.0)) - f, tbSw(q + vec2(0.0, 0.02)) - f) / 0.02 * 0.135; float m = (f - 0.5) / max(length(d), 0.035), w = fwidth(vTbW.x) + fwidth(vTbW.z); // m: metres from the line
  float wet = smoothstep(-0.02 - w, 0.02 + w, m) * (1.0 - smoothstep(0.0, 1.5, m)), edge = smoothstep(-0.05 - w, 0.0, m) * (1.0 - smoothstep(0.02, 0.1 + w, m)) * 0.09 / (0.09 + w);
  c = mix(c, c * ${damp}, wet * here * ${k.toFixed(2)}); return mix(c, ${line}, edge * here * 0.55 * ${k.toFixed(2)}); }` });
// Shaded sand keeps its warmth: the sky's blue would turn it grey, and grey-white is snow
const warmShade = (key, tint) => ({ key: 'beach' + key, glsl: /* glsl */`
vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ float k = dot(lit, vec3(0.3, 0.59, 0.11)) / max(0.05, dot(c, vec3(0.3, 0.59, 0.11))); return lit * mix(${tint}, vec3(1.0), smoothstep(0.45, 1.0, k)); }` });
export const cover = ({ id, glow = '#33291a', base, light, dark, dent, damp = 'vec3(0.80, 0.70, 0.58)', line = 'vec3(1.0, 0.98, 0.92)', wash = 1, shade = 'vec3(1.12, 0.98, 0.84)', warm = [1.03, 1.0, 0.95], cool = [0.955, 0.95, 0.95] }) => ({
  paint: () => sandTile({ base, light, dark, dent }), patch: 6, glow, tint: { warm, cool, soft: [0.2, 0.8] }, material: { paint: swash(id, damp, line, wash), finish: warmShade(id, shade) } });

// ---- closed little models ----
// One mesh of many lofts. A loft is a stack of rings (each a closed loop of the same number of points) with a point or a flat lid at both ends.
export class Kit {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; }
  // rings: [[x, y, z], ...][]; ends: two points. colour(ring, point) -> linear [r, g, b]; the ends are ring -1 and rings.length
  loft(rings, ends, colour) {
    const n = rings[0].length, first = this.pos.length / 3, P = [ends[0], ...rings.flat(), ends[1]], T = [], at = (r, i) => 1 + r * n + (i % n), last = P.length - 1;
    for (let i = 0; i < n; i++) { T.push([0, at(0, i + 1), at(0, i)], [last, at(rings.length - 1, i), at(rings.length - 1, i + 1)]); for (let r = 0; r + 1 < rings.length; r++) T.push([at(r, i), at(r, i + 1), at(r + 1, i)], [at(r, i + 1), at(r + 1, i + 1), at(r + 1, i)]); }
    const N = P.map(() => [0, 0, 0]); let vol = 0;
    for (const [a, b, c] of T) { const A = P[a], u = P[b].map((v, k) => v - A[k]), w = P[c].map((v, k) => v - A[k]), x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const o = ends[0]; vol += (A[0] - o[0]) * x[0] + (A[1] - o[1]) * x[1] + (A[2] - o[2]) * x[2]; for (const k of [a, b, c]) for (let j = 0; j < 3; j++) N[k][j] += x[j]; }
    const s = vol < 0 ? -1 : 1; P.forEach((p, k) => { const l = Math.hypot(...N[k]) || 1; this.pos.push(...p); this.nor.push(...N[k].map((v) => v / l * s)); this.col.push(...(k === 0 ? colour(-1, 0) : k === last ? colour(rings.length, 0) : colour(Math.floor((k - 1) / n), (k - 1) % n))); });
    for (const [a, b, c] of T) this.idx.push(first + a, first + (s > 0 ? b : c), first + (s > 0 ? c : b));
  }
  // a round rod along a line of points with a radius at each; colour(t) along it, t 0..1. flat: how thick it is across the direction `side`
  rod(line, radii, colour, { seg = 6, flat = 1, side = [0, 1, 0], ends = 0.45, turn = 0 } = {}) {
    const n = line.length, dir = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], d = b.map((v, k) => v - a[k]), l = Math.hypot(...d) || 1; return d.map((v) => v / l); });
    let s = cross(dir[0], Math.abs(dot(dir[0], side)) > 0.95 ? [1, 0, 0.01] : side);
    const rings = line.map((p, i) => { const t = dir[i], k = dot(s, t); s = unit(s.map((v, j) => v - t[j] * k)); const u = cross(t, s); return Array.from({ length: seg }, (_, q) => { const a = turn + q / seg * TAU, c = Math.cos(a) * radii[i], d = Math.sin(a) * radii[i] * flat; return p.map((v, j) => v + s[j] * c + u[j] * d); }); });
    const tip = (i, sg) => line[i].map((v, j) => v + dir[i][j] * sg * radii[i] * ends); this.loft(rings, [tip(0, -1), tip(n - 1, 1)], (r, q) => colour(Math.min(1, Math.max(0, r / (n - 1))), q));
  }
  // a rounded box, centre c, half sizes h, seen from outside: pw = how square its outline is (2 = round), rows = how high its rings lie (-1..1)
  stone(c, h, colour, { seg = 10, pw = 3.4, rows = [-0.9, -0.45, 0.45, 0.9], lean = 0, turn = 0, wob = null } = {}) {
    const se = (v, p) => Math.sign(v) * Math.abs(v) ** (2 / p), ring = (v) => { const f = (1 - Math.abs(v) ** pw) ** (1 / pw); return Array.from({ length: seg }, (_, i) => { const a = turn + (i + 0.5) / seg * TAU, k = f * (wob ? wob(i) : 1) * (1 - lean * v); return [c[0] + se(Math.cos(a), pw) * h[0] * k, c[1] + v * h[1], c[2] + se(Math.sin(a), pw) * h[2] * k]; }); };
    this.loft(rows.map(ring), [[c[0], c[1] - h[1], c[2]], [c[0], c[1] + h[1], c[2]]], colour); }
  // a low lump lying on a surface: put(x, up, z) places it; r(angle) its outline; rows [[share of the outline, height], ...] from the foot up
  lump(put, r, rows, top, colour, seg = 10) { this.loft(rows.map(([f, y, dx = 0]) => Array.from({ length: seg }, (_, i) => { const a = i / seg * TAU, q = r(a) * f; return put(Math.cos(a) * q + dx, y, Math.sin(a) * q); })), [put(rows[0][2] || 0, rows[0][1] - 0.02, 0), put(rows[rows.length - 1][2] || 0, top, 0)], colour); }
  // the same as part of the wall: it wears the wall's own painting. band: metres one painting covers from bottom to top. level: the painting's
  // level lines run up it instead. Its u is moved by 64 whole tiles, which is how the painting can tell it from the plain earth behind (BEHIND).
  wall(material, name, base, band, level = false) { const m = this.mesh(material, name); if (!m) return null; const p = m.geometry.attributes.position, uv = m.geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 64 + (level ? p.getY(i) : p.getX(i) + p.getZ(i)) / 4, (level ? p.getX(i) + p.getZ(i) : p.getY(i) - base) / band); return m; }
  mesh(material, name) {
    if (!this.idx.length) return null; const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('uv', f(new Array(this.pos.length / 3 * 2).fill(0), 2)); g.setIndex(this.idx);
    const m = new THREE.Mesh(g, material); m.name = name; m.castShadow = m.receiveShadow = true; return m;
  }
}
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
// put(x, up, z): a small thing's own axes, standing at p on a surface with normal n, turned by `turn`
export function stand(p, n, turn = 0) { const s = unit(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n)), t = cross(n, s), c = Math.cos(turn), d = Math.sin(turn); return (x, y, z) => { const a = x * c - z * d, b = x * d + z * c; return p.map((v, k) => v + s[k] * a + t[k] * b + n[k] * y); }; }
let small = null; // everything that is not made of sand or of the wall: its colours are its own, whatever colour the maker gives the land
export function smallMaterial() { if (!small) { small = terrainMaterial({ color: '#ffffff', warm: [1.02, 1, 0.98], cool: [0.98, 0.99, 1], shade: [1, 1, 1] }); small.emissive.set('#0d0a08'); } return small; }

// ---- lying on the sand ----
const scale3 = (c, k) => c.map((v) => v * k);
const SHELLS = [['#fff3e2', '#f3a58c'], ['#fdeef0', '#e98fa6'], ['#fff6e0', '#e9b46a'], ['#f6eefb', '#b59ad6']].map((q) => q.map(lin));
export function shell(K, put, R, size = 1) { // a scallop: a ribbed fan, banded in two colours
  const [a, b] = SHELLS[R() * SHELLS.length | 0], r = (0.105 + 0.05 * R()) * size, N = 22, rib = (i) => (i & 1 ? 1 : 0), fan = (i) => { const q = i / N * TAU, back = Math.cos(q); return r * (back < -0.55 ? 0.62 - 0.12 * (back + 0.55) : 1) * (1 + 0.05 * rib(i)); };
  const ring = (f, y, dx) => Array.from({ length: N }, (_, i) => { const q = i / N * TAU; return put(Math.cos(q) * fan(i) * f + dx * r, y * r * (1 + 0.12 * rib(i)), Math.sin(q) * fan(i) * f); });
  K.loft([ring(0.96, -0.1, 0), ring(1, 0.08, 0), ring(0.78, 0.3, -0.12), ring(0.5, 0.46, -0.28), ring(0.2, 0.44, -0.52)], [put(0, -0.1 * r, 0), put(-0.62 * r, 0.36 * r, 0)], (k, i) => { const band = [0, 0.75, 0.15, 0.9, 0.4, 1][k + 1] ?? 1, c = a.map((v, j) => mix(v, b[j], band)); return scale3(c, rib(i) ? 1.05 : 0.8); });
}
const STARS = ['#ff7a45', '#f2545f', '#ffb13d'].map(lin);
export function starfish(K, put, R, size = 1) {
  const c = STARS[R() * STARS.length | 0], r = (0.17 + 0.07 * R()) * size, N = 30, arm = (a) => { const k = Math.abs(((a / TAU * 5) % 1) - 0.5) * 2; return r * mix(0.36, 1, Math.pow(k, 1.5)); }; // k: 1 along an arm, 0 between two
  K.lump(put, arm, [[0.9, -0.03], [1, 0.012], [0.86, 0.034], [0.52, 0.062], [0.2, 0.078]], 0.084 * size, (k, i) => scale3(c, k < 1 ? 0.75 : k > 3 ? 1.3 : i % 3 === 0 ? 1.28 : 0.95), N);
}
export function pebbles(K, put, R, tones, size = 1) {
  const many = 1 + (R() * 3 | 0), g = R() * TAU; for (let i = 0; i < many; i++) { const a = g + i * 2.3, off = i ? 0.2 * size : 0, r = (i ? 0.06 : 0.1) * (0.8 + 0.5 * R()) * size, c = tones[R() * tones.length | 0], k = 0.68 + 0.25 * R(), w = R() * TAU, x = Math.cos(a) * off, z = Math.sin(a) * off;
    K.lump((u, y, v) => put(x + u, y, z + v), (q) => r / Math.hypot(Math.cos(q - w), Math.sin(q - w) / k), [[0.85, -0.03], [1, r * 0.1], [0.86, r * 0.42], [0.48, r * 0.62]], r * 0.68, (n) => scale3(c, n < 1 ? 0.8 : 1), 9); }
}
const REED = [lin('#8f9a4e'), lin('#c3c56e'), lin('#ece0a0')];
export function marram(K, put, R, size = 1, out = null) { // beach grass: long thin blades that arch over
  const many = 7 + (R() * 5 | 0), g = R() * TAU; for (let i = 0; i < many; i++) { const a = out === null ? g + i / many * TAU + R() * 0.5 : out + (R() - 0.5) * 2.2, tall = (0.34 + 0.3 * R()) * size, lean = (0.18 + 0.42 * R()) * size, w = 0.017 + 0.007 * R(), foot = 0.05 * R(), sun = R() * 0.45, c = Math.cos(a), d = Math.sin(a);
    const line = [-0.12, 0.3, 0.62, 0.86, 1].map((t) => { const h = Math.max(0, t), o = foot + lean * h ** 1.8; return put(c * o, tall * (t - 0.28 * h ** 3), d * o); });
    K.rod(line, [w, w * 1.05, w * 0.85, w * 0.5, w * 0.12], (t) => { const q = Math.min(1, t * 0.8 + sun); return q < 0.5 ? REED[0].map((v, k) => mix(v, REED[1][k], q * 2)) : REED[1].map((v, k) => mix(v, REED[2][k], q * 2 - 1)); }, { seg: 3 }); }
}
// blades for a style: what lies on the ground, as [[share, (K, put, R) => ...], ...]
export function litter(list, more = {}) {
  const all = list.reduce((s, [k]) => s + k, 0);
  return { density: 0.1, max: 200, margin: 0.4, ...more, material: () => smallMaterial(), draw(B, { p, n, R }) { const K = Object.assign(new Kit(), { pos: B.pos, nor: B.nor, col: B.col, idx: B.idx }), put = stand(p, n, R() * TAU); let k = R() * all; for (const [share, make] of list) { if ((k -= share) < 0) { make(K, put, R); return; } } } };
}

// ---- the sides ----
// Upright shapes along a wall, for land that is painted only (round land and planets), N to a tile of 4 m and not evenly wide.
// The painting needs the texture coordinates (metres / 4 along, / 4 or / 16 up): asking for an ink that draws nothing hands them over as vTbI.
export const UV = { key: 'uv', glsl: 'vec3 tbInk(vec2 p, vec3 c){ return c; }\n' };
export const BEHIND = '(1.0 - step(40.0, vTbI.x))'; // 1 on the earth itself, 0 on the stones and posts in front of it
export const UP = (N) => /* glsl */`float tbUp(){ float f = fract(vTbI.x); return ${N.toFixed(1)} * f + 0.3 * sin(12.56637 * f + 1.0) - ${(0.3 * Math.sin(1)).toFixed(5)} + 0.11 * sin(31.41593 * f); }\n`;

// Cells that fit together like stones (for round land, and for tops): .x = distance to the nearest middle, .y = how far from the border with the next
// cell, .zw = which cell. They repeat after `per` cells, so a painting that runs round something closes without a cut.
export const CELLS = /* glsl */`vec4 tbCells(vec2 g, vec2 per, float loose){ vec2 b = floor(g), who = b; float d1 = 9.0, d2 = 9.0; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 o = b + vec2(i, j), h = mod(o, per), e = o + 0.5 + loose * (vec2(tbH(vec3(h, 1.0)), tbH(vec3(h, 2.0))) - 0.5) + vec2(mod(h.y, 2.0) * 0.5 - 0.25, 0.0); float d = distance(g, e); if (d < d1) { d2 = d1; d1 = d; who = h; } else if (d < d2) d2 = d; } return vec4(d1, d2 - d1, who); }\n`;

const pt2 = (w, s, d) => (w.k ? [d, s] : [s, d]); // [x, z]
// How big stones and posts are on this land: smaller on a block of a metre or two, so that it stays a block
export const fit = ({ body }) => { const n = (a) => Math.max(...body.map((b) => b.hi[a])) - Math.min(...body.map((b) => b.lo[a])); return body.length ? Math.min(1, Math.max(0.42, Math.min(n(0), n(2)) / 2.4)) : 1; };
// One of several blocks in a row (sections): they do not know of each other, so nothing may lie across their edges
export const inRow = (q) => q.max < 700;
// Tones are steps from the style's own colour. On a colour the maker picked they become lighter and darker shades of it.
export const tonesFor = (q, tones) => (q.shift.earth ? tones.map((t) => { const y = t[0] * 0.3 + t[1] * 0.59 + t[2] * 0.11; return t.map((v) => mix(y, v, 0.25) * 0.5 + 0.5); }) : tones);

// The open upright walls of the earth, as rectangles: { k (axis along it: 0 or 2), o (axis out of it), sg, plane, a, b, y0, y1, ca, cb (true
// where that end is an outer corner) }. One stretch of wall is one rectangle, however the blocks behind it are cut. Walls under the cover are left out.
// w.y1 stops at `into` metres above the underside of the cover, where there is one: anything that sticks out would show through its round edge.
export function walls({ body, stretches }, into = 0.05) {
  const E = 0.004, near = (p, q) => Math.abs(p - q) < E, uniq = (v) => v.sort((p, q) => p - q).filter((x, i, all) => !i || x - all[i - 1] > E), solid = (x, y, z) => body.some((b) => x > b.lo[0] && x < b.hi[0] && y > b.lo[1] && y < b.hi[1] && z > b.lo[2] && z < b.hi[2]);
  const Y = uniq(body.flatMap((b) => [b.lo[1], b.hi[1]])), out = [];
  for (const o of [0, 2]) for (const sg of [-1, 1]) { const k = 2 - o, planes = uniq(body.map((b) => (sg > 0 ? b.hi[o] : b.lo[o]))), side = o ? (sg > 0 ? 'front' : 'back') : sg > 0 ? 'right' : 'left';
    const S = uniq(body.flatMap((b) => [b.lo[k], b.hi[k]])), pt = (s, y, d) => { const p = [0, y, 0]; p[k] = s; p[o] = d; return p; };
    for (const plane of planes) { const cover = stretches.filter((q) => q.f === side && Math.abs(q.c - plane) < 0.45); let open = [];
      const under = (s, y) => cover.some((q) => q.cells.some((c) => { const [y0, y1, s0, s1] = o ? [c.q0, c.q1, c.p0, c.p1] : [c.p0, c.p1, c.q0, c.q1]; return s > s0 && s < s1 && y > y0 && y < y1; }));
      for (let i = 0; i + 1 < S.length; i++) { const s = (S[i] + S[i + 1]) / 2; let from = null; for (let j = 0; j < Y.length; j++) { const y = j + 1 < Y.length ? (Y[j] + Y[j + 1]) / 2 : null, on = y !== null && solid(...pt(s, y, plane - sg * 0.02)) && !solid(...pt(s, y, plane + sg * 0.02)) && !under(s, y);
          if (on && from === null) from = Y[j]; else if (!on && from !== null) { const last = open.find((w) => near(w.b, S[i]) && near(w.y0, from) && near(w.y1, Y[j])); if (last) last.b = S[i + 1]; else open.push({ k, o, sg, plane, a: S[i], b: S[i + 1], y0: from, y1: Y[j] }); from = null; } } }
      for (const w of open) { const y = (w.y0 + w.y1) / 2, end = (s) => !solid(...pt(s, y, plane - sg * 0.02)) && !solid(...pt(s, y, plane + sg * 0.02)); w.ca = end(w.a - 0.02); w.cb = end(w.b + 0.02);
        const m = pt((w.a + w.b) / 2, 0, plane - sg * 0.02), lid = stretches.find((q) => q.f === 'top' && q.c > w.y1 - 0.01 && q.c - w.y1 < 0.2 && q.cells.some((c) => m[2] > c.p0 && m[2] < c.p1 && m[0] > c.q0 && m[0] < c.q1)); w.top = !lid; if (lid) w.y1 = lid.c - lid.t + into; if (w.y1 - w.y0 > 0.08) out.push(w); } } }
  // sand on the next side covers this corner: stay behind it. Sand underneath: stop above its lip.
  for (const w of out) { const names = w.k ? ['back', 'front'] : ['left', 'right'], hid = (n, s) => stretches.some((q) => q.f === n && Math.abs(q.c - s) < 0.45); if (w.ca && hid(names[0], w.a)) { w.ca = false; w.ha = true; w.a += 0.14; } if (w.cb && hid(names[1], w.b)) { w.cb = false; w.hb = true; w.b -= 0.14; }
    const m = pt2(w, (w.a + w.b) / 2, w.plane - w.sg * 0.02), under = stretches.find((q) => q.f === 'bottom' && Math.abs(q.c - w.y0) < 0.2 && q.cells.some((c) => m[1] > c.p0 && m[1] < c.p1 && m[0] > c.q0 && m[0] < c.q1)); if (under) w.y0 = under.c + under.t - into; }
  return out;
}
// Cut a stretch of wall into pieces about `size` long, uneven, on a lattice fixed to the ground so that a longer block keeps the ones it had
export function pieces(a, b, size, seed) {
  const cut = (i) => (i + 0.5 * rng(Math.imul(i + 5000, 7919) ^ Math.imul(seed, 104729))()) * size, at = [a]; for (let i = Math.floor(a / size) - 1; i * size < b; i++) { const c = cut(i); if (c > a + size * 0.55 && c < b - size * 0.55) at.push(c); } at.push(b);
  return at.slice(1).map((e, i) => [at[i], e]);
}
export const chance = (...n) => rng(n.reduce((h, v) => Math.imul(h ^ Math.round(v * 16), 16777619) ^ (h >>> 13), 2166136261) >>> 0);
// Boulders: rows of sea-worn stones, each a little different, that share the wall's height out between them
const ROWS = [1.05, 1.35, 0.95, 1.2, 1.4, 1.0, 1.25];
function rowsOf(y0, y1, peak, z = 1) { const out = []; let y = peak, i = 0; while (y > y0 + 0.01 && i < 200) { let to = y - ROWS[i % ROWS.length] * z; if (to < y0 + 0.5 * z) to = y0; const a = Math.max(to, y0), b = Math.min(y, y1); if (b - a > 0.01) out.push([a, b, i]); y = to; i++; }
  for (let k = 0; k < out.length; k++) if (out[k][1] - out[k][0] < 0.45 * z && out.length > 1) { const n = k ? k - 1 : 1; out[n][0] = Math.min(out[n][0], out[k][0]); out[n][1] = Math.max(out[n][1], out[k][1]); out.splice(k, 1); k--; } return out; }
export function boulders(q, { colour, tones, wide = 1.55, OUT = 0.13, D = 0.27, C = 0.42, pw = 2.75, name = 'boulders' }) {
  const z = fit(q); OUT *= z ** 0.5; D *= z; C *= z; wide *= z; tones = tonesFor(q, tones);
  const K = new Kit(), peak = Math.max(...q.body.map((b) => b.hi[1])), done = new Set();
  const put = (c, h, R) => { const t = tones[R() * tones.length | 0].map((v, k) => v * (0.94 + 0.12 * R())), w = Array.from({ length: 10 }, () => 0.94 + 0.08 * R()); K.stone(c, h, (r) => t.map((v) => v * [0.6, 0.78, 0.95, 1.06, 1.14, 1.14][r + 1]), { seg: 10, pw, turn: 0.1 * R(), wob: (i) => w[i] }); };
  for (const w of walls(q, 0.12)) for (const [y0, y1, row] of rowsOf(w.y0, w.y1, peak, z)) { const ends = [w.ca ? w.a + C * 1.5 - OUT : w.a, w.cb ? w.b - C * 1.5 + OUT : w.b], mid = (y0 + y1) / 2, high = (y1 - y0) / 2 + 0.05, top = w.top && w.y1 - y1 < 0.01 ? 0.03 : 0;
    for (const [on, s, sg] of [[w.ca, w.a, 1], [w.cb, w.b, -1]]) if (on) { const x = []; x[w.k] = s + sg * (C * 0.8 - OUT); x[w.o] = w.plane - w.sg * (C * 0.8 - OUT); const id = [x[0].toFixed(2), x[2].toFixed(2), row, y0.toFixed(2)].join(); if (!done.has(id)) { done.add(id); const R = chance(x[0], x[2], row, 3); put([x[0], mid - top / 2, x[2]], [C * 0.84, high - top / 2, C * 0.84], R); } }
    if (ends[1] - ends[0] < 0.12) continue;
    for (const [a, b] of pieces(ends[0], ends[1], wide, row * 31 + w.k * 7 + (w.sg > 0 ? 3 : 0))) { const R = chance(a, w.plane, row, w.k), c = [0, mid - top / 2, 0], h = [0, high - top / 2, 0], out = OUT - 0.07 * R(); c[w.k] = (a + b) / 2; h[w.k] = (b - a) / 2 + 0.06; c[w.o] = w.plane + w.sg * (out - D); h[w.o] = D; put(c, h, R); } }
  return K.wall(q.materials.side(colour), name, q.base, 4);
}
// Spots along the open walls under the cover, evenly but not regularly spread: fn({ at(s, y, out) -> point, s, y range, R, r (the run) })
export function alongWalls({ runs, K, seed = 0 }, { every, least = 0.8, end = 0.5, chance = 1, salt = 0 }, fn) {
  runs.forEach((r) => { if (r.face !== 'top' || r.kind !== 'free' || r.drop < least) return; const k = r.out[0] ? 2 : 0, o = 2 - k, a = r.from[k] + end, b = r.to[k] - end, sg = r.out[o], wall = r.from[o] - K.overhang * sg; if (b - a < 0.05) return;
    const at = (s, y, out) => { const p = [0, y, 0]; p[k] = s; p[o] = wall + sg * out; return p; };
    for (let i = Math.floor(a / every); i * every < b; i++) { const R = rng((Math.imul(i + 9e3, 7919) ^ Math.imul(Math.round(wall * 8) + 4e3, 104729) ^ Math.imul(k * 2 + (sg > 0 ? 1 : 0) + 1, 15485863) ^ (salt * 6151 + Math.round(r.top * 4) * 389)) >>> 0), s = (i + 0.15 + 0.7 * R()) * every; if (s < a || s > b || R() > chance) continue; fn({ at, s, R, r, out: r.out, side: k, foot: r.lip - r.drop, lip: r.lip, room: Math.min(s - a, b - s) + end }); } });
}
