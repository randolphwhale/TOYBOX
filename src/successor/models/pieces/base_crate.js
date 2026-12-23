// Wooden crate. Three designs for w to choose from; the chosen one moves in here and the others go.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { crate as posts, SLIM } from './_crate_a.js';
import { crate as brace } from './_crate_b.js';
import { crate as belts } from './_crate_c.js';
const { V3 } = K, MAKE = { brace, posts, belts };

export function crate(design = 'brace') {
  const g = MAKE[design]().bake(); if (design === 'posts') g.traverse((o) => { if (o.isMesh) o.customDepthMaterial = SLIM; }); return g;
}
const build = ({ design } = {}) => crate(design);

function idle(g, t) { // now and then it settles
  const J = g.userData.model.rest(), u = (t % 4.2) - 2.6; if (u > 0 && u < 0.9) K.squash(J.sway, 0.05 * Math.exp(-u * 5) * Math.sin(u * 26));
}

// ---------- carried: hugged against his front, a mitten round each near corner, his face looking over the lid
const HOLD = { at: V3(0, 0.3, 0.86), palm: V3(0.5, 0.74, 0.35) }, w0 = V3();
function hug(g, t) { const { pip, box } = g.userData, J = pip.joints, b = Math.sin(t * 2.1) * 0.006; J.head.rotation.set(-0.12 + b, Math.sin(t * 0.7) * 0.08, 0); J.hips.position.y = pip.D.hip; J.spine.rotation.set(-0.06, 0, 0); box.position.copy(HOLD.at); box.position.y += b; g.updateMatrixWorld(true); for (const [k, s] of [['L', -1], ['R', 1]]) pip.reach(k, w0.set(s * HOLD.palm.x, HOLD.palm.y + b, HOLD.palm.z).applyMatrix4(g.matrixWorld)); }
function buildCarried({ design } = {}) { const g = new K.THREE.Group(), pip = makePip(), box = crate(design); g.add(pip.root, box); Object.assign(g.userData, { pip, box }); pip.pose(0, 'carry', 9); hug(g, 0); return g; }

const BOX = (p = [0, 0, 0]) => ({ type: 'box', size: [0.9, 0.9, 0.9], pos: p, note: 'solid: stand on it, stack it' });
export default {
  id: 'base_crate', label: 'Wooden Crate', family: 'Props', old: 'base_crate',
  blurb: 'Three designs to choose from, under Version.',
  build, animate: idle, anims: ['idle'], hitbox: [BOX()],
  variants: [{ label: 'A: diagonal', opts: { design: 'brace' } }, { label: 'B: corner posts', opts: { design: 'posts' } }, { label: 'C: soft beech', opts: { design: 'belts' } }],
  views: [
    { label: 'On the ground', build, animate: idle, anims: ['idle'] },
    { label: 'Carried', build: buildCarried, animate: (g, t, { dt = 1 / 60 } = {}) => { g.userData.pip.pose(t, 'carry', dt); hug(g, t); }, anims: ['carry'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }, BOX(HOLD.at.toArray())] },
  ],
  notes: '0.9 m cube, origin at the bottom centre. The game looks up no node names. Joint `sway` is free for a landing squash. Keep each mesh\'s customDepthMaterial. '
    + 'The breaking boards come back, in the chosen wood, once a design is picked.',
};
