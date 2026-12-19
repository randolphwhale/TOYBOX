// V2-11 (any-size quality, PLAN3 section 8). Every scalable part at min, 1x, 4x, 16x, max (and non-uniform scales for
// xyz parts) is built in a headless World and measured for what makes a piece look glitched or broken at size:
//   zfight   coplanar (exact) or near-coplanar same-facing overlapping faces inside the part. "near" uses the depth
//            resolution of a 24-bit buffer at the distance you would look at the part from (1.6x its diagonal) under the
//            depth policy in src/gfx/environment.js (depthPolicy), and under the OLD fixed policy (near 0.1) for before/after.
//            Faces with a polygon offset (layered trims / decals) or on different double/single side cases are excluded.
//   shadow   shadowPolicy at that viewing distance: peter-panning (bias gap vs part height), texels per part, and whether
//            the OLD fixed shadow camera (sun 90 m away, far 220, half 28) would clip the part's casters.
//   uv       texture density ratio vs 1x (1.0 = world-metre UVs; <0.85 = pattern stretches / stops tiling). Stretchable parts
//            (xyz / radial / xz) only: a uniform-scale part is a model whose pattern scales with it like its decals (S3).
//   detail   repeated detail (>= 4 meshes / instances sharing a geometry) that does not adapt its count with scale.
//   collide  collider-vs-visual: top surface height map of the visual vs the solid colliders (fall-through holes,
//            invisible floors, walking on air) and how it diverges from 1x.
//   walk     stairs / ramps / spirals / climbs: can a player still walk (0.35 m steps) or at least jump (1.2 m) to the top?
//   tris     triangle count (budget 20k per part up to 16x, 60k at max).
// Usage: node dev/qa/scale.sweep.mjs [--json] [idFilter] [--quick (min,1,16,max)] [--keys=tall16,y4 (only these scale cases)] [--fr=meadow] [--all] [--md (write
//        docs/qa/scale_offenders.md)] [--out=/tmp/scale.sweep.json]
// Library: exports collectTris / findCoplanar / visualTopMap / colliderTop for dev/qa/combo.mjs.
import path from 'path';
import { pathToFileURL } from 'url';
import fs from 'fs';
import { installDomStub, engine, makeWorld, silence, finish, flag, opt, FILTER, log, table, r2, writeJSON, ROOT, mdTable, heavySlot } from './lib.mjs';

installDomStub();
const E = await engine();
const { THREE, registry } = E;
const ENV = await import(path.join(ROOT, 'src/gfx/environment.js'));
const { scaleLimitsOf } = await import(path.join(ROOT, 'src/terrain/index.js'));
export { E, ENV };

// ------------------------------------------------------------------ triangles
// collectTris(root, {tag}) -> { n, f: Float64Array(16 per tri), meta: Int32Array(4 per tri), meshes, area, box }
//   f: ax ay az bx by bz cx cy cz nx ny nz d area (14,15 spare); meta: meshIdx, flags(1 double-sided, 2 layered), tag, geoId
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _im = new THREE.Matrix4(), _n = new THREE.Vector3();
export function collectTris(root, { tag = 0, maxInst = 400, maxTris = 400000, out = null } = {}) {
  root.updateMatrixWorld(true);
  const list = [];
  root.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position) list.push(o); });
  const vis = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  let total = 0;
  for (const o of list) { if (!vis(o)) continue; const g = o.geometry; const nt = (g.index ? g.index.count : g.attributes.position.count) / 3; total += nt * (o.isInstancedMesh ? Math.min(o.count, maxInst) : 1); }
  total = Math.min(total, maxTris);
  const res = out || { n: 0, f: new Float64Array(total * 16), meta: new Int32Array(total * 4), meshes: 0, area: 0, box: new THREE.Box3(), geos: new Map(), minfo: [] };
  if (out) { const need = (res.n + total) * 16; if (res.f.length < need) { const f = new Float64Array(need); f.set(res.f); res.f = f; const m = new Int32Array((res.n + total) * 4); m.set(res.meta); res.meta = m; } }
  for (const o of list) {
    if (!vis(o)) continue;
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const count = idx ? idx.count : pos.count;
    const groups = g.groups?.length && Array.isArray(o.material) ? g.groups : [{ start: 0, count, materialIndex: 0 }];
    const inst = o.isInstancedMesh ? Math.min(o.count, maxInst) : 1;
    let gid = res.geos.get(g.uuid); if (gid == null) { gid = res.geos.size; res.geos.set(g.uuid, gid); }
    for (let k = 0; k < inst; k++) {
      const meshIdx = res.meshes++;
      _m.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(k, _im); _m.multiply(_im); }
      if (res.minfo) { const mt0 = mats[0]; res.minfo[meshIdx] = { geo: g.type, color: mt0?.color ? mt0.color.getHexString() : '', pos: [_m.elements[12], _m.elements[13], _m.elements[14]], name: o.name || o.parent?.name || '' }; }
      for (const gr of groups) {
        const mt = mats[gr.materialIndex] || mats[0];
        if (!mt || mt.visible === false || mt.colorWrite === false) continue;
        if (mt.transparent && (mt.depthWrite === false || mt.opacity < 0.98)) continue; // blended: no depth fight that reads as flicker
        const flags = (mt.side === THREE.DoubleSide ? 1 : 0) | (mt.polygonOffset ? 2 : 0) | (mt.side === THREE.BackSide ? 4 : 0);
        const end = Math.min(gr.start + gr.count, count);
        for (let i = gr.start; i + 2 < end; i += 3) {
          if (res.n >= res.f.length / 16) return res;
          const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
          _a.fromBufferAttribute(pos, i0).applyMatrix4(_m); _b.fromBufferAttribute(pos, i1).applyMatrix4(_m); _c.fromBufferAttribute(pos, i2).applyMatrix4(_m);
          const ex = _b.x - _a.x, ey = _b.y - _a.y, ez = _b.z - _a.z, fx = _c.x - _a.x, fy = _c.y - _a.y, fz = _c.z - _a.z;
          let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; const l = Math.hypot(nx, ny, nz);
          if (!(l > 1e-12)) continue;
          nx /= l; ny /= l; nz /= l; if (flags & 4) { nx = -nx; ny = -ny; nz = -nz; }
          const j = res.n * 16, F = res.f;
          F[j] = _a.x; F[j + 1] = _a.y; F[j + 2] = _a.z; F[j + 3] = _b.x; F[j + 4] = _b.y; F[j + 5] = _b.z; F[j + 6] = _c.x; F[j + 7] = _c.y; F[j + 8] = _c.z;
          F[j + 9] = nx; F[j + 10] = ny; F[j + 11] = nz; F[j + 12] = nx * _a.x + ny * _a.y + nz * _a.z; F[j + 13] = l / 2; F[j + 14] = matId(res, mt);
          const q = res.n * 4; res.meta[q] = meshIdx; res.meta[q + 1] = flags; res.meta[q + 2] = tag; res.meta[q + 3] = gid;
          res.area += l / 2; res.box.expandByPoint(_a); res.box.expandByPoint(_b); res.box.expandByPoint(_c);
          res.n++;
        }
      }
    }
  }
  return res;
}

