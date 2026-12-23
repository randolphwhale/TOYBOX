// Wooden crate: a classic platformer crate with one broad diagonal per side. One mesh, one 128 px painted texture, one draw call.
import * as K from '../kit.js';
import { LOOK, animateBroken, buildBroken as broken, caster, crateGeo, paintWood } from './_crate.js';
import { makePip } from '../pip.js';
const { V3 } = K;
let GEO = null, MAT = null, CAST = null;
const wood = () => MAT ??= K.mat('#ffffff', { ...LOOK, map: K.paint(128, 128, (g) => paintWood(g)) });
export function crate() {
  const M = new K.Model('base_crate'); M.joint('sway');
  M.add(GEO ??= crateGeo(), wood(), 'sway', { name: 'crate' }).customDepthMaterial = CAST ??= caster(); return M;
}
function idle(g, t) { // now and then it settles
  const J = g.userData.model.rest(), u = (t % 4.2) - 2.6; if (u > 0 && u < 0.9) K.squash(J.sway, 0.05 * Math.exp(-u * 5) * Math.sin(u * 26));
}
const build = () => crate().bake();

// ---------- carried: hugged against his front, a mitten round each near corner, his face looking over the lid
const HOLD = { at: V3(0, 0.3, 0.86), palm: V3(0.5, 0.74, 0.35) }, w0 = V3();
function hug(g, t) { const { pip, box } = g.userData, J = pip.joints, b = Math.sin(t * 2.1) * 0.006; J.head.rotation.set(-0.12 + b, Math.sin(t * 0.7) * 0.08, 0); J.hips.position.y = pip.D.hip; J.spine.rotation.set(-0.06, 0, 0); box.position.copy(HOLD.at); box.position.y += b; g.updateMatrixWorld(true); for (const [k, s] of [['L', -1], ['R', 1]]) pip.reach(k, w0.set(s * HOLD.palm.x, HOLD.palm.y + b, HOLD.palm.z).applyMatrix4(g.matrixWorld)); }
function buildCarried() { const g = new K.THREE.Group(), pip = makePip(), box = build(); g.add(pip.root, box); Object.assign(g.userData, { pip, box }); pip.pose(0, 'carry', 9); hug(g, 0); return g; }

const buildBroken = () => broken(wood(), build());

const BOX = (p = [0, 0, 0]) => ({ type: 'box', size: [0.9, 0.9, 0.9], pos: p, note: 'solid: stand on it, stack it' });
export default {
  id: 'base_crate', label: 'Wooden Crate', family: 'Props', old: 'base_crate',
  blurb: 'A classic wooden crate with a thick rounded frame and one broad diagonal on each side.',
  build, animate: idle, anims: ['idle'], hitbox: [BOX()],
  views: [
    { label: 'On the ground', build, animate: idle, anims: ['idle'] },
    { label: 'Carried', build: buildCarried, animate: (g, t, { dt = 1 / 60 } = {}) => { g.userData.pip.pose(t, 'carry', dt); hug(g, t); }, anims: ['carry'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }, BOX(HOLD.at.toArray())] },
    { label: 'Broken', build: buildBroken, animate: animateBroken, anims: ['break'], hitbox: [{ ...BOX(), note: 'gone the moment it breaks; the boards are only for show' }] },
  ],
  notes: '0.9 m cube, origin at the bottom centre. The game looks up no node names. Joint `sway` is free for a landing squash. '
    + 'The mesh carries a customDepthMaterial (slightly smaller shadow): keep it when swapping materials or instancing. '
    + 'Breaking: src/gfx/itemModels.js breakCrate().',
};
