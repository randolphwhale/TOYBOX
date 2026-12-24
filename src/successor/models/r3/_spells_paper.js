// The spell scroll, all paper: one S of old parchment. Its top curls forward into a loop and its bottom curls back into another. The rune is drawn on it flat, in ink
// of one colour, with a glow of that colour behind the scroll and a ring of it on the ground that swells and draws in, as the old spell cards had.
//   const g = paperScroll({ id: 'gust', school: 'tempest' })      about 1.2 m tall, origin on the floor. id and school as in _spells_scroll.js
//     face    'spell' | 'school' (the school's rune) | 'mystery' (a question mark, until it is collected)
//     age     'worn' | 'old' | 'ancient'
//   idlePaper(g, t)      collectPaper(g, t, { face, from })       bob, sway and pulse; curl shut, leap, open, curl up and go (COLLECT seconds)
//   setCurl(g, 0..1)     0 = curled up tight, 1 = open            joints in g.userData.J: spin > body; and halo, which holds the ring
import * as K from '../kit.js';
import { COLLECT, SPIN_Y } from './_spells_scroll.js';
import { parchment, hasRune, AGES, FLATV } from './_spells_ink.js';
const { THREE, TAU, clamp, mix, sstep } = K;

// ---------- one colour for each school: the ink it is written in, and the light it gives
export const TONE = {
  ember: { ink: '#d02a10', light: '#ff5a1c' }, rime: { ink: '#1a7fbe', light: '#48c6ff' }, tempest: { ink: '#c67c00', light: '#ffd028' }, tide: { ink: '#2349b4', light: '#3f80ff' },
  grove: { ink: '#3c861c', light: '#8fe032' }, dawn: { ink: '#cc3563', light: '#ff7294' }, dusk: { ink: '#7330b4', light: '#a658ff' }, clockwork: { ink: '#b35514', light: '#ff9a30' }, mystery: { ink: '#45329e', light: '#7a5cff' },
};

// ---------- the sheet: one closed solid. The middle is nearly flat, each end winds inward and stops, so you can look through the loop
const W = 0.32, H = 0.42, R = 0.145, TH = 0.036, TURN = 1.06 * TAU, FLAT = 6, CURL = 13, N = 2 * (FLAT + CURL) + 1; // half width, half the flat length, loop radius, thickness, how far it winds; steps
const TAIL = R * TURN * 0.82, FLARE = 0.12, BIG = 1.08; // paper in one loop, about; how much wider the loops are than the middle
function sheetGeo() {
  const g = new THREE.BufferGeometry(), I = [], n = N * 8; // each step has a front pair, a back pair and two edge pairs, so every edge is crisp
  for (let i = 0; i < N - 1; i++) for (let k = 0; k < 4; k++) { const a = i * 8 + k * 2, b = a + 8; I.push(a, a + 1, b + 1, a, b + 1, b); }
  for (const [e, f] of [[0, 1], [N - 1, -1]]) { const a = e * 8, q = [a, a + 3, a + 2, a + 1]; if (f < 0) q.reverse(); I.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s)); g.setIndex(I); return g;
}
// open 1 = open. Below that the flat part winds up into the loops. bow: how far the middle swells forward and back again, a lazy S
const RAG = (() => { const f = (i, k) => 0.5 * Math.sin(i * 2.3 + k * 4.1) + 0.5 * Math.sin(i * 1.13 + k * 1.7), nick = { 1: { 12: 1.5, 26: 1.8 }, '-1': { 16: 1.9, 22: 1.2, 9: 1.1 } }; return (i, side) => -0.0075 * (1 + f(i, side)) - 0.011 * (nick[side][i] || 0); })(); // how much of each edge has worn away
function lay(g, open, ragged = 1, bow = 0.025) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, t = g.attributes.uv.array, h = Math.max(0.02, H * open), wound = TAIL + H - h, turn = TURN * mix(1.7, 1, open), r0 = mix(R * 0.95, R, open), r1 = clamp(2 * wound / turn - r0, r0 * 0.3, r0 * 0.68);
  const at = (i) => { // y, z, tangent, how far along the paper (0..1 over the flat part, more in the loops), half width
    const e = Math.sign(i - FLAT - CURL), a = Math.abs(i - FLAT - CURL); if (a <= FLAT) { const s = a / FLAT * h * e, u = s / h * Math.PI; return [s, bow * open * Math.sin(u), 1, bow * open * Math.PI / h * Math.cos(u), a / FLAT * e, W * (1 + FLARE * (a / FLAT) ** 2)]; }
    const f = (a - FLAT) / CURL * turn, r = mix(r0, r1, f / turn), m0 = Math.atan(bow * open * Math.PI / h * -1), w = f + m0 * Math.max(0, 1 - f / 1.2); return [e * (h + r * Math.sin(f)), e * (r0 - r * Math.cos(f)), Math.cos(w), Math.sin(w), e * (1 + f / turn), W * (1 + FLARE)];
  };
  for (let i = 0; i < N; i++) {
    const [y, z, ty, tz, s, half] = at(i), l = Math.hypot(ty, tz), ny = -tz / l, nz = ty / l;
    for (let k = 0; k < 8; k++) {
      const front = k < 2 || k === 4 || k === 7, edge = k > 3, side = [0, 1, 1, 0, 1, 1, 0, 0][k] ? 1 : -1, c = front ? 1 : -1, j = (i * 8 + k) * 3, o = (i * 8 + k) * 2;
      p[j] = side * (half + ragged * RAG(i, side)); p[j + 1] = y + c * ny * TH / 2; p[j + 2] = z + c * nz * TH / 2; n[j] = edge ? side : 0; n[j + 1] = edge ? 0 : c * ny; n[j + 2] = edge ? 0 : c * nz;
      t[o] = edge ? 0.006 : (side * c * 0.98 + 1) / 2; t[o + 1] = clamp(0.5 + Math.sign(s) * (Math.min(1, Math.abs(s)) * FLATV + Math.max(0, Math.abs(s) - 1) * (1 - FLATV)) / 2, 0.006, 0.994); // the rune is written on both sides, the right way round on each
    }
  }
  for (const k of ['position', 'normal', 'uv']) g.attributes[k].needsUpdate = true; g.computeBoundingSphere(); g.boundingBox = null;
}
export const setCurl = (root, k) => lay(root.userData.sheet, k, root.userData.paper.ragged);