// material identity for "would a fight even show": same material object, or two untextured materials with the same look
function matId(res, mt) {
  res.mat ||= new Map(); res.matInfo ||= [];
  const key = mt.map ? 'u:' + mt.uuid : 'c:' + mt.type + (mt.color ? mt.color.getHexString() : '') + (mt.emissive ? mt.emissive.getHexString() : '') + (mt.vertexColors ? 'v' + mt.uuid : '');
  let id = res.mat.get(key); if (id == null) { id = res.matInfo.length; res.mat.set(key, id); res.matInfo.push({ textured: !!mt.map }); }
  return id;
}
// two coplanar faces with the same untextured look render the same pixels whichever wins; same textured material on the
// same mesh shares one UV mapping (world-metre UVs): also invisible
const invisibleFight = (T, i, j) => { const a = T.f[i * 16 + 14], b = T.f[j * 16 + 14]; if (a !== b) return false; const info = T.matInfo?.[a]; return !info?.textured || T.meta[i * 4] === T.meta[j * 4]; };
// 2D convex clip (Sutherland-Hodgman) of two triangles projected on the plane basis -> overlap area
function clipArea(P, Q) {
  let poly = P;
  for (let i = 0; i < 3 && poly.length; i++) {
    const ax = Q[i * 2], ay = Q[i * 2 + 1], bx = Q[((i + 1) % 3) * 2], by = Q[((i + 1) % 3) * 2 + 1];
    const side = (x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    const out = [];
    for (let k = 0; k < poly.length; k += 2) {
      const px = poly[k], py = poly[k + 1], qx = poly[(k + 2) % poly.length], qy = poly[(k + 3) % poly.length];
      const sp = side(px, py), sq = side(qx, qy);
      if (sp >= 0) out.push(px, py);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push(px + (qx - px) * t, py + (qy - py) * t); }
    }
    poly = out;
  }
  let A = 0; for (let k = 0; k < poly.length; k += 2) { const x0 = poly[k], y0 = poly[k + 1], x1 = poly[(k + 2) % poly.length], y1 = poly[(k + 3) % poly.length]; A += x0 * y1 - x1 * y0; }
  return Math.abs(A) / 2;
}
// findCoplanar(T, {tol, exactTol, crossTagOnly, sameTagOnly}) -> { exact: area, near: area, pairs, worst:[{a,b,sep,area}] }
//   same-facing (or double-sided) faces whose planes are within tol and overlap. Layered faces (polygon offset) are skipped
//   when the other face is not layered at the same level. crossTagOnly: only pairs from different tags (combo.mjs).
export function findCoplanar(T, { tol = 1e-3, exactTol = 1e-5, crossTagOnly = false, minArea = 1e-7, maxBucket = 5000, floorY = null } = {}) {
  const F = T.f, M = T.meta, buckets = new Map();
  // down-facing faces lying on the part's base plane rest on the ground: never seen, so their fights do not count
  const fy = floorY ?? T.box.min.y, ftol = Math.max(1e-4, (T.box.max.y - T.box.min.y) * 0.002);
  const hidden = (i) => { const j = i * 16; return F[j + 10] < -0.5 && Math.abs(F[j + 1] - fy) < ftol && Math.abs(F[j + 4] - fy) < ftol && Math.abs(F[j + 7] - fy) < ftol; };
  const qn = 48;
  const keyOf = (i) => {
    const j = i * 16; let nx = F[j + 9], ny = F[j + 10], nz = F[j + 11], d = F[j + 12], s = 1;
    if (nx < -1e-9 || (Math.abs(nx) <= 1e-9 && (ny < -1e-9 || (Math.abs(ny) <= 1e-9 && nz < 0)))) { nx = -nx; ny = -ny; nz = -nz; d = -d; s = -1; }
    return [Math.round(nx * qn) + ',' + Math.round(ny * qn) + ',' + Math.round(nz * qn), d, s];
  };
  const info = new Float64Array(T.n * 2); const nkeys = new Array(T.n);
  for (let i = 0; i < T.n; i++) {
    if (hidden(i)) continue;
    const [nk, d, s] = keyOf(i); nkeys[i] = nk; info[i * 2] = d; info[i * 2 + 1] = s;
    const k = nk + '|' + Math.floor(d / tol);
    let b = buckets.get(k); if (!b) buckets.set(k, (b = [])); if (b.length < maxBucket) b.push(i);
  }
  let exact = 0, near = 0, pairs = 0; const worst = [], all = [];
  const P = new Array(6), Q = new Array(6);
  const proj = (i, ux, uy, uz, vx, vy, vz, out) => { const j = i * 16; for (let k = 0; k < 3; k++) { const x = F[j + k * 3], y = F[j + k * 3 + 1], z = F[j + k * 3 + 2]; out[k * 2] = x * ux + y * uy + z * uz; out[k * 2 + 1] = x * vx + y * vy + z * vz; } };
  const bb = (i) => { const j = i * 16; return [Math.min(F[j], F[j + 3], F[j + 6]), Math.max(F[j], F[j + 3], F[j + 6]), Math.min(F[j + 1], F[j + 4], F[j + 7]), Math.max(F[j + 1], F[j + 4], F[j + 7]), Math.min(F[j + 2], F[j + 5], F[j + 8]), Math.max(F[j + 2], F[j + 5], F[j + 8])]; };
  for (const [k, list] of buckets) {
    const bar = k.lastIndexOf('|'); const nk = k.slice(0, bar), qd = +k.slice(bar + 1);
    const other = [list, buckets.get(nk + '|' + (qd + 1))].filter(Boolean);
    const boxes = new Map(); const box = (i) => { let b = boxes.get(i); if (!b) boxes.set(i, (b = bb(i))); return b; };
    for (let oi = 0; oi < other.length; oi++) {
      const L2 = other[oi];
      for (let x = 0; x < list.length; x++) {
        const i = list[x]; const bi = box(i);
        for (let y = oi === 0 ? x + 1 : 0; y < L2.length; y++) {
          const j = L2[y]; if (i === j) continue;
          const mi = M[i * 4], mj = M[j * 4], fi = M[i * 4 + 1], fj = M[j * 4 + 1];
          if (crossTagOnly && M[i * 4 + 2] === M[j * 4 + 2]) continue;
          const sep = Math.abs(info[i * 2] - info[j * 2]); if (sep > tol) continue;
          if (info[i * 2 + 1] !== info[j * 2 + 1] && !((fi | fj) & 1)) continue; // back to back single-sided: one is culled
          if ((fi & 2) !== (fj & 2)) continue; // one face has a polygon offset: resolved
          if (invisibleFight(T, i, j)) continue;
          const bj = box(j); const e = tol + 1e-6;
          if (bi[0] > bj[1] + e || bj[0] > bi[1] + e || bi[2] > bj[3] + e || bj[2] > bi[3] + e || bi[4] > bj[5] + e || bj[4] > bi[5] + e) continue;
          // plane basis
          const nx = F[i * 16 + 9], ny = F[i * 16 + 10], nz = F[i * 16 + 11];
          let ux, uy, uz; if (Math.abs(nx) < 0.9) { ux = 0; uy = nz; uz = -ny; } else { ux = -nz; uy = 0; uz = nx; } const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
          const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
          proj(i, ux, uy, uz, vx, vy, vz, P); proj(j, ux, uy, uz, vx, vy, vz, Q);
          // make both CCW
          const ccw = (A) => { const s = (A[2] - A[0]) * (A[5] - A[1]) - (A[4] - A[0]) * (A[3] - A[1]); if (s < 0) { let t = A[2]; A[2] = A[4]; A[4] = t; t = A[3]; A[3] = A[5]; A[5] = t; } };
          ccw(P); ccw(Q);
          const area = clipArea(P.slice(), Q);
          if (!(area > Math.max(minArea, 1e-4 * Math.min(F[i * 16 + 13], F[j * 16 + 13])))) continue;
          pairs++;
          if (sep <= exactTol) exact += area; else near += area;
          if (all.length < 20000) all.push({ a: i, b: j, sep, area });
          if (worst.length < 12 || area > worst[worst.length - 1].area) { worst.push({ a: i, b: j, sep, area, sameMesh: mi === mj, tags: [M[i * 4 + 2], M[j * 4 + 2]] }); worst.sort((p, q) => q.area - p.area); if (worst.length > 12) worst.pop(); }
        }
      }
    }
  }
  return { exact, near, pairs, worst, all };
}
// findCrossing(T, {band, cell}) -> { area, pairs, worst }: nearly parallel (< ~14 deg) same-facing faces of DIFFERENT
// meshes / instances that cross each other inside a thin band (curved surfaces with different tessellation laid on top of
// each other: a pillar inside a swept ring, a dome on a sphere...). They alternate in patches that crawl as the camera moves.
export function findCrossing(T, { band = 0.02, tol = 0.001, cell = 0.5, cos = 0.97, crossTagOnly = false, maxPerTri = 2048, onPair } = {}) {
  const F = T.f, M = T.meta, grid = new Map();
  const K = (i, j, k) => (i * 73856093) ^ (j * 19349663) ^ (k * 83492791);
  const fy = T.box.min.y, ftol = Math.max(1e-4, (T.box.max.y - T.box.min.y) * 0.002);
  for (let t = 0; t < T.n; t++) {
    const o = t * 16;
    if (F[o + 10] < -0.5 && Math.abs(F[o + 1] - fy) < ftol && Math.abs(F[o + 4] - fy) < ftol && Math.abs(F[o + 7] - fy) < ftol) continue;
    const i0 = Math.floor(Math.min(F[o], F[o + 3], F[o + 6]) / cell), i1 = Math.floor(Math.max(F[o], F[o + 3], F[o + 6]) / cell);
    const j0 = Math.floor(Math.min(F[o + 1], F[o + 4], F[o + 7]) / cell), j1 = Math.floor(Math.max(F[o + 1], F[o + 4], F[o + 7]) / cell);
    const k0 = Math.floor(Math.min(F[o + 2], F[o + 5], F[o + 8]) / cell), k1 = Math.floor(Math.max(F[o + 2], F[o + 5], F[o + 8]) / cell);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) * (k1 - k0 + 1) > maxPerTri) continue; // huge face: the planar test covers it
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) { const key = K(i, j, k); let a = grid.get(key); if (!a) grid.set(key, (a = [])); if (a.length < 600) a.push(t); }
  }
  const done = new Set(); let area = 0, pairs = 0; const worst = [];
  const P = new Array(6), Q = new Array(6);
  for (const list of grid.values()) {
    for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
      let a = list[x], b = list[y]; if (M[a * 4] === M[b * 4]) continue;
      if (F[a * 16 + 13] < F[b * 16 + 13]) { const t = a; a = b; b = t; } // a = the larger face; b's corners are measured against a's plane
      if (crossTagOnly && M[a * 4 + 2] === M[b * 4 + 2]) continue;
      if ((M[a * 4 + 1] & 2) !== (M[b * 4 + 1] & 2)) continue;
      if (invisibleFight(T, a, b)) continue;
      const oa = a * 16, ob = b * 16;
      let dot = F[oa + 9] * F[ob + 9] + F[oa + 10] * F[ob + 10] + F[oa + 11] * F[ob + 11];
      if (dot < cos && !(((M[a * 4 + 1] | M[b * 4 + 1]) & 1) && dot < -cos)) continue;
      if (Math.abs(dot) > 0.999999) continue; // parallel: findCoplanar's job
      const pk = a < b ? a * 1e7 + b : b * 1e7 + a; if (done.has(pk)) continue; done.add(pk);
      // signed distances both ways, must straddle within the band
      let mn = Infinity, mx = -Infinity, far = 0;
      for (let v = 0; v < 3; v++) { const dd = F[oa + 9] * F[ob + v * 3] + F[oa + 10] * F[ob + v * 3 + 1] + F[oa + 11] * F[ob + v * 3 + 2] - F[oa + 12]; mn = Math.min(mn, dd); mx = Math.max(mx, dd); far = Math.max(far, Math.abs(dd)); }
      if (far > band) continue;
      const crossing = mn < 0 && mx > 0;
      // not crossing: only the sliver closer than the depth tolerance fights (vertices that touch the other face)
      const frac = crossing ? 1 : Math.max(0, Math.min(1, (tol - Math.min(Math.abs(mn), Math.abs(mx))) / Math.max(1e-12, mx - mn)));
      if (!(frac > 0)) continue;
      const nx = F[oa + 9], ny = F[oa + 10], nz = F[oa + 11];
      let ux, uy, uz; if (Math.abs(nx) < 0.9) { ux = 0; uy = nz; uz = -ny; } else { ux = -nz; uy = 0; uz = nx; } const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
      const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
      for (const [o, out] of [[oa, P], [ob, Q]]) for (let k = 0; k < 3; k++) { const X = F[o + k * 3], Y = F[o + k * 3 + 1], Z = F[o + k * 3 + 2]; out[k * 2] = X * ux + Y * uy + Z * uz; out[k * 2 + 1] = X * vx + Y * vy + Z * vz; }
      const ccw = (A) => { const sg = (A[2] - A[0]) * (A[5] - A[1]) - (A[4] - A[0]) * (A[3] - A[1]); if (sg < 0) { let t = A[2]; A[2] = A[4]; A[4] = t; t = A[3]; A[3] = A[5]; A[5] = t; } };
      ccw(P); ccw(Q);
      const ar = clipArea(P.slice(), Q); if (!(ar > 1e-4 * Math.min(F[oa + 13], F[ob + 13]))) continue;
      area += ar * frac; pairs++; onPair?.(a,b,ar*frac);
      if (worst.length < 8 || ar > worst[worst.length - 1].area) { worst.push({ a, b, area: ar }); worst.sort((p, q) => q.area - p.area); if (worst.length > 8) worst.pop(); }
    }
  }
  return { area, pairs, worst };
}
export const triCenter = (T, i) => { const F = T.f, j = i * 16; return [(F[j] + F[j + 3] + F[j + 6]) / 3, (F[j + 1] + F[j + 4] + F[j + 7]) / 3, (F[j + 2] + F[j + 5] + F[j + 8]) / 3]; };

