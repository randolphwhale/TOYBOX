// The spell scroll, all paper: one S of old parchment. Its top curls forward into a loop and its bottom curls back into another. The rune is drawn on it flat, in ink
// of one colour, with a glow of that colour behind the scroll and a ring of it on the ground that swells and draws in, as the old spell cards had.
//   const g = paperScroll({ id: 'gust', school: 'tempest' })      about 1.2 m tall, origin on the floor
//     id      the spell: its rune is in DRAWN in _spells_ink.js. A spell without one shows the rune of its school
//     school  ember rime tempest tide grove dawn dusk clockwork: picks the ink and the light in TONE
//     face    'spell' | 'school' (the school's rune) | 'mystery' (a question mark, until it is collected)
//   idlePaper(g, t)      collectPaper(g, t, { face, from })       bob, sway and pulse; curl shut, leap, open, curl up and go (COLLECT seconds)
//   setCurl(g, 0..1)     0 = curled up tight, 1 = open            nodes: spin > body > sheet, and glow; halo > ring, pool
// The game's own copy of all this is src/gfx/scrollModels.js.
import * as K from '../kit.js';
import { parchment, hasRune, runeShape, FLATV, RAGGED } from './_spells_ink.js';
const { THREE, TAU, clamp, mix, sstep } = K;
export const SPIN_Y = 0.82, COLLECT = 1.25, HITBOX = [{ type: 'cylinder', size: [0.55, 1.35], sensor: true, note: 'walk into it to pick it up' }];

// ---------- one colour for each school: the ink it is written in, and the light it gives
export const TONE = {
  ember: { ink: '#d02a10', light: '#ff5a1c' }, rime: { ink: '#1a7fbe', light: '#48c6ff' }, tempest: { ink: '#c67c00', light: '#ffd028' }, tide: { ink: '#2349b4', light: '#3f80ff' },
  grove: { ink: '#3c861c', light: '#8fe032' }, dawn: { ink: '#cc3563', light: '#ff7294' }, dusk: { ink: '#7330b4', light: '#a658ff' }, clockwork: { ink: '#b35514', light: '#ff9a30' }, mystery: { ink: '#45329e', light: '#7a5cff' },
};

// ---------- the sheet: paper, so it has no thickness at all: one surface, seen from both sides. The middle is nearly flat, each end winds inward and stops, so you can look through the loop
const W = 0.32, H = 0.42, R = 0.145, TURN = 1.06 * TAU, FLAT = 5, CURL = 16, N = 2 * (FLAT + CURL) + 1; // half width, half the flat length, loop radius, how far it winds; steps
const TAIL = R * TURN * 0.82, FLARE = 0.12, BIG = 1.08; // paper in one loop, about; how much wider the loops are than the middle
export function sheetGeo() {
  const g = new THREE.BufferGeometry(), I = [], n = N * 2; for (let i = 0; i < N - 1; i++) { const a = i * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s)); g.setIndex(I); return g;
}
// open 1 = open. Below that the flat part winds up into the loops. bow: how far the middle swells forward and back again, a lazy S
const RAG = (() => { const f = (i, k) => 0.5 * Math.sin(i * 2.3 + k * 4.1) + 0.5 * Math.sin(i * 1.13 + k * 1.7), nick = { 1: { 10: 1.5, 22: 1.8 }, '-1': { 14: 1.9, 19: 1.2, 8: 1.1 } }; return (step, side) => { const i = step + 16; return -0.0075 * (1 + f(i, side)) - 0.011 * (nick[side][i] || 0); }; })(); // how much of each edge has worn away
export function lay(g, open, bow = 0.025) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, t = g.attributes.uv.array, h = Math.max(0.02, H * open), wound = TAIL + H - h, turn = TURN * mix(1.7, 1, open), r0 = mix(R * 0.95, R, open), r1 = clamp(2 * wound / turn - r0, r0 * 0.3, r0 * 0.68);
  const at = (i) => { // y, z, tangent, how far along the paper (0..1 over the flat part, more in the loops), half width
    const e = Math.sign(i - FLAT - CURL), a = Math.abs(i - FLAT - CURL); if (a <= FLAT) { const s = a / FLAT * h * e, u = s / h * Math.PI; return [s, bow * open * Math.sin(u), 1, bow * open * Math.PI / h * Math.cos(u), a / FLAT * e, W * (1 + FLARE * (a / FLAT) ** 2)]; }
    const f = (a - FLAT) / CURL * turn, r = mix(r0, r1, f / turn), m0 = Math.atan(bow * open * Math.PI / h * -1), w = f + m0 * Math.max(0, 1 - f / 1.2); return [e * (h + r * Math.sin(f)), e * (r0 - r * Math.cos(f)), Math.cos(w), Math.sin(w), e * (1 + f / turn), W * (1 + FLARE)];
  };
  for (let i = 0; i < N; i++) {
    const [y, z, ty, tz, s, half] = at(i), l = Math.hypot(ty, tz), ny = -tz / l, nz = ty / l;
    for (let k = 0; k < 2; k++) {
      const side = k ? 1 : -1, j = (i * 2 + k) * 3, o = (i * 2 + k) * 2;
      p[j] = side * (half + RAGGED * RAG(i - FLAT - CURL, side)); p[j + 1] = y; p[j + 2] = z; n[j] = 0; n[j + 1] = ny; n[j + 2] = nz;
      t[o] = (side * 0.98 + 1) / 2; t[o + 1] = clamp(0.5 + Math.sign(s) * (Math.min(1, Math.abs(s)) * FLATV + Math.max(0, Math.abs(s) - 1) * (1 - FLATV)) / 2, 0.006, 0.994);
    }
  }
  for (const k of ['position', 'normal', 'uv']) g.attributes[k].needsUpdate = true; g.computeBoundingSphere(); g.boundingBox = null;
}

