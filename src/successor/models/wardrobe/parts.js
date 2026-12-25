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
// Briefs over a loft of the hips (rows bottom to top, as for K.loft): one thin layer, its waistband dipping a little in front and behind, and leg
// openings cut high over the hips that sweep down in a smooth curve to a narrow middle in front and behind, and close under her. Returns the
// shape for the layer only. side: how high the openings come at the sides, as a share of the way from the bottom of the hips (-cap) up to the
// waistband; top: the waistband (1: the top of the hips); dip: how far it dips in front, as a share of the band at the sides; gus: how wide the middle is; off: out from the skin
export function briefs(rows, { seg = 48, rings = 9, side = 0.74, off = 1.03, cap = 0.3, top = 1, dip = 0.4, gus = 0.05, lap = 0.45 } = {}) {
  const n = rows.length - 1, at = (t) => { const x = Math.max(0, Math.min(1, t)) * n, i = Math.min(n - 1, Math.floor(x)), u = x - i, r = (q) => rows[Math.max(0, Math.min(n, q))]; return [0, 1, 2].map((k) => K.cr(r(i - 1)[k], r(i)[k], r(i + 1)[k], r(i + 2)[k], u)); };
  const Y = (t) => t < 0 ? at(0)[0] + 0.014 * t / cap : at(t)[0], T = (y) => { let a = -cap, b = 1; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (Y(m) < y) a = m; else b = m; } return (a + b) / 2; }; // height on the hips, and back
  const yTop = Y(top), yLow = Y(-cap), ySide = yLow + (yTop - yLow) * side;
  return K.skinGrid(seg, rings, (u, v) => {
    const a = u * Math.PI * 2, c = Math.cos(a) ** 2, g = Math.max(0, (1 - c - gus) / (1 - gus)), s = g * g * (3 - 2 * g) * 0.35 + g ** 0.8 * 0.65, hi = yTop - dip * (yTop - ySide) * c, lo = yLow + (ySide - yLow) * s; // s: 0 across a narrow middle in front and behind (gus), 1 at the sides, rounded there
    const t = T(hi + (lo - hi) * v), [y, rx, rz] = at(t), k = (t < 0 ? 1 + t / cap : 1) * off * (1 + 0.07 * Math.min(1, 1 - t) + lap * (1 - s) * Math.max(0, Math.min(1, (0.4 - t) / 0.4)) * Math.max(0, Math.min(1, (t + cap) / (cap * 0.6)))); // lap: down between the thighs it stands a little out, over them
    return K.V3(-Math.sin(a) * rx * k, y + (t < 0 ? 0.014 * t / cap : 0), -Math.cos(a) * rz * k);
  }, { capA: false, capB: false });
}
export const BASE = {
  body(P, skin, b = 1) { put(P, K.loft(wide([[-0.03, 0.24, 0.222], [0.03, 0.262, 0.242], [0.17, 0.258, 0.239], [0.3, 0.203, 0.187], [0.36, 0.153, 0.148]], b), { seg: 14, rings: 13 }), skin, P.J.spine); bareNeck(P, skin); bareArms(P, skin); },
  top(P, b = 1) { // a band round her bust, its top edge curving with it, and across the back one slim strap along the bottom edge, leaving the back bare
    const S = [[-0.03, 0.258, 0.24], [0.03, 0.286, 0.266], [0.17, 0.258, 0.239], [0.3, 0.203, 0.187], [0.36, 0.153, 0.148]]; // the body under it (BASE.body), smooth as its loft is
    const at = (v) => { const x = v * 4, i = Math.min(3, Math.floor(x)), t = x - i, r = (q) => S[Math.max(0, Math.min(4, q))]; return [0, 1, 2].map((k) => K.cr(r(i - 1)[k], r(i)[k], r(i + 1)[k], r(i + 2)[k], t)); };
    const prof = Array.from({ length: 201 }, (_, n) => at(n / 200)), body = (y) => { let n = 1; while (n < 200 && prof[n][0] < y) n++; const [p, q] = [prof[n - 1], prof[n]], t = (y - p[0]) / (q[0] - p[0]); return [p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; };
    const N = 9, rows = [[0, -0.01], ...Array.from({ length: N }, (_, n) => [n / (N - 1), 0.011 + 0.003 * Math.sin(n / (N - 1) * Math.PI)]), [1, -0.01]];
    put(P, K.skinGrid(64, rows.length - 1, (u, v) => { // u = 0 is the middle of her back
      const a = u * Math.PI * 2, c = -Math.cos(a), f = Math.min(1, Math.max(0, (0.5 + c / 2 - 0.2) / 0.74)), k = f * f * (3 - 2 * f), [t, off] = rows[Math.round(v * (rows.length - 1))];
      const fr = Math.abs(Math.atan2(Math.sin(a), c)), q = Math.min(1, Math.max(0, (fr - 0.4) / 1.95)), lo = 0.158, hi = lo + 0.034 + 0.1 * (1 - q * q * (3 - 2 * q)) - 0.045 * Math.max(0, 1 - fr / 0.4) ** 1.7, y = lo + (hi - lo) * t, [rx, rz] = body(y); // in front its top edge is two rounded curves over her bust, meeting in a dip in the middle (fr: the angle from the middle in front), and it falls evenly along her sides to the strap across her back
      return V3(-Math.sin(a) * (rx * B * b + off), y, c * (rz * B * b + off));
    }, { capA: false, capB: false }), UNDER, P.J.spine);
  },
  briefs(P, skin, b = 1) { // hers: hips, thighs, and black briefs over them (briefs above)
    const L = P.D.hip - P.D.ankle, hips = wide([[-0.13, 0.08, 0.08], [-0.115, 0.185, 0.175], [-0.03, 0.28, 0.26], [0.03, 0.268, 0.248]], b);
    put(P, K.loft(hips, { seg: 16, rings: 6 }), skin, P.J.hips); put(P, briefs(hips), UNDER, P.J.hips);
    P.each((k) => put(P, K.loft([[-L - 0.02, 0.07, 0.07], [-L * 0.5, 0.076, 0.078], [-L * 0.2, 0.072, 0.073], [0.03, 0.036, 0.036]], { seg: 16, rings: 5 }), skin, P.J['leg' + k], { bones: [P.J['leg' + k], P.J['shin' + k]], ys: [0, -P.D.t1] }));
  },
  shorts(P, skin, b = 1, legs = 0.56) { // legs: how far down the thigh they come
    const L = P.D.hip - P.D.ankle; put(P, K.loft(wide([[-0.13, 0.08, 0.08], [-0.115, 0.185, 0.175], [-0.03, 0.28, 0.26], [0.03, 0.268, 0.248]], b), { seg: 12, rings: 3 }), UNDER, P.J.hips);
    P.each((k) => { const o = { bones: [P.J['leg' + k], P.J['shin' + k]], ys: [0, -P.D.t1] }; put(P, K.loft([[-L - 0.02, 0.07, 0.07], [-L * 0.5, 0.076, 0.078], [0.03, 0.074, 0.074]], { seg: 7, rings: 3 }), skin, P.J['leg' + k], o); put(P, K.loft([[-L * legs, 0.093, 0.095], [0.03, 0.09, 0.09]], { seg: 8, rings: 2 }), UNDER, P.J['leg' + k], o); });
  },
};
export const hatAt = (P) => P.G.hat;
