import { THREE, Model, M, V3, tube, lathe, extrude, starPts, mix } from '../worldkit.js';
import { crisp, hue, blend, solid } from './_gates_craft.js';
import { portal, ripple } from './_gates_portal.js';
// Level Door: one step, two pillars with a capital block each, a round arch of big stones, a keystone and a carpet in the level's colour.
const FLOOR = 0.2, SPRING = 2.72, IN = 1.15, OUT = 1.65, ZF = 0.42, ZB = -0.46, VIEW = -0.24, KEY = 0.17; // KEY: half angle of the keystone
const STONE = 0xfff5da, FOOT = 0xf2d6ae, GOLD = 0xffc824, STEEL = 0xc4cfe8, IRON = 0x46527c, INK = 0x4a3b52;
const arc = (r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(a, b, i / n); return [Math.cos(t) * r, SPRING + Math.sin(t) * r]; });
const doorway = (r) => [[-r, 0], [r, 0], ...arc(r, 0, Math.PI, 20).map(([x, y]) => [x, y - FLOOR])];
const cut = (pts, z0, z1, bevel = 0.03, round = 0) => crisp(extrude(pts, z1 - z0, { bevel, round, steps: 1, bseg: 1 })).translate(0, 0, (z0 + z1) / 2);
const slab = (x0, x1, y0, y1, z0, z1, b = 0.03) => cut([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, b, b * 1.4);
const warm = (g) => hue(g, (p) => blend(FOOT, STONE, 0.25 + p.y / 2.4)); // one broad shade: a little darker and warmer near the ground
function carpet(half) { // a runner of even thickness: over the floor, round the edge of the step, then a short way along the ground
  const top = [[-0.2, 0.245], [1.02, 0.245], [1.09, 0.215], [1.13, 0.11], [1.2, 0.05], [1.5, 0.045]], under = [[1.5, 0], [1.02, 0], [1.02, 0.18], [-0.2, 0.18]];
  return crisp(extrude([...top, ...under].reverse().map(([z, y]) => [z, y]), half * 2, { bevel: 0.015, round: 0, bseg: 1 }).rotateY(-Math.PI / 2), 0.55);
}
function build({ state = '', color = 0x9b6bff } = {}) {
  const m = new Model(), locked = state === 'locked', matt = solid(M(0xffffff, { emissive: 0xffdca8, glow: 0.16 })), dye = M(0xffffff, { emissive: 0xffd9a0, glow: 0.03 }), metal = M(0xffffff, { kind: 'gloss', reflect: 0.06 });
  const stone = (g, o) => m.add(warm(g), matt, { shade: 1.05, ...o }), dyed = (g, o) => m.add(g, dye, { tone: color, ...o });
  stone(slab(-1.9, 1.9, 0, FLOOR, -0.8, 1.02, 0.035));
  for (const s of [1, -1]) {
    stone(cut([[IN, FLOOR], [1.77, FLOOR], [1.69, 2.42], [IN, 2.42]], ZB, ZF, 0.05, 0.06), { s: [s, 1, 1] });
    stone(slab(IN - 0.001, 1.84, 2.42, SPRING, ZB - 0.09, ZF + 0.1, 0.035), { s: [s, 1, 1] });
    for (const a of [0.47, 0.94]) for (const f of [1, -1]) { // the joints between the stones: one thin line each, front and back, on the unbroken arch
      const n = 0.011, p = (r, d) => [Math.cos(a) * r - Math.sin(a) * d, SPRING + Math.sin(a) * r + Math.cos(a) * d], q = [p(IN + 0.03, -n), p(OUT - 0.03, -n), p(OUT - 0.03, n), p(IN + 0.03, n)].map((v) => new THREE.Vector2(...v));
      m.add(new THREE.ShapeGeometry(new THREE.Shape(q)), matt, { s: [s * f, 1, 1], r: [0, f > 0 ? 0 : Math.PI, 0], p: [0, 0, f > 0 ? ZF + 0.008 : ZB - 0.008], tone: 0xc9a87c, ao: false });
    }
  }
  stone(cut([...arc(OUT, 0, Math.PI, 20), ...arc(IN, Math.PI, 0, 20)], ZB, ZF, 0.032)); // the arch is one piece, so no light or sky shows between its stones
  const k0 = SPRING + IN - 0.05, k1 = SPRING + OUT + 0.07, kx = (y) => Math.tan(KEY) * (y - SPRING) * 1.08;
  dyed(cut([[-kx(k0), k0], [kx(k0), k0], [kx(k1), k1], [-kx(k1), k1]], ZB - 0.07, ZF + 0.09, 0.035, 0.04));
  stone(cut(doorway(IN + 0.05).map(([x, y]) => [x, y ? y + FLOOR : 0.02]), ZB + 0.12, VIEW - 0.015, 0.002)); // the back wall is a solid slab let into the arch and the step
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
  blurb: 'A stone archway that leads to another level, with a keystone, portal and carpet in the level\'s colour.',
  notes: 'A round arch of a few big cut stones on two sturdy pillars. The keystone, the portal and the carpet take the colour of the level. A locked one goes dark behind iron bars and a gold padlock; a cleared one wears a small gold star on its keystone.',
};
