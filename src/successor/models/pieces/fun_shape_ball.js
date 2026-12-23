// Ball form: the pickup, and Pip rolled up into a ball.
//
// The design: a beach ball whose panels are Pip's clothes. Every panel runs from one side pole to the other, in the order you
// would meet them going round a curled-up Pip: face, hat (brim, stripe, bobble, stripe, brim), hair, scarf, jumper, shorts,
// jumper, scarf. The ball rolls about the same axis, so his clothes sweep past in order at any angle, and his
// shoulders cover the two poles where the panels meet.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, clamp, mix, sstep } = K;
export const BALL_R = 0.55; // the radius the game rolls with (systems/shapeshift.js)
const RAD = Math.PI / 180;
// pip.js COL
const C = { skin: '#ffcf9e', nose: '#ff9f86', cheek: '#ff9a8a', hat: '#1fc4b2', cuff: '#12978a', white: '#fffaf0', pom: '#ffd23f', shirt: '#ff8a3d', shorts: '#3a4db0', scarf: '#ee414a', mitten: '#ffdf55', boot: '#95522d', sole: '#5a3018', hair: '#8a4820', ink: '#15152a' };

// ---------- the panels. Angles in degrees round the ball: 0 = straight ahead, 90 = top, 180 = back, 270 = floor
// [from, to, top, edge, power]: radius (1 = BALL_R) in the middle and at the seams, and how square the swell is
const SWELL = [
  [-25, 38, 0.978, 0.955, 6], [38, 55, 1.012, 0.95, 2.2], [55, 141, 0.99, 0.955, 8], [141, 158, 1.012, 0.95, 2.2], [158, 171, 0.98, 0.95, 3],
  [171, 188, 1.008, 0.945, 2.2], [188, 236, 0.99, 0.95, 6], [236, 276, 0.99, 0.95, 5], [276, 319, 0.99, 0.945, 6], [319, 335, 1.008, 0.945, 2.2],
];
const PAINT = [ // [from, to, colour, slices]
  [-25, 38, C.skin, 6], [38, 55, C.cuff, 4], [55, 63, C.hat, 1], [63, 75, C.white, 1], [75, 121, C.hat, 4], [121, 133, C.white, 1], [133, 141, C.hat, 1], [141, 158, C.cuff, 4],
  [158, 171, C.hair, 2], [171, 188, C.scarf, 4], [188, 236, C.shirt, 5], [236, 276, C.shorts, 5], [276, 319, C.shirt, 5], [319, 335, C.scarf, 4],
];
const norm = (a) => { a %= 360; if (a < -25) a += 360; if (a >= 335) a -= 360; return a; };
const swellAt = (a, b, sw) => { // a degrees round, b = angle from the +X pole (radians)
  sw = sw || SWELL.find((s) => a >= s[0] && a < s[1]) || SWELL[0]; const t = Math.abs((a - sw[0]) / (sw[1] - sw[0]) * 2 - 1);
  return mix(0.965, mix(sw[2], sw[3], Math.pow(t, sw[4])), sstep(0.12, 0.8, Math.sin(b)));
};
const dirOf = (a, b) => V3(Math.cos(b), Math.sin(b) * Math.sin(a * RAD), Math.sin(b) * Math.cos(a * RAD));
const surf = (a, b, sw) => dirOf(a, b).multiplyScalar(BALL_R * swellAt(sw ? a : norm(a), b, sw));
const radiusAlong = (d) => BALL_R * swellAt(norm(Math.atan2(d.y, d.z) / RAD), Math.acos(clamp(d.x, -1, 1)));
const skinColor = (g, c) => { const k = new K.THREE.Color(c); return K.tint(g, () => [k.r, k.g, k.b]); };

