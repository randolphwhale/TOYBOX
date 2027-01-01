// The Road's model, drawn from its shape (terrain/road.js) and painted by gfx/roadLook.js. One mesh for a whole road.
//   roadMesh(line, { colours, kerbs, rail, home }) -> Mesh | null     home(p, n) -> puts a place and a direction into the piece's own frame
//   Drawer: rows of places with what the look needs to know about each; gfx/roadCarpet.js draws with it as well
import * as THREE from 'three';
import { add, cross, dot, len, lift, mul, norm, rimsOf, slabs, spot, sub } from '../terrain/road.js';
import { solidOf } from '../terrain/laid.js';
import { mirrorOf, roadMaterial } from './roadLook.js';

export const TOP = 0, RIM = 2, SIDE = 3, UNDER = 4, RAIL = 5, POST = 6;
const DASH = 6, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class Drawer {
  constructor() { this.p = []; this.n = []; this.a = []; this.b = []; this.c = []; this.d = []; this.i = []; }
  put(p, n, a, b, m = null) { this.p.push(p); this.n.push(n); this.a.push(...a); this.b.push(...b); this.c.push(...(m?.k || NONE)); this.d.push(m?.dash ?? 0); return this.p.length - 1; }
  tri(a, b, c, up = null) { const x = cross(sub(this.p[b], this.p[a]), sub(this.p[c], this.p[a])); if (len(x) < 1e-7) return; const s = dot(x, up || add(add(this.n[a], this.n[b]), this.n[c])); if (s >= 0) this.i.push(a, b, c); else this.i.push(a, c, b); }
  rows(A, B) { for (let k = 1; k < A.length; k++) { this.tri(A[k - 1], A[k], B[k]); this.tri(A[k - 1], B[k], B[k - 1]); } }
  mesh(material, home = (p, n) => [p, n]) {
    if (!this.i.length) return null; const N = this.p.length, P = new Float32Array(N * 3), Q = new Float32Array(N * 3), W = new Float32Array(N * 3), D = new Float32Array(N * 3), f = (a, k) => new THREE.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), k);
    this.p.forEach((p, i) => { const [x, y] = home(p, this.n[i]); for (let k = 0; k < 3; k++) { P[i * 3 + k] = x[k]; Q[i * 3 + k] = y[k]; W[i * 3 + k] = p[k]; D[i * 3 + k] = this.n[i][k]; } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', f(P, 3)); g.setAttribute('normal', f(Q, 3)); g.setAttribute('rdA', f(this.a, 4)); g.setAttribute('rdB', f(this.b, 4)); g.setAttribute('rdC', f(this.c, 4)); g.setAttribute('rdD', f(this.d, 1)); g.setAttribute('rdP', f(W, 3)); g.setAttribute('rdN', f(D, 3)); g.setIndex(this.i);
    g.userData.worldUV = true; g.computeBoundingBox(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; m.userData.noBatch = true; return material.name === 'road-rainbow' ? mirrorOf(m) : m;
  }
}
// ---- the kerbs: where the road bends, on both sides, each in whole blocks measured along its own edge
export const KERB_WIDE = 0.78; const BLOCK = 1.05, EASE = 3;
export function kerbsOf(line, kerbs = 'none') {
  const A = line.at, n = A.length, out = A.map(() => [0, 0, 0, 0]); if (line.look !== 'tarmac' || kerbs === 'none') return out; const bend = kerbs === 'all' ? () => 1 : bendOf(line), ring = line.closed, stop = (i) => Math.abs(A[i].s - (A[i + 1]?.s ?? -1)) < 1e-9 && Math.abs(A[i].h - A[i + 1].h) > 1e-6;
  for (const k of [0, 1]) {
    const cut = (q) => q.empty || q.gone || (k ? q.cutLo : q.cutHi) || q.h < 2 || (k ? -q.lo : q.hi) < q.h - 0.01, P = A.map((q) => spot(q, k ? -q.h : q.h)), want = A.map((q, i) => !cut(q) && bend(q.s, i) > 0.02);
    // short gaps between two bends are closed
    const step = (i) => (i + 1 < n ? i + 1 : ring ? 1 : -1), gap = (i) => { const j = step(i); return j < 0 ? 0 : len(sub(P[j], P[i])); };
    for (let i = 0; i < n; i++) { const j = step(i); if (j < 0 || !want[i] || want[j]) continue; let far = gap(i), m = j; while (m >= 0 && !want[m] && !cut(A[m]) && far < 9) { far += gap(m); m = step(m); } if (m >= 0 && want[m] && far < 9) for (let x = j; x !== m; x = step(x)) want[x] = true; }
    if (ring) want[0] = want[n - 1] = want[0] && want[n - 1];
    // runs of them, going on over the seam of a closed road, broken where its width jumps
    const seen = new Uint8Array(n), good = (i, j) => want[i] && want[j] && !(j === i + 1 && stop(i)); let whole = ring && want.every(Boolean) && !A.some((_, i) => i + 1 < n && stop(i)); const before = (i) => (i > 0 ? i - 1 : ring ? n - 2 : -1);
    for (let i = 0; i < n; i++) { if (!want[i] || seen[i]) continue; const p = before(i); if (!whole && p >= 0 && good(p, i) && !(ring && i === n - 1)) { if (!ring || i) continue; }
      if (!whole && ring && i === 0 && good(n - 2, n - 1)) continue; const run = [[i, 0]]; seen[i] = 1; let j = i, far = 0; for (let c = 0; c < n; c++) { const m = step(j); if (m < 0 || !good(j, m) || seen[m]) { if (whole && m === 1) break; if (!(ring && j === n - 1)) break; } if (j === n - 1 && ring) { run.push([0, far]); seen[0] = 1; if (seen[1] || !good(0, 1)) break; far += len(sub(P[1], P[0])); run.push([1, far]); seen[1] = 1; j = 1; continue; } far += len(sub(P[m], P[j])); run.push([m, far]); seen[m] = 1; j = m; }
      if (!whole && far < 8) continue; const count = whole ? Math.max(2, Math.round(far / BLOCK / 2) * 2) : Math.max(3, Math.round((far / BLOCK - 1) / 2) * 2 + 1), per = count / Math.max(1e-6, far);
      for (const [m, d] of run) { const e = whole ? 1 : clamp(Math.min(d, far - d) / EASE, 0, 1); out[m][k * 2] = d * per; out[m][k * 2 + 1] = KERB_WIDE * e * (2 - e) * clamp(A[m].h / 3.2, 0.5, 1); } if (whole) { out[n - 1][k * 2] = count; if (run.at(-1)[0] !== n - 1) out[n - 1][k * 2 + 1] = out[0][k * 2 + 1]; } }
  } return out;
}
// What the look needs to know at a cross-section: dashes along it and which of them there are, how much of a junction it is, how near an end or a shoulder, and the kerbs
export function marksOf(line, kerbs = 'none') {
  const far = line.ground || line.long, n = Math.max(1, Math.round(far / DASH)), per = n / far, O = line.open || [true, true], ends = line.closed ? [] : [0, line.long].filter((_, i) => O[i]), A = line.at, K = kerbsOf(line, kerbs), beside = K.some((k) => k[1] || k[3]) ? 2 : 0, no = new Map(A.map((q, i) => [q, i]));
  const cut = A.map((q) => (q.empty ? 1 : clamp((0.85 - Math.min(q.cutHi ? q.hi : q.h, q.cutLo ? -q.lo : q.h) / q.h) / 0.15, 0, 1))), soft = new Map(A.map((q, i) => { let m = 0; for (const way of [-1, 1]) for (let j = i; A[j] && Math.abs(A[j].s - q.s) < 6; j += way) m = Math.max(m, cut[j] * (1 - Math.abs(A[j].s - q.s) / 6)); return [q, m]; }));
  // a dash is whole or not there: not in a junction, not over a shoulder, not in a very short piece of road between two
  const along = (q) => (q.g ?? q.s) * per, dash = new Uint8Array(n + 2).fill(1), hit = (a, b) => { for (let k = Math.max(0, Math.floor(a)); k <= Math.min(n + 1, Math.floor(b)); k++) if (k + 0.76 > a && k + 0.24 < b) dash[k] = 0; };
  A.forEach((q, i) => { const r = A[i + 1]; if (r && (cut[i] > 0.02 || cut[i + 1] > 0.02 || q.gone || r.gone)) hit(along(q) - 0.02, along(r) + 0.02); }); for (const s of line.steps) { const q = A.find((q) => Math.abs(q.s - s.s) < 1e-6); if (q) hit(along(q) - 0.05, along(q) + 0.05); }
  const lit = (a) => { const k = Math.floor(a), f = a - k; return f < 0.24 ? Math.min(1, dash[k] + (dash[k] ? 0 : k > 0 && dash[k - 1] ? 0 : 0)) : dash[k] ?? 1; };
  return (q) => { const j = soft.get(q) || 0; let e = 99, from = -1;
    for (const s of ends) { const d = Math.abs(q.s - s); if (d < e) { e = d; from = -1; } }
    for (const s of line.steps) { const before = q.s < s.s - 1e-9 || Math.abs(q.s - s.s) < 1e-9 && Math.abs(q.h - s.a) < 1e-6, mine = before ? s.a : s.b, other = before ? s.b : s.a, d = Math.abs(q.s - s.s); if (mine > other && d < e && d < 8) { e = d; from = other; } }
    return { along: along(q), j, e: e < 8 ? e : 99, from, k: K[no.get(q)] || NONE, dash: lit(along(q)) + beside }; };
}
const NONE = [0, 0, 0, 0];
// Round the edge of a free road, from the top outward and down: [out, up, way out, way up, what it is, metres round]
const bevel = (kind, r = 0.09) => { const o = []; for (let i = 0; i <= 2; i++) { const a = i / 2 * Math.PI / 2; o.push([Math.sin(a) * r, Math.cos(a) * r - r, Math.sin(a), Math.cos(a), kind, a * r]); } return o; };
const tube = (r) => { const o = []; for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i / 5 * Math.PI * 1.25; o.push([Math.sin(a) * r, Math.cos(a) * r, Math.sin(a), Math.cos(a), RIM, (a + 1.57) * r]); } return o; };
const profile = (look, thick) => { const o = look === 'rainbow' ? tube(0.2) : bevel(RIM), [x, y] = o.at(-1), low = -thick + 0.06, out = look === 'rainbow' ? 0.02 : x;
  o.push([out, y, 1, 0, SIDE, 0], [out - thick * 0.12, low, 0.9, -0.45, SIDE, thick], [out - thick * 0.12 - 0.05, -thick, 0, -1, UNDER, 0]); return o; };
