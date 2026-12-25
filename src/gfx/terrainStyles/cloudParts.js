// The modelled parts the cloud styles share: round lobes of cloud heaped along every wall and lip, low lobes on round land, and the light on them.
// Decoration only: nothing here is solid. In metres, in the piece's own frame.
import * as THREE from 'three';
import { terrainMaterial } from '../terrainMaterial.js';
import { rng as random } from '../terrainPaint.js';

const hash = (...a) => { let t = 0x9e3779b9; for (const v of a) { t = Math.imul(t ^ (Math.round(v) | 0), 0x5bd1e995); t ^= t >>> 13; t = Math.imul(t, 0x2c1b3c6d); t ^= t >>> 15; } return t >>> 0; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ---- a mesh under construction ----
export class Puffs {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.idx = []; }
  // One lobe: the front of an egg. c = its centre, r = [radius along s, along t, along n], n points out of the wall. Rings reach `far` degrees round,
  // and a flat back, inside the cloud, closes it. shade(p, k, up): brightness, k = 0 in the middle .. 1 at the
  // back edge, up = -1 at the lobe's foot .. 1 at its head. soft: how far the light forgets the lobe's own roundness, so that lobes melt together.
  lobe(c, s, t, n, r, far = 74, shade = (p, k) => 1 - 0.3 * k * k, N = 12, soft = 0.45) {
    const at = this.pos.length / 3, rings = [0, 0.34, 0.68, 1], put = (th, q, k) => { const a = Math.sin(th), l = [a * Math.cos(q), a * Math.sin(q), Math.cos(th)], p = [0, 1, 2].map((i) => c[i] + s[i] * l[0] * r[0] + t[i] * l[1] * r[1] + n[i] * l[2] * r[2]), m = [0, 1, 2].map((i) => s[i] * l[0] / r[0] + t[i] * l[1] / r[1] + n[i] * l[2] / r[2]), h = Math.hypot(...m), b = shade(p, k, a * Math.sin(q) * (t[1] < 0 ? -1 : 1));
      this.pos.push(...p); { const v = m.map((x, i) => x / h * (1 - soft) + n[i] * soft), w = Math.hypot(...v) || 1; this.nor.push(v[0] / w, v[1] / w, v[2] / w); } this.col.push(b, b, b); this.uv.push((p[0] + p[2]) / 4, p[1] / 4); };
    const flip = (s[1] * t[2] - s[2] * t[1]) * n[0] + (s[2] * t[0] - s[0] * t[2]) * n[1] + (s[0] * t[1] - s[1] * t[0]) * n[2] < 0, tri = (a, b, d) => (flip ? this.idx.push(at + a, at + d, at + b) : this.idx.push(at + a, at + b, at + d));
    put(0, 0, 0); for (let j = 1; j < 4; j++) for (let i = 0; i < N; i++) put(rings[j] * far * Math.PI / 180, (i + (j & 1) / 2) / N * 6.2832, rings[j]);
    const id = (j, i) => 1 + (j - 1) * N + (i + N) % N;
    for (let i = 0; i < N; i++) tri(0, id(1, i), id(1, i + 1));
    for (let j = 1; j < 3; j++) for (let i = 0; i < N; i++) { const o = j & 1; if (o) { tri(id(j, i), id(j + 1, i + 1), id(j, i + 1)); tri(id(j, i), id(j + 1, i), id(j + 1, i + 1)); } else { tri(id(j, i), id(j + 1, i), id(j, i + 1)); tri(id(j, i + 1), id(j + 1, i), id(j + 1, i + 1)); } }
    for (let i = 1; i < N - 1; i++) tri(id(3, 0), id(3, i + 1), id(3, i));
  }
  mesh(material, name) {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setIndex(this.idx);
    const m = new THREE.Mesh(g, material); m.name = name; m.castShadow = m.receiveShadow = true; return m;
  }
}

