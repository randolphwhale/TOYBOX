// Wave 1 Terrain stream (V1-08). Scale-correct terrain: world-space UVs, repeating detail, one scale-limit source, triangle
// budgets, heightfield / poly / ribbon data. Signatures are the ones stream 0B laid down (CONTRACTS3.md section 6); additions
// are marked (+).
//
// boxUV(geo, scale = [1,1,1], metresPerTile = 1, opts?) -> geo
//   Rewrites a BufferGeometry's uv attribute IN PLACE so textures tile per metre of WORLD size: every triangle is projected on
//   the dominant axis of its (scaled) normal, using scaled coordinates, so pattern density is constant whatever the part scale.
//   Indexed geometry is de-indexed in place (groups keep their ranges). scale: number | [sx,sy,sz]. metresPerTile: number |
//   [u, v]. opts (+): { mode: 'box' (default) | 'cyl' (U wraps around the Y axis for side faces, caps planar) | 'top' (all
//   faces planar XZ), offset: [u0, v0], threshold: 0.6 (cyl: |ny| above this = cap) }.
//   Orientation matches meshkit.terrain(): tops u = x, v = -z; +Z faces u = x, v = y; +X faces u = -z, v = y.
// repeatAlong(builder, length, pitch) -> any[]
//   builder(i, s, n) for i = 0..n-1, n = max(1, round(length / pitch)); s = centre of slot i measured from the start (metres),
//   slots fill the length exactly (pitch stretches by at most half a slot) so decor repeats instead of stretching.
//   kit.repeatAlong (meshkit) wraps this into a THREE.Group laid along an axis, counter-scaled against the part scale.
// scaleLimitsOf(def) -> [min, max]   def.scaleLimits ?? DEFAULT_SCALE_LIMITS ([0.25, 64]). The gizmo AND the props panel read this.
// clampScale(def, scale[3], before[3]?) -> scale[3]
// propRange(spec) -> { soft:[min,max] (slider range), hard:[min,max] (typed values) }   number props gain soft / hard (fallback min/max).
//   (+) clampProp(spec, v) -> v clamped to hard (typed values beyond soft are legal).
// triangleCount(object3D) -> number;  checkBudget(n) -> 'ok'|'warn'|'stop'  (TRI_BUDGET.warn 20k / max 60k per part)
//   (+) segmentsFor(length, idealStep, trisPerSeg, budget = TRI_BUDGET.warn) -> segment count that keeps a swept mesh in budget.
// Heightfield (terrain_patch, props.h): encodeHeights(Int8Array) -> base64; decodeHeights(b64, n) -> Int8Array(n*n) (0-filled if bad).
//   Height in metres = value * props.step (default 0.25). n <= 64. Brushes and sampling: ./heightfield.js (re-exported).
// Polygon footprint (terrain_poly props.poly = [[x,z],...] local metres, CCW): polyArea(poly), polyContains(poly, x, z).
//   More (clean, round corners, inset, triangulate, collider fallback): ./poly.js (re-exported).
// Ribbons (terrain_ribbon): ./ribbon.js (re-exported). Shapes pack: ./shapes.js (import it directly; it builds meshes).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { DEFAULT_SCALE_LIMITS, TRI_BUDGET } from '../core/constants.js';

const fin = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
export const scale3 = (s) => (Array.isArray(s) ? [Math.abs(fin(+s[0], 1)) || 1, Math.abs(fin(+s[1], 1)) || 1, Math.abs(fin(+s[2], 1)) || 1] : [Math.abs(fin(+s, 1)) || 1, Math.abs(fin(+s, 1)) || 1, Math.abs(fin(+s, 1)) || 1]);
// (+) world scale of a part (array of 3), for buildMesh: boxUV(geo, partScale(part), 1)
export const partScale = (part) => scale3(Array.isArray(part?.scale) && part.scale.length === 3 ? part.scale : 1);

function deindexInPlace(geo) {
  if (!geo.index) return geo;
  const ni = geo.toNonIndexed();
  for (const name of Object.keys(geo.attributes)) geo.deleteAttribute(name);
  for (const name of Object.keys(ni.attributes)) geo.setAttribute(name, ni.attributes[name]);
  geo.setIndex(null);
  return geo;
}

