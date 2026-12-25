// The desert style of terrain: soft golden sand over pale sandstone.
//   Top: wind ripples that bend, fork and fade, painted as light and shade. The sand slumps over the edge in rounded tongues.
//   Stepped: low, wind-rounded cushions of sandstone. Strata: old dunes turned to stone, each bed sweeping its own way.
//   Extras: a few half-buried pebbles and tufts of dry grass.
// Canyon is the red, hard, cracked one: nothing here is red, sharp or cracked (agreed between the two, 2026-12-25).
import * as THREE from 'three';
import { rng } from '../terrainPaint.js';

const TAU = Math.PI * 2;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a + (b - a) * t;
// a picture worked out point by point: at(u, v) -> [r, g, b], u and v from 0 to 1, v downwards. It must repeat at the borders.
function picture(w, h, at) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) { const p = at((x + 0.5) / w, (y + 0.5) / h); d[k] = p[0]; d[k + 1] = p[1]; d[k + 2] = p[2]; d[k + 3] = 255; }
  g.putImageData(im, 0, 0); return c;
}
// smooth noise that repeats after nx by ny cells, 0..1
function soft(nx, ny, seed) {
  const R = rng(seed), t = Float32Array.from({ length: nx * ny }, R), s = (x) => x * x * (3 - 2 * x);
  return (u, v) => { const x = (((u % 1) + 1) % 1) * nx, y = (((v % 1) + 1) % 1) * ny, i = Math.floor(x) % nx, j = Math.floor(y) % ny, a = s(x - Math.floor(x)), b = s(y - Math.floor(y)), I = (i + 1) % nx, J = (j + 1) % ny;
    return mix(mix(t[i + nx * j], t[I + nx * j], a), mix(t[i + nx * J], t[I + nx * J], a), b); };
}

const SHAPE = { overhang: 0.17, capT: 0.44, capR: 0.5, capBevel: 0.205, bodyR: 0.4, bodyBevel: 0.26 };

// ---- colours ----
export const SAND = '#ffcb55', STONE = { v1: '#fdd498', v2: '#fcce90' };

// ---- the sand ----
// Ripples as wind makes them: a handful of waves of nearly one length and nearly one direction, added up. Where they fall out of step
// the ripples fork and fade, and between them the sand lies smooth. The two copies the shared material mixes are turned 37 degrees
// apart, so the direction is picked to run evenly between the tile's own two axes on both: the ground never reads as planks.
function sand() {
  const S = 512, R = rng(5), waves = [];
  const n = 10, dir = 63 * Math.PI / 180; // ripples to a tile of 4 m: about 40 cm apart
  for (let i = 0; i < 16; i++) { const a = dir + (R() + R() - 1) * 0.6, l = n * (0.88 + 0.24 * R()); waves.push([Math.round(Math.cos(a) * l), Math.round(Math.sin(a) * l), R() * TAU, 0.6 + 0.4 * R()]); }
  const F = new Float32Array(S * S), all = Math.sqrt(waves.reduce((s, w) => s + w[3] * w[3], 0) / 2);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let f = 0; for (const [p, q, o, a] of waves) f += a * Math.cos((p * x + q * y) / S * TAU + o); F[x + S * y] = f / all; }
  const calm = soft(4, 4, 8), grain = soft(150, 150, 9), drift = soft(12, 12, 10), base = rgb(SAND), light = rgb('#ffe48e'), dark = rgb('#e8a436');
  const at = (x, y) => { const f = F[((x + S) % S) + S * ((y + S) % S)]; return f / Math.sqrt(0.8 + f * f); }; // even height, rounded crests
  const lx = Math.cos(dir), ly = Math.sin(dir);
  return picture(S, S, (u, v) => { const x = Math.floor(u * S), y = Math.floor(v * S), h = at(x, y), d = 5, slope = (at(x + d, y) - at(x - d, y)) * lx + (at(x, y + d) - at(x, y - d)) * ly;
    const k = (0.1 + 0.9 * smooth(0.3, 0.75, calm(u, v))) * (slope * 0.18 + h * 0.07) + (grain(u, v) - 0.5) * 0.15 + (drift(u, v) - 0.5) * 0.12, c = k > 0 ? light : dark, t = Math.min(1, Math.abs(k) * 1.5);
    return base.map((b, i) => mix(b, c[i], t)); });
}