const looks = new Map();
function lookOf(key, school, age) {
  const id = [key, school, age].join(); if (!looks.has(id)) looks.set(id, K.mat('#ffffff', { finish: 'matte', map: parchment(key, TONE[school].ink, age), rim: 0, spec: 0, env: 0, emissive: '#ffb27a', glow: 0.16 })); return looks.get(id);
}

// ---------- the light: a soft disc behind the paper that always faces the eye, and a pool of light round the ring. It covers less than it shines, so it brightens what is behind it
const soft = (color, vert, body) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { C: { value: new THREE.Color(color) }, A: { value: 1 } }, vertexShader: `varying vec2 u; void main() { ${vert} }`,
  fragmentShader: `varying vec2 u; uniform vec3 C; uniform float A; void main() { float e = max(0.0, 1.0 - length(u)), a = A * ${body}; if (a < 0.004) discard; gl_FragColor = vec4(C, 1.0);\n#include <colorspace_fragment>\ngl_FragColor = vec4(gl_FragColor.rgb * a, a * 0.85); }` });
const FACING = 'u = position.xy; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float k = length(modelMatrix[1].xyz); c.xy += position.xy * k; c.z -= 0.45 * k; gl_Position = projectionMatrix * c;'; // 0.45 m behind the middle, so no part of the paper is ever veiled
const RING = 0.45; let quad = null, ground = null, ringGeo = null;
function lightGeos() {
  if (quad) return; quad = new THREE.PlaneGeometry(2, 2); ground = new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2);
  const n = 24, V = [], F = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; for (const [r, y] of [[RING - 0.034, -0.02], [RING, 0.02], [RING + 0.034, -0.02]]) V.push(Math.sin(a) * r, y, Math.cos(a) * r); const b = i * 3, c = (i + 1) % n * 3; F.push(b, b + 1, c + 1, b, c + 1, c, b + 1, b + 2, c + 2, b + 1, c + 2, c + 1); } // a low ridge, open below
  ringGeo = new THREE.BufferGeometry(); ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); ringGeo.setIndex(F); ringGeo.computeVertexNormals();
}

