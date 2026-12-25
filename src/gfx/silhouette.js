// Lad's dark shape through whatever hides him.
//
// w's rule: he shows through a piece only when he is MOSTLY covered, and then only as his darkened silhouette, seen through that
// piece. A corner, a trunk or a railing across part of him shows nothing. How much of him is covered is measured in cover.js; the camera
// rig passes the answer to `shown`, and the shape fades in and out here.
//
// How: his own front-most depth is drawn into a small packed-depth target (only while the shape shows), and one screen-wide quad then
// darkens the pixels where that depth lies BEHIND what is already on the screen. One quad means one even tone: arms, hat and scarf never
// add up where they overlap, and no inner part (far ear, back of the hat) can show. It works the same for every outfit, held item,
// monster suit and ride.
//  - Order: the quad draws after the world (0..9) and before Lad, whose meshes are lifted to HERO_ORDER, so he never hides himself.
//    Opaque pieces that must keep him out of sight draw between the two (passage.js).
//  - BIAS: his shape is pulled this far toward the lens first, so grass, the floor and a wall he touches do not count as in front of him.
//  - Nothing below his feet shows (a boot dipping into the ground in a stride).
//  - Safe boxes (occluderFade setSafeBoxes: secret walls, curtains, camera blockers): never shown through one.
//
// const sil = attachSilhouette(root, { color, strength, include })   (idempotent per root)
//   sil.shown = 0..1   how covered he is counted as (1 = mostly covered); eased by update()
//   sil.update(dt)     every frame (cheap): fades, and now and then picks up meshes added later (held items, clothes, suits)
//   sil.enabled = bool ; sil.adopt(obj) / sil.release(obj)  a ride or a carried thing counts as part of him ; sil.dispose()
import * as THREE from 'three';
import { OCC, SAFE_MAX } from './occluderFade.js';

export const SHAPE_ORDER = 10, HERO_ORDER = 20, BIAS = 0.55; // (0.3 let the grass lip of the block he stands on count as cover)
const FADE_IN = 0.18, FADE_OUT = 0.22; // seconds

const VS = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FS = `
#include <packing>
uniform vec3 uColor;
uniform float uAlpha;
uniform float uBias;
uniform sampler2D uSelf;
uniform vec4 uVp;
uniform mat4 uProj;
uniform mat4 uProjInv;
uniform mat4 uCamW;
uniform vec3 uFoot;
uniform vec3 uUp;
uniform vec4 uOccF;
uniform vec3 uOccBN[${SAFE_MAX}];
uniform vec3 uOccBX[${SAFE_MAX}];
// the segment lens -> p crosses box [bn, bx]
bool crosses(vec3 o, vec3 p, vec3 bn, vec3 bx) {
  vec3 d = p - o;
  vec3 inv = (step(vec3(0.0), d) * 2.0 - 1.0) / max(abs(d), vec3(1e-6));
  vec3 t0 = (bn - o) * inv, t1 = (bx - o) * inv;
  vec3 lo = min(t0, t1), hi = max(t0, t1);
  float a = max(max(lo.x, lo.y), lo.z), b = min(min(hi.x, hi.y), hi.z);
  return b >= max(a, 0.0) && a <= 1.0;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - uVp.xy) / uVp.zw;
  float depth = unpackRGBAToDepth(texture2D(uSelf, uv));
  if (depth > 0.99999) discard;
  vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  v /= v.w;
  vec3 world = (uCamW * v).xyz;
  if (dot(world - uFoot, uUp) < 0.02) discard;
  for (int i = 0; i < ${SAFE_MAX}; i++) {
    if (float(i) >= uOccF.z) break;
    bool lensIn = all(greaterThanEqual(cameraPosition, uOccBN[i])) && all(lessThanEqual(cameraPosition, uOccBX[i]));
    if (!lensIn && crosses(cameraPosition, world, uOccBN[i], uOccBX[i])) discard;
  }
  v.z = min(v.z + uBias, v.z * 0.05);
  vec4 c = uProj * v;
  gl_FragDepth = clamp(0.5 * c.z / c.w + 0.5, 0.0, 1.0);
  gl_FragColor = vec4(uColor, uAlpha);
}`;

