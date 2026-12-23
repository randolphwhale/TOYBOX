// The game's stylised WATER: one look shared by every pool, lake, sea, floating ball and tube.
//
//   poolWater({ outline, h, swell, y, scale })  flat-topped water: outline = [[x, z], ...] in metres, h = depth. Surface at y + h.
//                                         scale = size of the light patches (1 pools, 1.9 the sea)
//   skinWater(geometry)                   a body of water closed on all sides (ball, pill, tube); build it with ballSkin / tubeSkin
//   endlessWater({ h, swell })            a round sheet reaching the horizon, surface at y = 0, over a deep blue floor at -h. Move it with the camera in 2 m steps: the pattern stays put.
//   tickWater(t)                          sets the one shared clock (seconds). Call it once per frame.
//   WATER                                 the shared uniforms: clock, colours, sky and sun. Change them to tint all water at once.
//
// How it works. A body is one geometry drawn twice: first its far side (seen through the water, or from inside it), then its near
// side. Both are Lambert materials, so sun, shadow, night and fog all work. Everything is measured in metres in the world, so nothing
// stretches and two pools side by side join up. One 256 px texture holds four fields and is read twice, at two unrelated sizes and
// angles. Where the two drifting fields agree there is a soft patch of light, so the pattern never visibly repeats:
//   R, B  two smooth cloud fields      G  rounded bumps, which cut the scallops into the foam rim      A  small four-pointed glints
import { THREE, V3, TAU, clamp, mix, sstep, rng, smooth, roundPath, mergeGeos, M } from '../worldkit.js';

const lin = (h) => ({ value: new THREE.Color(h) });
export const WATER = {
  uT: { value: 0 }, uShal: lin(0x2cf2e6), uMid: lin(0x00b4f4), uDeep: lin(0x0a55d6), uSkyC: lin(0xc8f4ff),
  uSun: { value: V3(-0.45, 1, 0.72).normalize() },
};
export const tickWater = (t) => { WATER.uT.value = t; };

// ------------------------------------------------------------------ the texture
let TEXTURE;
function waterTex() {
  if (TEXTURE) return TEXTURE;
  const N = 256, d = new Uint8Array(N * N * 4);
  const cloud = (seed) => { // tiling gradient noise, two sizes
    const R = rng(seed), lay = [[5, 1], [9, 0.3]].map(([f, a]) => ({ f, a, g: Array.from({ length: f * f }, () => { const q = R() * TAU; return [Math.cos(q), Math.sin(q)]; }) }));
    const s = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    return (u, v) => { let o = 0; for (const { f, a, g } of lay) { const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j, c = (m, n) => { const e = g[((j + n) % f) * f + (i + m) % f]; return e[0] * (p - m) + e[1] * (q - n); }; o += a * mix(mix(c(0, 0), c(1, 0), s(p)), mix(c(0, 1), c(1, 1), s(p)), s(q)); } return o * 0.72 + 0.5; };
  };
  const spots = (n, seed, j) => { const R = rng(seed), P = Array.from({ length: n * n }, () => [0.5 + (R() - 0.5) * j, 0.5 + (R() - 0.5) * j, R()]);
    return (u, v, fn) => { const x = u * n, y = v * n, a = Math.floor(x), b = Math.floor(y); let o = 0; for (let k = -1; k <= 1; k++) for (let m = -1; m <= 1; m++) { const q = P[((b + k + n) % n) * n + (a + m + n) % n]; o = Math.max(o, fn(x - a - m - q[0], y - b - k - q[1], q[2])); } return o; }; };
  const A = cloud(11), B = cloud(47), S = spots(16, 5, 0.42), G = spots(7, 23, 0.6);
  const bump = (x, y, k) => Math.sqrt(Math.max(0, 1 - (x * x + y * y) / (0.42 + k * 0.2))) * (0.72 + k * 0.28);
  const star = (x, y, k) => { const r = 0.09 + k * 0.07, a = Math.abs(x) / r, b = Math.abs(y) / r; return clamp(1.25 - Math.pow(Math.pow(a, 0.62) + Math.pow(b, 0.62), 1 / 0.62)); };
  for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i += 4) { const u = k / N, v = j / N; d[i] = clamp(A(u, v)) * 255; d[i + 1] = S(u, v, bump) * 255; d[i + 2] = clamp(B(u, v)) * 255; d[i + 3] = G(u, v, star) * 255; }
  const t = TEXTURE = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// ------------------------------------------------------------------ the shader
