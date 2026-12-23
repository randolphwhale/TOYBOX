import { Model } from '../worldkit.js';
// Second round, plain: a fat block of layered earth under a thick soft cap that hangs over the edge.
import { stoneMat, plain } from './_plain.js';
import { outline, sweep } from './_p_sideland.js';
// style: [label, cap, two close tones of the layers, hem: 1 hangs down in soft scallops, 0 straight for things people build]
const S = {
  grass: ['Grass', 0x4fcf38, 0xf0b060, 0xdc9648, 1], dirt: ['Dirt', 0xd98a4c, 0xf0b878, 0xe2a262, 1], stone: ['Stone', 0xf3ead8, 0xbfb6e2, 0xaca2d6, 0], brick: ['Brick', 0xffe0b0, 0xff8068, 0xf06a58, 0], castle: ['Castle', 0x8f7be0, 0xf6ead6, 0xe6d6ca, 0],
  sand: ['Sand', 0xffdf86, 0xffc268, 0xf2ac54, 1], snow: ['Snow', 0xffffff, 0x9cc8fa, 0x84b4f0, 1], candy: ['Candy', 0xff86c0, 0xffe6b4, 0xffcf92, 1], tiles: ['Tiles', 0xfff6e6, 0x5fb0f4, 0x4a9ae6, 0], checker: ['Checker', 0xf0464f, 0xfff0dc, 0xffdcc0, 0],
  metal: ['Metal', 0xffc824, 0xb8ccf0, 0xa0b8e6, 0], wood: ['Wood', 0xf6c282, 0xdc9450, 0xc88040, 0], moss: ['Moss', 0xa8d63c, 0xb0a8d8, 0x9c94ca, 1], ice: ['Ice', 0xdcf7ff, 0x7fd6fa, 0x68c0f2, 1],
};
const size = (o = {}) => (o.size || [2, 2, 3]).map((x) => Math.max(0.4, x));
export default {
  id: 'vw_block', label: 'Side Block', family: 'Side view kit', size: [2, 2, 3],
  build(opts = {}) {
    const m = new Model(), [w, h, d] = size(opts), [, cap, a, b, hem] = S[opts.style] || S.grass, k = Math.min(1, Math.min(w, h, d) / 1.4), T = 0.34 * k, drop = hem ? 0.24 * k : 0, top = opts.lip === false ? 0 : 0.06 * k;
    // layers are counted down from the top, so blocks of any height side by side stay in line
    const L = [], P = outline(w, d, 0.12 * k); for (let y = h - T * 0.6, i = 0; y > 0.02; i++) { const t = i ? 0.8 : 1.0, lo = y - t < 0.35 ? 0 : y - t; L.push([lo, y, i % 2 ? b : a]); y = lo; }
    for (const [y0, y1, c] of L) { const r = Math.min(0.1 * k, (y1 - y0) * 0.3); m.add(sweep(P, () => [[-0.05 * k, y0], [0, y0 + r], [0, y1 - r], [-0.05 * k, y1]], { lid: false, floor: y0 === 0, cos: 0.2 }), plain(c, { glow: 0.24 }), { ao: false }); }
    m.add(sweep(outline(w, d, 0.16 * k, hem ? 1.5 : 0), (p) => { const y = h - T - drop * Math.sin(p[4] * Math.PI) ** 0.7; return [[-0.06 * k, y], [top, y + 0.05 * k], [top, h - 0.16 * k], [top - 0.05 * k, h - 0.05 * k], [-0.12 * k, h]]; }, { cos: 0.2 }), stoneMat(cap), { ao: false, shade: (x, y) => (y < h - 0.2 * k ? 0.86 : 1) });
    return m.done({ ao: 0 });
  },
  variants: [{ label: 'Grass, 2 x 2 x 3 m', opts: {} }, { label: 'Snow', opts: { style: 'snow' } }, { label: 'Stone', opts: { style: 'stone' } }, { label: 'Small step, 1 x 0.5 x 1 m', opts: { size: [1, 0.5, 1] } }, { label: 'Big hill, 9 x 5 x 6 m', opts: { size: [9, 5, 6] } }],
  styles: Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v[0]])),
  hitbox: (opts = {}) => [{ type: 'box', size: size(opts), note: 'solid ground' }],
  notes: 'A fat block of earth in thick layers under a soft cap that hangs over the edge, so every ledge is easy to see from the side. Soft ground hangs down in scallops, built ground has a straight edge. All fourteen surfaces are kept, each with its own colours. A bigger block gets more layers and scallops, never stretched ones.',
};
