// Fire with light, particles and texture: one small engine, and each fire is a recipe of numbers for it.
//   makeBlaze(recipe, { light = true }) -> THREE.Group   its own +y is the way the flames go: lean the group back and it is a fireball
//   runBlaze(group, t)                                    pose it at time t. Depends only on t: no clock, no random
// A recipe:
//   folds  crowns of folded tongues, one inside the other: a real low-polygon model, two flat shades to a tongue
//   tongues  round tapering tongues that wave as they rise, in nested flat colours
//   boil   a flame shape covered in streaming clouds of heat that tear open towards the tip
//   flakes  a swarm of small solid flakes streaming up inside a flame shape
//   plates  a flame with a skin of cooling plates and the heat showing between them
//   puffs   round billows that roll off a flame and trail away
//   sheets  a thick flame that surges up through itself, sheet over sheet with a wavy lip
//   veils   the same sheets, soft and glowing
//   cards  up to 4 upright pictures of flame that turn to the camera, cut out of scrolling noise in the shader
//   bits   groups of particles: glow, spark, and flat on the ground: pool. All moved by the graphics card
//   light  a lamp that flickers with the fire: { colour, power, reach, y }
//   at     several flames in the same draws: [[x, z, size, seconds ahead], ...] (tongues, puffs, cards, veils)
// Each of these is one draw (bits: one behind the flame, one in front).
import { THREE, TAU, clamp } from '../worldkit.js';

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
const CARD_V = `attribute vec4 spot; attribute float card; uniform vec4 P0[4], P5[4]; varying vec2 u; flat varying float phase; flat varying int id; flat varying float dip; ${VIEW}
  void main() { id = int(card + 0.5); vec4 q = P0[id]; u = vec2(position.x, position.y < 0.5 ? -0.8 : 1.0); vec3 ax, view, side, tall; float end, s = length(mat3(modelMatrix)[1]) * spot.z, wide = length(mat3(modelMatrix)[0]) * spot.z; vec3 o = at(vec3(spot.x, q.z * spot.z, spot.y)); phase = spot.w;
    frame(o, ax, view, side, tall, end); float h = q.y * mix(1.0, 0.55, smoothstep(0.55, 1.0, end));
    float top = P5[id].z * smoothstep(0.75, 0.97, dot(ax, view)); /* from straight above it slides down over its own foot */ vec3 w = o + side * u.x * q.x * wide * mix(1.0, 0.85, top) + (tall * (u.y * h * (1.0 + 0.3 * top) - top * q.x * 0.42) + view * q.w) * s; dip = P5[id].x * clamp(dot(ax, view), 0.0, 1.0) * q.x / h * 0.8; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); vec4 near = projectionMatrix * viewMatrix * vec4(w + view * P5[id].y * s * max(P5[id].w, smoothstep(-0.5, -0.1, dot(view, ax))), 1.0); gl_Position.z = near.z / near.w * gl_Position.w; }`;
const CARD_F = `precision highp float; varying vec2 u; flat varying float phase; flat varying int id; flat varying float dip; uniform sampler2D N; uniform float T, fps; uniform vec4 P1[4], P2[4], P3[4], P4[4]; uniform vec3 C[16];
  void main() { vec4 a1 = P1[id], a2 = P2[id], a3 = P3[id], a4 = P4[id]; float t = (fps > 0.0 ? floor(T * fps + 0.01) / fps : T) + phase, y = u.y + dip * sqrt(max(0.0, 1.0 - u.x * u.x * 1.82)), sd = a3.x; if (y < 0.0) discard;
    float bend = texture2D(N, vec2(sd * 0.37 + t * 0.11, y * 0.22 - t * 0.35)).r - 0.5, x = u.x + bend * a2.w * smoothstep(0.05, 1.0, y) + a4.w * y;
    float n1 = texture2D(N, vec2(x * a1.x + sd, y * a1.y - t * a1.z)).r, n2 = texture2D(N, vec2(x * a1.x * 1.7 - sd, y * a1.y * 1.6 - t * a1.z * 1.55)).g, n = n1 * 0.62 + n2 * 0.38;
    float f = min(y / a2.y, 1.0), w = sqrt(max(0.0, 1.0 - (1.0 - f) * (1.0 - f))) * pow(max(1.0 - max(0.0, y - a2.y) / (1.0 - a2.y), 0.0), a2.x);
    float d = w * 0.74 - abs(x) + (n - 0.5) * a1.w * smoothstep(0.0, 0.4, y) * smoothstep(1.0, 0.7, abs(u.x)) - y * a4.x * (1.0 - n) - 0.7 * pow(y, 6.0);
    d = min(d, (1.0 - y) * 2.0); d = min(d, (1.0 - abs(u.x)) * 2.0);
    float e = max(a2.z, fwidth(d) * 1.2), a = smoothstep(0.0, e, d) * a3.y, heat = clamp(d / 0.74, 0.0, 1.0) * mix(1.0, 1.25 - y, a4.y) + (n - 0.5) * a4.z, k = max(a3.w, 0.012), add = a3.z;
    vec3 c = mix(C[id * 4], C[id * 4 + 1], smoothstep(0.2 - k, 0.2 + k, heat)); c = mix(c, C[id * 4 + 2], smoothstep(0.42 - k, 0.42 + k, heat)); c = mix(c, C[id * 4 + 3], smoothstep(0.66 - k, 0.66 + k, heat));
    if (a < 0.004) discard; ${OUT} }`;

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