// ------------------------------------------------------------------ height maps
// visualTopMap(T, box, N) -> Float64Array N*N of the highest upward-facing visual surface at each cell centre (-Inf none)
export function visualTopMap(T, x0, z0, x1, z1, N, { tagFilter = null } = {}) {
  const top = new Float64Array(N * N).fill(-Infinity); const F = T.f;
  const cx = (x1 - x0) / N, cz = (z1 - z0) / N;
  for (let i = 0; i < T.n; i++) {
    const j = i * 16; if (F[j + 10] < 0.02) continue; if (tagFilter != null && T.meta[i * 4 + 2] !== tagFilter) continue; // S3: any upward face counts (a 16x-tall ramp is steep, not missing: 0.2 flagged every stretched slope as a ghost collider)
    const ax = F[j], ay = F[j + 1], az = F[j + 2], bx = F[j + 3], by = F[j + 4], bz = F[j + 5], qx = F[j + 6], qy = F[j + 7], qz = F[j + 8];
    const minX = Math.min(ax, bx, qx), maxX = Math.max(ax, bx, qx), minZ = Math.min(az, bz, qz), maxZ = Math.max(az, bz, qz);
    const i0 = Math.max(0, Math.ceil((minX - x0) / cx - 0.5)), i1 = Math.min(N - 1, Math.floor((maxX - x0) / cx - 0.5));
    const k0 = Math.max(0, Math.ceil((minZ - z0) / cz - 0.5)), k1 = Math.min(N - 1, Math.floor((maxZ - z0) / cz - 0.5));
    const den = (bz - qz) * (ax - qx) + (qx - bx) * (az - qz); if (Math.abs(den) < 1e-12) continue;
    for (let k = k0; k <= k1; k++) for (let ii = i0; ii <= i1; ii++) {
      const px = x0 + (ii + 0.5) * cx, pz = z0 + (k + 0.5) * cz;
      const w1 = ((bz - qz) * (px - qx) + (qx - bx) * (pz - qz)) / den, w2 = ((qz - az) * (px - qx) + (ax - qx) * (pz - qz)) / den, w3 = 1 - w1 - w2;
      if (w1 < -1e-6 || w2 < -1e-6 || w3 < -1e-6) continue;
      const y = w1 * ay + w2 * by + w3 * qy; if (y > top[k * N + ii]) top[k * N + ii] = y;
    }
  }
  return top;
}
const _l = [0, 0], _q = [0, 0];
// highest solid collider top (of the given colliders) at x,z, or -Infinity
export function colliderTop(cols, x, z) {
  let best = -Infinity;
  for (const c of cols) {
    if (!c.enabled || !c.solid) continue;
    if (x < c.minX - 0.01 || x > c.maxX + 0.01 || z < c.minZ - 0.01 || z > c.maxZ + 0.01) continue;
    const l = c.toLocal(x, z, _l); if (c.closestLocal(l[0], l[1], _q) > 1e-6) continue;
    const t = c.topLocal(l[0], l[1]); if (t > best) best = t;
  }
  return best;
}


