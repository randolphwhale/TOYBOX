// Mode kit family (md_goal_zone, md_score_zone, md_capture_point): the paint they share and the three team marks.
// Marks are flat outlines about 1 m tall, centred: crab claw (red side), whale tail (blue side), plain star (nobody yet).
import { THREE, M, TAU, starPts, roundPath, circlePts, extrude, metreUV } from '../worldkit.js';

export const toy = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.035, rim: 0.16 });
// painted lamp: glows in its own vertex colour by `k`, so one mesh can hold sleeping and lit pieces
const LM = new Map();
export function lampPaint(k = 0.3) {
  if (LM.has(k)) return LM.get(k); const b = toy(), m = b.clone(); m.emissive.set(0xffffff); m.emissiveIntensity = k;
  m.onBeforeCompile = (s, r) => { b.onBeforeCompile(s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;'); };
  m.customProgramCacheKey = () => 'tbModeLamp'; LM.set(k, m); return m;
}
const CLAW = [[-0.12, -0.52, 0.03], [0.12, -0.52, 0.03], [0.1, -0.36, 0.03], [0.34, -0.27], [0.5, -0.04], [0.52, 0.22], [0.38, 0.45], [0.05, 0.6, 0.015], [0.21, 0.36], [0.24, 0.22, 0.03], [0.12, 0.17, 0.015], [0.21, 0.06, 0.03], [0.05, -0.08], [-0.11, 0.03, 0.03], [-0.05, 0.13, 0.015], [-0.17, 0.18, 0.03], [-0.16, 0.44, 0.015], [-0.4, 0.24], [-0.47, -0.02], [-0.36, -0.26], [-0.1, -0.36, 0.03]];
const HALF = [[0.09, -0.5], [0.13, -0.2], [0.24, -0.04], [0.46, 0.04], [0.68, 0.34, 0.015], [0.36, 0.38], [0.13, 0.3]];
const TAIL = [...HALF, [0, 0.16, 0.03], ...HALF.map(([x, y, r]) => [-x, y, r]).reverse()].map(([x, y, r]) => [x, y + 0.06, r ?? 0.09]);
export const MARKS = { red: CLAW.map(([x, y, r]) => [x, y, r ?? 0.09]), blue: TAIL, none: starPts(0.54, 0.29, 5, -0.03).map(([x, y], i) => [x, y, i % 2 ? 0.03 : 0.09]) };
export const TEAMS = { red: { main: 0xff4234, deep: 0xd42c35, pale: 0xfff0cc }, blue: { main: 0x2f86f5, deep: 0x2157c4, pale: 0xe9f8ff }, none: { main: 0xfff0cf, deep: 0xe0a46a, pale: 0xe59a62 } };
export const markPath = (side, s = 1, steps = 2) => roundPath(MARKS[side], 0.09, steps).map(([x, y]) => [x * s, y * s, 0]);
export const markSolid = (side, s = 1, depth = 0.06, o = {}) => extrude(markPath(side, s, o.steps ?? 2), depth, { bevel: 0.016, round: 0, bseg: 1, ...o });
export const markFlat = (side, s = 1) => { const g = new THREE.ShapeGeometry(new THREE.Shape(markPath(side, s).map(([x, y]) => new THREE.Vector2(x, y)))); metreUV(g); g.computeVertexNormals(); return g; };
export const drawMark = (g, side, cx, cy, s) => { g.beginPath(); markPath(side, s, 4).forEach(([x, y], i) => (i ? g.lineTo(cx + x, cy - y) : g.moveTo(cx + x, cy - y))); g.closePath(); };
export const flatUp = (g) => g.rotateX(-Math.PI / 2);
export { TAU, circlePts };
