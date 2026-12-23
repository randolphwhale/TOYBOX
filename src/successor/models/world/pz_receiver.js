// Beam Receiver, second round: a big glass ball in a tulip cup. A beam wakes the ball. Nodes: orb, orbOff, orbLit, beam.
import { Model, lathe, ball, warp, clamp, sstep, TAU } from '../worldkit.js';
import { shine } from './_plain.js';
import { foot, addBeam, paintAll, LIGHT, BEAM_Y, FOOT_BLUE } from './_p_puzzle.js';
const R = 0.4;
export function poseReceiver(g, k, t = 0) { // k 0 asleep, 1 awake
  const o = g.getObjectByName('orb'), a = g.getObjectByName('orbOff'), l = g.getObjectByName('orbLit'), b = g.getObjectByName('beam'), s = 0.92 + 0.08 * k + (k > 0.95 ? Math.sin(t * TAU / 2) * 0.03 : 0) + Math.sin(clamp(k) * Math.PI) * 0.12;
  if (o) o.scale.setScalar(s); if (l) l.visible = k > 0.35; if (a) a.visible = k <= 0.35; if (b) b.visible = k > 0.02;
}
const demo = (t) => { const c = t % 6; return sstep(1.6, 1.95, c) * (1 - sstep(5, 5.35, c)); };
export default {
  id: 'pz_receiver', label: 'Beam Receiver', family: 'Puzzle', size: [1.3, 1.6, 1.3],
  build({ state, color = 'any', beam = false, channel = 0xff6a3d } = {}) {
    const m = new Model(), P = paintAll(), col = color === 'any' ? 0xffd21f : LIGHT[color] ?? color, o = m.node('orb', [0, BEAM_Y, 0]);
    foot(m, P, { tone: FOOT_BLUE });
    // cup with five soft points, thick at the lip
    m.add(warp(lathe([[0.26, 0.2], [0.22, 0.3], [0.42, 0.44], [0.52, 0.6], [0.55, 0.72], [0.44, 0.74], [0.32, 0.5]], { seg: 20, fillet: 0, cos: 0.2 }), (v) => { v.y += sstep(0.42, 0.72, v.y) * 0.1 * Math.cos(Math.atan2(v.x, v.z) * 5); }, 0.3), P, { tone: channel, shade: (x, y) => 0.9 + 0.1 * sstep(0.25, 0.65, y) });
    m.add(ball(R, 12, 9), shine(color === 'any' ? 0xe6ecff : 0xffffff, { reflect: 0.12, glow: 0.12 }), { in: m.node('orbOff', [0, 0, 0], o), tone: color === 'any' ? undefined : col, ao: false });
    m.add(ball(R, 12, 9), shine(col, { emissive: col, glow: 0.6 }), { in: m.node('orbLit', [0, 0, 0], o), ao: false });
    if (beam) addBeam(m, m.node('beam', [0, BEAM_Y, 0], undefined, [0, Math.PI / 2, 0]), col, R * 0.8, 2);
    const g = m.done({ ao: 0.35 }); poseReceiver(g, state === 'lit' ? 1 : 0); return g;
  },
  animate(g, t, { state } = {}) { poseReceiver(g, state === 'lit' ? 1 : state === 'asleep' ? 0 : demo(t), t); },
  variants: [{ label: 'Asleep', opts: { state: 'asleep' } }, { label: 'Lit by a beam', opts: { state: 'lit', beam: true } }, { label: 'Wants blue, asleep', opts: { state: 'asleep', color: 'blue', channel: 0x5fd24a } }, { label: 'Wants blue, lit', opts: { state: 'lit', color: 'blue', beam: true, channel: 0x5fd24a } }],
  hitbox: [{ type: 'box', size: [1.24, 0.26, 1.24], note: 'foot' }, { type: 'cylinder', size: [0.5, 0.94], pos: [0, 0.26, 0], note: 'cup and ball, solid' }],
  notes: 'A big glass ball in a tulip cup, on the blue foot of the light family. The cup shows its channel colour, and the ball shows the light it is waiting for. When the right beam arrives from any side, the ball swells and lights up.',
};
