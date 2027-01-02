import * as THREE from 'three';
import './soundPixels.js';
import { patchOccShader, markOccPatched, isOccPatched } from './occluderFade.js';
// Stream D owns. Cached toon materials, procedural canvas textures and a shared animation clock.
//
// Exports:
//   mat(color, opts)            -> shared MeshToonMaterial (do not mutate; clone for per-instance changes)
//        opts: {emissive, emissiveIntensity, transparent, opacity, depthWrite, side, map, flat, rim:false, fog, ao (0..1 contact darkening)}
//   texMat(kind, color, opts)   -> shared toon material with a procedural texture (see tex())
//   tex(kind)                   -> shared CanvasTexture (RepeatWrapping). kinds: checker, soil:<lip>:<body>, brick, planks,
//                                  stone, ice, ripple, foam, streaks, metal, dots, (V1-08) tiles, paper, cracks, grid, asphalt
//   opts.vertexColors (V1-08)   -> material multiplies vertex colours (terrain_patch paint layers)
//   TEX_METRES (V1-08)          -> metres covered by one repeat of each texture kind at UV 1 (for boxUV tile sizes)
//   shared.time                 -> {value} uniform advanced by environment.update (for animated shaders)
//   gradientMap()               -> 3-step toon ramp texture
//   shared.night                -> {value 0..1} night factor (W3 clock): emissive surfaces glow brighter at night (bloom-free)
//   shared.wet                  -> {value 0..1} rain wetness (W3 weather): surfaces get darker + a little glossier
//   installSoftFog()            -> once: smoothstep fog falloff + gentle height haze for every built-in material
// Kit materials survive .clone() (rim / grade / AO patch is copied), so cloned enemy materials stay consistent.
// V2-11 (any-size quality) depth policy:
//   - overlapping parts (fx_overlap): gfx/depthOrder.js gives every part that overlaps another a deterministic depth sink
//     (per-draw polygon offset, any material, batched / instanced / editor alike). It replaced the old per-object clip-space
//     position-hash tie-break here (random winner, 1 in 8 pairs still fought, no slope term: grazing views shimmered).
//   - opts.layer (1..4): polygon offset for trims / decals / stripes that lie ON another surface (wins at every distance and
//     scale without a geometric gap). layered(material, n) returns a cached layered variant of any material.
//   - shadowSide (P1): every kit material renders both faces into the shadow map (thin / open geometry casts from either side);
//     installShadowShading() treats faces turned away from the sun as shadowed (no shadow or light through a solid).

export const shared = { time: { value: 0 } };
const cache = new Map();
let gradient = null;
export function gradientMap() {
  if (gradient) return gradient;
  const data = new Uint8Array([105, 185, 255]);
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter; gradient.needsUpdate = true;
  return gradient;
}

// Global colour grade (tint rgb, w = desaturation) driven by the environment per sky, so night scenes read as night
// even for bright saturated toy colours. Shared by every kit material (one uniform object).
shared.grade = { value: new THREE.Vector4(1, 1, 1, 0) };
shared.night = { value: 0 };
shared.wet = { value: 0 };
export const GRADE_GLSL = `
      {
        float gradeL = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
        float gradeK = 1.0 - clamp(dot(totalEmissiveRadiance, vec3(0.3, 0.6, 0.1)) * 4.0, 0.0, 0.75); // glowing things keep their colour
        outgoingLight = mix(outgoingLight, mix(outgoingLight, vec3(gradeL), uGrade.w) * uGrade.rgb, gradeK);
        outgoingLight += totalEmissiveRadiance * uNight * 0.9; // lamps / eyes / crystals glow up at night
      }`;