// s(theta) = integral of |d/dt (sx sin t, sz cos t)| dt from 0 (x = r sin, z = r cos as in atan2(x, z)); valid on [-pi, 2pi]
const arcCache = new Map();
export function ellipseArc(sx, sz) {
  const key = sx.toFixed(4) + ',' + sz.toFixed(4); let f = arcCache.get(key); if (f) return f;
  const N = 768, lo = -Math.PI, hi = 2 * Math.PI, dt = (hi - lo) / N; const tab = new Float64Array(N + 1);
  const speed = (t) => Math.hypot(sx * Math.cos(t), sz * Math.sin(t));
  for (let i = 1; i <= N; i++) { const t0 = lo + (i - 1) * dt; tab[i] = tab[i - 1] + (dt / 6) * (speed(t0) + 4 * speed(t0 + dt / 2) + speed(t0 + dt)); }
  const z0 = tab[Math.round(-lo / dt)];
  f = (t) => { const q = Math.min(N, Math.max(0, (t - lo) / dt)); const i = Math.min(N - 1, Math.floor(q)); return tab[i] + (tab[i + 1] - tab[i]) * (q - i) - z0; };
  if (arcCache.size > 64) arcCache.clear(); arcCache.set(key, f); return f;
}

export function boxUV(geo, scale = [1, 1, 1], metresPerTile = 1, opts = {}) {
  if (!geo || !geo.attributes?.position) return geo;
  deindexInPlace(geo);
  const [sx, sy, sz] = scale3(scale);
  const mt = Array.isArray(metresPerTile) ? metresPerTile : [metresPerTile, metresPerTile];
  const tu = Math.max(1e-4, fin(+mt[0], 1)), tv = Math.max(1e-4, fin(+mt[1], 1));
  const mode = opts.mode || 'box', thr = opts.threshold ?? 0.6;
  const ou = opts.offset?.[0] ?? 0, ov = opts.offset?.[1] ?? 0;
  const P = geo.attributes.position.array, n = geo.attributes.position.count;
  let uvAttr = geo.attributes.uv;
  if (!uvAttr || uvAttr.count !== n || uvAttr.itemSize !== 2 || uvAttr.isInterleavedBufferAttribute) { uvAttr = new THREE.BufferAttribute(new Float32Array(n * 2), 2); geo.setAttribute('uv', uvAttr); }
  const U = uvAttr.array;
  const arc = mode === 'cyl' && Math.abs(sx - sz) > 1e-6 ? ellipseArc(sx, sz) : null; // stretched cylinder: true arc length
  for (let t = 0; t + 2 < n; t += 3) {
    const i0 = t * 3, i1 = i0 + 3, i2 = i0 + 6;
    // scaled triangle
    const ax = P[i0] * sx, ay = P[i0 + 1] * sy, az = P[i0 + 2] * sz;
    const bx = P[i1] * sx - ax, by = P[i1 + 1] * sy - ay, bz = P[i1 + 2] * sz - az;
    const cx = P[i2] * sx - ax, cy = P[i2 + 1] * sy - ay, cz = P[i2 + 2] * sz - az;
    let nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const anx = Math.abs(nx), any = Math.abs(ny), anz = Math.abs(nz);
    let wrap = false;
    if ((mode === 'cyl' || mode === 'cone') && any <= thr) {
      // detect a triangle straddling the atan2 seam (behind, -Z)
      let mn = Infinity, mx = -Infinity;
      for (let k = 0; k < 3; k++) { const a = Math.atan2(P[i0 + k * 3], P[i0 + k * 3 + 2]); mn = Math.min(mn, a); mx = Math.max(mx, a); }
      wrap = mx - mn > Math.PI;
    }
    for (let k = 0; k < 3; k++) {
      const x = P[i0 + k * 3] * sx, y = P[i0 + k * 3 + 1] * sy, z = P[i0 + k * 3 + 2] * sz;
      let u, v;
      if (mode === 'facet') {
        // p2_reds: every flat facet (low-poly cones, pyramids, gems) projected on its OWN plane: u along its level edge, v up its slope
        let tx = nz, tz = -nx; const tl = Math.hypot(tx, tz); if (tl < 1e-3) { tx = 1; tz = 0; } else { tx /= tl; tz /= tl; }
        const bx = ny * tz, by = nz * tx - nx * tz, bz = -ny * tx; u = x * tx + z * tz; v = x * bx + y * by + z * bz;
      }
      else if (mode === 'top' || (mode === 'cyl' || mode === 'cone' ? any > thr : any >= anx && any >= anz)) { u = x; v = -z; if (ny < 0) v = z; }
      else if (mode === 'cone') {
        // p2_reds (p1_texture): a cone / frustum side is developable: unrolled it is a sector of a disc (radius = slant distance
        // from the apex, angle = turn x sin(half angle)), an exact isometry: texels stay square from the base to the tip
        let a = Math.atan2(P[i0 + k * 3], P[i0 + k * 3 + 2]); if (wrap && a < 0) a += Math.PI * 2;
        const sa = Math.max(1e-3, opts.sinA || 1), rho = Math.hypot(x, z) / sa, ph = a * sa;
        u = rho * Math.sin(ph); v = -rho * Math.cos(ph) * Math.sign(opts.up || 1);
      }
      else if (mode === 'cyl') {
        let a = Math.atan2(P[i0 + k * 3], P[i0 + k * 3 + 2]); if (wrap && a < 0) a += Math.PI * 2;
        const rl = Math.hypot(P[i0 + k * 3], P[i0 + k * 3 + 2]);
        if (arc) u = arc(a) * (opts.radius || Math.max(rl, 1e-3));
        else { const r = Math.hypot(x, z); u = a * (opts.radius ? opts.radius * Math.max(sx, sz) : Math.max(r, 1e-3)); }
        v = y;
      } else if (anx >= anz) { u = -z * Math.sign(nx || 1); v = y; }
      else { u = x * Math.sign(nz || 1); v = y; }
      U[(t + k) * 2] = u / tu + ou; U[(t + k) * 2 + 1] = v / tv + ov;
    }
  }
  uvAttr.needsUpdate = true;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  geo.userData.worldUV = [sx, sy, sz]; // S3: metre-tiled for this part scale (tileToScale only applies the rest)
  return geo;
}

