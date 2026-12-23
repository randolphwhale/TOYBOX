// The key: the legacy key made crisp. A flat gold ring, a straight shaft with two plain teeth, and the blue ball in
// the middle of the ring. Two plain colours, nothing painted. Two draw calls, ready for gfx/instancing.js.
import * as K from '../kit.js';
import { shine, GOLD } from './_pickups_shine.js';
const { THREE, TAU } = K;

const BLUE = '#2f7dff', SPIN_Y = 0.12;
const BEVEL = 0.02;                                       // the one bevel, on every outer edge
const RING = { y: 0.79, out: 0.29, hole: 0.152, z: 0.074 }; // z: half its thickness
const SHAFT = 0.067, BALL = 0.1;                       // radii
const TEETH = [[0.055, 0.175, 0.28], [0.235, 0.35, 0.205]]; // bottom, top, how far out
const TOOTH_Z = 0.054;

function goldGeo() {
  const p = [], n = [], h = [];
  // each flat piece has its own normals, so edges stay crisp. h: what the sun's highlight sees (0: the same normals)
  const tri = (...c) => { for (const [P, N, H = [0, 0, 0]] of c) { p.push(...P); n.push(...N); h.push(...H); } };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  // spin an outline of [radius, height] round an axis; `put` turns (side, forward, height) into x, y, z
  const turn = (line, sides, put, round) => { for (let k = 0; k < line.length - 1; k++) {
    const [[r0, a0], [r1, a1]] = [line[k], line[k + 1]], l = Math.hypot(r1 - r0, a1 - a0), out = (a1 - a0) / l, up = (r0 - r1) / l;
    const at = (i, r, a) => { const t = i / sides * TAU, s = Math.sin(t), c = Math.cos(t), v = [put(s * r, c * r, a), put(s * out, c * out, up, true)]; if (round && out > -0.5) { const q = (r - RING.hole) / (RING.out - RING.hole) * 0.75; v.push(put(s * q, c * q, Math.sign(a), true)); } return v; };
    for (let i = 0; i < sides; i++) { if (r0) tri(at(i, r0, a0), at(i + 1, r0, a0), at(i + 1, r1, a1)); if (r1) tri(at(i, r0, a0), at(i + 1, r1, a1), at(i, r1, a1)); }
  } };
  const { y, out, hole, z } = RING, b = BEVEL;
  turn([[hole, z], [hole, -z], [out - b, -z], [out, b - z], [out, z - b], [out - b, z], [hole, z]], 32, (s, c, a, dir) => [-s, dir ? c : c + y, a], true);
  const up = (s, c, a) => [s, a, c];
  turn([[0, 0], [SHAFT - b, 0], [SHAFT, b], [SHAFT, y - hole - 0.04]], 12, up);
  // a tooth: a bar with bevelled edges, open where it enters the shaft
  for (const [y0, y1, x] of TEETH) {
    const m = (y0 + y1) / 2, hy = (y1 - y0) / 2, hz = TOOTH_Z, x0 = 0.03, S = Math.SQRT1_2, T = 1 / Math.sqrt(3);
    const flat = (N, ...c) => { const v = c.map((q) => [q, N]); v.length === 3 ? tri(...v) : quad(...v); };
    for (const s of [1, -1]) {
      const f = (N, ...c) => flat(N, ...(s > 0 ? c : c.reverse())), Y = (q) => m + q * s, Z = (q) => q * s; // the second half is the first turned round x
      const A = (X) => [X, Y(-hy + b), Z(hz)], B = (X) => [X, Y(hy - b), Z(hz)], C = (X) => [X, Y(hy), Z(hz - b)], D = (X) => [X, Y(hy), Z(b - hz)], G = (X) => [X, Y(hy - b), Z(-hz)], e = x - b;
      const fwd = (N, a, c) => flat(N, a(x0), a(e), c(e), c(x0));
      fwd([0, 0, s], A, B); fwd([0, S * s, S * s], B, C); fwd([0, s, 0], C, D); fwd([0, S * s, -S * s], D, G);
      const b1 = [x, Y(hy - b), Z(hz - b)], d1 = [x, Y(hy - b), Z(b - hz)], a1 = [x, Y(b - hy), Z(hz - b)];
      flat([S, 0, S * s], A(e), a1, b1, B(e)); flat([S, S * s, 0], C(e), b1, d1, D(e));
      flat([T, T * s, T * s], B(e), b1, C(e)); flat([T, T * s, -T * s], D(e), d1, G(e)); flat([1, 0, 0], a1, d1, b1);
    }
  }
  const F = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry();
  g.setAttribute('position', new F(p, 3)); g.setAttribute('normal', new F(n, 3)); g.setAttribute('aShine', new F(h, 3)); return g;
}

let shared = null; // every key in a level uses the same shapes and materials
const parts = () => (shared ??= {
  gold: [goldGeo(), shine(GOLD.main, { env: 'metal', low: GOLD.low, high: GOLD.high, shade: 0.2, glint: 0.2, fill: 0.5, spec: 0.65, sharp: 30, rim: 0, round: true })],
  ball: [new THREE.SphereGeometry(BALL, 18, 12), shine(BLUE, { env: 'gloss', low: '#5a58e0', high: '#dcecff', shade: 0.4, glint: 0, fill: 0.5, spec: 0.6, sharp: 30, rim: 0 })],
});

function build() {
  const M = new K.Model('key'), P = parts(); M.joint('spin', null, [0, SPIN_Y, 0]);
  M.add(...P.gold, 'spin', { name: 'keyMesh', receive: false }); M.add(...P.ball, 'spin', { p: [0, RING.y, 0], name: 'keyBall', receive: false });
  return M.bake();
}

export default {
  id: 'key', label: 'Key', family: 'Items', old: 'key',
  blurb: 'The legacy key, made crisp: a flat gold ring, a straight shaft, two plain teeth, and the blue ball in the middle of the ring.',
  build, anims: ['idle'],
  animate(g, t) { const J = g.userData.model.rest(); J.spin.rotation.y = t * 2.2; J.spin.position.y += Math.sin(t * 2.2) * 0.06; },
  hitbox: [{ type: 'cylinder', size: [0.5, 1.2], sensor: true, note: 'pickup area' }],
  views: [{ label: 'Key' }],
  notes: 'Two meshes (gold "keyMesh", blue "keyBall"), no texture, two draw calls; shapes and materials are shared by all keys, so do not dispose them with a single key. Joint "spin" is the game\'s spin node. The game only counts keys: Pip never holds one and it does not follow him, and there are no key colours, so there is no carried view and no variant.',
};
