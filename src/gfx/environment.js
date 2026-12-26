// Stream D owns (S3 added skies space / nebula / neon / storm / undersea with smooth blends: star field, ringed planet,
// nebula gas, neon skyline, rain + lightning, motes, light shafts, caustic shimmer).
// createEnvironment(scene, renderer) -> { setSky(name), update(dt, focus:Vector3), dispose() }
// Successor skybox: setSkybox(level.settings.skybox) swaps the old scenery for src/skybox/** ; setLevelSky(settings) does sky + skybox.
// Extras on the returned object: sky (current name), sun (DirectionalLight), hemi (HemisphereLight), group (sky decor),
//   setShadowRange(halfSize) (size of the shadow box around focus), presets (sky colour table).
// W3 (Clockwork Sky + Weather): setClock(hours|null) drives sky / sun / fog / ambient / stars through 4 keyframes
//   (night 0h, dawn 6h, day 12h, dusk 18h; the sun arcs east->west, the moon takes over at night); clockInfo() -> {hours, night}.
//   setWeather({rain, snow, fog, overcast, wind:[x,z], lightning} | null) overlays weather on any sky (smoothly), flash(k) for
//   lightning strikes. Snow is a camera-following point volume; rain slants with the wind. Fog uses a soft smoothstep falloff.
// W5 (QA-engine): lighting balance pass with mixed-franchise content: undersea a bit less washed out (sunI 1.8, hemiI 0.98),
//   storm and night ambient slightly up (hemiI 1.12 / 0.8) so heroes and enemies stay readable.
// V2-11 (any-size quality, PLAN3 section 8): shadows and depth adapt to scale and level size, so a part blown up to 64x
//   (a giant spiral staircase you fight up) neither flickers nor loses its shadow.
//   - shadowPolicy(...) / depthPolicy(...): pure functions (also used by dev/qa/scale.sweep.mjs, so the harness measures the
//     exact numbers the renderer uses). Shadow box half-size follows the camera distance; bias / normalBias are expressed in
//     shadow-map texels (world-constant acne protection at any box size, no peter-panning on small parts up close); the
//     shadow camera's depth range covers the whole level (tall parts no longer fall behind its near plane and pop).
//   - the shadow camera is snapped to its texel grid IN LIGHT SPACE (the old world-axis snap did not stop shimmer).
//   - the rendering camera's near / far follow the distance to the focus (depth precision stays ~constant relative to
//     what you look at; far grows with the level so huge parts are never clipped).
//   - level bounds are measured from the scene (throttled, ~1 Hz) or given with env.fitLevel(box3 | {min, max} | null).
//   env.fitInfo() -> { half, texel, normalBias, bias, shadowNear, shadowFar, near, far, camDist, level: {center, radius, top, bottom} }
//   setShadowRange(half) keeps working: it sets the MINIMUM shadow half-size (default 14).
import { shadowReach } from './bigCasters.js';
import * as THREE from 'three';
import { mat, shared, installSoftFog, installShadowShading } from './materials.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sfx } from '../audio/Sfx.js';
import { createSkybox } from '../skybox/scene.js';

// Numeric decor keys (blend smoothly between skies): clouds/seaVis/hills/isles (0..1+ visibility scale), rain, motes (floating
// particles), nebula (sky noise), planet, city (neon skyline), shafts (undersea light shafts), caustic (light shimmer),
// lightning (storm flashes), starsLow (stars below the horizon too), seaY (sea plane height; undersea = surface overhead).
const DECOR = { clouds: 1, seaVis: 1, hills: 1, isles: 1, rain: 0, motes: 0, nebula: 0, planet: 0, city: 0, shafts: 0, caustic: 0, lightning: 0, starsLow: 0, seaY: -45,
  nebA: 0x6a3aa0, nebB: 0x2a8ac0, planetCol: 0xe08a4a, cityCol: 0x5ff0ff, moteCol: 0xffffff, rainCol: 0xb8c8dc };
