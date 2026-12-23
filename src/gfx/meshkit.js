import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mat, texMat, tex, shared, layered } from './materials.js';
import { COLORS } from '../core/constants.js';
import { noteSoil } from './soilRegistry.js';
import { boxUV, repeatAlong, partScale, scale3, ellipseArc } from '../terrain/index.js';
// Stream D owns. Every builder returns an Object3D whose origin is at its BOTTOM-CENTRE, unrotated; "front" faces +Z.
// Colour args accept a hex number or a COLORS key. All meshes cast & receive shadows (except see-through ones: opacity < 0.8).
//
// Frozen seed API (unchanged): THREE, COLORS, mat, col, group, mesh, box, roundedBox, cyl, disc, cone, sphere, torus,
//   wedge, quarterPipe, arch, eyes.
// Additions (stream D):
//   texMat(kind, color, opts), tex(kind), shared ({time} uniform)
//   terrain(geo, {top, scale, topMat, sideMat, topTile, sideTile, topThreshold, isTop(n), vTile (metres per texture V; 4 for soil),
//        radialU (true: wrap U around Y for cylinders round in local space (ellipse arc when stretched) | 'world': round after scaling | radius)}) -> Mesh with top faces / side faces split into two materials,
//        world-unit planar UVs. top: number | (x,z)=>y (local top height used for the side "lip" texture).
//   soilMats(style) -> {top, side} materials for 'grass'|'sand'|'snow'|'dirt'|'stone'|'checker'|'sandstone'|'candy'|'ice'|'castle'
//   landBlock(w,h,d, style='grass', {radius, scale}) -> rounded block with grass top / dirt sides
//   star(r, depth, c, o)          5-point star standing upright facing +Z, origin bottom-centre
//   coinMesh(r, c)                thick coin facing +Z with rim and emblem, bottom-centre
//   heart(size, c)                puffy heart facing +Z, bottom-centre
//   cloud(size, c, o)             cluster of puffs, bottom-centre
//   blob(r, c, o, sx, sy, sz)     squashed sphere, bottom-centre
//   capsule(r, len, c, o)         vertical capsule, bottom-centre
//   leafBall(r, c)                low-poly bumpy foliage ball, bottom-centre
//   sparkleRing(r, c)             thin glowing ring lying flat (for pickups), y=0
//   glow(c)                       unlit emissive material helper (MeshBasicMaterial, cached)
//   at(obj, x,y,z, ry=0, rx=0, rz=0)  position/rotate helper returning obj
//   shadowless(obj)               turn off castShadow under obj (for decals / translucent stuff)
// V1-08 Terrain additions (scale-correct building blocks; franchise streams use these instead of fixed UVs / fixed counts):
//   boxUV(geo, scale, metresPerTile, opts)   world-metre UVs in place (terrain/index.js); opts.mode 'box'|'cyl'|'top'
//   partScale(part) -> [sx,sy,sz]
//   tiled(geo, material, {scale, tile=1, mode='box', offset}) -> Mesh whose texture tiles per world metre at that part scale
//   tiledBox(w,h,d, material, {scale, tile, radius}) / tiledCyl(rTop,rBot,h, material, {scale, tile, seg}) -> Mesh (bottom-centre)
//   repeatAlong(builder(i, s, n) -> Object3D, length, pitch, {axis:'x'|'y'|'z', scale, counter:'axis'|'all'|'none', from})
//        -> Group. length / pitch are WORLD metres; pieces are laid along the local axis (centred, or from opts.from) and
//        counter-scaled against the part scale so a scaled fence gets more pickets instead of fat ones.
//   repeatCount(length, pitch) -> n  (same rounding as repeatAlong, for colliders that must match)
//   soilInfo(style) -> {top, side, topTile, sideTile, vTile} materials + tiling for any style (built-in or registered)
//   registerSoil(name, {top:[kind, color], side?:[kind, color], lip?, body?, topTile?, sideTile?, vTile?, label?})
//   SOIL_STYLES (getter) -> style names;  soilLabel(style)
//   decal(material) -> material flagged userData.decal (images that SHOULD scale with the part: sign faces, posters, emblems)
//        V2-11: returns a polygon-offset (layer 1) variant, so a decal never z-fights its backing face at any size / distance
// V2-11 any-size helpers (PLAN3 section 8):
//   layered(material, n=1) -> cached polygon-offset variant (n 1..4: higher wins) for trims / stripes / decals lying ON a face
//   trim(obj, n=1) -> obj with every mesh material swapped for its layered variant (returns obj)
//   trimOffset(scale, axis='y', world=0.004, local=null) -> LOCAL offset for a trim sitting proud of a face: a constant
//        WORLD gap (default 4 mm) at any part scale (local / scale) instead of a gap that grows 64x (floating trims) or
//        shrinks to nothing at 0.25x (z-fight). Give local = the design gap at 1x to keep it when it is already larger.
//   inset(scale, world=0.004) -> [x, y, z] local amounts for pulling a face in by a constant world distance
//   noCoplanar(rLocal, scale, world=0.006) -> radius pulled in by a constant world distance (cores inside swept rings etc.)
const col = (c) => (typeof c === 'string' ? COLORS[c] ?? 0xff00ff : c);
// p1_texture: a primitive's own UVs map the whole texture onto every face whatever its size, so a repeating PATTERN (tex()
// kinds, franchise patterns tagged map.userData.pattern) smears into streaks on thin faces (a 5 cm plank edge, a kart pad's
// rim, a coin's band) and stretches on long ones. isoUV re-projects such primitives per face (box; true cylinders wrap) at the
// mesh's own mean texel density, so the look keeps its scale (a checkered flag still shows its checks) but every face is
// square-textured. Tagged geo.userData.isoTile so reroundToScale can redo it; tileToScale then keeps it per metre.
const ISO_BOX = new Set(['BoxGeometry', 'RoundedBoxGeometry', 'ExtrudeGeometry', 'ShapeGeometry', 'PlaneGeometry', 'IcosahedronGeometry', 'DodecahedronGeometry', 'SphereGeometry']);
const ISO_SKIP = new Set(['soil', 'tbsoil', 'ripple', 'foam', 'streaks']); // clamped lip texture / flowing water: their own mapping
export function patternMap(m) {
  const t = m && !Array.isArray(m) && !m.userData?.decal ? m.map : null;
  return t && t.wrapS === THREE.RepeatWrapping && t.wrapT === THREE.RepeatWrapping && ((t.userData?.kind && !ISO_SKIP.has(t.userData.kind)) || t.userData?.pattern) ? t : null;
}
// metre UVs on a Cone / Cylinder(-frustum) geometry still on its own Y axis (call before rotating it): sides unrolled exactly
export function coneUV(geo) {
  const cp = geo?.parameters; if (!cp || !geo.attributes?.uv) return geo;
  const rt = geo.type === 'ConeGeometry' ? 0 : cp.radiusTop, rb = geo.type === 'ConeGeometry' ? cp.radius : cp.radiusBottom, dr = rb - rt;
  const sinA = Math.abs(dr) < 1e-6 ? 0 : Math.abs(dr) / Math.hypot(dr, cp.height || 1e-6);
  if (!sinA) boxUV(geo, 1, 1, { mode: 'cyl', radius: rt }); else boxUV(geo, 1, 1, { mode: 'cone', sinA, up: dr >= 0 ? 1 : -1 });
  geo.userData.worldUV = [1, 1, 1]; geo.userData.isoTile = { tile: 1, mode: sinA ? 'cone' : 'cyl' }; return geo;
}
export function isoUV(geo, m) {
  if (!geo?.attributes?.uv || geo.userData?.worldUV || geo.userData?.isoTile || !patternMap(m)) return geo;
  const P = geo.attributes.position; const cyl = geo.type === 'CylinderGeometry' && Math.abs((geo.parameters?.radiusTop ?? 1) - (geo.parameters?.radiusBottom ?? 1)) < 1e-6 && geo.parameters?.thetaLength >= Math.PI * 2 - 1e-6;
  // p2_reds: cones / frustums (fold paper cones, pines, pots) unroll exactly (terrain boxUV 'cone')
  const cp = (geo.type === 'ConeGeometry' || geo.type === 'CylinderGeometry') && !cyl && geo.parameters?.thetaLength >= Math.PI * 2 - 1e-6 ? geo.parameters : null;
  const cone = cp ? { rt: geo.type === 'ConeGeometry' ? 0 : cp.radiusTop, rb: geo.type === 'ConeGeometry' ? cp.radius : cp.radiusBottom, h: cp.height } : null;
  // (only while the geometry still stands on its own Y axis: a cone rotated / moved before kit.mesh keeps its UVs)
  if (cone) { const rMax = Math.max(cone.rt, cone.rb) * 1.02 + 1e-4; for (let i = 0; i < P.count; i += 7) if (Math.hypot(P.getX(i), P.getZ(i)) > rMax) { cone.off = true; break; } }
  if (cone && !cone.off && geo.attributes.uv) return coneUV(geo);
  if (!ISO_BOX.has(geo.type) && !cyl) return geo;
  // authored mean density: sqrt(UV area / surface area)
  const U = geo.attributes.uv, I = geo.index, n = I ? I.count : P.count; let ua = 0, aa = 0;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (let i = 0; i + 2 < n; i += 3) {
    const i0 = I ? I.getX(i) : i, i1 = I ? I.getX(i + 1) : i + 1, i2 = I ? I.getX(i + 2) : i + 2;
    A.fromBufferAttribute(P, i0); B.fromBufferAttribute(P, i1).sub(A); C.fromBufferAttribute(P, i2).sub(A); aa += B.cross(C).length() / 2;
    const u0 = U.getX(i0), v0 = U.getY(i0); ua += Math.abs((U.getX(i1) - u0) * (U.getY(i2) - v0) - (U.getX(i2) - u0) * (U.getY(i1) - v0)) / 2;
  }
  if (!(ua > 0 && aa > 0)) return geo;
  let tile = Math.sqrt(aa / ua);
  if (cyl) { const r = geo.parameters.radiusTop; const C2 = Math.PI * 2 * r; tile = C2 / Math.max(1, Math.round(C2 / tile)); } // whole repeats round: no seam
  boxUV(geo, 1, tile, { mode: cyl ? 'cyl' : 'box', ...(cyl ? { radius: geo.parameters.radiusTop } : {}) });
  geo.userData.worldUV = [1, 1, 1]; geo.userData.isoTile = { tile, mode: cyl ? 'cyl' : 'box' };
  return geo;
}
// See-through meshes (opacity < 0.8, or transparent below 0.9) do not cast shadows: a ghost/glass part casting a solid shadow
// reads wrong. Fully invisible meshes (opacity <= 0.05, e.g. gloom Shadow Bridge) keep their shadow on purpose.
const seeThrough = (m) => { const ms = Array.isArray(m) ? m : [m]; return ms.length > 0 && ms.every((x) => x && x.opacity > 0.05 && (x.opacity < 0.8 || (x.transparent && x.opacity < 0.9))); };
const finish = (m) => { m.traverse((o) => { if (o.isMesh) { o.castShadow = !seeThrough(o.material); o.receiveShadow = true; } }); return m; };
const lift = (geo, h) => { geo.translate(0, h / 2, 0); return geo; };
const basicCache = new Map();
// S3 sweep: rounded box whose corner rounding stays CIRCULAR in world space under a non-uniform part scale. Without `scale`
// r is a local radius (old behaviour). With `scale` ([sx,sy,sz] part scale) r is a WORLD radius: the box is built at its world
// size and squashed back by 1/scale (normals follow the inverse transpose), so a 1x16x1 block keeps 12 cm round edges instead
// of 2 m tall elliptical ones (and its top stays flat out to the same edge as its box collider).
function roundedGeo(w, h, d, r, scale) {
  const s = scale == null ? null : scale3(scale);
  if (!s || (s[0] === 1 && s[1] === 1 && s[2] === 1)) { const rr = Math.max(0.001, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)); const g = lift(new RoundedBoxGeometry(w, h, d, 2, rr), h); g.userData.rounded = { w, h, d, r: rr }; g.userData.worldBevel = !!s; return g; } // tag: reroundToScale can rebuild it for a stretched part
  const W = w * s[0], H = h * s[1], D = d * s[2];
  const g = new RoundedBoxGeometry(W, H, D, 2, Math.max(0.001 * Math.min(...s), Math.min(r, W / 2 - 0.001 * s[0], H / 2 - 0.001 * s[1], D / 2 - 0.001 * s[2])));
  g.scale(1 / s[0], 1 / s[1], 1 / s[2]);
  g.userData.worldBevel = true;
  return lift(g, h);
}

