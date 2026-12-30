// A road that is a carpet: laid over the land and following it. It is cut out of the land's own drawn surface, triangle by triangle, so it
// can't float over it, sink into it or be steeper than it, and Lad and karts simply stand on the land.
//
//   groundUnder(roots, lines, { upAt }) -> Ground    roots: [{ owner, object }], what there is to lie on, with everything where it stands
//     ground.seat(p) -> { p, u } | null      the land there, nearest to where the road was drawn. null: there is none
//   carpetPieces(line, ground) -> [{ owner, ...drawer }]   the picture, in as many parts as there are pieces of land under it (gfx/roadMesh.js Drawer)
//
// Where there is no land there is no road, and where the land is as steep as a cliff there is none either: it goes on at the top or the foot of it.
import * as THREE from 'three';
import { add, cross, dot, len, mul, norm, sub } from './road.js';
import { Drawer, TOP, bendOf, marksOf } from '../gfx/roadMesh.js';

const CELL = 4, REACH = 48, STEEP = 0.42, ROOM = 1.5; // metres; how far up and down it looks for land; the least a face looks up; what must be free over it
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const key = (x, y, z) => ((x + 4096) * 8192 + (y + 4096)) * 8192 + z + 4096, at = (v) => Math.floor(v / CELL), UP = [0, 1, 0];
const skipped = (o) => o.name === 'grass-blades' || /^road/.test(o.material?.name || '') || o.isInstancedMesh || o.isSkinnedMesh || o.userData.noCarpet || o.material?.transparent && o.material.opacity < 0.95 && !o.material.userData?.terrain;

export class Ground {
  constructor(upAt) { this.upAt = upAt || (() => UP); this.cells = new Map(); this.zone = new Set(); this.box = new THREE.Box3(); this.mark = 0; this.count = 0; }
  // the part of the level that a road could need: over and under it
  near(line) { for (const q of line.at) { const u = this.upAt(q.p), l = norm(cross(u, Math.abs(dot(q.t, u)) > 0.99 ? [1, 0, 0.01] : q.t)), w = q.h + 1.5; for (let a = -w; ; a = Math.min(w, a + 2.5)) { const p = add(q.p, mul(l, a)); for (let y = -REACH; y <= REACH; y += 2.5) { const c = add(p, mul(u, y)); this.zone.add(key(at(c[0]), at(c[1]), at(c[2]))); this.box.expandByPoint(_v.set(...c)); } if (a >= w) break; } } }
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
    const mark = ++this.mark, hits = []; let last = -1;
    const flat = u[1] > 0.99999; for (let y = -REACH; y <= REACH; y += flat ? CELL : 1.8) { const k = key(at(p[0] + u[0] * y), at(p[1] + u[1] * y), at(p[2] + u[2] * y)); if (k === last) continue; last = k; const l = this.cells.get(k); if (!l) continue;
      for (const T of l) { if (T.seen === mark) continue; T.seen = mark; const d = dot(T.f, u); if (Math.abs(d) < 0.02) continue; const y = dot(sub(T.a, p), T.f) / d, q = add(p, mul(u, y)); if (Math.abs(y) > REACH || !inside(T, q)) continue; hits.push({ y, up: d > 0, steep: d < STEEP, T }); } }
    hits.sort((a, b) => a.y - b.y); return hits.filter((h, i) => { if (!h.up || h.steep) return false; for (let j = i + 1; j < hits.length; j++) { const o = hits[j]; if (o.y - h.y < 0.01) { if (o.up) return false; continue; } return !(o.up ? true : o.y - h.y < ROOM); } return true; });
  }
  seat(p, near = p) { const u = this.upAt(p), want = dot(sub(near, p), u); let best = null; for (const h of this.tops(p, u)) if (!best || Math.abs(h.y - want) < Math.abs(best.y - want)) best = h; return best ? { p: add(p, mul(u, best.y)), u, n: best.T.f } : null; }
  // the heights across the road, from the middle outward: as far as the land goes on without a drop
  across(q) {
    const row = [], u = q.u; if (q.gone) return null; const n = Math.max(2, Math.ceil(q.h / 0.8)), step = q.h / n; row.step = step; row.n = n; row[n] = 0;
    for (const way of [1, -1]) { let y = 0; for (let i = 1; i <= n; i++) { const p = add(q.p, mul(q.l, way * i * step)); let best = null; for (const h of this.tops(p, u)) if (!best || Math.abs(h.y - y) < Math.abs(best - y)) best = h.y; if (best === null || Math.abs(best - y) > step * 1.6 + 0.2) break; row[n + way * i] = y = best; } } return row;
  }
}
const _v = new THREE.Vector3();
function inside(T, q) { const e = -1e-7 * 1; for (const [a, b] of [[T.a, T.b], [T.b, T.c], [T.c, T.a]]) if (dot(cross(sub(b, a), sub(q, a)), T.f) < e - 1e-6) return false; return true; }
const height = (row, u) => { if (!row) return undefined; const x = clamp(u / row.step + row.n, 0, row.n * 2), i = Math.floor(x), a = row[i], b = row[Math.min(row.n * 2, i + 1)]; return a === undefined ? b : b === undefined ? a : a + (b - a) * (x - i); };
const rough = (row, u) => { if (!row) return 0; const i = clamp(Math.round(u / row.step + row.n), 0, row.n * 2), a = row[i] ?? 0; return Math.max(Math.abs((row[i - 1] ?? a) - a), Math.abs((row[i + 1] ?? a) - a)); };

