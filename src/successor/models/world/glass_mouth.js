import { Model, THREE, tube, warp, extrude, arrowPts, TAU, V3 } from '../worldkit.js';
import { shine } from './_plain.js';
import { tones, line, pipe, gleam, joint, puff, drift, finish, lying, plump, COLOURS, AX } from './_p_pipes.js';
const Z = -1.5, HOOP = 1.17, FATH = 0.25; // the doorway hoop
const flow = () => line([0, AX, Z], [0, AX, 2], plump(0.06));
const tongue = () => { const o = [[-0.78, 0], [0.78, 0]]; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; o.push([Math.cos(a) * 0.78, 0.12 + Math.sin(a) * 0.63]); } return o; };
export default {
  id: 'glass_mouth', label: 'Glass Pipe, Dock', family: 'Pipes', size: [2.84, 2.6, 4.3],
  build({ color = 'berry' } = {}) {
    const m = new Model(), T = tones(color), P = flow();
    pipe(m, P, { u1: 0.98 }); joint(m, T, 'forward'); gleam(m, P, 0.24, 0.6);
    // a fat round doorway, flat where it stands on the ground
    const hoop = tube(Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return V3(Math.sin(a) * HOOP, AX + Math.cos(a) * HOOP, Z); }), FATH, FATH, { closed: true, seg: 8, rings: 24 });
    m.add(warp(hoop, (v) => { v.y = Math.max(0, v.y); }, -1), shine(T.door), { ao: false });
    // doorstep with one arrow: walk in here
    m.add(extrude(tongue(), 0.2, { bevel: 0.07, round: 0, steps: 1, bseg: 1 }).rotateX(-Math.PI / 2), shine(T.door), { p: [0, 0.1, -1.55], ao: false });
    m.add(extrude(arrowPts(0.8, 0.46, 0.42), 0.07, { bevel: 0.025, round: 0, steps: 1, bseg: 1 }).rotateX(Math.PI / 2), shine(T.band), { p: [0, 0.22, -1.96], ao: false });
    puff(m); return finish(m.done());
  },
  animate(g, t) { drift(g, t, flow()); },
  variants: COLOURS,
  hitbox: [{ ...lying('forward', -1.25, 3.25), note: 'the pipe' }, { type: 'box', size: [1.5, 0.2, 0.95], pos: [0, 0, -1.8], note: 'doorstep' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.45, 1.9, 0.5], pos: [s * 1.17, 0.23, Z], note: 'side of the doorway' })), { type: 'box', size: [1.7, 0.45, 0.5], pos: [0, 2.13, Z], note: 'top of the doorway' }],
  notes: 'The way in and out: a big yellow doorway ring and a low step with one arrow. The doorway is at the back of the piece and the collar at the front joins the next pipe, as before. Everything is solid except the open doorway.',
};