// S3 sweep: tileToScale(obj, scale) keeps REPEATING textures (RepeatWrapping on both axes: soil, brick, planks, washi, hazard
// stripes...) at their 1x density in world metres when a part is scaled, for meshes whose UVs were authored at 1x (kit.roundedBox
// + texMat, cached franchise geometries...). Each UV is multiplied by how much the part scale stretches the surface along that
// UV direction (|S*dP/du| / |dP/du|), averaged over each connected UV region: exact for uniform scale and for flat faces, the
// area-mean density on curved faces under non-uniform scale. Skips geometries already in world metres (geo.userData.worldUV: boxUV / kit.terrain / kit.tiled),
// decals (material.userData.decal: signs, posters, emblems that SHOULD scale) and clamped textures (text, faces, icons).
// Geometries are cloned before their UVs change (franchise geometry caches stay 1x). Returns obj.
const _sv = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
export function tileToScale(obj, scale) {
  const [sx, sy, sz] = scale3(scale);
  if (!obj || (Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4 && Math.abs(sz - 1) < 1e-4)) return obj;
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.uv || !o.geometry.attributes.position) return;
    const done = o.geometry.userData?.worldUV; if (done === true) return;
    // geometry already metre-tiled for some scale (boxUV / kit.terrain): only the remaining factor is applied
    const qx = Array.isArray(done) ? sx / (done[0] || 1) : sx, qy = Array.isArray(done) ? sy / (done[1] || 1) : sy, qz = Array.isArray(done) ? sz / (done[2] || 1) : sz;
    if (Math.abs(qx - 1) < 1e-4 && Math.abs(qy - 1) < 1e-4 && Math.abs(qz - 1) < 1e-4) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    // successor terrain (gfx/terrainMaterial.js) is always mapped in world metres: never rescale it, whatever piece it is on
    if (mats.some((m) => m?.userData?.terrain)) return;
    const rep = (m) => m && m.map && !m.userData?.decal && m.map.wrapS === THREE.RepeatWrapping && m.map.wrapT === THREE.RepeatWrapping;
    if (!mats.some(rep) || mats.some((m) => m && m.map && !rep(m))) return; // mixed tiled / fixed images on one geometry: leave it
    // mesh-local -> part-local linear part (rotations / scales of the sub-tree), so the part scale acts in the right frame
    const M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); const e = M.elements;
    const g = o.geometry.clone(); g.userData = { ...g.userData, worldUV: [sx, sy, sz] };
    // A rotated pattern on a stretched part needs a new planar projection:
    // scaling the old U and V independently cannot cancel shear. Transform a
    // copy of the positions only, preserving the original local-space mesh.
    const iso = g.userData.isoTile;
    if (iso?.mode === 'box' && !g.index && Math.max(sx, sy, sz) > Math.min(sx, sy, sz) * 1.01) {
      const positions = g.attributes.position;
      g.setAttribute('position', positions.clone().applyMatrix4(M));
      boxUV(g, [sx, sy, sz], iso.tile);
      g.setAttribute('position', positions);
      o.geometry = g;
      return;
    }
    const P = g.attributes.position, U = g.attributes.uv, n = P.count, idx = g.index;
    const fu = new Float64Array(n), fv = new Float64Array(n), w = new Float64Array(n), w0 = new Float64Array(n);
    const lin = (x, y, z, out) => out.set((e[0] * x + e[4] * y + e[8] * z) * qx, (e[1] * x + e[5] * y + e[9] * z) * qy, (e[2] * x + e[6] * y + e[10] * z) * qz);
    const lin1 = (x, y, z, out) => out.set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z);
    const tri = idx ? idx.count : n;
    for (let t = 0; t + 2 < tri; t += 3) {
      const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2;
      const e1x = P.getX(b) - P.getX(a), e1y = P.getY(b) - P.getY(a), e1z = P.getZ(b) - P.getZ(a);
      const e2x = P.getX(c) - P.getX(a), e2y = P.getY(c) - P.getY(a), e2z = P.getZ(c) - P.getZ(a);
      const du1 = U.getX(b) - U.getX(a), dv1 = U.getY(b) - U.getY(a), du2 = U.getX(c) - U.getX(a), dv2 = U.getY(c) - U.getY(a);
      const det = du1 * dv2 - du2 * dv1; if (!(Math.abs(det) > 1e-12)) continue;
      const r = 1 / det;
      const tx = (e1x * dv2 - e2x * dv1) * r, ty = (e1y * dv2 - e2y * dv1) * r, tz = (e1z * dv2 - e2z * dv1) * r; // dP/du
      const bx = (e2x * du1 - e1x * du2) * r, by = (e2y * du1 - e1y * du2) * r, bz = (e2z * du1 - e1z * du2) * r; // dP/dv
      const l0 = lin1(tx, ty, tz, _sv[0]).length(), l1 = lin(tx, ty, tz, _sv[1]).length();
      const m0 = lin1(bx, by, bz, _sv[0]).length(), m1 = lin(bx, by, bz, _sv[2]).length();
      if (!(l0 > 1e-9 && m0 > 1e-9)) continue;
      const ku = l1 / l0, kv = m1 / m0;
      // areas of the face before / after the stretch (cross product of the mapped edges)
      lin1(e1x, e1y, e1z, _sv[0]); lin1(e2x, e2y, e2z, _sv[1]); const a0 = _sv[2].crossVectors(_sv[0], _sv[1]).length() + 1e-12;
      lin(e1x, e1y, e1z, _sv[0]); lin(e2x, e2y, e2z, _sv[1]); const ar = _sv[2].crossVectors(_sv[0], _sv[1]).length() + 1e-12;
      for (const vtx of [a, b, c]) { fu[vtx] += ku * ar; fv[vtx] += kv * ar; w[vtx] += ar; w0[vtx] += a0; }
    }
    // one factor per connected UV region (u' = u * f is only continuous when f is constant over the region): a box face keeps
    // its exact factor, a curved surface (sphere, blob) gets its area-mean instead of a vertex-varying one that would warp it
    const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
    const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    const key = idx ? null : new Map(); const vr = new Int32Array(n);
    for (let i = 0; i < n; i++) { if (idx) { vr[i] = i; continue; } const kk = `${P.getX(i).toFixed(5)},${P.getY(i).toFixed(5)},${P.getZ(i).toFixed(5)},${U.getX(i).toFixed(5)},${U.getY(i).toFixed(5)}`; const r = key.get(kk); if (r == null) { key.set(kk, i); vr[i] = i; } else vr[i] = r; }
    for (let t = 0; t + 2 < tri; t += 3) { const a = vr[idx ? idx.getX(t) : t], b = vr[idx ? idx.getX(t + 1) : t + 1], c = vr[idx ? idx.getX(t + 2) : t + 2]; const ra = find(a); par[find(b)] = ra; par[find(c)] = ra; }
    const su = new Float64Array(n), sv = new Float64Array(n), sw = new Float64Array(n), s0 = new Float64Array(n);
    for (let i = 0; i < n; i++) { const r = find(vr[i]); su[r] += fu[i]; sv[r] += fv[i]; sw[r] += w[i]; s0[r] += w0[i]; }
    // mean factors, then one correction so the region's UV area grows exactly with its surface area (mean density exact)
    const cr = new Float64Array(n); for (let i = 0; i < n; i++) if (sw[i] > 0) { const mu = su[i] / sw[i], mv = sv[i] / sw[i]; cr[i] = Math.sqrt(sw[i] / Math.max(1e-12, s0[i]) / Math.max(1e-12, mu * mv)); }
    const k = Math.cbrt(qx * qy * qz);
    for (let i = 0; i < n; i++) { const r = find(vr[i]), W = sw[r]; U.setXY(i, U.getX(i) * (W ? (su[r] / W) * cr[r] : k), U.getY(i) * (W ? (sv[r] / W) * cr[r] : k)); }
    U.needsUpdate = true;
    o.geometry = g;
  });
  return obj;
}
// S3 sweep: reroundToScale(obj, scale) rebuilds every rounded box of the model (kit.roundedBox / kit.geo.rounded tag their
// geometry with userData.rounded = {w,h,d,r}) for a NON-uniform part scale, so its corners stay circular in world space
// (radius r * the smallest stretch) instead of turning into tall ellipses (a [1,16,1] plank with 1.5 m soft edges). Uniform
// scale changes nothing. The mesh's own rotation is honoured (stretch measured along its local axes). Returns obj.
export function reroundToScale(obj, scale) {
  const [sx, sy, sz] = scale3(scale);
  if (!obj || (Math.abs(sx - sy) < 1e-4 && Math.abs(sy - sz) < 1e-4)) return obj;
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert(); const M = new THREE.Matrix4(); const v = new THREE.Vector3(), w = new THREE.Vector3();
  obj.traverse((o) => {
    const R = o.isMesh && o.geometry?.userData?.rounded; if (!R || o.isInstancedMesh) return;
    const gb = o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox); const tol = 1e-4 + 1e-3 * Math.max(R.w, R.h, R.d);
    if (Math.abs(gb.min.x + R.w / 2) > tol || Math.abs(gb.max.x - R.w / 2) > tol || Math.abs(gb.min.y) > tol || Math.abs(gb.max.y - R.h) > tol || Math.abs(gb.min.z + R.d / 2) > tol || Math.abs(gb.max.z - R.d / 2) > tol) return; // geometry moved / turned after building: leave it
    M.multiplyMatrices(inv, o.matrixWorld); const e = M.elements; const L = [0, 0, 0];
    for (let i = 0; i < 3; i++) { v.set(e[i * 4], e[i * 4 + 1], e[i * 4 + 2]); w.set(v.x * sx, v.y * sy, v.z * sz); L[i] = v.length() > 1e-9 ? w.length() / v.length() : 1; }
    const k = Math.min(...L); if (Math.max(...L) / k < 1.02) return;
    const W = R.w * L[0], H = R.h * L[1], D = R.d * L[2]; const r = Math.max(0.001 * k, Math.min(R.r * k, W / 2 - 0.001 * k, H / 2 - 0.001 * k, D / 2 - 0.001 * k));
    const g = new RoundedBoxGeometry(W, H, D, R.segments || 2, r); g.scale(1 / L[0], 1 / L[1], 1 / L[2]); g.translate(0, R.h / 2, 0);
    const iso = o.geometry.userData?.isoTile; // p1_texture: a pattern box re-projected per face (meshkit isoUV) stays so when rebuilt
    g.userData = { ...o.geometry.userData, rounded: { ...R, done: L } }; delete g.userData.worldUV;
    if (iso) boxUV(g, 1, iso.tile, { mode: iso.mode });
    o.geometry = g;
  });
  return obj;
}
// autoTile(def): wrap a part def's buildMesh with reroundToScale + tileToScale for stretchable parts (scaleMode xyz / radial / xz). Uniform-scale
// parts are models (a giant tree keeps its pattern proportions, like its decals); def.fixedUV = true opts out.
export function autoTile(def) {
  if (!def || def.__autoTile || typeof def.buildMesh !== 'function' || def.fixedUV || !/^(xyz|radial|xz)$/.test(def.scaleMode || '')) return def;
  const orig = def.buildMesh;
  def.buildMesh = function (part, kit, ...more) { const m = orig.call(this, part, kit, ...more); try { const sc = partScale(part); return tileToScale(reroundToScale(m, sc), sc); } catch (e) { return m; } };
  def.__autoTile = true;
  return def;
}

