// A sales counter under a big SELL board. The goods hop from the pad onto the counter, squash, and a coin pops out and flies to the player.
// For the game: sell(group, seconds, clock, to) poses one sale from 0 to SELL_TIME, rest(group, clock) is the waiting shop. animate loops both for the gallery.
import { THREE, Model, M, clamp, mix, sstep, TAU, lathe, smooth, picture, panel, tint } from '../worldkit.js';
import { plank, wood, woodTex, coin, PINE } from './_scenery_craft.js';
const CLOTH = 0xff5a7a, FRAME = 0x9c5a34, MAT = 0xffc928, NAMED = { teal: 0x22c2ae, berry: CLOTH, grape: 0x9a63e0 }, CREAM = 0xfff1d6, GOODS = 0xe23a48;
const FACE = { w: 2.52, h: 0.56, bg: '#fff3d6', ink: '#4a2612' }, PAD = [0, 0, 1.9];
const TOP = 1.1, POST = [1.42, -0.48], SIGN = 3.05;                 // counter top; posts at +-x, z; middle of the sign
const hex = (c, d) => (c == null || c === '' ? d : NAMED[c] ?? new THREE.Color(c).getHex());
const ratio = (c, base) => { const a = new THREE.Color(c), b = new THREE.Color(base); return new THREE.Color(a.r / b.r, a.g / b.g, a.b / b.b); }; // colour as a tone on a shared material

const cull = (g, drop) => { const n = g.attributes.normal.array, keep = []; for (let i = 0; i < n.length / 3; i += 3) { const m = [0, 1, 2].map((k) => (n[i * 3 + k] + n[i * 3 + 3 + k] + n[i * 3 + 6 + k]) / 3); if (!drop(m)) keep.push(i, i + 1, i + 2); } g.setIndex(keep); return g; }; // leave out faces nobody can see

// one stripe of the awning: a 4 cm sheet that runs down from under the sign board and turns over the front rail into a straight hem. ends: which cut sides can be seen
const BACK = [-0.44, 2.77], FRONT = [0.8, 2.44], HEM = 2.17, THICK = 0.04;
const stripe = (x0, x1, ends) => {
  const O = [0, 0.33, 0.67, 1].map((t) => [mix(BACK[0], FRONT[0], t), mix(BACK[1], FRONT[1], t) + 0.035 * Math.sin(t * Math.PI)]), I = O.map(([z, y]) => [z, y - THICK]); O.push([0.82, HEM]); I[3][0] -= THICK; I.push([0.82 - THICK, HEM]);
  const P = [], quad = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d), at = (x, [z, y]) => [x, y, z], n = O.length - 1;
  for (let i = 0; i < n; i++) { quad(at(x0, O[i]), at(x0, O[i + 1]), at(x1, O[i + 1]), at(x1, O[i])); quad(at(x1, I[i]), at(x1, I[i + 1]), at(x0, I[i + 1]), at(x0, I[i]));
    if (ends < 0) quad(at(x0, O[i]), at(x0, I[i]), at(x0, I[i + 1]), at(x0, O[i + 1])); if (ends > 0) quad(at(x1, I[i]), at(x1, O[i]), at(x1, O[i + 1]), at(x1, I[i + 1])); }
  quad(at(x0, O[n]), at(x0, I[n]), at(x1, I[n]), at(x1, O[n])); quad(at(x0, I[0]), at(x0, O[0]), at(x1, O[0]), at(x1, I[0]));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return smooth(g, 0.5);
};
const words = (text) => picture(`md_seller_sign_${text}`, 512, 114, (g, W, H) => { g.fillStyle = FACE.bg; g.fillRect(0, 0, W, H); let px = 98; const F = () => { g.font = `800 ${px}px system-ui, "Segoe UI", Roboto, sans-serif`; }; F(); while (px > 20 && g.measureText(text).width > W * 0.92) { px--; F(); }
  g.fillStyle = FACE.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H * 0.54); });

