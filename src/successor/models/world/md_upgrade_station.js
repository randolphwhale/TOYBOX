// Upgrade Station: a workbench under a big arrow-shaped board. Every level a gold star pops out of its socket up the arrow; at the top level
// the star from the anvil springs out above the tip. Moving nodes: 'mallet' (tips about z at the bench), 'star0'.. (one per level, scale 0.01 = not yet),
// 'work' (the star being hammered on the anvil), 'crown' (top star, max level only), 'spark' (chips that fly off a hit).
import { Model, V3, TAU, mix, sstep, clamp, lathe, tube, ball, ring, extrude, starPts, heartPts, rbox, warp, smooth } from '../worldkit.js';
import { wood, toy, metal, W, GOLD, cbox, slat, turned } from './_market.js';

const VIO = 0x9468ff, VIO2 = 0x432a8c, CREAM = 0xfff3d6, MINT = 0x5fe0b0, STEEL = 0xc4d2ea, PINK = 0xff6f9c;
const TOP = 0.86, BZ = -0.36, LEAN = -0.07, HIT = 1.6;
const PIV = [0.12, TOP + 0.13, 0.1], ANV = [-0.5, TOP + 0.27, 0.3], ARM = Math.hypot(ANV[0] - PIV[0], ANV[2] - PIV[2]), YAW = Math.atan2(ANV[2] - PIV[2], PIV[0] - ANV[0]);
// arrow outline: straight shaft from y0 to y1, head to the tip. g grows it outward
const arrow = (y0, y1, tip, ws, wh, g = 0, r = 0.09) => [[-ws - g, y0, 0.05], [ws + g, y0, 0.05], [ws + g, y1 - g, 0.05], [wh + g * 1.7, y1 - g, r], [0, tip + g * 1.35, r * 1.5], [-wh - g * 1.7, y1 - g, r], [-ws - g, y1 - g, 0.05]];
const Y0 = 0.5, Y1 = 2.2, TIP = 2.96, WS = 0.3, WH = 0.68;
// socket heights: they climb the shaft and the last one sits in the arrow head
export const sockets = (n) => Array.from({ length: n }, (_, i) => { const u = n > 1 ? i / (n - 1) : 1; return { y: mix(n > 3 ? 1.23 : 1.4, 2.46, u), r: mix(n > 3 ? 0.138 : 0.185, 0.205, u ** 2.4) }; });