function panels(lat, cut) {
  return K.merge(PAINT.map(([a0, a1, color, n]) => {
    n = Math.max(1, Math.round(n * cut)); const sw = SWELL.find((s) => a0 >= s[0] && a1 <= s[1]), col = new K.THREE.Color(color), P = [], N = [], CO = [], I = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= lat; i++) {
      // slices sit closer together at the seams, so the swell is round
      const e = j / n, t = n > 3 ? mix(e, 0.5 - 0.5 * Math.cos(e * Math.PI), 0.65) : e, a = mix(a0, a1, t), b = (i / lat) * Math.PI, p = surf(a, b, sw);
      const bb = clamp(b, 0.03, Math.PI - 0.03), aa = clamp(a, sw[0] + 0.6, sw[1] - 0.6), da = surf(aa + 0.5, bb, sw).sub(surf(aa - 0.5, bb, sw)), db = surf(aa, bb + 0.01, sw).sub(surf(aa, bb - 0.01, sw)), nn = da.cross(db).normalize(); if (nn.dot(p) < 0) nn.negate();
      P.push(p.x, p.y, p.z); N.push(nn.x, nn.y, nn.z);
      // painted shade tucked into the seams
      const d = Math.min(a - sw[0], sw[1] - a) * RAD * BALL_R * Math.sin(b), k = mix(0.74, 1, sstep(-0.004, 0.035, d)); CO.push(col.r * mix(1, k, 0.9), col.g * k, col.b * k);
      if (j < n && i < lat) { const q = j * (lat + 1) + i, r = q + lat + 1; if (i > 0) I.push(q, r, q + 1); if (i < lat - 1) I.push(q + 1, r, r + 1); }
    }
    const g = new K.THREE.BufferGeometry(), F = (x, s) => new K.THREE.Float32BufferAttribute(x, s); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(new Array(P.length / 3 * 2).fill(0), 2)); g.setAttribute('color', F(CO, 3)); g.setIndex(I);
    // face outward
    const A = V3().fromArray(P, I[0] * 3), B = V3().fromArray(P, I[1] * 3), D = V3().fromArray(P, I[2] * 3), c = A.clone(); if (B.sub(A).cross(D.sub(A)).dot(c) < 0) K.flip(g); return g;
  }));
}
// a low pad that follows the ball: a = degrees round, x = metres sideways, outline(angle) -> [side, forward] in metres
function pad(a, x, outline, lift, color, { seg = 14, rings = 3, sink = 0.012, edge = 0.8, stop = 999 } = {}) {
  const b = Math.acos(x / BALL_R), o = dirOf(a, b), up = dirOf(a + 90, Math.PI / 2), fw = up.clone().addScaledVector(o, -up.dot(o)).normalize(), sd = fw.clone().cross(o).normalize(), P = [], I = [], col = new K.THREE.Color(color), CO = [];
  const put = (q, r) => { const [u, v] = outline(q), d = o.clone().multiplyScalar(BALL_R).addScaledVector(sd, u * r).addScaledVector(fw, v * r).normalize(), h = r >= 1 ? -sink : lift * Math.pow(1 - r * r, 0.5); const g = Math.atan2(d.y, d.z) / RAD, w = Math.acos(clamp(d.x, -1, 1)), over = g > stop; if (over) d.copy(dirOf(stop, w)); d.multiplyScalar(radiusAlong(d) + (over ? 0.002 : h)); P.push(d.x, d.y, d.z); const k = mix(1, edge, sstep(0.55, 1, r)); CO.push(col.r * k, col.g * k, col.b * k); };
  put(0, 0); for (let k = 1; k <= rings; k++) for (let i = 0; i < seg; i++) put(i / seg * TAU, Math.sin(k / rings * Math.PI / 2));
  for (let i = 0; i < seg; i++) { const n = (i + 1) % seg; I.push(0, 1 + i, 1 + n); for (let k = 0; k < rings - 1; k++) { const p = 1 + k * seg + i, q = 1 + k * seg + n; I.push(p, p + seg, q, q, p + seg, q + seg); } }
  const g = new K.THREE.BufferGeometry(); g.setAttribute('position', new K.THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setAttribute('color', new K.THREE.Float32BufferAttribute(CO, 3)); g.setIndex(I);
  const A = V3().fromArray(P, 0), B = V3().fromArray(P, 3), D = V3().fromArray(P, 6); if (B.sub(A).cross(D.sub(A)).dot(A) < 0) K.flip(g); g.computeVertexNormals(); return g;
}
const egg = (w, h, e = 2) => (q) => { const c = Math.cos(q), s = Math.sin(q), k = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s), e), -1 / e); return [c * k * w, s * k * h]; };

