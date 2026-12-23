// HUD Checklist: a clipboard too tall for its television. Three boxes, three fat ticks; the last tick stamps itself in, over and over.
// Nodes: tick0..tick2 (the ticks), pencil (rocks behind the page).
import { Model, mats, TAU, rbox, extrude, loft, tube, ball, cyl, rectPts, sstep } from '../worldkit.js';
import { television, HUD, COL, zone, pill, tickPts, hop, WHITE } from './_hudprops.js';

const GREEN = 0x35c25e, DEEP = 0x0fae48, ROWS = [0.89, 0.665, 0.44], BX = -0.19;
export default {
  id: 'md_hud_checklist', label: 'HUD Checklist', ...HUD,
  build() {
    const m = new Model(), { tv, add, mat, at } = television(m, { accent: GREEN, badge: [extrude(tickPts(0.72), 0.05, { bevel: 0.015, bseg: 1 }).translate(-0.01, -0.05, 0)] });
    add(rbox(0.86, 0.98, 0.07, 0.034), 0xffffff, 0, 0.225, 0.15, { mat: mats.wood(0xe09a50) });
    // two sheets: the top one lifts its lower corner
    add(rbox(0.75, 0.85, 0.02, 0.009, { seg: 1 }), 0xe6dcc6, 0.012, 0.262, 0.19, { r: [0, 0, 0.02] });
    const page = rbox(0.75, 0.85, 0.022, 0.01, { seg: 1 });
    add(page, 0xfffdf4, -0.006, 0.275, 0.206, { shade: WHITE });
    ROWS.forEach((y, i) => {
      add(extrude(rectPts(0.2, 0.2), 0.05, { round: 0.05, bevel: 0.016, bseg: 1, steps: 2, holes: [rectPts(0.115, 0.115).reverse().map((p) => [...p, 0.02])] }), COL.peri, BX, y, 0.228);
      add(pill([0.3, 0.36, 0.25][i], 0.07, 0.035), 0xf2c982, [0.13, 0.16, 0.105][i], y, 0.22);
      const n = m.node('tick' + i, at(BX, y - 0.01, 0.262), tv);
      m.add(extrude(tickPts(0.8), 0.075, { bevel: 0.022, steps: 2, bseg: 1 }), mat, { in: n, tone: DEEP, shade: WHITE, p: [-0.005, -0.03, 0], ao: false });
    });
    // clip: a tangerine jaw with a rolled periwinkle grip
    add(extrude([[-0.2, 0, 0.04], [0.2, 0, 0.04], [0.17, 0.11, 0.05], [0.09, 0.13, 0.04], [0.075, 0.2, 0.07], [-0.075, 0.2, 0.07], [-0.09, 0.13, 0.04], [-0.17, 0.11, 0.05]], 0.1, { bevel: 0.028, bseg: 1, steps: 2, holes: [Array.from({ length: 8 }, (_, i) => [Math.cos(-i / 8 * TAU) * 0.032, 0.135 + Math.sin(-i / 8 * TAU) * 0.032, 0])] }), COL.tang, 0, 1.1, 0.2);
    add(tube([[-0.21, 0, 0], [0.21, 0, 0]], 0.032, 0.032, { seg: 8, rings: 1 }), COL.periDark, 0, 1.1, 0.235);
    for (const s of [-1, 1]) add(ball(0.042, 8, 6), COL.periDark, s * 0.21, 1.1, 0.235);
    // pencil tucked behind the board
    const p = m.node('pencil', at(0.5, 0.55, 0.13), tv, [0, 0, -0.2]), P = (g, tone, y) => m.add(g, mat, { in: p, tone, p: [0, y, 0] });
    P(cyl(0.055, 0.055, 0.5, { seg: 6, bevel: 0.01 }), 0xffc928, 0); P(cyl(0.06, 0.06, 0.07, { seg: 10, bevel: 0.015 }), COL.peri, 0.49); P(loft([[0, 0.056, 0.056], [0.05, 0.06, 0.06], [0.09, 0.045, 0.045], [0.105, 0.015, 0.015]], { seg: 10, rings: 5 }), 0xff7f9c, 0.55);
    return m.done();
  },
  animate(group, t) {
    const u = t % 3.6, n = [0, 1, 2].map((i) => group.getObjectByName('tick' + i)); if (!n[2]) return;
    // last tick: leaps off the page, hangs, stamps back; the others jump a little when it lands
    const up = u < 0.35 ? sstep(0, 0.35, u) : u < 0.75 ? 1 : u < 0.92 ? 1 - ((u - 0.75) / 0.17) ** 2 : 0, land = u > 0.92 ? Math.exp(-(u - 0.92) * 6) * Math.cos((u - 0.92) * 22) : 0;
    n[2].position.set(-0.19, 0.31 + up * 0.025, 0.262 + up * 0.13); n[2].rotation.z = up * (0.25 + Math.sin(u * 14) * 0.06); n[2].scale.set(1 + up * 0.14 + land * 0.22, 1 + up * 0.14 - land * 0.2, 1);
    for (const i of [0, 1]) { const h = hop((u - 0.95 - (1 - i) * 0.1) / 0.3); n[i].position.y = [0.88, 0.655][i] - 0.12 + h * 0.035; n[i].rotation.z = h * 0.12; }
    group.getObjectByName('pencil').rotation.z = -0.2 + land * 0.05 + Math.sin(t * 1.745) * 0.012;
  },
  hitbox: zone,
  notes: 'A clipboard climbs out of a little toy television, with three boxes and three fat green ticks. The last tick leaps up and stamps itself back in. It adds a task list to the player\'s screen. Nothing is solid, and it is hidden in play.',
};