// ---------- the rune: shapes that lie on the flat part of the sheet, and wind up with it. There is one set, for the side you read it from:
// turnToReader moves it to the other side of the paper, the right way round, when that is the side you see
const WIDE = 0.284, HIGH = 0.262, UP = 0.008; // half its width and height; how far it lies above the paper
export function runeGeo(key) {
  const { P, I } = runeShape(key), n = P.length / 2, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setIndex(I);
  g.userData.flat = Float32Array.from(P, (v, i) => (i % 2 ? (50 - v) / 50 * HIGH / H : (v - 50) / 50 * WIDE)); layRune(g, 1); return g;
}
export function layRune(g, open, bow = 0.025) {
  const f = g.userData.flat, p = g.attributes.position.array, n = g.attributes.normal.array, h = Math.max(0.02, H * open);
  for (let i = 0; i < f.length / 2; i++) { const v = f[i * 2 + 1], tz = bow * open * Math.PI / h * Math.cos(v * Math.PI), l = Math.hypot(1, tz), j = i * 3; p[j] = f[i * 2]; p[j + 1] = v * h - tz / l * UP; p[j + 2] = bow * open * Math.sin(v * Math.PI) + UP / l; n[j] = 0; n[j + 1] = -tz / l; n[j + 2] = 1 / l; }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; g.computeBoundingSphere(); g.boundingBox = null;
}
const BEHIND = 'dot(modelMatrix[2].xyz, cameraPosition - modelMatrix[3].xyz) < 0.0';
export function turnToReader(m) {
  const first = m.onBeforeCompile, key = m.customProgramCacheKey?.() || ''; m.onBeforeCompile = (sh, r) => { first?.call(m, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n  if (${BEHIND}) objectNormal = -objectNormal;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n  if (${BEHIND}) { transformed -= normal * ${(UP * 2).toFixed(4)}; transformed.x = -transformed.x; }`); };
  m.customProgramCacheKey = () => key + 'reader'; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4; return m; // from afar the paper is as near as the ink: the ink wins
}
export const setCurl = (root, k) => { const P = root.userData.paper; lay(P.sheet.geometry, k); layRune(P.rune.geometry, k); };

// What a scroll shows: the rune, its ink and its light. The colours may be a maker's own
export const shown = (id, school, face) => { if (face === 'mystery') return { rune: 'mystery', ...TONE.mystery }; const sch = TONE[school] ? school : 'clockwork'; return { rune: hasRune(id) && face !== 'school' ? id : sch, ...TONE[sch] }; };
const LIT = { finish: 'matte', rim: 0, spec: 0, env: 0 };
// The inside of each loop is in its own shade, which shows the roll for what it is now that the paper has no edge to see. The top loop has the front of the sheet inside, the bottom one the back
export const inside = (m) => {
  const first = m.onBeforeCompile, key = m.customProgramCacheKey?.() || ''; m.onBeforeCompile = (sh, r) => { first?.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  { float far = (abs(vMapUv.y - 0.5) - ${(FLATV / 2).toFixed(3)}) / ${((1 - FLATV) / 2).toFixed(3)}; if (gl_FrontFacing == (vMapUv.y > 0.5)) diffuseColor.rgb *= mix(vec3(1.0), vec3(0.6, 0.47, 0.38), smoothstep(0.05, 0.4, far)); }`); };
  m.customProgramCacheKey = () => key + 'inside'; return m;
};
export const sheetLook = (paper, unique = false) => inside(K.mat('#ffffff', { ...LIT, map: parchment(paper), emissive: '#ffb27a', glow: 0.16, side: THREE.DoubleSide, unique: true }));
export const inkLook = (ink) => turnToReader(K.mat(ink, { ...LIT, emissive: ink, glow: 0.12, unique: true }));
const inks = new Map(), inkOf = (c) => { if (!inks.has(c)) inks.set(c, inkLook(c)); return inks.get(c); };

