// A road that is a carpet: laid over the land and following it. It is cut out of the land's own drawn surface, triangle by triangle, so it
// can't float over it, sink into it or be steeper than it. A path is just that. Tarmac and rainbow road are laid on it as a thin layer
// with a rounded edge, and are solid with a flat top right to the edge (collision/CollisionWorld.js: flags.layer, never a wall); round a planetoid the layer is so thin that one stands on the land itself.
//
//   groundUnder(roots, lines, { upAt }) -> Ground    roots: [{ owner, object }], what there is to lie on, with everything where it stands
//     ground.seat(p) -> { p, u } | null      the land there, nearest to where the road was drawn. null: there is none
//   carpetPieces(line, ground) -> [{ owner, drawer }]   the picture, in as many parts as there are pieces of land under it (gfx/roadMesh.js Drawer)
//     .solids: [tris], the layer, a few metres of road each
//
// Where there is no land there is no road, and where the land is as steep as a cliff there is none either: it goes on at the top or the foot of it.
import * as THREE from 'three';
import { BEVEL, add, cross, dot, len, mul, norm, sub, tipEdge, tipIn } from './road.js';
import { Drawer, SIDE, TOP, kerbLift, marksOf } from '../gfx/roadMesh.js';

const CELL = 4, REACH = 48, STEEP = 0.42, ROOM = 1.5; // metres; how far up and down it looks for land; the least a face looks up; what must be free over it
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const key = (x, y, z) => ((x + 4096) * 8192 + (y + 4096)) * 8192 + z + 4096, at = (v) => Math.floor(v / CELL), UP = [0, 1, 0];
const skipped = (o) => o.name === 'grass-blades' || /^road/.test(o.material?.name || '') || o.isInstancedMesh || o.isSkinnedMesh || o.userData.noCarpet || o.material?.transparent && o.material.opacity < 0.95 && !o.material.userData?.terrain;

// one height in every cell that the line over and under p goes through, even where it only cuts a corner: a step of fixed length would miss some, and with them the land there
function through(p, u) {
  const cuts = [-REACH, REACH]; for (let k = 0; k < 3; k++) { if (Math.abs(u[k]) < 1e-6) continue; const a = p[k] - u[k] * REACH, b = p[k] + u[k] * REACH; for (let c = Math.ceil(Math.min(a, b) / CELL); c * CELL < Math.max(a, b); c++) cuts.push((c * CELL - p[k]) / u[k]); }
  cuts.sort((a, b) => a - b); const out = []; for (let i = 1; i < cuts.length; i++) if (cuts[i] - cuts[i - 1] > 1e-7) out.push((cuts[i] + cuts[i - 1]) / 2); return out;
}

