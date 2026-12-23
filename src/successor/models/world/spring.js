// Spring Pad: a puffy eight-panel cushion on one fat coil, bolted to a heavy foot. Nodes: `coil` (pivot at its foot, scale y) and
// `top` (pivot where it sits on the coil). Rest pose: coil foot at FOOT, coil length SPAN.
import { Model, M, C, V3, TAU, clamp, mix, sstep, roundPath, skinGrid, loft, lathe, tube, ring, ball, extrude, heartPts, rbox } from '../worldkit.js';

const FOOT = 0.05, SPAN = 0.39, GORES = 8;
const LOOK = {
  berry: { skin: 0xff2f7c, band: 0x6a2fc4, trim: 0xfff0cf, coil: 0xffc61e, base: 0x4a35c4, lip: 0x7c5cf0 },
  sky: { skin: 0x1a8cff, band: 0x1f55c4, trim: 0xfff0cf, coil: 0xff8a1c, base: 0x2b4aa8, lip: 0x5f8bec },
  grape: { skin: 0x9540ff, band: 0x0f8f86, trim: 0xfff0cf, coil: 0xffc61e, base: 0x0b8f88, lip: 0x25cdb9 },
};

// The cushion: a turned profile whose panels swell between eight pinched seams.
const seam = (a) => Math.pow(1 - Math.abs(Math.sin(a * GORES / 2)), 2.2);
function cushion() {
  const P = roundPath([[0.7, 0.065], [0.835, 0.07], [0.835, 0.25], [0.48, 0.297], [0.3, 0.297, 0], [0.02, 0.297]], 0.15, 3, false);
  return skinGrid(GORES * 6, P.length - 1, (u, v) => {
    const [r, y] = P[Math.round(v * (P.length - 1))], a = u * TAU, k = seam(a) * sstep(0.36, 0.56, r) * sstep(0.1, 0.17, y);
    const R = r - k * 0.065 * sstep(0.5, 0.8, r);
    return V3(Math.sin(a) * R, y - k * 0.055, Math.cos(a) * R);
  }, { capB: true });
}
// The emblem: a fat raised spiral, the coil seen from above.
function swirl() {
  const pts = Array.from({ length: 26 }, (_, i) => { const t = i / 25, a = 0.4 + t * TAU * 1.55, r = mix(0.075, 0.37, t); return V3(Math.sin(a) * r, 0.302 - 0.006 * t, Math.cos(a) * r); });
  const end = (v) => Math.sqrt(clamp(1 - Math.pow(Math.max(0, 0.045 - Math.min(v, 1 - v)) / 0.045, 2), 0.06));
  return tube(pts, (v) => 0.062 * end(v), (v) => 0.036 * end(v), { seg: 7, rings: 36 });
}
// One thick wire, wider at the foot, so every turn shows from the game camera.
function coilWire() {
  const turns = 2.1, r = 0.052, pts = Array.from({ length: 41 }, (_, i) => { const t = i / 40, a = t * TAU * turns + 0.9, R = mix(0.595, 0.43, t); return V3(Math.sin(a) * R, r + t * (SPAN - 2 * r), Math.cos(a) * R); });
  return tube(pts, r, r, { seg: 8, rings: 44 });
}

export default {
  id: 'spring', label: 'Spring Pad', family: 'Contraptions', size: [1.6, 0.75, 1.6],
  build(opts = {}) {
    const L = LOOK[opts.color] || LOOK.berry, m = new Model(), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.04 }), gold = M(C.gold, { kind: 'metal' });
    // foot: a wide dish that cups the coil; a clamp holds the end of the wire and it is held down by four bolted toes
    m.add(lathe([[0.8, 0], [0.8, 0.07], [0.72, 0.125], [0.665, 0.125], [0.63, 0.05], [0, 0.05]], { seg: 32, fillet: 0.035, steps: 2 }), toy, { tone: L.base });
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU, s = Math.sin(a), c = Math.cos(a);
      m.add(loft([[0, 0.19, 0.15], [0.03, 0.195, 0.155], [0.1, 0.17, 0.13], [0.15, 0.1, 0.075]].map((q) => [...q, 0, 2.8]), { seg: 14, rings: 5, capA: false }), toy, { p: [s * 0.75, 0, c * 0.75], r: [0, a, 0], tone: L.lip });
      m.add(ball(0.07, 8, 6, 1, 0.6, 1), gold, { p: [s * 0.76, 0.142, c * 0.76] }); }
    m.add(rbox(0.17, 0.15, 0.2, 0.045), toy, { p: [Math.sin(0.93) * 0.6, 0.02, Math.cos(0.93) * 0.6], r: [0, 0.93, 0], tone: L.lip });
    const coil = m.node('coil', [0, FOOT, 0]); m.add(coilWire(), M(L.coil, { tex: 'paint', kind: 'gloss', reflect: 0.05, glow: 0.22 }), { in: coil, ao: false, shade: (x, y, z, nx, ny, nz) => (0.86 + 0.14 * sstep(-0.9, 0.1, ny)) * (nx * x + nz * z < -0.2 ? 0.8 : 1) });
    // top: drum band with studs, cream piping, cushion, emblem
    const top = m.node('top', [0, FOOT + SPAN, 0]), t = { in: top };
    m.add(lathe([[0, -0.03], [0.5, -0.03], [0.735, -0.03], [0.745, 0.07], [0.66, 0.08]], { seg: 32, fillet: 0.025, steps: 2 }), toy, { ...t, tone: L.band });
    m.add(ring(0.068, 0.79, 0.79, 0.046, 0.032, { rings: 32, seg: 6 }), toy, { ...t, tone: L.trim });
    m.add(cushion(), toy, { ...t, tone: L.skin, shade: (x, y, z) => 1 - 0.3 * seam(Math.atan2(x, z)) * sstep(0.3, 0.52, Math.hypot(x, z)) });
    m.add(swirl(), toy, { ...t, tone: L.trim });
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU; m.add(ball(0.036, 7, 4, 1, 1, 0.7), toy, { tone: 0xffc72e, ...t, p: [Math.sin(a) * 0.742, 0.008, Math.cos(a) * 0.742], r: [0, a, 0] }); }
    // the maker's cloth tag, sewn into the piping
    const ta = 0.3, tp = (r, y) => [Math.sin(ta) * r, y, Math.cos(ta) * r];
    m.add(rbox(0.17, 0.17, 0.03, 0.014, { seg: 1 }), toy, { ...t, p: tp(0.835, -0.1), r: [-0.12, ta, 0], tone: L.trim });
    m.add(extrude(heartPts(0.11, 16), 0.02, { bevel: 0.006, bseg: 1, round: 0 }), toy, { ...t, p: tp(0.855, -0.025), r: [-0.12, ta, 0], tone: L.skin });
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
    { type: 'cylinder', size: [0.82, 0.14], pos: [0, 0, 0], note: 'solid foot' },
    { type: 'cylinder', size: [0.62, 0.27], pos: [0, 0.14, 0], note: 'solid coil' },
    { type: 'cylinder', size: [0.8, 0.34], pos: [0, 0.41, 0], bouncy: true, note: 'cushion, throws Pip up' },
  ],
  notes: 'A puffy eight-panel cushion on one fat coil, bolted to a heavy foot. The raised swirl on top is the coil seen from above, and a little heart tag is sewn into the rim. The cushion and the coil move: they slam down, spring past their resting height and settle. The cushion bounces Pip; the coil and foot are solid.',
};
