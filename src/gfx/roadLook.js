// The Road's three looks (parts/road.js): tarmac, an unpaved path and a rainbow road. Painted in the shader from where a spot lies on the
// road, so that lines stay crisp and follow any bend, taper or junction, and nothing is ever stretched. What makes them surfaces rather
// than colours: a relief that takes the light (one small tile each, made here out of numbers), a shine that depends on where one looks
// from, and on the rainbow road one small picture of the surroundings, taken once, that its glass mirrors.
//
//   roadMaterial(look, { colours, carpet }) -> the one material of a road's top, edge and sides. Its geometry comes from gfx/roadMesh.js:
//     rdA = metres to the left of the middle, half the width there, dashes along, 0..1 how much of a junction it is (no middle line there)
//     rdB = metres to the nearest end or shoulder, from how far out that goes, what it is (0 top, 2 rim, 3 side, 4 underside, 5 beam, 6 post), metres round the edge
//     rdC = the kerb on the left: blocks along its own edge, how wide; and the same on the right.  rdD = whether the dash there is painted, and 2 more on a road that has kerbs: its lines leave room for them all along, and so run on unbroken
//     rdP = metres in the level or the piece, for the painting
//   mirrorOf(mesh) : lets a rainbow road take that picture when it is first drawn
import * as THREE from 'three';
import { shared } from './materials.js';

export const DESIGN = { tarmac: '#676c76', lines: '#fbf8ea', kerb: '#dd2f2b', path: '#e3b04a', rim: '#fff3c2' };
const lin = (hex) => new THREE.Color(hex);