// ---------- the light: a soft disc behind the paper that always faces the eye, and a pool of light round the ring. It covers less than it shines, so it brightens what is behind it
// The two shapes are drawn small and grown in the shader, so that they add nothing to the size of the piece where that is measured.
const GROW = 20, soft = (color, vert, body) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { C: { value: new THREE.Color(color) }, A: { value: 1 }, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog) },
  vertexShader: `varying vec2 u; varying float far; void main() { ${vert} far = -c.z; gl_Position = projectionMatrix * c; }`,
  fragmentShader: `varying vec2 u; varying float far; uniform vec3 C; uniform float A;
    #ifdef USE_FOG
      uniform float fogNear, fogFar;
    #endif
    void main() { float e = max(0.0, 1.0 - length(u)), a = A * ${body};
    #ifdef USE_FOG
      a *= 1.0 - smoothstep(fogNear, fogFar, far);
    #endif
    if (a < 0.004) discard; gl_FragColor = vec4(C, 1.0);
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * a, a * 0.85); }` });
export const glowLight = (color) => soft(color, `u = position.xy * ${GROW}.0; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float k = length(modelMatrix[1].xyz); c.xy += u * k; c.z -= 0.45 * k;`, '0.9 * e * e * (3.0 - 2.0 * e)'); // 0.45 m behind the middle, so no part of the paper is ever veiled
export const poolLight = (color) => soft(color, `u = position.xz * ${GROW}.0; vec4 c = modelViewMatrix * vec4(u.x * 0.9, 0.0, u.y * 0.9, 1.0);`, '0.75 * pow(e, 1.4)');
export const ringLight = (color, o = {}) => K.glow(color, { side: THREE.DoubleSide, ...o });
const RING = 0.45; let geos = null;
export function lightGeos() { // { glow, pool, ring }
  if (geos) return geos; const s = 2 / GROW, glow = new THREE.PlaneGeometry(s, s), pool = new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2); glow.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.2); pool.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
  const n = 22, V = [], F = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; for (const [r, y] of [[RING - 0.034, -0.02], [RING, 0.02], [RING + 0.034, -0.02]]) V.push(Math.sin(a) * r, y, Math.cos(a) * r); const b = i * 3, c = (i + 1) % n * 3; F.push(b, b + 1, c + 1, b, c + 1, c, b + 1, b + 2, c + 2, b + 1, c + 2, c + 1); } // a low ridge, open below
  const ring = new THREE.BufferGeometry(); ring.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); ring.setIndex(F); ring.computeVertexNormals(); return geos = { glow, pool, ring };
}

// The scroll out of its parts: geometry { sheet, rune, glow, pool, ring } and one material for each
export function assemble(geo, mat) {
  const root = new THREE.Group(), node = (name, parent, y) => { const o = new THREE.Group(); o.name = name; o.position.y = y; parent.add(o); return o; }, add = (name, parent) => { const o = new THREE.Mesh(geo[name], mat[name]); o.name = name; o.userData.keep = true; parent.add(o); return o; };
  const spin = node('spin', root, SPIN_Y), body = node('body', spin, 0), halo = node('halo', root, 0.06); body.scale.setScalar(BIG); add('sheet', body).castShadow = true; add('rune', body).userData.marking = true;
  for (const [n, p] of [['glow', spin], ['pool', halo]]) { const o = add(n, p); o.raycast = () => {}; } add('ring', halo); halo.children[0].position.y = -0.03; return root;
}
export const partsOf = (root) => Object.fromEntries(['spin', 'body', 'halo', 'sheet', 'rune', 'glow', 'pool', 'ring'].map((n) => [n, root.getObjectByName(n)]));

