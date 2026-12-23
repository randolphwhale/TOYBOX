// The Fusion Primer: the Tome's thin little sibling for beginners. The same book, slimmer, with a smaller emblem; the cover colour tells which deck it gives.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { storybook, setOpen, openCycle } from './fusion_tome.js';
const { V3, THREE } = K;

// same preset ids as PRIMER_PRESETS in w6_fusion.js
export const PRESETS = { elements: { label: 'Elements', c: '#e8541c' }, wild: { label: 'Wild Magic', c: '#129a86' }, trickster: { label: 'Trickster', c: '#e2508f' }, guardian: { label: 'Guardian', c: '#3a5fd0' } };
const MID = 0.9, BOOK = { id: 'fusion_primer', top: 'cards', w: 0.76, h: 0.96, thick: 0.21, board: 0.05, round: 0.11, spine: 0.075, lip: 0.045, bevel: 0.026, hollow: 0.014, arcs: 3, corner: 3, soft: false, groove: 0,
  disc: 0.132, apart: 0.08, raise: 0.02, sides: [12, 4], mid: MID, lean: [-0.16, 0.32, -0.1] };
const build = (o = {}) => storybook({ ...BOOK, color: (PRESETS[o.preset] || PRESETS.elements).c });
function animate(g, t, { anim = 'idle' } = {}) {
  const M = g.userData.model, J = M.rest(); setOpen(M, 0); J.cards.position.y += Math.sin(t * 2) * 0.08;
  if (anim === 'open') openCycle(M, t); else J.cards.rotation.y = t * 0.9;
}

// ---------- Pip reads it: the open book rests in both mittens, below his chin, its pages toward him
const HOLD = { at: V3(0, 0.72, 0.68), tilt: 0.9, wide: 2.5 }, w0 = V3();
function read(g, t) {
  const { pip, book } = g.userData, M = book.userData.model, J = M.rest(), P = pip.joints, b = Math.sin(t * 2.1) * 0.006;
  J.cards.position.set(HOLD.at.x, HOLD.at.y + b, HOLD.at.z); J.cards.rotation.set(0, Math.PI, 0); J.lean.rotation.set(-HOLD.tilt, 0, 0); setOpen(M, 1, 0, HOLD.wide);
  P.head.rotation.set(0.1 + b, Math.sin(t * 0.8) * 0.07, 0); g.updateMatrixWorld(true);
  for (const [k, s] of [['L', 'back'], ['R', 'cover']]) pip.reach(k, w0.set(BOOK.w + 0.02, -BOOK.h * 0.22, (s === 'back' ? -1 : 1) * BOOK.thick * 0.3).applyMatrix4(J[s].matrixWorld));
}
const reading = { label: 'Pip reads it', anims: ['read'], hitbox: [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }],
  build(o) { const g = new THREE.Group(), pip = makePip(), book = build(o); g.add(pip.root, book); Object.assign(g.userData, { pip, book }); pip.pose(0, 'aim', 9); read(g, 0); return g; },
  animate(g, t, { dt = 1 / 60 } = {}) { g.userData.pip.pose(t, 'aim', dt); read(g, t); } };

export default {
  id: 'fusion_primer', label: 'Fusion Primer (practice deck)', family: 'Items', old: 'fusion_primer',
  blurb: 'A thin beginner’s storybook with the Tome’s two discs, smaller; its cover colour tells which practice deck it gives.',
  build, anims: ['idle', 'open'], animate,
  hitbox: [{ type: 'cylinder', size: [1.15, 1.6], sensor: true, note: 'walk in to get the deck, the same as now' }],
  variants: Object.entries(PRESETS).map(([preset, p]) => ({ label: p.label, opts: { preset } })),
  views: [{ label: 'Floating' }, reading],
  notes: 'opts.preset (elements, wild, trickster, guardian) sets the cover colour. Joint `cards` is the whole book, turned and bobbed as the game does now; rest height 0.9 instead of 1.0. '
    + 'The solid floor pad is gone, so the 2.3 x 0.2 x 2.3 box can go too. When Pip takes the deck, hide it or play `open` (4 s), since he stands where it floats.',
};
