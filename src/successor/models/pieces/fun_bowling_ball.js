// Bowling ball: one heavy, glossy purple sphere with three finger holes. One mesh, one small picture, one draw call.
import * as K from '../kit.js';
import { addBowlingPin, SPOTS, MID, PROF } from './fun_bowling_pin.js';
const { THREE, V3, clamp } = K;
export const R = 0.3;
const PURPLE = '#6a2bd2', HOLE = '#1a0f38', TILT = [-0.27, 0.7, 0.12]; // the holes look up and forward
const HOLES = [[-0.054, 0.042], [0.054, 0.042], [0, -0.056]], HOLE_R = 0.037, WIN = 0.31; // metres; WIN: the width of the square the picture covers

let TEX = null, GEO = null, MAT = null;
const picture = () => TEX ??= K.paint(128, 128, (g, n) => {
  g.fillStyle = PURPLE; g.fillRect(0, 0, n, n); const k = n / WIN;
  for (const [x, y] of HOLES) { // a dark disc whose lower inside wall catches a little light, so it looks sunken
    const cx = n / 2 + x * k, cy = n / 2 - y * k, r = HOLE_R * k; K.oval(g, cx, cy, r, r, '#43209a'); K.oval(g, cx, cy - r * 0.13, r * 0.87, r * 0.87, HOLE);
  }
});
function geometry() {
  if (GEO) return GEO; const g = new THREE.IcosahedronGeometry(R, 3), p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal; // not indexed: three corners per triangle
  for (let i = 0; i < p.count; i += 3) {
    const near = [0, 1, 2].every((k) => p.getZ(i + k) > R * 0.6);
    for (let k = i; k < i + 3; k++) { if (near) uv.setXY(k, clamp(p.getX(k) / WIN + 0.5, 0, 1), clamp(p.getY(k) / WIN + 0.5, 0, 1)); else uv.setXY(k, 0.02, 0.02); n.setXYZ(k, p.getX(k) / R, p.getY(k) / R, p.getZ(k) / R); }
  }
  return GEO = K.place(K.weld(g), { r: TILT });
}
const material = () => {
  if (MAT) return MAT; MAT = K.mat('#ffffff', { finish: 'rubber', map: picture(), spec: 0.55, sharp: 42, env: 0.1, rim: 0.05, emissive: '#ffffff', glow: 0.1 }); MAT.shadowSide = THREE.FrontSide;
  // the holes stay dark when the highlight rolls over them
  const base = MAT.onBeforeCompile; MAT.onBeforeCompile = (s) => { base(s); s.fragmentShader = s.fragmentShader.replace('kTint * kSpec.x', 'smoothstep(0.1, 0.5, diffuseColor.b) * kTint * kSpec.x'); }; MAT.customProgramCacheKey = () => 'kit3ds-bowling'; return MAT;
};
// put the bowling ball on a joint, centred on it
export const addBowlingBall = (M, at) => M.add(geometry(), material(), at, { name: 'bowlingBall', receive: false });

// ---------- 0: on the ground. joints: move (gallery path) > spin (the game turns this)
function build() { const M = new K.Model('bowling_ball'); M.joint('move'); M.joint('spin', 'move', [0, R, 0]); addBowlingBall(M, 'spin'); return M.bake(); }
function animate(g, t, { anim = 'idle' } = {}) {
  const J = g.userData.model.rest();
  if (anim === 'roll') { const path = 0.4, d = 1.5 * t, a = d / path; J.move.position.set(-Math.cos(a) * path, 0, Math.sin(a) * path); J.move.rotation.y = a; J.spin.rotation.x = d / R; return; }
  const k = K.wave(t, 0.28) * 0.09; J.move.position.z = k * R; J.spin.rotation.x = k; // too heavy to do more than settle to and fro
}

