// Shared material for successor terrain. Fixes repetition at the root, for every ground type now and later:
// - texture tiles carry fine detail only (no broad light/dark or hue areas, which line up into stripes when a tile repeats);
// - broad variation (hue drift, darker stretches) comes from world-space value noise in the shader, which never repeats;
// - the tile is sampled twice (second copy rescaled, and rotated on flat ground) and the two are blended by world noise,
//   so even the fine detail has no visible period on long or wide blocks. Bands on sides stay level (no rotation there).
// Cost: two texture reads and a few noise evaluations per pixel, Lambert shading as before.
import * as THREE from 'three';

// Recolour in OKLab (a perceptual space): each painted colour keeps its difference from the design colour, turned to the picked
// colour's hue and scaled to its strength. The design colour itself lands exactly on the picked one.
const RECOLOUR = /* glsl */`
uniform vec3 tbFrom; uniform vec3 tbTo; uniform vec4 tbTurn; // tbTurn: ab rotation+scale (x, y), lightness contrast (z)
vec3 tbLab(vec3 c){ vec3 l = pow(max(mat3(0.4122214708,0.2119034982,0.0883024619, 0.5363325363,0.6806995451,0.2817188376, 0.0514459929,0.1073969566,0.6299787005) * c, 0.0), vec3(1.0/3.0));
  return mat3(0.2104542553,1.9779984951,0.0259040371, 0.7936177850,-2.4285922050,0.7827717662, -0.0040720468,0.4505937099,-0.8086757660) * l; }
vec3 tbRgb(vec3 c){ vec3 l = mat3(1.0,1.0,1.0, 0.3963377774,-0.1055613458,-0.0894841775, 0.2158037573,-0.0638541728,-1.2914855480) * c; l = l * l * l;
  return clamp(mat3(4.0767416621,-1.2684380046,-0.0041960863, -3.3077115913,2.6097574011,-0.7034186147, 0.2309699292,-0.3413193965,1.7076147010) * l, 0.0, 1.0); }
vec3 tbRecolour(vec3 c){ vec3 a = tbLab(c); vec2 d = a.yz - tbFrom.yz;
  return tbRgb(vec3(tbTo.x + (a.x - tbFrom.x) * tbTurn.z, tbTo.yz + vec2(d.x * tbTurn.x - d.y * tbTurn.y, d.x * tbTurn.y + d.y * tbTurn.x))); }
`;
const NOISE = /* glsl */`
varying vec3 vTbW;
uniform vec3 tbA; uniform vec3 tbB; uniform vec3 tbFreq; uniform float tbAmp;
float tbH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float tbN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(tbH(i), tbH(i + vec3(1,0,0)), f.x), mix(tbH(i + vec3(0,1,0)), tbH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(tbH(i + vec3(0,0,1)), tbH(i + vec3(1,0,1)), f.x), mix(tbH(i + vec3(0,1,1)), tbH(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;

// opts: { map, color, rotate (flat ground: rotate the second sample), warm/cool: tint multipliers at the two ends of the hue drift,
//         freq: world frequency per axis of the broad variation, amp: how strong it is (0..1) }
//         shift: from paletteShift(): recolours the finished look (texture and broad tint) as a whole, so every subtle variation
//         keeps its difference from the base. Omitted = the material is exactly as designed.
//         tri: metres per tile: map the texture from three sides by local position (geometry attributes tbL = position in metres,
//         tbN = normal), for one surface that turns corners. Its flat top looks the same as the plain top mapping.
export function terrainMaterial({ map = null, color = 0xffffff, rotate = true, warm = [1, 1, 1], cool = [1, 1, 1], freq = [1 / 9, 1 / 9, 1 / 9], amp = 1, vertexColors = true, shift = null, tri = 0 } = {}) {
  const m = new THREE.MeshLambertMaterial({ map, color, vertexColors });
  const u = { tbA: { value: new THREE.Vector3(...warm) }, tbB: { value: new THREE.Vector3(...cool) }, tbFreq: { value: new THREE.Vector3(...freq) }, tbAmp: { value: amp } };
  if (shift) { u.tbFrom = { value: new THREE.Vector3(...shift.from) }; u.tbTo = { value: new THREE.Vector3(...shift.to) }; u.tbTurn = { value: new THREE.Vector4(...shift.turn, 0) }; }
  m.userData.terrain = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vTbW;\n' + (tri ? 'attribute vec3 tbL; attribute vec3 tbN; varying vec3 vTbL; varying vec3 vTbN;\n' : '')
      + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec4 tbw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n tbw = instanceMatrix * tbw;\n#endif\n vTbW = (modelMatrix * tbw).xyz; }' + (tri ? '\nvTbL = tbL; vTbN = tbN;' : ''));
    const sampleTile = tri ? `
