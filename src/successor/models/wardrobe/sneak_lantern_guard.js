// The night watchman's clothes, hair and head. people.js adds them to the shared wardrobe, so anyone can wear them.
import * as K from '../kit.js';
import { V3, k0, put, wide, sleeves, hatAt, garment } from './parts.js';
// white hair and a plump two-lobed moustache; `w` is its reach to each side (0 for none)
const watch = (w) => (P, c, H) => {
  put(P, K.loft([[-0.2, 0.17, 0.12, -0.16], [-0.1, 0.33, 0.24, -0.13], [0.08, 0.375, 0.29, -0.1], [0.17, 0.32, 0.26, -0.06]].map((q) => q.map((x) => x * k0)), { seg: 10, rings: 3 }), c, H);
  if (w) for (const s of [-1, 1]) put(P, K.ball(w * 0.58, 0.047 + w * 0.05, 0.06, 7), c, H, { p: V3(s * w * 0.46, -0.113 - w * 0.04, 0.4 - w * 0.22), r: [0, s * (0.25 + w * 0.6), s * -0.16], recv: false });
};
const head = (hair) => ({ skin: '#f6b88c', nose: '#ee8a6c', noseR: 0.075, hair, hairC: '#fff4e2', cheek: '#f08d78' });
const wear = { hat: ['helmet', '#8f9db5'], top: ['longcoat', '#3a62d8'], bottom: ['shorts', '#2b3570'], shoes: ['boots', '#3a3550'] };
export default {
  garments: {
    top: { // one long plain coat; the collar is the top of the same shape
      longcoat: garment('Long coat', ['#3a62d8'], (P, [c], b) => { put(P, K.loft([...wide([[-0.19, 0.29, 0.285], [-0.155, 0.345, 0.335], [0, 0.345, 0.33], [0.16, 0.3, 0.285], [0.29, 0.215, 0.205]], b), [0.36, 0.165, 0.16], [0.42, 0.21, 0.2], [0.455, 0.18, 0.17]], { seg: 13, rings: 7 }), c, P.J.spine); sleeves(P, c, 1.14); }, { over: 2 }),
    },
    hat: { // round helmet with a soft brim, and a red knob
      helmet: garment('Watch helmet', ['#8f9db5', '#ee3f45'], (P, [c, knob]) => { put(P, K.merge([K.tint(K.loft([[-0.02, 0.38, 0.37], [-0.045, 0.5, 0.49], [0.01, 0.515, 0.505], [0.07, 0.425, 0.415], [0.2, 0.4, 0.39], [0.33, 0.29, 0.285], [0.4, 0.07, 0.07]], { seg: 14, rings: 6 }), () => c), K.tint(K.place(K.ball(0.09, 0.09, 0.09, 8), { p: [0, 0.45, 0] }), () => knob)]), K.mat('#ffffff', { vertexColors: true }), hatAt(P)); }, { hides: ['top', 'fringe'] }),
    },
  },
  hair: { watchS: watch(0), watch: watch(0.2), watchL: watch(0.25), watchXL: watch(0.31) },
  heads: { guardS: head('watchS'), guard: head('watch'), guardL: head('watchL'), guardXL: head('watchXL') },
  outfits: { guard: wear },
};