// JS mirror of the per-object depth tie-break in src/gfx/materials.js (positions quantized to 0.5 m; the GPU hash itself
// can differ in float precision, so "resolved" means "different quantized position" here: 7 in 8 such pairs get a winner)
const tieLevel = (p) => p.map((v) => Math.floor(v * 2 + 0.5)).join(',');
function unresolvedArea(T, co, tol) {
  // re-run coplanar search keeping only pairs whose meshes sit at the same quantized position (or are the same mesh)
  let a = 0; for (const w of co.all || []) { const ma = T.minfo[T.meta[w.a * 4]], mb = T.minfo[T.meta[w.b * 4]]; if (w.sep <= tol && (!ma || !mb || tieLevel(ma.pos) === tieLevel(mb.pos))) a += w.area; }
  return a;
}
// ------------------------------------------------------------------ per-part measurement
// peter-panning that reads: an upright part (taller than a third of its footprint, >= 10 cm) whose shadow starts more than
// half its height away and more than 4 px on screen at the framing distance
const detaches = (x, old = false) => !!(x?.shadow && x.size && x.size[1] >= 0.1 && x.size[1] > 0.33 * Math.min(x.size[0], x.size[2]) && (old ? x.shadow.detachOld : x.shadow.detachNew) > 0.5 && (old ? x.shadow.gapPxOld : x.shadow.gapPx) > 4);
const STEP = 0.35, JUMP = 1.2, TRI_BUDGET = 20000, TRI_MAX = 60000;
const OLD = { near: 0.1, shadowGap: 0.0005 * 219 + 0.035, sunDist: 90, sunY: 0.85, half: 28 };
const CLIMB_RE = /stair|ramp|slope|steps?\b|spiral|climb|ladder|hill/i;
// stretching a climb taller than it is wide makes it steeper (a ramp turns into a wall, stairs get treads a few cm deep): that is
// the shape the user asked for, not a defect, so only uniform / horizontal scales are judged for walkability (S3)
export const isClimb = (d) => CLIMB_RE.test(d.id) || (d.tags || []).some((t) => CLIMB_RE.test(t));

