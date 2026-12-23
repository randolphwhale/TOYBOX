// Relay box: a winged letter on a little humped bridge that is pink on one side and blue on the other. When the input lights, the
// letter glows and flies over to the blue side, so the message leaves one colour (channel) and arrives in another.
// Nodes: letter (rides the hump, see HUMP), wingL / wingR (children of letter, flap about Y). Lamps as in _logic.js.
// inColors / outColors recolour a plug and its half of the bridge together.
import { Model, C, V3, tube, rbox, extrude, heartPts, mix, clamp } from '../worldkit.js';
import { logicBase, logicHitbox, signals, LAMP, LIDS, paint, STAGE } from './_logic.js';
import { soften, light } from './_logicmem.js';

const BOX = { lid: LIDS.relay, w: 1.05, d: 1.0, inputs: 1, outputs: 1 }, FROM = 0xff4f8f, TO = 0x1f86ff;
const SPAN = 0.41, HIGH = 0.25, STOP = 0.215, TURN = -0.2, CZ = -0.04, W = 0.36, H = 0.25;
const HUMP = (x) => HIGH * Math.sqrt(Math.max(0, 1 - (x / SPAN) ** 2)); // height of the bridge's middle line above the stage
export default {
  id: 'logic_relay', label: 'Relay box (channel to channel)', family: 'Logic', size: [1.1, 0.6, 1.1],
  build(o = {}) {
    const from = o.inColors?.[0] ?? FROM, to = o.outColors?.[0] ?? TO, m = new Model(), P = paint(), L = LAMP.off(); logicBase(m, { ...BOX, ...o, inColors: [from], outColors: [to] });
    const at = { p: [0, STAGE, CZ], r: [0, TURN, 0] }, c = Math.cos(TURN), s = Math.sin(TURN);
    for (const [k, col] of [[-1, from], [1, to]]) {
      const pts = Array.from({ length: 8 }, (_, i) => { const q = i / 7 * Math.PI / 2; return [k * Math.sin(q) * SPAN, Math.cos(q) * HIGH, 0]; });
      m.add(tube(pts, 0.125, 0.05, { seg: 12, rings: 9, square: 4, up: V3(0, 1, 0) }), P, { ...at, tone: col });
      m.add(rbox(0.2, 0.075, 0.32, 0.03, { seg: 1 }), P, { p: [k * SPAN * c, STAGE - 0.01, CZ - k * SPAN * s], r: [0, TURN, 0], tone: col });
    }
    m.add(rbox(0.1, 0.135, 0.29, 0.03, { seg: 1 }), P, { p: [0, STAGE + HIGH - 0.072, CZ], r: [0, TURN, 0], tone: C.cream }); // keystone where the colours meet
    const letter = m.node('letter', [0, STAGE + HIGH, CZ], m.root, [0, TURN, 0]), q = { in: letter, ao: false };
    m.add(rbox(W, H, 0.12, 0.04, { seg: 2 }), L, q);
    for (const z of [-1, 1]) {
      for (const x of [-1, 1]) m.add(tube([[x * (W / 2 - 0.035), H - 0.035, z * 0.06], [0, H * 0.46, z * 0.066]], 0.016, 0.014, { seg: 5, rings: 1, up: V3(0, 0, 1) }), P, { ...q, tone: 0x9a7ad6 });
      m.add(extrude(heartPts(0.13, 14), 0.04, { bevel: 0.012, bseg: 1 }), P, { ...q, p: [0, H * 0.45, z * 0.068], tone: C.red });
    }
    const wing = [[0, -0.045, 0.02], [0.1, -0.075, 0.035], [0.17, -0.02, 0.035], [0.215, 0.035, 0.035], [0.23, 0.13, 0.04], [0.1, 0.095, 0.05], [0, 0.05, 0.02]];
    [['wingL', -1], ['wingR', 1]].forEach(([n, k]) => {
      const w = m.node(n, [k * (W / 2 - 0.02), H * 0.58, -0.02], letter);
      m.add(extrude(wing, 0.055, { bevel: 0.02, bseg: 1, steps: 2 }), P, { in: w, s: [k, 1, 1], tone: C.white, ao: false });
    });
    return soften(m.done());
  },
  // opts.a = input (boolean, or 0..1 to ease the flight); opts.invert flips the output. With none given it plays a demo.
  animate(g, t, o = {}) {
    const s = signals(t, o, { inputs: 1, fn: (v) => v[0], hold: 2 }), k = clamp(s.in[0]), x = mix(-STOP, STOP, k), air = Math.sin(Math.PI * k), n = g.getObjectByName('letter');
    n.position.set(x * Math.cos(TURN), STAGE + HUMP(x) + 0.045 + 0.1 * air, CZ - x * Math.sin(TURN));
    n.rotation.set(-0.14, TURN, -0.32 * (x / STOP));
    const f = air > 0.02 ? 0.55 * Math.sin(k * Math.PI * 6) : 0.07 * Math.sin(t * Math.PI); g.getObjectByName('wingL').rotation.y = f; g.getObjectByName('wingR').rotation.y = -f;
    light(g, 'in0', s.on[0]); light(g, 'letter', s.on[0]); light(g, 'out0', s.lit[0]);
  },
  variants: [{ label: 'Input off, letter waits', opts: { a: false } }, { label: 'On its way', opts: { a: 0.51 } }, { label: 'Input lit, letter delivered', opts: { a: true } }, { label: 'Inverted, input off', opts: { a: false, invert: true } }, { label: 'Other channel colours', opts: { a: true, inColors: [0x35b83a], outColors: [0x8b52d8] } }],
  hitbox: () => logicHitbox({ ...BOX, symbol: [1.0, 0.55, 0.42], cz: CZ }),
  notes: 'A winged letter on a little bridge. It waits on the pink side, and when the input lights up it glows and flies over to the blue side, so the message goes from one channel to another. The box, the bridge and the letter are solid.',
};
