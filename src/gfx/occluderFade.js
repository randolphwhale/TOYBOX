// Camera stream (F1 redesign, F5 refinement). Occluder dither: things between the lens and the hero are screen-door stippled,
// at the shader level, so it works the same on single meshes, static batches (merged world-space geometry), instanced meshes
// and BatchedMesh -- nothing is cloned, nothing is per entity, batching does not matter.
//
// How: every world material carries a tiny patch (onBeforeCompile; the kit toon materials get it from gfx/materials.js
// addRim, any other material via installOccluder(), which the rig's scene sweep applies). The vertex stage writes the
// world position (instance / batching matrices included) to a varying; the fragment stage tests it against a cone whose
// apex is the lens and whose base is a disc around the hero's chest (constant screen-size hole around the hero, like a
// peephole), only for fragments nearer to the lens than the hero (never the floor the hero stands on), and discards an
// ordered 4x4 Bayer share of them. Coverage falls smoothly from 100 % at the cone rim to FADE_MIN at its axis, and the
// whole effect is gated by one strength uniform that eases in (0.08 s) when the rig decides the view needs it and out
// (0.35 s, after a 0.2 s hold) when it no longer does. Shadow maps are untouched (depth materials are separate), so dithered
// occluders keep their shadows. Depth write is kept: no sorting, no transparency, no extra draw calls.
// When (w, 24 December 2026): the peephole opens ONLY when Lad is mostly covered AND a piece very close to the lens fills most of the
// screen (measured in cover.js, decided in CameraRig._fades). Everything else that hides him leaves the piece whole; silhouette.js shows
// his dark shape through it. Further rules:
//  - reach: the cone only works within `reach` metres of the lens (setSight reach; 0 = the whole way to the hero): it cuts what is that
//    close, never a wall farther on.
//  - hero capsule: fragments inside a capsule around the hero (feet .. head, radius heroR: body, held items, the mount, a
//    pal pressed against the hero) are never cone-dithered, whatever material they use. No more stippled head with the far
//    ear showing through the holes. F6: the capsule is sized from the hero's real shape (heroExtent: the top of a top hat,
//    an antenna, a cowboy brim, a costume, the mount), not from a fixed 1.95 m x 0.6 m that tall looks poked out of.
//  - hero near-lens fade (setHeroFade): when the lens is pressed into the hero, everything inside the capsule is faded with
//    ONE coverage value, so every fragment at a pixel shares the same Bayer threshold: either the whole stack (face, far ear,
//    hat) at that pixel is drawn or none of it is -- the hero can never be seen through himself (the old alpha fade sorted
//    the body's own parts and showed the far side of the head through the face).
//  - p1_camera plane test: a fragment is cone-dithered only when the hero is behind its face as seen from the lens (some
//    point of his axis, feet .. head, more than `planeR` (0.15 m x scale) behind the face's plane; the face normal comes
//    from the screen derivatives of the world position, turned toward the lens). A face can only hide what lies behind
//    it: the wall the hero presses into, the slope he stands on, a cliff or pyramid beside him are never stippled, however
//    wide the peephole cone is. (The user: "the peephole transparency thing appears on terrain that isn't even between
//    Pip and the camera".) coverAt(pt, n) / covers(c, pt, n) mirror it when given the surface normal.
//  - safe boxes (setSafeBoxes): up to 8 world AABBs (maker "camera can't see through" parts: secret walls, curtains, camera
//    blockers with blocksView) inside which nothing is ever dithered or dissolved. silhouette.js reads the same boxes so his
//    dark shape never shows through them either.
// Front clear (setSight clear: {k, keep}): a side-on view along a 2D Path runs past pieces that belong to other stretches of it. Whatever
// stands more than `keep` metres nearer to the lens than the hero, and higher than the ground he is on, is taken out of the picture (its shadow stays), so the lens looks
// through a tower, a bridge or a tree instead of stopping behind it. k eases it in and out; 0 = off, as in every other view.
// Near-lens dissolve (setSight near: true): with the peephole open, the rig switches it on while the lens grazes a narrow post / pole /
// trunk and nothing else is within 0.9 m, so the post dissolves instead of slicing on the near plane (settings.nearDissolve = false
// turns it off).
//
// const fade = createOccluderFade();
//   fade.setSight(lens, target, { scale, feetY, heroR, near, reach, hero: {pos, height, r} })   per frame (CPU mirror + uniforms)
//   fade.setHeroFade(cover)     1 = solid hero, < 1 = coherent screen-door fade of everything in the hero capsule
//   fade.setSafeBoxes([{min, max}, ...])   (<= 8; [] clears)
//   fade.occlude(bool)          this frame the view needs the dither -> gate eases toward 1 / 0
//   fade.want(entity)           legacy: same as occlude(true) and records the entity as dithered
//   fade.update(dt)             animate the gate
//   fade.k                      current gate 0..1
//   fade.covers(collider, pt)   true when the dither currently covers that hit point on that collider (metrics, tests)
//   fade.canFade(e) / fade.isFaded(e) / fade.level(e) / fade.count / fade.clear() / fade.dispose()
//   fade.sweep(root, budget)    patch materials of meshes under root (non-kit ones; kit ones already carry the patch)
// heroExtent(roots, x, z, out) -> { top, r }   world top and horizontal reach (from the vertical axis through x, z) of the
//                             visible solid meshes under roots (the rig sizes the hero capsule from it: F6)
// installOccluder(material) -> bool   patch one material (chains an existing onBeforeCompile)
// patchOccShader(shader)              the patch itself (used by materials.js addRim)
// OCC                                 the shared uniforms
import * as THREE from 'three';

