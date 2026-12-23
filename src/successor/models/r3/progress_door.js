import { THREE, Model, M, tube, extrude, starPts, V3 } from '../worldkit.js';
import { crisp, lay } from './_gates_craft.js';
import { cut, mould, facets, band, ST, CO, GO, stoneTex, colourTex, viewTex, cloudTex, moteTex, goldTex } from './_gates_progress_door.js';
// Level Door: a round arch of cut stone. Moulded bases, coursed pillars, capitals, voussoirs and a polished keystone in the level's colour;
// lanterns stand on the shoulders, and a carpet runs out of a deep doorway that looks onto morning light above the clouds.
const FLOOR = 0.18, SPRING = 2.78, IN = 1.15, OUT = 1.54, ZF = 0.47, ZB = -0.45, VIEW = -0.24, N = 12, KEY = 0.2; // KEY: half angle of the keystone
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
      m.add(cut([[a, y0], [b0, y0], [b1, y1], [a, y1]], ZB - d, ZF + d, 0.026, (x, y) => [(x - a) / (b0 - a), (y - y0) / (y1 - y0)], ST.block[(i + k * 2 + (s > 0 ? 1 : 0)) % 4], { skip: [...(wide ? [] : [0, 2]), ...(last ? [] : [1]), ...(k ? [3] : [])] }), stone, o(i * 2 + k + (s > 0 ? 1 : 3))); } }
  m.add(mould([[2.42, 1.15, 1.79, -0.49, 0.51], [2.49, 1.13, 1.8, -0.5, 0.52], [2.5, 1.15, 1.76, -0.46, 0.48], [2.62, 1.1, 1.86, -0.54, 0.56], [2.63, 1.08, 1.88, -0.56, 0.58], [2.75, 1.08, 1.88, -0.56, 0.58], [SPRING, 1.1, 1.86, -0.54, 0.56]], ST.cap, { top: ST.plain, bottom: true, vs: [0.05, 0.17, 0.27, 0.56, 0.64, 0.92, 1] }), stone, o());
}
function arch(m, stone) {
  for (const s of [1, -1]) for (let i = 0; i < N / 2; i++) {
    const span = (Math.PI / 2 - KEY) / (N / 2), a = i * span, b = a + span, c = (a + b) / 2, d = i % 2 ? 0 : 0.025, P = (t, r) => [Math.cos(t) * r, SPRING + Math.sin(t) * r];
    m.add(cut([P(a, IN), P(a, OUT + d), P(c, OUT + d), P(b, OUT + d), P(b, IN), P(c, IN)], ZB - d, ZF + d, 0.026, (x, y) => [(Math.atan2(y - SPRING, x) - a) / span, (Math.hypot(x, y - SPRING) - IN) / (OUT - IN)], ST.block[(i * 3 + (s > 0 ? 0 : 2)) % 4], { skip: i % 2 ? [0, 3] : [] }), stone, { s: [s, 1, 1], tone: TONES[(i * 2 + (s > 0 ? 0 : 1)) % 5] });
  }
}
function build({ state = '', color = 0x9b6bff } = {}) {
  const m = new Model(), locked = state === 'locked', stone = M(0xffffff, { tex: stoneTex(), glow: 0.2 }), hue = M(0xffffff, { tex: colourTex(color), glow: 0.16 }), gold = M(0xffffff, { tex: goldTex(), kind: 'gloss', reflect: 0.12, glow: 0.3 });
  // plinth: two steps
  m.add(mould([[0, -1.9, 1.9, -0.8, 1.05], [0.08, -1.9, 1.9, -0.8, 1.05], [0.1, -1.88, 1.88, -0.78, 1.03]], ST.step, { top: ST.floor, bottom: true }), stone);
  m.add(mould([[0.1, -1.89, 1.89, -0.7, 0.8], [0.16, -1.89, 1.89, -0.7, 0.8], [FLOOR, -1.87, 1.87, -0.68, 0.78]], ST.step, { top: ST.floor }), stone);
  pillar(m, 1, stone); pillar(m, -1, stone); arch(m, stone);
  const kx = (r) => Math.tan(KEY) * r, k0 = IN - 0.07, k1 = OUT + 0.24;
  m.add(cut([[-kx(k0), SPRING + k0], [kx(k0), SPRING + k0], [kx(k1), SPRING + k1], [-kx(k1), SPRING + k1]], ZB - 0.11, ZF + 0.13, 0.07, (x, y) => [x / kx(k1) / 2 + 0.5, (y - SPRING - k0) / (k1 - k0)], CO.key), hue);
  // closed back, and the coloured frame inside the reveal
  m.add(opening(IN + 0.02, ST.wall), stone, { p: [0, 0, -0.37], r: [0, Math.PI, 0] });
  m.add(band(doorway(IN), [[0.02, -0.06, 0], [-0.05, -0.06, 0.25], [-0.09, -0.1, 0.66], [-0.09, VIEW - 0.02, 1]], CO.frame), hue);
  // carpet: follows the floor, over the steps and out onto the ground
  const Z = [[VIEW, FLOOR + 0.02], [0.79, FLOOR + 0.03], [0.83, FLOOR - 0.02], [0.85, 0.13], [1.05, 0.13], [1.09, 0.1], [1.12, 0.035], [1.62, 0.03], [1.65, 0]], w = () => 0.92, pos = [], uv = [];
  const quad = (a, b, c, d, t) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...[a, b, c, d][i]); uv.push(...t[i]); } };
  for (let i = 0; i < Z.length - 1; i++) { const [za, ya] = Z[i], [zb, yb] = Z[i + 1], v = (z) => 1 - (z - VIEW) / (1.65 - VIEW), A = w(za), B = w(zb), lo = (y) => Math.max(0, y - 0.035); quad([-B, yb, zb], [B, yb, zb], [A, ya, za], [-A, ya, za], [CO.rug(0, v(zb)), CO.rug(1, v(zb)), CO.rug(1, v(za)), CO.rug(0, v(za))]);
    for (const s of [1, -1]) { const q = [[s * B, lo(yb), zb], [s * A, lo(ya), za], [s * A, ya, za], [s * B, yb, zb]]; quad(...(s > 0 ? q : [q[1], q[0], q[3], q[2]]), [0, 1, 2, 3].map(() => CO.rug(0.02, 0.5))); } }
  const rug = new THREE.BufferGeometry(); rug.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rug.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.add(crisp(rug, 0.2), hue, { ao: false, shade: (x, y, z, nx, ny) => lerp(0.62, 1, Math.max(0, ny)) });
  // the view
  m.add(opening(IN - 0.05, (u, v) => [u, v]), M(0xffffff, { tex: viewTex(color), kind: 'glow' }), { p: [0, 0, VIEW], ao: false, shadow: false, ...(locked ? { tone: 0x7470a0 } : {}) });
  if (!locked) {
    const R = IN - 0.06; m.add(lay(new THREE.PlaneGeometry(2 * R, 0.55), (p) => [p.x / R / 2 + 0.5, 0.5 + p.y / 0.57]), M(0xffffff, { tex: cloudTex(color), kind: 'glow', opacity: 1 }), { in: m.node('swirl', [0, FLOOR + 0.27, VIEW + 0.012]), ao: false, shadow: false });
    m.add(opening(R, (u, v) => [u, v * 1.6], 0, SPRING - FLOOR + R).translate(0, -SPRING + FLOOR + 0, 0), M(0xffffff, { tex: moteTex(), kind: 'glow', opacity: 0.9 }), { in: m.node('swirl2', [0, SPRING - 0, VIEW + 0.024]), ao: false, shadow: false });
  }
  for (const s of [-1, 1]) m.add(facets([[0.13, 0, 0.02], [0.13, 0.05, 0.1], [0.1, 0.08, 0.15], [0.145, 0.34, 0.57], [0.185, 0.36, 0.62], [0.17, 0.4, 0.7], [0.05, 0.52, 0.84], [0.055, 0.56, 0.9], [0, 0.62, 1]], 6, locked ? GO.out : GO.lit), gold, { in: m.node(s < 0 ? 'lampL' : 'lampR', [s * 1.72, SPRING, 0.06]), ao: false, s: 1.1 });
  if (state === 'cleared') m.add(lay(crisp(extrude(starPts(0.22, 0.118), 0.1, { bevel: 0.04, round: 0.012, steps: 1, bseg: 1 })), (p) => GO.star(p.x * 2.2 + 0.5, p.y * 2.2 + 0.5)), gold, { p: [0, SPRING + 1.42, ZF + 0.16], ao: false });
  const bars = m.node('bars'); bars.visible = locked;
  if (locked) {
    const iron = M(0xa3b0d0, { kind: 'metal', reflect: 0.4 }), z = 0.2;
    for (const x of [-0.84, -0.42, 0, 0.42, 0.84]) { const top = SPRING + Math.sqrt(IN * IN - x * x) + 0.03; m.add(facets([[0.055, 0, 0], [0.055, top - FLOOR, 1]], 8, (u, v) => [u, v], 0.3), iron, { in: bars, p: [x, FLOOR, z], shade: (a, y) => lerp(0.72, 1, y / 2) }); }
    for (const y of [0.62, 2.02]) m.add(cut([[-IN - 0.03, y], [IN + 0.03, y], [IN + 0.03, y + 0.15], [-IN - 0.03, y + 0.15]], z - 0.085, z + 0.085, 0.022, () => [0, 0], (u, v) => [u, v]), iron, { in: bars, tone: 0xe4e8ff, shade: (x) => lerp(1, 0.45, Math.max(0, Math.abs(x) - 1) * 6) });
    m.add(cut([[-0.13, 2], [0.13, 2], [0.13, 2.19], [-0.13, 2.19]], z + 0.05, z + 0.29, 0.025, () => [0, 0], (u, v) => [u, v], { back: false }), iron, { in: bars }); // the eye the shackle passes through
    const lock = m.node('lock', [0, 2.09, z + 0.12], bars); // hangs from the lower strap
    m.add(lay(crisp(extrude([[-0.33, 0, 0.12], [0.33, 0, 0.12], [0.36, 0.56, 0.07], [-0.36, 0.56, 0.07]], 0.22, { bevel: 0.035, bseg: 1, steps: 3 })), (p, n) => (Math.abs(n.z) > 0.5 ? GO.lock(p.x / 0.74 + 0.5, p.y / 0.57) : GO.side(p.z * 4 + 0.5, p.y / 0.57))), gold, { in: lock, p: [0, -1.19, 0.05], s: 1.3, ao: false });
    m.add(tube([[-0.2, -0.12, 0], [-0.2, 0.1, 0], [-0.14, 0.25, 0], [0, 0.31, 0], [0.14, 0.25, 0], [0.2, 0.1, 0], [0.2, -0.12, 0]], 0.055, 0.055, { seg: 7, rings: 12, caps: false, up: V3(0, 0, 1) }), iron, { in: lock, p: [0, -0.39, 0.05], s: 1.3, ao: false, tone: 0xffffff });
  }
  const g = m.done({ ao: 0.42 }); let o = 1; for (const n of ['swirl', 'swirl2']) g.getObjectByName(n)?.traverse((x) => { x.renderOrder = o++; }); return g;
}
export default {
  id: 'progress_door', label: 'Level Door', family: 'Level flow', size: [3.85, 4.56, 2.45], build,
  animate(g, t) {
    const map = (n) => g.getObjectByName(n)?.children[0]?.material.map, c = map('swirl'), s = map('swirl2'), k = g.getObjectByName('lock');
    if (c) c.offset.x = (t / 26) % 1; if (s) s.offset.y = -(t / 30) % 1;
    if (k) { const u = t % 4; k.rotation.z = u < 0.7 ? Math.sin(u * 27) * 0.09 * (1 - u / 0.7) : 0; }
  },
  variants: [{ label: 'Open', opts: {} }, { label: 'Another level colour', opts: { color: 0x3f9bf0 } }, { label: 'Locked', opts: { state: 'locked' } }, { label: 'Cleared', opts: { state: 'cleared' } }],
  palette: [{ key: 'color', label: 'Level colour', design: '#9b6bff' }],
  hitbox: ({ state } = {}) => [
    { type: 'box', size: [3.8, FLOOR, 1.85], pos: [0, 0, 0.125], note: 'steps' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.7, SPRING - FLOOR, 1.0], pos: [s * 1.5, FLOOR, 0.01], note: 'pillar' })),
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.56, 0.75, 0.96], pos: [s * 1.12, SPRING + 0.2, 0.01], note: 'shoulder of the arch' })),
    { type: 'box', size: [1.5, 0.72, 0.96], pos: [0, SPRING + 1.05, 0.01], note: 'crown of the arch' },
    { type: 'box', size: [2.3, 3.75, 0.13], pos: [0, FLOOR, -0.3], note: 'back wall' },
    ...(state === 'locked' ? [{ type: 'box', size: [2.3, 3.6, 0.3], pos: [0, FLOOR, 0.25], note: 'bars, only while locked' }] : []),
  ],
  notes: 'A round arch built from cut stone blocks, with a polished keystone and a carpet in the colour of the level. The open doorway looks onto morning light above slow clouds. A locked one goes dark behind iron bars and a gold padlock, its lanterns out; a cleared one wears a gold star on the keystone.',
};