const PRESETS = {
  day: { ...DECOR, top: 0x2f7fe0, mid: 0x6ec0ff, horizon: 0xc6ecff, fog: 0xa9dcff, fogNear: 90, fogFar: 340, grade: [1, 1, 1, 0], isle: 0x8fd18a, isleRock: 0xc79a6a, sun: 0xfff3dc, sunI: 2.45, hemiSky: 0xcfe6ff, hemiGround: 0xcdb296, hemiI: 1.45,
    sunDir: [0.45, 0.85, 0.35], hillA: 0x6cc0a0, hillB: 0x55b874, cloud: 0xffffff, cloudShade: 0xdde8f6, sea: 0x4fb8e6, stars: 0, sunDisc: 0xfff6c8, discSize: 16, ambient: 0x000000 },
  // dawn: pale peach horizon, lilac zenith, low warm sun, mist
  dawn: { ...DECOR, top: 0x5a78c8, mid: 0xb8a8e0, horizon: 0xffd2b0, fog: 0xf0d0c8, fogNear: 60, fogFar: 300, grade: [1.02, 0.97, 0.98, 0.08], isle: 0x9cc09a, isleRock: 0xc0927a, sun: 0xffd0a8, sunI: 2.3, hemiSky: 0xe8d8f4, hemiGround: 0xa08e84, hemiI: 1.55,
    sunDir: [0.8, 0.3, 0.3], hillA: 0x8aa8b0, hillB: 0x86b08e, cloud: 0xffe4dc, cloudShade: 0xd8b8d0, sea: 0x8ab0d8, stars: 0.15, sunDisc: 0xffe0b8, discSize: 22, ambient: 0x000000 },
  sunset: { ...DECOR, top: 0x4a4fa8, mid: 0xf08aa0, horizon: 0xffc07a, fog: 0xf7b38f, fogNear: 80, fogFar: 310, grade: [1.03, 0.95, 0.93, 0.1], isle: 0xb08aa8, isleRock: 0xb87a72, sun: 0xffb27a, sunI: 2.6, hemiSky: 0xffc8b8, hemiGround: 0x8c78a0, hemiI: 1.45,
    sunDir: [-0.75, 0.32, -0.45], hillA: 0x8a6aa0, hillB: 0xa86f8e, cloud: 0xffd8c4, cloudShade: 0xe59bb0, sea: 0xc26f86, stars: 0.25, sunDisc: 0xffd08a, discSize: 26, ambient: 0x000000 },
  night: { ...DECOR, top: 0x070b26, mid: 0x18245a, horizon: 0x2f4a86, fog: 0x1c2c5a, fogNear: 70, fogFar: 280, grade: [0.8, 0.87, 1.08, 0.32], isle: 0x2a4570, isleRock: 0x38406a, sun: 0x9fb8ff, sunI: 1.1, hemiSky: 0x627ac8, hemiGround: 0x28305a, hemiI: 1.0,
    sunDir: [0.3, 0.75, -0.5], hillA: 0x1d3358, hillB: 0x26406a, cloud: 0x51609a, cloudShade: 0x36426e, sea: 0x1a2a55, stars: 1, sunDisc: 0xeef3ff, discSize: 12, ambient: 0x000000 },
  // deep space: star field all around, a ringed planet, faint nebula, asteroids instead of islands, no clouds / sea / hills
  space: { ...DECOR, top: 0x02030c, mid: 0x060a1e, horizon: 0x111836, fog: 0x0a0e26, fogNear: 120, fogFar: 520, grade: [0.92, 0.94, 1.06, 0.22], isle: 0x8a8c9c, isleRock: 0x5a5c70, sun: 0xfff1e0, sunI: 2.5, hemiSky: 0x8a9ad0, hemiGround: 0x3a3a5c, hemiI: 0.95,
    sunDir: [0.55, 0.55, 0.35], hillA: 0x202436, hillB: 0x262a40, cloud: 0x30344a, cloudShade: 0x202436, sea: 0x05060e, stars: 1.4, sunDisc: 0xfff4dc, discSize: 9, ambient: 0x000000,
    clouds: 0, seaVis: 0, hills: 0, isles: 0.75, nebula: 0.4, nebA: 0x4a2a8a, nebB: 0x14608a, planet: 1, planetCol: 0xe0884a, starsLow: 1, motes: 0.25, moteCol: 0xbfd8ff },
  // nebula: glowing magenta/cyan gas clouds, a teal moon, drifting dust
  nebula: { ...DECOR, top: 0x10042a, mid: 0x34105c, horizon: 0x7a2a86, fog: 0x2a1048, fogNear: 100, fogFar: 460, grade: [1.0, 0.9, 1.08, 0.25], isle: 0x9a7ac0, isleRock: 0x5a3a7a, sun: 0xffd8f4, sunI: 2.1, hemiSky: 0xd8a0ff, hemiGround: 0x30205a, hemiI: 1.0,
    sunDir: [-0.5, 0.6, 0.45], hillA: 0x3a2060, hillB: 0x46286e, cloud: 0x6a3a8a, cloudShade: 0x4a2a6a, sea: 0x14082a, stars: 1.1, sunDisc: 0xffe0ff, discSize: 14, ambient: 0x000000,
    clouds: 0, seaVis: 0, hills: 0, isles: 0.6, nebula: 1, nebA: 0xff4fb0, nebB: 0x3fd0ff, planet: 0.7, planetCol: 0x6fe0c0, starsLow: 1, motes: 0.6, moteCol: 0xffb8ff },
  // neon: night city glow on the horizon, purple fog, a skyline ring with lit windows
  neon: { ...DECOR, top: 0x07031a, mid: 0x220a46, horizon: 0xe0369a, fog: 0x34125a, fogNear: 55, fogFar: 250, grade: [0.98, 0.86, 1.1, 0.32], isle: 0x2a2a44, isleRock: 0x1a1a2c, sun: 0xc09aff, sunI: 1.15, hemiSky: 0xc860ff, hemiGround: 0x243a64, hemiI: 1.2,
    sunDir: [-0.35, 0.7, -0.55], hillA: 0x1a1030, hillB: 0x22143a, cloud: 0x4a2a70, cloudShade: 0x30204a, sea: 0x0c0818, stars: 0.35, sunDisc: 0xffb8f0, discSize: 18, ambient: 0x000000,
    clouds: 0.35, seaVis: 1, hills: 0, isles: 0, city: 1, cityCol: 0x5ff0ff, motes: 0.2, moteCol: 0xff6ad5 },
  // storm: dark heavy clouds, rain streaks, lightning flashes
  storm: { ...DECOR, top: 0x161b26, mid: 0x2b3240, horizon: 0x4a5262, fog: 0x394150, fogNear: 40, fogFar: 210, grade: [0.86, 0.9, 0.96, 0.18], isle: 0x55705a, isleRock: 0x5a5450, sun: 0xb0bcd0, sunI: 0.95, hemiSky: 0x8090a4, hemiGround: 0x2a3038, hemiI: 1.12,
    sunDir: [0.2, 0.9, 0.3], hillA: 0x34483e, hillB: 0x3c5244, cloud: 0x4c5262, cloudShade: 0x343a48, sea: 0x26343e, stars: 0, sunDisc: 0x9aa4b4, discSize: 4, ambient: 0x000000,
    clouds: 1.5, rain: 1, lightning: 1 },
  // undersea: blue fog, shimmering light, light shafts, floating motes, the water surface overhead
  undersea: { ...DECOR, top: 0x063450, mid: 0x0d6486, horizon: 0x22a2b4, fog: 0x177690, fogNear: 22, fogFar: 140, grade: [0.86, 1.0, 1.08, 0.18], isle: 0x3a9a8a, isleRock: 0x2a6a70, sun: 0xc8f8ff, sunI: 1.8, hemiSky: 0x80e8ff, hemiGround: 0x1a4a5a, hemiI: 0.98,
    sunDir: [0.12, 0.96, 0.22], hillA: 0x1f5e66, hillB: 0x2a7070, cloud: 0x7ad8e8, cloudShade: 0x4ab0c8, sea: 0x9ae8ff, stars: 0, sunDisc: 0xe8ffff, discSize: 40, ambient: 0x000000,
    clouds: 0, seaVis: 0.6, seaY: 70, hills: 1, isles: 0, motes: 1, moteCol: 0xd8fbff, shafts: 1, caustic: 1 },
};

// How each sky colours the skybox (src/skybox/**): a multiply tint, a darker tint for shaded sides, how much distance haze, and the
// dome gradient behind it. Only used while a skybox is on. Dome colours left out = the preset's own.
const TONES = new Map(Object.entries({
  day: { tint: 0xffffff, shade: 0xaec9e6, haze: 1, top: 0x2b7fe6, mid: 0x66bcff, horizon: 0xb4e6ff },
  dawn: { tint: 0xffe6dc, shade: 0xa9a4d4, haze: 1.1 },
  sunset: { tint: 0xffc9a4, shade: 0x9a7ab8, haze: 1 },
  night: { tint: 0x5470b4, shade: 0x7f90d0, haze: 0.95 },
  space: { tint: 0x7a86b8, shade: 0x5a5c98, haze: 0.7 },
  nebula: { tint: 0xb48ad0, shade: 0x7a5cae, haze: 0.8 },
  neon: { tint: 0x7a5cae, shade: 0x6a4ab0, haze: 0.7 },
  storm: { tint: 0x7e8c98, shade: 0x8694a8, haze: 1.15 },
  undersea: { tint: 0x5cb4bc, shade: 0x6aa6c4, haze: 1.25 },
}).map(([k, t]) => { const p = PRESETS[k]; return [p, { sbTint: t.tint, sbShade: t.shade, sbHaze: t.haze, sbTop: t.top ?? p.top, sbMid: t.mid ?? p.mid, sbHorizon: t.horizon ?? p.horizon }]; }));

// ---- V2-11 any-size policies (pure; see header) ----
export const SHADOW_MAP = 2048;
const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
// camDist: rendering camera -> focus (m). level: {radius, top, bottom, center:{x,y,z}} (world). focus: {x,y,z}.
export function shadowPolicy({ camDist = 10, minHalf = 14, focus = { x: 0, y: 0, z: 0 }, level = null, mapSize = SHADOW_MAP, reach = 0 } = {}) { // reach: cover at least this far round the focus
  // stepped (2^(1/3) ~ 26 % steps) so zooming does not change the texel size every frame (that would shimmer)
  const raw = Math.max(minHalf, 8 + camDist * 1.1, Math.min(28,camDist*2.8), reach);
  const half = clampN(minHalf * Math.pow(2, Math.ceil(Math.log2(raw / minHalf) * 3 - 1e-9) / 3), minHalf, 200);
  const texel = (2 * half) / mapSize;
  // depth extent: every caster of the level must sit between the shadow camera's near and far planes
  let E = 60;
  if (level && Number.isFinite(level.radius)) { const c = level.center || focus; E = clampN(level.radius + Math.hypot(focus.x - c.x, focus.y - c.y, focus.z - c.z), 60, 6000); }
  E = Math.ceil((E + half) / 16) * 16; // casters at the box corners; stepped so a moving focus does not re-range the depth every frame
  const dist = Math.max(90, E + 10);
  const shadowNear = Math.max(0.5, dist - E - 10), shadowFar = dist + E + 10;
  // acne: ~1.2 texel of normal offset + 1.5 texel of depth bias (world-constant, converted to the 0..1 depth range)
  const normalBias = Math.max(0.02, texel * 1.2);
  const bias = -(texel * 1.5) / (shadowFar - shadowNear);
  return { half, texel, dist, shadowNear, shadowFar, normalBias, bias };
}
// near grows with the distance to what you look at (24-bit depth: resolution ~ z^2 / (near * 2^24)); far covers the level.
export function depthPolicy({ camDist = 10, level = null, camPos = null } = {}) {
  const near = clampN(camDist * 0.006, 0.1, 2.5);
  let far = 600;
  if (level && Number.isFinite(level.radius) && camPos) { const c = level.center; far = clampN(Math.hypot(camPos.x - c.x, camPos.y - c.y, camPos.z - c.z) + level.radius * 1.1 + 60, 600, 9000); }
  return { near, far };
}
// world-space depth resolution (m) of a 24-bit buffer at view distance z (used by the QA harnesses)
export const depthResolution = (z, near) => (z * z) / (near * 16777216);

