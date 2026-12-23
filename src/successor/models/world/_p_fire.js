import { M, THREE, TAU, loft } from '../worldkit.js';
// The one flame of the second round: a fat orange teardrop with a yellow one inside, tip curling over. Unlit, two draws.
// The orange skin shows only its far side, so the yellow heart is always in front of it from any camera, with nothing see-through.
const OUT = [[0, 0.5, 0], [0.1, 0.86, 0], [0.27, 1, 0], [0.48, 0.8, 0.06], [0.68, 0.47, 0.1], [0.86, 0.2, 0], [1, 0.02, -0.22]];
const IN = [[0.02, 0.36, 0], [0.09, 0.56, 0], [0.22, 0.64, 0], [0.38, 0.46, 0.04], [0.54, 0.2, 0.05], [0.66, 0.02, -0.04]];
// full 0..1 keeps a tall flame fat further up
const drop = (S, r, h, seg, rings, full) => loft(S.map(([y, w, c]) => [y * h, (w + full * 0.24 * Math.max(0, Math.sin((y / S[S.length - 1][0] - 0.2) / 0.8 * Math.PI))) * r, 0, 0, 2, c * r]).map((q) => { q[2] = q[1]; return q; }), { seg, rings, capA: true, capB: false });
export function addFlame(m, { name = 'flame', p = [0, 0, 0], r = 0.4, h = 1, seg = 10, turn = 0, full = 0, rings = 11, at = [[0, 0, 1]], parent } = {}) {
  const n = m.node(name, p, parent || m.root), a = m.node('outer', [0, 0, 0], n), b = m.node('inner', [0, 0, 0], n);
  for (const [x, z, s] of at) { const o = { ao: false, shadow: false, r: [0, turn + x * 2, 0], p: [x, 0, z], s }; // several flames may share one node
    m.add(drop(OUT, r, h, seg, rings, full), M(0xff6f1c, { kind: 'glow', side: THREE.BackSide }), { ...o, in: a });
    m.add(drop(IN, r, h, seg - 2, Math.round(rings * 0.65), full * 0.7), M(0xffdb3a, { kind: 'glow' }), { ...o, in: b });
  }
  return n;
}
// Breathes, sways and turns; loops every 2.4 s. k = overall size [across, up], for growing and sputtering.
export function flicker(n, t, across = 1, up = 1) {
  if (!n) return; const w = t / 2.4 * TAU, s = Math.sin(w * 4), q = Math.sin(w * 3 + 1);
  n.scale.set(across * (1 - 0.05 * s), Math.max(0.01, up * (1 + 0.08 * s)), across * (1 - 0.05 * s)); n.rotation.set(0.03 * q, 0.7 * Math.sin(w), 0.04 * Math.sin(w * 2));
  const b = n.getObjectByName('inner'); if (b) b.scale.set(1 + 0.05 * q, 1 + 0.1 * q, 1 + 0.05 * q);
}
// The same for a node that holds several flames: they stretch and lean as if in a breeze, and every foot stays where it is.
export function flickerRow(n, t) {
  const w = t / 2.4 * TAU; n.matrixAutoUpdate = false;
  n.matrix.set(1, 0.14 * Math.sin(w * 2), 0, n.position.x, 0, 1 + 0.1 * Math.sin(w * 4), 0, n.position.y, 0, 0.12 * Math.sin(w * 3 + 1), 1, n.position.z, 0, 0, 0, 1); n.matrixWorldNeedsUpdate = true;
}
