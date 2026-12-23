// Shared by the sports pieces, second round: fat net cords, the star that pops up on a score, and the team goal.
import { Model, V3, tube, extrude, starPts, clamp, sstep } from '../worldkit.js';
import { shine, plain, gold, WHITE } from './_plain.js';

export const cordMat = () => plain(WHITE, { glow: 0.2 });
export const cord = (pts, r = 0.04, rings = pts.length - 1, seg = 4) => tube(pts, r, r, { seg, rings, caps: false });
// `flash` is the node name the game switches on when somebody scores
export function scoreStar(m, p, R = 0.34) {
  const n = m.node('flash', p); n.visible = false;
  m.add(extrude(starPts(R, R * 0.58), 0.18, { bevel: 0.05, round: 0, steps: 1, bseg: 1 }), gold(), { in: n, ao: false, shadow: false }); return n;
}
export function popStar(group, s, y) {
  const n = group.getObjectByName('flash'); n.visible = s >= 0 && s < 1.1; if (!n.visible) return;
  const k = s < 0.18 ? 1.25 * s / 0.18 : 1 + 0.25 * Math.exp(-(s - 0.18) * 9); n.scale.setScalar(Math.max(0.01, k * (1 - sstep(0.85, 1.1, s)))); n.position.y = y + 0.3 * sstep(0, 0.35, s); n.rotation.y = Math.PI * 2 * sstep(0, 0.6, s);
}
// Move the vertices of a node from their rest place: fn(v) edits the vector.
export function bend(node, fn) {
  const v = V3(); node?.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position, u = o.geometry.userData; u.rest = u.rest || p.array.slice(); for (let i = 0; i < p.count; i++) { v.fromArray(u.rest, i * 3); fn(v); p.setXYZ(i, v.x, v.y, v.z); } p.needsUpdate = true; });
}

// ---------------------------------------------------------------- team goal. Opening: 3.98 m wide, 2.1 m high at the posts, fully open in front.
const X = 2.14, Y = 2.25, T = 0.15, Z = 0.5, BACK = -0.82, RISE = 0.42;
const bar = (peak, x) => { const q = Math.min(1, Math.abs(x) / X); return Y + RISE * (peak ? 1 - q : 1 - q * q); };
const side = (y) => (y > 1.9 ? -0.4 : -0.82 + 0.42 * Math.pow(clamp(y / 1.9), 2.2)); // back of the net at height y
function goal(peak, color) {
  const m = new Model(), paintIt = shine(color), W = cordMat(), nt = m.node('net');
  const half = [[-X, 0], [-X, 0.7], [-X, 1.4], [-X, Y - 0.28], [-X + 0.08, Y - 0.06], [-X + 0.3, bar(peak, X - 0.3)], [-1.2, bar(peak, 1.2)], [-0.5, bar(peak, 0.5)]], pts = [...half, [0, bar(peak, 0)], ...half.map(([x, y]) => [-x, y]).reverse()];
  m.add(tube(pts.map(([x, y]) => V3(x, y, Z)), (v) => T + 0.05 * (1 - sstep(0, 0.05, Math.min(v, 1 - v))), undefined, { seg: 7, rings: 24, up: V3(0, 0, 1) }), paintIt);
  const down = (x) => [[bar(peak, x) - 0.02, Z - 0.04], [bar(peak, x) - 0.12, 0.05], [1.9, -0.4], [1.4, side(1.4)], [0.75, side(0.75)], [0.07, BACK]].map(([y, z]) => V3(x, y, z));
  for (const x of [-X, -1.28, -0.43, 0.43, 1.28, X]) m.add(cord(down(x), Math.abs(x) === X ? 0.06 : 0.04, 6), W, { in: nt });
  for (const y of [0.07, 0.75, 1.4]) { const b = side(y), r = y < 0.1 ? 0.06 : 0.04; m.add(cord([-X, -1.28, -0.43, 0.43, 1.28, X].map((x) => [x, y, b]), r), W, { in: nt }); for (const s of [-1, 1]) m.add(cord([[s * X, y, Z], [s * X, y, b]], r), W, { in: nt }); }
  scoreStar(m, [0, Y + RISE + 0.45, Z]);
  return m.done({ ao: 0.35 });
}
// s = seconds since the ball went in (big or negative = at rest)
function score(group, s = 99) {
  const hit = s >= 0 && s < 2.4, k = !hit ? 0 : s < 0.12 ? sstep(0, 0.12, s) : Math.cos((s - 0.12) * 7.5) * Math.exp(-(s - 0.12) * 2.4) * (1 - sstep(2, 2.4, s));
  bend(group.getObjectByName('net'), (v) => { v.z -= k * 0.5 * Math.max(0, 1 - (v.x / X) ** 2) * Math.max(0, Math.sin(Math.PI * clamp(v.y / 2.15))) * clamp((0.35 - v.z) / 0.7); });
  popStar(group, s, Y + RISE + 0.45);
}
export const teamGoal = (id, label, color, peak, notes) => ({
  id, label, family: 'Sports and party', size: [4.65, 2.82, 1.57], score, build: () => goal(peak, color),
  animate(g, t, o = {}) { score(g, o.scored ? t % 3 : 99); },
  variants: [{ label: 'Idle', opts: {} }, { label: 'Just scored', opts: { scored: true } }],
  hitbox: [
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.3, 2.38, 0.3], pos: [s * X, 0, Z], note: 'post' })),
    ...(peak ? [-1, 1].map((s) => ({ type: 'box', size: [2.2, 0.3, 0.3], pos: [s * 1.07, 2.31, Z], rot: [0, 0, -s * Math.atan(RISE / X)], note: 'crossbar' }))
      : [[-1.63, 1.05, 0.3], [0, 2.3, 0], [1.63, 1.05, -0.3]].map(([x, w, r]) => ({ type: 'box', size: [w, 0.3, 0.3], pos: [x, x ? 2.27 : 2.48, Z], rot: [0, 0, r], note: 'crossbar' }))),
    { type: 'box', size: [4.2, 0.1, 0.95], pos: [0, 2.05, 0.03], rot: [-0.35, 0, 0], bouncy: true, note: 'net roof, springy' },
    { type: 'box', size: [4.2, 1.95, 0.1], pos: [0, 0, -0.62], rot: [0.2, 0, 0], bouncy: true, note: 'net back, springy' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.1, 1.95, 1.05], pos: [s * X, 0, -0.05], bouncy: true, note: 'net side, springy' })),
  ], notes,
});
