import { Model, M, TAU, THREE, clamp, extrude, starPts } from '../worldkit.js';
import { crisp, hue, blend, solid } from './_gates_craft.js';
// Star Gate. Two cut stone posts, one heavy stone lintel, one grille of seven gold bars, one gold star on each side of the lintel. Nothing else.
const STONE = 0xfff5da, FOOT = 0xf2d6ae, GOLD = 0xffc021; // the stone of the Level Door
const IN = 2, HALF = 2.8, TOP = 3.1, D = 0.31; // half the opening, half the lintel, underside and half depth of the lintel
const SY = 3.545, R = 0.55, B = D - 0.03, E = D + 0.07, F = D + 0.23, DROP = 2.95; // star: centre, radius, then how far forward its back, its edge and its middle stand. DROP: how far the bars sink
const BX = [-1.71, -1.14, -0.57, 0, 0.57, 1.14, 1.71];
const soup = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o, 3)); g.computeVertexNormals(); return g; };
const cut = (pts, d, bevel = 0.035) => crisp(extrude(pts, d * 2, { bevel, round: 0.05, steps: 1, bseg: 1 }));
// Square bar with cut corners over rings [height, half width]; the last ring may be a point.
function rod(S) {
  const o = [], ring = ([y, w]) => { const c = w * 0.5; return [[-w + c, w], [w - c, w], [w, w - c], [w, -w + c], [w - c, -w], [-w + c, -w], [-w, -w + c], [-w, w - c]].map(([x, z]) => [x, y, z]); };
  for (let j = 0; j < S.length - 1; j++) { const A = ring(S[j]), B = ring(S[j + 1]); for (let i = 0; i < 8; i++) { const k = (i + 1) % 8; o.push(...A[i], ...A[k], ...B[k]); if (S[j + 1][1]) o.push(...A[i], ...B[k], ...B[i]); } }
  return soup(o);
}
function build({ state = 'closed', stone = STONE, gold = GOLD } = {}) {
  const m = new Model(), matt = solid(M(0xffffff, { emissive: 0xffdca8, glow: 0.16 })), h = {}; new THREE.Color(gold).getHSL(h);
  const foot = stone === STONE ? FOOT : blend(stone, 0xc08a58, 0.3), warm = (g) => hue(g, (p) => blend(foot, stone, 0.25 + p.y / 2.4)); // one broad shade: a little darker and warmer near the ground
  const yellow = h.s > 0.4 && h.h > 0.07 && h.h < 0.19, low = yellow ? blend(gold, 0xe8640c, 0.55) : blend(gold, 0x40386e, 0.4), high = blend(gold, yellow ? 0xffee9a : 0xffffff, 0.45); // yellow metal turns orange in shade, any other turns violet
  const au = M(0xffffff, { kind: 'metal', reflect: 0.1, emissive: yellow ? 0xff8a08 : low, glow: 0.3 });
  const cast = (g) => hue(g, (p, n) => { const v = n.y * 0.6 - n.x * 0.5 + n.z * 0.12; return v > 0 ? blend(gold, high, v * 1.1) : blend(gold, low, -v * 0.95); });
  for (const s of [-1, 1]) {
    m.add(warm(cut([[IN + 0.05, 0.3], [2.72, 0.3], [2.64, TOP + 0.05], [IN + 0.05, TOP + 0.05]], D - 0.03)), matt, { s: [s, 1, 1], shade: 1.05 });
    m.add(warm(cut([[IN, 0], [2.79, 0], [2.79, 0.42], [IN, 0.42]], D + 0.03)), matt, { s: [s, 1, 1], shade: 1.05 });
  }
  m.add(warm(cut([[-HALF, TOP], [HALF, TOP], [HALF, TOP + 0.66], [0.7, TOP + 1.02], [-0.7, TOP + 1.02], [-HALF, TOP + 0.66]], D)), matt, { shade: 1.05 });
  // grille: each bar and its point are one piece
  const bars = m.node('bars'), o = { in: bars, ao: false };
  for (const x of BX) m.add(cast(rod([[0, 0.085], [2.45, 0.085], [2.8, 0]])), au, { ...o, p: [x, 0, 0] });
  for (const y of [0.68, 1.98]) m.add(cast(cut([[-IN - 0.12, y - 0.08], [IN + 0.12, y - 0.08], [IN + 0.12, y + 0.08], [-IN - 0.12, y + 0.08]], 0.125, 0.025)), au, o);
  // star: one thin faceted star on each face of the lintel, turned as one
  const P = starPts(R, R * 0.52), face = [], edge = [], node = { in: m.node('star', [0, SY, 0]), ao: false, shadow: false };
  P.forEach(([x, y], i) => { const [u, v] = P[(i + 1) % 10]; face.push(0, 0, F, x, y, E, u, v, E, 0, 0, -F, u, v, -E, x, y, -E); edge.push(x, y, E, x, y, B, u, v, B, x, y, E, u, v, B, u, v, E, x, y, -B, x, y, -E, u, v, -E, x, y, -B, u, v, -E, u, v, -B, 0, 0, B, u, v, B, x, y, B, 0, 0, -B, x, y, -B, u, v, -B); });
  m.add(cast(soup(face)), au, node); m.add(hue(soup(edge), () => blend(gold, low, 0.35)), au, node);
  const g = m.done({ ao: 0.26 }); pose(g, state === 'open' ? 1 : 0); return g;
}
// k: 0 shut .. 1 open. The star squashes, swells and rocks for joy; the bars drop faster and faster and are gone at LAND; then the star settles.
export const LAND = 0.8;
export function pose(g, k, turn = 0) {
  const bars = g.getObjectByName('bars'), star = g.getObjectByName('star'); if (!bars || !star) return; k = clamp(k);
  const wind = Math.sin(clamp(k / 0.18) * Math.PI), swell = Math.sin(clamp((k - 0.16) / (LAND - 0.16)) * Math.PI), r = clamp((k - LAND) / (1 - LAND)), pop = Math.sin(r * TAU) * (1 - r) * 0.09 + wind * 0.1;
  star.rotation.z = turn + Math.sin(clamp((k - 0.16) / (LAND - 0.16)) * TAU) * 0.1; // only about the axis that faces the player, so it never cuts the stone
  star.scale.set(1 + swell * 0.06 + pop * 0.7, 1 + swell * 0.06 - pop, 1 + swell * 0.08);
  const d = clamp((k - 0.3) / (LAND - 0.3)); bars.position.y = -DROP * d * d; bars.visible = k < LAND; // sunk bars are hidden, so none hang below a thin floor
}
export default {
  id: 'star_gate', label: 'Star Gate', family: 'Level flow', size: [5.6, 4.13, 1.1], build, pose,
  animate(g, t, { state } = {}) {
    if (state === 'moving') { const u = t % 7; pose(g, u < 0.8 ? 0 : u < 2.8 ? (u - 0.8) / 2 : u < 4.6 ? 1 : 1 - (u - 4.6) / 2); return; }
    pose(g, state === 'open' ? 1 : 0, Math.sin(t * 1.3) * 0.05);
  },
  variants: [{ label: 'Shut', opts: {} }, { label: 'Open', opts: { state: 'open' } }, { label: 'Opening and closing', opts: { state: 'moving' } }],
  palette: [{ key: 'stone', label: 'Stone', design: '#fff5da', shades: [] }, { key: 'gold', label: 'Gold', design: '#ffc021', shades: [] }],
  hitbox: ({ state } = {}) => [
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.79, TOP, 0.68], pos: [s * 2.395, 0, 0], note: 'post' })),
    { type: 'box', size: [5.6, 0.95, 0.62], pos: [0, TOP, 0], note: 'lintel' },
    { type: 'box', size: [0.86, 0.86, 1], pos: [0, 3.2, 0], note: 'star' },
    ...(state === 'open' ? [] : [{ type: 'box', size: [4, 2.8, 0.25], pos: [0, 0, 0], note: 'bars, solid only while shut' }]),
  ],
  blurb: 'A stone gate with gold bars that opens when you have enough stars. It keeps the old stone posts, heavy beam and seven gold bars, and has a big gold star on the beam.',
  notes: 'Two stone posts carry a heavy stone beam with a big gold star on each side. When you have enough stars, the star squashes, swells and rocks for joy while the seven gold bars drop into the ground. The stone is the same as on the Level Door. The number needed is on the floating label above, not on the gate.',
};
