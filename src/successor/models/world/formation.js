// Parade marker. One idea: the drum major's kit, left on its parade pad: the mace carries the pennant, a clockwork drum.
//
// Nodes: `mace` (bobs in march time; in it the pennant strips flag0..2), `stickL`, `stickR` (drumsticks).
// Options (the old part's own): shape 'loop' | 'circle' | 'line' | 'track' = the route on the pennant; count = gold studs round the pad.
import { Model, M, C, V3, TAU, mix, clamp, lathe, tube, ring, ball, extrude, metreUV, warp, picture } from '../worldkit.js';
import { enamel, pennant, flutter } from './_levelflow.js';

const VIOLET = 0x7a55f0, DEEP = 0x5a37c4, PINK = 0xff4f7e, CREAM = 0xfff3d8, GOLD = 0xffd648, R = 0.5, TOP = 0.125, DZ = -0.18, DR = 0.215, DH = 0.3;

// the route in thick paint on the pennant
const cloth = (shape) => picture('formation-pennant-' + shape, 256, 160, (g, w, h) => {
  g.fillStyle = '#ff4f7e'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd23c'; g.fillRect(0, 0, w * 0.09, h);
  g.strokeStyle = g.fillStyle = '#fff6e0'; g.lineWidth = 15; g.lineCap = 'round'; g.lineJoin = 'round'; const x = w * 0.4, y = h / 2;
  const head = (px, py, a) => { g.save(); g.translate(px, py); g.rotate(a); g.beginPath(); g.moveTo(26, 0); g.lineTo(-12, -24); g.lineTo(-12, 24); g.closePath(); g.fill(); g.restore(); };
  g.beginPath();
  if (shape === 'circle') { g.arc(x, y, 43, -0.5, 4.5); g.stroke(); head(x - 1, y - 43, -0.1); }
  else if (shape === 'line') { g.moveTo(x - 52, y); g.lineTo(x + 34, y); g.stroke(); head(x + 44, y, 0); }
  else if (shape === 'track') { g.moveTo(x - 56, y + 26); g.bezierCurveTo(x - 20, y - 78, x + 2, y + 84, x + 40, y - 8); g.stroke(); head(x + 45, y - 22, -1.05); }
  else { g.moveTo(x + 46, y - 6); g.lineTo(x + 46, y + 38); g.lineTo(x - 46, y + 38); g.lineTo(x - 46, y - 38); g.lineTo(x + 8, y - 38); g.stroke(); head(x + 22, y - 38, 0); }
});

function drum(m, e) {
  const at = (y) => ({ p: [0, TOP + y, DZ] });
  m.add(metreUV(lathe([[0, 0], [DR, 0], [DR + 0.012, DH / 2], [DR, DH], [0, DH]], { seg: 24, fillet: 0.01, steps: 1 })), e, { ...at(0), tone: VIOLET });
  for (const y of [0.032, DH - 0.024]) m.add(ring(0, DR + 0.012, DR + 0.012, 0.03, 0.038, { seg: 6, rings: 20, square: 3 }), e, { ...at(y), tone: GOLD });
  m.add(lathe([[0, 0], [DR - 0.004, 0], [DR - 0.02, 0.02], [0, 0.03]], { seg: 22, fillet: 0.012, steps: 1 }), e, { ...at(DH - 0.005), tone: CREAM });
  // zigzag cord with a leather tug on every V
  const n = 7, r = DR + 0.026; for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const a = i / n * TAU, b = a + s * TAU / n / 2, A = [Math.sin(a) * r, 0.072, Math.cos(a) * r], B = [Math.sin(b) * r, DH - 0.06, Math.cos(b) * r], c = (a + b) / 2, k = r + 0.012;
    m.add(tube([A, [Math.sin(c) * k, DH / 2 + 0.006, Math.cos(c) * k], B], 0.015, 0.015, { seg: 5, rings: 2, caps: false }), e, { ...at(0), tone: CREAM });
  }
}