// ---- modelled flames. All are solid and need no light; the graphics card moves the points
const SOLID = { side: THREE.DoubleSide }, STEP = 'float t = fps > 0.0 ? floor(T * fps + 0.01) / fps : T;';
// folds. tooth: which one, nothing, how high up it (-1 middle of the underside, 0 foot, 1 valley, 2 belly, 3 bend, 4 tip), side of the fold (-1, 0, 1)
const FOLD_V = `attribute vec4 tooth; attribute float crown; uniform float T, fps; uniform vec4 Q[4], W[4]; varying float up, lit; flat varying int id;
  float h1(float n) { return fract(sin(n * 91.7 + 4.1) * 4375.85); }
  void main() { ${STEP} id = int(crown + 0.5); vec4 q = Q[id], w = W[id]; float n = q.w, i = tooth.x, side = tooth.w, lv = tooth.z, seed = i + crown * 17.0; lit = normal.x;
    float e = i + (side > 0.5 ? 1.0 : 0.0), ph = h1(seed) * 6.2832, k = fract(t * w.x * mix(0.8, 1.25, h1(seed + 3.0)) + h1(seed + 7.0)), grow = mix(0.62, 1.0, h1(seed + 1.0)) * (k < 0.72 ? mix(0.55, 1.0, smoothstep(0.0, 0.72, k)) : mix(1.0, 0.55, smoothstep(0.72, 1.0, k)));
    float valley = q.z * (0.8 + 0.4 * h1(mod(e, n) + crown * 5.0) + 0.16 * sin(t * 7.0 + mod(e, n) * 2.3)), top = q.z + (q.y - q.z) * grow, y = lv < 0.5 ? 0.0 : lv < 1.5 ? (abs(side) > 0.5 ? valley : mix(valley, top, 0.25)) : lv < 2.5 ? mix(q.z, top, 0.36) : lv < 3.5 ? mix(q.z, top, 0.72) : top;
    float half1 = lv < 1.5 ? 0.5 : lv < 2.5 ? 0.33 : lv < 3.5 ? 0.17 : 0.0, lean = (mod(crown, 2.0) < 0.5 ? 1.0 : -1.0) * mix(0.35, 1.0, h1(seed + 9.0)) * (lv < 1.5 ? 0.0 : lv < 2.5 ? 0.12 : lv < 3.5 ? 0.16 : 0.4) + (lv < 1.5 ? 0.0 : (lv - 1.0) * 0.13 * sin(t * 5.0 + ph - lv)), a = (i + 0.5 + side * half1 + lean) / n * 6.2832 + crown * 0.7, out1 = (abs(side) < 0.5 ? 1.0 : 0.93) * (lv < 0.5 ? 1.0 : lv < 1.5 ? 1.06 + 0.08 * sin(t * 9.0 + ph) : lv < 2.5 ? w.y * 1.14 : lv < 3.5 ? w.y * 0.94 : w.y * 0.66);
    float rr = q.x * out1; vec2 way = vec2(sin(t * 2.6 + y * 1.4), cos(t * 2.1 + y * 1.4)) * 0.07 * y; up = y / q.y; float yy = y + w.z; if (lv < -0.5) { rr = 0.0; yy -= w.w; } else if (lv < 0.5 && w.w > 0.0) { rr *= 0.72; yy -= w.w * 0.62; } gl_Position = projectionMatrix * modelViewMatrix * vec4(sin(a) * rr + way.x, yy, cos(a) * rr + way.y, 1.0); }`;
const FOLD_F = `precision highp float; varying float up, lit; flat varying int id; uniform vec3 C[12]; void main() { float a = 1.0, add = 0.0; vec3 c = lit > 0.5 ? C[id * 3] : C[id * 3 + 1]; c = mix(C[id * 3 + 2], c, smoothstep(0.0, 0.3, up)); ${OUT} }`;
// boil: a flame shape inside another, both covered in clouds of heat that stream upward and tear open where they cool
const SHAPE = `float shape(float y, float foot) { float f = min(y / foot, 1.0); return sqrt(max(0.0, 1.0 - (1.0 - f) * (1.0 - f))) * pow(max(1.0 - max(0.0, y - foot) / (1.0 - foot), 0.0), 0.8); }`;
const BOIL_V = `uniform float T, fps, R, H, foot, y0; varying vec3 nrm, eye; varying vec2 u, under; flat varying int id; ${SHAPE}
  void main() { ${STEP} id = gl_InstanceID; float s = id == 0 ? 0.64 : 1.0, y = uv.y, a = uv.x * 6.2832; u = uv;
    float rr = R * s * shape(y, foot) * (1.0 + 0.1 * sin(y * 8.0 - t * 9.0) * smoothstep(0.05, 0.3, y) + 0.2 * sin(a * 3.0 + y * 6.0 - t * 5.0) * smoothstep(0.1, 0.5, y)), tall = H * mix(0.72, 1.0, s) * (1.0 + 0.07 * sin(t * 8.0) + 0.05 * sin(t * 13.3 + 1.0));
    vec2 way = vec2(sin(t * 3.6 - y * 4.0), cos(t * 3.1 - y * 4.0)) * 0.4 * R * y * y; vec4 g = modelMatrix * vec4(sin(a) * rr + way.x, y0 + (1.0 - s) * 0.06 + y * tall, cos(a) * rr + way.y, 1.0);
    under = vec2(sin(a), cos(a)) * rr; nrm = normalize(mat3(modelMatrix) * vec3(sin(a), 0.3, cos(a))); eye = cameraPosition - g.xyz; gl_Position = projectionMatrix * viewMatrix * g; }`;
const BOIL_F = `precision highp float; varying vec3 nrm, eye; varying vec2 u, under; flat varying int id; uniform sampler2D N; uniform float T, fps, foot; uniform vec3 C[4];
  void main() { ${STEP} float a = 1.0, add = 0.0, y = u.y, k = float(id) * 0.37, face = abs(dot(normalize(nrm), normalize(eye))); vec2 w = texture2D(N, vec2(u.x + k, y * 0.4 - t * 0.25)).rg - 0.5;
    float n = texture2D(N, vec2(u.x * 2.0 + k + w.x * 0.22, y * 0.62 - t * 0.62 + w.y * 0.16)).r * 0.68 + texture2D(N, vec2(u.x * 2.0 - k + w.y * 0.2, y * 0.9 - t * 1.0)).g * 0.32; n = mix(texture2D(N, under * 0.6 + vec2(0.0, t * 0.12)).r, n, smoothstep(foot * 0.25, foot, y)); float heat = 1.04 - y * 1.22 + (n - 0.5) * (1.0 + y * 1.3) + (id == 0 ? 0.4 : -0.1 + 0.16 * face);
    if (heat < 0.2) discard; vec3 c = mix(C[0], C[1], smoothstep(0.26, 0.34, heat)); c = mix(c, C[2], smoothstep(0.52, 0.64, heat)); c = mix(c, C[3], smoothstep(0.92, 1.08, heat)); if (!gl_FrontFacing) c = mix(c, C[1], 0.4); ${OUT} }`;
