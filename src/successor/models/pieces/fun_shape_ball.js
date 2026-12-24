// Ball form: one clean ball painted with Lad's hat, face and orange shirt, and his bobble on top. The pickup is a small one.
// The colour bands meet on the rings, so their borders are crisp; the face and the band colours share one 128 px picture. Two draw calls.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
const { V3, TAU, clamp, mix, sstep } = K;
export const BALL_R = 0.55; // the radius the game rolls with (systems/shapeshift.js)
const RAD = Math.PI / 180, POM_R = 0.125;
// lad.js COL
const C = { skin: '#ffcf9e', nose: '#ff9f86', cheek: '#ff9a8a', hat: '#1fc4b2', cuff: '#12978a', white: '#fffaf0', pom: '#ffd23f', shirt: '#ff8a3d', hair: '#8a4820', ink: '#15152a' };

// ---------- the face: lad.js's own numbers, 1 unit = F.s metres, laid flat on the front of the ball
const F = { s: 0.4, y: 0.002, w: 0.72, lo: -0.33, hi: 0.27, top: 18 }; // the top 18 rows of the picture hold the plain band colours
const SWATCH = [C.hat, C.white, C.cuff, C.shirt, C.hair];
let ART = null;
const art = () => ART ??= [0, 1].map((shut) => {
  const t = K.paint(128, 128, (g, n) => {
    SWATCH.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * n / 5, 0, n / 5 + 1, n); }); g.fillStyle = C.skin; g.fillRect(0, F.top, n, n);
    g.setTransform(n / F.w * F.s, 0, 0, -(n - F.top) / (F.hi - F.lo) * F.s, n / 2, n + F.lo * (n - F.top) / (F.hi - F.lo) - F.y * (n - F.top) / (F.hi - F.lo)); g.lineCap = 'round';
    for (const s of [-1, 1]) {
      K.oval(g, s * 0.62, -0.27, 0.165, 0.12, C.cheek); g.save(); g.translate(s * 0.335, 0.08);
      if (shut) K.line(g, [[-0.15, -0.02], [0, -0.14, 0.15, -0.02]], C.ink, 0.055);
      else { K.oval(g, 0, 0, 0.205, 0.295, '#ffffff'); K.oval(g, -s * 0.012, -0.012, 0.13, 0.19, C.ink); K.oval(g, -s * 0.012 + 0.036, 0.065, 0.05, 0.06, '#ffffff'); }
      g.restore();
    }
    K.oval(g, 0, -0.2, 0.105, 0.085, C.nose); K.oval(g, 0, -0.485, 0.155, 0.052, C.ink);
  });
  t.wrapS = K.THREE.ClampToEdgeWrapping; return t;
});

// ---------- the ball: rings at these latitudes, a colour between each pair
const RINGS = [90, 69, 50, 37, 23, 5, -12, -28, -49, -70, -90];
const BANDS = [C.hat, C.hat, C.white, C.cuff, null, null, null, C.shirt, C.shirt, C.shirt]; // null = face in front, hair behind
function ballGeo(seg) {
  const P = [], N = [], T = [], I = [];
  for (let j = 0; j < BANDS.length; j++) for (let i = 0; i < seg; i++) {
    const mid = Math.abs(((i + 0.5) / seg) * 360 - 180), face = !BANDS[j] && mid > 180 - 102, b = P.length / 3;
    for (const [r, k] of [[j, i], [j, i + 1], [j + 1, i], [j + 1, i + 1]]) {
      const la = RINGS[r] * RAD, a = k / seg * TAU, x = Math.cos(la) * Math.sin(a), y = Math.sin(la), z = Math.cos(la) * Math.cos(a);
      P.push(x * BALL_R, y * BALL_R, z * BALL_R); N.push(x, y, z);
      if (face) T.push((z < 0 ? Math.sign(x) * BALL_R : x * BALL_R) / F.w + 0.5, (y * BALL_R - F.lo) / (F.hi - F.lo) * (1 - F.top / 128)); else T.push((SWATCH.indexOf(BANDS[j] || C.hair) + 0.5) / 5, 1 - 5 / 128);
    }
    if (j < BANDS.length - 1) I.push(b, b + 2, b + 3); if (j) I.push(b, b + 3, b + 1);
  }
  const g = new K.THREE.BufferGeometry(), A = (q, s) => new K.THREE.Float32BufferAttribute(q, s);
  g.setAttribute('position', A(P, 3)); g.setAttribute('normal', A(N, 3)); g.setAttribute('uv', A(T, 2)); g.setIndex(I); return K.weld(g);
}
const look = { finish: 'satin', spec: 0.24, sharp: 38, env: 0.02 };
function addBall(M, at, seg, fine = true) {
  // a little glow in its own colours keeps the shaded side orange instead of brown
  const skin = K.mat('#efefef', { ...look, map: art()[0], emissive: '#ffffff', glow: 0.15 }); skin.shadowSide = K.THREE.FrontSide;
  M.add(ballGeo(seg), skin, at, { name: 'ballBody', receive: false });
  M.joint('bobble', at, [0, BALL_R * 0.945, 0]);
  M.add(fine ? K.smooth(new K.THREE.IcosahedronGeometry(POM_R, 1)) : new K.THREE.SphereGeometry(POM_R, 7, 4), K.mat(C.pom, look), 'bobble', { p: [0, POM_C, 0], name: 'bobbleMesh', receive: false });
}
const POM_C = 0.08;
// The bobble is soft: it presses flat where the ball meets the floor. Call after setting roll.rotation.x
export function pressStubs(J, roll, soft = 0) {
  const down = -Math.cos(roll), side = Math.sqrt(Math.max(0, 1 - down * down)); let k = 1;
  if (down > 0) while (k > 0.06 && (BALL_R * 0.945 + POM_C * k) * down + Math.hypot(POM_R * k * down, POM_R * side) > BALL_R + 0.003) k -= 0.02;
  k *= 1 - soft; J.bobble.scale.set(1 + (1 - k) * 0.25, k, 1 + (1 - k) * 0.25);
}
const blinkAt = (t) => (t % 3.7 > 2.9 && t % 3.7 < 3.02 ? 1 : 0);
const eyes = (g, shut) => g.traverse((o) => { if (o.name === 'ballBody') o.material.map = o.material.emissiveMap = art()[shut]; });

