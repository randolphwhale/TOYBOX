import { Model, clamp, extrude, smooth, sstep } from '../worldkit.js';
// Second round, plain: one bowed frame on two feet, a cork board and six big places for stickers.
import { shine, plain, SKY } from './_plain.js';
import { toy, MARK, face, sticker } from './_p_waves.js';
const W = 2.36, H = 2.14, F = 0.19, LOW = 0.56, D = 0.28; // frame outside, frame width, lower edge of the board, depth
export const SLOTS = 6;
const LIST = [['star', 0xffc824], ['heart', 0xf0464f], ['flower', 0x9a63e0], ['bolt', 0xff8a2a], ['moon', 0x3f9bf0], ['drop', 0x35c06a]];
// `filled` counts eighteenths as before; the six places fill one by one and the last only when the book is complete
const shown = (f) => (f >= 18 ? SLOTS : clamp(Math.ceil(f / 3), 0, SLOTS - 1));
const bow = (hw, y, r) => Array.from({ length: 7 }, (_, i) => { const x = 1 - i / 3; return [x * hw, y - 0.14 * x * x, i % 6 ? 0 : r]; });
export default {
  id: 'sticker_wall', label: 'Sticker Board', family: 'Waves, stickers and boxes', size: [2.4, 2.2, 0.3],
  build({ filled = 9 } = {}) {
    const m = new Model(), P = toy(), n = shown(filled), a = W / 2, i = a - F;
    m.add(smooth(extrude([[-a, 0, 0.04], [-i, 0, 0.04], [-i, LOW - F, 0.08], [i, LOW - F, 0.08], [i, 0, 0.04], [a, 0, 0.04], ...bow(a, H, 0.22)], D, { bevel: 0.08, bseg: 2, steps: 2, holes: [[[-i, LOW, 0.1], [i, LOW, 0.1], ...bow(i, H - F, 0.1)].reverse()] }), 0.6), shine(SKY), { ao: false, shade: (x, y) => 0.84 + 0.16 * sstep(0, 0.8, y) });
    m.add(extrude([[-i - 0.06, LOW - 0.06, 0], [i + 0.06, LOW - 0.06, 0], ...bow(i + 0.06, H - F + 0.06, 0)], 0.1, { bevel: 0 }), plain(0xffcf8a, { glow: 0.22 }), { ao: false });
    for (let k = 0; k < SLOTS; k++) {
      const x = (k % 3 - 1) * 0.63, y = 1.54 - Math.floor(k / 3) * 0.62 + (k === 1 ? 0.06 : 0), [mark, tone] = LIST[k];
      if (k >= n) { m.add(face(MARK[mark](), 0.46, 0.03), P, { p: [x, y, 0.056], tone: 0xdb9450, ao: false, shadow: false }); continue; }
      const last = k === n - 1 ? m.node('newest', [x, y, 0.06]) : null; m.add(sticker(MARK[mark](), tone, 0.46), P, { in: last, p: last ? [0, 0, 0] : [x, y, 0.06], r: [0, 0, [0.1, -0.08, 0.12, -0.1, 0.1, -0.06][k]], shade: 1.12, ao: false, shadow: false });
    }
    return m.done({ ao: 0 });
  },
  animate(g, t) { const n = g.getObjectByName('newest'); if (!n) return; const k = (t % 3) / 3, p = Math.max(0, 1 - k * 2.2), w = Math.sin(k * 26) * p * p; n.rotation.z = w * 0.28; n.scale.setScalar(1 + 0.2 * Math.sin(clamp(k * 5) * Math.PI)); },
  variants: [{ label: 'Empty', opts: { filled: 0 } }, { label: 'Half full', opts: { filled: 9 } }, { label: 'Full', opts: { filled: 18 } }],
  hitbox: [{ type: 'box', size: [W, H - LOW + F, D], pos: [0, LOW - F, 0], note: 'board' }, ...[-1, 1].map((s) => ({ type: 'box', size: [F, LOW - F, D], pos: [s * (W - F) / 2, 0, 0], note: 'leg' }))],
  notes: 'A sky blue frame with a bowed top round a warm cork board with six big places. A darker shape waits where each sticker belongs, and the board fills with bright stickers as the Sticker Book fills. The newest sticker gives a little hop. The board and legs are solid.',
};
