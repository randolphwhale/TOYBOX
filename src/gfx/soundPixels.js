// No dot of the picture may be "not a number". At the very edge of a thin shape (a blade of grass, a rim) a graphics card works out a dot from a point just
// outside the shape, and a division or a root there can fail. Drawn straight to the screen that is a faint speck. But with water in the level the picture first goes
// through a target with open-ended numbers, where one failed sample of four spoils the whole dot: it turns pure black, on land as well as in water.
//   importing this file    every built-in material shows its plain colour where its light failed
//   SOUND                  GLSL: bool failed(vec3 c). The test looks at the bits, because drivers are free to leave out tests such as c != c
//   mendScreen(material)   for the last step to the screen: a dot that failed all the same takes the colour of the dots beside it
import * as THREE from 'three';

export const SOUND = `
#ifndef TB_SOUND
#define TB_SOUND
bool failed(vec3 c) { uvec3 e = floatBitsToUint(c) & 0x7f800000u; return max(e.r, max(e.g, e.b)) == 0x7f800000u; }
#endif
`;
const C = THREE.ShaderChunk;
if (!C.common.includes('TB_SOUND')) {
  C.common += SOUND;
  C.opaque_fragment += '\n#ifndef TB_OWN\n#define TB_OWN diffuseColor.rgb\n#endif\nif (failed(gl_FragColor.rgb)) gl_FragColor.rgb = TB_OWN * 0.8;\nif (failed(gl_FragColor.rgb)) gl_FragColor.rgb = vec3(0.0);\n';
}

export function mendScreen(material) {
  material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
    { vec4 c = texture2D(map, vMapUv);
      if (failed(c.rgb)) { vec2 px = 1.0 / vec2(textureSize(map, 0)); vec3 sum = vec3(0.0); float n = 0.0;
        for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; vec3 q = textureLod(map, vMapUv + px * floor(vec2(cos(a), sin(a)) * 1.3 + 0.5), 0.0).rgb; if (!failed(q)) { sum += q; n += 1.0; } }
        c = vec4(n > 0.0 ? sum / n : vec3(0.0), 1.0); }
      diffuseColor *= c; }`); };
  material.customProgramCacheKey = () => 'tbMend'; return material;
}
