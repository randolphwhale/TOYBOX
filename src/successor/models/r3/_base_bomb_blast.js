// The bomb's blast, in metres. Every puff is a few round lobes, and every lobe is two triangles: the shader works out a true ball on them, with its
// own depth, so outlines and creases stay perfectly round at any size. Fire is flat painted bands that cool from the crests inward; the smoke is
// three painted tones that open into holes and are gone. Under it, one flat ring on the floor and a burst of thin streaks.
import * as K from '../kit.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;
export const BLAST_R = 3.2, BLAST_S = 1.15;

// ---------- the puffs: [x, y, z, radius, late (s), lobes]. One tall plume, a skirt of uneven ones round its foot, a few flung crumbs
const skirt = (deg, r, late, n) => { const a = deg * TAU / 360, d = BLAST_R - 0.06 - r * 1.22; return [Math.sin(a) * d, r * 0.78, Math.cos(a) * d, r, late, n]; };
const PUFF = [[0, 2.05, 0, 1.12, 0, 8], [0.05, 0.85, 0, 1.25, 0.0, 0],
  skirt(28, 1.02, 0.02, 4), skirt(86, 0.74, 0.05, 3), skirt(142, 0.96, 0.03, 4), skirt(196, 0.66, 0.06, 3), skirt(246, 1.0, 0.01, 4), skirt(314, 0.8, 0.05, 3)];
const FLUNG = [[52, 0.24, 1.5], [170, 0.2, 1.9], [280, 0.27, 1.2], [345, 0.17, 2.1]]; // [direction, radius, height it reaches]
const LOBES = (() => { // [puff, offset (in puff radii), radius (in puff radii)]
  const L = [], r = K.rng(8);
  PUFF.forEach((p, i) => { L.push([i, V3(0, 0, 0), 1]); const out = Math.atan2(p[0], p[2]);
    for (let k = 0; k < p[5]; k++) { const big = i === 0, a = big ? k / 7 * TAU + 0.4 : out + [-1.1, 0.35, 1.5, 2.9][k], y = big ? [0.42, -0.16, 0.1, -0.24, 0.5, -0.1, 0.2, 0.93][k] : [0.28, 0.66, 0.05, 0.4][k], q = Math.sqrt(1 - y * y), s = big ? [0.56, 0.62, 0.5, 0.66, 0.54, 0.6, 0.5, 0.62][k] : 0.5 + r() * 0.16; L.push([i, V3(Math.sin(a) * q, y, Math.cos(a) * q).multiplyScalar(1.24 - s), s]); } });
  FLUNG.forEach((f, i) => L.push([-1 - i, V3(0, 0, 0), 1])); return L;
})();

