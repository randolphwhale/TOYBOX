// Second round, plain: a fat orange ring on a white board, held up by one stout blue post.
import { Model, V3, TAU, lathe, tube, ring, extrude, rectPts, sstep } from '../worldkit.js';
import { shine, BLUE, WHITE } from './_plain.js';
import { cord, cordMat, scoreStar, popStar, bend } from './_p_sports.js';
const ORANGE = 0xff7a1f, RIM = [0, 3.05, 0.55], R = 0.485, RT = 0.065; // 84 cm clear, as before
export function score(group, s = 99) { // s = seconds since the ball went in
  const hit = s >= 0 && s < 2.2, k = hit ? Math.sin(s * 11) * Math.exp(-s * 2.6) * (1 - sstep(1.8, 2.2, s)) : 0;
  bend(group.getObjectByName('net'), (v) => { const q = Math.min(1, -v.y / 0.52); v.x *= 1 + 0.4 * k * q; v.z *= 1 + 0.4 * k * q; v.y *= 1 - 0.45 * k; });
  popStar(group, s, 3.95);
}
export default {
  id: 'sport_hoop', label: 'Hoop', family: 'Sports and party', size: [1.6, 3.65, 1.8], score,
  build() {
    const m = new Model(), blue = shine(BLUE), orange = shine(ORANGE);
    m.add(lathe([[0.52, 0], [0.52, 0.12], [0.36, 0.27, 0], [0, 0.32]], { seg: 12, fillet: 0.05, steps: 1, cos: 0.2 }), blue, { p: [0, 0, -0.18] });
    m.add(tube([[0, 0.2, -0.22], [0, 1.2, -0.3], [0, 2.3, -0.3], [0, 3.1, -0.1]], (v) => 0.17 - 0.04 * v, undefined, { seg: 8, rings: 5, up: V3(0, 0, 1) }), blue);
    const o = [[-0.66, 2.68, 0.14], [0.66, 2.68, 0.14], [0.78, 3.5, 0.16], [0.4, 3.63, 0.3], [-0.4, 3.63, 0.3], [-0.78, 3.5, 0.16]];
    m.add(extrude(o, 0.18, { bevel: 0.05, steps: 2, bseg: 1 }), shine(WHITE), { p: [0, 0, -0.06] });
    m.add(extrude(rectPts(0.64, 0.42), 0.05, { bevel: 0.015, round: 0, steps: 1, bseg: 1, holes: [rectPts(0.46, 0.24)] }), orange, { p: [0, 3.34, 0.035], ao: false, shadow: false });
    m.add(ring(0, R, R, RT, RT, { seg: 6, rings: 16 }), orange, { p: RIM, ao: false });
    const nt = m.node('net', RIM), W = cordMat(), n = 6, at = (i, r, y) => V3(Math.sin(i / n * TAU) * r, y, Math.cos(i / n * TAU) * r);
    for (let i = 0; i < n; i++) for (const s of [-0.5, 0.5]) m.add(cord([at(i, R - 0.01, -0.02), at(i + s, 0.36, -0.5)], 0.035, 1), W, { in: nt, ao: false });
    m.add(ring(-0.5, 0.36, 0.36, 0.04, 0.04, { n: 12, seg: 4, rings: 12 }), W, { in: nt, ao: false });
    scoreStar(m, [0, 3.95, 0], 0.3);
    return m.done({ ao: 0.35 });
  },
  animate(g, t, o = {}) { score(g, o.scored ? t % 2.8 : 99); },
  variants: [{ label: 'Idle', opts: {} }, { label: 'Just scored', opts: { scored: true } }],
  hitbox: [
    { type: 'cylinder', size: [0.52, 0.28], pos: [0, 0, -0.18], note: 'foot' }, { type: 'cylinder', size: [0.17, 2.5], pos: [0, 0.25, -0.28], note: 'post' },
    { type: 'box', size: [1.5, 0.95, 0.18], pos: [0, 2.68, -0.06], note: 'backboard' },
    ...Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU; return { type: 'box', size: [0.44, 0.13, 0.13], pos: [Math.sin(a) * R, RIM[1] - 0.065, RIM[2] + Math.cos(a) * R], rot: [0, a, 0], note: 'solid ring, open in the middle' }; }),
    { type: 'cylinder', size: [0.4, 0.4], pos: [0, 2.6, 0.55], sensor: true, note: 'scoring: a ball falling through' },
  ],
  notes: 'A fat orange ring on a white board, with one stout blue post. The ring is solid, so a ball or Lad bumps into it, and it is open in the middle. The net is only soft cords. When a ball drops through, the net whips and a gold star pops up.',
};
