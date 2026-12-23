// The coin: a fat gold disc with a wide soft rim, a plain darker face and one bright lozenge on each side.
// One vertex-coloured mesh, one draw call, ready for gfx/instancing.js.
import * as K from '../kit.js';

const TAU = Math.PI * 2, SIDES = 18, R = 0.4, SPIN_Y = 0.1;
const GOLD = '#ffd21f', DEEP = '#f9ab12';
const RIM = { r: 0.3, z: 0.1 }, EDGE_Z = 0.052, DISH_Z = 0.088; // crest of the rim, half the edge band, middle of the dish
const LOZ = { w: 0.12, h: 0.2, z: 0.11 };

function coinGeo() {
  const p = [], n = [], c = [], idx = [], col = new K.THREE.Color();
  const v = (x, y, z, nx, ny, nz, hex) => { const l = Math.hypot(nx, ny, nz); col.set(hex); p.push(x, y, z); n.push(nx / l, ny / l, nz / l); c.push(col.r, col.g, col.b); return p.length / 3 - 1; };
  const ring = (r, z, out, up, hex) => Array.from({ length: SIDES }, (_, i) => { const a = (i + 0.5) / SIDES * TAU, x = Math.sin(a), y = Math.cos(a); return v(x * r, y * r, z, x * out, y * out, up, hex); });
  const edge = [];
  for (const s of [1, -1]) {
    const tri = (a, b, d) => (s > 0 ? idx.push(a, b, d) : idx.push(a, d, b));
    const outer = ring(R, EDGE_Z * s, 1, 0.35 * s, GOLD), crest = ring(RIM.r, RIM.z * s, 0.25, s, GOLD), lip = ring(RIM.r, RIM.z * s, 0, s, DEEP);
    const mid = v(0, 0, DISH_Z * s, 0, 0, s, DEEP);
    for (let i = 0; i < SIDES; i++) { const j = (i + 1) % SIDES; tri(outer[j], outer[i], crest[i]); tri(outer[j], crest[i], crest[j]); tri(lip[j], lip[i], mid); }
    // the mark: four facets lit as one flat shape, its foot sunk just below the dish
    const top = v(0, 0, LOZ.z * s, 0, 0, s, GOLD);
    const foot = [[0, 1], [-1, 0], [0, -1], [1, 0]].map(([x, y]) => v(x * LOZ.w, y * LOZ.h, (DISH_Z + 0.002) * s, x * 0.12, y * 0.12, s, GOLD));
    foot.forEach((q, i) => tri(top, q, foot[(i + 1) % 4]));
    edge.push(outer);
  }
  for (let i = 0; i < SIDES; i++) { const j = (i + 1) % SIDES, [a, b] = edge; idx.push(a[i], a[j], b[i], b[i], a[j], b[j]); }
  const F = K.THREE.Float32BufferAttribute, g = new K.THREE.BufferGeometry();
  g.setAttribute('position', new F(p, 3)); g.setAttribute('normal', new F(n, 3)); g.setAttribute('color', new F(c, 3)); g.setIndex(idx);
  return g;
}
// a warm glow keeps the shaded side golden instead of brown
const goldMat = () => K.mat('#ffffff', { finish: 'metal', env: 0.1, spec: 0.5, sharp: 26, rim: 0.07, vertexColors: true, emissive: '#d08400', glow: 0.42 });

function build() {
  const M = new K.Model('coin'); M.joint('spin', null, [0, SPIN_Y, 0]);
  M.add(coinGeo(), goldMat(), 'spin', { p: [0, R, 0], name: 'coinMesh', receive: false });
  return M.bake();
}
// the game's own pickup motion: 4 rad/s and a 6 cm bob
function animate(g, t) { const J = g.userData.model.rest(); J.spin.rotation.y = t * 4; J.spin.position.y += Math.sin(t * 2) * 0.06; }

export default {
  id: 'coin', label: 'Coin', family: 'Items', old: 'coin',
  blurb: 'A fat gold coin with a soft rim and one plain diamond on each side.',
  build, anims: ['idle'], animate,
  hitbox: [{ type: 'cylinder', size: [0.45, 1], sensor: true, note: 'pickup area, the same as now' }],
  views: [{ label: 'Coin' }],
  notes: 'One vertex-coloured mesh, one draw call. Joint "spin" is the game\'s spin node, at y 0.1 as now.',
};