const HEAD = /* glsl */`
uniform float uT, uSwell, uScale; uniform vec3 uShal, uMid, uDeep, uSkyC, uSun; uniform sampler2D uTex;
varying vec3 vW, vNw; varying vec4 vA; varying vec4 vB;
float tbSwell(vec2 p) { return sin(dot(p, vec2(0.71, 0.33)) + uT * 1.1) * 0.5 + sin(dot(p, vec2(-0.42, 0.93)) + uT * 1.37) * 0.35 + sin(dot(p, vec2(1.13, -1.31)) - uT * 1.7) * 0.15; }
vec2 tbSlope(vec2 p) { return vec2(0.71, 0.33) * cos(dot(p, vec2(0.71, 0.33)) + uT * 1.1) * 0.5 + vec2(-0.42, 0.93) * cos(dot(p, vec2(-0.42, 0.93)) + uT * 1.37) * 0.35 + vec2(1.13, -1.31) * cos(dot(p, vec2(1.13, -1.31)) - uT * 1.7) * 0.15; }
`;
// pool: aA = [metres to the edge, 0 top / 1 side wall / 2 floor, metres below the surface, depth of the pool], aB = [metres along the wall, height, 0 at the seam where the wall meets its own start, width of the foam]
const VPOOL = `
  vA = aA; vNw = normalize(mat3(modelMatrix) * objectNormal); vW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  transformed.y += tbSwell(vW.xz) * uSwell * mix(0.45, 1.0, smoothstep(0.0, 1.5, aA.x)) * (1.0 - min(aA.z / aA.w, 1.0)) * (1.0 - smoothstep(50.0, 120.0, distance(vW, cameraPosition)));
  vB = vec4(aA.y == 1.0 ? aB.xy : vW.xz, aA.y == 1.0 ? aB.z : 1.0, aB.w);`;
// skin: aA.xy, aA.zw = two flat maps of the skin in texture tiles, aB.x = how much of the second, aB.y = wobble 0..1
const VSKIN = `
  vA = aA; vB = aB;
  { vec3 q = transformed; float ub = uSwell * aB.y * smoothstep(0.05, 1.0, q.y), w = sin(q.x * 1.25 + uT * 1.9) * sin(q.y * 1.1 + uT * 1.5) + 0.6 * sin(q.z * 1.45 - uT * 2.1); transformed += objectNormal * w * ub;
    vec3 gr = vec3(1.25 * cos(q.x * 1.25 + uT * 1.9) * sin(q.y * 1.1 + uT * 1.5), 1.1 * sin(q.x * 1.25 + uT * 1.9) * cos(q.y * 1.1 + uT * 1.5), 0.87 * cos(q.z * 1.45 - uT * 2.1)) * ub;
    vNw = normalize(mat3(modelMatrix) * (objectNormal - (gr - objectNormal * dot(gr, objectNormal)))); }
  vW = (modelMatrix * vec4(transformed, 1.0)).xyz;`;
