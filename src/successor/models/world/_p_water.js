// The one WATER of the second round: clear blue-green, one drifting layer of very large pale shapes, one pale line at the rim. No textures.
//   poolWater({ outline, h })          flat-topped water, outline [[x, z], ...] in metres, surface at y = h
//   seaPatch({ size: [w, h, d] })      a cut-out of the sea, surface at y = 0, with a slow swell
//   endlessWater({ h })                the sea to the horizon, surface at y = 0. Move it with the camera in 2 m steps: the pattern stays put
//   skinWater(ballSkin(..) | tubeSkin(..))   a closed, wobbling body of water
//   tickWater(t) sets the one clock, once per frame. WATER holds the shared colours.
// A body is one geometry drawn twice: far side, then near side. Most of the colour is in the far side, BEHIND a swimmer, so Lad stays clear.
import { THREE, V3, TAU, clamp, mix, roundPath } from '../worldkit.js';

const lin = (h) => ({ value: new THREE.Color(h) });
export const WATER = { uT: { value: 0 }, uLight: lin(0x9cfff0), uMid: lin(0x1fd8e0), uDeep: lin(0x149fe6), uPale: lin(0xf0fffc) };
export const tickWater = (t) => { WATER.uT.value = t; };

// aA = [part: 0 top, 1 wall, 2 floor, 3 rim line, 4 skin; metres below the surface; how much it swells or wobbles; depth of the body]
// aB = the way the rim line widens (x, z)
const HEAD = /* glsl */`
uniform float uT, uSwell, uScale; uniform vec3 uLight, uMid, uDeep, uPale; varying vec3 vW, vNw, vQ; varying vec4 vA;
float tbBlob(vec2 p) { p += 0.8 * vec2(sin(p.y * 0.6 + uT * 0.24), sin(p.x * 0.5 - uT * 0.2)) + 0.32 * vec2(sin(p.y * 1.9 - uT * 0.35), sin(p.x * 1.7 + uT * 0.3)); return sin(p.x * 0.75 + uT * 0.13 + 0.9) * sin(p.y * 0.8 - uT * 0.1 + 1.2); }
`;
const VERT = /* glsl */`
  vA = aA; vQ = transformed;
  if (aA.x > 3.5) transformed += objectNormal * uSwell * aA.z * (sin(vQ.x * 1.2 + uT * 1.9) * sin(vQ.y * 1.1 + uT * 1.5) + 0.6 * sin(vQ.z * 1.4 - uT * 2.1));
  vec2 wp = (modelMatrix * vec4(transformed, 1.0)).xz;
  if (aA.x > 2.5 && aA.x < 3.5) transformed.xz += aB * (0.95 + 0.3 * sin(uT * 0.9 + wp.x * 1.5 + wp.y * 1.9) + 0.2 * sin(wp.x * 2.3 - wp.y * 1.6 - uT * 0.7));
  vNw = normalize(mat3(modelMatrix) * objectNormal); vW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  if (aA.x < 3.5) transformed.y += aA.z * uSwell * (sin(dot(wp, vec2(0.5, 0.2)) + uT * 1.1) * 0.6 + sin(dot(wp, vec2(-0.2, 0.42)) + uT * 0.8) * 0.4) * (1.0 - smoothstep(50.0, 120.0, distance(vW, cameraPosition)));`;
