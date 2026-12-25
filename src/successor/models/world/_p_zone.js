// Second round, shared by every invisible area of the editor: a clean see-through box, one fat rounded frame line, one chunky emblem floating in the middle.
//   import { zone, icon } from './_p_zone.js';
//   export default zone({ id, label, size: [w, h, d], color: hex or (opts) => hex, touch: 'touch only: what it does', variants, notes,
//     emblem(add, node, opts, m) { add(icon(points), shine(WHITE)); },   // draw it about 1 m across, centred on 0, front to +Z; it is scaled to fit the zone
//     move(e, t, opts, group) {} });                                    // optional: replaces the gentle turn. The emblem always floats up and down
// opts everywhere: size, shape: 'round' (needs a square floor), on: true (somebody is inside: the frame turns yellow).
import { THREE, Model, M, V3, TAU, clamp, extrude, skinGrid, smooth } from '../worldkit.js';
import { shine } from './_plain.js';
export const ZONE = { trigger: 0xff5c9e, player: 0x3d94ff, cutscene: 0xffc21f, wind: 0x5fdcf0, weather: 0x8fa4ff, gravity: 0xa95cf0, territory: 0xff8330, room: 0xfff0c4, move: 0xff6050, view: 0x18bfae, viewRoom: 0xd848c4, lit: 0xffe23d };
export const icon = (pts, depth = 0.24, o = {}) => smooth(extrude(pts, depth, { bevel: 0.05, bseg: 1, steps: 1, ...o }), 0.8); // a fat cut-out: flat faces, one clean bevel
export const oval = (x, y, rx, ry, lean = 0, n = 14) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, p = Math.cos(a) * rx, q = Math.sin(a) * ry; return [x + p * Math.cos(lean) - q * Math.sin(lean), y + p * Math.sin(lean) + q * Math.cos(lean), 0]; });

const isRound = (o, [w, , d]) => o.shape === 'round' && Math.abs(w - d) < 0.01;
const thick = ([w, h, d]) => clamp(0.04 + Math.min(w, h, d) * 0.016, 0.07, 0.22);
// the floor plan, `q` inside the true edge: [x, z, and the outward direction]
function plan([w, , d], round, q) {
  if (round) return Array.from({ length: 20 }, (_, i) => { const a = i / 20 * TAU; return [Math.sin(a) * (w / 2 - q), Math.cos(a) * (w / 2 - q), Math.sin(a), Math.cos(a)]; });
  const r = clamp(Math.min(w, d) * 0.09, 0.2, 0.7), out = [];
  [[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(([x, z], c) => { for (let i = 0; i < 3; i++) { const a = c * TAU / 4 + i / 2 * TAU / 4, s = Math.sin(a), k = Math.cos(a); out.push([x * (w / 2 - r) + s * (r - q), z * (d / 2 - r) + k * (r - q), s, k]); } });
  return out;
}
function box(m, size, round, color) {
  const h = size[1], T = thick(size), P = plan(size, round, T), n = P.length, paint = shine(color), o = { ao: false, shadow: false };
  for (const y of [T, h - T]) m.add(skinGrid(6, n, (u, v) => { const [x, z, nx, nz] = P[Math.round(v * n) % n], a = u * TAU, c = Math.cos(a) * T; return V3(x + nx * c, y + Math.sin(a) * T, z + nz * c); }), paint, o);
  const at = (round ? [2, 7, 12, 17] : [1, 4, 7, 10]).map((i) => P[i]);
  for (const [x, z] of at) m.add(skinGrid(6, 1, (u, v) => V3(x + Math.sin(u * TAU) * T, T + v * (h - 2 * T), z + Math.cos(u * TAU) * T)), paint, o);
  // only the far walls and the floor are tinted, so whatever is inside keeps its own bright colours
  const sh = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z))), g = new THREE.ExtrudeGeometry(sh, { depth: h - 2 * T, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, T, 0);
  m.add(g, M(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.4).getHex(), { kind: 'glow', opacity: 0.32, side: THREE.BackSide }), o);
}

export function zone({ id, label, size: SIZE, color, emblem, move, touch, variants, notes }) {
  const sizeOf = (o) => o.size || SIZE;
  return {
    id, label, family: 'Zones and markers', size: SIZE,
    build(opts = {}) {
      const m = new Model(), size = sizeOf(opts), c = typeof color === 'function' ? color(opts) : opts.color ?? color;
      box(m, size, isRound(opts, size), opts.on ? ZONE.lit : c);
      const e = m.node('emblem', [0, size[1] / 2, 0]); e.scale.setScalar(clamp(Math.min(...size) * 0.58, 1, 4.8)); e.userData.y = size[1] / 2;
      emblem((g, mat, o = {}) => m.add(g, mat, { in: e, ao: false, shadow: false, ...o }), e, opts, m);
      const g = m.done({ ao: 0 }); g.traverse((q) => { q.castShadow = false; }); return g; // a guide, not a thing: no shadow
    },
    animate(group, t, opts = {}) {
      const e = group.getObjectByName('emblem'), hop = opts.on ? 0.1 * Math.abs(Math.sin(t * TAU / 0.9)) : 0.03 * Math.sin(t * TAU / 3); e.position.y = e.userData.y + e.scale.x * hop;
      if (move) move(e, t, opts, group); else e.rotation.y = 0.35 * Math.sin(t * TAU / 6);
    },
    variants, notes,
    hitbox(opts = {}) { const s = sizeOf(opts), note = typeof touch === 'function' ? touch(opts) : touch; return [isRound(opts, s) ? { type: 'cylinder', size: [s[0] / 2, s[1]], pos: [0, 0, 0], sensor: true, note } : { type: 'box', size: s, pos: [0, 0, 0], sensor: true, note }]; },
  };
}