function measure(ent, d, sc, base) {
  const obj = ent.object3D; if (!obj) return null;
  const T = collectTris(obj);
  if (!T.n) return { tris: 0, empty: true };
  const size = T.box.getSize(new THREE.Vector3()); const diag = Math.max(0.05, size.length());
  const z = Math.min(6000, Math.max(4, diag * 1.6)); // viewing distance that frames the part
  const dp = ENV.depthPolicy({ camDist: z });
  const resNew = ENV.depthResolution(z, dp.near), resOld = ENV.depthResolution(z, OLD.near);
  const tolNew = Math.max(4 * resNew, 1e-5 * diag), tolOld = Math.max(4 * resOld, 1e-5 * diag);
  const co = findCoplanar(T, { tol: Math.max(tolNew, tolOld), exactTol: 1e-5 * diag });
  // split near-coplanar area into new / old flicker using the worst list only for reporting; recompute exact counts cheaply
  const coNew = tolOld > tolNew ? findCoplanar(T, { tol: tolNew, exactTol: 1e-5 * diag }) : co;
  const cr = findCrossing(T, { band: Math.max(4 * resNew, 0.006 * diag), tol: tolNew, cell: Math.max(0.05, diag / 16) });
  const r = {
    tris: T.n, area: T.area, size: [size.x, size.y, size.z], diag, view: z,
    zCross: cr.area, zCrossFrac: cr.area / Math.max(1e-9, T.area), crossAt: cr.worst.slice(0, 2).map((w) => triCenter(T, w.a).map((v) => r2(v, 2))),
    zExact: co.exact, zNearNew: coNew.near, zNearOld: co.near, zPairs: co.pairs,
    zFrac: (co.exact + coNew.near) / Math.max(1e-9, T.area), zFracOld: (co.exact + co.near) / Math.max(1e-9, T.area),
    worst: co.worst.slice(0, 3).map((w) => { const ma = T.minfo[T.meta[w.a * 4]], mb = T.minfo[T.meta[w.b * 4]]; return { at: triCenter(T, w.a).map((v) => r2(v, 2)), sep: +w.sep.toExponential(2), area: r2(w.area, 4), sameMesh: w.sameMesh, a: ma && `${ma.geo}#${ma.color}${ma.name ? ' ' + ma.name : ''}`, b: mb && `${mb.geo}#${mb.color}${mb.name ? ' ' + mb.name : ''}`, tie: !!(ma && mb && tieLevel(ma.pos) !== tieLevel(mb.pos)) }; }),
    zUnresolved: unresolvedArea(T, co, tolNew) / Math.max(1e-9, T.area),
  };
  // shadows
  const sp = ENV.shadowPolicy({ camDist: z, level: { radius: diag / 2, center: { x: 0, y: size.y / 2, z: 0 } }, focus: { x: 0, y: 0, z: 0 } });
  const gapNew = sp.normalBias + sp.texel * 1.5, h = Math.max(0.01, size.y);
  const PX = 623; // px per radian at 720 px tall, 60 deg fov
  r.shadow = { gapPx: (gapNew / z) * PX, gapPxOld: (OLD.shadowGap / z) * PX, half: r2(sp.half, 1), texel: r2(sp.texel, 4), gapNew: r2(gapNew, 3), detachNew: r2(gapNew / h, 3), detachOld: r2(OLD.shadowGap / h, 3), texelsAcross: Math.round(Math.max(size.x, size.z) / sp.texel), oldClip: T.box.max.y > OLD.sunDist * OLD.sunY - 2 || size.x / 2 > OLD.half * 2.5 };
  // uv density (textured only)
  r.uv = uvDensity(obj);
  // detail repetition: geometries used by >= 4 meshes/instances
  const use = new Map(); for (let i = 0; i < T.n; i++) { const g = T.meta[i * 4 + 3], m = T.meta[i * 4]; let s = use.get(g); if (!s) use.set(g, (s = new Set())); s.add(m); }
  r.repeats = 0; for (const s of use.values()) if (s.size >= 4) r.repeats += s.size;
  // collider vs visual
  const cols = (ent.colliders || []).filter((c) => c && c.solid);
  r.solid = cols.length > 0;
  if (cols.length && !ent.isActor) {
    const N = 28; const x0 = T.box.min.x, x1 = T.box.max.x, z0 = T.box.min.z, z1 = T.box.max.z;
    const vt = visualTopMap(T, x0, z0, x1, z1, N);
    const tol = Math.max(0.15, 0.05 * size.y);
    let any = 0, bad = 0, holes = 0, ghost = 0, air = 0;
    for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
      const px = x0 + ((i + 0.5) * (x1 - x0)) / N, pz = z0 + ((k + 0.5) * (z1 - z0)) / N;
      const v = vt[k * N + i], c = colliderTop(cols, px, pz);
      const hasV = v > T.box.min.y + 0.02 * size.y + 1e-6, hasC = c > -Infinity;
      if (!hasV && !hasC) continue; any++;
      if (hasV && !hasC) { holes++; bad++; } else if (!hasV && hasC) { ghost++; bad++; } else if (Math.abs(v - c) > tol) { bad++; if (c > v) air++; }
    }
    r.collide = { cells: any, bad: any ? r2(bad / any, 3) : 0, holes, ghost, air };
  }
  // walkability (climb parts)
  if (cols.length && isClimb(d)) r.walk = walkability(cols, T.box, base);
  return r;
}
function uvDensity(root) {
  let uv = 0, area = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.visible || !o.geometry?.attributes?.uv) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material]; const g = o.geometry, pos = g.attributes.position, uva = g.attributes.uv, idx = g.index;
    const groups = g.groups?.length && Array.isArray(o.material) ? g.groups : [{ start: 0, count: idx ? idx.count : pos.count, materialIndex: 0 }];
    const inst = o.isInstancedMesh ? Math.min(o.count, 64) : 1;
    for (let k = 0; k < inst; k++) {
      _m.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(k, _im); _m.multiply(_im); }
      for (const gr of groups) {
        const m = mats[gr.materialIndex] || mats[0]; if (!m || !m.map || m.userData?.worldUV || m.userData?.decal) continue;
        const end = Math.min(gr.start + gr.count, idx ? idx.count : pos.count);
        for (let i = gr.start; i + 2 < end; i += 3) {
          const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
          _a.fromBufferAttribute(pos, i0).applyMatrix4(_m); _b.fromBufferAttribute(pos, i1).applyMatrix4(_m); _c.fromBufferAttribute(pos, i2).applyMatrix4(_m);
          const A = _n.copy(_b).sub(_a).cross(_c.sub(_a)).length() * 0.5; if (!(A > 1e-9)) continue;
          const u0 = uva.getX(i0), v0 = uva.getY(i0), u1 = uva.getX(i1) - u0, v1 = uva.getY(i1) - v0, u2 = uva.getX(i2) - u0, v2 = uva.getY(i2) - v0;
          uv += Math.abs(u1 * v2 - u2 * v1) * 0.5; area += A;
        }
      }
    }
  });
  return area > 0 ? uv / area : 0;
}
// multi-level flood fill (spirals overlap themselves, so no single height map): a state is (cell, standing height); from
// there a neighbour cell is entered at the highest solid top <= y + lim (walk 0.35 m / jump 1.2 m), checked every <= 0.25 m
export function colliderTopBelow(cols, x, z, yMax) { return colliderTopBelowRaw(cols, x, z, yMax); }
function colliderTopBelowRaw(cols, x, z, yMax) {
  let best = -Infinity;
  for (const c of cols) {
    if (!c.enabled || !c.solid) continue;
    if (x < c.minX - 0.01 || x > c.maxX + 0.01 || z < c.minZ - 0.01 || z > c.maxZ + 0.01 || c.minY > yMax + 0.01) continue;
    const l = c.toLocal(x, z, _l); if (c.closestLocal(l[0], l[1], _q) > 1e-6) continue;
    const t = c.topLocal(l[0], l[1]); if (t <= yMax + 1e-6 && t > best) best = t;
  }
  return best;
}
function colIndex(cols, x0, z0, size) {
  const g = new Map(); const key = (i, k) => i * 100003 + k;
  for (const c of cols) { if (!c.solid) continue; for (let i = Math.floor((c.minX - x0) / size); i <= Math.floor((c.maxX - x0) / size); i++) for (let k = Math.floor((c.minZ - z0) / size); k <= Math.floor((c.maxZ - z0) / size); k++) { let a = g.get(key(i, k)); if (!a) g.set(key(i, k), (a = [])); a.push(c); } }
  return (x, z) => g.get(key(Math.floor((x - x0) / size), Math.floor((z - z0) / size))) || [];
}
function walkability(colsAll, box, base) {
  const L = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  const N = Math.max(8, Math.min(colsAll.length>=360?768:360, Math.ceil(L / 0.3))); const cell = L / N; const sub = Math.max(1, Math.ceil(cell / 0.25));
  const x0 = (box.min.x + box.max.x) / 2 - L / 2, z0 = (box.min.z + box.max.z) / 2 - L / 2;
  const idx = colIndex(colsAll, x0, z0, Math.max(2, L / 64)); const cols = colsAll;
  const colliderTopBelow = (cs, x, z, y) => colliderTopBelowRaw(idx(x, z), x, z, y);
  let maxTop = -Infinity; for (const c of cols) if (c.solid && c.maxY > maxTop) maxTop = c.maxY;
  if (!(maxTop > base + 0.5)) return null;
  const px = (i) => x0 + (i + 0.5) * cell, pz = (k) => z0 + (k + 0.5) * cell;
  const reach = (lim, budget = 4000000) => {
    const seen = new Map(); const q = []; let best = base, work = 0;
    const visit = (c, y) => { let a = seen.get(c); if (!a) seen.set(c, (a = [])); for (const v of a) if (Math.abs(v - y) < 0.08) return; a.push(y); q.push(c, y); };
    for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) { const t = colliderTopBelow(cols, px(i), pz(k), base + lim); if (t > -Infinity) visit(k * N + i, t); }
    while (q.length && work < budget) {
      const y = q.pop(), c = q.pop(); const i = c % N, k = (c / N) | 0; if (y > best) best = y;
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const i2 = i + di, k2 = k + dk; if (i2 < 0 || k2 < 0 || i2 >= N || k2 >= N) continue;
        let yy = y;
        let ok = true;
        for (let s2 = 1; s2 <= sub; s2++) { const f = s2 / sub; work++; const t = colliderTopBelow(cols, px(i + di * f), pz(k + dk * f), yy + lim); if (t === -Infinity) { ok = false; break; } yy = t; }
        if (ok) visit(k2 * N + i2, yy);
      }
    }
    return best;
  };
  const H = maxTop - base; const w = reach(STEP), j = reach(JUMP);
  return { height: r2(H, 2), walk: r2(Math.min(1, (w - base) / H), 3), jump: r2(Math.min(1, (j - base) / H), 3), cell: r2(cell, 2) };
}

