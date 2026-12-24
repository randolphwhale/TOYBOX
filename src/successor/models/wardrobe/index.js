// Every garment there is, by slot, and the outfits made of them. The game dresses Lad from here (play/player/ladwear.js) and the gallery's
// people too (../people.js). A new garment goes in its own file and joins SETS.
import * as K from '../kit.js';
import { V3, k0, B, put, wide, sleeves, legs, hatAt, garment, together, BASE, bareArms } from './parts.js';
export { together, BASE, bareArms };
import basics from './basics.js';
import npc_meadow_farmer from './npc_meadow_farmer.js';
import rpg_quest_giver from './rpg_quest_giver.js';
import bt_trainer from './bt_trainer.js';
import card_duelist from './card_duelist.js';
import rpg_companion_recruit from './rpg_companion_recruit.js';
import kart_rival from './kart_rival.js';
import sneak_lantern_guard from './sneak_lantern_guard.js';
export const SETS = [basics, npc_meadow_farmer, rpg_quest_giver, bt_trainer, card_duelist, rpg_companion_recruit, kart_rival, sneak_lantern_guard];
export const WARDROBE = {
  top: {
    sweater: garment('Sweater', ['#ff8a3d'], (P, [c], b) => { put(P, K.loft(wide([[-0.015, 0.27, 0.25], [0.03, 0.308, 0.286], [0.17, 0.275, 0.255], [0.31, 0.206, 0.19], [0.42, 0.08, 0.08]], b), { seg: 14, rings: 6 }), c, P.J.spine); sleeves(P, c); }),
    smock: garment('Smock', ['#fff6e6'], (P, [c], b) => { put(P, K.shadeBelow(K.loft(wide([[-0.17, 0.3, 0.29], [-0.13, 0.355, 0.34], [0.03, 0.34, 0.325], [0.2, 0.275, 0.26], [0.33, 0.19, 0.18], [0.42, 0.08, 0.08]], b), { seg: 14, rings: 6 }), -0.2, 0.1, 0.84), c, P.J.spine); sleeves(P, c, 1.12); }, { over: 2 }),
  },
  bottom: {
    shorts: garment('Shorts', ['#3a4db0'], (P, [c], b) => { put(P, K.loft(wide([[-0.13, 0.08, 0.08], [-0.115, 0.19, 0.18], [-0.03, 0.29, 0.27], [0.03, 0.275, 0.255]], b), { seg: 12, rings: 3 }), c, P.J.hips); legs(P, c); }),
    dungarees: garment('Dungarees', ['#3f7be0'], (P, [c], b) => { WARDROBE.bottom.shorts(P, c, b); if (P.over) return; put(P, K.loft(wide([[-0.03, 0.285, 0.265], [0.02, 0.322, 0.3], [0.12, 0.312, 0.29], [0.17, 0.285, 0.265]], b), { seg: 14, rings: 3, capA: false }), c, P.J.spine);
      P.each((k, s) => put(P, K.tube([V3(s * 0.12 * b, 0.13, 0.245 * b), V3(s * 0.12 * b, 0.27, 0.19 * b), V3(s * 0.115, 0.36, 0.04), V3(s * 0.12 * b, 0.27, -0.17 * b), V3(s * 0.12 * b, 0.13, -0.24 * b)], 0.035, 0.014, { seg: 4, rings: 7, up: V3(1, 0, 0) }), c, P.J.spine)); }),
  },
  shoes: { boots: garment('Boots', ['#95522d'], (P, [c]) => { const a = P.D.ankle, w = 0.135; P.each((k) => put(P, K.loft([[-a, w * 1.0, w * 1.4, 0.054], [-a * 0.5, w * 1.04, w * 1.42, 0.056], [a * 0.15, w * 0.88, w * 1.05, 0.03], [a * 0.72, w * 0.7, w * 0.72, 0]], { seg: 10, rings: 4 }), c, P.J['foot' + k])); }) },
  hands: { mittens: garment('Mittens', ['#ffdf55'], (P, [c]) => { const r = 0.108; P.each((k, s) => { put(P, K.ball(r * 0.9, r * 1.08, r, 8), c, P.J['hand' + k], { p: V3(0, -r * 0.92, 0) }); put(P, K.ball(r * 0.4, r * 0.52, r * 0.4, 5), c, P.J['hand' + k], { p: V3(-s * r * 0.35, -r * 0.6, r * 0.92), r: [-0.5, 0, 0] }); }); }) },
  neck: {
    scarf: garment('Scarf', ['#ee414a'], (P, [c]) => { const y = P.D.neck - P.D.hip - 0.035; put(P, K.ring(y, 0.165 * B, 0.158 * B, 0.074, 0.066, { n: 10, rings: 11, seg: 6 }), c, P.J.spine); }),
    kerchief: garment('Neckerchief', ['#3f8fe0'], (P, [c]) => { const y = P.D.neck - P.D.hip - 0.045; put(P, K.loft([[y - 0.03, 0.225, 0.22], [y + 0.02, 0.215, 0.21], [y + 0.06, 0.12, 0.12]], { seg: 12, rings: 2, capA: false }), c, P.J.spine); put(P, K.place(K.loft([[-0.15, 0.012, 0.012], [-0.02, 0.1, 0.03], [0.02, 0.08, 0.03]], { seg: 6, rings: 2 }), { p: [0, y - 0.02, 0.2], r: [-0.35, 0, 0] }), c, P.J.spine); }),
  },
  hat: {
    bobble: garment('Bobble hat', ['#1fc4b2', '#12978a', '#fffaf0', '#ffd23f'], (P, [c, cuff, stripe, pom]) => { const g = hatAt(P); put(P, K.loft([[0, 0.365, 0.36], [0.12, 0.37, 0.364], [0.25, 0.3, 0.295, -0.03], [0.4, 0.15, 0.15, -0.095], [0.48, 0.02, 0.02, -0.14]].map((q) => q.map((x) => x * k0)), { seg: 14, rings: 7 }), c, g); put(P, K.loft([[0.115, 0.376, 0.369], [0.165, 0.362, 0.355, -0.006]].map((q) => q.map((x) => x * k0)), { seg: 14, rings: 1, capA: false, capB: false }), stripe, g); put(P, K.ring(0.045 * k0, 0.365 * k0, 0.36 * k0, 0.066 * k0, 0.074 * k0, { n: 12, rings: 14, seg: 6 }), cuff, g); put(P, K.ball(0.135, 0.135, 0.135, 9), pom, g, { p: V3(0, 0.6, -0.16) }); }, { hides: ['top'] }),
    toque: garment("Baker's hat", ['#fff6e6'], (P, [c]) => { put(P, K.loft([[-0.035, 0.425, 0.425, -0.02], [0.13, 0.42, 0.42, -0.02], [0.2, 0.475, 0.47, -0.02], [0.36, 0.53, 0.515, -0.035], [0.5, 0.37, 0.36, -0.05], [0.545, 0.12, 0.12, -0.05]], { seg: 18, rings: 8 }), c, hatAt(P)); }, { hides: ['top', 'fringe'] }),
    straw: garment('Straw hat', ['#f3cd62', '#e5463c'], (P, [c, band]) => { const g = hatAt(P); put(P, K.loft([[0.0, 0.4, 0.39], [0.13, 0.385, 0.375], [0.27, 0.31, 0.3], [0.32, 0.12, 0.12]], { seg: 14, rings: 5 }), c, g); put(P, K.loft([[0.0, 0.38, 0.37], [-0.03, 0.7, 0.68], [0.0, 0.72, 0.7], [0.05, 0.4, 0.39]].map((q) => q), { seg: 14, rings: 3, capA: false, capB: false }), c, g); put(P, K.loft([[0.03, 0.412, 0.402], [0.12, 0.405, 0.395]], { seg: 14, rings: 1, capA: false, capB: false }), band, g); }, { hides: ['top', 'fringe'] }),
  },
  legs: {}, // tights, socks
  face: {}, // glasses, masks: put them on P.G.H, the head
  back: {}, // capes, backpacks: put them on P.J.spine
};
export const OUTFITS = {
  lad: { hat: ['bobble', '#1fc4b2'], neck: ['scarf', '#ee414a'], top: ['sweater', '#ff8a3d'], bottom: ['shorts', '#3a4db0'], hands: ['mittens', '#ffdf55'], shoes: ['boots', '#95522d'] },
  baker: { hat: ['toque', '#fff6e6'], neck: ['kerchief', '#3f8fe0'], top: ['smock', '#fff6e6'], bottom: ['shorts', '#8a5a34'], shoes: ['boots', '#8a4b22'] },
  farmer: { hat: ['straw', '#f3cd62'], neck: ['kerchief', '#e5463c'], top: ['sweater', '#ffd23f'], bottom: ['dungarees', '#3f7be0'], shoes: ['boots', '#3f8a4c'] },
};
for (const w of SETS) { for (const slot in w.garments) Object.assign(WARDROBE[slot] ||= {}, w.garments[slot]); Object.assign(OUTFITS, w.outfits); }