export const FADE_MIN = 0.28, FADE_IN = 0.08, FADE_OUT = 0.35, FADE_HOLD = 0.2, FADE_MAX = 64;
export const CONE_R = 1.8, NEAR_DISSOLVE = 0.9, SAFE_MAX = 8, REACH_SOFT = 1.2, CLEAR_SOFT = 1.6;

// P: x = gate 0..1, y = cone radius at the hero (m), z = floor height (world y, fragments below never dither), w = hero
// exclusion radius (m, stops the cone short of the hero); Q: x = min coverage, y = near-lens dissolve distance (0 = off),
// z = pixel size of one dither cell, w = reach (m from the lens; 0 = the whole sight line);
// H: xyz = hero feet, w = hero height (0 = no capsule); F: x = hero fade coverage (1 = solid), y = capsule radius,
// z = number of safe boxes, w = plane-test slack (m); BN / BX: safe box corners
const v3s = (n, v) => Array.from({ length: n }, () => new THREE.Vector3(v, v, v));
export const OCC = {
  uOccEnabled:{value:1},
  uOccA: { value: new THREE.Vector3() },
  uOccB: { value: new THREE.Vector3(0, -1e6, 0) },
  uOccP: { value: new THREE.Vector4(0, CONE_R, -1e9, 0.55) },
  uOccQ: { value: new THREE.Vector4(FADE_MIN, 0, 1, 0) },
  uOccH: { value: new THREE.Vector4(0, -1e6, 0, 0) },
  uOccF: { value: new THREE.Vector4(1, 0.6, 0, 0.15) },
  uOccV: { value: new THREE.Vector3(0, 0, 0) }, // front clear: x = depth from the lens where pieces are whole again, y = strength, z = height of the ground he is on
  uOccBN: { value: v3s(SAFE_MAX, 1e6) },
  uOccBX: { value: v3s(SAFE_MAX, -1e6) },
};

const VERT_HEAD = 'varying vec3 vTbOccW;\n';
const VERT_BODY = `
  {
    vec4 tbOccW = vec4( transformed, 1.0 );
    #ifdef USE_BATCHING
    tbOccW = batchingMatrix * tbOccW;
    #endif
    #ifdef USE_INSTANCING
    tbOccW = instanceMatrix * tbOccW;
    #endif
    vTbOccW = ( modelMatrix * tbOccW ).xyz;
  }`;
