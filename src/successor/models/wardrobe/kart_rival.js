// Metronome Mabel's racing clothes, neat bob and head. people.js adds them to the shared wardrobe, so anyone can wear them.
import * as K from '../kit.js';
import { V3, k0, put, wide, sleeves, hatAt, garment } from './parts.js';
const { TAU, mix, sstep } = K, WHITE = '#fffaf0', BLUE = '#2f6fe8';
const two = K.mat('#ffffff', { vertexColors: true });
// an open-faced shell round the head: high over the eyes, low over the ears and the back, with a rolled edge. Head space
const at = (a, th, k) => V3(Math.sin(a) * Math.sin(th) * 0.495 * k, 0.03 + Math.cos(th) * 0.485 * k, -0.015 + Math.cos(a) * Math.sin(th) * 0.485 * k);
const lim = (a) => mix(1.17, 1.9, sstep(0.6, 1.45, Math.abs(a))), RINGS = 6;
const shell = (seg = 18) => K.skinGrid(seg, RINGS + 1, (u, v) => { let a = u * TAU; if (a > Math.PI) a -= TAU; const j = Math.round(v * (RINGS + 1)); return j <= RINGS ? at(a, Math.max(0.001, lim(a) * j / RINGS), 1) : at(a, lim(a) - 0.1, 0.76); });
const stripe = () => { const P = []; for (let j = RINGS; j >= -RINGS; j--) P.push(j >= 0 ? at(0, 1.17 * j / RINGS, 1.004) : at(Math.PI, 1.9 * -j / RINGS, 1.004)); return K.tube(P, 0.018, 0.085, { seg: 6, rings: RINGS * 2, up: V3(1, 0, 0) }); };
const toHat = (g) => K.place(K.place(g, { p: [0, -0.165 * k0, 0.015] }), { r: [0.17, 0, 0] }); // head space to hat space
export default {
  garments: {
    top: { // the plain sweater shape with a tall white collar
      highcollar: garment('High-collar top', [BLUE, WHITE], (P, [c, collar], b) => {
        put(P, K.merge([
          K.tint(K.loft(wide([[-0.015, 0.27, 0.25], [0.03, 0.308, 0.286], [0.17, 0.28, 0.26], [0.31, 0.206, 0.19], [0.4, 0.12, 0.12]], b), { seg: 14, rings: 5, capB: P.scarf }), () => c),
          ...(P.scarf ? [] : [K.tint(K.loft([[0.31, 0.15, 0.145], [0.335, 0.195, 0.19], [0.4, 0.185, 0.18], [0.425, 0.14, 0.135]], { seg: 12, rings: 3, capA: false }), () => collar)])]), two, P.J.spine);
        sleeves(P, c, 1.08);
      }),
    },
    hat: { // plain white helmet, one blue stripe from front to back
      racehelmet: garment('Racing helmet', [WHITE, BLUE], (P, [c, stripeC]) => {
        put(P, toHat(K.merge([K.tint(shell(), () => c), K.tint(stripe(), () => stripeC)])), two, hatAt(P));
      }, { hides: ['top', 'fringe', 'sides'] }),
    },
  },
  hair: { // a tidy bob that shows below a hat
    bob(P, c, H) { put(P, K.loft([[-0.37, 0.33, 0.22, -0.14], [-0.3, 0.45, 0.32, -0.12], [-0.16, 0.45, 0.34, -0.1], [-0.02, 0.41, 0.3, -0.1], [0.14, 0.35, 0.28, -0.08], [0.26, 0.2, 0.18, -0.05]], { seg: 14, rings: 5 }), c, H); },
  },
  heads: { mabel: { skin: '#ffd3ae', nose: '#f59a86', noseR: 0.05, hair: 'bob', hairC: '#7d3a58', cheek: '#ff9a90' } },
  outfits: { mabel: { hat: ['racehelmet', [WHITE, BLUE]], top: ['highcollar', [BLUE, WHITE]], bottom: ['shorts', '#2b3570'], hands: ['mittens', WHITE], shoes: ['boots', '#2b3570'] } },
};
