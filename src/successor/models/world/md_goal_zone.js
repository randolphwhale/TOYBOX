import { Model, THREE, M, V3, TAU, clamp, sstep, tube, rbox, skinGrid, paint, mix } from '../worldkit.js';
// Second round, plain: a fat blue arch over a chequered mat, with one big gold crown on top.
// Moving nodes: 'arch' (squashes on a win), 'crown' (rocks while it waits, jumps and spins on a win). pose(group, t, s): s = seconds since somebody arrived, or null.
import { shine, gold, SKY } from './_plain.js';
const T = 0.3, CH = 0.72;
const dims = (o = {}) => { const w = clamp(o.width ?? 4, 2, 24), d = clamp(o.depth ?? 4, 2, 24); return { w, d, X: w / 2 + 0.1, top: 2.62 }; };
const chequer = () => M(0xffffff, { tex: paint('goal_mat', 128, 128, 1, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#3a3450'; g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2); }), glow: 0.2 });
function crown(R, H, n = 5) { // one gold band whose rim swells into five round points; [height, radius, inside?]
  const S = [[0, 1], [0.5, 1.06], [1, 1.2], [1, 1.02], [0.45, 0.9], [0, 0.86]];
  return skinGrid(n * 4, 5, (u, v) => { const [y, k] = S[Math.round(v * 5)], a = u * TAU, h = y * mix(H * 0.5, H, Math.pow(0.5 + 0.5 * Math.cos(a * n), 0.9)); return V3(Math.sin(a) * R * k, h, Math.cos(a) * R * k); });
}
export function pose(g, t, s = null) {
  const a = g.getObjectByName('arch'), c = g.getObjectByName('crown'), won = s != null && s < 2.6, b = won ? Math.sin(s * 11) * Math.exp(-s * 2.4) : 0, u = won ? clamp((s - 0.08) / 0.9) : 0;
  a.scale.set(1 + 0.02 * b, 1 - 0.06 * b, 1); c.position.y = g.userData.top * a.scale.y + 4 * 0.75 * u * (1 - u); c.rotation.set(0, u * TAU * 2 * (2 - u), won ? 0 : 0.07 * Math.sin(t * TAU / 2.4));
}
export default {
  id: 'md_goal_zone', label: 'Finish Zone', family: 'Mode kit', size: [4.4, 3.6, 4.4], pose,
  build(opts = {}) {
    const m = new Model(), { w, d, X, top } = dims(opts), col = shine(opts.color ?? SKY), A = m.node('arch'), sh = Math.min(1.1, X * 0.8);
    const half = [[-X, 0.02], [-X, 0.9], [-X, top - 0.95], [-X + sh * 0.3, top - 0.32], [-X + sh, top - 0.06]], pts = [...half, [0, top], ...half.map(([x, y]) => [-x, y]).reverse()];
    m.add(tube(pts.map(([x, y]) => V3(x, y, 0)), (v) => T + 0.09 * (1 - sstep(0, 0.1, Math.min(v, 1 - v))), undefined, { seg: 8, rings: 22, up: V3(0, 0, 1) }), col, { in: A, shade: (x, y) => 0.84 + 0.16 * sstep(0, 1.2, y) });
    m.add(rbox(w + 0.3, 0.05, d + 0.3, 0.02, { seg: 1 }), col, { ao: false });
    const nx = Math.max(2, Math.round(w)), nz = Math.max(2, Math.round(d)), g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * nx / 2, uv.getY(i) * nz / 2); // whole squares at every size
    m.add(g, chequer(), { p: [0, 0.056, 0], ao: false, shadow: false });
    m.add(crown(0.52, CH), gold(), { in: m.node('crown', [0, top + T - 0.06, 0]), ao: false, shade: (x, y) => 0.88 + 0.12 * sstep(0, 0.4, y) });
    const o = m.done({ ao: 0.35 }); o.userData.top = top + T - 0.06; pose(o, 0); return o;
  },
  animate(g, t, opts = {}) { pose(g, t, opts.won ? ((t % 3) + 3) % 3 : null); },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'You made it!', opts: { won: true } }, { label: 'Small (2.5 m)', opts: { width: 2.5, depth: 2.5 } }, { label: 'Wide (9 x 4 m)', opts: { width: 9 } }],
  hitbox: (opts = {}) => { const { w, d, X, top } = dims(opts); return [...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.36, top - 0.4], pos: [s * X, 0, 0], note: 'post' })), { type: 'box', size: [w - 0.6, 0.55, 0.55], pos: [0, top - 0.28, 0], note: 'top of the arch, stand on it' }, { type: 'cylinder', size: [0.55, 0.6], pos: [0, top + 0.18, 0], note: 'crown' }, { type: 'box', size: [w, 3, d], pos: [0, 0.05, 0], sensor: true, note: 'step in here to win' }]; },
  notes: 'A fat blue arch with one big gold crown, over a black-and-white finish mat. When you step on the mat the arch bounces and the crown jumps up and spins. Any size works: the arch keeps its thickness and the mat gets more squares.',
};
