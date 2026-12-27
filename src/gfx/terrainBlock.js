// Successor terrain block (approved 2026-12-22). The visible model of a resizable block: a grass cap that overhangs a little,
// with one rounded profile swept around a rounded-rectangle outline, over earth sides. Every detail is a fixed world size
// (corner radius, lip, bevels, texture scale), so resizing only stretches the flat middle. The collision box is unchanged.
// Design pages: /mnt/project-files/successor/style/terrain/ (terrain-block.html, grass-versions.html, sides-versions.html).
import * as THREE from 'three';
import { terrainMaterial, paletteShift } from './terrainMaterial.js';
import { canvasTexture as tex, rng } from './terrainPaint.js';
import { STYLES, styleOf, styleId, lookOf, modeOf } from './terrainStyles/index.js';
import { bladesFor } from './grassBlades.js';
import { skin, skinGeometry, gridLines } from './skin.js';
import { trim } from './terrainStyles/trim.js';
// Fixed world-size details: none of these scale with the block. A style may set its own (terrainStyles/).
const SHAPE = { overhang: 0.16, capT: 0.42, capR: 0.36, capBevel: 0.17, bodyR: 0.22, bodyBevel: 0.13, texM: 4 /* metres per texture tile */, bandM: 16 /* metres one Strata painting covers, top to bottom */, tuck: 0.1 /* how far the earth runs up into the grass */ };
const sizes = new Map(), sizesOf = (st) => { let k = sizes.get(st); if (!k) sizes.set(st, k = { ...SHAPE, ...st.shape }); return k; };
// the order of the layers down a side: no fixed cycle (a tall block used to show the same five layers over and over), never the
// same layer twice in a row, and the same order on every block, so neighbouring blocks still line up from the lip down
const sequences = {};
const layerAt = (i, n) => { if (n === 2) return i % 2; const seq = (sequences[n] ||= (() => { const R = rng(57), out = []; let prev = -1; for (let i = 0; i < 64; i++) { let k; do { k = (R() * n) | 0; } while (k === prev && n > 1); out.push((prev = k)); } out[0] = 0; if (out[1] === 0 && n > 1) out[1] = 1; return out; })()); return i < seq.length ? seq[i] : (i * 7 + ((i * i) >> 3)) % n; };
const kept1 = {}, once = (k, f) => (kept1[k] ||= f()), plainTex = (cv) => { const t = tex(cv); if (t) t.colorSpace = THREE.NoColorSpace; return t; };
const earthCut = (st, mode) => ({ grain: once(st.id + ':grain', () => plainTex(st.sides.grain())), layers: st.sides[mode].plain ? once(st.id + ':plain:' + mode, () => tex(st.sides[mode].plain())) : null });
const sideMats = {};
function sideMat(st, mode, color, shift = null, curved = false, crisp = false) {
  crisp &&= !!st.sides.crisp; const id = [st.id, mode, color, shift ? shift.key : '', curved && (st.curved || st.sides.curved) ? 'curved' : '', crisp].join(); if (sideMats[id]) return sideMats[id];
  const own = mode === 'v2' && st.sides.v2.layers.find((l) => l[2] === color)?.[3]; // a layer's own marks
  const m = terrainMaterial({ map: once(st.id + ':side:' + mode, () => tex(st.sides[mode].paint())), color: color || 0xffffff, rotate: false, ...st.sides.tint, shift, cut: earthCut(st, mode), ...st.sides.material, ...st.sides[mode].material, ...(curved && st.curved), ...(curved && st.sides.curved), ...own, ...(crisp ? { ...st.sides.crisp, ...own?.crisp } : null) });
  m.emissive.set(st.sides.glow);
  if (shift) { const y = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, k = y(m.emissive) / y(new THREE.Color(shift.design)); m.emissive.set(shift.picked).multiplyScalar(k); } // same share of self-light, in the picked colour
  return (sideMats[id] = m);
}
const _tex = {};
function styleMats(st, shift = null) {
  const name = st.id, id = name + (shift ? shift.key : ''); if (_tex[id]) return _tex[id];
  const { patch, tint, material } = st.cover, map = once(name + ':cover', () => tex(st.cover.paint())), tri = sizesOf(st).texM;
  // broad variation: a warm/cool drift from world noise (never repeats, never scales with the block)
  const ground = { map, rotate: true, ...tint, freq: [1 / patch, 1, 1 / patch], shift, ...material }, top = terrainMaterial({ ...ground, ...st.cover.level });
  const lit = (m) => { if (st.cover.glow) { m.emissive.set(st.cover.glow); if (shift) m.emissive.multiply(new THREE.Color(shift.picked)); } return m; }; lit(top); if (material.finish || material.shade) top.userData.small = { sheen: 0, finish: material.finish, shade: material.shade }; // self-light, in the picked colour
  // the same grass for a surface that turns corners (grass on several faces): made only when needed
  let wrap = null; const wrapped = () => (wrap ||= lit(terrainMaterial({ ...ground, tri })));
  let round = null; const ball = () => (round ||= lit(terrainMaterial({ ...ground, freq: [1 / patch, 1 / patch, 1 / patch], tri, ball: true, ...st.curved }))); // and for a ball (terrainBall.js)
  let bent = null; const curved = () => (st.curved ? (bent ||= lit(terrainMaterial({ ...ground, tri, ...st.curved }))) : wrapped()); // and for round land (planetMesh.js)
  return (_tex[id] = { top, st, wrapped, ball, curved, shift });
}
// Design colours the maker's palette is measured from: a picked colour shifts the whole painted look by the same hue / saturation /
// lightness step, so every subtle variation keeps its difference. Unset = exactly as designed.
export const GRASS_DESIGN = STYLES.meadow.design.cover, EARTH_DESIGN = STYLES.meadow.design.earth;
export const coverDesign = (part) => lookOf(part?.props?.style, part?.props?.sides).design.cover, earthDesign = (part, mode) => lookOf(part?.props?.style, mode).design.earth[mode];
export const GRASS_FACES = ['top', 'bottom', 'front', 'back', 'right', 'left']; // opposite faces in pairs
const FACE = { top: [1, 1], bottom: [1, -1], front: [2, 1], back: [2, -1], right: [0, 1], left: [0, -1] }; // [axis, sign]
export function grassFacesOf(v) { const a = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\s,]+/) : ['top']; return GRASS_FACES.filter((f) => a.includes(f)); }