// tongues: a few round tapering tongues that wave as they rise. Drawn once for each colour, the brighter ones smaller and nearer the eye, so they melt into one fire
const TONGUE_V = `attribute vec4 spot; attribute vec4 lobe; uniform float T, fps, R, H, S, y0, foot, pull, seat; flat varying int id; float h1(float n) { return fract(sin(n * 91.7 + 2.3) * 4375.85); } ${SHAPE}
  void main() { ${STEP} t += spot.w; id = int(lobe.w + 0.5); float i = lobe.x, lv = lobe.w, y = uv.y, a = uv.x * 6.2832, ph = h1(i + 1.0) * 6.2832, mid = i < 0.5 ? 0.0 : 1.0, c = lobe.y * 6.2832;
    float beat = 0.5 + 0.5 * sin(t * (3.4 + h1(i) * 2.2) + ph), tall = H * mix(1.0, mix(0.42, 0.78, h1(i + 5.0)), mid) * mix(0.74, 1.06, beat) * (1.0 - 0.27 * lv), wide = S * mix(1.0, 0.66, mid) * (1.0 - 0.25 * lv);
    float yy = y * tall, wave = smoothstep(0.1, 1.0, y * (1.0 - 0.27 * lv)); float rr = wide * shape(y, foot) * (1.0 + 0.12 * sin(yy * 7.0 - t * 9.0 + ph) * smoothstep(0.1, 0.4, y)); vec2 o = vec2(sin(c), cos(c)) * R * mid * (1.0 + 0.35 * wave) + vec2(sin(yy * 4.2 - t * 6.5 + ph), cos(yy * 3.7 - t * 5.6 + ph)) * 0.17 * wave * S * 2.6;
    vec4 g = modelMatrix * vec4(vec3(spot.x, 0.0, spot.y) + vec3(sin(a) * rr + o.x, y0 + (0.05 + 0.75 * seat) * lv + yy, cos(a) * rr + o.y) * spot.z, 1.0); gl_Position = projectionMatrix * viewMatrix * g; vec4 near = projectionMatrix * viewMatrix * vec4(g.xyz + normalize(cameraPosition - g.xyz) * lv * pull * max(THROWN, smoothstep(-0.5, -0.1, dot(normalize(cameraPosition - g.xyz), normalize(mat3(modelMatrix)[1])))) * SEAT(yy) * spot.z * length(mat3(modelMatrix)[0]), 1.0); gl_Position.z = near.z / near.w * gl_Position.w; }`;
const TONGUE_F = `precision highp float; flat varying int id; uniform vec3 C[4]; void main() { float a = 1.0, add = 0.0; vec3 c = C[id]; ${OUT} }`;
// flakes: the whole fire is a swarm of small solid flakes that stream up inside a flame shape, cooling through four flat colours
const FLAKE_V = `attribute vec4 lobe; uniform float T, fps, R, H, S, y0, foot; varying float heat, lit; float h1(float n) { return fract(sin(n * 91.7 + 2.3) * 4375.85); } ${SHAPE}
  void main() { ${STEP} float life = t * mix(0.8, 1.25, lobe.y) + lobe.x, k = fract(life), go = floor(life), out1 = sqrt(h1(lobe.z + go * 1.3)), a = h1(lobe.z * 2.1 + go) * 6.2832 + k * 1.6, reach1 = mix(1.0, 0.5, out1), y = k * reach1;
    float w = shape(clamp(y * 1.02 + 0.03, 0.0, 1.0), foot), rr = R * w * out1; vec2 way = vec2(sin(t * 4.0 - y * 5.0), cos(t * 3.4 - y * 5.0)) * 0.42 * R * y * y; vec3 o = vec3(sin(a) * rr + way.x, y0 + y * H, cos(a) * rr + way.y);
    float size = S * mix(0.75, 1.25, h1(lobe.z * 5.0)) * smoothstep(0.0, 0.12, k) * pow(1.0 - k, 0.55); heat = 1.08 - y * 1.05 - 0.42 * out1 * out1 * smoothstep(0.0, 0.25, k); vec3 p = position; p.y *= mix(1.5, 2.6, k); float q = 0.5 * sin(t * 3.0 + lobe.z) - (sin(a) * way.x) * 2.0, turn = a + t * 2.0;
    p.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p.xz; p.xy = mat2(cos(q), sin(q), -sin(q), cos(q)) * p.xy; lit = normal.x * cos(turn) - normal.z * sin(turn);
    vec4 g = modelMatrix * vec4(o + p * size, 1.0); gl_Position = projectionMatrix * viewMatrix * g; vec4 near = projectionMatrix * viewMatrix * vec4(g.xyz + normalize(cameraPosition - g.xyz) * clamp(heat, 0.0, 1.0) * 0.7, 1.0); gl_Position.z = near.z / near.w * gl_Position.w; }`;
const FLAKE_F = `precision highp float; varying float heat, lit; uniform vec3 C[4]; void main() { float a = 1.0, add = 0.0; vec3 c = heat > 0.74 ? C[3] : heat > 0.5 ? C[2] : heat > 0.24 ? C[1] : C[0]; c *= lit > 0.0 ? 1.0 : 0.88; ${OUT} }`;
// The next three wear their character on the flame itself
// plates: a flame with a skin of cooling plates, packed close at the foot. They climb, shrink and redden, and the heat shows through the gaps
const SPIRE = `uniform float blunt; float beat; float spire(float y) { float f = min(y / foot, 1.0); return R * sqrt(max(0.0, 1.0 - (1.0 - f) * (1.0 - f) * blunt)) * (0.75 * pow(max(1.0 - y, 0.0), 0.9) + 0.25 * pow(max(1.0 - y, 0.0), 3.0)) * (1.0 + 0.1 * sin(y * 11.0 - beat)); }
  vec2 drift(float y, float t) { return vec2(sin(t * 3.2 - y * 4.0), cos(t * 2.7 - y * 4.0)) * 0.3 * R * y * y; }`;
const PLATE_V = `attribute float i; uniform float T, fps, R, H, S, y0, foot, N1; varying float cool; flat varying float tone; varying float rim; float h1(float n) { return fract(sin(n * 91.7 + 2.3) * 4375.85); } ${SPIRE}
  void main() { ${STEP} beat = t * 8.0; float s = t * N1 * 0.16, id = mod(i - floor(s), 997.0), y = (i + fract(s)) / N1, a = id * 2.39996, r0 = spire(y); float loose = smoothstep(0.55, 0.95, y);
    float size = S * sqrt(6.2832 * max(r0, 0.3 * R * (1.0 - y)) * H / N1) * mix(1.0, 0.42, smoothstep(0.12, 0.6, y)) * smoothstep(-0.02, 0.07, y) * smoothstep(1.0, 0.9, y), c = position.x + (h1(id + 3.0) - 0.5) * 0.45 + loose * sin(t * 3.0 + id) * 0.7, edge = position.y * (0.78 + 0.44 * h1(id * 1.7 + position.x));
    float dx = sin(c) * edge * size, y1 = clamp(y + cos(c) * edge * 1.12 * size / H, 0.0, 1.0), r1 = spire(y1), a1 = a + clamp(dx / max(r1, 0.12), -1.2, 1.2); vec2 w1 = drift(y1, t); // each corner lies on the flame, so the plate bends round it
    r1 += position.z * size * 0.5 + 0.015 + loose * 0.03; vec3 g = vec3(sin(a1) * r1 + w1.x, y0 + y1 * H, cos(a1) * r1 + w1.y); cool = y; rim = position.z > 0.01 ? 0.0 : 1.0; tone = h1(id * 3.3); gl_Position = projectionMatrix * modelViewMatrix * vec4(g, 1.0); }`;
