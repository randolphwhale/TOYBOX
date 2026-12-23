// Second round, plain: three fat toy flowers on a little round bed, and one plump bug visiting them.
import { Model, THREE, skinGrid, lathe, tube, ball, extrude, V3, TAU, mix, sstep, clamp } from '../worldkit.js';
import { plain, shine, WHITE, YELLOW, INK, SKY, RED } from './_plain.js';
const BED = 0.16, STEM = 0x46b43c;
const FLOWERS = [ // foot, height of the head, how it leans, size, petals
  { x: -0.12, z: -0.32, h: 1.2, r: 0.46, c: 0xff6fae }, { x: 0.52, z: 0.12, h: 0.74, r: 0.36, c: 0xffffff }, { x: -0.5, z: 0.36, h: 0.56, r: 0.33, c: 0x9a63e0 },
];
const TILT = 0.55, headAt = (f) => V3(f.x, f.h + BED * 0.6, f.z + 0.1);
// a plump daisy: one skin with five round petals. Closed, the same skin folds up into a bud
function petals(r, open) {
  const rows = open ? [[0.05, -0.08], [0.9, -0.06], [0.98, 0.06], [0.3, 0.1]] : [[0.05, -0.1], [0.5, 0.1], [0.56, 0.42], [0.36, 0.8], [0.02, 0.98]];
  return skinGrid(20, rows.length - 1, (u, v) => { const [q, y] = rows[Math.round(v * (rows.length - 1))], a = u * TAU, k = q * r * (1 - (open ? 0.24 : 0.1) * Math.min(1, q * 1.2) * (1 - Math.abs(Math.sin(a * 2.5)) ** 0.7)); return V3(Math.sin(a) * k, y * r, Math.cos(a) * k); }, { capB: open });
}
const bugsOf = (o = {}) => (o.bugs == null ? ['butterfly'] : o.bugs === 'none' ? [] : [].concat(o.bugs));
function butterfly(m, mat) {
  const n = m.node('butterfly'), wing = (s) => { const g = extrude([[0.02, 0.1, 0], [0.02, -0.12, 0], [0.17, -0.32, 0.12], [0.38, -0.24, 0.12], [0.3, -0.03, 0], [0.48, 0.14, 0.14], [0.33, 0.37, 0.16]], 0.07, { bevel: 0.03, steps: 2, bseg: 1 }); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI); m.add(g, mat, { in: m.node(s < 0 ? 'wingL' : 'wingR', [s * 0.03, 0.04, 0], n), tone: SKY, s: [-s, 1, 1], ao: false }); };
  m.add(ball(1, 7, 5, 0.085, 0.085, 0.24), mat, { in: n, tone: INK, ao: false }); wing(-1); wing(1);
}
function ladybird(m, mat) {
  const n = m.node('ladybird'), put = (g, tone, o = {}) => m.add(g, mat, { in: n, tone, ao: false, ...o });
  put(lathe([[0.25, 0], [0.25, 0.08], [0.16, 0.22], [0, 0.26]], { seg: 12, fillet: 0.1, steps: 2, cos: -1 }), RED); put(ball(0.14, 8, 6), INK, { p: [0, 0.1, 0.22] });
  for (const [x, z] of [[-0.12, 0.05], [0.12, 0.05], [0, -0.13]]) put(ball(0.075, 7, 4, 1, 0.5, 1), INK, { p: [x, 0.2, z], r: [z * 2.4, 0, -x * 3] });
}
export default {
  id: 'home_bug_spot', label: 'Bug Spot', family: 'Furniture', size: [2, 1, 2],
  build(opts = {}) {
    const m = new Model(), toy = shine(WHITE, { glow: 0 }), bugs = bugsOf(opts), open = bugs.length > 0;
    m.add(lathe([[0.98, 0], [0.94, 0.12], [0.8, BED], [0, BED + 0.03]], { seg: 16, fillet: 0, steps: 1, cos: 0.2 }), plain(0xe8a262), { ao: false, shade: (x, y) => 0.86 + 0.16 * sstep(0, BED, y) });
    const F = m.node('flowers'); for (const f of FLOWERS) {
      const p = headAt(f), g = { in: F, ao: false }; m.add(tube([[f.x, BED - 0.03, f.z], [f.x, p.y * 0.6, f.z - 0.05], [p.x, p.y, p.z]], 0.06, 0.06, { seg: 5, rings: 3, caps: false }), toy, { ...g, tone: STEM });
      const h = { ...g, p: p.toArray(), r: [open ? TILT : 0.12, 0, -f.x * 0.35] }; m.add(petals(f.r, open), toy, { ...h, tone: f.c, shade: (x, y) => 0.88 + 0.14 * sstep(-0.05, f.r * 0.12, y) });
      if (open) m.add(ball(f.r * 0.36, 9, 5, 1, 0.55, 1), toy, { ...h, p: V3(0, f.r * 0.08, 0).applyEuler(new THREE.Euler(...h.r, 'YXZ')).add(p).toArray(), tone: YELLOW });
    }
    if (bugs.includes('butterfly')) butterfly(m, toy); if (bugs.includes('ladybird')) ladybird(m, toy); return m.done({ ao: 0 });
  },
  animate(group, t) {
    const F = group.getObjectByName('flowers'); if (F) F.rotation.z = 0.03 * Math.sin(t * TAU / 4);
    const b = group.getObjectByName('butterfly'); if (b) { // rests on the big flower with slow wings, then flutters once round and comes home
      const q = ((t % 8) + 8) % 8, k = clamp((q - 3) / 5), a = sstep(0, 1, k) * TAU, fly = sstep(0, 0.12, k) * (1 - sstep(0.88, 1, k)), H = headAt(FLOWERS[0]);
      b.position.set(H.x + Math.sin(a) * 0.75, H.y + 0.24 + fly * (0.14 + 0.06 * Math.sin(t * 6)), H.z + 0.12 + (1 - Math.cos(a)) * 0.35);
      const w = mix(0.55 + 0.3 * Math.sin(t * 2.5), 0.35 + 0.7 * Math.sin(t * 20), fly); b.rotation.set(mix(TILT, 0.15, fly), 0.5 + a, 0); b.getObjectByName('wingL').rotation.z = -w; b.getObjectByName('wingR').rotation.z = w;
    }
    const l = group.getObjectByName('ladybird'); if (l) { const a = t * 0.45; l.position.set(Math.sin(a) * 0.76, BED, Math.cos(a) * 0.76); l.rotation.set(0, a + Math.PI / 2, 0.06 * Math.sin(t * 9)); } // walks round the bed
  },
  variants: [{ label: 'Butterfly', opts: {} }, { label: 'Ladybird', opts: { bugs: 'ladybird' } }, { label: 'Empty: flowers closed', opts: { bugs: 'none' } }],
  hitbox: [{ type: 'cylinder', size: [0.95, BED], pos: [0, 0, 0], note: 'the bed: a low step. Flowers are walk-through' }],
  notes: 'Three fat flowers on a little round bed, and one plump bug visiting them. When no bug is home the flowers close into buds, so you can tell from afar. The bed is a low step, and you walk through the flowers.',
};
