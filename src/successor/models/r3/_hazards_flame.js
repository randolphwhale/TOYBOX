// The one flame of the hazards: a simple cartoon fire. A curling orange body with two or three pointed licks, a yellow shape inside it and
// a pale heart inside that: three flat colours, nothing else. One mesh, one draw, however many flames share the node.
//   addFlame(m, { name, p, r, h, full, at, turn, parent, ... }) -> the named node (r, h = widest radius and height in metres, foot at p)
//   flicker(node, t, across, up)      pose the flame at time t; across / up scale its width and height. It is laid out again for the new
//                                     height, so a sputter is a proper small flame and not a squashed big one
//   flickerRow(node, t, across, up)   the same for a node that holds several flames; every foot stays in place
// Everything loops in 2.4 s and depends only on t: no clock, no random. A piece shifts its phase by adding to t.
//
// How it works: each shape is a line up its middle with a width, and the shader turns that width to the camera, so the outline is a smooth
// drawn curve from every side. A whole flame lies on one upright sheet, yellow a hair in front of orange and pale in front of yellow: the
// colours always nest, and licks of one colour melt together. Seen from high above, the flame leans up the screen a little to keep its shape.
import { THREE, TAU, clamp, mix, sstep } from '../worldkit.js';
import { shadeOf } from './_hazards_shades.js';

export const FLAME = '#ff7a12'; // the main colour, outside; the two shades inside follow it
export const FLAME_SHADES = ['#ffd22e', '#fff6b4'];
export const FLAME_LOOP = 2.4;
// aFire: the foot of its flame (x, z), the colour (0, 1, 2), how far its sheet stands in front of the foot. aEdge: which way the middle line runs, half the width to one side. Below y = 0 is the round front of the foot: it lies on the ground, deeper the higher you look from
const HEAD = 'attribute vec4 aFire, aEdge; varying float vShade;\n', SHEET = `#include <project_vertex>
  vShade = aFire.z; { vec3 foot = (modelViewMatrix * vec4(aFire.x, 0.0, aFire.y, 1.0)).xyz, up = modelViewMatrix[1].xyz, flat1 = vec3(0.0, 0.0, 1.0), eye = isOrthographic ? flat1 : -normalize(foot);
  float tall = length(up), size = length(modelViewMatrix[0].xyz), above = dot(up / tall, eye), lie = smoothstep(0.6, 1.0, abs(above)); vec3 lean = normalize(up / tall + vec3(0.0, lie, 0.0)) * tall;
  vec3 away = normalize(eye - up / tall * above + vec3(0.0, -0.001, 0.0)), off = mat3(modelViewMatrix) * vec3(position.x - aEdge.w - aFire.x, 0.0, position.z - aFire.y), way = mat3(modelViewMatrix) * vec3(aEdge.x, 0.0, aEdge.z); if (position.y >= 0.0) { off -= away * dot(off, away) * lie; way -= away * dot(way, away) * lie; } // from high up a lick bends sideways only, or it would fold over itself
  vec3 mid = foot + off + lean * position.y * (position.y < 0.0 ? above : 1.0), ray = isOrthographic ? flat1 : -normalize(mid);
  vec3 run = way + lean * aEdge.y; mvPosition = vec4(mid + normalize(cross(run, ray)) * aEdge.w * size, 1.0); gl_Position = projectionMatrix * mvPosition;
  vec3 n = position.y < 0.0 ? lean / tall : normalize(eye - lean / tall * dot(lean / tall, eye)); foot += eye * size * aFire.w * (1.0 + 2.0 * smoothstep(0.45, 0.85, above)) * mix(0.15, 1.0, smoothstep(-0.12, 0.0, above)); ray = isOrthographic ? flat1 : -normalize(mvPosition.xyz);
  vec4 on = projectionMatrix * vec4(mvPosition.xyz + ray * dot(n, foot - mvPosition.xyz) / max(0.05, dot(n, ray)), 1.0); gl_Position.z = clamp(on.z / on.w, -1.0, 1.0) * gl_Position.w; }`;
