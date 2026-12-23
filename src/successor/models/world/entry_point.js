import { Model, M, C, V3, TAU, lathe, tube, ring, ball, extrude, heartPts, rbox, paint, warp } from '../worldkit.js';
import { POLE, TAN, enamel, padArrow, poleFoot, bobble } from './_levelflow.js';

const top = () => 0.212;
// braided straw: fat chevron strands running round the coils. White based.
const braid = () => paint('entry-braid', 64, 64, [0.25, 0.25], (g, w, h) => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; for (let i = -1; i < 4; i++) { g.strokeStyle = 'rgba(190,120,50,0.42)'; g.lineWidth = 6; g.beginPath(); g.moveTo(i * 32 - 8, -8); g.lineTo(i * 32 + 32, h + 8 - 32); g.moveTo(i * 32 - 40, -8); g.lineTo(i * 32 + 32, h + 8); g.stroke(); } });
const arch = (w, h, g = 0) => { const r = w / 2 + g, o = [[-r, -g, 0.03], [r, -g, 0.03]]; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; o.push([Math.cos(a) * r, h - w / 2 + Math.sin(a) * r, 0]); } return o; };
const HANG = [-0.1, 1.6, -0.66]; // the crook's tip, where the sign swings

export default {
  id: 'entry_point', label: 'Entrance', family: 'Level flow', size: [1.4, 0.3, 1.4],
  build() {
    const m = new Model(), e = enamel(), straw = M(0xffe2a0, { tex: braid() });
    // eight puffy petals on a darker foot
    m.add(lathe([[0, 0], [0.6, 0], [0.61, 0.07], [0, 0.1]], { seg: 24, fillet: 0.02, steps: 1 }), e, { tone: C.magenta });
    for (let i = 0; i < 8; i++) {
      const g = warp(ball(1, 16, 8), (v) => { const k = 0.222 + v.z * 0.045; v.x *= k; v.z *= 0.225; v.y = Math.sign(v.y) * Math.pow(Math.abs(v.y), v.y < 0 ? 0.42 : 0.75) * 0.097; }, -1);
      m.add(g, e, { p: [Math.sin(i / 8 * TAU) * 0.505, 0.098, Math.cos(i / 8 * TAU) * 0.505], r: [0, i / 8 * TAU, 0], tone: i % 2 ? 0xff9cc4 : C.pink });
    }
    // woven rug: three fat coils
    const prof = [[0.47, 0.1]]; for (let k = 0; k < 3; k++) { const r = 0.47 - k * 0.095; prof.push([r, 0.185, 0.03], [r - 0.02, 0.215, 0.03], [r - 0.075, 0.215, 0.03], [r - 0.095, 0.19, 0.01]); } prof.push([0, 0.2]);
    m.add(lathe(prof, { seg: 32, fillet: 0.02, steps: 1, cos: 0 }), straw);
    padArrow(m, C.magenta, C.white, top, { s: 0.94 });
    // crook
    poleFoot(m, 0.17);
    m.add(tube([[POLE[0], 0.22, POLE[1]], [-0.53, 0.65, -0.52], [-0.54, 1.2, -0.61], [-0.45, 1.62, -0.65], [-0.27, 1.76, -0.66], [-0.1, 1.68, -0.66]], (v) => 0.044 - 0.012 * v, (v) => 0.044 - 0.012 * v, { seg: 8, rings: 24 }), e, { tone: TAN });
    bobble(m, [-0.085, 1.665, -0.66], 0.08);
    // hanging sign: a tiny doorway with its door ajar
    const s = m.node('sign', HANG), W = 0.34, H = 0.5, y0 = -0.68;
    m.add(ring(0, 0.04, 0.04, 0.013, 0.013, { seg: 6, rings: 12, n: 8 }), e, { tone: C.gold, in: s, p: [0, -0.075, 0], r: [Math.PI / 2, 0, 0] });
    const jamb = W / 2 + 0.03, arc = Array.from({ length: 9 }, (_, i) => { const a = Math.PI - i / 8 * Math.PI; return [Math.cos(a) * jamb, H - W / 2 + Math.sin(a) * jamb, 0]; });
    m.add(tube([[-jamb, -0.05, 0], ...arc, [jamb, -0.05, 0]], 0.066, 0.042, { seg: 10, rings: 22, square: 3, up: V3(-1, 0, 0) }), e, { in: s, tone: 0xfff8e8, p: [0, y0, 0] });
    m.add(extrude(arch(W, H, 0.01), 0.04, { bevel: 0.005, bseg: 1 }), M(C.yellow, { glow: 0.45 }), { in: s, p: [0, y0, -0.012] });
    m.add(extrude(arch(W, H, 0.01), 0.04, { bevel: 0.005, bseg: 1 }), e, { in: s, tone: C.pink, p: [0, y0, -0.048] });                     // back of the sign
    m.add(extrude(heartPts(0.19, 18), 0.04, { bevel: 0.012, bseg: 1 }), e, { in: s, tone: C.cream, p: [0, y0 + 0.27, -0.072] });
    m.add(rbox(W + 0.17, 0.06, 0.2, 0.025), e, { tone: C.gold, in: s, p: [0, y0 - 0.063, 0.005] });
    const d = m.node('door', [-W / 2 + 0.01, y0, 0.045], s);
    const heart = heartPts(0.15, 20).map(([x, y]) => [x + W / 2 - 0.01, y + 0.33, 0]);
    m.add(extrude(arch(W - 0.02, H - 0.01).map(([x, y, r]) => [x + W / 2 - 0.01, y, r]), 0.045, { bevel: 0.014, holes: [heart.reverse()] }), e, { in: d, tone: C.magenta });
    m.add(ball(0.028, 8, 6), e, { tone: C.gold, in: d, p: [W - 0.07, 0.2, 0.035] });
    return m.done();
  },
  animate(group, t) {
    const s = group.getObjectByName('sign'), d = group.getObjectByName('door'); if (!s || !d) return;
    s.rotation.z = 0.09 * Math.sin(t * 2.1); s.rotation.x = 0.04 * Math.sin(t * 2.1 + 1); d.rotation.y = -0.5 - 0.2 * Math.sin(t * 2.1 - 0.7);
  },
  hitbox: [{ type: 'cylinder', size: [0.71, 0.21], pos: [0, 0, 0], note: 'the pad, stand on it' }, { type: 'cylinder', size: [0.07, 1.3], pos: [-0.51, 0.21, -0.56], note: 'pole' }],
  notes: 'The sister of the Start pad: a flower of puffy petals around a woven welcome rug, with the same arrow for the way Pip will face. A tiny doorway with a heart window hangs from a crook, swings gently and never quite shuts. The pad and the pole are solid; the little sign is not.',
};
