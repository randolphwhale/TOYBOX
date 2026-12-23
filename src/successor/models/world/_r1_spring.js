// Spring Pad: a big fat coil on a heavy foot, with a small puffy cushion riding on top. Nodes: `coil` (pivot at its foot, scale y) and
// `top` (pivot where it sits on the coil). Rest pose: coil foot at FOOT, coil length SPAN.
import { Model, M, C, V3, TAU, clamp, mix, sstep, roundPath, skinGrid, loft, lathe, tube, ring, ball, extrude, heartPts, rbox } from '../worldkit.js';

const FOOT = 0.08, SPAN = 0.52, GORES = 8;
const LOOK = {
  berry: { skin: 0xff2f7c, band: 0x6a2fc4, trim: 0xfff0cf, coil: 0xffc61e, base: 0x4a35c4, lip: 0x7c5cf0 },
  sky: { skin: 0x1a8cff, band: 0x1f55c4, trim: 0xfff0cf, coil: 0xff8a1c, base: 0x2b4aa8, lip: 0x5f8bec },
  grape: { skin: 0x9540ff, band: 0x0f8f86, trim: 0xfff0cf, coil: 0xffc61e, base: 0x14b3a6, lip: 0x3fe0cc },
};

// The cushion: a turned profile whose panels swell between eight pinched seams.
const seam = (a) => Math.pow(1 - Math.abs(Math.sin(a * GORES / 2)), 2.2);
function cushion() {
  const P = roundPath([[0.5, 0.03], [0.585, 0.035], [0.63, 0.14], [0.4, 0.165], [0.24, 0.165, 0], [0.02, 0.165]], 0.09, 2, false);
  return skinGrid(GORES * 5, P.length - 1, (u, v) => {
    const [r, y] = P[Math.round(v * (P.length - 1))], a = u * TAU, k = seam(a) * sstep(0.28, 0.45, r) * sstep(0.05, 0.09, y);
    const R = r - k * 0.05 * sstep(0.4, 0.6, r);
    return V3(Math.sin(a) * R, y - k * 0.035, Math.cos(a) * R);
  }, { capB: true });
}
// The emblem: a fat raised spiral, the coil seen from above.
function swirl() {
  const pts = Array.from({ length: 26 }, (_, i) => { const t = i / 25, a = 0.4 + t * TAU * 1.55, r = mix(0.065, 0.3, t); return V3(Math.sin(a) * r, 0.168 - 0.004 * t, Math.cos(a) * r); });
  const end = (v) => Math.sqrt(clamp(1 - Math.pow(Math.max(0, 0.045 - Math.min(v, 1 - v)) / 0.045, 2), 0.06));
  return tube(pts, (v) => 0.055 * end(v), (v) => 0.03 * end(v), { seg: 6, rings: 32 });
}
// The star of the piece: one thick wire whose turns belly out past the cushion, so they show from the game camera.
const WIRE = 0.071, TURNS = 2.25, START = 0.9, END = START + TURNS * TAU, coilR = (t) => 0.595 + 0.095 * Math.sin(Math.PI * Math.pow(t, 0.8)) - 0.1 * sstep(0.55, 1, t);
function coilWire() {
  const n = 48, pts = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = t * TAU * TURNS + START, R = coilR(t); return V3(Math.sin(a) * R, WIRE + t * (SPAN - 2 * WIRE), Math.cos(a) * R); });
  return tube(pts, WIRE, WIRE, { seg: 8, rings: 52 });
}