export default {
  id: 'md_upgrade_station', label: 'Upgrade Station', family: 'Signs and shops', size: [1.6, 3.1, 1.6],
  build(opts = {}) {
    const m = new Model(), wd = wood(), ty = toy(), mt = metal(), max = clamp(opts.max ?? 5, 1, 5), S = sockets(max);
    // ---- workbench: flared trestle legs, violet apron with a drawer, thick top with a dip in it
    for (const s of [-1, 1]) for (const z of [-1, 1]) m.add(warp(rbox(0.21, 0.74, 0.21, 0.045, { seg: 1 }), (v) => { const k = 1 - v.y / 0.74; v.x += s * 0.07 * k * k; v.z += z * 0.06 * k * k; const q = 1 + 0.25 * k; v.x *= q; v.z *= q; }, 0.7), wd, { p: [s * 0.56, 0, z * 0.42 + 0.02], tone: W.mid });
    m.add(cbox(1.26, 0.34, 0.86, 0.04), ty, { p: [0, 0.4, 0.02], tone: VIO, shade: 1.15 });
    m.add(cbox(1.2, 0.1, 0.8, 0.03), wd, { p: [0, 0.15, 0.02], tone: W.honey });
    for (let i = 0; i < 4; i++) m.add(slat(1.6, 0.31, 0.15, 'x', i + 2, 0.04).rotateX(Math.PI / 2), wd, { p: [0, TOP - 0.075, -0.47 + i * 0.315 + 0.02], tone: i % 2 ? W.pale : 0xffe0a4 });
    // drawer with a coin slot, a heart of the piece: you pay here
    m.add(cbox(0.72, 0.27, 0.09, 0.035), wd, { p: [-0.02, 0.435, 0.46], tone: CREAM });
    m.add(cbox(0.3, 0.075, 0.04, 0.015), mt, { p: [-0.02, 0.575, 0.5], tone: GOLD }); m.add(cbox(0.2, 0.028, 0.012, 0.005), ty, { p: [-0.02, 0.599, 0.518], tone: 0x2e2358, ao: false });
    m.add(ball(0.05, 8, 6), mt, { p: [-0.02, 0.505, 0.53], tone: GOLD });
    // shelf: a tin of paint and a bundle of planks
    m.add(turned([[0.14, 0], [0.15, 0.02], [0.15, 0.2], [0.16, 0.215], [0.13, 0.225], [0, 0.2]], 1, 12, 0.4), ty, { p: [0.28, 0.25, 0.26], tone: MINT });
    for (let i = 0; i < 2; i++) m.add(slat(0.62, 0.17, 0.07, 'x', i + 20).rotateX(Math.PI / 2), wd, { p: [-0.2, 0.29 + i * 0.075, 0.2], r: [0, i * 0.12 - 0.05, 0], tone: i ? W.pale : W.honey });
    // ---- the arrow board: cream frame, violet face with star sockets cut through it
    const L = (g) => { g.rotateX(LEAN); g.translate(0, 0.02, BZ); return g; };
    m.add(L(extrude(arrow(Y0, Y1, TIP, WS, WH, 0.085, 0.13), 0.17, { bevel: 0.045, bseg: 2 }).translate(0, 0, -0.04)), wd, { tone: 0xffdf9c, shade: 1.12 });
    const holes = S.map(({ y, r }) => starPts(r * 1.04, r * 0.6, 5, y).map(([a, b]) => [a, b, 0.03]));
    m.add(L(smooth(extrude(arrow(Y0, Y1, TIP, WS, WH), 0.11, { bevel: 0.02, bseg: 1, holes, steps: 1 }), 0.8).translate(0, 0, 0.07)), ty, { tone: VIO, shade: 1.08, ao: false });
    for (const { y, r } of S) m.add(L(extrude(starPts(r * 1.14, r * 0.66, 5, y), 0.02, { bevel: 0.004, bseg: 1, steps: 1 }).translate(0, 0, 0.052)), ty, { tone: VIO2, ao: false });
    // back: two battens and a prop so it stands honestly
    for (const [y, w] of [[1.0, 0.62], [1.7, 0.62], [2.36, 0.98]]) m.add(L(slat(w, 0.13, 0.07, 'x', y * 9).translate(0, y, -0.15)), wd, { tone: W.mid });
    m.add(L(extrude(heartPts(0.36, 16), 0.07, { bevel: 0.025, bseg: 1 }).translate(0, 2.04, -0.15)), ty, { tone: PINK });
    m.add(tube([[0, 1.72, -0.66], [0, 1.0, -0.68], [0, 0.03, -0.72]], 0.065, 0.055, { seg: 8, rings: 4, square: 4, up: V3(0, 0, 1) }), wd, { tone: W.honey });
    for (const s of [-1, 1]) m.add(L(turned([[0.055, 0], [0.05, 0.03], [0, 0.045]], 1, 8, 0).rotateX(Math.PI / 2).translate(s * 0.53, Y1 + 0.085, 0.115)), mt, { tone: GOLD });
    // ---- little toy anvil on a stump collar
    const [ax, , az] = ANV; m.add(turned([[0.25, 0], [0.26, 0.05], [0.22, 0.08]], 1, 12, 0.3), wd, { p: [ax, TOP, az], tone: W.mid });
    m.add(extrude([[-0.17, 0, 0.03], [0.17, 0, 0.03], [0.09, 0.07, 0.04], [0.12, 0.11, 0.03], [0.21, 0.13, 0.03], [0.21, 0.21, 0.03], [-0.17, 0.21, 0.03], [-0.33, 0.18, 0.03], [-0.12, 0.11, 0.04], [-0.08, 0.07, 0.04]], 0.25, { bevel: 0.03, steps: 2, bseg: 1 }), mt, { p: [ax, TOP + 0.06, az], tone: STEEL, r: [0, 0.3, 0] });
    // ---- star on the anvil, the level stars, the crown
    const wk = m.node('work', ANV); m.add(extrude(starPts(0.2, 0.115), 0.1, { bevel: 0.035, round: 0.035, steps: 2, bseg: 1 }).rotateX(-Math.PI / 2), mt, { in: wk, ao: false, p: [0, 0.05, 0], tone: 0xffd050, shade: 1.15 });
    S.forEach(({ y, r }, i) => { const p = V3(0, y, 0.12).applyAxisAngle(V3(1, 0, 0), LEAN), n = m.node('star' + i, [p.x, p.y + 0.02, p.z + BZ], null, [LEAN, 0, 0]);
      m.add(extrude(starPts(r * 1.06, r * 0.61), 0.14, { bevel: 0.05, round: 0.03, steps: 1, bseg: 2 }), mt, { in: n, ao: false, p: [0, 0, 0.07], tone: GOLD, shade: (x, yy, z) => (z > 0.03 ? 1.22 : 1) }); });
    const cp = V3(0, TIP + 0.06, 0).applyAxisAngle(V3(1, 0, 0), LEAN), cr = m.node('crown', [0, cp.y, cp.z + BZ - 0.02]), K = { in: cr, ao: false };
    m.add(tube(Array.from({ length: 22 }, (_, i) => { const a = i / 21 * TAU * 3; return [Math.sin(a) * 0.075, i / 21 * 0.13, Math.cos(a) * 0.075]; }), 0.018, 0.018, { seg: 4, rings: 26 }), mt, { ...K, tone: STEEL });
    m.add(extrude(starPts(0.33, 0.19), 0.19, { bevel: 0.07, round: 0.055, steps: 2, bseg: 2 }), mt, { ...K, p: [0, 0.34, 0], tone: 0xffcf3c, shade: 1.2 });
    for (const s of [-1, 1]) m.add(extrude([[0.17, -0.06, 0.03], [0.4, -0.03, 0.05], [0.37, 0.04, 0.03], [0.53, 0.09, 0.05], [0.47, 0.15, 0.03], [0.6, 0.27, 0.06], [0.33, 0.24, 0.06], [0.16, 0.1, 0.03]].map(([x, y, q]) => [x * s, y, q])[s > 0 ? 'slice' : 'reverse'](), 0.08, { bevel: 0.03, steps: 1, bseg: 1 }), mt, { ...K, p: [0, 0.33, -0.02], r: [0, -s * 0.3, 0], tone: 0xfffaf0, shade: 1.25 }); // little wings
    // ---- the mallet: a fat pink-banded wooden head on a turned handle
    const yw = m.node('stand', PIV, null, [0, YAW, 0]); m.add(cbox(0.2, 0.2, 0.3, 0.05), wd, { in: yw, p: [0.02, -0.13, 0], tone: W.mid });
    const ml = m.node('mallet', [0, 0, 0], yw), H = { in: ml, ao: false }, HY = 0.19;
    m.add(turned([[0, -0.19], [0.075, -0.19], [0.085, -0.17], [0.085, 0.17], [0.075, 0.19], [0, 0.19]], 1, 9, 0.3).rotateX(Math.PI / 2), wd, { ...H, p: [0, 0.045, 0], tone: 0xe4ecfa });
    m.add(cbox(0.15, HY + 0.13, 0.15, 0.04), wd, { ...H, p: [0.01, -0.03, 0], tone: W.honey });
    m.add(turned([[0.055, 0], [0.065, 0.12], [0.045, 0.3], [0.05, ARM]], 1, 8, 0).rotateZ(Math.PI / 2), wd, { ...H, p: [0.0, HY, 0], tone: W.pale });
    m.add(turned([[0, 0], [0.19, 0], [0.21, 0.03], [0.235, 0.21], [0.21, 0.39], [0.19, 0.42], [0, 0.42]], 1, 14, 0.4), wd, { ...H, p: [-ARM, HY - 0.05 - 0.1 + 0.18, 0], tone: 0xffc070 });
    for (const y of [0.08, 0.34]) m.add(turned([[0.21, -0.035], [0.245, -0.03], [0.245, 0.03], [0.21, 0.035]], 1, 14, 0.2), wd, { ...H, p: [-ARM, HY + 0.03 + y, 0], tone: PINK });
    // a pot of mint paint with its brush, ready on the right
    m.add(turned([[0.15, 0], [0.165, 0.02], [0.165, 0.2], [0.18, 0.215], [0.18, 0.24], [0.145, 0.24], [0.14, 0.2], [0, 0.2]], 1, 13, 0.4), ty, { p: [0.55, TOP, 0.3], tone: (0xfffaf0) }); m.add(turned([[0.143, 0.215], [0, 0.22]], 1, 13, 0.4), ty, { p: [0.55, TOP, 0.3], tone: MINT, ao: false }); m.add(ball(0.05, 6, 5, 0.9, 1.6, 0.4), ty, { p: [0.51, TOP + 0.17, 0.468], tone: MINT, ao: false });
    m.add(tube([[0.52, TOP + 0.16, 0.28], [0.66, TOP + 0.5, 0.2]], (v) => mix(0.028, 0.042, v), 0.03, { seg: 6, rings: 2 }), wd, { tone: PINK });
    const sp = m.node('spark', [ANV[0], ANV[1] + 0.08, ANV[2]]); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3; m.add(extrude(starPts(0.07, 0.035, 4), 0.03, { bevel: 0.01, steps: 1, round: 0.008, bseg: 1 }), ty, { in: sp, ao: false, shadow: false, p: [Math.sin(a) * 0.3, 0.02 + (i % 2) * 0.09, Math.cos(a) * 0.3], r: [0, a, 0], tone: i % 2 ? 0xffe25a : 0xfffbe0 }); }
    const g = m.done({ ao: 0.45 }); this.animate(g, 0, opts); return g;
  },
  animate(g, t, opts = {}) {
    const n = (k) => g.getObjectByName(k); if (!n('mallet')) return; const max = clamp(opts.max ?? 5, 1, 5), lv = clamp(opts.level ?? 3, 0, max), full = lv >= max, f = (((t - 0.5) / HIT) % 1 + 1) % 1;
    for (let i = 0; i < max; i++) { const s = n('star' + i), on = i < lv; s.visible = on; if (on) { s.scale.setScalar(1 + 0.05 * Math.sin(t * TAU / 1.6 - i * 0.9)); s.rotation.z = 0.08 * Math.sin(t * TAU / 1.6 - i * 0.9); } }
    // wind up slowly, drop fast, bounce once. Raised = handle tipped up to the right
    const up = f < 0.62 ? sstep(0.12, 0.6, f) : 1 - ((f - 0.62) / 0.1) ** 2, k = full ? 0 : f < 0.72 ? Math.max(0, up) : 0.14 * Math.max(0, Math.sin((f - 0.72) / 0.13 * Math.PI)) * (f < 0.85 ? 1 : 0);
    n('mallet').rotation.z = full ? 0 : -k * 0.62;
    const w = n('work'); w.visible = !full; const q = f > 0.72 && f < 0.95 ? 1 - (f - 0.72) / 0.23 : 0; w.scale.set(1 + q * 0.18, 1 - q * 0.45, 1 + q * 0.18);
    const sp = n('spark'); sp.visible = !full && q > 0; sp.scale.setScalar(0.5 + (1 - q) * 1.1); sp.position.y = ANV[1] + 0.08 + (1 - q) * 0.12;
    const c = n('crown'); c.visible = full; c.scale.y = 1 + 0.06 * Math.sin(t * TAU / 0.8); c.rotation.z = 0.1 * Math.sin(t * TAU / 1.6); c.rotation.y = 0.35 * Math.sin(t * TAU / 3.2);
  },
  variants: [{ label: 'Level 0', opts: { level: 0 } }, { label: 'Level 3 of 5', opts: { level: 3 } }, { label: 'Top level', opts: { level: 5 } }],
  hitbox: [
    { type: 'box', size: [1.6, TOP, 1.26], pos: [0, 0, 0.02], note: 'solid bench, can be stood on' },
    { type: 'box', size: [0.8, 1.32, 0.3], pos: [0, TOP, -0.45], note: 'arrow board, shaft' },
    { type: 'box', size: [1.5, 0.42, 0.3], pos: [0, 2.14, -0.53], note: 'arrow board, wide part of the head' }, { type: 'box', size: [0.74, 0.4, 0.3], pos: [0, 2.56, -0.56], note: 'tip of the arrow' },
    { type: 'box', size: [0.52, 0.85, 0.5], pos: [-0.5, TOP, 0.3], note: 'anvil and mallet' }, { type: 'cylinder', size: [0.18, 0.26], pos: [0.55, TOP, 0.3], note: 'paint pot' },
  ],
  notes: 'A cosy workbench under a big upward arrow with star-shaped holes. Each upgrade makes one gold star pop out of its hole, climbing towards the tip. A fat wooden mallet keeps tapping a star on the anvil, and at the top level that star springs up above the arrow on little wings. The bench and the arrow are solid.',
};