// p1_texture: every face keeps an isotropic, world-metre texel density at any part scale / shape parameter:
//   tops      planar XZ; a face the scale (or the shape) makes steeper than 45 deg projects onto the vertical plane it faces
//   sides     tiling textures: box projection (u along the face, v = world height); never the old "depth below the top"
//             V, which sheared the pattern under a sloped top edge (a resized Inner Corner showed streak lines)
//   lip soils (grass lip over a dirt body, clamped 4 m texture): only a LIP_BAND strip under every top edge follows the
//             edge (rotated to it, isometric, perpendicular depth); the body below is planar in world height and the
//             material repeats it past 4 m (materials.js TB_SOILWRAP), so tall faces no longer smear the last texel row
//   bottoms   planar XZ (was one constant V: streaks on every underside: arches, overhangs, floating pieces)
const LIP_BAND = 0.5;
function terrainGeo(src, top, scale = [1, 1, 1], topTile = 2, sideTile = 2, topThreshold = 0.6, isTop = null, vTile = 4, radialU = false, lip = false) {
  const geo = src.index ? src.toNonIndexed() : src;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const P = geo.attributes.position.array, N = geo.attributes.normal.array;
  const triCount = P.length / 9;
  const topTris = [], sideTris = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const [sx, sy, sz] = scale;
  // Classify in the space in which the shape was built. Ramps keep
  // their authored top when stretched. A round-over is built in world
  // metres, then inverse-scaled. Its local normal can put the middle of
  // the cap in the side group, where a flat face samples underside soil.
  // Texture projection always uses the final dimensions.
  const worldBevel = src.userData.worldBevel;
  const ns = new THREE.Vector3();
  const onTop = (v) => Math.abs(top(v.x, v.z) - v.y) < 0.08; // loose: shapes pass a neighbourhood-max top (see shapes.js stepTop)
  let H = -Infinity;
  for (let t = 0; t < triCount; t++) {
    a.fromArray(P, t * 9); b.fromArray(P, t * 9 + 3); c.fromArray(P, t * 9 + 6); H = Math.max(H, a.y, b.y, c.y);
    n.subVectors(c, b).cross(a.clone().sub(b)); ns.set(n.x / sx, n.y / sy, n.z / sz).normalize(); n.normalize();
    // a steep face that IS the top surface (cone flank, 60 deg slope) has no depth below the top, so the side texture would
    // collapse to its lip row; it keeps the top material with a vertical projection instead
    const surf = !isTop && n.y > 0.05 && typeof top === 'function' && onTop(a) && onTop(b) && onTop(c);
    const face = worldBevel ? ns : n;
    if (surf || (isTop ? isTop(face) : face.y > topThreshold)) topTris.push([t, n.x, n.y, n.z, Math.abs(ns.y) < Math.max(Math.abs(ns.x), Math.abs(ns.z)) ? (Math.abs(ns.x) > Math.abs(ns.z) ? 1 : 2) * (Math.sign(Math.abs(ns.x) > Math.abs(ns.z) ? ns.x : ns.z) || 1) : 0]);
    else sideTris.push([t, ns.x, n.y, ns.z, ns.y]); // horizontal axis from the SCALED normal (a curved wall stretched 4x)
  }
  H = (Number.isFinite(H) ? H : 0) * sy;
  // radial U on a cylinder stretched into an ellipse: true arc length (numeric table of the ellipse's speed)
  const arc = radialU === true && Math.abs(sx - sz) > 1e-6 ? ellipseArc(sx, sz) : null;
  const topFn = typeof top === 'function' ? top : () => top;
  const Tw = (x, z) => topFn(x, z) * sy;
  const pos = [], nor = [], uv = [];
  const put = (x, y, z, nx, ny, nz, u, v) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(u, v); };
  for (const [t, , , , steep] of topTris) {
    for (let k = 0; k < 3; k++) {
      const i = t * 9 + k * 3; const x = P[i], y = P[i + 1], z = P[i + 2]; let u, v;
      if (steep) { const ax = Math.abs(steep) === 1; u = (ax ? -z * sz * Math.sign(steep) : x * sx * Math.sign(steep)) / topTile; v = (y * sy) / topTile; }
      else { u = (x * sx) / topTile; v = (-z * sz) / topTile; }
      put(x, y, z, N[i], N[i + 1], N[i + 2], u, v);
    }
  }
  const nTop = pos.length / 3;
  const bodyV = (yw) => (yw - H) / vTile - 0.5; // lip soils: always < 0.5, the band the material repeats
  // arc length of the top edge along a box-projected face line, from a = 0 to a (world metres)
  const edgeArc = (axisX, sgn, fixed, a1) => {
    const m = Math.max(8, Math.min(96, Math.ceil(Math.abs(a1) / 0.05))); let s = 0, prev = null;
    for (let j = 0; j <= m; j++) {
      const aa = (a1 * j) / m; const T = axisX ? Tw(aa / (sgn * sx), fixed) : Tw(fixed, -aa / (sgn * sz));
      if (prev != null) { const da = a1 / m; s += Math.sign(da) * Math.hypot(da, T - prev); } prev = T;
    }
    return s;
  };
  // radial U only wraps true cylinders: on a sphere / cone / torus flank u = angle x radius shears with the radius (a ball's
  // lower half, a spire's tip); those meshes take the box projection like any other side
  const flat = (nx, nsy, nz) => Math.abs(nsy) >= Math.max(Math.abs(nx), Math.abs(nz)); // dominant axis of the scaled normal is Y
  if (radialU && sideTris.some(([, nx, ny, nz, nsy]) => (Math.abs(ny) > 0.2 || Math.abs(nsy) > 0.2) && !flat(nx, nsy, nz))) radialU = false;
  for (const [t, nx, ny, nz, nsy] of sideTris) {
    let wrap = false;
    if (radialU) { const an = [0, 1, 2].map((k) => Math.atan2(P[t * 9 + k * 3], P[t * 9 + k * 3 + 2])); wrap = Math.max(...an) - Math.min(...an) > Math.PI; }
    const axisX = !(Math.abs(nx) > Math.abs(nz)), sgn = axisX ? Math.sign(nz || 1) : Math.sign(nx || 1);
    const V = [0, 1, 2].map((k) => {
      const i = t * 9 + k * 3; const x = P[i], y = P[i + 1], z = P[i + 2]; let av;
      if (radialU === 'world') { let an = Math.atan2(x * sx, z * sz); if (wrap && an < 0) an += Math.PI * 2; av = an * Math.hypot(x * sx, z * sz); } // round after scaling
      else if (radialU) { let an = Math.atan2(x, z); if (wrap && an < 0) an += Math.PI * 2; av = arc ? arc(an) * Math.hypot(x, z) : an * (radialU === true ? Math.hypot(x * sx, z * sz) : radialU); }
      else av = axisX ? x * sx * sgn : -z * sz * sgn;
      return { x, y, z, nx: N[i], ny: N[i + 1], nz: N[i + 2], a: av, yw: y * sy };
    });
    if (flat(nx, nsy, nz)) { // underside, or a face the scale lays flat (log flank at [1,16,1]): planar XZ (in world metres, so a log's
      // underside stretched tall is a wall again and takes the box projection below)
      for (const p of V) put(p.x, p.y, p.z, p.nx, p.ny, p.nz, (p.x * sx) / sideTile, lip ? (p.z * sz) / vTile - 512 : (p.z * sz) / sideTile);
      continue;
    }
    if (!lip) { for (const p of V) put(p.x, p.y, p.z, p.nx, p.ny, p.nz, p.a / sideTile, 1 + (p.yw - H) / sideTile); continue; }
    // lip soil: straight top edge over this triangle (line through the top at its two extreme a)
    let iA = 0, iB = 0; for (let k = 1; k < 3; k++) { if (V[k].a < V[iA].a) iA = k; if (V[k].a > V[iB].a) iB = k; }
    for (const p of V) p.T = Tw(p.x, p.z);
    const A = V[iA], B = V[iB], da = B.a - A.a;
    let kk = 0, T0 = Math.max(V[0].T, V[1].T, V[2].T), a0 = A.a, ok = nsy > -0.2;
    if (da > 1e-5) {
      kk = Math.max(-50, Math.min(50, (B.T - A.T) / da)); T0 = A.T;
      const C = V[3 - iA - iB] || V[0]; if (Math.abs(C.T - (T0 + kk * (C.a - a0))) > 0.02 + 0.05 * Math.abs(B.T - A.T)) ok = false; // stepped / irregular edge: body only
    }
    const cc = 1 / Math.sqrt(1 + kk * kk);
    const S0 = !ok ? 0 : radialU ? a0 : edgeArc(axisX, sgn, axisX ? A.z : A.x, a0);
    for (const p of V) p.d = ok ? (T0 + kk * (p.a - a0) - p.yw) * cc : Infinity;
    if (V.some((p) => p.d < -0.03)) { for (const p of V) p.d = Infinity; } // a vertex above that top (jagged rock, stair riser corner): body only
    for (const p of V) p.d = Math.max(0, p.d);
    const strip = (p) => [(S0 + (p.a - a0) / cc - p.d * kk) / sideTile, 1 - p.d / vTile];
    const body = (p) => [p.a / sideTile, bodyV(p.yw)];
    const emitPoly = (poly, fn) => { for (let k = 1; k + 1 < poly.length; k++) for (const p of [poly[0], poly[k], poly[k + 1]]) { const [u, v] = fn(p); put(p.x, p.y, p.z, p.nx, p.ny, p.nz, u, v); } };
    if (!ok || V.every((p) => p.d >= LIP_BAND)) { emitPoly(V, body); continue; }
    if (V.every((p) => p.d <= LIP_BAND)) { emitPoly(V, strip); continue; }
    // split at the band's lower edge (d is linear over the triangle): upper polygon follows the edge, lower is planar body
    const up = [], lo = [];
    for (let k = 0; k < 3; k++) {
      const p = V[k], q = V[(k + 1) % 3];
      (p.d <= LIP_BAND ? up : lo).push(p);
      if ((p.d - LIP_BAND) * (q.d - LIP_BAND) < 0) {
        const f = (LIP_BAND - p.d) / (q.d - p.d); const L = (m) => p[m] + (q[m] - p[m]) * f;
        const r = { x: L('x'), y: L('y'), z: L('z'), nx: L('nx'), ny: L('ny'), nz: L('nz'), a: L('a'), yw: L('yw'), d: LIP_BAND };
        up.push(r); lo.push(r);
      }
    }
    if (up.length >= 3) emitPoly(up, strip); if (lo.length >= 3) emitPoly(lo, body);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.addGroup(0, nTop, 0); g.addGroup(nTop, pos.length / 3 - nTop, 1);
  g.userData.worldUV = true; // world-metre UVs with the soil lip aligned to the top: tileToScale never rescales it (pass `scale` instead)
  return g;
}