const FRAG_HEAD = `varying vec3 vTbOccW;
uniform float uOccEnabled;
uniform vec3 uOccA;
uniform vec3 uOccB;
uniform vec4 uOccP;
uniform vec4 uOccQ;
uniform vec4 uOccH;
uniform vec4 uOccF;
uniform vec3 uOccV;
uniform vec3 uOccBN[${SAFE_MAX}];
uniform vec3 uOccBX[${SAFE_MAX}];
float tbOccB2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float tbOccB4(vec2 a) { return tbOccB2(0.5 * a) * 0.25 + tbOccB2(a); }
void tbOccDither() {
  // face normal from the screen derivatives (before any branch: derivatives need the whole pixel quad), turned to the lens
  vec3 tbN = cross(dFdx(vTbOccW), dFdy(vTbOccW));
  float tbNL = length(tbN);
  tbN = tbNL > 1e-12 ? tbN / tbNL : vec3(0.0);
  if (dot(tbN, uOccA - vTbOccW) < 0.0) tbN = -tbN;
  if (uOccEnabled<0.5 && uOccF.x>=0.999)return;
  if (uOccP.x <= 0.002 && uOccQ.y <= 0.0 && uOccF.x >= 0.999 && uOccV.y <= 0.002) return;
  for (int i = 0; i < ${SAFE_MAX}; i++) {
    if (float(i) >= uOccF.z) break;
    if (all(greaterThanEqual(vTbOccW, uOccBN[i])) && all(lessThanEqual(vTbOccW, uOccBX[i])) && !(all(greaterThanEqual(uOccA, uOccBN[i])) && all(lessThanEqual(uOccA, uOccBX[i])))) return;
  }
  vec3 ap = vTbOccW - uOccA;
  // hero capsule (feet + 0.05 .. head): never cone-dithered; faded as one when the lens is pressed into the hero
  float inCap = 0.0;
  if (uOccH.w > 0.0) {
    float hy = clamp(vTbOccW.y, uOccH.y + 0.05, uOccH.y + uOccH.w);
    inCap = 1.0 - step(uOccF.y, length(vTbOccW - vec3(uOccH.x, hy, uOccH.z)));
  }
  float cover = 1.0;
  if (uOccEnabled>0.5 && uOccQ.y > 0.0) cover = smoothstep(uOccQ.y * 0.35, uOccQ.y, length(ap));
  if (uOccEnabled>0.5 && uOccV.y > 0.002 && inCap < 0.5) cover = min(cover, mix(1.0, smoothstep(uOccV.x - ${CLEAR_SOFT.toFixed(2)}, uOccV.x, dot(ap, normalize(uOccB - uOccA))), uOccV.y * smoothstep(uOccV.z + 0.05, uOccV.z + 0.5, vTbOccW.y)));
  if (uOccEnabled>0.5 && uOccP.x > 0.002 && inCap < 0.5) {
    vec3 ab = uOccB - uOccA;
    float L2 = dot(ab, ab);
    if (L2 > 0.04) {
      float L = sqrt(L2);
      float t = dot(ap, ab) / L2;
      float tEnd = 1.0 - uOccP.w / L;
      // (p1_camera) "in front of the hero" along the fragment's OWN view ray: nearer to the lens than where that ray passes
      // the hero's axis (feet .. head), less the exclusion radius. The old test (projection on the lens -> chest axis) let
      // a wall top / face right beside or behind the hero count as in front of him when seen at an angle.
      float depth = t * L, dEnd = tEnd * L;
      if (uOccH.w > 0.0) {
        float dp = length(ap); vec3 rd = ap / max(dp, 1e-6);
        vec3 f0 = vec3(uOccH.x, uOccH.y + 0.05, uOccH.z), w0 = uOccA - f0;
        float bb = rd.y, dd = dot(rd, w0), den = 1.0 - bb * bb;
        float u = clamp(den > 1e-5 ? (w0.y - bb * dd) / den : vTbOccW.y - f0.y, 0.0, max(uOccH.w - 0.05, 0.0));
        depth = dp; dEnd = dot(rd, f0 + vec3(0.0, u, 0.0) - uOccA) - uOccP.w;
      }
      // p1_camera: a face can only hide the hero when he is (partly) behind its plane, seen from the lens: the wall he
      // presses into, the slope he stands on, the cliff beside him all have him in FRONT of them and are never dithered,
      // whatever the cone covers (some point of the hero's axis, feet .. head, deeper than uOccF.w behind the plane)
      float behind = 1.0;
      if (uOccH.w > 0.0 && tbNL > 1e-12) {
        float dF = dot(tbN, vec3(uOccH.x, uOccH.y + 0.05, uOccH.z) - vTbOccW), dH = dot(tbN, vec3(uOccH.x, uOccH.y + uOccH.w, uOccH.z) - vTbOccW);
        behind = 1.0 - smoothstep(-uOccF.w, -uOccF.w + 0.12, min(dF, dH));
      }
      if (t > 0.0 && depth < dEnd && behind > 0.0) {
        float rad = length(ap - ab * t);
        float R = max(uOccP.y * t, 0.2);
        float w = 1.0 - smoothstep(R * 0.35, R, rad);
        w *= 1.0 - smoothstep(dEnd - 0.12, dEnd, depth);
        w *= smoothstep(uOccP.z, uOccP.z + 0.2, vTbOccW.y);
        if (uOccQ.w > 0.0) w *= 1.0 - smoothstep(uOccQ.w, uOccQ.w + ${REACH_SOFT.toFixed(2)}, t * L);
        w *= behind;
        cover = min(cover, mix(1.0, uOccQ.x, w * uOccP.x));
      }
    }
  }
  if (inCap > 0.5) cover = uOccF.x;
  if (cover < 0.999 && tbOccB4(gl_FragCoord.xy / max(uOccQ.z, 1.0)) >= cover) discard;
}
`;

