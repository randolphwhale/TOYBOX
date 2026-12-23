// Toggle box: a pancake in a frying pan. Each time the input turns on, the pan tosses the pancake and it lands on its other side:
// golden and wide awake = output on, lilac and asleep = output off.
// Nodes: pan (jerks up on a toss), cake (child of pan; rotation.x = 0 golden side up, PI = lilac side up). Lamps as in _logic.js.
import { Model, C, THREE, lathe, tube, ball, rbox, V3 } from '../worldkit.js';
import { logicBase, logicHitbox, LAMP, LIDS, paint } from './_logic.js';
import { soften, light, lit, dim, pulse, ring, lin } from './_logicmem.js';

const BOX = { lid: LIDS.toggle, w: 1.2, d: 1.1, inputs: 1, outputs: 1 }, LEAN = 0.3, R = 0.325, REST = 0.105, LOOP = 5.2;
const PAN = 0xf2503c, PAN_IN = 0x8e2f4a;
export default {
  id: 'logic_toggle', label: 'Toggle box (flip-flop)', family: 'Logic', size: [1.3, 0.6, 1.2],
  build(o = {}) {
    const m = new Model(), P = paint(), B = logicBase(m, { ...BOX, ...o });
    m.add(lathe([[0.25, 0], [0.19, 0.07], [0, 0.07]], { seg: 14, fillet: 0.02, steps: 1 }), P, { p: [0, B.top - 0.005, B.cz - 0.03], tone: C.cream }); // the hob
    const pan = m.node('pan', [0, B.top + 0.12, B.cz - 0.03], m.root, [LEAN, 0, 0]), pc = { in: pan };
    m.add(lathe([[0, -0.03], [0.31, -0.03, 0.04], [0.435, 0.12, 0.02], [0.4, 0.13, 0.015], [0.33, 0.035, 0.03]], { seg: 21, steps: 2 }), P, { ...pc, tone: PAN });
    m.add(lathe([[0.34, 0.03], [0, 0.03]], { seg: 21 }), P, { ...pc, tone: PAN_IN });
    const h = 0.32, dx = Math.cos(h), dz = Math.sin(h), at = (l, y) => [dx * l, y, dz * l];
    m.add(tube([at(0.39, 0.08), at(0.45, 0.115), at(0.54, 0.14)], 0.045, 0.032, { seg: 8, rings: 3 }), P, { ...pc, tone: PAN });
    m.add(tube([at(0.5, 0.13), at(0.6, 0.155), at(0.7, 0.165)], (v) => 0.055 + 0.018 * v, 0.045, { seg: 8, rings: 5, square: 2.6 }), P, { ...pc, tone: 0xffc676 });
    // pancake: two glowing-or-not faces with a toasted rim between them
    const cake = m.node('cake', [0, REST, 0], pan), up = { in: cake, ao: false }, dn = { in: cake, ao: false, r: [Math.PI, 0, 0] };
    const face = lathe([[R - 0.004, 0.012], [R - 0.012, 0.055, 0.035], [0.2, 0.066], [0, 0.068]], { seg: 21, steps: 2, cos: 0 });
    m.add(face, lit(), up); m.add(face.clone(), dim(), dn);
    m.add(lathe([[R - 0.03, -0.045], [R + 0.032, 0, 0.045], [R - 0.03, 0.045]], { seg: 21, steps: 1 }), P, { ...up, tone: 0xe0873a });
    const dot = (r, x, z, c, q, s = 1, y = 0.066) => { const k = new THREE.Vector3(x, y, z).applyEuler(new THREE.Euler(...(q.r || [0, 0, 0]))); m.add(ball(r, 8, 4, 1, 0.3, s), P, { in: cake, ao: false, p: k.toArray(), tone: c }); };
    const line = (pts, w, c, q) => m.add(tube(pts.map(([x, z]) => V3(x, 0.066, z)), w, 0.014, { seg: 5, rings: 5 }), P, { ...q, tone: c });
    for (const s of [-1, 1]) {
      dot(0.041, s * 0.105, -0.05, C.ink, up, 1.5); dot(0.036, s * 0.185, 0.045, 0xff7a4a, up, 0.8);
      line([[s * 0.1 - 0.05, -0.03], [s * 0.1, 0], [s * 0.1 + 0.05, -0.03]], 0.021, 0x4a3f86, dn); dot(0.036, s * 0.185, 0.06, 0xf08fc0, dn, 0.8);
    }
    line([[-0.075, 0.045], [-0.045, 0.085], [0, 0.1], [0.045, 0.085], [0.075, 0.045]], 0.022, C.ink, up); dot(0.026, 0, 0.085, 0x4a3f86, dn, 1);
    m.add(rbox(0.1, 0.045, 0.085, 0.018, { seg: 1 }), P, { ...up, p: [0.02, 0.058, -0.185], r: [0, 0.35, 0], tone: 0xfff3b0 }); // a pat of butter
    return soften(m.done());
  },
  // opts: a = input, on = which side is up (true golden, false lilac, 0..1 while it flips). With none given it plays a demo.
  animate(g, t, o = {}) {
    const free = o.a == null && o.on == null, q = ((t % LOOP) + LOOP) % LOOP, half = LOOP / 2, first = q < half, k = q % half;
    const f = free ? lin(k, 0.75, 1.35) : +(o.on ?? 0), air = Math.sin(Math.PI * f);
    const a = free ? pulse(k, 0.55, 1.25) > 0.5 : !!o.a, cake = g.getObjectByName('cake'), pan = g.getObjectByName('pan');
    const turn = free ? (first ? 1 + f : f) : 1 + (o.on ?? 0), on = free ? (first ? f > 0.5 : f <= 0.5) : (o.on ?? 0) > 0.5; // whole half turns, always the same way
    cake.rotation.x = Math.PI * turn; cake.position.y = REST + 0.52 * air;
    const land = free ? ring(k - 1.35, 22, 7) : 0, s = 1 - 0.18 * Math.max(0, land); cake.scale.set(1 + 0.06 * land, s, 1 + 0.06 * land);
    pan.rotation.x = LEAN - (free ? 0.3 * pulse(k, 0.62, 0.8, 0.14) : 0) + 0.05 * land; pan.position.y = 0.57 + (free ? 0.07 * pulse(k, 0.64, 0.8, 0.12) : 0);
    light(g, 'in0', a); light(g, 'out0', on !== !!o.invert);
  },
  variants: [
    { label: 'Lilac side up, output off', opts: { on: false } }, { label: 'First pulse, golden side up', opts: { a: true, on: true } }, { label: 'Pulse is gone, stays golden', opts: { on: true } },
    { label: 'Next pulse, back to lilac', opts: { a: true, on: false } }, { label: 'Halfway through a flip', opts: { a: true, on: 0.3 } },
  ],
  hitbox: () => logicHitbox({ ...BOX, symbol: [0.84, 0.36, 0.8], cz: -0.09 }),
  notes: 'A pancake in a frying pan. Every time the input turns on, the pan tosses the pancake and it lands on its other side. Golden and awake means the output is on, lilac and asleep means it is off. The box and the pan are solid.',
};