export default {
  id: 'spring', label: 'Spring Pad', family: 'Contraptions', size: [1.6, 0.75, 1.6],
  build(opts = {}) {
    const L = LOOK[opts.color] || LOOK.berry, m = new Model(), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.04 }), gold = M(C.gold, { kind: 'metal' });
    // foot: a heavy plate the coil stands on; a clamp holds the end of the wire and four bolted toes hold it down
    m.add(lathe([[0.8, 0], [0.8, 0.06], [0.73, 0.105], [0.5, 0.09], [0.42, 0.07], [0, 0.07]], { seg: 30, fillet: 0.035, steps: 2 }), toy, { tone: L.base });
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU, s = Math.sin(a), c = Math.cos(a);
      m.add(loft([[0, 0.17, 0.12], [0.03, 0.175, 0.125], [0.09, 0.15, 0.1], [0.13, 0.09, 0.06]].map((q) => [...q, 0, 2.8]), { seg: 12, rings: 4, capA: false }), toy, { p: [s * 0.785, 0, c * 0.785], r: [0, a, 0], tone: L.lip });
      m.add(ball(0.06, 8, 4, 1, 0.6, 1), gold, { p: [s * 0.79, 0.122, c * 0.79] }); }
    m.add(rbox(0.17, 0.16, 0.2, 0.045, { seg: 1 }), toy, { p: [Math.sin(0.93) * 0.6, 0.07, Math.cos(0.93) * 0.6], r: [0, 0.93, 0], tone: L.lip });
    const coil = m.node('coil', [0, FOOT, 0]); m.add(coilWire(), M(L.coil, { tex: 'paint', kind: 'gloss', reflect: 0.05, glow: 0.22 }), { in: coil, ao: false, shade: (x, y, z, nx, ny, nz) => (0.86 + 0.14 * sstep(-0.9, 0.1, ny)) * (nx * x + nz * z < -0.2 ? 0.8 : 1) });
    // top: drum band with studs, cream piping, cushion, emblem
    const top = m.node('top', [0, FOOT + SPAN, 0]), t = { in: top };
    m.add(lathe([[0, -0.03], [0.4, -0.03], [0.54, -0.03], [0.575, 0.045], [0.5, 0.05]], { seg: 28, fillet: 0.02, steps: 2 }), toy, { ...t, tone: L.band });
    m.add(ring(0.03, 0.608, 0.608, 0.044, 0.034, { rings: 40, seg: 5 }), toy, { ...t, tone: L.trim });
    m.add(rbox(0.17, 0.15, 0.19, 0.045, { seg: 1 }), toy, { ...t, p: [Math.sin(END) * 0.495, -0.155, Math.cos(END) * 0.495], r: [0, END, 0], tone: L.lip }); // holds the upper end of the wire
    m.add(cushion(), toy, { ...t, tone: L.skin, shade: (x, y, z) => 1 - 0.3 * seam(Math.atan2(x, z)) * sstep(0.24, 0.42, Math.hypot(x, z)) });
    m.add(swirl(), toy, { ...t, tone: L.trim });
    // the maker's cloth tag, sewn into the piping
    const ta = 0.3, tp = (r, y) => [Math.sin(ta) * r, y, Math.cos(ta) * r];
    m.add(rbox(0.16, 0.16, 0.03, 0.014, { seg: 1 }), toy, { ...t, p: tp(0.668, -0.09), r: [-0.12, ta, 0], tone: L.trim });
    m.add(extrude(heartPts(0.105, 16), 0.02, { bevel: 0.006, bseg: 1, round: 0 }), toy, { ...t, p: tp(0.688, -0.015), r: [-0.12, ta, 0], tone: L.skin });
    return m.done();
  },
  // One bounce every 2.4 s, with the same stiff spring the game uses: slam down, fling past rest, settle.
  animate(g, t) {
    const k = (((t - 1) % 2.4) + 2.4) % 2.4, dn = 0.09;
    const q = k < dn ? -0.58 * sstep(0, dn, k) : -0.58 * Math.exp(-3.2 * (k - dn)) * Math.cos(12.4 * (k - dn)) * (1 - sstep(1.6, 2.3, k));
    const s = clamp(1 + q, 0.4, 1.8), coil = g.getObjectByName('coil'), top = g.getObjectByName('top');
    coil.scale.set(1 - q * 0.12, s, 1 - q * 0.12); top.position.y = FOOT + SPAN * s; top.scale.set(1 - q * 0.12, 1 + q * 0.3, 1 - q * 0.12); top.rotation.y = q * 0.2;
  },
  variants: [{ label: 'Berry', opts: { color: 'berry' } }, { label: 'Sky', opts: { color: 'sky' } }, { label: 'Grape', opts: { color: 'grape' } }],
  hitbox: [
    { type: 'cylinder', size: [0.82, 0.11], pos: [0, 0, 0], note: 'solid foot' },
    { type: 'cylinder', size: [0.75, 0.45], pos: [0, 0.11, 0], note: 'solid coil' },
    { type: 'cylinder', size: [0.75, 0.2], pos: [0, 0.56, 0], bouncy: true, note: 'cushion, a little wider than it looks so landings are kind, throws Pip up' },
  ],
  notes: 'One big fat coil on a heavy bolted foot, with a small puffy cushion riding on top. The coil bellies out past the cushion, so it says spring even from high above. The swirl on top is the coil seen from above, and a little heart tag is sewn into the rim. The cushion and the coil move: they slam down, spring past their resting height and settle. The cushion bounces Pip; the coil and foot are solid.',
};
