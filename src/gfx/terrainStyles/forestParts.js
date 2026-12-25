// The modelled parts of the Forest style: moss that hangs over the lip, roots that come out from under it and run down the earth, and small
// ferns. Decoration only: none of it is solid, and all of it stays inside the overhang the lip already has. Everything is in metres and
// sits on a lattice fixed to the land, so resizing a block leaves what is still there where it was.
import * as THREE from 'three';
import { rng as random } from '../terrainPaint.js';

const hash = (...a) => { let t = 0x9e3779b9; for (const v of a) { t = Math.imul(t ^ (v | 0), 0x5bd1e995); t ^= t >>> 13; t = Math.imul(t, 0x2c1b3c6d); t ^= t >>> 15; } return t >>> 0; };
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

// ---- a mesh under construction: position, uv, brightness ----
// Every shape is a row of rings. Its light is worked out from all of them, closed and complete; what is then drawn leaves out the rings and
// ring points that lie on a straight line between their neighbours (to within `tol` metres), and the strips that face the earth.
class Sheet {
  constructor() { this.pos = []; this.uv = []; this.col = []; this.full = []; this.idx = []; }
  put(p, u, v, c) { this.pos.push(...p); this.uv.push(u, v); this.col.push(c, c, c); return this.pos.length / 3 - 1; }
  off(q, a, b) { const P = this.pos, at = (i, k) => P[i * 3 + k]; let d = 0, l = 0; for (let k = 0; k < 3; k++) { const e = at(b, k) - at(a, k); l += e * e; d += e * (at(q, k) - at(a, k)); } const t = l ? Math.min(1, Math.max(0, d / l)) : 0; let r = 0; for (let k = 0; k < 3; k++) r += (at(q, k) - at(a, k) - t * (at(b, k) - at(a, k))) ** 2; return Math.sqrt(r); }
  // the lines (each a list of points) that have to stay, going as far as each step allows
  needed(lines, tol) { const keep = [0]; for (let a = 0; a < lines.length - 1;) { let b = a + 1; while (b + 1 < lines.length) { let ok = true; for (let m = a + 1; ok && m <= b; m++) ok = lines[m].every((q, k) => this.off(q, lines[a][k], lines[b + 1][k]) <= tol); if (!ok) break; b++; } keep.push(b); a = b; } return keep; }
  // rings: lists of points of equal length. flip turns the skin inside out; hidden: the strips (from point k to the next) that nobody can see;
  // caps: whether the first and the last ring can be seen, and so have to be closed; across: also thin out the points along each ring (for a ring that is an open curve but for its hidden strip)
  loft(rings, { flip = false, hidden = [], tol = 0.012, across = false, caps = [false, false] } = {}) {
    const n = rings[0].length, quad = (out, a, b, c, d) => (flip ? out.push(a, c, b, b, c, d) : out.push(a, b, c, b, d, c));
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < n; k++) { const l = (k + 1) % n; quad(this.full, rings[i][k], rings[i][l], rings[i + 1][k], rings[i + 1][l]); }
    const close = (out, ring, turn) => { for (let k = 1; k < ring.length - 1; k++) out.push(ring[0], ...(turn ? [ring[k + 1], ring[k]] : [ring[k], ring[k + 1]])); };
    close(this.full, rings[0], !flip); close(this.full, rings[rings.length - 1], flip);
    const R = this.needed(rings, tol).map((i) => rings[i]), C = across ? this.needed(rings[0].map((_, k) => R.map((r) => r[k])), tol) : rings[0].map((_, k) => k);
    for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < C.length; k++) { if (hidden.includes(C[k])) continue; const l = C[(k + 1) % C.length]; quad(this.idx, R[i][C[k]], R[i][l], R[i + 1][C[k]], R[i + 1][l]); }
    [0, R.length - 1].forEach((i, end) => { if (caps[end]) close(this.idx, C.map((k) => R[i][k]), end ? flip : !flip); });
  }
  geometry() {
    if (!this.idx.length) return null;
    const f = (a, n) => new THREE.Float32BufferAttribute(a, n), whole = new THREE.BufferGeometry(); whole.setAttribute('position', f(this.pos, 3)); whole.setIndex(this.full); whole.computeVertexNormals();
    const used = [...new Set(this.idx)], at = new Map(used.map((v, i) => [v, i])), pick = (a, n) => f(used.flatMap((v) => Array.from({ length: n }, (_, k) => a[v * n + k])), n), g = new THREE.BufferGeometry();
    g.setAttribute('position', pick(this.pos, 3)); g.setAttribute('normal', pick(whole.attributes.normal.array, 3)); g.setAttribute('uv', pick(this.uv, 2)); g.setAttribute('color', pick(this.col, 3)); g.setIndex(this.idx.map((v) => at.get(v))); return g;
  }
}

