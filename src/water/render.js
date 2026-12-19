// V1-07 Water. Shared water rendering: one family of toon water materials and the geometry builders every water part uses.
//
// waterMaterial(kind, o) -> cached MeshToonMaterial (never mutate; same o -> same material; one GPU program per kind)
//   kind: 'surface' (pool tops / seas: world-space animated cell ripples, distance-faded swell, shore foam via aEdge, fresnel,
//                    sparkles, darker deep water, readable underside)
//         'side'    (translucent walls of pools: depth gradient via aDepth, world-space ripple bands)
//         'blob'    (floating bodies: vertex wobble, fresnel rim, inner glow, ripples riding with the body; front faces)
//         'blobIn'  (the same body seen from inside / its back faces: deeper, softer)
//         'fall'    (waterfall sheets: streaks scrolling along uv.y, foam at the edges)
//         'swirl'   (whirlpool disc: rotating spiral arms in polar uv)
//         'streak'  (current markers: soft moving dashes; per-vertex aOff phase, flows along local +Z)
//         'bubble'  (rising bubbles: per-vertex aOff phase, animated in the vertex shader)
//   o: { tint (hex|css), liquid: LIQUIDS key, style: 'calm'|'ripple'|'choppy', flow: [x,z] m/s surface drift, wobble: 0..1,
//        speed (streak / bubble / swirl / fall rate), opacity }
// LIQUIDS: water, goo, fizz, ink, soup, lava (colour, deep colour, glow, line strength, viscosity look). liquidOf(name).
// Geometry (all unit / unscaled part space; pass the part scale so tessellation and shore distances are in world metres):
//   gridSurface(w, d, sx, sz)            rectangle top at y=0 with aEdge (m to the edge); cells ~1 m, 24..96 per side
//   discSurface(r, sx, sz)               round top (polar), aEdge
//   polySurface(pts, sx, sz)             any polygon (grid clipped + snapped to the outline), aEdge
//   walls(pts, closed)                   vertical strip 0..1 along a footprint outline, aDepth (0 top .. 1 bottom)
//   seaSurface()                         camera-following level-wide sheet: dense near the centre, ~2 km reach (distance-capped)
//   blobSphere(r), tubeGeometry(curve, r, closed)   with enough segments for the wobble
// Everything is distance-capped: swell fades out by 90 m and ripple detail by 120 m, so coarse far tessellation never shows.
import * as THREE from 'three';
import { gradientMap, shared } from '../gfx/materials.js';

export const LIQUIDS = {
  water: { tint: 0x3fb8ff, deep: 0x16509e, glow: 0, line: 1, sky: 0xcfeeff, alpha: 0.84, label: 'Water' },
  goo: { tint: 0x86e04a, deep: 0x2c7a1e, glow: 0.05, line: 0.55, sky: 0xe6ffd0, alpha: 0.92, label: 'Goo' },
  fizz: { tint: 0xff9ad8, deep: 0xb4478f, glow: 0.04, line: 1.2, sky: 0xfff0fa, alpha: 0.82, label: 'Fizz' },
  ink: { tint: 0x5a4cb0, deep: 0x1c1440, glow: 0, line: 0.7, sky: 0xd8d0ff, alpha: 0.93, label: 'Ink' },
  soup: { tint: 0xf0b24c, deep: 0xa4561a, glow: 0.03, line: 0.6, sky: 0xfff2cc, alpha: 0.95, label: 'Soup' },
  lava: { tint: 0xff7a1e, deep: 0xa0160a, glow: 0.9, line: 0.9, sky: 0xffe08a, alpha: 1, label: 'Lava' },
};
export const LIQUID_KEYS = Object.keys(LIQUIDS);
export const liquidOf = (n) => LIQUIDS[n] || LIQUIDS.water;
export const STYLE_WAVE = { calm: 0.025, ripple: 0.065, choppy: 0.17 };

