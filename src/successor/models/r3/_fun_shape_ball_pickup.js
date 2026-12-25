// Ball form, the PICKUP: the old token's own parts, made properly. A yellow rim with one narrow cut edge, a calm deep teal dish, and a big
// glossy teal ball with a raised yellow belt, set right through the middle, so that it bulges out of both faces.
// The belt rests level; now and then the ball rolls half a turn in its seat and comes to rest level again.
// No textures: every surface is one colour, and the rounds are cut finely enough to look round.
import * as K from '../kit.js';
const { TAU, THREE } = K;

// ---------- colours: two main ones, Lad's hat and bobble, each followed by its shades
const TEAL = '#2bd6c0', DISH = '#18a9ab', SOCKET = '#118c95';   // the same teal in shade, and deeper where it dips in under the ball
const GOLD = '#ffd23f', GOLD_LO = '#fbbd36';                     // the belt's cut edges

// ---------- measures (metres)
const R = 0.47, RIM = 0.078, HALF = 0.066, BEVEL = 0.018, FLOOR = 0.046, DEEP = 0.034;   // token: radius, rim width, half its thickness, cut edge, half the thickness of the dish at the rim and at the ball
const BALL = 0.315, BELT = 0.058, PROUD = 0.01, CUT = 0.006;   // ball radius, half the belt's width, how far it stands out, its cut edge
const REST = 1.7, TURN = 0.9;                                              // seconds the belt rests level, seconds the half turn takes

// ---------- shapes turned round Z from strips: { a, b: [radius, z], na, nb: normals, ca, cb: colours }, listed from +z to -z
const cut = (a, b, ca, cb = ca) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(a[1] - b[1]) / l, (b[0] - a[0]) / l]; return { a, b, na: n, nb: n, ca, cb }; }; // a flat strip keeps one normal, so its edges stay crisp
const back = (s) => ({ a: [s.b[0], -s.b[1]], b: [s.a[0], -s.a[1]], na: [s.nb[0], -s.nb[1]], nb: [s.na[0], -s.na[1]], ca: s.cb, cb: s.ca });
const both = (half, middle) => [...half, ...(middle ? [middle] : []), ...half.map(back).reverse()];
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
  const seat = Math.sqrt(BALL ** 2 - DEEP ** 2) - 0.006, inner = R - RIM;
  return turned(both([
    cut([seat, DEEP], [inner, FLOOR], SOCKET, DISH), cut([inner, FLOOR], [inner, HALF], GOLD_LO),
    cut([inner, HALF], [R - BEVEL, HALF], GOLD), cut([R - BEVEL, HALF], [R, HALF - BEVEL], GOLD),
  ], cut([R, HALF - BEVEL], [R, BEVEL - HALF], GOLD)), 36);
}
function ball() {
  const at = (a) => [Math.cos(a) * BALL, Math.sin(a) * BALL], up = (a) => [Math.cos(a), Math.sin(a)], skin = (a, b) => ({ a: at(a), b: at(b), na: up(a), nb: up(b), ca: TEAL, cb: TEAL });
  const top = BALL + PROUD, low = Math.asin(BELT / BALL), n = 7, a = (i) => K.mix(Math.PI / 2, low, i / n);
  const g = turned(both([...Array.from({ length: n }, (_, i) => skin(a(i), a(i + 1))), cut(at(low), [top - CUT, BELT], GOLD_LO), cut([top - CUT, BELT], [top, BELT - CUT], GOLD), cut([top, BELT - CUT], [top, 0], GOLD)]), 32);
  // the belt sinks to the ball's own skin where it goes into the seat, so the ball stays a clean circle there
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, y), skinR = Math.sqrt(BALL * BALL - z * z);
    if (l > skinR + 1e-4) { const k = K.mix(skinR + 0.0015, l, K.sstep(0.1, 0.6, Math.abs(y) / l)) / l; p.setXY(i, x * k, y * k); }
  }
  return g;
}

// The kit's finish, but a colour in shade deepens toward itself (yellow to orange, teal to deep teal) where the plain toon shade goes brown
function warm(o, lift) {
  const m = K.mat('#ffffff', { ...o, unique: true }), was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { was(s, r); s.fragmentShader = s.fragmentShader.replace('vec3 kN = normalize(normal)', `float kLit = clamp(max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) / max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), 0.0, 1.0);
        outgoingLight += diffuseColor.rgb * diffuseColor.rgb * (1.0 - kLit) * ${lift.toFixed(3)}; vec3 kN = normalize(normal)`); };
  m.customProgramCacheKey = () => 'ballPickup' + lift; return m;
}

export function buildPickup() {
  const M = new K.Model('ball_pickup'); M.joint('spin', null, [0, 0.5, 0]); M.joint('icon', 'spin', [0, 0.16, 0]); M.joint('ballRoll', 'icon');
  M.add(token(), warm({ finish: 'satin' }, 0.75), 'icon', { name: 'pickupToken', receive: false });
  M.add(K.place(ball(), { r: [Math.PI / 2, 0, 0] }), warm({ finish: 'gloss', rim: 0.04, env: 0, spec: 0.24, sharp: 70 }, 0.45), 'ballRoll', { name: 'pickupBall', receive: false });
  return M.bake();
}
// the ball's roll at time t: level, then half a turn that eases in, runs a little past and settles level (half a turn looks the same as none)
export function pickupRoll(t) {
  const n = REST + TURN, k = Math.max(0, (t % n) - REST) / TURN, e = K.ease(k) + 8 * k ** 3 * (1 - k) ** 2;
  return -Math.PI * (Math.floor(t / n) + e);
}
export function animatePickup(g, t) { // spin 2.4 rad/s and a 0.15 m bob, as in the game
  const J = g.userData.model.rest(); J.spin.rotation.y = t * 2.4; J.spin.position.y = 0.5 + Math.sin(t * 2.6) * 0.15; J.ballRoll.rotation.z = pickupRoll(t);
}