// ---- where the land has a free top edge ----
// stretches: the grass stretches of terrainBlock.js. Returns straight runs of free edge of the top: the wall stands at `at` on axis `across`
// (0 = x, 2 = z), facing `sg`; it runs from `from` to `to` on the other axis; `lip` is the underside of the moss, `drop(s)` how far the wall goes down
// from there at s. ends: what the run meets, 'free' (a corner of the block) or anything else (more land).
export function freeEdges(stretches, blocks) {
  const solid = (x, y, z) => blocks.some((b) => x > b.lo[0] && x < b.hi[0] && y > b.lo[1] && y < b.hi[1] && z > b.lo[2] && z < b.hi[2]), out = [];
  for (const s of stretches) { if (s.f !== 'top') continue; // p is z and q is x
    const runs = new Map();
    for (const c of s.cells) c.e.forEach((kind, i) => { if (kind !== 'free') return;
      const across = i < 2 ? 2 : 0, sg = i & 1 ? 1 : -1, at = [c.p0, c.p1, c.q0, c.q1][i], from = i < 2 ? c.q0 : c.p0, to = i < 2 ? c.q1 : c.p1, key = across + '|' + sg + '|' + at.toFixed(3);
      if (!runs.has(key)) runs.set(key, { across, sg, at, parts: [] }); runs.get(key).parts.push([from, to, i < 2 ? c.e[2] : c.e[0], i < 2 ? c.e[3] : c.e[1]]); });
    for (const r of runs.values()) { r.parts.sort((a, b) => a[0] - b[0]); let cur = null;
      for (const [a, b, ea, eb] of r.parts) { if (cur && Math.abs(cur.to - a) < 0.003) { cur.to = b; cur.ends[1] = eb; } else out.push(cur = { across: r.across, sg: r.sg, at: r.at, lip: s.c - s.t, top: s.c, t: s.t, from: a, to: b, ends: [ea, eb] }); } }
  }
  for (const r of out) { const pt = (s, o, y) => (r.across === 0 ? [r.at + r.sg * o, y, s] : [s, y, r.at + r.sg * o]); r.point = pt;
    r.drop = (s) => { let d = 0; for (; d < 12; d += 0.25) { if (!solid(...pt(s, -0.12, r.lip - d - 0.02)) || solid(...pt(s, 0.12, r.lip - d - 0.02))) break; } return d; }; }
  return out;
}