// How high a kerb stands, so far (0..1) in from the edge: a low ramp up from the road
export const KERB_HIGH = 0.055; export const kerbLift = (x) => (x <= 0 ? 0 : x < 0.16 ? x / 0.16 : x < 1 ? (1 - x) / 0.84 : 0) * KERB_HIGH;

// The barriers beside it: beams round the edge on posts. [out, up] of a beam's middle, half its thickness and half its height
const BEAMS = { tarmac: [[-0.24, 0.62, 0.07, 0.17]], path: [[-0.24, 0.42, 0.06, 0.08], [-0.24, 0.78, 0.06, 0.08]], rainbow: [[-0.18, 0.66, 0.1, 0.1]] }, POSTS = 3;
export const RAIL_HIGH = 0.9;
const beam = ([x, y, a, b], round) => { const o = [], n = round ? 8 : 12; for (let i = 0; i <= n; i++) { const w = i / n * Math.PI * 2 + (round ? 0 : Math.PI / 12), c = Math.cos(w), s = Math.sin(w), k = round ? 1 : 1 / Math.max(Math.abs(c), Math.abs(s)) ** 0.75; o.push([x + c * k * a, y + s * k * b, c, s, RAIL, y + s * b]); } return o; };
function post(d, look, e, at) { const w = look === 'rainbow' ? 0.07 : 0.09, top = look === 'path' ? 0.98 : look === 'tarmac' ? 0.72 : 0.6, x = e.out, z = norm(cross(e.up, x)), y = e.up, mid = add(e.p, mul(x, BEAMS[look][0][0] - (look === 'tarmac' ? 0.1 : 0))), P = (a, h, b) => add(mid, add(add(mul(x, a * w), mul(y, h)), mul(z, b * w)));
  const face = (q, n) => { const i = q.map((p, k) => d.put(p, n, [0, 1, at, 0], [99, -1, POST, k < 2 ? 0 : top])); d.tri(i[0], i[1], i[2]); d.tri(i[0], i[2], i[3]); };
  for (const [a, b, n] of [[[1, 1], [1, -1], x], [[-1, -1], [-1, 1], mul(x, -1)], [[-1, 1], [1, 1], z], [[1, -1], [-1, -1], mul(z, -1)]]) face([P(a[0], -0.05, a[1]), P(b[0], -0.05, b[1]), P(b[0] * 0.85, top, b[1] * 0.85), P(a[0] * 0.85, top, a[1] * 0.85)], n);
  face([P(-0.85, top, -0.85), P(0.85, top, -0.85), P(0.85, top, 0.85), P(-0.85, top, 0.85)], y); }
