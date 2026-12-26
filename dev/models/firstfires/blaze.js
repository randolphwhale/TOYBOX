// Fire with light, particles and texture: one small engine, and each fire is a recipe of numbers for it.
//   makeBlaze(recipe, { light = true }) -> THREE.Group   its own +y is the way the flames go: lean the group back and it is a fireball
//   runBlaze(group, t)                                    pose it at time t. Depends only on t: no clock, no random
// A recipe:
//   cards  up to 4 upright pictures of flame that turn to the camera, drawn together. The flame is cut out of scrolling noise in the shader.
//   bits   groups of particles: glow, spark, puff, ring, fleck, and flat on the ground: pool, ripple. All moved by the graphics card.
//   body   one solid mesh inside the fire, with a moving texture (ball, crust, molten)
//   light  a lamp that flickers with the fire: { colour, power, reach, y }
// Draws per fire: 1 for all cards, 1 for bits behind (pool, ripple, glow), 1 for bits in front, 1 for the body.
import { THREE, TAU, clamp } from '../../../src/successor/models/worldkit.js';

const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
// ---- one tiling picture of noise for every fire: soft clouds, finer clouds, cells, and the seams between cells
let NOISE; const noise = () => {
  if (NOISE) return NOISE; const S = 128, d = new Uint8Array(S * S * 4), fade = (x) => x * x * x * (x * (x * 6 - 15) + 10);
  const value = (x, y, p, s) => { const i = Math.floor(x), j = Math.floor(y), u = fade(x - i), v = fade(y - j), q = (a, b) => hash(((a % p) + p) % p + (((b % p) + p) % p) * 57 + s * 131); return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
  const cloud = (x, y, p, s) => { let a = 0.5, sum = 0, n = 0; for (let o = 0; o < 4; o++) { sum += a * value(x * p, y * p, p, s + o); n += a; a *= 0.5; p *= 2; } return clamp((sum / n - 0.5) * 1.75 + 0.5, 0, 1); };
  const cells = (x, y, p) => { let a = 9, b = 9; const X = x * p, Y = y * p, i = Math.floor(X), j = Math.floor(Y); for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const I = ((i + u) % p + p) % p, J = ((j + v) % p + p) % p, r = Math.hypot(i + u + hash(I + J * 57 + 7) - X, j + v + hash(I + J * 57 + 77) - Y); if (r < a) { b = a; a = r; } else if (r < b) b = r; } return [a, b - a]; };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = i / S, y = j / S, c = cells(x, y, 5), k = (j * S + i) * 4; d[k] = cloud(x, y, 4, 1) * 255; d[k + 1] = cloud(x, y, 8, 9) * 255; d[k + 2] = clamp(c[0], 0, 1) * 255; d[k + 3] = clamp(c[1] * 1.6, 0, 1) * 255; }
  NOISE = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); NOISE.wrapS = NOISE.wrapT = THREE.RepeatWrapping; NOISE.minFilter = THREE.LinearMipmapLinearFilter; NOISE.magFilter = THREE.LinearFilter; NOISE.generateMipmaps = true; NOISE.needsUpdate = true; return NOISE;
};
const col = (c) => new THREE.Color(c), FOUR = (a) => [0, 1, 2, 3].map((i) => col(a[Math.min(i, a.length - 1)]));
// colour first to the screen, then weighed: `add` 0 covers what is behind it, 1 only brightens it
const OUT = `gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\ngl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - add));`;
const BLEND = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const VIEW = `
  vec3 at(vec3 p) { return (modelMatrix * vec4(p, 1.0)).xyz; }
  void frame(vec3 o, out vec3 ax, out vec3 view, out vec3 side, out vec3 tall, out float end) {
    ax = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0)); view = normalize(cameraPosition - o); side = normalize(cross(ax, view) + 1e-5);
    end = abs(dot(ax, view)); tall = normalize(mix(ax, cross(view, side), smoothstep(0.3, 0.9, end))); }`;

