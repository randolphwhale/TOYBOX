import { Model, V3, TAU, skinGrid, clamp, sstep } from '../worldkit.js';
// Second round, plain: three bright swooshes chase each other round a circle, a number floats above. A marker, not an object: nothing holds it, nothing is solid.
import { shine } from './_plain.js';
import { RACE, raceState, digits, tick, sign, show, ink } from './_p_gates.js';
const R = 1.7, CY = 1.9, BY = 4.2, light = (s) => shine(RACE[s], { glow: s === 'next' ? 0.62 : 0.4 });
export function setState(g, s) { g.getObjectByName('swirl').traverse((o) => { if (o.isMesh) o.material = light(s); }); show(g, ['number', 'tick'], s === 'passed' ? 'tick' : 'number'); }
function build(opts = {}) {
  const s = raceState(opts), m = new Model(), c = m.node('centre', [0, CY, 0]), w = m.node('swirl', [0, 0, 0], c);
  // fat round head, long taper to a round tail
  const L = 2, arc = [0, 0.02, 0.06, ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => i * 0.215), L - 0.12, L - 0.05, L - 0.015, L];
  const swoosh = skinGrid(6, arc.length - 1, (u, v) => { const a = arc[Math.round(v * (arc.length - 1))], w = 0.088 + 0.092 * a / L, cap = Math.min(1, a / (w / R), (L - a) / (w / R)), q = Math.max(0.01, w * Math.sqrt(1 - (1 - cap) ** 2)), r = R + 0.02 + Math.cos(u * TAU) * q; return V3(Math.cos(a) * r, Math.sin(a) * r, Math.sin(u * TAU) * q); });
  for (let i = 0; i < 3; i++) m.add(swoosh, light(s), { in: w, r: [0, 0, i / 3 * TAU], ao: false, shadow: false });
  sign(m, 'badge', [0, BY, 0], 0.46, 0.2, { number: [digits(clamp(Math.round(opts.index || 1), 1, 99), 0.5), ink()], tick: [tick(0.58), shine(RACE.passed)] });
  const g = m.done({ ao: 0 }); g.traverse((o) => { o.castShadow = false; }); setState(g, s); return g; // light casts no shadow
}
export default {
  id: 'race_ring', label: 'Race Ring', family: 'Racing', size: [3.8, 4.66, 0.4], build, setState,
  animate(g, t, opts = {}) {
    let s = raceState(opts), turn = 0, pop = 0;
    if (opts.show === 'passing') { const u = t % 4, k = u - 1.6; s = k < 0 ? 'next' : 'passed'; turn = sstep(0, 0.9, k) * TAU; pop = k > 0 && k < 0.45 ? Math.sin(k / 0.45 * Math.PI) * 0.16 : 0; if (g.userData.st !== s) { g.userData.st = s; setState(g, s); } }
    const next = s === 'next', b = g.getObjectByName('badge'), c = g.getObjectByName('centre');
    g.getObjectByName('swirl').rotation.z = t * TAU / 3 * (next ? 1 : 1 / 3) + turn / 3; c.scale.setScalar(1 + pop + (next ? Math.sin(t * TAU / 1.2) * 0.025 : 0));
    b.position.y = BY + pop * 1.9 + Math.sin(t * TAU / 2.4) * 0.05; b.rotation.y = turn + Math.sin(t * TAU / 3) * 0.2;
  },
  variants: [{ label: 'Waiting its turn', opts: { state: 'waiting', index: 2 } }, { label: 'Next ring', opts: { state: 'next', index: 1 } }, { label: 'Passed', opts: { state: 'passed', index: 1 } }, { label: 'Flying through', opts: { state: 'next', show: 'passing', index: 3 } }, { label: 'Two digits', opts: { state: 'next', index: 12 } }],
  hitbox: [{ type: 'cylinder', size: [R + 0.15, 0.3], pos: [0, CY, -0.15], rot: [Math.PI / 2, 0, 0], sensor: true, note: 'counts as passed; nothing here is solid' }],
  notes: 'An abstract game marker, not an object: three glowing swooshes chase each other round a circle with nothing holding them up, and the number floats above. Because it looks like light, nothing about it is solid and you can pass through the rim. Blue means wait, gold is the next ring and spins faster, green with a tick means done.',
};