// ---- where there is open wall ----
// Upright walls as rectangles: { a (0 = facing x, 2 = facing z), sg, at (its plane), s0, s1, y0, y1, end: [corner at s0?, corner at s1?] }.
// rects: the same without end. Rectangles side by side at one height become one; what stands against other land is left out where it is covered.
export function openWalls(boxes, blocks) {
  const inside = (p) => blocks.some((b) => p[0] > b.lo[0] && p[0] < b.hi[0] && p[1] > b.lo[1] && p[1] < b.hi[1] && p[2] > b.lo[2] && p[2] < b.hi[2]), by = new Map();
  for (const b of boxes) for (const a of [0, 2]) for (const sg of [1, -1]) { const s = 2 - a, at = sg > 0 ? b.hi[a] : b.lo[a], cuts = [...new Set([b.lo[s], b.hi[s], ...blocks.flatMap((q) => [q.lo[s], q.hi[s]]).filter((v) => v > b.lo[s] && v < b.hi[s])])].sort((x, y) => x - y), ys = [...new Set([b.lo[1], b.hi[1], ...blocks.flatMap((q) => [q.lo[1], q.hi[1]]).filter((v) => v > b.lo[1] + 0.12 && v < b.hi[1] - 0.12)])].sort((x, y) => x - y);
    for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < cuts.length - 1; i++) { const p = []; p[a] = at + sg * 0.03; p[s] = (cuts[i] + cuts[i + 1]) / 2; p[1] = (ys[j] + ys[j + 1]) / 2; if (inside(p)) continue;
      const key = [a, sg, at.toFixed(3), ys[j].toFixed(3), ys[j + 1].toFixed(3)].join(); if (!by.has(key)) by.set(key, []); by.get(key).push({ a, sg, at, s0: cuts[i], s1: cuts[i + 1], y0: ys[j], y1: ys[j + 1] }); } }
  const out = [];
  for (const list of by.values()) { list.sort((x, y) => x.s0 - y.s0); let w = null; for (const r of list) { if (w && Math.abs(r.s0 - w.s1) < 0.01) w.s1 = r.s1; else out.push(w = { ...r }); } }
  for (const w of out) w.end = [w.s0, w.s1].map((v, i) => { const p = []; p[1] = (w.y0 + w.y1) / 2; p[2 - w.a] = v + (i ? 0.03 : -0.03); p[w.a] = w.at - w.sg * 0.05; const q = [...p]; q[w.a] = w.at + w.sg * 0.05; return !inside(p) && !inside(q); });
  return out;
}
const axis = (k, v = 1) => [0, 1, 2].map((i) => (i === k ? v : 0));

