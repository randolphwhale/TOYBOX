// Zoom Boots for the gallery: the pickup, and the pair on Lad. The shapes are in _zoom_boots.js and _zoom_boots_worn.js, which the game uses too
// (src/gfx/powerModels.js on the ground, src/play/player/ladpowers.js on Lad).
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
import { FLOAT, pickupGeos, plainMats, caster } from './_zoom_boots.js';
import { wearBoots, keepUp, zoomRun, zoomKick, KICK, STEP, LAG } from './_zoom_boots_worn.js';
const { THREE, TAU } = K;

function buildPickup() {
  const M = new K.Model('pu_zoom_boots'); M.joint('spin', null, [0, FLOAT, 0]);
  pickupGeos().forEach((g, i) => { M.add(g, plainMats()[i], 'spin', { name: ['leather', 'trim'][i] }).customDepthMaterial = caster(); });
  return M.bake();
}
function animatePickup(g, t) { const J = g.userData.model.rest(); J.spin.position.y = FLOAT + Math.sin(t * 2.4) * 0.05; J.spin.rotation.y = 0.35 + t * 1.8; }

// ---------- on Lad
const RUN = 17;
function buildWorn(run) { const lad = makeLad(), g = new THREE.Group(); wearBoots(lad); g.add(lad.root); g.userData.lad = lad; if (run) { lad.rig.F.runSpeed = RUN; g.add(g.userData.kick = zoomKick()); } return g; }
// in the view he runs on the spot, so the kick is carried backwards instead. The game leaves it where the foot pushed off
const PUSH = STEP - 0.03, BACK = 3;
function kickAt(m, t) { const n = ((t * RUN - LAG) / TAU - PUSH) * 2, i = Math.floor(n), age = (n - i) * Math.PI / RUN, side = i % 2 ? 1 : -1; m.position.set(side * 0.18, 0, -0.1 - BACK * age); m.userData.play(age / KICK); }
function wornViews() {
  const LAD_BOX = [{ type: 'capsule', size: [0.4, 2.0], note: "Lad's own hitbox, unchanged" }];
  return [
    { label: 'Worn, standing', build: () => buildWorn(false), animate: (g, t, { dt }) => { g.userData.lad.pose(t, 'stand', dt); keepUp(g.userData.lad); }, anims: ['stand'], hitbox: LAD_BOX },
    { label: 'Worn, running', build: () => buildWorn(true), animate: (g, t, { dt }) => { const p = g.userData.lad; p.pose(t, 'run', dt); zoomRun(p, t * RUN); keepUp(p); kickAt(g.userData.kick, t); }, anims: ['run'], hitbox: LAD_BOX },
  ];
}

export default {
  id: 'pu_zoom_boots', label: 'Zoom Boots', family: 'Powers', old: 'pu_boots',
  blurb: 'A tall red boot with a thick yellow cuff, a white sole and a yellow lightning bolt on each side.',
  build: buildPickup, anims: ['idle'], animate: animatePickup,
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect sensor, the same as now' }],
  views: [
    { label: 'In the field' },
    ...wornViews(),
  ],
  notes: 'Joint "spin" is the game\'s spin node. There is no "halo" node any more (the lookup already allows for that). '
    + 'Meshes "leather" and "trim" carry a customDepthMaterial (a slightly thinner shadow): keep it when swapping materials or instancing. '
    + 'WORN (_zoom_boots_worn.js): wearBoots(lad), before the first pose(), hides the meshes on footL and footR and adds one skinned mesh, "zoomBoots" (2 draws for the pair: leather and trim), on the foot, shin and leg joints plus two small "cuff" bones that move by themselves. mesh.userData.takeOff() undoes it. '
    + 'The soles are 0.125 m thicker than his own, so wearBoots raises lad.D.hip by LIFT; a game rig that does not read D.hip must raise his hips by the same amount, and leave his hitbox alone. While he is on the ground call keepUp(lad) after each pose (it lifts him if a pitched toe would sink in); not in the air, on a seat or on a mount. '
    + 'Zoom run: zoomRun(lad, w) after pose("run") gives the legs of the running view (each sole lands flat, stays down, rolls over the toe); lad.js\'s own run also works, on tiptoe. '
    + 'Zoom kick, in place of the "fire" particles: one zoomKick() mesh (1 draw) for the scene. At each push-off, only on the ground and only at zoom speed (faster than 9 m/s), put it on the ground just behind that foot, turned the way he runs, leave it there, and call mesh.userData.play(age / KICK, side) each frame until it hides itself.',
};
