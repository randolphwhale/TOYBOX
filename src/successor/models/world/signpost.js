import { Model, M, C, V3, TAU, rng, rbox, loft, tube, extrude, ball, lump, blade, panel, picture, ring, turnUV, shiftUV, mats } from '../worldkit.js';
import { timber, rivet } from './_doors.js';
// The crossroads sign. The game writes the maker's words on the node called `face` (two planes, front and back; see `textFace` below).
const PLANK = 0xf0ad62, FRAME = 0xc06a38, POST = 0xd08a50, CAP = 0x4b86ea, PAPER = 0xfff6dc;
const HH = 0.47; // half height of the plank board

// sample words, the way the game writes them: big dark letters on the pale panel
const words = (text, w, h) => picture(`signpost_${text}_${w}`, 256, Math.round(256 * h / w), (g, W, H) => {
  g.fillStyle = '#fff6dc'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle'; let px = Math.round(H * 0.5);
  const F = () => { g.font = `800 ${px}px system-ui, "Segoe UI", Roboto, sans-serif`; }; F(); while (px > 12 && g.measureText(text).width > W * 0.84) { px--; F(); }
  g.fillStyle = '#5a2f1c'; g.fillText(text, W / 2, H * 0.53);
});
// inset a counter-clockwise polygon by d (mitred)
const inset = (P, d) => P.map((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], n = (s, e) => { const l = Math.hypot(e[0] - s[0], e[1] - s[1]); return [-(e[1] - s[1]) / l, (e[0] - s[0]) / l]; }, u = n(a, p), v = n(p, b), k = d / (1 + u[0] * v[0] + u[1] * v[1]); return [p[0] + (u[0] + v[0]) * k, p[1] + (u[1] + v[1]) * k]; });
// chip carving: little nicks at an even pitch along the outer edge
const nicked = (P, pitch = 0.19, deep = 0.026) => P.flatMap((p, i) => { const b = P[(i + 1) % P.length], dx = b[0] - p[0], dy = b[1] - p[1], l = Math.hypot(dx, dy), n = Math.max(1, Math.round(l / pitch)), o = [[p[0], p[1], 0.05]], at = (s, q) => [p[0] + dx / l * s - dy / l * q, p[1] + dy / l * s + dx / l * q, 0]; for (let k = 1; k < n; k++) { const s = l * k / n; o.push(at(s - 0.026, 0), at(s, deep), at(s + 0.026, 0)); } return o; });