// patch a three.js shader object (inside onBeforeCompile). Returns false for shaders without the standard vertex chunks.
export function patchOccShader(sh) {
  if (!sh || typeof sh.vertexShader !== 'string' || sh.fragmentShader.includes('tbOccDither')) return false;
  if (!sh.vertexShader.includes('#include <project_vertex>')) return false;
  const main = /void\s+main\s*\(\s*\)\s*\{/;
  if (!main.test(sh.fragmentShader)) return false;
  for (const k in OCC) sh.uniforms[k] = OCC[k];
  sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>' + VERT_BODY);
  sh.fragmentShader = FRAG_HEAD + sh.fragmentShader.replace(main, 'void main() {\n  tbOccDither();');
  return true;
}

// onBeforeCompile functions that carry the patch (ours + the kit's): clones made with Material.copy() drop onBeforeCompile
// but keep userData, so the function itself is the proof
const occFns = new WeakSet();
export const markOccPatched = (fn) => { if (typeof fn === 'function') occFns.add(fn); return fn; };
export const isOccPatched = (m) => !!m && occFns.has(m.onBeforeCompile);
const SKIP_TYPES = (m) => m.isShaderMaterial || m.isRawShaderMaterial || m.isMeshDepthMaterial || m.isMeshDistanceMaterial || m.isPointsMaterial || m.isSpriteMaterial || m.isLineBasicMaterial || m.isShadowMaterial;
// patch one material in place (once). Materials with a custom onBeforeCompile keep it (chained, cache key extended).
export function installOccluder(m) {
  if (!m || isOccPatched(m) || SKIP_TYPES(m) || m.userData?.noOccDither) return false;
  const prev = m.onBeforeCompile, base = !prev || prev === THREE.Material.prototype.onBeforeCompile;
  const prevKey = m.customProgramCacheKey, baseKey = !prevKey || prevKey === THREE.Material.prototype.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (!base) { try { prev.call(this, sh, r); } catch (e) { /* keep going */ } }
    patchOccShader(sh);
  };
  occFns.add(m.onBeforeCompile);
  m.customProgramCacheKey = function () { let k = ''; if (!baseKey) { try { k = prevKey.call(this); } catch (e) { k = ''; } } return k + '|occ1'; };
  m.userData = m.userData || {}; m.userData.tbOcc = 1; m.userData.tbOccOnly = base ? 1 : 0;
  m.needsUpdate = true;
  return true;
}

