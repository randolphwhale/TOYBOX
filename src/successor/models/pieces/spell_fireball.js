// Fireball: the spell in its marble, the spell being cast, and the ball itself.
// One idea everywhere: a plump cartoon flame in three flat layers (deep red, orange, cream), each its own modelled shape with its own
// curling tongues. The inner layers are lifted toward the eye in the vertex shader, so all three show from every side, like a
// painted flame that has real volume. One mesh, one draw call.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { addStand, bobStand } from './_stand.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;

// ---------- the fire material. aF = (layer 0..2, 0 root .. 1 tip, phase). The flame's own axis is +Y, tips up
const FIRE = {
  vertexShader: `uniform float time, lick, lift, roll, flatten; attribute vec3 aF; varying vec3 vN, vV; varying float vL, vT;
    mat2 turn(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
    void main(){
      vec3 p = position, n = normal; float k = aF.y * aF.y, ph = aF.z;
      p.x += lick * k * sin(time * 9.0 - aF.y * 4.2 + ph); p.z += lick * k * cos(time * 7.4 - aF.y * 3.6 + ph * 1.7);
      p.y += lick * k * 0.9 * sin(time * 6.1 + ph * 2.3);
      mat2 R = turn(roll * (1.0 - 0.28 * aF.x)); p.xz = R * p.xz; n.xz = R * n.xz;
      mat4 M = modelMatrix;
      #ifdef USE_INSTANCING
        M = modelMatrix * instanceMatrix;
      #endif
      vec4 v = viewMatrix * M * vec4(p, 1.0); vN = normalize(mat3(viewMatrix) * mat3(M) * n); vV = -v.xyz; vL = aF.x; vT = aF.y;
      gl_Position = projectionMatrix * v;
      // only the depth changes: relief squeezed toward the middle of the flame, then each layer lifted a little toward the eye
      vec4 mid = viewMatrix * M * vec4(0.0, 0.3, 0.0, 1.0), q = v; float want = mix(v.z, mid.z, flatten) + lift * aF.x * length(M[1].xyz); q.xyz *= want / v.z;
      vec4 c = projectionMatrix * q; gl_Position.z = c.z / c.w * gl_Position.w;
    }`,
  fragmentShader: `uniform vec3 c0a, c0b, c1a, c1b, c2a, c2b; varying vec3 vN, vV; varying float vL, vT;
    void main(){
      float f = abs(dot(normalize(vN), normalize(vV))), w = fwidth(f) + 0.02;
      vec3 a = vL < 0.5 ? c0a : vL < 1.5 ? c1a : c2a, b = vL < 0.5 ? c0b : vL < 1.5 ? c1b : c2b;
      float e = vL < 0.5 ? 0.42 : vL < 1.5 ? 0.5 : 0.55;
      gl_FragColor = vec4(mix(a, b, smoothstep(e - w, e + w, f)), 1.0);
      #include <colorspace_fragment>
    }`,
};
export const fireMat = ({ lick = 0.05, lift = 0.05, flatten = 0.85 } = {}) => new THREE.ShaderMaterial({ ...FIRE, uniforms: {
  time: { value: 0 }, lick: { value: lick }, lift: { value: lift }, flatten: { value: flatten }, roll: { value: 0 },
  c0a: { value: new THREE.Color('#9c0f24') }, c0b: { value: new THREE.Color('#e4201d') }, c1a: { value: new THREE.Color('#ff6a0c') }, c1b: { value: new THREE.Color('#ff9416') }, c2a: { value: new THREE.Color('#ffd42e') }, c2b: { value: new THREE.Color('#fff8d2') } } });

