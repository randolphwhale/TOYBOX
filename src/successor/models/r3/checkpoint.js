import { Model } from '../worldkit.js';
import { cloth, pole, rise, FOOT, GREY, RED, RISE_SECONDS, WHITE } from './_gates_checks.js';
// A flag of big red and white checks on a white pole. The endings are the same pole with black and white checks: see _gates_checks.js.
// Waiting, the flag hangs low, grey and limp. Touched, it dips, shoots up the pole, turns red, overshoots, settles and flies.
export { RISE_SECONDS };
export const LOW = 1.24, HIGH = 1.8; const HIGH_FOOT = 0.22, MAIN = { flag: RED[0], foot: FOOT, pole: WHITE };
function build({ state = 'on', palette = {} } = {}) {
  const m = new Model(), pal = { ...MAIN, ...palette }, mast = pole(m, { footColor: pal.foot, poleColor: pal.pole });
  const flag = m.node('flag', [0, 0, 0], mast), g = m.done({ ao: 0.45 });
  cloth(flag, { cols: 4, rows: 3, len: 1.32, high: 0.99, on: [pal.flag, RED[1]], off: GREY });
  pose(g, { rise: state === 'idle' ? 0 : 1, t: 0 }); return g;
}
// rise 0 waiting .. 1 reached, moved evenly over RISE_SECONDS; t = seconds, for the wind
export function pose(g, { rise: r = 1, t = 0 } = {}) {
  const [flag, mesh, mast] = ['flag', 'canvas', 'mast'].map((n) => g.getObjectByName(n)); if (mesh) rise(flag, mesh, mast, r, { low: LOW - HIGH_FOOT, high: HIGH - HIGH_FOOT, t });
}
export default {
  id: 'checkpoint', label: 'Checkpoint', family: 'Level flow', size: [1, 2.6, 1], build, pose,
  // opts.rise 0..1 raises the flag
  animate(g, t, { state = 'on', rise: r } = {}) {
    if (state === 'moving') { const u = t % 4.5; return pose(g, { rise: u < 1.2 ? 0 : (u - 1.2) / RISE_SECONDS, t }); }
    pose(g, { rise: r ?? (state === 'idle' ? 0 : 1), t });
  },
  variants: [{ label: 'Reached', opts: { state: 'on' } }, { label: 'Waiting', opts: { state: 'idle' } }, { label: 'Being touched', opts: { state: 'moving' } }],
  palette: [{ key: 'flag', label: 'Flag', design: MAIN.flag }, { key: 'foot', label: 'Foot', design: MAIN.foot }, { key: 'pole', label: 'Pole', design: MAIN.pole }],
  hitbox: [
    { type: 'cylinder', size: [0.46, 0.22], pos: [0, 0, 0], note: 'solid foot' }, { type: 'cylinder', size: [0.1, 2.42], pos: [0, 0.22, 0], note: 'solid pole and ball' },
    { type: 'cylinder', size: [0.7, 2.4], pos: [0, 0, 0], sensor: true, note: 'touch zone: saves the spot' },
  ],
  blurb: 'Red and white checks mean a checkpoint; black and white checks mean the end. The flag hangs low and grey until Lad touches it, then shoots up the pole and turns red.',
  notes: 'A painted foot, a white pole, a gold ball and a flag of big checks. Every checkpoint and every ending is made of the same parts, and only the colour of the checks changes. While it waits, the flag hangs low, grey and limp. Touch it and it dips, shoots up, turns red, overshoots and settles into the wind. The foot and pole are solid, and Lad passes through the cloth.',
};
