import { THREE, M } from '../worldkit.js';
// The one portal graphic shared by the Level Door, Toy Box Portal and Level Link Door: the doorway's own outline, nested and
// lighter each time, like doors seen through doors. A slow ripple runs inward. Flat colours, no picture.
const N = 4;
export const SIZE = [1, 0.84, 0.67, 0.49];
export const portalTones = (color) => { const h = {}; new THREE.Color(color).getHSL(h); const c = (l, s) => new THREE.Color().setHSL(h.h, Math.min(0.88, h.s * s), l).getHex(); const l = Math.min(h.l, 0.62), up = (k) => l + (0.97 - l) * k; return [c(l * 0.74, 1), c(l * 0.98, 1), c(up(0.36), 1), c(up(0.72), 1)]; };
// outline: [[x, y], ...] of the doorway, counter-clockwise, y = 0 on its floor. at: where the middle of its floor stands. back: true faces -Z.
export function portal(m, outline, color, { at = [0, 0, 0], back = false, name = 'portal', parent } = {}) {
  const tones = portalTones(color), geo = new THREE.ShapeGeometry(new THREE.Shape(outline.map((p) => new THREE.Vector2(p[0], p[1]))));
  for (let i = 0; i < N; i++) m.add(geo, M(0xffffff, { kind: 'glow' }), { in: m.node(name + i, [at[0], at[1], at[2] + (back ? -1 : 1) * i * 0.012], parent, [0, back ? Math.PI : 0, 0]), tone: tones[i], ao: false, shadow: false });
}
export function ripple(group, t, name = 'portal') {
  for (let i = 0; i < N; i++) { const o = group.getObjectByName(name + i); if (o) o.scale.setScalar(SIZE[i] * (i ? 1 + 0.035 * Math.sin(t * 2.2 - i * 1.1) : 1)); }
}
