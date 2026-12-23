import { extrude, smooth } from '../worldkit.js';
// Shared by the signpost, noticeboard and fence: a plump cut-out board whose big faces stay calm and flat while its rolled edge shades softly.
export function slab(outline, depth, o = {}) {
  const g = smooth(extrude(outline, depth, { bseg: 1, steps: 2, ...o }), 0.4), P = g.attributes.position, N = g.attributes.normal, on = (i) => Math.abs(Math.abs(P.getZ(i)) - depth / 2) < 1e-4;
  for (let i = 0; i < P.count; i += 3) if (on(i) && on(i + 1) && on(i + 2) && P.getZ(i) * P.getZ(i + 1) > 0 && P.getZ(i) * P.getZ(i + 2) > 0) for (let j = 0; j < 3; j++) N.setXYZ(i + j, 0, 0, Math.sign(P.getZ(i)));
  return g;
}
export const POST = 0xffc9a0; // warm tint for posts and rails, a step redder than the boards
