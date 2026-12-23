// HUD Bar: a fat gauge that runs out past both sides of the screen, filling with pink until the big heart at its end beats.
// Nodes: fill (scales along x from the left end), tip (the round front of the filling), heart.
import { Model, TAU, V3, tube, ball, heartPts, sstep, clamp } from '../worldkit.js';
import { television, HUD, COL, zone, pill, puff, shiver, hop, LIFT, WHITE } from './_hudprops.js';

const PINK = 0xffa6cc, HOT = 0xff2f7e, BY = 0.56, X0 = -0.58, X1 = 0.3, FR = 0.125, HX = 0.44, HY = 0.76;
const heart = (s, th) => puff(heartPts(s, 32), th, { c: [0, 0.02 * s] });
const pose = (group, k) => { const f = group.getObjectByName('fill'), p = group.getObjectByName('tip'); if (!f) return; const L = Math.max(0.02, (X1 - X0) * k); f.scale.x = L; p.position.x = X0 + L; };
export default {
  id: 'md_hud_bar', label: 'HUD Bar', ...HUD,
  build() {
    const m = new Model(), { tv, add, mat, at } = television(m, { accent: PINK, badge: [heart(0.24, 0.045)], antennae: [[-0.34, -0.14, 0.24, HOT], [-0.14, 0.08, 0.27, HOT]] });
    // trough: a cream pill frame round a plum bed
    const xa = X0, xb = 0.36, rr = 0.168, rim = []; for (const [cx, a0] of [[xb, -90], [xa, 90]]) for (let q = 0; q <= 6; q++) { const a = (a0 + q * 30) * Math.PI / 180; rim.push([cx + Math.cos(a) * rr, Math.sin(a) * rr, 0]); }
    add(tube(rim, 0.04, 0.062, { closed: true, seg: 8, rings: 34, up: V3(0, 0, 1) }), 0xffffff, 0, BY, 0.16, { shade: WHITE });
    add(pill(1.22, 0.32, 0.05), 0x7a2f86, -0.11, BY, 0.13, { ao: false });
    const juice = mat, f = m.node('fill', at(X0, BY, 0.185), tv);
    m.add(tube([[0, 0, 0], [1, 0, 0]], FR, FR, { seg: 14, rings: 2, caps: false }), juice, { in: f, tone: HOT, ao: false });
    m.add(tube([[0, 0, 0], [1, 0, 0]], 0.022, 0.014, { seg: 6, rings: 1, caps: false, up: V3(0, 0, 1) }), juice, { in: f, tone: 0xffd3e4, ao: false, p: [0, 0.07, 0.102], r: [-0.6, 0, 0] });
    add(ball(FR, 12, 8, 0.62, 1, 1), HOT, X0, BY, 0.185, { ao: false });
    const p = m.node('tip', at(0, BY, 0.185), tv); m.add(ball(FR, 12, 8, 0.62, 1, 1), juice, { in: p, tone: HOT, ao: false });
    // three straps across the gauge make it a measure
    for (const x of [-0.345, -0.13, 0.085]) add(tube([[x, -0.17, 0.02], [x, -0.14, 0.09], [x, 0, 0.145], [x, 0.14, 0.09], [x, 0.17, 0.02]], 0.017, 0.012, { seg: 5, rings: 6, up: V3(0, 0, 1) }), COL.peri, 0, BY, 0.185, { ao: false });
    const h = m.node('heart', at(HX, HY, 0.24), tv, [0, 0, -0.12]);
    m.add(puff(heartPts(0.72, 32), 0.085, { c: [0, 0.014], back: true }), mat, { in: h, tone: 0xffffff, shade: WHITE, p: [0, 0, -0.045], ao: false }); m.add(heart(0.6, 0.135), mat, { in: h, tone: 0xff1f48, shade: LIFT, p: [0, 0.005, -0.005], ao: false });
    m.add(ball(0.05, 10, 6, 1.35, 0.75, 0.4), mat, { in: h, tone: 0xffd9e2, p: [-0.135, 0.12, 0.118], r: [0, -0.3, 0.6], ao: false });
    const g = m.done(); pose(g, 0.68); return g;
  },
  animate(group, t) {
    const T = 5.4, u = t % T, h = group.getObjectByName('heart'); if (!h) return;
    // three gulps to full, the heart beats twice, then it drains
    const g = (a) => { const x = clamp((u - a) / 0.45); return x * x * (3 - 2 * x) + Math.sin(x * Math.PI) * 0.08; };
    pose(group, clamp(0.22 + 0.26 * (g(0.3) + g(1.1) + g(1.9)) - 0.78 * sstep(4.3, 5.2, u), 0.12, 1));
    const beat = hop((u - 2.45) / 0.3) + hop((u - 2.85) / 0.42) * 1.2 + hop((u - 3.55) / 0.3) * 0.7, idle = 0.02 * Math.sin(u / T * TAU * 4), low = sstep(4.4, 5.2, u) * (1 - sstep(5.2, 5.4, u));
    const s = 1 + beat * 0.13 + idle - low * 0.07; h.scale.set(s, s * (1 - beat * 0.02), 1 + beat * 0.2); h.rotation.z = -0.12 + beat * 0.05;
    shiver(group, t, 1 + beat * 2);
  },
  hitbox: zone,
  notes: 'A fat gauge runs across a little toy television and out past its sides, with a big heart at the end. Pink fills it in three gulps, then the heart beats. It adds a bar to the player\'s screen, for health or progress. Nothing is solid, and it is hidden in play.',
};