// ---- the stone ----
// Stepped: smooth and quiet, with broad soft weathering and a few faint level lines. White = the layer's own colour.
function cushion() {
  const line = soft(3, 26, 31), broad = soft(4, 7, 33), blot = soft(11, 15, 35), grain = soft(120, 150, 36);
  return picture(512, 512, (u, v) => { const k = Math.min(1, 0.965 + (line(u, v) - 0.5) * 0.05 + (broad(u, v) - 0.5) * 0.07 + (blot(u, v) - 0.5) * 0.05 + (grain(u, v) - 0.5) * 0.045); return [255 * k, 255 * Math.pow(k, 1.12), 255 * Math.pow(k, 1.35)]; });
}
const LAYERS = [[1.6, 0.0, '#fcce90'], [1.15, 0.12, '#ffdfac'], [1.95, 0.03, '#f8c685'], [1.3, 0.14, '#fdd79c'], [1.75, 0.06, '#f6c17e']];

// Strata: beds of old dunes. In every bed the layers sweep up from its floor, flat at the foot and steep at the top, and the next
// bed cuts them off and leans its own way. One painting is 4 m wide and 16 m high.
const BEDS = (() => { const R = rng(61), out = []; let y = 0; while (y < 0.97) { const h = (0.95 + 1.15 * R()) / 16; out.push({ y, h, way: 0, k: R() }); y += h; } out.forEach((b, i) => { b.y /= y; b.h /= y; b.way = i % 3 === 2 ? -1 : i % 2 ? -1 : 1; }); return out; })();
const TONES = ['#ffe1ae', '#f9ca8c', '#fdd498', '#f7c381'].map(rgb), LINE = rgb('#dd9750');
const bedAt = (v) => BEDS.find((b) => v < b.y + b.h) || BEDS[BEDS.length - 1];
function dunes(plain = false) {
  const bend = soft(4, 28, 62), grain = soft(150, 600, 63), seam = soft(3, 1, 64), blot = soft(9, 40, 65);
  const sets = BEDS.map((b, i) => { const R = rng(70 + i), n = 13 + Math.floor(R() * 5), at = []; let x = 0; for (let k = 0; k < n; k++) { at.push([x, 0.25 + 0.75 * R()]); x += 0.5 + R(); } return at.map(([p, k]) => ({ p: p / x, k })); }); // where the lines of a bed lie, and how strong each is
  return picture(plain ? 8 : 512, 2048, (u, v0) => {
    const v = plain ? v0 : (v0 + (seam(u, 0) - 0.5) * 0.018 + 1) % 1, b = bedAt(v), i = BEDS.indexOf(b), t = 1 - (v - b.y) / b.h, tone = TONES[i % TONES.length]; // t: 0 at the bed's floor, 1 at its top
    if (plain) return tone;
    const set = sets[i], x = (((u - b.way * (Math.sqrt(t + 0.003) * b.h * 16 * 2.9 / 4) + b.k + (bend(u, v) - 0.5) * 0.03) % 1) + 1) % 1; let k = set.length - 1; while (set[k].p > x) k--;
    const a = set[k], end = k + 1 < set.length ? set[k + 1].p : 1, w = (x - a.p) / (end - a.p), fade = smooth(0.02, 0.24, t); // each layer is darkest at its lower edge and lightens across
    const line = fade * a.k * (0.42 * (1 - smooth(0, 0.5, w)) * smooth(0, 0.05, w)) + 0.3 * (1 - smooth(0, 0.11, t)) + (blot(u, v) - 0.5) * 0.12, s = 1 + (grain(u, v) - 0.5) * 0.04 + 0.03 * smooth(0.9, 1, t);
    return tone.map((m, q) => Math.min(255, mix(m, LINE[q], Math.max(0, line)) * s)); });
}