// ---------- the face, a touch smaller than on Pip's head. Pictures lie on the ball, seen from the front
function faceCard(cx, cy, w, h, n, lift = 0.003) {
  const P = [], T = [], I = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = cx + (i / n - 0.5) * w, y = cy + (j / n - 0.5) * h; let R = BALL_R * 0.97, d = V3(); for (let k = 0; k < 4; k++) { d.set(x, y, Math.sqrt(Math.max(1e-4, R * R - x * x - y * y))).normalize(); R = radiusAlong(d) + lift; } d.multiplyScalar(R); P.push(d.x, d.y, d.z); T.push(i / n, j / n); if (i < n && j < n) { const q = j * (n + 1) + i; I.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1); } }
  const g = new K.THREE.BufferGeometry(); g.setAttribute('position', new K.THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
let ART = null;
const art = () => ART ??= {
  eyes: [0, 1, 2].map((m) => K.sticker(128, (g) => { // the numbers are pip.js's face(), one eye filling the card
    g.scale(1 / 0.32, 1 / 0.32);
    if (m === 1) K.line(g, [[-0.15, -0.02], [0, -0.14, 0.15, -0.02]], C.ink, 0.055); else if (m === 2) K.line(g, [[-0.15, -0.06], [0, 0.14, 0.15, -0.06]], C.ink, 0.06);
    else { K.oval(g, 0, 0, 0.205, 0.295, '#ffffff'); K.oval(g, 0, -0.012, 0.13, 0.19, C.ink); K.oval(g, 0.036, 0.065, 0.05, 0.06, '#ffffff'); }
  })),
  mouth: [0, 1].map((m) => K.sticker(64, (g) => { g.scale(5, 5); if (!m) K.oval(g, 0, 0, 0.155, 0.052, C.ink); else { K.oval(g, 0, 0, 0.16, 0.14, C.ink); g.beginPath(); g.ellipse(0, 0, 0.16, 0.14, 0, 0, TAU); g.clip(); K.oval(g, 0, -0.12, 0.12, 0.08, '#ff7a72'); } })),
};

// ---------- Pip's ball, centred on the joint `at`. fine: 1 = the player's ball, below 1 = the small one in the pickup
function addBall(M, at, fine = 1) {
  const hi = fine >= 1, n = (a, b) => (hi ? a : b), cloth = K.mat('#ffffff', { finish: 'cloth' }), L = [panels(n(14, 7), fine)];
  // tuft and sideburns under the brim, cheeks, button, boots
  L.push(pad(35, -0.02, (q) => { const [u, v] = egg(0.13, 0.062)(q); return [u, v - u * 0.18]; }, 0.015, C.hair, { seg: n(16, 9), rings: n(2, 1), stop: 38.4 }));
  for (const s of [-1, 1]) {
    L.push(pad(-7.5, s * 0.285, egg(0.07, 0.047), 0.004, C.cheek, { seg: n(14, 8), rings: 1, sink: -0.0015, edge: 1 }));
    if (hi) L.push(pad(31, s * 0.425, (q) => { const [u, v] = egg(0.06, 0.135)(q); return [u + s * v * 0.12, v]; }, 0.015, C.hair, { seg: 14, rings: 2, stop: 38.4 }));
    if (hi) L.push(pad(256, s * 0.155, egg(0.112, 0.15, 2.3), 0.014, C.sole, { seg: 16, rings: 2 })); L.push(pad(256, s * 0.155, egg(...n([0.088, 0.125], [0.105, 0.14]), 2.3), 0.021, C.boot, { seg: n(16, 8), rings: n(2, 1), sink: n(-0.008, 0.012) }));
  }
  L.push(pad(300, 0, egg(0.058, 0.058), 0.018, C.pom, { seg: n(14, 7), rings: n(2, 1) }));
  // scarf tails lying flat down his back
  if (hi) for (const [x, len, lift] of [[0.07, 42, 0.014], [-0.062, 32, 0.011]]) {
    const P = [], I = [], CO = [], rows = [[0, C.scarf], [0.33, C.scarf], [0.66, C.scarf], [0.66, C.pom], [0.83, C.pom], [0.83, C.scarf], [0.97, C.scarf], [1, C.scarf]];
    rows.forEach(([v, c], j) => { const a = 183 + len * v, col = new K.THREE.Color(c), w = 0.052 * mix(0.75, 1.1, v) * (v === 1 ? 0.9 : 1); for (let i = 0; i < 4; i++) {
      const d = dirOf(a, Math.acos((x * (1 + v * 0.35) + [-1, -0.84, 0.84, 1][i] * w) / BALL_R)); d.multiplyScalar(BALL_R * 0.988 + (i % 3 && v < 1 ? lift : -0.012)); P.push(d.x, d.y, d.z); CO.push(col.r, col.g, col.b);
      if (j < rows.length - 1 && rows[j + 1][0] > v && i < 3) { const q = j * 4 + i; I.push(q, q + 4, q + 1, q + 1, q + 4, q + 5); } } });
    const g = new K.THREE.BufferGeometry(), F = (q, z) => new K.THREE.Float32BufferAttribute(q, z); g.setAttribute('position', F(P, 3)); g.setAttribute('uv', F(new Array(P.length / 3 * 2).fill(0), 2)); g.setAttribute('color', F(CO, 3)); g.setIndex(I);
    const A = V3().fromArray(P, 3), B = V3().fromArray(P, 15), D = V3().fromArray(P, 6); if (B.sub(A).cross(D.sub(A)).dot(A) < 0) K.flip(g); L.push(K.smooth(g));
  }
  M.add(K.merge(L), cloth, at, { name: 'ballBody', receive: hi });
  // arms: shoulders over the poles, sleeves forward along the jumper, mittens tucked under his chin
  const at3 = (a, b, r) => dirOf(a, b * RAD).multiplyScalar(r);
  const sp = [at3(122, 12, 0.53), at3(130, 6, 0.548), at3(270, 3, 0.553), at3(303, 24, 0.562), at3(311, 40, 0.56)], cap = (v) => Math.sqrt(1 - Math.pow(1 - clamp(v / 0.42, 0, 1), 2) * 0.99);
  const sleeve = K.tube(sp, (v) => cap(v) * mix(0.12, 0.082, sstep(0.2, 0.9, v)), (v) => cap(v) * mix(0.05, 0.062, sstep(0.2, 0.7, v)), { seg: n(9, 5), rings: n(10, 4), up: dirOf(300, 20 * RAD) });
  // the mitten is made lying flat (fingers +Y, back of the hand +Z, thumb +X) and then laid on the ball
  const mitt = [K.loft([[-0.02, 0.066, 0.05], [0.03, 0.088, 0.064], [0.1, 0.104, 0.07], [0.17, 0.092, 0.062], [0.215, 0.06, 0.042], [0.235, 0.02, 0.016]], { seg: n(12, 6), rings: n(7, 3) }),
    K.tube([V3(0.05, 0.04, 0.012), V3(0.115, 0.085, 0.02), V3(0.135, 0.15, 0.015)], (v) => 0.041 * Math.sqrt(1 - v ** 4 * 0.85), (v) => 0.041 * Math.sqrt(1 - v ** 4 * 0.85), { seg: n(7, 5), rings: n(5, 2), up: V3(0, 0, 1) }), K.ring(-0.012, 0.074, 0.056, 0.032, 0.03, { rings: n(14, 7), seg: n(6, 3) })];
  const o = at3(313, 42, 0.553), f = at3(322, 66, 0.565).sub(o).normalize(), z = o.clone().normalize(); z.addScaledVector(f, -z.dot(f)).normalize(); const x = f.clone().cross(z), mm = new K.THREE.Matrix4().makeBasis(x, f, z).setPosition(o);
  const Lm = [skinColor(sleeve, C.shirt), ...mitt.map((g) => skinColor(g.applyMatrix4(mm), C.mitten))];
  M.add(K.merge([...Lm, ...Lm.map(K.mirrorX)]), cloth, at, { name: 'arms', receive: hi });
  // the two soft stubs: they press flat when they meet the floor
  const stub = (name, a) => { const d = dirOf(a, Math.PI / 2); return M.joint(name, at, d.multiplyScalar(BALL_R * 0.945).toArray(), [(90 - a) * RAD, 0, 0]); };
  const pr = 0.135, pom = K.lumpy(new K.THREE.IcosahedronGeometry(pr, n(2, 1)), (v) => { const q = v.clone().normalize(); v.multiplyScalar(1 + (hi ? 0.03 : 0) * (Math.sin(q.x * 7 + 1) * Math.sin(q.y * 7) + Math.sin(q.z * 7 + 2) * Math.sin(q.y * 6 + 1))); });
  M.add(K.shadeBelow(pom, -pr, pr * 0.1, 0.78), K.mat(C.pom, { finish: 'cloth' }), stub('bobble', 100), { p: [0, POM_C, 0], name: 'bobbleMesh' });
  M.add(K.ball(0.075, 0.06, 0.064, n(11, 6)), K.mat(C.nose, { finish: 'skin' }), stub('nose', -3), { p: [0, NOSE_C, 0], name: 'noseMesh', shadow: false });
  const A = art(), eyes = K.merge([-1, 1].map((s) => faceCard(s * 0.152, 0.075, 0.29, 0.27, n(5, 2)))), T = (m) => K.stickerMat(m);
  M.add(eyes, T(A.eyes[0]), at, { name: 'eyes', shadow: false }); M.add(faceCard(0, -0.158, 0.185, 0.17, n(4, 1)), T(A.mouth[0]), at, { name: 'mouth', shadow: false });
}
const POM_C = 0.095, NOSE_C = 0.036;
// How flat a stub must be so that it never goes through the floor. Call after setting roll.rotation.x
const STUBS = [['bobble', 100, POM_C, 0.135, 0.135], ['nose', -3, NOSE_C, 0.06, 0.075]];
export function pressStubs(J, roll, soft = 0) {
  for (const [name, a, c, h, w] of STUBS) {
    const down = -Math.sin(a * RAD - roll), side = Math.sqrt(Math.max(0, 1 - down * down)); let k = 1;
    if (down > 0) while (k > 0.08 && (BALL_R * 0.945 + c * k) * down + Math.hypot(h * k * down, w * side) > BALL_R + 0.004) k -= 0.02;
    if (name === 'bobble') k *= 1 - soft; J[name].scale.set(1 + (1 - k) * 0.28, k, 1 + (1 - k) * 0.28);
  }
}
const blinkAt = (t) => (t % 3.7 > 2.9 && t % 3.7 < 3.02 ? 1 : 0);
function mood(g, eye, mouth) { const A = art(); g.traverse((o) => { if (o.name === 'eyes') o.material.map = A.eyes[eye]; else if (o.name === 'mouth') o.material.map = A.mouth[mouth]; }); }

// ---------- 1: Pip as a ball. joints: move (path) > squash (at the floor) > roll (centre)
function ballModel() { 
  const M = new K.Model('shapeForm'); M.joint('move'); M.joint('squash', 'move'); M.joint('roll', 'squash', [0, BALL_R, 0]); addBall(M, 'roll', 1); return M;
}
const REST = -13 * RAD; // at rest he looks up a little
function animateBall(g, t, { anim = 'idle' } = {}) {
  const J = g.userData.model.rest();
  if (anim === 'roll') { // round a circle: the turn of the ball is the distance travelled, divided by its radius
    const path = 0.55 * 1.1, v = 2.6, d = v * t, a = d / path; J.move.position.set(-Math.cos(a) * path, 0, Math.sin(a) * path); J.move.rotation.y = a; J.roll.rotation.x = d / BALL_R; pressStubs(J, J.roll.rotation.x); mood(g, blinkAt(t), 1); return;
  }
  if (anim === 'bounce') { // one somersault per bounce, landing the right way up
    const T = 0.86, u = (t / T) % 1, c = 0.24, H = 0.62; let y = 0, k, r = 0;
    if (u < c) k = Math.sin(u / c * Math.PI) * 0.3; else { const f = (u - c) / (1 - c); y = 4 * f * (1 - f) * H; k = -0.13 * Math.pow(Math.abs(1 - 2 * f), 1.5) * sstep(0, 0.12, f) * sstep(1, 0.88, f); r = K.ease(f) * TAU; }
    J.move.position.y = y; K.squash(J.squash, k); J.roll.rotation.x = REST + r; pressStubs(J, y > 0.12 ? 0 : J.roll.rotation.x, clamp(k * 1.2, -0.15, 0.4)); mood(g, k > 0.12 ? 2 : 0, 1); return;
  }
  const b = K.wave(t, 0.36), sway = K.wave(t, 0.18) * 0.07; // breathing, and a slow rock that rolls rather than slides
  K.squash(J.squash, b * 0.016 + 0.01); J.move.position.z = sway * BALL_R; J.roll.rotation.x = REST + sway; pressStubs(J, J.roll.rotation.x, b * 0.03); J.bobble.rotation.z = K.wave(t, 0.36, 0.3) * 0.05; mood(g, blinkAt(t), 0);
}

// ---------- 0: the pickup. A small Pip ball inside two arrows that chase each other round it
function buildPickup() {
  const M = new K.Model('ball_pickup'); M.joint('spin', null, [0, 0.5, 0]); const c = M.joint('icon', 'spin', [0, 0.16, 0]); c.scale.setScalar(0.54); c.userData.rest.s.copy(c.scale); M.joint('ballRoll', 'icon'); addBall(M, 'ballRoll', 0.55);
  M.joint('arrows', 'spin', [0, 0.16, 0]); const R = 0.425, L = [];
  for (const s of [0, Math.PI]) {
    const at = (a, r = R) => V3(Math.cos(a + s) * r, Math.sin(a + s) * r, 0), pts = []; for (let i = 0; i <= 8; i++) pts.push(at(0.1 + i / 8 * 2.05));
    const end = (v) => Math.sqrt(1 - Math.pow(1 - clamp(v / 0.12, 0, 1), 2) * 0.96);
    L.push(K.tube(pts, (v) => end(v) * mix(0.032, 0.052, v), (v) => end(v) * mix(0.03, 0.042, v), { seg: 6, rings: 9, up: V3(0, 0, 1) }));
    const head = K.extrude([[-0.125, -0.05], [0, -0.028], [0.125, -0.05], [0, 0.15]], 0.105, { bevel: 0.034, bevelSeg: 1 }); L.push(K.place(head, { p: at(2.2), r: [0, 0, 2.2 + s] }));
  }
  M.add(K.merge(L), K.mat(C.pom, { finish: 'satin', glow: 0.12 }), 'arrows', { name: 'arrowRing' }); return M.bake();
}
function animatePickup(g, t) { // spin 2.4 rad/s and a 0.15 m bob, as in the game
  const J = g.userData.model.rest(); J.spin.rotation.y = t * 2.4; J.spin.position.y = 0.5 + Math.sin(t * 2.6) * 0.15; J.arrows.rotation.z = t * 1.5; J.ballRoll.rotation.x = REST; mood(g, blinkAt(t), 0);
}

// ---------- 2: changing. Crouch, hop, swap at the top behind a puff, land as a ball; then the other way
function buildChange() {
  const M = ballModel(), pip = makePip(); M.joint('pip'); M.J.pip.add(pip.root); M.joint('puffs', null, [0, 1.15, 0]);
  const geo = K.ball(0.17, 0.17, 0.17, 12), m = K.mat('#fff6e0', { finish: 'cloth', glow: 0.25 });
  for (let i = 0; i < 7; i++) { const j = M.joint('puff' + i, 'puffs'); M.add(geo, m, j); }
  M.root.userData.pip = pip; return M.root;
}
const LOOP = 4.4;
function animateChange(g, t, { dt = 1 / 60 } = {}) {
  const J = g.userData.model.rest(), pip = g.userData.pip, u = t % LOOP, hopY = (a, T, H) => { const f = clamp((u - a) / T, 0, 1); return 4 * f * (1 - f) * H; };
  // 0.9 crouch, 1.15 jump, 1.4 swap, 1.65 land; 3.0 squash, 3.2 jump, 3.45 swap, 3.7 land
  const isBall = u >= 1.4 && u < 3.45, y = hopY(1.15, 0.5, 0.5) + hopY(3.2, 0.5, 0.5); J.pip.visible = !isBall; J.move.visible = isBall;
  if (isBall) {
    const land = u - 1.65, up = u - 3.0; let k = land > 0 ? 0.24 * Math.exp(-land * 5) * Math.sin(Math.min(land * 17, 40)) : 0; if (up > 0 && up < 0.2) k = 0.26 * Math.sin(up / 0.2 * Math.PI); if (up >= 0.2) k = -0.1;
    const pop = u < 1.65 ? 1 + 0.16 * Math.sin((u - 1.4) / 0.25 * Math.PI) - 0.25 * (1 - sstep(1.4, 1.47, u)) : up > 0.38 ? mix(1, 0.8, (up - 0.38) / 0.07) : 1, spin = K.ease(clamp((u - 1.4) / 0.25, 0, 1)) - 1;
    J.move.position.y = y + (u < 1.4 + 0.25 || u > 3.2 ? 0.02 : 0); K.squash(J.squash, k); J.squash.scale.multiplyScalar(pop); J.roll.rotation.x = REST + spin * Math.PI; pressStubs(J, y > 0.1 ? 0 : J.roll.rotation.x, clamp(k, -0.1, 0.3)); mood(g, k > 0.08 ? 2 : blinkAt(u + 0.6), u < 2.1 || u > 3 ? 1 : 0);
  } else {
    const mode = u < 0.9 ? 'stand' : u < 1.4 ? 'crouch' : u < 3.75 ? 'cheer' : u < 4.2 ? 'cheer' : 'stand'; pip.pose(t, mode, dt); let k = 0;
    if (u > 0.95 && u < 1.15) k = 0.16 * Math.sin((u - 0.95) / 0.2 * Math.PI); else if (u >= 1.15 && u < 1.4) k = mix(-0.06, 0.34, sstep(1.18, 1.4, u)); else if (u >= 3.45 && u < 3.7) k = mix(0.3, -0.08, sstep(3.45, 3.56, u)); else if (u >= 3.7) k = 0.2 * Math.exp(-(u - 3.7) * 6) * Math.sin((u - 3.7) * 18);
    J.pip.position.y = y; K.squash(J.pip, k);
  }
  for (let i = 0; i < 7; i++) { const f = Math.max(u - 1.36 < 0.42 ? (u - 1.36) / 0.42 : -1, u - 3.41 < 0.42 ? (u - 3.41) / 0.42 : -1), j = J['puff' + i], a = i / 7 * TAU + 0.3, on = f > 0 && f < 0.96; j.visible = on; if (on) { const r = mix(0.35, 0.95, 1 - (1 - f) * (1 - f)); j.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.85, (i % 2 ? -0.2 : -0.45)); j.scale.setScalar(Math.max(0.01, Math.sin(Math.min(1, f * 0.8 + 0.2) * Math.PI) * 1.15)); } }
}