// ---- flame cards
const CARD_V = `attribute float card; uniform vec4 P0[4], P5[4]; varying vec2 u; flat varying int id; flat varying float dip; ${VIEW}
  void main() { id = int(card + 0.5); vec4 q = P0[id]; u = vec2(position.x, position.y < 0.5 ? -0.8 : 1.0); vec3 ax, view, side, tall; float end, s = length(mat3(modelMatrix)[1]); vec3 o = at(vec3(0.0, q.z, 0.0));
    frame(o, ax, view, side, tall, end); float h = q.y * mix(1.0, 0.55, smoothstep(0.55, 1.0, end));
    vec3 w = o + (side * u.x * q.x + tall * u.y * h + view * q.w) * s; dip = P5[id].x * clamp(dot(ax, view), 0.0, 1.0) * q.x / h * 0.8; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); vec4 near = projectionMatrix * viewMatrix * vec4(w + view * P5[id].y * s, 1.0); gl_Position.z = near.z / near.w * gl_Position.w; }`;
const CARD_F = `precision highp float; varying vec2 u; flat varying int id; flat varying float dip; uniform sampler2D N; uniform float T, fps; uniform vec4 P1[4], P2[4], P3[4], P4[4]; uniform vec3 C[16];
  void main() { vec4 a1 = P1[id], a2 = P2[id], a3 = P3[id], a4 = P4[id]; float t = fps > 0.0 ? floor(T * fps + 0.01) / fps : T, y = u.y + dip * sqrt(max(0.0, 1.0 - u.x * u.x * 1.82)), sd = a3.x; if (y < 0.0) discard;
    float bend = texture2D(N, vec2(sd * 0.37 + t * 0.11, y * 0.22 - t * 0.35)).r - 0.5, x = u.x + bend * a2.w * smoothstep(0.05, 1.0, y) + a4.w * y;
    float n1 = texture2D(N, vec2(x * a1.x + sd, y * a1.y - t * a1.z)).r, n2 = texture2D(N, vec2(x * a1.x * 1.7 - sd, y * a1.y * 1.6 - t * a1.z * 1.55)).g, n = n1 * 0.62 + n2 * 0.38;
    float f = min(y / a2.y, 1.0), w = sqrt(max(0.0, 1.0 - (1.0 - f) * (1.0 - f))) * pow(max(1.0 - max(0.0, y - a2.y) / (1.0 - a2.y), 0.0), a2.x);
    float d = w * 0.74 - abs(x) + (n - 0.5) * a1.w * smoothstep(0.0, 0.4, y) * smoothstep(1.0, 0.7, abs(u.x)) - y * a4.x * (1.0 - n) - 0.7 * pow(y, 6.0);
    d = min(d, (1.0 - y) * 2.0); d = min(d, (1.0 - abs(u.x)) * 2.0);
    float e = max(a2.z, fwidth(d) * 1.2), a = smoothstep(0.0, e, d) * a3.y, heat = clamp(d / 0.74, 0.0, 1.0) * mix(1.0, 1.25 - y, a4.y) + (n - 0.5) * a4.z, k = max(a3.w, 0.012), add = a3.z;
    vec3 c = mix(C[id * 4], C[id * 4 + 1], smoothstep(0.2 - k, 0.2 + k, heat)); c = mix(c, C[id * 4 + 2], smoothstep(0.42 - k, 0.42 + k, heat)); c = mix(c, C[id * 4 + 3], smoothstep(0.66 - k, 0.66 + k, heat));
    WASH
    if (a < 0.004) discard; ${OUT} }`;
// brush marks: upright strokes that lighten and darken the paint
const WASH = `float st = texture2D(N, vec2(u.x * 1.1 + sd, u.y * 0.16 - t * 0.12)).g; c *= 1.0 + (st - 0.5) * wash; c = mix(c, C[id * 4], clamp((0.42 - st) * wash, 0.0, 0.5));`;

