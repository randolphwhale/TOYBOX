// How the successor's water looks: one material for every body of water, whatever its shape, the same on its top, its sides and round its corners.
//
//   bodyMaterials(kind, { tones, swell, flow, thick, clear }) -> { front, back }     kind: 'solid' (solid.js) | 'skin' (balls, tubes) | 'sea' (a top without an end)
//   setBed(material, bedMap)          what lies under and around it (bed.js). Without one it stands free in the air
//   waterMesh(geometry, material)
//   beforeFrame(renderer, camera)     App calls this just before the picture is drawn: how far it is through each body in sight
//
// The surface is flat and clear, and nothing on it is shaded like a bump: bumps that travel make water look thick. What is drawn on it is the world:
//   1 a mirror image of the sky, the hills far off and whatever stands near the water, read from the picture drawn so far, more of it the flatter one
//     looks along the surface. Long ripples give it wavy edges,
//   2 fine ripples in two or three sizes that cross each other break up the soft clouds of light in it and throw sparks of sun,
//   3 and shake what is seen through the water, a little,
//   4 the water's own colour: by its depth where it lies on land, one even colour where it hangs in the air.
// A splash is a thin broken ring, gone within a second. Foam along land laps: a line runs in, breaks up and leaves a film that dissolves.
// All of it goes by the place in the world and the way the surface faces, on all sides alike (three flat projections, blended), so a new shape needs no drawing.
import * as THREE from 'three';
import { shared } from '../gfx/materials.js';

const SIZE = 512, fr = (v) => v - Math.floor(v);
const rnd = (a, b, s) => fr(Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453);
// One tiling picture. RG: slope of the fine ripples. B: soft, broad light. A: height of the fine ripples, evenly spread over 0..1
let picture;
function waves() {
  if (picture) return picture;
  const N = SIZE, line = (k, p) => Float32Array.from({ length: N }, (_, i) => ((i * k) / N) * Math.PI * 2 + p);
  // ripples of every direction that fit the tile, between two sizes
  const field = (n, from, to, fall, seed) => { const h = new Float32Array(N * N); for (let q = 0; q < n; q++) {
    const a = ((q + rnd(q, 1, seed)) / n) * Math.PI * 2 * 7, f = from + (to - from) * rnd(q, 2, seed), x = Math.round(Math.cos(a) * f), y = Math.round(Math.sin(a) * f), l = Math.hypot(x, y); if (l < 1) continue;
    const X = line(x, rnd(q, 3, seed) * 6.283), Y = line(y, 0), A = 1 / l ** fall, sx = X.map(Math.sin), cx = X.map(Math.cos), sy = Y.map(Math.sin), cy = Y.map(Math.cos);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] += (sx[i] * cy[j] + cx[i] * sy[j]) * A; } return h; };
  const even = (h) => { const o = Uint32Array.from(h.keys()).sort((a, b) => h[a] - h[b]), out = new Float32Array(h.length); for (let i = 0; i < o.length; i++) out[o[i]] = i / o.length; return out; };
  const fine = field(30, 5, 15, 0.8, 1), h = even(fine), soft = even(field(12, 1, 3.6, 0.6, 9)), at = (i, j) => fine[(j & (N - 1)) * N + (i & (N - 1))], S = new Float32Array(N * N * 2); let top = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 2; S[o] = at(i + 1, j) - at(i - 1, j); S[o + 1] = at(i, j + 1) - at(i, j - 1); top = Math.max(top, Math.abs(S[o]), Math.abs(S[o + 1])); }
  const d = new Uint8Array(N * N * 4); for (let k = 0, o = 0; k < N * N; k++, o += 4) { d[o] = 127.5 + (S[k * 2] / top) * 127; d[o + 1] = 127.5 + (S[k * 2 + 1] / top) * 127; d[o + 2] = soft[k] * 255; d[o + 3] = h[k] * 255; }
  const t = picture = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const srgb = (h) => new THREE.Color(h), V4 = () => new THREE.Vector4();