const SKY_NIGHT = { night: 0.75, neon: 0.6, space: 0.45, nebula: 0.45, storm: 0.25, undersea: 0.2 };
export function createEnvironment(scene, renderer) {
  const group = new THREE.Group(); group.name = 'environment';
  scene.add(group);
  const prevBg = scene.background, prevFog = scene.fog;

  // ---- sky dome (follows the rendering camera) ----
  const skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, stars: { value: 0 }, time: shared.time,
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, discSize: { value: 16 },
    nebula: { value: 0 }, nebA: { value: new THREE.Color() }, nebB: { value: new THREE.Color() }, starsLow: { value: 0 }, flash: { value: 0 }, enc: { value: 0 } };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform float stars; uniform float time; uniform vec3 sunDir; uniform vec3 sunCol; uniform float discSize;
      uniform float nebula; uniform vec3 nebA; uniform vec3 nebB; uniform float starsLow; uniform float flash; uniform float enc;
      varying vec3 vDir;
      float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float vnoise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y), f.z); }
      float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 c = mix(horizon, mid, smoothstep(-0.02, 0.22, h));
        c = mix(c, top, smoothstep(0.2, 0.85, h));
        c = mix(c, horizon * 0.92, smoothstep(0.0, -0.25, h));
        // sun / moon disc with soft halo
        float sd = max(dot(d, normalize(sunDir)), 0.0);
        float disc = smoothstep(1.0 - discSize*0.00003 - 0.0004, 1.0 - discSize*0.00003, sd);
        c += sunCol * (pow(sd, 18.0) * 0.28 + pow(sd, 220.0) * 0.4);
        c = mix(c, sunCol, disc);
        if (nebula > 0.001) {
          float n1 = fbm(d * 2.2 + vec3(4.0 * sin(time * 0.001), 0.0, 0.0));
          float n2 = fbm(d * 3.7 + vec3(4.1, 1.3, 3.0 * sin(time * 0.001)));
          float band = exp(-pow(dot(d, normalize(vec3(0.3, 0.55, -0.78))) * 2.2, 2.0));
          float m1 = smoothstep(0.42, 0.85, n1) * (0.45 + band), m2 = smoothstep(0.5, 0.9, n2) * (0.35 + band * 0.8);
          c += (nebA * m1 + nebB * m2) * nebula * 0.9;
        }
        float sk = max(step(0.0, h), starsLow);
        if (stars > 0.0 && sk > 0.0) {
          vec3 q = d * 120.0; vec3 g = floor(q); float s = hash(g);
          float dd = length(fract(q) - 0.5);
          float tw = 0.6 + 0.4 * sin(time * 2.0 + s * 40.0);
          float thr = mix(0.993, 0.984, starsLow);
          float fade = mix(smoothstep(0.0, 0.3, h), 1.0, starsLow);
          if (s > thr) c += mix(vec3(1.0, 0.97, 0.9), vec3(0.75, 0.85, 1.0), fract(s * 91.0)) * stars * tw * smoothstep(0.25, 0.05, dd) * fade;
        }
        c += vec3(0.75, 0.8, 1.0) * flash * (0.35 + 0.65 * smoothstep(-0.1, 0.6, h));
        gl_FragColor = vec4(c, 1.0);
        if (enc > 0.5) gl_FragColor = linearToOutputTexel(gl_FragColor); // with a skybox: the same sky colours in every look and in the editor
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMat);
  dome.frustumCulled = false; dome.renderOrder = -1000; dome.name = 'skyDome';
  let viewCam = null; // the main rendering camera (render target null), captured for the adaptive near / far + shadow box
  dome.onBeforeRender = (r, s, cam) => { dome.position.copy(cam.position); dome.updateMatrixWorld(); if (cam.isPerspectiveCamera && !r.getRenderTarget?.()) viewCam = cam; };
  scene.add(dome);

  // ---- distant hills + clouds (decor ring, follows focus on XZ) ----
  const decor = new THREE.Group(); group.add(decor);
  const hillMatA = mat(0x7fcf8a, { fog: false, rim: false }).clone(); const hillMatB = hillMatA.clone();
  const r0 = (s) => { let x = s; return () => ((x = (x * 16807) % 2147483647) / 2147483647); };
  // R4-A: background decor is merged into few meshes (was ~200 separate meshes): one mesh per hill ring, one per cloud,
  // two per floating island, one for the neon skyline. Same shapes, same materials, same per-sky scaling.
  const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _bv = new THREE.Vector3(), _bs = new THREE.Vector3(), _be = new THREE.Euler();
  const bake = (geo, px, py, pz, ry, sx, sy, sz) => geo.clone().applyMatrix4(_bm.compose(_bv.set(px, py, pz), _bq.setFromEuler(_be.set(0, ry, 0)), _bs.set(sx, sy, sz)));
  const mergeInto = (parts, material) => { const g = mergeGeometries(parts); for (const p of parts) p.dispose(); return new THREE.Mesh(g, material); };
  const R = r0(42); const hills = [];
  { // hills grow from y = -10; each ring mesh sits there and is scaled in y by the sky's hill amount
    const hillGeo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), far = [], near = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + R() * 0.2; const isFar = i % 2 === 0;
      const dist = isFar ? 300 + R() * 40 : 230 + R() * 30;
      const rad = isFar ? 70 + R() * 50 : 40 + R() * 35;
      const hgt = isFar ? 30 + R() * 30 : 14 + R() * 16;
      (isFar ? far : near).push(bake(hillGeo, Math.cos(a) * dist, 0, Math.sin(a) * dist, -a, rad, hgt, rad * 0.7));
    }
    hillGeo.dispose();
    for (const [list, m] of [[far, hillMatA], [near, hillMatB]]) { const h = mergeInto(list, m); h.position.y = -10; h.name = 'hills'; hills.push(h); decor.add(h); }
  }
  const cloudMat = new THREE.MeshToonMaterial({ color: 0xffffff, fog: false, emissive: 0x404040 });
  cloudMat.gradientMap = mat(0xffffff).gradientMap;
  const clouds = [];
  const puffGeo = new THREE.IcosahedronGeometry(1, 3);
  for (let i = 0; i < 22; i++) {
    const c = new THREE.Group(); const n = 4 + Math.floor(R() * 4); const k0 = 4 + R() * 3;
    const puffs = [];
    for (let k = 0; k < n; k++) { const mid = 1 - Math.abs(k - (n - 1) / 2) / n; const s = k0 * (0.6 + mid * 0.8); puffs.push(bake(puffGeo, (k - (n - 1) / 2) * k0 * 1.1, s * 0.3, (R() - 0.5) * 4, 0, s, s * 0.75, s * 0.9)); }
    puffs.push(bake(puffGeo, 0, 0, 0, 0, n * k0 * 0.62, k0 * 0.35, k0 * 1.1));
    c.add(mergeInto(puffs, cloudMat));
    const a = R() * Math.PI * 2, d = 140 + R() * 120;
    c.position.set(Math.cos(a) * d, 28 + R() * 50, Math.sin(a) * d); c.lookAt(0, c.position.y, 0);
    c.userData.speed = 1 + R() * 2; decor.add(c); clouds.push(c);
  }
  puffGeo.dispose();
  // floating islands framing the play area (mid distance, fogged so they sit behind the level)
  const isleTop = new THREE.MeshToonMaterial({ color: 0x8fd18a, gradientMap: mat(0xffffff).gradientMap });
  const isleRock = new THREE.MeshToonMaterial({ color: 0xc79a6a, gradientMap: mat(0xffffff).gradientMap });
  const isleGeoRock = new THREE.ConeGeometry(1, 1.6, 7, 2); isleGeoRock.rotateX(Math.PI); isleGeoRock.translate(0, -0.8, 0);
  { const p = isleGeoRock.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < -0.1 && y > -1.5) { p.setX(i, p.getX(i) * (0.9 + 0.25 * Math.sin(i * 2.3))); p.setZ(i, p.getZ(i) * (0.9 + 0.25 * Math.cos(i * 1.7))); } } isleGeoRock.computeVertexNormals(); }
  const isleGeoTop = new THREE.CylinderGeometry(1.04, 1.0, 0.22, 14); isleGeoTop.translate(0, 0.02, 0);
  const isleTree = new THREE.ConeGeometry(0.12, 0.42, 6); isleTree.translate(0, 0.32, 0);
  const isles = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group(); const s = 5 + R() * 7;
    const tops = [isleGeoTop.clone()];
    const nt = 1 + Math.floor(R() * 4);
    for (let k = 0; k < nt; k++) { const a = R() * 6.3, d = R() * 0.6, ts = 0.7 + R() * 0.8; tops.push(bake(isleTree, Math.cos(a) * d, 0.05, Math.sin(a) * d, 0, ts, ts, ts)); }
    g.add(new THREE.Mesh(isleGeoRock, isleRock), mergeInto(tops, isleTop));
    const a = (i / 9) * Math.PI * 2 + R() * 0.4, d = 135 + R() * 60;
    g.position.set(Math.cos(a) * d, 14 + R() * 30, Math.sin(a) * d); g.scale.set(s, s * (0.8 + R() * 0.5), s); g.rotation.y = R() * 6;
    g.userData.y0 = g.position.y; g.userData.ph = R() * 6; g.userData.s0 = g.scale.clone(); g.userData.k = 1;
    decor.add(g); isles.push(g);
  }
  // far-below sea so the level floats over something
  const seaMat = new THREE.MeshBasicMaterial({ color: 0x4fb8e6, fog: false, toneMapped: false, side: THREE.DoubleSide, transparent: true, opacity: 1 });
  const sea = new THREE.Mesh(new THREE.CircleGeometry(420, 48).rotateX(-Math.PI / 2), seaMat); sea.position.y = -45; decor.add(sea);

  // ---- successor skybox (settings.skybox, src/skybox/**): replaces the hills, clouds, islands and sea above while a level has one ----
  const sbox = createSkybox(group, { time: shared.time }), sbU = sbox.uniforms; let sbOn = false, viewFar = 0, viewK = 0;

  // ---- S3 sky extras (space / nebula / neon / storm / undersea); all built once, faded by preset keys ----
  // ringed planet (sits on the sky, follows the camera focus)
  const planet = new THREE.Group(); planet.name = 'skyPlanet';
  const planetMat = new THREE.MeshToonMaterial({ color: 0xe08a4a, fog: false, gradientMap: mat(0xffffff).gradientMap });
  const planetGeo = new THREE.SphereGeometry(1, 32, 20);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffe0b0, fog: false, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const ringGeo = new THREE.RingGeometry(1.45, 2.25, 48);
  const pBody = new THREE.Mesh(planetGeo, planetMat); pBody.scale.setScalar(38);
  const pRing = new THREE.Mesh(ringGeo, ringMat); pRing.scale.setScalar(38); pRing.rotation.set(-1.15, 0.35, 0.2);
  const moonMesh = new THREE.Mesh(planetGeo, planetMat); moonMesh.scale.setScalar(7); moonMesh.position.set(70, 30, 20);
  planet.add(pBody, pRing, moonMesh); planet.visible = false; group.add(planet);
  const planetDir = new THREE.Vector3(-0.55, 0.42, -0.72).normalize();
  // neon skyline ring with lit windows (one 64x64 canvas texture)
  const cityTex = (() => {
    if (typeof document === 'undefined') return null;
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
    g.fillStyle = '#0b0716'; g.fillRect(0, 0, 64, 64);
    for (let y = 2; y < 64; y += 8) for (let x = 2; x < 64; x += 8) { const r = (x * 7 + y * 13) % 11; if (r < 6) { g.fillStyle = r < 2 ? '#ffffff' : r < 4 ? '#bfbfbf' : '#7a7a7a'; g.fillRect(x, y, 4, 5); } }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 5); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const cityMat = new THREE.MeshBasicMaterial({ color: 0x5ff0ff, map: cityTex, fog: false, toneMapped: false });
  const cityGeo = new THREE.BoxGeometry(1, 1, 1); cityGeo.translate(0, 0.5, 0);
  const city = new THREE.Group(); city.visible = false; city.position.y = -45; decor.add(city); // rooted on the dark sea plane (y -45), not floating
  { const blocks = [];
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * Math.PI * 2 + R() * 0.08, d = 215 + R() * 45;
      const w = 12 + R() * 16, hgt = 63 + R() * 80;
      blocks.push(bake(cityGeo, Math.cos(a) * d, 0, Math.sin(a) * d, -a, w, hgt, w * (0.6 + R() * 0.6)));
    }
    city.add(mergeInto(blocks, cityMat)); }
  // rain streaks + floating motes: static seeds, wrapped around the focus in the vertex shader (no per-frame CPU work)
  installSoftFog(); installShadowShading();
  const pU = { focus: { value: new THREE.Vector3() }, time: shared.time, amount: { value: 0 }, col: { value: new THREE.Color() }, wind: { value: new THREE.Vector3(3, 0, 1.2) }, drift: { value: new THREE.Vector4() }, dotK: { value: 1 } }; // dotK: point sizes are in target pixels, so a coarser target needs smaller ones
  // drift: how far the wind has carried rain (xy) and snow (zw), added up frame by frame. Wind x uptime in the shader would fling every
  // drop sideways whenever the wind changes, further the longer the page has been open.
  const RAIN_N = 900, BOX = 56, BOXH = 36;
  const rainGeo = new THREE.BufferGeometry();
  { const pos = new Float32Array(RAIN_N * 6), end = new Float32Array(RAIN_N * 2); for (let i = 0; i < RAIN_N; i++) { const x = R() * BOX, y = R() * BOXH, z = R() * BOX; pos.set([x, y, z, x, y, z], i * 6); end[i * 2] = 0; end[i * 2 + 1] = 1; } rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); rainGeo.setAttribute('end', new THREE.BufferAttribute(end, 1)); }
  const wrapGLSL = `uniform vec3 focus; uniform float time; uniform float amount; attribute float end;
    vec3 wrapP(vec3 p, vec3 drift){ p += drift; vec3 b = vec3(${BOX}.0, ${BOXH}.0, ${BOX}.0); vec3 o = focus - b * vec3(0.5, 0.35, 0.5); return o + mod(p - o, b); }`;
  const rainMat = new THREE.ShaderMaterial({ uniforms: { ...pU, amount: { value: 0 }, col: { value: new THREE.Color(0xb8c8dc) } }, transparent: true, depthWrite: false, fog: false,
    vertexShader: wrapGLSL + `uniform vec3 wind; uniform vec4 drift; varying float vA; void main(){ vec3 p = wrapP(position, vec3(drift.x, -time * 26.0, drift.y)); p += vec3(wind.x * 0.03, 0.9, wind.z * 0.03) * end; vA = end;
      vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; vA = (1.0 - smoothstep(20.0, 34.0, -mv.z)) * mix(0.35, 0.9, end); }`,
    fragmentShader: `uniform float amount; uniform vec3 col; varying float vA; void main(){ gl_FragColor = vec4(col, vA * amount * 0.55); }` });
  rainMat.uniforms.focus = pU.focus;
  const rain = new THREE.LineSegments(rainGeo, rainMat); rain.frustumCulled = false; rain.visible = false; group.add(rain);
  const MOTE_N = 420; const moteGeo = new THREE.BufferGeometry();
  { const pos = new Float32Array(MOTE_N * 3), end = new Float32Array(MOTE_N); for (let i = 0; i < MOTE_N; i++) { pos.set([R() * BOX, R() * BOXH, R() * BOX], i * 3); end[i] = R(); } moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); moteGeo.setAttribute('end', new THREE.BufferAttribute(end, 1)); }
  const moteMat = new THREE.ShaderMaterial({ uniforms: { focus: pU.focus, time: shared.time, dotK: pU.dotK, amount: { value: 0 }, col: { value: new THREE.Color(0xffffff) } }, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    vertexShader: wrapGLSL + `uniform float dotK; varying float vA; void main(){ float s = end; vec3 p = wrapP(position, vec3(sin(time * 0.3 + s * 6.0) * 1.5, time * (0.25 + s * 0.5), cos(time * 0.25 + s * 5.0) * 1.5));
      vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = dotK * (2.0 + s * 4.0) * 60.0 / max(1.0, -mv.z) * (0.6 + 0.4 * sin(time * 2.0 + s * 30.0));
      vA = 1.0 - smoothstep(18.0, 30.0, -mv.z); }`,
    fragmentShader: `uniform float amount; uniform vec3 col; varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(q)); gl_FragColor = vec4(col, a * vA * amount * 0.8); }` });
  const motes = new THREE.Points(moteGeo, moteMat); motes.frustumCulled = false; motes.visible = false; group.add(motes);
  // W3 snow: soft round flakes drifting with the wind and swaying (wrapped around the focus in the shader, no CPU work)
  const SNOW_N = 1400; const snowGeo = new THREE.BufferGeometry();
  { const pos = new Float32Array(SNOW_N * 3), end = new Float32Array(SNOW_N); for (let i = 0; i < SNOW_N; i++) { pos.set([R() * BOX, R() * BOXH, R() * BOX], i * 3); end[i] = R(); } snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); snowGeo.setAttribute('end', new THREE.BufferAttribute(end, 1)); }
  const snowMat = new THREE.ShaderMaterial({ uniforms: { focus: pU.focus, time: shared.time, amount: { value: 0 }, drift: pU.drift, dotK: pU.dotK, col: { value: new THREE.Color(0xffffff) } }, transparent: true, depthWrite: false, fog: false,
    vertexShader: wrapGLSL + `uniform vec4 drift; uniform float dotK; varying float vA; void main(){ float s = end; float fall = 1.6 + s * 1.4;
      vec3 p = wrapP(position, vec3(drift.z + sin(time * (0.7 + s) + s * 20.0) * 0.8, -time * fall, drift.w + cos(time * (0.6 + s) + s * 13.0) * 0.8));
      vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.0, dotK * clamp((1.6 + s * 2.6) * 42.0 / max(1.0, -mv.z), 1.5, 14.0));
      vA = (1.0 - smoothstep(16.0, 30.0, -mv.z)) * smoothstep(0.8, 3.0, -mv.z); }`,
    fragmentShader: `uniform float amount; uniform vec3 col; varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; float a = 1.0 - smoothstep(0.15, 0.5, length(q)); gl_FragColor = vec4(col, a * vA * min(1.0, amount) * 0.9); }` });
  const snow = new THREE.Points(snowGeo, snowMat); snow.frustumCulled = false; snow.visible = false; snow.renderOrder = 2; group.add(snow);
  // undersea light shafts (additive open cylinders that sway)
  const shaftMat = new THREE.MeshBasicMaterial({ color: 0xd8ffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const shaftGeo = new THREE.CylinderGeometry(1.2, 3.2, 1, 10, 1, true); shaftGeo.translate(0, -0.5, 0);
  const shafts = new THREE.Group(); shafts.visible = false; group.add(shafts);
  for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(shaftGeo, shaftMat); const a = R() * 6.28, d = 6 + R() * 26; m.position.set(Math.cos(a) * d, 46, Math.sin(a) * d); m.scale.set(1 + R(), 70, 1 + R()); m.rotation.z = 0.15; m.userData.ph = R() * 6; shafts.add(m); }
  let flash = 0, flashT = 4, flash2 = -1, flashLit = 0;

  // ---- lights ----
  const hemi = new THREE.HemisphereLight(0xcfeaff, 0xb39a7a, 1.2); // successor: warm neutral bounce from below (green turned undersides olive)
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.035; sun.shadow.radius = 3;
  if ('intensity' in sun.shadow) sun.shadow.intensity = 0.82; // soft-ish toon shadows (never pitch black)
  let shadowHalf = 28, shadowMin = 14, shadowDist = 90;
  const fit = { half: 28, texel: 56 / SHADOW_MAP, normalBias: 0.035, bias: -0.0005, shadowNear: 1, shadowFar: 220, near: 0.1, far: 600, camDist: 10, level: null };
  const applyShadow = (P) => {
    const c = sun.shadow.camera; shadowHalf = P.half; shadowDist = P.dist;
    if (c.right !== P.half || Math.abs(c.near - P.shadowNear) > 0.25 || Math.abs(c.far - P.shadowFar) > 0.5) { c.left = c.bottom = -P.half; c.right = c.top = P.half; c.near = P.shadowNear; c.far = P.shadowFar; c.updateProjectionMatrix(); }
    sun.shadow.normalBias = P.normalBias; sun.shadow.bias = P.bias;
    Object.assign(fit, { half: P.half, texel: P.texel, normalBias: P.normalBias, bias: P.bias, shadowNear: P.shadowNear, shadowFar: P.shadowFar });
  };
  const setShadowRange = (half) => { shadowMin = Math.max(4, +half || 28); applyShadow(shadowPolicy({ camDist: fit.camDist, minHalf: shadowMin, level: fit.level, focus: { x: 0, y: 0, z: 0 } })); };
  setShadowRange(14);
  // level bounds: measured from the scene (~1 Hz, cheap: cached geometry bounding spheres) unless given by fitLevel()
  const _lb = new THREE.Box3(), _ls = new THREE.Sphere(), _lv = new THREE.Vector3();
  let levelFixed = null, levelScanT = 0;
  const scanLevel = () => {
    _lb.makeEmpty(); let n = 0;
    const walk = (o) => {
      if (!o.visible || o === group || o === dome || n > 40000) return;
      const om = o.material; const omv = Array.isArray(om) ? om[0] : om;
      if (o.isMesh && o.geometry && omv && omv.visible !== false && omv.colorWrite !== false && !(omv.transparent && omv.opacity < 0.3)) {
        const g = o.geometry; if (!g.boundingSphere) { try { g.computeBoundingSphere(); } catch (e) {} }
        const bs = g.boundingSphere;
        if (bs && Number.isFinite(bs.radius)) { _ls.copy(bs).applyMatrix4(o.matrixWorld); if (_ls.radius < 6000 && Number.isFinite(_ls.center.x)) { _lb.expandByPoint(_lv.copy(_ls.center).addScalar(_ls.radius)); _lb.expandByPoint(_lv.copy(_ls.center).addScalar(-_ls.radius)); n++; } }
      }
      for (const c of o.children) walk(c);
    };
    for (const c of scene.children) walk(c);
    if (_lb.isEmpty()) return null;
    const ctr = _lb.getCenter(new THREE.Vector3());
    return { center: { x: ctr.x, y: ctr.y, z: ctr.z }, radius: Math.max(10, _lb.getSize(_lv).length() / 2), top: _lb.max.y, bottom: _lb.min.y };
  };
  // A big planet near the focus: a wider box, on a map with twice the texels, so shadows are as sharp as before and none is cut off
  let bigs = [], wideT = 0, reach = 0;
  const fitReach = (focus, dt) => {
    const want = bigs.length && renderer?.shadowMap?.type !== THREE.PCFShadowMap ? shadowReach(bigs, focus, cur.sunDir) : 0; // not on the low shadow setting
    if (want > shadowMin * 2) { reach = Math.max(reach, want); wideT = 3; } else if ((wideT -= dt) <= 0) reach = 0; // stays a little, so that it doesn't flip while Lad walks along the limit
    const size = reach ? SHADOW_MAP * 2 : SHADOW_MAP, sh = sun.shadow;
    if (sh.mapSize.x !== size) { sh.mapSize.set(size, size); sh.map?.dispose(); sh.map = null; }
  };
  const fitView = (focus, dt) => {
    if (!levelFixed) { levelScanT -= dt; if (levelScanT <= 0 || !fit.level) { levelScanT = 1; fit.level = scanLevel() || fit.level; } } else fit.level = levelFixed;
    const cam = viewCam; fit.camDist = cam ? Math.max(1, cam.position.distanceTo(focus)) : fit.camDist;
    fitReach(focus, dt);
    applyShadow(shadowPolicy({ camDist: fit.camDist, minHalf: shadowMin, focus, level: fit.level, reach, mapSize: sun.shadow.mapSize.x }));
    if (cam) {
      const D = depthPolicy({ camDist: fit.camDist, level: fit.level, camPos: cam.position });
      if (viewFar) D.far = Math.max(D.far, viewFar);
      if (sbOn) D.far = Math.max(D.far, cam.position.distanceTo(sbox.group.position) + 500); // the far side of the skybox ring
      if (Math.abs(cam.near - D.near) > D.near * 0.05 || Math.abs(cam.far - D.far) > D.far * 0.05) { cam.near = D.near; cam.far = D.far; cam.updateProjectionMatrix(); }
      fit.near = cam.near; fit.far = cam.far;
    }
  };
  scene.add(hemi, sun, sun.target);

  scene.fog = new THREE.Fog(0xbfe6ff, 70, 300);
  scene.background = new THREE.Color(0xbfe6ff);

  // ---- sky blending ----
  const cur = {}; const target = {};
  // W3 clock keyframes (pre-loaded) and the weather overlay (current + target, eased)
  const KF = { night: {}, dawn: {}, day: {}, sunset: {} };
  const clockKeys = ['top', 'mid', 'horizon', 'fog', 'sun', 'hemiSky', 'hemiGround', 'hillA', 'hillB', 'cloud', 'sunDisc', 'sea', 'isle', 'isleRock', 'sbTint', 'sbShade', 'sbTop', 'sbMid', 'sbHorizon'];
  const clockNums = ['fogNear', 'fogFar', 'sunI', 'hemiI', 'stars', 'discSize', 'sbHaze'];
  const CLOCK_TRACK = [[0, 'night'], [4.6, 'night'], [6, 'dawn'], [7.8, 'day'], [16.2, 'day'], [18, 'sunset'], [19.4, 'night'], [24, 'night']];
  const NIGHT_K = { night: 1, dawn: 0.3, day: 0, sunset: 0.25 };
  let clockH = null, nightK = 0, wdirty = false, under = 0; const UW = new THREE.Color(0x1a7a9a);
  const W0 = () => ({ rain: 0, snow: 0, fog: 0, overcast: 0, lightning: 0, wx: 0, wz: 0 });
  const wcur = W0(), wtgt = W0();
  const _grey = new THREE.Color(), _tc = new THREE.Color();
  const colorKeys = ['top', 'mid', 'horizon', 'fog', 'sun', 'hemiSky', 'hemiGround', 'hillA', 'hillB', 'cloud', 'sunDisc', 'sea', 'isle', 'isleRock', 'nebA', 'nebB', 'planetCol', 'cityCol', 'moteCol', 'rainCol', 'sbTint', 'sbShade', 'sbTop', 'sbMid', 'sbHorizon'];
  const numKeys = ['fogNear', 'fogFar', 'sunI', 'hemiI', 'stars', 'discSize', 'clouds', 'seaVis', 'hills', 'isles', 'rain', 'motes', 'nebula', 'planet', 'city', 'shafts', 'caustic', 'lightning', 'starsLow', 'seaY', 'sbHaze'];
  const load = (dst, p) => { const T = TONES.get(p) || {}; for (const k of colorKeys) { dst[k] = dst[k] || new THREE.Color(); dst[k].set(p[k] ?? DECOR[k] ?? T[k] ?? 0); } for (const k of numKeys) dst[k] = p[k] ?? DECOR[k] ?? T[k]; dst.sunDir = (dst.sunDir || new THREE.Vector3()).set(...p.sunDir).normalize(); dst.grade = (dst.grade || new THREE.Vector4()).set(...p.grade); };
  load(cur, PRESETS.day); load(target, PRESETS.day);
  for (const k in KF) load(KF[k], PRESETS[k]);
  for (const k of ['sun', 'hemiSky', 'hemiGround', 'fog']) KF.sunset[k].lerp(KF.day[k], 0.3); // a gentler dusk for the cycle (ground keeps its colours)
  const clockBlend = () => { // overwrite the atmosphere keys of cur from the keyframe track at clockH
    const h = ((clockH % 24) + 24) % 24; let i = 0; while (i < CLOCK_TRACK.length - 2 && h >= CLOCK_TRACK[i + 1][0]) i++;
    const [h0, a] = CLOCK_TRACK[i], [h1, b] = CLOCK_TRACK[i + 1]; let f = h1 > h0 ? (h - h0) / (h1 - h0) : 0; f = f * f * (3 - 2 * f);
    const A = KF[a], B = KF[b];
    for (const k of clockKeys) cur[k].copy(A[k]).lerp(B[k], f);
    for (const k of clockNums) cur[k] = A[k] + (B[k] - A[k]) * f;
    cur.grade.copy(A.grade).lerp(B.grade, f);
    nightK = NIGHT_K[a] + (NIGHT_K[b] - NIGHT_K[a]) * f;
    const day = h >= 5.2 && h < 18.8; const th = day ? ((h - 6) / 12) * Math.PI : ((((h - 18) % 24) + 24) % 24 / 12) * Math.PI;
    cur.sunDir.set(Math.cos(th) * 0.85, Math.max(0.3, Math.sin(th)), 0.32 + 0.1 * Math.sin(th)).normalize();
    if (!day) cur.discSize = 12; // the moon
  };
  // clouds (children of decor, which follows the focus) fade out near the focus so they never hide the level from above
  let cloudK = 1;
  const fadeClouds = () => { if (sbOn) { for (const c of clouds) c.visible = false; return; } for (const c of clouds) { const rr = Math.hypot(c.position.x, c.position.z), kk = Math.min(1, Math.max(0, (rr - 110) / 40)) * cloudK; c.visible = kk > 0.02; c.scale.setScalar(Math.max(0.001, kk)); } };
  let blend = 1;
  const apply = () => {
    skyU.stars.value = cur.stars; skyU.sunDir.value.copy(cur.sunDir); skyU.sunCol.value.copy(cur.sunDisc); skyU.discSize.value = cur.discSize;
    sun.color.copy(cur.sun); hemi.color.copy(cur.hemiSky); hemi.groundColor.copy(cur.hemiGround);
    frameApply();
    // S3 extras
    skyU.nebula.value = cur.nebula; skyU.nebA.value.copy(cur.nebA); skyU.nebB.value.copy(cur.nebB); skyU.starsLow.value = cur.starsLow;
    cloudK = Math.max(0, cur.clouds); fadeClouds();
    const hk = Math.max(0, cur.hills); for (const m of hills) { m.visible = hk > 0.02; m.scale.y = Math.max(0.001, hk); }
    const ik = Math.max(0, cur.isles); for (const g of isles) { g.visible = ik > 0.02; g.scale.copy(g.userData.s0).multiplyScalar(Math.max(0.001, ik)); }
    sea.visible = cur.seaVis > 0.02; seaMat.opacity = Math.min(1, cur.seaVis); sea.position.y = cur.seaY;
    planet.visible = cur.planet > 0.02; planet.scale.setScalar(Math.max(0.001, cur.planet)); planetMat.color.copy(cur.planetCol); ringMat.opacity = 0.55 * Math.min(1, cur.planet);
    city.visible = cur.city > 0.02; city.scale.y = Math.max(0.001, cur.city); cityMat.color.copy(cur.cityCol);
    if (sbOn) { // the skybox stands in for all of this; the water surface overhead (undersea) stays
      for (const m of hills) m.visible = false; for (const g of isles) g.visible = false; city.visible = false; sea.visible = sea.visible && cur.seaY > 0;
    }
    rainMat.uniforms.col.value.copy(cur.rainCol);
    motes.visible = cur.motes > 0.02; moteMat.uniforms.amount.value = cur.motes; moteMat.uniforms.col.value.copy(cur.moteCol);
    shafts.visible = cur.shafts > 0.02; shaftMat.opacity = 0.07 * cur.shafts;
  };
  // per-frame: everything the weather overlay modulates (fog, light, sky tint, clouds, rain / snow amounts)
  function frameApply() {
    const oc = Math.min(1, wcur.overcast + wcur.rain * 0.35 + wcur.snow * 0.25), fg = wcur.fog;
    const db = 1 - 0.78 * nightK; // overcast greys follow the time of day
    // fog colour: storm grey (overcast) or pale mist (fog)
    _tc.setRGB(0.42 * db, 0.46 * db, 0.52 * db); _grey.setRGB(0.78 * db, 0.8 * db, 0.84 * db);
    scene.fog.color.copy(cur.fog).lerp(_tc, oc * 0.75).lerp(_grey, fg * 0.75); scene.background.copy(scene.fog.color);
    scene.fog.near = Math.max(2, cur.fogNear * (1 - 0.97 * fg) * (1 - 0.45 * oc)); scene.fog.far = Math.max(scene.fog.near + 25, cur.fogFar * (1 - 0.9 * fg) * (1 - 0.3 * oc));
    _tc.setRGB(0.2 * db, 0.23 * db, 0.28 * db); skyU.top.value.copy(sbOn ? cur.sbTop : cur.top).lerp(_tc, oc * 0.85).lerp(_grey, fg * 0.5);
    _tc.setRGB(0.3 * db, 0.33 * db, 0.39 * db); skyU.mid.value.copy(sbOn ? cur.sbMid : cur.mid).lerp(_tc, oc * 0.85).lerp(_grey, fg * 0.7);
    if (under) { scene.fog.color.lerp(_tc.copy(UW).multiplyScalar(db), 0.85); scene.background.copy(scene.fog.color); scene.fog.near = 0.5; scene.fog.far = Math.min(scene.fog.far, 38); }
    skyU.horizon.value.copy(sbOn ? cur.sbHorizon : cur.horizon).lerp(scene.fog.color, Math.max(oc, fg) * 0.85);
    skyU.stars.value = cur.stars * (1 - oc);
    if (viewK) { scene.fog.near += (viewFar - scene.fog.near) * viewK * viewK; scene.fog.far += (viewFar * 2 - scene.fog.far) * viewK * viewK; }
    toneSkybox(oc, fg, db);
    _tc.setRGB(0.36 * db, 0.39 * db, 0.45 * db); cloudMat.color.copy(cur.cloud).lerp(_tc, oc * 0.8); cloudMat.emissive.copy(cloudMat.color).multiplyScalar(0.25);
    hillMatA.color.copy(cur.hillA).multiplyScalar(1 - 0.35 * oc).lerp(scene.fog.color, fg * 0.85); hillMatB.color.copy(cur.hillB).multiplyScalar(1 - 0.35 * oc).lerp(scene.fog.color, fg * 0.8);
    cloudMat.color.lerp(scene.fog.color, fg * 0.6); isleTop.color.copy(cur.isle).lerp(scene.fog.color, fg * 0.85); isleRock.color.copy(cur.isleRock).lerp(scene.fog.color, fg * 0.85); seaMat.color.copy(cur.sea).lerp(scene.fog.color, Math.max(fg, oc * 0.5) * 0.85);
    shared.grade.value.copy(cur.grade); shared.grade.value.w = Math.min(0.8, cur.grade.w + oc * 0.3 + fg * 0.12);
    shared.grade.value.x *= 1 - 0.1 * oc; shared.grade.value.y *= 1 - 0.07 * oc;
    const rn = Math.max(cur.rain, wcur.rain); rain.visible = rn > 0.02 && !under; rainMat.uniforms.amount.value = rn;
    snow.visible = wcur.snow > 0.02 && !under; snowMat.uniforms.amount.value = wcur.snow;
    pU.wind.value.set(wcur.wx + 3 * (1 - Math.min(1, Math.abs(wcur.wx) + Math.abs(wcur.wz))), 0, wcur.wz + 1.2 * (1 - Math.min(1, Math.abs(wcur.wx) + Math.abs(wcur.wz))));
    shared.night.value = nightK; shared.wet.value = Math.min(1, wcur.rain * 1.2);
    lightK.sun = 1 - 0.68 * oc - 0.3 * fg; lightK.hemi = 1 - 0.3 * oc + 0.05 * fg;
  }
  // light, night, haze and weather for the skybox, from the same blended values as everything else
  function toneSkybox(oc, fg, db) {
    skyU.enc.value = sbOn ? 1 : 0; if (!sbOn) return;
    sbU.uTint.value.copy(cur.sbTint).multiplyScalar(1 - 0.3 * oc); sbU.uShade.value.copy(cur.sbShade); sbU.uHaze.value.copy(skyU.horizon.value); sbU.uSun.value.copy(cur.sunDir);
    sbU.uNight.value = Math.max(nightK > 0.4 ? Math.min(1, (nightK - 0.4) * 2.5) : 0, under ? 0.6 : 0); sbU.uOver.value = Math.min(1, Math.max(oc, fg * 0.6, cur.rain * 0.7)) * db; sbU.uClouds.value = sbox.own || cur.clouds > 0.02 ? 1 : 0;
    sbU.uHazeK.value = cur.sbHaze * (1 + 0.35 * oc + 1.1 * fg + under); if (viewK) sbU.uHazeK.value += (0.25 + 0.3 * fg - sbU.uHazeK.value) * viewK;
  }
  const lightK = { sun: 1, hemi: 1 };
  apply();

  const focusV = new THREE.Vector3();
  const _sx = new THREE.Vector3(), _sy = new THREE.Vector3(), _sz = new THREE.Vector3(), _st = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  const env = {
    sky: 'day', sun, hemi, group, presets: PRESETS, setShadowRange,
    // successor scenery: the level's settings.skybox, or null / undefined for the old hills, islands, clouds and sea
    setDotScale(k) { pU.dotK.value = k; }, // pixel look: 1 / size of one enlarged pixel
    setSkybox(spec) { sbox.set(spec); const on = !!sbox.spec; if (on !== sbOn) { sbOn = on; apply(); } else if (on) wdirty = true; return on; },
    skybox: sbox,
    // both parts of a level's sky in one call: colours and scenery
    setLevelSky(settings, instant = false) { env.setSky(settings?.sky, instant); env.setSkybox(settings?.skybox); },
    // The skybox editor. far > 0: draw this far and hold the scenery where it is (it stops following the view); k 0..1 clears fog and
    // haze, for looking at the whole ring from outside. 0 = normal again.
    setOverview(far = 0, k = 1) { viewFar = Math.max(0, +far || 0); viewK = viewFar ? Math.min(1, Math.max(0, k)) : 0; apply(); },
    // V2-11: level bounds for the shadow / depth fit (Box3, {min, max}, or null = measure the scene ~1 Hz)
    setBigCasters(list) { bigs = list || []; }, // see bigCasters.js
    fitLevel(b) {
      if (!b) { levelFixed = null; levelScanT = 0; return; }
      const mn = b.min, mx = b.max; if (!mn || !mx) return;
      levelFixed = { center: { x: (mn.x + mx.x) / 2, y: (mn.y + mx.y) / 2, z: (mn.z + mx.z) / 2 }, radius: Math.max(10, Math.hypot(mx.x - mn.x, mx.y - mn.y, mx.z - mn.z) / 2), top: mx.y, bottom: mn.y };
    },
    fitInfo() { return { ...fit, level: fit.level && { ...fit.level } }; },
    // W3 clock: hours (0..24) or null (= the level's sky preset as-is)
    setClock(h) {
      if (h == null || !Number.isFinite(+h)) { if (clockH != null) { clockH = null; env.setSky(env.sky); } return; }
      clockH = +h; clockBlend(); apply();
    },
    clockInfo() { return { hours: clockH, night: nightK }; },
    // W3 weather overlay (eased); null clears
    setWeather(w) {
      const t = W0(); if (w) { t.rain = +w.rain || 0; t.snow = +w.snow || 0; t.fog = +w.fog || 0; t.overcast = +w.overcast || 0; t.lightning = +w.lightning || 0; if (Array.isArray(w.wind)) { t.wx = +w.wind[0] || 0; t.wz = +w.wind[1] || 0; } }
      Object.assign(wtgt, t); if (w && w.instant) Object.assign(wcur, t); wdirty = true;
    },
    // camera below a water surface: teal murk (World / tide system calls this)
    setUnderwater(on) { on = on ? 1 : 0; if (on !== under) { under = on; wdirty = true; } },
    flash(k = 1) { flash = Math.max(flash, k); flashLit = 1; },
    setRoom(r){
      const colour=r?.inside&&/^#[a-f0-9]{6}$/i.test(r.colour)?r.colour:r?.inside?'#181b32':null;
      if(colour===env.interior)return;
      env.interior=colour;group.visible=dome.visible=!colour;
      if(!colour)apply();
    },
    setSky(name, instant = false) {
      const p = PRESETS[name] || PRESETS.day; env.sky = PRESETS[name] ? name : 'day';
      if (clockH == null) nightK = SKY_NIGHT[env.sky] ?? 0;
      load(target, p); blend = instant ? 1 : 0;
      if (instant) { load(cur, p); apply(); }
    },
    // pace: how fast the world moves (World.pace): water, grass, clouds, rain and lightning take it, blends and the shadow box do not
    update(dt = 0, focus, pace = 1) {
      dt = Math.min(dt || 0, 0.1); const slow = dt * pace;
      // Wraps after 1 h 45 min: a 32-bit shader number counts coarser steps the larger it gets, so rain, snow and water would start to
      // jerk after a night. Every sin(time * rate) with a rate in thousandths meets itself again at 2000 pi.
      shared.time.value = (shared.time.value + slow) % (2000 * Math.PI);
      { const w = pU.wind.value, d = pU.drift.value; d.set((d.x + w.x * slow) % BOX, (d.y + w.z * slow) % BOX, (d.z + w.x * 0.7 * slow) % BOX, (d.w + w.z * 0.7 * slow) % BOX); }
      if (focus) focusV.copy(focus);
      let dirty = false;
      if (blend < 1) {
        blend = Math.min(1, blend + dt * 1.5); const t = 1 - Math.pow(1 - blend, 2);
        for (const k of colorKeys) cur[k].lerp(target[k], t);
        for (const k of numKeys) cur[k] += (target[k] - cur[k]) * t;
        cur.sunDir.lerp(target.sunDir, t).normalize(); cur.grade.lerp(target.grade, t);
        if (blend >= 1) load(cur, PRESETS[env.sky]);
        dirty = true;
      }
      if (clockH != null) { clockBlend(); dirty = true; }
      // ease the weather overlay (~2.5 s)
      const wk = 1 - Math.exp(-dt * 0.9); let wmove = false;
      for (const k in wtgt) { const d = wtgt[k] - wcur[k]; if (d > 1e-4 || d < -1e-4) { wcur[k] += d * wk; wmove = true; } }
      if (dirty) apply(); else if (wmove || wdirty) frameApply(); wdirty = false;
      if (!viewFar) decor.position.set(focusV.x, 0, focusV.z);
      if (sbOn) { if (!viewFar) sbox.group.position.set(focusV.x, 0, focusV.z); sbU.uCenter.value.copy(sbox.group.position); }
      // S3 dynamic sky effects
      const tt0 = shared.time.value;
      pU.focus.value.copy(focusV);
      if (planet.visible) planet.position.set(focusV.x + planetDir.x * 300, focusV.y * 0.3 + planetDir.y * 300, focusV.z + planetDir.z * 300), planet.rotation.y = tt0 * 0.01;
      const lt = Math.max(cur.lightning, wcur.lightning);
      if (lt > 0.5 && dt > 0) {
        flashT -= slow;
        if (flashT <= 0) { flash = 1; flash2 = 0.12 + Math.random() * 0.1; flashT = 3.5 + Math.random() * 6; try { sfx.play('explode', { volume: 0.35, pitch: 0.35 }); } catch (e) {} }
        if (flash2 > 0) { flash2 -= dt; if (flash2 <= 0) flash = 0.8; }
      }
      flash = Math.max(0, flash - dt * 5);
      const fl = flash * Math.max(Math.min(1, lt), flashLit); if (flash <= 0) flashLit = 0;
      skyU.flash.value = fl;
      const caus = cur.caustic > 0.01 ? 1 + cur.caustic * (0.12 * Math.sin(tt0 * 2.3) + 0.08 * Math.sin(tt0 * 3.7 + 1.3)) : 1;
      sun.intensity = cur.sunI * lightK.sun * caus + fl * 2.5; hemi.intensity = cur.hemiI * lightK.hemi + fl * 1.6;
      if ('intensity' in sun.shadow) sun.shadow.intensity = 0.82 * Math.min(1, lightK.sun + 0.2) * (1 - 0.35 * nightK);
      if (shafts.visible) { shafts.position.set(focusV.x, focusV.y, focusV.z); for (const m of shafts.children) { m.rotation.z = 0.12 + Math.sin(tt0 * 0.4 + m.userData.ph) * 0.08; m.rotation.x = Math.cos(tt0 * 0.33 + m.userData.ph) * 0.06; } shaftMat.opacity = 0.07 * cur.shafts * (0.75 + 0.25 * Math.sin(tt0 * 0.9)); }
      for (const c of clouds) { c.position.x += (c.userData.speed + wcur.wx * 0.8) * slow; c.position.z += wcur.wz * 0.8 * slow; if (c.position.x > 260) c.position.x -= 520; else if (c.position.x < -260) c.position.x += 520; if (c.position.z > 260) c.position.z -= 520; else if (c.position.z < -260) c.position.z += 520; }
      fadeClouds();
      const tt = shared.time.value; for (const g of isles) g.position.y = g.userData.y0 + Math.sin(tt * 0.3 + g.userData.ph) * 1.2;
      // V2-11: fit shadow box / biases / camera depth range to the view and the level, then snap the shadow camera to its
      // texel grid in LIGHT space (right / up axes of the shadow camera), so moving the focus never makes shadow edges crawl
      fitView(focusV, dt);
      const texel = (shadowHalf * 2) / sun.shadow.mapSize.x;
      _sz.copy(cur.sunDir).negate(); _sx.crossVectors(_up, _sz); if (_sx.lengthSq() < 1e-6) _sx.set(1, 0, 0); _sx.normalize(); _sy.crossVectors(_sz, _sx);
      const lx = focusV.dot(_sx), ly = focusV.dot(_sy);
      _st.copy(focusV).addScaledVector(_sx, Math.round(lx / texel) * texel - lx).addScaledVector(_sy, Math.round(ly / texel) * texel - ly);
      sun.target.position.copy(_st);
      sun.position.copy(_st).addScaledVector(cur.sunDir, shadowDist);
      // night sky: keep a shadow-casting light, but from the moon direction (already in preset)
      try { sfx.setListener?.(focusV); } catch (e) {}
    },
    dispose() {
      sbox.dispose(); scene.remove(group); scene.remove(dome);
      dome.geometry.dispose(); skyMat.dispose();
      planetMat.dispose(); planetGeo.dispose(); ringMat.dispose(); ringGeo.dispose(); cityMat.dispose(); cityTex?.dispose(); cityGeo.dispose();
      rainGeo.dispose(); rainMat.dispose(); snowGeo.dispose(); snowMat.dispose(); shared.night.value = 0; shared.wet.value = 0; moteGeo.dispose(); moteMat.dispose(); shaftMat.dispose(); shaftGeo.dispose(); hillMatA.dispose(); hillMatB.dispose(); cloudMat.dispose(); seaMat.dispose(); isleTop.dispose(); isleRock.dispose(); isleGeoRock.dispose(); isleGeoTop.dispose(); isleTree.dispose();
      decor.traverse((o) => { if (o.isMesh && !o.geometry.disposed) o.geometry.dispose(); });
      sun.shadow.map?.dispose?.();
      scene.remove(hemi,sun,sun.target);
      scene.background = prevBg ?? null; scene.fog = prevFog ?? null;
    },
  };
  return env;
}

