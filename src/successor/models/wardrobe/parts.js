// What every garment in the wardrobe is made with: k0 is Lad's head scale, B his body width.
import * as K from '../kit.js';
export const { V3 } = K, INK = '#22182a', k0 = 1.081, B = 0.86;
// A garment: garment('Straw hat', ['#f3cd62', '#e5463c'], (P, [straw, band], build) => { ...shapes... }, { hides: ['fringe'] }).
//   label   the plain name a clothing menu shows.
//   colours its own colours, main one first. An outfit may give one colour (the main) or a list; the rest keep these.
//   hides   for hats: which hair would poke through, any of 'top', 'fringe', 'sides'. Hair styles leave those parts out.
//   leaves  what a garment leaves bare although others in its slot cover it: 'legs' (a skirt), 'arms' (armour, a waistcoat), 'body' (bare shoulders,
//           a bare middle, an open front; arms too). The body and what is always worn underneath (BASE) are seen there.
//           A garment is only itself: no trousers under a skirt, no shirt under armour (dev/qa/successor/lass.test.mjs checks it).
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
export const stockings = (P, c) => P.each((k) => { const L = P.D.hip - P.D.ankle; put(P, K.loft([[-L - 0.02, 0.084, 0.084], [-L * 0.62, 0.085, 0.087], [-L * 0.52, 0.07, 0.07], [-L * 0.48, 0.05, 0.05]], { seg: 8, rings: 3 }), c, P.J['leg' + k], { bones: [P.J['leg' + k], P.J['shin' + k]], ys: [0, -P.D.t1] }); }); // up to the hem of the black shorts, which are always over them
export const bareArms = (P, skin) => P.each((k) => { const D = P.D, L = D.a1 + D.a2; put(P, K.loft([[-L - 0.02, 0.054, 0.056], [-L * 0.5, 0.06, 0.063], [0, 0.065, 0.068]], { seg: 7, rings: 4 }), skin, P.J['arm' + k], { bones: [P.J['arm' + k], P.J['fore' + k]], ys: [0, -D.a1], blend: 0.045 }); put(P, K.ball(0.068, 0.066, 0.07, 7), skin, P.J['arm' + k], { bones: [P.J['arm' + k], P.J['fore' + k]], ys: [0, -D.a1] }); }); // with round shoulders
export const bareNeck = (P, skin) => put(P, K.loft([[0.33, 0.1, 0.1], [0.46, 0.085, 0.085]], { seg: 10, rings: 1 }), skin, P.J.spine);
// The body, and what is always on it under all clothes: plain black shorts for both, and a plain black sports top without straps for Lass. Garments go over it. Not
// in any menu.
const UNDER = '#2b2b36';
// Briefs over a loft of the hips (rows bottom to top, as for K.loft): a plain layer that covers the hips all round, and under her as well, with no
// legs to it, so that nothing shows under a skirt. Returns the shape for the layer only.
export function briefs(rows, { seg = 36, rings = 9, side = 0.18, off = 1.03, cap = 0.3, top = 1 } = {}) {
  const n = rows.length - 1, at = (t) => { const x = Math.max(0, Math.min(1, t)) * n, i = Math.min(n - 1, Math.floor(x)), u = x - i, r = (q) => rows[Math.max(0, Math.min(n, q))]; return [0, 1, 2].map((k) => K.cr(r(i - 1)[k], r(i)[k], r(i + 1)[k], r(i + 2)[k], u)); };
  return K.skinGrid(seg, rings, (u, v) => {
    const a = u * Math.PI * 2, c = Math.abs(Math.cos(a)), end = side + (-cap - side) * c ** 1.25, t = top - (top - end) * v; // from the waistband down to the edge of the opening
    const [y, rx, rz] = at(t), k = (t < 0 ? 1 + t / cap : 1) * off * (1 + 0.07 * Math.min(1, 1 - t)); return K.V3(-Math.sin(a) * rx * k, y + (t < 0 ? 0.014 * t / cap : 0), -Math.cos(a) * rz * k);
  }, { capA: false, capB: false });
}
export const BASE = {
  body(P, skin, b = 1) { put(P, K.loft(wide([[-0.03, 0.24, 0.222], [0.03, 0.262, 0.242], [0.17, 0.258, 0.239], [0.3, 0.203, 0.187], [0.36, 0.153, 0.148]], b), { seg: 14, rings: 13 }), skin, P.J.spine); bareNeck(P, skin); bareArms(P, skin); },
  top(P, b = 1) { // deep in front, tapering under the arms to one slim strap across the back, close to the body, with its edges turned in
    const chest = (y) => { const at = [[0.03, 0.286, 0.266], [0.17, 0.258, 0.239], [0.3, 0.203, 0.187], [0.36, 0.153, 0.148]], i = y < 0.17 ? 0 : y < 0.3 ? 1 : 2, [a, c] = [at[i], at[i + 1]], t = (y - a[0]) / (c[0] - a[0]); return [a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t]; };
    const rows = [[0, -0.012], [0, 0.007], [0.12, 0.011], [0.37, 0.012], [0.63, 0.012], [0.88, 0.011], [1, 0.007], [1, -0.012]];
    put(P, K.skinGrid(28, rows.length - 1, (u, v) => { // u = 0 is the middle of her back
      const a = u * Math.PI * 2, f = Math.min(1, Math.max(0, (0.5 - Math.cos(a) / 2 - 0.2) / 0.65)), k = f * f * (3 - 2 * f), [t, off] = rows[Math.round(v * (rows.length - 1))], lo = 0.194 - 0.084 * k, hi = 0.24 + 0.082 * k, y = lo + (hi - lo) * t, [rx, rz] = chest(y);
      return V3(-Math.sin(a) * (rx * B * b + off), y, -Math.cos(a) * (rz * B * b + off));
    }, { capA: false, capB: false }), UNDER, P.J.spine);
  },
  shorts(P, skin, b = 1, legs = 0.56) { // legs: how far down the thigh they come
    const L = P.D.hip - P.D.ankle; put(P, K.loft(wide([[-0.13, 0.08, 0.08], [-0.115, 0.185, 0.175], [-0.03, 0.28, 0.26], [0.03, 0.268, 0.248]], b), { seg: 12, rings: 3 }), UNDER, P.J.hips);
    P.each((k) => { const o = { bones: [P.J['leg' + k], P.J['shin' + k]], ys: [0, -P.D.t1] }; put(P, K.loft([[-L - 0.02, 0.07, 0.07], [-L * 0.5, 0.076, 0.078], [0.03, 0.074, 0.074]], { seg: 7, rings: 3 }), skin, P.J['leg' + k], o); put(P, K.loft([[-L * legs, 0.093, 0.095], [0.03, 0.09, 0.09]], { seg: 8, rings: 2 }), UNDER, P.J['leg' + k], o); });
  },
};
export const hatAt = (P) => P.G.hat;