// shallow, middle, deep
export const TONES = { water: [0x8fe0e4, 0x44acdd, 0x2a78c2] };
// the shallow, middle and deep colour of water with a tint of the maker's own: as far from each other as those of plain water are
export function tonesOf(tint) {
  const t = new THREE.Color(tint), h = {}, at = (l, s, turn) => { t.getHSL(h, THREE.SRGBColorSpace); return new THREE.Color().setHSL((h.h + turn + 1) % 1, Math.min(1, h.s * s), Math.max(0, Math.min(1, l(h.l))), THREE.SRGBColorSpace).getHex(THREE.SRGBColorSpace); };
  return [at((l) => l + (1 - l) * 0.36, 0.9, -0.03), t.getHex(THREE.SRGBColorSpace), at((l) => l * 0.72, 1, 0.02)];
}
const RINGS = 6; // how many rings the water remembers
export const LOOK = { sky: { value: srgb(0xc9f1ff) }, top: { value: srgb(0x2f7fe0) }, low: { value: srgb(0xc6ecff) }, grab: { value: null }, depth: { value: null }, grabOn: { value: 0 }, light: { value: 1 }, view: { value: new THREE.Vector4(0, 0, 1, 1) },
  exit: { value: null }, exitOn: { value: 0 }, lens: { value: new THREE.Vector4(1, 1, 0, 0) }, hero: { value: new THREE.Vector4(0, -1e5, 0, 1) }, heroUp: { value: new THREE.Vector3(0, 1, 0) }, rings: { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, 0, -1e4)) }, power: { value: new Array(RINGS).fill(0) } };
let ringAt = 0;
// something broke the surface here: a thin ring of flecks jumps out from it, over whatever shape the water has
export function dip(p, strength = 1) { LOOK.rings.value[ringAt].set(p.x, p.y, p.z, shared.time.value); LOOK.power.value[ringAt] = Math.min(1.4, strength); ringAt = (ringAt + 1) % RINGS; }

