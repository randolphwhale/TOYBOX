// The Big Coin: the legacy big coin with the ordinary coin's treatment. It is struck by the same code as the coin (slight outer bevel, pale
// middle pressed in with a bevelled wall, a plain straight bar raised in it), larger and in a slightly deeper gold, with a cut cyan gem
// held over the middle of the bar on both faces. Two meshes (gold, gem), one small painted texture, two draw calls, ready for gfx/instancing.js.
import * as K from '../kit.js';
import coin, { spinCoin, SHINE, struckCoin, coinPicture, bar, SPIN_Y } from './coin.js';
import { gold, GOLD, shine } from './_pickups_shine.js';
const { THREE } = K;

export const BIG_R = 0.7;
// the main colours, each with its own shades
export const COLORS = {
  gold: { ...GOLD, main: '#ffc61a', deep: '#faa00e', pale: '#ffdc54', low: '#e38226' },
  gem: { main: '#34e2fb', deep: '#06a4e4', pale: '#c4fcff', low: '#4aa8f0', high: '#c4f6ff' },
};

// Measures in coin radii; z counts from the middle of the coin's thickness.
const FLOOR = 0.12; // the pressed-in middle, a hair under its surface
const GEM = { w: 0.325, h: 0.365, table: 0.5, girdle: 0.232, mid: 0.29, top: 0.325 };
const CLAW = { lip: 0.05, top: 0.24, bevel: 0.02 }; // the gold setting: how far it stands out round the stone, and how high
const diamond = (grow = 0) => { const { w, h } = GEM, k = 1 + grow * Math.hypot(w, h) / (w * h); return [[0, h * k], [-w * k, 0], [0, -h * k], [w * k, 0]]; }; // counter-clockwise; grow is measured square to the sides
const BAR = bar(0, 0, 0.2, 1.08), SEAT = { outline: diamond(CLAW.lip) };

// a small writer of flat faces, points counter-clockwise from outside. side -1 is the back: the front turned half round.
class Facets {
  p = []; n = []; uv = []; c = []; side = 1; col = new THREE.Color();
  face(pts, { uv = [0, 0], colors = null } = {}) {
    const [a, b, d] = pts, u = b.map((q, i) => q - a[i]), w = d.map((q, i) => q - a[i]), m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...m), s = this.side;
    for (let i = 1; i < pts.length - 1; i++) for (const k of [0, i, i + 1]) {
      const [x, y, z] = pts[k]; this.p.push(x * s * BIG_R, y * BIG_R, z * s * BIG_R); this.n.push(m[0] * s / l, m[1] / l, m[2] * s / l); this.uv.push(...uv);
      if (colors) { this.col.set(colors[k] ?? colors[0]); this.c.push(this.col.r, this.col.g, this.col.b); }
    }
  }
  geometry() { const F = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.uv, 2], ['color', this.c, 3]]) if (a.length) g.setAttribute(k, new F(a, s)); return g; }
}
const lift = (l, z) => l.map(([x, y]) => [x, y, z]);
const band = (W, lo, hi, o) => lo.forEach((_, i) => { const j = (i + 1) % lo.length; W.face([lo[i], lo[j], hi[j], hi[i]], typeof o === 'function' ? o(i) : o); });

function goldShape() {
  const W = new Facets(), { lip, top, bevel } = CLAW, main = { uv: [0.82, 0.86] }, wall = { uv: [0.95, 0.94] };
  for (W.side of [1, -1]) {
    const foot = lift(diamond(lip), FLOOR), edge = lift(diamond(lip), top - bevel), crest = lift(diamond(lip - bevel), top), inner = lift(diamond(0), top), seat = lift(diamond(0), GEM.girdle - 0.02);
    band(W, foot, edge, wall); band(W, edge, crest, main); band(W, crest, inner, main); band(W, inner, seat, wall);
  }
  const a = struckCoin({ R: BIG_R, sides: 36, marks: [BAR] }).toNonIndexed(), b = W.geometry(), g = new THREE.BufferGeometry();
  for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['aShine', 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute([...a.attributes[k].array, ...(b.attributes[k] || b.attributes.normal).array], s));
  return g;
}

