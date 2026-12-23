// Second round, plain: a plump striped party tent with a big gold cup on top and a counter to walk up to.
import { Model, lathe, rbox, tube, V3, TAU, sstep, warp } from '../worldkit.js';
import { gold, WHITE, BLUE } from './_plain.js';
import { toy, dye } from './_p_games.js';
const PINK = 0xff5c93, ROOF = 2.95, R = 2.35, TIP = 4.12;
function build(opts = {}) {
  const m = new Model(), paint = toy();
  m.add(rbox(4.4, 0.3, 3.6, 0.12, { seg: 1 }), paint, { tone: BLUE });
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(lathe([[0, 0], [0.13, 0], [0.13, 2.72], [0, 2.72]], { seg: 8, fillet: 0, cos: 0.2 }), paint, { p: [x * 1.62, 0.28, z * 1.06], tone: WHITE });
  m.add(warp(rbox(2.7, 1.1, 0.8, 0.14, { seg: 1 }), (v) => { const k = 0.92 + 0.1 * v.y; v.x *= k; }), paint, { p: [0, 0.28, 0.95], tone: BLUE, shade: (x, y) => 0.82 + 0.18 * sstep(0, 0.7, y) });
  m.add(rbox(2.95, 0.18, 1, 0.08, { seg: 1 }), paint, { p: [0, 1.34, 0.95], tone: WHITE });
  // tent: twelve broad stripes, a fat rolled hem that dips in the middle of each stripe
  const roof = m.node('roof', [0, ROOF, 0]), N = 24;
  const g = lathe([[0, 0.3], [R - 0.2, -0.1], [R + 0.02, -0.3], [R + 0.02, 0.02, 0.2], [1.35, 0.5], [0.68, 0.94], [0.3, 1.25], [0, 1.27]], { seg: N, fillet: 0, steps: 1, cos: 0 });
  warp(g, (v) => { const r = Math.hypot(v.x, v.z); if (r > R - 0.4) { const a = (Math.atan2(v.x, v.z) / TAU + 1) * 12; v.y -= 0.16 * Math.abs(Math.sin(a * Math.PI)) * sstep(0.15, -0.15, v.y); } v.z *= 0.88; }, 0);
  m.add(dye(g, (x, y, z) => (Math.floor((Math.atan2(x, z / 0.88) / TAU + 1) * 12) % 2 ? PINK : WHITE)), paint, { in: roof, ao: false });
  const cup = m.node('cup', [0, TIP - ROOF, 0], roof), G = gold();
  m.add(lathe([[0, 0], [0.42, 0], [0.38, 0.1], [0.13, 0.26], [0.17, 0.4], [0.46, 0.6], [0.56, 0.84], [0.62, 1.2], [0.52, 1.2], [0.4, 0.8], [0, 0.72]], { seg: 12, fillet: 0, steps: 1, cos: 0.2 }), G, { in: cup, ao: false });
  for (const s of [-1, 1]) m.add(tube([[s * 0.5, 1.02, 0], [s * 0.86, 1.05, 0], [s * 0.84, 0.72, 0], [s * 0.42, 0.56, 0]], 0.08, 0.08, { seg: 5, rings: 6, caps: false, up: V3(0, 0, 1) }), G, { in: cup, ao: false });
  const o = m.done({ ao: 0.35 }); pose(o, 0, opts.state === 'party'); return o;
}
// party = true while a cup is being played: the cup hops and the tent bounces under it.
export function pose(g, t, party = false) {
  const roof = g.getObjectByName('roof'), cup = g.getObjectByName('cup'); if (!roof) return;
  if (!party) { roof.scale.set(1, 1, 1); cup.position.y = TIP - ROOF; cup.rotation.set(0, Math.sin(t * 0.8) * 0.5, 0); cup.scale.set(1, 1, 1); return; }
  const n = t * 1.7, u = n % 1, h = Math.sin(u * Math.PI), land = 1 - sstep(0, 0.22, u);
  cup.position.y = TIP - ROOF + h * 0.5; cup.rotation.set(0, 0, (Math.floor(n) % 2 ? 1 : -1) * h * 0.14); cup.scale.set(1 + land * 0.1, 1 - land * 0.16, 1 + land * 0.1); roof.scale.set(1 + land * 0.02, 1 - land * 0.07, 1 + land * 0.02);
}
export default {
  id: 'party_host', label: 'Party Cup Host', family: 'Sports and party', size: [4.75, 5.3, 4.15], build, pose,
  animate(g, t, opts = {}) { pose(g, t, opts.state === 'party'); },
  variants: [{ label: 'Waiting for players', opts: {} }, { label: 'Party on', opts: { state: 'party' } }],
  hitbox: [
    { type: 'box', size: [4.4, 0.3, 3.6], pos: [0, 0, 0], note: 'floor' }, { type: 'box', size: [2.9, 1.22, 0.95], pos: [0, 0.3, 0.95], note: 'counter' },
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => ({ type: 'cylinder', size: [0.13, 2.7], pos: [x * 1.62, 0.3, z * 1.06], note: 'post' }))),
    { type: 'cylinder', size: [2.1, 0.55], pos: [0, 2.75, 0], note: 'tent roof, you can land on it' }, { type: 'cylinder', size: [1.1, 0.7], pos: [0, 3.3, 0], note: 'tent top' }, { type: 'cylinder', size: [0.55, 1.2], pos: [0, TIP, 0], note: 'cup' },
  ],
  notes: 'A plump striped party tent with a big gold cup on the roof, so it says party cup from far away. Walk up to the blue counter to start. The cup turns slowly while it waits, and hops up and down on the tent while a cup is being played. You can land on the roof.',
};
