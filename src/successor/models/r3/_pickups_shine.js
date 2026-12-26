// Polished surfaces for the pickups: gold, gem, enamel. Handheld games of the time did this with a small painted picture of a
// reflection, looked up by the direction each point mirrors, and so does this. The picture is only light and dark; the piece's own
// colour turns the dark parts into a deep, warmer shade and the bright parts into a pale glint, so a recoloured piece still works.
import * as K from '../kit.js';
const { THREE } = K;

// ---------- the painted reflections. Up is up; the middle is what faces the camera; the rim is what lies behind the piece.
const soft = (g, x, y, rx, ry, v, a, rot = 0) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${v},${v},${v},${a})`); q.addColorStop(0.55, `rgba(${v},${v},${v},${a * 0.72})`); q.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
const grey = (g, w, h, stops) => K.vgrad(g, w, h, stops.map(([t, v]) => [t, `rgb(${v},${v},${v})`]));
const PICTURES = {
  // metal: open sky, a bright horizon, a dark line of ground under it, light bouncing back up from below
  metal(g, w, h) {
    grey(g, w, h, [[0, 165], [0.16, 200], [0.3, 172], [0.44, 150], [0.55, 136], [0.63, 84], [0.72, 48], [0.82, 92], [0.92, 140], [1, 128]]);
    soft(g, w * 0.3, h * 0.27, w * 0.24, h * 0.15, 255, 1, -0.5); soft(g, w * 0.8, h * 0.72, w * 0.1, h * 0.2, 200, 0.7, 0.5);
  },
  // glass and crystal: high contrast, two windows, a lit far side
  glass(g, w, h) {
    grey(g, w, h, [[0, 180], [0.25, 150], [0.46, 118], [0.54, 58], [0.72, 40], [0.88, 120], [1, 175]]);
    soft(g, w * 0.3, h * 0.26, w * 0.2, h * 0.14, 255, 1, -0.6); soft(g, w * 0.72, h * 0.78, w * 0.2, h * 0.1, 235, 0.9, -0.6);
  },
  // enamel and gloss paint: mostly calm, one clear window of light above and a soft lift below
  gloss(g, w, h) {
    grey(g, w, h, [[0, 150], [0.3, 140], [0.5, 128], [0.7, 88], [0.86, 92], [1, 132]]);
    soft(g, w * 0.32, h * 0.25, w * 0.17, h * 0.1, 255, 1, -0.55);
  },
};
const pics = {};
export const reflection = (name) => (pics[name] ??= (() => { const t = K.paint(64, 64, PICTURES[name]); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; })());

// shine('#ffc81e', { env: 'metal' | 'glass' | 'gloss', map, vertexColors, low, high, shade, glint, fill, spec, sharp, rim })
//   low    colour multiplied in where the reflection is dark (the hue shift of the shadows)      shade  how strongly, 0..1
//   high   colour added where the reflection is bright                                            glint  how strongly
//   fill   the piece's own colour that is always there, so its shaded side stays rich instead of brown
//   spec   the sun's own highlight, a soft oval, as on the first coin          sharp  how small it is          rim  light round the edge
//   round  the geometry has an `aShine` attribute: a rounder set of normals that only the sun's highlight uses, so a nearly flat ring can
//          still carry the soft oval of light a fat rounded one would
const cache = new Map();
export function shine(color = '#ffffff', { env = 'metal', map = null, vertexColors = false, low = '#c85a10', high = '#fff3b0', shade = 0.85, glint = 0.75, fill = 0.45, spec = 0.35, sharp = 26, rim = 0.08, round = false, side = THREE.FrontSide } = {}) {
  const key = map ? null : JSON.stringify([color, env, vertexColors, low, high, shade, glint, fill, spec, sharp, rim, round, side]);
  if (key && cache.has(key)) return cache.get(key);
  const m = K.mat(color, { finish: 'rubber', map, vertexColors, side, unique: true, spec: 0, env: 0, rim: 0.001 }); // the soft wide light ramp; everything else is below
  const u = { sEnv: { value: reflection(env) }, sLow: { value: new THREE.Color(low) }, sHigh: { value: new THREE.Color(high) }, sK: { value: new THREE.Vector4(shade, glint, fill, rim) }, sSpec: { value: new THREE.Vector2(spec, sharp) } };
  const wire = (q) => {
  q.userData = {}; q.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    if (round) s.vertexShader = 'attribute vec3 aShine; varying vec3 vShine;\n' + s.vertexShader.replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
      vShine = aShine;
      #ifdef USE_INSTANCING
        vShine = mat3(instanceMatrix) * vShine;
      #endif
      vShine = normalMatrix * vShine;`);
    s.fragmentShader = (round ? 'varying vec3 vShine;\n' : '') + 'uniform sampler2D sEnv; uniform vec3 sLow; uniform vec3 sHigh; uniform vec4 sK; uniform vec2 sSpec;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{
      vec3 sN = normalize(normal), sV = normalize(vViewPosition), sR = reflect(-sV, sN), sUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
      sR = normalize(sR + sUp * 1.5 * max(dot(sUp, sV), 0.0)); // seen from above, upright sides would mirror only dark ground: tip the picture with the camera
      float sE = texture2D(sEnv, sR.xy / (2.0 * sqrt(sR.x * sR.x + sR.y * sR.y + (sR.z + 1.0) * (sR.z + 1.0)) + 1e-4) * 0.97 + 0.5).r;
      sE = mix(0.53, sE, smoothstep(-1.0, -0.7, sR.z)); // straight behind the piece the picture's whole rim meets in one point: fade it to neutral there, or a dark line shows
      outgoingLight = outgoingLight * (1.0 - sK.z) + diffuseColor.rgb * sK.z;
      outgoingLight *= mix(vec3(1.0), sLow, sK.x * (1.0 - smoothstep(0.16, 0.52, sE)));
      vec3 sGlow = (diffuseColor.rgb * 0.5 + 0.5) * sHigh;
      outgoingLight += sGlow * sK.y * smoothstep(0.54, 1.0, sE);
      outgoingLight += sGlow * sK.w * pow(1.0 - clamp(dot(sN, sV), 0.0, 1.0), 2.6);
      #if NUM_DIR_LIGHTS > 0
        vec3 sO = ${round ? 'dot(vShine, vShine) > 1e-6 ? normalize(vShine) : sN' : 'sN'};
        float sS = pow(max(dot(sO, normalize(directionalLights[0].direction + sV)), 0.0), sSpec.y);
        outgoingLight += sGlow * sSpec.x * smoothstep(0.12, 0.88, sS);
      #endif
    }
    #include <opaque_fragment>`);
  };
  q.customProgramCacheKey = () => 'pickupShine' + (round ? 'Round' : '');
  q.clone = () => wire(THREE.Material.prototype.clone.call(q)); // the game clones materials for ghosts and fades: the copy keeps its shine
  return q; };
  wire(m);
  if (key) cache.set(key, m); return m;
}
// the one gold all pickups share
export const GOLD = { main: '#ffcf1c', deep: '#fdae10', pale: '#ffe562', low: '#e58a2c', high: '#fff0a0' };
export const gold = (o = {}) => shine('#ffffff', { env: 'metal', low: GOLD.low, high: GOLD.high, shade: 0.5, glint: 0.3, fill: 0.6, spec: 0.5, sharp: 34, rim: 0, ...o });
