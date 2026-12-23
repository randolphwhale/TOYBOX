// Shared by the three race gates: one paint material (colours live in the vertices, so a whole gate is a couple of draws),
// chequer textures, the start lamps and their states.
import { M, C, paint, rbox, lathe, clamp } from '../worldkit.js';

export const NAVY = 0x3b4478, CREAM = 0xfff3d6;
export const toy = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.05 });
export const goldMat = () => M(0xffc83a, { kind: 'metal', glow: 0.14, emissive: 0xffb020 });
// chequers: one tile holds 2 x 2 squares of `sq` metres, corners a little soft like brushed paint
export const checkTex = (sq, dark = '#39427a', light = '#fff6e0') => paint('race-check' + sq + dark, 128, 128, sq * 2, (g, w, h) => {
  g.fillStyle = light; g.fillRect(0, 0, w, h); g.fillStyle = dark; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
});
// cloth and paint with chequers: a touch of self light keeps the shaded side of a gate readable
export const checkMat = (sq) => M(0xffffff, { tex: checkTex(sq), glow: 0.14 });
// Painted line on the ground: two rows of chequers between two coloured kerbs. Thin enough to run and drive over.
export function groundLine(m, len, sq, edge, paintMat, z0 = 0) {
  const e = 0.07;
  m.add(rbox(len, 0.035, sq * 2, 0.012, { seg: 1 }), checkMat(sq), { p: [0, 0, z0], ao: false, shadow: false });
  for (const s of [-1, 1]) m.add(rbox(len, 0.05, e, 0.02, { seg: 1 }), paintMat, { p: [0, 0, z0 + s * (sq + e / 2)], tone: edge, ao: false, shadow: false });
}
const lens = { off: () => M(0x8a86ad, { kind: 'gloss', reflect: 0.25 }), red: () => M(0xff3636, { kind: 'gloss', glow: 0.75, emissive: 0xff1c1c, reflect: 0.05 }), green: () => M(0x3df06a, { kind: 'gloss', glow: 0.6, emissive: 0x18e84a, reflect: 0.05 }) };
const dome = (r, h) => lathe([[r, -0.02], [r * 0.94, h * 0.45], [r * 0.62, h * 0.85], [0, h]], { seg: 14, fillet: 0, cos: -1 });
// Three lamps with a face on both sides. lamp0 is on the racers' left (racers come from -Z), so the row fills the way they read.
export function lamps(m, { y, z, r, gap, rimMat, rimTone, parent }) {
  for (let i = 0; i < 3; i++) {
    const x = (1 - i) * gap, n = m.node('lamp' + i, [x, y, 0], parent);
    for (const s of [-1, 1]) {
      const g = dome(r * 0.86, r * 0.42); m.add(g, lens.off(), { in: n, p: [0, 0, s * z], r: [s * Math.PI / 2, 0, 0], ao: false, shadow: false });
      m.add(lathe([[r * 1.17, 0], [r * 1.07, 0.16], [r * 0.82, 0.05]], { seg: 16, fillet: 0.03, steps: 1 }), rimMat, { in: parent, p: [x, y, s * (z - 0.03)], r: [s * Math.PI / 2, 0, 0], tone: rimTone });
    }
  }
}
// state: 0..3 = red lamps lit, 'go' = all green
export function setLamps(group, state, pop = 0) {
  for (let i = 0; i < 3; i++) {
    const n = group.getObjectByName('lamp' + i); if (!n) continue; const lit = state === 'go' || i < state, mat = state === 'go' ? lens.green() : lit ? lens.red() : lens.off();
    n.traverse((o) => { if (o.isMesh) o.material = mat; }); const k = lit && (state === 'go' || i === state - 1) ? 1 + 0.16 * pop : 1; n.scale.set(k, k, 1);
  }
}
// The demo loop for the gallery: rest, 3 red one by one, green, rest. Returns { state, pop, go } (go = seconds since green, or -1).
export function countdown(t) {
  const u = t % 8, k = Math.floor(u - 0.5); if (u < 1) return { state: 0, pop: 0, go: -1, u };
  const i = Math.min(4, Math.floor(u)), f = u - i, pop = clamp(1 - f * 4);
  return i < 4 ? { state: i, pop, go: -1, u, k } : { state: 'go', pop, go: u - 4, u, k };
}
export const LAMP_VARIANTS = [{ label: 'Waiting', opts: { state: 0 } }, { label: 'Two red lamps', opts: { state: 2 } }, { label: 'Go!', opts: { state: 'go' } }, { label: 'Countdown, moving', opts: { state: 'count' } }];
export { C };
