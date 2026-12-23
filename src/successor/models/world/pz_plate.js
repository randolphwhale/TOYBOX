// Pressure Plate (puzzle): a fat round stone button in a ring of toy blocks. Four inlaid arrows point at the middle: weight goes here.
import { Model, TAU, lathe, warp, mix, sstep } from '../worldkit.js';
import { stone, enamel, brass, glow, arcBlock, flat, SAND, SAND2, SAND3, PLUM, PLUM_DARK } from './_puzzlelight.js';

const SINK = 0.09, REST = 0.05; // the game lowers `top` by 9 cm
const PROFILE = [[0.68, 0], [0.7, 0.13, 0.07], [0.5, 0.182, 0.12], [0, 0.196]];
const crown = (r) => (r > 0.5 ? mix(0.182, 0.14, (r - 0.5) / 0.18) : mix(0.196, 0.182, r / 0.5));
export function posePlate(g, k) { const b = g.getObjectByName('top'), l = g.getObjectByName('lit'); if (b) b.position.y = REST - SINK * k; if (l) l.visible = k > 0.55; }
const press = (t) => { const c = t % 3.4; if (c < 1.1) return 0; if (c < 2.5) { const u = (c - 1.1) / 0.14; return u < 1 ? u * u : 1 + Math.exp(-(u - 1) * 1.3) * Math.sin((u - 1) * 3) * 0.07; } const u = c - 2.5; return u < 0.2 ? 1 - sstep(0, 0.2, u) : -Math.exp(-(u - 0.2) * 9) * Math.sin((u - 0.2) * 24) * 0.1; };

export default {
  id: 'pz_plate', label: 'Pressure Plate', family: 'Puzzle', size: [2, 0.25, 2],
  build({ state, color = 0xff6a3d, weight = 1 } = {}) {
    const m = new Model(), S = stone(), E = enamel(), b = m.node('top', [0, REST, 0]), l = m.node('lit');
    for (let i = 0; i < 8; i++) m.add(arcBlock(0.79, 0.985, 0.13, (i - 0.478) * TAU / 8, (i + 0.478) * TAU / 8, { bevel: 0.03, n: 4 }), S, { tone: i % 2 ? SAND2 : SAND });
    m.add(lathe([[0.96, 0.002], [0.96, 0.03], [0, 0.03]], { seg: 32, fillet: 0.004, steps: 1 }), S, { tone: PLUM_DARK });
    const CH = [[0.795, 0.03], [0.795, 0.088], [0.715, 0.088], [0.715, 0.03]];
    m.add(lathe(CH, { seg: 40, fillet: 0.02, steps: 1 }), E, { tone: PLUM, ao: false });
    m.add(lathe(CH.map(([r, y]) => [r + (r > 0.75 ? 0.004 : -0.004), y + 0.006]), { seg: 40, fillet: 0.02, steps: 1 }), glow(), { in: l, tone: 0xffc814, ao: false, shadow: false });
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * TAU / 4; m.add(lathe([[0.055, 0], [0.045, 0.028], [0, 0.036]], { seg: 10, fillet: 0.012, steps: 1 }), brass(), { p: [Math.sin(a) * 0.888, 0.125, Math.cos(a) * 0.888], ao: false }); }
    // the button
    m.add(lathe(PROFILE, { seg: 40, fillet: 0.06, steps: 4 }), S, { in: b, tone: SAND, ao: false });
    m.add(warp(lathe([[0.575, 0.0], [0.56, 0.03], [0.3, 0.03], [0, 0.03]], { seg: 40, fillet: 0.014, steps: 2 }), (v) => { v.y += crown(Math.hypot(v.x, v.z)) - 0.012; }, 0.5), E, { in: b, tone: color, ao: false });
    const arrow = [[-0.2, 0.5], [-0.235, 0.36], [0, 0.175], [0.235, 0.36], [0.2, 0.5], [0, 0.335]].reverse();
    for (let i = 0; i < 4; i++) m.add(warp(flat(arrow, 0.05, { bevel: 0.014, bseg: 1, round: 0.035, steps: 2 }).rotateY(i * TAU / 4), (v) => { v.y += crown(Math.hypot(v.x, v.z)) - 0.004; }, 0.5), E, { in: b, tone: 0xfff6dc, ao: false });
    // weight studs: as many as the plate needs
    const n = Math.max(1, Math.min(6, Math.round(weight))), R = n === 1 ? 0 : n < 4 ? 0.085 : 0.115, q = n === 1 ? 0.105 : n < 4 ? 0.066 : 0.052;
    for (let i = 0; i < n; i++) { const a = (i / n + 0.25) * TAU; m.add(lathe([[q, 0], [q * 0.9, 0.034], [0, 0.044]], { seg: n === 1 ? 18 : 10, fillet: 0.014, steps: 2 }), brass(), { in: b, p: [Math.sin(a) * R, 0.205, Math.cos(a) * R], ao: false }); }
    const g = m.done({ ao: 0.4 }); posePlate(g, state === 'pressed' ? 1 : 0); return g;
  },
  animate(g, t, { state } = {}) { posePlate(g, state === 'pressed' ? 1 : state === 'up' ? 0 : press(t)); },
  variants: [{ label: 'Waiting', opts: { state: 'up' } }, { label: 'Pressed (ring lit)', opts: { state: 'pressed' } }, { label: 'Channel B, needs weight 2', opts: { state: 'up', color: 0x3dc8ff, weight: 2 } }, { label: 'Channel C, needs weight 4, pressed', opts: { state: 'pressed', color: 0x7ad94f, weight: 4 } }],
  hitbox: [{ type: 'cylinder', size: [0.98, 0.13], pos: [0, 0, 0], note: 'low step you walk onto; the button sinks to about this height. Pushed blocks must ignore it.' }],
  notes: 'A round sandstone button sitting in a ring of eight toy blocks. The four arrows point at the middle and take the colour of the channel, and the brass studs in the centre count the weight it needs. It sinks 9 cm when pressed, as before, and the ring round it lights up.',
};
