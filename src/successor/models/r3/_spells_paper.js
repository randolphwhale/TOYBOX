// The spell scroll, all paper: one S of paper. Its top curls forward into a loop and its bottom curls back into another. The rune is one dark
// ink for every spell; the colour is in the light: a ring that swells and draws in on the ground, as the old spell cards had, and a glow behind the scroll.
//   const g = paperScroll({ id: 'gust', school: 'tempest' })      about 1.1 m tall, origin on the floor. id and school as in _spells_scroll.js
//     color   the light's colour. Left out, it is the school's
//     face    'spell' | 'school' (the school's mark) | 'mystery' (a question mark, until it is collected)
//   idlePaper(g, t)      collectPaper(g, t, { face, from })       bob, spin and pulse; curl shut, leap, open, vanish (COLLECT seconds)
//   setCurl(g, 0..1)     0 = curled up tight, 1 = open            joints in g.userData.J: spin > body; and halo, which holds the ring
import * as K from '../kit.js';
import { EMBLEMS, SCHOOLS, COLLECT, SPIN_Y, bar, ink, dot, fallback } from './_spells_scroll.js';
const { THREE, TAU, clamp, mix, sstep } = K;

// ---------- the light: one clear colour for each school, a little brighter than its silk was
export const LIGHT = { ember: '#ff4a1c', rime: '#b4f1ff', tempest: '#ffe11a', tide: '#2a7cff', grove: '#8df04a', dawn: '#ff8596', dusk: '#a64dff', clockwork: '#ffa02c', mystery: '#6a48ea' };
const PAPER = '#fce9bf', SHADE = '#e2b579', INK = '#4a2a20';

// ---------- the picture: the front of the sheet and its back, each with the rune. The curl throws a soft shade on the paper beside it
const CELL = 256, PH = 0.4; // PH: half the length of the printed part
const RW = 198, RH = RW * 0.6 / (2 * PH), LOW = 17; // the rune's size in the picture (the sheet is 0.6 m wide), and how far it moves out of the loop's way: down on the front, up on the back
const looks = new Map();
function lookOf({ id, school, face }) {
  const key = [face === 'spell' && EMBLEMS[id] ? id : school, face].join(); if (looks.has(key)) return looks.get(key);
  const rune = document.createElement('canvas'); rune.width = rune.height = 200; const q = rune.getContext('2d'); q.scale(2, 2); q.stamp = q.one = true; q.save(); // a stamp: two inks that were told apart by colour are told apart by bare paper
  if (face === 'mystery') { bar(q, 'M29 34A21 21 0 1 1 59 53C52 57 50 60 50 68', INK, 13); ink(q, dot(50, 88, 8), INK, 0); } else if (face === 'spell' && EMBLEMS[id]) EMBLEMS[id](q); else fallback(q, { school });
  q.restore(); q.globalCompositeOperation = 'source-in'; q.fillStyle = INK; q.fillRect(0, 0, 100, 100);
  const map = K.paint(CELL * 2, CELL, (g) => { g.fillStyle = PAPER; g.fillRect(0, 0, CELL * 2, CELL);
    for (const i of [0, 1]) { const y0 = i ? CELL - 14 : 14, y1 = i ? CELL - 58 : 58, s = g.createLinearGradient(0, y0, 0, y1); s.addColorStop(0, SHADE); s.addColorStop(1, K.hex(SHADE, 0)); g.save(); g.beginPath(); g.rect(i * CELL, i ? 0 : 14, CELL, CELL - 14); g.clip(); g.fillStyle = s; g.fillRect(i * CELL, 0, CELL, CELL); g.restore(); g.drawImage(rune, i * CELL + (CELL - RW) / 2, (CELL - RH) / 2 + (i ? -LOW : LOW), RW, RH); } });
  const m = K.mat('#ffffff', { finish: 'matte', map, rim: 0, spec: 0, emissive: '#ffb27a', glow: 0.16 }); looks.set(key, m); return m;
}