#ifdef USE_MAP
      vec3 tbWt = pow(abs(normalize(vTbN)), vec3(6.0)); tbWt /= tbWt.x + tbWt.y + tbWt.z;
      diffuseColor *= tbTile(vTbL.xz / ${tri.toFixed(3)}, tbMix) * tbWt.y + tbTile(vTbL.xy / ${tri.toFixed(3)}, tbMix) * tbWt.z + tbTile(vTbL.zy / ${tri.toFixed(3)}, tbMix) * tbWt.x;
#endif` : `
#ifdef USE_MAP
      diffuseColor *= tbTile(vMapUv, tbMix);
#endif`;
    const tile = `
#ifdef USE_MAP
vec4 tbTile(vec2 uv, float k){ vec2 b = ${rotate ? 'mat2(0.8, -0.6, 0.6, 0.8) * uv * 1.37 + vec2(0.31, 0.57)' : 'vec2(uv.x * 1.37 + 0.31, uv.y)'}; return mix(texture2D(map, uv), texture2D(map, b), k); }
#endif
`;
    // the tile function needs the map uniform, so it goes in after the map chunk
    sh.fragmentShader = (tri ? 'varying vec3 vTbL; varying vec3 vTbN;\n' : '') + (shift ? RECOLOUR : '') + NOISE + sh.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\n' + tile)
      .replace('#include <map_fragment>', `
      float tbMix = smoothstep(0.46, 0.54, tbN(vTbW * vec3(0.21, 0.13, 0.21) + 7.0));${sampleTile}
      { vec3 q = vTbW * tbFreq; float n = 0.62 * tbN(q) + 0.38 * tbN(q * 2.31 + 3.7);
${tri ? `        vec3 qs = vTbW * tbFreq.xxz; n = mix(0.62 * tbN(qs) + 0.38 * tbN(qs * 2.31 + 3.7), n, tbWt.y); // upright faces: the same broad patches, not squashed` : ''}
        diffuseColor.rgb *= mix(vec3(1.0), mix(tbB, tbA, smoothstep(0.3, 0.7, n)), tbAmp); }${shift ? '\n      diffuseColor.rgb = tbRecolour(diffuseColor.rgb);' : ''}`);
  };
  if (tri) m.userData.noBatch = true; // merged batches keep only position, normal, uv and colour
  m.customProgramCacheKey = () => 'tbTerrain' + (rotate ? 'R' : 'S') + (shift ? 'H' : '') + (tri ? 'T' + tri : '');
  m.clone = function () { const c = THREE.MeshLambertMaterial.prototype.clone.call(this); c.onBeforeCompile = this.onBeforeCompile; c.customProgramCacheKey = this.customProgramCacheKey; c.clone = this.clone; return c; }; // Material.copy drops the shader patch
  return m;
}

// The step from a design colour to a maker's colour (both sRGB hex), for terrainMaterial({shift}). Null when nothing changes.
const lab = (hex) => { const c = new THREE.Color(hex), f = Math.cbrt;
  const l = f(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b), m = f(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b), s = f(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
export function paletteShift(designHex, pickedHex) {
  if (!/^#[0-9a-f]{6}$/i.test(pickedHex || '') || pickedHex.toLowerCase() === designHex.toLowerCase()) return null;
  const a = lab(designHex), b = lab(pickedHex), d = a[1] * a[1] + a[2] * a[2] || 1e-6;
  let x = (b[1] * a[1] + b[2] * a[2]) / d, y = (b[2] * a[1] - b[1] * a[2]) / d; const k = Math.hypot(x, y); if (k > 1.3) { x *= 1.3 / k; y *= 1.3 / k; }
  return { from: a, to: b, turn: [x, y, Math.min(1.15, Math.max(0.45, b[0] / a[0]))], key: designHex + pickedHex.toLowerCase(), picked: pickedHex, design: designHex };
}
