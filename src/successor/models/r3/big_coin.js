// The Big Coin: the coin again, larger and in a slightly deeper gold, with the old big coin's cyan gem over the middle of its bar.
// The gem is four plain facets on each side, on a low upright edge, and it lies on top of the bar without cutting into it. Two meshes, two draw calls, ready for gfx/instancing.js.
import * as K from '../kit.js';
import coin, { spinCoin, SHINE, struckCoin, coinPicture, bar, SPIN_Y } from './coin.js';
import { gold, shine, GOLD } from './_pickups_shine.js';
const { THREE } = K;

export const BIG_R = 0.7;
// the two main colours, each with its own shades
export const COLORS = { gold: { ...GOLD, main: '#ffc316', deep: '#fa9d0c', pale: '#ffdc54' }, gem: { main: '#2fd6f6', low: '#3a9ee8', high: '#d8fbff' } };
const GEM = { w: 0.3, h: 0.37, foot: 0.195, rise: 0.235, top: 0.38 }; // in coin radii; z counts from the middle of the coin's thickness

function gemShape() {
  const p = [], { w, h, foot, rise, top } = GEM, c = [[0, h], [-w, 0], [0, -h], [w, 0]];
  for (const s of [1, -1]) c.forEach(([x, y], i) => { const [u, v] = c[(i + 1) % 4]; p.push(x * s, y, rise * s, u * s, v, rise * s, 0, 0, top * s, x * s, y, foot * s, u * s, v, foot * s, u * s, v, rise * s, x * s, y, foot * s, u * s, v, rise * s, x * s, y, rise * s, u * s, v, foot * s, x * s, y, foot * s, 0, 0, foot * s); }); // the last triangle is the underside
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.map((q) => q * BIG_R), 3)); g.computeVertexNormals(); return g;
}

let shared = null; // every big coin in a level uses the same shapes and the same materials
const MARKS = [bar(0, 0, 0.2, 0.9)];
const parts = () => (shared ??= [
  [struckCoin({ R: BIG_R, sides: 40, marks: MARKS }), gold({ map: coinPicture(MARKS, COLORS.gold), ...SHINE })],
  [gemShape(), shine(COLORS.gem.main, { env: 'gloss', low: COLORS.gem.low, high: COLORS.gem.high, shade: 0.4, glint: 0.4, fill: 0.45, spec: 0.3, rim: 0 })],
]);

export function build() {
  const M = new K.Model('bigCoin'), [metal, stone] = parts(); M.joint('spin', null, [0, SPIN_Y, 0]);
  M.add(...metal, 'spin', { p: [0, BIG_R, 0], name: 'bigCoinMesh', receive: false });
  M.add(...stone, 'spin', { p: [0, BIG_R, 0], name: 'bigCoinGem', receive: false });
  return M.bake();
}

export default {
  id: 'big_coin', label: 'Big Coin', family: 'Items', old: 'big_coin',
  blurb: 'The coin, larger and in a deeper gold, with a plain cyan gem over the middle of its bar on both faces, as before.',
  build, anims: ['idle'], animate: spinCoin,
  hitbox: [{ type: 'cylinder', size: [0.8, 1.6], sensor: true, note: 'pickup area, the same as now' }],
  views: [
    { label: 'Big Coin' },
    { label: 'Beside the small coin', build() { const g = new THREE.Group(), big = build(), small = coin.build(); big.position.x = 0.55; small.position.x = -0.75; g.add(small, big); return g; }, animate(g, t) { coin.animate(g.children[0], t); spinCoin(g.children[1], t); }, hitbox: [] },
  ],
  notes: 'Gold and gem: two meshes, two draw calls, one 256 x 128 texture; shapes and materials are shared by all big coins, so do not dispose them with a single one. The coin itself comes from struckCoin in coin.js, so a change to the coin\'s profile changes both. Joint "spin" is the game\'s spin node, at y 0.1 as now.',
};
