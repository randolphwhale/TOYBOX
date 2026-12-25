import * as THREE from 'three';
import { shared, GRADE_GLSL } from './materials.js';
import { patchOccShader, markOccPatched } from './occluderFade.js';
// Remade models (src/successor/models) in the running game: the same plain paint and soft sky rim they were approved with, plus
// what every game surface does: night and sky grading, rain, fading in front of the camera, and merging into batches.
//   gameMaterial(m)               a worldkit material -> its cached game version
//   gameMaterial(m, {leaf:true})  leaves: also shake where something brushes through them
//   rustleAt(pos, strength)       shake every leaf within about 1.5 m of a world position for half a second
const RUSTLES = 4;
const rustles = { value: Array.from({ length: RUSTLES }, () => new THREE.Vector4(0, 0, 0, -99)) }, strengths = { value: new THREE.Vector4() };
let next = 0;
export function rustleAt(pos, strength = 1) {
  rustles.value[next].set(pos.x, pos.y, pos.z, shared.time.value);
  strengths.value.setComponent(next, strength); next = (next + 1) % RUSTLES;
}
const RIM = { value: new THREE.Color(0xd8f0ff) };
const done = new WeakMap(); // worldkit material -> [plain, leaf]

const SHAKE = `#include <begin_vertex>
  #ifndef USE_INSTANCING
  { vec3 rw = (modelMatrix * vec4(transformed, 1.0)).xyz, off = vec3(0.0);
    for (int i = 0; i < ${RUSTLES}; i++) { float age = tbTime - tbRustle[i].w;
      if (age >= 0.0 && age < 0.7) { vec3 d = rw - tbRustle[i].xyz; float k = tbRustleK[i] * (1.0 - age / 0.7) * (1.0 - smoothstep(0.5, 1.6, length(d)));
        off += k * vec3(sin(age * 38.0 + rw.y * 5.0), 0.6 * sin(age * 31.0 + rw.x * 5.0), sin(age * 34.0 + rw.z * 5.0)); } }
    transformed += inverse(mat3(modelMatrix)) * off * 0.055; }
  #endif`;

// own: a material with a shader of its own (userData.ownShader), such as the weapons' shine. That runs first. 'lit': it keeps its colour at night
function patch(m, leaf, own = null) {
  const rim = m.userData.rim ?? 0, flat = !!m.isMeshBasicMaterial; // 'glow' paint has no normals or light: it keeps its own colour, with no rim and no grading
  const grade = !own ? GRADE_GLSL : GRADE_GLSL.replaceAll('totalEmissiveRadiance', own.userData.ownShader === 'lit' ? '(diffuseColor.rgb * 0.35)' : 'vec3(0.0)');
  m.onBeforeCompile = (sh, r) => {
    own?.onBeforeCompile(sh, r);
    Object.assign(sh.uniforms, { uGrade: shared.grade, uNight: shared.night, uWet: shared.wet, uRimC: RIM });
    if (leaf) {
      Object.assign(sh.uniforms, { tbTime: shared.time, tbRustle: rustles, tbRustleK: strengths });
      sh.vertexShader = `uniform float tbTime; uniform vec4 tbRustle[${RUSTLES}]; uniform vec4 tbRustleK;\n` + sh.vertexShader.replace('#include <begin_vertex>', SHAKE);
    }
    if (!flat) sh.fragmentShader = 'uniform vec4 uGrade; uniform float uNight; uniform float uWet; uniform vec3 uRimC;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight *= 1.0 - 0.16 * uWet;
      { vec3 rn = normalize(vNormal); float up = (vec4(rn, 0.0) * viewMatrix).y * 0.5 + 0.5, rf = pow(1.0 - clamp(dot(rn, normalize(vViewPosition)), 0.0, 1.0), 2.6);
        outgoingLight += (diffuseColor.rgb * 0.75 + 0.25) * uRimC * rf * up * ${rim.toFixed(3)}; }
      ${grade}
      #include <opaque_fragment>`);
    patchOccShader(sh);
  };
  markOccPatched(m.onBeforeCompile);
  m.customProgramCacheKey = () => 'tbModel' + (flat ? 'G' : rim) + (leaf ? 'L' : '') + (own ? own.customProgramCacheKey() : '');
  m.clone = keepPatch;
  m.userData.tbAo = 0; // batches may merge it (materials.js materialKey)
  m.shadowSide = THREE.DoubleSide;
  return m;
}
function keepPatch() { // Material.copy drops the shader patch
  const c = new this.constructor().copy(this);
  c.onBeforeCompile = this.onBeforeCompile; c.customProgramCacheKey = this.customProgramCacheKey; c.clone = keepPatch;
  return c;
}
export function gameMaterial(m, { leaf = false } = {}) {
  let both = done.get(m); if (!both) done.set(m, (both = []));
  return (both[+leaf] ||= patch(m.clone(), leaf, m.userData.ownShader ? m : null));
}
