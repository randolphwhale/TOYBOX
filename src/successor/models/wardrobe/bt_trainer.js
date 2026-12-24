// The Trainer's yellow cap, puffy hair and head. people.js adds them to the shared wardrobe, so anyone can wear them.
import * as K from '../kit.js';
import { V3, k0, put, hatAt, garment } from './parts.js';
const { TAU, mix } = K, YELLOW = '#ffcf33';
// the peak: a thick rounded tongue that starts inside the cap and curves down a little at the sides
const peak = () => K.skinGrid(6, 10, (u, v) => {
  const a = mix(-1.08, 1.08, v), c = Math.cos(u * TAU), s = Math.sin(u * TAU), out = 0.012 + 0.25 * Math.pow(Math.max(0, Math.cos(a * 1.42)), 0.75), r = 0.35 + (c * 0.5 + 0.5) * out;
  return V3(Math.sin(a) * r, -0.01 + s * 0.026 - 0.09 * Math.sin(a) ** 2 - (r - 0.35) * 0.12, Math.cos(a) * r);
}, { capA: true, capB: true });
export default {
  garments: {
    hat: {
      cap: garment('Cap', [YELLOW], (P, [c]) => {
        const dome = K.loft([[-0.025, 0.368, 0.362], [0.09, 0.378, 0.37], [0.21, 0.325, 0.318, -0.012], [0.3, 0.2, 0.196, -0.02], [0.33, 0.02, 0.02, -0.02]].map((q) => q.map((x) => x * k0)), { seg: 14, rings: 6 });
        put(P, K.merge([dome, peak().scale(k0, k0, k0)]), c, hatAt(P));
      }, { hides: ['top', 'fringe'] }),
    },
  },
  hair: { // one soft lumpy cloud: from ear to ear round the back under a hat, all over without one
    puffy(P, c, H, hide) {
      const pts = [], low = hide.has('top') ? 0.045 : 0; for (let i = 0; i <= 8; i++) { const a = mix(-1.72, 1.72, i / 8), b = Math.cos(a) * 0.5 + 0.5; pts.push(V3(Math.sin(a) * 0.4, 0.02 - low - b * 0.08, -0.07 - Math.cos(a) * 0.3)); }
      const puff = (v) => Math.sqrt(Math.max(0.03, 1 - Math.pow(Math.abs(v * 2 - 1), 7))) * (1 + 0.15 * Math.cos(v * TAU * 5 + Math.PI)), parts = [K.tube(pts, (v) => 0.165 * puff(v), (v) => 0.205 * puff(v), { seg: 8, rings: 20 })];
      if (!hide.has('top')) parts.push(K.loft([[0, 0.38, 0.27, -0.14], [0.14, 0.5, 0.4, -0.1], [0.32, 0.51, 0.45, -0.06], [0.5, 0.35, 0.32, -0.05], [0.58, 0.02, 0.02, -0.05]], { seg: 20, rings: 6, f: (u, v) => 1 + 0.05 * Math.cos(u * TAU * 5 + Math.PI * Math.round(v * 3)) * Math.sin(Math.PI * v) }));
      put(P, K.merge(parts), c, H);
    },
  },
  heads: { trainer: { skin: '#94593a', nose: '#ad6a47', noseR: 0.055, hair: 'puffy', hairC: '#33211f', cheek: '#c4634c' } },
  outfits: { trainer: { hat: ['cap', YELLOW], top: ['sweater', '#8fd43c'], bottom: ['shorts', '#1f5c4a'], shoes: ['boots', '#fff3dc'] } },
};
