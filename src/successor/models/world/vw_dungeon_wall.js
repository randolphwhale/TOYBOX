import { Model, THREE } from '../worldkit.js';
// Second round, plain: big soft blocks under one thick bright cap that draws the outline of the room from above.
import { stoneMat, shine } from './_plain.js';
import { outline, sweep, stone, spread } from './_p_sideland.js';
const CAP = 0.36, LIP = 0.07; // colours: two close tones of the blocks, the cap
const LOOK = { stone: [0xb9aee6, 0xa99cdc, 0xfff0d2], brick: [0xff8268, 0xf26e58, 0xffe2ae], hedge: [0x52cc54, 0x47c04c, 0xa6ea5a], crystal: [0x6fd2fa, 0x5abdf0, 0xf4fdff] };
const size = (o = {}) => (o.size || [4, 2.5, 1]).map((x, i) => Math.max(i === 1 ? 0.6 : 0.4, x));
export default {
  id: 'vw_dungeon_wall', label: 'Dungeon Wall', family: 'Side view kit', size: [4, 2.5, 1],
  build(opts = {}) {
    const m = new Model(), [w, h, d] = size(opts), [a, b, cap] = LOOK[opts.look] || LOOK.stone, hedge = opts.look === 'hedge', c = Math.min(CAP, h * 0.4), H = h - c, A = stoneMat(a), B = stoneMat(b), alongX = w >= d, L = alongX ? w : d, D = alongX ? d : w;
    const rows = hedge ? 1 : Math.max(1, Math.round(H / 1.05)), rh = H / rows, n = Math.max(1, Math.round(L / (hedge ? 1.33 : 2))), p = L / n;
    for (let r = 0; r < rows; r++) { const half = r % 2 && !hedge, edges = half ? [-L / 2, ...Array.from({ length: n }, (_, i) => -L / 2 + (i + 0.5) * p), L / 2] : Array.from({ length: n + 1 }, (_, i) => -L / 2 + i * p);
      for (let i = 0; i < edges.length - 1; i++) { const x0 = edges[i], l = edges[i + 1] - x0; m.add(stone(alongX ? l : D, rh + 0.02, alongX ? D : l, hedge ? Math.min(0.26, D * 0.25) : 0.11), (i + r) % 2 ? B : A, { p: alongX ? [x0 + l / 2, r * rh, 0] : [0, r * rh, x0 + l / 2], ao: false, shade: (x, y) => 0.86 + 0.16 * Math.min(1, (r * rh + y) / 1.2) }); } }
    m.add(new THREE.BoxGeometry(w - 0.24, H, d - 0.24), B, { p: [0, H / 2, 0], ao: false, shade: 0.7 }); // closes the joints
    m.add(sweep(outline(w, d, Math.min(0.2, D * 0.3)), () => [[-0.05, h - c], [LIP, h - c + 0.08], [LIP, h - 0.13], [LIP - 0.05, h - 0.04], [-0.1, h]], { floor: true, cos: 0.2 }), shine(cap), { ao: false });
    return m.done({ ao: 0 });
  },
  variants: [{ label: 'Stone, 4 x 2.5 x 1 m', opts: {} }, { label: 'Brick', opts: { look: 'brick' } }, { label: 'Hedge', opts: { look: 'hedge' } }, { label: 'Low kerb, 3 x 0.8 x 0.6 m, crystal', opts: { size: [3, 0.8, 0.6], look: 'crystal' } }, { label: 'Long, 12 x 2.5 x 1 m', opts: { size: [12, 2.5, 1] } }],
  hitbox: (opts = {}) => [{ type: 'box', size: size(opts), note: 'solid; the cap is flat enough to walk on' }],
  notes: 'Big soft blocks under one thick bright cap. From above the cap draws a clear line round the room. A longer or higher wall gets more blocks of about the same size. It is solid and Pip can walk along the top. Brick, hedge and crystal are the other looks.',
};