// ---- the model ----
// One builder for a single block and for blocks that join (terrain/joins.js): it takes boxes in one shared frame and works on their
// UNION, so walls between them and covered grass never exist. Earth: the union with its outer edges rounded, running straight up into
// the grass. Grass: every uncovered stretch of a grass face is a rounded slab with the lip hanging over at free edges; stretches that
// meet round a corner share one rounded edge; against a wall the slab simply runs into it. Every size is fixed in metres.
const EPS = 0.002, OTHER = [[1, 2], [2, 0], [0, 1]]; // OTHER[axis] = the two in-plane axes of a face
const nameOf = (axis, sign) => GRASS_FACES.find((f) => FACE[f][0] === axis && FACE[f][1] === sign);
const uniq = (a) => { const o = []; for (const x of a.sort((p, q) => p - q)) if (!o.length || x - o[o.length - 1] > EPS) o.push(x); return o; };
const slot = (a, x) => { let lo = 0, hi = a.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m] <= x + EPS / 2) lo = m; else hi = m - 1; } return lo; };

// Which cells of the grid spanned by the boxes' own edges are solid
class Cells {
  constructor(boxes) {
    this.c = [0, 1, 2].map((a) => uniq(boxes.flatMap((b) => [b.lo[a], b.hi[a]]))); this.n = this.c.map((x) => x.length - 1);
    this.on = new Uint8Array(Math.max(0, this.n[0] * this.n[1] * this.n[2]));
    for (const b of boxes) { const r = [0, 1, 2].map((a) => [slot(this.c[a], b.lo[a]), slot(this.c[a], b.hi[a])]); this.each(r, (q) => { this.on[q] = 1; }); }
  }
  at(i, j, k) { return i + this.n[0] * (j + this.n[1] * k); }
  each(r, fn) { for (let k = r[2][0]; k < r[2][1]; k++) for (let j = r[1][0]; j < r[1][1]; j++) for (let i = r[0][0]; i < r[0][1]; i++) fn(this.at(i, j, k), i, j, k); }
  get(i, j, k) { return i >= 0 && j >= 0 && k >= 0 && i < this.n[0] && j < this.n[1] && k < this.n[2] && this.on[this.at(i, j, k)] === 1; }
  // the solid cells as few boxes as a greedy sweep finds
  boxes() {
    const left = this.on.slice(), out = [], n = this.n, full = (r) => { for (let k = r[2][0]; k < r[2][1]; k++) for (let j = r[1][0]; j < r[1][1]; j++) for (let i = r[0][0]; i < r[0][1]; i++) if (!left[this.at(i, j, k)]) return false; return true; };
    for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) { if (!left[this.at(i, j, k)]) continue;
      const r = [[i, i + 1], [j, j + 1], [k, k + 1]];
      for (const a of [0, 2, 1]) while (r[a][1] < n[a]) { const s = r.map((x) => [...x]); s[a] = [r[a][1], r[a][1] + 1]; if (!full(s)) break; r[a][1]++; }
      this.each(r, (q) => { left[q] = 0; }); out.push({ lo: r.map((x, a) => this.c[a][x[0]]), hi: r.map((x, a) => this.c[a][x[1]]) }); }
    return out;
  }
}
// Shrink a solid by e[axis] on every side (its corners stay square): what is left grows back round
function shrink(boxes, e) {
  let cur = boxes;
  for (const a of [0, 1, 2]) { if (!cur.length) break; const [p, q] = OTHER[a], C = new Cells(cur), out = [];
    for (let i = 0; i < C.n[p]; i++) for (let j = 0; j < C.n[q]; j++) { let from = -1;
      for (let k = 0; k <= C.n[a]; k++) { const x = []; x[a] = k; x[p] = i; x[q] = j; const on = C.get(...x); if (on && from < 0) from = k; else if (!on && from >= 0) {
        const lo = [], hi = []; lo[a] = C.c[a][from] + e[a]; hi[a] = C.c[a][k] - e[a]; lo[p] = C.c[p][i]; hi[p] = C.c[p][i + 1]; lo[q] = C.c[q][j]; hi[q] = C.c[q][j + 1]; if (hi[a] - lo[a] > EPS) out.push({ lo, hi }); from = -1; } } }
    cur = out.length ? new Cells(out).boxes() : []; }
  return cur;
}

