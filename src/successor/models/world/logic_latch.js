// Latch box: a fat padlock that leans back on the stage. A pulse on the left plug (set) snaps the hoop shut and it glows; it stays
// shut by itself until a pulse on the right plug (reset) turns the key and the hoop pops open.
// Nodes: lock (shivers on a snap), hoop (pivot = its left leg), key (turns about X), in0 / in1 / out0 lamps as in _logic.js.
import { Model, C, V3, extrude, tube, lathe, heartPts, ball, circlePts, mix, sstep } from '../worldkit.js';
import { logicBase, logicHitbox, LAMP, LIDS, paint, pop } from './_logic.js';
import { soften, light, pulse, ring } from './_logicmem.js';

const BOX = { lid: LIDS.latch, w: 1.3, d: 1.1, inputs: 2, outputs: 1 }, LEAN = -0.42, LEG = 0.165, BODY_H = 0.4, OPEN = 0.46, LIFT = 0.05, LOOP = 7;
const BLUE = 0x3f6cf5, BLUE_D = 0x2b48c4;
export default {
  id: 'logic_latch', label: 'Latch box (set and reset)', family: 'Logic', size: [1.4, 0.6, 1.3],
  build(o = {}) {
    const m = new Model(), P = paint(), L = LAMP.off(), B = logicBase(m, { ...BOX, ...o });
    const lock = m.node('lock', [0, B.top - 0.01, B.cz + 0.11], m.root, [LEAN, 0, 0]);
    // body: a plump shield, wider at the shoulders, with a cream face plate and a heart keyhole
    const shape = (k, r) => [[-0.25 + k, k, r], [0.25 - k, k, r], [0.31 - k, BODY_H - k, r], [-0.31 + k, BODY_H - k, r]];
    m.add(extrude(shape(0, 0.11), 0.27, { bevel: 0.06, bseg: 2, steps: 2 }), P, { in: lock, tone: BLUE });
    m.add(extrude(shape(0.065, 0.07), 0.04, { bevel: 0.015, bseg: 1, steps: 2 }), P, { in: lock, p: [0, 0, 0.14], tone: C.cream });
    m.add(extrude(heartPts(0.23, 20), 0.03, { bevel: 0.008, bseg: 1 }), P, { in: lock, p: [0, 0.2, 0.158], tone: C.navy, ao: false });
    for (const s of [-1, 1]) m.add(lathe([[0.105, 0], [0.105, 0.035], [0, 0.035]], { seg: 9, fillet: 0.015, steps: 1 }), P, { in: lock, p: [s * LEG, BODY_H - 0.012, 0], tone: BLUE_D });
    m.add(lathe([[0.085, 0], [0.085, 0.04], [0, 0.04]], { seg: 9, fillet: 0.015, steps: 1 }), P, { in: lock, p: [0.27, 0.2, 0], r: [0, 0, -Math.PI / 2], order: 'XYZ', tone: BLUE_D });
    // hoop: pivot in the left hole, both legs reach down into the body
    const hoop = m.node('hoop', [-LEG, BODY_H, 0], lock), a = []; a.push([0, -0.06, 0], [0, 0.06, 0]);
    for (let i = 0; i <= 6; i++) { const q = Math.PI * (1 - i / 6); a.push([LEG + Math.cos(q) * LEG, 0.09 + Math.sin(q) * LEG, 0]); }
    a.push([2 * LEG, 0.06, 0], [2 * LEG, -0.06, 0]);
    m.add(tube(a, 0.072, 0.072, { seg: 8, rings: 14, up: V3(0, 0, 1) }), L, { in: hoop, ao: false });
    // key in the right cheek, with a big ring grip
    const key = m.node('key', [0.31, 0.2, 0], lock);
    m.add(extrude(circlePts(0.11, 13, 0.165, 0), 0.075, { bevel: 0.022, bseg: 1, holes: [circlePts(0.05, 9, 0.165, 0)] }), L, { in: key, ao: false });
    m.add(tube([[-0.02, 0, 0], [0.09, 0, 0]], 0.032, 0.032, { seg: 7, rings: 1, caps: false }), L, { in: key, ao: false });
    // set button: a fat dome fed by the left track
    const x = -0.43, z = B.cz + 0.02;
    m.add(lathe([[0.115, 0], [0.115, 0.04], [0, 0.04]], { seg: 12, fillet: 0.015, steps: 1 }), P, { p: [x, B.top - 0.005, z], tone: C.cream });
    m.add(ball(0.088, 10, 5, 1, 0.95, 1), L, { in: m.root.getObjectByName('in0'), p: [x, B.top + 0.035, z], ao: false });
    m.add(tube([[-0.215, B.top + 0.002, B.cz - 0.21], [-0.33, B.top + 0.004, B.cz - 0.2], [x, B.top + 0.004, B.cz - 0.07]], 0.055, 0.032, { seg: 6, rings: 5 }), L, { in: m.root.getObjectByName('in0') });
    m.add(tube([[0.215, B.top + 0.002, B.cz - 0.21], [0.33, B.top + 0.004, B.cz - 0.2], [0.44, B.top + 0.004, B.cz - 0.08]], 0.055, 0.032, { seg: 6, rings: 5 }), L, { in: m.root.getObjectByName('in1') });
    return soften(m.done());
  },
  // opts: a = set input, b = reset input, on = what the latch remembers (all booleans or 0..1). With none given it plays a demo.
  animate(g, t, o = {}) {
    const free = o.a == null && o.b == null && o.on == null, q = ((t % LOOP) + LOOP) % LOOP;
    const a = free ? pulse(q, 0.7, 1.4) : +(o.a ?? 0), b = free ? pulse(q, 4.2, 4.9) : +(o.b ?? 0);
    const shut = free ? pop(sstep(0.85, 1.12, q)) * (1 - sstep(4.45, 4.62, q)) : +(o.on ?? 0), on = free ? q > 0.95 && q < 4.45 : shut > 0.5;
    const hit = free ? ring(q - 1.02) - 0.7 * ring(q - 4.5) : 0, h = g.getObjectByName('hoop');
    h.rotation.z = OPEN * (1 - shut) + (free ? 0.12 * ring(q - 4.6, 20, 5) : 0); h.position.y = BODY_H + mix(LIFT, 0, shut);
    const l = g.getObjectByName('lock'); l.rotation.z = 0.06 * hit; l.scale.y = 1 - 0.06 * Math.abs(hit);
    g.getObjectByName('key').rotation.x = Math.PI * b;
    light(g, 'in0', a > 0.5); light(g, 'in1', b > 0.5); light(g, 'key', b > 0.5); light(g, 'hoop', on); light(g, 'out0', on !== !!o.invert);
  },
  variants: [
    { label: 'Open, output off', opts: { on: false } }, { label: 'Set arrives, snaps shut', opts: { a: true, on: true } }, { label: 'Set is gone, stays shut', opts: { on: true } },
    { label: 'Reset arrives, pops open', opts: { b: true, on: false } }, { label: 'Inverted, open', opts: { on: false, invert: true } },
  ],
  hitbox: () => logicHitbox({ ...BOX, symbol: [1.04, 0.66, 0.56], cz: -0.1 }),
  notes: 'A padlock that remembers. A signal in the left plug snaps the hoop shut and the nose stays lit, even after that signal ends. A signal in the right plug turns the key and the hoop pops open again. The box and the padlock are solid.',
};
