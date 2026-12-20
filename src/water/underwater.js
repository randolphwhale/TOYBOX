// V1-07 Water. What the camera sees when it is in water: a full-screen pass drawn last (tint, depth murk toward the bottom of
// the view, animated caustic light from above, soft god rays, vignette) plus the environment's underwater fog
// (env.setUnderwater). When the camera straddles a flat surface the pass cuts along the real wavy waterline, so you get the
// half-in / half-out view. Works for any water: pools, seas, tide, blobs and tubes (inside a blob the whole view is tinted).
//
// createUnderwater({ scene, camera, env }) -> { update(dt, state), dispose(), mesh }
//   Optional toPool transforms the camera into a moving surface's axes.
//   When supplied, surfaceY and camY are measured in those coordinates.
//   state = { k: 0..1 (how much of the effect; eased by the caller), surfaceY: number|null (flat surface to cut along; null =
//             the whole view is under), tint: THREE.Color|hex, deep: THREE.Color|hex, glow: 0..1 (lava) }
// The pass only draws for the camera it was made for (thumbnails / photo renders with other cameras are unaffected).
import * as THREE from 'three';
import { shared } from '../gfx/materials.js';

const VS = 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FS = /* glsl */ `
uniform mat4 uInvProj; uniform mat4 uCamWorld; uniform vec3 uCamPos; uniform vec2 uRes;
uniform float uK; uniform float uSurf; uniform float uFull; uniform float uTime; uniform vec3 uTint; uniform vec3 uDeep; uniform float uGlow; uniform float uOn;
float cau(vec2 p, float t) {
  float c = 0.0; vec2 q = p;
  for (int i = 0; i < 3; i++) { q = mat2(0.8, -0.6, 0.6, 0.8) * q * 1.6 + vec2(t * 0.35, -t * 0.27); c += abs(sin(q.x + sin(q.y * 1.3 + t))); }
  return pow(max(0.0, 1.0 - c / 3.0), 3.0);
}
void main() {
  if (uOn < 0.5 || uK <= 0.001) discard;
  vec2 ndc = gl_FragCoord.xy / uRes * 2.0 - 1.0;
  vec4 v = uInvProj * vec4(ndc, 1.0, 1.0); vec3 dir = normalize((uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz);
  vec3 p = uCamPos + dir * 0.35;
  float wave = sin(p.x * 1.4 + uTime * 1.9) * 0.035 + sin(p.z * 1.2 - uTime * 1.5) * 0.035;
  float under = uFull > 0.5 ? 1.0 : 1.0 - smoothstep(-0.012, 0.012, p.y - (uSurf + wave));
  float line = uFull > 0.5 ? 0.0 : 1.0 - smoothstep(0.0, 0.02, abs(p.y - (uSurf + wave)));
  if (under <= 0.001 && line <= 0.001) discard;
  float up = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
  vec2 cuv = dir.xz / (abs(dir.y) + 0.35) * 2.2 + uCamPos.xz * 0.12;
  float c = cau(cuv, uTime * 0.9);
  float ang = atan(dir.x, dir.z);
  float rays = pow(max(0.0, sin(ang * 13.0 + uTime * 0.35) * sin(ang * 7.0 - uTime * 0.21)), 3.0) * smoothstep(0.45, 1.0, up);
  float vig = 1.0 - smoothstep(0.4, 1.6, length(ndc));
  vec3 col = mix(uDeep, uTint, 0.35 + 0.5 * up) + vec3(0.75, 0.95, 1.0) * (c * 0.22 * up + rays * 0.16) + uDeep * uGlow;
  float a = (0.26 + 0.3 * (1.0 - up)) * under;
  a = mix(a, a + 0.25, 1.0 - vig);
  col = mix(col, uDeep * 0.5, (1.0 - vig) * 0.6);
  col = mix(col, vec3(1.0), line * 0.6);
  a = max(a, line * 0.55);
  gl_FragColor = vec4(col, clamp(a * uK, 0.0, 0.92));
}`;

export function createUnderwater({ scene, camera, env } = {}) {
  if (!scene || !camera) return { update() {}, dispose() {}, mesh: null };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const U = {
    uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() }, uRes: { value: new THREE.Vector2(1, 1) },
    uK: { value: 0 }, uSurf: { value: 0 }, uFull: { value: 1 }, uTime: shared.time, uTint: { value: new THREE.Color(0x3fb8ff) }, uDeep: { value: new THREE.Color(0x16509e) },
    uGlow: { value: 0 }, uOn: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, transparent: true, depthTest: false, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 1e6; mesh.name = 'underwaterPass'; mesh.visible = false;
  const _sz = new THREE.Vector2();
  let toPool=null;
  mesh.onBeforeRender = (renderer, sc, cam) => {
    U.uOn.value = cam === camera ? 1 : 0;
    try { renderer.getDrawingBufferSize(_sz); U.uRes.value.copy(_sz); } catch (e) { /* */ }
    cam.updateMatrixWorld?.();
    U.uInvProj.value.copy(cam.projectionMatrixInverse); U.uCamWorld.value.copy(cam.matrixWorld);
    if(toPool)U.uCamWorld.value.premultiply(toPool);
    U.uCamPos.value.setFromMatrixPosition(U.uCamWorld.value);
  };
  scene.add(mesh);
  let fogOn = false, envHidden = false;
  // fully under a pool / the sea: the far scenery (sky dome, hills, clouds) gives way to the murk colour. Lights stay.
  const saved = new Map();
  function setScenery(on) {
    const list = [...(env?.group?.children || []).filter((c) => !c.isLight && !(env.sun && c === env.sun.target)), scene.getObjectByName('skyDome')].filter(Boolean);
    if (!on) { for (const c of list) { saved.set(c, c.visible); c.visible = false; } }
    else { for (const [c, v] of saved) c.visible = v; saved.clear(); }
  }
  return {
    mesh,
    update(dt, st = {}) {
      toPool=st.toPool||null;
      const k = Math.max(0, Math.min(1, +st.k || 0));
      U.uK.value = k; mesh.visible = k > 0.001;
      U.uFull.value = st.surfaceY == null ? 1 : 0; U.uSurf.value = st.surfaceY ?? 0;
      if (st.tint != null) U.uTint.value.set(st.tint); if (st.deep != null) U.uDeep.value.set(st.deep);
      U.uGlow.value = +st.glow || 0;
      // murk (fog) and hiding the far scenery only in real bodies of water: inside a small floating blob you must still see
      // the world outside to aim your leap
      const want = k > 0.5 && st.murk !== false && (st.surfaceY == null || st.camY < st.surfaceY);
      if (want !== fogOn) { fogOn = want; try { env?.setUnderwater?.(want); } catch (e) { /* */ } }
      const hide = k > 0.6 && st.murk !== false && st.surfaceY == null;
      if (hide !== envHidden) { envHidden = hide; setScenery(!hide); }
    },
    dispose() { if (fogOn) { try { env?.setUnderwater?.(false); } catch (e) { /* */ } } if (envHidden) setScenery(true); scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}
