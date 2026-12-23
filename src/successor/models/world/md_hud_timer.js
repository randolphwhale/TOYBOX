// HUD Timer: a big round stopwatch bursting out of the screen. A tangerine slice fills the dial tick by tick, then the watch rings.
// Nodes: watch (rattles), hand (sweeps), slice (its mesh shows only the first part of its triangles), button.
import { Model, TAU, extrude, ball, cyl, clamp, sstep } from '../worldkit.js';
import { television, HUD, COL, zone, dish, pill, bean, soup, shiver, hop, WHITE } from './_hudprops.js';

const BLUE = 0x2b9cf2, DEEP = 0x1462f0, R = 0.46, WY = 0.72, N = 48, SR = 0.335;
// pie of N wedges, clockwise from twelve: a low domed top and an outer wall
function pie(r, h) {
  const pos = []; const q = (a, k, z) => [Math.sin(a) * r * k, Math.cos(a) * r * k, z];
  for (let i = 0; i < N; i++) { const a = i / N * TAU, b = (i + 1) / N * TAU; pos.push(0, 0, h, ...q(b, 0.94, h), ...q(a, 0.94, h), ...q(a, 0.94, h), ...q(b, 0.94, h), ...q(b, 1, 0), ...q(a, 0.94, h), ...q(b, 1, 0), ...q(a, 1, 0)); }
  return soup(pos, 0.6);
}
const set = (group, k) => { // k = 0..N wedges shown
  const s = group.getObjectByName('slice'), h = group.getObjectByName('hand'); if (!s) return; const mesh = s.children[0]; if (mesh) { mesh.geometry.setDrawRange(0, Math.round(k) * 9); } s.visible = k >= 1; h.rotation.z = -k / N * TAU;
};
export default {
  id: 'md_hud_timer', label: 'HUD Timer', ...HUD,
  build() {
    const hands = [pill(0.05, 0.17, 0.04).translate(0, 0.055, 0), pill(0.05, 0.13, 0.04).rotateZ(-Math.PI / 2).translate(0.04, 0, 0)];
    const m = new Model(), { tv, add, mat, at } = television(m, { accent: BLUE, badge: hands, antennae: [[-0.44, -0.12, 0.2], [0.44, 0.12, 0.2]] });
    const w = m.node('watch', at(0, WY, 0.15), tv), A = (g, tone, x = 0, y = 0, z = 0, o = {}) => m.add(g, o.mat || mat, { in: w, tone, p: [x, y, z], ...o });
    A(dish([[0, -0.02], [R * 0.9, -0.02, 0], [R, 0.02], [R, 0.075], [R * 0.93, 0.105], [R * 0.84, 0.105], [R * 0.8, 0.06, 0], [0, 0.06]], { seg: 30, fillet: 0.02, steps: 1 }), DEEP);
    A(dish([[R * 0.82, 0.05], [R * 0.79, 0.066], [0, 0.066]], { seg: 30, fillet: 0.01, steps: 1 }), 0xfffbee, 0, 0, 0, { ao: false, shade: WHITE });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, big = i % 3 === 0; A(big ? bean(0.045, 0.085, 0.034) : ball(0.017, 6, 4), big ? DEEP : COL.peri, Math.sin(a) * 0.328, Math.cos(a) * 0.328, 0.075, { r: [0, 0, -a], ao: false }); }
    // crown: neck, press button, and two shoulder studs
    A(cyl(0.07, 0.085, 0.09, { seg: 12, bevel: 0.02 }), COL.peri, 0, R - 0.02, 0.045);
    for (const s of [-1, 1]) { const a = s * 0.72; A(cyl(0.05, 0.04, 0.09, { seg: 10, bevel: 0.018 }), COL.tang, Math.sin(a) * (R - 0.015), Math.cos(a) * (R - 0.015), 0.045, { r: [0, 0, -a] }); }
    const b = m.node('button', [0, R + 0.055, 0.045], w); m.add(cyl(0.115, 0.125, 0.09, { seg: 16, bevel: 0.03 }), mat, { in: b, tone: COL.tang });
    const s = m.node('slice', [0, 0, 0.068], w); m.add(pie(SR * 0.9, 0.026), mat, { in: s, tone: 0xff8a1c, ao: false, shade: 1.15 });
    const h = m.node('hand', [0, 0, 0.1], w); m.add(extrude([[-0.032, -0.08], [0.032, -0.08], [0.03, 0.2], [0, 0.3], [-0.03, 0.2]], 0.04, { bevel: 0.012, round: 0.02, steps: 1, bseg: 1 }), mat, { in: h, tone: 0x2f3a94, ao: false }); m.add(dish([[0, 0], [0.062, 0], [0.052, 0.04], [0, 0.045]], { seg: 14, fillet: 0.015, steps: 1 }), mat, { in: h, tone: 0xffcf3a, ao: false });
    A(pill(0.03, 0.27, 0.03), 0x2f3a94, 0, 0.135, 0.086, { ao: false });
    const g = m.done(); set(g, 17); return g;
  },
  animate(group, t) {
    const T = 7.2, u = t % T, w = group.getObjectByName('watch'), b = group.getObjectByName('button'); if (!w) return;
    // 24 ticks in 6 s, each with a tiny overshoot; then it rings, the button is pressed, and the slice empties
    const x = u / 0.25, i = Math.floor(x), f = x - i, step = i + clamp(f * 5) + (f < 0.5 ? Math.sin(clamp(f * 2) * Math.PI) * 0.12 : 0);
    const ring = u > 6 ? sstep(6, 6.1, u) * (1 - sstep(6.65, 6.8, u)) : 0, back = sstep(6.8, 7.15, u);
    set(group, u < 6 ? Math.min(N, step * 2) : N * (1 - back));
    w.rotation.z = ring * Math.sin(u * 46) * 0.055; w.position.y = WY - 0.12 + ring * Math.abs(Math.sin(u * 23)) * 0.03; b.position.y = R + 0.055 - hop((u - 6.72) / 0.3) * 0.045;
    shiver(group, t, 1 + ring * 4);
  },
  hitbox: zone,
  notes: 'A big blue stopwatch bursts out of a little toy television. An orange slice fills the dial tick by tick, then the watch rings and starts again. It adds a clock to the player\'s screen. Nothing is solid, and it is hidden in play.',
};