const LOOKS = new Map();
function look(colour) {
  const key = '#' + new THREE.Color(colour).getHexString(); if (LOOKS.has(key)) return LOOKS.get(key);
  const shades = { value: [key, ...FLAME_SHADES.map((c) => shadeOf(c, FLAME, key))].map((c) => new THREE.Color(c)) };
  const fire = (s) => { s.uniforms.uShade = shades;
    s.vertexShader = HEAD + s.vertexShader.replace('#include <project_vertex>', SHEET);
    s.fragmentShader = 'varying float vShade; uniform vec3 uShade[3];\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vShade < 0.5 ? uShade[0] : vShade < 1.5 ? uShade[1] : uShade[2];'); };
  // Lit by itself alone: black paint, all colour in the glow. Lambert and not Basic, because the game's shader patch needs its varyings.
  // The game clones a material and then sets its own shader patch on the clone (gfx/modelMaterial.js), so a clone chains whatever it is given.
  const arm = (m) => { let game = null, gameKey = null, both = fire;
    Object.defineProperty(m, 'onBeforeCompile', { configurable: true, enumerable: true, get: () => both, set: (f) => { game = f; both = (s, r) => { fire(s); game.call(m, s, r); }; } });
    const id = () => 'hazardFlame' + (gameKey ? '|' + gameKey.call(m) : ''); Object.defineProperty(m, 'customProgramCacheKey', { configurable: true, enumerable: true, get: () => id, set: (f) => { gameKey = f; } });
    m.clone = () => arm(new THREE.MeshLambertMaterial().copy(m)); return m; };
  const m = arm(new THREE.MeshLambertMaterial({ color: 0x000000, emissive: key, side: THREE.DoubleSide })); m.userData.rim = 0; m.userData.noBatch = true;
  LOOKS.set(key, m); return m;
}