function shapeMaterial(o) {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(o.color ?? 0x141626) }, uAlpha: { value: 0 }, uBias: { value: BIAS },
      uSelf: { value: null }, uVp: { value: new THREE.Vector4(0, 0, 1, 1) }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() },
      uFoot: { value: new THREE.Vector3(0, -1e6, 0) }, uUp: { value: new THREE.Vector3(0, 1, 0) },
      uOccF: OCC.uOccF, uOccBN: OCC.uOccBN, uOccBX: OCC.uOccBX,
    },
    vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, fog: false,
    // blended, yet in the opaque list (transparent: false): it has to draw between the world and Lad
    transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    depthFunc: THREE.GreaterDepth, depthWrite: false, depthTest: true,
  });
  m.name = 'tbSilhouette'; m.userData.noBatch = true; m.userData.noOccDither = true;
  return m;
}

const ATTACHED = new WeakMap();
const isShape = (o) => !!o.userData?.tbShape;
// meshes that are part of his shape: visible geometry, not effects (transparent trails, shadows, sprites, lines, points)
// (decided once, when the mesh first shows up: his own materials turn transparent now and then, which must not cut them out;
// materials listed in opts.include always qualify)
function wants(o, include) {
  if (!o.isMesh || isShape(o) || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || o.userData?.noSilhouette) return false;
  const g = o.geometry, m = o.material;
  if (!g?.attributes?.position || !g.attributes.normal || !m) return false;
  const mm = Array.isArray(m) ? m[0] : m;
  if (!mm || mm.isShaderMaterial || mm.isPointsMaterial || mm.isSpriteMaterial) return false;
  if (include && include.has(mm)) return true;
  return !mm.transparent && mm.visible !== false;
}