// ---------- the sheet: one closed solid. The middle is nearly flat, each end winds inward and stops, so you can look through the loop
const W = 0.3, H = 0.37, R = 0.125, TH = 0.022, TURN = 1.12 * TAU, FLAT = 3, CURL = 13, N = 2 * (FLAT + CURL) + 1; // half width, half the flat length, loop radius, thickness, how far it winds; steps
const TAIL = R * TURN * 0.86; // paper in one loop, about
function sheetGeo() {
  const g = new THREE.BufferGeometry(), I = [], n = N * 8; // each step has a front pair, a back pair and two edge pairs, so every edge is crisp
  for (let i = 0; i < N - 1; i++) for (let k = 0; k < 4; k++) { const a = i * 8 + k * 2, b = a + 8; I.push(a, a + 1, b + 1, a, b + 1, b); }
  for (const [e, f] of [[0, 1], [N - 1, -1]]) { const a = e * 8, q = [a, a + 3, a + 2, a + 1]; if (f < 0) q.reverse(); I.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s)); g.setIndex(I); return g;
}
// curl 1 = open. Below that the flat part winds up into the loops. bow: how far the middle swells forward and back again, a lazy S
function lay(g, open, bow = 0.03) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, t = g.attributes.uv.array, h = Math.max(0.02, H * open), wound = TAIL + H - h, turn = TURN * mix(1.9, 1, open), r0 = mix(R * 0.92, R, open), r1 = clamp(2 * wound / turn - r0, r0 * 0.3, r0 * 0.8);
  const at = (i) => { // y, z, tangent, how far along the paper
    const e = Math.sign(i - FLAT - CURL), a = Math.abs(i - FLAT - CURL); if (a <= FLAT) { const s = a / FLAT * h * e, u = s / h * Math.PI; return [s, bow * open * Math.sin(u), 1, bow * open * Math.PI / h * Math.cos(u), s]; }
    const f = (a - FLAT) / CURL * turn, r = mix(r0, r1, f / turn), m0 = Math.atan(bow * open * Math.PI / h * -1), w = f + m0 * Math.max(0, 1 - f / 1.2); return [e * (h + r * Math.sin(f)), e * (r0 - r * Math.cos(f)), Math.cos(w), Math.sin(w), e * (h + f * (r0 + r) / 2)];
  };
  for (let i = 0; i < N; i++) {
    const [y, z, ty, tz, s] = at(i), l = Math.hypot(ty, tz), ny = -tz / l, nz = ty / l, v = clamp(0.5 - s / PH / 2, 0, 1) * 0.984 + 0.008;
    for (let k = 0; k < 8; k++) {
      const front = k < 2 || k === 4 || k === 7, edge = k > 3, right = [0, 1, 1, 0, 1, 1, 0, 0][k], side = right ? 1 : -1, c = front ? 1 : -1, j = (i * 8 + k) * 3, o = (i * 8 + k) * 2;
      p[j] = side * W; p[j + 1] = y + c * ny * TH / 2; p[j + 2] = z + c * nz * TH / 2; n[j] = edge ? side : 0; n[j + 1] = edge ? 0 : c * ny; n[j + 2] = edge ? 0 : c * nz;
      const u = edge ? 0.5 : front ? (side + 1) / 2 : (1 - side) / 2; t[o] = (front || edge ? 0 : 0.5) + (0.008 + u * 0.984) / 2; t[o + 1] = 1 - (edge ? 0.03 : v);
    }
  }
  for (const k of ['position', 'normal', 'uv']) g.attributes[k].needsUpdate = true; g.computeBoundingSphere(); g.boundingBox = null;
}
export const setCurl = (root, k) => lay(root.userData.sheet, k);