// The uncovered stretches of every grass face: [{ f, a, sg, c (plane), cells: [{ p0, p1, q0, q1, e: [..4 edge kinds] }] }]
// edge kinds, in the order p-, p+, q-, q+: 'in' (more of the same grass), 'free' (hangs over), 'joint' (turns into other grass),
// 'wall' (runs into higher ground), 'flush' (level earth beside it), 'low' (free, but level with an earth top people walk on)
function grassStretches(blocks, U, K) {
  const grass = GRASS_FACES.map((f) => { const [a, sg] = FACE[f], m = new Map(); // plane slot -> set of cells (in-plane slots) that carry this grass
    for (const b of blocks) { if (!b.faces.includes(f)) continue; const [p, q] = OTHER[a], pl = slot(U.c[a], sg > 0 ? b.hi[a] : b.lo[a]); if (!m.has(pl)) m.set(pl, new Set());
      for (let i = slot(U.c[p], b.lo[p]); i < slot(U.c[p], b.hi[p]); i++) for (let j = slot(U.c[q], b.lo[q]); j < slot(U.c[q], b.hi[q]); j++) { const x = []; x[a] = sg > 0 ? pl : pl - 1; x[p] = i; x[q] = j; if (!U.get(...x)) m.get(pl).add(i + ',' + j); } }
    return m; });
  const has = (f, pl, i, j) => grass[f].get(pl)?.has(i + ',' + j);
  const out = [];
  GRASS_FACES.forEach((f, fi) => { const [a, sg] = FACE[f], [p, q] = OTHER[a];
    for (const [pl, set] of grass[fi]) {
      const cells = new Map();
      for (const key of set) { const [i, j] = key.split(',').map(Number), e = [];
        for (const [ax, s, di, dj] of [[p, -1, -1, 0], [p, 1, 1, 0], [q, -1, 0, -1], [q, 1, 0, 1]]) {
          if (set.has((i + di) + ',' + (j + dj))) { e.push('in'); continue; }
          const over = [], under = []; over[a] = sg > 0 ? pl : pl - 1; under[a] = sg > 0 ? pl - 1 : pl; over[p] = under[p] = i + di; over[q] = under[q] = j + dj;
          if (U.get(...over)) { e.push('wall'); continue; } if (U.get(...under)) { e.push('flush'); continue; }
          // the face round the corner: does it carry grass here?
          const g = nameOf(ax, s), [gp, gq] = OTHER[ax], mine = []; mine[a] = sg > 0 ? pl - 1 : pl; mine[p] = i; mine[q] = j; const gpl = mine[ax] + (s > 0 ? 1 : 0);
          e.push(has(GRASS_FACES.indexOf(g), gpl, mine[gp], mine[gq]) ? 'joint' : g === 'top' ? 'low' : 'free');
        }
        let k = sg > 0 ? pl - 1 : pl; const x = []; x[p] = i; x[q] = j; for (;;) { x[a] = k - sg; if (!U.get(...x)) break; k -= sg; } // solid depth behind the grass
        const far = sg > 0 ? U.c[a][k] : U.c[a][k + 1], back = has(fi ^ 1, sg > 0 ? k : k + 1, i, j);
        cells.set(key, { p0: U.c[p][i], p1: U.c[p][i + 1], q0: U.c[q][j], q1: U.c[q][j + 1], e, t: Math.min(K.capT, Math.abs(U.c[a][pl] - far) * (back ? 0.5 : 0.6)) }); }
      // split into connected stretches, so far-apart ones don't share a thickness
      for (const key of [...cells.keys()]) { if (!cells.has(key)) continue; const todo = [key], list = []; let t = K.capT;
        while (todo.length) { const k = todo.pop(), c = cells.get(k); if (!c) continue; cells.delete(k); list.push(c); t = Math.min(t, c.t); const [i, j] = k.split(',').map(Number); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) todo.push((i + di) + ',' + (j + dj)); }
        out.push({ f, a, sg, p, q, c: U.c[a][pl], t, cells: list }); }
    } });
  return out;
}
// One stretch as a rounded slab
const OUT = { in: 0, joint: 0, flush: 0, low: 0.04 };
function grassPrim(s, b, K, { outline, join: edge, corner = (x, y) => Math.hypot(x, y) } = {}) {
  const o = K.overhang, ext = (k) => OUT[k] ?? o, round = new Set(), key = (u, v) => Math.round(u * 500) + ',' + Math.round(v * 500);
  const rects = s.cells.map((c) => { const [a0, a1, b0, b1] = c.e.map(ext), r = { lo: [c.p0 - a0, 0, c.q0 - b0], hi: [c.p1 + a1, 1, c.q1 + b1] };
    for (const [m, u] of [[0, r.lo[0]], [1, r.hi[0]]]) for (const [n, v] of [[2, r.lo[2]], [3, r.hi[2]]]) if (c.e[m] === 'free' && c.e[n] === 'free') round.add(key(u, v));
    return r; });
  const R = new Cells(rects), at = (i, j) => R.get(i, 0, j), [cu, , cv] = R.c, segs = [], corners = [];
  // outline: straight runs, with the length each corner may use
  for (let i = 0; i < cu.length; i++) for (let j = 0, from = null; j <= R.n[2]; j++) { const d = j < R.n[2] ? at(i, j) - at(i - 1, j) : 0; if (from && from[1] !== d) { segs.push([0, cu[i], cv[from[0]], cv[j], from[1]]); from = null; } if (d && !from) from = [j, d]; }
  for (let j = 0; j < cv.length; j++) for (let i = 0, from = null; i <= R.n[0]; i++) { const d = i < R.n[0] ? at(i, j) - at(i, j - 1) : 0; if (from && from[1] !== d) { segs.push([1, cv[j], cu[from[0]], cu[i], from[1]]); from = null; } if (d && !from) from = [i, d]; }
  for (let i = 0; i < cu.length; i++) for (let j = 0; j < cv.length; j++) { const n = [at(i - 1, j - 1), at(i, j - 1), at(i - 1, j), at(i, j)]; if (n.filter(Boolean).length !== 1) continue; const w = n.indexOf(true), su = w & 1 ? -1 : 1, sv = w & 2 ? -1 : 1, u = cu[i], v = cv[j];
    const run = Math.min(...segs.filter((g) => (g[0] === 0 ? Math.abs(g[1] - u) < EPS && (Math.abs(g[2] - v) < EPS || Math.abs(g[3] - v) < EPS) : Math.abs(g[1] - v) < EPS && (Math.abs(g[2] - u) < EPS || Math.abs(g[3] - u) < EPS))).map((g) => g[3] - g[2]));
    corners.push({ u, v, su, sv, r: Math.max(b, Math.min(round.has(key(u, v)) ? K.capR + o : b, run / 2 - 0.002)) }); }
  // only what lies near a cell of the outline's grid can matter there (further in or out than FAR, any far value will do)
  const FAR = 0.75, look = new Map(), nearCell = (i, j) => { const id = i * 65536 + j; let l = look.get(id); if (l) return l;
    const u0 = i < 0 ? -Infinity : cu[i], u1 = i < cu.length - 1 ? cu[i + 1] : Infinity, v0 = j < 0 ? -Infinity : cv[j], v1 = j < cv.length - 1 ? cv[j + 1] : Infinity;
    l = { in: at(i, j), segs: segs.filter(([t, w, m, n]) => { const [a0, a1, b0, b1] = t ? [m, n, w, w] : [w, w, m, n]; return a1 > u0 - FAR && a0 < u1 + FAR && b1 > v0 - FAR && b0 < v1 + FAR; }), corners: corners.filter((c) => c.u > u0 - FAR && c.u < u1 + FAR && c.v > v0 - FAR && c.v < v1 + FAR) };
    look.set(id, l); return l; };
  const plain = (u, v) => { // signed distance to the outline
    const { in: solid, segs, corners } = nearCell(u < cu[0] ? -1 : u >= cu[cu.length - 1] ? cu.length - 1 : slot(cu, u), v < cv[0] ? -1 : v >= cv[cv.length - 1] ? cv.length - 1 : slot(cv, v));
    for (const c of corners) { const x = c.r - (c.u - u) * c.su, y = c.r - (c.v - v) * c.sv; if (x > 0 && y > 0 && x < c.r * 2 + 0.3 && y < c.r * 2 + 0.3) return corner(x, y, c.r, b) - c.r; }
    let best = FAR * FAR; for (const [t, w, m, n] of segs) { const x = t ? v - w : u - w, y = t ? u : v, e = y < m ? m - y : y > n ? y - n : 0, d = x * x + e * e; if (d < best) best = d; }
    best = Math.sqrt(best); return solid ? -best : best; };
  const flat = outline ? (u, v) => { const d = plain(u, v); return d > -1 ? d + outline(u, v) : d; } : plain;
  const mid = s.c - s.sg * s.t / 2, half = s.t / 2, join = (f, at) => { const h = Math.abs(at - mid) - half + b; return edge ? edge(f, h, b) : f <= 0 || h <= 0 ? Math.max(f, h) - b : Math.sqrt(f * f + h * h) - b; }, wide = (u, v) => flat(u, v) + b;
  const d = (x, y, z) => (s.a === 0 ? join(wide(y, z), x) : s.a === 1 ? join(wide(z, x), y) : join(wide(x, y), z));
  const lo = [], hi = []; lo[s.p] = cu[0]; hi[s.p] = cu[cu.length - 1]; lo[s.q] = cv[0]; hi[s.q] = cv[cv.length - 1]; lo[s.a] = mid - half; hi[s.a] = mid + half;
  return { lo, hi, d, a: s.a, wide, edge: flat, join, s, segs, corners };
}
const extraLines = (own, feat, prims) => { if (own.lines) for (const a of [0, 1, 2]) for (const at of own.lines(a, Math.min(...prims.map((p) => p.lo[a])), Math.max(...prims.map((p) => p.hi[a])))) feat[a].push({ at, into: 0, steps: [] }); }; // a style's own grid lines
const steps = (r) => [0.17, 0.48, 0.82, 1.13].map((k) => k * r); // grid spacing across a rounded edge of radius r
function grassGeometry(stretches, st, K, wrap, bevel = K.capBevel, round = false) { // round: the planet bends it all afterwards, so its edges are left plain
  const cut = round ? {} : st.cover, b = Math.max(0.01, Math.min(bevel, ...stretches.map((s) => s.t / 2 - 0.004))), prims = stretches.map((s) => grassPrim(s, b, K, cut)), feat = [[], [], []];
  for (const { s, segs, corners } of prims) {
    feat[s.a].push({ at: s.c, into: -s.sg, steps: steps(b) }, { at: s.c - s.sg * s.t, into: s.sg, steps: steps(b) });
    const big = [new Set(), new Set()]; for (const c of corners) if (c.r > b + 0.01) { big[0].add(c.u + '|' + c.r); big[1].add(c.v + '|' + c.r); }
    for (const [t, w, , , d] of segs) feat[t ? s.q : s.p].push({ at: w, into: d, steps: steps(b) });
    big.forEach((set, t) => { for (const x of set) { const [w, r] = x.split('|').map(Number), g = segs.find((q) => q[0] === t && q[1] === w); feat[t ? s.q : s.p].push({ at: w, into: g[4], steps: cut.steps?.(r, b) || [0.36, 0.55, 0.78, 1.06].map((k) => k * r) }); } });
  }
  extraLines(cut, feat, prims); stretches.outline = prims.map((q) => q.corners);
  return cast(() => { const net = skin({ prims, lines: feat.map((f) => gridLines(f)), sharp: cut.sharp }); cut.carve?.(net, prims);
  const dirs = [...new Set(stretches.map((s) => s.f))].map((f) => FACE[f]);
  const G = skinGeometry(net, { attributes: wrap, vertex: (x, y, z, nx, ny, nz, flat, who) => {
    const n = [nx, ny, nz]; let up = -1; for (const [a, sg] of dirs) up = Math.max(up, n[a] * sg); // the lip's shading: full on the face, darker round and under it
    const t = Math.min(1, Math.max(0, (up + 1) / 1.6)), c = st.lipShade + (1 - st.lipShade) * t * t * (3 - 2 * t);
    // the top's world xz, continued outward over the lip by the distance travelled down it (the texture flows over without a seam)
    let e = 0; const l = Math.hypot(nx, nz), T = prims[who].s.c, B = T - prims[who].s.t;
    if (!wrap && l > 1e-4) { if (ny >= 0 && y > T - b - 1e-4) { const q = Math.acos(Math.min(1, ny)); e = b * (q - Math.sin(q)); } else { e = b * (Math.PI / 2 - 1) + Math.min(T - b, T - b) - Math.max(y, B + b); if (ny < 0) { const q = Math.asin(Math.min(1, -ny)); e += b * (q + 1 - Math.cos(q)); } } }
    return { uv: [(x + (l > 1e-4 ? nx / l * e : 0)) / K.texM, (z + (l > 1e-4 ? nz / l * e : 0)) / K.texM], c };
  } }); return cut.trim ? trim(G) : G; });
}
// Earth: grown back round from its shrunken core. up / down: [y, y] range of a Stepped layer (null = the whole height)
function earthPrims(boxes, r, bev, inset = 0, { outline, join: edge, corner } = {}, layer = -1) {
  const far = corner || ((x, z) => Math.sqrt(x * x + z * z));
  const core = shrink(boxes, [r + inset, bev, r + inset]), g = r - bev;
  return core.map((c) => ({ layer, edge: (z, x) => far(Math.max(c.lo[0] - x, x - c.hi[0], 0), Math.max(c.lo[2] - z, z - c.hi[2], 0), r, bev) - r, lo: c.lo.map((v, a) => v - (a === 1 ? bev : r)), hi: c.hi.map((v, a) => v + (a === 1 ? bev : r)),
    a: 1, wide: (z, x) => { const dx = Math.max(c.lo[0] - x, x - c.hi[0], 0), dz = Math.max(c.lo[2] - z, z - c.hi[2], 0); return Math.max(0, far(dx, dz, r, bev) - g + (outline ? outline(z, x, layer) : 0)); }, join: (h, y) => { const dy = Math.max(c.lo[1] - y, y - c.hi[1], 0); return edge ? edge(h, dy, bev, Math.min(1, Math.max(0, (y - c.lo[1] + bev) / (c.hi[1] - c.lo[1] + 2 * bev))), layer) : Math.sqrt(h * h + dy * dy) - bev; } }))
    .map((p) => Object.assign(p, { d: (x, y, z) => p.join(p.wide(z, x), y) }));
}

