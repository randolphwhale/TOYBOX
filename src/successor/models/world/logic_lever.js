// Big Lever: a fat enamel lever with a ball grip in a half moon housing. It swings left (moon, off) to right (sun, on) and turns a gear on each cheek.
import { Model, THREE, rbox, lathe, extrude, ball, warp, gearPts, starPts, heartPts } from '../worldkit.js';
import { wood, enamel, lit, HONEY, CREAM, DEEP } from './_logicfloor.js';

const PIVOT = [0, 0.43, 0], THROW = 0.7, RX = 0.76, RY = 0.55, Y0 = 0.1; // the arm leans 0.7 rad each way, as it always did
const moonDome = (kx, ky, y0, n = 16) => [[kx, y0, 0.05], ...Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI; return [Math.cos(a) * kx, Y0 + 0.02 + Math.sin(a) * ky, 0]; }), [-kx, y0, 0.05]];
const crown = (x) => Y0 + 0.02 + RY * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2)); // top of the housing at x

export function poseLever(g, k) { // k: 0 off, 1 on (a little over is a springy overshoot)
  const h = g.getObjectByName('handle'), s = g.getObjectByName('sunLit'), m = g.getObjectByName('moonLit'); if (h) h.rotation.x = -THROW + k * 2 * THROW; if (s) s.visible = k > 0.5; if (m) m.visible = k <= 0.5;
}
export default {
  id: 'logic_lever', label: 'Big Lever', family: 'Logic', size: [1.6, 2.2, 1.2],
  build({ state, color = 0x8a45e0 } = {}) {
    const m = new Model(), W = wood(), E = enamel(), G = lit();
    // `swing` turns the lever's own x axis across the piece, so the game still drives handle.rotation.x from -0.7 to 0.7
    const swing = m.node('swing', PIVOT, m.root, [0, Math.PI / 2, 0]), h = m.node('handle', [0, 0, 0], swing), sun = m.node('sunLit'), moon = m.node('moonLit');
    // foot and housing: two wooden cheeks with a real slot between them
    m.add(rbox(1.62, 0.115, 1.2, 0.05), E, { tone: color });
    for (const s of [-1, 1]) m.add(extrude(moonDome(RX - 0.02, RY, 0.08), 0.34, { bevel: 0.06, bseg: 3 }), W, { p: [0, 0, s * 0.31], tone: HONEY });
    m.add(extrude(moonDome(RX - 0.1, RY - 0.12, 0.08), 0.32, { bevel: 0.01, bseg: 1 }), W, { tone: DEEP });
    // lamp saddles close the ends of the slot
    for (const s of [-1, 1]) {
      const x = s * 0.54, y = crown(0.54), tilt = -s * 0.5, at = { p: [x, y - 0.03, 0], r: [0, 0, tilt] };
      m.add(lathe([[0.27, -0.12], [0.27, 0.03, 0.03], [0.2, 0.075, 0.03], [0.17, 0.06]], { seg: 16, fillet: 0.02, steps: 2 }), E, { ...at, tone: color, ao: false });
      const R = (g) => g.rotateX(-Math.PI / 2), up = (d) => ({ p: [x - Math.sin(tilt) * d, y - 0.03 + Math.cos(tilt) * d, 0], r: [0, 0, tilt], ao: false });
      m.add(R(new THREE.CircleGeometry(0.19, 16)), E, { ...up(0.062), tone: s > 0 ? 0x58b8f6 : 0x35479e });
      if (s > 0) for (const [mat, node, tones, k] of [[E, m.root, [0xe0a648, 0xf3cc7c], 1], [G, sun, [0xffc22e, 0xfff2a0], 1.05]]) { // a little sun
        m.add(R(extrude(starPts(0.185 * k, 0.12 * k, 8), 0.07 * k, { bevel: 0.02, round: 0.02, steps: 1, bseg: 1 })), mat, { ...up(0.075), in: node, tone: tones[0] });
        m.add(ball(0.115 * k, 12, 6, 1, 0.72, 1), mat, { ...up(0.1), in: node, tone: tones[1] });
      } else for (const [mat, node, tone, k] of [[E, m.root, 0x8ea2dc, 1], [G, moon, 0xfafcff, 1.05]]) { // a fat crescent moon
        const c = []; for (let i = 0; i <= 12; i++) { const a = 0.844 + i / 12 * (Math.PI * 2 - 1.688); c.push([(Math.cos(a) * 0.17 + 0.02) * k, Math.sin(a) * 0.17 * k, 0]); } for (let i = 1; i < 8; i++) { const a = -1.354 - i / 8 * (Math.PI * 2 - 2.708); c.push([(0.105 + Math.cos(a) * 0.13) * k, Math.sin(a) * 0.13 * k, 0]); }
        m.add(R(extrude(c, 0.09 * k, { bevel: 0.02, bseg: 1 }).rotateZ(-0.7)), mat, { ...up(0.085), in: node, tone });
      }
    }
    // the lever: gears on the cheeks turn with it, the arm swells into a collar, the ball is made for a mitten
    // (inside `handle`, x runs across the piece from back to front and the arm leans about it)
    for (const s of [-1, 1]) {
      m.add(extrude(gearPts(0.31, 8, 0.085), 0.13, { bevel: 0.028, round: 0.014, steps: 1, bseg: 1 }).rotateY(Math.PI / 2), E, { in: h, p: [s * 0.545, 0, 0], tone: 0xffc233, ao: false });
      m.add(lathe([[0.15, 0], [0.13, 0.05, 0.02], [0.07, 0.09, 0.03], [0, 0.095]], { seg: 12, steps: 2 }).rotateZ(-s * Math.PI / 2), E, { in: h, p: [s * 0.6, 0, 0], tone: color, ao: false });
    }
    m.add(lathe([[0.15, 0], [0.15, 0.3], [0.13, 0.4], [0.09, 1.0], [0.09, 1.14]], { seg: 14, fillet: 0.05 }), E, { in: h, tone: CREAM, ao: false });
    m.add(lathe([[0.1, 0.99], [0.17, 1.0], [0.18, 1.07], [0.12, 1.13]], { seg: 14, fillet: 0.02, steps: 2 }), E, { in: h, tone: 0xffc233, ao: false });
    m.add(ball(0.33, 18, 12), E, { in: h, p: [0, 1.4, 0], tone: color, ao: false });
    for (const s of [-1, 1]) m.add(warp(extrude(heartPts(0.27, 20), 0.05, { bevel: 0.015, bseg: 1 }), (v) => { v.z += Math.sqrt(0.33 ** 2 - v.x * v.x - v.y * v.y) - 0.002; }, 0.5).rotateY(s * Math.PI / 2), E, { in: h, p: [0, 1.4, 0], tone: CREAM, ao: false }); // somebody loves this lever
    const g = m.done({ ao: 0.45 }); poseLever(g, state === 'on' ? 1 : 0); return g;
  },
  animate(g, t, { state } = {}) {
    if (state) { poseLever(g, state === 'on' ? 1 : 0); return; }
    const P = 3.6, c = ((t % P) + P) % P, on = c < P / 2, u = on ? c : c - P / 2, d = 0.22; // half a turn of the clock each way, with a clunk at the end
    const k = u < d ? (u / d) ** 2 : 1 - Math.abs(Math.sin((u - d) * 16)) * Math.exp(-(u - d) * 9) * 0.1; poseLever(g, on ? k : 1 - k);
  },
  variants: [{ label: 'Off (moon lit)', opts: { state: 'off' } }, { label: 'On (sun lit)', opts: { state: 'on' } }, { label: 'Another colour', opts: { state: 'on', color: 0xf2383a } }],
  hitbox: ({ state } = {}) => { const s = state === 'on' ? 1 : -1, at = (d) => [s * Math.sin(THROW) * d, PIVOT[1] + Math.cos(THROW) * d, 0]; return [{ type: 'box', size: [1.62, 0.12, 1.2], note: 'foot' }, { type: 'box', size: [1.3, 0.38, 1.16], pos: [0, 0.12, 0], note: 'housing, same 0.5 m top as before' }, { type: 'box', size: [0.9, 0.14, 0.94], pos: [0, 0.5, 0], note: 'crown of the housing' },
    { type: 'box', size: [0.24, 0.85, 0.24], pos: at(0.3), rot: [0, 0, -s * THROW], note: 'the arm, moves with the handle' }, { type: 'sphere', size: [0.33], pos: at(1.4), note: 'the ball grip, moves with the handle' }]; },
  notes: 'A really big toy lever with a ball grip, sitting in a honey wood half moon. It swings from the moon lamp on the left (off) to the sun lamp on the right (on), and the golden gears on both cheeks turn with it. Everything is solid, and the solid shape of the arm and ball moves with them. The enamel can take the colour of its channel.',
};
