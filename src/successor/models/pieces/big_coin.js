// The Big Coin: the coin's big sibling. The same fat gold disc and darker face, much larger and thicker, with a raised 10 on each side.
// One vertex-coloured mesh, one draw call, ready for gfx/instancing.js.
import * as K from '../kit.js';
import coin from './coin.js';

const TAU = Math.PI * 2, SIDES = 20, SPIN_Y = 0.1;
export const BIG_R = 0.7;
const GOLD = '#ffc814', DEEP = '#f89f0e', PALE = '#ffee66', SIDE = '#c97806';
const EDGE_Z = 0.115, RIM = { r: 0.545, z: 0.205 }, DISH_Z = 0.175, TOP_Z = 0.225, FOOT_Z = 0.16; // half the edge band, crest of the rim, middle of the dish, face and foot of the number
// the number, sans serif: outline, then the hole in the 0
const ONE = [[-0.235, -0.27], [-0.095, -0.27], [-0.095, 0.27], [-0.205, 0.27], [-0.4, 0.14], [-0.4, 0.02], [-0.235, 0.125]];
const oval = (cx, rx, ry, pts) => pts.map(([x, y]) => [cx + x * rx, y * ry]);
const ZERO = oval(0.195, 0.205, 0.28, [[-0.4, -1], [0.4, -1], [0.84, -0.8], [1, -0.42], [1, 0.42], [0.84, 0.8], [0.4, 1], [-0.4, 1], [-0.84, 0.8], [-1, 0.42], [-1, -0.42], [-0.84, -0.8]]);
const HOLE = oval(0.195, 0.062, 0.135, [[-1, -1], [-1, 1], [1, 1], [1, -1]]);

function bigCoinGeo() {
  const p = [], n = [], c = [], idx = [], col = new K.THREE.Color(), V2 = K.THREE.Vector2;
  const v = (x, y, z, nx, ny, nz, hex) => { const l = Math.hypot(nx, ny, nz); col.set(hex); p.push(x, y, z); n.push(nx / l, ny / l, nz / l); c.push(col.r, col.g, col.b); return p.length / 3 - 1; };
  const ring = (r, z, out, up, hex) => Array.from({ length: SIDES }, (_, i) => { const a = (i + 0.5) / SIDES * TAU, x = Math.sin(a), y = Math.cos(a); return v(x * r, y * r, z, x * out, y * out, up, hex); });
  const edge = [];
  for (const s of [1, -1]) {
    const tri = (a, b, d) => (s > 0 ? idx.push(a, b, d) : idx.push(a, d, b));
    const outer = ring(BIG_R, EDGE_Z * s, 1, 0.35 * s, GOLD), crest = ring(RIM.r, RIM.z * s, 0.25, s, GOLD), lip = ring(RIM.r, RIM.z * s, 0, s, DEEP);
    const mid = v(0, 0, DISH_Z * s, 0, 0, s, DEEP);
    for (let i = 0; i < SIDES; i++) { const j = (i + 1) % SIDES; tri(outer[j], outer[i], crest[i]); tri(outer[j], crest[i], crest[j]); tri(lip[j], lip[i], mid); }
    // turned half round for the back, so it reads the right way on both sides
    const at = ([x, y], z, nx, ny, nz, hex) => v(x * s, y, z * s, nx * s, ny, nz * s, hex);
    for (const [line, hole] of [[ONE, []], [ZERO, HOLE]]) {
      const all = [...line, ...hole], top = all.map((q) => at(q, TOP_Z, 0, 0, 1, PALE));
      for (const [a, b, d] of K.THREE.ShapeUtils.triangulateShape(line.map((q) => new V2(...q)), hole.length ? [hole.map((q) => new V2(...q))] : [])) idx.push(top[a], top[b], top[d]);
      for (const loop of [line, hole]) loop.forEach((q, i) => { const w = loop[(i + 1) % loop.length], nx = w[1] - q[1], ny = q[0] - w[0], [a, b, d, e] = [[q, TOP_Z], [w, TOP_Z], [q, FOOT_Z], [w, FOOT_Z]].map(([k, z]) => at(k, z, nx, ny, 0, SIDE)); idx.push(a, d, b, b, d, e); });
    }
    edge.push(outer);
  }
  for (let i = 0; i < SIDES; i++) { const j = (i + 1) % SIDES, [a, b] = edge; idx.push(a[i], a[j], b[i], b[i], a[j], b[j]); }
  const F = K.THREE.Float32BufferAttribute, g = new K.THREE.BufferGeometry();
  g.setAttribute('position', new F(p, 3)); g.setAttribute('normal', new F(n, 3)); g.setAttribute('color', new F(c, 3)); g.setIndex(idx);
  return g;
}
// the coin's own gold (coin.js): a warm glow keeps the shaded side golden instead of brown
const goldMat = () => K.mat('#ffffff', { finish: 'metal', env: 0.1, spec: 0.5, sharp: 26, rim: 0.07, vertexColors: true, emissive: '#d08400', glow: 0.42 });

export function build() {
  const M = new K.Model('bigCoin'); M.joint('spin', null, [0, SPIN_Y, 0]);
  M.add(bigCoinGeo(), goldMat(), 'spin', { p: [0, BIG_R, 0], name: 'bigCoinMesh', receive: false });
  return M.bake();
}
// the game's own pickup motion: 4 rad/s and a 6 cm bob
function animate(g, t) { const J = g.userData.model.rest(); J.spin.rotation.y = t * 4; J.spin.position.y += Math.sin(t * 2) * 0.06; }

export default {
  id: 'big_coin', label: 'Big Coin', family: 'Items', old: 'big_coin',
  blurb: 'A big, extra thick gold coin with a 10 on each side, worth ten coins.',
  build, anims: ['idle'], animate,
  hitbox: [{ type: 'cylinder', size: [0.8, 1.6], sensor: true, note: 'pickup area, the same as now' }],
  views: [
    { label: 'Big Coin' },
    { label: 'Beside the small coin', build() { const g = new K.THREE.Group(), big = build(), small = coin.build(); big.position.x = 0.55; small.position.x = -0.75; g.add(small, big); return g; }, animate(g, t) { coin.animate(g.children[0], t); animate(g.children[1], t); }, hitbox: [] },
  ],
  notes: 'One vertex-coloured mesh, one draw call. Joint "spin" is the game\'s spin node, at y 0.1 as now.',
};
