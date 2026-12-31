// How the successor's water looks: one material for every body of water, whatever its shape, the same on its top, its sides and round its corners.
//
//   bodyMaterials(kind, { tones, swell, flow, thick, clear }) -> { front, back }     kind: 'solid' (solid.js) | 'skin' (balls, tubes) | 'sea' (a top without an end)
//   setBed(material, bedMap)          what lies under and around it (bed.js). Without one it stands free in the air
//   waterMesh(geometry, material, order)
//   beforeFrame(renderer, camera)     App calls this just before the picture is drawn: how far it is through each body in sight
//
// It is built as Mario Galaxy 2 built its water, from a few cheap layers that slide over each other:
//   1 two copies of one wave picture, at two sizes, slide different ways. Together they never repeat, and they tilt the surface,
//   2 which bends a reflection of the sky, so that soft light and dark shapes wander over it, and a highlight of the sun,
//   3 and bends what is seen through it. How much water that is gives the colour: clear where it is thin, blue where it is thick.
// All of it goes by the place in the world and the way the surface faces, on all sides alike (three flat projections, blended), so a new shape needs no drawing.
import * as THREE from 'three';
import { shared } from '../gfx/materials.js';

const SIZE = 512, fr = (v) => v - Math.floor(v);
const rnd = (a, b, s) => fr(Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453);
// One tiling picture. RG: slope of the waves. B: how much light the waves gather some way below them, soft. A: lather, rounded blobs of two sizes
let picture;
function waves() {
  if (picture) return picture;
  const N = SIZE, h = new Float32Array(N * N), line = (k, p) => Float32Array.from({ length: N }, (_, i) => ((i * k) / N) * Math.PI * 2 + p);
  for (let n = 0; n < 34; n++) { // waves of every direction that fit the tile, the longer the higher
    const a = rnd(n, 1, 1) * Math.PI * 2, f = 2 + 9 * rnd(n, 2, 1) ** 1.5, x = Math.round(Math.cos(a) * f), y = Math.round(Math.sin(a) * f), l = Math.hypot(x, y); if (l < 1) continue;
    const X = line(x, rnd(n, 3, 1) * 6.283), Y = line(y, 0), A = 0.62 / l ** 1.25, sx = X.map(Math.sin), cx = X.map(Math.cos), sy = Y.map(Math.sin), cy = Y.map(Math.cos);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] += (sx[i] * cy[j] + cx[i] * sy[j]) * A;
  }
  for (let i = 0; i < h.length; i++) h[i] = Math.exp(h[i] * 1.25); // rounded crests, wide flat troughs
  const at = (i, j) => h[(j & (N - 1)) * N + (i & (N - 1))], S = new Float32Array(N * N * 2), lit = new Float32Array(N * N); let top = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 2; S[o] = at(i + 1, j) - at(i - 1, j); S[o + 1] = at(i, j + 1) - at(i, j - 1); top = Math.max(top, Math.abs(S[o]), Math.abs(S[o + 1])); }
  // light: every ray is bent by the slope it meets and lands a little further on; where many land it is bright. Then blurred, for light under water has no hard lines
  const far = 300; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 2, x = i - S[o] * far, y = j - S[o + 1] * far, a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b; for (const [p, q, w] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) lit[((b + q) & (N - 1)) * N + ((a + p) & (N - 1))] += w; }
  const soft = (src, r) => { const t = new Float32Array(N * N), out = new Float32Array(N * N), k = 2 * r + 1; for (const [A, B, dx] of [[src, t, 1], [t, out, 0]]) for (let j = 0; j < N; j++) { const g = dx ? (i) => A[j * N + (i & (N - 1))] : (i) => A[(i & (N - 1)) * N + j]; let s = 0; for (let i = -r; i <= r; i++) s += g(i); for (let i = 0; i < N; i++) { B[dx ? j * N + i : i * N + j] = s / k; s += g(i + r + 1) - g(i - r); } } return out; };
  let L = lit; for (let n = 0; n < 3; n++) L = soft(L, 7);
  const cells = (n, seed) => { const P = Array.from({ length: n * n }, (_, k) => [rnd(k, 1, seed), rnd(k, 2, seed), 0.55 + 0.45 * rnd(k, 3, seed)]); return (u, v) => { const x = u * n, y = v * n, a = Math.floor(x), b = Math.floor(y); let m = 9; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = P[((b + q + n) % n) * n + ((a + p + n) % n)], d = Math.hypot(a + p + c[0] - x, b + q + c[1] - y) / c[2]; if (d < m) m = d; } return m; }; };
  const big = cells(9, 21), small = cells(23, 5), d = new Uint8Array(N * N * 4), C = (v) => Math.max(0, Math.min(255, v * 255));
  for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) { const k = j * N + i, u = i / N, v = j / N; d[o] = C(0.5 + (S[k * 2] / top) * 0.5); d[o + 1] = C(0.5 + (S[k * 2 + 1] / top) * 0.5); d[o + 2] = C(L[k] * 0.3); d[o + 3] = C(Math.max(1 - big(u, v) * 0.95, (1 - small(u, v) * 0.95) * 0.72)); }
  const t = picture = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const srgb = (h) => new THREE.Color(h), V4 = () => new THREE.Vector4();
