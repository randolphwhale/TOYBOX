import { THREE, Model, M, V3, tube, lathe, extrude, starPts, mix } from '../worldkit.js';
import { crisp, blend, solid } from './_gates_craft.js';
import { portal, ripple } from './_gates_portal.js';
import { CORE, SAND, archBand, bandMat, block, grained, quad, stoneMat, toneOf } from './_gates_temple.js';
// Level Door: an old temple gate. A worn step, pillars of stacked blocks, a round arch of big stones with a chiselled band, and a keystone and carpet in the level's colour.
const FLOOR = 0.2, SPRING = 2.72, IN = 1.15, OUT = 1.65, ZF = 0.42, ZB = -0.46, VIEW = -0.24, MID = 1.36, KEY = 0.17; // MID: where the big stones end and the band begins. KEY: half angle of the keystone
const GOLD = 0xffc824, STEEL = 0xc4cfe8, IRON = 0x46527c, INK = 0x4a3b52;
const arc = (r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(a, b, i / n); return [Math.cos(t) * r, SPRING + Math.sin(t) * r]; });
const doorway = (r) => [[-r, 0], [r, 0], ...arc(r, 0, Math.PI, 20).map(([x, y]) => [x, y - FLOOR])];
const cut = (pts, z0, z1, bevel = 0.03, round = 0) => crisp(extrude(pts, z1 - z0, { bevel, round, steps: 1, bseg: 1 })).translate(0, 0, (z0 + z1) / 2);
const slab = (x0, x1, y0, y1, z0, z1, b = 0.03) => cut([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, b, b * 1.4);
function carpet(half) { // a runner of even thickness: over the floor, round the edge of the step, then a short way along the ground
  const top = [[-0.2, 0.245], [1.02, 0.245], [1.09, 0.215], [1.13, 0.11], [1.2, 0.05], [1.5, 0.045]], under = [[1.5, 0], [1.02, 0], [1.02, 0.18], [-0.2, 0.18]];
  return crisp(extrude([...top, ...under].reverse().map(([z, y]) => [z, y]), half * 2, { bevel: 0.015, round: 0, bseg: 1 }).rotateY(-Math.PI / 2), 0.55);
}
function build({ state = '', color = 0x9b6bff } = {}) {
  const m = new Model(), locked = state === 'locked', matt = solid(M(0xffffff, { emissive: 0xffdca8, glow: 0.16 })), dye = M(0xffffff, { emissive: 0xffd9a0, glow: 0.03 }), metal = M(0xffffff, { kind: 'gloss', reflect: 0.06 });
  const stone = (g, o) => m.add(g, rocky, { tone: blend(SAND, 0x000000, 0.1), ...o }), core = (g) => m.add(g, matt, { tone: CORE }), rocky = stoneMat(), carved = bandMat(), rock = (g, seed) => m.add(g, rocky, { tone: toneOf(seed), shade: (x, y) => 0.9 + 0.1 * Math.min(1, y / 1.6) }), dyed = (g, o) => m.add(g, dye, { tone: color, ...o });
  // the step: three long slabs on a dark core
  core(slab(-1.86, 1.86, 0.02, FLOOR - 0.03, -0.76, 0.98, 0.01));
  [[-1.9, -0.72, { 0: 0.13 }], [-0.7, 0.62, {}], [0.64, 1.9, { 1: 0.09 }]].forEach(([x0, x1, chips], i) => rock(block(quad(x0, -1.02, x1, 0.8), 0, FLOOR, 40 + i, { chips, bevel: 0.035 }).rotateX(-Math.PI / 2), 40 + i));
  for (const s of [1, -1]) {
    const S = s > 0 ? 0 : 20, X = (x0, y0, x1, y1) => (s > 0 ? quad(x0, y0, x1, y1) : quad(-x1, y0, -x0, y1));
    core(slab(...(s > 0 ? [IN + 0.03, 1.7] : [-1.7, -IN - 0.03]), FLOOR, SPRING - 0.04, ZB + 0.04, ZF - 0.045, 0.01));
    // pillar: four blocks, the joints at other heights on each side, and a broad stone on top
    const H = s > 0 ? [FLOOR, 0.92, 1.42, 2.02, 2.4] : [FLOOR, 0.7, 1.36, 1.84, 2.4], CH = s > 0 ? [{ 1: 0.12 }, {}, { 2: 0.1 }, {}] : [{}, { 0: 0.11 }, {}, { 3: 0.13 }];
    for (let i = 0; i < 4; i++) { const o = i % 2 ? 0.035 : 0; rock(block(X(IN, H[i] + 0.012, 1.76 - o, H[i + 1] - 0.012), ZB, ZF - o * 0.5, S + i, { chips: CH[i] }), S + i); }
    rock(block(X(IN - 0.001, 2.412, 1.87, SPRING - 0.01), ZB - 0.09, ZF + 0.1, S + 5, { chips: s > 0 ? {} : { 0: 0.1 } }), S + 5);
    // arch: four big stones a side, each cut to the round, above a chiselled inner band
    for (let i = 0; i < 4; i++) { const e = 0.009, a0 = mix(0, Math.PI / 2 - KEY, i / 4) + e, a1 = mix(0, Math.PI / 2 - KEY, (i + 1) / 4) - e, ang = s > 0 ? [a0, a1] : [Math.PI - a1, Math.PI - a0], r = OUT + [0.02, 0.05, 0, 0.035][s > 0 ? i : 3 - i];
      rock(block([...arc(r, ...ang, 4), ...arc(MID, ang[1], ang[0], 4)], ZB - 0.02, ZF + 0.03, S + 8 + i, { chips: { [s > 0 ? 0 : 4]: [0, 0.1, 0, 0.08][i] } }), S + 8 + i); }
    for (const f of [1, -1]) m.add(archBand(SPRING, IN + 0.012, MID - 0.005, ...(s * f > 0 ? [0.02, Math.PI / 2 - KEY] : [Math.PI / 2 + KEY, Math.PI - 0.02]), 0, 7, 14), carved, { r: [0, f > 0 ? 0 : Math.PI, 0], p: [0, 0, f > 0 ? ZF - 0.036 : ZB + 0.036], tone: SAND, ao: false });
  }
  const mid = cut([...arc(OUT - 0.05, 0, Math.PI, 20), ...arc(IN, Math.PI, 0, 20)], ZB + 0.04, ZF - 0.04, 0.012); m.add(mid, matt, { tone: CORE }); // the arch has one unbroken core, so no light or sky shows between its stones
  const k0 = SPRING + IN - 0.05, k1 = SPRING + OUT + 0.07, kx = (y) => Math.tan(KEY) * (y - SPRING) * 1.08;
  m.add(block([[-kx(k0), k0], [kx(k0), k0], [kx(k1), k1], [-kx(k1), k1]], ZB - 0.07, ZF + 0.09, 33), rocky, { tone: color });
stone(grained(cut(doorway(IN + 0.05).map(([x, y]) => [x, y ? y + FLOOR : 0.02]), ZB + 0.12, VIEW - 0.015, 0.002), 30)); // the back wall is a solid slab let into the arch and the step
  dyed(carpet(0.85), { ao: false });
  portal(m, doorway(IN + 0.01), color, { at: [0, FLOOR, VIEW] });
  if (state === 'cleared') m.add(crisp(extrude(starPts(0.215, 0.111), 0.07, { bevel: 0.02, round: 0, bseg: 1 })), metal, { shade: 1.3, tone: GOLD, p: [0, SPRING + 1.42, ZF + 0.11], ao: false });
  if (locked) {
    const z = 0.12, o = { in: m.node('bars'), ao: false };
    for (const x of [-0.8, -0.4, 0, 0.4, 0.8]) m.add(lathe([[0.062, 0], [0.062, Math.sqrt(IN * IN - x * x) + SPRING - FLOOR + (Math.abs(x) > 0.6 ? 0.12 : 0.03)]], { seg: 8 }), metal, { ...o, p: [x, FLOOR, z], tone: IRON });
    for (const y of [0.62, 1.9]) m.add(cut([[-IN - 0.08, y], [IN + 0.08, y], [IN + 0.08, y + 0.15], [-IN - 0.08, y + 0.15]], z - 0.04, z + 0.1, 0.02), metal, { ...o, tone: IRON });
    const L = [0, 1.72, z + 0.235], key = new THREE.Shape(); key.moveTo(-0.13, -0.27); key.lineTo(-0.055, 0); key.absarc(0, 0.09, 0.13, -2, -1.14, true); key.lineTo(0.13, -0.27);
    m.add(crisp(extrude([[-0.4, -0.74, 0.22], [0.4, -0.74, 0.22], [0.47, 0, 0.18], [-0.47, 0, 0.18]], 0.32, { bevel: 0.07, bseg: 1, steps: 2 })), metal, { ...o, p: L, shade: 1.3, tone: GOLD });
    m.add(tube([[-0.25, -0.1, 0], [-0.25, 0.15, 0], [-0.17, 0.33, 0], [0, 0.41, 0], [0.17, 0.33, 0], [0.25, 0.15, 0], [0.25, -0.1, 0]], 0.08, 0.08, { seg: 6, rings: 9, caps: false, up: V3(0, 0, 1) }), metal, { ...o, p: L, tone: STEEL });
    m.add(new THREE.ShapeGeometry(key, 5), metal, { ...o, p: [0, L[1] - 0.36, L[2] + 0.165], tone: INK });
  }
  const g = m.done({ ao: 0.26 });
  if (locked) for (let i = 0; i < 4; i++) { const o = g.getObjectByName('portal' + i); if (i > 1) o.clear(); else o.children[0].material = M(0x5a5478, { kind: 'glow' }); } // the light inside is out
  g.userData.still = locked; tick(g, 0); return g;
}
export const tick = (g, t) => ripple(g, g.userData.still ? 0 : t); // a locked portal sleeps
const RING = 1.56;
export default {
  id: 'progress_door', label: 'Level Door', family: 'Level flow', size: [3.8, 4.44, 2.3], build, tick, animate: tick,
  variants: [{ label: 'Open', opts: {} }, { label: 'Open, another level colour', opts: { color: 0x3f9bf0 } }, { label: 'Locked', opts: { state: 'locked' } }, { label: 'Cleared', opts: { state: 'cleared' } }],
  palette: [{ key: 'color', label: 'Level colour', design: '#9b6bff' }],
  hitbox: ({ state } = {}) => [
    { type: 'box', size: [3.8, FLOOR, 1.82], pos: [0, 0, 0.11], note: 'step' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.64, SPRING - FLOOR, 0.98], pos: [s * 1.47, FLOOR, -0.02], note: 'pillar' })),
    ...[-1, 1].map((s) => { const a = Math.PI / 5, L = 1.36, r = (IN + RING) / 2 + 0.03; return { type: 'box', size: [RING - IN, L, 0.88], pos: [s * (Math.cos(a) * r + Math.sin(a) * L / 2), SPRING + Math.sin(a) * r - Math.cos(a) * L / 2, -0.02], rot: [0, 0, s * a], note: 'arch' }; }),
    { type: 'box', size: [1.3, 0.55, 0.96], pos: [0, SPRING + IN - 0.03, 0], note: 'top of the arch and keystone' },
    { type: 'box', size: [2.3, 3.6, 0.1], pos: [0, FLOOR, -0.32], note: 'back wall' },
    ...(state === 'locked' ? [{ type: 'box', size: [2.3, 3.6, 0.3], pos: [0, FLOOR, 0.15], note: 'bars, only while locked' }] : []),
  ],
  blurb: 'The arch is now ancient temple stone: stacked worn blocks, corners knocked off here and there, and a chiselled band round the opening. The keystone, portal and carpet take the level\'s colour.',
  notes: 'A round arch of big worn stones on two pillars of stacked blocks, with a chiselled band of square spirals round the opening. The keystone, the portal and the carpet take the colour of the level. A locked one goes dark behind iron bars and a gold padlock; a cleared one wears a small gold star on its keystone.',
};