// ---- moss hanging over the lip ----
// One scalloped fringe along each free edge: rounded tongues of uneven width and length, close together in some stretches and absent in others.
export function hangingMoss(edges, { overhang, bevel, tile, seed = 0 }) {
  const S = new Sheet(), CELL = 0.62;
  for (const e of edges) {
    const pad = (k) => (k === 'free' ? 0.36 : 0.02), a = e.from + pad(e.ends[0]), b = e.to - pad(e.ends[1]); if (b - a < 0.3) continue;
    const line = hash(e.across, e.sg, Math.round(e.at * 16), Math.round(e.top * 16), seed), lobes = [];
    for (let i = Math.floor(a / CELL) - 1; i * CELL < b + CELL; i++) { const R = random(hash(line, i)), c = (i + 0.2 + 0.6 * R()) * CELL, w = 0.2 + 0.24 * R(), long = R(), crowd = 0.5 + 0.5 * Math.sin(c * 0.9 + (line % 628) / 100) * Math.cos(c * 0.37 + 1.3);
      if (c - w < a || c + w > b) continue; const room = e.drop(c) * 0.5; if (room < 0.16) continue; const L = Math.min(room, (0.1 + 0.2 * R() + (long > 0.72 ? 0.32 * R() : 0)) * (0.45 + 0.9 * crowd)); if (L > 0.1) lobes.push({ c, w, L }); }
    if (!lobes.length) continue;
    const hang = (s) => { let h = 0; for (const l of lobes) { const d = Math.abs(s - l.c) / l.w; if (d < 1) h = Math.max(h, l.L * Math.pow(1 - d * d, 0.62)); } return h; };
    const at = [...new Set(lobes.flatMap((l) => [-1, -0.88, -0.5, 0, 0.5, 0.88, 1].map((k) => +(l.c + l.w * k).toFixed(4))))].sort((x, y) => x - y).filter((x, i, q) => !i || x - q[i - 1] > 0.035);
    let rows = [], ends = []; const flush = () => { if (rows.length > 1) S.loft(rows, { flip: (e.across === 0) === (e.sg > 0), hidden: [6], across: true, caps: [ends[0], ends[ends.length - 1]] }); rows = []; ends = []; };
    for (let i = 0; i < at.length; i++) { const s = at[i], h = hang(s);
      // the profile, from the lip's face out over the tongue's belly, round its tip and back to the earth. On the lip it swells out of the moss
      // without an edge, and where a tongue ends all of it lies just under the lip's skin.
      const fat = smooth(h / 0.17), o = overhang, b = Math.min(bevel, e.t / 2 - 0.004), skin = (y) => (y >= b ? o : o - b + Math.sqrt(Math.max(0, b * b - (b - y) * (b - y)))) - 0.012 - 0.03 * (1 - fat), mix = (a, c) => a + (c - a) * fat;
      const prof = [[skin(e.t * 0.5), e.t * 0.5, 0.86], [mix(skin(e.t * 0.24), o + 0.022), e.t * 0.24, 0.86], [mix(skin(0.06), o + 0.03), mix(0.06, -0.12 * h), 0.86], [mix(skin(0.03) - 0.02, o * 0.78 + 0.06), mix(0.03, -0.55 * h), 0.88], [mix(0.05, o * 0.55 + 0.05), mix(0.015, -0.86 * h), 0.82], [mix(0.0, 0.06), mix(0.015, -h), 0.68], [-0.04, mix(0.05, -h * 0.9 + 0.01), 0.55]];
      ends.push(h > 0.001); rows.push(prof.map(([out, y, c]) => { const p = e.point(s, out, e.lip + y), run = e.t + overhang - y; const uv = e.across === 0 ? [e.at + e.sg * run, s] : [s, e.at + e.sg * run]; return S.put(p, uv[0] / tile, uv[1] / tile, c); }));
      if (i + 1 < at.length && hang((s + at[i + 1]) / 2) <= 0) flush(); }
    flush();
  }
  return S.geometry();
}

// ---- roots ----
// A root comes out from under the moss, thick, swings down the wall, sheds one side root and thins out into the earth.
export function roots(edges, { seed = 0, max = 60 } = {}) {
  const S = new Sheet(), CELL = 2.3; let n = 0;
  const tube = (e, path, r0, r1, sink, tuck = 0) => { // path(t) -> [along, down]; at its end the root dives into the earth, deeper than any Stepped layer is set back
    const K = 9, M = 6, rows = [];
    for (let i = 0; i <= K; i++) { const t = i / K, [s, d] = path(t), [s2, d2] = path(Math.min(1, t + 0.02)), [s1, d1] = path(Math.max(0, t - 0.02)); const l = Math.hypot(s2 - s1, d2 - d1) || 1, ts = (s2 - s1) / l, td = (d2 - d1) / l;
      const r = r0 + (r1 - r0) * Math.pow(t, 0.8), out = r * 0.18 - tuck * (1 - smooth(t / 0.22)) - sink * smooth((t - 0.7) / 0.3), ring = [];
      for (let k = 0; k < M; k++) { const g = k / M * Math.PI * 2, side = Math.cos(g) * r, up = Math.sin(g) * r * 0.92; ring.push(S.put(e.point(s + td * side, out + up, e.lip - (d - ts * side)), k / M, d / 1.6, (0.7 + 0.38 * smooth(0.5 + 0.6 * Math.sin(g))) * (0.72 + 0.28 * smooth(d / 0.45)))); }
      rows.push(ring); }
    S.loft(rows, { flip: (e.across === 0) === (e.sg > 0), hidden: [4], tol: 0.006 });
  };
  for (const e of edges) { const a = e.from + 0.7, b = e.to - 0.7; if (b - a < 0.4) continue; const line = hash(e.across, e.sg, Math.round(e.at * 16), Math.round(e.top * 16), seed, 7);
    for (let i = Math.floor(a / CELL); i * CELL < b; i++) { const R = random(hash(line, i)); if (R() < 0.3 || n >= max) continue; const s0 = (i + 0.15 + 0.7 * R()) * CELL; if (s0 < a || s0 > b) continue;
      const deep = Math.min(e.drop(s0), e.drop(Math.max(a, s0 - 0.6)), e.drop(Math.min(b, s0 + 0.6))); if (deep < 0.6) continue; n++;
      // the first stretch lies deeper than the hanging moss; then it swells out of the earth, wanders down and may shed a side root or two
      const L = Math.min(deep * 0.88, 0.8 + 2.4 * R() * R() + 0.4 * R()), dir = R() < 0.5 ? -1 : 1, k = Math.min(1, L / 1.5), clampS = (s) => Math.min(b + 0.15, Math.max(a - 0.15, s)), swing = dir * (0.1 + 0.5 * R()) * k, wave = dir * (0.08 + 0.12 * R()) * k, turns = 1.2 + 0.9 * R(), thick = (0.13 + 0.09 * R()) * (0.6 + 0.4 * k), kids = L < 0.8 ? 0 : (R() * 2.6) | 0;
      const main = (t) => [clampS(s0 + swing * t * t - wave * Math.sin(t * Math.PI * turns)), -0.04 + (L + 0.04) * t]; tube(e, main, thick * 1.1, 0.035, 0.15, 0.13);
      for (let q = 0; q < kids; q++) { const f = 0.3 + 0.26 * q + 0.12 * R(), [fs, fd] = main(f), sd = (q ? 1 : -1) * dir, sw = sd * (0.22 + 0.42 * R()) * k, sl = (L - fd) * (0.4 + 0.4 * R()); tube(e, (t) => [clampS(fs + sw * (1 - (1 - t) * (1 - t))), fd + sl * (0.45 * t + 0.55 * t * t)], thick * (0.62 - 0.14 * q), 0.028, 0.15); } } }
  return S.geometry();
}