const FRAG = /* glsl */`
  vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; float lum = dot(outgoingLight, vec3(0.3333)); // brightness only: warm ground light would muddy the blue
  vec3 col; float al;
  if (vA.x > 3.5) { // ball and tube
    vec3 N = normalize(vNw); float up = N.y * 0.5 + 0.5, f = smoothstep(0.26, 0.36, tbBlob(vec2(vQ.x + vQ.z * 0.6, vQ.y * 1.2 - vQ.z * 0.5) * 1.15));
    col = mix(uDeep, uMid, smoothstep(0.1, 0.6, up));
    #ifdef TB_BACK
      al = 0.72;
    #else
      float face = abs(dot(N, V)), edge = 1.0 - smoothstep(0.2, 0.42, face), shine = smoothstep(0.972, 0.984, dot(N, normalize(vec3(-0.5, 1.25, 0.25) + V)));
      col = mix(col, uLight, f * 0.7); al = 0.26 + f * 0.1; col = mix(col, mix(uLight, uPale, up), edge); al = mix(al, 0.8, edge); col = mix(col, uPale, shine); al = mix(al, 0.72, shine); 
    #endif
  } else {
    float deep = 1.0 - exp(-vA.w * 0.3), f = mix(0.35, smoothstep(0.26, 0.36, tbBlob(vW.xz / uScale)), 1.0 - smoothstep(40.0, 180.0, dist));
    #ifdef TB_BACK
      col = mix(uMid, uDeep, clamp(deep * 0.8 + (vA.x > 0.5 && vA.x < 1.5 ? vA.y / vA.w * 0.25 : 0.2), 0.0, 1.0)); al = vA.x > 1.5 ? 0.88 : 0.74; if (vA.x < 0.5) { col = mix(uMid, uLight, f); al = 0.6; }
    #else
      if (vA.x < 0.5) { col = mix(mix(uMid, uDeep, deep * 0.35), uLight, 0.12 + f * (uScale > 1.5 ? 0.45 : 0.7)); al = 0.36 + 0.12 * f; }
      else { col = mix(uMid, uDeep, vA.y / vA.w * (0.35 + deep * 0.5)); al = 0.33; if (vA.y < 0.075 && vA.x < 1.5) { col = uPale; al = 0.95; } }
    #endif
    if (vA.x > 2.5) { col = uPale; al = 0.95; }
  }
  outgoingLight = col * LIT; diffuseColor.a = al;`;
