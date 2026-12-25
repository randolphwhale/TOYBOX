// The plainest clothes: what anyone stands in when nothing else is worn. A short-sleeved vest, bare arms and bare feet.
import * as K from '../kit.js';
import { garment, put, wide } from './parts.js';
const SKIN = '#ffcf9e';
export default {
  garments: {
    top: { tee: garment('T-shirt', ['#fffaf0', SKIN], (P, [c, skin], b) => {
      put(P, K.loft(wide([[-0.015, 0.27, 0.25], [0.03, 0.308, 0.286], [0.17, 0.27, 0.25], [0.3, 0.21, 0.194], [0.375, 0.15, 0.145]], b), { seg: 14, rings: 6 }), c, P.J.spine);
      put(P, K.loft([[0.33, 0.1, 0.1], [0.46, 0.085, 0.085]], { seg: 10, rings: 1 }), skin, P.J.spine);
      P.each((k) => { const D = P.D, L = D.a1 + D.a2, bend = { bones: [P.J['arm' + k], P.J['fore' + k]], ys: [0, -D.a1], blend: 0.045 };
        put(P, K.loft([[-L - 0.02, 0.054, 0.056], [-L * 0.5, 0.06, 0.063], [0, 0.065, 0.068]], { seg: 7, rings: 4 }), skin, P.J['arm' + k], bend);
        put(P, K.loft([[-L * 0.5, 0.09, 0.094], [-L * 0.2, 0.09, 0.094], [0.03, 0.082, 0.086], [0.075, 0.03, 0.03]], { seg: 8, rings: 3 }), c, P.J['arm' + k], bend); });
    }) },
    shoes: { barefoot: garment('Bare feet', [SKIN], (P, [c]) => { const a = P.D.ankle, w = 0.115; P.each((k) => put(P, K.loft([[-a, w * 0.95, w * 1.4, 0.05], [-a * 0.7, w * 1.04, w * 1.5, 0.054], [-a * 0.38, w * 0.88, w * 1.15, 0.03], [-a * 0.12, w * 0.62, w * 0.64, 0.002], [a * 0.5, w * 0.55, w * 0.55, 0]], { seg: 10, rings: 5 }), c, P.J['foot' + k])); }) },
  },
  outfits: { plain: { top: ['tee', '#fffaf0'], bottom: ['shorts', '#3a4db0'], shoes: ['barefoot'] } },
};
