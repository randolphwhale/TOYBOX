// The spell scroll, all paper: one S of thick paper. Its top curls forward into a loop and its bottom curls back into another. A solid rune in one
// colour stands out of it on both sides, with a glow of that colour behind it and a ring of it on the ground that swells and draws in, as the old spell cards had.
//   const g = paperScroll({ id: 'gust', school: 'tempest' })      about 1.1 m tall, origin on the floor. id and school as in _spells_scroll.js
//     tone    { main, deep, lite } in place of the school's colour
//     face    'spell' | 'school' (the school's rune) | 'mystery' (a question mark, until it is collected)
//   idlePaper(g, t)      collectPaper(g, t, { face, from })       bob, sway and pulse; curl shut, leap, open, and the rune flies off (COLLECT seconds)
//   setCurl(g, 0..1)     0 = curled up tight, 1 = open            joints in g.userData.J: spin > body > rune; and halo, which holds the ring
import * as K from '../kit.js';
import { COLLECT, SPIN_Y } from './_spells_scroll.js';
import { runeOf, runeSkin, hasRune, outline, SIZE } from './_spells_runes.js';
const { THREE, TAU, clamp, mix, sstep } = K;

// ---------- one colour for each school: the rune, the ring and the glow. deep and lite are its shaded and its lit side
export const TONE = {
  ember: { main: '#ff4b14', deep: '#a81a04', lite: '#ffa04a' }, rime: { main: '#35bdf8', deep: '#0b62b4', lite: '#c4f4ff' }, tempest: { main: '#ffc20a', deep: '#b86200', lite: '#fff39a' }, tide: { main: '#2f74f5', deep: '#142c9c', lite: '#8cc8ff' },
  grove: { main: '#7fdc1c', deep: '#1f7a14', lite: '#e2ff96' }, dawn: { main: '#ff5f86', deep: '#ae1c4c', lite: '#ffc0c4' }, dusk: { main: '#9a48f2', deep: '#4c1696', lite: '#dcaaff' }, clockwork: { main: '#f28a1c', deep: '#94420a', lite: '#ffd183' }, mystery: { main: '#6a48ea', deep: '#2c1a8c', lite: '#b4a4ff' },
};
const PAPER = '#ffeec4', SHADE = '#e3b06a', EDGE = '#d99a50';

// ---------- the sheet: one closed solid. The middle is nearly flat, each end winds inward and stops, so you can look through the loop
const W = 0.32, H = 0.42, R = 0.145, TH = 0.036, TURN = 1.06 * TAU, FLAT = 2, CURL = 10, N = 2 * (FLAT + CURL) + 1; // half width, half the flat length, loop radius, thickness, how far it winds; steps
const TAIL = R * TURN * 0.82, FLARE = 0.12, BIG = 1.08; // paper in one loop, about; how much wider the loops are than the middle
function sheetGeo() {
  const g = new THREE.BufferGeometry(), I = [], n = N * 8; // each step has a front pair, a back pair and two edge pairs, so every edge is crisp
  for (let i = 0; i < N - 1; i++) for (let k = 0; k < 4; k++) { const a = i * 8 + k * 2, b = a + 8; I.push(a, a + 1, b + 1, a, b + 1, b); }
  for (const [e, f] of [[0, 1], [N - 1, -1]]) { const a = e * 8, q = [a, a + 3, a + 2, a + 1]; if (f < 0) q.reverse(); I.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s)); g.setIndex(I); return g;
}
// open 1 = open. Below that the flat part winds up into the loops. bow: how far the middle swells forward and back again, a lazy S
function lay(g, open, bow = 0.025) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, t = g.attributes.uv.array, h = Math.max(0.02, H * open), wound = TAIL + H - h, turn = TURN * mix(1.7, 1, open), r0 = mix(R * 0.95, R, open), r1 = clamp(2 * wound / turn - r0, r0 * 0.3, r0 * 0.68);
  const at = (i) => { // y, z, tangent, how far along the paper (0..1 over the flat part, more in the loops), half width
    const e = Math.sign(i - FLAT - CURL), a = Math.abs(i - FLAT - CURL); if (a <= FLAT) { const s = a / FLAT * h * e, u = s / h * Math.PI; return [s, bow * open * Math.sin(u), 1, bow * open * Math.PI / h * Math.cos(u), a / FLAT * e, W * (1 + FLARE * (a / FLAT) ** 2)]; }
    const f = (a - FLAT) / CURL * turn, r = mix(r0, r1, f / turn), m0 = Math.atan(bow * open * Math.PI / h * -1), w = f + m0 * Math.max(0, 1 - f / 1.2); return [e * (h + r * Math.sin(f)), e * (r0 - r * Math.cos(f)), Math.cos(w), Math.sin(w), e * (1 + f / turn), W * (1 + FLARE)];
  };
  for (let i = 0; i < N; i++) {
    const [y, z, ty, tz, s, half] = at(i), l = Math.hypot(ty, tz), ny = -tz / l, nz = ty / l;
    for (let k = 0; k < 8; k++) {
      const front = k < 2 || k === 4 || k === 7, edge = k > 3, side = [0, 1, 1, 0, 1, 1, 0, 0][k] ? 1 : -1, c = front ? 1 : -1, j = (i * 8 + k) * 3, o = (i * 8 + k) * 2;
      p[j] = side * half; p[j + 1] = y + c * ny * TH / 2; p[j + 2] = z + c * nz * TH / 2; n[j] = edge ? side : 0; n[j + 1] = edge ? 0 : c * ny; n[j + 2] = edge ? 0 : c * nz;
      t[o] = edge ? 0.985 : (side * 0.94 + 1) / 2; t[o + 1] = edge ? 0.5 : clamp((s + 2) / 4, 0.01, 0.99); // the same picture on both sides: the rune goes through, so its shadow falls in the same place
    }
  }
  for (const k of ['position', 'normal', 'uv']) g.attributes[k].needsUpdate = true; g.computeBoundingSphere(); g.boundingBox = null;
}
export const setCurl = (root, k) => lay(root.userData.sheet, k);

