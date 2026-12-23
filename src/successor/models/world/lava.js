// Lava Pool: a thick slab of slowly kneading molten rock. All the craft lives in _lava.js.
import { Model } from '../worldkit.js';
import { addLava, animateLava } from './_lava.js';

export default {
  id: 'lava', label: 'Lava Pool', family: 'Hazards', size: [4, 0.9, 4],
  build(opts = {}) { const root = new Model().done(); addLava(root, { size: opts.size || [4, 0.9, 4], seed: opts.seed || 2 }); return root; },
  animate(group, t) { animateLava(t); },
  variants: [
    { label: 'Normal, 4 x 4', opts: {} },
    { label: 'Small, 2 x 2', opts: { size: [2, 0.6, 2] } },
    { label: 'Long channel, 3 x 16', opts: { size: [3, 0.9, 16] } },
    { label: 'Lake, 12 x 12', opts: { size: [12, 0.9, 12] } },
    { label: 'Deep, 4 x 2.5 x 4', opts: { size: [4, 2.5, 4] } },
  ],
  hitbox: (o = {}) => { const [w, h, d] = o.size || [4, 0.9, 4]; return [{ type: 'box', size: [w, h - 0.05, d], sensor: true, hurts: true, note: 'not solid: you sink in, it burns and hops you out' }]; },
  notes: 'Thick, glowing rock soup that rolls slowly, with cooled crust islands drifting on it and fat bubbles that swell and pop. The crust is only decoration: nothing here can be stood on, and touching any of it burns. The pattern is painted in metres and never repeats, so a pool can be any size.',
};