// ---- what lies against it and stands on it ----
const hash = (...a) => { let h = 2166136261; for (const x of a) { h ^= Math.round(x * 64) | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; } return Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; };
// A strip of sand along an edge, as one soft surface: at(s) -> a row of points [out, y, u offset] for the place s along it, or null where there is none.
class Strips {
  constructor() { this.P = []; this.U = []; this.C = []; this.N = []; this.idx = []; }
  add(run, from, to, step, row, shade) {
    const along = run.out[0] ? 2 : 0, sg = run.out[0] || run.out[2], edge = run.from[along ? 0 : 2], n = Math.max(4, Math.ceil((to - from) / step)), { P, U, C, N, idx } = this, first = idx.length; let last = null;
    for (let c = 0; c <= n; c++) { const s = mix(from, to, c / n), pts = row(s); if (!pts) { last = null; continue; }
      const start = P.length / 3; for (const [o, y, e] of pts) { const x = edge + sg * o, t = edge + sg * e; P.push(...(along ? [x, y, s] : [s, y, x])); U.push(...(along ? [t / 4, s / 4] : [s / 4, t / 4])); N.push(0, 0, 0); C.push(1, 1, 1); }
      if (last !== null) for (let q = 0; q < pts.length - 1; q++) { const m = last + q, w = start + q; idx.push(...((along === 0) === (sg > 0) ? [m, m + 1, w, w, m + 1, w + 1] : [m, w, m + 1, w, w + 1, m + 1])); }
      last = start; }
    const v = (k) => new THREE.Vector3(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]), A = new THREE.Vector3(), B = new THREE.Vector3(), touched = new Set();
    for (let k = first; k < idx.length; k += 3) { const [x, y, z] = [idx[k], idx[k + 1], idx[k + 2]], a = v(x); A.subVectors(v(y), a); B.subVectors(v(z), a); A.cross(B); for (const j of [x, y, z]) { touched.add(j); N[j * 3] += A.x; N[j * 3 + 1] += A.y; N[j * 3 + 2] += A.z; } }
    for (const k of touched) { const l = Math.hypot(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]) || 1; for (let j = 0; j < 3; j++) N[k * 3 + j] /= l; const c = shade(N[k * 3 + 1]); C[k * 3] = C[k * 3 + 1] = C[k * 3 + 2] = c; }
  }
  mesh(material) {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry(), put = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); put('position', this.P, 3); put('normal', this.N, 3); put('uv', this.U, 2); put('color', this.C, 3); put('tbL', this.P, 3); put('tbN', this.N, 3); g.setIndex(this.idx);
    const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; m.userData.skin = true; return m; // skin: open at its rim, which is sunk into the ground: the check looks for its inside instead
  }
}
// Soft uneven waves along an edge, 0..1. They belong to the edge line, not to the block: a block made longer keeps the ones it had.
function waves(key, cell, chance, lo = -Infinity, hi = Infinity) { // lo, hi: a wave that would reach past them stays away
  const at = new Map(), one = (i) => { if (!at.has(i)) { const R = rng(hash(i, ...key)), skip = R() > chance, s = (i + 0.15 + 0.7 * R()) * cell, big = R(), w = { s, half: cell * (0.5 + 0.55 * big), k: 0.22 + 0.7 * big * (0.6 + 0.4 * R()) }; // the longer it is, the wider
      at.set(i, skip || w.s - w.half < lo || w.s + w.half > hi ? null : w); } return at.get(i); };
  return (s) => { const i = Math.floor(s / cell); let d = 0; for (let j = i - 2; j <= i + 2; j++) { const w = one(j); if (!w) continue; const u = Math.abs(s - w.s) / w.half; if (u < 1) d += w.k * Math.pow(0.5 + 0.5 * Math.cos(Math.PI * u), 1.2); } return d < 0.5 ? d : 1 - 0.5 * Math.exp(1 - 2 * d); };
}
// Metres of level sand in front of a wall, where it is narrowest: a drift never reaches over the far edge
function groundBeside(r, stretches) {
  const x = r.out[0] !== 0, sg = r.out[0] || r.out[2], a = r.from[x ? 2 : 0], b = r.to[x ? 2 : 0], at = r.from[x ? 0 : 2] - SHAPE.overhang * sg; let least = Infinity; // cells: p = z, q = x
  for (const s of stretches) if (s.f === 'top' && Math.abs(s.c - r.top) < 0.002) { const cells = s.cells.map((c) => (x ? [c.p0, c.p1, c.q0, c.q1] : [c.q0, c.q1, c.p0, c.p1]));
    for (const first of cells) { if (first[1] < a + 0.01 || first[0] > b - 0.01 || Math.abs((sg > 0 ? first[3] : first[2]) - at) > 0.01) continue; let edge = sg > 0 ? first[2] : first[3];
      for (let go = true; go && Math.abs(edge - at) < 2;) { go = false; for (const c of cells) if (Math.abs((sg > 0 ? c[3] : c[2]) - edge) < 0.002 && c[0] < first[1] - 0.01 && c[1] > first[0] + 0.01) { edge = sg > 0 ? c[2] : c[3]; go = true; break; } }
      least = Math.min(least, Math.abs(edge - at)); } }
  return least;
}
function dress({ runs, K, materials, stretches }) {
  const strips = new Strips(), flat = stretches.every((s) => s.f === 'top'), length = runs.reduce((s, r) => s + Math.hypot(r.to[0] - r.from[0], r.to[2] - r.from[2]), 0), step = Math.max(0.11, length / 800); // a very long edge gets longer steps, never more points
  for (const r of runs) { if (r.face !== 'top') continue; const along = r.out[0] ? 2 : 0, a = r.from[along], b = r.to[along], line = [along, r.from[along ? 0 : 2], r.out[0] || r.out[2], r.top], t = r.top - r.lip;
    if (r.kind === 'free') { // sand that has slumped over the edge: a second skin that leaves the top a little way in, rolls over the lip with it and thins out down the wall
      const room = Math.min(0.66, r.drop * 0.55), lo = a + r.round[0] - 0.06, hi = b - r.round[1] + 0.06; if (room < 0.08 || t < 0.2 || hi - lo < 2) continue;
      const wave = waves(line, 1.5, 0.8, lo, hi), R0 = Math.min(K.capBevel, t / 2 - 0.004), top = r.top - R0;
      strips.add(r, lo, hi, step, (s) => { const w = wave(s); if (w < 0.004) return null;
        const d = room * w, on = smooth(0, 0.3, w), R = mix(R0, 0.15, on), end = r.lip - d + R , pts = [], put = (x, y) => pts.push([x, y, y > top ? x : R0 * (Math.PI / 2 - 1) + top - y]);
        for (const q of [1.12, 0.98, 0.7, 0.42, 0.18]) { const g = Math.min(1, q) * Math.PI / 2, e = R0 + (q > 0.99 ? -0.012 : 0.014 * on - 0.012); put(q > 1 ? -R0 - 0.14 : -R0 + e * Math.cos(g), top + e * Math.sin(g)); }
        const thin = (y) => 0.002 - 0.014 * on + K.overhang * 0.42 * on * smooth(r.top - t * 0.55, r.top - t - 0.5, y); // how far the skin has drawn back towards the wall
        for (const q of [0, 0.5, 1]) { const y = mix(top, end, q); put(-thin(y) - 0.012 * (1 - on), y); }
        for (const g of [0.38, 0.75, 1.13, 1.57]) { const y = end - R * Math.sin(g), x = thin(end) + 0.012 * (1 - on); put(-x - (K.overhang - x + 0.05) * (1 - Math.cos(g)), y); }
        return pts; }, (ny) => { const q = Math.min(1, Math.max(0, (ny + 1) / 1.6)); return LIP + (1 - LIP) * q * q * (3 - 2 * q); });
    } else if (r.kind === 'wall') { // and sand the wind has piled against higher ground
      const wave = waves([...line, 7], 2.3, 0.85), size = Math.min(1, groundBeside(r, stretches) * 0.75 / 0.82); if (b - a < 1.7 || size < 0.35) continue;
      const lo = a + 0.6, hi = b - 0.6, ease = Math.min(1.1, (hi - lo) / 2); strips.add(r, lo, hi, step * 1.3, (s) => { const k = (0.3 + 0.7 * wave(s)) * smooth(lo, lo + ease, s) * smooth(hi, hi - ease, s) * size * size, h = 0.3 * k, w = 0.82 * Math.sqrt(k); if (s < lo || s > hi) return null;
        return [-0.06, 0.08, 0.25, 0.48, 0.72, 1, 1.2].map((f) => [f > 1 ? 0.05 : -K.overhang - w * (1 - f), r.top + (f > 0 ? h * Math.min(1, f) ** 1.9 : -0.012), f > 1 ? 0.05 : -K.overhang - w * (1 - f)]); }, () => 1);
    } }
  return strips.mesh(flat ? materials.cover : materials.wrapped());
}
// One spot of the scatter: a tuft of dry grass or a few half-buried pebbles. B: { pos, nor, col, idx }; the colours multiply the sand's.
export function drawSpot(B, { p, n, R }) {
  const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], cross = (x, y) => [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; let s = cross(a, n); const l = Math.hypot(...s); s = s.map((x) => x / l); const t = cross(n, s);
  const turn = R() * TAU, put = (x, y, z, m, c) => { for (let k = 0; k < 3; k++) B.pos.push(p[k] + s[k] * x + t[k] * z + n[k] * y); const q = Math.hypot(...m) || 1; for (let k = 0; k < 3; k++) B.nor.push((s[k] * m[0] + t[k] * m[2] + n[k] * m[1]) / q); B.col.push(...c); return B.pos.length / 3 - 1; };
  if (R() < 0.5) { // dry grass: thin blades in a fan, straw at the foot and olive to the tips
    const count = 5 + Math.floor(R() * 4), size = 0.75 + 0.5 * R();
    for (let i = 0; i < count; i++) { const g = turn + i / count * TAU + R() * 0.7, c = Math.cos(g), d = Math.sin(g), tall = (0.17 + 0.26 * R()) * size, lean = (0.15 + 0.75 * R()) * tall, wide = 0.026 + 0.012 * R(), olive = 0.4 + 0.6 * R();
      const rows = [[-0.12, 0.8, 0], [0.45, 1, 0.45], [0.8, 0.65, 0.8]].map(([h, w, k]) => { const out = 0.03 + lean * Math.max(0, h) ** 1.6, col = [mix(0.93, 0.62, k * olive), mix(0.93, 0.8, k * olive), mix(0.9, 0.7, k)]; const m = [c * 0.5, 1, d * 0.5]; return [put(c * out - d * wide * w, tall * h, d * out + c * wide * w, m, col), put(c * out + d * wide * w, tall * h, d * out - c * wide * w, m, col), put(c * (out + wide * w), tall * h, d * (out + wide * w), m, col)]; });
      const tip = put(c * (0.03 + lean), tall, d * (0.03 + lean), [c * 0.5, 1, d * 0.5], [0.7, 0.86, 0.75]);
      for (let r = 0; r < 2; r++) for (let j = 0; j < 3; j++) { const [x, y] = [rows[r][j], rows[r][(j + 1) % 3]], [u, w] = [rows[r + 1][j], rows[r + 1][(j + 1) % 3]]; B.idx.push(x, u, y, y, u, w); }
      for (let j = 0; j < 3; j++) B.idx.push(rows[2][j], tip, rows[2][(j + 1) % 3]); }
    return; }
  const count = 1 + Math.floor(R() * 3); // pebbles: low rounded stones, the first the biggest
  for (let i = 0; i < count; i++) { const g = turn + i * 2.2 + R(), off = i ? 0.17 + 0.1 * R() : 0, cx = Math.cos(g) * off, cz = Math.sin(g) * off, r = (i ? 0.05 : 0.085) + 0.035 * R(), h = r * (0.6 + 0.2 * R()), stretch = 0.72 + 0.25 * R(), tone = 0.98 + 0.24 * R(), col = [tone * 0.95, tone * 0.98, tone * 1.5], SEG = 9, rings = [];
    for (const [f, y] of [[1.02, -0.35], [1, 0.12], [0.8, 0.62], [0.42, 0.93]]) rings.push(Array.from({ length: SEG }, (_, k) => { const q = k / SEG * TAU, wob = 1 + 0.09 * Math.sin(q * 2 + g * 5), x = Math.cos(q) * r * f * wob, z = Math.sin(q) * r * f * wob * stretch, w = Math.cos(turn), v = Math.sin(turn); return put(cx + x * w - z * v, y * h, cz + x * v + z * w, [(x * w - z * v) / r, 0.35 + y * 0.9, (x * v + z * w) / r], col.map((m) => m * (0.8 + 0.2 * smooth(-0.1, 0.6, y)))); }));
    const top = put(cx, h, cz, [0, 1, 0], col);
    for (let q = 0; q < 3; q++) for (let k = 0; k < SEG; k++) { const k2 = (k + 1) % SEG, A = rings[q][k], B2 = rings[q][k2], c = rings[q + 1][k], d = rings[q + 1][k2]; B.idx.push(A, B2, c, B2, d, c); }
    for (let k = 0; k < SEG; k++) B.idx.push(rings[3][k], rings[3][(k + 1) % SEG], top); }
}