// ---------- shapes: closed tapering tubes. pts = the spine, prof = radii along it (first and last close to a point)
function tongue(pts, prof, { layer = 0, seg = 8, rings = 8, ph = 0, t0 = 0, t1 = 1 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((q) => V3(...q)), false, 'centripetal'), n = prof.length - 1;
  const rad = (v) => { const x = v * n, i = Math.min(n - 1, Math.floor(x)); return Math.max(0.002, K.cr(prof[Math.max(0, i - 1)], prof[i], prof[i + 1], prof[Math.min(n, i + 2)], x - i)); };
  const pos = [], f = [], idx = [], u = V3(1, 0, 0), T = V3(), B = V3(), P = V3();
  const put = (q, v) => { pos.push(q.x, q.y, q.z); f.push(layer, mix(t0, t1, v), ph); };
  put(curve.getPoint(0), 0);
  for (let i = 0; i < rings; i++) { // rings bunch up at the round end
    const v = Math.pow((i + 0.45) / rings, 1.15); curve.getPoint(v, P); curve.getTangent(v, T); u.addScaledVector(T, -u.dot(T)).normalize(); B.crossVectors(T, u);
    for (let s = 0; s < seg; s++) { const a = s / seg * TAU, r = rad(v); put(P.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r), v); }
  }
  put(curve.getPoint(1), 1); const at = (i, s) => 1 + i * seg + (s % seg), last = 1 + rings * seg;
  for (let s = 0; s < seg; s++) { idx.push(0, at(0, s + 1), at(0, s)); idx.push(last, at(rings - 1, s), at(rings - 1, s + 1)); for (let i = 0; i < rings - 1; i++) idx.push(at(i, s), at(i, s + 1), at(i + 1, s), at(i, s + 1), at(i + 1, s + 1), at(i + 1, s)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(f, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function join(list) {
  const pos = [], nor = [], f = [], idx = []; for (const g of list) { const o = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); f.push(...g.attributes.aF.array); for (const i of g.index.array) idx.push(i + o); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(f, 3)); g.setIndex(idx); return g;
}
const polar = (l, a0) => l.map(([r, y, a = 0]) => [Math.cos(a0 + a) * r, y, Math.sin(a0 + a) * r]);

const cache = {}; const once = (k, fn) => (cache[k] ??= fn());
// the standing flame: 1 unit tall, about 0.7 wide, foot at y = 0
const standGeo = () => once('stand', () => {
  const L = [], body = [[0, 0, 0], [0, 0.2, 0], [0.05, 0.44, 0], [-0.07, 0.7, 0.02], [-0.03, 0.88, 0.01], [0.12, 1, 0]], P = [0, 0.27, 0.31, 0.27, 0.19, 0.12, 0.065, 0];
  const sc = (l, k, kr, y0) => l.map(([x, y, z]) => [x * kr, y0 + y * k, z * kr]);
  L.push(tongue(body, P, { seg: 10, rings: 12 }));
  const side = [[0.08, 0.1], [0.25, 0.22, 0.08], [0.34, 0.4, 0.2], [0.28, 0.57, 0.38], [0.36, 0.74, 0.5]], sp = [0, 0.13, 0.145, 0.11, 0.06, 0];
  [[0.2, 1, 0], [2.4, 0.82, 0.02], [4.3, 1.1, -0.03]].forEach(([a, k, y], i) => L.push(tongue(polar(side.map(([r, h, t]) => [r, y + 0.04 + h * k, t]), a), sp, { seg: 6, rings: 8, ph: 1 + i * 2.1 })));
  L.push(tongue(sc(body, 0.8, 1, 0.035), P.map((r) => r * 0.76), { layer: 1, seg: 9, rings: 9, ph: 0.5, t1: 0.85 }));
  [[0.55, 0.8, 0.05], [2.75, 0.66, 0.06], [4.65, 0.88, 0.04]].forEach(([a, k, y], i) => L.push(tongue(polar(side.map(([r, h, t]) => [r * 0.78, y + 0.03 + h * k, t]), a), sp.map((r) => r * 0.7), { layer: 1, seg: 5, rings: 5, ph: 1 + i * 2.1 })));
  L.push(tongue(sc(body, 0.56, 0.9, 0.065), P.map((r) => r * 0.54), { layer: 2, seg: 8, rings: 6, ph: 0.9, t1: 0.7 }));
  return join(L);
});
// the ball: radius 0.32 round the origin, tail along +Y (turned to -Z when it flies), three tongues wound round it like a pinwheel
const ballGeo = () => once('ball', () => {
  const L = [], body = [[0, -0.32, 0], [0, -0.1, 0], [0.01, 0.16, 0], [-0.05, 0.42, 0.02], [0.05, 0.68, 0]], P = [0, 0.25, 0.318, 0.27, 0.19, 0.1, 0];
  L.push(tongue(body, P, { seg: 10, rings: 9 }));
  const side = [[0.1, -0.16, -0.35], [0.235, -0.05, 0], [0.32, 0.13, 0.3], [0.32, 0.37, 0.65], [0.2, 0.62, 1.05]], sp = [0, 0.1, 0.13, 0.115, 0.075, 0];
  for (let i = 0; i < 3; i++) L.push(tongue(polar(side.map(([r, y, a]) => [r, y * (1 + (i - 1) * 0.1), a]), i / 3 * TAU), sp, { seg: 6, rings: 7, ph: i * 2.1 }));
  L.push(tongue([[0, -0.27, 0], [0, -0.08, 0], [0.01, 0.1, 0], [-0.03, 0.3, 0.01], [0.04, 0.47, 0]], P.map((r) => r * 0.74), { layer: 1, seg: 8, rings: 6, ph: 0.5, t1: 0.85 }));
  for (let i = 0; i < 3; i++) L.push(tongue(polar(side.map(([r, y, a]) => [r * 0.8, y * 0.8, a - 0.15]), i / 3 * TAU), sp.map((r) => r * 0.66), { layer: 1, seg: 4, rings: 5, ph: i * 2.1 }));
  L.push(tongue([[0, -0.21, 0], [0, -0.07, 0], [0, 0.08, 0], [0.02, 0.26, 0]], [0, 0.13, 0.155, 0.13, 0.075, 0], { layer: 2, seg: 8, rings: 6, ph: 0.9, t1: 0.6 }));
  return join(L);
});
// a loose lick of flame: a fat comma, 1 unit long
const PUFF = { s: [[0.03, -0.34, 0], [0, -0.12, 0], [0.09, 0.14, 0], [0.05, 0.42, 0], [-0.2, 0.7, 0]], r: [0, 0.27, 0.32, 0.24, 0.13, 0] };
const puffLayers = (list) => join(list.map(([layer, ky, kr, y0, seg, rings]) => tongue(PUFF.s.map(([x, y]) => [x * ky, y * ky + y0, 0]), PUFF.r.map((r) => r * kr), { layer, seg, rings, t1: 0.7 - layer * 0.2 })));
const puffGeo = () => once('puff', () => puffLayers([[0, 1, 1, 0, 7, 5], [1, 0.74, 0.66, -0.05, 5, 4], [2, 0.42, 0.36, -0.1, 5, 2]]));
const emberGeo = () => once('ember', () => puffLayers([[0, 1, 1, 0, 5, 3], [1, 0.66, 0.6, -0.06, 4, 2]]));

const node = (g, m, name) => { const o = new THREE.Mesh(g, m); o.name = name; o.userData.keep = true; o.frustumCulled = false; return o; };
// soft round glow, always facing the eye. Two triangles
const glowMat = () => new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color('#ffb02e') }, a: { value: 0.6 } }, transparent: true, depthWrite: false,
  vertexShader: 'varying vec2 q; void main(){ q = position.xy * 2.0; vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(modelMatrix[1].xyz); v.xy += position.xy * s; gl_Position = projectionMatrix * v; v.xyz *= 1.0 + 0.5 * s / length(v.xyz); v = projectionMatrix * v; gl_Position.z = v.z / v.w * gl_Position.w; }', // behind the flame
  fragmentShader: 'uniform vec3 c; uniform float a; varying vec2 q; void main(){ float r = 1.0 - min(1.0, length(q)); gl_FragColor = vec4(c, a * r * r * (3.0 - 2.0 * r));\n#include <colorspace_fragment>\n }' });
