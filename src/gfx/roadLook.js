// The Road's three looks (parts/road.js): tarmac, an unpaved path and a rainbow road. Painted in the shader from where a spot lies on the
// road, so that lines stay crisp and follow any bend, taper or junction, and nothing is ever stretched.
//
//   roadMaterial(look, { colours, carpet }) -> the one material of a road's top, edge and sides. Its geometry comes from gfx/roadMesh.js:
//     rdA = metres to the left of the middle, half the width there, dashes along, 0..1 how much of a junction it is (no middle line there)
//     rdB = metres to the nearest end or shoulder, from how far out that goes, what it is (0 top, 1 kerb, 2 rim, 3 side, 4 underside), metres round the edge
//     rdP = metres in the level or the piece, for the painting
import * as THREE from 'three';
import { shared } from './materials.js';

export const DESIGN = { tarmac: '#737987', lines: '#fbf8ea', kerb: '#e23c36', path: '#d3a262', rim: '#fff3c2' };
const lin = (hex) => new THREE.Color(hex);

// One painted tile, made of numbers, so that it is there without a canvas as well. r: fine grain, g: soft patches, b: pebbles (how high), a: which way they lean to the light
let _tile = null;
function tile() {
  if (_tile) return _tile; const N = 256, d = new Uint8Array(N * N * 4), H = new Float32Array(N * N); let s = 20261230; const R = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const blobs = (out, n, lo, hi, f) => { for (let i = 0; i < n; i++) { const x = R() * N, y = R() * N, r = lo + R() * (hi - lo), k = 0.65 + R() * 0.35, a = R() * 3.14, v = R(), c = Math.cos(a), q = Math.sin(a), m = Math.ceil(r); for (let j = -m; j <= m; j++) for (let l = -m; l <= m; l++) { const u = (j * c + l * q) / r, w = (l * c - j * q) / (r * k), e = u * u + w * w; if (e < 1) { const o = ((Math.floor(y) + l + N) % N) * N + (Math.floor(x) + j + N) % N; out[o] = f(out[o], e, v); } } } };
  const grain = new Float32Array(N * N).fill(0.5), soft = new Float32Array(N * N).fill(0.5); blobs(grain, 5200, 1, 2.6, (o, e, v) => o + (v - 0.5) * 0.55 * (1 - e)); blobs(soft, 260, 10, 34, (o, e, v) => o + (v - 0.5) * 0.34 * (1 - e) ** 2); blobs(H, 46, 2.4, 6.2, (o, e) => Math.max(o, Math.sqrt(1 - e)));
  for (let i = 0; i < N * N; i++) { const x = i % N, y = (i / N) | 0, at = (a, b) => H[((b + N) % N) * N + (a + N) % N]; d[i * 4] = 255 * Math.min(1, Math.max(0, grain[i])); d[i * 4 + 1] = 255 * Math.min(1, Math.max(0, soft[i])); d[i * 4 + 2] = 255 * H[i]; d[i * 4 + 3] = 255 * Math.min(1, Math.max(0, 0.5 + (at(x + 1, y + 1) - at(x - 1, y - 1)) * 0.6)); }
  _tile = new THREE.DataTexture(d, N, N); _tile.wrapS = _tile.wrapT = THREE.RepeatWrapping; _tile.magFilter = THREE.LinearFilter; _tile.minFilter = THREE.LinearMipmapLinearFilter; _tile.generateMipmaps = true; _tile.anisotropy = 8; _tile.needsUpdate = true; return _tile;
}

