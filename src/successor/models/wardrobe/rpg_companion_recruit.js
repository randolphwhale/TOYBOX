// The old knight's clothes, beard and head. people.js adds them to the shared wardrobe, so anyone can wear them.
import * as K from '../kit.js';
import { V3, k0, put, wide, sleeves, hatAt, garment } from './parts.js';
const { TAU, mix, sstep, THREE } = K, STEEL = '#9db0d2', DARK = '#3a4266', ORANGE = '#ff7a2b';
// An egg-shaped steel shell: high over the brow, down over the ears to the jaw, low at the nape, with a thick rolled edge. Head space
const at = (a, th, k) => { const c = Math.cos(th), s = Math.sin(th), up = Math.max(0, c); const n = 1 + 0.07 * sstep(1.5, 1.9, th) * sstep(1.2, 1.9, Math.abs(a)); return V3(Math.sin(a) * s * 0.482 * k * n, 0.02 + c * (0.475 + 0.04 * up * up) * k, -0.015 - 0.03 * up * up + Math.cos(a) * s * 0.475 * k * n); };
const lim = (a) => mix(1.14, 2.12, sstep(0.55, 1.3, Math.abs(a))), RINGS = 6;
const shell = (seg = 18) => K.skinGrid(seg, RINGS + 1, (u, v) => { let a = u * TAU; if (a > Math.PI) a -= TAU; const j = Math.round(v * (RINGS + 1)); return j <= RINGS ? at(a, Math.max(0.001, lim(a) * j / RINGS), 1) : at(a, lim(a) - 0.08, 0.8); });
const toHat = (g) => K.place(K.place(g, { p: [0, -0.165 * k0, 0.015] }), { r: [0.17, 0, 0] }); // head space to hat space
const FOOT = V3(0, 0.5, -0.05); // where the plume grows from
const plume = () => { const r = (v) => 0.02 + 0.03 * (1 - v) + 0.085 * Math.pow(Math.sin(Math.PI * Math.pow(v, 1.15)), 0.65); return K.tube([V3(0, -0.06, 0.03), V3(0, 0.1, 0.03), V3(0, 0.215, -0.08), V3(0, 0.22, -0.24), V3(0, 0.12, -0.39)], r, r, { seg: 8, rings: 9, up: V3(1, 0, 0) }); };
export default {
  garments: {
    top: { // one smooth steel barrel over a dark shirt
      breastplate: garment('Breastplate', [STEEL, DARK], (P, [c, shirt], b) => {
        put(P, K.loft(wide([[-0.06, 0.25, 0.24], [-0.045, 0.315, 0.3], [0.03, 0.335, 0.325, 0.008], [0.16, 0.325, 0.32, 0.016], [0.28, 0.25, 0.235, 0.004], [0.37, 0.15, 0.14], [0.42, 0.08, 0.08]], b), { seg: 14, rings: 7 }), K.mat(c, { finish: 'satin' }), P.J.spine);
        sleeves(P, shirt, 1.12);
      }, { over: 1 }),
    },
    hat: { // round open-faced helmet with one soft plume; the plume is its own node so it can sway
      plumehelmet: garment('Plumed helmet', [STEEL, ORANGE], (P, [c, feather]) => {
        put(P, toHat(shell()), K.mat(c, { finish: 'satin' }), hatAt(P));
        const g = new THREE.Group(); g.name = 'plume'; g.position.copy(FOOT).add(V3(0, -0.165 * k0, 0.015)).applyEuler(new THREE.Euler(0.17, 0, 0)); hatAt(P).add(g); put(P, plume(), feather, g);
      }, { hides: ['top', 'fringe', 'sides'] }),
    },
  },
  hair: { // a round chin beard from ear to ear, and short hair at the back when no helmet covers it
    chinbeard(P, c, H, hide) {
      put(P, K.tube([V3(-0.375, -0.07, 0.08), V3(-0.3, -0.235, 0.2), V3(0, -0.385, 0.31), V3(0.3, -0.235, 0.2), V3(0.375, -0.07, 0.08)], (v) => 0.04 + 0.125 * Math.pow(Math.sin(Math.PI * v), 3.2), (v) => 0.03 + 0.065 * Math.sin(Math.PI * v), { seg: 7, rings: 10, up: V3(0, -0.2, 1) }), c, H, { recv: false });
      if (!hide.has('sides')) put(P, K.loft([[-0.2, 0.17, 0.12, -0.16], [-0.1, 0.33, 0.24, -0.13], [0.08, 0.375, 0.29, -0.1], [0.17, 0.32, 0.26, -0.06]].map((q) => q.map((x) => x * k0)), { seg: 10, rings: 3 }), c, H);
    },
  },
  heads: { oldknight: { skin: '#ffc794', nose: '#f7906e', noseR: 0.078, hair: 'chinbeard', hairC: '#c3c9d8', cheek: '#ff9a84' } },
  outfits: { oldknight: { hat: ['plumehelmet', [STEEL, ORANGE]], top: ['breastplate', [STEEL, DARK]], bottom: ['shorts', DARK], shoes: ['boots', '#7a4a34'] } },
};