const _ab = new THREE.Vector3(), _ap = new THREE.Vector3(), _hc = new THREE.Vector3(), _hs = new THREE.Vector3();
// world top / horizontal reach of the visible, solid meshes under roots (bounding spheres: cheap, a little generous).
// Skips hidden subtrees, the silhouette quad, effects (transparent without depth write), sprites, points, lines.
export function heroExtent(roots, x, z, out = { top: -Infinity, r: 0 }) {
  out.top = -Infinity; out.r = 0;
  const visit = (o) => {
    if (!o || o.visible === false || o.userData?.tbShape) return;
    if (o.isMesh && o.geometry?.attributes?.position && !o.isInstancedMesh) {
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (m && m.visible !== false && !(m.transparent && !m.depthWrite) && !m.isSpriteMaterial) {
        const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
        const bs = g.boundingSphere;
        if (bs && Number.isFinite(bs.radius)) {
          _hc.copy(bs.center).applyMatrix4(o.matrixWorld); o.matrixWorld.decompose(_hp, _hq, _hs);
          const rad = bs.radius * Math.max(Math.abs(_hs.x), Math.abs(_hs.y), Math.abs(_hs.z));
          out.top = Math.max(out.top, _hc.y + rad);
          out.r = Math.max(out.r, Math.hypot(_hc.x - x, _hc.z - z) + rad);
        }
      }
    }
    for (const c of o.children) visit(c);
  };
  for (const r of roots) if (r) { r.updateMatrixWorld?.(); visit(r); }
  return out;
}
const _hq = new THREE.Quaternion(), _hp = new THREE.Vector3();
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const inBox = (b, p) => p.x >= b.min.x && p.y >= b.min.y && p.z >= b.min.z && p.x <= b.max.x && p.y <= b.max.y && p.z <= b.max.z;