const toColor = (v, d) => {
  const c = new THREE.Color();
  try { if (v === undefined || v === null || v === '') c.set(d); else if (typeof v === 'number') c.setHex(v); else c.set(String(v)); } catch (e) { c.set(d); }
  return c;
};

// ---------------------------------------------------------------- GLSL
const COMMON = /* glsl */ `
uniform float uTime;
uniform vec4 uGrade;
uniform vec3 uDeep;
uniform vec3 uSky;
uniform float uWave;
uniform float uLine;
uniform float uGlow;
uniform vec2 uFlow;
uniform float uWob;
uniform float uSpeed;
vec2 tbH2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
// animated cell pattern: returns distance to the nearest cell edge (0 on the edge)
float tbCell(vec2 p, float t) {
  vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)); vec2 o = tbH2(i + g); o = 0.5 + 0.38 * sin(t + 6.2831 * o);
    vec2 r = g + o - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return sqrt(d2) - sqrt(d1);
}
float tbSwell(vec2 w, float t) { return sin(w.x * 0.83 + t * 1.55) * 0.5 + sin(w.y * 1.07 - t * 1.27) * 0.5 + sin((w.x + w.y) * 2.1 + t * 2.6) * 0.22; }
`;
const GRADE = `{ float gl = dot(outgoingLight, vec3(0.299, 0.587, 0.114)); outgoingLight = mix(outgoingLight, vec3(gl), uGrade.w) * uGrade.rgb; }`;