const FPOOL = `
  vec3 lit = sqrt(max(outgoingLight, 0.0)), V = cameraPosition - vW; float dist = length(V); V /= dist;
  lit = mix(lit, sqrt(lit), min(vA.y, 1.0) * 0.8); float near = 1.0 - smoothstep(60.0, 230.0, dist), wall = min(vA.y, 1.0), base = step(1.5, vA.y); vec2 p = vB.xy;
  vec4 a = texture2D(uTex, mat2(0.936, 0.352, -0.352, 0.936) * p / (8.3 * uScale) + uT * vec2(0.014, 0.008));
  vec4 b = texture2D(uTex, mat2(0.602, -0.799, 0.799, 0.602) * p / (12.7 * uScale) + uT * vec2(-0.007, 0.011) + 0.37);
  float gap = abs(a.r - b.b), web = 1.0 - smoothstep(0.0, 0.17, gap), glow = 1.0 - smoothstep(0.02, 0.3, gap);
  web = mix(0.3, web, near * (1.0 - 0.45 * smoothstep(15.0, 70.0, dist))); glow = mix(0.5, glow, near);
  vec2 sl = tbSlope(p) * near; vec3 N = normalize(vNw + vec3(-sl.x, 0.0, -sl.y) * 0.16 * (1.0 - wall));
  float facing = clamp(abs(dot(N, V)), 0.0, 1.0);
  #ifdef TB_BACK
    // seen from outside: the far walls and the floor, tinted by all the water in front of them, with the light dancing on the floor.
    // seen from inside: the walls, and the bright ceiling. Most of the colour sits here, BEHIND a swimmer, so Pip stays clear.
    float k = 1.0 - exp(-(0.1 + vA.z * 0.55)), fl = base;
    vec3 col = mix(mix(uShal, uMid, smoothstep(0.1, 0.62, k)), uDeep, smoothstep(0.55, 1.0, k) * 0.9); float al = mix(0.66, 0.92, k);
    col = mix(col, mix(uShal, uSkyC, 0.4), (web * 0.26 + glow * 0.4) * mix(0.18 * vB.z, 0.85 - 0.5 * k, fl));
    if (wall < 0.5) { col = mix(uMid, uSkyC, 0.3 + web * 0.45); al = 0.62 + web * 0.2; }
    lit = vec3(pow(dot(lit, vec3(0.333)), 0.4)) * 1.05; // seen from inside, no brown light from the ground
  #else
    float path = mix(vA.w / max(abs(V.y), 0.4), 0.55 + vA.z * 1.1, wall), rim = mix(smoothstep(0.0, 1.7, vA.x), 1.0, wall);
    float k = (1.0 - exp(-path * 0.42)) * mix(0.5, 1.0, rim);
    vec3 col = mix(mix(uShal, uMid, smoothstep(0.08, 0.6, k)), uDeep, smoothstep(0.5, 1.0, k) * 0.9);
    col *= 1.0 + ((sl.x - sl.y) * 0.1 + 0.07 * sin(p.x * 0.31 + p.y * 0.17 + uT * 0.2) * sin(p.y * 0.23 - p.x * 0.11)) * (1.0 - wall);
    float al = mix(0.24, 0.66, k);
    float light = (web * 0.24 + glow * 0.34) * mix(1.0, 0.22 * vB.z, wall) * smoothstep(0.2, 0.62, a.b * 0.5 + b.r * 0.5);
    col = mix(col, mix(uShal, uSkyC, 0.45), light); al += light * 0.25;
    float fr = pow(1.0 - facing, 4.0) * mix(0.6, 0.25, wall); col = mix(col, uSkyC, fr); al = mix(al, 1.0, fr);
    float gl = a.a * smoothstep(0.5, 0.62, b.r) * (1.0 - wall) * near; col = mix(col, vec3(1.0), gl); al = mix(al, 1.0, gl);
    // foam: a solid lip, then rounded scallops, then a faint wash behind them. It hangs a little over the edge as well
    float e = mix(vA.x, vA.z * 2.3, wall), br = 0.5 + 0.5 * sin(uT * 0.9 + p.x * 0.35 + p.y * 0.27);
    float reach = 0.045 + vB.w * mix(0.55, a.g, vB.z) * (0.25 + 0.1 * br), aa = 0.02 + fwidth(e) * 0.75;
    e += base * 9.0; float foam = 1.0 - smoothstep(reach - aa, reach + aa, e), wash = 1.0 - smoothstep(reach + 0.1, reach + 0.22 + aa, e);
    col = mix(col, vec3(0.97, 1.0, 1.0), max(foam * 0.96, wash * 0.3)); al = mix(al, 0.97, max(foam, wash * 0.3)); 
  #endif`;