// shallow, middle, deep
export const TONES = { water: [0x6fe6f2, 0x1fb2f2, 0x0a62d6] };
const RINGS = 6; // how many rings the water remembers
export const LOOK = { sky: { value: srgb(0xc9f1ff) }, top: { value: srgb(0x2f7fe0) }, low: { value: srgb(0xc6ecff) }, grab: { value: null }, depth: { value: null }, grabOn: { value: 0 }, light: { value: 1 }, view: { value: new THREE.Vector4(0, 0, 1, 1) },
  exit: { value: null }, exitOn: { value: 0 }, lens: { value: new THREE.Vector4(1, 1, 0, 0) }, rings: { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, 0, -1e4)) }, power: { value: new Array(RINGS).fill(0) } };
let ringAt = 0;
// something broke the surface here: a ring runs out from it, over whatever shape the water has
export function dip(p, strength = 1) { LOOK.rings.value[ringAt].set(p.x, p.y, p.z, shared.time.value); LOOK.power.value[ringAt] = Math.min(1.4, strength); ringAt = (ringAt + 1) % RINGS; }

const plain = (v) => { const t = new THREE.DataTexture(new Float32Array(v), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
const NOBED = plain([8, 6, -9, 0]), NOSHORE = plain([8, 6, 8, 0]); // in the air on all sides; without an end

const HEAD = /* glsl */`
uniform float uTime, uSwell, uClear, uThick, uFree, uGrabOn, uExitOn; uniform vec3 uShal, uMid, uDeep, uSky, uTop, uLow; uniform vec2 uFlow; uniform sampler2D uPic, uBed, uGrab, uDepth, uExit; uniform vec4 uBedAt, uView, uRide, uTurn, uGrade, uLens;
varying vec3 vW, vN; varying vec2 vOpen;
float swellAt(vec2 p) { return sin(dot(p, vec2(0.52, 0.23)) + uTime * 1.05) * 0.5 + sin(dot(p, vec2(-0.31, 0.68)) + uTime * 1.3) * 0.35 + sin(dot(p, vec2(0.95, -1.02)) - uTime * 1.6) * 0.15; }
vec2 slopeAt(vec2 p) { return vec2(0.52, 0.23) * cos(dot(p, vec2(0.52, 0.23)) + uTime * 1.05) * 0.5 + vec2(-0.31, 0.68) * cos(dot(p, vec2(-0.31, 0.68)) + uTime * 1.3) * 0.35 + vec2(0.95, -1.02) * cos(dot(p, vec2(0.95, -1.02)) - uTime * 1.6) * 0.15; }
// where a place on water that moves was when its map was made: its pattern travels with it
vec2 turned(vec2 p) { return vec2(p.x * uTurn.x - p.y * uTurn.y, p.x * uTurn.y + p.y * uTurn.x); }
vec2 unturned(vec2 p) { return vec2(p.x * uTurn.x + p.y * uTurn.y, p.y * uTurn.x - p.x * uTurn.y); }
vec2 ride(vec2 p) { return turned(p - uRide.xy) + uRide.zw; }
vec4 bedAt(vec2 p) { return texture2D(uBed, (ride(p) - uBedAt.xy) / uBedAt.zw); }
// 1 where a step out from the edge is open air: no land, no more water
float freeAt(vec2 p, float d) { return 1.0 - smoothstep(-0.8 * d, -0.3 * d, bedAt(p).b); }
// a slow heave of the whole body, the same function on every side
float heave(vec3 q) { return sin(q.x * 0.9 + uTime * 1.5) * sin(q.y * 0.8 - uTime * 1.2) + 0.6 * sin(q.z * 1.05 + q.y * 0.5 + uTime * 1.8); }
`;
const mapped = 'vec3 inv = vec3(dot(modelMatrix[0].xyz, modelMatrix[0].xyz), dot(modelMatrix[1].xyz, modelMatrix[1].xyz), dot(modelMatrix[2].xyz, modelMatrix[2].xyz));';
// each finds vW (place), vN (the way it faces) and vOpen (x: 1 where the edge stands free)
const VERT = {
  solid: `${mapped} mat3 turn = mat3(modelMatrix[0].xyz / sqrt(inv.x), modelMatrix[1].xyz / sqrt(inv.y), modelMatrix[2].xyz / sqrt(inv.z));
    vec3 flatN = turn * normal; vec2 rimAt = (modelMatrix * vec4(aRim.x, 0.0, aRim.y, 1.0)).xz; float out_ = max(0.1, 1.3 * uBedAt.z / float(textureSize(uBed, 0).x));
    float open = freeAt(rimAt + (turn * vec3(aOut.x, 0.0, aOut.y)).xz * out_, out_), both = open * freeAt(rimAt + (turn * vec3(aOut.z, 0.0, aOut.w)).xz * (1.0 - (1.0 - out_) / length(aOut.zw)), out_); vOpen = vec2(open, 0.0);
    vW = (modelMatrix * vec4(position, 1.0)).xyz + turn * (aSoft * open + aBend * both); vN = normalize(mix(flatN, turn * mix(aRound, aTurned, both), open));
    { vec4 h = bedAt(vW.xz); float calm = smoothstep(0.0, 1.6, h.r), far = 1.0 - smoothstep(50.0, 110.0, distance(vW, cameraPosition)); float up = smoothstep(0.6, 1.0, vN.y); vec3 q = vec3(ride(vW.xz), vW.y - uTurn.z).xzy;
      vW += vN * mix(heave(q) * 0.028 * open, swellAt(q.xz) * uSwell * calm, up) * far; }`,
  sea: `vN = vec3(0.0, 1.0, 0.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; vOpen = vec2(0.0); { vec4 h = bedAt(vW.xz); vW.y += swellAt(ride(vW.xz)) * uSwell * smoothstep(0.0, 1.6, h.r) * (1.0 - smoothstep(50.0, 110.0, distance(vW, cameraPosition))); }`,
  skin: `${mapped} vN = normalize(mat3(modelMatrix) * (normal / inv)); vW = (modelMatrix * vec4(position, 1.0)).xyz; vOpen = vec2(1.0, 0.0); vW += vN * heave(vec3(ride(vW.xz), vW.y - uTurn.z).xzy) * uSwell;`,
};
const ATTR = { solid: 'attribute vec3 aSoft, aRound, aBend, aTurned; attribute vec2 aRim; attribute vec4 aOut;\n', sea: '', skin: '' };

export const NET = `
// two copies of the wave picture sliding over each other, the second turned
vec2 slopes(vec2 p) { vec2 a = texture2D(uPic, p / 11.0 + uTime * vec2(0.013, 0.008)).rg * 2.0 - 1.0, b = texture2D(uPic, mat2(0.6, 0.8, -0.8, 0.6) * p / 5.7 + uTime * vec2(-0.016, 0.019)).rg * 2.0 - 1.0; return a + vec2(0.6 * b.x + 0.8 * b.y, -0.8 * b.x + 0.6 * b.y) * 0.6; }
// light gathered below the waves, around 0: broad and soft, softer the deeper it lies
float dapple(vec2 p, float low) { float blur = 1.0 + min(low, 12.0) * 0.32; return (texture2D(uPic, p / 13.0 + uTime * vec2(0.010, 0.006), blur).b + texture2D(uPic, mat2(0.8, 0.6, -0.6, 0.8) * p / 9.1 + uTime * vec2(-0.009, 0.008), blur).b - 0.6) * 1.15; }
// metres from the camera's plane to whatever was drawn at a place on the screen
float farAt(vec2 uv) { float n = uView.z, f = uView.w; return min(n * f / max(f - texture2D(uDepth, uv).r * (f - n), 1e-5), f); }
float mineAt() { float n = uView.z, f = uView.w; return min(n * f / max(f - gl_FragCoord.z * (f - n), 1e-5), f * 0.999); }
// 1 where what was drawn faces up, so that light from above falls on it. It looks 2 dots to each side, so a thin ledge on a wall stays calm.
// ray(uv) = the way from the eye through that dot, one metre deep; for one picture it changes evenly, so its two steps are enough
float flatAt(vec2 uv, vec3 ray, vec3 rx, vec3 ry) {
  vec2 e = 2.0 / uView.xy; vec3 a = (ray + rx * 2.0) * farAt(uv + vec2(e.x, 0.0)) - (ray - rx * 2.0) * farAt(uv - vec2(e.x, 0.0)), b = (ray + ry * 2.0) * farAt(uv + vec2(0.0, e.y)) - (ray - ry * 2.0) * farAt(uv - vec2(0.0, e.y));
  vec3 n = cross(a, b); return smoothstep(0.15, 0.8, n.y / max(length(n), 1e-6)); }
// the sky as the water mirrors it: its own colours, with a few soft clouds of light so that there is something to bend
vec3 skyAt(vec3 r) { float h = r.y; vec3 c = mix(uLow, uSky, smoothstep(-0.05, 0.3, h)); c = mix(c, uTop, smoothstep(0.25, 0.95, h)); c = mix(c, uMid * 0.75, smoothstep(0.05, -0.45, h));
  float k = texture2D(uPic, r.xz / (abs(h) + 0.45) * 0.17 + 0.31, 3.0).b * 2.0 - 0.35; return c + uLow * clamp(k, 0.0, 1.0) * 0.55 * smoothstep(-0.3, 0.35, h); }
`;

const FRAG = /* glsl */`
  vec4 bed = bedAt(vW.xz); vec3 N = normalize(vN); float dist = length(cameraPosition - vW), near = 1.0 - smoothstep(40.0, 150.0, dist);
  bool flatTop = N.y > 0.9;
  #ifdef SEA
    if (bed.b < -0.03) discard; // the sea does not run through a pool that reaches below it
  #else
    if (!flatTop && vOpen.x < 0.02) discard; // against land, or against more water
    if (N.y < -0.9 && bed.a > 0.5) discard; // lies on the ground
  #endif
  // ---- the surface: three flat projections of the sliding waves, blended by the way it faces
  vec3 Q = vec3(ride(vW.xz), vW.y - uTurn.z).xzy, Nq = vec3(turned(N.xz), N.y).xzy, W = pow(abs(Nq), vec3(4.0)); W /= W.x + W.y + W.z; vec3 tilt = vec3(0.0);
  vec2 run = uFlow * uTime;
  if (W.y > 0.02) { vec2 s = slopes(Q.xz - run); tilt += vec3(s.x, 0.0, s.y) * W.y; } if (W.x > 0.02) { vec2 s = slopes(Q.zy + vec2(3.7, uTime * 0.12)); tilt += vec3(0.0, s.y, s.x) * W.x; } if (W.z > 0.02) { vec2 s = slopes(Q.xy + vec2(8.1, uTime * 0.12)); tilt += vec3(s.x, s.y, 0.0) * W.z; }
  tilt.xz = unturned(tilt.xz); vec2 big = slopeAt(Q.xz) * uSwell * W.y; big = unturned(big);
  for (int i = 0; i < ${RINGS}; i++) { float age = uTime - uRings[i].w; if (age > 2.2 || age < 0.0) continue; vec3 to = vW - uRings[i].xyz; float d = length(to), k = d - age * 2.6; tilt += to / max(d, 0.2) * sin(k * 7.0) * exp(-k * k * 2.6) * (1.0 - age / 2.2) * uPower[i] * 1.5; }
  tilt -= N * dot(tilt, N); vec3 B = normalize(N - tilt * mix(0.10, 0.34, near) - vec3(big.x, 0.0, big.y) * 1.3), bent = normalize(N - tilt * 0.75); float facing = dot(N, V);
  if (facing > 0.0 && BACK < 0.5) {
    float nv = clamp(dot(B, V), 0.0, 1.0);
    // ---- what is seen through it, bent as water bends it, and through how much water
    vec3 bend = refract(-V, B, 0.75) + V; float through; float up = 0.0, low = 0.0, ends_ = 0.0; vec3 spot = vW;
    if (uGrabOn > 0.5) {
      vec2 uv = gl_FragCoord.xy / uView.xy; float m = mineAt(), out_ = uExitOn > 0.5 ? texture2D(uExit, uv).r : 0.0, z = farAt(uv);
      #ifdef SEA
        float ends = 1e5;
      #else
        float ends = out_ > m ? out_ : m + uThick * max(facing, 0.3);
      #endif
      float room = min(max(min(z, ends) - m, 0.0), 5.0); vec3 sh = (viewMatrix * vec4(bend * room * 0.40, 0.0)).xyz; off = sh.xy * uLens.xy * 0.5 / max(m + room * 0.5, 0.5); off = clamp(off, -0.09, 0.09); vec2 rimd = min(uv, 1.0 - uv); off *= smoothstep(0.0, 0.10, min(rimd.x, rimd.y)); // nothing to fetch from beyond the picture's edge
     
      vec2 to = clamp(uv + off, 0.002, 0.998); float zz = farAt(to);
      off *= clamp((min(zz, ends) - m) / max(room, 0.05), 0.0, 1.0); to = clamp(uv + off, 0.002, 0.998); zz = farAt(to); // what is close behind the surface is bent less: without this Lad would show twice
      if (zz < m) { off = vec2(0.0); zz = z; }
      through = max(min(zz, ends) - m, 0.0) * dist / m; ends_ = ends - zz; spot = vW - V * through;
      if (zz < ends) { vec3 ray = -V * dist / m; up = flatAt(uv, ray, dFdx(ray), dFdy(ray)); low = through * max(V.y, 0.25); }
    } else { float d = max(V.y, 0.3); through = max(bed.g, 0.0) / d; if (vOpen.x > 0.5) through = min(through, uThick); }
    float inside = uGrabOn > 0.5 ? uFree * smoothstep(0.15, 0.7, ends_) : 0.0, reach_ = through * mix(1.0, 0.42, inside); // whoever swims in a hanging cube keeps his colours
    vec3 thin = exp(-reach_ * vec3(0.36, 0.085, 0.028) * uClear); float murk = 1.0 - exp(-(reach_ * 0.20 + 0.15) * uClear); vec3 body = mix(mix(uShal, uMid, smoothstep(0.05, 0.55, murk)), uDeep, smoothstep(0.5, 1.0, murk));
    vec3 lit = 1.0 + dapple(ride(spot.xz) - uSun.xz / max(uSun.y, 0.35) * low * 0.4, low) * up * near * vec3(0.55, 0.6, 0.6) * exp(-low * 0.09) * smoothstep(0.0, 0.5, low); // light on the ground below: it brightens and dims what is there
    dye = thin * lit; stain = smoothstep(0.3, 3.2, reach_) * 0.72; al = murk * 0.94; col = body * mix(0.62, 1.0, uGrade.w > 0.25 ? 0.0 : 1.0);
    // the body catches light on the side of the sun, and is darker low down
    float sun = dot(bent, uSun); col *= 1.0 + 0.20 * clamp(sun, -1.0, 1.0) * mix(1.0, 0.75, W.y) + dot(tilt, vec3(0.5, 0.35, 0.4)) * 0.16 * near;
    float crest = smoothstep(0.18, 0.75, dot(tilt, vec3(0.55, 0.45, 0.5))); col = mix(col, uLow, crest * 0.30 * mix(0.4, 1.0, near)); // the lit flank of every wave: soft light shapes that wander over all sides
    
    // ---- the sky in it. More than real water mirrors when seen from straight above: this is what draws the surface
    vec3 R = reflect(-V, normalize(mix(N, B, 1.6))); float fres = 0.10 + 0.90 * pow(1.0 - nv, 3.2); vec3 sky = skyAt(R); col = mix(col, sky, fres); al = mix(al, 1.0, fres * 0.92);
    // ---- the sun: a broad soft shine that breaks up over the waves, and a small bright heart
    vec3 H = normalize(V + uSun); float broad = pow(max(dot(bent, H), 0.0), 26.0), heart = max(dot(normalize(N - tilt * 0.5), H), 0.0), w = fwidth(heart) * 1.2; heart = smoothstep(0.9972 - w, 0.9992 + w, heart) * mix(0.35, 0.85, near); more += vec3(0.45, 0.85, 0.8) * broad * 0.2 * mix(0.35, 1.0, near); col = mix(col, uGlow * 1.05, heart); al = mix(al, 1.0, heart);
    // ---- foam where land breaks the surface
    if (flatTop && bed.r < 2.6) {
      vec2 F = Q.xz; float a = texture2D(uPic, F / 6.4 + uTime * vec2(0.008, -0.006)).a, c = texture2D(uPic, F.yx / 3.9 - uTime * vec2(0.010, 0.007)).a, lace = max(a, c), beach = 1.0 - smoothstep(0.1, 0.8, bed.g - bed.r * 0.5), s = max(bed.r, 0.0) / (1.0 + 1.6 * beach);
      float breath = 0.5 + 0.5 * sin(uTime * 0.8 + F.x * 0.23 + F.y * 0.19), reach = 0.13 + 0.10 * breath, aw = 0.05 + fwidth(s);
      float lip = smoothstep(-aw, aw, lace * 0.9 + 0.12 - s / reach * 0.8); // solid against the land, then lace with holes in it
      float go = fract(uTime * 0.13 + 0.10 * sin(F.x * 0.31 + F.y * 0.27)), ring = (1.0 - smoothstep(0.0, 0.16, abs(s + (lace - 0.5) * 0.25 - mix(0.2, 1.1, go)))) * smoothstep(0.0, 0.2, go) * (1.0 - smoothstep(0.35, 1.0, go)); ring *= smoothstep(0.42, 0.66, texture2D(uPic, F / 9.7 - uTime * 0.004).a) * smoothstep(0.25, 0.6, lace);
      float foam = clamp(lip * mix(0.72, 0.96, smoothstep(0.4, 0.75, lace)) + ring * 0.42, 0.0, 1.0) * mix(0.6, 1.0, near); col = mix(col, vec3(0.97, 1.0, 1.0), foam); al = mix(al, 1.0, foam); more *= 1.0 - foam; dye = mix(dye, vec3(1.0), foam); stain *= 1.0 - foam;
    }
  } else if (BACK > 0.5 && uLens.z < 0.5) { // the far side of water that stands free, seen through it from outside: a soft inner sheen, bright round the edge
    float nv = clamp(-dot(B, V), 0.0, 1.0); col = mix(uMid, uLow, 0.45); al = 0.05 + 0.42 * pow(1.0 - nv, 3.0); more += uGlow * 0.10 * pow(max(dot(-bent, normalize(V + uSun)), 0.0), 12.0);
  } else { // from inside: a window on the world straight ahead, and round it the water mirrors itself
    vec3 M = -normalize(N - tilt * 0.55); float c = clamp(dot(M, V), 0.0, 1.0), win = smoothstep(0.52, 0.80, c); vec3 r = reflect(-V, M);
    vec3 deep = mix(uDeep, uMid, 0.55 + 0.35 * r.y), day = mix(uShal, uLow, 0.45); col = mix(deep, day, win * 0.75 + 0.10); col += uLow * 0.22 * smoothstep(0.35, 0.95, dot(tilt, vec3(0.6, 0.3, 0.6)) + 0.35); al = mix(0.9, 0.34, win); off = (viewMatrix * vec4(tilt, 0.0)).xy * 0.012; dye = vec3(0.82, 0.97, 1.0);
  }
`;

const waterUniforms = () => ({ uTime: shared.time, uGrade: shared.grade, uSky: LOOK.sky, uTop: LOOK.top, uLow: LOOK.low, uPic: { value: waves() }, uGrab: LOOK.grab, uDepth: LOOK.depth, uGrabOn: LOOK.grabOn, uView: LOOK.view, uExit: LOOK.exit, uExitOn: LOOK.exitOn, uLens: LOOK.lens, uRings: LOOK.rings, uPower: LOOK.power });
const PLACE = 'mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;';
function own(o, sea) {
  const [s, m, d] = o.tones || TONES.water;
  return { uShal: { value: srgb(s) }, uMid: { value: srgb(m) }, uDeep: { value: srgb(d) }, uSwell: { value: o.swell ?? 0.05 }, uClear: { value: o.clear ?? 1 }, uFlow: { value: new THREE.Vector2(...(o.flow || [0, 0])) }, uThick: { value: o.thick ?? 3 }, uFree: { value: sea ? 0 : 1 }, uBed: { value: sea ? NOSHORE : NOBED }, uBedAt: { value: new THREE.Vector4(-1e4, -1e4, 2e4, 2e4) }, uRide: { value: V4() }, uTurn: { value: new THREE.Vector4(1, 0, 0, 0) } };
}
function surface(kind, U, back) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, premultipliedAlpha: true, depthWrite: false, side: kind === 'sea' ? THREE.DoubleSide : back ? THREE.BackSide : THREE.FrontSide, forceSinglePass: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, waterUniforms()); const def = (kind === 'sea' ? '#define SEA\n' : '') + `#define BACK ${back ? '1.0' : '0.0'}\n`;
    sh.vertexShader = ATTR[kind] + HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT[kind]).replace('#include <project_vertex>', 'vec4 ' + PLACE).replace('#include <worldpos_vertex>', '#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0\nvec4 worldPosition = vec4(vW, 1.0);\n#endif');
    sh.fragmentShader = def + HEAD + `uniform vec4 uRings[${RINGS}]; uniform float uPower[${RINGS}];\n` + NET + sh.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);')
      .replace('#include <opaque_fragment>', `
        vec3 col = uMid, more = vec3(0.0), dye = vec3(1.0), uGlow = vec3(1.0, 0.98, 0.92); float al = 1.0, stain = 0.0; vec2 off = vec2(0.0);
        #if NUM_DIR_LIGHTS > 0
          vec3 uSun = normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz);
        #else
          vec3 uSun = vec3(0.4, 0.8, 0.4);
        #endif
        vec3 V = normalize(cameraPosition - vW);
        vec3 Lit = max(outgoingLight, 0.0); Lit = mix(vec3(dot(Lit, vec3(0.3, 0.5, 0.2))), Lit, 0.35); Lit = pow(Lit, vec3(0.72)) * 1.04;
        ${FRAG}
        { vec3 gl = uGrade.rgb; col *= mix(Lit, vec3(1.0), 0.15); col = mix(col, vec3(dot(col, vec3(0.299, 0.587, 0.114))), uGrade.w) * gl; more *= Lit * gl * (1.0 - uGrade.w); }
        outgoingLight = col; diffuseColor.a = clamp(al, 0.0, 1.0);
        #include <opaque_fragment>`)
      // own colour, and what is behind it: there already, so only the difference that bending and dyeing make is added
      .replace('#include <premultiplied_alpha_fragment>', `gl_FragColor.rgb *= gl_FragColor.a; gl_FragColor.rgb += more; if (uGrabOn > 0.5) { vec2 uv = gl_FragCoord.xy / uView.xy; vec3 seen = texture2D(uGrab, clamp(uv + off, 0.002, 0.998)).rgb; seen = mix(seen, dot(seen, vec3(0.35, 0.45, 0.2)) * vec3(0.30, 1.35, 1.75), stain); // earth and stone turn blue, not grey
        gl_FragColor.rgb += (seen * dye - texture2D(uGrab, uv).rgb) * (1.0 - gl_FragColor.a); }`);
  };
  mat.customProgramCacheKey = () => 'tbSea2' + kind + (back ? 'b' : ''); mat.userData.water = { kind, uniforms: U }; mat.userData.noBatch = true; return mat;
}
// how far away the far side of the body is, for beforeFrame()
function exitMaterial(kind, U) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...waterUniforms() }, side: THREE.BackSide, vertexShader: ATTR[kind] + HEAD + `varying float vFar; void main() { ${VERT[kind]} vec4 mvPosition; ${PLACE} vFar = -mvPosition.z; }`, fragmentShader: HEAD + 'varying float vFar; void main() { if (vOpen.x < 0.02 && abs(vN.y) < 0.9) discard; gl_FragColor = vec4(vFar, 0.0, 0.0, 1.0); }', toneMapped: false });
}
export function bodyMaterials(kind, o = {}) { const U = own(o, kind === 'sea'), front = surface(kind, U, false); if (kind === 'sea') return { front }; front.userData.exit = exitMaterial(kind, U); return { front, back: surface(kind, U, true) }; }