const VERT = {
  surface: {
    head: '#ifdef TB_SHORE\nattribute float aEdge;\nvarying float vEdge;\n#endif\nvarying vec3 vWp;\nvarying float vCamD;\n',
    begin: `
      vec4 tbW0 = modelMatrix * vec4(transformed, 1.0);
      float tbSy = max(1e-3, length(modelMatrix[1].xyz));
      float tbCd = distance(tbW0.xyz, cameraPosition);
      float tbAmp = uWave * (1.0 - smoothstep(35.0, 90.0, tbCd));
      #ifdef TB_SHORE
        vEdge = aEdge; tbAmp *= smoothstep(0.0, 1.4, aEdge);
      #endif
      // Keep both texture dimensions on a vertical or rotating pool.
      vec2 tbSheet = modelMatrix[3].xz + transformed.xz * vec2(length(modelMatrix[0].xyz), length(modelMatrix[2].xyz));
      transformed.y += tbSwell(tbSheet, uTime) * tbAmp / tbSy;
      vWp = vec3(tbSheet.x, tbW0.y, tbSheet.y); vCamD = tbCd;`,
  },
  side: {
    head: 'attribute float aDepth;\nvarying float vDepth;\nvarying vec3 vWp;\n',
    begin: 'vDepth = aDepth; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;',
  },
  blob: {
    head: 'varying vec3 vLp;\nvarying vec3 vWp;\nvarying vec2 vUv2;\n',
    begin: `
      vUv2 = uv;
      vec3 tbS = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
      vec3 tbP = transformed * tbS;
      float tbWb = sin(tbP.x * 1.3 + uTime * 2.3) * sin(tbP.y * 1.1 + uTime * 1.9) + sin(tbP.z * 1.7 - uTime * 2.7) * 0.5;
      transformed += objectNormal * tbWb * uWob * 0.16 / max(1e-3, (tbS.x + tbS.y + tbS.z) / 3.0);
      vLp = tbP; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
  },
  fall: { head: 'varying vec3 vWp;\nvarying vec2 vUv2;\n', begin: 'vUv2 = uv; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;' },
  swirl: { head: 'varying vec2 vUv2;\n', begin: 'vUv2 = uv;' },
  streak: {
    head: 'attribute float aOff;\nvarying float vFade;\nvarying vec2 vUv2;\n',
    begin: `
      float tbK = fract(aOff + uTime * uSpeed);
      transformed.z += (tbK - 0.5) * 2.0 * uFlow.y;          // uFlow.y = half length of the zone (local)
      vFade = sin(tbK * 3.14159); vUv2 = uv;`,
  },
  bubble: {
    head: 'attribute float aOff;\nvarying float vFade;\n',
    begin: `
      float tbK = fract(aOff + uTime * uSpeed);
      transformed.y += tbK * uFlow.y;                          // uFlow.y = column height (local)
      transformed.x += sin(uTime * 3.0 + aOff * 40.0) * 0.12 * tbK;
      transformed.z += cos(uTime * 2.6 + aOff * 31.0) * 0.12 * tbK;
      transformed *= 1.0;
      vFade = smoothstep(0.0, 0.08, tbK) * (1.0 - smoothstep(0.85, 1.0, tbK));`,
  },
};
VERT.blobIn = VERT.blob;

const FRAG = {
  surface: {
    head: '#ifdef TB_SHORE\nvarying float vEdge;\n#endif\nvarying vec3 vWp;\nvarying float vCamD;\n',
    body: `
      vec3 V = normalize(vViewPosition);
      float tbFr = pow(1.0 - clamp(abs(dot(normal, V)), 0.0, 1.0), 3.0);
      vec2 tbUv = vWp.xz + uFlow * uTime;
      float tbFar = 1.0 - smoothstep(40.0, 120.0, vCamD);
      float tbE1 = tbCell(tbUv * 0.55, uTime * 0.9);
      float tbE2 = tbCell(tbUv * 0.23 + 7.3, uTime * 0.55);
      float tbFar2 = 1.0 - smoothstep(70.0, 260.0, vCamD);
      float tbLines = (1.0 - smoothstep(0.02, 0.1, tbE1)) * 0.55 * tbFar + (1.0 - smoothstep(0.03, 0.14, tbE2)) * 0.45 * (0.35 + 0.65 * tbFar2);
      float tbDeep = 0.8;
      #ifdef TB_SHORE
        tbDeep = smoothstep(0.1, 3.2, vEdge);
      #endif
      vec3 tbBase = outgoingLight;
      outgoingLight = mix(tbBase * 1.02 + vec3(0.0, 0.04, 0.05), mix(tbBase, uDeep * 1.2, 0.62), tbDeep);
      outgoingLight = mix(outgoingLight, uSky, tbFr * 0.38);
      outgoingLight += uSky * tbLines * 0.21 * uLine;
      float tbSp = smoothstep(0.86, 1.0, sin(vWp.x * 3.1 + uTime * 2.2) * sin(vWp.z * 2.7 - uTime * 1.8)) * tbFar;
      outgoingLight += vec3(1.0) * tbSp * 0.35 * uLine;
      diffuseColor.a = mix(diffuseColor.a * mix(0.82, 1.0, tbDeep), 1.0, tbFr * 0.55 + tbLines * 0.15);
      #ifdef TB_SHORE
      {
        float wob = sin(vWp.x * 2.3 + uTime * 1.7) * 0.08 + sin(vWp.z * 2.9 - uTime * 1.3) * 0.08;
        float foam = 1.0 - smoothstep(0.05, 0.28 + wob, vEdge);
        float band = 1.0 - smoothstep(0.0, 0.06, abs(vEdge - (0.55 + 0.12 * sin(uTime * 1.4) + wob)));
        foam = max(foam, band * 0.45) * uLine;
        outgoingLight = mix(outgoingLight, vec3(1.0), foam * 0.85);
        diffuseColor.a = mix(diffuseColor.a, 0.96, foam);
      }
      #endif
      outgoingLight += uDeep * uGlow * (0.8 + 0.4 * tbLines) + vec3(1.0, 0.85, 0.4) * uGlow * tbLines * 0.6;
      if (!gl_FrontFacing) {   // seen from below: bright wavy window to the sky
        outgoingLight = mix(uDeep * 1.4 + vec3(0.06, 0.16, 0.2), uSky, 0.35 + tbLines * 0.35);
        diffuseColor.a = 0.7 + tbLines * 0.2;
      }`,
  },
  side: {
    head: 'varying float vDepth;\nvarying vec3 vWp;\n',
    body: `
      float tbB = 1.0 - smoothstep(0.03, 0.12, tbCell(vec2(vWp.x + vWp.z, vWp.y * 1.6) * 0.45, uTime * 0.7));
      outgoingLight = mix(outgoingLight * 1.12 + vec3(0.04, 0.1, 0.1), uDeep, pow(vDepth, 0.7) * 0.85);
      outgoingLight += uSky * tbB * 0.12 * uLine + uDeep * uGlow;
      diffuseColor.a *= mix(0.55, 0.95, vDepth);
      if (!gl_FrontFacing) diffuseColor.a *= 0.6;`,
  },
  blob: {
    head: 'varying vec3 vLp;\nvarying vec3 vWp;\nvarying vec2 vUv2;\n',
    body: `
      #ifdef TB_FLOW
        float tbFk = fract(vUv2.x * uFlow.x / 2.2 - uTime * uSpeed / 2.2);
        float tbCh = smoothstep(0.0, 0.25, tbFk) * (1.0 - smoothstep(0.35, 0.6, tbFk)) * (0.6 + 0.4 * sin(vUv2.y * 37.7));
        outgoingLight += uSky * tbCh * 0.22;
      #endif
      vec3 V = normalize(vViewPosition);
      float tbFr = pow(1.0 - clamp(abs(dot(normal, V)), 0.0, 1.0), 2.2);
      float tbE = tbCell(vLp.xz * 0.6 + vec2(vLp.y * 0.4, -vLp.y * 0.3), uTime * 0.8);
      float tbL = 1.0 - smoothstep(0.012, 0.06, tbE);
      outgoingLight = mix(outgoingLight * 1.05, uDeep * 1.2, 0.25 + 0.2 * (1.0 - tbFr));
      outgoingLight = mix(outgoingLight, uSky, tbFr * 0.7);
      outgoingLight += uSky * tbL * 0.14 * uLine;
      float tbHi = pow(max(0.0, dot(normal, normalize(vec3(-0.4, 0.8, 0.45)))), 24.0);
      outgoingLight += vec3(1.0) * tbHi * 0.6;
      outgoingLight += uDeep * uGlow;
      diffuseColor.a = clamp(diffuseColor.a * 0.72 + tbFr * 0.35 + tbL * 0.08, 0.0, 1.0);`,
  },
  blobIn: {
    head: 'varying vec3 vLp;\nvarying vec3 vWp;\nvarying vec2 vUv2;\n',
    body: `
      float tbE = tbCell(vLp.xz * 0.5 + vec2(vLp.y * 0.3, 0.0), uTime * 0.6);
      float tbL = 1.0 - smoothstep(0.03, 0.14, tbE);
      outgoingLight = mix(uDeep * 1.25 + vec3(0.03, 0.08, 0.1), uSky, 0.12 + tbL * 0.25) + uDeep * uGlow;
      diffuseColor.a *= 0.55;`,
  },
  fall: {
    head: 'varying vec3 vWp;\nvarying vec2 vUv2;\n',
    body: `
      vec2 q = vec2(vUv2.x * 6.0, vUv2.y * 2.0 + uTime * uSpeed);
      float s1 = smoothstep(0.55, 0.95, sin(q.x * 3.1 + sin(q.y * 1.3) * 0.8) * 0.5 + 0.5 + sin(q.y * 7.0 + q.x * 13.0) * 0.25);
      float s2 = 1.0 - smoothstep(0.02, 0.09, tbCell(vec2(vUv2.x * 9.0, vUv2.y * 0.9 + uTime * uSpeed * 0.7), uTime * 0.5));
      float edge = 1.0 - smoothstep(0.0, 0.12, min(vUv2.x, 1.0 - vUv2.x));
      float bottom = 1.0 - smoothstep(0.0, 0.14, vUv2.y);
      outgoingLight = mix(outgoingLight, uSky, 0.15 + s1 * 0.45 + s2 * 0.35);
      outgoingLight = mix(outgoingLight, vec3(1.0), max(edge * 0.6, bottom * 0.75));
      outgoingLight += uDeep * uGlow;
      diffuseColor.a = clamp(diffuseColor.a * (0.75 + s1 * 0.25) + bottom * 0.2, 0.0, 1.0) * (1.0 - smoothstep(0.92, 1.0, vUv2.y) * 0.4);`,
  },
  swirl: {
    head: 'varying vec2 vUv2;\n',
    body: `
      vec2 c = vUv2 - 0.5; float r = length(c) * 2.0; float a = atan(c.y, c.x);
      float arms = sin(a * 4.0 + r * 9.0 - uTime * uSpeed * 3.0) * 0.5 + 0.5;
      float lines = smoothstep(0.7, 0.95, arms) * (1.0 - smoothstep(0.75, 1.0, r));
      outgoingLight = mix(outgoingLight, uDeep * 0.6, (1.0 - r) * 0.7);
      outgoingLight += uSky * lines * 0.55;
      diffuseColor.a *= (1.0 - smoothstep(0.85, 1.0, r)) * (0.55 + lines * 0.4);`,
  },
  streak: {
    head: 'varying float vFade;\nvarying vec2 vUv2;\n',
    body: `
      float sx = 1.0 - abs(vUv2.x * 2.0 - 1.0);
      outgoingLight = mix(outgoingLight, uSky, 0.6);
      diffuseColor.a *= vFade * sx * smoothstep(0.0, 0.3, vUv2.y) * (1.0 - smoothstep(0.7, 1.0, vUv2.y));`,
  },
  bubble: {
    head: 'varying float vFade;\n',
    body: `
      vec3 V = normalize(vViewPosition);
      float tbFr = pow(1.0 - clamp(abs(dot(normal, V)), 0.0, 1.0), 2.0);
      outgoingLight = mix(outgoingLight, vec3(1.0), 0.35 + tbFr * 0.6);
      diffuseColor.a *= vFade * (0.25 + tbFr * 0.75);`,
  },
};

const cache = new Map();
// o.tint: colour; o.liquid; o.style; o.flow [x,z]; o.wobble; o.speed; o.opacity; o.shore (surface: geometry has aEdge)
export function waterMaterial(kind = 'surface', o = {}) {
  const liq = liquidOf(o.liquid);
  const style = STYLE_WAVE[o.style] != null ? o.style : 'ripple';
  const tint = toColor(o.tint, liq.tint);
  const flow = Array.isArray(o.flow) ? o.flow : [0, 0];
  const shore = kind === 'surface' && o.shore !== false;
  const key = [kind, tint.getHexString(), o.liquid || 'water', style, (+flow[0] || 0).toFixed(2), (+flow[1] || 0).toFixed(2), (+o.wobble || 0).toFixed(2), (+o.speed || 0).toFixed(2), o.opacity ?? '', shore ? 1 : 0, (+o.tubeFlow || 0).toFixed(2), (+o.tubeLength || 0).toFixed(1)].join('|');
  if (cache.has(key)) return cache.get(key);
  const side = kind === 'blob' ? THREE.FrontSide : kind === 'blobIn' ? THREE.BackSide : THREE.DoubleSide;
  const deep = toColor(null, liq.deep);
  // a custom tint darkens into a deep version of itself (keeps the hue the maker picked)
  if (o.tint !== undefined && o.tint !== null && o.tint !== '') deep.copy(tint).multiplyScalar(0.42).lerp(toColor(null, liq.deep), 0.25);
  const alpha = o.opacity ?? (kind === 'bubble' ? 0.9 : kind === 'streak' ? 0.5 : kind === 'swirl' ? 0.85 : kind === 'fall' ? 0.92 : liq.alpha);
  const m = new THREE.MeshToonMaterial({ color: tint, gradientMap: gradientMap(), transparent: alpha < 1 || kind !== 'surface', opacity: alpha, side,
    emissive: liq.glow > 0.5 ? deep.clone().multiplyScalar(0.6) : 0x000000 });
  m.depthWrite = liq.alpha >= 1 && (kind === 'surface' || kind === 'side');
  const U = {
    uDeep: { value: deep }, uSky: { value: toColor(null, liq.sky) },
    uWave: { value: kind === 'surface' ? STYLE_WAVE[style] * (o.liquid === 'goo' || o.liquid === 'lava' || o.liquid === 'soup' ? 0.5 : 1) : 0 },
    uLine: { value: liq.line * (style === 'calm' ? 0.7 : style === 'choppy' ? 1.25 : 1) }, uGlow: { value: liq.glow },
    uFlow: { value: new THREE.Vector2(+flow[0] || 0, +flow[1] || 0) }, uWob: { value: Math.max(0, Math.min(1.5, o.wobble ?? 0.4)) },
    uSpeed: { value: +o.speed || (kind === 'fall' ? 1.4 : kind === 'swirl' ? 1 : kind === 'bubble' ? 0.25 : 0.4) },
  };
  if (o.liquid === 'lava' || o.liquid === 'goo' || o.liquid === 'soup') U.uFlow.value.multiplyScalar(0.35);
  const V = VERT[kind] || VERT.surface, F = FRAG[kind] || FRAG.surface;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.time; sh.uniforms.uGrade = shared.grade;
    Object.assign(sh.uniforms, U);
    sh.vertexShader = COMMON + V.head + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + V.begin);
    sh.fragmentShader = COMMON + F.head + sh.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <opaque_fragment>', F.body + '\n' + GRADE + '\n#include <opaque_fragment>');
  };
  const flowDef = (kind === 'blob') && !!o.tubeFlow;
  if (flowDef) { U.uFlow.value.set(+o.tubeLength || 10, 0); U.uSpeed.value = +o.tubeFlow; }
  if (shore) m.defines = { TB_SHORE: '' }; else if (flowDef) m.defines = { TB_FLOW: '' };
  m.customProgramCacheKey = () => 'tbwater3_' + kind + (shore ? '_s' : '') + (flowDef ? '_f' : '');
  m.userData.water = { kind, uniforms: U };
  cache.set(key, m);
  return m;
}

// ---------------------------------------------------------------- geometry
const cellsFor = (worldSize) => Math.max(2, Math.min(96, Math.ceil(Math.max(worldSize / 1.0, Math.min(24, worldSize * 4)))));

// rectangle w x d (unit space) at y = 0, aEdge in world metres given the part scale
export function gridSurface(w = 4, d = 4, sx = 1, sz = 1) {
  const nx = cellsFor(w * sx), nz = cellsFor(d * sz);
  const g = new THREE.PlaneGeometry(w, d, nx, nz); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, e = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) e[i] = Math.max(0, Math.min((w / 2 - Math.abs(p.getX(i))) * sx, (d / 2 - Math.abs(p.getZ(i))) * sz));
  g.setAttribute('aEdge', new THREE.BufferAttribute(e, 1));
  return g;
}
// round (elliptical with sx != sz) top, polar grid
export function discSurface(r = 2, sx = 1, sz = 1) {
  const R = r * Math.max(sx, sz);
  const rings = Math.max(6, Math.min(64, Math.ceil(R / 0.8))), segs = Math.max(64, Math.min(192, Math.ceil(2 * Math.PI * R / 1.0)));
  const pos = [0, 0, 0], edge = [r * Math.min(sx, sz)], idx = [];
  for (let k = 1; k <= rings; k++) {
    const rr = (k / rings) * r;
    for (let s = 0; s < segs; s++) { const a = (s / segs) * Math.PI * 2; pos.push(Math.cos(a) * rr, 0, Math.sin(a) * rr); edge.push((r - rr) * Math.min(sx, sz)); }
  }
  for (let s = 0; s < segs; s++) idx.push(0, 1 + ((s + 1) % segs), 1 + s);
  for (let k = 1; k < rings; k++) {
    const a0 = 1 + (k - 1) * segs, b0 = 1 + k * segs;
    for (let s = 0; s < segs; s++) { const s1 = (s + 1) % segs; idx.push(a0 + s, a0 + s1, b0 + s, a0 + s1, b0 + s1, b0 + s); }
  }
  return finishGeo(pos, idx, { aEdge: [edge, 1] });
}
function finishGeo(pos, idx, attrs = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  for (const [k, [arr, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.Float32BufferAttribute(arr, n));
  if (!attrs.uv) { const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] * 0.25, pos[i + 2] * 0.25); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
  g.setIndex(idx); g.computeVertexNormals();
  // flat tops face +Y even after the averaging
  return g;
}

// ---- polygons
export function polyArea(pts) { let a = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1]; return a / 2; }
export function polyContains(pts, x, z) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
// nearest point on the outline (out[0..1]) and the distance
export function polyNearest(pts, x, z, out = [0, 0], sx = 1, sz = 1) {
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const ax = pts[j][0] * sx, az = pts[j][1] * sz, bx = pts[i][0] * sx, bz = pts[i][1] * sz;
    const px = x * sx, pz = z * sz, ex = bx - ax, ez = bz - az, L = ex * ex + ez * ez;
    let t = L > 1e-12 ? ((px - ax) * ex + (pz - az) * ez) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + ex * t, qz = az + ez * t, d = Math.hypot(px - qx, pz - qz);
    if (d < best) { best = d; out[0] = qx / sx; out[1] = qz / sz; }
  }
  return best; // world metres (scaled)
}
// polygon top: a grid over the bounds, triangles touching the inside kept, outside vertices snapped onto the outline
export function polySurface(pts, sx = 1, sz = 1) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of pts) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  const w = maxX - minX, d = maxZ - minZ;
  const nx = Math.max(8, cellsFor(w * sx)), nz = Math.max(8, cellsFor(d * sz));
  const vin = [], pos = [], edge = [], q = [0, 0];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    let x = minX + (w * i) / nx, z = minZ + (d * j) / nz;
    const inside = polyContains(pts, x, z);
    const dist = polyNearest(pts, x, z, q, sx, sz);
    if (!inside) { x = q[0]; z = q[1]; }
    vin.push(inside); pos.push(x, 0, z); edge.push(inside ? dist : 0);
  }
  const idx = [], at = (i, j) => j * (nx + 1) + i;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), e = at(i + 1, j + 1);
    for (const [p0, p1, p2] of [[a, c, b], [b, c, e]]) {
      if (!(vin[p0] || vin[p1] || vin[p2])) {
        // a triangle with no inside vertex may still cover a thin sliver of the polygon: keep it when its centre is inside
        const cx = (pos[p0 * 3] + pos[p1 * 3] + pos[p2 * 3]) / 3, cz = (pos[p0 * 3 + 2] + pos[p1 * 3 + 2] + pos[p2 * 3 + 2]) / 3;
        if (!polyContains(pts, cx, cz)) continue;
      }
      // drop degenerate triangles (all snapped onto one edge point)
      const ux = pos[p1 * 3] - pos[p0 * 3], uz = pos[p1 * 3 + 2] - pos[p0 * 3 + 2], vx = pos[p2 * 3] - pos[p0 * 3], vz = pos[p2 * 3 + 2] - pos[p0 * 3 + 2];
      if (Math.abs(ux * vz - uz * vx) < 1e-7) continue;
      if (ux * vz - uz * vx > 0) idx.push(p0, p2, p1); else idx.push(p0, p1, p2);
    }
  }
  const g = finishGeo(pos, idx, { aEdge: [edge, 1] });
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}
// vertical walls along an outline (unit height 0..1), aDepth 0 at the top, 1 at the bottom
export function walls(pts, closed = true, rows = 3) {
  const pos = [], dep = [], uv = [], idx = [];
  const n = pts.length, segs = closed ? n : n - 1;
  let acc = 0;
  for (let s = 0; s < segs; s++) {
    const a = pts[s], b = pts[(s + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const base = pos.length / 3;
    for (let r = 0; r <= rows; r++) {
      const y = 1 - r / rows;
      pos.push(a[0], y, a[1], b[0], y, b[1]); dep.push(1 - y, 1 - y); uv.push(acc * 0.25, y, (acc + L) * 0.25, y);
    }
    for (let r = 0; r < rows; r++) { const i0 = base + r * 2; idx.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3); }
    acc += L;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
export const rectPts = (hw, hd) => [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
export const circlePts = (r, n = 48) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r]);

// level-wide sheet in XZ around the origin: ring radii grow geometrically (0.6 m near the centre .. 2.4 km), 72 spokes
let seaGeo = null;
export function seaSurface() {
  if (seaGeo) return seaGeo;
  const spokes = 72, rings = [];
  let r = 0.6; while (r < 2400) { rings.push(r); r *= r < 30 ? 1.12 : 1.22; }
  const pos = [0, 0, 0], edge = [99], idx = [];
  for (const rr of rings) for (let s = 0; s < spokes; s++) { const a = (s / spokes) * Math.PI * 2; pos.push(Math.cos(a) * rr, 0, Math.sin(a) * rr); edge.push(99); }
  for (let s = 0; s < spokes; s++) idx.push(0, 1 + ((s + 1) % spokes), 1 + s);
  for (let k = 1; k < rings.length; k++) {
    const a0 = 1 + (k - 1) * spokes, b0 = 1 + k * spokes;
    for (let s = 0; s < spokes; s++) { const s1 = (s + 1) % spokes; idx.push(a0 + s, a0 + s1, b0 + s, a0 + s1, b0 + s1, b0 + s); }
  }
  seaGeo = finishGeo(pos, idx, { aEdge: [edge, 1] });
  const n = seaGeo.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  seaGeo.userData.shared = true;
  return seaGeo;
}

export function blobSphere(r = 2) { const g = new THREE.SphereGeometry(r, 48, 32); g.translate(0, r, 0); return g; }
// tube along a THREE.Curve, capped with half spheres when open
export function tubeGeometry(curve, r = 1, closed = false) {
  const L = curve.getLength();
  const segs = Math.max(16, Math.min(1200, Math.ceil(L * 3))); // long many-turn spirals keep round coils
  const g = new THREE.TubeGeometry(curve, segs, r, 20, closed);
  if (closed) return g;
  const parts = [g];
  for (const [t, sgn] of [[0, -1], [1, 1]]) {
    const p = curve.getPointAt(t), tan = curve.getTangentAt(t).normalize();
    const cap = new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); // dome along +Y
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan.multiplyScalar(sgn));
    cap.applyQuaternion(q); cap.translate(p.x, p.y, p.z);
    parts.push(cap);
  }
  return mergeSimple(parts);
}
// merge non-indexed-compatible geometries (position / normal / uv only)
export function mergeSimple(list) {
  const pos = [], nor = [], uv = [], idx = []; let base = 0;
  for (const g0 of list) {
    const g = g0; // indexed or not, both paths below read it as is (toNonIndexed() on a non-indexed geometry only warned)
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) idx.push(base + i);
    base += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

// a mesh with sensible water render state (transparent water draws after opaque things, shallow-first ordering)
export function waterMesh(geo, material, order = 2) {
  const m = new THREE.Mesh(geo, material); m.renderOrder = order; m.receiveShadow = false; m.castShadow = false;
  return m;
}