function buildTerrain(blocks, { style, sides = 'v2', scale = [1, 1, 1], palette: pal = {}, seed, tufts = 700, crisp = false } = {}) {
  const mode = modeOf(sides), st = lookOf(style, mode), K = sizesOf(st), layers = st.sides.v2.layers, cliff = { ...st.sides, ...st.sides[mode] }; // each side look may bring its own shape hooks
  const gShift = paletteShift(st.design.cover, pal?.grass), eShift = paletteShift(st.design.earth[mode], pal?.earth);
  const stand = crisp && st.dress ? st.sides.inset || 0 : 0; // round land has no dress in front of its walls, so they don't stand back for one
  const bends = crisp && !!st.curved, capBevel = bends ? 0.055 : crisp ? 0.02 : K.capBevel; // crisp: nearly sharp edges, for a planet that rounds the whole block itself. (0.02 is finer than the grid keeps apart, so the lip's light smears over the top: styles with `curved` take a wider one)
  const { top, wrapped, curved } = styleMats(st, gShift), grp = new THREE.Group(), U = new Cells(blocks), S = grassStretches(blocks, U, K);
  const topOnly = S.every((s) => s.f === 'top'), base = U.c[1][0], peak = U.c[1][U.c[1].length - 1];
  const add = (g, m, shadowed) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = shadowed; grp.add(o); };
  if (S.length) add(grassGeometry(S, st, K, !topOnly || bends, capBevel, crisp), bends ? curved() : topOnly ? top : wrapped(), true);
  let body = [];
  if (blocks.some((b) => b.faces.length < 6)) {
    // the earth: the blocks, cut back under the grass but still reaching up into it, and set a little into whatever they stand on (the lowest ones: an overhang ends where it ends)
    const cuts = S.map((s) => ({ s, k: Math.min(K.tuck, s.t * 0.35) }));
    const solid = blocks.map((b) => ({ lo: [b.lo[0], b.lo[1] - (b.faces.includes('bottom') || b.lo[1] > base + EPS ? 0 : 0.06), b.lo[2]], hi: [...b.hi] }));
    const E = new Cells([...solid, ...cuts.flatMap(({ s, k }) => s.cells.map((c) => cutBox(s, c, k)))]);
    E.on.fill(0); for (const b of solid) E.each([0, 1, 2].map((a) => [slot(E.c[a], b.lo[a]), slot(E.c[a], b.hi[a])]), (q) => { E.on[q] = 1; });
    for (const { s, k } of cuts) for (const c of s.cells) { const b = cutBox(s, c, k); E.each([0, 1, 2].map((a) => [slot(E.c[a], b.lo[a]), slot(E.c[a], b.hi[a])]), (q) => { E.on[q] = 0; }); }
    body = E.boxes(); const size = (a) => Math.min(...blocks.map((b) => b.hi[a] - b.lo[a] - 0.2 * (GRASS_FACES.filter((f) => FACE[f][0] === a && b.faces.includes(f)).length / 2)));
    const cover = Math.min(K.capT, ...S.map((s) => s.t)), wide = Math.min(size(0), size(2)) / 2 - 0.01, R = Math.max(0.02, Math.min(K.bodyR, wide, cover * 0.7)), bevMax = Math.max(0.01, Math.min(K.bodyBevel, R - 0.001, cover * 0.6, size(1) / 2 - 0.01));
    if (body.length) {
      // shade: darker towards the bottom, and under each lip that hangs over this spot
      // A lip's shade reaches SHADE down, and fades out within FADE along a wall that carries on beside the grass.
      const SHADE = 0.5, FADE = 0.3, lips = S.filter((s) => s.f === 'top').map((s) => ({ y: s.c - s.t, cells: s.cells })), [ux, , uz] = U.c, over = new Map();
      for (const l of lips) for (const c of l.cells) for (let i = Math.max(0, slot(ux, c.q0 - FADE)); i <= slot(ux, c.q1 + FADE); i++) for (let k = Math.max(0, slot(uz, c.p0 - FADE)); k <= slot(uz, c.p1 + FADE); k++) { const id = i * 65536 + k; if (!over.has(id)) over.set(id, new Map()); const m = over.get(id); if (!m.has(l)) m.set(l, []); m.get(l).push(c); } // lips near each column of the plan
      // each lip whose shade can fall here: [its underside, how much of it hangs over this spot 0..1]
      const lipsAt = (x, y, z) => { const o = []; for (const [l, cells] of over.get(slot(ux, x) * 65536 + slot(uz, z)) || []) { if (l.y < y - 0.02 || l.y - y >= SHADE) continue; let far = Infinity; for (const c of cells) far = Math.min(far, Math.hypot(Math.max(c.q0 - x, x - c.q1, 0), Math.max(c.p0 - z, z - c.p1, 0))); const h = Math.min(1, Math.max(0, (0.85 - far / FADE) / 0.7)); if (h > 0) o.push([l.y, h]); } return o; };
      const full = Math.max(...lips.map((l) => l.y), lips.length ? -Infinity : peak);
      const vertex = (x, y, z, nx, ny, nz, flat) => {
        if (flat && ny < -0.9) return { uv: [(x + z) / K.texM, mode === 'v1' ? 0.37 : 0], c: 0.95 * st.sideBottom };
        const k = st.sideBottom + (st.sideTop - st.sideBottom) * Math.min(1, Math.max(0, (y - base) / Math.max(0.1, full - base)));
        let c = k; for (const [l, h] of lipsAt(x, y, z)) c = Math.min(c, k * (1 - 0.38 * h * (1 - Math.min(1, Math.max(0, (l - y) / SHADE)))));
        // one direction of texture running round every corner; bands and layers sit at their own height
        return { uv: [(x + z) / K.texM, (y - base) / (mode === 'v1' ? K.bandM : K.texM)], c };
      };
      const group = (a, sg, x, y, z) => (a === 1 ? 0 : lipsAt(x, y, z).map(([l, h]) => l.toFixed(3) + (h < 1 ? 'fades' + [x, y, z].map((v) => v.toFixed(2)) : '')).join() || 'open'); // squares in one group share one even shade; where it fades out, each square is on its own
      const mesh = (prims, r, bev, m) => { if (!prims.length) return; const feat = [[], [], []];
        for (const p of prims) for (const a of [0, 1, 2]) { feat[a].push({ at: p.lo[a], into: 1, steps: a === 1 ? steps(bev) : cliff.steps?.(r, bev) || steps(r) }, { at: p.hi[a], into: -1, steps: a === 1 ? steps(bev) : cliff.steps?.(r, bev) || steps(r) }); }
        extraLines(cliff, feat, prims);
        const avoid = feat.map((f) => f.map((q) => q.at)); for (const l of lips) feat[1].push({ at: l.y - 0.5 + 0.047, into: 1, steps: [] }, { at: l.y - 0.25 + 0.047, into: 1, steps: [] });
        for (const l of lips) for (const c of l.cells) c.e.forEach((kind, i) => { if (kind === 'wall' || kind === 'flush') { const sg = i & 1 ? 1 : -1; for (const f of [1, 0.4]) feat[i < 2 ? 2 : 0].push({ at: [c.p0, c.p1, c.q0, c.q1][i] + sg * (FADE * f + 0.047), into: sg, steps: [] }); } });
        add(cast(() => { const net = skin({ prims, lines: feat.map((f, a) => gridLines(f, avoid[a])), sharp: cliff.sharp }); cliff.carve?.(net, prims, crisp ? 0.6 : 1); const G = skinGeometry(net, { group, vertex }); return cliff.trim && !crisp ? trim(G) : G; }), m, !lips.length); };
      if (mode === 'v1') mesh(earthPrims(body, R, bevMax, Math.max(0, Math.min((st.sides.inset || 0) - stand, wide - R)), cliff), R, bevMax, sideMat(st, 'v1', undefined, eShift, false, crisp));
      else {
        // Stepped: layers of fixed height measured down from the highest ground, so blocks that join share them. A layer border that
        // falls near a block's own top or bottom moves onto it, so a ledge or an overhang never ends in a sliver of a layer.
        // Where one block ends but the wall runs on into the next, the border stays well clear of that height: right on it, it looked like
        // a seam between the two.
        const BELOW = 0.75, ABOVE = 0.5, runs = E.c[1].slice(1, -1).filter((_, j) => { let ends = false, on = false; // j: the cells under this height, j + 1: over it
          for (let i = 0; i < E.n[0]; i++) for (let k = 0; k < E.n[2]; k++) { const lo = E.get(i, j, k), hi = E.get(i, j + 1, k); if (lo !== hi) ends = true; else if (lo) for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!E.get(i + x, j, k + z) && !E.get(i + x, j + 1, k + z)) on = true; }
          return ends && on; });
        const planes = uniq(body.flatMap((b) => [b.lo[1], b.hi[1]])), floor = planes[0], room = 0.2, byCol = new Map(); let y1 = planes[planes.length - 1], i = 0;
        while (y1 > floor + EPS) {
          const li = layerAt(i++, layers.length), [th, inset, col] = layers[li]; let y0 = y1 - th;
          if (!runs.some((p) => p - y0 < BELOW && y0 - p < ABOVE)) {
            const near = planes.filter((p) => Math.abs(p - y0) < 0.5 && p > floor + EPS && y1 - p > 0.5), to = near.reduce((m, p) => (m === null || Math.abs(p - y0) < Math.abs(m - y0) ? p : m), null);
            if (to !== null) y0 = Math.min(to, ...near.filter((p) => to - p < room)); // the lower of a pair: earth's edge under the grass and the ground line itself
          }
          if (runs.some((p) => p - y0 < BELOW && y0 - p < ABOVE)) { // clear of where blocks meet: rather lower than higher, so a low step stays one plain face
            const y = y1 - th; let best = -Infinity; for (let v = y1 - 0.5; v > y1 - th - 1.2; v -= 0.05) { let clear = 1; for (const p of runs) clear = Math.min(clear, v < p ? (p - v) / BELOW : (v - p) / ABOVE); const score = clear * 4 - (v > y ? (v - y) * 2 : (y - v) * 0.5); if (score > best + 1e-9) { best = score; y0 = v; } }
          }
          if (y0 < floor + 0.8) y0 = floor;
          const part = body.map((b) => ({ lo: [b.lo[0], Math.max(b.lo[1], y0), b.lo[2]], hi: [b.hi[0], Math.min(b.hi[1], y1 + (i > 1 ? EPS * 1.5 : 0)), b.hi[2]] })).filter((b) => b.hi[1] - b.lo[1] > EPS * 2);
          // Bare ground: where this layer stands on lower ground, sink it in a little, or its rounded foot leaves a dark crack along the wall
          const upper = part.length; if (body.some((b) => Math.abs(b.hi[1] - y0) < EPS)) for (let k = 0; k < upper; k++) { const a = part[k]; if (a.lo[1] > y0 + EPS) continue;
            for (const b of body) if (b.lo[1] < y0 - K.bodyBevel - EPS && b.hi[1] > y0 - EPS) { const lo = [Math.max(a.lo[0], b.lo[0]), y0 - K.bodyBevel, Math.max(a.lo[2], b.lo[2])], hi = [Math.min(a.hi[0], b.hi[0]), a.hi[1], Math.min(a.hi[2], b.hi[2])]; if (hi[0] - lo[0] > EPS && hi[2] - lo[2] > EPS) part.push({ lo, hi }); } }
          const ins = Math.max(0, Math.min(inset - stand, wide - 0.09)), r = Math.max(0.03, Math.min(R, Math.max(0.05, K.bodyR - ins), wide - ins)), thin = part.length ? Math.min(...part.map((b) => b.hi[1] - b.lo[1])) : 1, bev = Math.max(0.008, Math.min(bevMax, r - 0.001, thin / 2 - 0.004));
          if (part.length) { if (!byCol.has(col)) byCol.set(col, { prims: [], r: 0.01, bev: 0.01 }); const c = byCol.get(col); c.prims.push(...earthPrims(part, r, bev, ins, cliff, li)); c.r = Math.max(c.r, r); c.bev = Math.max(c.bev, bev); }
          y1 = y0;
        }
        for (const [col, c] of byCol) mesh(c.prims, c.r, c.bev, sideMat(st, 'v2', col, eShift, false, crisp));
      }
    }
  }
  // everything above is in metres: undo the part scale the model will sit under, and keep the generic scale pass (terrain/index.js
  // tileToScale) away from the texture coordinates, which are in metres already
  for (const m of grp.children) unscale(m, scale);
  // the occasional blade of grass on every uncovered stretch (it brings its own scaling)
  const unit = (k, s = 1) => [0, 1, 2].map((i) => (i === k ? s : 0)), keepOff = { in: 0, wall: 0.3, joint: 0.32, free: 0.32, low: 0.32, flush: 0.2 };
  const patches = S.flatMap((s) => s.cells.map((c) => { const o = []; o[s.a] = s.c; o[s.p] = c.p0; o[s.q] = c.q0; return { origin: o, u: unit(s.p), v: unit(s.q), n: unit(s.a, s.sg), w: c.p1 - c.p0, h: c.q1 - c.q0, margin: c.e.map((k) => keepOff[k]) }; })), mats = styleMats(st, gShift);
  const blades = styleBlades(st, patches, { grass: mats, seed, scale, max: tufts * blocks.length });
  if (blades) grp.add(blades);
  if (st.dress && !crisp) dressed(grp, st.dress({ stretches: S, runs: coverRuns(S, U, K), blocks, body, base, mode, K, patches, materials: { cover: top, wrapped, side: (col) => sideMat(st, mode, mode === 'v1' ? undefined : col, eShift) }, shift: { cover: gShift, earth: eShift }, seed, scale, max: tufts * blocks.length }), scale);
  return grp;
}
function unscale(m, scale) {
  const g = m.geometry, p = g.attributes.position, n = g.attributes.normal; g.userData.worldUV = true;
    if (scale.some((x) => x !== 1)) for (let i = 0; i < p.count; i++) { p.setXYZ(i, p.getX(i) / scale[0], p.getY(i) / scale[1], p.getZ(i) / scale[2]); const v = [n.getX(i) * scale[0], n.getY(i) * scale[1], n.getZ(i) * scale[2]], l = Math.hypot(...v) || 1; n.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); }
    g.computeBoundingBox(); g.computeBoundingSphere();
}
// The small things standing on the cover: the meadow's blades, or what the style has instead
export function styleBlades(st, patches, opts) { if (!st.blades || (st.blades.round === false && patches.some((P) => P.sample || P.sphere))) return null; const own = st.blades === true ? {} : st.blades;
  patches = patches.filter((P) => !own.least || !P.w || Math.min(P.w, P.h) >= own.least).map((P) => (own.margin && P.margin ? { ...P, margin: P.margin.map((m) => (m ? own.margin : 0)) } : P));
  return bladesFor(patches, { ...opts, ...own, max: own.max ? Math.min(own.max, opts.max ?? 700) : opts.max, material: own.material?.(opts.grass) }); }