// subtle rim light + soft silhouette darkening for the cartoon look (shared program per variant).
// ao > 0: contact darkening on side faces near the bottom of the object (height above the object's origin, in world m).
const kitPatches = new WeakSet();
// R4-A: true when a material's shader is plain three.js or the kit toon patch (no custom vertex work), so meshes using it
// can be merged into one geometry without changing how they look (gfx/actorBatch.js).
export function isKitShaded(m) {
  const f = m?.onBeforeCompile;
  return !!m && !m.isShaderMaterial && (!f || f === THREE.Material.prototype.onBeforeCompile || kitPatches.has(f) || (m.userData?.tbOccOnly === 1 && isOccPatched(m)));
}
// Equivalence key: two materials with the same key render identically (type, colours, maps, flags, shader variant).
// Materials with a custom (non-kit) onBeforeCompile are unique ('u:' + uuid). Used by the static and actor batchers.
const _hex = (c) => (c && c.isColor ? c.getHexString() : '');
const _tid = (t) => (t && t.isTexture ? t.uuid : '');
// noColor: leave the base colour out (actorBatch bakes it into vertex colours to merge differently coloured pieces).
export function materialKey(m, noColor = false) {
  if (m.onBeforeCompile && m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile && !(m.userData?.tbAo >= 0) && !(m.userData?.tbOccOnly === 1 && isOccPatched(m))) return 'u:' + m.uuid;
  let k = m.type + '|' + (noColor ? '*' : _hex(m.color)) + '|' + _hex(m.emissive) + '|' + (m.emissiveIntensity ?? '') + '|' + _tid(m.map) + '|' + _tid(m.gradientMap) + '|' + _tid(m.emissiveMap) + '|' + _tid(m.normalMap) + '|' + _tid(m.alphaMap) + '|' + _tid(m.aoMap);
  k += '|' + m.side + '|' + !!m.flatShading + '|' + !!m.vertexColors + '|' + m.fog + '|' + !!m.wireframe + '|' + m.depthWrite + '|' + m.depthTest + '|' + m.alphaTest + '|' + m.opacity + '|' + (m.roughness ?? '') + '|' + (m.metalness ?? '') + '|' + (m.shininess ?? '') + '|' + m.toneMapped + '|' + m.polygonOffset + '|' + m.polygonOffsetFactor + '|' + m.polygonOffsetUnits + '|' + m.colorWrite + '|' + m.blending;
  try { k += '|' + (m.customProgramCacheKey?.() ?? ''); } catch (e) { return 'u:' + m.uuid; }
  if (m.defines && Object.keys(m.defines).length) k += '|' + JSON.stringify(m.defines);
  return k;
}
function addRim(m, strength = 0.22, ao = 0) {
  const rim = strength > 0;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrade = shared.grade; sh.uniforms.uNight = shared.night; sh.uniforms.uWet = shared.wet;
    if (ao > 0) {
      sh.vertexShader = '#ifdef TB_AOBASE\nattribute float aoBase;\n#endif\nvarying float vAoH;\nvarying float vAoUp;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        #ifdef USE_INSTANCING
        vAoH = (modelMatrix * instanceMatrix * vec4(transformed, 0.0)).y;
        #elif defined(TB_AOBASE)
        vAoH = (modelMatrix * vec4(transformed, 1.0)).y - aoBase; // static batches: per-vertex object base height
        #else
        vAoH = (modelMatrix * vec4(transformed, 1.0)).y - modelMatrix[3].y;
        #endif
        vAoUp = objectNormal.y;`);
      sh.fragmentShader = 'varying float vAoH;\nvarying float vAoUp;\n' + sh.fragmentShader;
    }
    // p1_texture: the clamped soil side texture (lip on top, 4 m tall) repeats its body band (v < 0.5, painted 2 m periodic)
    // below 4 m instead of smearing its last texel row into streaks (gradients from the unwrapped UV: no mip seam)
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#if defined( TB_SOILWRAP ) && defined( USE_MAP )
      vec2 tbSoilUv = vMapUv; if (tbSoilUv.y < 0.5) tbSoilUv.y = mod(tbSoilUv.y, 0.5);
      vec4 sampledDiffuseColor = textureGrad(map, tbSoilUv, dFdx(vMapUv), dFdy(vMapUv));
      diffuseColor *= sampledDiffuseColor;
      #else
      #include <map_fragment>
      #endif`);
    sh.fragmentShader = 'uniform vec4 uGrade;\nuniform float uNight;\nuniform float uWet;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      if (uWet > 0.001) { // rain: darker albedo + a soft sheen on upward faces
        float wn = saturate(dot(normalize(normal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
        float wv = pow(saturate(1.0 - dot(normalize(normal), normalize(vViewPosition))), 3.0);
        outgoingLight *= 1.0 - 0.16 * uWet;
        outgoingLight += vec3(0.55, 0.62, 0.72) * wv * wn * 0.22 * uWet;
      }
      ${rim ? `{
        float ndv = saturate(dot(normalize(normal), normalize(vViewPosition)));
        float rimF = smoothstep(0.35, 0.95, 1.0 - ndv);
        outgoingLight += diffuseColor.rgb * rimF * ${strength.toFixed(3)};
        outgoingLight *= 1.0 - smoothstep(0.9, 1.0, 1.0 - ndv) * 0.25;
      }` : ''}
      ${ao > 0 ? `outgoingLight *= mix(1.0, mix(${(1 - ao).toFixed(3)}, 1.0, smoothstep(0.0, 0.75, vAoH)), step(vAoUp, 0.5));` : ''}
      ${GRADE_GLSL}
      #include <opaque_fragment>`);
    patchOccShader(sh); // F1 camera: occluder dither between the lens and the hero (gfx/occluderFade.js)
  };
  kitPatches.add(m.onBeforeCompile); markOccPatched(m.onBeforeCompile);
  m.customProgramCacheKey = () => 'toyrim3o' + strength + '|' + ao;
  m.clone = keepPatch;
  m.userData.tbAo = ao;
}
// W5 static batching: the material to use for a merged (world-space) mesh. Kit materials with contact AO get a cached
// variant that reads the object's base height from an `aoBase` vertex attribute (needsAoBase true); others are returned as is.
const _batchVar = new WeakMap();
export function batchMaterial(m) {
  const ao = m?.userData?.tbAo > 0;
  if (!ao) return { material: m, needsAoBase: false };
  let v = _batchVar.get(m);
  if (!v) {
    // static batch variant with contact AO: the object's base height per vertex (TB_AOBASE)
    v = m.clone(); v.defines = { ...(v.defines || {}), TB_AOBASE: '' }; v.userData = { ...m.userData, batchOf: m.uuid };
    const key0 = m.customProgramCacheKey?.() ?? ''; v.customProgramCacheKey = () => key0 + '|aob';
    _batchVar.set(m, v);
  }
  return { material: v, needsAoBase: true };
}
// R4-A actor batching: a shared white variant of a material that takes its colour from vertex colours (one per look).
const _paletteVar = new Map();
export function paletteMaterial(m, key) {
  let v = _paletteVar.get(key);
  if (!v) { v = m.clone(); v.color?.setRGB(1, 1, 1); v.vertexColors = true; v.userData = { ...m.userData, palette: true }; _paletteVar.set(key, v); }
  return v;
}
// Material.copy() drops onBeforeCompile; keep the toy shading on clones (enemy flash clones, fades, tints).
function keepPatch() {
  const c = new this.constructor().copy(this);
  c.onBeforeCompile = this.onBeforeCompile; c.customProgramCacheKey = this.customProgramCacheKey; c.clone = keepPatch;
  if (this.defines) c.defines = { ...this.defines }; // TB_SOILWRAP (Material.copy drops defines)
  return c;
}

// P1 shadows (installed once with the soft fog, for every built-in lit material, kit or not):
//   - a face turned away from the sun is in shadow, whatever the shadow map says. The map only holds the nearest caster
//     surface, so a wall's far face (or a tunnel's inner face) used to be compared against the wall itself and then
//     received the shadows of things OUTSIDE the wall (a stair's stepped shadow on a tunnel's inner wall), and its
//     brightness depended on the bias. Now visibility = shadow map x facing term, so no light (and no foreign shadow)
//     reaches a surface through the solid it belongs to, at any scale or bias.
//   - casters render both faces (mat(): shadowSide DoubleSide), so a lit face meets its own depth in the map; the
//     texel-constant bias / normal bias of environment.shadowPolicy keep it acne-free down to grazing suns (N.L ~0.08,
//     measured by dev/qa/p1_shadow.mjs acne), and shadows start at a caster's base (no peter-panning gap).
//   - toon shading: everything the sun does not reach gets ONE shadow tone (the cast-shadow tone on lit ground), so a face
//     turned away from the sun, an interior and a cast shadow read the same; lit faces keep the 3-step ramp.
// SHADOW_TONE (exported for dev/qa/p1_shadow.mjs): toon ramp value used for unlit surfaces (x (1 - shadow intensity)).
export const SHADOW_TONE = 1.0;
// Soft light: what the parts of a scene that the sun does not reach look like (every lit material, no extra light or pass).
//   shadow: tint of the little sunlight left in a shadow (cool, so shadows read blue-green / violet, never black);
//   fill:   sky light on upright faces, strongest on the side away from the sun: the dark side keeps its form and its colour;
//   air:    share of the ambient light that ignores the surface's own hue, so a pure green or brown never goes to a dead dark tone.
export const SOFT_LIGHT = { shadow: [0.9, 1.1, 1.7], fill: [0.95, 0.8, 0.82], air: 0.08 };
const glv = (a) => a.map((v) => v.toFixed(3)).join(', ');
let shadowShading = false;
export function installShadowShading() {
  if (shadowShading) return; shadowShading = true;
  const C = THREE.ShaderChunk;
  // In streets with several night lamps most fragments are outside
  // every lamp's finite radius. Preserve the regular falloff inside it.
  const first='getPointLightInfo( pointLight, geometryPosition, directLight );';
  const last='RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const f=C.lights_fragment_begin, a=f.indexOf(first), b=f.indexOf(last,a);
  if(a>=0 && b>a && b<f.indexOf('#pragma unroll_loop_end',a)) {
    C.lights_fragment_begin=f.slice(0,a)+`{
      vec3 lampDelta = pointLight.position - geometryPosition;
      if (pointLight.distance <= 0.0 || dot(lampDelta,lampDelta) < pointLight.distance*pointLight.distance) {
        ${f.slice(a,b+last.length)}
      }
    }`+f.slice(b+last.length);
  }
  const line = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
  if (!C.lights_fragment_begin.includes(line) || !C.lights_toon_pars_fragment.includes('vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;')) { console.warn('installShadowShading: three.js shader chunks changed; facing-shadow patch skipped'); return; }
  C.lights_fragment_begin = C.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\t#ifdef TB_TOON_SUN\n\t\ttbSunLit = -1.0;\n\t\t#endif').replace(line, `{
			float tbVis = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, 1.0, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
			if ( receiveShadow ) tbVis = mix( tbVis, 1.0, smoothstep( 0.86, 1.0, length( vDirectionalShadowCoord[ i ].xy * 2.0 - 1.0 ) ) ); // shadows thin out toward the edge of the map, never a straight cut
			if ( receiveShadow ) tbVis *= smoothstep( 0.0, 0.06, dot( geometryNormal, directLight.direction ) );
			#ifdef TB_TOON_SUN
			if ( receiveShadow ) tbSunLit = tbVis;
			#endif
			#ifdef TB_SUN_VIS
			tbSunVis = tbVis;
			#endif
			directLight.color *= mix( vec3( ${glv(SOFT_LIGHT.shadow)} ) * ( 1.0 - directionalLightShadow.shadowIntensity ), vec3( 1.0 ), tbVis );
		}`);
  // soft light (see SOFT_LIGHT): runs after every direct light, before the ambient is applied
  C.lights_fragment_begin += `
#if defined( RE_IndirectDiffuse ) && NUM_HEMI_LIGHTS > 0 && NUM_DIR_LIGHTS > 0
	{
		vec3 tbUp = hemisphereLights[ 0 ].direction, tbSun = directionalLights[ 0 ].direction;
		vec3 tbAway = tbUp * dot( tbSun, tbUp ) - tbSun; tbAway /= max( length( tbAway ), 0.001 ); // level direction away from the sun
		float tbFill = 0.5 + 0.5 * dot( geometryNormal, tbAway ), tbSide = 1.0 - abs( dot( geometryNormal, tbUp ) );
		irradiance += hemisphereLights[ 0 ].skyColor * vec3( ${glv(SOFT_LIGHT.fill)} ) * tbFill * tbSide;
		material.diffuseColor = mix( material.diffuseColor, vec3( dot( material.diffuseColor, vec3( 0.2126, 0.7152, 0.0722 ) ) ), ${SOFT_LIGHT.air.toFixed(3)} );
	}
#endif`;
  C.lights_toon_pars_fragment = C.lights_toon_pars_fragment.replace('varying vec3 vViewPosition;', 'varying vec3 vViewPosition;\n#define TB_TOON_SUN\nfloat tbSunLit = -1.0; // < 0: no shadow info for this light (plain ramp)')
    .replace('vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;', `vec3 tbRamp = getGradientIrradiance( geometryNormal, directLight.direction );
	if ( tbSunLit >= 0.0 ) tbRamp = mix( vec3( ${SHADOW_TONE.toFixed(3)} ), tbRamp, tbSunLit );
	vec3 irradiance = tbRamp * directLight.color;`);
}