// ---------- the light: a soft disc that always faces the eye and lies behind the paper, and a flat ring on the ground with a soft pool round it
const V = 'varying vec2 u;', FADE = '#include <colorspace_fragment>';
const soft = (color, alpha, vert, body) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { C: { value: new THREE.Color(color) }, A: { value: alpha } }, vertexShader: V + vert, fragmentShader: `${V} uniform vec3 C; uniform float A; void main() { float d = length(u), a; ${body} if (a < 0.004) discard; gl_FragColor = vec4(C, a * A);\n${FADE}\n}` });
const FACING = 'void main() { u = position.xy; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(modelMatrix[1].xyz); c.xy += position.xy * s; c.z -= 0.45 * s; gl_Position = projectionMatrix * c; }'; // 0.45 m behind the middle, so no part of the paper is ever veiled
const GROUND = 'void main() { u = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const RING = 0.45; let quad = null, floor = null, ringGeo = null;
export function paperScroll({ id = null, school = 'clockwork', face = 'spell', color = null } = {}) {
  const M = new K.Model('scroll'), hidden = face === 'mystery', light = color && !hidden ? color : LIGHT[hidden ? 'mystery' : school] || LIGHT.clockwork, look = lookOf({ id, school, face }); M.joint('spin', null, [0, SPIN_Y + 0.04, 0]); M.joint('body', 'spin', [0, 0, 0]);
  const sheet = new THREE.Mesh(sheetGeo(), look); sheet.name = 'sheet'; sheet.castShadow = true; sheet.userData.keep = true; M.J.body.add(sheet); M.joint('halo', null, [0, 0.06, 0]);
  quad ??= new THREE.PlaneGeometry(2, 2); floor ??= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); ringGeo ??= new THREE.TorusGeometry(RING, 0.032, 4, 28).rotateX(Math.PI / 2);
  const add = (geo, m, name, parent, s, y = 0) => { const o = new THREE.Mesh(geo, m); o.name = name; o.scale.setScalar(s); o.position.y = y; o.userData.keep = true; parent.add(o); return o; };
  const glow = add(quad, soft(light, 0.8, FACING, 'a = max(0.0, 1.0 - d); a = a * a * (3.0 - 2.0 * a);'), 'glow', M.J.spin, 0.98), pool = add(floor, soft(light, 0.55, GROUND, 'a = max(0.0, 1.0 - d); a *= a;'), 'pool', M.J.halo, 0.85, -0.035), ring = add(ringGeo, K.glow(light), 'ring', M.J.halo, 1);
  Object.assign(M.root.userData, { sheet: sheet.geometry, paper: { sheet, glow, pool, ring, look, open: hidden ? lookOf({ id, school, face: 'spell' }) : look } }); lay(sheet.geometry, 1); return M.root;
}
export function idlePaper(root, t) {
  const J = root.userData.model.rest(), P = root.userData.paper, k = Math.sin(t * 2.6); P.sheet.material = P.look; setCurl(root, 1 + 0.025 * Math.sin(t * 2.6 - 0.9));
  J.spin.position.y += 0.06 * k; J.spin.rotation.y = t * 1.4; J.halo.scale.set(1 + 0.16 * k, 1, 1 + 0.16 * k); P.glow.material.uniforms.A.value = 0.72 + 0.12 * k; P.glow.scale.setScalar(0.98 + 0.06 * k); P.pool.material.uniforms.A.value = 0.5;
}
// Collecting it: it curls shut, leaps, springs open to show its rune, holds, curls up and is gone, while the ring runs out over the ground. As collect() in _spells_scroll.js
export function collectPaper(root, t, { face = 0, from = 0 } = {}) {
  const J = root.userData.model.rest(), P = root.userData.paper, u = clamp(t, 0, COLLECT), part = (a, b) => clamp((u - a) / (b - a), 0, 1), shut = part(0, 0.13), leap = part(0.13, 0.4), wide = part(0.3, 0.58), away = part(0.92, 1.08), gone = part(1.02, COLLECT), q = wide - 1;
  let open = 1 - K.ease(shut); if (wide > 0) open = 1 + 2.2 * q * q * q + 1.2 * q * q; if (away > 0) open = 1 - K.ease(away); setCurl(root, clamp(open, 0, 1.06)); P.sheet.material = u > 0.3 ? P.open : P.look;
  let d = (face - from) % TAU; if (d < 0) d += TAU; J.spin.rotation.y = from + (d + TAU) * (1 - Math.pow(1 - leap, 2.2)); J.spin.position.y += -0.1 * Math.sin(shut * Math.PI / 2) * (1 - leap) + 0.62 * (1 - Math.pow(1 - leap, 2)) - 0.3 * gone * gone;
  const s = shut < 1 ? 0.16 * shut : 0.16 * (1 - part(0.13, 0.2)) - 0.14 * Math.sin(part(0.16, 0.32) * Math.PI), pop = (1 + 0.16 * sstep(0.3, 0.55, u)) * Math.max(0.001, 1 - gone * gone * (1.6 * gone - 0.6)); J.spin.scale.set(pop * (1 + s * 0.6), pop * (1 - s), pop * (1 + s * 0.6));
  const run = part(0.1, 0.5), k = mix(1, 2.1, 1 - (1 - run) * (1 - run)); J.halo.scale.set(k, 1, k); P.ring.scale.set(1, Math.max(0.001, 1 - run), 1); P.ring.visible = P.pool.visible = run < 1; P.pool.material.uniforms.A.value = 0.5 * (1 - run); P.glow.material.uniforms.A.value = 0.8 * (1 - gone); return t >= COLLECT;
}