// ---- particles. Each lives `life` seconds, then starts again somewhere else
const KIND = { glow: 0, spark: 1, puff: 2, ring: 3, fleck: 4, pool: 5, ripple: 6 };
const BIT_V = `attribute float grp; attribute vec3 rnd; uniform float T, fps; uniform vec4 B0[GROUPS], B1[GROUPS], B2[GROUPS], B3[GROUPS]; varying vec2 u; varying float k; varying vec2 r; flat varying int id; ${VIEW}
  float h1(float n) { return fract(sin(n * 91.7) * 4375.85); }
  void main() { id = int(grp + 0.5); vec4 a = B0[id], b = B1[id], c = B2[id], e = B3[id]; int kind = int(a.x + 0.5); float t = fps > 0.0 ? floor(T * fps + 0.01) / fps : T;
    float life = t / a.y + rnd.x; k = fract(life); float go = floor(life); r = vec2(h1(rnd.y * 7.1 + go), h1(rnd.z * 5.3 + go * 1.7)); u = position.xy;
    float turn = (rnd.z + go * 0.38) * 6.2832, ease = 1.0 - pow(1.0 - k, e.z), out1 = mix(b.x * sqrt(r.x), b.y, ease) , up = mix(b.z, b.w, ease) - e.x * k * k; if (b.y < b.x) out1 = mix(b.x, b.y, ease) * mix(0.6, 1.0, r.x);
    if (kind == 1 || kind == 4) { up = mix(b.z, b.w * mix(0.55, 1.1, r.y), ease) - e.x * k * k; turn += e.w * k; } else if (kind == 2) turn += e.w * k;
    float size = mix(c.x, c.y, kind == 2 ? 1.0 - pow(1.0 - k, 2.0) : k) * mix(1.0 - c.z, 1.0 + c.z, r.y); size *= smoothstep(0.0, 0.06, k + float(a.y > 90.0));
    float s = length(mat3(modelMatrix)[1]); vec3 w;
    if (kind >= 5) w = at(vec3(u.x * size, 0.025 + float(id) * 0.004, u.y * size));
    else { vec3 o = at(vec3(sin(turn) * out1, up, cos(turn) * out1)), ax, view, side, tall; float end; frame(o, ax, view, side, tall, end); vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      float q = kind == 2 || kind == 4 ? (r.x - 0.5) * 6.0 + k * (r.y - 0.5) * 3.0 : 0.0; vec2 p = mat2(cos(q), -sin(q), sin(q), cos(q)) * u; if (kind == 1) { R = side; U = tall; p.y *= c.w; }
      w = o + (R * p.x + U * p.y) * size * s + view * e.y * s; }
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); if (kind == 0) { vec4 near = projectionMatrix * viewMatrix * vec4(w + normalize(cameraPosition - w) * size * s, 1.0); gl_Position.z = near.z / near.w * gl_Position.w; } }`;
const BIT_F = `precision highp float; varying vec2 u; varying float k; varying vec2 r; flat varying int id; uniform sampler2D N; uniform float T, pulse, hollow; uniform vec4 B0[GROUPS]; uniform vec3 C[GROUPS * 3];
  void main() { vec4 q = B0[id]; int kind = int(q.x + 0.5); float d = length(u), a = q.z, add = q.w; vec3 c = mix(C[id * 3], C[id * 3 + 1], smoothstep(0.05, 0.45, k)); c = mix(c, C[id * 3 + 2], smoothstep(0.45, 0.85, k));
    if (kind == 0) { float g = max(0.0, 1.0 - d); a *= g * g * pulse * mix(1.0, smoothstep(0.12, 0.42, d), hollow); c = C[id * 3]; }
    else if (kind == 1) { a *= smoothstep(1.0, 0.72, d) * (1.0 - smoothstep(0.75, 1.0, k)); c = mix(c, C[id * 3], smoothstep(0.6, 0.1, d)); }
    else if (kind == 2) { float n = texture2D(N, u * 0.21 + r * 3.0 + vec2(0.0, k * 0.08)).b, m = texture2D(N, u * 0.13 + r * 5.0).r, s = 0.86 - d - n * 0.42 + (m - 0.5) * 0.3 - smoothstep(0.35, 1.0, k) * 0.62; a *= smoothstep(0.0, 0.24, s);
      c = mix(c, C[id * 3], smoothstep(0.1, 0.55, s) * (1.0 - k) * 0.85); c = mix(c, C[id * 3 + 1], smoothstep(0.52, 0.3, m) * 0.55 * (1.0 - k)); c *= 0.86 + 0.24 * smoothstep(-0.6, 0.7, u.y) * smoothstep(0.75, 0.1, n); }
    else if (kind == 3) { float w = 0.2 * (1.0 - k) + 0.05; a *= smoothstep(w, w * 0.5, abs(d - 0.74)) * (1.0 - smoothstep(0.6, 1.0, k)); }
    else if (kind == 4) { float g = atan(u.x, u.y), w = 0.24 * cos(clamp(g / 1.7, -1.0, 1.0) * 1.5708); a *= smoothstep(0.0, 0.06, w * (1.0 - 0.6 * k) - abs(d - 0.66)) * step(k, 0.92); }
    else if (kind == 5) { float n = texture2D(N, u * 0.3 + vec2(T * 0.03, -T * 0.02)).r, g = max(0.0, 1.0 - d); a *= g * g * (0.8 + 0.4 * n) * pulse; c = mix(C[id * 3 + 1], C[id * 3], g * g); }
    else { float n = texture2D(N, vec2(atan(u.y, u.x) * 0.6366, k * 0.3)).r, w = 0.13 * (1.0 - k) + 0.03; a *= smoothstep(w, w * 0.4, abs(d - 0.8 + (n - 0.5) * 0.12)) * (1.0 - k); }
    if (a < 0.004) discard; ${OUT} }`;

