// Camera stream (F1). Occluded-hero silhouette: whenever scenery hides the hero (or a key actor), its shape is drawn
// through the scenery as a soft tinted ghost with a bright rim, so the player always knows where they are -- even behind a
// wall the dither does not reach, a canopy, a bridge deck, the platform they stand on seen from below.
//
// How: every mesh under the target gets a child "ghost" that shares its geometry (so it follows every animation, squash,
// held item, costume) and uses one shared ShaderMaterial that passes the depth test only where the hero is BEHIND what is
// already drawn (depthFunc GreaterDepth, no depth write). The ghost's vertices are pulled 0.3 m toward the lens first, so
// the hero touching the floor or a wall never shows a ghost at the contact. Ghosts live in the opaque list between the
// world (renderOrder 0..9) and the hero (whose meshes are moved to renderOrder 20), so the hero's own depth is not in the
// buffer yet when the ghost draws: no self-silhouette (the far arm never ghosts over the chest). Body: a 50 % ordered
// stipple of the tint (reads as translucent, never accumulates where parts overlap); rim: a fresnel band at full
// strength. No stencil buffer, no post-processing (F6: one small hero-only depth pass, see below).
// F5: (1) EVERY mesh under the root draws at HERO_ORDER (not only the ghosted ones): eyes, held items, costume bits that
// were judged not worth a ghost used to draw before the ghosts, so the head's ghost painted over the eyes and the hero then
// failed the depth test there -- the far side of the head showed through the face. Extra roots (the mount being ridden,
// a carried object: adopt(obj) / release(obj)) draw after the ghosts too, so the legs inside a kart never ghost over it.
// (2) The body stipple uses the complement of the occluder dither's Bayer cells: where a near occluder is stippled, its
// surviving pixels are exactly the ones the ghost body skips, so the hero seen through the stipple is clean (no blue
// speckle over him); behind an undithered wall the ghost is the usual 50 % tint + rim.
// (3) Safe boxes (occluderFade setSafeBoxes: secret walls, curtains, camera blockers): a ghost fragment whose line from
// the lens crosses one is dropped, so the silhouette never reveals the hero (or a key actor) behind a secret.
// F6: the ghost is the hero's OUTER SHELL only, never an x-ray. Every ghosted mesh used to draw all of its layers (no depth
// write, no self-test), so where the hero was hidden the far ear, the head under the beanie, the back of the hat stripe,
// the pom-pom's inner half all showed as a "grid" of rim lines through the near surface ("you can see the ear on the
// other side of his face"; a hat brushing a floating block row read as a see-through head). Now, once per rendered frame
// (the first ghost to draw triggers it, from its onBeforeRender, like three's Reflector), the hero's own front-most depth
// is rendered into a small packed-depth target (the ghosted meshes, the actor-batch merges standing in for them, the
// adopted mount / carried thing), and each ghost fragment that is not that front-most surface is discarded. So the ghost
// is exactly the visible shape of the hero where scenery hides him: one flat stipple and one outer rim, for every look
// (beanie, every hat style, suits, costumes, held items, forms, mounts) without knowing anything about them.
// Adopted roots (the mount being ridden, a carried thing) get ghosts too, so a kart behind a wall shows with its rider.
//
// const sil = attachSilhouette(root, { color, rim, opacity })   (idempotent per root)
//   sil.update()       call each frame (cheap): picks up meshes added later (held items, costumes, form meshes)
//   sil.enabled = bool ; sil.setColor(hex, rimHex) ; sil.dispose()
import * as THREE from 'three';
import { OCC, SAFE_MAX } from './occluderFade.js';

export const GHOST_ORDER = 10, HERO_ORDER = 20, GHOST_BIAS = 0.55; // successor: 0.3 let the grass lip of the block you stand on ghost your feet from low angles (a stipple 'checker' glitch)

const VS = `
#include <skinning_pars_vertex>
uniform float uBias;
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
varying vec2 vZW;
void main() {
  vec3 transformed=position;
  vec3 objectNormal=normal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
  vec4 c0 = projectionMatrix * mv; vZW = c0.zw; // depth of the real (not pulled-in) surface: the self test
  float d = length(mv.xyz);
  mv.xyz *= max(0.05, 1.0 - uBias / max(d, 0.001));
  vN = normalize(normalMatrix * objectNormal);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const FS = `