// Lobes heaped over a wall. opt: { size (metres from lobe to lobe), out (how far they stand out of the wall), back (how far the wall behind is cut in), flat (height by width),
// wild (0 = all alike, 1 = big and small in a heap), shade }. Corners get lobes of their own, shared by both walls. Small walls get smaller lobes, so the heap keeps its shape.
export function heap(P, walls, { size = 1.35, out = 0.17, back = 0.14, flat = 0.84, wild = 1, seed = 0, shade, crown = 0.05, foot = 0.03, soft = 0.45 } = {}) {
  const seen = new Set();
  for (const w of walls) {
    const H = w.y1 - w.y0, L = w.s1 - w.s0; if (H < 0.12 || L < 0.12) continue;
    const step = Math.min(size, Math.max(0.42, L / 1.6), Math.max(0.42, H / (H > 1.6 ? 1.5 : 0.8))), tall = step * Math.min(0.78, flat), rows = Math.max(1, Math.round(H / tall)), cols = Math.max(1, Math.round(L / step)), s = 2 - w.a, n = axis(w.a, w.sg), S = axis(s), U = [0, 1, 0], dy = H / rows, ds = L / cols;
    const one = (u, y, rs, rt, pr, N) => { rt = Math.min(rt, H * 0.56 + 0.04); const depth = Math.max(0.3, rs * 0.62), c = [], top = w.y1 - rt + crown; c[s] = u; c[1] = Math.min(Math.max(y, w.y0 + rt - foot - 0.02), top); c[w.a] = w.at + w.sg * (pr - depth); P.lobe(c, S, U, n, [rs, rt, depth], clamp(Math.acos(clamp((depth - pr - back) / depth, -0.3, 0.9)) * 57.3 + 7, 45, 105), shade, N, soft); };
    for (let j = 0; j < rows; j++) {
      const odd = (rows - j) & 1; // counted from the top
      for (let i = odd ? 0 : 1; i < cols; i++) {
        const R = random(hash(w.a * 9 + w.sg, w.at * 50, Math.round((w.s0 + i * ds) * 20), Math.round((w.y1 - j * dy) * 20), seed)), big = R(), k = 1 + (big - 0.45) * 0.75 * wild, rs = ds * 0.74 * k, rt = Math.max(dy * 0.62, Math.min(rs * flat, dy * 1.25));
        const u = w.s0 + (i + (odd ? 0.5 : 0)) * ds + (R() - 0.5) * ds * 0.42 * wild, y = w.y0 + (j + 0.5) * dy + (R() - 0.5) * dy * 0.5 * wild;
        one(u, y, rs, rt, out * (0.45 + 0.9 * big), rs > 0.55 ? 12 : 10);
        if (wild > 0.5 && ds > 0.8 && R() < 0.42) one(u + rs * (R() < 0.5 ? -0.8 : 0.8), y + rt * (R() - 0.35), rs * 0.45, rs * 0.4, out * 1.15, 10); // a small one riding on it
      }
      w.end.forEach((is, e) => { const v = e ? w.s1 : w.s0, x = s === 0 ? v : w.at, z = s === 0 ? w.at : v, key = [x, z, w.y0 + j * dy].map((q) => q.toFixed(2)).join(); if (!is || seen.has(key)) return; seen.add(key);
        const R = random(hash(x * 50, z * 50, Math.round((w.y1 - j * dy) * 20), seed)), sx = s === 0 ? (e ? 1 : -1) : w.sg, sz = s === 0 ? w.sg : e ? 1 : -1, r = Math.min(dy * 0.95 / Math.min(1, flat + 0.15), Math.min(L, step) * 0.66) * (0.95 + 0.3 * R() * wild) + 0.05, rt = Math.min(H * 0.56 + 0.04, Math.max(r * flat, dy * 0.74)), i = r * 0.78 - out * (0.4 + 0.5 * R());
        const d = Math.SQRT1_2, y = w.y0 + (j + 0.5) * dy + (R() - 0.5) * dy * 0.3 * wild; P.lobe([x - sx * i, Math.min(Math.max(y, w.y0 + rt - foot - 0.02), w.y1 - rt + crown), z - sz * i], [d * sz, 0, -d * sx], U, [d * sx, 0, d * sz], [r, rt, r], 112, shade, 12, soft); });
    }
  }
}
// Lobes along the free lip of the cover: a scalloped hem, big and small by turns. Their heads stay just under the ground people walk on. q: what dress() is given
export function rim(P, { runs }, { size = 1.15, out = 0.12, drop = 0.24, crown = -0.015, seed = 0, shade, soft = 0.4 } = {}) {
  const seen = new Set();
  for (const q of runs) {
    if (q.face !== 'top' || q.kind !== 'free') continue;
    const a = q.out[0] ? 0 : 2, s = 2 - a, sg = q.out[a], L = Math.abs(q.to[s] - q.from[s]), lo = Math.min(q.from[s], q.to[s]), t = q.top - q.lip, hang = Math.min(drop * Math.min(1, t / 0.4), q.drop * 0.6), n = Math.max(1, Math.round(L / Math.min(size, Math.max(0.35, L / 2)))), ds = L / n, rt = (t + hang) / 2, r0 = q.from[s] <= q.to[s] ? q.round : [q.round[1], q.round[0]];
    for (let i = 0; i < n; i++) { const R = random(hash(a * 7 + sg, q.from[a] * 50, (lo + i * ds) * 20, seed, 5)), k = 0.72 + 0.42 * R(), rs = ds * (0.5 + 0.3 * k), depth = Math.max(0.26, rs * 0.62), c = []; c[s] = lo + (i + 0.5) * ds + (R() - 0.5) * ds * 0.25; c[1] = q.top + crown - rt * k; c[a] = q.from[a] + sg * (out * (0.35 + 0.9 * (k - 0.72) / 0.42) - depth);
      P.lobe(c, axis(s), [0, 1, 0], axis(a, sg), [rs, rt * k, depth], 100, shade, 12, soft); }
    r0.forEach((r, e) => { if (!r) return; const v = lo + e * L, x = s === 0 ? v : q.from[0], z = s === 0 ? q.from[2] : v, key = x.toFixed(2) + ',' + z.toFixed(2) + ',' + q.top.toFixed(2); if (seen.has(key)) return; seen.add(key);
      const sx = s === 0 ? (e ? 1 : -1) : sg, sz = s === 0 ? sg : e ? 1 : -1, R = Math.min(0.7, ds * 0.72), i = R * 0.8 - out * 0.7, d = Math.SQRT1_2; P.lobe([x - sx * i, q.top + crown - rt * 1.06, z - sz * i], [d * sz, 0, -d * sx], [0, 1, 0], [d * sx, 0, d * sz], [R, rt * 1.06, R], 112, shade, 12, soft); });
  }
}
// Covered faces that stand upright, as boxes for openWalls
export const coverBoxes = (stretches) => stretches.filter((s) => s.a !== 1).flatMap((s) => s.cells.map((c) => { const lo = [], hi = []; lo[s.p] = c.p0; hi[s.p] = c.p1; lo[s.q] = c.q0; hi[s.q] = c.q1; lo[s.a] = Math.min(s.c, s.c - s.sg * s.t); hi[s.a] = Math.max(s.c, s.c - s.sg * s.t); return { lo, hi, a: s.a, sg: s.sg }; }));
export const coverWalls = (stretches, blocks) => { const out = []; for (const b of coverBoxes(stretches)) out.push(...openWalls([b], blocks).filter((w) => w.a === b.a && w.sg === b.sg)); return out; };