// A style's own small models, made in metres, put under the part's scale
export function dressed(grp, made, scale) {
  for (const o of [].concat(made || [])) { o.updateMatrixWorld(true); const list = []; o.traverse((m) => { if (m.isMesh) list.push(m); });
    for (const m of list) { m.geometry.applyMatrix4(m.matrixWorld); m.removeFromParent(); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); m.updateMatrix(); unscale(m, scale); m.userData.dress = true; grp.add(m); } }
}
// The edges of the cover as straight runs, for a style's dress()
function coverRuns(S, U, K) {
  const out = []; S.forEach((s, n) => { const runs = new Map(), corners = S.outline?.[n] || [];
    for (const c of s.cells) c.e.forEach((kind, m) => { if (kind === 'in') return; const sg = m & 1 ? 1 : -1, across = m < 2 ? s.p : s.q, along = m < 2 ? s.q : s.p, edge = [c.p0, c.p1, c.q0, c.q1][m], [from, to] = m < 2 ? [c.q0, c.q1] : [c.p0, c.p1];
      let drop = 0; if (s.f === 'top' && kind === 'free') { const x = []; x[across] = slot(U.c[across], edge) - (sg > 0 ? 1 : 0); x[along] = slot(U.c[along], (from + to) / 2); let k = slot(U.c[1], s.c) - 1, y = s.c; for (; k >= 0; k--) { x[1] = k; const beside = [...x]; beside[across] += sg; if (!U.get(...x) || U.get(...beside)) break; y = U.c[1][k]; } drop = Math.max(0, s.c - s.t - y); }
      const key = [m, kind, edge, drop].join(); if (!runs.has(key)) runs.set(key, { m, kind, sg, across, along, edge, drop, bits: [] }); runs.get(key).bits.push([from, to]); });
    for (const r of runs.values()) { r.bits.sort((a, b) => a[0] - b[0]); const list = []; for (const b of r.bits) { const l = list[list.length - 1]; if (l && Math.abs(l[1] - b[0]) < EPS) l[1] = b[1]; else list.push([...b]); }
      const at = r.edge + r.sg * (OUT[r.kind] ?? K.overhang), near = (e) => { const c = corners.find((q) => Math.abs((r.m < 2 ? q.u : q.v) - at) < EPS && Math.abs((r.m < 2 ? q.v : q.u) - e) < K.overhang + EPS); return c ? [r.m < 2 ? c.v : c.u, c.r] : [e, 0]; };
      for (const [a, b] of list) { const [f, r0] = near(a), [t, r1] = near(b), P = (e) => { const x = []; x[s.a] = s.c; x[r.across] = at; x[r.along] = e; return x; }, o = [0, 0, 0]; o[r.across] = r.sg; out.push({ face: s.f, kind: r.kind, from: P(f), to: P(t), out: o, top: s.c, lip: s.c - s.sg * s.t, round: [r0, r1], drop: r.drop }); } } });
  return out;
}
function cutBox(s, c, k) { const lo = [], hi = []; lo[s.p] = c.p0; hi[s.p] = c.p1; lo[s.q] = c.q0; hi[s.q] = c.q1; lo[s.a] = s.sg > 0 ? s.c - k : s.c; hi[s.a] = s.sg > 0 ? s.c : s.c + k; return { lo, hi }; }

