// How the successor's water looks: one material family for every body of water, whatever its shape.
//
//   newWater(kind, { tint, deep, swell, flow, map, thick }) -> material      kind: 'top' flat surfaces | 'wall' the sides of water that stands free | 'skin' closed bodies (balls, tubes)
//   setBed(material, bedMap)       what lies under it (bed.js). Without one, the water is taken to be deep and far from any shore
//   waterMesh(geometry, material, order)   a mesh that also takes the copy of the picture (below)
//
// The water's colour comes from how much water you look through, the light net lies on the ground below it, and the foam follows the land. All
// of that is read from the bed map and from the place in the world, never from the shape of the piece. So pieces side by side match, and a
// new shape needs no drawing of its own.
//
// What is under the surface wavers as in Mario Galaxy: the picture drawn so far is copied once a frame, and the water adds the difference between
// that picture a little to the side and that picture straight on. Whatever is not in the copy simply does not waver.
import * as THREE from 'three';
import { shared } from '../gfx/materials.js';

const SIZE = 256;
const rnd = (a, b, s) => { const x = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return x - Math.floor(x); };
// One tiling picture, 4 fields: RG slope of soft waves, B net of light with rounded meshes, A soft blobs that break up the foam
let picture;
function waves() {
  if (picture) return picture;
  const N = SIZE, d = new Uint8Array(N * N * 4), h = new Float32Array(N * N);
  // waves: a few sines that fit the tile, in many directions
  const S = []; for (let n = 0; n < 26; n++) { const a = rnd(n, 1, 1) * Math.PI * 2, f = 2 + rnd(n, 2, 1) * 5, x = Math.round(Math.cos(a) * f), y = Math.round(Math.sin(a) * f), l = Math.hypot(x, y); if (l > 0.5) S.push([x, y, rnd(n, 3, 1) * 6.283, 1 / l ** 1.1]); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let v = 0; for (const [x, y, p, a] of S) v += Math.sin((x * i + y * j) / N * 6.28318 + p) * a; h[j * N + i] = v; }
  const cells = (n, seed, jit) => { const P = (a, b) => { a = ((a % n) + n) % n; b = ((b % n) + n) % n; return [0.5 + (rnd(a, b, seed) - 0.5) * jit, 0.5 + (rnd(a, b, seed + 9) - 0.5) * jit]; };
    return (u, v) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { const c = P(i + p, j + q), e = Math.hypot(i + p + c[0] - x, j + q + c[1] - y); if (e < a) { b = a; a = e; } else if (e < b) b = e; } return [a, b]; }; };
  const net = cells(6, 3, 0.86), blob = cells(9, 21, 0.7);
  for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) {
    const H = (a, b) => h[((b + N) % N) * N + (a + N) % N], u = i / N, v = j / N;
    const wx = 0.022 * Math.sin(6.283 * (2 * v + 0.2)) + 0.012 * Math.sin(6.283 * (3 * u + 4 * v)), wy = 0.022 * Math.sin(6.283 * (2 * u + 0.6)) + 0.012 * Math.sin(6.283 * (4 * u - 3 * v));
    const [a, b] = net(u + wx, v + wy), e = b - a, line = Math.exp(-((e / 0.17) ** 1.5)), [p] = blob(u + wx, v + wy);
    d[o] = 127.5 + THREE.MathUtils.clamp((H(i + 1, j) - H(i - 1, j)) * 4.2, -1, 1) * 127; d[o + 1] = 127.5 + THREE.MathUtils.clamp((H(i, j + 1) - H(i, j - 1)) * 4.2, -1, 1) * 127;
    d[o + 2] = line * 255; d[o + 3] = THREE.MathUtils.clamp(1.15 - p * 1.55, 0, 1) * 255;
  }
  const t = picture = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const srgb = (h) => new THREE.Color(h);