// The edges that a barrier stands on: its two sides, where they are open
export const railRuns = (line) => rimsOf(line).map((rim) => { const good = longRuns(rim, (e) => e.free && Math.abs(Math.abs(e.u) - e.q.h) < 0.01 && Math.abs(dot(e.out, e.q.l)) > 0.9, 2), out = []; let run = null; const n = rim.length, from = Math.max(0, rim.findIndex((e) => !good.has(e)));
  for (let k = 0; k <= n; k++) { const e = rim[(from + k) % n]; if (!good.has(e) || run && Math.sign(run.at(-1).u) !== Math.sign(e.u)) { run = null; if (!good.has(e)) continue; } if (!run) out.push(run = []); run.push(e); } return out.filter((r) => r.length > 1); }).flat();

export function roadMesh(line, { colours, kerbs = 'none', rails = false, posts = [], home } = {}) {
  const d = new Drawer(), A = line.at, mark = marksOf(line, kerbs), thick = line.thick, kerbed = A.some((q) => { const k = mark(q).k; return k[1] || k[3]; });
  // across it, from the right edge to the left. With kerbs: up onto them and down again
  const rows = (q, m) => { const lo = q.lo, hi = q.hi; if (!kerbed) return [[lo, 0], [lo * 0.6, 0], [0, 0], [hi * 0.6, 0], [hi, 0]]; const r = m.k[3], l = m.k[1], L = l ? KERB_HIGH : 0, R = r ? KERB_HIGH : 0; return [[lo, 0], [lo + r * 0.16, R], [lo + r, 0], [(lo + r) * 0.55, 0], [0, 0], [(hi - l) * 0.55, 0], [hi - l, 0], [hi - l * 0.16, L], [hi, 0]]; };
  // ---- the top and the underside
  const bent = line.at.some((q) => q.dl || q.dh); let was = null; const near = (q, u) => { if (!bent || !q.dl && !q.dh) return q.u; const e = 0.15, y = (lift(q, u + e) - lift(q, u - e)) / (2 * e); return norm(sub(q.u, mul(q.l, y))); };
  A.forEach((q, i) => { if (q.empty) { was = null; return; } const m = mark(q), us = rows(q, m), last = us.length - 1, jn = (k) => (k < 1 && q.cutLo || k === last && q.cutHi ? 1 : k < last / 2 && q.cutLo || k > last / 2 && q.cutHi ? Math.max(0.6, m.j) : m.j), same = was && q.s - A[i - 1].s <= 1e-9,
      put = (list, k, p, n, a, b, m) => { const o = same && d.p[list[k]]; return d.put(o && len(sub(o, p)) < 2e-3 ? o : p, n, a, b, m); }, // two cross-sections at one place share their corners exactly, or a hairline shows
      at = us.map(([u, y], k) => put(was?.at, k, y ? add(spot(q, u), mul(q.u, y)) : spot(q, u), kerbed && (k === 1 || k === last - 1) && y ? norm(add(near(q, u), mul(q.l, k === 1 ? 0.12 : -0.12))) : near(q, u), [u, q.h, m.along, jn(k)], [m.e, m.from, TOP, 0], m)), inset = thick * 0.12 - 0.04, low = [q.lo + (q.cutLo ? 0 : inset), 0, q.hi - (q.cutHi ? 0 : inset)].map((u, k) => put(was?.low, k, sub(spot(q, u), mul(q.u, thick)), mul(q.u, -1), [u, q.h, m.along, m.j], [99, -1, UNDER, 0]));
    if (was && q.s - A[i - 1].s > 1e-9) { d.rows(was.at, at); d.rows(was.low, low); } was = { at, low }; });
  // ---- the edge, wherever the road ends in the air; where another stretch goes on, a small flap goes down under that instead, so that no crack can show
  const shape = profile(line.look, thick), swept = (rim, prof, ok = () => true, tall = () => 1) => { let last = null, first = null; const ring = [...rim, rim[0]]; ring.forEach((e, k) => { const f = ring[k + 1], prev = ring[k - 1]; if (!e.free || !ok(e)) { last = null; return; } const m = mark(e.q), h = tall(e);
    const row = prof.map(([o, y, no, nu, kind, w]) => d.put(add(e.p, add(mul(e.out, o), mul(e.up, y * h))), norm(add(mul(e.out, no), mul(e.up, nu))), [e.u, e.q.h, m.along, 0], [99, -1, kind, w ?? 0])); if (last) d.rows(last, row); last = row; first ||= row; void f; void prev; }); };
  const rims = rimsOf(line); for (const rim of rims) {
    swept(rim, shape); let last = null; [...rim, rim[0]].forEach((e) => { if (e.free || !e.q) { last = null; return; } const m = mark(e.q), side = Math.sign(e.u) || 1, out = mul(e.q.l, side), row = [[0, 0], [0.12, -0.04], [0.12, -thick]].map(([o, y]) => d.put(add(e.p, add(mul(out, o), mul(e.up, y))), e.up, [e.u, e.q.h, m.along, m.j], [m.e, m.from, TOP, 0], m)); if (last && last.side === side) d.rows(last.row, row); last = { row, side }; });
  }
  if (rails) for (const run of railRuns(line)) {
    const row = (e, prof) => prof.map(([o, y, a, b, kind, w]) => d.put(add(e.p, add(mul(e.out, o), mul(e.up, y))), norm(add(mul(e.out, a), mul(e.up, b))), [e.u, e.q.h, mark(e.q).along, 0], [99, -1, kind, w]));
    for (const b of BEAMS[line.look]) { const prof = beam(b, line.look === 'rainbow'); let last = null; run.forEach((e, k) => { const r = row(e, prof); if (last) d.rows(last, r); last = r; if (!k || k === run.length - 1) { const mid = add(e.p, add(mul(e.out, b[0]), mul(e.up, b[1]))), n = mul(e.q.t, (k ? 1 : -1) * Math.sign(e.s - run[k ? k - 1 : 1].s || 1) * (k ? 1 : -1) * (k ? 1 : -1)), c = d.put(mid, n, [e.u, e.q.h, 0, 0], [99, -1, RAIL, b[1]]), ring = prof.map(([o, y, , , kind, w]) => d.put(add(e.p, add(mul(e.out, o), mul(e.up, y))), n, [e.u, e.q.h, 0, 0], [99, -1, kind, w])); for (let i = 1; i < ring.length; i++) d.tri(c, ring[i - 1], ring[i]); } }); }
    let far = 0; const long = run.reduce((a, e, i) => a + (i ? len(sub(e.p, run[i - 1].p)) : 0), 0), gap = (long - 0.4) / Math.max(1, Math.round((long - 0.4) / POSTS)); let next = 0.2;
    run.forEach((e, i) => { if (!i) return; const w = run[i - 1], s = len(sub(e.p, w.p)); while (next <= far + s + 1e-6 && s > 1e-6) { const t = (next - far) / s; post(d, line.look, { p: add(w.p, mul(sub(e.p, w.p), t)), out: norm(add(mul(w.out, 1 - t), mul(e.out, t))), up: norm(add(mul(w.up, 1 - t), mul(e.up, t))) }, next); next += gap; } far += s; });
  }
  for (const { top, foot, r } of posts) { const N = 12, y = norm(sub(top, foot)), x = norm(cross(y, Math.abs(y[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1])), z = cross(x, y), high = len(sub(top, foot)), ring = (h, k) => Array.from({ length: N + 1 }, (_, i) => { const a = i / N * Math.PI * 2, o = add(mul(x, Math.cos(a)), mul(z, Math.sin(a))); return d.put(add(foot, add(mul(y, h), mul(o, r * k))), o, [0, 1, i / N * r, 0], [99, -1, line.look === 'tarmac' ? SIDE : POST, Math.min(h, high - h) + 0.12]); });
    const rows = [[-0.4, 1.12], [high - 1.1 * r, 0.9], [high - 0.35 * r, 1.25], [high + 0.05, 1.5]].map((q) => ring(...q)); for (let k = 1; k < rows.length; k++) d.rows(rows[k - 1], rows[k]); }
  return d.mesh(roadMaterial(line.look, { colours }), home);
}
// The places of a closed rim that lie in a run at least so many metres long: a scrap of kerb in the corner between two roads is no kerb
function longRuns(rim, want, least) {
  const out = new Set(), n = rim.length, from = rim.findIndex((e) => !want(e)); let run = [], long = 0; const end = () => { if (long >= least) for (const e of run) out.add(e); run = []; long = 0; };
  for (let k = 0; k < n; k++) { const e = rim[(Math.max(0, from) + k) % n]; if (!want(e)) { end(); continue; } if (run.length) long += len(sub(e.p, run.at(-1).p)); run.push(e); } if (from < 0) long = least; end(); return out;
}
// 0 on the straight, 1 in a bend, with a little before and after it: where the kerbs go
export function bendOf(line) { // a bend counts as a whole: from where the road begins to turn one way to where it stops doing so, if anywhere in it it is tight for its width
  const A = line.at, n = A.length, ring = line.closed, far = (i, j) => { const d = Math.abs(A[i].s - A[j].s); return ring ? Math.min(d, line.long - d) : d; }, next = (i, w) => { const j = i + w; return j >= 0 && j < n ? j : ring ? (j < 0 ? n - 2 : 1) : -1; };
  const turn = A.map((q, i) => { let a = i, b = i; for (let c = 0; c < n && far(a, i) < 2.5; c++) { const j = next(a, -1); if (j < 0) break; a = j; } for (let c = 0; c < n && far(b, i) < 2.5; c++) { const j = next(b, 1); if (j < 0) break; b = j; } const d = far(a, b); return d < 0.5 ? 0 : dot(sub(A[b].t, A[a].t), q.l) / d * Math.max(8, q.h * 2); }); // over a few metres; 1: as tight as the road is wide
  const on = new Uint8Array(n); A.forEach((_, i) => { if (on[i] || Math.abs(turn[i]) < 0.36) return; on[i] = 1; for (const w of [-1, 1]) for (let j = next(i, w), c = 0; j >= 0 && c < n && turn[j] * turn[i] > 0 && Math.abs(turn[j]) > 0.13; j = next(j, w), c++) on[j] = 1; });
  return (s, i) => (on[i] && (ring || Math.min(s, line.long - s) > 1.2) ? 1 : 0);
}

// ---- what of it is solid: the road just as it is drawn, its barriers and its pillars. As colliders of the piece (collision/shapes.js)
export function solidsOf(line, { rails = false, posts = [], scale = [1, 1, 1], home = (p, n) => [p, n] } = {}) {
  const out = [], flags = { solid: true, kartDeck: true, road: line.look }, put = (tris, f = flags) => out.push(solidOf(tris, home, f));
  for (const s of slabs(line)) put(s.tris);
  if (rails) for (const run of railRuns(line)) { let part = [], far = 0; const flush = () => { if (part.length > 1) put(wall(part), { solid: true, rail: true }); }; run.forEach((e, i) => { if (i) far += len(sub(e.p, run[i - 1].p)); part.push(e); if (far > 6) { flush(); part = [e]; far = 0; } }); flush(); }
  // (a pillar stops being solid a little under the road: karts feel for walls through the road they stand on)
  for (const { top, foot, r } of posts) { const a = home(top, [0, 1, 0])[0], b = home(foot, [0, 1, 0])[0]; out.push({ shape: 'cyl', offset: [b[0], b[1], b[2]], radius: r / Math.min(scale[0], scale[2]), h: Math.max(0.05, a[1] - b[1] - 0.7 / scale[1]), flags: { solid: true } }); }
  return out;
}
function wall(run) { const four = (e) => [[-0.12, -0.05], [-0.36, -0.05], [-0.36, RAIL_HIGH], [-0.12, RAIL_HIGH]].map(([o, y]) => add(e.p, add(mul(e.out, o), mul(e.up, y)))), t = [], cap = (q) => t.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]); let a = four(run[0]); cap(a); for (let i = 1; i < run.length; i++) { const b = four(run[i]); for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; t.push([a[k], b[k], b[m]], [a[k], b[m], a[m]]); } a = b; } cap(a); return t; }
