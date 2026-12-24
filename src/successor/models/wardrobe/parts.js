// What every garment in the wardrobe is made with: k0 is Pip's head scale, B his body width.
import * as K from '../kit.js';
export const { V3 } = K, INK = '#22182a', k0 = 1.081, B = 0.86;
// A garment: garment('Straw hat', ['#f3cd62', '#e5463c'], (P, [straw, band], build) => { ...shapes... }, { hides: ['fringe'] }).
//   label   the plain name a clothing menu shows.
//   colours its own colours, main one first. An outfit may give one colour (the main) or a list; the rest keep these.
//   hides   for hats: which hair would poke through, any of 'top', 'fringe', 'sides'. Hair styles leave those parts out.
//   over    for tops: 1 is worn over the trousers, 2 also hangs past the hips. Left out, it is tucked in and a bib goes over it.
// The key it is listed under describes the garment, not who wears it, and never changes: saved outfits store it.
// Attach shapes only through put, sleeves, legs and hatAt, so the game can fit the same garment to its own Pip.
export const garment = (label, colours, fn, { hides = [], over = 0 } = {}) => Object.assign((P, c, b = 1) => { const l = Array.isArray(c) ? c : [c]; return fn(P, colours.map((d, i) => l[i] || d), b); }, { label, colours, hides, over });
// What goes with what: whoever dresses someone calls this first, with the garments they are about to put on. A bottom asks P.over, and leaves
// out its bib and straps under a loose top; a collar asks P.scarf, and stays off under a scarf.
export const together = (P, { top, neck }) => { P.over = top?.over || 0; P.scarf = !!neck; };
export const put = (P, g, c, parent, o = {}) => P.add(g, typeof c === 'string' ? K.mat(c) : c, parent, o);
export const wide = (rows, b) => rows.map(([y, x, z, cz = 0]) => [y, x * B * b, z * B * b, cz]);

export const sleeves = (P, c, r = 1) => P.each((k) => { const D = P.D, L = D.a1 + D.a2; put(P, K.loft([[-L, 0.066 * r, 0.068 * r], [-L * 0.5, 0.074 * r, 0.077 * r], [0.02, 0.08, 0.084], [0.075, 0.03, 0.03]], { seg: 7, rings: 4 }), c, P.J['arm' + k], { bones: [P.J['arm' + k], P.J['fore' + k]], ys: [0, -D.a1], blend: 0.045 }); });
export const legs = (P, c) => P.each((k) => { const L = P.D.hip - P.D.ankle; put(P, K.loft([[-L - 0.02, 0.086, 0.086], [-L * 0.5, 0.094, 0.096], [0.03, 0.092, 0.092]], { seg: 7, rings: 3 }), c, P.J['leg' + k], { bones: [P.J['leg' + k], P.J['shin' + k]], ys: [0, -P.D.t1] }); });
export const hatAt = (P) => P.G.hat;
