// Ball form, the PICKUP: the old token's own parts, made properly. A thick yellow rim, a deep teal dish, and a big teal ball with one
// yellow band sitting through the middle, so that it bulges out of both faces. The ball rolls in its seat while the token spins.
// No textures: every surface is one colour and only the narrow bevels turn the light.
import * as K from '../kit.js';
const { TAU, THREE } = K;

// ---------- colours: two main ones, Pip's hat and bobble, each followed by its shades
const TEAL = '#2bd6c0', DISH = '#149aa0', DISH_IN = '#0e7f8a';   // the dish is the same teal in shade, a little deeper by the ball
const GOLD = '#ffd23f', GOLD_LO = '#f7b934';                      // the band's two cut edges

// ---------- measures (metres)
const R = 0.47, RIM = 0.085, HALF = 0.065, BEVEL = 0.024, FLOOR = 0.048;  // token: radius, rim width, half its thickness, cut edge, half the thickness of the dish
const BALL = 0.3, BAND = 0.062, PROUD = 0.018;                            // ball radius, half the band's width, how far the band stands out
const TILT = 0.42, START = 1.45, ROLL = 3;                                              // the band's lean at rest and at time 0, how fast the ball rolls (radians a second)

// ---------- shapes turned round Z from strips: { a, b: [radius, z], na, nb: normals, ca, cb: colours }, listed from +z to -z
const cut = (a, b, ca, cb = ca) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(a[1] - b[1]) / l, (b[0] - a[0]) / l]; return { a, b, na: n, nb: n, ca, cb }; }; // a flat strip keeps one normal, so its edges stay crisp
const back = (s) => ({ a: [s.b[0], -s.b[1]], b: [s.a[0], -s.a[1]], na: [s.nb[0], -s.nb[1]], nb: [s.na[0], -s.na[1]], ca: s.cb, cb: s.ca });
const both = (half, middle) => [...half, middle, ...half.map(back).reverse()];
function turned(strips, seg) {
  const P = [], N = [], C = [], I = [], c = new THREE.Color();
  for (const s of strips) {
    const o = P.length / 3;
    for (let i = 0; i < seg; i++) for (const [p, n, k] of [[s.a, s.na, s.ca], [s.b, s.nb, s.cb]]) { const t = (i + 0.5) / seg * TAU, x = Math.cos(t), y = Math.sin(t); P.push(x * p[0], y * p[0], p[1]); N.push(x * n[0], y * n[0], n[1]); c.set(k); C.push(c.r, c.g, c.b); }
    for (let i = 0; i < seg; i++) { const a = o + i * 2, b = o + (i + 1) % seg * 2; if (s.a[0] > 1e-5) I.push(a, a + 1, b); if (s.b[0] > 1e-5) I.push(b, a + 1, b + 1); }
  }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('color', new F(C, 3)); g.setIndex(I); return g;
}
function token() {
  const seat = Math.sqrt(BALL ** 2 - FLOOR ** 2) - 0.02; // runs in under the ball
  return turned(both([cut([seat, FLOOR], [R - RIM, HALF], DISH_IN, DISH), cut([R - RIM, HALF], [R - BEVEL, HALF], GOLD), cut([R - BEVEL, HALF], [R, HALF - BEVEL], GOLD)], cut([R, HALF - BEVEL], [R, BEVEL - HALF], GOLD)), 20);
}
function ball() {
  const at = (z) => [Math.sqrt(BALL ** 2 - z * z), z], up = (z) => at(z).map((q) => q / BALL), skin = (a, b) => ({ a: at(a), b: at(b), na: up(a), nb: up(b), ca: TEAL, cb: TEAL }), top = BALL + PROUD;
  const z = [BALL, BALL * 0.88, BALL * 0.58, BAND];
  return turned(both([skin(z[0], z[1]), skin(z[1], z[2]), skin(z[2], z[3]), cut(at(BAND), [top, BAND], GOLD_LO)], cut([top, BAND], [top, -BAND], GOLD)), 18);
}

export function buildPickup() {
  const M = new K.Model('ball_pickup'); M.joint('spin', null, [0, 0.5, 0]); M.joint('icon', 'spin', [0, 0.16, 0]); M.joint('ballRoll', 'icon', [0, 0, 0], [0, 0, TILT]);
  M.add(token(), K.mat('#ffffff', { finish: 'satin' }), 'icon', { name: 'pickupToken' });
  M.add(K.place(ball(), { r: [Math.PI / 2, 0, 0] }), K.mat('#ffffff', { finish: 'satin', rim: 0.02, env: 0, spec: 0.07, sharp: 14 }), 'ballRoll', { name: 'pickupBall', receive: false });
  return M.bake();
}
export function animatePickup(g, t) { // spin 2.4 rad/s and a 0.15 m bob, as in the game; the ball rolls like a wheel, so the band always crosses its face
  const J = g.userData.model.rest(); J.spin.rotation.y = t * 2.4; J.spin.position.y = 0.5 + Math.sin(t * 2.6) * 0.15; J.ballRoll.rotation.z = START - t * ROLL;
}
