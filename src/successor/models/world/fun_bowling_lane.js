// Second round, plain: honey boards between two fat blue rails, with one giant pin standing at the far end.
// Player end is -Z, pins at +Z. Fixed by the game: deck top 0.2 at x -1..1, ball at (0, -5.6), foul line z -4.8, first pin z 4.5.
import { Model, rbox, lathe, extrude, sstep, clamp } from '../worldkit.js';
import { boardMat, RED, BLUE, WHITE } from './_plain.js';
import { toy, markMat, strip, flat } from './_p_games.js';
const PIN = [0, 0, 6.83], TOP = 0.2;
function build() {
  const m = new Model(), paint = toy(), ink = markMat();
  m.add(rbox(2, TOP, 13.85, 0.04, { seg: 1 }), boardMat(), { p: [0, 0, -0.075] });
  for (const s of [-1, 1]) {
    m.add(rbox(0.26, 0.4, 13.7, 0.1, { seg: 1 }), paint, { p: [s * 1.32, 0, 0.1], tone: BLUE });
    m.add(rbox(0.3, 0.07, 13.7, 0.02, { seg: 1 }), paint, { p: [s * 1.12, 0, 0.1], tone: BLUE, shade: 0.7 }); // gutter floor
  }
  m.add(extrude([[-1.45, 0, 0], [1.45, 0, 0], [1.45, 0.95, 0.3], [0.75, 1.4, 0.5], [-0.75, 1.4, 0.5], [-1.45, 0.95, 0.3]], 0.3, { bevel: 0.1, steps: 2, bseg: 1 }), paint, { p: [0, 0, 6.9], tone: BLUE, shade: (x, y) => 0.8 + 0.2 * sstep(0, 1, y) });
  m.add(strip(1.92, 0.14), ink, { p: [0, TOP + 0.005, -4.8], tone: RED, ao: false, shadow: false });
  for (const x of [-0.55, 0, 0.55]) m.add(flat([[-0.22, -0.25, 0.04], [0.22, -0.25, 0.04], [0, 0.35, 0.06]]), ink, { p: [x, TOP + 0.005, -1 - Math.abs(x)], tone: RED, ao: false, shadow: false });
  const n = m.node('bigpin', PIN);
  m.add(lathe([[0, 0], [0.3, 0], [0.46, 0.62, 0.35], [0.4, 1.05, 0.3], [0.19, 1.55, 0.25], [0.3, 2.02, 0.2], [0.2, 2.3, 0.15], [0, 2.34]], { seg: 12, steps: 2, cos: -0.5 }), paint, { in: n, tone: WHITE, ao: false });
  m.add(lathe([[0.2, 1.36], [0.29, 1.38], [0.27, 1.64], [0.2, 1.66]], { seg: 12, fillet: 0, cos: 0.1 }), paint, { in: n, tone: RED, ao: false });
  return m.done({ ao: 0.35 });
}
// strike 0 .. 1: the giant pin hops and wobbles once.
export function pose(g, { strike = 0 } = {}) {
  const p = g.getObjectByName('bigpin'); if (!p) return; const u = clamp(strike), hop = Math.sin(clamp(u / 0.4) * Math.PI), w = Math.sin(clamp((u - 0.35) / 0.65) * Math.PI * 5) * (1 - u) * 0.3;
  p.position.y = hop * 0.55; p.rotation.z = w; p.scale.set(1 - hop * 0.06, 1 + hop * 0.08, 1 - hop * 0.06);
}
export default {
  id: 'fun_bowling_lane', label: 'Bowling Lane', family: 'Sports and party', size: [2.9, 2.35, 14.25], build, pose,
  animate(g, t, { state } = {}) { pose(g, { strike: state === 'strike' ? clamp((t % 2.6) / 1.6) : 0 }); },
  variants: [{ label: 'Ready to bowl', opts: {} }, { label: 'Strike', opts: { state: 'strike' } }],
  hitbox: [
    { type: 'box', size: [2.5, TOP, 14], pos: [0, 0, 0], note: 'lane, walk on it' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.26, 0.4, 13.7], pos: [s * 1.32, 0, 0.1], note: 'rail' })),
    { type: 'box', size: [2.9, 1.3, 0.3], pos: [0, 0, 6.9], note: 'end wall' }, { type: 'cylinder', size: [0.42, 2.3], pos: PIN, note: 'giant pin' },
  ],
  notes: 'Honey boards between two fat blue rails, with a giant pin at the far end so you can tell what it is from anywhere. The red line is where you let go of the ball and the three arrows help you aim. On a strike the giant pin hops and wobbles.',
};