// ---- the relief. r: how light, g b: which way it leans, a: how smooth (tarmac: bitumen between the stones; path: even)
const tiles = {}, N = 512;
function tile(look) {
  if (tiles[look]) return tiles[look]; const d = new Uint8Array(N * N * 4), H = new Float32Array(N * N), C = new Float32Array(N * N), M = new Float32Array(N * N); let s = look === 'path' ? 4711 : 20261231; const R = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const each = (n, lo, hi, f) => { for (let i = 0; i < n; i++) { const x = R() * N, y = R() * N, r = lo + R() ** 2 * (hi - lo), k = 0.62 + R() * 0.38, a = R() * 3.14, v = R(), c = Math.cos(a), q = Math.sin(a), m = Math.ceil(r); for (let j = -m; j <= m; j++) for (let l = -m; l <= m; l++) { const u = (j * c + l * q) / r, w = (l * c - j * q) / (r * k), e = u * u + w * w; if (e < 1) f(((Math.floor(y) + l + N) % N) * N + (Math.floor(x) + j + N) % N, e, v, r); } } };
  C.fill(0.5);
  if (look === 'path') { // sandy earth: a fine, even grain that reads as texture and never as bumps or grooves (w, 1 Jan 2027)
    each(30000, 1.3, 3.2, (i, e, v) => { H[i] += (v - 0.5) * 1.5 * (1 - e); C[i] += (v - 0.5) * 0.20 * (1 - e); }); each(5200, 4, 9, (i, e, v) => { C[i] += (v - 0.5) * 0.17 * (1 - e); });
    each(420, 16, 40, (i, e, v) => { C[i] += (v - 0.5) * 0.06 * (1 - e) ** 2; }); M.fill(0.5);
  } else {
    each(17000, 1.6, 4.6, (i, e, v, r) => { const h = Math.sqrt(1 - e) * r * 0.55; if (h > H[i]) { H[i] = h; C[i] = 0.34 + v * 0.42; } }); for (let i = 0; i < N * N; i++) M[i] = H[i] < 0.5 ? 1 : 0.25; // stones pressed into bitumen
    each(300, 12, 46, (i, e, v) => { C[i] += (v - 0.5) * 0.12 * (1 - e) ** 2; });
  }
  const b = (v) => 255 * Math.min(1, Math.max(0, v)), at = (x, y) => H[((y + N) % N) * N + (x + N) % N];
  for (let i = 0; i < N * N; i++) { const x = i % N, y = (i / N) | 0; d[i * 4] = b(C[i]); d[i * 4 + 1] = b(0.5 + (at(x - 1, y) - at(x + 1, y)) * 0.16); d[i * 4 + 2] = b(0.5 + (at(x, y - 1) - at(x, y + 1)) * 0.16); d[i * 4 + 3] = b(M[i]); }
  const t = tiles[look] = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

const HEAD = /* glsl */`
varying vec4 vRdA; varying vec4 vRdB; varying vec4 vRdC; varying float vRdD; varying vec3 vRdP; varying vec3 vRdN; uniform vec4 rdGrade; uniform vec3 rdMain, rdLine, rdKerb;
vec3 rdGlow = vec3(0.0); vec2 rdLean = vec2(0.0); float rdShine = 0.0, rdGloss = 20.0, rdSky = 0.0; // light of its own, how the relief leans, and how it takes the light
float rdH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float rdN2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(rdH(i), rdH(i + vec2(1,0)), f.x), mix(rdH(i + vec2(0,1)), rdH(i + vec2(1,1)), f.x), f.y); }
float rdBand(float x, float a, float b){ float w = max(fwidth(x), 1e-4) * 0.75; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); } // between a and b, as crisp as the picture allows
float rdIn(float x, float b){ float w = max(fwidth(x), 1e-4) * 0.75; return 1.0 - smoothstep(b - w, b + w, x); }
vec3 rdHue(float h){ return 0.5 + 0.5 * cos(6.28318 * (h + vec3(0.0, 0.67, 0.33))); }
vec3 rdSat(vec3 c){ return clamp(c, 0.0, 1.0); } float rdSat(float c){ return clamp(c, 0.0, 1.0); }
// metres to the road's own edge: its side, its end, or the shoulder where it changes width at once
float rdEdge(){ float a = abs(vRdA.x), d = vRdA.y - a;
  if (vRdB.y < -1.5) { float deep = -2.0 - vRdB.y, h = vRdA.y, b = (deep - vRdB.x) / deep; if (b <= 0.0) return d; float x = max(a / h, 1e-3), g = pow(pow(x, 2.4) + pow(b, 2.4), 1.0 / 2.4); return (1.0 - g) / length(vec2(pow(x / g, 1.4) / h, pow(b / g, 1.4) / deep)); } // a rounded end (tipEdge in terrain/road.js)
  if (vRdB.x < 40.0) d = min(d, a > vRdB.y ? vRdB.x : length(vec2(vRdB.x, vRdB.y - a))); return d; }
int rdSide(){ vec3 n = abs(normalize(vRdN)); return n.y > 0.45 ? 0 : n.x > n.z ? 1 : 2; } // the painting lies flat on the ground, and up the side of a loop
vec2 rdFlat(int k){ return k == 0 ? vRdP.xz : k == 1 ? vRdP.zy : vRdP.xy; }
vec3 rdTilt(vec3 n, vec2 l){ int k = rdSide(); vec3 a = k == 1 ? vec3(0,0,1) : vec3(1,0,0), b = k == 0 ? vec3(0,0,1) : vec3(0,1,0); return normalize(n + (viewMatrix * vec4(a * l.x + b * l.y, 0.0)).xyz); }
#ifdef RD_TILE
uniform sampler2D rdTile;
vec4 rdTx(vec2 p){ vec4 a = texture2D(rdTile, p), b = texture2D(rdTile, mat2(0.8, -0.6, 0.6, 0.8) * p * 0.83 + 0.37); b.gb = transpose(mat2(0.8, -0.6, 0.6, 0.8)) * (b.gb - 0.5) + 0.5; return mix(a, b, smoothstep(0.4, 0.6, rdN2(p * 0.8 + 5.0))); } // (two, so that no repeat shows)
#endif
// Red and white blocks, counted along the edge they stand on: 0 none there, else how much; b: which of the two
float rdKerbAt(float edge, out float b){ float k = vRdA.x > 0.0 ? vRdC.x : vRdC.z, w = vRdA.x > 0.0 ? vRdC.y : vRdC.w; b = 0.0; if (w < 0.02) return 0.0;
  float f = max(fwidth(k), 1e-4), t = abs(fract(k * 0.5 - 0.25) - 0.5) * 2.0; b = mix(smoothstep(0.5 - f * 0.75, 0.5 + f * 0.75, t), 0.5, smoothstep(0.7, 1.6, f)); return rdIn(vRdA.y - abs(vRdA.x), w); }
float rdKerbWide(){ return vRdA.x > 0.0 ? vRdC.y : vRdC.w; }
`;
// ---- the rainbow road's glass
const GLASS = /* glsl */`
uniform samplerCube rdRoom; uniform float rdHasRoom;
// What it mirrors: the surroundings if it has their picture, else a sky
vec3 rdMirror(vec3 r, float blur){ vec3 sky = mix(vec3(0.75, 0.86, 1.0), vec3(0.25, 0.5, 0.95), smoothstep(0.0, 0.7, r.y)); if (rdHasRoom < 0.5) return sky; return textureLod(rdRoom, vec3(-r.x, r.yz), blur).rgb; }
// Square panes set cornerwise. gives how far into the groove between them, and leans each pane, and its bevel, a little its own way
// The groove is as wide far away as it is close by: there it covers only part of a dot of the picture, and so only grows fainter
vec3 rdPane(vec2 r, vec2 px, out float seam){ vec2 id = floor(r), f = fract(r) - 0.5, d = 0.5 - abs(f), p = max(px, vec2(1e-4)), cov = clamp((0.015 - d) / p + 0.5, 0.0, 1.0) * min(vec2(1.0), 0.030 / p); seam = max(cov.x, cov.y);
  vec2 bev = (1.0 - smoothstep(vec2(0.0), vec2(0.06), d)) * clamp(1.4 - p / 0.05, 0.0, 1.0), own = vec2(rdH(id + 3.1), rdH(id + 7.7)) - 0.5; float near = 1.0 - smoothstep(0.05, 0.32, max(p.x, p.y));
  return vec3(own * 0.06 * near + sign(f) * bev * 0.30, rdH(id)); }
`;
const TOP = {
  tarmac: /* glsl */`
    vec4 tx = rdTx(q / 2.6); float along = vRdA.z * 6.0, broad = rdN2(q / 9.0) * 0.6 + rdN2(q / 3.1 + 9.0) * 0.4, a = abs(vRdA.x), rel = a / vRdA.y, kw = rdKerbWide(), jn = vRdA.w;
    float streak = rdN2(vec2(vRdA.x * 2.6, along * 0.07)) * 0.6 + rdN2(vec2(vRdA.x * 6.0 + 3.0, along * 0.16)) * 0.4;                  // drawn out the way the traffic goes
    float tyre = exp(-pow((rel - 0.44 + (streak - 0.5) * 0.12) / 0.19, 2.0)) * (1.0 - jn);                                                // where the wheels run: darker, smoother
    c = rdMain * (0.58 + 0.80 * tx.r) * mix(0.90, 1.10, smoothstep(0.2, 0.8, broad)) * mix(1.0, 0.94 + 0.12 * streak, 1.0 - jn);
    c *= 1.0 - 0.17 * tyre * (0.6 + 0.8 * streak);
    c = mix(c, c * vec3(1.20, 1.16, 1.07), (1.0 - smoothstep(0.1, 1.1, edge - kw)) * 0.8);                                                // dust along the side
    rdLean = (tx.gb - 0.5) * 1.5 * (1.0 - 0.45 * tyre); rdShine = (0.08 + 0.17 * tyre + 0.10 * tx.a) * (0.7 + 0.6 * broad); rdGloss = 14.0 + 16.0 * tyre; rdSky = 0.18 + 0.30 * tyre;
    // the paint: whole, with a soft worn edge, and a hair thicker than the road
    float at = 0.36 + 0.78 * clamp(vRdA.y / 3.2, 0.5, 1.0) * step(1.5, vRdD), wide = min(0.32, vRdA.y * 0.1), li = rdBand(edge, at, at + wide), rim = 0.0;
    if (vRdA.y > 2.4) { float da = abs(fract(vRdA.z) - 0.5) * 6.0; li = max(li, rdIn(a, 0.16) * rdIn(da, 1.45) * (vRdD - 2.0 * step(1.5, vRdD))); }
    float chip = smoothstep(0.10, 0.30, tx.r + (broad - 0.35) * 0.35 + 0.10); li *= mix(0.80, 1.0, chip);
    c = mix(c, rdLine * (0.86 + 0.16 * tx.r), li); rdLean *= 1.0 - 0.6 * li; rdShine = mix(rdShine, 0.10, li);
    float kb, k = rdKerbAt(edge, kb); c = mix(c, mix(rdLine * 0.96, rdKerb, kb) * (0.88 + 0.2 * tx.r) * (0.94 + 0.1 * broad), k); rdLean *= 1.0 - 0.7 * k; rdShine = mix(rdShine, 0.16, k); rdGloss = mix(rdGloss, 26.0, k); rdSky *= 1.0 - 0.6 * k;
#ifdef RD_CARPET
    if (edge < 0.10) c = mix(c, rdMain * (0.62 + 0.5 * tx.r), (1.0 - k) * (1.0 - smoothstep(0.02, 0.10, edge)));
#endif`,
  path: /* glsl */`
    vec4 tx = rdTx(q / 3.4); float along = vRdA.z * 6.0, broad = rdN2(q / 8.0) * 0.6 + rdN2(q / 2.7 + 9.0) * 0.4, rel = abs(vRdA.x) / vRdA.y, jn = vRdA.w;
    c = rdMain * (1.0 + (tx.r - 0.5) * 0.95) * mix(vec3(0.965, 0.955, 0.93), vec3(1.035, 1.035, 1.03), smoothstep(0.15, 0.85, broad));       // warm sand, hardly shaded
    rdLean = (tx.gb - 0.5) * 0.7; rdShine = 0.04; rdGloss = 9.0; rdSky = 0.08;
    // worn into the land it lies on: palest where one walks, deeper towards the sides, and there the grass comes in over it bit by bit (w, 1 Jan 2027)
    float ragged = rdN2(q * 1.1) * 0.6 + rdN2(q * 4.3 + 7.0) * 0.4, in1 = smoothstep(0.0, min(2.6, vRdA.y * 0.8), edge + (broad - 0.5) * 0.5);
    c *= mix(vec3(0.85, 0.82, 0.73), vec3(1.055, 1.06, 1.09), in1);
#ifdef RD_CARPET
    float fade = min(0.55, vRdA.y * 0.25), over = smoothstep(0.0, 1.0, (edge - fade * 0.55 * ragged) / fade + (tx.r - 0.5) * 0.5); if (over < 0.01) discard; diffuseColor.a = over;
#endif`,
  // Colour that is not painted on but depends on where one looks from, like oil on water; and over it glass, which mirrors what is around it
  rainbow: /* glsl */`
    vec3 V = normalize(vViewPosition), n0 = normalize(vNormal); float look = rdSat(dot(n0, V)), jn = smoothstep(0.35, 0.65, vRdA.w), along = vRdA.z * 6.0, seam; vec2 px;
    vec2 r1 = vec2(vRdA.x + along, vRdA.x - along) / 3.1, r2 = q / 2.2, r = jn > 0.5 ? r2 : r1; { vec2 f1 = fwidth(r1), f2 = fwidth(r2); px = jn > 0.5 ? f2 : f1; } vec3 pane = rdPane(r, px, seam);
    float film = 0.95 * pow(1.0 - look, 1.4), h = mix(vRdA.x / vRdA.y * 0.36, (q.x + q.y) * 0.02, vRdA.w) + along * 0.0085 + film + (pane.z - 0.5) * 0.075 * (1.0 - smoothstep(0.05, 0.32, max(px.x, px.y)));
    c = rdHue(h); c = pow(c, vec3(1.25)) * 0.94 + 0.03; c *= 0.86 + 0.22 * pane.z;
    // waves in the glass draw what it mirrors out into long wavering streaks
    vec2 wave = vec2(rdN2(q * 0.55) + 0.5 * rdN2(q * 1.7 + 3.0), rdN2(q * 0.55 + 17.0) + 0.5 * rdN2(q * 1.7 + 23.0)) - 0.75; float calm = 1.0 - 0.8 * smoothstep(12.0, 60.0, length(vViewPosition)); rdLean = pane.xy + wave * 0.10 * calm;
    vec3 n = rdTilt(n0, rdLean), rv = reflect(-V, n), rw = inverseTransformDirection(rv, viewMatrix), vw = inverseTransformDirection(V, viewMatrix);
    float fres = 0.26 + 0.74 * pow(1.0 - rdSat(dot(n, V)), 3.0); vec3 seen = rdMirror(rw, 0.8 + 2.0 * (1.0 - calm));
    c *= 1.0 - 0.55 * seam;
    // the light lies on it as it does on water: drawn out towards the eye, broken up by the waves, and it goes along as one moves
    vec3 up = inverseTransformDirection(n0, viewMatrix), ro = rw - up * dot(rw, up); float lane = 0.0;
#if NUM_DIR_LIGHTS > 0
    { vec3 L = inverseTransformDirection(directionalLights[0].direction, viewMatrix), lo = L - up * dot(L, up); float tr = length(ro), tl = length(lo); if (tr > 0.02 && tl > 0.02) { float al = rdSat(dot(ro, lo) / (tr * tl)), hi = dot(rw - L, up); lane = pow(al, mix(14.0, 90.0, tr)) * exp(-hi * hi * 2.2) * smoothstep(0.02, 0.25, tr) * rdSat(dot(up, L) * 4.0); } }
#endif
    vec3 rs = normalize(rw + up * 0.22 * (rdN2(vec2(dot(q, vec2(0.7, 0.7)) * 2.3, 5.0)) - 0.2)); seen = (seen + rdMirror(rs, 1.8 + 1.5 * (1.0 - calm))) * 0.5; float lum = dot(seen, vec3(0.3, 0.6, 0.1)); seen *= 0.40 + 1.15 * smoothstep(0.25, 0.85, lum);
    rdGlow = c * (0.42 - 0.22 * fres) + mix(seen, seen * (c * 1.5 + 0.12), 0.40) * fres * (0.65 + 0.4 * calm) + mix(c, vec3(1.0, 0.97, 0.90), 0.7) * lane * (0.5 + 0.5 * pane.z) * (0.15 + 0.35 * calm); rdGlow /= 1.0 + 0.45 * max(0.0, dot(rdGlow, vec3(0.3, 0.6, 0.1)) - 0.45); rdShine = 0.26; rdGloss = 60.0; c *= 0.62;
    float lipw = 1.0 - smoothstep(0.0, 0.7, edge); rdGlow += rdLine * lipw * lipw * 0.22;
#ifdef RD_CARPET
    { float rm = rdIn(edge, 0.30); vec3 t = mix(rdLine, rdHue(along * 0.02 + 0.6 * look) * 0.45 + 0.55, 0.3); c = mix(c, t * 0.62, rm); rdGlow = mix(rdGlow, t * 0.5, rm); rdLean *= 1.0 - rm; }
#endif
    `,
};
const EDGE = { // kinds 2..4 of rdB.z; m: metres round the edge from the top down, along: metres along
  tarmac: /* glsl */`
    if (vRdB.z < 2.5) c = mix(rdMain, vec3(0.80, 0.80, 0.78), 0.45) * (0.82 + 0.3 * tx.r);
    else { c = mix(rdMain, vec3(0.62, 0.60, 0.57), 0.6) * (0.84 + 0.3 * tx.r); c *= 1.0 - 0.30 * exp(-m * 9.0); rdLean = (tx.gb - 0.5) * 0.6; }`,
  path: /* glsl */`
    float by = m + (rdN2(vec2(vRdA.z * 5.0, 1.0)) - 0.5) * 0.12; if (vRdB.z < 2.5) c = rdMain * vec3(0.70, 0.62, 0.52) * (0.76 + 0.46 * tx.r);
    else { c = rdMain * mix(vec3(0.78, 0.66, 0.50), vec3(0.62, 0.50, 0.37), smoothstep(0.30, 0.34, by)) * (0.76 + 0.46 * tx.r); c *= 1.0 - 0.25 * exp(-m * 8.0); }`,
  rainbow: /* glsl */`
    float look = rdSat(dot(normalize(vNormal), normalize(vViewPosition)));
    if (vRdB.z < 2.5) { c = mix(rdLine, rdHue(vRdA.z * 0.12 + 0.6 * look) * 0.45 + 0.55, 0.3); rdGlow = c * 0.46; c *= 0.66; rdShine = 0.4; rdGloss = 40.0; }
    else { float w = 0.5 + 0.5 * sin(6.283 * (vRdA.z * 0.05 + 1.1 * look + m * 0.35)); c = mix(vec3(0.16, 0.10, 0.50), vec3(0.46, 0.18, 0.64), w); rdGlow = c * 0.36 + vec3(0.35, 0.45, 1.0) * pow(1.0 - look, 3.0) * 0.35; rdShine = 0.35; rdGloss = 30.0; }`,
};
const RAILS = { // the barrier's beams (5) and posts (6)
  tarmac: `c = vRdB.z < 5.5 ? mix(rdLine, rdKerb, rdBand(m, 0.57, 0.67)) : rdMain * 1.05; rdShine = 0.25; rdGloss = 30.0;`,
  path: `c = mix(vec3(0.45, 0.25, 0.11), vec3(0.34, 0.18, 0.08), smoothstep(0.35, 0.75, rdN2(vec2(vRdA.z * 3.0, m * 22.0)))) * (vRdB.z < 5.5 ? 1.0 : 0.84);`,
  rainbow: `float look = rdSat(dot(normalize(vNormal), normalize(vViewPosition))); c = vRdB.z < 5.5 ? rdHue(vRdA.z * 0.12 + 0.9 * look) * 0.55 + 0.45 : mix(rdLine, vec3(0.86, 0.78, 1.0), 0.35); rdGlow = c * (vRdB.z < 5.5 ? 0.4 : 0.16); c *= 0.7; rdShine = 0.5; rdGloss = 40.0;`,
};
const made = new Map(), room = { value: null }, hasRoom = { value: 0 };
export function roadMaterial(look = 'tarmac', { colours = {}, carpet = false } = {}) {
  const at = { main: colours.road || DESIGN[look] || '#ffffff', line: look === 'rainbow' ? colours.lines || DESIGN.rim : colours.lines || DESIGN.lines, kerb: colours.kerb || DESIGN.kerb }, id = [look, at.main, at.line, at.kerb, carpet].join(); if (made.has(id)) return made.get(id);
  const m = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0xffffff, shininess: 20 }); m.name = 'road-' + look; const glass = look === 'rainbow';
  if (carpet) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -8; }
  if (carpet && look === 'path') { m.transparent = true; m.depthWrite = false; } // (its sides let the grass through)
  m.onBeforeCompile = (sh) => {
    if (!glass) sh.uniforms.rdTile = { value: tile(look) }; else { sh.uniforms.rdRoom = room; sh.uniforms.rdHasRoom = hasRoom; } sh.uniforms.rdGrade = shared.grade; for (const k of ['main', 'line', 'kerb']) sh.uniforms['rd' + k[0].toUpperCase() + k.slice(1)] = { value: lin(at[k]) };
    sh.uniforms.rdNear = { value: 0.004 + 0.0005 * ['path', 'tarmac', 'rainbow'].indexOf(look) }; sh.vertexShader = 'uniform float rdNear; attribute vec4 rdA; attribute vec4 rdB; attribute vec4 rdC; attribute float rdD; attribute vec3 rdP; attribute vec3 rdN; varying vec4 vRdA; varying vec4 vRdB; varying vec4 vRdC; varying float vRdD; varying vec3 vRdP; varying vec3 vRdN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRdA = rdA; vRdB = rdB; vRdC = rdC; vRdD = rdD; vRdP = rdP; vRdN = rdN;')
      // A carpet is drawn where it is, but as if it lay a little nearer to the eye along the same line: so the ground right under it can never show through, near or far
      .replace('#include <project_vertex>', '#include <project_vertex>' + (carpet ? '\ngl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 - rdNear), 1.0);' : ''));
    // (what the painting asks about the light is only declared further on in the shader: so it is painted right after the normal)
    sh.fragmentShader = (carpet ? '#define RD_CARPET\n' : '') + (glass ? '' : '#define RD_TILE\n') + sh.fragmentShader.replace('void main() {', HEAD + (glass ? GLASS : '') + 'void main() {').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 c = vec3(1.0); vec2 q = rdFlat(rdSide());
        if (vRdB.z < 0.5) { float edge = rdEdge(); ${TOP[look]}
 }
        else { float m = vRdB.w; ${glass ? '' : 'vec4 tx = rdTx(vec2(vRdA.z * 6.0, m) / 2.6);'} if (vRdB.z < 4.5) { ${EDGE[look]} if (vRdB.z > 3.5) c *= 0.82; } else { ${RAILS[look]} } }
        diffuseColor.rgb = c; normal = rdTilt(normal, rdLean); }`)
      .replace('#include <lights_phong_fragment>', '#include <lights_phong_fragment>\nmaterial.specularStrength = rdShine; material.specularShininess = rdGloss;')
      .replace('#include <opaque_fragment>', `outgoingLight += rdGlow;