// ---- the solid middle: noise laid on from three sides, so no seam shows
const BODY_V = `varying vec3 p, nrm, own, eye; varying vec2 tv; uniform float T, bob, heave; void main() { tv = uv; vec3 q = position; float ga = atan(position.x, position.z); q.xz *= 1.0 + bob * sin(T * 5.0 - position.y * 6.0) + bob * 2.0 * sin(ga * 3.0 + T * 1.7 + position.y * 4.0); q.x += bob * 2.5 * sin(T * 2.2) * position.y; q.y *= 1.0 + heave * sin(T * 2.618); p = q; own = normal; nrm = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(q, 1.0); eye = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const BODY_F = `precision highp float; varying vec3 p, nrm, own, eye; varying vec2 tv; uniform sampler2D N; uniform float T, scale; uniform vec3 C[4]; uniform vec3 roll;
  vec4 tri(vec3 q) { vec3 b = pow(abs(normalize(own)), vec3(4.0)); b /= b.x + b.y + b.z; return texture2D(N, q.zy) * b.x + texture2D(N, q.xz) * b.y + texture2D(N, q.xy) * b.z; }
  void main() { float rim = 1.0 - clamp(dot(normalize(nrm), normalize(eye)), 0.0, 1.0), a = 1.0, add = 0.0; vec3 c; float lit = 0.5 + 0.5 * normalize(nrm).y;
    MODE
    ${OUT} }`;
const MODE = {
  // a boiling ball: clouds of ochre in yellow, pale where they part, and a warmer edge
  ball: `vec4 a1 = tri(p * scale + roll * T); vec4 b1 = tri(p * scale * 1.9 - roll * T * 1.4 + a1.r * 0.2); float h = a1.r * 0.6 + b1.g * 0.4; c = mix(C[0], C[1], smoothstep(0.15, 0.45, h)); c = mix(c, C[2], smoothstep(0.48, 0.66, h)); c = mix(c, C[3], smoothstep(0.62, 0.8, h) * 0.6); c = mix(c, C[1], smoothstep(0.35, 0.6, rim)); c = mix(c, C[0], smoothstep(0.62, 0.8, rim) * 0.6);`,
  // dark crust over pale heat: the seams between the plates open and close
  crust: `vec4 a1 = tri(p * scale); vec4 b1 = tri(p * scale * 0.6 + vec3(0.0, T * 0.05, T * 0.03)); float s = a1.a - 0.05 - 0.2 * smoothstep(0.35, 0.8, b1.r); c = mix(C[1], C[0], smoothstep(0.0, 0.5, s) ) * (0.62 + 0.55 * lit); c = mix(C[2], c, smoothstep(0.02, 0.13, s)); c = mix(C[3], c, smoothstep(-0.05, 0.035, s));`,
  // molten sheets pouring down over each other with a wavy hem
  molten: `float g = atan(p.x, p.z), h = p.y * scale, v = h + T * 0.45, j = v * 0.45, y = v + 0.34 * (0.5 + 0.5 * sin(g * 6.0 + j * 1.9 + 0.35 * sin(T * 1.1 + j))) * smoothstep(2.2, 1.4, h) - 0.05; float f = fract(y), i = mod(floor(y), 3.0);
    vec3 A = i < 0.5 ? C[2] : i < 1.5 ? C[0] : C[1], B = i < 0.5 ? C[1] : i < 1.5 ? C[1] : C[2]; c = mix(A, B, smoothstep(0.55, 1.0, f) * 0.35); c = mix(c * vec3(0.75, 0.42, 0.35), c, smoothstep(0.0, 0.07, f)); float m = tri(p * 0.45 + vec3(0.0, T * 0.1, 0.0)).r; c = mix(c, mix(C[2], C[3], 0.3), smoothstep(0.6, 0.85, m) * 0.22);
    c = mix(c, C[2], pow(rim, 3.0) * 0.7);`,
};
const uni = (o) => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }])), V4 = (a) => new THREE.Vector4(...a);
const reach = (g, r) => { g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, r * 0.6, 0), r); g.boundingBox = new THREE.Box3(new THREE.Vector3(-r * 0.4, 0, -r * 0.4), new THREE.Vector3(r * 0.4, r * 1.1, r * 0.4)); return g; };
const mesh = (name, g, m, order) => { const o = new THREE.Mesh(g, m); o.name = name; o.renderOrder = order; o.castShadow = o.receiveShadow = false; o.userData.noBatch = true; m.userData.rim = 0; m.userData.noBatch = true; m.toneMapped = false; return o; };

function cardMesh(list, fps, wash, r) {
  const pos = [], id = [], idx = [], four = (f) => [0, 1, 2, 3].map((i) => V4(f({ w: 0.6, h: 1.4, y: 0, push: 0, fx: 0.5, fy: 0.5, rise: 0.9, amp: 0.5, taper: 0.9, foot: 0.2, soft: 0.05, sway: 0.4, seed: i * 0.31, alpha: 1, add: 0, blur: 0.03, erode: 0.2, cool: 0.5, mottle: 0, lean: 0, arc: 0, near: 0.35, ...(list[i] || {}) })));
  list.forEach((_, i) => { for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(x, y, 0); id.push(i); } const v = i * 4; idx.push(v, v + 1, v + 2, v, v + 2, v + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('card', new THREE.Float32BufferAttribute(id, 1)); g.setIndex(idx);
  return mesh('cards', reach(g, r), new THREE.ShaderMaterial({ ...BLEND, vertexShader: CARD_V, fragmentShader: CARD_F.replace('WASH', wash ? WASH : '').replace('uniform float T, fps;', 'uniform float T, fps, wash;'), uniforms: uni({ N: noise(), T: 0, fps, wash,
    P0: four((c) => [c.w, c.h, c.y, c.push]), P1: four((c) => [c.fx, c.fy, c.rise, c.amp]), P2: four((c) => [c.taper, c.foot, c.soft, c.sway]), P3: four((c) => [c.seed, c.alpha, c.add, c.blur]), P4: four((c) => [c.erode, c.cool, c.mottle, c.lean]), P5: four((c) => [c.arc, c.near, 0, 0]), C: [0, 1, 2, 3].flatMap((i) => FOUR((list[i] || list[0]).colours)) }) }), 2);
}
function bitMesh(name, list, fps, r, order, hollow = 0) {
  const n = list.reduce((s, b) => s + (b.n || 1), 0), g = new THREE.InstancedBufferGeometry(), grp = new Float32Array(n), rnd = new Float32Array(n * 3); let v = 0;
  list.forEach((b, q) => { for (let i = 0; i < (b.n || 1); i++, v++) { grp[v] = q; rnd[v * 3] = i / (b.n || 1); rnd[v * 3 + 1] = hash(v * 3.7 + q); rnd[v * 3 + 2] = (i * 0.618 + q * 0.2) % 1; } });
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('grp', new THREE.InstancedBufferAttribute(grp, 1)); g.setAttribute('rnd', new THREE.InstancedBufferAttribute(rnd, 3)); g.instanceCount = n;
  const L = list.map((b) => ({ life: 99, alpha: 1, add: 0, in: 0, out: 0.2, y0: 0, y1: 1, s0: 0.1, s1: 0.1, vary: 0.3, long: 1, fall: 0, push: 0, ease: 1, spin: 0, ...b })), def = { GROUPS: L.length };
  return mesh(name, reach(g, r), new THREE.ShaderMaterial({ ...BLEND, defines: def, vertexShader: BIT_V, fragmentShader: BIT_F, uniforms: uni({ N: noise(), T: 0, fps, hollow, pulse: 1, B0: L.map((b) => V4([KIND[b.kind], b.life, b.alpha, b.add])), B1: L.map((b) => V4([b.in, b.out, b.y0, b.y1])), B2: L.map((b) => V4([b.s0, b.s1, b.vary, b.long])), B3: L.map((b) => V4([b.fall, b.push, b.ease, b.spin])), C: L.flatMap((b) => [0, 1, 2].map((i) => col(b.colours[Math.min(i, b.colours.length - 1)]))) }) }), order);
}
// a heap of lumps, no two alike
function coals({ lumps, centre }) {
  const pos = [], nor = [], idx = [], src = new THREE.IcosahedronGeometry(1, 3), P = src.attributes.position, v = new THREE.Vector3(), n = new THREE.Vector3();
  lumps.forEach(([x, y, z, r], k) => { for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).normalize(); n.copy(v); const w = 1 + 0.13 * Math.sin(v.x * 3.1 + k * 2) + 0.11 * Math.sin(v.z * 3.7 + k) + 0.08 * Math.sin(v.y * 5 + k * 3); pos.push(x + v.x * r * w, Math.max(centre ? -9 : 0, y + v.y * r * w * (centre ? 1 : 0.78)), z + v.z * r * w); nor.push(n.x, n.y, n.z); idx.push(idx.length); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return g;
}
function bodyMesh(b) {
  const g = b.shape === 'coals' ? coals(b) : b.shape === 'dome' ? new THREE.LatheGeometry(b.points.map(([x, y]) => new THREE.Vector2(x, y)), 36) : new THREE.IcosahedronGeometry(b.r, 5); if (b.squash) g.scale(1, b.squash, 1);
  const o = mesh('body', g, new THREE.ShaderMaterial({ vertexShader: BODY_V, fragmentShader: BODY_F.replace('MODE', MODE[b.kind]), uniforms: uni({ N: noise(), T: 0, scale: b.scale ?? 0.6, bob: b.bob ?? 0, heave: b.heave ?? 0, roll: new THREE.Vector3(...(b.roll || [0, 0.1, 0])), C: FOUR(b.colours) }) }), 0); o.position.y = b.y || 0; return o;
}
export function makeBlaze(q, { light = true } = {}) {
  const g = new THREE.Group(), fps = q.fps || 0, r = q.reach || 2, back = (q.bits || []).filter((b) => b.back ?? ['pool', 'ripple', 'glow'].includes(b.kind)), front = (q.bits || []).filter((b) => !back.includes(b)); g.name = 'blaze'; g.userData.blaze = q;
  if (q.body) g.add(bodyMesh(q.body)); if (back.length) g.add(bitMesh('behind', back, fps, r, 1, q.body ? 1 : 0)); if (q.cards) g.add(cardMesh(q.cards, fps, q.wash || 0, r)); if (front.length) g.add(bitMesh('front', front, fps, r, 3));
  if (light && q.light) { const l = new THREE.PointLight(q.light.colour, q.light.power, q.light.reach, 1.6); l.name = 'lamp'; l.position.y = q.light.y ?? 0.8; g.add(l); }
  runBlaze(g, 0.6); return g;
}
export function runBlaze(g, t) {
  const q = g.userData.blaze, s = q.fps ? Math.floor(t * q.fps + 0.01) / q.fps : t, pulse = 1 + 0.09 * Math.sin(s * 11.3) + 0.07 * Math.sin(s * 17.9 + 1) + 0.05 * Math.sin(s * 5.1);
  for (const o of g.children) { if (o.isLight) o.intensity = q.light.power * pulse; else { const u = o.material.uniforms; u.T.value = t; if (o.name === 'body' && q.body.tumble) o.rotation.set(-t * q.body.tumble, t * 0.7, 0); if (u.pulse) u.pulse.value = pulse; } }
}