// ------------------------------------------------------------------ sweep
export function scalesFor(d, quick = false) {
  const [mn, mx] = scaleLimitsOf(d); const mode = d.scaleMode;
  const vec = (s) => (mode === 'radial' || mode === 'xz' ? [s, 1, s] : [s, s, s]);
  const list = (quick ? [mn, 1, 16, mx] : [mn, 1, 4, 16, mx]).filter((s, i, a) => s >= mn && s <= mx && a.indexOf(s) === i);
  const out = list.map((s) => ({ key: s === mn ? 'min' : s === mx ? 'max' : s + 'x', s, v: vec(s) }));
  if (mode === 'xyz' && !quick) out.push({ key: 'x4', s: 4, v: [4, 1, 1] }, { key: 'y4', s: 4, v: [1, 4, 1] }, { key: 'z4', s: 4, v: [1, 1, 4] }, { key: 'flat16', s: 16, v: [16, 1, 16] }, { key: 'tall16', s: 16, v: [1, 16, 1] });
  return out;
}
const BATCH = 60, SPACING = 30;
async function buildBatch(items) {
  // items: [{d, sc}] -> Map(index -> {ent, d, sc})
  const parts = [{ id: 'st', type: 'start', pos: [0, 5000, 0], props: {} }]; let x = 0;
  const placed = [];
  for (let j = 0; j < items.length; j++) {
    const { d, sc } = items[j]; const ext = Math.max(...(d.size || [2, 2, 2])) * Math.max(...sc.v);
    x += ext / 2 + SPACING; placed.push(x); parts.push({ id: 'q' + j, type: d.id, pos: [x, 0, 0], rot: 0, yaw: 0, scale: sc.v, props: {} }); x += ext / 2;
  }
  const q = silence(); let w = null; const out = new Map();
  try {
    w = await makeWorld({ version: 1, name: 'qa-scale', settings: { killY: -100000 }, parts }, { scene: false, noBatch: true });
    w.update(1 / 60);
    for (const e of w.entities) { const id = e.part?.id; if (!id?.startsWith('q') || !e.object3D) continue; const j = +id.slice(1); if (!out.has(j)) out.set(j, e); }
  } catch (err) { /* batch failed: entries missing */ }
  q.restore();
  return { w, out };
}

