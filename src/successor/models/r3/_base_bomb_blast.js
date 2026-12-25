// The bomb's blast, in metres: a few big round puffs, each one colour with one soft shade, and one thin ring on the floor. A puff is two triangles: the shader works out
// a true ball on them, with its own depth, so outlines and creases stay round at any size. Fire turns to smoke from the shaded side of each puff.
import * as K from '../kit.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;
export const BLAST_R = 3.2, BLAST_S = 0.88;

// ---------- the puffs: [x, y, z, radius, late (s)]. A tall heart, a ring of six uneven ones round its foot and two leaning on its shoulders
const low = (deg, r, late) => { const a = deg * TAU / 360, d = BLAST_R - r; return [Math.sin(a) * d, r * 0.98, Math.cos(a) * d, r, late]; };
const PUFF = [[0, 2.05, 0, 1.4, 0], [0.95, 1.95, 0.55, 0.85, 0.04], [-1.05, 1.75, -0.25, 0.95, 0.02], low(25, 1.25, 0.03), low(88, 1.0, 0.05), low(145, 1.2, 0.02), low(205, 0.95, 0.06), low(262, 1.2, 0.03), low(318, 1.0, 0.05)];

const VERT = `
attribute float life; varying vec4 vBall; varying vec3 vRay; varying float vLife;
#include <common>
#include <fog_pars_vertex>
void main() {
  mat4 mv = modelViewMatrix * instanceMatrix; vec3 c = mv[3].xyz; float r = length(mv[0].xyz), big = length(modelViewMatrix[0].xyz), d = length(c);
  bool eye = isPerspectiveMatrix(projectionMatrix); vec3 z = eye ? c / d : vec3(0.0, 0.0, -1.0), x = normalize(cross(z, vec3(0.0, 1.0, 0.0))), y = cross(x, z);
  float w = eye ? r / sqrt(max(0.02, 1.0 - r * r / (d * d))) : r; w *= 1.03;
  vec4 mvPosition = vec4(c + (x * position.x + y * position.y) * w, 1.0);
  vBall = vec4(c, r); vRay = mvPosition.xyz; vLife = life;
  gl_Position = projectionMatrix * mvPosition; if (r < 0.002 * big || (eye && d < r * 1.05)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  #include <fog_vertex>
}`;
const FRAG = `
uniform mat4 projectionMatrix; varying vec4 vBall; varying vec3 vRay; varying float vLife;
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <lights_pars_begin>
void main() {
  vec3 o = isOrthographic ? vec3(vRay.xy, 0.0) : vec3(0.0), d = isOrthographic ? vec3(0.0, 0.0, -1.0) : normalize(vRay), oc = o - vBall.xyz;
  float b = dot(oc, d), miss = length(oc - b * d), rim = 1.0 - miss / vBall.w, cover = clamp(rim / max(fwidth(rim), 1e-5) + 0.5, 0.0, 1.0); if (cover <= 0.0) discard;
  float s = sqrt(max(0.0, vBall.w * vBall.w - miss * miss)); vec3 p = o + d * (-b - s), n = (p - vBall.xyz) / vBall.w;
  vec3 N = inverseTransformDirection(n, viewMatrix), L = vec3(0.35, 0.8, 0.45), sun = vec3(1.0);
  #if NUM_DIR_LIGHTS > 0
    L = directionalLights[0].direction; sun = directionalLights[0].color / max(0.001, max(directionalLights[0].color.r, max(directionalLights[0].color.g, directionalLights[0].color.b))) * clamp(dot(directionalLights[0].color, vec3(0.42)), 0.0, 1.0);
  #endif
  // every puff is a round thing: one colour with one soft shade, cooling from cream to yellow to orange, then smoke creeps over it from the shaded side
  float lit = dot(n, L) * 0.5 + 0.5, warm = smoothstep(0.02, 0.18, vLife), cool = smoothstep(0.16, 0.40, vLife);
  vec3 hi = mix(mix(vec3(1.0, 0.95, 0.68), vec3(1.0, 0.76, 0.16), warm), vec3(1.0, 0.56, 0.06), cool), lo = mix(mix(vec3(1.0, 0.76, 0.24), vec3(1.0, 0.42, 0.03), warm), vec3(0.88, 0.19, 0.02), cool);
  vec3 smoke = mix(vec3(0.17, 0.13, 0.26), vec3(0.50, 0.44, 0.57), smoothstep(0.30, 1.0, lit)) * (0.45 + 0.55 * sun);
  float edge = vLife * 3.6 - 0.95; vec3 c = mix(smoke, mix(lo, hi, smoothstep(0.38, 0.97, lit)), smoothstep(edge - 0.018, edge + 0.018, lit));
  gl_FragColor = vec4(c, cover);
  // a grown puff is almost flat to the depth test, so the nearer one shows its whole round outline and they never cut each other along jagged creases
  p = o + d * (-b - mix(1.0, 0.2, smoothstep(0.03, 0.15, vLife)) * s); float z = isOrthographic ? projectionMatrix[2][2] * p.z + projectionMatrix[3][2] : -(projectionMatrix[2][2] * p.z + projectionMatrix[3][2]) / p.z; gl_FragDepth = clamp(z * 0.5 + 0.5, 0.0, 1.0);
  #ifndef ALPHA_TO_COVERAGE
    if (cover < 0.5) discard;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
const puffMat = () => new THREE.ShaderMaterial({ name: 'base_bomb_puff', vertexShader: VERT, fragmentShader: FRAG, lights: true, fog: true, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor /* the picture's own alpha stays 1 */, shadowSide: THREE.DoubleSide, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog]) });
const shadeMat = () => new THREE.ShaderMaterial({ name: 'base_bomb_shade', vertexShader: VERT, uniforms: {}, fragmentShader: `
varying vec4 vBall; varying vec3 vRay;
#include <common>
#include <packing>
void main() { if (length(vRay.xy - vBall.xy) > vBall.w) discard; gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }` });

// ---------- the ring: x = which edge
function ringGeo() {
  const P = [], D = [], I = [], n = 64;
  for (let i = 0; i <= n; i++) { const a = i / n * TAU; for (const x of [0, 1]) { P.push(x, 0, 0); D.push(Math.sin(a), 0, Math.cos(a)); } if (i < n) { const j = i * 2; I.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); } }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('dir', new F(D, 3)); g.setIndex(I); return g;
}
const ringMat = () => new THREE.ShaderMaterial({ name: 'base_bomb_ring', transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uRing: { value: V3(1, 1, 1) } }]),
  vertexShader: `attribute vec3 dir; uniform vec3 uRing;
    #include <common>
    #include <fog_pars_vertex>
    void main() { vec4 mvPosition = modelViewMatrix * vec4(dir * (uRing.x - (1.0 - position.x) * uRing.y) + vec3(0.0, 0.035, 0.0), 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `uniform vec3 uRing;
    #include <common>
    #include <fog_pars_fragment>
    void main() { gl_FragColor = vec4(1.0, 0.90, 0.45, uRing.z);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }` });

