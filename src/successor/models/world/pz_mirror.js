// Turning Mirror, second round: one big mirror in a fat pink frame, turning on the family foot. Nodes: pane, beamIn, beamOut.
import { Model, THREE, V3, ring, lathe, extrude, clamp } from '../worldkit.js';
import { shine, WHITE } from './_plain.js';
import { foot, addBeam, paintAll, LIGHT, BEAM_Y, FOOT_BLUE } from './_p_puzzle.js';
const CY = 0.98, RX = 0.56, RY = 0.52;
const ease = (u) => u < 0 ? 0 : u > 1 ? 1 : 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2; // swings a little past the stop and back
const swing = (t) => { const c = t % 4; return c < 1.6 ? 0 : c < 3.6 ? ease((c - 1.6) / 0.45) : 1 - ease((c - 3.6) / 0.4); };
export function poseMirror(g, k) { const p = g.getObjectByName('pane'), o = g.getObjectByName('beamOut'); if (p) p.rotation.y = Math.PI / 4 + k * Math.PI / 2; if (o) { o.visible = k < 0.03 || k > 0.97; o.rotation.y = k > 0.5 ? Math.PI : 0; } }
export default {
  id: 'pz_mirror', label: 'Turning Mirror', family: 'Puzzle', size: [2, 1.6, 1.3],
  build({ angle = 45, beam = false, color = 'white', channel = null } = {}) {
    const m = new Model(), P = paintAll(), col = LIGHT[color] ?? color, t = m.node('pane'), pink = channel ?? 0xff6fa8;
    foot(m, P, { tone: FOOT_BLUE });
    m.add(lathe([[0.36, 0.24], [0.34, 0.32], [0.16, 0.42], [0.14, 0.5]], { seg: 10, fillet: 0.05, steps: 1 }), P, { in: t, tone: pink });
    m.add(ring(0, RX, RY, 0.095, 0.12, { rings: 18, seg: 6, n: 12 }).rotateX(Math.PI / 2), P, { in: t, p: [0, CY, 0], tone: pink });
    const gl = [[-0.3, -0.12], [-0.16, -0.24], [0.24, 0.24], [0.1, 0.36]], glass = shine(0x86dcff, { reflect: 0.12, glow: 0.45 });
    for (const s of [0, 1]) {
      m.add(new THREE.CircleGeometry(1, 18), glass, { in: t, p: [0, CY, s ? -0.04 : 0.04], r: [0, s * Math.PI, 0], s: [RX, RY, 1], ao: false });
      m.add(new THREE.ShapeGeometry(new THREE.Shape(gl.map((p) => new THREE.Vector2(...p)))), shine(WHITE, { glow: 0.5 }), { in: t, p: [0, CY, s ? -0.05 : 0.05], r: [0, s * Math.PI, 0], ao: false });
    }
    if (beam) { addBeam(m, m.node('beamIn', [0, BEAM_Y, 0], undefined, [0, Math.PI / 2, 0]), col, 0, 2); addBeam(m, m.node('beamOut', [0, BEAM_Y, 0]), col, 0, 2); }
    const g = m.done({ ao: 0.35 }); poseMirror(g, angle === 135 ? 1 : 0); return g;
  },
  animate(g, t, { angle } = {}) { poseMirror(g, angle === 135 ? 1 : angle === 45 ? 0 : swing(t)); },
  variants: [{ label: 'Angle 45', opts: { angle: 45 } }, { label: 'Angle 135', opts: { angle: 135 } }, { label: 'With its beam', opts: { angle: 45, beam: true } }, { label: 'Angle 135, blue beam', opts: { angle: 135, beam: true, color: 'blue' } }],
  hitbox: [{ type: 'box', size: [1.24, 0.26, 1.24], note: 'foot' }, { type: 'cylinder', size: [0.6, 1.33], pos: [0, 0.26, 0], note: 'mirror, solid at every angle' }],
  notes: 'One big round mirror in a fat pink frame, on the same blue foot as the lantern and the receiver. It swings a quarter turn with a small overshoot. Both sides reflect, and the beam meets it exactly on the turning point.',
};
