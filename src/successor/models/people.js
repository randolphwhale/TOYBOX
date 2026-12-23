// People: every human character stands on Pip's own skeleton and proportions, moves with his poses, and dresses from one wardrobe, so anything
// one of them wears any of them can wear, Pip included. What makes a person themselves is the head: skin, eyes, nose, hair, moustache.
//   const who = makePerson({ head: HEADS.baker, wear: OUTFITS.baker, build: 1.15 });  who.pose(t, 'idle')
// A garment is a function (P, colour, build) that adds low-triangle shapes to the joints it covers. Add new ones to WARDROBE by slot.
import * as K from './kit.js';
import { makePip } from './pip.js';
const { V3, THREE, TAU } = K;
const INK = '#22182a', k0 = 1.081, B = 0.86; // Pip's head scale and body width
const put = (P, g, c, parent, o = {}) => P.add(g, typeof c === 'string' ? K.mat(c) : c, parent, o);
const wide = (rows, b) => rows.map(([y, x, z, cz = 0]) => [y, x * B * b, z * B * b, cz]);

// ---------- wardrobe
const sleeves = (P, c, r = 1) => P.each((k) => { const D = P.D, L = D.a1 + D.a2; put(P, K.loft([[-L, 0.066 * r, 0.068 * r], [-L * 0.5, 0.074 * r, 0.077 * r], [0.02, 0.08, 0.084], [0.075, 0.03, 0.03]], { seg: 7, rings: 4 }), c, P.J['arm' + k], { bones: [P.J['arm' + k], P.J['fore' + k]], ys: [0, -D.a1], blend: 0.045 }); });
const legs = (P, c) => P.each((k) => { const L = P.D.hip - P.D.ankle; put(P, K.loft([[-L - 0.02, 0.086, 0.086], [-L * 0.5, 0.094, 0.096], [0.03, 0.092, 0.092]], { seg: 7, rings: 3 }), c, P.J['leg' + k], { bones: [P.J['leg' + k], P.J['shin' + k]], ys: [0, -P.D.t1] }); });
const hatAt = (P) => P.G.hat;
export const WARDROBE = {
  top: {
    sweater(P, c, b) { put(P, K.loft(wide([[-0.015, 0.27, 0.25], [0.03, 0.308, 0.286], [0.17, 0.275, 0.255], [0.31, 0.206, 0.19], [0.42, 0.08, 0.08]], b), { seg: 14, rings: 6 }), c, P.J.spine); sleeves(P, c); },
    smock(P, c, b) { put(P, K.shadeBelow(K.loft(wide([[-0.17, 0.3, 0.29], [-0.13, 0.355, 0.34], [0.03, 0.34, 0.325], [0.2, 0.275, 0.26], [0.33, 0.19, 0.18], [0.42, 0.08, 0.08]], b), { seg: 14, rings: 6 }), -0.2, 0.1, 0.84), c, P.J.spine); sleeves(P, c, 1.12); },
  },
  bottom: {
    shorts(P, c, b) { put(P, K.loft(wide([[-0.13, 0.08, 0.08], [-0.115, 0.19, 0.18], [-0.03, 0.29, 0.27], [0.03, 0.275, 0.255]], b), { seg: 12, rings: 3 }), c, P.J.hips); legs(P, c); },
    dungarees(P, c, b) { WARDROBE.bottom.shorts(P, c, b); put(P, K.loft(wide([[-0.03, 0.285, 0.265], [0.02, 0.322, 0.3], [0.12, 0.312, 0.29], [0.17, 0.285, 0.265]], b), { seg: 14, rings: 3, capA: false }), c, P.J.spine);
      P.each((k, s) => put(P, K.tube([V3(s * 0.12 * b, 0.13, 0.245 * b), V3(s * 0.12 * b, 0.27, 0.19 * b), V3(s * 0.115, 0.36, 0.04), V3(s * 0.12 * b, 0.27, -0.17 * b), V3(s * 0.12 * b, 0.13, -0.24 * b)], 0.035, 0.014, { seg: 4, rings: 7, up: V3(1, 0, 0) }), c, P.J.spine)); },
  },
  shoes: { boots(P, c) { const a = P.D.ankle, w = 0.135; P.each((k) => put(P, K.loft([[-a, w * 1.0, w * 1.4, 0.054], [-a * 0.5, w * 1.04, w * 1.42, 0.056], [a * 0.15, w * 0.88, w * 1.05, 0.03], [a * 0.72, w * 0.7, w * 0.72, 0]], { seg: 10, rings: 4 }), c, P.J['foot' + k])); } },
  hands: { mittens(P, c) { const r = 0.108; P.each((k, s) => { put(P, K.ball(r * 0.9, r * 1.08, r, 8), c, P.J['hand' + k], { p: V3(0, -r * 0.92, 0) }); put(P, K.ball(r * 0.4, r * 0.52, r * 0.4, 5), c, P.J['hand' + k], { p: V3(-s * r * 0.35, -r * 0.6, r * 0.92), r: [-0.5, 0, 0] }); }); } },
  neck: {
    scarf(P, c) { const y = P.D.neck - P.D.hip - 0.035; put(P, K.ring(y, 0.165 * B, 0.158 * B, 0.074, 0.066, { n: 10, rings: 11, seg: 6 }), c, P.J.spine); },
    kerchief(P, c) { const y = P.D.neck - P.D.hip - 0.045; put(P, K.loft([[y - 0.03, 0.225, 0.22], [y + 0.02, 0.215, 0.21], [y + 0.06, 0.12, 0.12]], { seg: 12, rings: 2, capA: false }), c, P.J.spine); put(P, K.place(K.loft([[-0.15, 0.012, 0.012], [-0.02, 0.1, 0.03], [0.02, 0.08, 0.03]], { seg: 6, rings: 2 }), { p: [0, y - 0.02, 0.2], r: [-0.35, 0, 0] }), c, P.J.spine); },
  },
  hat: {
    bobble(P, c) { const g = hatAt(P); put(P, K.loft([[0, 0.365, 0.36], [0.12, 0.37, 0.364], [0.25, 0.3, 0.295, -0.03], [0.4, 0.15, 0.15, -0.095], [0.48, 0.02, 0.02, -0.14]].map((q) => q.map((x) => x * k0)), { seg: 14, rings: 7 }), c, g); put(P, K.loft([[0.115, 0.376, 0.369], [0.165, 0.362, 0.355, -0.006]].map((q) => q.map((x) => x * k0)), { seg: 14, rings: 1, capA: false, capB: false }), '#fffaf0', g); put(P, K.ring(0.045 * k0, 0.365 * k0, 0.36 * k0, 0.066 * k0, 0.074 * k0, { n: 12, rings: 14, seg: 6 }), '#12978a', g); put(P, K.ball(0.135, 0.135, 0.135, 9), '#ffd23f', g, { p: V3(0, 0.6, -0.16) }); },
    toque(P, c) { put(P, K.loft([[-0.03, 0.405, 0.4], [0.13, 0.4, 0.395], [0.2, 0.47, 0.46], [0.36, 0.53, 0.51, -0.03], [0.5, 0.37, 0.36, -0.05], [0.545, 0.12, 0.12, -0.05]], { seg: 14, rings: 7 }), c, hatAt(P)); },
    straw(P, c) { const g = hatAt(P); put(P, K.loft([[0.0, 0.4, 0.39], [0.13, 0.385, 0.375], [0.27, 0.31, 0.3], [0.32, 0.12, 0.12]], { seg: 14, rings: 5 }), c, g); put(P, K.loft([[0.0, 0.38, 0.37], [-0.03, 0.7, 0.68], [0.0, 0.72, 0.7], [0.05, 0.4, 0.39]].map((q) => q), { seg: 14, rings: 3, capA: false, capB: false }), c, g); put(P, K.loft([[0.03, 0.412, 0.402], [0.12, 0.405, 0.395]], { seg: 14, rings: 1, capA: false, capB: false }), '#e5463c', g); },
  },
};

