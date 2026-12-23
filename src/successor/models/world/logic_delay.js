// DELAY box: a snail carries the light over a little hill. Input lights its shell, it crawls to the flag, and only then does the nose light.
// When the input goes dark the shell goes dark and the snail crawls home; the nose stays lit until it gets there.
// Nodes: snail (rides the hill, position from `k`), shell (its lamp), flag (lamp, lit with the nose).
// Game: opts.a = input, opts.k = 0..1 where the snail is (1 = at the flag), opts.face = 0..1 optional eased turn. Without them it plays a demo.
import { Model, C, V3, ball, tube, extrude, clamp, sstep, warp } from '../worldkit.js';
import { logicBase, logicHitbox, LAMP, LIDS, paint } from './_logic.js';
import { finish, lamps, loop } from './_logictime.js';

const BOX = { lid: LIDS.delay, w: 1.3, d: 1.1, inputs: 1, outputs: 1 }, W = 0.51, H = 0.15, RUN = 0.24;
const hill = (x) => 0.035 + H * (1 - (x / W) ** 2), slope = (x) => Math.atan(-2 * H * x / (W * W));
export default {
  id: 'logic_delay', label: 'Delay box', family: 'Logic', size: [1.3, 0.6, 1.2],
  build(o = {}) {
    const m = new Model(), P = paint(), B = logicBase(m, { ...BOX, ...o }), y0 = B.top - 0.01;
    // the hill, with a cream path over it
    const arc = (w, up, n) => Array.from({ length: n + 1 }, (_, i) => { const x = w - 2 * w * i / n; return [x, hill(x) + up, 0]; });
    m.add(extrude([[-W, 0, 0.01], [W, 0, 0.01], ...arc(W, 0, 12)], 0.5, { bevel: 0.05, bseg: 2, steps: 1 }), P, { p: [0, y0, B.cz], tone: 0x9be83a });
    m.add(extrude([[-W + 0.03, 0.01, 0], [W - 0.03, 0.01, 0], ...arc(W - 0.03, 0.014, 12)], 0.24, { bevel: 0.014, bseg: 1 }), P, { p: [0, y0, B.cz + 0.05], tone: 0xffe9b0 });
    // finish flag at the far end, behind the path
    const fp = [0.4, y0 + hill(0.4) - 0.02, B.cz - 0.17], flag = m.node('flag', fp);
    m.add(tube([[0, 0, 0], [0, 0.5, 0]], 0.024, 0.024, { seg: 7, rings: 1 }), P, { p: fp, tone: C.white, ao: false });
    m.add(ball(0.042, 8, 5), P, { p: [fp[0], fp[1] + 0.51, fp[2]], tone: C.white, ao: false });
    m.add(warp(extrude([[0, 0.23, 0.01], [0.24, 0.355, 0.03], [0, 0.48, 0.01]], 0.06, { bevel: 0.02, bseg: 1, steps: 2 }), (v) => { v.z += Math.sin(v.x * 14) * 0.02; }), LAMP.off(), { in: flag, ao: false });
    // the snail, facing +X
    const s = m.node('snail', [-RUN, y0, B.cz + 0.05]), SK = 0xffd2b4, op = { in: s, tone: SK, ao: false };
    m.add(tube([[-0.25, 0.018, 0], [-0.12, 0.045, 0], [0.05, 0.05, 0], [0.15, 0.09, 0], [0.19, 0.2, 0], [0.2, 0.26, 0]], (v) => 0.02 + 0.075 * Math.sin(Math.min(1, v * 1.7) * 1.57), (v) => 0.018 + 0.034 * Math.min(1, v * 3) + 0.03 * v, { seg: 8, rings: 9 }), P, op);
    m.add(ball(0.095, 10, 7, 1, 0.95, 1), P, { ...op, p: [0.205, 0.255, 0] });
    for (const z of [-1, 1]) {
      m.add(tube([[0.21, 0.3, z * 0.035], [0.23, 0.4, z * 0.065]], 0.021, 0.021, { seg: 6, rings: 1 }), P, op);
      m.add(ball(0.054, 9, 6), P, { ...op, p: [0.235, 0.425, z * 0.07], tone: C.white });
      m.add(ball(0.032, 7, 4), P, { ...op, p: [0.266, 0.432, z * 0.078], tone: C.ink });
      m.add(ball(0.026, 7, 4, 1, 0.8, 0.5), P, { ...op, p: [0.225, 0.235, z * 0.088], tone: 0xff7f8c });
    }
    const sh = m.node('shell', [-0.045, 0.225, 0], s);
    m.add(ball(0.18, 16, 10, 1, 1, 0.68), LAMP.off(), { in: sh, ao: false });
    // a fat cream swirl on both sides, lying on the shell
    for (const z of [-1, 1]) {
      const pts = Array.from({ length: 15 }, (_, i) => { const k = i / 14, a = -0.9 + k * 9.4, r = 0.158 * (1 - k * 0.94); return V3(Math.cos(a) * r, Math.sin(a) * r, z * 0.68 * Math.sqrt(0.18 ** 2 - r * r)); });
      m.add(tube(pts, (v) => 0.021 - v * 0.003, 0.016, { seg: 5, rings: 20, up: V3(0, 0, 1) }), P, { in: s, p: [-0.045, 0.225, 0], tone: 0xfff1cc, ao: false });
    }
    return finish(m);
  },
  animate(g, t, o = {}) {
    let a, k, go = 0, face;                                         // face: 0 looks at the flag, 1 looks home
    if (o.a != null || o.k != null) { a = !!o.a; k = clamp(o.k ?? +a); go = k > 0 && k < 1; face = clamp(o.face ?? (a ? 0 : sstep(0, 0.08, k))); }
    else { const q = loop(t, 8), h = q % 4; a = q < 4; const c = clamp((h - 0.35) / 2.4); k = a ? c : 1 - c; go = c > 0 && c < 1;
      face = a ? 1 - sstep(0, 0.35, h) : sstep(0, 0.35, h); }
    const arrived = a ? k >= 1 : k > 0, out = arrived !== !!o.invert, x = -RUN + 2 * RUN * k, s = g.getObjectByName('snail'), w = go ? Math.sin(t * 9) : 0;
    s.position.x = x; s.position.y = 0.44 + hill(x) + 0.008; s.rotation.order = 'ZYX'; s.rotation.z = slope(x); s.rotation.y = -Math.PI * face; s.scale.set(1.12 + 0.07 * w, 1.12 - 0.04 * w, 1.12);
    g.getObjectByName('flag').rotation.y = 0.15 + (out ? Math.sin(t * 6) * 0.22 : 0);
    lamps(g, a, 'in0', 'shell'); lamps(g, out, 'out0', 'flag');
  },
  variants: [
    { label: 'Waiting', opts: { a: false, k: 0 } }, { label: 'Input lit, light on its way', opts: { a: true, k: 0.45 } }, { label: 'Arrived, output lit', opts: { a: true, k: 1 } },
    { label: 'Input dark again, output still lit', opts: { a: false, k: 0.55 } }, { label: 'Inverted, waiting', opts: { a: false, k: 0, invert: true } },
  ],
  hitbox: () => logicHitbox({ ...BOX, symbol: [1.02, 0.66, 0.5] }),
  notes: 'A snail carries the light over a small hill. Light the input and its shell glows, but the flag and the nose only light when it reaches the end. When the input goes dark it crawls home and the output goes dark late too. The box, hill and snail are solid.',
};
