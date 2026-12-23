// Shared by the six on-screen display markers (editor only): one plump screen on a small flared foot. Each marker adds one big picture to it.
import { Model, THREE, TAU, extrude, warp, smooth, sstep } from '../worldkit.js';
import { shine, WHITE } from './_plain.js';
export const HUD = { family: 'Mode kit', size: [1.4, 1.25, 0.42] };
export const zone = [{ type: 'box', size: [1.4, 1.25, 0.42], pos: [0, 0, 0], sensor: true, note: 'nothing solid: the marker is only there in the editor' }];
export const FACE = 0.035, CY = 0.71; // the glass (in the board's own space) and the height of the middle of the screen
const W = 0.7, H = 0.52, LEAN = -0.08, HINGE = 0.14;
// a fat television outline: a rounded box whose sides all swell a little
const tv = (w, h, n = 24, e = 0.42) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * TAU, c = Math.cos(a), q = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** e * w, Math.sign(q) * Math.abs(q) ** e * h, 0]; });
// a gently domed panel, never exactly edge-on from the side
function sheet(o, dome = 0.025) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.flatMap((p, i) => { const q = o[(i + 1) % o.length]; return [0, 0, dome, p[0], p[1], 0, q[0], q[1], 0]; }), 3)); return smooth(g, 0); }
// returns put(geometry, colour, x, y, node, turn, lift): lay a picture part on the glass, x and y from the middle of the screen.
// put.node(name, x, y, lift): a moving part's node; userData.home is where it rests.
export function screen(m, color) {
  const paint = shine(color), glass = shine(WHITE, { reflect: 0.02, glow: 0.3 }), y = CY - HINGE, c = Math.cos(LEAN), s = Math.sin(LEAN);
  const at = (x, v, z) => [x, HINGE + v * c - z * s, v * s + z * c], on = (x, v, z) => ({ p: at(x, v, z), r: [LEAN, 0, 0] }); // the leaning board
  m.add(warp(extrude([[-0.42, 0, 0], [0.42, 0, 0], [0.36, 0.11, 0.08], [0.2, 0.3, 0], [-0.2, 0.3, 0], [-0.36, 0.11, 0.08]], 0.38, { bevel: 0.05, steps: 1, bseg: 1 }), (v) => { if (v.y < 0.06) v.y = 0; }, 0.55), paint); // it stands flat on the ground
  m.add(extrude(tv(W - 0.01, H), 0.26, { bevel: 0.07, steps: 1, bseg: 1, holes: [tv(W - 0.165, H - 0.155).reverse()] }), paint, { ...on(0, y, 0), shade: (x, v) => 0.88 + 0.14 * sstep(-H, H * 0.6, v) });
  m.add(sheet(tv(W - 0.08, H - 0.08)).rotateY(Math.PI), paint, { ...on(0, y, -0.05), ao: false, shade: 0.94 });
  m.add(sheet(tv(W - 0.08, H - 0.08)), glass, { ...on(0, y, FACE), ao: false, shadow: false });
  const put = (g, color2, x = 0, v = 0, node = null, turn = 0, lift = 0) => m.add(g, shine(color2), { ...(node ? { in: node, p: [x, v, lift], r: [0, 0, turn] } : { p: at(x, y + v, FACE + lift), r: [LEAN, 0, turn] }), ao: false });
  put.node = (name, x = 0, v = 0, z = 0) => { const n = m.node(name, at(x, y + v, FACE + z), m.root, [LEAN, 0, 0]); n.userData.home = n.position.toArray(); return n; }; return put;
}
// a picture part: a flat shape with soft front edges; what faces the glass is left out, nobody can see it
export const flat = (pts, d = 0.1, o = {}) => front(extrude(pts, d, { bevel: 0.03, round: 0.04, steps: 1, bseg: 1, ...o }), -d / 2 + (o.bevel ?? 0.03) + 1e-3).translate(0, 0, d / 2 - 0.035);
function front(g, z0) {
  const P = g.attributes.position, keep = []; for (let i = 0; i < P.count; i += 3) if (Math.max(P.getZ(i), P.getZ(i + 1), P.getZ(i + 2)) > z0) keep.push(i, i + 1, i + 2);
  const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) o.setAttribute(k, new THREE.Float32BufferAttribute(keep.flatMap((i) => Array.from({ length: a.itemSize }, (_, j) => a.array[i * a.itemSize + j])), a.itemSize)); return o;
}
export const bar = (w, h, d = 0.1, round = h / 2) => flat([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, { round, steps: 2 });
export const hop = (x) => (x > 0 && x < 1 ? Math.sin(x * Math.PI) : 0);
export { Model };