// S3: step count for a franchise staircase authored with n0 steps: grows with the part's height scale so the rise per step
// stays what it was at 1x (a 4x Castle Stairs gets 20 steps of 40 cm, not 5 of 1.6 m). Visual and colliders(part) must both use it.
export function stepsFor(part, n0) { const sy = partScale(part)[1]; return Math.max(n0, Math.min(512, Math.round(n0 * sy))); }

// stairMeshes(kit, w, h, d, n, mats, scale, tile = metres per texture repeat) -> Group of plain-box steps (rising toward +Z, bottom-centre) merged into one mesh per
// material (steps alternate through mats): 12 triangles a step, so a 4x staircase with 20 steps or a 64x one with 512 stays
// cheap, where one rounded box per step would cost 300 triangles each.
export function stairMeshes(kit, w, h, d, n, mats, scale = [1, 1, 1], tile = 1) {
  const lists = mats.map(() => []);
  for (let i = 0; i < n; i++) { const sh = (h * (i + 1)) / n; const g = new THREE.BoxGeometry(w, sh, d / n); g.translate(0, sh / 2, -d / 2 + (d / n) * (i + 0.5)); lists[i % mats.length].push(g); }
  const grp = new THREE.Group();
  lists.forEach((L, k) => { if (!L.length) return; const m = kit.mesh(boxUV(mergeBoxes(L), scale, tile), mats[k]); grp.add(m); }); // world-metre UVs
  return grp;
}
function mergeBoxes(list) {
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), I = new Uint32Array(ni); let ov = 0, oi = 0;
  for (const g of list) { P.set(g.attributes.position.array, ov * 3); N.set(g.attributes.normal.array, ov * 3); UV.set(g.attributes.uv.array, ov * 2); const ix = g.index.array; for (let k = 0; k < ix.length; k++) I[oi + k] = ix[k] + ov; ov += g.attributes.position.count; oi += ix.length; g.dispose(); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); out.setIndex(new THREE.BufferAttribute(I, 1));
  return out;
}

