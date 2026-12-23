import { Model, THREE, TAU, clamp, sstep, mix, rbox, lathe, extrude } from '../worldkit.js';
// Second round, plain: a plump round-topped press with a mouth, a big wheel on its side and a fresh present on the tray.
import { gold, shine, SKY } from './_plain.js';
import { toy } from './_p_waves.js';
const BODY = 0xff6fa8, FLOOR = 0.3, OUT = 0.5, W = 1.24, H = 1.78, A = 0.42; // body, tray height, where the present rests, size, half mouth
const dome = (hw, y0, y1, n = 8, foot = 1) => { const o = [[-hw * foot, y0, 0], [hw * foot, y0, 0]]; for (let i = 0; i <= n; i++) { const q = i / n * Math.PI; o.push([Math.cos(q) * hw, y1 - hw * 0.8 + Math.sin(q) * hw * 0.8, 0]); } return o; };
export default {
  id: 'boxgen_machine', label: 'Box Machine', family: 'Waves, stickers and boxes', size: [1.7, 1.9, 1.3],
  build() {
    const m = new Model(), P = toy(), all = m.node('machine');
    // one shell with an arched mouth; the back wall inside is dark
    m.add(extrude(dome(W / 2, 0, H, 8, 0.9), 0.86, { bevel: 0.12, bseg: 2, steps: 1, holes: [dome(A, FLOOR - 0.05, 1.14, 6).reverse()] }), shine(BODY), { in: all, p: [0, 0, -0.1], ao: false, shade: (x, y) => 0.84 + 0.16 * sstep(0, 0.6, y) });
    m.add(extrude(dome(A + 0.03, FLOOR - 0.03, 1.17, 6), 0.1, { bevel: 0 }), P, { in: all, p: [0, 0, -0.38], tone: 0x7a3fc0, ao: false });
    m.add(extrude(dome(A + 0.1, FLOOR - 0.1, 1.24, 6), 0.1, { bevel: 0.03, bseg: 1 }), shine(BODY), { in: all, p: [0, 0, -0.5], ao: false });
    // tray: a thick shelf that comes forward out of the mouth
    m.add(rbox(2 * A + 0.12, 0.16, 0.8, 0.07, { seg: 1 }), P, { in: all, p: [0, FLOOR - 0.16, 0.28], tone: 0xfff3d6, ao: false });
    // wheel
    const k = m.node('crank', [-0.7, 0.84, -0.1], all);
    m.add(lathe([[0, -0.09], [0.34, -0.09], [0.4, 0], [0.34, 0.09], [0.12, 0.07], [0.1, 0.13], [0, 0.14]], { seg: 14, fillet: 0.03, steps: 1, cos: 0.3 }), gold(), { in: k, r: [0, 0, Math.PI / 2], ao: false });
    m.add(lathe([[0.075, 0], [0.09, 0.2], [0, 0.23]], { seg: 7, fillet: 0.04, steps: 1 }), gold(), { in: k, p: [-0.05, 0.25, 0], r: [0, 0, Math.PI / 2], ao: false });
    // present: a box and one crossed ribbon with a lump of a bow
    const b = m.node('box', [0, FLOOR, OUT], all);
    m.add(rbox(0.44, 0.4, 0.44, 0.05, { seg: 1 }), P, { in: b, tone: SKY, ao: false });
    for (const r of [0, Math.PI / 2]) m.add(new THREE.BoxGeometry(0.13, 0.42, 0.46).translate(0, 0.21, 0), P, { in: b, r: [0, r, 0], ao: false });
    for (const s of [-1, 1]) m.add(lathe([[0.03, 0], [0.11, 0.13], [0.07, 0.21], [0, 0.22]], { seg: 7, fillet: 0.03, steps: 1, cos: 0 }), P, { in: b, p: [0, 0.42, 0], r: [0, 0, s * 0.95], ao: false });
    return m.done({ ao: 0 });
  },
  animate(g, t) { // 4 s: the wheel spins up, the body swells and squashes, the present pops out
    t += 2.6; const n = (k) => g.getObjectByName(k), T = 4, u = t % T, work = sstep(0, 0.3, u) * (1 - sstep(1.2, 1.5, u)), pop = u > 1.5 ? Math.exp(-(u - 1.5) * 5) * Math.cos((u - 1.5) * 18) : 0;
    const s = 0.035 * Math.sin(u * TAU * 2.5) * work - 0.07 * pop; n('machine').scale.set(1 + s, 1 - s, 1 + s);
    n('crank').rotation.x = (Math.floor(t / T) + sstep(0, 1.8, u)) * TAU * 2;
    const b = n('box'), away = clamp(u / 0.25), go = clamp((u - 1.5) / 0.45), k = u < 1.5 ? 1 - away : Math.min(1, 0.4 + go);
    b.visible = k > 0.01; b.scale.setScalar(Math.max(0.001, k)); b.position.set(0, FLOOR + (u < 1.5 ? 0.3 * away : 0.35 * Math.sin(go * Math.PI)), u < 1.5 ? OUT : mix(0.05, OUT, go));
  },
  hitbox: [{ type: 'box', size: [1.24, 1.74, 0.86], pos: [0, 0, -0.1], note: 'body' }, { type: 'box', size: [0.95, 0.3, 0.4], pos: [0, 0, 0.48], note: 'tray' }, { type: 'box', size: [0.2, 0.78, 0.78], pos: [-0.72, 0.45, -0.1], note: 'wheel' }],
  notes: 'A plump pink press with one round mouth and a big golden wheel on its side. The wheel spins, the machine shakes, and a wrapped present hops out onto the tray. The body, tray and wheel are solid.',
};