export { STYLES, styleOf, styleId, lookOf };
export const TERRAIN_BLOCK = { K: SHAPE, STYLES };
// a style's grass materials, for other pieces made of the same ground: { top, wrapped(), ball(), curved(), shift }
export const terrainGrass = (palette, style, sides) => { const st = lookOf(style, sides); return styleMats(st, paletteShift(st.design.cover, palette?.grass)); };
// The same earth for other pieces. stepped(height): its layers from the top down, [{ from, to (m), inset, mat }]. strata(): one
// material. Texture coordinates are metres divided by `tile` (along) and `tile` or `band` (down); `seam` picks a whole number of
// tiles round a closed shape at which both copies the material mixes meet without a cut.
export function terrainEarth(palette, style, sides) {
  const st = lookOf(style, sides), K = sizesOf(st), layers = st.sides.v2.layers, shift = (mode) => paletteShift(st.design.earth[mode], palette?.earth);
  return { tile: K.texM, band: K.bandM,
    seam: (metres) => [3, 8, 11, 19, 27, 35, 46].reduce((m, n) => (Math.abs(n * K.texM - metres) < Math.abs(m * K.texM - metres) ? n : m)),
    strata: () => sideMat(st, 'v1', undefined, shift('v1'), true),
    stepped(height) { const out = []; for (let y = 0, i = 0; y < height - 0.01; i++) { const [th, inset, color] = layers[layerAt(i, layers.length)]; let to = y + th; if (height - to < 0.8) to = height; out.push({ from: y, to, inset: Math.max(0, inset - (st.dress ? st.sides.inset || 0 : 0)), mat: sideMat(st, 'v2', color, shift('v2'), true) }); y = to; } return out; } };
}
export const SIDE_MODES = ['v1', 'v2'];
// One block, its collision box w x h x d standing on y = 0. joined: instead, the boxes of every block that joins this one, in its own
// frame in metres: [{ lo, hi, faces }] (terrain/joins.js)
export function terrainBlockMesh(w, h, d, { style, sides, scale, palette, grass, seed = 0, joined, tufts, crisp } = {}) { // tufts: most tufts of grass blades per block (a run of sections shares one block's worth)
  if (joined?.length > 1) return joinedMesh(joined, { style, sides, scale, palette, seed, tufts });
  return buildTerrain(joined || [{ lo: [-w / 2, 0, -d / 2], hi: [w / 2, h, d / 2], faces: grass === undefined ? ['top'] : grassFacesOf(grass) }], { style, sides, scale, palette, seed, tufts, crisp });
}
// Big joined shapes take a moment to work out, and the editor, undo and play all ask for the same ones: keep the last few.
const kept = new Map(), KEEP = 160;
// Working out a joined shape's surface is slow, cut rock above all. A page that always shows the same level can hand the finished surfaces in
// beforehand: readyShapes.set(key, [geometry | null, ...]), in the order they are made; null = work this one out. They must come from this same
// version of the code. castLog(fn) is told each surface as it is made: (key, place in the order, geometry, milliseconds).
export const readyShapes = new Map(); let casting = null, castLogger = null;
export const castLog = (fn) => { castLogger = fn; };
function cast(make) { if (!casting) return make(); const i = casting.i++, had = casting.list?.[i]; if (had) return had; const t = performance.now(), g = make(); castLogger?.(casting.key, i, g, performance.now() - t); return g; }
function joinedMesh(blocks, opts) {
  const key = JSON.stringify([blocks, opts]), had = kept.get(key); let model = had;
  if (!model) { casting = { key, i: 0, list: readyShapes.get(key) }; readyShapes.delete(key); try { model = buildTerrain(blocks, opts); } finally { casting = null; } }
  kept.delete(key); kept.set(key, model); if (kept.size > KEEP) kept.delete(kept.keys().next().value);
  const copy = model.clone(true); copy.traverse((o) => { if (o.geometry) { const u = o.geometry.userData; o.geometry = o.geometry.clone(); o.geometry.userData = { ...u }; } }); return copy; // callers own (and dispose of) what they get
}