const VERT = `
attribute vec4 puff; attribute vec3 life; varying vec4 vBall; varying vec4 vPuff; varying vec3 vRay; varying vec3 vLife;
#include <common>
#include <fog_pars_vertex>
void main() {
  mat4 mv = modelViewMatrix * instanceMatrix; vec3 c = mv[3].xyz; float r = length(mv[0].xyz), big = length(modelViewMatrix[0].xyz), d = length(c);
  bool eye = isPerspectiveMatrix(projectionMatrix); vec3 z = eye ? c / d : vec3(0.0, 0.0, -1.0), x = normalize(cross(z, vec3(0.0, 1.0, 0.0))), y = cross(x, z);
  float w = eye ? r / sqrt(max(0.02, 1.0 - r * r / (d * d))) : r; w *= 1.03;
  vec4 mvPosition = vec4(c + (x * position.x + y * position.y) * w, 1.0);
  vBall = vec4(c, r); vPuff = vec4((modelViewMatrix * vec4(puff.xyz, 1.0)).xyz, puff.w * big); vRay = mvPosition.xyz; vLife = life;
  gl_Position = projectionMatrix * mvPosition; if (r < 0.002 * big || (eye && d < r * 1.05)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  #include <fog_vertex>
}`;
const FRAG = `
uniform mat4 projectionMatrix; varying vec4 vBall; varying vec4 vPuff; varying vec3 vRay; varying vec3 vLife;
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <lights_pars_begin>
float swirl(vec3 p) { return dot(sin(p), cos(p.yzx * 1.13 + 0.7)) * 0.42; }
vec3 paint(vec3 lo, vec3 hi, float edge, float h) { float w = max(fwidth(h) * 0.8, 0.004); return mix(lo, hi, smoothstep(edge - w, edge + w, h)); }
void main() {
  vec3 o = isOrthographic ? vec3(vRay.xy, 0.0) : vec3(0.0), d = isOrthographic ? vec3(0.0, 0.0, -1.0) : normalize(vRay), oc = o - vBall.xyz;
  float b = dot(oc, d), miss = length(oc - b * d), rim = 1.0 - miss / vBall.w, cover = clamp(rim / max(fwidth(rim), 1e-5) + 0.5, 0.0, 1.0); if (cover <= 0.0) discard;
  float s = sqrt(max(0.0, vBall.w * vBall.w - miss * miss)); vec3 p = o + d * (-b - s), n = (p - vBall.xyz) / vBall.w;
  float age = vLife.x, eaten = vLife.y; vec3 q = inverseTransformDirection(p - vPuff.xyz, viewMatrix) * length(p - vPuff.xyz) / vPuff.w, seed = vec3(vLife.z, vLife.z * 1.7, -vLife.z);
  // smoke hollows out: a round bite, seen from the camera, opens in the puff and grows until only a few torn curls of its edge are left. The plume is bitten as one, the low puffs lobe by lobe, so they break apart
  if (eaten > 0.0) { vec4 m = vLife.z < 0.7 ? vPuff : mix(vPuff, vBall, 0.85); vec3 k = o - m.xyz; k = (k - dot(k, d) * d) / m.w; float side = 0.35 + 0.8 * sin(vLife.z * 2.4); if (length(k.xy - vec2(cos(side), sin(side)) * (0.06 + 0.50 * eaten)) + swirl(q * 3.4 + seed) * (0.10 + 0.16 * eaten) - eaten * 1.60 + 0.10 < 0.0) discard; }
  vec3 N = inverseTransformDirection(n, viewMatrix), L = vec3(0.35, 0.8, 0.45), sun = vec3(1.0);
  #if NUM_DIR_LIGHTS > 0
    L = directionalLights[0].direction; sun = directionalLights[0].color / max(0.001, max(directionalLights[0].color.r, max(directionalLights[0].color.g, directionalLights[0].color.b))) * clamp(dot(directionalLights[0].color, vec3(0.42)), 0.0, 1.0);
  #endif
  // how cool this spot is: crests and tops first, the creases and undersides last
  float crest = length(q) - 0.98, h = age + (crest * 0.52 + N.y * 0.30 - 0.03 + swirl(q * 2.7 + seed * 1.3) * 0.26) * smoothstep(0.0, 0.35, age) + pow(1.0 - abs(dot(n, d)), 2.0) * mix(0.26, 0.12, smoothstep(0.1, 0.5, age)) + 0.5 * smoothstep(0.92, 1.2, age) + smoothstep(0.0, 0.2, eaten);
  vec3 c = paint(vec3(1.0, 0.96, 0.70), vec3(1.0, 0.70, 0.07), 0.22, h); c = paint(c, vec3(1.0, 0.30, 0.02), 0.42, h); c = paint(c, vec3(0.50, 0.035, 0.07), 0.62, h);
  // smoke: lit as one cloud first and as separate lobes second, dark in the creases, with a crisp sunlit cap on each lobe
  vec3 Q = q / max(length(q), 1e-3); float cloud = dot(Q, inverseTransformDirection(L, viewMatrix)) * 0.5 + 0.5, lit = dot(n, L) * 0.5 + 0.5, fold = smoothstep(-0.16, 0.10, crest), old = smoothstep(0.88, 1.45, age);
  vec3 dark = mix(vec3(0.050, 0.020, 0.105), vec3(0.24, 0.18, 0.40), old), mid = mix(vec3(0.170, 0.090, 0.215), vec3(0.62, 0.54, 0.72), old), top = mix(vec3(0.42, 0.26, 0.36), vec3(1.0, 0.93, 0.88), old);
  vec3 smoke = mix(dark, mid, smoothstep(0.25, 1.0, cloud * 0.5 + lit * 0.5) * (0.35 + 0.65 * fold)); smoke = paint(smoke, mix(mid, top, 0.35 + 0.65 * smoothstep(0.2, 0.9, cloud)), 0.865, lit + (fold - 1.0) * 0.10 + swirl(q * 4.2 - seed) * 0.045) * (0.45 + 0.55 * sun);
  c = paint(c, smoke, 0.69, h);
  gl_FragColor = vec4(c, cover);
  float z = isOrthographic ? projectionMatrix[2][2] * p.z + projectionMatrix[3][2] : -(projectionMatrix[2][2] * p.z + projectionMatrix[3][2]) / p.z; gl_FragDepth = clamp(z * 0.5 + 0.5, 0.0, 1.0);
  #ifndef ALPHA_TO_COVERAGE
    if (cover < 0.5) discard;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
const puffMat = () => new THREE.ShaderMaterial({ name: 'base_bomb_puff', vertexShader: VERT, fragmentShader: FRAG, lights: true, fog: true, alphaToCoverage: true, shadowSide: THREE.DoubleSide, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog]) });
const shadeMat = () => new THREE.ShaderMaterial({ name: 'base_bomb_shade', vertexShader: VERT, uniforms: {}, fragmentShader: `
varying vec4 vBall; varying vec3 vRay; varying vec3 vLife;
#include <common>
#include <packing>
void main() { if (length(vRay.xy - vBall.xy) > vBall.w * (1.0 - vLife.y)) discard; gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }` });

// ---------- ring and streaks in one mesh. part 0: the ring, x = which edge; part 1: a streak, a thin kite that always turns its face to the camera
const RAYS = [[8, 0.50, 1.0], [50, 1.35, 0.72], [76, 0.28, 0.92], [122, 0.85, 0.62], [158, 0.36, 1.0], [205, 1.5, 0.8], [232, 0.42, 0.7], [275, 0.62, 1.0], [312, 1.1, 0.66], [338, 0.24, 0.84]]; // [direction, steepness, reach]
function ringGeo() {
  const P = [], D = [], I = [], n = 64, put = (x, y, part, dir) => { P.push(x, y, part); D.push(dir.x, dir.y, dir.z); return P.length / 3 - 1; };
  for (let i = 0; i <= n; i++) { const a = i / n * TAU, e = V3(Math.sin(a), 0, Math.cos(a)); for (const x of [0, 1]) put(x, 0, 0, e); if (i < n) { const j = i * 2; I.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); } }
  for (const [deg, up, len] of RAYS) { const a = deg * TAU / 360, e = V3(Math.sin(a), up, Math.cos(a)).normalize().multiplyScalar(len), b = put(0, 0, 1, e); put(0.24, 1, 1, e); put(0.24, -1, 1, e); put(1, 0, 1, e); I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('dir', new F(D, 3)); g.setIndex(I); return g;
}
function ringMat() {
  return new THREE.ShaderMaterial({ name: 'base_bomb_ring', transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uRing: { value: V3(1, 1, 1) }, uRay: { value: V3(0, 1, 1) } }]),
    vertexShader: `attribute vec3 dir; uniform vec3 uRing; uniform vec3 uRay; varying vec3 vP;
      #include <common>
      #include <fog_pars_vertex>
      void main() { vP = position; vec4 mvPosition;
        if (position.z < 0.5) mvPosition = modelViewMatrix * vec4(dir * (uRing.x - (1.0 - position.x) * uRing.y) + vec3(0.0, 0.035, 0.0), 1.0);
        else { float s = length(modelViewMatrix[0].xyz); vec3 a = (modelViewMatrix * vec4(0.0, 0.75, 0.0, 1.0)).xyz, e = (modelViewMatrix * vec4(dir, 0.0)).xyz, m = a + e * mix(uRay.x, uRay.y, position.x), side = normalize(cross(e, m)); mvPosition = vec4(m + side * position.y * uRay.z * s, 1.0); }
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uRing; varying vec3 vP;
      #include <common>
      #include <fog_pars_fragment>
      void main() { float w = fwidth(vP.x); vec3 c; float a = 1.0;
        if (vP.z < 0.5) { c = mix(vec3(1.0, 0.42, 0.03), vec3(1.0, 0.93, 0.55), smoothstep(0.55 - w, 0.55 + w, vP.x)); a = uRing.z; }
        else { c = mix(vec3(1.0, 1.0, 0.88), vec3(1.0, 0.80, 0.16), smoothstep(0.34 - w, 0.34 + w, vP.x)); c = mix(c, vec3(1.0, 0.38, 0.03), smoothstep(0.74 - w, 0.74 + w, vP.x)); }
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });
}