const MATS = new Map();
export function waterMat(back = false, swell = 0, scale = 1) {
  const key = [back, swell, scale].join(); if (MATS.has(key)) return MATS.get(key);
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: back ? THREE.BackSide : THREE.FrontSide, polygonOffset: back, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  if (back) m.defines = { TB_BACK: '' };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, WATER, { uSwell: { value: swell }, uScale: { value: scale } });
    s.vertexShader = 'attribute vec4 aA; attribute vec2 aB;\n' + HEAD + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT);
    s.fragmentShader = HEAD + s.fragmentShader.replace('#include <opaque_fragment>', `{ ${FRAG.replace('LIT', 'min(sqrt(sqrt(max(lum, 0.0))) * 1.08, 1.06)')} }\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'tbPlainWater' + back; m.userData.water = true; MATS.set(key, m); return m;
}
function body(geo, swell, scale = 1) {
  const g = new THREE.Group(); g.name = 'water'; g.userData.node = true; geo.userData.worldUV = true;
  for (const back of [true, false]) { const m = new THREE.Mesh(geo, waterMat(back, swell, scale)); m.name = back ? 'waterBack' : 'waterFront'; m.renderOrder = back ? 1 : 2; m.castShadow = m.receiveShadow = false; g.add(m); }
  return g;
}
// a growing list of vertices
function maker() {
  const pos = [], nor = [], A = [], B = [], idx = [];
  return { idx, v: (p, n, a, b = [0, 0]) => { pos.push(...p); nor.push(...n); A.push(...a); B.push(...b); return pos.length / 3 - 1; },
    done() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['aA', A, 4], ['aB', B, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx); return g; } };
}

// ------------------------------------------------------------------ outlines, in metres
export const boxOutline = (w, d, r = 0.2) => roundPath([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], Math.min(r, w / 4, d / 4), 2);
export const ovalOutline = (w, d) => { const n = clamp(Math.round(Math.PI * Math.max(w, d) / 0.6), 28, 64); return Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * w / 2, Math.sin(i / n * TAU) * d / 2]); };
const area = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const box2 = (P) => P.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);

// ------------------------------------------------------------------ pools: top, floor, walls, and the pale line along the rim
function rimAndWalls(m, P, top, h, sw) {
  const n = P.length, N = P.map((p, i) => { const q = P[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
  const [x0, z0, x1, z1] = box2(P), w = clamp(Math.min(x1 - x0, z1 - z0) * 0.05, 0.1, 0.4), line = [];
  P.forEach((p, i) => { const q = P[(i + 1) % n], o = N[i], k = [[p, 0], [q, 0], [p, h], [q, h]].map(([v, y]) => m.v([v[0], top - y, v[1]], [o[0], 0, o[1]], [1, y, y ? 0 : sw, h])); m.idx.push(k[0], k[1], k[2], k[1], k[3], k[2]);
    const a = N[(i + n - 1) % n], c = 1 + a[0] * o[0] + a[1] * o[1], s = -w / Math.max(c, 0.45), d = [(a[0] + o[0]) * s, (a[1] + o[1]) * s]; // mitred corner
    line.push([m.v([p[0], top, p[1]], [0, 1, 0], [3, 0, sw, h]), m.v([p[0], top, p[1]], [0, 1, 0], [3, 0, sw, h], d)]); });
  line.forEach(([a, b], i) => { const [c, d] = line[(i + 1) % n]; m.idx.push(a, d, c, a, b, d); }); // last, so it is painted over the top
}
const ccw = (outline) => { const P = outline.map((p) => [p[0], p[1]]); return area(P) < 0 ? P.reverse() : P; };
export function poolWater({ outline, h = 1 }) {
  let P = ccw(outline), per = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; per += Math.hypot(q[0] - p[0], q[1] - p[1]); });
  const step = Math.max(0.55, per / 56); P = P.flatMap((p, i) => { const q = P[(i + 1) % P.length], k = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / step)); return Array.from({ length: k }, (_, j) => [mix(p[0], q[0], j / k), mix(p[1], q[1], j / k)]); });
  const m = maker(), T = THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(p[0], p[1])), []), a = P.map((p) => m.v([p[0], h, p[1]], [0, 1, 0], [0, 0, 0, h])), b = P.map((p) => m.v([p[0], 0.02, p[1]], [0, -1, 0], [2, h, 0, h]));
  for (let [i, j, k] of T) { if ((P[j][0] - P[i][0]) * (P[k][1] - P[i][1]) - (P[j][1] - P[i][1]) * (P[k][0] - P[i][0]) < 0) [j, k] = [k, j]; m.idx.push(a[i], a[k], a[j], b[i], b[j], b[k]); }
  rimAndWalls(m, P, h, h, 0); return body(m.done(), 0);
}
export function seaPatch({ size: [w, h, d], swell = 0.12, scale = 2.8 }) {
  const m = maker(), nx = clamp(Math.round(w / 2.5), 4, 12), nz = clamp(Math.round(d / 2.5), 4, 12), at = (i, j) => [(i / nx - 0.5) * w, (j / nz - 0.5) * d], id = (i, j) => j * (nx + 1) + i, P = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const [x, z] = at(i, j); m.v([x, 0, z], [0, 1, 0], [0, 0, 1, h]); if (i < nx && j < nz) m.idx.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)); }
  const f = [[0, 0], [nx, 0], [nx, nz], [0, nz]].map(([i, j]) => { const [x, z] = at(i, j); return m.v([x, 0.02 - h, z], [0, -1, 0], [2, h, 0, h]); }); m.idx.push(f[0], f[1], f[2], f[0], f[2], f[3]);
  for (let i = 0; i < nx; i++) P.push(at(i, 0)); for (let j = 0; j < nz; j++) P.push(at(nx, j)); for (let i = nx; i > 0; i--) P.push(at(i, nz)); for (let j = nz; j > 0; j--) P.push(at(0, j));
  rimAndWalls(m, P, 0, h, 1); return body(m.done(), swell, scale);
}
export function endlessWater({ h = 12, swell = 0.12, scale = 2.8, reach = 2400 } = {}) {
  const m = maker(), n = 48, R = [0]; for (let r = 2.5; r < reach; r *= r < 60 ? 1.22 : 1.6) R.push(r); R.push(reach);
  for (const [L, y, k, up] of [[R, 0, 0, 1], [[0, 60, reach], -h, 2, -1]]) { let last = null; for (const r of L) { const row = Array.from({ length: n }, (_, i) => m.v([Math.cos(i / n * TAU) * r, y, Math.sin(i / n * TAU) * r], [0, up, 0], [k, -y, up > 0 ? 1 : 0, h]));
    if (last) for (let i = 0; i < n; i++) { const j = (i + 1) % n, q = [last[i], last[j], row[i], last[j], row[j], row[i]]; m.idx.push(...(up > 0 ? q : q.reverse())); } last = row; } }
  const g = body(m.done(), swell, scale); g.children.forEach((c) => { c.frustumCulled = false; }); return g;
}

// ------------------------------------------------------------------ closed bodies
// ball, egg or pill (long = straight middle part, along X), standing on y = 0
export function ballSkin(w = 4, h = 4, d = 4, long = 0) {
  const m = maker(), su = 20, sv = 12, rx = (w - long) / 2, ry = h / 2, rz = d / 2;
  for (let j = 0; j <= sv; j++) for (let i = 0; i <= su; i++) { const a = (i + 0.5) / su * TAU, b = (j / sv - 0.5) * Math.PI, x = Math.cos(a) * Math.cos(b), y = Math.sin(b), z = Math.sin(a) * Math.cos(b), q = V3(x / rx, y / ry, z / rz).normalize();
    m.v([x * rx + long / 2 * Math.sign(Math.cos(a)), ry + y * ry, z * rz], [q.x, q.y, q.z], [4, 0, clamp(j / 3), h]); if (i < su && j < sv) { const o = j * (su + 1) + i; if (j) m.idx.push(o, o + su + 1, o + 1); if (j < sv - 1 || long) m.idx.push(o + 1, o + su + 1, o + su + 2); if (!j && long) m.idx.push(o, o + su + 1, o + 1); } }
  return m.done();
}
// round tube along a THREE.Curve, domed at both ends unless it is a loop
export function tubeSkin(curve, r = 1.6, closed = false) {
  const m = maker(), L = curve.getLength(), seg = 12, n = clamp(Math.round(L * 0.62), 10, 300), cap = closed ? 0 : 4, F = curve.computeFrenetFrames(n, closed), row = [];
  for (let k = cap; k > 0; k--) row.push([0, k / cap, -1]); for (let k = 0; k <= n; k++) row.push([k, 0, 0]); for (let k = 1; k <= cap; k++) row.push([n, k / cap, 1]);
  row.forEach(([k, f, sg], j) => { const c = curve.getPointAt(k / n), q = f * Math.PI / 2, cs = Math.cos(q), sn = Math.sin(q) * sg;
    for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, v = F.normals[k].clone().multiplyScalar(Math.cos(a) * cs).addScaledVector(F.binormals[k], Math.sin(a) * cs).addScaledVector(F.tangents[k], sn);
      m.v([c.x + v.x * r, c.y + v.y * r, c.z + v.z * r], [v.x, v.y, v.z], [4, 0, 1, r * 2]); if (i < seg && j < row.length - 1) { const o = j * (seg + 1) + i; m.idx.push(o, o + 1, o + seg + 1, o + 1, o + seg + 2, o + seg + 1); } } });
  return m.done();
}
export const skinWater = (geo, swell = 0.05) => body(geo, swell);

// Touch zone for any outline: boxes in strips across it (a stand-in for the gallery; the game uses the exact outline).
export function zoneBoxes(P, h, y = 0, note = 'water: you swim in it') {
  const [, z0, , z1] = box2(P), N = clamp(Math.round((z1 - z0) / 0.9), 3, 10), dz = (z1 - z0) / N, out = [];
  for (let i = 0; i < N; i++) { const z = z0 + (i + 0.5) * dz, X = []; P.forEach(([a, b], k) => { const [c, d] = P[(k + 1) % P.length]; if ((b > z) !== (d > z)) X.push(a + (c - a) * (z - b) / (d - b)); }); X.sort((a, b) => a - b); for (let k = 0; k + 1 < X.length; k += 2) if (X[k + 1] - X[k] > 0.1) out.push({ type: 'box', size: [X[k + 1] - X[k], h, dz], pos: [(X[k] + X[k + 1]) / 2, y, z], sensor: true, note }); }
  return out;
}
