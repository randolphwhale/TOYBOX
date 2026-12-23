import { THREE, Model, M, tube, extrude, starPts, V3, sstep } from '../worldkit.js';
import { crisp, lay } from './_gates_craft.js';
import { cut, mould, facets, band, rod, sheen, keystone, ST, CO, GO, FE, LI, SUN, VIEW_H, stoneTex, colourTex, viewTex, cloudTex1, cloudTex2, lightMat, lightTex, goldTex } from './_gates_progress_door.js';
// Level Door: a round arch of cut stone. Moulded bases, coursed pillars, capitals, voussoirs and a polished keystone in the level's colour;
// lanterns stand on the shoulders, and a carpet runs into a deep doorway that looks onto morning light above the clouds.
const FLOOR = 0.18, SPRING = 2.78, IN = 1.15, OUT = 1.54, ZF = 0.47, ZB = -0.45, VIEW = -0.36, N = 12, KEY = 0.195; // KEY: half angle of the keystone
const TONES = [0xffffff, 0xfff0dc, 0xffe9dc, 0xfffaf0, 0xf7e6d2];
const lerp = (a, b, t) => a + (b - a) * t;
const doorway = (r, y0 = FLOOR, n = 20) => { const p = [{ x: r, y: y0, nx: 1, ny: 0 }]; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; p.push({ x: Math.cos(a) * r, y: SPRING + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) }); } p.push({ x: -r, y: y0, nx: -1, ny: 0 }); return p; };
function opening(r, at, y0 = FLOOR, y1 = SPRING + r) { // a flat arch-shaped sheet facing +Z, pictured from edge to edge
  const s = new THREE.Shape(doorway(r, y0).map((p) => new THREE.Vector2(p.x, p.y))); return lay(new THREE.ShapeGeometry(s), (p) => at((p.x + r) / (2 * r), (p.y - y0) / (y1 - y0)));
}
function pillar(m, s, stone) {
  const o = (t = 0) => ({ s: [s, 1, 1], tone: TONES[t % 5] }), out = (y) => lerp(1.83, 1.75, (y - 0.56) / 1.86);
  m.add(mould([[FLOOR, 1.15, 1.87, -0.52, 0.56], [0.44, 1.15, 1.87, -0.52, 0.56], [0.48, 1.15, 1.85, -0.5, 0.54], [0.56, 1.15, 1.83, -0.46, 0.48]], ST.base, { top: ST.plain }), stone, o());
  for (let i = 0; i < 4; i++) { const y0 = 0.56 + i * 0.465, y1 = y0 + 0.465, wide = i % 2 === 0, d = wide ? 0.018 : 0, X = wide ? [IN, 0] : [IN, i === 1 ? 1.4 : 1.56, 0];
    for (let k = 0; k < X.length - 1; k++) { const a = X[k], last = k === X.length - 2, b0 = last ? out(y0) + d : X[k + 1], b1 = last ? out(y1) + d : X[k + 1];
      m.add(cut([[a, y0], [b0, y0], [b1, y1], [a, y1]], ZB - d, ZF + d, 0.022, (x, y) => [(x - a) / (b0 - a), (y - y0) / (y1 - y0)], ST.block[(i + k * 2 + (s > 0 ? 1 : 0)) % 4], { skip: [...(wide ? [] : [0, 2]), ...(last ? [] : [1]), ...(k ? [3] : [])] }), stone, o(i * 2 + k + (s > 0 ? 1 : 3))); } }
  m.add(mould([[2.42, 1.15, 1.79, -0.49, 0.51], [2.49, 1.13, 1.8, -0.5, 0.52], [2.5, 1.15, 1.76, -0.46, 0.48], [2.62, 1.1, 1.86, -0.54, 0.56], [2.63, 1.08, 1.88, -0.56, 0.58], [2.75, 1.08, 1.88, -0.56, 0.58], [SPRING, 1.1, 1.86, -0.54, 0.56]], ST.cap, { top: ST.plain, bottom: true, vs: [0.05, 0.17, 0.27, 0.56, 0.64, 0.92, 1] }), stone, o());
}
function arch(m, stone) { // every block on one curve, so the joints are only narrow cuts in a single ring
  for (const s of [1, -1]) for (let i = 0; i < N / 2; i++) {
    const span = (Math.PI / 2 - KEY) / (N / 2), a = i * span, b = a + span, c = (a + b) / 2, P = (t, r) => [Math.cos(t) * r, SPRING + Math.sin(t) * r];
    m.add(cut([P(a, IN), P(a, OUT), P(c, OUT), P(b, OUT), P(b, IN), P(c, IN)], ZB, ZF, 0.014, (x, y) => [(Math.atan2(y - SPRING, x) - a) / span, (Math.hypot(x, y - SPRING) - IN) / (OUT - IN)], ST.block[(i * 3 + (s > 0 ? 0 : 2)) % 4], { skip: [0, 3] }), stone, { s: [s, 1, 1], tone: TONES[(i * 2 + (s > 0 ? 0 : 1)) % 5] });
  }
}
// The carpet is a taut runner: flat on the sill, over the nose of each step, then flat on the ground. [z, height, what is under it]
const RUG = [[VIEW, 0.2, FLOOR], [0.76, 0.204, FLOOR], [0.8, 0.198, FLOOR], [0.8, 0.198, 0.1], [0.84, 0.186, 0.1], [1.08, 0.104, 0.1], [1.08, 0.104, 0], [1.19, 0.066, 0], [1.24, 0.055, 0], [1.55, 0.055, 0], [1.58, 0.04, 0], [1.585, 0, 0]];
function carpet(half) {
  const pos = [], uv = [], L = [0]; for (let i = 1; i < RUG.length; i++) L.push(L[i - 1] + Math.hypot(RUG[i][0] - RUG[i - 1][0], RUG[i][1] - RUG[i - 1][1])); const T = L[L.length - 1], v = (i) => 1 - L[i] / T;
  const quad = (q, t) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...q[i]); uv.push(...t[i]); } };
  for (let i = 0; i < RUG.length - 1; i++) { const [za, ya, la] = RUG[i], [zb, yb, lb] = RUG[i + 1]; if (za === zb) continue;
    quad([[-half, yb, zb], [half, yb, zb], [half, ya, za], [-half, ya, za]], [CO.rug(0, v(i + 1)), CO.rug(1, v(i + 1)), CO.rug(1, v(i)), CO.rug(0, v(i))]);
    if (zb > 0.5) for (const s of [1, -1]) { const q = [[s * half, lb, zb], [s * half, la, za], [s * half, ya, za], [s * half, yb, zb]]; quad(s > 0 ? q : [q[1], q[0], q[3], q[2]], [0, 1, 2, 3].map(() => CO.rug(0.03, 0.3))); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return crisp(g, 0.6);
}
// Small stars fall slowly toward the light and are gone before they reach the clouds: [angle round the sun, size, start in the cycle]
const STARS = [[92, 0.13, 0], [58, 0.17, 0.3], [124, 0.15, 0.56], [74, 0.1, 0.72], [108, 0.18, 0.86], [134, 0.1, 0.18], [47, 0.11, 0.62]].map(([a, size, at], i) => { const t = a * Math.PI / 180, x = Math.cos(t), y = Math.sin(t); let far = 1; while (Math.hypot(x * far, Math.max(0, SUN + y * far - SPRING)) < IN - 0.26) far += 0.01; return { x, y, size, at, far, near: (0.74 + (i * 3 % 7) * 0.05) / y }; });
const CLOUDS = [['clouds1', 0.15, -0.29, 0.2, 0.012], ['clouds2', -0.3, -0.225, 0.02, 0.018]], LONG = 3, HIGH = 0.75; // node, metres a second, depth, lift, bob
function tick(g, t) {
  for (const [n, v, , , bob] of CLOUDS) { const node = g.getObjectByName(n); if (!node?.children[0]) continue; const uv = node.children[0].geometry.attributes.uv, p = node.children[0].geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setX(i, p.getX(i) / LONG + 0.5 - (t * v / LONG) % 1); uv.needsUpdate = true; node.position.y = node.userData.y + Math.sin(t * 1.1 + v * 9) * bob; }
  const glow = g.getObjectByName('glow'); if (glow) { const k = 0.5 - 0.5 * Math.cos(t * Math.PI * 2 / 3.6); glow.scale.setScalar(lerp(0.7, 1.12, k)); }
  const s = g.getObjectByName('stars')?.children[0]?.geometry; if (s) { const p = s.attributes.position, c = s.attributes.color, C = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    STARS.forEach((q, i) => { const u = (t / 5.5 + q.at) % 1, r = lerp(q.far, q.near, u), k = sstep(0, 0.18, u) * (1 - sstep(0.6, 0.98, u)), z = q.size * lerp(1, 0.6, u) * (0.9 + 0.1 * Math.sin(t * 5 + i * 2)); C.forEach(([a, b], j) => { p.setXY(i * 6 + j, q.x * r + a * z, q.y * r + b * z); c.setXYZ(i * 6 + j, k, k, k); }); }); p.needsUpdate = c.needsUpdate = true; }
  const lock = g.getObjectByName('lock'); if (lock) { const u = t % 4; lock.rotation.z = u < 0.7 ? Math.sin(u * 27) * 0.09 * (1 - u / 0.7) : 0; }
}
function build({ state = '', color = 0x9b6bff } = {}) {
  const m = new Model(), locked = state === 'locked', stone = M(0xffffff, { tex: stoneTex(), glow: 0.2 }), hue = M(0xffffff, { tex: colourTex(color), glow: 0.16 }), gold = M(0xffffff, { tex: goldTex(), kind: 'gloss', reflect: 0.1, glow: 0.34 });
  // plinth: two steps
  m.add(mould([[0, -1.9, 1.9, -0.8, 1.05], [0.08, -1.9, 1.9, -0.8, 1.05], [0.1, -1.88, 1.88, -0.78, 1.03]], ST.step, { top: ST.floor, bottom: true }), stone);
  m.add(mould([[0.1, -1.89, 1.89, -0.7, 0.8], [0.16, -1.89, 1.89, -0.7, 0.8], [FLOOR, -1.87, 1.87, -0.68, 0.78]], ST.step, { top: ST.floor }), stone);
  pillar(m, 1, stone); pillar(m, -1, stone); arch(m, stone);
  const kx = (r) => Math.tan(KEY) * r, k0 = IN - 0.06, k1 = OUT + 0.13;
  m.add(keystone([[-kx(k0), SPRING + k0], [kx(k0), SPRING + k0], [kx(k1), SPRING + k1], [-kx(k1), SPRING + k1]], ZB - 0.05, ZF + 0.07, { ch: 0.028, rim: 0.062, step: 0.024, sink: 0.03, at: CO.key, // sides in the order: bottom, right, top, left
    T: { edge: [[0.6, 0.56, 0.7], [0.95, 0.92, 1], [2, 1.95, 1.7], [1.6, 1.56, 1.45]], rim: [1.12, 1.12, 1.1], step: [[1.7, 1.66, 1.5], [1.35, 1.32, 1.25], [0.42, 0.38, 0.55], [0.55, 0.5, 0.66]], low: [1.02, 1.02, 1.05], high: [0.74, 0.72, 0.84], side: [[0.7, 0.68, 0.8], [0.95, 0.95, 1], [1.3, 1.3, 1.22], [0.95, 0.95, 1]] } }), hue);
  // closed back, and the coloured frame inside the reveal
  m.add(opening(IN + 0.02, ST.wall), stone, { p: [0, 0, -0.4], r: [0, Math.PI, 0] });
  m.add(band(doorway(IN), [[0.02, -0.06, 0], [-0.05, -0.06, 0.25], [-0.09, -0.1, 0.66], [-0.09, VIEW - 0.02, 1]], CO.frame), hue);
  m.add(carpet(0.88), hue, { ao: false, shade: (x, y, z, nx, ny) => (Math.abs(nx) > 0.5 ? 0.62 : lerp(0.7, 1, Math.max(0, ny))) * (locked && z < 0.2 ? 0.5 : 1) });
  // the view, in four depths: sky with the sun, its halo and stars, far clouds, near clouds
  m.add(opening(IN - 0.05, (u, v) => [u, v], FLOOR, FLOOR + VIEW_H), M(0xffffff, { tex: viewTex(color), kind: 'glow' }), { p: [0, 0, VIEW], ao: false, shadow: false, ...(locked ? { tone: 0x7470a0 } : {}) });
  if (!locked) {
    const flat = { ao: false, shadow: false }, R = IN - 0.07;
    m.add(lay(new THREE.PlaneGeometry(2, 2), (p) => LI.halo(p.x / 2 + 0.5, p.y / 2 + 0.5)), M(0xffffff, { tex: lightTex(), kind: 'glow', opacity: 1 }), { ...flat, in: m.node('glow', [0, SUN, VIEW + 0.02]) });
    m.add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(STARS.flatMap(() => [-0.1, 1, 0, 0.1, 1, 0, 0.1, 1.2, 0, -0.1, 1, 0, 0.1, 1.2, 0, -0.1, 1.2, 0]), 3)).setAttribute('uv', new THREE.Float32BufferAttribute(STARS.flatMap(() => [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].flatMap(([u, v]) => LI.star(u, v))), 2)), lightMat(), { ...flat, in: m.node('stars', [0, SUN, VIEW + 0.035]) });
    for (const [n, , z, lift] of CLOUDS) { const node = m.node(n, [0, FLOOR + lift + HIGH / 2 - 0.03, z]); node.userData.y = node.position.y; m.add(lay(new THREE.PlaneGeometry(2 * R, HIGH), (p) => [p.x / LONG + 0.5, p.y / HIGH + 0.5]), M(0xffffff, { tex: (n === 'clouds1' ? cloudTex1 : cloudTex2)(color), kind: 'glow', opacity: 1 }), { ...flat, in: node }); }
  }
  const lamps = m.node('lamps'); for (const s of [-1, 1]) m.add(facets([[0.13, 0, 0.02], [0.13, 0.05, 0.1], [0.1, 0.08, 0.15], [0.145, 0.34, 0.57], [0.185, 0.36, 0.62], [0.17, 0.4, 0.7], [0.05, 0.52, 0.84], [0.055, 0.56, 0.9], [0, 0.62, 1]], 6, locked ? GO.out : GO.lit), gold, { in: lamps, p: [s * 1.72, SPRING, 0.06], ao: false, s: 1.1 });
  if (state === 'cleared') m.add(lay(crisp(extrude(starPts(0.22, 0.118), 0.1, { bevel: 0.04, round: 0.012, steps: 1, bseg: 1 })), (p) => GO.star(p.x * 2.2 + 0.5, p.y * 2.2 + 0.5)), gold, { in: lamps, p: [0, SPRING + 1.385, ZF + 0.09], ao: false });
  if (locked) {
    const bars = m.node('bars'), z = 0.2, o = { in: bars, ao: false }, plate = (w, h) => lay(new THREE.PlaneGeometry(w, h), () => FE.socket(0.5, 0.5));
    for (const x of [-0.84, -0.42, 0, 0.42, 0.84]) { const r = x ? IN : k0, top = SPRING + Math.sqrt(r * r - x * x), a = Math.atan2(top - SPRING, x); m.add(rod(0.055, 0.3, top + 0.03, FE.rod), gold, { ...o, p: [x, 0, z] });
      m.add(plate(0.2, 0.2), gold, { ...o, p: [Math.cos(a) * (r - 0.006), SPRING + Math.sin(a) * (r - 0.006), z], r: [Math.PI / 2, 0, a - Math.PI / 2], order: 'ZYX' }); }
    for (const [y, h] of [[0.235, 0.15], [0.86, 0.15], [2.02, 0.15]]) { m.add(cut([[-IN - 0.02, y], [IN + 0.02, y], [IN + 0.02, y + h], [-IN - 0.02, y + h]], z - 0.06, z + 0.085, 0.022, (x, q) => [x / (2 * IN + 0.04) + 0.5, (q - y) / h], FE.strap, { skip: [1, 3], back: false, side: (u, w) => FE.strap(u, 0.9) }), gold, o);
      for (const s of [-1, 1]) m.add(plate(0.27, h + 0.1), gold, { ...o, p: [s * (IN - 0.004), y + h / 2, z + 0.01], r: [0, -s * Math.PI / 2, 0] }); }
    m.add(cut([[-0.13, 2], [0.13, 2], [0.13, 2.19], [-0.13, 2.19]], z + 0.05, z + 0.29, 0.025, (x, y) => [0.5, (y - 2) / 0.19], FE.strap, { back: false, side: () => FE.strap(0.5, 0.45) }), gold, o); // the eye the shackle passes through
    const lock = m.node('lock', [0, 2.09, z + 0.12], bars); // hangs from the upper strap
    m.add(lay(crisp(extrude([[-0.33, 0, 0.12], [0.33, 0, 0.12], [0.36, 0.56, 0.07], [-0.36, 0.56, 0.07]], 0.22, { bevel: 0.035, bseg: 1, steps: 3 })), (p, n) => (Math.abs(n.z) > 0.5 ? GO.lock(p.x / 0.74 + 0.5, p.y / 0.57) : GO.side(p.z * 4 + 0.5, p.y / 0.57))), gold, { in: lock, p: [0, -1.19, 0.05], s: 1.3, ao: false });
    m.add(sheen(tube([[-0.2, -0.12, 0], [-0.2, 0.1, 0], [-0.14, 0.25, 0], [0, 0.31, 0], [0.14, 0.25, 0], [0.2, 0.1, 0], [0.2, -0.12, 0]], 0.055, 0.055, { seg: 7, rings: 12, caps: false, up: V3(0, 0, 1) }), FE.ball), gold, { in: lock, p: [0, -0.39, 0.05], s: 1.3, ao: false });
  }
  const g = m.done({ ao: 0.42 }); ['glow', 'stars', 'clouds1', 'clouds2'].forEach((n, i) => g.getObjectByName(n)?.traverse((x) => { x.renderOrder = i + 1; if (x.isMesh) x.frustumCulled = n !== 'stars'; })); tick(g, 0); return g;
}
export { tick };
const HALF = (Math.PI / 2 - KEY) / 6, RING = 1.525; // three boxes a side follow the ring; each is turned to its middle
export default {
  id: 'progress_door', label: 'Level Door', family: 'Level flow', size: [3.85, 4.45, 2.39], build, tick, animate: tick,
  variants: [{ label: 'Open', opts: {} }, { label: 'Open, another level colour', opts: { color: 0x3f9bf0 } }, { label: 'Locked', opts: { state: 'locked' } }, { label: 'Cleared', opts: { state: 'cleared' } }],
  palette: [{ key: 'color', label: 'Level colour', design: '#9b6bff' }],
  hitbox: ({ state } = {}) => [
    { type: 'box', size: [3.8, 0.1, 1.85], pos: [0, 0, 0.125], note: 'lower step' }, { type: 'box', size: [3.78, FLOOR - 0.1, 1.5], pos: [0, 0.1, 0.05], note: 'upper step' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.7, SPRING - FLOOR, 1.02], pos: [s * 1.5, FLOOR, 0.01], note: 'pillar' })),
    ...[-1, 1].flatMap((s) => [1, 3, 5].map((k) => { const a = k * HALF, L = 2 * RING * Math.tan(HALF), r = (IN + RING) / 2; return { type: 'box', size: [RING - IN, L, 0.92], pos: [s * (Math.cos(a) * r + Math.sin(a) * L / 2), SPRING + Math.sin(a) * r - Math.cos(a) * L / 2, 0.01], rot: [0, 0, s * a], note: 'arch stones' }; })),
    { type: 'box', size: [0.6, 0.58, 1.04], pos: [0, SPRING + IN - 0.06, 0.01], note: 'keystone' },
    { type: 'box', size: [2.2, 3.65, 0.1], pos: [0, FLOOR, -0.38], note: 'back wall' },
    ...(state === 'locked' ? [{ type: 'box', size: [2.3, 3.6, 0.3], pos: [0, FLOOR, 0.2], note: 'bars, only while locked' }] : []),
  ],
  blurb: 'A stone archway that leads to another level, with a keystone and carpet in the level\'s colour. The old plain columns are now cut stone, and the flat spinning disc is a sunrise with drifting clouds and stars that fall toward the light.',
  notes: 'A round arch built from cut stone blocks, with a polished keystone and a carpet in the colour of the level. The open doorway looks onto morning light above drifting clouds. A locked one goes dark behind iron bars and a gold padlock, its lanterns out; a cleared one wears a gold star on the keystone.',
};