export class Ground {
  constructor(upAt) { this.upAt = upAt || (() => UP); this.cells = new Map(); this.zone = new Set(); this.box = new THREE.Box3(); this.mark = 0; this.count = 0; }
  // the part of the level that a road could need: over and under it
  near(line) { for (const q of line.at) { const u = this.upAt(q.p), l = norm(cross(u, Math.abs(dot(q.t, u)) > 0.99 ? [1, 0, 0.01] : q.t)), w = q.h + 1.5; for (let a = -w; ; a = Math.min(w, a + 2.5)) { const p = add(q.p, mul(l, a)); for (const y of through(p, u)) { const c = add(p, mul(u, y)); this.zone.add(key(at(c[0]), at(c[1]), at(c[2]))); } for (const y of [-REACH, REACH]) this.box.expandByPoint(_v.set(...add(p, mul(u, y)))); if (a >= w) break; } } }
  take(owner, object) {
    object.updateWorldMatrix(true, true); const M = new THREE.Matrix3(), B = new THREE.Box3();
    const walk = (o) => { if (!o.visible) return; if (o.isMesh && !skipped(o) && o.geometry?.attributes?.position) { const g = o.geometry, P = g.attributes.position, Nn = g.attributes.normal, I = g.index, W = o.matrixWorld, n = I ? I.count : P.count; if (!g.boundingBox || g.boundingBox.isEmpty()) B.setFromBufferAttribute(P); else B.copy(g.boundingBox); B.applyMatrix4(W);
      if (B.intersectsBox(this.box)) { M.getNormalMatrix(W); const pts = new Array(P.count), nor = new Array(P.count), p = (i) => pts[i] ||= _v.fromBufferAttribute(P, i).applyMatrix4(W).toArray(), m = (i) => nor[i] ||= Nn ? _v.fromBufferAttribute(Nn, i).applyMatrix3(M).normalize().toArray() : null, flip = W.determinant() < 0;
        for (let i = 0; i + 2 < n; i += 3) { const [a, b, c] = (flip ? [0, 2, 1] : [0, 1, 2]).map((k) => (I ? I.getX(i + k) : i + k)); this.put(owner, p(a), p(b), p(c), () => [m(a), m(b), m(c)]); } } }
      for (const c of o.children) walk(c); };
    walk(object);
  }
  put(owner, a, b, c, normals) {
    const lo = [0, 1, 2].map((k) => at(Math.min(a[k], b[k], c[k]))), hi = [0, 1, 2].map((k) => at(Math.max(a[k], b[k], c[k]))); let T = null; const n = (hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1);
    const into = (k) => { if (!T) { const x = cross(sub(b, a), sub(c, a)), l = len(x); if (l < 1e-9) return false; const [p, q, r] = normals(), f = mul(x, 1 / l); T = { a, b, c, f, na: p || f, nb: q || f, nc: r || f, owner, seen: 0 }; this.count++; } let l = this.cells.get(k); if (!l) this.cells.set(k, l = []); l.push(T); return true; };
    if (n < this.zone.size) { for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); if (this.zone.has(k) && !into(k)) return; } }
    else for (const k of this.zone) { const z = k % 8192 - 4096, y = Math.floor(k / 8192) % 8192 - 4096, x = Math.floor(k / 67108864) - 4096; if (x >= lo[0] && x <= hi[0] && y >= lo[1] && y <= hi[1] && z >= lo[2] && z <= hi[2] && !into(k)) return; }
  }
  // the tops one could lie on, straight over and under p: heights along up
  tops(p, u) {
    const mark = ++this.mark, hits = [];
    for (const y of through(p, u)) { const k = key(at(p[0] + u[0] * y), at(p[1] + u[1] * y), at(p[2] + u[2] * y)); const l = this.cells.get(k); if (!l) continue;
      for (const T of l) { if (T.seen === mark) continue; T.seen = mark; const d = dot(T.f, u); if (Math.abs(d) < 0.02) continue; const y = dot(sub(T.a, p), T.f) / d, q = add(p, mul(u, y)); if (Math.abs(y) > REACH || !inside(T, q)) continue; hits.push({ y, up: d > 0, steep: d < STEEP, T }); } }
    hits.sort((a, b) => a.y - b.y); return hits.filter((h, i) => { if (!h.up || h.steep) return false; for (let j = i + 1; j < hits.length; j++) { const o = hits[j]; if (o.y - h.y < 0.01) { if (o.up) return false; continue; } return !(o.up ? true : o.y - h.y < ROOM); } return true; });
  }
  seat(p, near = p) { const u = this.upAt(p), want = dot(sub(near, p), u); let best = null; for (const h of this.tops(p, u)) if (!best || Math.abs(h.y - want) < Math.abs(best.y - want)) best = h; return best ? { p: add(p, mul(u, best.y)), u, n: best.T.f } : null; }
  // the heights across the road, from the middle outward: as far as the land goes on without a drop
  across(q) {
    const row = [], u = q.u; if (q.gone) return null; const n = Math.max(2, Math.ceil(q.h / 0.8)), step = q.h / n; row.step = step; row.n = n; row[n] = 0;
    for (const way of [1, -1]) { let y = 0; for (let i = 1; i <= n; i++) { const p = add(q.p, mul(q.l, way * i * step)); let best = null; for (const h of this.tops(p, u)) if (best === null || Math.abs(h.y - y) < Math.abs(best - y)) best = h.y; if (best === null || Math.abs(best - y) > step * 1.6 + 0.2) break; row[n + way * i] = y = best; } } return row;
  }
}
const _v = new THREE.Vector3();
function inside(T, q) { const e = -1e-7 * 1; for (const [a, b] of [[T.a, T.b], [T.b, T.c], [T.c, T.a]]) if (dot(cross(sub(b, a), sub(q, a)), T.f) < e - 1e-6) return false; return true; }
const height = (row, u) => { if (!row) return undefined; const x = clamp(u / row.step + row.n, 0, row.n * 2), i = Math.floor(x), a = row[i], b = row[Math.min(row.n * 2, i + 1)]; return a === undefined ? b : b === undefined ? a : a + (b - a) * (x - i); };
const rough = (row, u) => { if (!row) return 0; const i = clamp(Math.round(u / row.step + row.n), 0, row.n * 2), a = row[i] ?? 0; return Math.max(Math.abs((row[i - 1] ?? a) - a), Math.abs((row[i + 1] ?? a) - a)); };

