import { Model, lathe, ball, tube, extrude, warp, mix, clamp } from '../worldkit.js';
// Second round, plain: a domed foot, a fat pole with a gold ball, one big plump flag. It waits low and white; touched, it flies high with a tick.
import { shine, plain, gold, WHITE } from './_plain.js';
const LOW = 0.72, HIGH = 1.8, LEN = 1.05, wave = (x) => 0.07 * Math.sin(x * 6.2);
const TICK = [[-0.2, 0.02], [-0.07, -0.19], [0.24, 0.16], [0.15, 0.25], [-0.06, 0.01], [-0.12, 0.1]];
export default {
  id: 'checkpoint', label: 'Checkpoint', family: 'Level flow', size: [1, 2.6, 1],
  build({ state = 'on' } = {}) {
    const on = state !== 'idle', m = new Model(), white = shine(WHITE);
    m.add(lathe([[0.5, 0], [0.5, 0.1], [0.32, 0.24], [0, 0.28]], { seg: 14, fillet: 0.06, steps: 1, cos: 0.1 }), shine(0x9a63e0));
    m.add(lathe([[0.11, 0.2], [0.085, 2.3]], { seg: 8, steps: 1 }), white);
    m.add(ball(0.19, 10, 7), gold(), { p: [0, 2.4, 0], ao: false });
    const flag = m.node('flag', [0, on ? HIGH : LOW, 0]), cloth = m.node('cloth', [0, 0, 0], flag);
    m.add(tube(Array.from({ length: 7 }, (_, i) => { const x = i / 6 * LEN; return [x, 0, wave(x)]; }), (v) => 0.06 - 0.02 * v, (v) => mix(0.45, 0.05, v ** 1.15), { seg: 8, rings: 8, square: 3 }), plain(on ? 0xff6a2c : 0xffffff, { glow: on ? 0.1 : 0.3 }), { in: cloth, ao: false });
    if (on) for (const s of [1, -1]) m.add(warp(extrude(TICK, 0.05, { bevel: 0.015, round: 0.02, steps: 1, bseg: 1 }), (v) => { v.z += wave(0.3 + v.x * s) * s; }), white, { in: cloth, p: [0.3, 0, s * 0.06], r: [0, s > 0 ? 0 : Math.PI, 0], ao: false, shadow: false });
    return m.done({ ao: 0.35 });
  },
  // opts.rise 0..1 raises the flag
  animate(group, t, opts = {}) {
    const on = opts.state !== 'idle', k = 1 - (1 - clamp(opts.rise ?? (on ? 1 : 0))) ** 3, flag = group.getObjectByName('flag'), cloth = group.getObjectByName('cloth');
    flag.position.y = mix(LOW, HIGH, k); cloth.rotation.y = Math.sin(t * Math.PI * 1.5) * mix(0.07, 0.25, k); cloth.rotation.z = mix(-0.16, 0.03 * Math.sin(t * Math.PI * 1.5 + 1), k); cloth.scale.x = 1 - 0.05 * k * (1 + Math.sin(t * Math.PI * 3));
  },
  variants: [{ label: 'Reached', opts: { state: 'on' } }, { label: 'Not reached', opts: { state: 'idle' } }],
  hitbox: [
    { type: 'cylinder', size: [0.5, 0.26], pos: [0, 0, 0], note: 'solid foot' }, { type: 'cylinder', size: [0.11, 2.55], pos: [0, 0, 0], note: 'solid pole' },
    { type: 'cylinder', size: [0.85, 2.4], pos: [0, 0, 0], sensor: true, note: 'touch zone: saves the spot' },
  ],
  notes: 'One big plump flag on a fat white pole. Before you reach it the flag hangs low and white. Touch it and it shoots up, turns orange and shows a tick. The foot and the pole are solid, the flag is soft and Lad passes through it.',
};