function board(m, node, { arrow, hw, tw, th, y, seed = 3 }) {
  const W = timber(), R = rng(seed), H = 0.36, tip = hw + 0.13, neck = hw - 0.24;
  const F = arrow ? [[-hw + 0.02, -H], [neck, -H], [tip, 0], [neck, H], [-hw + 0.02, H], [-hw + 0.13, 0]] : [[-hw + 0.1, -H], [hw - 0.1, -H], [hw - 0.1, H], [-hw + 0.1, H]];
  const right = (q) => (arrow ? neck + 0.08 + (tip - neck + 0.02) * (1 - Math.abs(q) / HH) : hw), left = (q) => (arrow ? -hw - 0.07 + 0.12 * (1 - Math.abs(q) / HH) : -hw);
  // three fat planks, sawn by hand: no two the same length, no end quite square
  const cut = [-HH, -0.165, 0.15, HH], over = arrow ? [[0, 0], [0, 0], [0, 0]] : [[0.07, -0.02], [-0.045, 0.06], [0.035, -0.05]], tones = [0xf2ab5c, 0xffc27a, 0xffd08c];
  for (let i = 0; i < 3; i++) {
    const a = cut[i] + 0.004, b = cut[i + 1] - 0.004, [l, r] = over[i], j = () => (R() - 0.5) * (arrow ? 0.025 : 0.06), sag = (R() - 0.5) * 0.025, mid = arrow && i === 1;
    const o = [[left(a) - l + j(), a, 0.04], [0, a + (i ? 0 : sag - 0.012), 0.3], [right(a) + r + j(), a, 0.04], ...(mid ? [[right(0), 0, 0.05]] : []), [right(b) + r + j(), b, 0.04], [0, b + (i < 2 ? 0 : 0.014), 0.3], [left(b) - l + j(), b, 0.04], ...(mid ? [[left(0), 0, 0.03]] : [])];
    m.add(shiftUV(turnUV(extrude(o, 0.2 + (i === 1 ? 0.012 : 0), { bevel: 0.036, steps: 2, bseg: 1 })), R() * 3, R() * 5), W, { in: node, p: [0, y, 0], tone: tones[i] });
  }
  // pale writing panel inside a chip-carved frame, the same on both sides
  m.add(extrude(inset(F, 0.05), 0.236, { bevel: 0.01, bseg: 1, steps: 2 }), M(PAPER, { glow: 0.22 }), { in: node, p: [0, y, 0], ao: false });
  m.add(turnUV(extrude(nicked(F), 0.32, { bevel: 0.03, bseg: 1, steps: 1, holes: [inset(F, 0.085).map((p) => [...p, 0.05]).reverse()] })), W, { in: node, p: [0, y, 0], tone: FRAME, shade: (x, q, z, nx, ny, nz) => 0.86 + 0.2 * Math.abs(nz) });
  const cx = arrow ? -0.0 : 0, nails = arrow ? [F[0], F[1], F[3], F[4]] : F, N = inset(F, 0.045);
  for (const s of [1, -1]) for (const p of nails) { const q = N[F.indexOf(p)]; m.add(rivet(0.058), W, { in: node, tone: CAP, p: [q[0], y + q[1], s * 0.152], r: [0, s < 0 ? Math.PI : 0, 0] }); }
  const f = m.node('face', [cx, y, 0], node), mat = M(0xffffff, { tex: words('This way!', tw, th), glow: 0.22 });
  for (const s of [1, -1]) m.add(panel(tw, th), mat, { in: f, p: [0, 0, s * 0.1215], r: [0, s < 0 ? Math.PI : 0, 0], ao: false, shadow: false });
}
// roughly squared post, fat at the foot
function post(m, node, x, top) { const W = timber();
  m.add(loft([[-0.03, 0.17, 0.17, 0, 4.5], [0.1, 0.155, 0.155, 0, 4.5], [0.4, 0.118, 0.118, 0, 4.5, 0.012], [top * 0.6, 0.108, 0.108, 0, 4.5, -0.008], [top, 0.112, 0.105, 0, 4.5]], { seg: 16, rings: 8 }), W, { in: node, p: [x, 0, 0], tone: POST });
}
// pointed painted cap on a cream collar
function cap(m, node, x, y) { const W = timber();
  m.add(rbox(0.32, 0.08, 0.32, 0.03, { seg: 1 }), W, { in: node, p: [x, y, 0], tone: C.cream });
  m.add(loft([[0, 0.2, 0.2, 0, 4], [0.06, 0.205, 0.205, 0, 4], [0.15, 0.125, 0.125, 0, 3.4], [0.29, 0.022, 0.022, 0, 2, 0.015]], { seg: 16, rings: 8 }), M(CAP, { tex: 'paint', kind: 'gloss' }), { in: node, p: [x, y + 0.07, 0] });
}
function lashing(m, node, x, y) { const rope = mats.rope(0xffdf9e);
  for (let i = 0; i < 3; i++) m.add(ring(0, 0.142, 0.142, 0.034, 0.034, { seg: 6, rings: 16 }), rope, { in: node, p: [x, y + i * 0.06, 0], r: [0.05 * (i - 1), i, 0.07] });
  m.add(ball(0.06, 8, 6), rope, { in: node, p: [x + 0.03, y + 0.05, 0.17] });
  for (const [a, b] of [[-0.09, -0.17], [0.1, -0.13]]) m.add(tube([[0.03, 0.04, 0.18], [0.03 + a * 0.7, -0.03, 0.2], [0.03 + a, b, 0.165]], (v) => 0.026 + 0.012 * v, undefined, { seg: 6, rings: 5 }), rope, { in: node, p: [x, y, 0] });
}
// grass, two pebbles and a daisy round the foot
function tuft(m, x) { const W = timber(), R = rng(8);
  for (let i = 0; i < 15; i++) { const a = i / 15 * TAU + R() * 0.3, k = 0.75 + R() * 0.6; m.add(blade(0.3 * k, 0.045, 0.11, 2), W, { p: [x + Math.sin(a) * 0.17, -0.02, Math.cos(a) * 0.17], r: [0, a, 0], tone: [C.leafLight, 0x5fcf48, C.lime][i % 3] }); }
  for (const [px, pz, r, s] of [[-0.27, 0.13, 0.12, 2], [0.24, -0.16, 0.1, 5]]) m.add(lump(r, { detail: 1, amp: 0.08, sq: 0.72, seed: s }), W, { p: [x + px, r * 0.45, pz], tone: C.stoneLight });
  const fx = x + 0.24, fy = 0.25, fz = 0.17; m.add(tube([[fx - 0.05, 0, fz - 0.03], [fx - 0.03, 0.13, fz - 0.02], [fx, fy, fz]], 0.017, undefined, { seg: 5, rings: 4 }), W, { tone: C.leaf });
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.add(ball(0.043, 5, 3, 1, 1, 0.5), W, { p: [fx + Math.cos(a) * 0.058, fy + Math.sin(a) * 0.055, fz + 0.01], r: [-0.35, 0, 0], tone: C.white }); } m.add(ball(0.04, 7, 5), W, { p: [fx, fy, fz + 0.03], tone: C.yellow });
}
// a snail who is following the sign, slowly
function snail(m, node, x, y) { const W = timber(), g = { in: node, tone: 0xffdca8 };
  m.add(tube([[-0.13, 0.012, 0], [-0.02, 0.03, 0], [0.09, 0.035, 0], [0.13, 0.12, 0]], (v) => 0.018 + 0.026 * Math.sin(Math.min(1, v * 1.25) * 1.75), undefined, { seg: 7, rings: 8 }), W, { ...g, p: [x, y, 0] });
  m.add(ball(0.05, 8, 6), W, { ...g, p: [x + 0.14, y + 0.13, 0] });
  for (const s of [-1, 1]) { m.add(tube([[0.145, 0.15, s * 0.02], [0.17, 0.225, s * 0.04]], 0.012, undefined, { seg: 5, rings: 1 }), W, { ...g, p: [x, y, 0] }); m.add(ball(0.022, 6, 5), W, { in: node, p: [x + 0.172, y + 0.235, s * 0.042], tone: C.ink }); }
  m.add(ball(0.115, 12, 8, 1, 1, 0.62), W, { in: node, p: [x - 0.02, y + 0.13, 0], tone: 0xff7f9e });
  for (const s of [1, -1]) m.add(tube(Array.from({ length: 13 }, (_, i) => { const t = i / 12, r = 0.012 + t * 0.075, a = t * 9; return V3(Math.cos(a) * r, Math.sin(a) * r, s * 0.072 * Math.sqrt(1 - (r / 0.118) ** 2)); }), 0.013, 0.01, { seg: 4, rings: 14, caps: false }), W, { in: node, p: [x - 0.02, y + 0.13, 0], tone: C.cream });
}
const HANG = { px: -0.82, cx: 0.18, y: 2.02 };
export default {
  id: 'signpost', label: 'Signpost', family: 'Signs and shops', size: [1.6, 2, 0.3],
  // for the game: draw the maker's text on the planes under node 'face' (front and back), this many metres wide and high
  textFace: ({ shape } = {}) => ({ node: 'face', w: shape === 'arrow' ? 1.24 : shape === 'hanging' ? 1.18 : 1.4, h: 0.53, bg: '#fff6dc', ink: '#5a2f1c' }),
  build({ shape = 'board' } = {}) {
    const m = new Model(), W = timber(), hang = shape === 'hanging', T = this.textFace({ shape });
    const n = m.node('post', [0, 0, 0], m.root, [0, 0, hang ? 0.02 : -0.075]);
    if (!hang) {
      const y = 1.4, bot = y - HH; post(m, n, 0, bot + 0.1);
      board(m, m.node('board', [0, y, 0], n, [0, 0, 0.05]), { arrow: shape === 'arrow', hw: 0.84, tw: T.w, th: T.h, y: 0 });
      for (const s of [-1, 1]) { const o = [[0.07, 0], [0.36, 0], [0.34, -0.09], [0.2, -0.13], [0.13, -0.3], [0.07, -0.34]].map(([a, b]) => [a * s, b]); m.add(extrude(s > 0 ? o.reverse() : o, 0.15, { bevel: 0.03, round: 0.05, bseg: 1 }), W, { in: n, p: [0, bot + 0.02, 0], tone: FRAME }); }
      lashing(m, n, 0, 0.42); cap(m, n, 0.025, y + HH - 0.02); snail(m, n, -0.5, y + HH - 0.035);
      tuft(m, 0);
    } else {
      const { px, cx, y } = HANG; post(m, n, px, 2.1); cap(m, n, px, 2.09); lashing(m, n, px, 0.5);
      m.add(loft([[-0.2, 0.08, 0.085, 0, 4.5], [0.3, 0.085, 0.085, 0, 4.5], [1.0, 0.078, 0.078, 0, 4.5], [1.74, 0.068, 0.07, 0, 4.5]], { seg: 12, rings: 4 }).rotateZ(-Math.PI / 2), W, { in: n, p: [px, y, 0], tone: FRAME });
      for (const x of [-0.21, 1.74]) m.add(ball(0.07, 8, 6, 0.75, 1, 1), W, { in: n, p: [px + x, y, 0], tone: CAP });
      snail(m, n, 0.4, y + 0.07);
      const s = m.node('sign', [cx, y, 0], n);
      board(m, s, { hw: 0.73, tw: T.w, th: T.h, y: -0.69 });
      for (const x of [-0.42, 0.42]) { const rope = mats.rope(0xffdf9e); m.add(ring(0, 0.1, 0.1, 0.03, 0.03, { seg: 5, rings: 10 }), rope, { in: s, p: [x, 0, 0], r: [0, 0, Math.PI / 2] }); m.add(tube([[x, -0.08, 0], [x, -0.26, 0]], 0.034, undefined, { seg: 6, rings: 1 }), rope, { in: s }); }
      tuft(m, px);
    }
    return m.done();
  },
  animate(g, t, { shape } = {}) { if (shape !== 'hanging') return; const s = g.getObjectByName('sign'); if (s) s.rotation.x = Math.sin(t * 1.7) * 0.11 + Math.sin(t * 3.4) * 0.02; },
  variants: [{ label: 'Arrow', opts: { shape: 'arrow' } }, { label: 'Hanging', opts: { shape: 'hanging' } }],
  hitbox: ({ shape } = {}) => shape === 'hanging' ? [
    { type: 'cylinder', size: [0.17, 2.35], pos: [HANG.px, 0, 0], note: 'post' }, { type: 'box', size: [2.04, 0.18, 0.2], pos: [0.0, 1.93, 0], note: 'arm' }, { type: 'box', size: [1.56, 0.96, 0.3], pos: [HANG.cx, 0.85, 0], note: 'hanging board' },
  ] : [
    { type: 'cylinder', size: [0.16, 1.0], pos: [0, 0, 0], note: 'post' }, { type: 'box', size: [shape === 'arrow' ? 1.56 : 1.78, 0.96, 0.32], pos: [shape === 'arrow' ? -0.08 : 0.06, 0.92, 0], note: 'board, stand on it' },
    ...(shape === 'arrow' ? [{ type: 'box', size: [0.42, 0.5, 0.32], pos: [0.84, 1.13, 0], note: 'arrow point' }] : []), { type: 'cylinder', size: [0.18, 0.34], pos: [0.16, 1.86, 0], note: 'cap' },
  ],
  notes: 'A thick crossroads sign: three hand sawn planks, a carved frame and a pale panel for your own words, on a slightly crooked post with a blue pointed cap. A small pink snail is following the directions. It also comes as an arrow and as a sign that swings gently from an arm. The post and board are solid, and the text shows on both sides.',
};