// ------------------------------------------------------------------ movement
export const SELL_TIME = 1.45, SELL_HIT = 0.5, SELL_PAID = 1.3; // seconds: a whole sale, the goods land on the counter (thud), the coin reaches the player (clink, add the money)
const HOP = 0.2, SWAP = 0.7, FLY = 0.96, FROM = [-0.62, 0.036, 1.3], ON = [-0.5, TOP, 0.12], PAY = [0, 1.0, 1.9], UP = [-0.6, 1.92, 1.12], PAUSE = 1.35; // leaves the pad; goods turn into a coin; coin sets off; places
const show = (n, v) => { n.visible = v; };
// The waiting shop stands still.
export function rest(g) { show(g.getObjectByName('coin'), false); show(g.getObjectByName('goods'), false); }
// One sale, s seconds after it starts. `to` is where the coin goes, in the piece's own space: pass the player's chest, or leave it out for the middle of the pad.
// Before 0 and after SELL_TIME this is rest().
export function sell(g, s, clock = 0, to = PAY) {
  if (s <= 0 || s >= SELL_TIME) { rest(g); return; }
  const b = g.getObjectByName('goods'), c = g.getObjectByName('coin'); show(b, s < SWAP + 0.08); show(c, s > SWAP && s < SELL_PAID + 0.09);
  const h = clamp((s - HOP) / (SELL_HIT - HOP)), pop = mix(0.2, 1, sstep(0, 0.1, s)), e = s - SELL_HIT; let q; // q: squash, plus is flat
  if (h <= 0) q = 0.26 * sstep(0.08, 0.17, s); else if (h < 1) q = mix(-0.2, 0.02, h) * sstep(0, 0.15, h) + 0.26 * (1 - sstep(0, 0.15, h)); else q = 0.42 * Math.exp(-e * 13) * Math.cos(e * 22) * sstep(-0.02, 0.03, e) + 0.9 * sstep(SWAP - 0.05, SWAP + 0.08, s);
  b.position.set(mix(FROM[0], ON[0], h), mix(FROM[1], ON[1], h) + 4 * h * (1 - h) * 0.62, mix(FROM[2], ON[2], h ** 1.5)); // up first, then in, so it clears the edge of the counter
 b.rotation.x = -0.35 * Math.sin(h * Math.PI);
  const w = pop * (1 + q * 0.5) * (1 - 0.7 * sstep(SWAP, SWAP + 0.08, s)); b.scale.set(w, pop * (1 - q), w);
  const r = clamp((s - SWAP) / (FLY - SWAP)), f = clamp((s - FLY) / (SELL_PAID - FLY)), k = f ** 1.5, end = sstep(SELL_PAID - 0.02, SELL_PAID + 0.09, s), size = mix(0.35, 1, sstep(0, 0.35, r)) * (1 - 0.3 * sstep(0.6, 1, f)) * (1 - 0.9 * end);
  const lx = to[0] - UP[0], lz = to[2] - UP[2], near = 1 - Math.min(1, 0.62 / (Math.hypot(lx, lz) || 1)), X = UP[0] + lx * near, Z = UP[2] + lz * near; // it stops at the front of the body, not inside it
  c.position.set(mix(mix(ON[0], UP[0], r), X, k), mix(mix(ON[1] + 0.22, UP[1], 1 - (1 - r) ** 1.2), to[1], k) + 2.6 * f * (1 - f), mix(mix(ON[2] + 0.1, UP[2], r), Z, k)); c.rotation.y = TAU * (1 - (1 - r) ** 2) + TAU * k; c.scale.setScalar(size);
}
const GAP = PAUSE / 2, LOOP = SELL_TIME + PAUSE; // gallery: a pause, one sale, a pause
function animate(g, t) { sell(g, ((t % LOOP) + LOOP) % LOOP - GAP, t); }