// ---------- its picture: warm paper, toasted at the edges and under the loops, with the rune's shadow. 256 x 512, the flat part is the middle half
const looks = new Map();
function lookOf(key, school) {
  const id = key + school; if (looks.has(id)) return looks.get(id); const tone = TONE[school] || TONE.clockwork;
  const map = K.paint(256, 512, (g) => {
    g.fillStyle = PAPER; g.fillRect(0, 0, 256, 512);
    for (const s of [0, 1]) { const y0 = s ? 384 : 128, y1 = s ? 322 : 190, q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, SHADE); q.addColorStop(1, K.hex(SHADE, 0)); g.fillStyle = q; g.fillRect(0, Math.min(y0, y1), 256, 62); }
    for (const s of [0, 1]) { const q = g.createLinearGradient(s ? 248 : 8, 0, s ? 218 : 38, 0); q.addColorStop(0, K.hex(SHADE, 0.75)); q.addColorStop(1, K.hex(SHADE, 0)); g.fillStyle = q; g.fillRect(s ? 218 : 0, 0, 38, 512); }
    const sx = 256 * 0.94 / (2 * W) * SIZE / 100, sy = 256 / (2 * H) * SIZE / 100; // the rune's own colour spills on the paper round it
    g.save(); g.translate(128 - 50 * sx, 256 - 50 * sy); g.scale(sx, sy); g.lineJoin = 'round'; for (let k = 9; k; k--) { outline(g, key, 1); g.strokeStyle = K.hex(k > 2 ? tone.main : tone.deep, k > 2 ? 0.05 : 0.2); g.lineWidth = k * 3; g.stroke(); } g.restore();
    g.fillStyle = EDGE; g.fillRect(250, 0, 6, 512);
  });
  const look = { paper: K.mat('#ffffff', { finish: 'matte', map, rim: 0.1, spec: 0, emissive: '#ffb27a', glow: 0.14 }), rune: K.mat('#ffffff', { finish: 'skin', map: runeSkin(key, tone), emissive: '#ffffff', glow: 0.38, rim: 0.06, spec: 0.05, env: 0 }), geo: runeOf(key).geo, tone }; looks.set(id, look); return look;
}

// ---------- the light. One quad behind the paper that always faces the eye, and on the ground a soft pool, a wave that runs out, and four sparks that rise
const FADE = '#include <colorspace_fragment>', HEAD = 'attribute vec3 q; varying vec2 u; varying float s, f; uniform float T; ', TAILV = 'gl_Position = projectionMatrix * c; }';
// it covers a little less than it shines, so it brightens what is behind it
const soft = (color, lite, vert, body) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { C: { value: new THREE.Color(color) }, L: { value: new THREE.Color(lite) }, A: { value: 1 }, T: { value: 0 } }, vertexShader: HEAD + vert + TAILV,
  fragmentShader: `varying vec2 u; varying float s, f; uniform vec3 C, L; uniform float A, T; void main() { float d = length(u), a = 0.0; vec3 c = C; ${body} a *= A; if (a < 0.004) discard; gl_FragColor = vec4(c, 1.0);\n${FADE}\ngl_FragColor = vec4(gl_FragColor.rgb * a, a * 0.85);\n}` });