export default {
  id: 'fun_shape_ball', label: 'Ball form', family: 'Powers',
  blurb: 'Pip curls up into a beach ball made of his own clothes, hugging himself with his mittens under his chin. The pickup is a small Pip ball with two arrows chasing round it.',
  build: buildPickup, animate: animatePickup, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.55, 1.3], sensor: true, note: 'touch to become a ball (same as now)' }],
  views: [
    { label: 'In the field', build: buildPickup, animate: animatePickup, anims: ['idle'] },
    { label: 'Pip as a ball', build: () => ballModel().bake(), animate: animateBall, anims: ['idle', 'roll', 'bounce'], hitbox: [{ type: 'sphere', size: [BALL_R], pos: [0, BALL_R, 0], note: 'the radius the game rolls with' }] },
    { label: 'Changing', build: buildChange, animate: animateChange, anims: ['change'], hitbox: [{ type: 'sphere', size: [BALL_R], pos: [0, BALL_R, 0], note: 'as a ball' }] },
  ],
  notes: 'Pickup: joint `spin` (y 0.5) is the node Collectible spins and bobs; `arrows` may turn on its own z. Form: root `shapeForm`, and `roll` (y 0.55) takes roll.rotation.x += h * dt / 0.55 unchanged. After setting it call pressStubs(joints, roll.rotation.x) so the bobble and nose press flat on the floor. The old face sat still in front of the ball; this one rolls with it, so when he stops, ease roll.rotation.x to the nearest full turn minus 0.23 to bring his face up. `squash` (at the floor) is for landings, `move` is only for the gallery.',
};