export function groundUnder(roots, lines, { upAt } = {}) { const g = new Ground(upAt); for (const l of lines) g.near(l); for (const { owner, object } of roots) g.take(owner, object); return g; }

const clip = (poly, o, n, slack) => { const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = dot(sub(a.p, o), n) + slack, db = dot(sub(b.p, o), n) + slack; if (da >= 0) out.push(a); if (da >= 0 !== db >= 0) { const t = da / (da - db); out.push({ p: mix(a.p, b.p, t), n: mix(a.n, b.n, t) }); } } return out; };
export const THICK = { tarmac: 0.09, rainbow: 0.11, path: 0 }; const THIN = 0.22, DOWN = 0.06;
// what is left of a piece of land once the part lying close under the triangle H is taken out (first along the line where the two meet, so that what shows is cut as little as can be)
const UNDER = 0.008, CAVE = 1.2, size = (p, u) => { let x = 0; for (let i = 2; i < p.length; i++) x += Math.abs(dot(cross(sub(p[i - 1].p, p[0].p), sub(p[i].p, p[0].p)), u)) / 2; return x; };
const span = (p, q, u) => { const r = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]; for (const v of p) [q.l, q.t, u].forEach((n, i) => { const d = dot(v.p, n); if (d < r[i * 2]) r[i * 2] = d; if (d > r[i * 2 + 1]) r[i * 2 + 1] = d; }); return r; };
function without(poly, H, u) {
  const C = [H.a, H.b, H.c], mid = mul(add(add(H.a, H.b), H.c), 1 / 3), walls = [[sub(H.a, mul(H.f, UNDER)), mul(H.f, -1)]]; for (let i = 0; i < 3; i++) { const o = C[i], x = cross(u, sub(C[(i + 1) % 3], o)), l = len(x); if (l < 1e-9) return [poly]; const n = mul(x, 1 / l); walls.push([o, dot(sub(mid, o), n) < 0 ? mul(n, -1) : n]); }
  let rest = poly; for (const [o, n] of walls) { rest = clip(rest, o, n, 0); if (rest.length < 3) return [poly]; } if (size(rest, u) < 1e-5) return [poly];
  const c = mul(rest.reduce((s, v) => add(s, v.p), [0, 0, 0]), 1 / rest.length); if (dot(sub(H.a, c), H.f) / dot(H.f, u) > CAVE) return [poly]; // (a bridge, or the roof of a cave)
  const out = []; rest = poly; for (const [o, n] of walls) { const q = clip(rest, o, mul(n, -1), 0); if (q.length > 2 && size(q, u) > 1e-6) out.push(q); rest = clip(rest, o, n, 0); if (rest.length < 3) break; } return out;
}
const LAP = 0.04, LIFT = 0.012; // it reaches so far under what it meets, and lies so high
// The pieces it is cut into meet without a gap only if both have the same corners along the edge they share. Where one has a corner in the middle of
// the other's edge, rounding leaves pinholes that show as a dotted crack: so the other gets that corner too. Then they are drawn
const SAME = 0.0015, BOX = 0.5;
function sew(faces) {
  const grid = new Map(), cell = (x, y, z) => (x + 4096) * 67108864 + (y + 4096) * 8192 + z + 4096, fl = (v) => Math.floor(v / BOX);
  for (const { face } of faces) for (const v of face) { let hit = null; for (let x = fl(v.p[0] - SAME); x <= fl(v.p[0] + SAME) && !hit; x++) for (let y = fl(v.p[1] - SAME); y <= fl(v.p[1] + SAME) && !hit; y++) for (let z = fl(v.p[2] - SAME); z <= fl(v.p[2] + SAME) && !hit; z++) hit = grid.get(cell(x, y, z))?.find((q) => Math.abs(q[0] - v.p[0]) < SAME && Math.abs(q[1] - v.p[1]) < SAME && Math.abs(q[2] - v.p[2]) < SAME); if (hit) v.p = hit; else { const k = cell(fl(v.p[0]), fl(v.p[1]), fl(v.p[2])), l = grid.get(k); if (l) l.push(v.p); else grid.set(k, [v.p]); } }
  const ease = (v, w, t, p) => { const m = (a, b) => a.map((q, i) => q + (b[i] - q) * t); return { p, n: norm(m(v.n, w.n)), a: m(v.a, w.a), b: [v.b[0] + (w.b[0] - v.b[0]) * t, v.b[1], v.b[2], v.b[3]], k: m(v.k, w.k), dash: v.dash + (w.dash - v.dash) * t }; };
  for (const { d, face, u } of faces) {
    const ring = face.filter((v, i) => v.p !== face[(i + 1) % face.length].p); if (ring.length < 3) continue; const out = [], split = [];
    ring.forEach((v, i) => { const w = ring[(i + 1) % ring.length], a = v.p, e = sub(w.p, a), l2 = dot(e, e), on = []; out.push(v);
      // (along the edge, cell by cell)
      const n = Math.max(1, Math.ceil(Math.sqrt(l2) / BOX * 2)), been = new Set(); for (let q = 0; q < n; q++) { const c = add(a, mul(e, q / n)), f = add(a, mul(e, (q + 1) / n)), lo = (i) => fl(Math.min(c[i], f[i]) - SAME), hi = (i) => fl(Math.max(c[i], f[i]) + SAME); for (let x = lo(0); x <= hi(0); x++) for (let y = lo(1); y <= hi(1); y++) for (let z = lo(2); z <= hi(2); z++) { const k = cell(x, y, z); if (been.has(k)) continue; been.add(k); for (const g of grid.get(k) || []) { if (g === a || g === w.p) continue; const gx = g[0] - a[0], gy = g[1] - a[1], gz = g[2] - a[2], t = (gx * e[0] + gy * e[1] + gz * e[2]) / l2; if (t <= 0 || t >= 1) continue; const ox = gx - e[0] * t, oy = gy - e[1] * t, oz = gz - e[2] * t; if (ox * ox + oy * oy + oz * oz < SAME * SAME) on.push([t, g]); } } }
      split.push(on.length > 0); for (const [t, g] of on.sort((p, q) => p[0] - q[0])) out.push(ease(v, w, t, g)); });
    // (from a corner with no new ones beside it, else from its middle: no triangle may come out flat)
    const at = (i) => out[(i + out.length) % out.length].p, flat = (x, y, z) => len(cross(sub(y, x), sub(z, x))) < 1e-6, c = ring.findIndex((v, i) => { if (split[i] || split[(i + ring.length - 1) % ring.length]) return false; const o = out.indexOf(v); return !flat(at(o), at(o + 1), at(o + 2)) && !flat(at(o), at(o - 1), at(o - 2)); }), ids = out.map((v) => d.put(v.p, v.n, v.a, v.b, v));
    if (c >= 0) { const o = out.indexOf(ring[c]); for (let k = 2; k < ids.length; k++) d.tri(ids[o], ids[(o + k - 1) % ids.length], ids[(o + k) % ids.length], u); continue; }
    const sum = (f) => ring.reduce((s, v) => s.map((q, i) => q + f(v)[i] / ring.length), f(ring[0]).map(() => 0)), one = (f) => ring.reduce((s, v) => s + f(v) / ring.length, 0), m = d.put(sum((v) => v.p), norm(sum((v) => v.n)), sum((v) => v.a), [one((v) => v.b[0]), ring[0].b[1], TOP, 0], { k: sum((v) => v.k), dash: one((v) => v.dash) });
    for (let k = 0; k < ids.length; k++) d.tri(m, ids[k], ids[(k + 1) % ids.length], u);
  }
}
// Is there road at this place?
function covers(faces) {
  const cells = new Map(), key = (x, y, z) => x + ',' + y + ',' + z, fl = Math.floor; for (const f of faces) { const lo = [0, 1, 2].map((k) => fl(Math.min(...f.face.map((v) => v.p[k])) - 0.06)), hi = [0, 1, 2].map((k) => fl(Math.max(...f.face.map((v) => v.p[k])) + 0.06)); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z), l = cells.get(k); if (l) l.push(f); else cells.set(k, [f]); } }
  return (p, u) => (cells.get(key(...p.map(fl))) || []).some(({ face }) => { let side = 0; for (let i = 0; i < face.length; i++) { const a = face[i].p, x = dot(cross(sub(face[(i + 1) % face.length].p, a), sub(p, a)), u); if (Math.abs(x) < 1e-9) continue; if (side && Math.sign(x) !== side) return false; side = Math.sign(x); } if (!side) return false; const a = face[0].p; let n = [0, 0, 0]; for (let i = 2; i < face.length; i++) n = add(n, cross(sub(face[i - 1].p, a), sub(face[i].p, a))); const q = dot(n, u); return Math.abs(q) > 1e-9 && Math.abs(dot(sub(a, p), n) / q) < 0.05; });
}
export function carpetPieces(line, ground, { kerbs = 'none' } = {}) {
  const out = new Map(), A = line.at, mark = marksOf(line, kerbs), rows = A.map((q) => (q.empty && !q.gone ? null : ground.across(q))), leans = A.some((q) => !q.gone && q.u[1] < 0.985), high = THICK[line.look] * (leans ? THIN : 1), solids = [], faces = [], rims = new Map(); let block = null, from = 0;
  // (beside a sudden change of width the line has stretches only millimetres long, too thin to sew: those overlap a hair, as do the two sides of the change itself)
  const short = (i) => !A[i] || !A[i + 1] || A[i + 1].s - A[i].s < 0.03, twin = (i) => (short(i - 1) || short(i) ? 0.002 : 0);
  for (let i = 0; i + 1 < A.length; i++) {
    let a = A[i], b = A[i + 1]; if (b.s - a.s < 1e-6 || a.gone && b.gone || !a.gone && a.empty || !b.gone && b.empty) continue; const ra = rows[i], rb = rows[i + 1], one = a.gone ? b : b.gone ? a : null;
    const lo = [one ? one.lo : a.lo, one ? one.lo : b.lo], hi = [one ? one.hi : a.hi, one ? one.hi : b.hi], cl = (one || a).cutLo || (one || b).cutLo, ch = (one || a).cutHi || (one || b).cutHi, u = norm(add(a.u, b.u)), away = b.gone ? a : a.gone ? b : null;
    const P = (q, x) => add(q.p, mul(q.l, x)), side = (x, k) => { const p = P(a, x[0]), r = P(b, x[1]), d = sub(r, p); if (len(d) < 1e-3 || !(a.tip || b.tip) && dot(d, a.t) + dot(d, b.t) < (len(d) < 0.25 ? len(d) : 0)) return [p, mul(norm(add(a.l, b.l)), -k)]; let n = norm(cross(u, d)); if (dot(n, a.l) * k > 0) n = mul(n, -1); return [p, n]; }, [pl, nl] = side(lo, -1), [ph, nh] = side(hi, 1);
    // the land close to here
    const stamp = ++ground.mark, list = []; for (const [q, r, x0, x1] of [[a, ra, lo[0], hi[0]], [b, rb, lo[1], hi[1]]]) { const use = r || ra || rb, n = Math.max(1, Math.ceil((x1 - x0) / 0.9)); for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, y = height(use, x); if (y === undefined) continue; const h = r ? y : y + dot(sub((away || q).p, q.p), q.u), c = add(P(q, x), mul(q.u, h));
      for (const [dx, dy, dz] of NEAR) { const l = ground.cells.get(key(at(c[0] + dx), at(c[1] + dy), at(c[2] + dz))); if (l) for (const T of l) if (T.seen !== stamp) { T.seen = stamp; list.push(T); } } } }
    const ma = mark(a), mb = mark(b), cuts = [];
    // where the layer's surface breaks: along its rounded edge, up and down its kerbs, and beside a shoulder
    if (high) for (const k of [1, -1]) { if (k > 0 ? ch : cl) continue; const E = k > 0 ? hi : lo, kw = [ma.k[k > 0 ? 1 : 3], mb.k[k > 0 ? 1 : 3]], at = (f) => cuts.push(side([E[0] - k * f(0), E[1] - k * f(1)], k)); for (const d of BEVEL) at((i) => tipIn(i ? b : a, d)); if (kw[0] || kw[1]) { at((i) => Math.max(BEVEL[1], kw[i] * 0.16)); at((i) => Math.max(BEVEL[1], kw[i])); } const w = ma.e < 0.2 && ma.from >= 0 ? ma : mb.e < 0.2 && mb.from >= 0 ? mb : null; if (w) cuts.push(side([k * w.from, k * w.from], k)); }
    if (high && (!block || a.s - from > 7 || line.look !== block.look)) { solids.push(block = []); block.look = line.look; from = a.s; }
    // how high it lies there, and how far its edge is rounded over (0..1)
    const layer = (x, t) => { if (!high) return [0, 0, 0]; const k = (p, q) => p + (q - p) * t, right = k(lo[0], lo[1]), left = k(hi[0], hi[1]), h = a.h + (b.h - a.h) * t, w = ma.from >= 0 ? ma.from : mb.from, e = k(ma.e, mb.e), tip = a.tip || b.tip; let d = Math.min(cl ? 9 : x - right, ch ? 9 : left - x); if (tip) d = Math.min(d, tipEdge(tip.h, tip.deep, e, x)); else if (e < 40 && ma.from > -1.5) d = Math.min(d, Math.abs(x) > w ? e : Math.hypot(e, w - Math.abs(x)));
      const s = d <= 1e-4 ? 0 : d < BEVEL[0] ? d / BEVEL[0] * 0.62 : d < BEVEL[1] ? 0.62 + 0.38 * (d - BEVEL[0]) / (BEVEL[1] - BEVEL[0]) : 1, kw = x > 0 ? k(ma.k[1], mb.k[1]) : k(ma.k[3], mb.k[3]), kd = x > 0 ? left - x : x - right; return [s * high - (1 - s) * DOWN * (leans ? 0.4 : 1) + (kw > 0.05 ? kerbLift(kd / kw) * Math.min(1, high / 0.09) * s : 0), 1 - s, high + (kw > 0.05 ? kerbLift(kd / kw) * Math.min(1, high / 0.09) : 0)]; };
    const past = (T, o, n, s) => { const x = n[0], y = n[1], z = n[2], w = o[0] * x + o[1] * y + o[2] * z - s; return T.a[0] * x + T.a[1] * y + T.a[2] * z < w && T.b[0] * x + T.b[1] * y + T.b[2] * z < w && T.c[0] * x + T.c[1] * y + T.c[2] * z < w; }, back = mul(b.t, -1); // (most of the land close by is not under this stretch: that is seen at once)
    let tall = null; for (const T of list) {
      if (dot(T.f, u) < STEEP || past(T, a.p, a.t, 0.002) || past(T, b.p, back, 0.002) || past(T, pl, nl, LAP) || past(T, ph, nh, LAP)) continue; let poly = [{ p: T.a, n: T.na }, { p: T.b, n: T.nb }, { p: T.c, n: T.nc }];
      for (const [o, n, s] of [[a.p, a.t, twin(i)], [b.p, mul(b.t, -1), twin(i + 1)], [pl, nl, cl ? LAP : 0], [ph, nh, ch ? LAP : 0]]) { poly = clip(poly, o, n, s); if (poly.length < 3) break; } if (poly.length < 3) continue;
      // is this the land the road lies on, and not a cave under it or a bridge over it?
      const L = (v) => { const da = dot(sub(v, a.p), a.t), db = dot(sub(v, b.p), b.t), t = da - db > 1e-9 ? clamp(da / (da - db), 0, 1) : 0; return { t, x: dot(sub(v, mix(a.p, b.p, t)), norm(mix(a.l, b.l, t))) }; };
      const lies = (c) => { const m = L(c), ya = height(ra, m.x), yb = height(rb, m.x); if (ya === undefined && yb === undefined) return false; const pa = ya === undefined ? null : add(P(a, m.x), mul(a.u, ya)), pb = yb === undefined ? null : add(P(b, m.x), mul(b.u, yb)), e = pa && pb ? mix(pa, pb, m.t) : pa || pb;
        return Math.abs(dot(sub(c, e), u)) <= 0.3 + 1.1 * Math.max(rough(ra, m.x), rough(rb, m.x), pa && pb ? Math.abs(dot(sub(pa, pb), u)) : 0.6); }, middle = (p) => mul(p.reduce((s, v) => add(s, v.p), [0, 0, 0]), 1 / p.length);
      // (a wide piece of land may run on under a hill: then it is taken apart, until each part lies either under it or beside it)
      const parts = [], sort = (p, deep) => { const c = middle(p), yes = lies(c); let lo = 0, hi = 0, mixed = false; for (const v of p) { const x = dot(sub(v.p, c), a.l); if (x < lo) lo = x; if (x > hi) hi = x; } if (hi - lo > 0.6 && deep) for (const v of p) if (lies(mix(v.p, c, 0.02)) !== yes) { mixed = true; break; } if (!mixed) { if (yes) parts.push(p); return; } const o = add(c, mul(a.l, (lo + hi) / 2)); for (const n of [a.l, mul(a.l, -1)]) { const q = clip(p, o, n, 0); if (q.length > 2) sort(q, deep - 1); } };
      sort(poly, 6); if (!parts.length) continue;
      // (and where it goes in under other land it ends there: a sheet left running on below would peep out past the road's side)
      let open = parts; const over = [], [x0, x1, z0, z1, y0] = span(parts.flat(), a, u); tall ||= list.filter((H) => dot(H.f, u) >= STEEP).map((H) => [H, span([{ p: H.a }, { p: H.b }, { p: H.c }], a, u)]); for (const [H, k] of tall) if (H !== T && k[0] < x1 && k[1] > x0 && k[2] < z1 && k[3] > z0 && k[5] > y0 + UNDER) { let up = 0, down = 0; for (const p of parts) for (const v of p) { const d = dot(sub(H.a, v.p), H.f); if (d > UNDER) down++; else up++; } if (down) over.push([H, up]); }
      over.sort((p, q) => !!q[1] - !!p[1]); for (const [H] of over) open = open.flatMap((p) => without(p, H, u));
      if (!open.length) continue;
      let d = out.get(T.owner); if (!d) out.set(T.owner, d = new Drawer());
      let polys = open; for (const [o, n] of cuts) polys = polys.flatMap((p) => { let more = 0, less = 0; for (const v of p) { const x = dot(sub(v.p, o), n); if (x > 1e-5) more++; else if (x < -1e-5) less++; } if (!more || !less) return [p]; return [clip(p, o, n, 0), clip(p, o, mul(n, -1), 0)].filter((q) => q.length > 2); });
      for (const part of polys) {
        const tops = [], face = part.map((v) => { const { t, x } = L(v.p), h = a.h + (b.h - a.h) * t, k = (p, q) => p + (q - p) * t, [y, r, flat] = layer(x, t), n = r ? norm(add(norm(v.n), mul(mix(a.l, b.l, t), Math.sign(x) * r * 1.3))) : norm(v.n), cut = Math.max(cl ? clamp(1 - (x - k(lo[0], lo[1])) / 1.5, 0, 1) : 0, ch ? clamp(1 - (k(hi[0], hi[1]) - x) / 1.5, 0, 1) : 0), p = add(v.p, mul(t < 1e-5 ? a.u : t > 1 - 1e-5 ? b.u : norm(mix(a.u, b.u, t)), LIFT + y)); const firm = high ? add(p, mul(u, flat - y)) : null; tops.push({ p, firm, under: firm && sub(firm, mul(u, 0.4)), y, x, h, s: k(ma.along, mb.along) });
          return { p, n, a: [x, h, k(ma.along, mb.along), Math.max(cut, k(ma.j, mb.j))], b: [k(ma.e, mb.e), ma.e < 90 ? ma.from : mb.from, TOP, 0], k: ma.k.map((q, i) => k(q, mb.k[i])), dash: k(ma.dash, mb.dash) }; });
        faces.push({ d, face, u }); if (high) for (let k = 2; k < tops.length; k++) block.push([tops[0].firm, tops[k - 1].firm, tops[k].firm], [tops[0].under, tops[k - 1].under, tops[k].under]);
        if (high) tops.forEach((v, k) => { const w = tops[(k + 1) % tops.length], id = (p) => p.map((c) => Math.round(c * 500)).join(), A1 = id(v.p), B1 = id(w.p); if (A1 === B1) return; if ([a, b].some((q) => Math.abs(dot(sub(v.p, q.p), q.t)) < 0.006 && Math.abs(dot(sub(w.p, q.p), q.t)) < 0.006)) return; const one = A1 < B1 ? A1 + '|' + B1 : B1 + '|' + A1; if (rims.has(one)) rims.delete(one); else rims.set(one, { v, w, d, c: tops[(k + 2) % tops.length].p, u }); });
      }
    }
  }
  sew(faces);
  // where the land ends, the layer shows its side
  const on = rims.size ? covers(faces) : null;
  for (const { v, w, d, c, u } of rims.values()) { if (v.y < 0.01 && w.y < 0.01) continue; const e = sub(w.p, v.p), n = norm(cross(e, u)), o = dot(n, sub(c, v.p)) > 0 ? mul(n, -1) : n; if (on(add(mix(v.p, w.p, 0.5), mul(o, 0.006)), u)) continue; // (the road goes on there)
    const i = [[v, 0], [w, 0], [w, 1], [v, 1]].map(([q, k]) => d.put(sub(q.p, mul(u, 0.012 + k * (high + 0.05))), o, [q.x, q.h, q.s, 0], [99, -1, SIDE, k * high])); d.tri(i[0], i[1], i[2]); d.tri(i[0], i[2], i[3]); }
  const pieces = [...out].filter(([, d]) => d.i.length).map(([owner, drawer]) => ({ owner, drawer })); pieces.solids = leans ? [] : solids.filter((s) => s.length); return pieces;
}
const NEAR = [[0, 0, 0], [0.7, 0, 0], [-0.7, 0, 0], [0, 0, 0.7], [0, 0, -0.7], [0, 0.6, 0], [0, -0.6, 0]];