export default {
  id: 'formation', label: 'Parade', family: 'Zones and markers', size: [1, 0.4, 1],
  build(opts = {}) {
    const m = new Model(), e = enamel(), shape = ['loop', 'circle', 'line', 'track'].includes(opts.shape) ? opts.shape : 'loop', n = clamp(Math.round(opts.count ?? 4) || 4, 1, 12);
    // pad: foot, plump rim, cream field
    m.add(lathe([[0, 0], [R - 0.025, 0], [R - 0.02, 0.05], [0.4, 0.06]], { seg: 30, fillet: 0, steps: 1 }), e, { tone: DEEP });
    m.add(metreUV(lathe([[0.4, 0.035], [R - 0.01, 0.035], [R + 0.015, 0.09], [R - 0.02, 0.145], [0.42, 0.145], [0.4, 0.1]], { seg: 30, fillet: 0.03, steps: 1 })), e, { tone: PINK });
    m.add(metreUV(lathe([[0.42, 0.08], [0.41, TOP], [0.2, TOP], [0, TOP]], { seg: 30, fillet: 0, steps: 1 })), e, { tone: CREAM });
    // one gold stud for each marcher, evenly spaced like the parade itself
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU; m.add(ball(0.034, 9, 5, 1, 0.65, 1), e, { tone: GOLD, p: [Math.sin(a) * 0.462, 0.145, Math.cos(a) * 0.462] }); }
    // painted arrow: the way the line sets off
    const arrow = [[-0.1, 0.06, 0.03], [0.1, 0.06, 0.03], [0.1, 0.17, 0.015], [0.235, 0.17, 0.035], [0, 0.385, 0.035], [-0.235, 0.17, 0.035], [-0.1, 0.17, 0.015]];
    m.add(extrude(arrow.map(([x, y, r]) => [x, -y, r]).reverse(), 0.05, { bevel: 0.018, bseg: 2 }), e, { p: [0, TOP + 0.012, 0], r: [-Math.PI / 2, 0, 0], tone: VIOLET });
    drum(m, e);
    // clockwork drumsticks: each hinges on a gold bracket on the back of the hoop
    for (const s of [-1, 1]) {
      const px = s * 0.125, pz = DZ - 0.185, py = TOP + DH + 0.085, st = m.node(s < 0 ? 'stickL' : 'stickR', [px, py, pz]), tip = [-s * 0.075, -0.018, 0.27];
      m.add(tube([[px, TOP + DH - 0.05, pz - 0.035], [px, TOP + DH + 0.03, pz - 0.03], [px, py, pz]], 0.024, 0.02, { seg: 7, rings: 3 }), e, { tone: GOLD });
      m.add(ball(0.04, 9, 6), e, { in: st, tone: PINK });
      m.add(tube([[0, 0, 0], tip], (v) => mix(0.024, 0.017, v), undefined, { seg: 7, rings: 2 }), e, { in: st, tone: 0xffd9a0 });
      m.add(ball(0.04, 9, 6), e, { in: st, p: tip, tone: 0xfff6e0 });
    }
    // the mace: socket in the pad, twisted staff, big gold head with a crown of ribs
    const X = -0.34, Z = -0.27;
    m.add(lathe([[0, 0], [0.075, 0], [0.08, 0.03], [0.05, 0.08], [0, 0.08]], { seg: 12, fillet: 0.014, steps: 1 }), e, { p: [X, TOP, Z], tone: GOLD });
    const mc = m.node('mace', [X, TOP + 0.05, Z], undefined, [-0.05, 0, 0.07]);
    m.add(tube([[0, 0, 0], [0, 0.72, 0]], (v) => 0.027 + 0.004 * Math.sin(v * 9), undefined, { seg: 8, rings: 8 }), e, { in: mc, tone: CREAM });
    { const pts = []; for (let i = 0; i <= 18; i++) { const a = i / 18 * TAU * 2.5; pts.push([Math.sin(a) * 0.028, 0.06 + i / 18 * 0.27, Math.cos(a) * 0.028]); } m.add(tube(pts, 0.014, 0.014, { seg: 4, rings: 20 }), e, { in: mc, tone: PINK }); }
    m.add(lathe([[0, 0], [0.05, 0], [0.065, 0.03], [0.045, 0.06], [0, 0.06]], { seg: 12, fillet: 0.012, steps: 1 }), e, { in: mc, p: [0, 0.7, 0], tone: PINK });
    m.add(warp(ball(0.125, 16, 8), (v) => { const a = Math.atan2(v.x, v.z), q = 1 + 0.07 * Math.cos(a * 8); v.x *= q; v.z *= q; }, 0), e, { in: mc, p: [0, 0.855, 0], tone: GOLD });
    m.add(ball(0.04, 8, 6), e, { in: mc, p: [0, 0.98, 0], tone: PINK });
    pennant(m, 'flag', M(0xffffff, { tex: cloth(shape), glow: 0.26 }), { parent: mc, p: [0.024, 0.525, 0], len: 0.58, h: 0.33, notch: 0.13, cuts: [0, 0.16, 0.34, 1] });
    for (const y of [0.37, 0.68]) m.add(ring(0, 0.032, 0.032, 0.013, 0.018, { seg: 6, rings: 10, n: 8 }), e, { in: mc, p: [0, y, 0], tone: GOLD });
    return m.done({ ao: 0.45 });
  },
  animate(group, t) {
    flutter(group, 'flag', t); const g = (n) => group.getObjectByName(n), beat = t * 2; // two beats a second: left, right
    const L = g('stickL'), Rr = g('stickR'), lift = (u) => { const q = ((u % 1) + 1) % 1; return Math.sin(clamp(q) * Math.PI) ** 1.4; };
    L.rotation.x = -0.75 * lift(beat / 2); Rr.rotation.x = -0.75 * lift(beat / 2 + 0.5);
    const mc = g('mace'), b = Math.abs(Math.sin(beat * Math.PI / 2)); mc.position.y = TOP + 0.05 + 0.03 * b; mc.rotation.z = 0.07 + 0.045 * Math.sin(beat * Math.PI / 2);
  },
  variants: [
    { label: 'Loop route, four marchers', opts: { shape: 'loop', count: 4 } },
    { label: 'Circle route, eight marchers', opts: { shape: 'circle', count: 8 } },
    { label: 'Straight line, three marchers', opts: { shape: 'line', count: 3 } },
    { label: 'Follows a track, twelve marchers', opts: { shape: 'track', count: 12 } },
  ],
  // only seen in the editor: the game shows the marching creatures, not the marker, so nothing may block Pip
  hitbox: [{ type: 'cylinder', size: [0.51, 0.15], pos: [0, 0, 0], sensor: true, note: 'pad, to click on in the editor; never blocks Pip' }, { type: 'cylinder', size: [0.25, 0.32], pos: [0, 0.13, DZ], sensor: true, note: 'drum' }, { type: 'cylinder', size: [0.11, 1.0], pos: [-0.34, 0.13, -0.32], sensor: true, note: 'mace' }],
  notes: "The drum major's kit on a parade pad. The violet arrow shows the way the line sets off, the pennant shows the kind of route (loop, circle, line or track), and there is one gold stud for each marcher, up to twelve. Two clockwork sticks beat the drum and the mace bobs in march time. It is an editor marker: in play you only see the creatures, so it never blocks Pip.",
};