// ---- ferns ----
// One fern, for bladesFor (grassBlades.js): arching fronds with saw-toothed edges, on the spot { p, n, R }
export function fern(B, { p, n, R }) {
  const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let u = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]]; const l = Math.hypot(...u); u = u.map((x) => x / l); const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const fronds = 5 + (R() * 2 | 0), turn = R() * 6.283, size = 0.8 + 0.4 * R();
  for (let f = 0; f < fronds; f++) { const g = turn + (f + 0.3 * (R() - 0.5)) / fronds * 6.283, len = (0.44 + 0.1 * R()) * size, rise = 0.62 + 0.3 * R(), face = u.map((x, i) => x * Math.cos(g) + v[i] * Math.sin(g)), side = [n[1] * face[2] - n[2] * face[1], n[2] * face[0] - n[0] * face[2], n[0] * face[1] - n[1] * face[0]], N = 4;
    // the rib arches up and over, with a leaf either side of it that is folded down a little
    const rib = (t) => [0.02 + len * (0.72 * t + 0.12 * t * t), len * rise * (1.9 * t - 1.35 * t * t)], at = (o, h, w) => p.map((x, i) => x + face[i] * o + n[i] * h + side[i] * w);
    const put = (q, c, tilt) => { B.pos.push(...q); const m = n.map((x, i) => x * 0.86 + face[i] * 0.25 + side[i] * tilt), k = Math.hypot(...m); B.nor.push(...m.map((x) => x / k)); B.col.push(c, c, c); return B.pos.length / 3 - 1; };
    const mid = []; for (let i = 0; i <= N; i++) { const [o, h] = rib(i / N); mid.push(put(at(o, h, 0), 0.8 + 0.3 * i / N, 0)); }
    const wide = (t) => 0.125 * size * Math.pow(Math.sin(Math.PI * (0.14 + 0.8 * t)), 0.8), leaf = (t, k, sg, c) => { const w = wide(t) * k, [o, h] = rib(t); return put(at(o, h - w * 0.28, sg * w), c, sg * 0.35); };
    for (const sg of [-1, 1]) { const add = (a, b, c) => (sg > 0 ? B.idx.push(a, b, c) : B.idx.push(a, c, b)); let was = leaf(0.02, 0.4, sg, 0.85); // an unbroken strip along the rib, with a tooth on every stretch of its edge
      for (let i = 0; i < N; i++) { const t = (i + 1) / N, now = i === N - 1 ? mid[N] : leaf(t, 0.5, sg, 0.95 + 0.2 * t), tip = leaf(Math.min(0.97, t - 0.04), 1, sg, 1.05 + 0.25 * t); add(mid[i], mid[i + 1], was); if (now !== mid[N]) add(mid[i + 1], now, was); add(was, now, tip); was = now; } } }
}