const FSKIN = `
  vec3 lit = sqrt(max(outgoingLight, 0.0)), V = normalize(cameraPosition - vW), N = normalize(vNw);
  vec4 a = texture2D(uTex, vA.xy + uT * vec2(0.02, 0.012)), b = texture2D(uTex, vA.zw + uT * vec2(-0.013, 0.017) + 0.31);
  float gap = abs(mix(a.r - a.b, b.r - b.b, vB.x) + 0.05 * sin(uT * 0.7)), web = 1.0 - smoothstep(0.0, 0.16, gap), glow = 1.0 - smoothstep(0.03, 0.3, gap);
  float facing = clamp(abs(dot(N, V)), 0.0, 1.0), up = N.y * 0.5 + 0.5;
  #ifdef TB_BACK
    vec3 col = mix(mix(uDeep, mix(uMid, uShal, smoothstep(0.4, 1.0, up)), smoothstep(-0.2, 0.6, up)), uShal, glow * 0.3); float al = 0.78;
  #else
    vec3 col = mix(uDeep, mix(uMid, uShal, smoothstep(0.42, 0.95, up)), smoothstep(-0.1, 0.5, up)); float al = 0.24;
    float light = (web * 0.2 + glow * 0.34) * (0.35 + 0.65 * up); col = mix(col, mix(uShal, uSkyC, 0.35), light); al += light * 0.2;
    float fr = pow(1.0 - facing, 2.4); col = mix(col, mix(uShal, uSkyC, up), fr * (0.45 + 0.4 * up)); al = mix(al, 0.95, fr);
    float h = dot(N, normalize(uSun + V)), sp = smoothstep(0.972, 0.997, h + (glow - 0.5) * 0.006) * 0.62; col = mix(col, vec3(1.0), sp); al = mix(al, 1.0, sp);
  #endif
  lit = sqrt(sqrt(lit)) * mix(0.96, 1.06, up);`;

