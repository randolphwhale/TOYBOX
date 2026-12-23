import { Model, V3, TAU, skinGrid, clamp, sstep } from '../worldkit.js';
// Second round, plain: one giant blow-up hoop in two colours, fatter at the top, with a round number sign sitting on it. It looks solid and it is.
import { shine, WHITE } from './_plain.js';
import { RACE, raceState, digits, tick, sign, show, ink } from './_p_gates.js';
const T0 = 0.32; // the clear opening is R - T0 in radius, centred at R + T0, as before
const dims = (o) => { const R = clamp(+o?.radius || 6, 2, 16), k = clamp(R / 6, 0.5, 1.5); return { R, CY: R + T0, k, n: 2 * Math.round((R + 4) / 2) }; };
const out = (a, k) => T0 + 0.7 * k * sstep(-1, 1, Math.cos(a)); // how far the rim reaches outwards; a = angle from the top
const badgeY = (R, k) => 2 * R + T0 + out(0, k) + 0.85 * k;
const paintOf = (s) => shine(RACE[s], { glow: s === 'next' ? 0.25 : 0.12 });
export function setState(g, s) { g.getObjectByName('hoop').traverse((o) => { if (o.isMesh && o.userData.race) o.material = paintOf(s); }); show(g, ['number', 'tick'], s === 'passed' ? 'tick' : 'number'); }
function build(opts = {}) {
  const s = raceState(opts), { R, CY, k, n } = dims(opts), m = new Model(), h = m.node('hoop', [0, CY, 0]), col = paintOf(s);
  for (let i = 0; i < n; i++) m.add(skinGrid(7, n > 10 ? 3 : 5, (u, v) => { // one puffy cushion of the hoop, pinched where it meets the next
    const a = (i - 0.5 + v) / n * TAU, o = out(a, k), pinch = 1 - 0.3 * (1 - Math.sin(v * Math.PI)) ** 2, q = (T0 + o) / 2, r = R - T0 + q, b = u * TAU + TAU / 16; return V3(Math.sin(a) * (r + Math.cos(b) * q * pinch * 1.04), Math.cos(a) * (r + Math.cos(b) * q * pinch * 1.04), Math.sin(b) * q * pinch * 1.15);
  }), i % 2 ? shine(WHITE) : col, { in: h, ao: false });
  sign(m, 'badge', [0, badgeY(R, k), 0], 1.15 * k, 0.6 * k, { number: [digits(clamp(Math.round(opts.index || 1), 1, 99), 1.25 * k), ink()], tick: [tick(1.45 * k), shine(RACE.passed)] });
  const g = m.done({ ao: 0 }); g.getObjectByName('hoop').traverse((o) => { if (o.isMesh) o.userData.race = o.material === col; }); setState(g, s); return g;
}
export default {
  id: 'dogfight_slalom_gate', label: 'Slalom Ring Gate', family: 'Racing', size: [13.3, 15.3, 1.2], build, setState,
  animate(g, t, opts = {}) {
    const { CY, R, k: K } = dims(opts); let s = raceState(opts), turn = 0, q = 0;
    if (opts.show === 'passing') { const u = t % 4, k = u - 1.6; s = k < 0 ? 'next' : 'passed'; turn = sstep(0, 1, k) * TAU; q = k > 0 ? Math.exp(-2.6 * k) * Math.sin(k * 11) * 0.05 : 0; if (g.userData.st !== s) { g.userData.st = s; setState(g, s); } }
    const h = g.getObjectByName('hoop'), b = g.getObjectByName('badge'); if (s === 'next') q += Math.sin(t * TAU / 1.5) * 0.006;
    h.scale.set(1 + q, 1 - q, 1); h.position.y = CY * (1 - q); b.position.y = badgeY(R, K) * (1 - q); b.rotation.y = turn + Math.sin(t * TAU / 3) * 0.12; // the air in the hoop wobbles
  },
  variants: [{ label: 'Waiting its turn', opts: { state: 'waiting', index: 2 } }, { label: 'Next gate, or start', opts: { state: 'next', index: 1 } }, { label: 'Passed', opts: { state: 'passed', index: 1 } }, { label: 'Small, radius 3', opts: { state: 'next', radius: 3, index: 4, show: 'passing' } }, { label: 'Big, radius 10', opts: { state: 'waiting', radius: 10, index: 12 } }],
  hitbox: (opts = {}) => { const { R, CY, k } = dims(opts), N = 12, r = R - T0; return [
    { type: 'cylinder', size: [r, 0.6], pos: [0, CY, -0.3], rot: [Math.PI / 2, 0, 0], sensor: true, note: 'fly through here' },
    ...Array.from({ length: N }, (_, i) => { const a = i / N * TAU, th = T0 + out(a, k); return { type: 'box', size: [2 * (r + th) * Math.tan(Math.PI / N), th, th * 1.1], pos: [Math.sin(a) * r, CY + Math.cos(a) * r, 0], rot: [0, 0, -a], bouncy: true, note: 'solid, bouncy rim' }; }),
    { type: 'cylinder', size: [1.15 * k, 0.6 * k], pos: [0, badgeY(R, k), -0.3 * k], rot: [Math.PI / 2, 0, 0], note: 'number sign' }]; },
  notes: 'A giant blow-up hoop with one round number sign on top. It looks like a solid, air-filled thing, so the rim is solid and bounces you off; only the opening counts. The colours are the same as on the race rings: blue waits, gold is next, green with a tick is done.',
};