export function createOccluderFade() {
  let k = 0, want = false, idle = 99, clock = 0;
  const hit = new Map(); // entity -> last clock it was seen occluding (isFaded / count)
  const seen = new WeakSet();
  const P = OCC.uOccP.value, Q = OCC.uOccQ.value, A = OCC.uOccA.value, B = OCC.uOccB.value, H = OCC.uOccH.value, F = OCC.uOccF.value, W = OCC.uOccV.value;
  const BN = OCC.uOccBN.value, BX = OCC.uOccBX.value;
  const boxes = []; // CPU copy of the safe boxes
  // a new rig (new world) starts with everything off
  P.x = 0; Q.y = 0; Q.w = 0; H.w = 0; F.x = 1; F.z = 0; W.set(0, 0, 0);
  function canFade(e) {
    if (!e || e.noCamFade || e.def?.camNoFade || e.camSolid || e.def?.camSolid || e.part?.props?.$camSolid) return false;
    if (!e.object3D) return true; // collider-only owners (terrain chunks, batched statics): their meshes carry the patch
    if (e._occOk !== undefined) return e._occOk;
    let ok = false;
    e.object3D.traverse((o) => { if (ok || !o.material) return; const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) if (m && !SKIP_TYPES(m)) ok = true; });
    e._occOk = ok; return ok;
  }
  // shader mirror of the plane test: 1 when some point of the hero's axis lies deeper than F.w behind the face (pt, n)
  const _bn = new THREE.Vector3();
  function behindK(pt, n) {
    if (!(H.w > 0)) return 1;
    _bn.copy(n); const l = _bn.length(); if (l < 1e-9) return 1; _bn.divideScalar(l);
    if (_bn.x * (A.x - pt.x) + _bn.y * (A.y - pt.y) + _bn.z * (A.z - pt.z) < 0) _bn.negate();
    const dF = _bn.x * (H.x - pt.x) + _bn.y * (H.y + 0.05 - pt.y) + _bn.z * (H.z - pt.z), dH = dF + _bn.y * (H.w - 0.05);
    return 1 - smooth(-F.w, -F.w + 0.12, Math.min(dF, dH));
  }
  const inSafe = (pt) => { for (const b of boxes) if (inBox(b, pt) && !inBox(b, A)) return true; return false; };
  const capDist = (pt) => { if (!(H.w > 0)) return Infinity; const hy = Math.min(H.y + H.w, Math.max(H.y + 0.05, pt.y)); return Math.hypot(pt.x - H.x, pt.y - hy, pt.z - H.z); };
  // CPU mirror of the shader: dither coverage (1 = solid) at world point pt
  // n (optional): the surface normal at pt (either side; turned to the lens like the shader's derivative normal)
  function coverAt(pt, n = null) {
    if (inSafe(pt)) return 1;
    let cover = 1;
    const cap = capDist(pt) < F.y;
    _ap.copy(pt).sub(A);
    if (Q.y > 0) cover = smooth(Q.y * 0.35, Q.y, _ap.length());
    if (W.y > 0.002 && !cap) { _ab.copy(B).sub(A).normalize(); cover = Math.min(cover, 1 + (smooth(W.x - CLEAR_SOFT, W.x, _ap.dot(_ab)) - 1) * W.y * smooth(W.z + 0.05, W.z + 0.5, pt.y)); }
    if (P.x > 0.002 && !cap) {
      _ab.copy(B).sub(A); const L2 = _ab.lengthSq();
      if (L2 > 0.04) {
        const L = Math.sqrt(L2), t = _ap.dot(_ab) / L2, tEnd = 1 - P.w / L;
        let depth = t * L, dEnd = tEnd * L;
        if (H.w > 0) { // (the shader's per-ray depth test)
          const dp = _ap.length() || 1e-6, rx = _ap.x / dp, ry = _ap.y / dp, rz = _ap.z / dp;
          const fy = H.y + 0.05, w0x = A.x - H.x, w0y = A.y - fy, w0z = A.z - H.z;
          const dd = rx * w0x + ry * w0y + rz * w0z, den = 1 - ry * ry;
          const u = Math.min(Math.max(H.w - 0.05, 0), Math.max(0, den > 1e-5 ? (w0y - ry * dd) / den : pt.y - fy));
          depth = dp; dEnd = rx * (H.x - A.x) + ry * (fy + u - A.y) + rz * (H.z - A.z) - P.w;
        }
        const behind = n ? behindK(pt, n) : 1;
        if (t > 0 && depth < dEnd && behind > 0) {
          const rad = _ap.addScaledVector(_ab, -t).length(), R = Math.max(P.y * t, 0.2);
          let w = 1 - smooth(R * 0.35, R, rad);
          w *= 1 - smooth(dEnd - 0.12, dEnd, depth);
          w *= smooth(P.z, P.z + 0.2, pt.y);
          if (Q.w > 0) w *= 1 - smooth(Q.w, Q.w + REACH_SOFT, t * L);
          w *= behind;
          cover = Math.min(cover, 1 + (Q.x - 1) * w * P.x);
        }
      }
    }
    if (cap) cover = F.x;
    return cover;
  }
  return {
    get k() { return k; },
    get reach() { return Q.w; },
    get heroFade() { return F.x; },
    get safeBoxes() { return boxes; },
    get uniforms() { return OCC; }, // (tests: the shared shader state)
    canFade,
    coverAt,
    inSafe,
    setSight(lens, target, o = {}) {
      A.copy(lens); B.copy(target);
      const sc = o.scale || 1;
      P.y = (o.coneR ?? CONE_R) * sc; P.z = o.feetY ?? -1e9; P.w = o.heroR ?? 0.4 * sc;
      Q.y = o.near ? NEAR_DISSOLVE : 0;
      Q.z = Math.max(1, Math.round(o.pixel || (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)));
      Q.w = Math.max(0, +o.reach || 0);
      W.set(o.clear ? lens.distanceTo(target) - o.clear.keep : 0, o.clear?.k || 0, o.clear?.floor || 0);
      const hp = o.hero;
      F.w = Number.isFinite(o.planeR) ? o.planeR : 0.15 * sc; // (plane test slack: how deep behind a face the hero's axis must be)
      if (hp?.pos) { H.set(hp.pos.x, hp.pos.y, hp.pos.z, Math.max(0.2, hp.height || 1.8 * sc)); F.y = Math.max(0.2, hp.r || 0.6 * sc); }
      else H.w = 0;
    },
    setHeroFade(c) { F.x = Math.min(1, Math.max(0, Number.isFinite(c) ? c : 1)); },
    setSafeBoxes(list) {
      boxes.length = 0;
      for (const b of list || []) { if (!b?.min || !b?.max || boxes.length >= SAFE_MAX) continue; boxes.push(b); }
      for (let i = 0; i < SAFE_MAX; i++) { if (i < boxes.length) { BN[i].copy(boxes[i].min); BX[i].copy(boxes[i].max); } else { BN[i].setScalar(1e6); BX[i].setScalar(-1e6); } }
      F.z = boxes.length;
    },
    occlude(v) { if (v) want = true; },
    want(e) { if (!canFade(e)) return false; want = true; hit.set(e, clock); return true; },
    update(dt) {
      clock += dt;
      if (want) { idle = 0; k = Math.min(1, k + dt / FADE_IN); }
      else { idle += dt; if (idle > FADE_HOLD) k = Math.max(0, k - dt / FADE_OUT); }
      want = false;
      // eased gate (smoothstep of the linear ramp): no visible pop when the stipple starts or ends
      P.x = k * k * (3 - 2 * k);
      for (const [e, t] of hit) if (clock - t > FADE_HOLD + FADE_OUT || e.alive === false) hit.delete(e);
    },
    // (a hit inside the hero capsule is contact with the hero -- a net he leans on, the ledge under his feet -- not an
    // occluder between: it counts as covered while the gate is on, like the stipple)
    covers(c, pt, n = null) {
      if (P.x < 0.05) return false;
      const e = c?.owner; if (e && !canFade(e)) return false;
      if (pt && inSafe(pt)) return false;
      return !pt || capDist(pt) < F.y || coverAt(pt, n) < 0.75;
    },
    isFaded: (e) => P.x > 0.05 && hit.has(e),
    level: (e) => (hit.has(e) ? 1 + (FADE_MIN - 1) * P.x : 1),
    get count() { return P.x > 0.05 ? hit.size : 0; },
    sweep(root, budget = 4000) {
      if (!root?.traverse) return 0;
      let n = 0, patched = 0;
      root.traverse((o) => {
        if (n++ > budget || !o.isMesh || !o.material || o.userData?.noOccDither) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) { if (!m || seen.has(m)) continue; seen.add(m); if (installOccluder(m)) patched++; }
      });
      return patched;
    },
    // everything off at once (photo mode, cutscenes): no stipple, no hero fade; safe boxes stay
    clear() { k = 0; idle = 99; want = false; P.x = 0; Q.y = 0; F.x = 1; hit.clear(); },
    dispose() { OCC.uOccEnabled.value=1; k = 0; P.x = 0; Q.y = 0; Q.w = 0; H.w = 0; F.x = 1; F.z = 0; boxes.length = 0; hit.clear(); },
  };
}
