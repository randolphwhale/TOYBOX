// What the remade weapons share: one picture and one shine map per weapon (so wood, steel, paint and rubber go in ONE draw call),
// painters for those materials in the approved Wooden Sword's manner, crisp edges, and the maker's colours.
import * as K from '../kit.js';
const { THREE, clamp } = K;

// ---------- the material: Lad's soft two-tone light, plus shine read from a second picture. Red = metal (reflects a painted sky and
// ground), green = gloss (a tight highlight and a thin sky edge). Black = wood, cloth, rubber: no shine at all.
let RAMP; const ramp = () => { if (RAMP) return RAMP; const w = 128, d = new Uint8Array(w); for (let i = 0; i < w; i++) d[i] = Math.round(255 * K.sstep(0.34, 0.6, i / (w - 1))); RAMP = new THREE.DataTexture(d, w, 1, THREE.RedFormat); RAMP.minFilter = RAMP.magFilter = THREE.LinearFilter; RAMP.needsUpdate = true; return RAMP; };
let BLACK; const black = () => (BLACK ??= typeof document === 'undefined' ? null : K.paint(2, 2, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 2, 2); }));
// A face that just turns away from the sun catches slivers of its own shadow, drawn as stripes. Here a face passes smoothly into shade as it
// turns away, so there are none. slant: also make a face square to the sun a little brighter than one that slants
const CALM = (slant) => THREE.ShaderChunk.lights_fragment_begin.replace(/(directLight\.color \*= \( directLight\.visible && receiveShadow \) \? )(getShadow\( directionalShadowMap[^;]*?\))( : 1\.0;)/, `$1 mix(1.0, $2, smoothstep(0.0, 0.14, dot(geometryNormal, directLight.direction))) * smoothstep(-0.12, 0.14, dot(geometryNormal, directLight.direction))${slant ? ' * mix(0.56, 1.1, clamp(dot(geometryNormal, directLight.direction), 0.0, 1.0))' : ''} $3`);
// Both sides of a face cast its shadow, so no light leaks in where one part enters another
export function gearMat({ map = null, shine = null, color = '#ffffff', side = THREE.FrontSide, vertexColors = false, slant = false } = {}) {
  const m = new THREE.MeshToonMaterial({ color, map, gradientMap: ramp(), side, vertexColors, shadowSide: THREE.DoubleSide }), u = { gShine: { value: shine || black() } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = 'uniform sampler2D gShine;\n' + s.fragmentShader.replace('#include <lights_fragment_begin>', CALM(slant)).replace('#include <opaque_fragment>', `{
      vec3 gN = normalize(normal), gV = normalize(vViewPosition), gR = inverseTransformDirection(reflect(-gV, gN), viewMatrix); float gF = 1.0 - clamp(dot(gN, gV), 0.0, 1.0);
      #ifdef USE_MAP
        vec2 gS = texture2D(gShine, vMapUv).rg;
      #else
        vec2 gS = texture2D(gShine, vec2(0.5)).rg;
      #endif
      // the painted surroundings: grass below, a dark line at the horizon, pale haze, then blue
      vec3 gLow = mix(vec3(0.52, 0.56, 0.50), vec3(0.24, 0.27, 0.36), smoothstep(-0.9, -0.05, gR.y));
      vec3 gHigh = mix(vec3(1.30, 1.27, 1.18), vec3(0.62, 0.80, 1.05), smoothstep(0.05, 0.85, gR.y));
      vec3 gSky = mix(gLow, gHigh, smoothstep(-0.05, 0.10, gR.y));
      // tall lights at the viewer's upper left and right, so an upright tube of metal gets bright streaks and a dark core
      float gX = reflect(-gV, gN).x; gSky *= 0.88 + 0.75 * smoothstep(0.30, 0.52, -gX) * smoothstep(0.92, 0.68, -gX) + 0.30 * smoothstep(0.62, 0.78, gX) * smoothstep(1.0, 0.86, gX);
      float gLit = clamp(dot(outgoingLight, vec3(0.333)) / max(0.08, dot(diffuseColor.rgb, vec3(0.333))), 0.35, 1.0);
      outgoingLight = mix(outgoingLight, gSky * (diffuseColor.rgb * 1.12 + 0.03) * mix(0.62, 1.0, gLit), gS.r * 0.82);
      #if NUM_DIR_LIGHTS > 0
        float gH = max(dot(gN, normalize(directionalLights[0].direction + gV)), 0.0);
        outgoingLight += gS.r * gLit * (diffuseColor.rgb * 0.5 + 0.5) * 0.55 * smoothstep(0.25, 0.9, pow(gH, 34.0));
        outgoingLight += gS.g * gLit * vec3(1.0, 0.98, 0.94) * (0.50 * smoothstep(0.35, 0.75, pow(gH, 60.0)) + 0.10 * pow(gH, 9.0));
      #endif
      outgoingLight = mix(outgoingLight, gHigh, gS.g * 0.34 * pow(gF, 3.0) * smoothstep(-0.05, 0.25, gR.y));
    }
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'gear3ds' + slant; m.userData.ownShader = true; return m; // src/gfx/modelMaterial.js keeps this shader in the game
}

// ---------- the picture. cells: { name: { at: [x, y, w, h] in pixels (y down), paint(g, w, h), shine: [metal, gloss] or fn(g, w, h) } }
// returns { map, shine, uv(geo, name, fn) }: fn(x, y, z, nx, ny, nz) -> [across 0..1, up 0..1] inside that cell
export function atlas(size, cells) {
  const W = [].concat(size)[0], H = [].concat(size)[1] ?? W, each = (g, fn) => { for (const k in cells) { const c = cells[k], [x, y, w, h] = c.at; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(g, c, w, h); g.restore(); } };
  const none = typeof document === 'undefined', paint = none ? () => null : K.paint; // tests without a browser get plain white
  const map = paint(W, H, (g) => each(g, (q, c, w, h) => c.paint(q, w, h)));
  const shine = paint(W, H, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); each(g, (q, c, w, h) => { if (typeof c.shine === 'function') c.shine(q, w, h); else if (c.shine) { q.fillStyle = shineOf(...c.shine); q.fillRect(0, 0, w, h); } }); });
  if (shine) shine.colorSpace = THREE.NoColorSpace;
  const uv = (geo, name, fn) => { // 1 px is kept clear all round, so neighbours do not bleed in
    const [x, y, w, h] = cells[name].at, p = geo.attributes.position, n = geo.attributes.normal, a = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { const [s, t] = fn ? fn(p.getX(i), p.getY(i), p.getZ(i), n?.getX(i), n?.getY(i), n?.getZ(i), i) : [0.5, 0.5]; a[i * 2] = (x + 1 + clamp(s, 0, 1) * (w - 2)) / W; a[i * 2 + 1] = 1 - (y + h - 1 - clamp(t, 0, 1) * (h - 2)) / H; }
    geo.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return geo;
  };
  return { map, shine, uv };
}
// one look for each set of colours, shared by every copy. Only the last 24 are kept, so trying out colours does not pile up pictures
export function kept(map, key, make) { let v = map.get(key); if (v) map.delete(key); else v = make(); map.set(key, v); if (map.size > 24) map.delete(map.keys().next().value); return v; }
export const shineOf = (metal, gloss = 0) => `rgb(${Math.round(metal * 255)},${Math.round(gloss * 255)},0)`;

// ---------- painters. All draw into 0..w, 0..h of their cell; `up` is the top of the cell
export const fill = (g, w, h, c) => { g.fillStyle = c; g.fillRect(0, 0, w, h); };
// a soft fade from one side of a box to the other. dir: 'down' | 'up' | 'left' | 'right' = the side where it is strongest
export function fade(g, x, y, w, h, color, a, dir = 'down') { const q = dir === 'down' ? g.createLinearGradient(0, y, 0, y + h) : dir === 'up' ? g.createLinearGradient(0, y + h, 0, y) : dir === 'right' ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(x + w, 0, x, 0); q.addColorStop(0, K.hex(color, 0)); q.addColorStop(1, K.hex(color, a)); g.fillStyle = q; g.fillRect(x, y, w, h); }
// one broad, soft stroke of grain, thin at both ends (the sword's own)
export function grain(g, x, y0, y1, w, color, a, bend = 0) { for (let k = 3; k >= 1; k--) { const h = w * k / 3 / 2, m = (y0 + y1) / 2, l = (y1 - y0) * (0.8 + 0.2 * k / 3) / 2; K.poly(g, [[x, m - l], [x + bend + h * 2, m, x, m + l], [x + bend - h * 2, m, x, m - l]], K.hex(color, a / 3)); } }
// wood with the grain running up the cell
export function wood(g, w, h, { base = '#bd7b41', dark = '#7d4522', light = '#e9b273', n = Math.max(2, Math.round(w / 13)), seed = 4, amount = 1 } = {}) {
  fill(g, w, h, base); const r = K.rng(seed);
  for (let i = 0; i < n * 2; i++) { const x = ((i >> 1) + 0.5 + (r() - 0.5) * 0.5) / n * w, l = h * (0.7 + r() * 0.6), y = (r() - 0.25) * h * 0.9 - l * 0.15, d = i & 1; grain(g, x + (d ? w / n * 0.42 : 0), y, y + l, d ? w / n * 0.42 : w / n * 0.62, d ? light : dark, (d ? 0.5 : 0.4) * amount, (r() - 0.5) * 5); }
}
// thin pale line where an edge is worn, with a darker line beside it. Lay it exactly on a bevel or a seam
export function seam(g, x0, y0, x1, y1, { light = '#fff6da', dark = '#3a1c10', a = 0.5, w = 1.6 } = {}) { const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l * w * 0.75, ny = (x1 - x0) / l * w * 0.75; K.line(g, [[x0 + nx, y0 + ny], [x1 + nx, y1 + ny]], K.hex(dark, a * 0.8), w); K.line(g, [[x0 - nx, y0 - ny], [x1 - nx, y1 - ny]], K.hex(light, a), w); }

// ---------- crisp shapes: flat faces with one narrow bevel, not a soft pillow
export function block(w, h, d, b = 0.012) {
  const X = w / 2, Yh = h / 2, Z = d / 2, x = X - b, y = Yh - b, z = Z - b, pos = [], tri = (...q) => { for (const v of q) pos.push(...v); }, quad = (p, q, r, s) => { // wound to face away from the centre
    const n = [(q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]), (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]), (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])], out = n[0] * (p[0] + r[0]) + n[1] * (p[1] + r[1]) + n[2] * (p[2] + r[2]) > 0; if (s) out ? tri(p, q, r, p, r, s) : tri(p, r, q, p, s, r); else out ? tri(p, q, r) : tri(p, r, q); };
  for (const s of [-1, 1]) { quad([s * X, -y, -z], [s * X, y, -z], [s * X, y, z], [s * X, -y, z]); quad([-x, s * Yh, -z], [x, s * Yh, -z], [x, s * Yh, z], [-x, s * Yh, z]); quad([-x, -y, s * Z], [x, -y, s * Z], [x, y, s * Z], [-x, y, s * Z]); }
  for (const s of [-1, 1]) for (const t of [-1, 1]) { quad([s * X, t * y, -z], [s * x, t * Yh, -z], [s * x, t * Yh, z], [s * X, t * y, z]); quad([s * X, -y, t * z], [s * x, -y, t * Z], [s * x, y, t * Z], [s * X, y, t * z]); quad([-x, s * Yh, t * z], [-x, s * y, t * Z], [x, s * y, t * Z], [x, s * Yh, t * z]); for (const v of [-1, 1]) quad([s * X, t * y, v * z], [s * x, t * Yh, v * z], [s * x, t * y, v * Z]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return crisp(g, 30);
}
// smooth only across edges gentler than `deg`: K.crease that also accepts loft, tube, skinGrid and lathe results
export const crisp = (g, deg = 32) => K.crease(g, deg);

// ---------- the maker's colours: the same sums as src/gfx/paletteShades.js (models may not import from the game).
// design: { wood: '#bd7b41', ... }, picked: what the maker chose, or nothing.
// c('wood') is the main colour; c('wood', '#7d4522') is a shade designed beside it, moved along when the main colour changes
function lab(hex) {
  const c = new THREE.Color(hex), f = Math.cbrt;
  const l = f(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b), m = f(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b), s = f(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromLab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const cl = (x) => Math.min(1, Math.max(0, x));
  return '#' + new THREE.Color(cl(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), cl(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), cl(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)).getHexString();
}
function paletteShift(designHex, pickedHex) {
  if (!/^#[0-9a-f]{6}$/i.test(pickedHex || '') || pickedHex.toLowerCase() === designHex.toLowerCase()) return null;
  const a = lab(designHex), b = lab(pickedHex); b[0] = Math.max(b[0], 0.27); const d = a[1] * a[1] + a[2] * a[2] || 1e-6;
  let x = (b[1] * a[1] + b[2] * a[2]) / d, y = (b[2] * a[1] - b[1] * a[2]) / d; const k = Math.hypot(x, y); if (k > 1.3) { x *= 1.3 / k; y *= 1.3 / k; }
  return { from: a, to: b, turn: [x, y, Math.min(1.15, Math.max(0.45, b[0] / a[0]))], key: designHex + pickedHex.toLowerCase(), picked: pickedHex, design: designHex };
}
// one colour moved by such a step: the same sum terrainMaterial.js does per pixel
function shiftColour(hex, s) {
  if (!s) return hex;
  const c = lab(hex), x = c[1] - s.from[1], y = c[2] - s.from[2];
  return fromLab([s.to[0] + (c[0] - s.from[0]) * s.turn[2], s.to[1] + x * s.turn[0] - y * s.turn[1], s.to[2] + x * s.turn[1] + y * s.turn[0]]);
}
export const colours = (design, picked = {}) => (key, shade = design[key]) => shiftColour(shade, paletteShift(design[key], picked?.[key]));