// ---- the shape: ribbons, pointed at the top. Three bodies, one inside the other, then the licks. The numbers are rows.
const SIZES = { tall: { body: [42, 30, 22], lick: 14, licks: 3 }, one: { body: [32, 24, 18], lick: 14, licks: 2 }, many: { body: [22, 17, 14], lick: 12, licks: 1 } };
function shell(f) {
  const idx = []; let v = 0;
  for (const _ of f.at) for (const rows of [...f.body, ...Array(f.licks).fill(f.lick)]) { for (let j = 0; j < rows; j++, v += 2) { idx.push(v, v + 1, v + 3); if (j < rows - 1) idx.push(v, v + 3, v + 2); } v += 2; }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  for (const [k, n] of [['position', 3], ['normal', 3], ['aFire', 4], ['aEdge', 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(v * n), n).setUsage(THREE.DynamicDrawUsage));
  g.attributes.normal.array.forEach((_, i, a) => { a[i] = i % 3 === 1 ? 1 : 0; }); return g; // nothing lights it, so any normal will do
}
// Two characters, and every height between them is a mix: LOW, a fire sitting on its fuel, and JET, one shot up out of a nozzle.
const LOW = { mouth: 0.8, belly: 0.22, sway: 0.42, k: 0.7, from: 0.05, to: 0.5, len: 0.48, fat: 0.36, out: 0.55, leap: 0.24 };
const JET = { mouth: 0.42, belly: 0.34, sway: 0.45, k: 0.95, from: 0.2, to: 0.56, len: 0.3, fat: 0.38, out: 0.45, leap: 0.03 };
const NEST = [[1, 1], [0.68, 0.64], [0.36, 0.36]]; // each colour's body: how tall and how wide, of the whole
function pose(g, f, t, across, up) {
  const P = g.attributes.position.array, F = g.attributes.aFire.array, E = g.attributes.aEdge.array, T = t / FLAME_LOOP, w = T * TAU, box = (g.boundingBox ||= new THREE.Box3()).makeEmpty(), q3 = new THREE.Vector3(), n1 = f.at.length > 1; let v = 0; // n1: a flame out on a pool, whose foot must clear the bulge of the pool
  f.at.forEach(([ox, oz, sc = 1], n) => {
    const H = Math.max(0.001, f.h * up * sc), R = Math.min(f.r * across * sc, H * 0.6), tall = f.full * sstep(2.4, 5, H / R), ph = f.turn + ox * 2 + n * 2.1, S = {};
    for (const k in LOW) S[k] = mix(LOW[k], JET[k], tall); S.mouth = mix(S.mouth, JET.mouth, f.full); // a jet that only sputters still fits its nozzle
    const B = H * 0.95 * (1 + 0.05 * Math.sin(w * 2 + ph));
    // the middle of the flame sways in a slow curl that travels up it, more towards the tip
    const cx = (s) => R * S.sway * sstep(0, 0.8, s) * (0.7 + 0.5 * s) * Math.sin(TAU * S.k * s - w * 2 + ph), cz = (s) => R * S.sway * sstep(0, 0.8, s) * (0.7 + 0.5 * s) * Math.cos(TAU * S.k * s - w * 2 + ph + 0.3);
    const girth = (s) => (s <= S.belly ? mix(S.mouth, 1, Math.sin(clamp(s / S.belly) * TAU / 4)) : Math.pow(1 - Math.pow(clamp((s - S.belly) / (1 - S.belly)), 1.6), 1.3)) * (1 + 0.1 * Math.sin(TAU * 1.4 * s - w * 2 + ph) * sstep(0, 0.4, s));
    const ribbon = (rows, shade, at, line, rad) => { for (let j = 0; j <= rows; j++) { const near = R * (0.3 + 0.05 * shade) + (n1 ? 0.3 * f.r * across : 0), q = at(j, rows), [x, y, z, dx = 0, dy = 1, dz = 0] = line(q), r = rad(q);
      for (const d of [-r, r]) { P.set([x + d, y, z], v * 3); F.set([ox, oz, shade, near], v * 4); E.set([dx, dy, dz, d], v++ * 4); for (const e of [-r, r]) box.expandByPoint(q3.set(x + e, y, z + e)); } } };
    f.body.forEach((rows, i) => { const [b, fat] = NEST[i]; const foot = R * fat * S.mouth; // four rows of round foot, then the body
      ribbon(rows, i, (j) => (j < 4 ? j / 4 - 1 : (j - 4) / (rows - 4)), (q) => (q < 0 ? [ox, q * foot, oz] : [ox + cx(q * b), q * b * B, oz + cz(q * b)]), (q) => (q < 0 ? foot * Math.sqrt(1 - q * q) : R * fat * girth(q))); });
// A lick grows out of the side low down, rides up the flame with its point curling away, lets go near the top and shrinks to nothing as
    // a small drop. It is nothing at both ends of its life, so its restart never shows; each new one leaves on another side.
    for (let i = 0; i < f.licks; i++) {
      const age = T * 2 + i / f.licks + n * 0.29, life = age - Math.floor(age), turn = ((Math.floor(age) % 2) + 2) % 2, free = sstep(0.62, 0.8, life), size = Math.max(0, 1.15 * sstep(0, 0.35, life) * (1 - clamp((life - 0.78) / 0.2) ** 2) - 0.15) * (1 - 0.4 * free) * (i === 2 ? tall : 1); // the third lick is for a tall flame only
     
      const dir = ph + i * 2.3 + turn * 2.4 + life * 0.5, dx = Math.sin(dir), dz = Math.cos(dir), y0 = H * (mix(S.from, S.to, life) + S.leap * free), len = H * S.len * size, fat = R * S.fat * size;
      const e = mix(0.8, 0.6, free), top = (e / (e + 1.3)) ** e * (1.3 / (e + 1.3)) ** 1.3;
      const line = (q) => { const y = y0 + len * q, s = Math.min(1.1, y / B), hug = R * girth(clamp(y0 / B)), out = mix(Math.max(0, hug - fat * 0.8 - R * 0.3 * (1 - size) ** 2), hug * 0.6 + R * mix(0.3, 0.05, tall), free) + R * S.out * size * q * mix(1.7 - 0.9 * q, q, free); return [ox + cx(s) + dx * out, y, oz + cz(s) + dz * out]; };
      ribbon(f.lick, 0, (j, m) => mix(j / m, sstep(0, 1, j / m), 0.7), (q) => { const a = line(Math.max(0, q - 0.04)), b = line(Math.min(1, q + 0.04)); return [...line(q), b[0] - a[0], b[1] - a[1] + 1e-5, b[2] - a[2]]; }, (q) => (q <= 0 || q >= 1 ? 0 : fat * Math.pow(q, e) * Math.pow(1 - q, 1.3) / top));
    }
  });
  for (const k of ['position', 'aFire', 'aEdge']) g.attributes[k].needsUpdate = true;
  box.getBoundingSphere(g.boundingSphere ||= new THREE.Sphere()).radius *= 1.2; // room for the lean
}

// full: 1 = a jet out of a nozzle, 0 = a fire on its fuel. colour: the main colour ('#rrggbb'), the shades follow. tongues: how many licks.
export function addFlame(m, { name = 'flame', p = [0, 0, 0], r = 0.4, h = 1, turn = 0, full = 0, at = [[0, 0, 1]], parent, tongues, colour = FLAME } = {}) {
  const n = m.node(name, p, parent || m.root), f = { r, h, full, turn, at: at.map((q) => [...q]), ...SIZES[h / r > 4 ? 'tall' : at.length > 1 ? 'many' : 'one'] }; if (tongues != null) f.licks = tongues;
  const o = new THREE.Mesh(shell(f), look(colour)); o.name = 'fire'; o.castShadow = o.receiveShadow = false; o.userData.noBatch = true; // its vertices move: never bake it into a batch
  o.geometry.userData = { fire: o.uuid }; n.userData.fire = f; n.add(o); pose(o.geometry, f, 0.6, 1, 1); return n;
}
export function flicker(n, t, across = 1, up = 1) {
  const o = n?.getObjectByName('fire'), f = n?.userData.fire; if (!o || !f) return;
  if (o.geometry.userData.fire !== o.uuid) { o.geometry = o.geometry.clone(); o.geometry.userData = { fire: o.uuid }; } // a cloned model gets vertices of its own
  pose(o.geometry, f, t, across, up);
}
export const flickerRow = flicker;