const PLATE_F = `precision highp float; varying float cool, rim; flat varying float tone; uniform vec3 C[4], E; void main() { float a = 1.0, add = 0.0, h = cool + (tone - 0.5) * 0.16; vec3 c = h < 0.26 ? C[0] : h < 0.42 ? C[1] : h < 0.6 ? C[2] : C[3]; if (rim > 0.3) c = h < 0.42 ? E : mix(c, C[3], 0.5); ${OUT} }`;
const CORE_V = `uniform float T, fps, R, H, y0, foot; varying float up; varying vec3 pos; ${SPIRE}
  void main() { ${STEP} beat = t * 8.0; float a = uv.x * 6.2832, y = uv.y, r = spire(y) * (0.94 + 0.07 * sin(a * 3.0 + y * 9.0 - t * 8.0)); vec2 w = drift(y, t); up = y; pos = vec3(sin(a) * r + w.x, y0 + y * H, cos(a) * r + w.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0); }`;
const CORE_F = `precision highp float; varying float up; varying vec3 pos; uniform float T; uniform vec3 C[4]; void main() { float a = 1.0, add = 0.0, h = up + 0.05 * sin(atan(pos.x, pos.z) * 4.0 + T * 5.0); vec3 c = h < 0.24 ? C[3] : h < 0.42 ? C[2] : h < 0.66 ? C[1] : C[0]; ${OUT} }`;
// puffs: round billows that roll off the shoulders of a flame, swell, then shrink and cool as they trail away. Drawn once dark, once bright and nearer the eye
const PUFF_V = `attribute vec4 spot; attribute vec2 lobe; uniform float T, fps, R, H, S, y0, seat; flat varying float k, lay; varying vec3 nrm, eye; float h1(float n) { return fract(sin(n * 91.7 + 2.3) * 4375.85); }
  void main() { ${STEP} t += spot.w; float s = t * RATE, id = mod(lobe.x - floor(s), 997.0); lay = lobe.y; k = (lobe.x + fract(s)) / COUNT; float a = id * 2.39996, e = 1.0 - (1.0 - k) * (1.0 - k) * 0.35 - 0.65 * (1.0 - k);
    float out1 = R * mix(mix(0.75, 1.0, CONE), 0.12 * (1.0 - CONE), mix(k, sqrt(max(k, 0.0)), 0.35 * CONE)) * mix(0.75, 1.15, h1(id)), size = S * mix(0.7, 1.15, h1(id + 5.0)) * smoothstep(-0.1, mix(0.22, 0.06, CONE), k) * pow(max(1.0 - k, 0.0), mix(0.62, 0.95, CONE)) * (1.0 + 0.2 * CONE) * (1.0 - 0.3 * lay); vec2 way = vec2(sin(t * 3.4 - k * 5.0), cos(t * 2.9 - k * 5.0)) * 0.3 * R * k;
    vec3 o = vec3(sin(a) * out1 + way.x, y0 + 0.12 * H + e * 0.88 * H, cos(a) * out1 + way.y); vec3 p = position * size * vec3(1.0, 1.12, 1.0); vec4 g = modelMatrix * vec4(vec3(spot.x, 0.0, spot.y) + (o + p) * spot.z, 1.0); g.xyz -= normalize(mat3(modelMatrix)[1]) * size * 0.16 * lay * spot.z;
    nrm = mat3(modelMatrix) * normal; eye = cameraPosition - g.xyz; gl_Position = projectionMatrix * viewMatrix * g; vec4 near = projectionMatrix * viewMatrix * vec4(g.xyz + normalize(eye) * (lay * 0.45 + (1.0 - k) * 0.12) * spot.z * PULL * max(THROWN, smoothstep(-0.5, -0.1, dot(normalize(eye), normalize(mat3(modelMatrix)[1])))) * SEAT(o.y - y0) * length(mat3(modelMatrix)[0]), 1.0); gl_Position.z = near.z / near.w * gl_Position.w; }`;
