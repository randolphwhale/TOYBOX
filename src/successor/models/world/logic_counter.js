import { Model, M, extrude, rectPts, picture, clamp } from '../worldkit.js';
import { RED } from './_plain.js';
// COUNTER: a number card. Each signal flips it to the next number; the last number sends the signal on.
import { logicBody, logicHitbox, setLit, LOGIC } from './_p_logic.js';
const W = 0.98, H = 0.52, goal = (o) => Math.max(1, Math.round(o.target ?? 3));
const face = (n, N) => { const s = `${n}/${N}`; return M(0xffffff, { tex: picture('count' + s, 256, 136, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a3b52'; g.textAlign = 'center'; g.textBaseline = 'middle'; let k = 118; do g.font = `900 ${k}px "Trebuchet MS", system-ui, sans-serif`; while (g.measureText(s).width > w * 0.84 && (k -= 4) > 20); g.fillText(s, w / 2, h / 2 + k * 0.05); }), glow: 0.16 }); };
export default {
  id: 'logic_counter', label: 'Counter', family: 'Logic', size: [1.4, 0.6, 1.3],
  build(o = {}) {
    const m = new Model(), B = logicBody(m, { color: LOGIC.counter, inputs: 2, invert: o.invert, inColors: [undefined, RED] });
    const g = extrude(rectPts(W, H).map((p) => [...p, 0.11]), 0.16, { bevel: 0.045, steps: 2, bseg: 1 }), p = g.attributes.position, u = g.attributes.uv; // the picture runs over the edges, which are plain white
    for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5);
    m.add(g, face(0, goal(o)), { in: m.node('card', [0, B.cy - 0.05, 0.08], B.face), ao: false });
    return m.done({ ao: 0.35 });
  },
  // opts.count = the number (a fraction shows the flip to the next one), opts.target, opts.a / b = count and reset signals. Without count it plays a demo.
  animate(g, t, o = {}) {
    const N = goal(o); let c, a = !!o.a, b = !!o.b;
    if (o.count != null) c = clamp(o.count, 0, 999); else { const beat = 1, n = Math.min(N, 5), T = (n + 2) * beat, q = ((t % T) + T) % T, i = Math.floor(q / beat), f = q - i * beat; a = i > 0 && i <= n && f < 0.4; b = i === 0 && f < 0.4; c = i === 0 ? (f < 0.35 ? N - 1 + f / 0.35 : 0) : Math.min(N, N - n + Math.min(i, n) - (i <= n && f < 0.35 ? 1 - f / 0.35 : 0)); if (b && f < 0.35) c = f / 0.35 < 0.5 ? N : 1e-3; }
    const i = Math.floor(c + 1e-6), f = c - i, turn = f > 1e-5 ? f : 0, n = turn >= 0.5 ? i + 1 : i, C = g.getObjectByName('card');
    C.rotation.x = -(turn < 0.5 ? turn : turn - 1) * Math.PI; C.position.z = 0.08 + 0.3 * Math.sin(turn * Math.PI); C.children[0].material = face(n, N);
    setLit(g, 'in0', a); setLit(g, 'in1', b); setLit(g, 'out0', c >= N !== !!o.invert);
  },
  variants: [{ label: 'Nothing counted', opts: { count: 0 } }, { label: 'Two of three', opts: { count: 2, a: true } }, { label: 'Full, signal out', opts: { count: 3 } }, { label: 'Bigger target', opts: { count: 12, target: 25 } }, { label: 'Inverted, nothing counted', opts: { count: 0, invert: true } }],
  hitbox: () => logicHitbox({ symbol: [W, 0.16, H], cy: -0.14 }),
  notes: 'A white number card that shows how many of how many. Each signal flips it to the next number, and the arrow lights when it is full. The lamp with the red collar is reset and puts it back to zero.',
};