// Low lobes on round land, one here and there
export function roundLobes({ sample, area, seed }, { per = 0.22, most = 260, r = [0.45, 0.95], up = 0.13, shade } = {}) {
  const P = new Puffs(), R = random(hash(seed, 91)), n = Math.min(most, Math.round(area * per)), got = [];
  for (let i = 0; i < n * 4 && got.length < n; i++) { const { p, n: m } = sample(R), w = r[0] + (r[1] - r[0]) * R(); if (got.some((g) => Math.hypot(g[0][0] - p[0], g[0][1] - p[1], g[0][2] - p[2]) < (g[1] + w) * 0.62)) continue; got.push([p, w]);
    const a = Math.abs(m[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let s = [a[1] * m[2] - a[2] * m[1], a[2] * m[0] - a[0] * m[2], a[0] * m[1] - a[1] * m[0]]; const l = Math.hypot(...s); s = s.map((x) => x / l); const t = [m[1] * s[2] - m[2] * s[1], m[2] * s[0] - m[0] * s[2], m[0] * s[1] - m[1] * s[0]], h = up * (0.7 + 0.6 * R()) * w / r[1], d = w * 0.6;
    P.lobe(p.map((x, k) => x - m[k] * (d - h)), s, t, m, [w, w * (0.75 + 0.25 * R()), d], Math.acos(clamp((d - h - 0.05) / d, -1, 1)) * 57.3 + 4, shade, 12); }
  return P;
}
// A small tuft of cloud standing on the ground: three low lobes. For `blades.draw`
export function tuft(B, { p, n, R }, big = 1) {
  const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let s = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]]; const l = Math.hypot(...s); s = s.map((x) => x / l); const t = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]];
  const P = new Puffs(), turn = R() * 6.28, w = (0.2 + 0.1 * R()) * big, c = Math.cos(turn), d = Math.sin(turn), along = s.map((x, k) => x * c + t[k] * d);
  for (const [off, k] of [[0, 1], [-1.05, 0.68 + 0.15 * R()], [1.0, 0.55 + 0.2 * R()]]) { const r = w * k; P.lobe(p.map((x, i) => x + along[i] * off * w + n[i] * r * 0.18), s, t, n, [r, r, r * 0.95], 104, (q, e) => 1.04 - 0.2 * e, 8); }
  const first = B.pos.length / 3; B.pos.push(...P.pos); B.nor.push(...P.nor); B.col.push(...P.col); for (const i of P.idx) B.idx.push(first + i);
}

// The light on cloud: it goes right in, so the dark side is a clear colour and never grey, and the edge against the sky shines a little.
// dark, mid: colours the shaded and half-lit cloud turns to; line: the bright edge. By night k is small and all of it stays dim.
export const cloudLight = (key, dark, mid, line, edge = 0.3) => ({ key: 'cloud' + key, glsl: /* glsl */`
vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ const vec3 L = vec3(0.3, 0.59, 0.11); float k = dot(lit, L) / max(0.05, dot(c, L)), f = 1.0 - facing; f *= f;
  lit *= mix(mix(vec3(${dark.join()}), vec3(${mid.join()}), smoothstep(0.3, 0.68, k)), vec3(1.0), smoothstep(0.55, 1.0, k));
  return lit + (vec3(${line.join()}) - 0.45 * lit) * f * f * ${edge.toFixed(3)} * min(1.0, k * k * 1.5); }` });
const mats = new Map();
export function puffMaterial(id, color, shift, options, glow = 0) {
  const key = id + '|' + (shift?.key || ''); let m = mats.get(key);
  if (!m) { m = terrainMaterial({ color, shift, ...options }); m.emissive.set(glow); if (shift) m.emissive.multiply(new THREE.Color(shift.picked)); mats.set(key, m); }
  return m;
}
export { clamp, smooth, hash, random };