// Soil styles. lip/body styles use the 4 m tall 'soil' side texture (grass lip on dirt); others tile 1-2 m.
// topTile/sideTile/vTile: metres per texture repeat (defaults by kind, see soilInfo).
const SOILS = {
  grass: { label: 'Meadow grass', top: ['checker', 0x7ad94f], lip: 0x6fd44a, body: 0xc98a4b },
  sand: { label: 'Beach sand', top: ['checker', 0xf5dd96], lip: 0xf7e2a2, body: 0xe2b56e },
  snow: { label: 'Snow', top: ['checker', 0xf7fbff], lip: 0xf4f8ff, body: 0x9fb4cf },
  dirt: { label: 'Dirt', top: ['checker', 0xc98a4b], lip: 0xb87a3f, body: 0xc98a4b },
  stone: { label: 'Stone', top: ['stone', 0xc4cbd6], side: ['stone', 0xb0b8c4] },
  checker: { label: 'Toy checker', top: ['checker', 0xffffff], side: ['checker', 0xf0f0f0], topTile: 2, sideTile: 2, vTile: 2 },
  sandstone: { label: 'Sandstone', top: ['checker', 0xf3cf94], side: ['strata', 0xe9a96a], vTile: 2, sideTile: 2 },
  candy: { label: 'Cake', top: ['checker', 0xffb8dc], lip: 0xff86c0, body: 0xfff1e0 },
  ice: { label: 'Ice', top: ['ice', 0xd6f3ff], side: ['ice', 0xa9dcf5] },
  castle: { label: 'Castle', top: ['stone', 0xcfd4dc], side: ['stone', 0xb3bac6] },
  // V1-08: universal styles for the shapes pack and franchise streams
  moss: { label: 'Mossy rock', top: ['checker', 0x74c450], side: ['stone', 0x9aa3ad] },
  jungle: { label: 'Jungle', top: ['checker', 0x47b04a], lip: 0x3fa046, body: 0x7a5233 },
  autumn: { label: 'Autumn', top: ['checker', 0xe9a04a], lip: 0xe08a3a, body: 0xa86f45 },
  mud: { label: 'Mud', top: ['checker', 0x8a6a48], lip: 0x7a5a3a, body: 0x5e4630 },
  rock: { label: 'Rock', top: ['stone', 0xb9b2a6], side: ['strata', 0xa89f92], vTile: 2, sideTile: 2 },
  brick: { label: 'Brick', top: ['stone', 0xd8cfc4], side: ['brick', 0xe0906a] },
  wood: { label: 'Wood', top: ['planks', 0xd39a5c], side: ['planks', 0xb0703a] },
  metal: { label: 'Metal', top: ['metal', 0xc8d0da], side: ['metal', 0xa9b3bf] },
  tiles: { label: 'Tiles', top: ['tiles', 0xf2f2f2], side: ['tiles', 0xdcdcdc] },
  paper: { label: 'Paper', top: ['paper', 0xf6eedd], side: ['paper', 0xe3d2b0] },
  cloud: { label: 'Cloud', top: ['dots', 0xffffff], side: ['dots', 0xe8f0ff] },
  crystal: { label: 'Crystal', top: ['ice', 0xeadcff], side: ['ice', 0xc4a6ff] },
  lava: { label: 'Lava rock', top: ['cracks', 0xffffff], side: ['cracks', 0xd8d8d8], vTile: 2, sideTile: 2, topTile: 2 },
  asphalt: { label: 'Asphalt road', top: ['asphalt', 0x5d626e], side: ['stone', 0xa3a9b3], topTile: 2 },
  neon: { label: 'Neon grid', top: ['grid', 0xffffff], side: ['grid', 0xcfd6ff], vTile: 2, sideTile: 2, topTile: 2 },
  // TOYBOX successor soils (core terrain default: tb_meadow)
  tb_meadow: { label: 'Meadow', top: ['tbgrass', 0x8fd65e], lip: 0x7ccb4f, body: 0xbb8653, lipKind: 'tbsoil', topTile: 3 },
  tb_sand: { label: 'Sand', top: ['tbgrass', 0xf4dc98], lip: 0xf1d68e, body: 0xdcae6c, lipKind: 'tbsoil', topTile: 3 },
  tb_snow: { label: 'Snow', top: ['tbgrass', 0xf6faff], lip: 0xf4f8ff, body: 0x9fb2cc, lipKind: 'tbsoil', topTile: 3 },
  tb_dirt: { label: 'Dirt path', top: ['tbgrass', 0xcf9a62], lip: 0xc28c56, body: 0xa9744a, lipKind: 'tbsoil', topTile: 3 },
  tb_stone: { label: 'Flagstone', top: ['tbstone', 0xc9c3b6], side: ['tbstone', 0xb2ab9c], topTile: 2, sideTile: 2 },
};
const isLip = (s) => !s.side && s.lip != null;
function soilInfoOf(style) {
  const s = SOILS[style] || SOILS.grass;
  const sideTile = s.sideTile ?? (isLip(s) ? 2 : 1); // a repeating side texture is square: V tiles like U unless a style says otherwise
  return { topTile: s.topTile ?? (s.top[0] === 'checker' ? 2 : 1), sideTile, vTile: s.vTile ?? (isLip(s) ? 4 : sideTile) };
}

