// Baker: on the shared people body (../people.js), with a round build, a big moustache and the baker's outfit from the shared wardrobe.
import * as K from '../kit.js';
import { makePerson, HEADS, OUTFITS } from '../people.js';
const show = (who, wear, build = 1, loaf = true) => ({
  build: () => { const p = makePerson({ head: HEADS[who], wear: OUTFITS[wear], build }); if (loaf) { const g = K.lumpy(K.ball(0.26, 0.13, 0.14, 7), (v) => { v.y = Math.max(v.y, -0.08); }), m = new K.THREE.Mesh(g, K.mat('#e39a3f')); m.castShadow = true; m.rotation.x = 1.25; m.position.set(0, -0.12, 0.1); p.J.handR.add(m); } const g = new K.THREE.Group(); g.add(p.root); g.userData.who = p; return g; },
  animate: (g, t, { anim, dt }) => g.userData.who.move(t, anim, { hold: loaf, dt }),
});
export default {
  id: 'npc_meadow_baker', label: 'Baker', family: 'Townsfolk',
  blurb: 'The Baker now stands on the same body as Lad, with the new plain black eyes, a moustache and a rounder build. The clothes come from one shared wardrobe, so Lad can wear the baker\'s outfit and the baker can wear his. Use View to swap them.',
  ...show('baker', 'baker', 1.16), anims: ['idle', 'talk', 'wave', 'walk', 'cheer', 'bounced'],
  views: [{ label: 'Baker' }, { label: 'Lad as a baker', ...show('lad', 'baker'), old: false }, { label: 'Baker in Lad\'s clothes', ...show('baker', 'lad', 1.16, false), old: false }],
  hitbox: [{ type: 'cylinder', size: [0.4, 0.95], note: 'body' }, { type: 'cylinder', size: [0.46, 0.75], pos: [0, 0.95, 0], note: 'head' }, { type: 'cylinder', size: [0.56, 0.55], pos: [0, 1.7, 0], bouncy: true, note: 'hat: landing here bounces Lad' }],
  bounce: 'The person ducks, the hat squashes flat and springs back up.', notes: 'Uses models/people.js: Lad\'s skeleton, poses and sockets. Outfit slots: hat, neck, top, bottom, hands, shoes.',
};