const halo = (size, name = 'glow') => { const o = node(new THREE.PlaneGeometry(1, 1), glowMat(), name); o.scale.setScalar(size); o.renderOrder = -1; return o; };

// the standing flame as a node: foot at the origin, 1 unit tall. burn(flame, t)
export function flame({ name = 'flame', lick = 0.06 } = {}) { return node(standGeo(), fireMat({ lick }), name); }
export const burn = (o, t) => { o.material.uniforms.time.value = t; };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = V3(), _s = V3(), UP = V3(0, 1, 0);
const hide = (o, i) => o.setMatrixAt(i, _m.makeScale(0, 0, 0));
function puffs(n, name, geo = puffGeo()) { const o = new THREE.InstancedMesh(geo, fireMat({ lick: 0.05 }), n); o.name = name; o.frustumCulled = false; for (let i = 0; i < n; i++) hide(o, i); return o; }

// ---------- the projectile. Origin at the centre of the ball, flies along +Z
export function fireball({ name = 'fireball' } = {}) {
  const g = new THREE.Group(); g.name = name; const ball = node(ballGeo(), fireMat({ lick: 0.075, lift: 0.29, flatten: 0 }), 'ball'); ball.rotation.x = -Math.PI / 2; ball.castShadow = true;
  const embers = puffs(3, 'embers', emberGeo()), h = halo(1.15); g.add(h, ball, embers); g.userData = { ball, embers, h }; return g;
}
export function flyFireball(g, t) {
  const { ball, embers, h } = g.userData, u = ball.material.uniforms; u.time.value = t * 1.25; u.roll.value = -t * 4.2;
  const s = 1 + 0.035 * Math.sin(t * 11); ball.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); h.material.uniforms.a.value = 0.62 + 0.08 * Math.sin(t * 13);
  for (let i = 0; i < 3; i++) { // licks that let go of the tail and burn away
    const k = (t * 1.5 + i / 3) % 1, a = i * 2.4 + Math.floor(t * 1.5 + i / 3) * 1.9, r = 0.17 + 0.12 * k, z = 0.24 * Math.pow(1 - k, 0.8) * sstep(0, 0.18, k);
    _p.set(Math.cos(a) * r, Math.sin(a) * r, -0.42 - k * 0.62); _q.setFromEuler(_e.set(-Math.PI / 2, 0, a + k * 2, 'ZXY')); embers.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(Math.max(z, 1e-4))));
  }
  embers.instanceMatrix.needsUpdate = true; embers.material.uniforms.time.value = t * 1.3;
}

