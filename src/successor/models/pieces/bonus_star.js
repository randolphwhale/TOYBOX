// The Bonus Star: the Goal Star's little cousin. Smaller, stubbier and glossy blue.
import * as K from '../kit.js';
import { plumpStar } from './goal_star.js';

export const MID = 0.88;
function build({ ghost = false } = {}) {
  const M = new K.Model('bonus_star'); M.joint('spin', null, [0, MID, 0]);
  const form = { R: 0.6, tip: 0.155, belly: 0.25, body: 0.33, melt: 0.08, deep: 0.88, dome: 0.72 };
  if (ghost) M.add(plumpStar({ ...form, main: '#e2f6ff', shade: '#a9d8f5' }), K.mat('#ffffff', { finish: 'rubber', env: 0.1, spec: 0.5, sharp: 60, rim: 0.5, vertexColors: true, opacity: 0.55 }), 'spin', { name: 'star', receive: false });
  else M.add(plumpStar({ ...form, main: '#35b6ff', shade: '#1c8df0' }), K.mat('#ffffff', { finish: 'rubber', env: 0.08, spec: 0.5, sharp: 60, rim: 0.1, vertexColors: true, emissive: '#0a5cc0', glow: 0.45 }), 'spin', { name: 'star', receive: false });
  return M.bake();
}
function animate(g, t) { const J = g.userData.model.rest(); J.spin.position.y = MID + Math.sin(t * 2) * 0.1; J.spin.rotation.y = t * 2.2; }
export default {
  id: 'bonus_star', label: 'Bonus Star', family: 'Items', old: 'bonus_star',
  blurb: 'A small, stubby blue star. One you already have comes back clear.',
  build, animate, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.75, 1.9], sensor: true, note: 'touch to collect, the same as now' }],
  variants: [{ label: 'To find', opts: {} }, { label: 'Already collected', opts: { ghost: true } }],
  notes: 'Joint "spin" is what the game turns and bobs. For a star already in the save, build with opts.ghost instead of running ghostify() on it.',
};