const plain = (v) => { const t = new THREE.DataTexture(new Float32Array(v), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
const NOBED = plain([8, 6, -9, 0]), NOSHORE = plain([8, 6, 8, 0]); // in the air on all sides; without an end

const HEAD = /* glsl */`
uniform float uTime, uSwell, uClear, uThick, uFree, uGrabOn, uExitOn; uniform vec3 uShal, uMid, uDeep, uSky, uTop, uLow; uniform vec2 uFlow; uniform sampler2D uPic, uBed, uGrab, uDepth, uExit; uniform vec4 uBedAt, uView, uRide, uTurn, uGrade, uLens, uHero; uniform vec3 uHeroUp;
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
    float open = freeAt(rimAt + (turn * vec3(aOut.x, 0.0, aOut.y)).xz * out_, out_), both = open * freeAt(rimAt + (turn * vec3(aOut.z, 0.0, aOut.w)).xz * (1.0 - (1.0 - out_) / max(length(aOut.zw), 1e-3)), out_); vOpen = vec2(open, 0.0);
    vW = (modelMatrix * vec4(position, 1.0)).xyz + turn * (aSoft * open + aBend * both); vN = normalize(mix(flatN, turn * mix(aRound, aTurned, both), open));
    { vec4 h = bedAt(vW.xz); float calm = smoothstep(0.0, 1.6, h.r), far = 1.0 - smoothstep(50.0, 110.0, distance(vW, cameraPosition)); float up = smoothstep(0.6, 1.0, vN.y); vec3 q = vec3(ride(vW.xz), vW.y - uTurn.z).xzy;
      vW += vN * mix(heave(q) * 0.018 * open, swellAt(q.xz) * uSwell * calm, up) * far; }`,
  sea: `vN = vec3(0.0, 1.0, 0.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; vOpen = vec2(0.0); { vec4 h = bedAt(vW.xz); vW.y += swellAt(ride(vW.xz)) * uSwell * smoothstep(0.0, 1.6, h.r) * (1.0 - smoothstep(50.0, 110.0, distance(vW, cameraPosition))); }`,
  skin: `${mapped} vN = normalize(mat3(modelMatrix) * (normal / inv)); vW = (modelMatrix * vec4(position, 1.0)).xyz; vOpen = vec2(1.0, 0.0); vW += vN * heave(vec3(ride(vW.xz), vW.y - uTurn.z).xzy) * uSwell * 0.7;`,
};
const ATTR = { solid: 'attribute vec3 aSoft, aRound, aBend, aTurned; attribute vec2 aRim; attribute vec4 aOut;\n', sea: '', skin: '' };

export const NET = `
const mat2 TILT = mat2(0.6, 0.8, -0.8, 0.6);
// ripples of two sizes crossing each other. xy: slope, z: height 0..1
vec3 ripples(vec2 p, float fine) { vec4 a = texture2D(uPic, p / 13.0 + uTime * vec2(0.034, 0.021)), b = texture2D(uPic, TILT * p / 8.3 + uTime * vec2(0.040, -0.047)), c = texture2D(uPic, p.yx / 3.7 + uTime * vec2(-0.071, 0.058)); vec2 s = b.rg * 2.0 - 1.0; return vec3(a.rg * 2.0 - 1.0 + vec2(0.6 * s.x + 0.8 * s.y, -0.8 * s.x + 0.6 * s.y) + (c.gr * 2.0 - 1.0) * 0.55 * fine, (a.a + b.a) * 0.5); }
// light that came down through the waves, around 0: a few broad, soft patches
float dapple(vec2 p) { return (texture2D(uPic, p / 27.0 + uTime * vec2(0.007, 0.004), 2.0).b + texture2D(uPic, TILT * p / 19.0 + uTime * vec2(-0.006, 0.006), 2.0).b) - 1.0; }
// metres from the camera's plane to whatever was drawn at a place on the screen
float farAt(vec2 uv) { float n = uView.z, f = uView.w; return min(n * f / max(f - textureLod(uDepth, uv, 0.0).r * (f - n), 1e-5), f); }
float mineAt() { float n = uView.z, f = uView.w; return min(n * f / max(f - gl_FragCoord.z * (f - n), 1e-5), f * 0.999); }
// 1 where what was drawn faces up, so that light from above falls on it. It looks 2 dots to each side, so a thin ledge on a wall stays calm.
// It works in the camera's own space from the picture alone: what a triangle hands over can run off to infinity at its edge, and showed as black dots
vec3 spotAt(vec2 uv) { return vec3((uv * 2.0 - 1.0) / uLens.xy, -1.0) * farAt(uv); }
float flatAt(vec2 uv, vec3 up) { vec2 e = 2.0 / uView.xy; vec3 n = cross(spotAt(uv + vec2(e.x, 0.0)) - spotAt(uv - vec2(e.x, 0.0)), spotAt(uv + vec2(0.0, e.y)) - spotAt(uv - vec2(0.0, e.y))); return smoothstep(0.2, 0.85, dot(n, up) / max(length(n), 1e-5)); }
// the sky as the water mirrors it
vec3 skyAt(float h) { return mix(mix(uLow, uSky, smoothstep(0.0, 0.35, h)), uTop, smoothstep(0.35, 1.0, h) * 0.6); }
`;

const FRAG = /* glsl */`
  vec4 bed = bedAt(vW.xz); vec3 N = normalize(vN); float dist = max(length(cameraPosition - vW), 0.01), near = 1.0 - smoothstep(30.0, 110.0, dist); bool flatTop = N.y > 0.9;
  #ifdef SEA
    if (bed.b < -0.03) discard; // the sea does not run through a pool that reaches below it
  #else
    if (abs(N.y) < 0.9 && vOpen.x < 0.02) discard; // against land, or against more water
    if (N.y < -0.9 ? bed.a > 0.5 : flatTop && bed.a < -0.5) discard; // lies on the ground, or against a ceiling (for whoever falls up, that is the ground)
  #endif
  // ---- the ripples: three flat projections, blended by the way it faces. z: where flecks of light can stand
  vec3 Q = vec3(ride(vW.xz), vW.y - uTurn.z).xzy, Nq = vec3(turned(N.xz), N.y).xzy, W = pow(abs(Nq) + 1e-4, vec3(4.0)); W /= W.x + W.y + W.z; vec3 tilt = vec3(0.0); float high = 0.0;
  vec2 run = uFlow * uTime; float fine = 1.0 - smoothstep(8.0, 30.0, dist);
  if (W.y > 0.02) { vec3 s = ripples(Q.xz - run, fine); tilt += vec3(s.x, 0.0, s.y) * W.y; high += s.z * W.y; } if (W.x > 0.02) { vec3 s = ripples(Q.zy + vec2(3.7, 0.0), fine); tilt += vec3(0.0, s.y, s.x) * W.x; high += s.z * W.x; } if (W.z > 0.02) { vec3 s = ripples(Q.xy + vec2(8.1, 0.0), fine); tilt += vec3(s.x, s.y, 0.0) * W.z; high += s.z * W.z; }
  high /= dot(W, step(vec3(0.02), W)); tilt.xz = unturned(tilt.xz); tilt -= N * dot(tilt, N);
  float facing = dot(N, V);
  if (facing > 0.0 && BACK < 0.5) {
    float nv = clamp(facing, 0.0, 1.0), held = 0.0, reach_, up = 0.0, low = 0.0; vec3 spot = vW; vec2 uv = gl_FragCoord.xy / uView.xy;
    // ---- what is seen through it, shaken a little by the ripples
    if (uGrabOn > 0.5) {
      float m = mineAt(), out_ = uExitOn > 0.5 ? textureLod(uExit, uv, 0.0).r : 0.0, z = farAt(uv);
      #ifdef SEA
        float ends = 1e5;
      #else
        float ends = out_ > m ? out_ : m + uThick * max(facing, 0.3);
      #endif
      float room = clamp(min(z, ends) - m, 0.0, 4.0); vec3 sh = (viewMatrix * vec4(-tilt * mix(0.20, 0.09, uFree) - N * (1.0 - nv) * 0.05, 0.0)).xyz; off = clamp(sh.xy * uLens.xy * 0.5 * room / max(m + room, 0.5), -0.05, 0.05); vec2 rimd = min(uv, 1.0 - uv); off *= smoothstep(0.0, 0.08, min(rimd.x, rimd.y)); // nothing to fetch from beyond the picture's edge
      float zz = farAt(clamp(uv + off, 0.002, 0.998));
      if (uFree > 0.5) { if (z < ends || zz < ends) { off = vec2(0.0); zz = z; } } // whatever is inside a hanging body keeps its place: bent, it would show beside itself
      else { off *= clamp((min(zz, ends) - m) / max(room, 0.05), 0.0, 1.0); zz = farAt(clamp(uv + off, 0.002, 0.998)); if (zz < m) { off = vec2(0.0); zz = z; } }
      reach_ = max(min(zz, ends) - m, 0.0) * dist / m; spot = vW - V * reach_; if (zz < ends) { up = flatAt(uv, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); low = reach_ * max(V.y, 0.25); }
      vec3 h = vW - V * ((zz - m) * dist / m) - uHero.xyz; float tall = dot(h, uHeroUp); h -= uHeroUp * tall; /* (the thing that is really seen there: measured to the far side of the water instead, the whole stretch of it beside him lost its colour, like a door) */ held = (1.0 - smoothstep(0.5, 1.6, zz - ends)) * (1.0 - smoothstep(0.7, 1.1, length(h) / uHero.w)) * smoothstep(0.02, 0.12, tall) * (1.0 - smoothstep(2.5, 2.9, tall / uHero.w)); // Lad himself
    } else { reach_ = max(bed.g, 0.0) / max(V.y, 0.3); if (vOpen.x > 0.5) reach_ = min(reach_, uThick); }
    if (uFree > 0.5) reach_ = 2.6; // one even colour, edge to edge
    float murk = 1.0 - exp(-(reach_ * 0.20 + 0.20) * uClear); col = mix(mix(uShal, uMid, smoothstep(0.05, 0.5, murk)), uDeep, smoothstep(0.45, 1.0, murk)); al = murk * 0.94; if (uFree > 0.5) { col = uMid; al = 0.62; }
    dye = exp(-reach_ * vec3(0.30, 0.07, 0.03) * uClear) * (1.0 + dapple(ride(spot.xz)) * up * near * 0.34 * exp(-low * 0.06) * smoothstep(0.0, 0.8, low)); stain = uFree > 0.5 ? 0.12 : 0.2 + smoothstep(0.1, 2.6, reach_) * 0.55;
    al *= 1.0 - held * 0.42; stain *= 1.0 - held; dye = mix(dye, vec3(0.86, 0.97, 1.0), held);
    if (uGrade.w > 0.25) col *= 0.62;
    // ---- broad, barely there: lighter and darker water
    float wind = texture2D(uPic, (Q.xz + Q.y * vec2(0.7, -0.6)) / 37.0 + uTime * vec2(0.009, 0.005), 1.0).b; col *= 1.0 + (wind - 0.5) * 0.12;
    // ---- the world in it, mirrored: first a few steps along the mirrored look for what stands near, then whatever lies far off in that direction, else the plain sky
    vec3 B = normalize(N - tilt * mix(0.05, mix(0.17, 0.14, uFree), 1.0 - smoothstep(12.0, 75.0, dist))); if (dot(B, V) < 0.02) B = normalize(B + V * (0.02 - dot(B, V)));
    float nb = clamp(dot(B, V), 0.0, 1.0); vec3 R = reflect(-V, B); if (N.y > 0.5) R.y = abs(R.y); mir = skyAt(abs(R.y)); { float k = texture2D(uPic, R.xz / (abs(R.y) + 0.35) * 0.21 + vec2(0.31, 0.12) + uTime * 0.003, 2.0).b; mir = mix(mir * 0.92, uLow * 1.12, smoothstep(0.45, 0.85, k) * mix(0.80, 0.50, uFree)); } // soft clouds of light, for the ripples to break up
    mir *= mix(1.0, 0.5, step(0.25, uGrade.w)); mirA = (0.13 + 0.87 * pow(1.0 - nb, 3.0)) * mix(0.84, 0.78, uFree);
    if (uGrabOn > 0.5) {
      // the picture is found as in still water, and only then shaken by the ripples: looked up ripple by ripple it would fall apart into grains
      vec2 wide = texture2D(uPic, Q.xz / 31.0 + uTime * vec2(0.021, 0.013)).rg + texture2D(uPic, TILT * Q.xz / 23.0 + uTime * vec2(0.017, -0.024)).rg - 1.0; vec3 calm = vec3(wide.x, 0.0, wide.y) * W.y; calm.xz = unturned(calm.xz); // longer ripples than the surface shows: they give a mirrored tree its smooth, wavy edge
      vec3 r = (viewMatrix * vec4(reflect(-V, normalize(N - calm * 0.05)), 0.0)).xyz, o = (viewMatrix * vec4(vW, 1.0)).xyz, sh = (viewMatrix * vec4(tilt * mix(1.0, 0.22, W.y) + calm, 0.0)).xyz; float got = 0.0; vec2 to = vec2(0.5), shake = (sh.xy - vec2(0.0, sh.z)) * vec2(0.022, 0.050) * mix(0.25, 1.0, 1.0 - smoothstep(6.0, 60.0, dist));
      #define ONSCREEN(q) ((q).xy * uLens.xy / -(q).z * 0.5 + 0.5)
      // plain loops of a fixed length, and textureLod in them: a loop that can stop early around an ordinary texture read can take a Windows driver minutes to build
      if (flatTop && dist < 60.0) { float t = 0.5, was = 0.0, lo = 0.0, hi = 0.0, on = 1.0;
        for (int i = 0; i < 5; i++) { vec3 q = o + r * t; q.z = min(q.z, -0.05); vec2 at = ONSCREEN(q); float z = farAt(at), inside = step(0.0, at.x) * step(at.x, 1.0) * step(0.0, at.y) * step(at.y, 1.0) * step(q.z, -0.1); on *= inside; // off the picture once: no further
          if (got < 0.5 && on > 0.5 && z < -q.z && z > -q.z - (t - was) * 1.6 - 0.5) { got = 1.0; lo = was; hi = t; } was = t; t *= 2.3; }
        for (int k = 0; k < 3; k++) { float m = (lo + hi) * 0.5; vec3 h = o + r * m; h.z = min(h.z, -0.05); if (farAt(ONSCREEN(h)) < -h.z) hi = m; else lo = m; }
        if (got > 0.5) { vec3 h = o + r * hi; to = ONSCREEN(h); } }
      if (got < 0.5 && r.z < -0.02) { to = ONSCREEN(r); got = smoothstep(dist * 1.5, dist * 2.5 + 8.0, farAt(clamp(to + shake, 0.0, 1.0))); }
      to += shake;
      vec2 e = min(to, 1.0 - to); got *= smoothstep(0.0, 0.10, e.x) * smoothstep(0.0, 0.16, e.y); mir = mix(mir, textureLod(uGrab, clamp(to, 0.002, 0.998), 0.0).rgb, got);
    }
    // ---- the sun on the small faces of the ripples: sparks, not a smear
    vec3 H = normalize(V + uSun); float sp = max(dot(normalize(N - tilt * 0.42), H), 0.0), sw = fwidth(sp) * 1.5; float spark = smoothstep(0.9930 - sw, 0.9975 + sw, sp);
    mir += uGlow * uLow * (spark * 1.1 + pow(sp, 30.0) * 0.16) / max(mirA, 0.25) * min(mirA + 0.15, 1.0); mirA = max(mirA, spark * 0.85);
    // ---- a splash: a thin broken ring that jumps out and is gone
    float ring = 0.0;
    for (int i = 0; i < ${RINGS}; i++) { float age = (uTime - uRings[i].w) * 1.7; if (age >= 1.0 || age < 0.0) continue; float r = uPower[i] * (0.35 + 1.25 * (1.0 - (1.0 - age) * (1.0 - age))), d = abs(length(vW - uRings[i].xyz) - r + (high - 0.5) * 0.35), w = 0.11 * (1.0 - age * 0.6); ring = max(ring, (1.0 - smoothstep(w * 0.5, w, d)) * smoothstep(age * 0.75, age * 0.75 + 0.12, high + 0.12) * (1.0 - age * age)); }
    ring *= 0.8; col = mix(col, uGlow, ring); al = mix(al, 1.0, ring * 0.85); mirA *= 1.0 - ring;
    // ---- foam where land breaks the surface
    if (flatTop && bed.r < 2.4) {
      vec2 F = Q.xz; float s = max(bed.r, 0.0), beach = 1.0 - smoothstep(0.1, 0.8, bed.g - bed.r * 0.5), wide = mix(0.5, 1.3, beach), foam = 0.0, fa = fwidth(s) + 0.012;
      float grain = (texture2D(uPic, F / 6.1 + uTime * vec2(0.021, -0.012)).a + texture2D(uPic, TILT * F / 4.7 + uTime * vec2(-0.018, 0.022)).a) * 0.5, lag = texture2D(uPic, F / 41.0, 1.0).b * 0.6 + uTime * 0.27;
      for (int i = 0; i < 2; i++) { // one wash after another: it runs in as an unbroken line, and the film it leaves tears and dissolves
        float t = fract(lag + float(i) * 0.5), at = wide * mix(1.0, 0.05, 1.0 - pow(1.0 - min(t / 0.62, 1.0), 1.7)) + (grain - 0.5) * 0.12 * wide, d = s - at, fade = smoothstep(0.0, 0.25, t) * (1.0 - smoothstep(0.55, 1.0, t));
        float w = 0.05 + 0.07 * grain, line = smoothstep(-fa - 0.02, 0.0, d) * (1.0 - smoothstep(w, w + 0.03 + fa, d)), film = smoothstep(0.0, 0.05, d) * (1.0 - smoothstep(0.05, 0.5 * wide, d)) * smoothstep(0.34 + t * 0.4, 0.50 + t * 0.4, grain);
        foam = max(foam, (line * smoothstep(0.55 * t, 0.55 * t + 0.12, grain + 0.10) * 0.9 + film * 0.42) * fade); }
      foam = max(foam, (1.0 - smoothstep(0.02, 0.05 + 0.13 * grain + fa, s)) * 0.72); foam = clamp(foam, 0.0, 1.0) * mix(0.45, 1.0, near); // and a thin wet edge against the land, always
      col = mix(col, vec3(0.96, 0.99, 1.0), foam); al = mix(al, 1.0, foam); dye = mix(dye, vec3(1.0), foam); stain *= 1.0 - foam; mirA *= 1.0 - foam;
    }
  } else { // from inside: a clear window straight ahead, and round it the water mirrors its own blue
    float c = clamp(-facing, 0.0, 1.0), win = smoothstep(0.42, 0.72, c + (high - 0.5) * 0.10); col = mix(mix(uDeep, uMid, 0.7), mix(uShal, uLow, 0.4), win * 0.7 + 0.08); al = mix(0.82, 0.26, win);
    off = (viewMatrix * vec4(tilt, 0.0)).xy * 0.006; dye = vec3(0.86, 0.98, 1.0);
  }
`;

const waterUniforms = () => ({ uTime: shared.time, uGrade: shared.grade, uSky: LOOK.sky, uTop: LOOK.top, uLow: LOOK.low, uPic: { value: waves() }, uGrab: LOOK.grab, uDepth: LOOK.depth, uGrabOn: LOOK.grabOn, uView: LOOK.view, uExit: LOOK.exit, uExitOn: LOOK.exitOn, uLens: LOOK.lens, uRings: LOOK.rings, uPower: LOOK.power, uHero: LOOK.hero, uHeroUp: LOOK.heroUp });
const PLACE = 'mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;';
function own(o, sea) {
  const [s, m, d] = o.tones || TONES.water;
  return { uShal: { value: srgb(s) }, uMid: { value: srgb(m) }, uDeep: { value: srgb(d) }, uSwell: { value: o.swell ?? 0.05 }, uClear: { value: o.clear ?? 1 }, uFlow: { value: new THREE.Vector2(...(o.flow || [0, 0])) }, uThick: { value: o.thick ?? 3 }, uFree: { value: sea ? 0 : 1 }, uBed: { value: sea ? NOSHORE : NOBED }, uBedAt: { value: new THREE.Vector4(-1e4, -1e4, 2e4, 2e4) }, uRide: { value: V4() }, uTurn: { value: new THREE.Vector4(1, 0, 0, 0) } };
}
function surface(kind, U, back) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, premultipliedAlpha: true, depthWrite: false, side: kind === 'sea' ? THREE.DoubleSide : back ? THREE.BackSide : THREE.FrontSide, forceSinglePass: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, waterUniforms()); const def = (kind === 'sea' ? '#define SEA\n' : '') + `#define BACK ${back ? '1.0' : '0.0'}\n#define TB_OWN uMid\n`;
    sh.vertexShader = ATTR[kind] + HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT[kind]).replace('#include <project_vertex>', 'vec4 ' + PLACE).replace('#include <worldpos_vertex>', '#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0\nvec4 worldPosition = vec4(vW, 1.0);\n#endif');
    sh.fragmentShader = def + HEAD + `uniform vec4 uRings[${RINGS}]; uniform float uPower[${RINGS}];\n` + NET + sh.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);')
      .replace('#include <opaque_fragment>', `
        vec3 col = uMid, more = vec3(0.0), dye = vec3(1.0), uGlow = vec3(1.0, 0.98, 0.92); float al = 1.0, stain = 0.0, mirA = 0.0; vec3 mir = vec3(0.0); vec2 off = vec2(0.0);
        #if NUM_DIR_LIGHTS > 0
          vec3 uSun = normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz);
        #else
          vec3 uSun = vec3(0.4, 0.8, 0.4);
        #endif
        vec3 V = normalize(cameraPosition - vW);
        vec3 Lit = max(outgoingLight, 0.0); Lit = mix(vec3(dot(Lit, vec3(0.3, 0.5, 0.2))), Lit, 0.35); Lit = pow(Lit, vec3(0.72)) * 1.04;
        #if NUM_DIR_LIGHTS > 0
          if (BACK > 0.5 || dot(vN, V) < 0.0) { // seen from inside, no shadow lies on it: the light comes through there
            vec3 open_ = reflectedLight.indirectDiffuse + directionalLights[0].color * max(dot(normal, directionalLights[0].direction), 0.0) * RECIPROCAL_PI * diffuseColor.rgb; Lit = mix(vec3(dot(open_, vec3(0.3, 0.5, 0.2))), open_, 0.35); Lit = pow(max(Lit, 0.0), vec3(0.72)) * 1.04; }
        #endif
        ${FRAG}
        { vec3 gl = uGrade.rgb; col *= mix(Lit, vec3(1.0), 0.15); col = mix(col, vec3(dot(col, vec3(0.299, 0.587, 0.114))), uGrade.w) * gl; more *= Lit * gl * (1.0 - uGrade.w); }
        outgoingLight = col; diffuseColor.a = clamp(al, 0.0, 1.0);
        #include <opaque_fragment>`)
      // own colour, and what is behind it: there already, so only the difference that bending and dyeing make is added
      .replace('#include <premultiplied_alpha_fragment>', `gl_FragColor.rgb *= gl_FragColor.a; gl_FragColor.rgb += more; if (uGrabOn > 0.5) { vec2 uv = gl_FragCoord.xy / uView.xy; vec3 seen = textureLod(uGrab, clamp(uv + off, 0.002, 0.998), 0.0).rgb; if (failed(seen)) seen = uMid; seen = mix(seen, dot(seen, vec3(0.35, 0.45, 0.2)) * vec3(0.30, 1.35, 1.75), stain); // earth and stone turn blue, not grey
        // Never take away more than is there: where the edge of something runs through a dot, its four samples differ from the one copied colour, and a sample that is
        // darker than that would end up below black, a black fleck. So as much of it as would have to be taken away is covered instead: the same colour comes out
        vec3 there = textureLod(uGrab, uv, 0.0).rgb; there = failed(there) ? vec3(0.0) : max(there, 0.0); vec3 all_ = gl_FragColor.rgb + max(seen, 0.0) * dye * (1.0 - gl_FragColor.a), part = all_ / max(there, 1e-4); float keep = clamp(min(1.0 - gl_FragColor.a, min(part.r, min(part.g, part.b))), 0.0, 1.0);
        gl_FragColor = vec4(max(all_ - there * keep, 0.0), 1.0 - keep); }
        gl_FragColor.rgb = mix(gl_FragColor.rgb, max(mir, 0.0), mirA); gl_FragColor.a = 1.0 - (1.0 - gl_FragColor.a) * (1.0 - mirA);
        if (failed(mir)) mir = uTop; if (failed(gl_FragColor.rgb) || max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)) > 1e3) gl_FragColor = vec4(uMid * 0.5, 0.5);`);
  };
  mat.customProgramCacheKey = () => 'tbSea5' + kind + (back ? 'b' : ''); mat.userData.water = { kind, uniforms: U }; mat.userData.noBatch = mat.userData.ownColours = true; return mat;
}
// how far away the far side of the body is, for beforeFrame()
function exitMaterial(kind, U) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...waterUniforms() }, side: THREE.BackSide, vertexShader: ATTR[kind] + HEAD + `varying float vFar; void main() { ${VERT[kind]} vec4 mvPosition; ${PLACE} vFar = -mvPosition.z; }`, fragmentShader: HEAD + 'varying float vFar; void main() { if (vOpen.x < 0.02 && abs(vN.y) < 0.9) discard; gl_FragColor = vec4(vFar, 0.0, 0.0, 1.0); }', toneMapped: false });
}
export function bodyMaterials(kind, o = {}) { const U = own(o, kind === 'sea'), front = surface(kind, U, false); if (kind === 'sea') return { front }; front.userData.exit = exitMaterial(kind, U); return { front, back: surface(kind, U, true) }; }