// ---------- the calls the game needs
const GEO = {};
export function addBlast(M, parent = null, s = 1) {
  const j = M.joint('blast', parent), n = PUFF.length; j.userData.rest.s.setScalar(s); j.scale.setScalar(s);
  const geo = new THREE.PlaneGeometry(2, 2), dyn = (k) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage); geo.deleteAttribute('uv'); geo.deleteAttribute('normal'); geo.setAttribute('life', dyn(1));
  geo.boundingBox = new THREE.Box3(V3(-3.1, 0, -3.1), V3(3.1, 3.5, 3.1)); geo.boundingSphere = new THREE.Sphere(V3(0, 1.5, 0), 4); // the whole blast, for framing
  const m = new THREE.InstancedMesh(geo, puffMat(), n); m.name = 'blastPuffs'; m.castShadow = true; m.customDepthMaterial = shadeMat(); m.userData.keep = true; m.frustumCulled = false; j.add(m);
  const ring = new THREE.Mesh(GEO.ring ??= ringGeo(), ringMat()); ring.name = 'blastRing'; ring.userData.keep = true; ring.frustumCulled = false; j.add(ring);
  M.root.userData.blast = { m, ring }; setBlast(M.root, -1); return j;
}
const mx = new THREE.Matrix4();
const out3 = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3), pop = (x) => { x = clamp(x, 0, 1) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; };
// setBlast(group, u): u = seconds since the bang; hidden before 0 and after BLAST_S
export function setBlast(g, u) {
  const { m, ring } = g.userData.blast, on = u >= 0 && u < BLAST_S; m.visible = on; ring.visible = on && u < 0.4; if (!on) return;
  const life = m.geometry.attributes.life;
  PUFF.forEach(([x, y, z, r, late], i) => { // burst out, hang for a moment, then shrink away as they rise, the low ones first
    const v = u - late, go = out3(v / 0.24), end = i ? 0.75 + late : BLAST_S, s = Math.max(1e-4, r * (i ? pop(v / 0.24) : 0.35 + 0.65 * pop(v / 0.22)) * (1 - clamp((u - end + 0.26) / 0.26, 0, 1) ** 2)), k = mix(0.1, 1, go);
    m.setMatrixAt(i, mx.makeScale(s, s, s).setPosition(x * k, Math.max(i ? s * 0.98 : 0, mix(0.6, y, go)) + 0.6 * sstep(0.3, 1, u), z * k)); life.setX(i, Math.max(0, v));
  });
  m.instanceMatrix.needsUpdate = life.needsUpdate = true;
  ring.material.uniforms.uRing.value.set(mix(0.5, BLAST_R, out3(u / 0.3)), mix(0.26, 0.07, sstep(0.05, 0.36, u)), 1 - sstep(0.28, 0.4, u));
}