#include <packing>
uniform vec3 uTint;
uniform sampler2D uSelf;
uniform vec4 uSelfVp;
uniform float uSelfOn;
uniform vec3 uSelfP;
uniform vec3 uRim;
uniform float uBody;
uniform float uPx;
uniform vec4 uOccF;
uniform vec4 uOccP;
uniform vec3 uOccBN[${SAFE_MAX}];
uniform vec3 uOccBX[${SAFE_MAX}];
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
varying vec2 vZW;
// view depth (m) from window depth 0..1 (perspective or orthographic)
// (uSelfP: x = P[2][2], y = P[3][2], z = 1 for an orthographic lens)
float sLin(float d) {
  float z = d * 2.0 - 1.0;
  if (uSelfP.z > 0.5) return -(z - uSelfP.y) / uSelfP.x;
  return uSelfP.y / (z + uSelfP.x);
}
float sB2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float sB4(vec2 a) { return sB2(0.5 * a) * 0.25 + sB2(a); }
// the segment lens -> p crosses box [bn, bx]
bool sSeg(vec3 o, vec3 p, vec3 bn, vec3 bx) {
  vec3 d = p - o;
  vec3 inv = (step(vec3(0.0), d) * 2.0 - 1.0) / max(abs(d), vec3(1e-6));
  vec3 t0 = (bn - o) * inv, t1 = (bx - o) * inv;
  vec3 lo = min(t0, t1), hi = max(t0, t1);
  float a = max(max(lo.x, lo.y), lo.z), b = min(min(hi.x, hi.y), hi.z);
  return b >= max(a, 0.0) && a <= 1.0;
}
void main() {
  // F6: nothing below the hero's feet (the rig's feet height, uOccP.z = feet + 0.12): a boot dipping into the ground in a
  // stride, a kite or tail grazing the floor is contact with the ground he stands on, not the hero hidden behind it
  if (vW.y < uOccP.z - 0.1) discard;
  if (uSelfOn > 0.5) {
    // only the hero's front-most surface ghosts (no far ear / head under the hat / inner parts through the near side)
    vec2 uv = (gl_FragCoord.xy - uSelfVp.xy) / uSelfVp.zw;
    float ref = unpackRGBAToDepth(texture2D(uSelf, uv));
    if (ref < 0.99999) {
      float me = sLin(0.5 * vZW.x / vZW.y + 0.5), front = sLin(ref);
      if (me > front + 0.03 + 0.002 * front) discard;
    }
  }
  for (int i = 0; i < ${SAFE_MAX}; i++) {
    if (float(i) >= uOccF.z) break;
    bool lensIn = all(greaterThanEqual(cameraPosition, uOccBN[i])) && all(lessThanEqual(cameraPosition, uOccBX[i]));
    if (!lensIn && sSeg(cameraPosition, vW, uOccBN[i], uOccBX[i])) discard;
  }
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  float ndv = clamp(dot(n, normalize(vV)), 0.0, 1.0);
  float rim = smoothstep(0.42, 0.92, 1.0 - ndv);
  if (rim < 0.5 && sB4(gl_FragCoord.xy / uPx) < 1.0 - uBody) discard;
  gl_FragColor = vec4(mix(uTint, uRim, rim), 1.0);
}`;

function ghostMaterial(o) {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uTint: { value: new THREE.Color(o.color ?? 0x3b6fd8) }, uRim: { value: new THREE.Color(o.rim ?? 0xbfe6ff) },
      uBody: { value: o.opacity ?? 0.5 }, uBias: { value: o.bias ?? GHOST_BIAS },
      uPx: { value: Math.max(1, Math.round(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)) },
      uOccF: OCC.uOccF, uOccP: OCC.uOccP, uOccBN: OCC.uOccBN, uOccBX: OCC.uOccBX,
      uSelf: { value: null }, uSelfVp: { value: new THREE.Vector4(0, 0, 1, 1) }, uSelfOn: { value: 0 }, uSelfP: { value: new THREE.Vector3() },
    },
    vertexShader: VS, fragmentShader: FS,
    depthFunc: THREE.GreaterDepth, depthWrite: false, depthTest: true, transparent: false, fog: false, side: THREE.FrontSide,
  });
  m.name = 'tbSilhouette'; m.userData.noBatch = true; m.userData.noOccDither = true;
  return m;
}

const ATTACHED = new WeakMap();
const isGhost = (o) => !!o.userData?.tbGhost;
// meshes worth a ghost: visible geometry with normals, not effects (transparent trails, shadows, sprites, lines, points)
// (decided once, when the mesh first shows up: the hero's own materials turn transparent while the lens is close, which
// must not drop their ghosts; materials listed in opts.include always qualify)
function wants(o, include) {
  if (!o.isMesh || isGhost(o) || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || o.userData?.noSilhouette) return false;
  const g = o.geometry, m = o.material;
  if (!g?.attributes?.position || !g.attributes.normal || !m) return false;
  const mm = Array.isArray(m) ? m[0] : m;
  if (!mm || mm.isShaderMaterial || mm.isPointsMaterial || mm.isSpriteMaterial) return false;
  if (include && include.has(mm)) return true;
  return !mm.transparent && mm.visible !== false;
}

// F6 self-depth pass: the hero's own front-most depth, packed (three's RGBA depth packing), into a target the size of the
// viewport being drawn. Shared by every silhouette (one hero at a time in practice; each root renders its own pass).
const _vp = new THREE.Vector4(), _cc = new THREE.Color();
function selfMaterial() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.name = 'tbSilhouetteSelf'; m.userData.noOccDither = true; m.userData.noBatch = true;
  return m;
}

export function attachSilhouette(root, o = {}) {
  if (!root) return null;
  const prev = ATTACHED.get(root); if (prev) return prev;
  const mat = ghostMaterial(o);
  const ghosts = new Map(); // mesh -> ghost (meshes under root and under adopted roots)
  const skip = new WeakSet(); // meshes judged not worth a ghost
  let enabled = true, scanT = 0;
  const raycastNone = () => {};
  // self-depth pass state
  const selfMat = selfMaterial();
  let rt = null, selfFrame = -1, selfCam = null, selfTarget = null, inSelf = false, selfOn = o.selfTest !== false;
  const swapM = [], swapV = [];
  function selfPass(renderer, scene, camera) {
    if (!selfOn) { mat.uniforms.uSelfOn.value = 0; return; }
    if (inSelf || !renderer?.setRenderTarget) return;
    const target = renderer.getRenderTarget();
    if (renderer.info.render.frame === selfFrame && camera === selfCam && target === selfTarget) return;
    inSelf = true;
    const U = mat.uniforms;
    try {
      renderer.getCurrentViewport(_vp);
      const w = Math.max(1, _vp.z | 0), h = Math.max(1, _vp.w | 0);
      if (!rt) { rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true }); rt.texture.name = 'tbSilhouetteSelf'; }
      else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      // what the self pass draws: every ghosted mesh, the actor-batch merges standing in for them (their originals are off
      // the render layer), nothing else (effects, trails, the drop shadow, ghosts)
      const take = (x) => {
        if (!x.isMesh) return;
        const m = Array.isArray(x.material) ? x.material[0] : x.material;
        const use = !isGhost(x) && m && m.visible !== false && m.colorWrite !== false && m.depthWrite !== false && (ghosts.has(x) || (x.userData?.actorBatch && !m.transparent));
        if (use) { swapM.push(x, x.material); x.material = selfMat; }
        else if (x.visible) { swapV.push(x); x.visible = false; }
      };
      root.traverse(take);
      for (const r of adopted.keys()) r.traverse(take);
      const prevRT = target, face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
      renderer.getClearColor(_cc); const ca = renderer.getClearAlpha(), ac = renderer.autoClear;
      const I = renderer.info.render, calls = I.calls, tris = I.triangles, pts = I.points, lines = I.lines;
      renderer.setRenderTarget(rt); renderer.setClearColor(0xffffff, 1); renderer.autoClear = false; renderer.clear(true, true, false);
      const shadowAuto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      try {
        renderer.render(root, camera);
        for (const r of adopted.keys()) renderer.render(r, camera); // same target, same depth buffer (no clear)
      } finally {
        renderer.shadowMap.autoUpdate = shadowAuto;
        renderer.setRenderTarget(prevRT, face, mip); renderer.setClearColor(_cc, ca); renderer.autoClear = ac;
        if (renderer.info.autoReset) { I.calls += calls; I.triangles += tris; I.points += pts; I.lines += lines; } // (the nested render reset the frame's counts)
      }
      const P = camera.projectionMatrix.elements;
      U.uSelf.value = rt.texture; U.uSelfVp.value.copy(_vp); U.uSelfP.value.set(P[10], P[14], camera.isOrthographicCamera ? 1 : 0); U.uSelfOn.value = 1;
      selfFrame = renderer.info.render.frame; selfCam = camera; selfTarget = target;
    } catch (e) {
      U.uSelfOn.value = 0;
    } finally {
      for (let i = 0; i < swapM.length; i += 2) swapM[i].material = swapM[i + 1];
      for (const x of swapV) x.visible = true;
      swapM.length = 0; swapV.length = 0; inSelf = false;
    }
  }
  function ghostBeforeRender(renderer, scene, camera) { selfPass(renderer, scene, camera); }
  function add(mesh) {
    const gh = new THREE.Mesh(mesh.geometry, mat);
    gh.userData.tbGhost = true; gh.userData.noClone = true; gh.userData.noBatch = true; gh.name = 'silhouette';
    gh.renderOrder = GHOST_ORDER; gh.castShadow = false; gh.receiveShadow = false; gh.frustumCulled = mesh.frustumCulled; gh.raycast = raycastNone;
    gh.matrixAutoUpdate = false; // identity under its mesh
    gh.onBeforeRender = ghostBeforeRender;
    gh.visible = enabled;
    mesh.add(gh); ghosts.set(mesh, gh);
    if ((mesh.renderOrder | 0) < HERO_ORDER) mesh.renderOrder = HERO_ORDER;
  }
  const lift = (x) => { if (x.isMesh && !isGhost(x) && (x.renderOrder | 0) < HERO_ORDER) x.renderOrder = HERO_ORDER; };
  const adopted = new Map(); // extra root -> Map(mesh -> original renderOrder)
  const under = (x, r) => { for (let p = x.parent; p; p = p.parent) if (p === r) return true; return false; };
  function scan() {
    root.traverse((x) => { if (!ghosts.has(x) && !skip.has(x) && x.isMesh && !isGhost(x)) { if (wants(x, o.include)) add(x); else skip.add(x); } lift(x); });
    for (const [r, orig] of adopted) r.traverse((x) => {
      if (!x.isMesh || isGhost(x)) return;
      if (!orig.has(x)) { orig.set(x, x.renderOrder); lift(x); }
      if (!ghosts.has(x) && !skip.has(x)) { if (wants(x, o.include)) add(x); else skip.add(x); }
    });
    for (const [mesh, gh] of ghosts) {
      // removed from the hierarchy, geometry swapped, or became an effect: rebuild / drop the ghost
      let attached = under(mesh, root);
      if (!attached) for (const r of adopted.keys()) if (mesh === r || under(mesh, r)) { attached = true; break; }
      if (!attached) { gh.parent?.remove(gh); ghosts.delete(mesh); continue; }
      if (gh.geometry !== mesh.geometry) gh.geometry = mesh.geometry;
    }
  }
  scan();
  const api = {
    get enabled() { return enabled; },
    set enabled(v) { enabled = !!v; for (const gh of ghosts.values()) gh.visible = enabled; },
    get count() { return ghosts.size; },
    material: mat,
    // the self-depth target of the last pass (tests, debugging); selfTest = false brings back the old x-ray ghost (tests)
    get selfTarget() { return rt; },
    get selfTest() { return selfOn; },
    set selfTest(v) { selfOn = !!v; selfFrame = -1; if (!selfOn) mat.uniforms.uSelfOn.value = 0; },
    update(dt = 1 / 60) {
      if ((scanT -= dt) <= 0) { scanT = 0.25; scan(); if (!enabled) for (const gh of ghosts.values()) gh.visible = false; }
    },
    // draw another object after the ghosts too (the mount being ridden, a carried thing) and give it ghosts; release
    // restores its order and drops its ghosts
    adopt(obj) { if (!obj?.traverse || obj === root || adopted.has(obj)) return; const orig = new Map(); adopted.set(obj, orig); scan(); },
    release(obj) {
      const orig = adopted.get(obj); if (!orig) return; adopted.delete(obj);
      for (const [x, r] of orig) x.renderOrder = r;
      for (const [mesh, gh] of ghosts) if ((mesh === obj || under(mesh, obj)) && !under(mesh, root)) { gh.parent?.remove(gh); ghosts.delete(mesh); }
    },
    get adopted() { return [...adopted.keys()]; },
    setColor(c, rim) { if (c != null) mat.uniforms.uTint.value.set(c); if (rim != null) mat.uniforms.uRim.value.set(rim); },
    dispose() { for (const r of [...adopted.keys()]) api.release(r); for (const gh of ghosts.values()) gh.parent?.remove(gh); ghosts.clear(); mat.dispose(); selfMat.dispose(); rt?.dispose(); rt = null; ATTACHED.delete(root); },
  };
  ATTACHED.set(root, api);
  return api;
}
export const silhouetteOf = (root) => ATTACHED.get(root) || null;
