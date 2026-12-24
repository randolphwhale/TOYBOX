// What every garment in the wardrobe is made with: k0 is Lad's head scale, B his body width.
import * as K from '../kit.js';
export const { V3 } = K, INK = '#22182a', k0 = 1.081, B = 0.86;
// A garment: garment('Straw hat', ['#f3cd62', '#e5463c'], (P, [straw, band], build) => { ...shapes... }, { hides: ['fringe'] }).
//   label   the plain name a clothing menu shows.
//   colours its own colours, main one first. An outfit may give one colour (the main) or a list; the rest keep these.
//   hides   for hats: which hair would poke through, any of 'top', 'fringe', 'sides'. Hair styles leave those parts out.
//   leaves  what a garment leaves bare that others in its slot cover: 'legs' for a skirt, 'arms' for armour or a vest. Skin or what is worn under
//           it shows there. A garment is only itself: no trousers under a skirt, no shirt under armour (dev/qa/successor/lass.test.mjs checks it).
//   over    for tops: 1 is worn over the trousers, 2 also hangs past the hips. Left out, it is tucked in and a bib goes over it.
// The key it is listed under describes the garment, not who wears it, and never changes: saved outfits store it.
// Attach shapes only through put, sleeves, legs and hatAt, so the game can fit the same garment to its own Lad.
export const garment = (label, colours, fn, { hides = [], over = 0, leaves = [] } = {}) => Object.assign((P, c, b = 1) => { const l = Array.isArray(c) ? c : [c]; return fn(P, colours.map((d, i) => l[i] || d), b); }, { label, colours, hides, over, leaves });
// What goes with what: whoever dresses someone calls this first, with the garments they are about to put on. A bottom asks P.over, and leaves
// out its bib and straps under a loose top; a collar asks P.scarf, and stays off under a scarf. Tights ask P.trousers, and stay off under them.
export const together = (P, { top, neck, bottom }) => { P.over = top?.over || 0; P.scarf = !!neck; P.trousers = !!bottom && !bottom.leaves.includes('legs'); };
export const put = (P, g, c, parent, o = {}) => P.add(g, typeof c === 'string' ? K.mat(c) : c, parent, o);
export const wide = (rows, b) => rows.map(([y, x, z, cz = 0]) => [y, x * B * b, z * B * b, cz]);

export const sleeves = (P, c, r = 1) => P.each((k) => { const D = P.D, L = D.a1 + D.a2; put(P, K.loft([[-L, 0.066 * r, 0.068 * r], [-L * 0.5, 0.074 * r, 0.077 * r], [0.02, 0.08, 0.084], [0.075, 0.03, 0.03]], { seg: 7, rings: 4 }), c, P.J['arm' + k], { bones: [P.J['arm' + k], P.J['fore' + k]], ys: [0, -D.a1], blend: 0.045 }); });
export const legs = (P, c) => P.each((k) => { const L = P.D.hip - P.D.ankle; put(P, K.loft([[-L - 0.02, 0.086, 0.086], [-L * 0.5, 0.094, 0.096], [0.03, 0.092, 0.092]], { seg: 7, rings: 3 }), c, P.J['leg' + k], { bones: [P.J['leg' + k], P.J['shin' + k]], ys: [0, -P.D.t1] }); });
export const bareArms = (P, skin) => P.each((k) => { const D = P.D, L = D.a1 + D.a2; put(P, K.loft([[-L - 0.02, 0.054, 0.056], [-L * 0.5, 0.06, 0.063], [0, 0.065, 0.068]], { seg: 7, rings: 4 }), skin, P.J['arm' + k], { bones: [P.J['arm' + k], P.J['fore' + k]], ys: [0, -D.a1], blend: 0.045 }); put(P, K.ball(0.068, 0.066, 0.07, 7), skin, P.J['arm' + k], { bones: [P.J['arm' + k], P.J['fore' + k]], ys: [0, -D.a1] }); }); // with round shoulders
export const bareNeck = (P, skin) => put(P, K.loft([[0.33, 0.1, 0.1], [0.46, 0.085, 0.085]], { seg: 10, rings: 1 }), skin, P.J.spine);
// What everyone has on under their clothes, the same plain black vest and shorts for all. It is not in any menu: it shows wherever nothing covers it.
const UNDER = '#2b2b36';
export const BASE = {
  vest(P, skin, b = 1) {
    put(P, K.loft(wide([[-0.03, 0.262, 0.244], [0.03, 0.29, 0.27], [0.17, 0.262, 0.243], [0.3, 0.206, 0.19], [0.36, 0.155, 0.15]], b), { seg: 14, rings: 6 }), UNDER, P.J.spine); bareNeck(P, skin); bareArms(P, skin);
  },
  shorts(P, skin, b = 1) {
    const L = P.D.hip - P.D.ankle; put(P, K.loft(wide([[-0.13, 0.08, 0.08], [-0.115, 0.185, 0.175], [-0.03, 0.28, 0.26], [0.03, 0.268, 0.248]], b), { seg: 12, rings: 3 }), UNDER, P.J.hips);
    P.each((k) => { const o = { bones: [P.J['leg' + k], P.J['shin' + k]], ys: [0, -P.D.t1] }; put(P, K.loft([[-L - 0.02, 0.07, 0.07], [-L * 0.5, 0.078, 0.08], [0.03, 0.08, 0.08]], { seg: 7, rings: 3 }), skin, P.J['leg' + k], o); put(P, K.loft([[-L * 0.56, 0.093, 0.095], [0.03, 0.09, 0.09]], { seg: 8, rings: 2 }), UNDER, P.J['leg' + k], o); });
  },
};
export const hatAt = (P) => P.G.hat;
