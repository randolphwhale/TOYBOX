// Pressure Plate: a plump enamel button with two boot prints, in a honey wood frame with a light channel round it.
import { Model, starPts, extrude, lathe, warp, roundPath, mix } from '../worldkit.js';
import { wood, enamel, lit, squareTurn, squircle, cornerGuard, thump, HONEY, HONEY_DARK, CREAM, AMBER, LIT, DEEP } from './_logicfloor.js';

const REST = 0.1, H = 0.815;                         // button base when up, its half width
const FRAME = [[1.03, 0.002], [1.1, 0.012], [1.1, 0.075, 0.05], [1.045, 0.128, 0.045], [0.965, 0.128, 0.03], [0.93, 0.08, 0.02]];
const BUTTON = [[H - 0.012, 0], [H, 0.055, 0.05], [0.68, 0.118, 0.1], [0.36, 0.158, 0.25], [0, 0.166]];
const DOME = roundPath(BUTTON, 0.05, 3, false).slice().reverse(); // [half width, y] from the middle out
const dome = (x, z) => { const s = Math.pow(Math.abs(x) ** 5 + Math.abs(z) ** 5, 0.2); for (let i = 1; i < DOME.length; i++) if (DOME[i][0] >= s) { const a = DOME[i - 1], b = DOME[i]; return mix(a[1], b[1], (s - a[0]) / (b[0] - a[0] || 1)); } return 0; };
// boot print: a fat sole and a heel, toes towards -z
const SOLE = [[-0.1, -0.06], [0.1, -0.05], [0.17, 0.14], [0.155, 0.32], [0.03, 0.37], [-0.12, 0.31], [-0.15, 0.13]], HEEL = [[-0.1, -0.27], [0.1, -0.27], [0.115, -0.12], [-0.115, -0.12]];

export function posePlate(g, k) { const b = g.getObjectByName('button'), l = g.getObjectByName('rimLit'); if (b) { b.position.y = mix(REST, 0.018, k); b.scale.y = mix(1, 0.6, k); } if (l) l.visible = k > 0.5; }

export default {
  id: 'logic_pressure_plate', label: 'Pressure Plate', family: 'Logic', size: [2.2, 0.2, 2.2],
  build({ state, color = 0xee2028 } = {}) {
    const m = new Model(), W = wood(), E = enamel(), b = m.node('button', [0, REST, 0]), l = m.node('rimLit');
    m.add(squareTurn(FRAME, { along: true }), W, { tone: HONEY });
    for (let i = 0; i < 4; i++) { m.add(cornerGuard(FRAME, i, { span: 0.2, seg: 5 }), E, { tone: CREAM, ao: false }); const [x, z] = squircle((i + 0.5) * Math.PI / 2, 1.0); m.add(lathe([[0.062, 0], [0.05, 0.024], [0, 0.032]], { seg: 10, fillet: 0.012, steps: 1 }), E, { p: [x, 0.138, z], tone: color, ao: false }); }
    m.add(squareTurn([[0.95, 0.03], [0, 0.03]], { seg: 24, steps: 1 }), W, { tone: DEEP });
    m.add(squareTurn([[0, 0.003], [1.04, 0.003]], { seg: 24, steps: 1 }), W, { tone: HONEY_DARK, ao: false });
    // light channel
    const CH = [[0.955, 0.07], [0.94, 0.108], [0.85, 0.108], [0.832, 0.03]];
    m.add(squareTurn(CH, { fillet: 0.02 }), E, { tone: AMBER, ao: false });
    m.add(squareTurn(CH.map(([h, y], i) => [h + (i < 2 ? 0.004 : -0.004), y + 0.006]), { fillet: 0.02 }), lit(), { in: l, tone: LIT, ao: false, shadow: false });
    // the button
    m.add(squareTurn(BUTTON, { fillet: 0.05, steps: 3 }), E, { in: b, tone: color, ao: false });
    for (const s of [-1, 1]) for (const o of [SOLE, HEEL]) {
      const g = extrude(o.map(([x, y]) => [x * s * -1.3, y * 1.3, 0.09]).slice()[s < 0 ? 'slice' : 'reverse'](), 0.05, { bevel: 0.016, bseg: 1, steps: 2 }).rotateX(-Math.PI / 2);
      g.rotateY(-s * 0.16).translate(s * 0.29, 0, 0.07); m.add(warp(g, (v) => { v.y += dome(v.x, v.z) - 0.001; }, 0.5), E, { in: b, tone: CREAM, ao: false });
    }
    for (const s of [-1, 1]) { const st = extrude(starPts(0.115, 0.06), 0.03, { bevel: 0.008, round: 0.01, steps: 1, bseg: 1 }).rotateX(-Math.PI / 2).rotateY(-s * 0.16).translate(s * 0.32, 0.028, -0.125); m.add(warp(st, (v) => { v.y += dome(v.x, v.z); }, 0.5), E, { in: b, tone: color, ao: false }); } // little stars in the tread
    const g = m.done({ ao: 0.45 }); posePlate(g, state === 'pressed' ? 1 : 0); return g;
  },
  animate(g, t, { state } = {}) { posePlate(g, state === 'pressed' ? 1 : state === 'up' ? 0 : thump(t, 3.2, 1.2, 2.5)); },
  variants: [{ label: 'Waiting', opts: { state: 'up' } }, { label: 'Pressed (lit)', opts: { state: 'pressed' } }, { label: 'Another colour', opts: { state: 'pressed', color: 0x8f55e0 } }],
  hitbox: [{ type: 'box', size: [2.2, 0.1, 2.2], note: 'low step, same height as before; the button sinks to this height' }],
  notes: 'A plump glossy button with two boot prints, sitting in a rounded honey wood frame. It sinks level with the frame under weight and the channel round it lights up warm yellow. The whole plate is a low solid step at the same height as the old one, and the button can take the colour of its channel.',
};
