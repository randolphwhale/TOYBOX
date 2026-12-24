// The Card Duelist's clothes, bun and head. people.js adds them to the shared wardrobe, so anyone can wear them.
import * as K from '../kit.js';
import { V3, k0, put, wide, sleeves, stockings, garment } from './parts.js';
const { TAU, mix, sstep } = K, PURPLE = '#9a5fe6', GREEN = '#3f9a4a';
const two = K.mat('#ffffff', { vertexColors: true });
// one smooth cap of hair: high over the forehead, low at the nape, with the edge tucked in. Head space
const at = (a, th, k) => V3(Math.sin(a) * Math.sin(th) * 0.447 * k, 0.012 + Math.cos(th) * 0.4 * k, -0.02 + Math.cos(a) * Math.sin(th) * 0.418 * k);
const lim = (a) => mix(0.86, 2.05, sstep(0.3, 1.8, Math.abs(a))), RINGS = 4;
const cap = (seg = 16) => K.skinGrid(seg, RINGS + 1, (u, v) => { let a = u * TAU; if (a > Math.PI) a -= TAU; const j = Math.round(v * (RINGS + 1)); return j <= RINGS ? at(a, Math.max(0.001, lim(a) * j / RINGS), 1) : at(a, lim(a) - 0.02, 0.86); });
const FLOWER = '#ffd23f';
const flower = () => K.loft([[-0.03, 0.1, 0.1], [0.035, 0.085, 0.085]], { seg: 20, rings: 1, capA: false, f: (u) => 0.8 + 0.3 * Math.abs(Math.cos(u * TAU * 2.5)) });
export default {
  garments: {
    top: { // one plain woolly shape: round shoulders, a soft rolled neck, a hem that hugs the hips
      cardigan: garment('Cardigan', [PURPLE], (P, [c], b) => {
        put(P, K.shadeBelow(K.loft([...wide([[-0.05, 0.305, 0.29], [-0.015, 0.34, 0.325], [0.08, 0.342, 0.327], [0.2, 0.295, 0.28], [0.31, 0.22, 0.21]], b), [0.36, 0.17, 0.165], [0.4, 0.2, 0.195], [0.44, 0.15, 0.145]], { seg: 13, rings: 6 }), -0.1, 0.12, 0.84), c, P.J.spine); sleeves(P, c, 1.2);
      }, { over: 1 }),
    },
    bottom: { // a plain bell
      skirt: garment('Skirt', [GREEN], (P, [c], b) => { put(P, K.loft(wide(P.over > 1 ? [[-0.215, 0.27, 0.26], [-0.21, 0.375, 0.36], [-0.165, 0.31, 0.3], [-0.05, 0.29, 0.275], [0.02, 0.25, 0.235]] : [[-0.185, 0.27, 0.26], [-0.18, 0.385, 0.37], [-0.08, 0.335, 0.32], [0.035, 0.284, 0.266]], b), { seg: 13, rings: 3 }), c, P.J.hips); }, { leaves: ['legs'] }),
    },
    legs: { // socks and tights: worn under a skirt, out of sight under trousers
      tights: garment('Tights', ['#f3ead8'], (P, [c]) => { if (!P.trousers) stockings(P, c); }),
    },
    face: { // two fat rims that meet over the nose; no lenses, so the eyes stay clear
      roundglasses: garment('Round glasses', ['#5b3192'], (P, [c]) => {
        const rim = K.place(K.ring(0, 0.125, 0.13, 0.026, 0.024, { n: 12, rings: 14, seg: 4 }), { r: [Math.PI / 2, 0, 0] });
        const side = [K.place(rim, { r: [-0.06, 0.42, 0], p: [0.155, 0.036, 0.385] }), K.tube([V3(0.265, 0.045, 0.33), V3(0.375, 0.05, 0.2), V3(0.43, 0.045, 0.02)], 0.026, 0.02, { seg: 4, rings: 3 })];
        put(P, K.merge([...side, ...side.map(K.mirrorX)]), c, P.G.H, { recv: false });
      }),
    },
  },
  hair: { // combed back into one big round bun, with a flower at its foot. The bun has its own joint, P.G.bun
    bun(P, c, H, hide) {
      if (hide.has('top')) return put(P, K.loft([[-0.2, 0.17, 0.12, -0.16], [-0.1, 0.33, 0.24, -0.13], [0.08, 0.385, 0.3, -0.1], [0.2, 0.33, 0.28, -0.05]].map((q) => q.map((x) => x * k0)), { seg: 12, rings: 4 }), c, H);
      const head = new K.THREE.Bone(), bun = P.G.bun = new K.THREE.Bone(); bun.position.set(0, 0.36, -0.1); H.add(head, bun);
      return put(P, K.merge([K.tint(cap(), () => c), K.tint(K.place(K.ball(0.235, 0.205, 0.225, 11), { p: [0, 0.525, -0.11] }), () => c), K.tint(K.place(flower(), { r: [0.626, 0, -0.644], p: [0.263, 0.249, 0.159] }), () => FLOWER)]), two, H, { bones: [bun, head], ys: [0, 0.36], blend: 0.05 });
    },
  },
  heads: { nan: { skin: '#ffd0a8', nose: '#f79a80', noseR: 0.06, hair: 'bun', hairC: '#dcdce6', cheek: '#ff9a90' } },
  outfits: { nan: { top: ['cardigan', PURPLE], bottom: ['skirt', GREEN], legs: ['tights', '#f3ead8'], shoes: ['boots', '#5b3192'], face: ['roundglasses', '#5b3192'] } },
};