// ---------- 1: a strike. The fall is worked out once by a small rigid-body simulation and then played back.
// Each pin: a ring of points on the foot and circles up the outline meet the floor; a row of balls inside it meets the other pins and the ball
const FPS = 60, SECS = 3.6, DT = 1 / 480, G = 9.8, PIN_M = 0.5, BALL_M = 4, CM = 0.29, IA = 0.5 * 0.0085, IT = 0.5 * 0.042; // CM: height of the balance point
const CIRC = PROF.slice(1, -1), BALLS = [[0.1, 0.1], [0.166, 0.19], [0.15, 0.29], [0.1, 0.4], [0.066, 0.49], [0.075, 0.56], [0.099, 0.645]];
export const SHOT = { x: 0.14, z: 2.9, vx: 0, vz: -6.4 };
const LIFT = 0.95; // a little upward kick from the ball, so the pins it hits tumble through the air
let FILM = null;
function film() {
  if (FILM) return FILM; const ax = V3(), rv = V3(), a = V3(), b = V3(), n = V3(), tv = V3(), rel = V3(), J = V3(), dq = new THREE.Quaternion(), UP = V3(0, 1, 0);
  const pins = SPOTS.map(([x, z]) => ({ p: V3(x, CM, z), v: V3(), w: V3(), q: new THREE.Quaternion(), up: V3(0, 1, 0), awake: false, m: PIN_M })), ball = { p: V3(SHOT.x, R, SHOT.z), v: V3(SHOT.vx, 0, SHOT.vz), roll: 0, m: BALL_M };
  const invI = (o, x) => { const k = x.dot(o.up); return x.multiplyScalar(1 / IT).addScaledVector(o.up, k * (1 / IA - 1 / IT)); }; // a pin turns easily about its own axis, less so end over end
  const velAt = (o, r, out) => (o.w ? out.copy(o.w).cross(r).add(o.v) : out.copy(o.v));
  const eff = (o, r, d) => { if (!o) return 0; if (!o.w) return 1 / o.m; tv.copy(r).cross(d); const c = tv.clone(); return 1 / o.m + invI(o, tv).dot(c); };
  const push = (o, r, imp, s) => { if (!o) return; o.v.addScaledVector(imp, s / o.m); if (o.w) o.w.add(invI(o, tv.copy(r).cross(imp).multiplyScalar(s))); };
  const A = V3(), B = V3(), va = V3(), vb = V3(), t = V3();
  // one contact: o is pushed along n away from e (null = the floor). deep = overlap
  const hit = (o, ra, e, rb, deep, bounce, mu) => {
    velAt(o, ra, va); if (e) velAt(e, rb, vb); else vb.set(0, 0, 0); rel.copy(va).sub(vb); const vn = rel.dot(n), want = (vn < -0.6 ? -bounce * vn : 0) + Math.min(1.2, Math.max(0, deep - 0.002) * 40);
    if (vn >= want) return; const j = (want - vn) / (eff(o, ra, n) + eff(e, rb, n)); t.copy(rel).addScaledVector(n, -vn); const s = t.length(); J.copy(n).multiplyScalar(j);
    if (s > 1e-5) { t.divideScalar(s); J.addScaledVector(t, -Math.min(mu * j, s / (eff(o, ra, t) + eff(e, rb, t)))); } push(o, ra, J, 1); push(e, rb, J, -1);
  };
  const frames = [], every = Math.round(1 / FPS / DT), N = SECS * FPS;
  for (let step = 0; step <= N * every; step++) {
    if (step % every === 0) frames.push({ ball: [ball.p.x, ball.p.z, ball.roll], pins: pins.map((o) => ({ p: o.p.clone(), q: o.q.clone() })) });
    for (const o of pins) if (o.awake) o.v.y -= G * DT;
    for (const o of pins) { // the ball, then the other pins
      for (const [r, y] of BALLS) { A.copy(o.up).multiplyScalar(y - CM); n.copy(o.p).add(A).sub(ball.p); const d = n.length(); if (d < r + R) { n.divideScalar(d); o.awake = true; a.copy(A).addScaledVector(n, -r); b.copy(n).multiplyScalar(R); n.y += LIFT; n.normalize(); hit(o, a, ball, b, r + R - d, 0.25, 0.12); ball.v.y = 0; } }
    }
    for (let i = 0; i < 10; i++) for (let k = i + 1; k < 10; k++) {
      const o = pins[i], e = pins[k]; if (!o.awake && !e.awake) continue; if (o.p.distanceToSquared(e.p) > 0.95) continue; let best = 0, br = null;
      for (const [r, y] of BALLS) { A.copy(o.up).multiplyScalar(y - CM); for (const [s, z] of BALLS) { B.copy(e.up).multiplyScalar(z - CM); n.copy(o.p).add(A).sub(e.p).sub(B); const d = n.length(), deep = r + s - d; if (deep > best) { best = deep; n.divideScalar(d || 1); br = [n.clone(), A.clone().addScaledVector(n, -r), B.clone().addScaledVector(n, s)]; } } }
      if (br) { o.awake = e.awake = true; n.copy(br[0]); hit(o, br[1], e, br[2], best, 0.45, 0.2); }
    }
    for (let it = 0; it < 2; it++) for (const o of pins) { // the floor
      if (!o.awake || o.p.y > 0.8) continue; n.copy(UP); let touch = false;
      const point = (r, y, dir) => { rv.copy(o.up).multiplyScalar(y - CM).addScaledVector(dir, r); const h = o.p.y + rv.y; if (h < 0.0015) { touch = true; n.copy(UP); hit(o, a.copy(rv), null, b, -h, 0.28, 0.42); } };
      for (let i = 0; i < 8; i++) point(0.09, 0, ax.set(Math.cos(i * Math.PI / 4), 0, Math.sin(i * Math.PI / 4)).applyQuaternion(o.q));
      ax.copy(o.up).multiplyScalar(o.up.y).sub(UP); if (ax.lengthSq() > 1e-4) { ax.normalize(); const low = ax.clone(); for (const [r, y] of CIRC) point(r, y, low); }
      if (touch && !it) { const lying = o.up.y < 0.4; o.w.multiplyScalar(1 - (lying ? 3.4 : 0.5) * DT); o.v.multiplyScalar(1 - (lying ? 1.6 : 0.2) * DT); }
    }
    for (const o of pins) if (o.awake) { o.p.addScaledVector(o.v, DT); const s = o.w.length(); if (s > 1e-6) { o.q.premultiply(dq.setFromAxisAngle(a.copy(o.w).divideScalar(s), s * DT)).normalize(); o.up.copy(UP).applyQuaternion(o.q); } }
    ball.v.y = 0; ball.v.multiplyScalar(1 - 0.85 * DT); ball.p.addScaledVector(ball.v, DT); ball.roll += ball.v.z * DT / R;
  }
  return FILM = frames;
}
const LOOP = 5.4, HOME = 4; // the film, a pause, then the pins hop home and the ball is back at the start
function buildStrike() {
  const M = new K.Model('bowling_strike'); SPOTS.forEach(([x, z], i) => { M.joint('pin' + i, null, [x, MID, z]); addBowlingPin(M, 'pin' + i); }); M.joint('ball', null, [SHOT.x, R, SHOT.z]); addBowlingBall(M, 'ball'); return M.bake();
}
const HEAD = V3(), Q0 = new THREE.Quaternion(), E = K.ease;
function animateStrike(g, t) {
  const J = g.userData.model.rest(), F = film(), u = t % LOOP, f = clamp(u * FPS, 0, F.length - 1.001), i = Math.floor(f), k = f - i, a = F[i], b = F[i + 1];
  SPOTS.forEach(([x, z], n) => {
    const j = J['pin' + n], p = a.pins[n], q = b.pins[n]; j.quaternion.copy(p.q).slerp(q.q, k); j.position.copy(p.p).lerp(q.p, k).add(HEAD.set(0, MID - CM, 0).applyQuaternion(j.quaternion));
    const h = clamp((u - HOME - n * 0.05) / 0.6, 0, 1); if (h > 0) { const e = E(h); j.position.lerp(HEAD.set(x, MID, z), e); j.position.y += 4 * h * (1 - h) * 0.7; j.quaternion.slerp(Q0, e); }
  });
  const m = (n) => K.mix(a.ball[n], b.ball[n], k); J.ball.position.set(m(0), R, m(1)); J.ball.rotation.x = m(2);
  if (u > HOME) { const out = u - HOME < 0.3, s = out ? 1 - E((u - HOME) / 0.3) : E(clamp((u - HOME - 0.8) / 0.3, 0, 1)); if (!out) { J.ball.position.set(SHOT.x, 0, SHOT.z); J.ball.rotation.x = 0; } J.ball.position.y = R * Math.max(s, 0.001); J.ball.scale.setScalar(Math.max(s, 0.001)); }
}

export default {
  id: 'fun_bowling_ball', label: 'Bowling ball', family: 'Fun',
  blurb: 'A heavy, glossy purple bowling ball with three finger holes.',
  build, animate, anims: ['idle', 'roll'],
  hitbox: [{ type: 'sphere', size: [R], pos: [0, R, 0], note: 'solid, heavy; roll, kick, carry' }],
  views: [
    { label: 'On the ground', build, animate, anims: ['idle', 'roll'] },
    { label: 'Strike', build: buildStrike, animate: animateStrike, anims: ['strike'], hitbox: [] },
  ],
  notes: 'Node `spin` (y 0.3, the centre) is the one props.js turns while it rolls (getObjectByName("spin")). `move` is only for the gallery. The strike is a recording made by a small simulation in this file, for the gallery only: the game has its own physics.',
};
