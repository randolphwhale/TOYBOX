// The farmer's own hair and dungarees. people.js adds them to the shared wardrobe, so anyone can wear them.
import * as K from '../kit.js';
import { V3, B, put, wide, legs, hatAt, garment } from './parts.js';
const { TAU, mix, sstep } = K;
// the shirt's half width at height y (spine space), so the bib lies on it
const BODY = [[-0.04, 0.29], [0.03, 0.31], [0.17, 0.277], [0.31, 0.206]];
const bodyR = (y) => { let i = 0; while (i < BODY.length - 2 && y > BODY[i + 1][0]) i++; const [a, p] = BODY[i], [c, q] = BODY[i + 1]; return mix(p, q, (y - a) / (c - a)); };
export default {
  garments: {
    hat: { // one surface from under the brim to the crown; the brim lifts over the eyes and dips at the sides
      floppystraw: garment('Floppy straw hat', ['#f3cd62', '#e5463c'], (P, [c, band]) => {
        const S = [[0.02, 0.37], [-0.02, 0.7], [0.015, 0.72], [0.045, 0.41], [0.2, 0.37], [0.315, 0.215]];
        const hat = K.skinGrid(18, 5, (u, v) => { const a = (u - 0.5) * TAU, [y, r] = S[Math.round(v * 5)], k = sstep(0.4, 0.72, r); return V3(Math.sin(a) * r, y + k * (0.05 * Math.cos(a) - 0.07 * Math.sin(a) ** 2), Math.cos(a) * r * 0.975); }, { capA: true, capB: true });
        const ribbon = K.loft([[0.04, 0.422, 0.412], [0.125, 0.405, 0.395]], { seg: 18, capA: false, capB: false });
        put(P, K.merge([K.tint(hat, () => c), K.tint(ribbon, () => band)]), K.mat('#ffffff', { vertexColors: true }), hatAt(P));
      }, { hides: ['top'] }),
    },
    bottom: { // one smooth shell: a wide bib in front, lower at the sides, two broad straps
      bibdungarees: garment('Bib dungarees', ['#3f7be0'], (P, [c], b) => {
        if (P.over) { put(P, K.loft(wide([[-0.13, 0.08, 0.08], [-0.115, 0.19, 0.18], [-0.03, 0.29, 0.27], [0.03, 0.275, 0.255]], b), { seg: 12, rings: 3 }), c, P.J.hips); legs(P, c); return; } // the bib is under his top
        const row = [(a) => [-0.15, 0.09], (a) => [-0.128, 0.2], (a) => [-0.04, 0.312], (a) => [0.045, 0.332], (a) => { const y = mix(mix(0.1, 0.17, sstep(0.3, 0.9, -Math.cos(a))), 0.25, sstep(0.45, 0.8, Math.cos(a))); return [y, bodyR(y) + 0.024]; }, (a) => { const y = row[4](a)[0]; return [y + 0.004, bodyR(y) - 0.02]; }];
        const shell = K.skinGrid(12, 5, (u, v) => { const a = (u - 0.5) * TAU, [y, r] = row[Math.round(v * 5)](a); return V3(Math.sin(a) * r * B * b, y, Math.cos(a) * r * 0.93 * B * b); }, { capA: true });
        const straps = [-1, 1].map((s) => K.tube([V3(s * 0.112 * b, 0.17, 0.165 * b), V3(s * 0.12 * b, 0.285, 0.18 * b), V3(s * 0.115, 0.375, 0.02), V3(s * 0.12 * b, 0.28, -0.175 * b), V3(s * 0.11 * b, 0.1, -0.21 * b)], 0.045, 0.022, { seg: 4, rings: 4, up: V3(1, 0, 0) }));
        put(P, K.shadeBelow(K.merge([shell, ...straps]), -0.16, 0.0, 0.82), c, P.J.spine, { bones: [P.J.spine, P.J.hips], ys: [0, -0.03], blend: 0.05 });
        P.each((k) => { const L = P.D.hip - P.D.ankle; put(P, K.loft([[-L - 0.02, 0.088, 0.088], [-L * 0.5, 0.096, 0.098], [0.03, 0.092, 0.092]], { seg: 7, rings: 2, capA: false, capB: false }), c, P.J['leg' + k], { bones: [P.J['leg' + k], P.J['shin' + k]], ys: [0, -P.D.t1] }); });
      }),
    },
  },
  hair: { // a smooth cap of hair, parted over the forehead, and one fat plait over the shoulder. It fits under every hat
    fatplait(P, c, H) {
      const at = (a, y, o) => { const r = Math.sqrt(Math.max(0, 1 - (y / 0.37) ** 2)); return V3(Math.sin(a) * (0.4 * r + o), y, Math.cos(a) * (0.37 * r + o)); };
      const low = (a) => mix(mix(-0.24, 0.0, sstep(-0.45, 0.25, Math.cos(a))), 0.2, sstep(0.3, 0.75, Math.cos(a)));
      const cap = K.skinGrid(14, 3, (u, v) => { const a = (u - 0.5) * TAU, j = Math.round(v * 3), l = low(a); return j === 0 ? at(a, l, -0.03) : at(a, mix(l, 0.36, [0, 0.03, 0.42, 0.86][j]), 0.03 + 0.03 * sstep(0.4, -0.3, Math.cos(a))); }, { capB: true });
      const W = [0.06, 0.102, 0.06, 0.098, 0.055, 0.084, 0.03], w = (v) => W[Math.round(v * 6)];
      const plait = K.tube([V3(0.35, -0.06, -0.04), V3(0.42, -0.2, 0.08), V3(0.38, -0.38, 0.19), V3(0.33, -0.58, 0.22)], w, w, { seg: 6, rings: 6, up: V3(1, 0, 0) });
      put(P, K.merge([cap, plait]), c, H);
    },
  },
  heads: { farmer: { skin: '#e9a873', nose: '#d9835c', noseR: 0.055, hair: 'fatplait', hairC: '#b5532a', cheek: '#e87f66' } },
  outfits: { farmer: { hat: ['floppystraw', '#f3cd62'], neck: ['kerchief', '#e5463c'], top: ['sweater', '#ffd23f'], bottom: ['bibdungarees', '#3f7be0'], shoes: ['boots', '#3f8a4c'] } },
};