export function paperScroll({ id = null, school = 'clockwork', face = 'spell' } = {}) {
  const now = shown(id, school, face), then = shown(id, school, face === 'mystery' ? 'spell' : face), look = [runeGeo(now.rune), inkOf(now.ink)], open = face === 'mystery' ? [runeGeo(then.rune), inkOf(then.ink)] : look;
  const root = assemble({ ...lightGeos(), sheet: sheetGeo(), rune: look[0] }, { sheet: sheetLook(), rune: look[1], glow: glowLight(now.light), pool: poolLight(now.light), ring: ringLight(now.light) });
  root.name = 'scroll'; const P = partsOf(root); root.userData = { J: { spin: P.spin, body: P.body, halo: P.halo }, paper: { ...P, look, open } }; setCurl(root, 1); return root;
}
const write = (P, [geo, ink]) => { P.rune.geometry = geo; P.rune.material = ink; };
export function idlePaper(root, t) {
  const P = root.userData.paper, k = Math.sin(t * 2.6); write(P, P.look); setCurl(root, 1 + breath(t)); P.spin.scale.setScalar(1); P.ring.visible = P.pool.visible = true; P.ring.scale.y = 1;
  P.spin.position.y = SPIN_Y + 0.06 * k; P.spin.rotation.y = t * 1.4; sway(P, t); P.glow.material.uniforms.A.value = 0.88 + 0.12 * k; P.pool.material.uniforms.A.value = 1;
}
export const breath = (t) => 0.03 * Math.sin(t * 2.6 - 0.9);
export function sway(P, t) { const k = Math.sin(t * 2.6); P.body.rotation.z = 0.06 * Math.sin(t * 1.3); P.halo.scale.set(1 + 0.16 * k, 1, 1 + 0.16 * k); P.glow.scale.setScalar(1.02 + 0.07 * k); }
// Collecting it: it curls shut, leaps, springs open to show its rune, holds, curls up and is gone, while the ring runs out over the ground.
// setOpen(0..1) curls the sheet; base: the height it floated at; rise: how far it leaps. `open`: [geometry, ink] of the rune it shows from the moment it is shut
export function collectPose(P, t, setOpen, { face = 0, from = 0, base = SPIN_Y, rise = 0.62, open: shows = P.open } = {}) {
  const u = clamp(t, 0, COLLECT), part = (a, b) => clamp((u - a) / (b - a), 0, 1), shut = part(0, 0.13), leap = part(0.13, 0.4), wide = part(0.3, 0.58), away = part(0.92, 1.08), gone = part(1.02, COLLECT), q = wide - 1;
  let open = 1 - K.ease(shut); if (wide > 0) open = 1 + 2.2 * q * q * q + 1.2 * q * q; if (away > 0) open = 1 - K.ease(away); if (u > 0.3) write(P, shows); setOpen(clamp(open, 0, 1.06)); P.body.rotation.z = 0;
  let d = (face - from) % TAU; if (d < 0) d += TAU; P.spin.rotation.y = from + (d + TAU) * (1 - Math.pow(1 - leap, 2.2)); P.spin.position.y = base - 0.1 * Math.sin(shut * Math.PI / 2) * (1 - leap) + rise * (1 - Math.pow(1 - leap, 2)) - 0.3 * gone * gone;
  const s = shut < 1 ? 0.16 * shut : 0.16 * (1 - part(0.13, 0.2)) - 0.14 * Math.sin(part(0.16, 0.32) * Math.PI), pop = (1 + 0.16 * sstep(0.3, 0.55, u)) * Math.max(0.001, 1 - gone * gone * (1.6 * gone - 0.6)); P.spin.scale.set(pop * (1 + s * 0.6), pop * (1 - s), pop * (1 + s * 0.6));
  const run = part(0.1, 0.5), k = mix(1, 2.1, 1 - (1 - run) * (1 - run)); P.halo.scale.set(k, 1, k); P.ring.scale.set(1, Math.max(0.001, 1 - run), 1); P.ring.visible = P.pool.visible = run < 1; P.pool.material.uniforms.A.value = 1 - run; P.glow.material.uniforms.A.value = 1 - gone; P.glow.scale.setScalar(1 + 0.4 * sstep(0.3, 0.55, u)); return t >= COLLECT;
}
export function collectPaper(root, t, o) { const P = root.userData.paper; write(P, P.look); return collectPose(P, t, (k) => setCurl(root, k), o); }

// A whole gallery piece for one spell, in one line: export default scrollPiece({ id: 'fireball', label: 'Fireball', school: 'ember' })
export const scrollPiece = ({ id, label, school }) => ({
  id: 'spell_scroll_' + id, label, family: 'Spells', old: 'spell_' + id, blurb: `A curl of old parchment with the ${label} rune drawn on it in ink.`, hitbox: HITBOX,
  build: (o = {}) => paperScroll({ id, school, face: o.face || 'spell' }), anims: ['idle', 'collect'], animate: (g, t, { anim = 'idle' } = {}) => (anim === 'collect' ? collectPaper(g, t % 1.8) : idlePaper(g, t)),
  variants: [{ label: 'Spell' }, { label: 'Only the school shows', opts: { face: 'school' } }, { label: 'Mystery', opts: { face: 'mystery' } }],
});