const uniformsOf = (mat) => mat.userData.water.uniforms;
export function setBed(mat, b) { // the back shares its front's
  const U = uniformsOf(mat); const was = U.uBed.value, sea = mat.userData.water.kind === 'sea'; if (was !== NOBED && was !== NOSHORE) U.uBed.value.dispose();
  const lies = sea || (b && b.open < 0.6); if (mat.userData.mesh) mat.userData.mesh.renderOrder = sea ? ORDER.sea : lies ? ORDER.lying : ORDER.free;
  if (!b) { U.uBed.value = sea ? NOSHORE : NOBED; U.uFree.value = sea ? 0 : 1; U.uBedAt.value.set(-1e4, -1e4, 2e4, 2e4); return; }
  U.uBed.value = b.texture ||= bedTexture(b); U.uFree.value = sea || b.open < 0.6 ? 0 : 1; U.uBedAt.value.set(b.ox, b.oz, b.w, b.d);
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
// Where the graphics card was reset (the browser takes it back now and then), the copy is gone with everything else and is made anew.
let copy = null, stamp = -1, at = null, under = 0, unfit = false, seen = -1e9, frames = 0; const PALE = new THREE.Color(0xb4f1ff);
// drawn after Lad (silhouette.js HERO_ORDER 20), whose face is see-through paint and would otherwise stay dry; hanging water last, for it shows the other waters through it
const ORDER = { sea: 21, lying: 22, free: 23 };
export const seesWater = () => ++frames - seen < 45; // asked once a frame (counted in frames: on a slow machine one frame can take long)
export function grab(renderer, scene, camera, order = 0) { // order: of the water about to be drawn; Infinity: the view from inside, over everything
  if (scene?.fog) { const f = scene.fog.color; LOOK.light.value = Math.min(1, 1.15 * (0.25 * f.r + 0.55 * f.g + 0.2 * f.b) / 0.62); } // by night the water has little to mirror
  if (scene && (scene !== grab.scene || !grab.dome?.parent)) { grab.scene = scene; grab.dome = scene.getObjectByName('skyDome'); } const S = grab.dome?.material?.uniforms; if (S?.top) { LOOK.top.value.copy(S.top.value); LOOK.sky.value.copy(S.mid.value); LOOK.low.value.copy(S.horizon.value); } else { LOOK.sky.value.copy(PALE).multiplyScalar(LOOK.light.value); }
  seen = frames; const rt = renderer.getRenderTarget(), f = renderer.info.render.frame, first = stamp !== f || at !== rt, again = !first && order > under && order >= ORDER.free; under = first ? order : Math.max(under, order); if (!first && !again) return;
  stamp = f; at = rt; if (first) LOOK.grabOn.value = 0; if (!rt?.userData?.waterCopy || unfit) return;
  const gl = renderer.getContext(), of = (t) => renderer.properties.get(t), { width: w, height: h } = rt, made = !copy || copy.width !== w || copy.height !== h || !of(copy).__webglFramebuffer;
  if (made) {
    copy?.depthTexture.dispose(); copy?.dispose(); copy = new THREE.WebGLRenderTarget(w, h, { type: rt.texture.type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    renderer.initRenderTarget(copy); for (let n = 0; n < 8 && gl.getError(); n++);
  }
  const from = of(rt).__webglMultisampledFramebuffer || of(rt).__webglFramebuffer; if (!from) return;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, of(copy).__webglFramebuffer);
  gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, first ? gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT : gl.COLOR_BUFFER_BIT, gl.NEAREST); renderer.state.bindFramebuffer(gl.FRAMEBUFFER, from); gl.bindFramebuffer(gl.FRAMEBUFFER, from); // water writes no depth, so that is copied once
  if (made && !gl.isContextLost() && gl.getError()) { unfit = true; LOOK.grabOn.value = 0; console.warn('[water] this graphics card cannot copy the picture: plain water'); return; }
  LOOK.grab.value = copy.texture; LOOK.depth.value = copy.depthTexture; LOOK.grabOn.value = 1; LOOK.view.value.set(w, h, camera.near, camera.far);
}
export { waves, waterUniforms };
export function waterMesh(geo, mat) {
  const m = new THREE.Mesh(geo, mat), back = mat.side === THREE.BackSide; m.renderOrder = mat.userData.water.kind === 'sea' ? ORDER.sea : ORDER.free; m.castShadow = false; m.receiveShadow = true; m.userData.noBatch = true; if (back) { m.visible = false; m.renderOrder = ORDER.lying; m.name = 'waterInside'; } else mat.userData.mesh = m; // its inside is only drawn for an eye inside it (index.js)
  m.onBeforeRender = (r, s, c) => { grab(r, s, c, m.renderOrder); if (mat.userData.exit && r.getRenderTarget()?.userData?.waterCopy) seenBodies.set(m, frames); }; return m;
}