// ---------- 1: Lad as a ball. joints: move (path) > squash (at the floor) > roll (centre)
function ballModel() {
  const M = new K.Model('shapeForm'); M.joint('move'); M.joint('squash', 'move'); M.joint('roll', 'squash', [0, BALL_R, 0]); addBall(M, 'roll', 22); return M;
}
const REST = -8 * RAD; // at rest he looks up a little
function animateBall(g, t, { anim = 'idle' } = {}) {
  const J = g.userData.model.rest();
  if (anim === 'roll') { // round a circle: the turn of the ball is the distance travelled divided by its radius
    const path = 0.6, d = 2.6 * t, a = d / path; J.move.position.set(-Math.cos(a) * path, 0, Math.sin(a) * path); J.move.rotation.y = a; J.roll.rotation.x = d / BALL_R; pressStubs(J, J.roll.rotation.x); eyes(g, 0); return;
  }
  const b = K.wave(t, 0.36), sway = K.wave(t, 0.18) * 0.07; // breathing, and a slow rock that rolls rather than slides
  K.squash(J.squash, b * 0.014 + 0.01); J.move.position.z = sway * BALL_R; J.roll.rotation.x = REST + sway; pressStubs(J, J.roll.rotation.x, b * 0.03); eyes(g, blinkAt(t));
}

// ---------- 0: the pickup, a small one floating
function buildPickup() {
  const M = new K.Model('ball_pickup'); M.joint('spin', null, [0, 0.5, 0]); const c = M.joint('icon', 'spin', [0, 0.16, 0]); c.scale.setScalar(0.62); c.userData.rest.s.copy(c.scale); M.joint('ballRoll', 'icon'); addBall(M, 'ballRoll', 17, false); return M.bake();
}
function animatePickup(g, t) { // spin 2.4 rad/s and a 0.15 m bob, as in the game
  const J = g.userData.model.rest(); J.spin.rotation.y = t * 2.4; J.spin.position.y = 0.5 + Math.sin(t * 2.6) * 0.15; J.ballRoll.rotation.x = REST; eyes(g, blinkAt(t));
}

// ---------- 2: changing. He squashes down, pops out as a ball, and later the same the other way
function buildChange() { const M = ballModel(), lad = makeLad(); M.joint('lad'); M.J.lad.add(lad.root); M.root.userData.lad = lad; return M.root; }
function animateChange(g, t, { dt = 1 / 60 } = {}) {
  const J = g.userData.model.rest(), lad = g.userData.lad, u = t % 3.6, isBall = u >= 1 && u < 2.8;
  J.lad.visible = !isBall; J.move.visible = isBall;
  const ring = (s) => Math.exp(-s * 7) * Math.cos(s * 20); // the jelly after a pop
  if (isBall) {
    const s = u - 1, out = sstep(2.62, 2.8, u), hop = clamp(s / 0.36, 0, 1), k = s < 0.36 ? mix(0.3, -0.12, sstep(0, 0.14, s)) : 0.2 * Math.exp(-(s - 0.36) * 7) * Math.sin((s - 0.36) * 20);
    J.move.position.y = 4 * hop * (1 - hop) * 0.3; K.squash(J.squash, k + out * 0.3); J.roll.rotation.x = REST; pressStubs(J, 0, clamp(k, 0, 0.4)); eyes(g, k + out * 0.3 > 0.12 ? 1 : 0);
  } else {
    lad.pose(t, u > 0.7 && u < 3 ? 'crouch' : 'stand', dt); const s = u - 2.8;
    const y = s >= 0 ? 1 - 0.42 * ring(s) : mix(1, 0.52, sstep(0.76, 1, u)); J.lad.scale.set(1 / Math.sqrt(y), y, 1 / Math.sqrt(y));
  }
}

const BALL_BOX = [{ type: 'sphere', size: [BALL_R], pos: [0, BALL_R, 0], note: 'the radius the game rolls with' }];
export default {
  id: 'fun_shape_ball', label: 'Ball form', family: 'Powers',
  blurb: 'Lad as one round ball: his hat, his face, his orange shirt and his bobble. The pickup is a small one.',
  build: buildPickup, animate: animatePickup, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.55, 1.3], sensor: true, note: 'touch to become a ball (same as now)' }],
  views: [
    { label: 'In the field', build: buildPickup, animate: animatePickup, anims: ['idle'] },
    { label: 'Lad as a ball', build: () => ballModel().bake(), animate: animateBall, anims: ['idle', 'roll'], hitbox: BALL_BOX },
    { label: 'Changing', build: buildChange, animate: animateChange, anims: ['change'], hitbox: BALL_BOX },
  ],
  notes: 'Pickup: joint `spin` (y 0.5) is the node Collectible spins and bobs. Form: root `shapeForm`, and `roll` (y 0.55) takes roll.rotation.x += h * dt / 0.55 unchanged; then call pressStubs(joints, roll.rotation.x) so the bobble presses flat on the floor. The face rolls with the ball: when he stops, ease roll.rotation.x to the nearest full turn minus 0.14 to bring it up. `squash` (at the floor) is for landings, `move` is only for the gallery.',
};