const PUFF_F = `precision highp float; flat varying float k, lay; varying vec3 nrm, eye; uniform vec3 C[4]; void main() { float a = 1.0, add = 0.0, h = k + (lay > 0.5 ? -0.24 : 0.0); vec3 c = h < 0.1 ? C[3] : h < 0.42 ? C[2] : h < 0.74 ? C[1] : C[0]; ${OUT} }`;
// sheets: a thick flame that surges up out of its own foot, sheet over sheet, each with a wavy lip. New ones are hot and low, old ones tall and red
const SHEET_V = `uniform float T, fps, R, H, y0, thrown; varying float lip, foot1; flat varying float young; varying vec3 pos, eye; float h1(float n) { return fract(sin(n * 91.7 + 2.3) * 4375.85); }
  vec2 bell(float s) { if (thrown > 0.5) { float a = min(s * 1.9, 1.0) * 1.75; return vec2(R * sin(a) * mix(1.0, 0.6, smoothstep(0.5, 1.1, s)), -R * cos(a) + max(0.0, s - 0.5) * H); } float f = min(s / 0.3, 1.0); return vec2(R * mix(0.86, 1.0, sqrt(f * (2.0 - f))) * (1.0 - 0.75 * smoothstep(0.1, 1.15, s)), H * s); }
  void main() { ${STEP} float n = SHEETS, s = t * 0.75 + float(gl_InstanceID) / n, k = fract(s), id = floor(s) + float(gl_InstanceID) * 7.0, a = uv.x * -6.2832, v = 1.0 - uv.y;
    float wave = sin(a * 4.0 + id * 2.4 + t * 0.8) * 0.75 + sin(a * 7.0 + id * 3.7 - t * 1.1) * 0.25, hem = mix(0.02, 1.15, thrown > 0.5 ? k : pow(k, 0.8)) + mix(wave * 0.17, (pow(0.5 + 0.5 * wave, 1.7) - 0.4) * mix(0.55, 0.7, k), 1.0 - thrown) * smoothstep(0.02, 0.22, k), q = v * hem; vec2 b = bell(q); float lay = (1.0 - k) * 0.15 + 0.015, fat = lay * mix(0.7, 1.0, thrown) + mix(0.022, 0.045, thrown) * smoothstep(0.55, 0.9, v) - mix(0.03, 0.05, thrown) * smoothstep(0.93, 1.0, v);
    young = k; fat *= smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.9, 1.0, k) * 0.5); float r = b.x * (1.0 + (0.08 * sin(a * 4.0 + b.y * 3.0 - t * 3.0) + 0.09 * sin(b.y * 6.0 - t * 7.0)) * (1.0 - thrown) * smoothstep(0.0, 0.3, q)) + fat * mix(1.0, smoothstep(0.0, 0.3, q), thrown); vec2 w = vec2(sin(t * 3.0 - b.y * 2.0), cos(t * 2.6 - b.y * 2.0)) * 0.05 * smoothstep(0.1, 1.0, b.y); lip = (1.0 - v) * hem; foot1 = q; vec3 p = vec3(sin(a) * r + w.x, y0 + b.y - thrown * fat * (1.0 - smoothstep(0.0, 0.3, q)), cos(a) * r + w.y);
    vec4 g = modelMatrix * vec4(p, 1.0); pos = g.xyz; eye = cameraPosition - g.xyz; gl_Position = projectionMatrix * viewMatrix * g; }`;
const SHEET_F = `precision highp float; varying float lip, foot1; flat varying float young; varying vec3 pos, eye; uniform vec3 C[4]; void main() { float a = 1.0, add = 0.0; float h = young + lip * 0.25; vec3 c = mix(C[2], C[1], smoothstep(0.42, 0.56, h)); c = mix(c, C[0], smoothstep(0.7, 0.84, h)); c = mix(C[3], c, smoothstep(0.02, 0.3, foot1)); if (lip < 0.045 * smoothstep(0.2, 0.45, young) * smoothstep(1.0, 0.7, foot1)) c = mix(C[3], C[2], 0.75); if (!gl_FrontFacing) c = C[0]; ${OUT} }`;
// veils: the same surging sheets, but soft and glowing: white-hot where you look straight into them, thin at the edges, melting away as they rise.
// Instance 0 is always the oldest, innermost one, so they lie over each other in the right order without writing depth
const VEIL_V = `attribute vec4 spot; attribute float layer; uniform float T, fps, R, H, y0, foot; varying float young, lip, up, side; varying vec2 at1; ${SHAPE}
  void main() { ${STEP} t += spot.w; float n = SHEETS, s = t * 0.7, k = (n - 1.0 - layer + fract(s)) / n, id = floor(s) + layer, a = uv.x * 6.2832, v = pow(uv.y, 1.5);
    float wave = sin(a * 3.0 + id * 2.4 + t * 0.8) * 0.75 + sin(a * 5.0 + id * 3.7 - t * 1.1) * 0.25, hem = clamp(mix(0.1, 0.92, pow(k, 0.85)) + (0.5 + 0.5 * wave - 0.5) * 0.42 * smoothstep(0.0, 0.25, k), 0.05, 0.98), q = v * hem; a += 1.1 * q * q + 0.22 * sin(q * 9.0 - t * 5.0 + id) * smoothstep(0.05, 0.4, q); // the licks lean and curl as they climb
    float r = R * shape(q, foot) * (1.0 + 0.07 * sin(a * 3.0 + q * 4.0 - t * 3.0) + 0.08 * sin(q * 8.0 - t * 7.0)) + (1.0 - k) * 0.06 * smoothstep(0.0, 0.1, q); vec2 w = vec2(sin(t * 3.0 - q * 3.4), cos(t * 2.6 - q * 3.4)) * 0.3 * R * q * q;
    vec4 g = modelMatrix * vec4(vec3(spot.x, 0.0, spot.y) + vec3(sin(a) * r + w.x, y0 + q * H, cos(a) * r + w.y) * spot.z, 1.0); at1 = vec2(uv.x * 2.0 + id * 0.37, q * 0.7 - t * 0.55); young = k; lip = hem - q; up = q; vec3 eye = normalize(cameraPosition - g.xyz), ax = normalize(mat3(modelMatrix)[1]), out1 = normalize(mat3(modelMatrix) * vec3(sin(a), 0.0, cos(a)));
    float e = 0.02, lo = max(q - e, 0.002), dr = R * (shape(min(q + e, 1.0), foot) - shape(lo, foot)) / (min(q + e, 1.0) - lo); side = dot(eye, normalize(out1 * H - ax * dr)); gl_Position = projectionMatrix * viewMatrix * g; }`;
const VEIL_F = `precision highp float; varying float young, lip, up, side; varying vec2 at1; uniform sampler2D N; uniform vec3 C[4]; void main() { float add = 0.12, s = clamp(side, 0.0, 1.0), n = texture2D(N, at1).r * 0.65 + texture2D(N, at1 * 2.1).g * 0.35 - 0.5, l = min(lip, lip + n * 0.3 * smoothstep(0.04, 0.3, up) - 0.02), heart = exp(-pow((up - 0.2) / 0.16, 2.0)) * smoothstep(0.45, 1.0, s), h = young * 0.75 + up * 0.55 + (1.0 - s) * 0.5 + 0.04 + n * 0.25 - heart * 0.42;
    vec3 c = mix(C[3], C[2], smoothstep(0.02, 0.3, h)); c = mix(c, C[1], smoothstep(0.3, 0.62, h)); c = mix(c, C[0], smoothstep(0.62, 1.0, h)); float edge = smoothstep(0.12, 0.0, l) * smoothstep(0.05, 0.25, young) * smoothstep(0.1, 0.6, s); c = mix(c, mix(C[3], C[2], smoothstep(0.0, 0.45, h * 0.8)), edge * 0.9);
    float a = smoothstep(0.02, 0.4, s) * smoothstep(0.0, mix(0.05, 0.12, young), l) * (1.0 - smoothstep(0.6, 1.0, young)) * (1.0 - smoothstep(0.5, 0.85, up)); if (a < 0.004) discard; ${OUT} }`;