// ---------- heads: the part that is never shared
const DOT = (g, s, mode) => { if (mode === 1) K.line(g, [[s * 0.2, 0.04], [s * 0.33, -0.05, s * 0.46, 0.04]], INK, 0.055); else { K.oval(g, s * 0.33, 0.05, 0.095, 0.17, INK); K.oval(g, s * 0.33 + 0.03, 0.12, 0.034, 0.045, '#ffffff'); } };
const faceOf = (h) => [0, 1, 2].map((mode) => K.facePaint(256, (g) => { g.fillStyle = h.skin; g.fillRect(-1.2, -1.2, 2.4, 2.4); for (const s of [-1, 1]) { K.oval(g, s * 0.62, -0.25, 0.15, 0.11, h.cheek || '#ff9a8a'); DOT(g, s, mode); } if (!h.moustache) { if (mode === 2) K.oval(g, 0, -0.5, 0.13, 0.11, INK); else K.line(g, [[-0.13, -0.45], [0, -0.54, 0.13, -0.45]], INK, 0.045); } }));
const HAIR = {
  short(P, c, H) { put(P, K.loft([[-0.2, 0.17, 0.12, -0.16], [-0.1, 0.33, 0.24, -0.13], [0.08, 0.385, 0.3, -0.1], [0.2, 0.33, 0.28, -0.05]].map((q) => q.map((x) => x * k0)), { seg: 12, rings: 4 }), c, H); },
  plait(P, c, H) { HAIR.short(P, c, H); put(P, K.tube([V3(0.3, -0.12, 0.02), V3(0.39, -0.28, 0.12), V3(0.36, -0.46, 0.2), V3(0.33, -0.6, 0.2)], (v) => 0.085 * Math.sqrt(1.02 - v * v * 0.75), (v) => 0.085 * Math.sqrt(1.02 - v * v * 0.75), { seg: 6, rings: 5, up: V3(1, 0, 0) }), c, H); },
};
export const HEADS = {
  pip: { pip: true },
  baker: { skin: '#ffc997', nose: '#ff9d76', noseR: 0.085, hair: 'short', hairC: '#8a4b22', moustache: true },
  farmer: { skin: '#e9a873', nose: '#d9835c', noseR: 0.055, hair: 'plait', hairC: '#b5532a', cheek: '#e87f66' },
};
export const OUTFITS = {
  pip: { hat: ['bobble', '#1fc4b2'], neck: ['scarf', '#ee414a'], top: ['sweater', '#ff8a3d'], bottom: ['shorts', '#3a4db0'], hands: ['mittens', '#ffdf55'], shoes: ['boots', '#95522d'] },
  baker: { hat: ['toque', '#fff6e6'], neck: ['kerchief', '#3f8fe0'], top: ['smock', '#fff6e6'], bottom: ['shorts', '#8a5a34'], shoes: ['boots', '#8a4b22'] },
  farmer: { hat: ['straw', '#f3cd62'], neck: ['kerchief', '#e5463c'], top: ['sweater', '#ffd23f'], bottom: ['dungarees', '#3f7be0'], shoes: ['boots', '#3f8a4c'] },
};
const strip = (o) => { const kill = []; o.traverse((m) => m.isMesh && kill.push(m)); kill.forEach((m) => m.removeFromParent()); };
export function makePerson({ head = HEADS.baker, wear = OUTFITS.baker, build = 1 } = {}) {
  const who = makePip({ q: 1.6 }), P = who.rig, J = who.joints, H = P.G.H;
  if (head.pip) { const keep = [...H.children].filter((m) => m.isMesh); keep.forEach((m) => m.removeFromParent()); strip(who.root); keep.forEach((m) => H.add(m)); } // Pip keeps his own approved head
  else {
    strip(who.root); P.faces = faceOf(head); P.headMat = K.mat('#ffffff', { map: P.faces[0] }).clone(); const nr = head.noseR;
    P.add(K.headGeo({ r: [0.4, 0.37, 0.37], ws: 16, hs: 11, jaw: 0.02, cheek: 0.06, soft: 0.8 }), P.headMat, H, { recv: false }).name = 'face';
    put(P, K.ball(nr * 1.1, nr, nr, 7), head.nose, H, { p: V3(0, -0.06, 0.37 + nr * 0.3), recv: false }); for (const s of [-1, 1]) put(P, K.ball(0.04, 0.08, 0.065, 5), head.skin, H, { p: V3(s * 0.41, -0.02, -0.01), recv: false });
    HAIR[head.hair]?.(P, head.hairC, H);
    if (head.moustache) put(P, K.tube([V3(-0.23, -0.12, 0.3), V3(-0.12, -0.19, 0.375), V3(0, -0.145, 0.39), V3(0.12, -0.19, 0.375), V3(0.23, -0.12, 0.3)], (v) => 0.02 + 0.05 * Math.pow(Math.sin(Math.PI * v), 0.7), (v) => 0.02 + 0.045 * Math.pow(Math.sin(Math.PI * v), 0.7), { seg: 5, rings: 8, up: V3(0, 0, 1) }), head.hairC, H, { recv: false });
  }
  for (const slot of ['bottom', 'top', 'shoes', 'hands', 'neck', 'hat']) { const w = wear[slot] || (slot === 'hands' && ['mittens', head.skin || '#ffcf9e']); if (w) WARDROBE[slot][w[0]](P, w[1], build); }
  who.root.traverse((m) => { if (m.isMesh && m.name) m.userData.keep = true; }); K.Model.prototype.bake.call({ root: who.root });
  const pose = who.pose, hatRest = P.G.hat.rotation.x, MODE = { idle: 'stand', walk: 'run', wave: 'wave', cheer: 'cheer', hold: 'hold', bounced: 'crouch' };
  who.move = (t, anim = 'idle', { hold = false, dt } = {}) => {
    const u = t % 1.6, k = anim === 'bounced' ? K.jelly(u, 2.6, 3.4) : 0; pose(anim === 'walk' ? t * 0.7 : t, anim === 'bounced' ? (u < 0.25 ? 'crouch' : 'stand') : hold && anim === 'idle' ? 'hold' : MODE[anim] || 'stand', dt);
    if (anim === 'talk') { J.head.rotation.x += 0.08 * Math.sin(t * 7); J.armR.rotation.x -= 0.5 + 0.25 * Math.sin(t * 4); if (P.faces && !head.pip) P.headMat.map = P.faces[Math.sin(t * 13) > 0 ? 2 : 0]; }
    J.head.scale.set(1 + k * 0.1, 1 - k * 0.18, 1 + k * 0.1); P.G.hat.scale.set(1 + k * 0.15, 1 - k * 0.4, 1 + k * 0.15); P.G.hat.rotation.x = hatRest; if (k && u < 0.4 && P.faces) P.headMat.map = P.faces[1];
  };
  return who;
}