// shallow, middle, deep
export const TONES = { water: [0x74f2dc, 0x16ccf7, 0x0a8bf0] };
export const LOOK = { sky: { value: srgb(0xc9f1ff) }, grab: { value: null }, depth: { value: null }, grabOn: { value: 0 }, light: { value: 1 }, view: { value: new THREE.Vector4(0, 0, 1, 1) } };

const NOBED = (() => { const t = new THREE.DataTexture(new Float32Array([8, 6, 8, 0]), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; })();

const HEAD = /* glsl */`
uniform float uTime, uSwell, uClear; uniform vec3 uShal, uMid, uDeep, uSky; uniform vec2 uFlow; uniform sampler2D uPic, uBed, uGrab, uDepth; uniform vec4 uBedAt, uView; uniform float uGrabOn; uniform vec4 uRide, uTurn; uniform vec4 uGrade;
varying vec3 vW, vN; varying float vLow;
float swellAt(vec2 p) { return sin(dot(p, vec2(0.52, 0.23)) + uTime * 1.05) * 0.5 + sin(dot(p, vec2(-0.31, 0.68)) + uTime * 1.3) * 0.35 + sin(dot(p, vec2(0.95, -1.02)) - uTime * 1.6) * 0.15; }
vec2 slopeAt(vec2 p) { return vec2(0.52, 0.23) * cos(dot(p, vec2(0.52, 0.23)) + uTime * 1.05) * 0.5 + vec2(-0.31, 0.68) * cos(dot(p, vec2(-0.31, 0.68)) + uTime * 1.3) * 0.35 + vec2(0.95, -1.02) * cos(dot(p, vec2(0.95, -1.02)) - uTime * 1.6) * 0.15; }
// where a place on water that moves was when its map was made: its pattern travels with it
vec2 turned(vec2 p) { return vec2(p.x * uTurn.x - p.y * uTurn.y, p.x * uTurn.y + p.y * uTurn.x); }
vec2 ride(vec2 p) { return turned(p - uRide.xy) + uRide.zw; }
vec4 bedAt(vec2 p) { p = ride(p); return texture2D(uBed, (p - uBedAt.xy) / uBedAt.zw); }
`;
const VERT = {
  top: `vN = vec3(0.0, 1.0, 0.0); vW = (modelMatrix * vec4(transformed, 1.0)).xyz; vLow = 0.0;
    { vec4 b = bedAt(vW.xz); float calm = smoothstep(0.0, 1.6, min(b.r, b.b)); float y = swellAt(ride(vW.xz)) * uSwell * calm * (1.0 - smoothstep(50.0, 110.0, distance(vW, cameraPosition))); transformed.y += y / max(1e-3, length(modelMatrix[1].xyz)); vW.y += y; }`,
  wall: `vN = normalize(mat3(modelMatrix) * objectNormal); vW = (modelMatrix * vec4(transformed, 1.0)).xyz; vLow = aLow * length(modelMatrix[1].xyz);`,
  skin: `vN = normalize(mat3(modelMatrix) * (objectNormal / vec3(dot(modelMatrix[0].xyz, modelMatrix[0].xyz), dot(modelMatrix[1].xyz, modelMatrix[1].xyz), dot(modelMatrix[2].xyz, modelMatrix[2].xyz)))); vW = (modelMatrix * vec4(transformed, 1.0)).xyz; vLow = 0.0;
    { vec3 q = vec3(ride(vW.xz), vW.y - uTurn.z).xzy; float w = (sin(q.x * 1.25 + uTime * 1.9) * sin(q.y * 1.1 + uTime * 1.5) + 0.6 * sin(q.z * 1.45 - uTime * 2.1)) * uSwell;
      vec3 g = vec3(1.25 * cos(q.x * 1.25 + uTime * 1.9) * sin(q.y * 1.1 + uTime * 1.5), 1.1 * sin(q.x * 1.25 + uTime * 1.9) * cos(q.y * 1.1 + uTime * 1.5), 0.87 * cos(q.z * 1.45 - uTime * 2.1)) * uSwell;
      transformed += objectNormal * w / max(1e-3, length(modelMatrix[1].xyz)); vW += vN * w; vN = normalize(vN - (g - vN * dot(g, vN))); }`,
};
// two drifting copies of the net; only where both are bright does light gather, so it lives and never shows its repeat
export const NET = `
float net(vec2 p, float blur) { p += uFlow * uTime * 0.0;
  float a = texture2D(uPic, p / 9.6 + uTime * vec2(0.012, 0.008), blur).b, b = texture2D(uPic, mat2(0.77, 0.64, -0.64, 0.77) * p / 12.3 + uTime * vec2(-0.010, 0.009) + 0.37, blur).b;
  return min(a, b) * 0.9 + a * b * 0.75; }
vec2 ripple(vec2 p) { p -= uFlow * uTime; vec2 a = texture2D(uPic, p / 9.0 + uTime * vec2(0.018, 0.011)).rg, b = texture2D(uPic, mat2(0.6, 0.8, -0.8, 0.6) * p / 5.3 + uTime * vec2(-0.017, 0.021)).rg; b = b * 2.0 - 1.0; return (a * 2.0 - 1.0) + vec2(0.6 * b.x - 0.8 * b.y, 0.8 * b.x + 0.6 * b.y) * 0.7; }
vec3 waterTone(float k) { return mix(mix(uShal, uMid, smoothstep(0.0, 0.52, k)), uDeep, smoothstep(0.45, 1.0, k)); }
// metres from the camera's plane to whatever was drawn at a place on the screen
float farAt(vec2 uv) { float n = uView.z, f = uView.w; return min(n * f / max(f - texture2D(uDepth, uv).r * (f - n), 1e-5), f); }
float mineAt() { float n = uView.z, f = uView.w; return min(n * f / max(f - gl_FragCoord.z * (f - n), 1e-5), f * 0.999); }
// 1 where what was drawn lies flat enough for light to gather on it. It looks 2 dots to each side, so a thin ledge on a wall does not sparkle.
// ray(uv) = the way from the eye through that dot, one metre deep; for one picture it changes evenly, so its two steps are enough
float flatAt(vec2 uv, vec3 ray, vec3 rx, vec3 ry) {
  vec2 e = 2.0 / uView.xy; vec3 a = (ray + rx * 2.0) * farAt(uv + vec2(e.x, 0.0)) - (ray - rx * 2.0) * farAt(uv - vec2(e.x, 0.0)), b = (ray + ry * 2.0) * farAt(uv + vec2(0.0, e.y)) - (ray - ry * 2.0) * farAt(uv - vec2(0.0, e.y));
  vec3 n = cross(a, b); return smoothstep(0.4, 0.85, abs(n.y) / max(length(n), 1e-6)); }
// nothing that stands in front of the water is ever drawn into it
vec3 behind(vec2 off, vec3 dye) { vec2 uv = gl_FragCoord.xy / uView.xy; vec2 to = clamp(uv + off, 0.002, 0.998); if (farAt(to) < mineAt()) to = uv; return texture2D(uGrab, to).rgb * dye - texture2D(uGrab, uv).rgb; }
`;
// each writes: col (the water's own colour), al (how much of what is behind it hides), more (light added on top), off (how far the view through it bends)
const FRAG = {
  top: `
    vec2 Q = ride(vW.xz);
    vec4 bed = bedAt(vW.xz); float dist = length(cameraPosition - vW), near = 1.0 - smoothstep(35.0, 120.0, dist);
    vec2 rp = ripple(Q), sl = slopeAt(Q) * uSwell * 1.4 + rp * 0.085 * mix(0.35, 1.0, near); vec3 N = normalize(vec3(-sl.x, 1.0, -sl.y)); float nv = clamp(dot(N, V), 0.0, 1.0);
    if (bed.b < -0.03) discard; // the sea does not run through a pool that reaches below it
    if (V.y > 0.0) {
      // how much water you look through, and where on the ground (or on Lad) you look: from the picture's depth, or else from the bed
      float through, g; vec2 floorAt; bool sees = uGrabOn > 0.5;
      float level = 1.0;
      if (sees) { // looked up at the place the waver points to, so that a shape under water has one outline
        vec2 uv = gl_FragCoord.xy / uView.xy; float m = mineAt(); off = -sl * clamp(max(farAt(uv) - m, 0.0) * 0.5, 0.0, 1.0) * 0.11 / max(dist * 0.12, 0.8);
        float z = farAt(clamp(uv + off, 0.002, 0.998)); if (z < m) { off = vec2(0.0); z = farAt(uv); }
        through = max(z - m, 0.0) * dist / m; g = through * V.y; floorAt = vW.xz - V.xz * through;
        vec3 ray = -V * dist / m; level = flatAt(uv, ray, dFdx(ray), dFdy(ray));
      }
      else { float down = max(V.y, 0.3); vec2 lean = V.xz / down * 0.72; g = max(bedAt(vW.xz - lean * max(bed.g, 0.0)).g, 0.0); floorAt = vW.xz - lean * g; through = g / down; }
      float k = 1.0 - exp(-mix(g, through, 0.5) * uClear);
      col = waterTone(k); al = mix(0.14, 0.96, pow(k, 1.9)); dye = exp(-through * vec3(0.52, 0.10, 0.045)); // red goes first, as in real water
      // broad, slow patches: water is never one flat colour
      float big = texture2D(uPic, (Q - uFlow * uTime) / 41.0 + uTime * 0.0021).r - 0.5; col *= 1.0 + big * 0.16 * near + (sl.x + sl.y) * 0.35;
      // the net of light on the ground below, and a fainter one held in the water itself
      float lie = net(ride(floorAt) + rp * 0.12, 0.0) * exp(-g * 0.5) * smoothstep(0.03, 0.35, g) * near * level; more += uSky * lie * 0.55;
      float held = net(Q * 0.62 + 17.0 + rp * 0.2, 0.0); col += (uSky - col) * held * 0.13 * mix(0.3, 1.0, near);
      // the sky in it, more towards the horizon
      float fr = pow(1.0 - nv, 4.0); col = mix(col, uSky, fr * 0.72); al = mix(al, 1.0, fr * 0.8);
      // sun: a loose road of glints towards it
      vec3 Nf = normalize(vec3(-sl.x * 2.6, 1.0, -sl.y * 2.6)); float sp = pow(max(dot(Nf, normalize(V + uSun)), 0.0), 420.0); sp = smoothstep(0.35, 0.62, sp) * near; more += vec3(1.0, 0.99, 0.94) * sp * 0.85;
      // foam: a soft white lip that breathes against the land, and a thinner line that lets go of it and fades out
      float blob = texture2D(uPic, Q / 5.2 + uTime * vec2(0.009, -0.007)).a, blob2 = texture2D(uPic, Q.yx / 3.4 - uTime * vec2(0.011, 0.006)).a;
      float breath = 0.5 + 0.5 * sin(uTime * 0.85 + Q.x * 0.21 + Q.y * 0.17), beach = 1.0 - smoothstep(0.1, 0.8, bed.g - bed.r * 0.5), s = bed.r / (1.0 + 1.5 * beach), aa = 0.03 + fwidth(s) * 0.6; // on a gentle beach the wash runs further out
      float lip = 1.0 - smoothstep(-aa, aa, s - (0.07 + 0.17 * blob * (0.75 + 0.35 * breath)));
      float go = fract(uTime * 0.16 + 0.12 * sin(Q.x * 0.13 + Q.y * 0.19)), at = mix(0.22, 1.05, go) + (blob2 - 0.4) * 0.16, wide = mix(0.075, 0.03, go);
      float line = (1.0 - smoothstep(wide, wide + aa + 0.03, abs(s - at))) * smoothstep(0.0, 0.12, go) * (1.0 - smoothstep(0.5, 1.0, go)) * smoothstep(0.16, 0.42, blob2 + 0.12);
      float wash = (1.0 - smoothstep(0.1, 0.75, s)) * 0.22, rim = 1.0 - smoothstep(0.03, 0.05 + fwidth(bed.b), bed.b); 
      float foam = max(max(lip, line * 0.62), wash); foam *= mix(0.6, 1.0, near); foam = max(foam, rim * 0.5);
      col = mix(col, vec3(0.965, 1.0, 1.0), foam); al = mix(al, 1.0, foam); more *= 1.0 - foam;
    } else { // from below: a bright, moving ceiling, clearest straight up
      float up = clamp(-V.y, 0.0, 1.0), h = net(Q * 0.8, 0.0); col = mix(mix(uDeep, uMid, 0.55), mix(uShal, uSky, 0.5), smoothstep(0.35, 0.9, up + h * 0.1) * 0.75 + h * 0.32); al = mix(0.94, 0.6, smoothstep(0.55, 0.9, up)); off = sl * 0.06;
    }`,
  wall: `
    vec2 Q = ride(vW.xz);
    float back = uGrabOn > 0.5 ? max(farAt(gl_FragCoord.xy / uView.xy) - mineAt(), 0.0) : 3.0;
    vec4 bed = bedAt(vW.xz + vN.xz * 0.02); if (bed.r < 0.035) discard; vec3 N = normalize(vN); bool front = dot(N, V) > 0.0; if (!front) N = -N; float nv = clamp(dot(N, V), 0.0, 1.0);
    float path = 0.7 + vLow * 0.7, k = 1.0 - exp(-path * uClear * 1.15); vec2 p = abs(vN.y) > 0.5 ? Q : vec2(dot(Q, turned(vec2(-vN.z, vN.x))), vW.y - uTurn.z); if (abs(vN.y) > 0.5 && bed.a > 0.5) discard;
    col = mix(waterTone(k), uShal, 0.18); al = mix(0.48, 0.84, k); vec2 rp = ripple(p); float h = net(p * 0.9 + vec2(0.0, uTime * 0.05), 0.0); col += (uSky - col) * h * 0.24 * (1.0 - 0.6 * k);
    float fr = pow(1.0 - nv, 3.0); col = mix(col, uSky, fr * 0.4); al = mix(al, 1.0, fr * 0.4);
    float lipW = 0.055 + 0.03 * texture2D(uPic, p / 4.0 + uTime * 0.01).a, lip = 1.0 - smoothstep(lipW, lipW + 0.02 + fwidth(vLow), vLow); col = mix(col, vec3(0.94, 1.0, 1.0), lip * 0.7); al = mix(al, 1.0, lip * 0.7);
    if (!front) al *= 0.45; else { al *= 0.85; dye = vec3(0.45, 0.80, 1.0); } off = rp * 0.012;`,
  skin: `
    vec3 N = normalize(vN), Q = vec3(ride(vW.xz), vW.y - uTurn.z).xzy, W = pow(abs(vec3(turned(N.xz), N.y).xzy), vec3(5.0)); W /= W.x + W.y + W.z; float dist = length(cameraPosition - vW);
    float h = net(Q.zy, 0.0) * W.x + net(Q.xz, 0.0) * W.y + net(Q.xy, 0.0) * W.z; vec2 rx = ripple(Q.zy), ry = ripple(Q.xz), rz = ripple(Q.xy); vec3 bump = vec3(0.0, rx.y, rx.x) * W.x + vec3(ry.x, 0.0, ry.y) * W.y + vec3(rz, 0.0) * W.z; 
    bool front = dot(N, V) > 0.0; if (!front) N = -N; vec3 B = normalize(N + bump * 0.07); float nv = clamp(dot(B, V), 0.0, 1.0), up = N.y * 0.5 + 0.5;
    if (front) {
      float k = 1.0 - exp(-uThick * nv * uClear * 0.55); col = mix(mix(uMid, uDeep, k * 0.55), uShal, smoothstep(0.35, 1.0, up) * 0.6); al = mix(0.30, 0.52, k); dye = mix(vec3(1.0), vec3(0.45, 0.93, 1.0), nv); col += (uSky - col) * h * 0.55 * (0.35 + 0.65 * up); al += h * 0.22;
      // a bright skin round the outline, as on a drop
      float fr = pow(1.0 - nv, 2.2); col = mix(col, mix(uShal, uSky, up), fr * 0.9); al = mix(al, 0.96, fr);
      float hi = dot(normalize(N + bump * 0.035), normalize(V + uSun)), lo = dot(N, normalize(V + normalize(uSun * vec3(-1.0, -0.2, -1.0)))); more += vec3(1.0) * (smoothstep(0.989, 0.993, hi) * 0.95 + smoothstep(0.975, 0.995, lo) * 0.28);
    } else { col = mix(mix(uDeep, uMid, up), uSky, h * 0.35); al = 0.42; }
    { vec3 Nv = mat3(viewMatrix) * B; off = -Nv.xy * (1.0 - nv) * 0.10 + Nv.xy * 0.0; }`,
};

const waterUniforms = () => ({ uTime: shared.time, uGrade: shared.grade, uSky: LOOK.sky, uPic: { value: waves() }, uGrab: LOOK.grab, uDepth: LOOK.depth, uGrabOn: LOOK.grabOn, uView: LOOK.view });
export function newWater(kind, o = {}) {
  const [s, m, d] = o.tones || TONES.water;
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }); // (three draws a back face as if it were a front one: the shader goes by the normal)
  const U = { uShal: { value: srgb(s) }, uMid: { value: srgb(m) }, uDeep: { value: srgb(d) }, uSwell: { value: o.swell ?? 0.05 }, uClear: { value: o.clear ?? 0.5 }, uFlow: { value: new THREE.Vector2(...(o.flow || [0, 0])) }, uThick: { value: o.thick ?? 3 }, uBed: { value: NOBED }, uBedAt: { value: new THREE.Vector4(-1e4, -1e4, 2e4, 2e4) }, uRide: { value: new THREE.Vector4() }, uTurn: { value: new THREE.Vector4(1, 0, 0, 0) } };
  if (kind === 'wall') { mat.polygonOffset = true; mat.polygonOffsetFactor = 1; mat.polygonOffsetUnits = 2; }
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, waterUniforms());
    sh.vertexShader = (kind === 'wall' ? 'attribute float aLow;\n' : '') + HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT[kind]);
    sh.fragmentShader = HEAD + 'uniform float uThick;\n' + NET + sh.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);')
      .replace('#include <opaque_fragment>', `
        vec3 col = uMid, more = vec3(0.0), dye = vec3(1.0); float al = 1.0; vec2 off = vec2(0.0);
        #if NUM_DIR_LIGHTS > 0
          vec3 uSun = normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz);
        #else
          vec3 uSun = vec3(0.4, 0.8, 0.4);
        #endif
        vec3 V = normalize(cameraPosition - vW);
        ${FRAG[kind]}
        { vec3 L = max(outgoingLight, 0.0); L = mix(vec3(dot(L, vec3(0.3, 0.5, 0.2))), L, 0.35); L = pow(L, vec3(0.72)) * 1.02; col *= L; more *= L; vec3 gl = uGrade.rgb; col = mix(col, vec3(dot(col, vec3(0.299, 0.587, 0.114))), uGrade.w) * gl; more *= gl * (1.0 - uGrade.w); }
        outgoingLight = col; diffuseColor.a = clamp(al, 0.0, 1.0);
        #include <opaque_fragment>`)
      .replace('#include <premultiplied_alpha_fragment>', `gl_FragColor.rgb *= gl_FragColor.a; gl_FragColor.rgb += more; if (uGrabOn > 0.5) gl_FragColor.rgb += behind(off, dye) * (1.0 - gl_FragColor.a);`);
  };
  mat.customProgramCacheKey = () => 'tbSea1' + kind; mat.userData.water = { kind, uniforms: { ...U, uDeep: U.uDeep } }; mat.userData.noBatch = true;
  return mat;
}
export function setBed(mat, b) {
  const U = mat.userData.water.uniforms; if (U.uBed.value !== NOBED) U.uBed.value.dispose();
  if (!b) { U.uBed.value = NOBED; U.uBedAt.value.set(-1e4, -1e4, 2e4, 2e4); return; }
  U.uBed.value = b.texture ||= bedTexture(b); U.uBedAt.value.set(b.ox, b.oz, b.w, b.d);
}
// water that moves takes its map along: it was made with the body at `from`, which is now at `to` ({ x, z, yaw })
export function rideBed(mat, from, to) { const U = mat.userData.water.uniforms, a = to.yaw - from.yaw; U.uRide.value.set(to.x, to.z, from.x, from.z); U.uTurn.value.set(Math.cos(a), Math.sin(a), (to.y || 0) - (from.y || 0), 0); }
function bedTexture(b) {
  const h = new Uint16Array(b.data.length); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(b.data[i]);
  const t = new THREE.DataTexture(h, b.nx, b.nz, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
}

// ------------------------------------------------------------------ the copy of the picture drawn so far, with its depth
// Only a picture that is drawn into a target of ours can give its depth away (App draws the frame into one while there is water in sight, seesWater()).
// Drawn straight to the screen, or for a palette picture, the water falls back on what the bed map knows.
let copy = null, stamp = -1, at = null, seen = -1e9, frames = 0; const PALE = new THREE.Color(0xb4f1ff), size = new THREE.Vector2();
export const seesWater = () => ++frames - seen < 45; // asked once a frame (counted in frames: on a slow machine one frame can take long)
export function grab(renderer, scene, camera, again = false) {
  if (scene?.fog) { const f = scene.fog.color, l = Math.min(1, 1.15 * (0.25 * f.r + 0.55 * f.g + 0.2 * f.b) / 0.62); LOOK.light.value = l; LOOK.sky.value.copy(PALE).multiplyScalar(l).lerp(f, 0.28); } // by night the water has little to mirror
  seen = frames; const rt = renderer.getRenderTarget(), f = renderer.info.render.frame; if (stamp === f && at === rt && !again) return; stamp = f; at = rt; LOOK.grabOn.value = 0;
  if (!rt?.userData?.waterCopy) return; const gl = renderer.getContext(), of = (t) => renderer.properties.get(t), { width: w, height: h } = rt;
  if (!copy || copy.width !== w || copy.height !== h) {
    copy?.depthTexture.dispose(); copy?.dispose(); copy = new THREE.WebGLRenderTarget(w, h, { type: rt.texture.type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    renderer.initRenderTarget(copy);
  }
  const from = of(rt).__webglMultisampledFramebuffer || of(rt).__webglFramebuffer; if (!from) return;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, of(copy).__webglFramebuffer);
  gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); renderer.state.bindFramebuffer(gl.FRAMEBUFFER, from); gl.bindFramebuffer(gl.FRAMEBUFFER, from);
  LOOK.grab.value = copy.texture; LOOK.depth.value = copy.depthTexture; LOOK.grabOn.value = 1; LOOK.view.value.set(w, h, camera.near, camera.far); void size;
}
export { waves, waterUniforms };
export function waterMesh(geo, mat, order = 2) { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; m.castShadow = false; m.receiveShadow = true; m.onBeforeRender = grab; m.userData.noBatch = true; return m; }
