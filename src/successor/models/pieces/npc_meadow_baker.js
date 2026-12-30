// Baker: on the shared people body (../people.js), with a round build, a big moustache and the baker's outfit from the shared wardrobe.
import * as K from '../kit.js';
import { makePerson, HEADS, OUTFITS } from '../people.js';
// what he carries on his right hand
export function loafMesh(color = '#e39a3f') { const g = K.lumpy(K.ball(0.26, 0.13, 0.14, 7), (v) => { v.y = Math.max(v.y, -0.08); }), m = new K.THREE.Mesh(g, K.mat(color)); m.castShadow = true; m.rotation.x = 1.25; m.position.set(0, -0.12, 0.1); return m; }
// a neckerchief is open below: from under his chin one looks at the inside of the cloth
export const lined = (p) => { const at = p.joints.spine, box = new K.THREE.Box3(); let top = null, high = -Infinity; for (const m of at.children) if (m.isMesh) { m.geometry.computeBoundingBox(); box.copy(m.geometry.boundingBox); if (box.min.y > high) { high = box.min.y; top = m; } } if (top) { top.material = top.material.clone(); top.material.side = K.THREE.DoubleSide; } return p; };
const show = (who, wear, build = 1, loaf = true) => ({
  build: () => { const p = makePerson({ head: HEADS[who], wear: OUTFITS[wear], build }); lined(p); if (loaf) p.J.handR.add(loafMesh()); const g = new K.THREE.Group(); g.add(p.root); g.userData.who = p; return g; },
  animate: (g, t, { anim, dt }) => g.userData.who.move(t, anim, { hold: loaf, dt }),
});
// the same Baker for the game, in other colours if asked. colors: { smock, kerchief, trousers, boots, hair, skin }
export const DESIGN = { smock: OUTFITS.baker.top[1], kerchief: OUTFITS.baker.neck[1], trousers: OUTFITS.baker.bottom[1], boots: OUTFITS.baker.shoes[1], hair: HEADS.baker.hairC, skin: HEADS.baker.skin }, BUILD = 1.16;
export function makeBaker(colors = {}) {
  const c = { ...DESIGN, ...colors }, w = OUTFITS.baker, p = makePerson({ build: BUILD, head: { ...HEADS.baker, hairC: c.hair, skin: c.skin }, wear: { ...w, hat: [w.hat[0], c.smock], neck: [w.neck[0], c.kerchief], top: [w.top[0], c.smock], bottom: [w.bottom[0], c.trousers], shoes: [w.shoes[0], c.boots] } });
  p.J.handR.add(loafMesh()); return lined(p);
}
export default {
  id: 'npc_meadow_baker', label: 'Baker', family: 'Townsfolk',
  blurb: 'The Baker now stands on the same body as Lad, with the new plain black eyes, a moustache and a rounder build. The clothes come from one shared wardrobe, so Lad can wear the baker\'s outfit and the baker can wear his. Use View to swap them.',
  ...show('baker', 'baker', BUILD), anims: ['idle', 'talk', 'wave', 'walk', 'cheer', 'bounced'],
  views: [{ label: 'Baker' }, { label: 'Lad as a baker', ...show('lad', 'baker'), old: false }, { label: 'Baker in Lad\'s clothes', ...show('baker', 'lad', 1.16, false), old: false }],
  hitbox: [{ type: 'cylinder', size: [0.4, 0.95], note: 'body' }, { type: 'cylinder', size: [0.46, 0.75], pos: [0, 0.95, 0], note: 'head' }, { type: 'cylinder', size: [0.56, 0.55], pos: [0, 1.7, 0], bouncy: true, note: 'hat: landing here bounces Lad' }],
  bounce: 'The person ducks, the hat squashes flat and springs back up.', notes: 'Uses models/people.js: Lad\'s skeleton, poses and sockets. Outfit slots: hat, neck, top, bottom, hands, shoes.',
};