export function repeatAlong(builder, length, pitch) {
  const out = []; if (typeof builder !== 'function' || !(pitch > 0) || !(length >= 0)) return out;
  const n = Math.max(1, Math.min(4096, Math.round(length / pitch))); const p = length / n;
  for (let i = 0; i < n; i++) out.push(builder(i, p * (i + 0.5), n));
  return out;
}

export function scaleLimitsOf(def) { const l = def?.scaleLimits; return Array.isArray(l) && l.length === 2 && l[0] > 0 && l[1] >= l[0] ? [+l[0], +l[1]] : [...DEFAULT_SCALE_LIMITS]; }
// from = the scale before this change. A round piece keeps two of its sides equal (def.scaleTies, e.g. a log's width and height):
// the side that was changed most leads. A piece that repeats its parts when it is widened (def.repeats) grows as a whole when only its height
// is changed: a taller Spike Trap is a larger one. def.scaleFit has the last word where a shape stops making sense (a donut with no hole).
export function clampScale(def, scale, from = null) {
  const [a, b] = scaleLimitsOf(def), s = (scale || [1, 1, 1]).map((v) => (Number.isFinite(+v) ? +v : 1)), t = def?.scaleTies;
  if (t) {
    const by = (i) => Math.abs(Math.log(Math.max(1e-6, s[i]) / (from?.[i] || 1)));
    s[t[0]] = s[t[1]] = !from ? Math.min(s[t[0]], s[t[1]]) : by(t[1]) > by(t[0]) + 1e-9 ? s[t[1]] : s[t[0]];
  }
  const same = (i) => Math.abs(s[i] - from[i]) < 0.006; // drags round to two places
  if (def?.repeats && from && !same(1) && same(0) && same(2)) { const h = Math.min(b / Math.max(s[0], s[2]), Math.max(a / Math.min(s[0], s[2]), s[1] / (from[1] || 1))); s[0] *= h; s[2] *= h; s[1] = from[1] * h; }
  return (def?.scaleFit ? def.scaleFit(s) : s).map((v) => Math.min(b, Math.max(a, v)));
}
export function propRange(spec = {}) {
  const lo = Number.isFinite(spec.min) ? spec.min : 0, hi = Number.isFinite(spec.max) ? spec.max : 10;
  const okR = (r) => Array.isArray(r) && r.length === 2 && Number.isFinite(+r[0]) && Number.isFinite(+r[1]) && +r[1] >= +r[0];
  const soft = okR(spec.soft) ? [+spec.soft[0], +spec.soft[1]] : [lo, hi];
  const hard = okR(spec.hard) ? [+spec.hard[0], +spec.hard[1]] : [Math.min(lo, soft[0]), Math.max(hi, soft[1])];
  return { soft, hard };
}
export function clampProp(spec, v) { const { hard } = propRange(spec); const x = +v; return Number.isFinite(x) ? Math.min(hard[1], Math.max(hard[0], x)) : spec?.default ?? hard[0]; }
// (+) number prop helper for part defs: num(label, default, soft[min,max], hard[min,max], step, tip)
// keeps min/max = hard so today's props panel accepts every legal typed value.
export function numProp(label, def, soft, hard = soft, step = 0.5, tip) {
  const p = { type: 'number', label, default: def, min: hard[0], max: hard[1], soft: [...soft], hard: [...hard], step };
  if (tip) p.tip = tip;
  return p;
}