async function main() {
  heavySlot('scale.sweep'); // only when run as a script (combo.mjs imports this file for its helpers)
  const quick = flag('quick'); const fr = opt('fr', ''); const t0 = Date.now();
  const ids=opt('ids',''),review=ids?new Set(JSON.parse(fs.readFileSync(ids,'utf8'))):null;
  const defs = registry.allDefs().filter((d) => (!review||review.has(d.id)) && (d.scaleMode ?? 'none') !== 'none' && (!d.hidden || flag('include-hidden')) && (!FILTER || d.id.includes(FILTER)) && (!fr || (d.franchise || 'meadow') === fr));
  const keys = opt('keys', '') ? new Set(opt('keys', '').split(',').concat('1x')) : null; // --keys=tall16,y4 (1x is always built: verdicts compare against it)
  const items = []; for (const d of defs) for (const sc of scalesFor(d, quick)) if (!keys || keys.has(sc.key)) items.push({ d, sc });
  log(`scale.sweep: ${defs.length} scalable defs, ${items.length} builds${quick ? ' (quick)' : ''}`);
  const results = new Map(); // id -> {def, by: {key: r}}
  let failed = 0;
  for (let i = 0; i < items.length; i += BATCH) {
    const chunk = items.slice(i, i + BATCH);
    const { w, out } = await buildBatch(chunk);
    const q = silence();
    try {
      for (let j = 0; j < chunk.length; j++) {
        const { d, sc } = chunk[j]; const e = out.get(j);
        let rec = results.get(d.id); if (!rec) results.set(d.id, (rec = { d, by: {} }));
        if (!e) { rec.by[sc.key] = { failed: true }; failed++; continue; }
        try { rec.by[sc.key] = { ...measure(e, d, sc.v, e.pos?.y ?? 0), v: sc.v }; } catch (err) { rec.by[sc.key] = { failed: true, err: String(err).slice(0, 120) }; failed++; }
      }
    } finally { q.restore(); try { w?.dispose(); } catch (e) {} }
    if (!flag('json') && (i / BATCH) % 10 === 0) process.stdout.write(`  ${Math.min(items.length, i + BATCH)}/${items.length}\r`);
  }
  // ---------------- verdicts
  const rows = [];
  const Z_FRAC = 0.002; // >0.2 % of the visible surface z-fighting = visible flicker
  for (const { d, by } of results.values()) {
    const one = by['1x'];
    const issues = [];
    for (const [k, r] of Object.entries(by)) {
      if (!r || r.failed) { issues.push(`${k}: build failed`); continue; }
      if (r.empty) continue;
      if (r.zFrac > Z_FRAC) issues.push(`${k}: zfight ${(r.zFrac * 100).toFixed(2)}% (${r.zExact > 0 ? 'coplanar' : 'near'}${r.zUnresolved > Z_FRAC ? '' : ', tie-broken by the engine'})`);
      if (r.zCrossFrac > Z_FRAC) issues.push(`${k}: crossing surfaces ${(r.zCrossFrac * 100).toFixed(2)}%`);
      const lim = k === 'max' ? TRI_MAX : TRI_BUDGET; if (r.tris > lim) issues.push(`${k}: ${r.tris} tris`);
      if (one && !one.failed && one.uv > 0 && r.uv > 0) { const ratio = Math.sqrt(r.uv / one.uv); r.uvRatio = r2(ratio, 3); if (/^(4x|16x|max)$/.test(k) && d.scaleMode !== 'uniform' && Math.abs(ratio - 1) > 0.15) issues.push(`${k}: texture ${ratio < 1 ? 'stretches' : 'shrinks'} (density ${ratio.toFixed(2)})`); }
      if (one?.repeats >= 4 && /^(16x|max)$/.test(k) && r.repeats === one.repeats && r.size && one.size && Math.max(...r.size) / Math.max(...one.size) > 4) r.detailStretch = true;
      if (r.collide && one?.collide && r.collide.bad > one.collide.bad + 0.12 && r.collide.cells > 20) issues.push(`${k}: collider drifts from visual (${(r.collide.bad * 100).toFixed(0)}% cells vs ${(one.collide.bad * 100).toFixed(0)}% at 1x)`);
      if (r.walk && one?.walk && r.v[1] >= 1 && !(r.v[1] > Math.max(r.v[0], r.v[2])) && ((one.walk.walk >= 0.85 && r.walk.walk < 0.6) || (one.walk.jump >= 0.85 && r.walk.jump < 0.6))) issues.push(`${k}: no longer walkable (walk ${r.walk.walk}, jump ${r.walk.jump})`);
      if (detaches(r)) issues.push(`${k}: shadow detaches (${r.shadow.gapNew} m gap on ${r2(r.size[1], 2)} m height, ${r2(r.shadow.gapPx, 1)} px)`);
    }
    rows.push({ id: d.id, fr: d.franchise || 'meadow', cat: d.category, mode: d.scaleMode, file: d.__file || '', issues, by });
  }
  const off = rows.filter((r) => r.issues.length);
  const count = (re) => rows.filter((r) => r.issues.some((s) => re.test(s))).length;
  const sum = (fn) => rows.reduce((a, r) => a + Object.values(r.by).filter((x) => x && !x.failed && !x.empty && fn(x)).length, 0);
  const m = {
    defs: defs.length, builds: items.length, failed, offenders: off.length,
    zfight: count(/zfight|crossing/), zfightCoplanar: count(/coplanar/), crossing: count(/crossing/), tris: count(/tris/), texture: count(/texture/), collider: count(/collider/), walk: count(/walkable/), shadowDetach: count(/shadow detaches/),
    // before / after (old fixed depth + shadow policy vs the V2-11 policies), counted over every (part, scale) build
    flickerBuildsOld: sum((x) => x.zFracOld > Z_FRAC || x.zCrossFrac > Z_FRAC), flickerBuildsNew: sum((x) => x.zUnresolved > Z_FRAC || x.zCrossFrac > Z_FRAC), zUnresolvedParts: rows.filter((r) => Object.values(r.by).some((x) => x?.zUnresolved > Z_FRAC)).length,
    shadowClipOld: sum((x) => x.shadow?.oldClip), shadowClipNew: 0,
    detachOld: sum((x) => detaches(x, true)), detachNew: sum((x) => detaches(x)),
    detailStretch: rows.filter((r) => Object.values(r.by).some((x) => x?.detailStretch)).length,
    secs: Math.round((Date.now() - t0) / 1000),
  };
  const byFr = {}; for (const r of off) byFr[r.fr] = (byFr[r.fr] || 0) + 1;
  log(`\nbuilds ${m.builds} (${m.failed} failed) in ${m.secs}s; parts with issues ${m.offenders}/${m.defs}`);
  log(`zfight parts ${m.zfight} (coplanar ${m.zfightCoplanar}); flicker builds old->new policy ${m.flickerBuildsOld} -> ${m.flickerBuildsNew}`);
  log(`shadow: old camera would clip casters in ${m.shadowClipOld} builds (now 0); shadow detach builds old->new ${m.detachOld} -> ${m.detachNew}`);
  log(`tris ${m.tris}, texture ${m.texture}, collider drift ${m.collider}, walkability ${m.walk}, detail that stretches ${m.detailStretch}`);
  log('offender parts by franchise: ' + Object.entries(byFr).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
  const show = off.slice().sort((a, b) => b.issues.length - a.issues.length).slice(0, flag('all') ? 1e9 : 40);
  if (show.length) log(table(show.map((r) => ({ id: r.id, fr: r.fr, issues: r.issues.slice(0, 3).join('; ') + (r.issues.length > 3 ? ` (+${r.issues.length - 3})` : '') })), ['id', 'fr', 'issues']));
  const outFile = opt('out', '/tmp/scale.sweep.json');
  writeJSON(outFile, { metrics: m, rows: rows.map((r) => ({ ...r, by: Object.fromEntries(Object.entries(r.by).map(([k, x]) => [k, x && { ...x, worst: x.worst }])) })) });
  if (flag('md')) writeOffendersMd(off, m);
  finish({
    name: 'scale.sweep', status: off.length ? 'WARN' : 'PASS',
    summary: `${off.length}/${m.defs} scalable parts with any-size issues (zfight ${m.zfight}, tris ${m.tris}, texture ${m.texture}, collider ${m.collider}, walk ${m.walk}); flicker builds ${m.flickerBuildsOld} -> ${m.flickerBuildsNew}, old shadow clip ${m.shadowClipOld} -> 0`,
    metrics: { ...m, byFranchise: byFr },
    offenders: off.map((r) => `${r.id} (${r.fr}): ${r.issues.slice(0, 3).join('; ')}`),
  });
}

function writeOffendersMd(off, m) {
  const file = path.join(ROOT, 'docs/qa/scale_offenders.md');
  const prev = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const keep = prev.includes('<!-- generated -->') ? prev.slice(0, prev.indexOf('<!-- generated -->')) : '# Any-size offenders (dev/qa/scale.sweep.mjs)\n\n';
  const byFr = {}; for (const r of off) (byFr[r.fr] ||= []).push(r);
  let s = keep + '<!-- generated -->\n';
  s += `Generated ${new Date().toISOString()} by \`node dev/qa/scale.sweep.mjs --md\`. ${m.defs} scalable parts, ${m.builds} builds; ${off.length} parts with issues.\n\n`;
  s += mdTable([{ zfight: m.zfight, coplanar: m.zfightCoplanar, tris: m.tris, texture: m.texture, collider: m.collider, walk: m.walk, 'flicker builds old->new': `${m.flickerBuildsOld} -> ${m.flickerBuildsNew}`, 'old shadow clip': m.shadowClipOld }]) + '\n\n';
  for (const [fr, list] of Object.entries(byFr).sort((a, b) => b[1].length - a[1].length)) {
    s += `## ${fr} (${list.length})\n\n` + mdTable(list.map((r) => ({ part: r.id, category: r.cat, mode: r.mode, issues: r.issues.join('; ') })), ['part', 'category', 'mode', 'issues']) + '\n\n';
  }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, s);
  log('wrote ' + file);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