// The sky's blue light turns pale yellows grey and olive where the sun does not reach. This warms shaded sand and stone again, by as much
// as they have a colour of their own: a maker's white stays white.
const warm = (k) => ({ key: 'desert' + k, glsl: `vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 colour, float facing){ vec3 w = vec3(0.2126, 0.7152, 0.0722); float top = max(colour.r, max(colour.g, colour.b)), own = (top - min(colour.r, min(colour.g, colour.b))) / max(top, 0.02);
  return lit * mix(vec3(1.0), vec3(1.17, 1.0, 0.8), ${k.toFixed(2)} * own * (1.0 - smoothstep(0.4, 1.0, dot(lit, w) / max(dot(colour, w), 0.02)))); }` });
const LIP = 0.7; // how light the sand stays under its lip
export default {
  id: 'desert', label: 'Desert', words: { cover: 'Sand', earth: 'Sandstone' },
  design: { cover: SAND, earth: STONE },
  shape: SHAPE,
  lipShade: LIP, sideTop: 1.05, sideBottom: 0.86,
  cover: { paint: sand, patch: 6, tint: { warm: [1.05, 1.0, 0.93], cool: [0.94, 0.94, 0.97], soft: [0.2, 0.8] }, material: { finish: warm(1) } },
  sides: {
    tint: { warm: [1.03, 1.0, 0.95], cool: [0.95, 0.91, 0.88], freq: [1 / 7, 1 / 1.8, 1 / 7] },
    glow: '#5a4222', material: { finish: warm(0.9) },
    v1: { paint: () => dunes(), plain: () => dunes(true) },
    v2: { paint: cushion, layers: LAYERS },
  },
  blades: { density: 0.11, max: 260, draw: drawSpot },
  dress,
};
