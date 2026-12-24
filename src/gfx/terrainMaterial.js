// Shared material for successor terrain. Fixes repetition at the root, for every ground type now and later:
// - texture tiles carry fine detail only (no broad light/dark or hue areas, which line up into stripes when a tile repeats);
// - broad variation (hue drift, darker stretches) comes from world-space value noise in the shader, which never repeats;
// - the tile is sampled twice (second copy rescaled, and rotated on flat ground) and the two are blended by world noise,
//   so even the fine detail has no visible period on long or wide blocks. Bands on sides stay level (no rotation there).
// Cost: two texture reads and a few noise evaluations per pixel, Lambert shading as before.
import * as THREE from 'three';
import { shared } from './materials.js';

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
uniform vec4 tbGrade; uniform vec3 tbA; uniform vec3 tbB; uniform vec3 tbFreq; uniform float tbAmp;
float tbH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float tbN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(tbH(i), tbH(i + vec3(1,0,0)), f.x), mix(tbH(i + vec3(0,1,0)), tbH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(tbH(i + vec3(0,0,1)), tbH(i + vec3(1,0,1)), f.x), mix(tbH(i + vec3(0,1,1)), tbH(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
// Light on top of the finished painted look (texture and recolour untouched): a soft edge light, and for grass (opts.sheen) a glimmer
// off single blades. The grass is thought of as blades about 9 cm long, each leaning its own way and fixed to the ground: one
// lights up only while it happens to mirror the sun or moon into the eye, so tiny glints come and go as the camera moves or the
// ground turns, and nothing slides over the grass. Near the camera only: they fade out before a blade gets smaller than a pixel.
// Nothing wider than a blade may ever depend on where the grass is seen from (w: a microtexture, not patches of light).
const GLINT = /* glsl */`
uniform mat4 modelViewMatrix; varying vec3 vTbO; varying vec3 vTbON;
vec3 tbH3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float tbGlint(vec3 sun, vec3 eye){ // how much light single blades throw at the eye here
  mat3 M = mat3(normalize(modelViewMatrix[0].xyz), normalize(modelViewMatrix[1].xyz), normalize(modelViewMatrix[2].xyz)); // the piece's own frame, in metres
  vec3 h = normalize(sun + eye) * M, n = normalize(vTbON), a = abs(n); // h: how a blade must face to mirror the light
  float px = max(length(dFdx(vTbO)), length(dFdy(vTbO))), near = 1.0 - smoothstep(0.025, 0.07, px); if (near <= 0.0) return 0.0;
  vec3 e1, e2; vec2 q; float k;
  if (a.y >= a.x && a.y >= a.z) { q = vTbO.xz; e1 = vec3(1,0,0); e2 = vec3(0,0,1); k = 1.0 + sign(n.y); }
  else if (a.x >= a.z) { q = vTbO.zy; e1 = vec3(0,0,1); e2 = vec3(0,1,0); k = 5.0 + sign(n.x); }
  else { q = vTbO.xy; e1 = vec3(1,0,0); e2 = vec3(0,1,0); k = 9.0 + sign(n.z); }
  float sum = 0.0, soft = clamp(px * 0.6, 0.004, 0.02);
  for (int i = 0; i < 2; i++) {
    vec2 g = (i == 0 ? q : mat2(0.8, -0.6, 0.6, 0.8) * q + 3.17) / 0.12, c = floor(g);
    vec3 r = tbH3(vec3(c, k + float(i) * 17.0)), s = tbH3(vec3(c + 71.0, k + float(i) * 17.0));
    float t = (r.z - 0.5) * 1.3, l = 0.026 + 0.022 * s.z; vec2 f = (g - c - 0.5 - (r.xy - 0.5) * 0.3) * 0.12; f = vec2(f.x * cos(t) + f.y * sin(t), f.y * cos(t) - f.x * sin(t)); // lying roughly the way the strands are painted
    float y = abs(f.y) / l, body = (1.0 - smoothstep(0.0, 0.006 + soft, abs(f.x + f.y * f.y * (r.x - 0.5) * 9.0) + 0.004 * y)) * (1.0 - smoothstep(0.35, 1.0, y)); // a thin bent blade, bright in the middle
    float w = s.x * 6.2832; vec3 m = normalize(n + (e1 * cos(w) + e2 * sin(w)) * sqrt(s.y) * 1.1);
    sum += body * smoothstep(0.955, 0.998, dot(m, h)) * (0.35 + 0.65 * r.y);
  }
  return sum * near; }
`;
const LIGHT = /* glsl */`
  { vec3 tbNv = normalize(normal), tbV = normalize(vViewPosition); float tbNdv = saturate(dot(tbNv, tbV));
#if NUM_HEMI_LIGHTS > 0 && NUM_DIR_LIGHTS > 0
    vec3 tbUpV = hemisphereLights[0].direction; vec3 tbLit = tbSunVis * directionalLights[0].color * RECIPROCAL_PI;
    float tbY = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    float tbEdge = 1.0 - tbNdv; tbEdge *= tbEdge; tbEdge *= tbEdge * (1.0 - saturate(dot(tbNv, tbUpV)));
    outgoingLight += (diffuseColor.rgb + tbY * 0.15) * hemisphereLights[0].skyColor * tbEdge * 0.3;
#ifdef TB_SHEEN
    vec3 tbS = directionalLights[0].direction;
    vec3 tbSun = tbLit * saturate(1.05 - 1.1 * tbY) * saturate(dot(tbNv, tbS) * 2.0) * TB_SHEEN; // pale colours are near white already
    outgoingLight += (diffuseColor.rgb * 0.45 + tbY * vec3(0.55, 0.5, 0.16)) * tbSun * 0.24 * mix(1.0, 0.35 + 1.3 * tbStrand, 1.0 - smoothstep(1.0, 3.5, length(fwidth(vTbW)) * 128.0)); // sunlit strands, the same from everywhere
#ifdef TB_BLADES
    float tbGl = smoothstep(0.94, 0.995, dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))) , normalize(tbS + tbV))) * 0.6;
#else
    float tbGl = tbGlint(tbS, tbV);
#endif
    float tbSl = max(1e-4, dot(directionalLights[0].color, vec3(0.2126, 0.7152, 0.0722))); // a dim moon still glints clearly against the dark grass
    outgoingLight += (diffuseColor.rgb * 1.3 + tbY * vec3(0.5, 0.45, 0.2) + 0.03) * directionalLights[0].color / tbSl * pow(tbSl, 0.35) * tbSunVis * saturate(dot(tbNv, tbS) * 3.0) * tbGl * 0.6 * TB_SHEEN;
#endif
#endif
    outgoingLight = mix(outgoingLight, mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.299, 0.587, 0.114))), tbGrade.w) * tbGrade.rgb, 0.5); // the sky's colour grade, as on every kit piece (half as strong): no change by day
  }
`;

// Layered earth cut flat (opts.cut). vTbP: metres in the piece's own frame, vTbUp: how far the face points up or down there, so the
// painting stays put on a piece that moves, turns or tumbles.
const CUT_VERTEX = /* glsl */`
{ mat4 tbM = modelMatrix;
#ifdef USE_INSTANCING
  tbM = tbM * instanceMatrix;
#endif
  vec3 tbS = vec3(length(tbM[0].xyz), length(tbM[1].xyz), length(tbM[2].xyz)); vTbP = position * tbS; vTbUp = abs(normalize(normal / tbS).y); }`;
const CUT = /* glsl */`
      { tbFlat = smoothstep(0.8, 0.97, vTbUp); if (tbFlat > 0.0) { vec2 g = vTbP.xz / 4.0;
        vec3 tbPlain = 0.55 + 0.9 * mix(texture2D(tbGrain, g).rgb, texture2D(tbGrain, mat2(0.8, -0.6, 0.6, 0.8) * g * 1.37 + vec2(0.31, 0.57)).rgb, tbMix);
#ifdef TB_LAYERS
        tbPlain *= texture2D(tbLayers, vec2(0.5, vMapUv.y)).rgb;
#endif
        tbTx.rgb = mix(tbTx.rgb, tbPlain, tbFlat); } }`;

// The ball mapping (opts.ball), for round pieces. Three-sided mapping stretches the texture by up to 1.7x where a sphere faces between two
// axes, and cross-fading two projections there shows double strands. Instead the ball is papered with 26 flat patches (13 directions,
// front and back), so a patch is never seen more than ~27 degrees off its own plane (at most 1.12x stretch). Each pixel takes the nearest
// patch; borders wander with noise, are a few centimetres wide in metres whatever the ball's size, and let the lighter strand win, so
// strands interlock instead of fading. TB_T is the texture's u direction on each patch, solved so that strands on neighbouring patches run
// as nearly alike as a sphere allows (never further apart than the two copies the tile itself is mixed from).
const BALL = /* glsl */`
const vec3 TB_A[13] = vec3[13](vec3(0.0,1.0,0.0), vec3(1.0,0.0,0.0), vec3(0.0,0.0,1.0), vec3(0.7071,0.7071,0.0), vec3(-0.7071,0.7071,0.0), vec3(0.0,0.7071,0.7071), vec3(0.0,0.7071,-0.7071), vec3(0.7071,0.0,0.7071), vec3(0.7071,0.0,-0.7071), vec3(0.57735,0.57735,0.57735), vec3(-0.57735,0.57735,0.57735), vec3(0.57735,0.57735,-0.57735), vec3(-0.57735,0.57735,-0.57735));
const vec3 TB_T[13] = vec3[13](vec3(-1.0000,0.0000,0.0000), vec3(0.0000,0.5738,-0.8190), vec3(0.9375,0.3481,0.0000), vec3(-0.5283,0.5283,-0.6646), vec3(0.6780,0.6780,-0.2841), vec3(0.8461,0.3770,-0.3770), vec3(-0.9795,-0.1424,-0.1424), vec3(0.6070,0.5129,-0.6070), vec3(-0.7028,-0.1105,-0.7028), vec3(0.2916,0.5147,-0.8063), vec3(0.7967,0.5533,0.2434), vec3(-0.7508,0.0975,-0.6533), vec3(0.8095,0.4971,-0.3124));
vec3 tbPatch(int i, vec3 p, vec3 gx, vec3 gy, float k){ vec3 t = TB_T[i], b = cross(TB_A[i], t); vec2 uv = vec2(dot(p, t), dot(p, b)) + float(i) * vec2(0.37, 0.61), dx = vec2(dot(gx, t), dot(gx, b)), dy = vec2(dot(gy, t), dot(gy, b));
  const mat2 r = 1.37 * mat2(0.8, -0.6, 0.6, 0.8); return mix(textureGrad(map, uv, dx, dy).rgb, textureGrad(map, r * uv + vec2(0.31, 0.57), r * dx, r * dy).rgb, k); }
vec3 tbBall(vec3 p, float m, float k){
  float R = length(p); vec3 w = vec3(tbN(p * 1.7), tbN(p * 1.7 + 31.0), tbN(p * 1.7 + 67.0)) + 0.5 * vec3(tbN(p * 6.1 + 11.0), tbN(p * 6.1 + 43.0), tbN(p * 6.1 + 83.0)) - 0.75;
  vec3 q = normalize(p + w * min(0.9, 0.25 * R)); // the point the patch is chosen by: wandered, so no straight borders
  float a = -1.0, c = -1.0; int i = 0, j = 0;
  for (int n = 0; n < 13; n++) { float d = abs(dot(q, TB_A[n])); if (d > a) { c = a; j = i; a = d; i = n; } else if (d > c) { c = d; j = n; } }
  vec3 gx = dFdx(p) / m, gy = dFdy(p) / m, s = tbPatch(i, p / m, gx, gy, k);
  float near = (a - c) * R / 0.1; // 1 = about 0.13 m inside the border
  if (near < 1.0) { vec3 o = tbPatch(j, p / m, gx, gy, k); s = mix(o, s, smoothstep(0.0, 1.0, 0.5 + 0.5 * near + (1.0 - near) * clamp((s.g - o.g) * 5.0, -0.5, 0.5))); }
  return s; }
`;

// opts: { map, color, rotate (flat ground: rotate the second sample), warm/cool: tint multipliers at the two ends of the hue drift,
//         freq: world frequency per axis of the broad variation, amp: how strong it is (0..1) }
//         shift: from paletteShift(): recolours the finished look (texture and broad tint) as a whole, so every subtle variation
//         keeps its difference from the base. Omitted = the material is exactly as designed.
//         sheen: strength of the light on grass strands and the glints off single blades (0 = none, 1 = as tuned), see GLINT
//         tri: metres per tile: map the texture from three sides by local position (geometry attributes tbL = position in metres,
//         tbN = normal), for one surface that turns corners. Its flat top looks the same as the plain top mapping.
//         ball: with tri: the surface is a ball round tbL = 0; use the ball mapping above (tbN is not needed).
//         cut: { layers, grain } for layered earth: the side painting belongs on the sides only. A face that points up or down (in the
//         piece's own frame) is a plain cut through whatever layer lies at its height: that layer's colour from `layers` (the painting
//         without its streaks, read at uv.y; null = one colour) and `grain`, a painting with no direction. It takes over round the edge.
//         blades: no map; for small upright pieces whose normal is the ground's normal: the same broad tint as the ground under them.
export function terrainMaterial({ map = null, color = 0xffffff, rotate = true, warm = [1, 1, 1], cool = [1, 1, 1], freq = [1 / 9, 1 / 9, 1 / 9], amp = 1, vertexColors = true, shift = null, tri = 0, ball = false, blades = false, sheen = 0, cut = null } = {}) {
  const m = new THREE.MeshLambertMaterial({ map, color, vertexColors });
  const u = { tbA: { value: new THREE.Vector3(...warm) }, tbB: { value: new THREE.Vector3(...cool) }, tbFreq: { value: new THREE.Vector3(...freq) }, tbAmp: { value: amp } };
  if (shift) { u.tbFrom = { value: new THREE.Vector3(...shift.from) }; u.tbTo = { value: new THREE.Vector3(...shift.to) }; u.tbTurn = { value: new THREE.Vector4(...shift.turn, 0) }; }
  if (cut?.grain) { u.tbGrain = { value: cut.grain }; if (cut.layers) u.tbLayers = { value: cut.layers }; } else cut = null;
  m.userData.terrain = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u); sh.uniforms.tbGrade = shared.grade;
    sh.vertexShader = 'varying vec3 vTbW; attribute vec4 tbRest; // see pinGround.js; meshes without it read (0, 0, 0, 1)\n' + (sheen ? 'varying vec3 vTbO; varying vec3 vTbON;\n' : '') + (ball ? 'attribute vec3 tbL; varying vec3 vTbL;\n' : tri ? 'attribute vec3 tbL; attribute vec3 tbN; varying vec3 vTbL; varying vec3 vTbN;\n' : '')
      + (cut ? 'varying vec3 vTbP; varying float vTbUp;\n' : '')
      + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec4 tbw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n tbw = instanceMatrix * tbw;\n#endif\n vTbW = tbRest.w > 1.5 ? tbRest.xyz : (modelMatrix * tbw).xyz;' + (sheen ? ' vec3 tbSc = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); vTbO = tbw.xyz * tbSc; vTbON = normal / tbSc;' : '') + ' }' + (cut ? CUT_VERTEX : '') + (ball ? '\nvTbL = tbL;' : tri ? '\nvTbL = tbL; vTbN = tbN;' : ''));
    const strand = sheen ? '\n      tbStrand = smoothstep(0.30, 0.52, dot(tbTx.rgb, vec3(0.2126, 0.7152, 0.0722)));' : '';
    const sampleTile = blades ? `
      vec3 tbWt = pow(abs(inverseTransformDirection(normalize(vNormal), viewMatrix)), vec3(6.0)); tbWt /= tbWt.x + tbWt.y + tbWt.z;` : ball ? `
      vec3 tbWt = vec3(0.0);
#ifdef USE_MAP
      vec3 tbTx = tbBall(vTbL, ${tri.toFixed(3)}, tbMix); diffuseColor.rgb *= tbTx;${strand}
#endif` : tri ? `
#ifdef USE_MAP
      vec3 tbWt = pow(abs(normalize(vTbN)), vec3(6.0)); tbWt /= tbWt.x + tbWt.y + tbWt.z;
      vec4 tbTx = tbTile(vTbL.xz / ${tri.toFixed(3)}, tbMix) * tbWt.y + tbTile(vTbL.xy / ${tri.toFixed(3)}, tbMix) * tbWt.z + tbTile(vTbL.zy / ${tri.toFixed(3)}, tbMix) * tbWt.x; diffuseColor *= tbTx;${strand}
#endif` : `
#ifdef USE_MAP
      vec4 tbTx = tbTile(vMapUv, tbMix); ${cut ? CUT : ''} diffuseColor *= tbTx;${strand}
#endif`;
    const tile = `
#ifdef USE_MAP
vec4 tbTile(vec2 uv, float k){ vec2 b = ${rotate ? 'mat2(0.8, -0.6, 0.6, 0.8) * uv * 1.37 + vec2(0.31, 0.57)' : 'vec2(uv.x * 1.37 + 0.31, uv.y)'}; return mix(texture2D(map, uv), texture2D(map, b), k); }
#endif
`;
    // the tile function needs the map uniform, so it goes in after the map chunk
    sh.fragmentShader = '#define TB_SUN_VIS\nfloat tbSunVis = 1.0; float tbStrand = 0.5;\n' + (sheen ? `#define TB_SHEEN ${(+sheen).toFixed(3)}\n${blades ? '#define TB_BLADES\n' : ''}${GLINT}` : '') + (ball ? 'varying vec3 vTbL;\n' : tri ? 'varying vec3 vTbL; varying vec3 vTbN;\n' : '') + (cut ? `varying vec3 vTbP; varying float vTbUp; float tbFlat = 0.0; uniform sampler2D tbGrain;\n${cut.layers ? '#define TB_LAYERS\nuniform sampler2D tbLayers;\n' : ''}` : '') + (shift ? RECOLOUR : '') + NOISE + sh.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\n' + (ball ? '#ifdef USE_MAP' + BALL + '#endif\n' : tile))
      .replace('#include <map_fragment>', `
      float tbMix = smoothstep(0.46, 0.54, tbN(vTbW * vec3(0.21, 0.13, 0.21) + 7.0));${sampleTile}
      { vec3 q = vTbW * tbFreq; float n = 0.62 * tbN(q) + 0.38 * tbN(q * 2.31 + 3.7);
${tri || blades ? `        vec3 qs = vTbW * tbFreq.xxz; n = mix(0.62 * tbN(qs) + 0.38 * tbN(qs * 2.31 + 3.7), n, tbWt.y); // upright faces: the same broad patches, not squashed` : ''}
        diffuseColor.rgb *= mix(vec3(1.0), mix(tbB, tbA, smoothstep(0.3, 0.7, n)), tbAmp${cut ? ' * (1.0 - 0.5 * tbFlat)' : ''}); }${shift ? '\n      diffuseColor.rgb = tbRecolour(diffuseColor.rgb);' : ''}`)
      .replace('#include <color_fragment>', !vertexColors ? '' : `diffuseColor.rgb *= pow(vColor.rgb, vec3(${sheen ? '0.9, 0.8, 0.75' : '0.75, 0.9, 1.0'})); // the painted-in shade, cool on grass and warm on earth`)
      .replace('#include <opaque_fragment>', LIGHT + '#include <opaque_fragment>');
  };
  if (tri) m.userData.noBatch = true; // merged batches keep only position, normal, uv and colour
  if (cut) m.userData.flatCut = true;   // flat faces are painted in metres, not through the uv (v1_terrain's density check reads this)
  m.customProgramCacheKey = () => 'tbTerrain' + (rotate ? 'R' : 'S') + (shift ? 'H' : '') + (tri ? 'T' + tri : '') + (ball ? 'B' : '') + (blades ? 'K' : '') + (cut ? (cut.layers ? 'CL' : 'C') : '') + (sheen ? 'G' + sheen : '');
  m.clone = function () { const c = THREE.MeshLambertMaterial.prototype.clone.call(this); c.onBeforeCompile = this.onBeforeCompile; c.customProgramCacheKey = this.customProgramCacheKey; c.clone = this.clone; return c; }; // Material.copy drops the shader patch
  return m;
}

export { paletteShift } from './paletteShades.js'; // the step for terrainMaterial({shift})