export function triangleCount(obj) {
  let n = 0;
  obj?.traverse?.((m) => { const g = m.isMesh && m.geometry; if (!g) return; const c = g.index ? g.index.count : g.attributes?.position?.count || 0; n += (c / 3) * (m.isInstancedMesh ? m.count : 1); });
  return Math.round(n);
}
export const checkBudget = (n) => (n > TRI_BUDGET.max ? 'stop' : n > TRI_BUDGET.warn ? 'warn' : 'ok');
export function segmentsFor(length, idealStep, trisPerSeg, budget = TRI_BUDGET.warn, min = 4) {
  const ideal = Math.ceil(Math.max(0, fin(length, 0)) / Math.max(1e-3, idealStep));
  const cap = Math.max(min, Math.floor(budget / Math.max(1, trisPerSeg)));
  return Math.max(min, Math.min(ideal, cap));
}

export function encodeHeights(arr) {
  const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); let s = '';
  for (let i = 0; i < u.length; i += 4096) s += String.fromCharCode.apply(null, u.subarray(i, i + 4096));
  return typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64');
}
export function decodeHeights(b64, n) {
  const out = new Int8Array(n * n);
  try { const s = typeof atob === 'function' ? atob(String(b64 || '')) : Buffer.from(String(b64 || ''), 'base64').toString('binary'); for (let i = 0; i < Math.min(s.length, out.length); i++) out[i] = (s.charCodeAt(i) << 24) >> 24; } catch (e) {}
  return out;
}
export function polyArea(poly) { let a = 0; if (Array.isArray(poly)) for (let i = 0, n = poly.length; i < n; i++) { const p = poly[i], q = poly[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
export function polyContains(poly, x, z) {
  let inside = false; if (!Array.isArray(poly)) return false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside; }
  return inside;
}

export * from './heightfield.js';
export * from './poly.js';
export * from './ribbon.js';
