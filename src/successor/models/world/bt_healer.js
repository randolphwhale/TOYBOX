import { Model, V3, sstep, extrude, heartPts, skinGrid, lathe } from '../worldkit.js';
// Second round, plain: a heart-shaped pool in one plump rim, and a jet of water that carries a big heart.
// Nodes: `water`, `jet` (pivot at the water, scale y), `heart` (the game sets y 1.95 and turns it).
import { shine, WHITE } from './_plain.js';
const LEVEL = 0.28, PINK = 0xff6f9c, N = 30, HY = 1.95;
// heart outline with evenly spaced points and soft corners, w wide, centred; [x, y], tip down
function soft(w, n, times) {
  const src = heartPts(1, 240), len = [0]; for (let i = 0; i < 240; i++) { const a = src[i], b = src[(i + 1) % 240]; len.push(len[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  let P = Array.from({ length: n }, (_, i) => { const s = i / n * len[240]; let k = 0; while (len[k + 1] <= s) k++; return src[k]; });
  for (let q = 0; q < times; q++) P = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n]; return [p[0] * 0.5 + (a[0] + b[0]) * 0.25, p[1] * 0.5 + (a[1] + b[1]) * 0.25]; });
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), k = w / (Math.max(...xs) - Math.min(...xs)), cy = (Math.max(...ys) + Math.min(...ys)) / 2; return P.map(([x, y]) => [x * k, (y - cy) * k]);
}
const LINE = soft(3, N, 3).map(([x, y]) => V3(x, 0, -y));
const inset = (e) => LINE.map((p, i) => { const t = LINE[(i + 1) % N].clone().sub(LINE[(i + N - 1) % N]).normalize(); return V3(p.x + t.z * e, 0, p.z - t.x * e); });
const SIDE = inset(0.1)[4].length() < LINE[4].length() ? 1 : -1; // which way is inwards
const RINGS = [[0.05, 0], [0, 0.17], [0.07, 0.33], [0.22, 0.4], [0.36, 0.33], [0.4, LEVEL - 0.03]].map(([e, y]) => inset(e * SIDE).map((p) => p.setY(y)));
function puffyHeart(w, depth) { const L = soft(w, 22, 2); return skinGrid(22, 6, (u, v) => { const a = (v - 0.5) * Math.PI, [x, y] = L[Math.round(u * 22) % 22], k = Math.max(0.01, Math.cos(a)) ** 0.8; return V3(x * k, y * k + (1 - k) * w * 0.08, Math.sin(a) * depth / 2); }); }
function build() {
  const m = new Model(), jet = m.node('jet', [0, LEVEL - 0.01, 0]), foam = shine(WHITE, { glow: 0.25 });
  m.add(skinGrid(N, 5, (u, v) => RINGS[Math.round(v * 5)][Math.round(u * N) % N]), shine(0xfff0cc), { ao: false, shade: (x, y) => 0.88 + 0.12 * sstep(0, 0.3, y) });
  m.add(extrude(inset(0.36 * SIDE).map((p) => [p.x, -p.z, 0]).reverse(), 0.02, { bevel: 0, round: 0, steps: 1 }).rotateX(-Math.PI / 2), shine(0x3fc4e8, { glow: 0.3 }), { in: m.node('water', [0, LEVEL, 0]), ao: false, shadow: false });
  m.add(lathe([[0.4, 0], [0.2, 0.16], [0.17, 0.7], [0.26, 1.1]], { seg: 10, fillet: 0.12, steps: 1, cos: -1 }), shine(0x7fdcf6, { glow: 0.3 }), { in: jet, ao: false });
  for (const [r, h, y] of [[0.52, 0.15, 0], [0.46, 0.34, 0.98]]) m.add(lathe([[r * 0.5, 0], [r, h * 0.35], [r * 0.6, h], [0, h]], { seg: 10, fillet: h * 0.3, steps: 1, cos: -1 }), foam, { in: jet, p: [0, y, 0], ao: false });
  m.add(puffyHeart(1.05, 0.56), shine(PINK), { in: m.node('heart', [0, HY, 0]), ao: false });
  return m.done({ ao: 0 });
}
export default {
  id: 'bt_healer', label: 'Rest Spring', family: 'Pets, quests and exploration', size: [3, 2.4, 3], build,
  animate(g, t) { const b = Math.sin(t * 2); g.getObjectByName('heart').position.y = HY + b * 0.06; g.getObjectByName('heart').rotation.y = t * 1.2; g.getObjectByName('jet').scale.set(1 - b * 0.05, 1 + b * 0.05, 1 - b * 0.05); },
  variants: [{ label: 'Rest Spring', opts: {} }],
  hitbox: [
    ...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.8, 0.36], pos: [s * 0.7, 0, -0.5], note: 'round half of the pool, solid: stand on the shallow water' })),
    { type: 'box', size: [1.75, 0.36, 1.75], pos: [0, 0, 0.1], rot: [0, Math.PI / 4, 0], note: 'pointed half of the pool, solid' },
    { type: 'cylinder', size: [0.3, 1.9], pos: [0, 0.3, 0], note: 'jet and heart, solid' }],
  notes: 'A heart-shaped pool in one plump cream rim. A jet of water carries a big pink heart that turns and bobs, so it reads as a healing place from far away and from above. The pool and the jet are solid, as before.',
};
