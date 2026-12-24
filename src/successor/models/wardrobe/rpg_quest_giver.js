// The Quest Giver's pointed hat, robe, white hair with a short round beard, and head. people.js adds them to the shared wardrobe, so anyone can wear them.
import * as K from '../kit.js';
import { V3, k0, put, wide, hatAt, garment } from './parts.js';
const PURPLE = '#7a4fd0';
// the crown is built straight, then leans further over the higher it goes
const TURN = 0.55; // which way the tip falls: 0 = to the side, more = backward
const pointy = () => K.lumpy(K.loft([[-0.02, 0.37, 0.36], [-0.05, 0.6, 0.59], [-0.005, 0.625, 0.615], [0.07, 0.415, 0.405], [0.24, 0.335, 0.325], [0.42, 0.25, 0.245], [0.58, 0.18, 0.18], [0.72, 0.13, 0.13], [0.83, 0.095, 0.095], [0.9, 0.06, 0.06], [0.925, 0.012, 0.012]], { seg: 14 }), (v) => {
  const r = Math.hypot(v.x, v.z); if (v.y < 0.06 && r > 0.45) v.y -= 0.16 * v.x * v.x; if (v.y <= 0.24) return;
  let cx = 0, cy = 0.24, a = 0; const n = 12, d = (v.y - 0.24) / n; for (let i = 0; i < n; i++) { a = 1.75 * Math.pow((i + 0.5) * d / 0.67, 1.6); cx += Math.sin(a) * d; cy += Math.cos(a) * d; } a = 1.75 * Math.pow(n * d / 0.67, 1.6); // walk up the bent middle line
  const c = Math.cos(TURN), s = Math.sin(TURN), side = v.x * c - v.z * s, q = v.x * s + v.z * c, out = cx + side * Math.cos(a); v.set(out * c + q * s, cy - side * Math.sin(a), q * c - out * s);
});
export default {
  garments: {
    top: { // one plain bell from the neck to just above the shoes, with wide sleeves
      robe: garment('Robe', [PURPLE], (P, [c], b) => {
        put(P, K.shadeBelow(K.loft(wide([[-0.235, 0.33, 0.33], [-0.21, 0.405, 0.395], [-0.05, 0.365, 0.35], [0.12, 0.305, 0.29], [0.28, 0.215, 0.205], [0.42, 0.09, 0.09]], b), { seg: 14 }), -0.24, 0.12, 0.8), c, P.J.spine);
        const D = P.D, L = D.a1 + D.a2; P.each((k) => put(P, K.loft([[-L + 0.03, 0.06, 0.06], [-L - 0.005, 0.118, 0.122], [-L * 0.5, 0.092, 0.096], [0.02, 0.082, 0.086], [0.075, 0.03, 0.03]], { seg: 9 }), c, P.J['arm' + k], { bones: [P.J['arm' + k], P.J['fore' + k]], ys: [0, -D.a1], blend: 0.045 }));
      }, { over: 2 }),
    },
    hat: { pointy: garment('Pointy hat', [PURPLE], (P, [c]) => put(P, pointy(), c, hatAt(P)), { hides: ['top', 'fringe'] }) },
  },
  hair: { // hair to the nape, and one smooth beard that runs from ear to ear below the smile
    roundbeard(P, c, H) {
      put(P, K.loft([[-0.35, 0.13, 0.08, -0.17], [-0.24, 0.34, 0.23, -0.14], [-0.02, 0.4, 0.31, -0.11], [0.16, 0.34, 0.27, -0.06]].map((q) => q.map((x) => x * k0)), { seg: 12 }), c, H);
      put(P, K.lumpy(K.ball(0.37, 0.19, 0.29, 13), (v) => { v.y += 0.7 * v.x * v.x + 4 * Math.pow(v.x, 4); }), c, H, { p: V3(0, -0.375, 0.12), recv: false });
    },
  },
  heads: { elder: { skin: '#ffcfa2', nose: '#f79a80', noseR: 0.075, hair: 'roundbeard', hairC: '#fffaf0', cheek: '#ff9f8c' } },
  outfits: { elder: { hat: ['pointy', PURPLE], top: ['robe', PURPLE], bottom: ['shorts', '#4b3a86'], shoes: ['boots', '#8a4b22'] } },
};
