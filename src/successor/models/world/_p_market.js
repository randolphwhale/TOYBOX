import { lathe, extrude } from '../worldkit.js';
import { shine, gold, WHITE } from './_plain.js';
// Shared by the shop pieces: the shiny coin with a raised 1. Faces +-Z, centred on the origin. o goes to m.add (in, p, r...).
const ONE = [[-0.2, -0.36, 0.03], [0.24, -0.36, 0.03], [0.24, -0.2, 0.03], [0.12, -0.2, 0], [0.12, 0.38, 0.04], [-0.05, 0.38, 0.04], [-0.24, 0.22, 0.03], [-0.16, 0.08, 0.03], [-0.08, 0.13, 0], [-0.08, -0.2, 0], [-0.2, -0.2, 0.03]];
export function coin(m, R, o = {}, { both = true, seg = 16 } = {}) {
  const D = R * 0.2, at = { ao: false, ...o };
  const side = [[0, D * 0.6], [R * 0.76, D * 0.6], [R * 0.84, D], [R, D * 0.75]], prof = [...(both ? side.map(([r, y]) => [r, -y]) : [[R, -D]]), ...side.slice().reverse()];
  m.add(lathe(prof, { seg, fillet: 0, cos: 0.75 }).rotateX(Math.PI / 2), gold(), at);
  for (const s of both ? [1, -1] : [1]) { const g = extrude(ONE.map((p) => p.map((q) => q * R * 1.15)), R * 0.16, { bevel: R * 0.05, steps: 1, bseg: 1 }).translate(0, 0, D * 0.75); if (s < 0) g.rotateY(Math.PI); m.add(g, shine(WHITE), { ...at, shadow: false }); }
}
