// Gilded Cape for the gallery: as it floats in the field, and on Lad. The cloth is in _gilded_cape.js and _gilded_cape_worn.js, which the game uses too
// (src/gfx/powerModels.js on the ground, src/play/player/ladpowers.js on Lad).
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
import { fieldCape, fieldAt } from './_gilded_cape.js';
import { wearCape } from './_gilded_cape_worn.js';
const { TAU } = K;

function build() { const M = new K.Model('pu_gilded_cape'), f = M.joint('float'); M.cape = fieldCape(M, f); return M.root; }

// ---------- on Lad
function wearer() { const M = new K.Model('cape_on_lad'), body = M.joint('body'), lad = makeLad(); body.add(lad.root); M.lad = lad; M.cape = wearCape(M, lad); return M; }
function glidePose(M, t, w = { glide: 1 }) {
  const { lad } = M, J = lad.joints, T = TAU / 4, b = Math.sin(T * t); M.rest(); lad.pose(t, 'stand', 10);
  M.J.body.position.set(0, 0.75 + b * 0.05, -0.55); M.J.body.rotation.set(0.86 + 0.04 * Math.sin(T * t + 1), 0, 0.05 * Math.sin(T * t + 2));
  J.head.rotation.set(-0.42, 0, 0); J.spine.rotation.set(0.05, 0, 0);
  for (const [k, s] of [['L', -1], ['R', 1]]) { J['arm' + k].rotation.set(0, s * 0.35, s * (1.72 + 0.05 * Math.sin(T * 2 * t))); J['fore' + k].rotation.set(0, 0, 0); J['leg' + k].rotation.set(0.3 + 0.1 * Math.sin(T * 2 * t + s * 1.2), 0, s * 0.06); J['shin' + k].rotation.x = 0.3; J['foot' + k].rotation.set(0.5, 0, 0); }
  M.cape.follow(t, w, { pitch: M.J.body.rotation.x });
}
const worn = (state, label) => ({
  label, anims: [state], hitbox: [], build() { const M = wearer(); M.cape.follow(0, { [state]: 1 }); return M.root; },
  animate(group, t, { dt }) { const M = group.userData.model; M.lad.pose(t, state, dt); M.cape.follow(t, { [state]: 1 }); },
});
const wornViews = [
  worn('stand', 'Worn, standing'),
  worn('run', 'Worn, running'),
  { label: 'Gliding', build() { const M = wearer(); glidePose(M, 0); return M.root; }, anims: ['glide'], hitbox: [], animate(group, t) { glidePose(group.userData.model, t); } },
];

export default {
  id: 'pu_gilded_cape', label: 'Gilded Cape', family: 'Powers', old: 'pu_cape',
  blurb: 'A purple cape with wide folds and one narrow gold band round its edge, held by a gold collar and a red clasp.',
  build, anims: ['idle'],
  animate(group, t) { const M = group.userData.model, J = M.rest(); J.float.position.y = 0.06 + 0.04 * Math.sin(TAU / 2 * t); J.float.rotation.y = t * TAU / 4; M.cape.update(fieldAt(t)); },
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect it, same as the old one' }],
  views: [{ label: 'In the field' }, ...wornViews],
  notes: 'Nodes: joint `float`, meshes `capeCloth` and `capeGold`. The game finds no node of this piece by name. The cloth moves on the CPU (407 points a frame), so each cape has its own geometry; textures and materials are shared. '
    + 'WORN (views 1 to 3, _gilded_cape_worn.js, 152 points): `const cape = wearCape(M, lad)` hangs it on the `cape` joint of his spine, in place of PlayerModel this.cape and capeX. After posing him, once a frame, call '
    + 'cape.follow(t, { stand, run, glide, fall }, { heading, pitch }): weights in any mix; heading = the way he faces in the world (turning swings the cloth), pitch = any forward tip of the whole body (flipX). It reads arms, legs and fists from his joints. '
    + 'Lower level: cape.update(t, weights, { yaw, hands, lean, heading, raise, touch }), all optional. Call it with rising t: it keeps a little memory for the swing and starts afresh after a gap over 0.25 s. The run ripple is timed to 13 rad/s, his stride. '
    + 'Hide the two scarf tails while it is worn; the scarf and the shirt button stay. Gliding pose: arms out at 1.72, body tipped 0.86, head back 0.42 (further back, scarf and collar look like a grin from the front).',
};
