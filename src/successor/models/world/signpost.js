import { Model, M, lathe, tube, ball, turnUV, picture, panel, sstep } from '../worldkit.js';
// Second round, plain: one plump bowed board with a cream face for the words, on one fat post with a red knob.
import { woodMat, shine, RED } from './_plain.js';
import { slab, POST } from './_p_village.js';
const HH = 0.46, Y = 1.35, CREAM = 0xfff3d2, HANG = { px: -0.78, cx: 0.14, y: 2.06 };
// sample words, the way the game writes them on the planes under `face`
const words = (text, w, h) => picture(`signpost2_${text}_${w}`, 256, Math.round(256 * h / w), (g, W, H) => {
  g.fillStyle = '#fff3d2'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle'; let px = Math.round(H * 0.6);
  const F = () => { g.font = `800 ${px}px system-ui, "Segoe UI", Roboto, sans-serif`; }; F(); while (px > 12 && g.measureText(text).width > W * 0.94) { px--; F(); }
  g.fillStyle = '#6b3a1e'; g.fillText(text, W / 2, H * 0.53);
});
// bowed top and bottom, sides leaning out a little; `q` insets it for the cream face
const arc = (a, b, y, bow, n = 6) => Array.from({ length: n - 1 }, (_, i) => { const t = (i + 1) / n; return [a + (b - a) * t, y + bow * 4 * t * (1 - t), 0]; });
function outline(arrow, hw, q = 0) {
  const h = HH - q, w = hw - q, r = Math.max(0.05, 0.2 - q * 0.6);
  if (arrow) return [[-w, -h, r], ...arc(-w, 0.42, -h, -0.03), [0.42, -h, 0.1], [w + 0.1 - q * 0.35, 0, 0.12], [0.42, h, 0.1], ...arc(0.42, -w, h, 0.03), [-w, h, r]];
  return [[-w + 0.05, -h, r], ...arc(-w + 0.05, w - 0.05, -h, -0.035), [w - 0.05, -h, r], [w, h, r], ...arc(w, -w, h, 0.09), [-w, h, r]];
}
function board(m, node, arrow, hw, y, T) {
  m.add(turnUV(slab(outline(arrow, hw), 0.32, { bevel: 0.08, steps: 3 })), woodMat(), { in: node, p: [0, y, 0], shade: (x, q) => 0.88 + 0.16 * sstep(-HH, HH, q) });
  m.add(slab(outline(arrow, hw, 0.12), 0.37, { bevel: 0.03, steps: 2 }), M(CREAM, { glow: 0.28 }), { in: node, p: [0, y, 0], ao: false });
  const f = m.node('face', [arrow ? -0.08 : 0, y, 0], node), mat = M(0xffffff, { tex: words('This way!', T.w, T.h), glow: 0.28 });
  for (const s of [1, -1]) m.add(panel(T.w, T.h), mat, { in: f, p: [0, 0.01, s * 0.188], r: [0, s < 0 ? Math.PI : 0, 0], ao: false, shadow: false });
}
function post(m, x, top) {
  m.add(lathe([[0, 0], [0.2, 0], [0.13, 0.3, 0.12], [0.115, top]], { seg: 10, fillet: 0.03, steps: 1, cos: 0.2 }), woodMat(POST), { p: [x, 0, 0] });
  m.add(ball(0.18, 10, 6, 1, 0.85, 1), shine(RED), { p: [x, top + 0.04, 0], ao: false });
}
export default {
  id: 'signpost', label: 'Signpost', family: 'Signs and shops', size: [1.6, 2, 0.3],
  // for the game: draw the maker's text on the planes under node 'face' (front and back), this many metres wide and high
  textFace: ({ shape } = {}) => ({ node: 'face', w: shape === 'arrow' ? 1.12 : shape === 'hanging' ? 1.06 : 1.28, h: 0.5, bg: '#fff3d2', ink: '#6b3a1e' }),
  build({ shape = 'board' } = {}) {
    const m = new Model(), T = this.textFace({ shape });
    if (shape === 'hanging') {
      const { px, cx, y } = HANG; post(m, px, 2.24);
      m.add(tube([[px, y, 0], [cx, y + 0.03, 0], [0.86, y, 0]], 0.085, 0.085, { seg: 8, rings: 3 }), woodMat(POST));
      const s = m.node('sign', [cx, y, 0]); board(m, s, false, 0.69, -0.63, T);
      for (const x of [-0.42, 0.42]) m.add(lathe([[0, 0], [0.14, 0], [0.14, 0.17], [0, 0.17]], { seg: 10, fillet: 0.03, steps: 1, cos: 0.2 }), shine(RED), { p: [cx + x + 0.085, y + 0.02, 0], r: [0, 0, Math.PI / 2], ao: false });
    } else { post(m, 0, Y + HH + 0.1); board(m, m.root, shape === 'arrow', 0.8, Y, T); }
    return m.done({ ao: 0.4 });
  },
  animate(g, t, { shape } = {}) { const s = shape === 'hanging' && g.getObjectByName('sign'); if (s) s.rotation.x = Math.sin(t * 1.7) * 0.12; },
  variants: [{ label: 'Board', opts: {} }, { label: 'Arrow', opts: { shape: 'arrow' } }, { label: 'Hanging', opts: { shape: 'hanging' } }],
  hitbox: ({ shape } = {}) => shape === 'hanging' ? [
    { type: 'cylinder', size: [0.16, 2.42], pos: [HANG.px, 0, 0], note: 'post' }, { type: 'box', size: [1.6, 0.17, 0.17], pos: [0.06, 1.98, 0], note: 'arm' }, { type: 'box', size: [1.38, 0.96, 0.36], pos: [HANG.cx, 0.96, 0], note: 'hanging board' },
  ] : [
    { type: 'cylinder', size: [0.16, 0.95], pos: [0, 0, 0], note: 'post' },
    ...(shape === 'arrow' ? [{ type: 'box', size: [1.28, 0.94, 0.36], pos: [-0.16, 0.88, 0], note: 'board, stand on it' }, { type: 'box', size: [0.36, 0.46, 0.36], pos: [0.66, 1.12, 0], note: 'arrow point' }] : [{ type: 'box', size: [1.6, 0.98, 0.36], pos: [0, 0.88, 0], note: 'board, stand on it' }]),
    { type: 'cylinder', size: [0.17, 0.22], pos: [0, 1.85, 0], note: 'knob' },
  ],
  notes: 'One plump wooden board with a bowed top and a big cream face for your own words, on a fat post with a shiny red knob. It also comes as an arrow and as a board that swings from an arm. The words show on both sides, and the post and board are solid.',
};
