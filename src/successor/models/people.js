// People: every human character stands on Lad's own skeleton and proportions, moves with his poses, and dresses from one wardrobe, so anything
// one of them wears any of them can wear, Lad included. What makes a person themselves is the head: skin, eyes, nose, hair, moustache.
//   const who = makePerson({ head: HEADS.baker, wear: OUTFITS.baker, build: 1.15 });  who.pose(t, 'idle')
// A garment (see garment() in wardrobe/parts.js) adds low-triangle shapes to the joints it covers. The basics are in wardrobe/index.js; each
// character's own clothes, hair and head are in wardrobe/<piece id>.js and join the same lists.
import * as K from './kit.js';
import { makeLad } from './lad.js';
import { V3, INK, k0, put, legs, sleeves } from './wardrobe/parts.js';
import { hatShell, tuckHair } from './wardrobe/fit.js';
import { WARDROBE, OUTFITS, SETS, together } from './wardrobe/index.js';
export { WARDROBE, OUTFITS };

// ---------- heads: the part that is never shared
const DOT = (g, s, mode) => { if (mode === 1) K.line(g, [[s * 0.2, 0.04], [s * 0.33, -0.05, s * 0.46, 0.04]], INK, 0.055); else { K.oval(g, s * 0.33, 0.05, 0.095, 0.17, INK); K.oval(g, s * 0.33 + 0.03, 0.12, 0.034, 0.045, '#ffffff'); } };
const faceOf = (h) => [0, 1, 2].map((mode) => K.facePaint(256, (g) => { g.fillStyle = h.skin; g.fillRect(-1.2, -1.2, 2.4, 2.4); for (const s of [-1, 1]) { K.oval(g, s * 0.62, -0.25, 0.15, 0.11, h.cheek || '#ff9a8a'); DOT(g, s, mode); } if (!h.moustache) { if (mode === 2) K.oval(g, 0, -0.5, 0.13, 0.11, INK); else K.line(g, [[-0.13, -0.45], [0, -0.54, 0.13, -0.45]], INK, 0.045); } }));
// a hair style is (P, colour, head, hide): `hide` is what the hat covers ('top', 'fringe', 'sides'); leave out any part that would poke through
const HAIR = {
  short(P, c, H, hide) { put(P, K.loft([[-0.2, 0.17, 0.12, -0.16], [-0.1, 0.33, 0.24, -0.13], [0.08, 0.385, 0.3, -0.1], [0.2, 0.33, 0.28, -0.05]].map((q) => q.map((x) => x * k0)), { seg: 12, rings: 4 }), c, H); },
  plait(P, c, H, hide) { HAIR.short(P, c, H, hide); put(P, K.tube([V3(0.3, -0.12, 0.02), V3(0.39, -0.28, 0.12), V3(0.36, -0.46, 0.2), V3(0.33, -0.6, 0.2)], (v) => 0.085 * Math.sqrt(1.02 - v * v * 0.75), (v) => 0.085 * Math.sqrt(1.02 - v * v * 0.75), { seg: 6, rings: 5, up: V3(1, 0, 0) }), c, H); },
};
export const HEADS = {
  lad: { lad: true },
  baker: { skin: '#ffc997', nose: '#ff9d76', noseR: 0.085, hair: 'short', hairC: '#8a4b22', moustache: true },
  farmer: { skin: '#e9a873', nose: '#d9835c', noseR: 0.055, hair: 'plait', hairC: '#b5532a', cheek: '#e87f66' },
};
for (const w of SETS) { Object.assign(HAIR, w.hair); Object.assign(HEADS, w.heads); }
const strip = (o) => { const kill = []; o.traverse((m) => m.isMesh && kill.push(m)); kill.forEach((m) => m.removeFromParent()); };
// hair is pressed in under whatever hat is worn (wardrobe/fit.js). The same hair under the same hat is worked out once
const tucked = new Map();
function tuck(P, name) {
  const H = P.G.H, hat = P.G.hat, hair = H.children.filter((m) => m.isMesh && m.userData.isHair); if (!hair.length) return; H.updateWorldMatrix(true, true);
  const inHat = hat.matrixWorld.clone().invert(), parts = []; hat.traverse((m) => m.isMesh && parts.push({ geo: m.geometry, matrix: inHat.clone().multiply(m.matrixWorld) })); let shell = null;
  hair.forEach((m, i) => { const key = `${name}|${i}`; if (!tucked.has(key)) { const g = tuckHair(m.geometry, inHat.clone().multiply(m.matrixWorld), shell ||= hatShell(parts)); if (g !== m.geometry) { K.smooth(g); } tucked.set(key, g); } m.geometry = tucked.get(key); });
}
// bake: false leaves every part as its own mesh, for checks
export function makePerson({ head = HEADS.baker, wear = OUTFITS.baker, build = 1, bake = true } = {}) {
  const who = makeLad({ q: 1.6 }), P = who.rig, J = who.joints, H = P.G.H, hide = new Set(wear.hat ? WARDROBE.hat[wear.hat[0]].hides : []);
  if (head.lad) { for (const part of wear.hat ? ['loose', 'top'] : ['pressed']) hide.add(part); const keep = [...H.children.filter((m) => m.isMesh && !m.userData.hair), ...P.hair]; keep.forEach((m) => m.removeFromParent()); strip(who.root); keep.forEach((m) => { if (!hide.has(m.userData.hair)) H.add(m); }); } // Lad keeps his own approved head
  else {
    strip(who.root); P.faces = faceOf(head); P.headMat = K.mat('#ffffff', { map: P.faces[0] }).clone(); const nr = head.noseR;
    P.add(K.headGeo({ r: [0.4, 0.37, 0.37], ws: 16, hs: 11, jaw: 0.02, cheek: 0.06, soft: 0.8 }), P.headMat, H, { recv: false }).name = 'face';
    put(P, K.ball(nr * 1.1, nr, nr, 7), head.nose, H, { p: V3(0, -0.06, 0.37 + nr * 0.3), recv: false }); for (const s of [-1, 1]) put(P, K.ball(0.04, 0.08, 0.065, 5), head.skin, H, { p: V3(s * 0.41, -0.02, -0.01), recv: false });
    const before = new Set(H.children); HAIR[head.hair]?.(P, head.hairC, H, hide); for (const m of H.children) if (m.isMesh && !before.has(m)) { m.userData.isHair = true; m.receiveShadow = false; }
    if (head.moustache) put(P, K.tube([V3(-0.23, -0.12, 0.3), V3(-0.12, -0.19, 0.375), V3(0, -0.145, 0.39), V3(0.12, -0.19, 0.375), V3(0.23, -0.12, 0.3)], (v) => 0.02 + 0.05 * Math.pow(Math.sin(Math.PI * v), 0.7), (v) => 0.02 + 0.045 * Math.pow(Math.sin(Math.PI * v), 0.7), { seg: 5, rings: 8, up: V3(0, 0, 1) }), head.hairC, H, { recv: false });
  }
  together(P, { top: WARDROBE.top[wear.top?.[0]], neck: wear.neck, bottom: WARDROBE.bottom[wear.bottom?.[0]] });
  const skin = head.skin || '#ffcf9e'; if (!wear.legs && WARDROBE.bottom[wear.bottom?.[0]]?.leaves.includes('legs')) legs(P, skin); if (WARDROBE.top[wear.top?.[0]]?.leaves.includes('arms')) sleeves(P, wear.shirt || skin, 1.12); // wear.shirt: the colour of a shirt under armour
  for (const slot of ['bottom', 'legs', 'top', 'shoes', 'hands', 'neck', 'back', 'hat', 'face']) { const w = wear[slot] || (slot === 'hands' && ['mittens', head.skin || '#ffcf9e']); if (w) WARDROBE[slot][w[0]](P, w[1], build); }
  who.root.traverse((m) => { if (m.isMesh && m.name) m.userData.keep = true; }); P.G.hat.traverse((m) => { if (m.isMesh) m.receiveShadow = false; }); // a hat's own shadow falls on it in ragged patches
  if (wear.hat && !head.lad) tuck(P, `${head.hair}|${wear.hat[0]}`); if (bake) K.Model.prototype.bake.call({ root: who.root });
  const long = P.over > 1 || wear.bottom?.[0] === 'skirt';
  const pose = who.pose, hatRest = P.G.hat.rotation.x, MODE = { idle: 'stand', walk: 'run', wave: 'wave', cheer: 'cheer', hold: 'hold', bounced: 'crouch' };
  who.move = (t, anim = 'idle', { hold = false, dt } = {}) => {
    const u = t % 1.6, k = anim === 'bounced' ? K.jelly(u, 2.6, 3.4) : 0; pose(anim === 'walk' ? t * 0.7 : t, anim === 'bounced' ? (u < 0.25 ? 'crouch' : 'stand') : hold && anim === 'idle' ? 'hold' : MODE[anim] || 'stand', dt);
    if (long && anim === 'walk') for (const k of 'LR') { J['leg' + k].rotation.x *= 0.42; J['shin' + k].rotation.x *= 0.5; J['foot' + k].rotation.x *= 0.5; } // short steps, so that no shoe comes through a long hem
    if (anim === 'talk') { J.head.rotation.x += 0.08 * Math.sin(t * 7); J.armR.rotation.x -= 0.5 + 0.25 * Math.sin(t * 4); if (P.faces && !head.lad) P.headMat.map = P.faces[Math.sin(t * 13) > 0 ? 2 : 0]; }
    J.head.scale.set(1 + k * 0.1, 1 - k * 0.18, 1 + k * 0.1); P.G.hat.scale.set(1 + k * 0.15, 1 - k * 0.4, 1 + k * 0.15); P.G.hat.rotation.x = hatRest; if (k && u < 0.4 && P.faces) P.headMat.map = P.faces[1];
  };
  return who;
}