const uniformsOf = (mat) => mat.userData.water.uniforms;
export function setBed(mat, b) { // the back shares its front's
  const U = uniformsOf(mat); const was = U.uBed.value, sea = mat.userData.water.kind === 'sea'; if (was !== NOBED && was !== NOSHORE) U.uBed.value.dispose();
  if (!b) { U.uBed.value = sea ? NOSHORE : NOBED; U.uFree.value = sea ? 0 : 1; U.uBedAt.value.set(-1e4, -1e4, 2e4, 2e4); return; }
  U.uBed.value = b.texture ||= bedTexture(b); U.uFree.value = sea || b.lying > 0.5 ? 0 : 1; U.uBedAt.value.set(b.ox, b.oz, b.w, b.d);
}
// water that moves takes its map along: it was made with the body at `from`, which is now at `to` ({ x, y, z, yaw })
export function rideBed(mat, from, to) { const U = uniformsOf(mat), a = to.yaw - from.yaw; U.uRide.value.set(to.x, to.z, from.x, from.z); U.uTurn.value.set(Math.cos(a), Math.sin(a), (to.y || 0) - (from.y || 0), 0); }
function bedTexture(b) {
  const h = new Uint16Array(b.data.length); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(b.data[i]);
  const t = new THREE.DataTexture(h, b.nx, b.nz, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
}

// ------------------------------------------------------------------ how much water there is to look through
// Before the picture, the far sides of the bodies that were in sight last time are drawn alone, as distances: a handful of shapes in the plainest of materials.
let exitRT = null; const seenBodies = new Map(), exits = new THREE.Scene(), spare = [], none = new THREE.Color(0, 0, 0), wasClear = new THREE.Color(); exits.matrixWorldAutoUpdate = false;
export function beforeFrame(renderer, camera, w, h) {
  LOOK.exitOn.value = 0; LOOK.lens.value.x = camera.projectionMatrix.elements[0]; LOOK.lens.value.y = camera.projectionMatrix.elements[5]; exits.children.length = 0; let n = 0;
  for (const [m, at] of seenBodies) { if (frames - at > 3 || !m.parent) { seenBodies.delete(m); continue; } const x = spare[n] ||= Object.assign(new THREE.Mesh(), { matrixAutoUpdate: false, matrixWorldAutoUpdate: false, frustumCulled: false }); n++; x.geometry = m.geometry; x.material = m.material.userData.exit; m.updateWorldMatrix(true, false); x.matrixWorld.copy(m.matrixWorld); exits.children.push(x); }
  if (!n) return; exitRT ||= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); if (exitRT.width !== w || exitRT.height !== h) exitRT.setSize(w, h);
  const rt = renderer.getRenderTarget(), a = renderer.getClearAlpha(), auto = renderer.shadowMap.autoUpdate; renderer.getClearColor(wasClear); renderer.shadowMap.autoUpdate = false; renderer.setClearColor(none, 0); renderer.setRenderTarget(exitRT); renderer.clear(); renderer.render(exits, camera); renderer.setRenderTarget(rt); renderer.setClearColor(wasClear, a); renderer.shadowMap.autoUpdate = auto;
  LOOK.exit.value = exitRT.texture; LOOK.exitOn.value = 1;
}
// ------------------------------------------------------------------ the copy of the picture drawn so far, with its depth
// Only a picture that is drawn into a target of ours can give its depth away (App draws the frame into one while there is water in sight, seesWater()).
// Drawn straight to the screen, or for a palette picture, the water falls back on what the bed map knows.
let copy = null, stamp = -1, at = null, seen = -1e9, frames = 0; const PALE = new THREE.Color(0xb4f1ff);
export const seesWater = () => ++frames - seen < 45; // asked once a frame (counted in frames: on a slow machine one frame can take long)
export function grab(renderer, scene, camera, again = false) {
  if (scene?.fog) { const f = scene.fog.color; LOOK.light.value = Math.min(1, 1.15 * (0.25 * f.r + 0.55 * f.g + 0.2 * f.b) / 0.62); } // by night the water has little to mirror
  if (scene && scene !== grab.scene) { grab.scene = scene; grab.dome = scene.getObjectByName('skyDome'); } const S = grab.dome?.material?.uniforms; if (S?.top) { LOOK.top.value.copy(S.top.value); LOOK.sky.value.copy(S.mid.value); LOOK.low.value.copy(S.horizon.value); } else { LOOK.sky.value.copy(PALE).multiplyScalar(LOOK.light.value); }
  seen = frames; const rt = renderer.getRenderTarget(), f = renderer.info.render.frame; if (stamp === f && at === rt && !again) return; stamp = f; at = rt; LOOK.grabOn.value = 0;
  if (!rt?.userData?.waterCopy) return; const gl = renderer.getContext(), of = (t) => renderer.properties.get(t), { width: w, height: h } = rt;
  if (!copy || copy.width !== w || copy.height !== h) {
    copy?.depthTexture.dispose(); copy?.dispose(); copy = new THREE.WebGLRenderTarget(w, h, { type: rt.texture.type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    renderer.initRenderTarget(copy);
  }
  const from = of(rt).__webglMultisampledFramebuffer || of(rt).__webglFramebuffer; if (!from) return;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, of(copy).__webglFramebuffer);
  gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); renderer.state.bindFramebuffer(gl.FRAMEBUFFER, from); gl.bindFramebuffer(gl.FRAMEBUFFER, from);
  LOOK.grab.value = copy.texture; LOOK.depth.value = copy.depthTexture; LOOK.grabOn.value = 1; LOOK.view.value.set(w, h, camera.near, camera.far);
}
export { waves, waterUniforms };
export function waterMesh(geo, mat, order = 2) {
  const m = new THREE.Mesh(geo, mat); m.renderOrder = order; m.castShadow = false; m.receiveShadow = true; m.userData.noBatch = true;
  m.onBeforeRender = (r, s, c) => { grab(r, s, c); if (mat.userData.exit && r.getRenderTarget()?.userData?.waterCopy) seenBodies.set(m, frames); }; return m;
}