export default {
  id: 'md_seller', label: 'Seller', family: 'Signs and shops', size: [3.08, 3.44, 3.9],
  textFace: () => ({ node: 'face', ...FACE }),
  build(o = {}) {
    const cloth = hex(o.color, CLOTH), base = hex(o.wood, PINE), frame = hex(o.frame, FRAME), mat = hex(o.mat, MAT), goods = hex(o.goods, GOODS), m = new Model(), W = wood(base), WF = M(0xffffff, { tex: woodTex(base), glow: 0.1, rim: 0.12, offset: -2 }), C = M(0xffffff, { rim: 0.08 }), dark = ratio(frame, base);
    // ---- two posts from the ground to the sign, a counter in front of them: two end slabs, three broad boards front and back, one thick top
    for (const s of [-1, 1]) {
      m.add(plank(3.44, 0.24, 0.24, { seed: 4 + s, bevel: 0.025 }), W, { p: [s * POST[0], 1.72, POST[1]], tone: dark });
      m.add(plank(1.0, 0.8, 0.14, { seed: 8 + s, bevel: 0.02 }), W, { p: [s * 1.36, 0.5, 0.03], r: [0, Math.PI / 2, 0], tone: dark });
      for (let i = 0; i < 3; i++) m.add(cull(plank(2.62, 0.33, 0.07, { axis: 'x', seed: i + s * 5 + 20, col: [0, 2, 3][i], bevel: 0.02 }), (n) => Math.abs(n[0]) > 0.4 || n[2] < -0.5), W, { p: [0, 0.165 + i * 0.33, s > 0 ? 0.36 : -0.3], r: [0, s < 0 ? Math.PI : 0, 0] });
      // awning frame: a rafter on each post with one brace. Their tops end inside the thickness of the cloth
      m.add(plank(1.13, 0.1, 0.1, { axis: 'z', seed: 12 + s }), WF, { p: [s * POST[0], 2.549, 0.165], r: [0.26, 0, 0], tone: dark });
      m.add(plank(0.72, 0.08, 0.09, { seed: 15 + s }), WF, { p: [s * POST[0], 2.31, -0.13], r: [0.85, 0, 0], tone: dark });
    }
    m.add(plank(3.06, 0.98, 0.12, { axis: 'x', seed: 3, col: 0, bevel: 0.03 }).rotateX(-Math.PI / 2), W, { p: [0, TOP - 0.06, 0.12], tone: dark });
    m.add(plank(2.78, 0.1, 0.09, { axis: 'x', seed: 17 }), WF, { p: [0, 2.38, 0.68], r: [0.361, 0, 0], tone: dark });
    // ---- awning: five wide stripes
    // The underside and the frame below it (WF) are pushed back a little in depth: seen nearly edge on they would otherwise shine through the thin cloth as a dotted line
    const under = M(0xffffff, { rim: 0.08, offset: -2 }), out = (n) => n[1] > 0.5 || n[2] > 0.5 || Math.abs(n[0]) > 0.5;
    for (let i = 0; i < 5; i++) for (const [mt, drop] of [[C, (n) => !out(n)], [under, out]]) m.add(cull(stripe(-1.53 + i * 0.612, -1.53 + (i + 1) * 0.612, i === 0 ? -1 : i === 4 ? 1 : 0), drop), mt, { tone: i % 2 ? CREAM : cloth, shade: (x, y, z, nx, ny) => (ny < -0.5 ? 0.8 : 1), ao: false });
    // ---- the sign: one cream board between the posts. Both faces are one mesh, so a new name shows on both
    m.add(plank(2.76, 0.632, 0.1, { axis: 'x', seed: 2, bevel: 0.008 }), C, { p: [0, SIGN - 0.006, POST[1] + 0.03], tone: CREAM, ao: false });
    const face = m.node('face', [0, SIGN, POST[1] + 0.085]), FM = M(0xffffff, { tex: words(String(o.name || 'SELL')), glow: 0.25 });
    for (const s of [1, -1]) m.add(panel(FACE.w, FACE.h), FM, { in: face, p: [0, 0, s > 0 ? 0 : -0.11], r: [0, s < 0 ? Math.PI : 0, 0], ao: false, shadow: false });
    // ---- one stack of coins: four plain solid discs
    const X = 0.85, Z = 0.12, G = M(0xffc012, { kind: 'gloss', reflect: 0.12, glow: 0.3 }), R = 0.25, H = 0.085;
    for (let i = 0; i < 4; i++) m.add(lathe([[0, 0], [R - 0.02, 0], [R, 0.015], [R, H - 0.015], [R - 0.02, H], [0, H]], { seg: 36, fillet: 0, cos: 0.7 }), G, { p: [X + [0, 0.03, -0.015, 0.015][i], TOP + i * H, Z + [0, 0.01, -0.02, 0][i]], ao: false, shade: i % 2 ? 0.94 : 1 });
    coin(m, 0.33, { in: m.node('coin', UP) }, { seg: 28 });
    // ---- the goods: a plump tied sack that could hold anything, pivot under its base
    const sack = m.node('goods', FROM), part = (p, tone) => m.add(lathe(p, { seg: 20, fillet: 0, cos: 0.2 }), C, { in: sack, tone, ao: false, shade: (x, y) => mix(0.82, 1, sstep(0, 0.25, y)) });
    part([[0, 0], [0.25, 0], [0.33, 0.09], [0.33, 0.2], [0.25, 0.35], [0.09, 0.47]], goods); part([[0.08, 0.44], [0.125, 0.45], [0.125, 0.51], [0.08, 0.52]], CREAM); part([[0.09, 0.5], [0.18, 0.63], [0.13, 0.65], [0, 0.56]], tint(goods, 0.05, 0, 0.01));
    // ---- the pad: a flat disc with a plain raised ring
    m.add(lathe([[1.27, 0.035], [0, 0.035]], { seg: 56, fillet: 0 }), C, { p: PAD, ao: false, tone: tint(mat, 0.03, 0, 0.002) });
    m.add(lathe([[1.4, 0], [1.4, 0.05], [1.38, 0.07], [1.24, 0.07], [1.22, 0.05], [1.22, 0.02]], { seg: 56, fillet: 0, cos: 0.7 }), C, { p: PAD, ao: false, tone: tint(mat, -0.05, 0, -0.018) });
    const g = m.done({ ao: 0.26, reach: 0.3 }); animate(g, 0); return g;
  },
  animate,
  variants: [{ label: 'Pink', opts: {} }, { label: 'Teal', opts: { color: 'teal' } }, { label: 'Grape, own name', opts: { color: 'grape', name: 'Berry Barn', goods: '#3f9ee8' } }],
  palette: [{ key: 'color', label: 'Cloth', design: '#ff5a7a' }, { key: 'wood', label: 'Boards', design: '#dea75f' }, { key: 'frame', label: 'Frame', design: '#9c5a34' }, { key: 'mat', label: 'Pad', design: '#ffc928' }, { key: 'goods', label: 'Goods sack', design: '#e23a48' }],
  hitbox: [
    { type: 'box', size: [3.06, 1.1, 1.17], pos: [0, 0, 0.025], note: 'counter, stand on it' },
    { type: 'box', size: [0.24, 2.34, 0.24], pos: [-POST[0], 1.1, POST[1]], note: 'left post' }, { type: 'box', size: [0.24, 2.34, 0.24], pos: [POST[0], 1.1, POST[1]], note: 'right post' },
    { type: 'box', size: [3.06, 0.5, 1.18], pos: [0, 2.2, 0.23], bouncy: true, note: 'awning, bouncy' }, { type: 'box', size: [3, 0.7, 0.2], pos: [0, 2.72, POST[1]], note: 'sign board' },
    { type: 'cylinder', size: [1.4, 0.05], pos: PAD, note: 'flat selling pad' }, { type: 'cylinder', size: [1.7, 2], pos: PAD, sensor: true, note: 'stand on the pad to sell what you carry' },
  ],
  blurb: 'A plain counter under a striped awning and a big SELL board, with a yellow pad in front. Step on the pad and your goods hop onto the counter, squash, and a coin pops out and flies to you. The board can be read from behind too.',
  notes: 'Stand on the yellow pad to sell. A sack of goods hops onto the counter and turns into a coin that flies to the player; a sale takes about one and a half seconds. The counter, posts, sign and awning are solid and the awning is bouncy. The coin stack, the awning braces and the flying sack and coin can be walked through.',
};