// lean: the same look on a handheld budget. One look at the noise picture for each layer, and the colours are worked out at the corners, not for every dot
const LEAN_CARD_F = `precision highp float; varying vec2 u; flat varying float phase; flat varying int id; flat varying float dip; uniform sampler2D N; uniform float T, fps; uniform vec4 P1[4], P2[4], P3[4], P4[4]; uniform vec3 C[16];
  void main() { ${STEP} t += phase; vec4 a1 = P1[id], a2 = P2[id]; float y = u.y; if (y < 0.0) discard; float f = min(y / a2.y, 1.0), w = sqrt(f * (2.0 - f)) * pow(1.0 - max(0.0, y - a2.y) / (1.0 - a2.y), a2.x) * 0.74, x = u.x + sin(t * 4.0 - y * 5.0) * 0.14 * y * y; if (abs(x) > w + a1.w * 0.5) discard;
    float n = texture2D(N, vec2(x * a1.x, y * a1.y - t * a1.z)).r, d = w - abs(x) + (n - 0.5) * a1.w * min(y * 2.5, 1.0) - y * P4[id].x * (1.0 - n) - 0.5 * y * y * y * y * y, a = clamp(d / a2.z, 0.0, 1.0), add = P3[id].z, h = clamp(d * 1.35 * (1.25 - y), 0.0, 1.0); if (a < 0.01) discard;
    vec3 c = h < 0.45 ? mix(C[id * 4], C[id * 4 + 1], h / 0.45) : mix(C[id * 4 + 1], C[id * 4 + 2], (h - 0.45) / 0.55); ${OUT} }`;
const LEAN_VEIL_V = (src) => src.replace('varying float young, lip, up, side;', 'uniform vec3 C[4]; varying vec3 tint, hot; varying float young, lip, up, side;').replace(/}$/, `float s1 = clamp(side, 0.0, 1.0), heart = exp(-pow((q - 0.2) / 0.16, 2.0)) * smoothstep(0.45, 1.0, s1), h = k * 0.75 + q * 0.55 + (1.0 - s1) * 0.5 + 0.04 - heart * 0.42; tint = mix(C[3], C[2], smoothstep(0.02, 0.3, h)); tint = mix(tint, C[1], smoothstep(0.3, 0.62, h)); tint = mix(tint, C[0], smoothstep(0.62, 1.0, h));
    hot = mix(tint, mix(C[3], C[2], smoothstep(0.0, 0.45, h * 0.8)), 0.9 * smoothstep(0.05, 0.25, k) * smoothstep(0.1, 0.6, s1)); side = smoothstep(0.02, 0.4, s1) * (1.0 - smoothstep(0.6, 1.0, k)); }`);
const LEAN_VEIL_F = `precision highp float; varying vec3 tint, hot; varying float young, lip, up, side; varying vec2 at1; uniform sampler2D N; void main() { float add = 0.12, n = texture2D(N, at1).r - 0.5, l = min(lip, lip + n * 0.26 * min(up * 3.5, 1.0) - 0.02), a = side * clamp(l * 14.0, 0.0, 1.0) * clamp((0.72 - up) * 4.0, 0.0, 1.0); if (a < 0.01) discard; vec3 c = mix(tint, hot, clamp(1.0 - l * 8.0, 0.0, 1.0)) * (1.0 + n * 0.16); ${OUT} }`;
const uni = (o) => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }])), V4 = (a) => new THREE.Vector4(...a);
const reach = (g, r) => { g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, r * 0.6, 0), r); g.boundingBox = new THREE.Box3(new THREE.Vector3(-r * 0.4, 0, -r * 0.4), new THREE.Vector3(r * 0.4, r * 1.1, r * 0.4)); return g; };
const mesh = (name, g, m, order) => { const o = new THREE.Mesh(g, m); o.name = name; o.renderOrder = order; o.castShadow = o.receiveShadow = false; o.userData.noBatch = true; m.userData.rim = 0; m.userData.noBatch = true; m.toneMapped = false; return o; };