export const kit = {
  THREE, COLORS, mat: (c, o) => mat(col(c), o), col,
  texMat: (kind, c = 0xffffff, o) => texMat(kind, col(c), o), tex, shared,
  group: (...children) => { const g = new THREE.Group(); for (const c of children) if (c) g.add(c); return g; },
  mesh: (geo, c, o) => { const m = c && c.isMaterial ? c : mat(col(c), o); return finish(new THREE.Mesh(isoUV(geo, m), m)); },
  box: (w, h, d, c, o) => kit.mesh(lift(new THREE.BoxGeometry(w, h, d), h), c, o),
  roundedBox: (w, h, d, r, c, o) => {
    return kit.mesh(roundedGeo(w, h, d, r ?? 0.1), c, o);
  },
  cyl: (rTop, rBot, h, c, seg = 24, o) => kit.mesh(lift(new THREE.CylinderGeometry(rTop, rBot, h, seg), h), c, o),
  disc: (r, h, c, o) => kit.cyl(r, r, h, c, 32, o),
  cone: (r, h, c, seg = 20, o) => kit.mesh(lift(new THREE.ConeGeometry(r, h, seg), h), c, o),
  sphere: (r, c, o) => { const g = new THREE.SphereGeometry(r, 20, 14); g.translate(0, r, 0); return kit.mesh(g, c, o); },
  torus: (R, r, c, o) => { const g = new THREE.TorusGeometry(R, r, 10, 28); g.translate(0, R + r, 0); return kit.mesh(g, c, o); },
  // ramp rising toward +Z, low edge at -Z
  wedge: (w, h, d, c, o) => kit.mesh(wedgeGeo(w, h, d), c, o),
  // concave quarter pipe rising toward +Z
  quarterPipe: (w, h, d, c, o) => kit.mesh(quarterPipeGeo(w, h, d), c, o),
  // arch along Z
  arch: (w, h, d, thickness, c, o) => kit.mesh(archGeo(w, h, d, thickness), c, o),
  // the same arch turned to face +Z: a doorway / tunnel mouth spanning X (span wide, depth deep along Z). p2: arch() spans Z (a bridge)
  archX: (span, h, depth, thickness, c, o) => kit.mesh(archGeo(depth, h, span, thickness).rotateY(Math.PI / 2), c, o),
  // pair of cartoon eyes facing +Z, centred at origin
  eyes: (size = 0.18, spacing = 0.22) => {
    const g = new THREE.Group();
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.SphereGeometry(size, 14, 10), mat(0xffffff)); w.scale.set(0.8, 1.1, 0.5); w.position.set(sx * spacing, 0, 0);
      const p = new THREE.Mesh(new THREE.SphereGeometry(size * 0.5, 10, 8), mat(0x111122)); p.scale.set(1, 1.15, 0.6); p.position.set(sx * spacing, -size * 0.05, size * 0.38);
      const s = new THREE.Mesh(new THREE.SphereGeometry(size * 0.16, 6, 5), kit.glow(0xffffff)); s.position.set(sx * spacing + size * 0.12, size * 0.18, size * 0.52);
      g.add(w, p, s);
    }
    return g;
  },

  // ---------- additions ----------
  geo: { wedge: (...a) => wedgeGeo(...a), quarterPipe: (...a) => quarterPipeGeo(...a), arch: (...a) => archGeo(...a), rounded: (w, h, d, r, scale) => roundedGeo(w, h, d, r, scale) },
  terrain: (geo, { top = 1, scale = [1, 1, 1], topMat, sideMat, topTile = 2, sideTile = 2, topThreshold = 0.6, isTop = null, vTile = 4, radialU = false, lip } = {}) => {
    const sm = sideMat || topMat; const lp = lip ?? (sm?.map ? !!sm.map.userData?.soil : vTile >= 3); // lip soil: clamped soil side texture
    return finish(new THREE.Mesh(terrainGeo(geo, top, scale3(scale), topTile, sideTile, topThreshold, isTop, vTile, radialU, lp), [topMat, sm]));
  },
  soilMats: (style = 'grass', o = {}) => {
    const s = SOILS[style] || SOILS.grass;
    const top = texMat(s.top[0], s.top[1], o);
    const so = { ao: 0.38, ...o };
    const side = s.side ? texMat(s.side[0], s.side[1], so) : texMat(`${s.lipKind || 'soil'}:0x${s.lip.toString(16)}:0x${s.body.toString(16)}`, 0xffffff, so);
    return { top, side };
  },
  landBlock: (w, h, d, style = 'grass', { radius = 0.12, scale = [1, 1, 1] } = {}) => {
    const m = kit.soilInfo(style); scale = scale3(scale);
    const geo = kit.geo.rounded(w, h, d, radius, scale);
    return kit.terrain(geo, { top: h, scale, topMat: m.top, sideMat: m.side, topTile: m.topTile, sideTile: m.sideTile, vTile: m.vTile });
  },
  // ---------- V1-08 terrain additions ----------
  boxUV, partScale,
  tiled: (geo, material, { scale = 1, tile = 1, mode = 'box', offset } = {}) => finish(new THREE.Mesh(boxUV(geo, scale, tile, { mode, offset }), material)),
  tiledBox: (w, h, d, material, { scale = 1, tile = 1, radius = 0 } = {}) => {
    const sc = scale3(scale);
    const geo = radius > 0 ? kit.geo.rounded(w, h, d, radius, sc) : lift(new THREE.BoxGeometry(w, h, d), h);
    return kit.tiled(geo, material, { scale: sc, tile });
  },
  tiledCyl: (rTop, rBot, h, material, { scale = 1, tile = 1, seg = 24 } = {}) => kit.tiled(lift(new THREE.CylinderGeometry(rTop, rBot, h, seg), h), material, { scale, tile, mode: 'cyl' }),
  repeatCount: (length, pitch) => Math.max(1, Math.min(4096, Math.round(length / pitch))),
  repeatAlong: (builder, length, pitch, { axis = 'x', scale = 1, counter = 'axis', from = null } = {}) => {
    const sc = scale3(scale); const ai = axis === 'y' ? 1 : axis === 'z' ? 2 : 0; const g = new THREE.Group();
    const start = from == null ? -length / 2 : from;
    repeatAlong((i, s, n) => {
      const o = builder(i, s, n); if (!o || !o.isObject3D) return o;
      const local = (start + s) / sc[ai];
      const p = new THREE.Group(); p.add(o); p.position.setComponent(ai, local);
      if (counter === 'all') p.scale.set(1 / sc[0], 1 / sc[1], 1 / sc[2]); else if (counter === 'axis') p.scale.setComponent(ai, 1 / sc[ai]);
      g.add(p); return o;
    }, length, pitch);
    return g;
  },
  soilInfo: (style = 'grass', o = {}) => ({ ...kit.soilMats(style, o), ...soilInfoOf(style), style: SOILS[style] ? style : 'grass' }),
  registerSoil: (name, spec = {}) => { if (!name || !spec.top) return false; SOILS[name] = { label: spec.label || name, ...spec }; noteSoil(name, spec.label); return true; },
  get SOIL_STYLES() { return Object.keys(SOILS); },
  soilLabel: (style) => SOILS[style]?.label || style,
  decal: (material) => { if (!material) return material; const m = layered(material, 1); material.userData.decal = true; m.userData.decal = true; return m; },
  layered: (material, n = 1) => layered(material, n),
  trim: (obj, n = 1) => { obj?.traverse?.((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map((m) => layered(m, n)) : layered(o.material, n); }); return obj; },
  trimOffset: (scale, axis = 'y', world = 0.004, local = null) => { const sc = scale3(scale); const k = sc[axis === 'x' ? 0 : axis === 'z' ? 2 : 1] || 1; const w = world / k; return local == null ? w : Math.max(w, Math.min(local, (world * 4) / k)); },
  inset: (scale, world = 0.004) => scale3(scale).map((k) => world / (k || 1)),
  noCoplanar: (rLocal, scale, world = 0.006) => { const sc = scale3(scale); return Math.max(rLocal * 0.5, rLocal - world / (Math.min(sc[0], sc[2]) || 1)); },
  star: (r = 0.5, depth = 0.25, c = 'gold', o) => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.48 : r; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; i ? s.lineTo(x, y) : s.moveTo(x, y); }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.35, bevelSize: r * 0.08, bevelSegments: 2 });
    g.translate(0, 0, -depth / 2); g.computeBoundingBox(); g.translate(0, -g.boundingBox.min.y, 0);
    return kit.mesh(g, c, o);
  },
  coinMesh: (r = 0.4, c = 'gold') => {
    const g = new THREE.Group();
    const body = new THREE.CylinderGeometry(r, r, r * 0.22, 24); body.rotateX(Math.PI / 2); body.translate(0, r, 0);
    g.add(finish(new THREE.Mesh(body, mat(col(c), { emissive: 0x553300 }))));
    const inner = new THREE.CylinderGeometry(r * 0.68, r * 0.68, r * 0.28, 24); inner.rotateX(Math.PI / 2); inner.translate(0, r, 0);
    g.add(finish(new THREE.Mesh(inner, mat(0xffe27a, { emissive: 0x664400 }))));
    const bar = new THREE.BoxGeometry(r * 0.16, r * 0.8, r * 0.34); bar.translate(0, r, 0);
    g.add(finish(new THREE.Mesh(bar, mat(0xf0a800, { emissive: 0x442200 }))));
    return g;
  },
  heart: (size = 0.5, c = 'red', o) => {
    const s = new THREE.Shape(); const k = size;
    s.moveTo(0, -k * 0.9); s.bezierCurveTo(k * 0.2, -k * 0.6, k * 1.05, -k * 0.2, k * 0.95, k * 0.3);
    s.bezierCurveTo(k * 0.88, k * 0.85, k * 0.2, k * 0.9, 0, k * 0.45);
    s.bezierCurveTo(-k * 0.2, k * 0.9, -k * 0.88, k * 0.85, -k * 0.95, k * 0.3);
    s.bezierCurveTo(-k * 1.05, -k * 0.2, -k * 0.2, -k * 0.6, 0, -k * 0.9);
    const g = new THREE.ExtrudeGeometry(s, { depth: k * 0.3, bevelEnabled: true, bevelThickness: k * 0.18, bevelSize: k * 0.14, bevelSegments: 3, curveSegments: 10 });
    g.translate(0, 0, -k * 0.15); g.computeBoundingBox(); g.translate(0, -g.boundingBox.min.y, 0);
    return kit.mesh(g, c, o);
  },
  cloud: (size = 1, c = 'cloud', o) => {
    const g = new THREE.Group();
    const puffs = [[0, 0.45, 0, 0.6], [0.6, 0.35, 0.1, 0.45], [-0.6, 0.35, -0.05, 0.48], [0.25, 0.7, -0.1, 0.42], [-0.3, 0.65, 0.15, 0.4], [1.05, 0.25, 0, 0.3], [-1.05, 0.25, 0.05, 0.3]];
    for (const [x, y, z, r] of puffs) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * size, 2), mat(col(c), o)); m.position.set(x * size, y * size, z * size); m.scale.y = 0.85; g.add(m); }
    return finish(g);
  },
  blob: (r, c, o, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 18, 12); g.scale(sx, sy, sz); g.translate(0, r * sy, 0); return kit.mesh(g, c, o); },
  capsule: (r, len, c, o) => { const g = new THREE.CapsuleGeometry(r, len, 6, 14); g.translate(0, len / 2 + r, 0); return kit.mesh(g, c, o); },
  leafBall: (r = 1, c = 'leaf') => {
    const g = new THREE.IcosahedronGeometry(r, 1); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); const k = 1 + 0.08 * Math.sin(v.x * 7.1 + v.y * 3.3) * Math.cos(v.z * 5.7); v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); g.translate(0, r, 0); const m = kit.mesh(g, c); m.userData.passable = 'foliage'; return m; // p1_collide: foliage is passable by design (src/collision/passable.js)
  },
  glow: (c, opts = {}) => {
    const key = col(c) + '|' + (opts.opacity ?? 1) + '|' + (opts.side ?? 0);
    if (!basicCache.has(key)) basicCache.set(key, new THREE.MeshBasicMaterial({ color: col(c), transparent: (opts.opacity ?? 1) < 1, opacity: opts.opacity ?? 1, depthWrite: (opts.opacity ?? 1) >= 1, side: opts.side ?? THREE.FrontSide, toneMapped: false }));
    return basicCache.get(key);
  },
  sparkleRing: (r = 0.5, c = 'white') => { const g = new THREE.TorusGeometry(r, 0.035, 6, 32); g.rotateX(Math.PI / 2); const m = new THREE.Mesh(g, kit.glow(c, { opacity: 0.8 })); return m; },
  at: (obj, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => { obj.position.set(x, y, z); obj.rotation.set(rx, ry, rz); return obj; },
  shadowless: (obj) => { obj.traverse((o) => { if (o.isMesh) o.castShadow = false; }); return obj; },
};

function wedgeGeo(w, h, d) {
  const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(d / 2, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(w / 2, 0, 0); return g;
}
function quarterPipeGeo(w, h, d) {
  const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(d / 2, h);
  for (let i = 1; i <= 16; i++) { const t = 1 - i / 16; s.lineTo(-d / 2 + d * t, h * (1 - Math.sqrt(1 - t * t))); }
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 16 }); g.rotateY(-Math.PI / 2); g.translate(w / 2, 0, 0); return g;
}
function archGeo(w, h, d, thickness) {
  const s = new THREE.Shape(); const n = 24;
  for (let i = 0; i <= n; i++) { const v = -1 + (2 * i) / n; const x = (v * d) / 2, y = h * Math.cos((v * Math.PI) / 2); i ? s.lineTo(x, y) : s.moveTo(x, y); }
  for (let i = n; i >= 0; i--) { const v = -1 + (2 * i) / n; s.lineTo((v * d) / 2, Math.max(0, h * Math.cos((v * Math.PI) / 2) - thickness)); }
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(w / 2, 0, 0); return g;
}
