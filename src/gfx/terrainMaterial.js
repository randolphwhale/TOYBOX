// Shared material for successor terrain. Fixes repetition at the root, for every ground type now and later:
// - texture tiles carry fine detail only (no broad light/dark or hue areas, which line up into stripes when a tile repeats);
// - broad variation (hue drift, darker stretches) comes from world-space value noise in the shader, which never repeats;
// - the tile is sampled twice (second copy rescaled, and rotated on flat ground) and the two are blended by world noise,
//   so even the fine detail has no visible period on long or wide blocks. Bands on sides stay level (no rotation there).
// Cost: two texture reads and a few noise evaluations per pixel, Lambert shading as before.
import * as THREE from 'three';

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
export function terrainMaterial({ map = null, color = 0xffffff, rotate = true, warm = [1, 1, 1], cool = [1, 1, 1], freq = [1 / 9, 1 / 9, 1 / 9], amp = 1, vertexColors = true } = {}) {
  const m = new THREE.MeshLambertMaterial({ map, color, vertexColors });
  const u = { tbA: { value: new THREE.Vector3(...warm) }, tbB: { value: new THREE.Vector3(...cool) }, tbFreq: { value: new THREE.Vector3(...freq) }, tbAmp: { value: amp } };
  m.userData.terrain = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vTbW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec4 tbw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n tbw = instanceMatrix * tbw;\n#endif\n vTbW = (modelMatrix * tbw).xyz; }');
    sh.fragmentShader = NOISE + sh.fragmentShader.replace('#include <map_fragment>', `
#ifdef USE_MAP
      vec2 tbUvB = ${rotate ? 'mat2(0.8, -0.6, 0.6, 0.8) * vMapUv * 1.37 + vec2(0.31, 0.57)' : 'vec2(vMapUv.x * 1.37 + 0.31, vMapUv.y)'};
      float tbMix = smoothstep(0.46, 0.54, tbN(vTbW * vec3(0.21, 0.13, 0.21) + 7.0));
      diffuseColor *= mix(texture2D(map, vMapUv), texture2D(map, tbUvB), tbMix);
#endif
      { vec3 q = vTbW * tbFreq; float n = 0.62 * tbN(q) + 0.38 * tbN(q * 2.31 + 3.7);
        diffuseColor.rgb *= mix(vec3(1.0), mix(tbB, tbA, smoothstep(0.3, 0.7, n)), tbAmp); }`);
  };
  m.customProgramCacheKey = () => 'tbTerrain' + (rotate ? 'R' : 'S');
  return m;
}