// ---------- the burst: nine licks thrown out in a crown that curl and shrink, and one ring. u = 0..1 over about half a second
const DIRS = [[0, 1, 0], ...[0, 1, 2, 3, 4].map((i) => { const a = i / 5 * TAU + 0.3; return [Math.cos(a), i % 2 ? 0.05 : -0.3, Math.sin(a)]; }), ...[0, 1, 2].map((i) => { const a = i / 3 * TAU + 0.9; return [Math.cos(a) * 0.72, 0.72, Math.sin(a) * 0.72]; })].map((d) => V3(...d).normalize());
const ringMat = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { R: { value: 0.3 }, W: { value: 0.1 }, spin: { value: 0 } },
  vertexShader: `uniform float R, W, spin; varying float k; void main(){ k = position.y; float a = position.x; // flat, facing the eye, with nine soft points like a cut paper flame
      float r = R + W * k * (1.0 + 0.55 * k * cos(a * 9.0)); a += spin + k * W * 0.5; vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); v.xy += vec2(cos(a), sin(a)) * r * length(modelMatrix[1].xyz); gl_Position = projectionMatrix * v; }`,
  fragmentShader: 'varying float k; void main(){ float w = fwidth(k); vec3 c = mix(vec3(1.0, 0.93, 0.55), vec3(1.0, 0.36, 0.02), smoothstep(-0.25 - w, -0.25 + w, k)); c = mix(c, vec3(0.66, 0.02, 0.03), smoothstep(0.5 - w, 0.5 + w, k)); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n }' });
const ringGeo = () => once('ring', () => { const p = [], idx = [], n = 54; for (let i = 0; i <= n; i++) p.push(i / n * TAU, -1, 0, i / n * TAU, 1, 0); for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.boundingBox = new THREE.Box3(V3(-0.5, -0.5, -0.1), V3(0.5, 0.5, 0.1)); return g; });
export function burst({ name = 'burst' } = {}) { const g = new THREE.Group(); g.name = name; const licks = puffs(9, 'licks'), ring = node(ringGeo(), ringMat(), 'ring'), h = halo(1); g.add(h, licks, ring); g.userData = { licks, ring, h }; return g; }
export function setBurst(g, u) {
  g.visible = u > 0 && u < 1; if (!g.visible) return; const { licks, ring, h } = g.userData, o = 1 - Math.pow(1 - u, 3);
  DIRS.forEach((d, i) => {
    const big = 0.6 + 0.12 * Math.sin(i * 2.7), s = big * sstep(-0.05, 0.1, u) * (1 - sstep(0.22 + 0.06 * (i % 3), 0.82 + 0.08 * (i % 3), u)), r = 0.12 + 0.5 * o;
    _p.copy(d).multiplyScalar(r); _p.y += 0.25 * u * u; _q.setFromUnitVectors(UP, d).multiply(new THREE.Quaternion().setFromAxisAngle(UP, i * 1.7 + u * 2.5)); licks.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(Math.max(s, 1e-4))));
  });
  licks.instanceMatrix.needsUpdate = true; licks.material.uniforms.time.value = u * 0.8;
  const v = clamp((u - 0.04) / 0.72, 0, 1); ring.visible = v > 0 && v < 1; ring.material.uniforms.R.value = 0.25 + 0.6 * (1 - Math.pow(1 - v, 2.4)); ring.material.uniforms.W.value = 0.1 * Math.sin(Math.PI * Math.pow(v, 0.6)); ring.material.uniforms.spin.value = u * 0.7;
  h.scale.setScalar(1.2 + o * 1.4); h.material.uniforms.a.value = 0.4 * (1 - u) * (1 - u);
}