const _cc = new THREE.Color();
export function attachSilhouette(root, o = {}) {
  if (!root) return null;
  const prev = ATTACHED.get(root); if (prev) return prev;
  const mat = shapeMaterial(o), U = mat.uniforms, strength = o.strength ?? 0.6;
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depthMat.name = 'tbSilhouetteSelf'; depthMat.userData.noOccDither = true; depthMat.userData.noBatch = true;
  const parts = new Set(); // meshes of his shape, under root and under adopted roots
  const skip = new WeakSet(); // meshes judged not to be
  const adopted = new Map(); // extra root -> Map(mesh -> original renderOrder)
  let enabled = true, scanT = 0, shown = 0, k = 0;
  let rt = null, inSelf = false;
  const swapM = [], swapV = [];

  // his front-most depth, into a target the size of the viewport being drawn (nested in the frame, like three's Reflector)
  function selfPass(renderer, scene, camera) {
    if (inSelf) return;
    inSelf = true;
    const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    try {
      renderer.getCurrentViewport(U.uVp.value);
      const w = Math.max(1, U.uVp.value.z | 0), h = Math.max(1, U.uVp.value.w | 0);
      if (!rt) { rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true }); rt.texture.name = 'tbSilhouetteSelf'; U.uSelf.value = rt.texture; }
      else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      // drawn: his parts, and the actor-batch merges standing in for them (their originals are off the render layer); nothing else
      const take = (x) => {
        if (!x.isMesh) return;
        const m = Array.isArray(x.material) ? x.material[0] : x.material;
        const use = m && m.visible !== false && m.colorWrite !== false && m.depthWrite !== false && (parts.has(x) || (x.userData?.actorBatch && !m.transparent));
        if (use) { swapM.push(x, x.material); x.material = depthMat; }
        else if (x.visible) { swapV.push(x); x.visible = false; }
      };
      root.traverse(take);
      for (const r of adopted.keys()) r.traverse(take);
      renderer.getClearColor(_cc); const ca = renderer.getClearAlpha(), ac = renderer.autoClear, shadowAuto = renderer.shadowMap.autoUpdate;
      const I = renderer.info.render, calls = I.calls, tris = I.triangles, pts = I.points, lines = I.lines;
      renderer.setRenderTarget(rt); renderer.setClearColor(0xffffff, 1); renderer.autoClear = false; renderer.clear(true, true, false);
      renderer.shadowMap.autoUpdate = false;
      try {
        renderer.render(root, camera);
        for (const r of adopted.keys()) renderer.render(r, camera); // same target, same depth buffer (no clear)
      } finally {
        renderer.shadowMap.autoUpdate = shadowAuto; renderer.setClearColor(_cc, ca); renderer.autoClear = ac;
        if (renderer.info.autoReset) { I.calls += calls; I.triangles += tris; I.points += pts; I.lines += lines; } // (the nested render reset the frame's counts)
      }
      U.uProj.value.copy(camera.projectionMatrix); U.uProjInv.value.copy(camera.projectionMatrixInverse); U.uCamW.value.copy(camera.matrixWorld);
      U.uAlpha.value = strength * k * k * (3 - 2 * k);
    } catch (e) {
      U.uAlpha.value = 0;
    } finally {
      renderer.setRenderTarget(target, face, mip);
      for (let i = 0; i < swapM.length; i += 2) swapM[i].material = swapM[i + 1];
      for (const x of swapV) x.visible = true;
      swapM.length = 0; swapV.length = 0; inSelf = false;
    }
  }

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.name = 'silhouette'; quad.userData.tbShape = true; quad.userData.noClone = true; quad.userData.noBatch = true;
  quad.renderOrder = SHAPE_ORDER; quad.castShadow = false; quad.receiveShadow = false; quad.frustumCulled = false; quad.visible = false;
  quad.raycast = () => {}; quad.onBeforeRender = selfPass;
  root.add(quad);

  const lift = (x) => { if (x.isMesh && !isShape(x) && (x.renderOrder | 0) < HERO_ORDER) x.renderOrder = HERO_ORDER; };
  const under = (x, r) => { for (let p = x; p; p = p.parent) if (p === r) return true; return false; };
  const look = (x) => { if (!x.isMesh || parts.has(x) || skip.has(x)) return; if (wants(x, o.include)) parts.add(x); else skip.add(x); };
  function scan() {
    root.traverse((x) => { look(x); lift(x); });
    for (const [r, orig] of adopted) r.traverse((x) => {
      if (!x.isMesh || isShape(x)) return;
      if (!orig.has(x)) { orig.set(x, x.renderOrder); lift(x); }
      look(x);
    });
    for (const x of parts) if (!under(x, root) && ![...adopted.keys()].some((r) => under(x, r))) parts.delete(x);
  }
  const show = () => { quad.visible = enabled && k > 0.01; };
  scan();
  const api = {
    get enabled() { return enabled; },
    set enabled(v) { enabled = !!v; if (!enabled) k = 0; show(); },
    get count() { return parts.size; },
    get k() { return k; }, // how strongly it shows now, 0..1
    get shown() { return shown; },
    set shown(v) { shown = v ? 1 : 0; },
    has: (mesh) => parts.has(mesh),
    material: mat, quad,
    // the ground under him: nothing below it shows
    setFeet(foot, up) { U.uFoot.value.copy(foot); U.uUp.value.copy(up); },
    update(dt = 1 / 60) {
      if ((scanT -= dt) <= 0) { scanT = 0.25; scan(); }
      const want = enabled ? shown : 0;
      k = want > k ? Math.min(want, k + dt / FADE_IN) : Math.max(want, k - dt / FADE_OUT);
      show();
    },
    // another object that is part of him for now (the ride, a carried thing): it draws after the quad too, and shows with him
    adopt(obj) { if (!obj?.traverse || obj === root || adopted.has(obj)) return; adopted.set(obj, new Map()); scan(); },
    release(obj) {
      const orig = adopted.get(obj); if (!orig) return; adopted.delete(obj);
      for (const [x, r] of orig) x.renderOrder = r;
      for (const x of parts) if (under(x, obj) && !under(x, root)) parts.delete(x);
    },
    get adopted() { return [...adopted.keys()]; },
    dispose() { for (const r of [...adopted.keys()]) api.release(r); root.remove(quad); quad.geometry.dispose(); parts.clear(); mat.dispose(); depthMat.dispose(); rt?.dispose(); rt = null; ATTACHED.delete(root); },
  };
  ATTACHED.set(root, api);
  return api;
}
export const silhouetteOf = (root) => ATTACHED.get(root) || null;