export function paperScroll({ id = null, school = 'clockwork', face = 'spell', age = 'old' } = {}) {
  const hidden = face === 'mystery', sch = TONE[school] ? school : 'clockwork', open = lookOf(hasRune(id) && face !== 'school' ? id : sch, sch, age), look = hidden ? lookOf('mystery', 'mystery', age) : open, light = TONE[hidden ? 'mystery' : sch].light; lightGeos();
  const M = new K.Model('scroll'); M.joint('spin', null, [0, SPIN_Y + 0.12, 0]); M.joint('body', 'spin'); M.J.body.scale.setScalar(BIG); M.J.body.userData.rest.s.setScalar(BIG); M.joint('halo', null, [0, 0.06, 0]);
  const add = (geo, m, name, parent) => { const o = new THREE.Mesh(geo, m); o.name = name; o.userData.keep = true; parent.add(o); return o; };
  const sheet = add(sheetGeo(), look, 'sheet', M.J.body), glow = add(quad, soft(light, FACING, '0.9 * e * e * (3.0 - 2.0 * e)'), 'glow', M.J.spin), pool = add(ground, soft(light, 'u = position.xz / 0.9; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);', '0.75 * pow(e, 1.4)'), 'pool', M.J.halo), ring = add(ringGeo, K.glow(light, { side: THREE.DoubleSide }), 'ring', M.J.halo); sheet.castShadow = true; pool.position.y = -0.03;
  Object.assign(M.root.userData, { sheet: sheet.geometry, paper: { sheet, glow, pool, ring, look, open, ragged: AGES[age].ragged } }); setCurl(M.root, 1); return M.root;
}
export function idlePaper(root, t) {
  const J = root.userData.model.rest(), P = root.userData.paper, k = Math.sin(t * 2.6); P.sheet.material = P.look; setCurl(root, 1 + 0.03 * Math.sin(t * 2.6 - 0.9)); P.ring.visible = P.pool.visible = true; P.ring.scale.y = 1;
  J.spin.position.y += 0.06 * k; J.spin.rotation.y = t * 1.4; J.body.rotation.z = 0.06 * Math.sin(t * 1.3); J.halo.scale.set(1 + 0.16 * k, 1, 1 + 0.16 * k); P.glow.material.uniforms.A.value = 0.88 + 0.12 * k; P.glow.scale.setScalar(1.02 + 0.07 * k); P.pool.material.uniforms.A.value = 1;
}
// Collecting it: it curls shut, leaps, springs open to show its rune, holds, curls up and is gone, while the ring runs out over the ground
export function collectPaper(root, t, { face = 0, from = 0 } = {}) {
  const J = root.userData.model.rest(), P = root.userData.paper, u = clamp(t, 0, COLLECT), part = (a, b) => clamp((u - a) / (b - a), 0, 1), shut = part(0, 0.13), leap = part(0.13, 0.4), wide = part(0.3, 0.58), away = part(0.92, 1.08), gone = part(1.02, COLLECT), q = wide - 1;
  let open = 1 - K.ease(shut); if (wide > 0) open = 1 + 2.2 * q * q * q + 1.2 * q * q; if (away > 0) open = 1 - K.ease(away); setCurl(root, clamp(open, 0, 1.06)); P.sheet.material = u > 0.3 ? P.open : P.look;
  let d = (face - from) % TAU; if (d < 0) d += TAU; J.spin.rotation.y = from + (d + TAU) * (1 - Math.pow(1 - leap, 2.2)); J.spin.position.y += -0.1 * Math.sin(shut * Math.PI / 2) * (1 - leap) + 0.62 * (1 - Math.pow(1 - leap, 2)) - 0.3 * gone * gone;
  const s = shut < 1 ? 0.16 * shut : 0.16 * (1 - part(0.13, 0.2)) - 0.14 * Math.sin(part(0.16, 0.32) * Math.PI), pop = (1 + 0.16 * sstep(0.3, 0.55, u)) * Math.max(0.001, 1 - gone * gone * (1.6 * gone - 0.6)); J.spin.scale.set(pop * (1 + s * 0.6), pop * (1 - s), pop * (1 + s * 0.6));
  const run = part(0.1, 0.5), k = mix(1, 2.1, 1 - (1 - run) * (1 - run)); J.halo.scale.set(k, 1, k); P.ring.scale.set(1, Math.max(0.001, 1 - run), 1); P.ring.visible = P.pool.visible = run < 1; P.pool.material.uniforms.A.value = 1 - run; P.glow.material.uniforms.A.value = 1 - gone; P.glow.scale.setScalar(1 + 0.4 * sstep(0.3, 0.55, u)); return t >= COLLECT;
}