#if NUM_HEMI_LIGHTS > 0
        { float rdF = 1.0 - rdSat(dot(normal, normalize(vViewPosition))); rdF *= rdF; outgoingLight += hemisphereLights[0].skyColor * RECIPROCAL_PI * rdF * rdF * rdSky; } // the sky lies on it where one looks along it
#endif
        outgoingLight = mix(outgoingLight, mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.299, 0.587, 0.114))), rdGrade.w) * rdGrade.rgb, ${glass ? '0.2' : '0.5'});\n#include <opaque_fragment>`);
  };
  m.userData.noBatch = true; m.customProgramCacheKey = () => 'tbRoad2' + look + (carpet ? 'C' : '');
  m.clone = function () { const c = THREE.MeshPhongMaterial.prototype.clone.call(this); c.onBeforeCompile = this.onBeforeCompile; c.customProgramCacheKey = this.customProgramCacheKey; c.clone = this.clone; return c; };
  made.set(id, m); return m;
}

// ---- one small picture of the surroundings, for the glass. Taken a side a frame when a rainbow road is first seen, and then kept
let cube = null, scene0 = null, step = 0;
export function mirrorOf(mesh) {
  if (typeof document === 'undefined') return mesh;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    if (cube?.busy || !scene.isScene || camera.isOrthographicCamera) return; if (scene !== scene0) { scene0 = scene; step = 0; hasRoom.value = 0; } if (step > 6) return;
    if (!cube) { const rt = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); cube = { rt, cam: new THREE.CubeCamera(0.5, 600, rt), busy: false }; room.value = rt.texture; }
    cube.busy = true; const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, tone = renderer.toneMapping, seen = []; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping;
    try {
      if (!step) { mesh.geometry.computeBoundingSphere(); cube.cam.position.copy(mesh.geometry.boundingSphere.center).applyMatrix4(mesh.matrixWorld); cube.cam.position.y += 4; cube.cam.updateMatrixWorld(true); if (cube.cam.coordinateSystem !== renderer.coordinateSystem) { cube.cam.coordinateSystem = renderer.coordinateSystem; cube.cam.updateCoordinateSystem(); } }
      if (step < 6) { scene.traverseVisible((o) => { if (o.material?.name === 'road-rainbow' || o.isSkinnedMesh) seen.push(o); }); for (const o of seen) o.visible = false; cube.rt.texture.generateMipmaps = step === 5; renderer.setRenderTarget(cube.rt, step); renderer.render(scene, cube.cam.children[step]); } else hasRoom.value = 1;
    } catch (e) { step = 9; console.warn('[road] mirror', e); } finally { for (const o of seen) o.visible = true; renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = auto; renderer.toneMapping = tone; cube.busy = false; } step++;
  }; return mesh;
}