// ---------- the marble that every spell waits in: clear glass, one soft highlight, a three-pronged brass claw
const RM = 0.25;
const glassMat = (tintC = '#dff4ff') => new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(tintC) } }, transparent: true, depthWrite: false,
  vertexShader: 'varying vec3 vN, vV; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform vec3 c; varying vec3 vN, vV; void main(){ vec3 n = normalize(vN), v = normalize(vV); float f = 1.0 - clamp(dot(n, v), 0.0, 1.0);
      float a = 0.04 + 0.78 * smoothstep(0.5, 1.0, f); vec3 col = mix(c, vec3(0.5, 0.78, 0.95), smoothstep(0.72, 1.0, f));
      vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), v)), y = cross(v, x); vec2 q = vec2(dot(n, x), dot(n, y)) - vec2(-0.44, 0.5); q = mat2(0.75, -0.66, 0.66, 0.75) * q; // a bean of light, upper left
      float h = 1.0 - smoothstep(0.45, 1.0, length(q / vec2(0.13, 0.27))); gl_FragColor = vec4(mix(col, vec3(1.0), h), max(a, h * 0.92));
      #include <colorspace_fragment>
    }` });
function claw() {
  const L = [K.lathe([[0, -0.125], [0.022, -0.122], [0.034, -0.105], [0.026, -0.086], [0.03, -0.072], [0.062, -0.05], [0.086, -0.018], [0.082, 0.0], [0.05, 0.004], [0, 0.0]], { seg: 14, smoothing: 1 }).translate(0, -RM, 0)];
  for (let i = 0; i < 3; i++) { // up round the glass and a small curl outward at the tip
    const R = RM + 0.012, pts = [-0.95, -0.5, -0.1, 0.2].map((a) => V3(0, Math.sin(a) * R, Math.cos(a) * R)); pts.unshift(V3(0, -0.29, 0.025), V3(0, -0.274, 0.085)); pts.push(V3(0, 0.105, 0.288), V3(0, 0.118, 0.325));
    const g = K.tube(pts, (v) => 0.034 * mix(1, 0.52, v), (v) => 0.021 * mix(1, 0.8, v), { seg: 6, rings: 9, up: V3(1, 0, 0) }); L.push(g.rotateY((i + 0.5) / 3 * TAU), K.ball(0.026, 0.026, 0.026, 8).translate(0, 0.118, 0.33).rotateY((i + 0.5) / 3 * TAU));
  }
  return K.merge(L.map((g) => { g.deleteAttribute('uv'); return g; }));
}
// put a marble on joint `parent`, its centre at `at`. Returns the joint in the middle of the glass, where the spell lives
export function addMarble(M, parent, at = [0, 0, 0]) {
  const o = M.joint('marble', parent, at); M.add(K.shadeBelow(once('claw', claw).clone(), -0.38, 0.05, 0.62), K.mat('#dba43c', { finish: 'metal', env: 0.3 }), o, { name: 'claw' });
  M.add(K.ball(RM, RM, RM, 22), glassMat(), o, { name: 'glass', shadow: false, order: 3 }); return M.joint('spell', o);
}

// ---------- 0: in the field
function buildField() {
  const M = new K.Model('spell_fireball'), f = addStand(M, { color: '#ff7a1a' }), s = addMarble(M, f, [0, 0.2, 0]);
  const fl = flame({ lick: 0.05 }); fl.scale.set(0.42, 0.415, 0.42); fl.position.y = -0.205; s.add(fl); const h = halo(0.62); s.add(h); M.root.userData.fx = { fl, h }; return M.root;
}
function animateField(g, t) { const J = bobStand(g.userData.model, t), { fl, h } = g.userData.fx; burn(fl, t * 0.75); J.spell.rotation.y = -t * 0.5; h.material.uniforms.a.value = 0.55 + 0.08 * Math.sin(t * 5); }

// ---------- 1: casting. One loop of 2.6 s
const CAST = 2.6, THROW = 1.02, FLY = 0.46, POP = 0.55, LEN = 3, YAW = -0.75, MIDZ = 1.75;
function buildCast() {
  const g = new THREE.Group(), s = new THREE.Group(), pip = makePip(); s.rotation.y = YAW; s.position.set(-Math.sin(YAW) * MIDZ, 0, -Math.cos(YAW) * MIDZ); g.add(s); s.add(pip.root);
  const fl = flame(), ball = fireball(), pop = burst(), gather = puffs(5, 'gather', emberGeo()), h = halo(0.9); s.add(h, fl, ball, pop, gather);
  const pane = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.8, 3.4), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); pane.name = 'framing'; pane.position.set(0, 0.95, MIDZ); s.add(pane); // draws nothing: it keeps the whole throw in the picture
  g.userData = { s, pip, fl, ball, pop, gather, h, hand: V3() }; return g;
}
// key poses: [time, hand x, y, z, body twist, body lean, left arm out]
const KEYS = [[0, 0.5, 0.62, 0.18, 0, 0, 0.62], [0.2, 0.52, 0.66, 0.25, 0.1, 0.04, 0.7], [0.55, 0.95, 0.92, -0.35, 0.5, -0.08, 0.95], [0.86, 0.95, 0.95, -0.5, 0.65, -0.13, 1.05], [0.95, 0.92, 0.98, -0.55, 0.7, -0.15, 1.1], [1.02, 0.4, 1.02, 0.5, -0.25, 0.12, 0.5], [1.12, 0.2, 0.9, 0.7, -0.6, 0.2, 0.35], [1.5, 0.26, 0.84, 0.6, -0.45, 0.14, 0.45], [2.05, 0.5, 0.62, 0.18, 0, 0, 0.62], [CAST, 0.5, 0.62, 0.18, 0, 0, 0.62]];
const keyed = (u) => { let i = 0; while (i < KEYS.length - 2 && u >= KEYS[i + 1][0]) i++; const a = KEYS[i], b = KEYS[i + 1], k = K.ease(clamp((u - a[0]) / (b[0] - a[0]), 0, 1)); return a.map((q, j) => mix(q, b[j], k)); };
function animateCast(g, t, { dt = 1 / 60 } = {}) {
  const { s, pip, fl, ball, pop, gather, h, hand } = g.userData, u = ((t % CAST) + CAST) % CAST, [, x, y, z, tw, ln, out] = keyed(u), R = pip.rig.J;
  pip.pose(t, 'stand', dt); R.spine.rotation.set(ln, tw, 0); R.head.rotation.set(-ln * 0.7, -tw * 0.85, 0); R.armL.rotation.set(-0.25 + ln, 0, -out); R.foreL.rotation.set(-0.4, 0, 0);
  const st = sstep(0.95, 1.05, u) * (1 - sstep(1.5, 2.0, u)); R.hips.position.z = st * 0.05; R.legL.rotation.x = -0.35 * st; R.legR.rotation.x = 0.3 * st; // a step into the throw
  if (u > 0.93 && u < 1.6) pip.rig.headMat.map = pip.rig.faces[2]; // a shout as it leaves
  g.updateWorldMatrix(true, true); pip.reach('R', s.localToWorld(_p.set(x, y, z)).clone()); const up = sstep(0.25, 0.55, u) * (1 - sstep(0.95, 1.05, u)); R.handR.rotation.set(0, 0, up * 0.9);
  g.updateWorldMatrix(true, true); s.worldToLocal(pip.J.handR.getWorldPosition(hand));
  const grow = sstep(0.34, 0.78, u), big = 0.62 * grow * (1 + 0.16 * Math.sin(clamp((u - 0.6) / 0.35, 0, 1) * Math.PI)) * (1 - sstep(THROW - 0.05, THROW + 0.03, u)); fl.visible = big > 0.01; h.visible = fl.visible;
  if (fl.visible) { fl.position.copy(hand).add(_p.set(0, 0.075, 0)); fl.scale.setScalar(big); burn(fl, t); h.position.copy(fl.position).y += big * 0.45; h.scale.setScalar(big * 2.2); }
  for (let i = 0; i < 5; i++) { const k = clamp((u - 0.28 - i * 0.07) / 0.36, 0, 1); if (k <= 0 || k >= 1) { hide(gather, i); continue; } const a = i * 1.257 + k * 3.4, r = 0.42 * (1 - k * k); _p.copy(hand).add(V3(Math.cos(a) * r, 0.16 + 0.12 * Math.sin(i * 2.2) * (1 - k), Math.sin(a) * r)); gather.setMatrixAt(i, _m.compose(_p, _q.setFromEuler(_e.set(1.3, 0, -a, 'YXZ')), _s.setScalar(0.23 * Math.sin(Math.PI * Math.min(1, k * 1.15 + 0.05)) + 1e-4))); }
  gather.instanceMatrix.needsUpdate = true; burn(gather, t);
  const a = u - THROW; ball.visible = a >= -0.02 && a < FLY; if (ball.visible) { const k = clamp(a / FLY, 0, 1); ball.position.set(mix(0.4, 0.1, sstep(0, 0.4, k)), 1.02 + 0.1 * Math.sin(k * Math.PI), 0.55 + LEN * k); ball.scale.setScalar(mix(0.45, 1, sstep(-0.02, 0.12, a))); flyFireball(ball, t); }
  pop.position.set(0.1, 1.02, 0.55 + LEN); setBurst(pop, (a - FLY) / POP);
}

// ---------- 2: the ball, large
const BIG = 1.7;
function buildBall() { const g = new THREE.Group(), s = new THREE.Group(), b = fireball(), p = burst(); s.rotation.y = -0.6; s.position.y = 1.05; b.scale.setScalar(BIG); b.position.z = 0.22; p.scale.setScalar(BIG * 0.8); s.add(b, p); g.add(s); g.userData = { b, p, s }; return g; }
function animateBall(g, t, { anim } = {}) {
  const { b, p, s } = g.userData; s.position.y = 1.05 + 0.03 * Math.sin(t * 2.3);
  if (anim !== 'burst') { b.visible = true; b.scale.setScalar(BIG); b.position.z = 0.22; flyFireball(b, t); setBurst(p, -1); return; }
  const u = t % 1.5; b.visible = u < 0.4; if (b.visible) { const k = u / 0.4; b.position.z = mix(-0.9, 0.05, k); b.scale.setScalar(BIG * sstep(0, 0.15, k)); flyFireball(b, t); } setBurst(p, (u - 0.38) / 0.75);
}

export default {
  id: 'spell_fireball', label: 'Fireball', family: 'Spells', old: 'spell_fireball',
  blurb: 'The spell card is now a glass marble held in a brass claw, with the flame alive inside; every spell can wait in the same marble. The fire is a fat cartoon flame in three layers, red, orange and cream, with tongues that curl.',
  build: buildField, anims: ['idle'], animate: animateField,
  hitbox: [{ type: 'cylinder', size: [0.55, 1.3], sensor: true, note: 'collect sensor, same as the game now' }],
  views: [
    { label: 'In the field', build: buildField, animate: animateField, anims: ['idle'], ground: 'grass' },
    { label: 'Casting', build: buildCast, animate: animateCast, anims: ['cast'], hitbox: [] },
    { label: 'Fireball', build: buildBall, animate: animateBall, anims: ['fly', 'burst'], hitbox: [{ type: 'sphere', size: [0.32 * BIG], pos: [-Math.sin(0.6) * 0.22, 1.05, Math.cos(0.6) * 0.22], sensor: true, note: `the game's own 0.32 m radius, shown ${BIG} times life size like the ball` }] },
  ],
  notes: 'flame(), fireball() and burst() are the three effects; drive them with burn(flame, t), flyFireball(ball, t) and setBurst(burst, u), u = 0..1. addMarble(M, joint) is the claw and glass for any spell: put the spell on the joint it returns. '
    + 'In magic.js: icon.fire becomes flame() in the marble, the magic_fireball projectile becomes fireball(), and onImpact shows burst() in place of the particles. fireball() has its origin at the centre of the ball and flies along +Z; the old mesh sat 0.32 m higher. The game code looks up no node names here. '
    + 'The whole flame is one mesh: attribute aF = (layer, 0 root to 1 tip, phase), and the shader does the licking, the rolling and the layering. Pickup sensor, projectile radius (0.32 m) and speed are unchanged; the game flies it at 24 m/s, the Casting view at 6.5 so it can be seen. '
    + 'revealCard = mystery needs a neutral swirl in the marble, not made here. The fire is unlit and does not light Pip.',
};