const HEAD = /* glsl */`
varying vec4 vRdA; varying vec4 vRdB; varying vec3 vRdP; varying vec3 vRdN; uniform vec4 rdGrade; uniform sampler2D rdTile; uniform vec3 rdMain, rdLine, rdKerb;
vec3 rdGlow = vec3(0.0);
float rdH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float rdN(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(rdH(i), rdH(i + vec2(1,0)), f.x), mix(rdH(i + vec2(0,1)), rdH(i + vec2(1,1)), f.x), f.y); }
float rdBand(float x, float a, float b){ float w = max(fwidth(x), 1e-4) * 0.75; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); } // between a and b, as crisp as the picture allows
float rdFull(float k){ return clamp(k, 0.0, 1.0); }
vec3 rdHue(float h){ return 0.5 + 0.5 * cos(6.28318 * (h + vec3(0.0, 0.67, 0.33))); }
// metres to the road's own edge: its side, its end, or the shoulder where it changes width at once
float rdEdge(){ float a = abs(vRdA.x), d = vRdA.y - a; if (vRdB.x < 40.0) d = min(d, a > vRdB.y ? vRdB.x : length(vec2(vRdB.x, vRdB.y - a))); return d; }
vec2 rdFlat(){ vec3 n = abs(normalize(vRdN)); return n.y > 0.45 ? vRdP.xz : n.x > n.z ? vRdP.zy : vRdP.xy; } // the painting lies flat on the ground, and up the side of a loop
// One pane of rainbow glass. Its colour answers to where one looks from, and each leans a little its own way; stars in it wink as one goes by
vec3 rdSat(vec3 c){ return clamp(c, 0.0, 1.0); } float rdSat(float c){ return clamp(c, 0.0, 1.0); }
vec3 rdPane(vec2 r, float hue, float look, vec3 V){ vec2 id = floor(r), f = fract(r) - 0.5; float px = max(fwidth(r.x), fwidth(r.y)), far = smoothstep(0.03, 0.4, px), rim = max(abs(f.x), abs(f.y)); vec2 lean = vec2(rdH(id + 3.1), rdH(id + 7.7)) - 0.5;
  hue += (dot(V.xy, lean) * 0.42 + (rdH(id) - 0.5) * 0.07) * (1.0 - far); vec3 c = mix(rdHue(hue), rdHue(hue + 0.10 + 0.10 * (f.x + f.y) * (1.0 - far)), 0.5);
  c = mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 1.12); c = rdSat(c * 0.80 + 0.16); c += 0.10 * (1.0 - far) * smoothstep(-0.2, 0.9, f.x + f.y) - 0.03 * (1.0 - far);
  float seam = smoothstep(0.462 - px, 0.485, rim) * (1.0 - far); c = mix(c, c * 0.45 + 0.55, seam * 0.75); // a thin bright line round each
  vec2 g = r * 2.0, k = floor(g), o = fract(g) - 0.5 - (vec2(rdH(k + 1.7), rdH(k + 5.3)) - 0.5) * 0.5; float on = smoothstep(0.5, 0.95, sin(6.28 * (rdH(k) + 2.3 * look + dot(V.xy, vec2(1.3, 0.9)))) * 0.5 + 0.5) * step(0.62, rdH(k + 11.0));
  float sz = 0.16 + 0.16 * rdH(k + 2.2), sp = rdSat(1.0 - (sqrt(abs(o.x)) + sqrt(abs(o.y))) / sqrt(sz)) * on * (1.0 - smoothstep(0.1, 0.4, px)); sp = min(1.0, sp * 3.0); rdGlow += sp * 0.4; return c + sp * 0.9; }
vec4 rdTx(vec2 p){ return mix(texture2D(rdTile, p), texture2D(rdTile, mat2(0.8, -0.6, 0.6, 0.8) * p * 1.31 + 0.37), smoothstep(0.42, 0.58, rdN(p * 0.9 + 5.0))); }
`;
const TOP = {
  tarmac: /* glsl */`
    vec4 tx = rdTx(q / 3.2); float broad = rdN(q / 7.0) * 0.6 + rdN(q / 2.6 + 9.0) * 0.4, a = abs(vRdA.x), rel = a / vRdA.y;
    c = rdMain * (0.92 + 0.13 * smoothstep(0.25, 0.75, broad)) * (0.88 + 0.24 * tx.r) * (0.95 + 0.1 * tx.g);
    c *= 1.0 - 0.10 * exp(-pow((rel - 0.42) / 0.17, 2.0)) * (1.0 - vRdA.w);               // where the wheels run
    c = mix(c, c * vec3(1.13, 1.10, 1.03), 1.0 - smoothstep(0.15, 0.75, edge));            // dusty beyond the line
    float wear = smoothstep(0.16, 0.34, tx.r * 0.7 + broad * 0.35), li = rdBand(edge, 0.42, 0.42 + min(0.3, vRdA.y * 0.1));
    if (vRdA.y > 2.4) li = max(li, rdBand(a, -1.0, 0.13) * rdBand(abs(fract(vRdA.z) - 0.5), 0.0, 0.25) * (1.0 - smoothstep(0.75, 0.95, vRdA.w)) * step(1.2, edge));
    c = mix(c, rdLine * (0.93 + 0.1 * tx.r), li * mix(0.72, 1.0, wear));
#ifdef RD_CARPET
    { float kb = 1.0 - step(rdFull(vRdB.w) * 0.62, edge), w = fwidth(vRdA.z * 3.0); c = mix(c, mix(rdLine, rdKerb, mix(step(0.5, fract(vRdA.z * 3.0)), 0.5, smoothstep(0.4, 1.0, w))) * (0.96 + 0.08 * tx.r), kb * step(0.01, vRdB.w)); } // kerbs are painted on
#endif`,
  path: /* glsl */`
    vec4 tx = rdTx(q / 4.4); float broad = rdN(q / 5.0) * 0.6 + rdN(q / 1.9 + 9.0) * 0.4, a = abs(vRdA.x), rel = a / vRdA.y, rag = rdN(q * 0.85) * 0.6 + rdN(q * 2.3 + 4.0) * 0.4;
    c = rdMain * mix(vec3(0.90, 0.87, 0.82), vec3(1.07, 1.06, 1.03), smoothstep(0.25, 0.75, broad)) * (0.94 + 0.12 * tx.r) * (0.92 + 0.16 * tx.g);
    float rut = exp(-pow((rel - 0.40 - (rag - 0.5) * 0.1) / 0.13, 2.0)) * (1.0 - vRdA.w); c = mix(c, c * vec3(0.84, 0.79, 0.73), rut);
    float st = smoothstep(0.12, 0.3, tx.b) * (1.0 - 0.8 * rut); c = mix(c * (1.0 - 0.10 * smoothstep(0.0, 0.12, tx.b)), rdMain * vec3(1.12, 1.17, 1.26) * (0.72 + 0.62 * tx.a), st); // pebbles, pressed in where the wheels run
    float lip = edge + (rag - 0.62) * 0.75; c = mix(c, rdMain * vec3(0.70, 0.62, 0.53), (1.0 - smoothstep(0.02, 0.42, lip)) * 0.85);
#ifdef RD_CARPET
    if (lip + 0.10 < 0.0) discard;
#endif`,
  // Colour that is not painted on but depends on where one looks from, like oil on water or the back of a disc: each tile answers the light at an angle of its own
  rainbow: /* glsl */`
    vec3 N = normalize(vNormal), V = normalize(vViewPosition); float look = saturate(dot(N, V)), jn = smoothstep(0.0, 1.0, vRdA.w);
    vec2 r1 = vec2(vRdA.x + vRdA.z * 6.0, vRdA.x - vRdA.z * 6.0) / 2.6, r2 = q / 2.6; // panes along the road, and where roads meet, panes that belong to neither
    float film = 1.45 * pow(1.0 - look, 1.5), h1 = vRdA.x / vRdA.y * 0.30 + vRdA.z * 0.05, h2 = (q.x + q.y) * 0.02;
    c = jn > 0.99 ? rdPane(r2, h2 + film, look, V) : jn < 0.01 ? rdPane(r1, h1 + film, look, V) : mix(rdPane(r1, h1 + film, look, V), rdPane(r2, h2 + film, look, V), jn);
    c = mix(c, vec3(1.0, 0.97, 1.0), pow(1.0 - look, 3.0) * 0.28);
    c = mix(c, vec3(1.0, 0.98, 0.90), (1.0 - smoothstep(0.05, 0.5, edge)) * 0.45); rdGlow += c * c * 0.42;
#ifdef RD_CARPET
    { float rm = 1.0 - smoothstep(0.30, 0.34 + fwidth(edge), edge); c = mix(c, mix(rdLine, rdHue(vRdA.z * 0.3 + 1.2 * look) * 0.4 + 0.6, 0.35), rm); rdGlow = mix(rdGlow, c * 0.55, rm); }
#endif
    `,
};
const EDGE = { // kinds 1..4 of rdB.z; m: metres round the edge from the top down, along: metres along
  tarmac: /* glsl */`
    if (vRdB.z < 1.5) { float b = step(0.5, fract(vRdA.z * 3.0)); float w = fwidth(vRdA.z * 3.0); b = mix(b, 0.5, smoothstep(0.4, 1.0, w)); c = mix(rdLine, rdKerb, b) * (0.96 + 0.08 * tx.r); }
    else if (vRdB.z < 2.5) c = mix(rdMain, vec3(0.80, 0.80, 0.78), 0.72) * (0.95 + 0.1 * tx.r);
    else { c = mix(rdMain, vec3(0.66, 0.65, 0.63), 0.6) * (0.92 + 0.12 * tx.g) * (0.95 + 0.1 * tx.r); c *= 1.0 - 0.28 * exp(-m * 9.0); }`,
  path: /* glsl */`
    float by = m + (rdN(vec2(vRdA.z * 5.0, 1.0)) - 0.5) * 0.12; if (vRdB.z < 2.5) c = rdMain * vec3(0.72, 0.64, 0.55) * (0.93 + 0.14 * tx.r);
    else { c = rdMain * mix(vec3(0.80, 0.68, 0.52), vec3(0.68, 0.56, 0.42), smoothstep(0.30, 0.34, by)) * (0.92 + 0.16 * tx.g); c *= 1.0 - 0.25 * exp(-m * 8.0); }`,
  rainbow: /* glsl */`
    float look = saturate(dot(normalize(vNormal), normalize(vViewPosition)));
    if (vRdB.z < 2.5) { c = mix(rdLine, rdHue(vRdA.z * 0.05 + 1.2 * look) * 0.4 + 0.6, 0.35); rdGlow += c * 0.55; }
    else { float w = 0.5 + 0.5 * sin(6.283 * (vRdA.z * 0.05 + 1.1 * look + m * 0.35)); c = mix(vec3(0.25, 0.17, 0.66), vec3(0.60, 0.27, 0.74), w); rdGlow += c * 0.34; }`,
};
const RAILS = { // the barrier's beams (5) and posts (6)
  tarmac: `c = vRdB.z < 5.5 ? mix(rdLine, rdKerb, rdBand(m, 0.57, 0.67)) : rdMain * 1.05;`,
  path: `c = mix(vec3(0.45, 0.25, 0.11), vec3(0.34, 0.18, 0.08), smoothstep(0.35, 0.75, rdN(vec2(vRdA.z * 3.0, m * 22.0)))) * (vRdB.z < 5.5 ? 1.0 : 0.84);`,
  rainbow: `float look = saturate(dot(normalize(vNormal), normalize(vViewPosition))); c = vRdB.z < 5.5 ? rdHue(vRdA.z * 0.12 + 0.9 * look) * 0.55 + 0.45 : mix(rdLine, vec3(0.86, 0.78, 1.0), 0.35); rdGlow += c * (vRdB.z < 5.5 ? 0.5 : 0.16);`,
};
const made = new Map();
export function roadMaterial(look = 'tarmac', { colours = {}, carpet = false } = {}) {
  const at = { main: colours.road || DESIGN[look] || '#ffffff', line: look === 'rainbow' ? colours.lines || DESIGN.rim : colours.lines || DESIGN.lines, kerb: colours.kerb || DESIGN.kerb }, id = [look, at.main, at.line, at.kerb, carpet].join(); if (made.has(id)) return made.get(id);
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff }); m.name = 'road-' + look;
  if (carpet) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -8; }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.rdTile = { value: tile() }; sh.uniforms.rdGrade = shared.grade; for (const k of ['main', 'line', 'kerb']) sh.uniforms['rd' + k[0].toUpperCase() + k.slice(1)] = { value: lin(at[k]) };
    sh.uniforms.rdNear = { value: 0.004 + 0.0005 * ['path', 'tarmac', 'rainbow'].indexOf(look) }; sh.vertexShader = 'uniform float rdNear; attribute vec4 rdA; attribute vec4 rdB; attribute vec3 rdP; attribute vec3 rdN; varying vec4 vRdA; varying vec4 vRdB; varying vec3 vRdP; varying vec3 vRdN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRdA = rdA; vRdB = rdB; vRdP = rdP; vRdN = rdN;')
      // A carpet is drawn where it is, but as if it lay a little nearer to the eye along the same line: so the ground right under it can never show through, near or far
      .replace('#include <project_vertex>', '#include <project_vertex>' + (carpet ? '\ngl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 - rdNear), 1.0);' : ''));
    sh.fragmentShader = (carpet ? '#define RD_CARPET\n' : '') + HEAD + sh.fragmentShader.replace('#include <map_fragment>', `
      { vec3 c = vec3(1.0); vec2 q = rdFlat();
        if (vRdB.z < 0.5) { float edge = rdEdge(); ${TOP[look]}
 }
        else { float m = vRdB.w; vec4 tx = rdTx(vec2(vRdA.z * 6.0, m) / 3.0); if (vRdB.z < 4.5) { ${EDGE[look]} if (vRdB.z > 3.5) c *= 0.82; } else { ${RAILS[look]} } }
        diffuseColor.rgb = c; }`)
      .replace('#include <opaque_fragment>', `outgoingLight ${look === 'rainbow' ? '= outgoingLight * 0.62 + rdGlow' : '+= rdGlow'};
        outgoingLight = mix(outgoingLight, mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.299, 0.587, 0.114))), rdGrade.w) * rdGrade.rgb, ${look === 'rainbow' ? '0.2' : '0.5'});\n#include <opaque_fragment>`);
  };
  m.userData.noBatch = true; m.customProgramCacheKey = () => 'tbRoad' + look + (carpet ? 'C' : '');
  m.clone = function () { const c = THREE.MeshLambertMaterial.prototype.clone.call(this); c.onBeforeCompile = this.onBeforeCompile; c.customProgramCacheKey = this.customProgramCacheKey; c.clone = this.clone; return c; };
  made.set(id, m); return m;
}