// the inner colours are drawn in front of the outer ones, except from below, where they would show through what they stand on (a thrown fire stands on nothing). A fire that comes out of something says how high that is (seat), so that below it nothing is drawn through the rim
const SEAT = ({ seat, thrown }) => ({ THROWN: thrown ? '1.0' : '0.0', 'SEAT(h)': seat ? 'smoothstep(seat, seat * 1.6, h)' : '1.0' });
const ONE = [[0, 0, 1, 0]]; // one flame, at the foot of the group. More: [x, z, size, seconds ahead]
function cardMesh(list, fps, r, spots = ONE) {
  const pos = [], id = [], idx = [], at = [], four = (f) => [0, 1, 2, 3].map((i) => V4(f({ w: 0.6, h: 1.4, y: 0, push: 0, fx: 0.5, fy: 0.5, rise: 0.9, amp: 0.5, taper: 0.9, foot: 0.2, soft: 0.05, sway: 0.4, seed: i * 0.31, alpha: 1, add: 0, blur: 0.03, erode: 0.2, cool: 0.5, mottle: 0, lean: 0, arc: 0, near: 0.35, ...(list[i] || {}) })));
  spots.forEach((sp, k) => list.forEach((_, i) => { for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(x, y, 0); id.push(i); at.push(...sp); } const v = (k * list.length + i) * 4; idx.push(v, v + 1, v + 2, v, v + 2, v + 3); }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('card', new THREE.Float32BufferAttribute(id, 1)); g.setAttribute('spot', new THREE.Float32BufferAttribute(at, 4)); g.setIndex(idx);
  return mesh('cards', reach(g, r), new THREE.ShaderMaterial({ ...BLEND, vertexShader: CARD_V, fragmentShader: list[0].lean ? LEAN_CARD_F : CARD_F, uniforms: uni({ N: noise(), T: 0, fps,
    P0: four((c) => [c.w, c.h, c.y, c.push]), P1: four((c) => [c.fx, c.fy, c.rise, c.amp]), P2: four((c) => [c.taper, c.foot, c.soft, c.sway]), P3: four((c) => [c.seed, c.alpha, c.add, c.blur]), P4: four((c) => [c.erode, c.cool, c.mottle, c.lean]), P5: four((c) => [c.arc, c.near, c.stands || 0, c.thrown ? 1 : 0]), C: [0, 1, 2, 3].flatMap((i) => FOUR((list[i] || list[0]).colours)) }) }), 2);
}
function bitMesh(name, list, fps, r, order, hollow = 0) {
  const n = list.reduce((s, b) => s + (b.n || 1), 0), g = new THREE.InstancedBufferGeometry(), grp = new Float32Array(n), rnd = new Float32Array(n * 3); let v = 0;
  list.forEach((b, q) => { for (let i = 0; i < (b.n || 1); i++, v++) { grp[v] = q; rnd[v * 3] = i / (b.n || 1); rnd[v * 3 + 1] = hash(v * 3.7 + q); rnd[v * 3 + 2] = (i * 0.618 + q * 0.2) % 1; } });
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('grp', new THREE.InstancedBufferAttribute(grp, 1)); g.setAttribute('rnd', new THREE.InstancedBufferAttribute(rnd, 3)); g.instanceCount = n;
  const L = list.map((b) => ({ life: 99, alpha: 1, add: 0, in: 0, out: 0.2, y0: 0, y1: 1, s0: 0.1, s1: 0.1, vary: 0.3, long: 1, fall: 0, push: 0, ease: 1, spin: 0, ...b })), def = { GROUPS: L.length };
  return mesh(name, reach(g, r), new THREE.ShaderMaterial({ ...BLEND, defines: def, vertexShader: BIT_V, fragmentShader: BIT_F, uniforms: uni({ N: noise(), T: 0, fps, hollow, pulse: 1, B0: L.map((b) => V4([KIND[b.kind], b.life, b.alpha, b.add])), B1: L.map((b) => V4([b.in, b.out, b.y0, b.y1])), B2: L.map((b) => V4([b.s0, b.s1, b.vary, b.long])), B3: L.map((b) => V4([b.fall, b.push, b.ease, b.spin])), C: L.flatMap((b) => [0, 1, 2].map((i) => col(b.colours[Math.min(i, b.colours.length - 1)]))) }) }), order);
}
const buffer = (attrs, n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); for (const [k, [a, size]] of Object.entries(attrs)) g.setAttribute(k, new THREE.Float32BufferAttribute(a, size)); return g; };
function foldMesh(list, fps, r, tail) {
  const tooth = [], crown = [], nor = [], L = [0, 1, 2, 3].map((i) => list[i] || list[0]); // each face has its own corners, so its shade is flat
  list.forEach((c, q) => { for (let i = 0; i < c.n; i++) for (const s of [-1, 1]) { const O = (lv) => [i, 0, lv, s], M = (lv) => [i, 0, lv, 0], tri = [O(-1), M(0), O(0), O(0), M(0), M(1), O(0), M(1), O(1), O(1), M(1), M(2), O(1), M(2), O(2), O(2), M(2), M(3), O(2), M(3), O(3), O(3), M(3), M(4)]; for (const v of tri) { tooth.push(...v); crown.push(q); nor.push(s < 0 ? 1 : 0, 0, 0); } } });
  return mesh('folds', reach(buffer({ tooth: [tooth, 4], crown: [crown, 1], normal: [nor, 3] }, crown.length), r), new THREE.ShaderMaterial({ ...SOLID, vertexShader: FOLD_V, fragmentShader: FOLD_F, uniforms: uni({ T: 0, fps, Q: L.map((c) => V4([c.r, c.h, c.valley, c.n])), W: L.map((c) => V4([c.beat ?? 1.4, c.close ?? 0.8, c.y ?? 0, tail || 0])), C: L.flatMap((c) => c.colours.map(col)) }) }), 0);
}
const grid = (around, up, count) => { const p = new THREE.PlaneGeometry(1, 1, around, up), g = new THREE.InstancedBufferGeometry(); g.setIndex(p.index); g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv); g.instanceCount = count; return g; };
function boilMesh(d, fps, r) { return mesh('boil', reach(grid(24, 14, 2), r), new THREE.ShaderMaterial({ ...SOLID, vertexShader: BOIL_V, fragmentShader: BOIL_F, uniforms: uni({ N: noise(), T: 0, fps, R: d.r, H: d.h, foot: d.foot ?? 0.2, y0: d.y || 0, C: FOUR(d.colours) }) }), 0); }
// the per-instance numbers of one flame, repeated for every spot
const perSpot = (g, one, size, spots, name) => { const n = one.length / size, a = [], b = []; for (const sp of spots) for (let i = 0; i < n; i++) { a.push(...one.slice(i * size, i * size + size)); b.push(...sp); } g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(a), size)); g.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(b), 4)); g.instanceCount = n * spots.length; return g; };
function tongueMesh(d, fps, r, spots = ONE) {
  const g = grid(d.around || 10, d.up || 12, d.n * d.colours.length), at = []; d.colours.forEach((_, l) => { for (let i = 0; i < d.n; i++) at.push(i, (i * 0.382) % 1, 0, l); }); perSpot(g, at, 4, spots, 'lobe');
  return mesh('tongues', reach(g, r), new THREE.ShaderMaterial({ ...SOLID, defines: SEAT(d), vertexShader: TONGUE_V, fragmentShader: TONGUE_F, uniforms: uni({ T: 0, fps, pull: d.pull ?? 0.6, seat: d.seat || 0, R: d.r, H: d.h, S: d.s, foot: d.foot ?? 0.2, y0: d.y || 0, C: FOUR(d.colours) }) }), 0);
}
function flakeMesh(b, fps, r) {
  const src = new THREE.OctahedronGeometry(1, 0), g = new THREE.InstancedBufferGeometry(), at = []; g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal); for (let i = 0; i < b.n; i++) at.push(i / b.n, hash(i * 3.1), i * 1.37, 0);
  g.setAttribute('lobe', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.instanceCount = b.n; return mesh('flakes', reach(g, r), new THREE.ShaderMaterial({ vertexShader: FLAKE_V, fragmentShader: FLAKE_F, uniforms: uni({ T: 0, fps, R: b.r, H: b.h, S: b.s, foot: b.foot ?? 0.2, y0: b.y || 0, C: FOUR(b.colours) }) }), 0);
}
function plateMesh(b, fps, r) {
  const g = new THREE.InstancedBufferGeometry(), p = [], A = [0, 1.05, 2.45, 3.8, 5.2], D = [2.0, 0.92, 1.05, 1.1, 0.9], P = (j, e, z) => p.push(A[j], D[j] * e, z); // a shard with its point up and a sloping edge. Corner: angle, distance out, height
  for (let j = 0; j < 5; j++) { const m = (j + 1) % 5; P(0, 0, 0.42); P(m, 0.78, 0.36); P(j, 0.78, 0.36); P(j, 0.78, 0.36); P(m, 0.78, 0.36); P(j, 1, 0); P(m, 0.78, 0.36); P(m, 1, 0); P(j, 1, 0); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('i', new THREE.InstancedBufferAttribute(Float32Array.from({ length: b.n }, (_, i) => i), 1)); g.instanceCount = b.n; const u = { T: 0, fps, R: b.r, H: b.h, S: b.s, N1: b.n, foot: b.foot ?? 0.1, y0: b.y || 0, blunt: b.blunt ?? 0.75 };
  return [mesh('core', reach(grid(12, 10, 1), r), new THREE.ShaderMaterial({ ...SOLID, vertexShader: CORE_V, fragmentShader: CORE_F, uniforms: uni({ ...u, C: FOUR(b.heat) }) }), 0), mesh('plates', reach(g, r), new THREE.ShaderMaterial({ ...SOLID, vertexShader: PLATE_V, fragmentShader: PLATE_F, uniforms: uni({ ...u, C: FOUR(b.colours), E: col(b.edge) }) }), 0)];
}
function puffMesh(b, fps, r, spots = ONE) {
  const src = new THREE.SphereGeometry(1, 7, 5).toNonIndexed(), g = new THREE.InstancedBufferGeometry(), at = []; g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal); for (let l = 0; l < 2; l++) for (let i = 0; i < b.n; i++) at.push(i, l);
  perSpot(g, at, 2, spots, 'lobe'); const m = new THREE.ShaderMaterial({ defines: { ...SEAT(b), COUNT: b.n.toFixed(1), RATE: (b.rate ?? 14).toFixed(1), PULL: (b.pull ?? 1).toFixed(3), CONE: (b.cone || 0).toFixed(2) }, vertexShader: PUFF_V, fragmentShader: PUFF_F, uniforms: uni({ T: 0, fps, seat: b.seat || 0, R: b.r, H: b.h, S: b.s, y0: b.y || 0, C: FOUR(b.colours) }) }); return mesh('puffs', reach(g, r), m, 0);
}
function sheetMesh(b, fps, r) { return mesh('sheets', reach(grid(28, 8, b.n), r), new THREE.ShaderMaterial({ ...SOLID, defines: { SHEETS: b.n.toFixed(1) }, vertexShader: SHEET_V, fragmentShader: SHEET_F, uniforms: uni({ T: 0, fps, R: b.r, H: b.h, y0: b.y || 0, thrown: b.thrown ? 1 : 0, C: FOUR(b.colours) }) }), 0); }
function veilMesh(b, fps, r, spots = ONE) { return mesh('veils', reach(perSpot(grid(b.around || 32, b.up || 7, b.n), Array.from({ length: b.n }, (_, i) => i), 1, spots, 'layer'), r), new THREE.ShaderMaterial({ ...BLEND, side: THREE.FrontSide, defines: { SHEETS: b.n.toFixed(1) }, vertexShader: b.lean ? LEAN_VEIL_V(VEIL_V) : VEIL_V, fragmentShader: b.lean ? LEAN_VEIL_F : VEIL_F, uniforms: uni({ N: noise(), T: 0, fps, R: b.r, H: b.h, y0: b.y || 0, foot: b.foot ?? 0.25, C: FOUR(b.colours) }) }), 2.5); }
// flames that share a draw are drawn far to near, whichever way they are looked at. Only the order of the feet changes, and only when it must
const foot3 = new THREE.Vector3(), eye3 = new THREE.Vector3();
function farFirst(o, spots) {
  let now = spots.map((_, i) => i).join(); const a = o.geometry.attributes.spot, each = a.count / spots.length;
  o.onBeforeRender = (_r, _s, cam) => { o.worldToLocal(eye3.setFromMatrixPosition(cam.matrixWorld)); const list = spots.map((s, i) => [foot3.set(s[0], 0, s[1]).distanceToSquared(eye3), i]).sort((x, y) => y[0] - x[0]).map((x) => x[1]), key = list.join(); if (key === now) return;
    now = key; list.forEach((k, i) => { for (let j = 0; j < each; j++) a.setXYZW(i * each + j, ...spots[k]); }); a.needsUpdate = true; };
}
export function makeBlaze(q, { light = true } = {}) {
  const g = new THREE.Group(), fps = q.fps || 0, r = q.reach || 2, back = (q.bits || []).filter((b) => b.back ?? ['pool', 'ripple', 'glow'].includes(b.kind)), front = (q.bits || []).filter((b) => !back.includes(b)); g.name = 'blaze'; g.userData.blaze = q;
  if (q.folds) g.add(foldMesh(q.folds, fps, r, q.tail)); if (q.boil) g.add(boilMesh(q.boil, fps, r)); if (q.tongues) g.add(tongueMesh({ ...q.tongues, thrown: q.thrown }, fps, r, q.at)); if (q.flakes) g.add(flakeMesh(q.flakes, fps, r)); if (q.plates) g.add(...plateMesh(q.plates, fps, r)); if (q.puffs) g.add(puffMesh({ ...q.puffs, thrown: q.thrown }, fps, r, q.at)); if (q.sheets) g.add(sheetMesh(q.sheets, fps, r)); if (back.length) g.add(bitMesh('behind', back, fps, r, 1, 0)); if (q.cards) g.add(cardMesh(q.cards.map((c) => ({ ...c, thrown: q.thrown })), fps, r, q.at)); if (q.veils) g.add(veilMesh(q.veils, fps, r, q.at)); if (front.length) g.add(bitMesh('front', front, fps, r, 3));
  if (light && q.light) { const l = new THREE.PointLight(q.light.colour, q.light.power, q.light.reach, 1.6); l.name = 'lamp'; l.position.y = q.light.y ?? 0.8; g.add(l); }
  if (q.at?.length > 1) for (const o of g.children) if (o.name === 'cards' || o.name === 'veils') farFirst(o, q.at);
  runBlaze(g, 0.6); return g;
}
export function runBlaze(g, t) {
  const q = g.userData.blaze, s = q.fps ? Math.floor(t * q.fps + 0.01) / q.fps : t, pulse = 1 + 0.09 * Math.sin(s * 11.3) + 0.07 * Math.sin(s * 17.9 + 1) + 0.05 * Math.sin(s * 5.1);
  for (const o of g.children) { if (o.isLight) o.intensity = q.light.power * pulse; else { const u = o.material.uniforms; u.T.value = t; if (u.pulse) u.pulse.value = pulse; } }
}