export function groundUnder(roots, lines, { upAt } = {}) { const g = new Ground(upAt); for (const l of lines) g.near(l); for (const { owner, object } of roots) g.take(owner, object); return g; }

const clip = (poly, o, n, slack) => { const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = dot(sub(a.p, o), n) + slack, db = dot(sub(b.p, o), n) + slack; if (da >= 0) out.push(a); if (da >= 0 !== db >= 0) { const t = da / (da - db); out.push({ p: mix(a.p, b.p, t), n: mix(a.n, b.n, t) }); } } return out; };
const LAP = 0.04, LIFT = 0.012; // it reaches so far under what it meets, and lies so high
export function carpetPieces(line, ground, { kerbs = 'none' } = {}) {
  const out = new Map(), A = line.at, mark = marksOf(line), rows = A.map((q) => (q.empty && !q.gone ? null : ground.across(q))), bend = line.look === 'tarmac' && kerbs !== 'none' ? kerbs === 'all' ? () => 1 : bendOf(line) : null;
  for (let i = 0; i + 1 < A.length; i++) {
    let a = A[i], b = A[i + 1]; if (b.s - a.s < 1e-6 || a.gone && b.gone || !a.gone && a.empty || !b.gone && b.empty) continue; const ra = rows[i], rb = rows[i + 1], one = a.gone ? b : b.gone ? a : null;
    const lo = [one ? one.lo : a.lo, one ? one.lo : b.lo], hi = [one ? one.hi : a.hi, one ? one.hi : b.hi], cl = (one || a).cutLo || (one || b).cutLo, ch = (one || a).cutHi || (one || b).cutHi, u = norm(add(a.u, b.u)), away = b.gone ? a : a.gone ? b : null;
    const P = (q, x) => add(q.p, mul(q.l, x)), side = (x, k) => { const p = P(a, x[0]), r = P(b, x[1]), d = sub(r, p); if (len(d) < 1e-3 || dot(d, a.t) + dot(d, b.t) < (len(d) < 0.25 ? len(d) : 0)) return [p, mul(norm(add(a.l, b.l)), -k)]; let n = norm(cross(u, d)); if (dot(n, a.l) * k > 0) n = mul(n, -1); return [p, n]; }, [pl, nl] = side(lo, -1), [ph, nh] = side(hi, 1);
    // the land close to here
    const stamp = ++ground.mark, list = []; for (const [q, r, x0, x1] of [[a, ra, lo[0], hi[0]], [b, rb, lo[1], hi[1]]]) { const use = r || ra || rb, n = Math.max(1, Math.ceil((x1 - x0) / 0.9)); for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, y = height(use, x); if (y === undefined) continue; const h = r ? y : y + dot(sub((away || q).p, q.p), q.u), c = add(P(q, x), mul(q.u, h));
      for (const [dx, dy, dz] of NEAR) { const l = ground.cells.get(key(at(c[0] + dx), at(c[1] + dy), at(c[2] + dz))); if (l) for (const T of l) if (T.seen !== stamp) { T.seen = stamp; list.push(T); } } } }
    let ma = null, mb = null; const kerb = bend ? Math.min(1, clamp((bend((a.s + b.s) / 2) - 0.02) / 0.05, 0, 1)) : 0;
    for (const T of list) {
      if (dot(T.f, u) < STEEP) continue; let poly = [{ p: T.a, n: T.na }, { p: T.b, n: T.nb }, { p: T.c, n: T.nc }];
      for (const [o, n, s] of [[a.p, a.t, 0.002], [b.p, mul(b.t, -1), 0.002], [pl, nl, cl ? LAP : 0], [ph, nh, ch ? LAP : 0]]) { poly = clip(poly, o, n, s); if (poly.length < 3) break; } if (poly.length < 3) continue;
      // is this the land the road lies on, and not a cave under it or a bridge over it?
      const c = mul(poly.reduce((s, v) => add(s, v.p), [0, 0, 0]), 1 / poly.length), L = (v) => { const da = dot(sub(v, a.p), a.t), db = dot(sub(v, b.p), b.t), t = da - db > 1e-9 ? clamp(da / (da - db), 0, 1) : 0; return { t, x: dot(sub(v, mix(a.p, b.p, t)), norm(mix(a.l, b.l, t))) }; }, m = L(c);
      const ya = height(ra, m.x), yb = height(rb, m.x); if (ya === undefined && yb === undefined) continue; const pa = ya === undefined ? null : add(P(a, m.x), mul(a.u, ya)), pb = yb === undefined ? null : add(P(b, m.x), mul(b.u, yb)), e = pa && pb ? mix(pa, pb, m.t) : pa || pb;
      if (Math.abs(dot(sub(c, e), u)) > 0.3 + 0.8 * Math.max(rough(ra, m.x), rough(rb, m.x), pa && pb ? Math.abs(dot(sub(pa, pb), u)) : 0.6)) continue;
      ma ||= mark(a); mb ||= mark(b); let d = out.get(T.owner); if (!d) out.set(T.owner, d = new Drawer());
      const ids = poly.map((v) => { const { t, x } = L(v.p), h = a.h + (b.h - a.h) * t, n = norm(v.n), k = (p, q) => p + (q - p) * t, cut = Math.max(cl ? clamp(1 - (x - k(lo[0], lo[1])) / 1.5, 0, 1) : 0, ch ? clamp(1 - (k(hi[0], hi[1]) - x) / 1.5, 0, 1) : 0); return d.put(add(v.p, mul(u, LIFT)), n, [x, h, k(ma.along, mb.along), Math.max(cut, k(ma.j, mb.j))], [k(ma.e, mb.e), ma.e < 90 ? ma.from : mb.from, TOP, kerb]); });
      for (let k = 2; k < ids.length; k++) d.tri(ids[0], ids[k - 1], ids[k]);
    }
  }
  return [...out].filter(([, d]) => d.i.length).map(([owner, drawer]) => ({ owner, drawer }));
}
const NEAR = [[0, 0, 0], [0.7, 0, 0], [-0.7, 0, 0], [0, 0, 0.7], [0, 0, -0.7], [0, 0.6, 0], [0, -0.6, 0]];
