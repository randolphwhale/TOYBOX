// HUD Icon Row: three star sockets in a row, two filled and one empty. The full ones hop in turn; now and then the empty one gets its star for a moment.
// Nodes: star0..star2 (star2 is the missing one, scaled to nothing at rest), socket2 (the empty socket, it pulses).
import { Model, M, TAU, V3, tube, extrude, starPts, roundPath, sstep } from '../worldkit.js';
import { television, HUD, zone, puff, shiver, hop, backOut, LIFT, WHITE } from './_hudprops.js';

const VIOLET = 0x8238f0, X = [-0.46, 0, 0.46], Y = [0.72, 0.87, 0.72], R = 0.275, RT = 0.6, TILT = [0.13, 0, -0.13];
const pts = (r, round = 0.2) => starPts(r, r * RT).map((p, i) => [...p, r * (i % 2 ? 0.14 : round)]);
const star = (r, th, back = false) => puff(roundPath(pts(r), 0, back ? 1 : 2), th, { back, prof: [[1, 0], [0.95, 0.42], [0.74, 0.74], [0.38, 0.94]] });
export default {
  id: 'md_hud_icon_row', label: 'HUD Icon Row', ...HUD,
  build() {
    const m = new Model(), { tv, add, mat, at } = television(m, { accent: VIOLET, badge: [star(0.13, 0.045)], antennae: [[-0.22, 0, 0.2, 0xffc928], [0.22, 0, 0.2, 0xffc928]] });
    X.forEach((x, i) => {
      const k = i === 2 ? m.node('socket2', at(x, Y[i], 0.165), tv, [0, 0, TILT[i]]) : null;
      m.add(extrude(pts(R + 0.045), 0.09, { bevel: 0.035, steps: 2, bseg: 1 }), mat, { ...(k ? { in: k, tone: 0xc9b6ff } : { in: tv, p: at(x, Y[i], 0.165), r: [0, 0, TILT[i]], tone: 0xffffff, shade: WHITE }), ao: false });
      if (i === 2) { // empty: a rolled rim round a dark star
        m.add(tube(roundPath(pts(R * 0.93), 0, 2).map(([x2, y2]) => [x2, y2, 0.05]), 0.026, 0.026, { closed: true, seg: 6, rings: 40, up: V3(0, 0, 1) }), mat, { in: k, shade: LIFT, tone: 0xe4d9ff, ao: false });
        m.add(extrude(pts(R * 0.9), 0.02, { bevel: 0.004, steps: 1, bseg: 1 }), mat, { in: k, tone: 0x4a2a98, p: [0, 0, 0.042], ao: false });
      }
      const s = m.node('star' + i, at(x, Y[i], 0.235), tv, [0, 0, TILT[i]]); m.add(star(R, 0.11, true), M(0xffcb1f, { kind: 'gloss', glow: 0.22 }), { in: s, ao: false });
      if (i === 2) { s.scale.setScalar(0.001); s.visible = false; }
    });
    return m.done();
  },
  animate(group, t) {
    const T = 6, u = t % T, n = [0, 1, 2].map((i) => group.getObjectByName('star' + i)), k = group.getObjectByName('socket2'); if (!n[2]) return;
    // the wave runs along the row; the third star pops in at 3.4 s and is gone again at 4.9 s
    const on = u > 3.4 && u < 5, pop = on ? (u < 4.6 ? backOut((u - 3.4) / 0.35) : 1 - sstep(4.6, 4.95, u)) : 0;
    n.forEach((s, i) => { let h = 0; for (const a of [0.2, 1.8, 3.75]) h += hop((u - a - i * 0.16) / 0.42) * (a > 3 ? 1.2 : 0.8); const q = i === 2 ? Math.max(pop, 0.001) : 1; if (i === 2 && pop <= 0) h = 0;
      s.visible = i < 2 || pop > 0; s.position.y = Y[i] - 0.12 + h * 0.07; s.position.z = 0.235 + h * 0.05; s.rotation.z = TILT[i] + h * 0.16 * (i === 1 ? -1 : 1) + (i === 2 ? (1 - Math.min(pop, 1)) * 1.4 : 0); s.scale.set(q * (1 - h * 0.05), q * (1 + h * 0.09), q); });
    const w = 1 + (on ? 0 : 0.035 * Math.sin(u / T * TAU * 4)); k.scale.set(w, w, 1);
    shiver(group, t, 1);
  },
  hitbox: zone,
  notes: 'Three star shaped sockets stand in a row on a little toy television: two hold fat gold stars and one is empty. The stars hop in turn, and for a moment the empty one fills. It adds a row of icons to the player\'s screen, for lives or keys. Nothing is solid, and it is hidden in play.',
};
