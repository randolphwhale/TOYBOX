import { THREE, Model, M, V3, tube, panel, picture, tint, css } from '../worldkit.js';
// Third round, calmer: three broad planks with slightly uneven ends, one sturdy post that runs up through them, and the message in large cream letters.
// The middle plank is the widest, so a short message never crosses a joint. Nothing else is on the sign.
import { wood, iron } from './_scenery_craft.js';
const PLANK = 0xb4713c, TIMBER = 0x7a4a2c, INK = 0xfff3d2;
const Y = 1.43, THICK = 0.22, FACE_Z = THICK / 2 + 0.012, TEXT_H = 0.78, ROWS = [[-0.48, -0.215], [-0.215, 0.215], [0.215, 0.48]]; // planks as heights from the middle of the board
const HANG = { post: -0.8, x: 0.17, pin: 2.05, y: -0.66 }, S = 256, CW = 56;
const planksOf = () => wood(PLANK, { grain: 0.3, edge: 0.6 }), timberOf = () => wood(TIMBER, { grain: 0.38, edge: 0.6 });
const arrowX = (y) => 0.96 - Math.abs(y) * 1.05; // the arrow point, one straight cut through all three planks
// left and right end of each plank, bottom to top: [x at its lower corner, x at its upper corner]
const ENDS = { board: [[[-0.8, -0.815], [0.84, 0.825]], [[-0.86, -0.85], [0.83, 0.85]], [[-0.82, -0.835], [0.86, 0.845]]], hanging: [[[-0.66, -0.675], [0.7, 0.685]], [[-0.72, -0.71], [0.69, 0.71]], [[-0.68, -0.695], [0.72, 0.705]]] };
const layout = (shape) => shape === 'arrow' ? { w: 1.22, cx: -0.14 } : shape === 'hanging' ? { w: 1.16, cx: 0 } : { w: 1.42, cx: 0 };
const planks = (shape) => ROWS.map(([c, d], i) => {
  if (shape !== 'arrow') { const [[p, q], [r, s]] = ENDS[shape === 'hanging' ? shape : 'board'][i]; return [[p, c], [r, c], [s, d], [q, d]]; }
  const [p, q] = ENDS.board[i][0]; return [[p, c], [arrowX(c), c], ...(i === 1 ? [[arrowX(0), 0]] : []), [arrowX(d), d], [q, d]];
});
// ---- saw work: a convex board with a narrow chamfer and flat faces
const buf = (G) => { const g = new THREE.BufferGeometry(), A = THREE.Float32BufferAttribute; g.setAttribute('position', new A(G.P, 3)); g.setAttribute('normal', new A(G.N, 3)); g.setAttribute('uv', new A(G.U, 2)); return g; };
const push = (G, p, n, u) => { for (let i = 1; i < p.length - 1; i++) for (const k of [0, i, i + 1]) { G.P.push(...p[k]); G.N.push(...n); G.U.push(...u[k]); } };
const edgeU = (k) => (4 * CW + 2 + k * (S - 4 * CW - 4)) / S;
function sawn(pts, T, { b = 0.016, col = 0, off = 0, span = 1 } = {}) { // span: how much of the painted board's width shows, so grain is equally broad on every plank
  const G = { P: [], N: [], U: [] }, n = pts.length, D = T / 2, ys = pts.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const U = (k) => (col * CW + 2 + k * (CW - 4)) / S, uv = (x, y) => [U((y1 - y) / (y1 - y0) * span), x / 1.6 + off];
  const N = pts.map((p, i) => { const q = pts[(i + 1) % n], x = q[0] - p[0], y = q[1] - p[1], l = Math.hypot(x, y); return [y / l, -x / l]; });
  const inn = pts.map((p, i) => { const a = N[(i - 1 + n) % n], c = N[i], k = b / (1 + a[0] * c[0] + a[1] * c[1]); return [p[0] - (a[0] + c[0]) * k, p[1] - (a[1] + c[1]) * k]; });
  for (const s of [1, -1]) {
    const o = inn.map((p) => [...p, s * D]), u = inn.map((p) => uv(...p)); if (s < 0) { o.reverse(); u.reverse(); } push(G, o, [0, 0, s], u);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, q = [[...pts[i], s * (D - b)], [...pts[j], s * (D - b)], [...inn[j], s * D], [...inn[i], s * D]]; if (s < 0) q.reverse(); push(G, q, [N[i][0] * 0.7, N[i][1] * 0.7, s * 0.7], q.map((v) => uv(v[0], v[1]))); }
  }
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], end = Math.abs(N[i][0]) > 0.5, g = (z, o) => [U(z), o[0] / 1.6 + off + 0.3]; push(G, [[...p, b - D], [...q, b - D], [...q, D - b], [...p, D - b]], [...N[i], 0], end ? [[edgeU(0), 0.03], [edgeU(0), 0.48], [edgeU(1), 0.48], [edgeU(1), 0.03]] : [g(0, p), g(0, q), g(1, q), g(1, p)]); }
  return buf(G);
}
// square timber standing up, through sections [y, half width, half depth, chamfer]
function timber(R, { col = 0 } = {}) {
  const G = { P: [], N: [], U: [] }, oct = ([y, x, z, c]) => [[x - c, z], [x, z - c], [x, c - z], [x - c, -z], [c - x, -z], [-x, c - z], [-x, z - c], [c - x, z]].map(([a, d]) => V3(a, y, d)), W = Math.max(...R.map((r) => r[1]));
  for (let k = 0; k < R.length - 1; k++) { const A = oct(R[k]), B = oct(R[k + 1]); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, q = [A[i], A[j], B[j], B[i]], n = q[2].clone().sub(q[0]).cross(q[3].clone().sub(q[1])).normalize(); push(G, q.map((v) => v.toArray()), n.toArray(), q.map((v) => [(col * CW + CW / 2 + (Math.abs(n.x) > Math.abs(n.z) ? v.z : v.x) / W * (CW / 2 - 2)) / S, v.y / 1.6])); } }
  for (const [r, s] of [[R[0], -1], [R[R.length - 1], 1]]) { const o = oct(r); if (s < 0) o.reverse(); push(G, o.map((v) => v.toArray()), [0, s, 0], o.map((v) => [edgeU(0.5 + v.x / W * 0.45), 0.25 + v.z / W * 0.2])); }
  return buf(G);
}
// sample words, laid out the way the game does it: bold sans serif; a short message (ten letters or fewer) keeps to one line on the wide middle plank, longer ones wrap and shrink
const single = (text) => text.length <= 10 && !/[\n|]/.test(text);
const words = (text, w, h) => picture(`signpost_words_${text}_${w}`, 512, Math.round(512 * h / w), (g, W, H) => {
  g.textAlign = 'center'; g.textBaseline = 'middle'; let px = Math.round(H * 0.46), L = [];
  for (; px > 14; px--) { g.font = `800 ${px}px system-ui, "Segoe UI", Roboto, sans-serif`; L = ['']; for (const q of text.split(' ')) { const t = `${L[L.length - 1]} ${q}`.trim(); if (!single(text) && L[L.length - 1] && g.measureText(t).width > W * 0.98) L.push(q); else L[L.length - 1] = t; } if ((L.length < 2 || px < H * 0.36) && L.every((l) => g.measureText(l).width <= W * 0.98) && L.length * px * 1.1 <= H) break; }
  g.fillStyle = css(INK); L.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (L.length - 1) / 2) * px * 1.1 + px * 0.04));
});
function board(m, node, shape, y, text) {
  const { w, cx } = layout(shape), mat = planksOf();
  planks(shape).forEach((p, i) => m.add(sawn(p, THICK, { col: [2, 0, 2][i], off: i * 0.37, span: i === 1 ? 1 : 0.62 }), mat, { in: node, p: [0, y, 0], ao: false, shade: [1.02, 1.1, 1.06][i] }));
  const g = m.node('face', [cx, y, 0], node), ink = M(0xffffff, { tex: words(text, w, TEXT_H), opacity: 0.999, glow: 0.4, rim: 0 });
  for (const s of [1, -1]) m.add(panel(w, TEXT_H), ink, { in: g, p: [0, 0, s * FACE_Z], r: [0, s < 0 ? Math.PI : 0, 0], ao: false, shadow: false });
}
// thicker at the ground, straight above, the head cut with a broad chamfer. Inside the board it thins to a core, or its edges would draw shadow lines on the planks
const post = (m, x, top, core = []) => m.add(timber([[0, 0.135, 0.125, 0.025], [0.9, 0.105, 0.095, 0.02], ...core, [top - 0.035, 0.1, 0.095, 0.02], [top, 0.068, 0.063, 0.014]]), timberOf(), { p: [x, 0, 0], shade: (a, h) => 0.82 + 0.18 * Math.min(1, h / 0.6) });
export default {
  id: 'signpost', label: 'Signpost', family: 'Signs and shops', size: [1.7, 2.1, 0.25],
  palette: [{ key: 'paint', label: 'Planks', design: '#b4713c' }, { key: 'ink', label: 'Letters', design: '#fff3d2' }, { key: 'timber', label: 'Post', design: '#7a4a2c' }],
  // for the game: draw the maker's text on the planes under node 'face' (front and back), this many metres wide and high. clear: leave the background transparent, the planks show through
  // the margins are already taken off the area, so draw right up to its edge; maxLines 1 keeps a short message on the middle plank
  textFace: ({ shape, text } = {}) => ({ node: 'face', w: layout(shape).w, h: TEXT_H, bg: '#b4713c', ink: '#fff3d2', clear: true, maxFrac: 0.46, pad: 0.02, padX: 0.01, ...(text && single(text) ? { maxLines: 1 } : {}) }),
  build({ shape = 'board', text = 'This way!' } = {}) {
    const m = new Model();
    if (shape === 'hanging') {
      const { post: px, x, pin, y } = HANG; post(m, px, 2.42);
      m.add(sawn([[-1.0, 2.05], [1.02, 2.05], [1.0, 2.2], [-0.985, 2.2]], 0.15, { col: 2 }), timberOf(), {});
      const s = m.node('sign', [x, pin, 0]); board(m, s, shape, y, text);
      for (const d of [-0.48, 0.48]) m.add(tube(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return [Math.cos(a) * 0.066, -0.09 + Math.sin(a) * 0.075 + Math.sign(Math.round(Math.sin(a) * 9)) * 0.045, 0]; }), 0.027, 0.027, { closed: true, seg: 6, rings: 16, up: V3(0, 0, 1) }), iron(0x6b7690), { in: s, p: [d, 0, 0], ao: false });
    } else { post(m, 0, 2.07, [[Y - 0.44, 0.105, 0.095, 0.02], [Y - 0.43, 0.04, 0.04, 0.01], [Y + 0.43, 0.04, 0.04, 0.01], [Y + 0.44, 0.1, 0.095, 0.02]]); board(m, m.root, shape, Y, text); }
    return m.done({ ao: 0.5 });
  },
  // wall: true when the sign stands against a wall: it only swings out from it and back to plumb, so nothing ever reaches behind z = -0.16
  animate(g, t, { shape, wall = false } = {}) { const s = shape === 'hanging' && g.getObjectByName('sign'); if (s) s.rotation.x = wall ? (Math.cos(t * 1.7) - 1) * 0.045 : Math.sin(t * 1.7) * 0.09; },
  variants: [{ label: 'Board', opts: {} }, { label: 'Arrow', opts: { shape: 'arrow' } }, { label: 'Hanging', opts: { shape: 'hanging' } }, { label: 'Board, long message', opts: { text: 'Beware of the Wobblers beyond this bridge' } }, { label: 'Arrow, long message', opts: { shape: 'arrow', text: 'Beware of the Wobblers beyond this bridge' } }, { label: 'Hanging, long message', opts: { shape: 'hanging', text: 'Beware of the Wobblers beyond this bridge' } }],
  hitbox: ({ shape } = {}) => shape === 'hanging' ? [
    { type: 'box', size: [0.23, 2.42, 0.22], pos: [HANG.post, 0, 0], note: 'post' }, { type: 'box', size: [2.0, 0.15, 0.15], pos: [0.01, 2.05, 0], note: 'arm, stand on it' }, { type: 'box', size: [1.42, 0.96, 0.22], pos: [HANG.x, 0.91, 0], note: 'hanging board, moves with node sign' },
  ] : [
    { type: 'box', size: [0.23, 0.95, 0.22], pos: [0, 0, 0], note: 'post' }, { type: 'box', size: [0.2, 0.16, 0.19], pos: [0, 1.91, 0], note: 'post head' },
    ...(shape === 'arrow' ? [{ type: 'box', size: [1.32, 0.96, 0.22], pos: [-0.18, 0.95, 0], note: 'board, stand on it' }, { type: 'box', size: [0.22, 0.62, 0.22], pos: [0.59, 1.12, 0], note: 'arrow point' }, { type: 'box', size: [0.18, 0.27, 0.22], pos: [0.79, 1.295, 0], note: 'arrow tip' }]
      : [{ type: 'box', size: [1.7, 0.96, 0.22], pos: [0, 0.95, 0], note: 'board, stand on it' }]),
  ],
  blurb: 'Three broad brown planks on one dark post, with the message in large cream letters. The frame, blue paint, cap, braces and nails are gone.',
  notes: 'The post runs up through three thick planks and shows above them, as on the old sign. Your words are painted in cream on the front and the back, and long messages wrap onto more lines. It comes as a board, as an arrow cut from the same planks, and as a board that hangs from an arm by two iron links. All of it is solid except the links. Against a wall, the hanging board can be set to swing outwards only.',
};