const MATS = new Map();
export function waterMat(kind = 'pool', back = false, swell = 0.03, scale = 1) {
  const key = [kind, back, swell, scale].join(); if (MATS.has(key)) return MATS.get(key);
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: back ? THREE.BackSide : THREE.FrontSide, polygonOffset: back, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  if (back) m.defines = { TB_BACK: '' };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, WATER, { uSwell: { value: swell }, uScale: { value: scale }, uTex: { value: waterTex() } });
    s.vertexShader = 'attribute vec4 aA, aB;\n' + HEAD + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (kind === 'pool' ? VPOOL : VSKIN));
    s.fragmentShader = HEAD + s.fragmentShader.replace('#include <opaque_fragment>', `{ ${kind === 'pool' ? FPOOL : FSKIN}\n outgoingLight = col * lit; diffuseColor.a = al; }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'tbWater' + kind + back; m.userData.water = true; MATS.set(key, m); return m;
}
// far side first, near side second: the water always sorts right, however it is turned
function body(geo, kind, swell, scale = 1) {
  const g = new THREE.Group(); g.userData.node = true;
  for (const back of [true, false]) { const m = new THREE.Mesh(geo, waterMat(kind, back, swell, scale)); m.name = back ? 'waterBack' : 'waterFront'; m.renderOrder = back ? 1 : 2; m.castShadow = false; m.receiveShadow = !back && kind === 'pool'; g.add(m); }
  geo.userData.worldUV = true; return g;
}
const geom = (o, idx) => { const g = new THREE.BufferGeometry(); for (const [k, [a, n]] of Object.entries(o)) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); if (idx) g.setIndex(idx); return g; };

// ------------------------------------------------------------------ outlines, in metres
export const boxOutline = (w, d, r = 0.06) => roundPath([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], Math.min(r, w / 4, d / 4), 2);
export const ovalOutline = (w, d) => { const n = clamp(Math.round(Math.PI * Math.max(w, d) / 0.45), 32, 128); return Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * w / 2, Math.sin(i / n * TAU) * d / 2]); };
const area = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
export function inside(P, x, z) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [e, f] = P[j]; if ((b > z) !== (f > z) && x < (e - a) * (z - b) / (f - b) + a) c = !c; } return c; }
const edgeDist = (P, x, z) => { let m = Infinity; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[j], ex = P[i][0] - a, ez = P[i][1] - b, t = clamp(((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1)); m = Math.min(m, (x - a - ex * t) ** 2 + (z - b - ez * t) ** 2); } return Math.sqrt(m); };
const box2 = (P) => P.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);

// ------------------------------------------------------------------ pools: an even grid, cut exactly along the outline, plus walls
function poolGeo(outline, h) {
  let P = outline.map((p) => [p[0], p[1]]); if (area(P) < 0) P.reverse();
  const [x0, z0, x1, z1] = box2(P), W = x1 - x0, D = z1 - z0, cell = Math.max(0.8, Math.max(W, D) / 26), nx = Math.max(1, Math.round(W / cell)), nz = Math.max(1, Math.round(D / cell)), cx = W / nx, cz = D / nz;
  { // give the outline a point wherever a grid line crosses it, so top and wall share every vertex
    const Q = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length], ts = []; for (const [k, o, c] of [[0, x0, cx], [1, z0, cz]]) { const a = (p[k] - o) / c, b = (q[k] - o) / c; for (let m = Math.ceil(Math.min(a, b)); m <= Math.max(a, b); m++) { const t = (m - a) / (b - a); if (t > 1e-4 && t < 1 - 1e-4) ts.push(t); } } Q.push(p); let l = 0; for (const t of ts.sort((a, b) => a - b)) if (t - l > 1e-4) { Q.push([mix(p[0], q[0], t), mix(p[1], q[1], t)]); l = t; } }); P = Q; }
  const pos = [], nor = [], A = [], B = [], idx = [], memo = new Map();
  const top = (x, z) => { const k = Math.round(x * 5e3) + ',' + Math.round(z * 5e3); let i = memo.get(k); if (i == null) { i = pos.length / 3; memo.set(k, i); const e = edgeDist(P, x, z); pos.push(x, h, z); nor.push(0, 1, 0); A.push(e < 1e-3 ? 0 : e, 0, 0, h); B.push(0, 0, 0, 0); } return i; };
  // an edge that starts and ends near a shore but crosses open water gets a point in the middle, or the foam would follow it across
  const split = (a, b) => { const e = (A[a * 4] + A[b * 4]) / 2; if (e > 0.4) return -1; const x = (pos[a * 3] + pos[b * 3]) / 2, z = (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2; return edgeDist(P, x, z) > e + (e ? 0.12 : 0.02) ? top(x, z) : -1; };
  const tri = (a, b, c) => { if (a === b || b === c || a === c) return; for (const [p, q, r] of [[a, b, c], [b, c, a], [c, a, b]]) { const m = split(p, q); if (m >= 0) { tri(p, m, r); tri(m, q, r); return; } } idx.push(a, c, b); };
  const cut = (S, k, v, sg) => { const o = []; for (let i = 0; i < S.length; i++) { const p = S[i], q = S[(i + 1) % S.length], a = (p[k] - v) * sg, b = (q[k] - v) * sg; if (a >= -1e-7) o.push(p); if ((a > 1e-7 && b < -1e-7) || (a < -1e-7 && b > 1e-7)) { const t = a / (a - b); o.push([mix(p[0], q[0], t), mix(p[1], q[1], t)]); } } return o; };
  for (let j = 0; j < nz; j++) { const c0 = z0 + j * cz, c1 = c0 + cz, row = cut(cut(P, 1, c0, 1), 1, c1, -1);
    for (let i = 0; i < nx; i++) {
      const a0 = x0 + i * cx, a1 = a0 + cx; let S = cut(cut(row, 0, a0, 1), 0, a1, -1); if (S.length < 3) continue; const ar = area(S); if (ar < 1e-6) continue;
      if (ar > cx * cz * 0.9999) { const [a, b, c, d] = [top(a0, c0), top(a1, c0), top(a1, c1), top(a0, c1)]; if (A[a * 4] && A[b * 4] && A[c * 4] && A[d * 4]) { (i + j) % 2 ? (tri(a, b, c), tri(a, c, d)) : (tri(a, b, d), tri(b, c, d)); continue; } S = [[a0, c0], [a1, c0], [a1, c1], [a0, c1]]; }
      S = S.filter((p, k) => { const q = S[(k + 1) % S.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 3e-4; }); if (S.length < 3) continue;
      const m = S.reduce((s, p) => [s[0] + p[0] / S.length, s[1] + p[1] / S.length], [0, 0]), convex = S.every((p, k) => { const q = S[(k + 1) % S.length], r = S[(k + 2) % S.length]; return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]) > -1e-6; });
      const V = S.map((p) => top(p[0], p[1]));
      if (convex) { const c = top(m[0], m[1]); V.forEach((v, k) => tri(c, v, V[(k + 1) % V.length])); continue; }
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(S.map((p) => new THREE.Vector2(p[0], p[1])), [])) {
        const f = [(S[a][0] + S[b][0] + S[c][0]) / 3, (S[a][1] + S[b][1] + S[c][1]) / 3]; if (!inside(P, f[0], f[1])) continue;
        const [u, v, w] = (S[b][0] - S[a][0]) * (S[c][1] - S[a][1]) - (S[b][1] - S[a][1]) * (S[c][0] - S[a][0]) > 0 ? [V[a], V[b], V[c]] : [V[a], V[c], V[b]];
tri(u, v, w);
      }
    } }
  { const n = pos.length / 3; for (const p of outline) { pos.push(p[0], 0.015, p[1]); nor.push(0, -1, 0); A.push(9, 2, h, h); B.push(0, 0, 0, 0); } // the floor
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outline.map((p) => new THREE.Vector2(p[0], p[1])), [])) { const [p, q, r] = [outline[a], outline[b], outline[c]]; (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0 ? idx.push(n + a, n + b, n + c) : idx.push(n + a, n + c, n + b); } }
  // walls: normals run smoothly round curves and stay crisp at sharp corners
  const n = P.length, N = P.map((p, i) => { const q = P[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; }), at = (i, j) => { const a = N[i], b = N[(j + n) % n], c = a[0] * b[0] + a[1] * b[1] > 0.6 ? [a[0] + b[0], a[1] + b[1]] : a, l = Math.hypot(...c); return [c[0] / l, c[1] / l]; };
  // the wall's pattern starts at a sharp corner if there is one; on a curve it fades out for a moment around the start
  const total = P.reduce((l, p, i) => l + Math.hypot(P[(i + 1) % n][0] - p[0], P[(i + 1) % n][1] - p[1]), 0), sharp = (i) => N[i][0] * N[(i + n - 1) % n][0] + N[i][1] * N[(i + n - 1) % n][1] < 0.6, start = Math.max(0, P.findIndex((_, i) => sharp(i))), soft = !sharp(start) && total > 3;
  const fade = (u) => (soft ? sstep(0, 0.9, Math.min(u, total - u)) : 1);
  const rows = [0, Math.min(0.5, h / 2), h]; let s = 0;
  for (let j = 0; j < n; j++) { const i = (start + j) % n, p = P[i], q = P[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), o = pos.length / 3, na = at(i, i - 1), nb = at(i, i + 1);
    for (const y of rows) for (const [v, k, u] of [[p, na, s], [q, nb, s + l]]) { pos.push(v[0], h - y, v[1]); nor.push(k[0], 0, k[1]); A.push(0, 1, y, h); B.push(u, h - y, fade(u), 0); }
    for (let r = 0; r < rows.length - 1; r++) { const a = o + r * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } s += l; }
  let deep = 0; for (let i = 0; i < A.length; i += 4) if (A[i + 1] === 0) deep = Math.max(deep, A[i]);
  const k = clamp(deep / 1.5, 0.4, 1); for (let i = 3; i < B.length; i += 4) B[i] = k; // small puddles get a slimmer rim
  return geom({ position: [pos, 3], normal: [nor, 3], aA: [A, 4], aB: [B, 4] }, idx);
}
export function poolWater({ outline, h = 1, swell = 0.03, y = 0, scale = 1 }) { const g = body(poolGeo(outline, h), 'pool', Math.min(swell, h * 0.08), scale); g.name = 'water'; g.position.y = y; return g; }

// For the game: a sheet to the horizon with its surface at y = 0. No edge, so no foam; rings widen with distance.
export function endlessWater({ h = 12, swell = 0.09, scale = 1.9, reach = 2400 } = {}) {
  const seg = 72, R = [0]; for (let r = 1; r < reach; r *= r < 40 ? 1.14 : 1.3) R.push(r); R.push(reach);
  const pos = [], nor = [], A = [], B = [], idx = [];
  R.forEach((r, j) => { for (let i = 0; i < seg; i++) { const a = i / seg * TAU; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); nor.push(0, 1, 0); A.push(99, 0, 0, h); B.push(0, 0, 0, 1); if (j) { const k = (i + 1) % seg, o = (j - 1) * seg, q = j * seg; if (j > 1) idx.push(o + i, o + k, q + i); idx.push(o + k, q + k, q + i); } } });
  // far below lies a deep blue floor, drawn behind everything that swims or stands in the sea
  const F = [0, 30, 200, reach], base = pos.length / 3;
  F.forEach((r, j) => { for (let i = 0; i < seg; i++) { const a = i / seg * TAU, k = (i + 1) % seg, o = base + (j - 1) * seg, q = o + seg; pos.push(Math.cos(a) * r, -h, Math.sin(a) * r); nor.push(0, -1, 0); A.push(99, 2, h, h); B.push(0, 0, 0, 1); if (j) { if (j > 1) idx.push(o + i, q + i, o + k); idx.push(o + k, q + i, q + k); } } });
  const g = body(geom({ position: [pos, 3], normal: [nor, 3], aA: [A, 4], aB: [B, 4] }, idx), 'pool', swell, scale); g.children.forEach((m) => { m.frustumCulled = false; }); return g;
}

// ------------------------------------------------------------------ closed bodies
const TILE = 8; // metres per texture tile on a skin
// ball, egg or pill (long = straight middle part, along X), standing on y = 0
export function ballSkin(w = 4, h = 4, d = 4, long = 0) {
  const su = 36, sv = 24, pos = [], nor = [], A = [], B = [], idx = [], rx = (w - long) / 2, ry = h / 2, rz = d / 2, r = (rx + ry + rz) / 3, n = Math.max(1, Math.round(TAU * (rx + rz) / 2 / TILE));
  for (let j = 0; j <= sv; j++) for (let i = 0; i <= su; i++) { const a = i / su * TAU, b = (j / sv - 0.5) * Math.PI, x = Math.cos(a) * Math.cos(b), y = Math.sin(b), z = Math.sin(a) * Math.cos(b), X = x * rx + long / 2 * clamp(x * 6, -1, 1), q = V3(x / rx, y / ry, z / rz).normalize();
    pos.push(X, ry + y * ry, z * rz); nor.push(q.x, q.y, q.z); A.push(i / su * n, b * r / TILE, X / TILE, z * rz / TILE); B.push(sstep(0.35, 0.8, Math.abs(y)), 1, 0, 0);
    if (i < su && j < sv) { const o = j * (su + 1) + i; idx.push(o, o + su + 1, o + 1, o + 1, o + su + 1, o + su + 2); } }
  return geom({ position: [pos, 3], normal: [nor, 3], aA: [A, 4], aB: [B, 4] }, idx);
}
// round tube along a THREE.Curve, closed with domes at both ends unless it is a loop
export function tubeSkin(curve, r = 1.6, closed = false) {
  const L = curve.getLength(), seg = 18, body = Math.max(12, Math.min(400, Math.round(L * 1.15))), cap = closed ? 0 : 6, F = curve.computeFrenetFrames(body, closed), n = Math.max(1, Math.round(TAU * r / TILE)), len = closed ? Math.max(1, Math.round(L / TILE)) : L / TILE;
  const pos = [], nor = [], A = [], B = [], idx = [], row = []; // rows: [frame, how far round the dome 0..1, which end]
  for (let k = cap; k > 0; k--) row.push([0, k / cap, -1]); for (let k = 0; k <= body; k++) row.push([k, 0, 0]); for (let k = 1; k <= cap; k++) row.push([body, k / cap, 1]);
  row.forEach(([k, f, sg], j) => { const c = curve.getPointAt(k / body), T = F.tangents[k], X = F.normals[k], Y = F.binormals[k], q = f * Math.PI / 2, cs = Math.cos(q), sn = Math.sin(q) * sg;
    for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, x = Math.cos(a) * cs, y = Math.sin(a) * cs, v = X.clone().multiplyScalar(x).addScaledVector(Y, y).addScaledVector(T, sn), p = c.clone().addScaledVector(v, r);
      pos.push(p.x, p.y, p.z); nor.push(v.x, v.y, v.z); A.push(k / body * len + sg * q * r / TILE, i / seg * n, x * r / TILE, y * r / TILE); B.push(sstep(0.3, 0.75, f), 1, 0, 0);
      if (i < seg && j < row.length - 1) { const o = j * (seg + 1) + i; idx.push(o, o + 1, o + seg + 1, o + 1, o + seg + 2, o + seg + 1); } } });
  return geom({ position: [pos, 3], normal: [nor, 3], aA: [A, 4], aB: [B, 4] }, idx);
}
export function skinWater(geo, swell = 0.05) { const g = body(geo, 'skin', swell); g.name = 'water'; return g; }

// Air bubbles drifting inside a body: ONE mesh. path(i, k) -> [x, y, z] for bubble i at its life k 0..1; loops every `life` seconds.
export function addBubbles(group, { n = 8, r = [0.07, 0.17], life = 6, seed = 1, path }) {
  const R = rng(seed * 31 + 3), list = Array.from({ length: n }, (_, i) => ({ r: mix(r[0], r[1], R() ** 1.5), ph: (i + R() * 0.6) / n })), one = new THREE.IcosahedronGeometry(1, 1), c = one.attributes.position.count;
  const g = mergeGeos(list.map(() => one)); smooth(g, -1); const m = new THREE.Mesh(g, M(0xf2feff, { kind: 'glass', opacity: 0.62, glow: 0.35, rim: 0.9 })); m.name = 'bubbles'; m.renderOrder = 1.5; m.castShadow = m.receiveShadow = false; g.userData.worldUV = true;
  for (let i = 0; i < n; i++) for (let j = 0; j < c; j++) g.attributes.normal.setXYZ(i * c + j, one.attributes.position.getX(j), one.attributes.position.getY(j), one.attributes.position.getZ(j));
  m.userData.bubbles = { list, one, c, life, path }; group.add(m); poseBubbles(group, 0); g.computeBoundingBox(); g.computeBoundingSphere(); m.frustumCulled = false; return m;
}
export function poseBubbles(group, t) {
  const m = group.getObjectByName('bubbles'); if (!m) return; const { list, one, c, life, path } = m.userData.bubbles, P = m.geometry.attributes.position, S = one.attributes.position.array;
  list.forEach((b, i) => { const k = (((t / life + b.ph) % 1) + 1) % 1, s = b.r * sstep(0, 0.12, k) * (1 - sstep(0.86, 1, k)), q = path(i, k), w = Math.sin(t * 5 + i * 2) * 0.08; for (let j = 0; j < c; j++) P.setXYZ(i * c + j, q[0] + S[j * 3] * s * (1 + w), q[1] + S[j * 3 + 1] * s * (1 - w), q[2] + S[j * 3 + 2] * s * (1 + w)); });
  P.needsUpdate = true;
}

// Touch zone for any outline: a few boxes in strips across it (a stand-in for the gallery; the game uses the exact outline).
export function zoneBoxes(P, h, y = 0, n = 0, note = 'water: you swim in it') {
  const [x0, z0, x1, z1] = box2(P), N = n || clamp(Math.round((z1 - z0) / 0.9), 3, 10), dz = (z1 - z0) / N, out = [];
  for (let i = 0; i < N; i++) { const z = z0 + (i + 0.5) * dz, X = []; for (let k = 0, j = P.length - 1; k < P.length; j = k++) { const [a, b] = P[k], [c, d] = P[j]; if ((b > z) !== (d > z)) X.push(a + (c - a) * (z - b) / (d - b)); } X.sort((a, b) => a - b); for (let k = 0; k + 1 < X.length; k += 2) if (X[k + 1] - X[k] > 0.1) out.push({ type: 'box', size: [X[k + 1] - X[k], h, dz], pos: [(X[k] + X[k + 1]) / 2, y, z], sensor: true, note }); }
  return out;
}