// Soft fog: smoothstep falloff (no hard band where fog starts) + a little extra haze low to the ground far away.
let softFog = false;
export function installSoftFog() {
  if (softFog) return; softFog = true;
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogT = clamp( ( vFogDepth - fogNear ) / max( 1.0, fogFar - fogNear ), 0.0, 1.0 );
		float fogFactor = fogT * fogT * ( 3.0 - 2.0 * fogT ) * 0.92 + fogT * 0.08;
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`;
}

function keyOf(color, opts) {
  let k = String(color);
  for (const n of Object.keys(opts).sort()) { const v = opts[n]; k += '|' + n + '=' + (v && v.isTexture ? 'tex:' + v.uuid : v); }
  return k;
}

export function mat(color = 0xffffff, opts = {}) {
  opts = opts || {};
  const key = keyOf(color, opts);
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshToonMaterial({
    color, gradientMap: gradientMap(), transparent: !!opts.transparent, opacity: opts.opacity ?? 1,
    emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.emissiveIntensity ?? 1, side: opts.side ?? THREE.FrontSide,
    map: opts.map || null, vertexColors: !!opts.vertexColors,
  });
  if (opts.fog === false) m.fog = false;
  if (opts.transparent) m.depthWrite = opts.depthWrite ?? false;
  m.shadowSide = THREE.DoubleSide; // P1: every caster renders both faces into the shadow map (open shells / sheets / thin walls cast from either side)
  if (opts.layer > 0) { const n = Math.min(4, Math.round(+opts.layer)); m.polygonOffset = true; m.polygonOffsetFactor = -n; m.polygonOffsetUnits = -4 * n; }
  if (opts.map?.userData?.soil) m.defines = { ...(m.defines || {}), TB_SOILWRAP: '' };
  addRim(m, opts.rim === false ? 0 : 0.22, +opts.ao || 0);
  cache.set(key, m); return m;
}

export function texMat(kind, color = 0xffffff, opts = {}) { return mat(color, { ...opts, map: tex(kind) }); }
// V2-11: cached polygon-offset variant of any material (trims, decals, stripes lying on another surface of the same part)
const _layerVar = new WeakMap();
export function layered(m, n = 1) {
  if (!m || !m.isMaterial) return m;
  n = Math.max(1, Math.min(4, Math.round(n)));
  if (m.polygonOffset && m.polygonOffsetFactor === -n) return m;
  let byN = _layerVar.get(m); if (!byN) _layerVar.set(m, (byN = new Map()));
  let v = byN.get(n);
  if (!v) { v = m.clone(); v.polygonOffset = true; v.polygonOffsetFactor = -n; v.polygonOffsetUnits = -4 * n; v.userData = { ...m.userData, layer: n }; byN.set(n, v); }
  return v;
}
// metres covered by one texture repeat at UV 1 when UVs are in metres (boxUV(geo, scale, 1)): checker cells are 1 m (2 m repeat)
export const TEX_METRES = { checker: 2, brick: 1, planks: 1, stone: 1, ice: 1, metal: 1, strata: 2, stripes: 1, candy: 1, shingles: 1, dots: 1, tiles: 1, paper: 1, cracks: 2, grid: 2, asphalt: 2, ripple: 4, streaks: 2, soil: 2 };

// ---------- procedural textures ----------
const texCache = new Map();
const hex = (c) => '#' + new THREE.Color(c).getHexString();
const shade = (c, f) => { const k = new THREE.Color(c); k.multiplyScalar(f); return '#' + k.getHexString(); };
// deterministic rng so textures look identical every load
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

const painters = {
  // ---- TOYBOX successor soils (Wind Waker + 3DS look): big soft shapes, few details, tinted by the material colour
  // 3 m tile of soft grass: broad light and dark patches and a scatter of small tufts (no checker)
  tbgrass() {
    const S = 128; const [cv, g] = canvas(S, S); const r = rng(17);
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, S, S);
    const blob = (x, y, rx, ry, c) => { g.fillStyle = c; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.beginPath(); g.ellipse(x + ox, y + oy, rx, ry, 0, 0, 6.3); g.fill(); } };
    for (let i = 0; i < 9; i++) blob(r() * S, r() * S, 14 + r() * 18, 10 + r() * 12, r() < 0.5 ? '#ffffff' : '#e2e2e2');
    for (let i = 0; i < 34; i++) { const x = r() * S, y = r() * S, c = r() < 0.75 ? '#cfcfcf' : '#ffffff'; g.fillStyle = c; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.beginPath(); g.moveTo(x + ox - 3, y + oy + 2); g.lineTo(x + ox - 1, y + oy - 3); g.lineTo(x + ox, y + oy + 1); g.lineTo(x + ox + 1.5, y + oy - 4); g.lineTo(x + ox + 3, y + oy + 2); g.closePath(); g.fill(); } }
    return cv;
  },
  // side: 4 m tall like 'soil'. Thick scalloped grass lip with a light rim; soil body with rounded pebbles and two soft bands
  tbsoil(ctx, c, lip = 0x79c94e, body = 0xb98250) {
    const W = 64, H = 256; const [cv, g] = canvas(W, H); const r = rng(23);
    g.fillStyle = hex(body); g.fillRect(0, 0, W, H);
    for (const y of [48, 112, 176, 240]) { g.fillStyle = shade(body, 0.9); g.fillRect(0, y, W, 10); }
    for (let i = 0; i < 16; i++) { const x = r() * W, y = 20 + r() * 108, rx = 3 + r() * 4, ry = 2 + r() * 2.5; for (const oy of [0, 128]) for (const ox of [-W, 0, W]) { g.fillStyle = shade(body, 0.78); g.beginPath(); g.ellipse(x + ox, y + oy + 1, rx, ry, 0, 0, 6.3); g.fill(); g.fillStyle = shade(body, 1.12); g.beginPath(); g.ellipse(x + ox, y + oy, rx * 0.8, ry * 0.7, 0, 0, 6.3); g.fill(); } }
    g.fillStyle = hex(lip); g.fillRect(0, 0, W, 14);
    for (let x = 0; x < W; x += 16) { g.beginPath(); g.ellipse(x + 8, 14, 9, 7 + r() * 6, 0, 0, 6.3); g.fill(); }
    g.fillStyle = shade(lip, 1.14); g.fillRect(0, 0, W, 3);
    return cv;
  },
  // 2 m tile of big rounded flagstones with soft dark joints
  tbstone() {
    const S = 128; const [cv, g] = canvas(S, S); const r = rng(29);
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, S, S);
    for (let row = 0; row < 4; row++) for (let col = -1; col < 4; col++) {
      const x = col * 40 + (row % 2 ? 20 : 0) + 3, y = row * 32 + 3, w = 34 + r() * 4, h = 26, v = 0.92 + r() * 0.1;
      for (const ox of [-S, 0, S]) { g.fillStyle = shade(0xffffff, v); g.beginPath(); g.roundRect(x + ox, y, w, h, 9); g.fill(); g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.roundRect(x + ox + 3, y + 2, w - 6, 5, 3); g.fill(); }
    }
    return cv;
  },
  // 2 m x 2 m: two-tone checker (1 m cells), grayscale (tinted by material colour)
  checker(ctx, c) {
    const [cv, g] = canvas(64, 64); const r = rng(7);
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32);
    for (let i = 0; i < 70; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.05)'; g.fillRect(Math.floor(r() * 64), Math.floor(r() * 64), 2, 1); }
    return cv;
  },
  // side texture: V covers 4 m (top row = top surface), U covers 2 m. lip = grass/snow overhang, body = dirt
  soil(ctx, c, lip = 0x6cd24a, body = 0xc98a4b) {
    // p1_texture: the body is 128 px (2 m) periodic in both halves, so the shader can repeat v < 0.5 seamlessly (TB_SOILWRAP)
    const W = 64, H = 256; const [cv, g] = canvas(W, H); const r = rng(11);
    g.fillStyle = hex(body); g.fillRect(0, 0, W, H);
    // strata bands (every 0.5 m)
    for (let y = 16; y < H; y += 32) { g.fillStyle = shade(body, 0.9); g.fillRect(0, y, W, 8); }
    for (let i = 0; i < 45; i++) { const x = r() * W, y = r() * 128, rx = 1.5 + r() * 2, ry = 1 + r(); g.fillStyle = r() < 0.5 ? shade(body, 0.8) : shade(body, 1.1); for (const oy of [-128, 0, 128]) for (const ox of [-W, 0, W]) { g.beginPath(); g.ellipse(x + ox, y + oy, rx, ry, 0, 0, 6.3); g.fill(); } }
    // grass lip with wavy drips (~0.25 m)
    g.fillStyle = hex(lip); g.fillRect(0, 0, W, 12);
    for (let x = 0; x < W; x += 8) { const d = 4 + r() * 9; g.beginPath(); g.ellipse(x + 4, 12, 5, d, 0, 0, 6.3); g.fill(); }
    g.fillStyle = shade(lip, 0.82); g.fillRect(0, 0, W, 2);
    return cv;
  },
  // 1 m x 1 m brick pattern, 4 rows
  brick() {
    const [cv, g] = canvas(64, 64); const r = rng(3);
    g.fillStyle = '#c9c0b6'; g.fillRect(0, 0, 64, 64);
    for (let row = 0; row < 4; row++) for (let col = -1; col < 3; col++) {
      const x = col * 32 + (row % 2 ? 16 : 0) + 2, y = row * 16 + 2; const v = 0.9 + r() * 0.12;
      g.fillStyle = shade(0xffffff, v); g.fillRect(x, y, 28, 12);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x, y, 28, 2);
      g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(x, y + 10, 28, 2);
    }
    return cv;
  },
  // planks along U, 1 m x 1 m, 4 planks
  planks() {
    const [cv, g] = canvas(64, 64); const r = rng(5);
    for (let i = 0; i < 4; i++) { g.fillStyle = shade(0xffffff, 0.88 + r() * 0.12); g.fillRect(0, i * 16, 64, 16); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, i * 16 + 15, 64, 1); g.fillStyle = 'rgba(0,0,0,0.06)'; for (let k = 0; k < 3; k++) g.fillRect(r() * 64, i * 16 + 3 + r() * 9, 14 + r() * 16, 1); g.fillStyle = 'rgba(0,0,0,0.25)'; const nx = (r() * 64) | 0; g.fillRect(nx, i * 16 + 6, 2, 2); }
    return cv;
  },
  stone() {
    const [cv, g] = canvas(64, 64); const r = rng(9);
    g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, 64, 64);
    const rects = [[0, 0, 26, 20], [26, 0, 38, 20], [0, 20, 40, 22], [40, 20, 24, 22], [0, 42, 20, 22], [20, 42, 44, 22]];
    for (const [x, y, w, h] of rects) { g.fillStyle = shade(0xffffff, 0.88 + r() * 0.12); g.fillRect(x + 1.5, y + 1.5, w - 3, h - 3); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(x + 1.5, y + 1.5, w - 3, 2); }
    return cv;
  },
  // Two staggered rows per tile. Mipmapped glints stay legible in
  // perspective without thousands of transparent box meshes.
  iceGlints() {
    const [cv,g]=canvas(256,256);
    for (let i=0;i<2;i++) for (let j=0;j<2;j++) {
      g.save();
      g.translate(128*(i+.45+.1*((i+j)%2)),128*(j+.32));
      g.rotate(-.6);
      g.fillStyle='#ffffff';
      g.beginPath();
      g.moveTo(-42,-3);g.lineTo(42,-3);g.lineTo(36,3);g.lineTo(-41,3);
      g.closePath();g.fill();
      g.fillStyle='rgba(255,255,255,.65)';
      g.fillRect(-18,7,32,1.8);
      g.restore();
    }
    return cv;
  },
  ice() {
    const [cv, g] = canvas(64, 64); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(160,210,255,0.55)'; g.lineWidth = 3;
    for (let i = -64; i < 128; i += 22) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 40, 64); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.5; for (let i = -60; i < 128; i += 22) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 40, 64); g.stroke(); }
    return cv;
  },
  // water surface ripples (alpha-friendly, light on transparent)
  ripple() {
    const [cv, g] = canvas(128, 128); const r = rng(21); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(190,235,255,1)'; g.lineWidth = 2.5; g.lineCap = 'round';
    for (let i = 0; i < 26; i++) { const x = r() * 128, y = r() * 128, w = 8 + r() * 18; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 3, x + w, y); g.stroke(); if (x + w > 128) { g.beginPath(); g.moveTo(x - 128, y); g.quadraticCurveTo(x - 128 + w / 2, y - 3, x - 128 + w, y); g.stroke(); } }
    // tint the base slightly darker so ripples read
    g.globalCompositeOperation = 'multiply'; g.fillStyle = '#dfefff'; g.fillRect(0, 0, 128, 128);
    return cv;
  },
  // vertical streaks for waterfalls
  streaks() {
    const [cv, g] = canvas(64, 128); const r = rng(33); g.fillStyle = '#cfeeff'; g.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 18; i++) { g.fillStyle = r() < 0.5 ? '#ffffff' : '#a8dcff'; const x = r() * 64, w = 2 + r() * 4, y = r() * 128, h = 20 + r() * 50; g.fillRect(x, y, w, h); if (y + h > 128) g.fillRect(x, y - 128, w, h); }
    return cv;
  },
  metal() {
    const [cv, g] = canvas(64, 64); g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, 64, 2); g.fillRect(0, 0, 2, 64);
    g.fillStyle = 'rgba(0,0,0,0.25)'; for (const [x, y] of [[8, 8], [56, 8], [8, 56], [56, 56]]) { g.beginPath(); g.arc(x, y, 3, 0, 6.3); g.fill(); }
    return cv;
  },
  // horizontal sediment bands (sandstone / mesa), 2 m x 2 m
  strata() {
    const [cv, g] = canvas(64, 64); const r = rng(41);
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    let y = 0; while (y < 64) { const h = 4 + Math.floor(r() * 9); g.fillStyle = shade(0xffffff, 0.84 + r() * 0.16); g.fillRect(0, y, 64, h); g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(0, y + h - 1, 64, 1); y += h; }
    for (let i = 0; i < 40; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.25)'; g.fillRect(r() * 64, r() * 64, 3 + r() * 5, 1); }
    return cv;
  },
  // diagonal candy stripes (white on tint), 1 m tile
  stripes() {
    const [cv, g] = canvas(64, 64); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#f2f2f2';
    for (let i = -64; i < 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 + 64, 64); g.lineTo(i + 64, 64); g.closePath(); g.fill(); }
    return cv;
  },
  // red/white candy stripes baked in (not tinted): for striped pillars
  candy() {
    const [cv, g] = canvas(64, 64); g.fillStyle = '#fff8fb'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#ff5d8f';
    for (let i = -64; i < 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 14, 0); g.lineTo(i + 14 + 64, 64); g.lineTo(i + 64, 64); g.closePath(); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 0, 64, 3);
    return cv;
  },
  // roof shingles, 1 m tile, 4 rows
  shingles() {
    const [cv, g] = canvas(64, 64); const r = rng(17); g.fillStyle = '#bdbdbd'; g.fillRect(0, 0, 64, 64);
    for (let row = 0; row < 4; row++) for (let c = -1; c < 5; c++) {
      const x = c * 16 + (row % 2 ? 8 : 0), y = row * 16; g.fillStyle = shade(0xffffff, 0.86 + r() * 0.14);
      g.beginPath(); g.moveTo(x + 1, y); g.lineTo(x + 15, y); g.lineTo(x + 15, y + 11); g.quadraticCurveTo(x + 8, y + 17, x + 1, y + 11); g.closePath(); g.fill();
    }
    return cv;
  },
  // V1-08: asphalt road surface (tinted), 2 m tile: speckles + faint wear
  asphalt() {
    const [cv, g] = canvas(64, 64); const r = rng(81); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 260; i++) { const v = r(); g.fillStyle = v < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.5)'; g.fillRect(r() * 64, r() * 64, 1 + (r() < 0.2 ? 1 : 0), 1); }
    g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(14, 0, 8, 64); g.fillRect(42, 0, 8, 64);
    return cv;
  },
  // V1-08: square floor tiles with grout, 1 m tile (2x2 tiles)
  tiles() {
    const [cv, g] = canvas(64, 64); const r = rng(51); g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = shade(0xffffff, 0.92 + r() * 0.08); g.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 29); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 2); g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(x * 32 + 1.5, y * 32 + 28.5, 29, 2); }
    return cv;
  },
  // V1-08: kraft / folded paper, 1 m tile: fibres + a soft crease
  paper() {
    const [cv, g] = canvas(64, 64); const r = rng(61); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 160; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.6)'; g.fillRect(r() * 64, r() * 64, 1 + r() * 5, 1); }
    g.fillStyle = 'rgba(0,0,0,0.07)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.lineTo(64, 60); g.lineTo(4, 0); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 31, 64, 1);
    return cv;
  },
  // V1-08: dark basalt with glowing cracks (colours baked, 2 m tile)
  cracks() {
    const [cv, g] = canvas(64, 64); const r = rng(71); g.fillStyle = '#4a4052'; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 40; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.06)'; g.fillRect(r() * 64, r() * 64, 3 + r() * 6, 2 + r() * 3); }
    g.lineCap = 'round';
    for (const [w, c] of [[4, 'rgba(255,90,20,0.55)'], [1.6, '#ffd060']]) {
      g.strokeStyle = c; g.lineWidth = w; const rr = rng(73);
      for (let k = 0; k < 4; k++) { let x = rr() * 64, y = rr() * 64; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 5; s++) { x += (rr() - 0.5) * 26; y += (rr() - 0.5) * 26; g.lineTo(x, y); } g.stroke(); }
    }
    return cv;
  },
  // V1-08: dark panel with a bright grid (neon / cyber floors, colours baked, 2 m tile = 2x2 cells)
  grid() {
    const [cv, g] = canvas(64, 64); g.fillStyle = '#23284a'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(255,255,255,0.04)'; g.fillRect(2, 2, 28, 28); g.fillRect(34, 34, 28, 28);
    for (const [w, c] of [[4, 'rgba(70,230,255,0.35)'], [1.5, '#8ff4ff']]) { g.fillStyle = c; for (const p of [0, 32]) { g.fillRect(p - w / 2, 0, w, 64); g.fillRect(0, p - w / 2, 64, w); } g.fillRect(64 - w / 2, 0, w, 64); g.fillRect(0, 64 - w / 2, 64, w); }
    return cv;
  },
  dots() {
    const [cv, g] = canvas(64, 64); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(255,255,255,1)'; g.fillStyle = '#f0f0f0';
    for (const [x, y] of [[16, 16], [48, 48], [48, 16], [16, 48]]) { g.beginPath(); g.arc(x, y, 7, 0, 6.3); g.fill(); }
    return cv;
  },
};

export function tex(kind = 'checker') {
  if (texCache.has(kind)) return texCache.get(kind);
  let t;
  try {
    const [name, ...args] = kind.split(':');
    const p = painters[name] || painters.checker;
    const cv = p(null, null, ...args.map((a) => (a.startsWith('0x') ? parseInt(a, 16) : +a)));
    t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    t.userData.kind = name;
    if (name === 'soil' || name === 'tbsoil') { t.wrapT = THREE.ClampToEdgeWrapping; t.userData.soil = true; }
  } catch (e) { t = null; } // no DOM (tests) => untextured
  texCache.set(kind, t); return t;
}