// 0.45 m behind the middle, so no part of the paper is ever veiled
const GLOW_V = 'void main() { u = position.xy; s = 0.0; f = 0.0; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float k = length(modelMatrix[1].xyz); c.xy += position.xy * k; c.z -= 0.45 * k; ';
const GLOW_F = 'float e = max(0.0, 1.0 - d); a = e * e * (3.0 - 2.0 * e) * 0.95; c = mix(C, L, 0.3 * smoothstep(0.8, 0.3, d));';
// q: 0,0,0 for the quad on the ground; else where a spark starts (angle, how far on it is, size)
const POOL_V = `void main() { u = position.xy; vec4 c; if (q.z == 0.0) { s = 0.0; f = 0.0; c = modelViewMatrix * vec4(position.x * 0.95, 0.0, -position.y * 0.95, 1.0); } else { s = 1.0; f = fract(T * 0.42 + q.y); float r = 0.4 - 0.06 * f; c = modelViewMatrix * vec4(cos(q.x + f * 0.9) * r, 0.02 + f * 1.05, sin(q.x + f * 0.9) * r, 1.0); c.xy += position.xy * q.z * sin(3.1416 * min(1.0, f * 1.15 + 0.02)); } `;
const POOL_F = 'if (s > 0.5) { float k = pow(abs(u.x), 0.75) + pow(abs(u.y), 0.75); a = smoothstep(1.0, 0.86, k); c = mix(C, L, smoothstep(0.95, 0.55, k)); } else { float w = fract(T * 0.4), z = (d - mix(0.45, 1.0, w)) / 0.06; a = 0.55 * pow(max(0.0, 1.0 - d), 1.5) + 0.7 * exp(-z * z) * (1.0 - w) * smoothstep(0.0, 0.12, w) * smoothstep(1.0, 0.9, d); }';
const RING = 0.45, SPARKS = 4; let quad = null, ground = null, ringGeo = null;
function lightGeos() {
  if (quad) return; quad = new THREE.PlaneGeometry(2, 2); quad.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.5);
  const P = [], Q = [], I = []; for (let i = 0; i <= SPARKS; i++) { const b = i * 4; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x, y, 0); Q.push(i * TAU / SPARKS + 0.5, i * 0.37 % 1, i ? 0.075 : 0); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  ground = new THREE.BufferGeometry(); ground.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ground.setAttribute('q', new THREE.Float32BufferAttribute(Q, 3)); ground.setIndex(I); ground.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.3); ground.boundingBox = new THREE.Box3(new THREE.Vector3(-0.95, 0, -0.95), new THREE.Vector3(0.95, 0.1, 0.95));
  const n = 24, V = [], F = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; for (const [r, y] of [[RING - 0.038, -0.02], [RING, 0.024], [RING + 0.038, -0.02]]) V.push(Math.sin(a) * r, y, Math.cos(a) * r); const b = i * 3, c = (i + 1) % n * 3; F.push(b, c + 1, b + 1, b, c, c + 1, b + 1, c + 2, b + 2, b + 1, c + 1, c + 2); } // a low ridge, open below
  ringGeo = new THREE.BufferGeometry(); ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); ringGeo.setIndex(F.flatMap((_, i) => (i % 3 ? [] : [F[i], F[i + 2], F[i + 1]]))); ringGeo.computeVertexNormals();
}