// The stone: a flat table, and four facets on each of its four sides. Tones follow a real stone: light on top, gathered again low down.
function gemShape() {
  const W = new Facets(), C = COLORS.gem, mix = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
  for (W.side of [1, -1]) {
    const G = lift(diamond(0.004), GEM.girdle), T = lift(diamond().map(([x, y]) => [x * GEM.table, y * GEM.table]), GEM.top);
    const on = (p, q) => p.map((v, k) => v + (q[k] - v) * 0.36), P = on(T[0], T[3]), Q = on(T[1], T[2]), cut = [[], [Q], [], [P]]; // where the light's edge crosses the table's rim
    G.forEach((g, i) => { // each side: a low facet along the girdle, one at each corner, one up to the table
      const j = (i + 1) % 4, h = G[j], M = [(g[0] + h[0]) * 0.41, (g[1] + h[1]) * 0.41, GEM.mid], up = i === 0 || i === 3;
      const point = up ? C.pale : C.deep, side = up ? C.main : mix(C.main, C.deep, 0.45), [a, b] = i % 2 ? [side, point] : [point, side];
      W.face([g, h, M], { colors: [up ? mix(C.main, C.deep, 0.35) : C.main] });
      W.face([g, M, T[i]], { colors: [a] }); W.face([M, h, T[j]], { colors: [b] });
      W.face([M, T[j], ...cut[i], T[i]], { colors: [up ? mix(C.main, C.pale, 0.35) : mix(C.main, C.deep, 0.15)] });
    });
    // the table, with a clean slanting edge of reflected light across it
    W.face([T[0], T[1], Q, P], { colors: [mix(C.main, C.pale, 0.22)] }); W.face([P, Q, T[2], T[3]], { colors: [mix(C.main, C.deep, 0.42)] });
  }
  return W.geometry();
}

let shared = null; // every big coin in a level uses the same shapes and the same materials
const parts = () => (shared ??= [
  [goldShape(), gold({ map: coinPicture([BAR, SEAT], COLORS.gold), ...SHINE })],
  [gemShape(), shine('#ffffff', { env: 'glass', vertexColors: true, low: COLORS.gem.low, high: COLORS.gem.high, shade: 0.3, glint: 0.65, fill: 0.7, spec: 0.5 })],
]);

export function build() {
  const M = new K.Model('bigCoin'), [metal, stone] = parts(); M.joint('spin', null, [0, SPIN_Y, 0]);
  M.add(...metal, 'spin', { p: [0, BIG_R, 0], name: 'bigCoinMesh', receive: false });
  M.add(...stone, 'spin', { p: [0, BIG_R, 0], name: 'bigCoinGem', receive: false });
  return M.bake();
}

export default {
  id: 'big_coin', label: 'Big Coin', family: 'Items', old: 'big_coin',
  blurb: 'The coin, larger and in a deeper gold, with a cut cyan gem set over the middle of its bar on both faces.',
  build, anims: ['idle'], animate: spinCoin,
  hitbox: [{ type: 'cylinder', size: [0.8, 1.6], sensor: true, note: 'pickup area, the same as now' }],
  views: [
    { label: 'Big Coin' },
    { label: 'Beside the small coin', build() { const g = new THREE.Group(), big = build(), small = coin.build(); big.position.x = 0.55; small.position.x = -0.75; g.add(small, big); return g; }, animate(g, t) { coin.animate(g.children[0], t); spinCoin(g.children[1], t); }, hitbox: [] },
  ],
  notes: 'Gold and gem: two meshes, two draw calls, one 256 x 128 texture; shapes and materials are shared by all big coins, so do not dispose them with a single one. The coin itself comes from struckCoin in coin.js, so a change to the coin\'s profile changes both. Joint "spin" is the game\'s spin node, at y 0.1 as now.',
};