// ---------- the calls the game needs
const GEO = {};
export function addBlast(M, parent = null, s = 1) {
  const j = M.joint('blast', parent), n = LOBES.length; j.userData.rest.s.setScalar(s); j.scale.setScalar(s);
  const geo = new THREE.PlaneGeometry(2, 2), dyn = (k) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage); geo.deleteAttribute('uv'); geo.deleteAttribute('normal'); geo.setAttribute('puff', dyn(4)); geo.setAttribute('life', dyn(3));
  geo.boundingBox = new THREE.Box3(V3(-3.1, 0, -3.1), V3(3.1, 3.5, 3.1)); geo.boundingSphere = new THREE.Sphere(V3(0, 1.5, 0), 4); // the whole blast, for framing
  const m = new THREE.InstancedMesh(geo, puffMat(), n); m.name = 'blastPuffs'; m.castShadow = true; m.customDepthMaterial = shadeMat(); m.userData.keep = true; m.frustumCulled = false; j.add(m);
  const ring = new THREE.Mesh(GEO.ring ??= ringGeo(), ringMat()); ring.name = 'blastRing'; ring.userData.keep = true; ring.frustumCulled = false; j.add(ring);
  M.root.userData.blast = { m, ring }; setBlast(M.root, -1); return j;
}
const mx = new THREE.Matrix4(), ax = V3(0, 1, 0), at = V3(), o = V3();
const out3 = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3), pop = (x) => { x = clamp(x, 0, 1) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; };
// setBlast(group, u): u = seconds since the bang; hidden before 0 and after 1.15
export function setBlast(g, u) {
  const { m, ring } = g.userData.blast, on = u >= 0 && u < BLAST_S; m.visible = on; ring.visible = on && u < 0.42; if (!on) return;
  const A = m.geometry.attributes, C = PUFF.map(([px, py, pz, r, late], i) => { // where each puff is now, how big, how cool and how far eaten
    const v = u - late, go = out3(v / 0.26), size = r * Math.max(0, i < 2 ? 0.3 + 0.7 * pop((v + 0.02) / 0.22) : pop(v / 0.26)) * (1 + 0.10 * sstep(0.35, 1.1, u)), up = i === 0 ? 0.55 : i === 1 ? 0.5 : 0.45;
    return [px * mix(0.12, 1, go), mix(0.6, py, go) + up * sstep(0.2, 1.15, u), pz * mix(0.12, 1, go), size, Math.max(0, v) * 1.5 + (i > 1 ? 0.06 : 0), sstep([0.60, 0.54][i] ?? 0.44 + 0.026 * (i * 5 % 7), [1.24, 1.06][i] ?? 0.96 + 0.035 * (i * 5 % 7), u), i * 1.9 + 0.6];
  });
  FLUNG.forEach(([deg, r, top], i) => { const a = deg * TAU / 360, x = clamp((u - 0.05) / 0.62, 0, 1), d = mix(0.4, BLAST_R - r, 1 - (1 - x) ** 2); C.push([Math.sin(a) * d, r + top * 4 * x * (1 - x) * 0.9 + 0.3 * (1 - x), Math.cos(a) * d, r * sstep(0, 0.12, x) * (1 - sstep(0.75, 1, x)), u * 1.35, 0, i]); });
  LOBES.forEach(([p, off, k], i) => { const c = C[p < 0 ? PUFF.length - 1 - p : p], turn = u * (p % 2 ? 0.5 : -0.5); o.copy(off).applyAxisAngle(ax, turn).multiplyScalar(c[3] * (p > 0 ? 1 + 0.35 * c[5] : 1)); at.set(c[0], c[1], c[2]).add(o); const e = c[5], s = Math.max(1e-4, c[3] * k * (1 - 0.58 * e * e) * (1 - (p === 0 ? sstep(0.78, 1, e) : sstep(0.52, 0.86, e)))); m.setMatrixAt(i, mx.makeScale(s, s, s).setPosition(at)); A.puff.setXYZW(i, c[0], c[1], c[2], Math.max(1e-3, c[3])); A.life.setXYZ(i, c[4], c[5] > 0 ? c[5] * 1.05 : 0, c[6]); });
  m.instanceMatrix.needsUpdate = A.puff.needsUpdate = A.life.needsUpdate = true;
  const U = ring.material.uniforms, x = out3(u / 0.32); U.uRing.value.set(mix(0.5, BLAST_R, x), mix(0.85, 0.05, sstep(0.02, 0.38, u)) * Math.min(1, 0.5 + x), 1 - sstep(0.26, 0.42, u));
  const e = clamp(u / 0.15, 0, 1); U.uRay.value.set(mix(0.3, BLAST_R, e * e), mix(2.5, BLAST_R * 1.15, 1 - (1 - e) ** 2), 0.21 * (1 - e * 0.8) * (e < 1 ? 1 : 0));
}