export function paperScroll({ id = null, school = 'clockwork', face = 'spell', tone = null } = {}) {
  const hidden = face === 'mystery', sch = TONE[school] ? school : 'clockwork', open = lookOf(hasRune(id) && face !== 'school' ? id : sch, sch), look = hidden ? lookOf('mystery', 'mystery') : open, c = tone || look.tone; lightGeos();
  const M = new K.Model('scroll'); M.joint('spin', null, [0, SPIN_Y + 0.12, 0]); M.joint('body', 'spin'); M.J.body.scale.setScalar(BIG); M.J.body.userData.rest.s.setScalar(BIG); M.joint('rune', 'body'); M.joint('halo', null, [0, 0.06, 0]);
  const add = (geo, m, name, parent, shadow = false) => { const o = new THREE.Mesh(geo, m); o.name = name; o.castShadow = shadow; o.userData.keep = true; parent.add(o); return o; };
  const sheet = add(sheetGeo(), look.paper, 'sheet', M.J.body, true), rune = add(look.geo, look.rune, 'print', M.J.rune, true), glow = add(quad, soft(c.main, c.lite, GLOW_V, GLOW_F), 'glow', M.J.spin), pool = add(ground, soft(c.main, c.lite, POOL_V, POOL_F), 'pool', M.J.halo), ring = add(ringGeo, K.glow(c.main, { side: THREE.DoubleSide }), 'ring', M.J.halo); pool.position.y = -0.03;
  Object.assign(M.root.userData, { sheet: sheet.geometry, paper: { sheet, rune, glow, pool, ring, look, open } }); lay(sheet.geometry, 1); return M.root;
}
const wear = (P, k) => { P.sheet.material = k.paper; P.rune.material = k.rune; P.rune.geometry = k.geo; };
export function idlePaper(root, t) {
  const J = root.userData.model.rest(), P = root.userData.paper, k = Math.sin(t * 2.6), l = Math.sin(t * 2.6 - 0.9); wear(P, P.look); setCurl(root, 1 + 0.03 * l);
  J.spin.position.y += 0.06 * k; J.spin.rotation.y = t * 1.4; J.body.rotation.z = 0.07 * Math.sin(t * 1.3); J.rune.scale.setScalar(1 + 0.045 * l); J.halo.scale.set(1 + 0.16 * k, 1, 1 + 0.16 * k); P.ring.visible = P.pool.visible = true; P.ring.scale.y = 1;
  const g = P.glow.material.uniforms, q = P.pool.material.uniforms; g.A.value = 0.86 + 0.1 * k; g.T.value = q.T.value = t; q.A.value = 1; P.glow.scale.setScalar(1.02 + 0.06 * k);
}
// Collecting it: it curls shut, leaps, springs open and its rune jumps out at you; then the paper curls away and the rune alone swells and is gone, while the ring runs out over the ground
export function collectPaper(root, t, { face = 0, from = 0 } = {}) {
  const J = root.userData.model.rest(), P = root.userData.paper, u = clamp(t, 0, COLLECT), part = (a, b) => clamp((u - a) / (b - a), 0, 1), shut = part(0, 0.13), leap = part(0.13, 0.4), wide = part(0.3, 0.58), away = part(0.84, 1), gone = part(1.04, COLLECT), back = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
  let open = 1 - K.ease(shut); if (wide > 0) open = back(wide); if (away > 0) open = 1 - K.ease(away); setCurl(root, clamp(open, 0, 1.06)); wear(P, u > 0.3 ? P.open : P.look);
  let d = (face - from) % TAU; if (d < 0) d += TAU; J.spin.rotation.y = from + (d + TAU) * (1 - Math.pow(1 - leap, 2.2)); J.spin.position.y += -0.1 * Math.sin(shut * Math.PI / 2) * (1 - leap) + 0.62 * (1 - Math.pow(1 - leap, 2));
  const s = shut < 1 ? 0.16 * shut : 0.16 * (1 - part(0.13, 0.2)) - 0.14 * Math.sin(part(0.16, 0.32) * Math.PI); J.spin.scale.set(1 + s * 0.6, 1 - s, 1 + s * 0.6); P.sheet.scale.setScalar(Math.max(0.001, 1 - part(0.94, 1.04)));
  const out = sstep(0.4, 0.62, u), size = u < 0.3 ? Math.max(0.001, 1 - shut * 1.02) : Math.max(0.001, back(part(0.34, 0.6)) * (1 + 0.28 * out + 0.2 * sstep(0.84, 1.04, u)) * (1 - gone * gone)); J.rune.scale.setScalar(size); J.rune.position.z = 0.1 * out + 0.12 * sstep(0.84, 1.04, u); J.rune.rotation.z = 0.22 * Math.sin(part(0.36, 0.8) * TAU) * (1 - part(0.36, 0.8));
  const run = part(0.1, 0.5), k = mix(1, 2.1, 1 - (1 - run) * (1 - run)), g = P.glow.material.uniforms, q = P.pool.material.uniforms; J.halo.scale.set(k, 1, k); P.ring.scale.set(1, Math.max(0.001, 1 - run), 1); P.ring.visible = P.pool.visible = run < 1; g.T.value = q.T.value = t; q.A.value = 1 - run; g.A.value = 1 - gone; P.glow.scale.setScalar(1 + 0.35 * out); return t >= COLLECT;
}
