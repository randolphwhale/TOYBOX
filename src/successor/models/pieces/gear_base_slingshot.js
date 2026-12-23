// Slingshot: a fat, smooth, symmetrical Y of painted wood, one wide red rubber band, one leather pouch. Its shot is a plain round ball.
// Weapon space: metres, the origin is the middle of the fist, it shoots along +Z, the pouch is pulled toward -Z.
import * as K from '../kit.js';
import { makePip, PIP_SCALE } from '../pip.js';
const { V3, THREE, sstep, mix, clamp, TAU } = K;
const WOOD = '#bd7d3e', DARK = '#6b3a17', LIGHT = '#ffdf9c', RED = '#e8453f', LEATHER = '#7a4526', BALL = '#b4c5e6';

const TIP = { x: 0.19, y: 0.352, z: -0.048 };                      // where the band leaves the prongs
const REST_Z = -0.115, PULL = 0.235, DROP = 0.03;                  // the pouch hangs a little low at rest and comes into line when pulled
export const DRAW = { restZ: REST_Z, fullZ: REST_Z - PULL, y: TIP.y, muzzle: [0, TIP.y, 0.06] };

// ---------- the Y: rings of eight points. The top ring of the handle splits in two over a saddle, so it is one skin without a seam
const N = 8, V0 = -0.21, VH = 0.72, BAND = [0.316, 0.386];          // V0, VH: height covered by the texture; BAND: the band's loop round each prong
const HANDLE = [[-0.196, 0.043, 0.042], [-0.168, 0.066, 0.063], [-0.1, 0.07, 0.066], [0.04, 0.059, 0.055], [0.126, 0.09, 0.06]]; // y, half width, half depth
const PRONG = [[0.09, 0.206, 0.84, 0.061], [0.152, 0.262, 0.95, 0.057], [0.186, 0.328, 1.3, 0.054], [0.192, 0.388, 1.57, 0.057], [0.192, 0.42, 1.57, 0.047], [0.192, 0.437, 1.57, 0.026]]; // x, y, direction, radius
function forkGeo() {
  const pos = [], uv = [], col = [], idx = [], add = (x, y, z, u, v, c = 1) => { pos.push(x, y, z); uv.push(u, (v - V0) / VH); col.push(c, c * mix(0.82, 1, c), c * mix(0.7, 1, c)); return pos.length / 3 - 1; };
  const join = (a, b) => { for (let i = 0; i < a.length; i++) { const k = (i + 1) % a.length; idx.push(a[i], a[k], b[k], a[i], b[k], b[i]); } }, close = (a, p) => { for (let i = 0; i < a.length; i++) idx.push(a[i], a[(i + 1) % a.length], p); };
  // u runs across the wood, the same in front and behind; v runs along it
  const rings = HANDLE.map(([y, w, d]) => Array.from({ length: N }, (_, i) => { const a = i / N * TAU; return add(Math.sin(a) * w, y, Math.cos(a) * d, 0.5 + 0.4 * Math.sin(a), y, mix(0.86, 1, sstep(-0.2, -0.13, y))); }));
  const foot = add(0, -0.206, 0, 0.5, -0.21, 0.86); for (let j = 1; j < rings.length; j++) join(rings[j - 1], rings[j]);
  close([...rings[0]].reverse(), foot);
  const top = rings.at(-1), sad = [[0.187, 0.046], [0.204, 0], [0.187, -0.046]].map(([y, z]) => add(0, y, z, 0.5, y, 0.8)); // front, middle, back
  for (const s of [1, -1]) {
    let last = s > 0 ? [top[0], top[1], top[2], top[3], top[4], sad[2], sad[1], sad[0]] : [top[0], top[7], top[6], top[5], top[4], sad[2], sad[1], sad[0]], v = 0.19;
    const link = (a, b) => (s > 0 ? join(a, b) : join([...a].reverse(), [...b].reverse()));
    PRONG.forEach(([x, y, dir, r], j) => {
      if (j) v += Math.hypot(x - PRONG[j - 1][0], y - PRONG[j - 1][1]);
      const ox = Math.sin(dir), oy = -Math.cos(dir), now = Array.from({ length: N }, (_, i) => { const a = i / N * TAU, q = Math.sin(a) * r; return add(s * (x + ox * q), y + oy * q, Math.cos(a) * r, 0.5 + s * 0.4 * Math.sin(a), v, j ? 1 : mix(1, 0.88, Math.max(0, -Math.sin(a)))); });
      link(last, now); last = now;
    });
    const end = add(s * 0.192, 0.441, 0, 0.5, v + 0.03); close(s > 0 ? last : [...last].reverse(), end);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const ARM = PRONG.reduce((a, q, j) => { a.push(j ? a[j - 1] + Math.hypot(q[0] - PRONG[j - 1][0], q[1] - PRONG[j - 1][1]) : 0.19); return a; }, []); // length along the prong at each ring
const along = (y) => { let j = 1; while (j < 3 && PRONG[j][1] < y) j++; return mix(ARM[j - 1], ARM[j], (y - PRONG[j - 1][1]) / (PRONG[j][1] - PRONG[j - 1][1])); };
const woodMap = () => K.paint(128, 128, (g, w, h) => { // the crate's wood: a few long soft strokes, and the band's red loop
  g.fillStyle = WOOD; g.fillRect(0, 0, w, h); const row = (v) => h * (1 - (v - V0) / VH);
  for (const [x, a, b, lw, c, k, d] of [[26, 56, 150, 22, DARK, 0.3, 4], [36, -20, 74, 20, LIGHT, 0.3, -4], [70, 40, 150, 24, LIGHT, 0.28, 4], [66, -30, 62, 22, DARK, 0.2, 3], [98, 62, 150, 20, DARK, 0.28, -4], [100, -20, 78, 20, LIGHT, 0.24, 3]]) for (const f of [1, 0.8, 0.6, 0.4, 0.2]) { const m = (a + b) / 2, l = (b - a) * (0.7 + 0.3 * f) / 2; K.poly(g, [[x, m - l], [x + d + lw * f, m, x, m + l], [x + d - lw * f, m, x, m - l]], K.hex(c, k / 5)); }
  const y1 = row(along(BAND[0])), y0 = row(along(BAND[1])); g.fillStyle = RED; g.fillRect(0, y0, w, y1 - y0);
});

// ---------- band and pouch: one closed strip from prong to prong, redrawn as it is pulled. The leather pad is its middle
const SEG = 6, BR = 3, PR = 6; // points round, rings per side of the band, rings of the pouch
class Strip {
  constructor() {
    const n = (BR * 2 + PR) * SEG + 2, idx = [], col = new Float32Array(n * 3), red = new THREE.Color(RED), hide = new THREE.Color(LEATHER), R = BR * 2 + PR;
    for (let j = 0; j < R - 1; j++) for (let i = 0; i < SEG; i++) { const a = j * SEG + i, b = j * SEG + (i + 1) % SEG; idx.push(a, b, b + SEG, a, b + SEG, a + SEG); }
    for (let i = 0; i < SEG; i++) { const k = (i + 1) % SEG, e = (R - 1) * SEG; idx.push(n - 2, k, i, n - 1, e + i, e + k); }
    for (let j = 0; j < R; j++) for (let i = 0; i < SEG; i++) (j >= BR && j < BR + PR ? hide : red).toArray(col, (j * SEG + i) * 3); red.toArray(col, n * 3 - 6); red.toArray(col, n * 3 - 3);
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); this.R = R; this.c = Array.from({ length: R }, () => [V3(), 0, 0]); this.set(0, 0, 0);
  }
  set(k, swing, buzz) {
    const { geo, c, R } = this, p = geo.attributes.position, taut = sstep(0, 0.22, k), z = REST_Z - PULL * k + swing, y = TIP.y - DROP * (1 - taut) + Math.max(0, swing) * 0.6, W = mix(0.078, 0.07, k), D = mix(0.022, 0.052, k), bow = 0.012 * (1 - taut);
    for (let j = 0; j < PR; j++) { const s = j / (PR - 1) * 2 - 1, q = Math.abs(s), o = c[BR + j]; o[0].set(s * W, y, z + D * q * q); o[1] = 0.031 + 0.022 * Math.sqrt(1 - q ** 3); o[2] = 0.013; }
    for (const s of [-1, 1]) for (let i = 0; i < BR; i++) { const v = i / (BR - 1), m = Math.sin(Math.PI * v), o = c[s < 0 ? i : R - 1 - i]; o[0].set(s * mix(TIP.x, W * 0.94, v), mix(TIP.y, y, v) + buzz * m, mix(TIP.z, z + D * 0.9, v) - bow * m); o[1] = 0.031 - 0.009 * m * k; o[2] = 0.0095; }
    const T = V3(), S = V3();
    for (let j = 0; j < R; j++) {
      const a = j === BR + PR ? j : j === BR ? j : Math.max(0, j - 1), b = j === BR - 1 || j === BR + PR - 1 ? j : Math.min(R - 1, j + 1); T.copy(c[b][0]).sub(c[a][0]).normalize(); S.set(-T.z, 0, T.x).normalize(); // S points back, toward the hand that pulls
      const [o, h, t] = c[j]; for (let i = 0; i < SEG; i++) { const q = i / SEG * TAU, w = Math.cos(q), u = Math.sin(q); p.setXYZ(j * SEG + i, o.x + S.x * u * t, o.y + w * h, o.z + S.z * u * t); }
    }
    const n = p.count; p.setXYZ(n - 2, ...c[0][0].toArray()); p.setXYZ(n - 1, ...c[R - 1][0].toArray()); p.needsUpdate = true; geo.computeVertexNormals();
  }
}

// ---------- the shot: one smooth round ball, 0.12 m radius
let ballG = null, smallG = null, streakG = null; const LOADED = 0.52; // it is smaller in the pouch than in flight
const ballMat = () => K.mat(BALL, { finish: 'gloss', env: 0.08 });
export const pebbleGeo = () => (ballG ??= K.ball(0.12, 0.12, 0.12, 14));
export function pebble() { const g = new THREE.Group(), m = new THREE.Mesh(pebbleGeo(), ballMat()); g.name = 'base_pebble'; m.name = 'stone'; m.castShadow = m.receiveShadow = true; g.add(m); return g; }
export function trail() { const m = new THREE.Mesh(streakG ??= K.tube([V3(0, 0, -0.02), V3(0, 0, -0.25), V3(0, 0, -0.55)], (v) => 0.09 * (1 - v) + 0.001, (v) => 0.09 * (1 - v) + 0.001, { seg: 8, rings: 3 }), K.glow('#fff3cf', { opacity: 0.55 })); m.name = 'trail'; return m; }

// ---------- the weapon
let shared = null;
export function weapon() {
  const S = shared ??= { fork: forkGeo(), wood: K.mat('#ffffff', { finish: 'satin', map: woodMap() }) }, M = new K.Model('slingshot'), W = M.root, strip = new Strip();
  M.add(S.fork, S.wood, W, { name: 'fork' }); const band = M.add(strip.geo, K.mat('#ffffff', { finish: 'satin' }), W, { name: 'band' }); band.frustumCulled = false; M.socket('muzzle', W, DRAW.muzzle);
  const load = M.joint('load', W, [0, TIP.y, REST_Z]), stone = M.joint('stone', load, [0, 0, 0.074]); M.add(smallG ??= K.ball(0.12, 0.12, 0.12, 7), ballMat(), stone, { s: LOADED, name: 'loadedBall' });
  // k: 0 at rest .. 1 full pull. swing: metres the pouch overshoots toward the target (+) or back (-), for the wobble after a shot
  const setDraw = (k, { swing = 0, buzz = 0 } = {}) => { k = clamp(k, 0, 1); strip.set(k, swing, buzz); load.position.set(0, TIP.y - DROP * (1 - sstep(0, 0.22, k)), REST_Z - PULL * k + swing); stone.visible = k > 0.02; };
  setDraw(0); W.stockDraw = { load, lines: [band], sling: true }; W.setDraw = setDraw; W.userData.setDraw = setDraw; W.userData.stone = stone; return W;
}

// ---------- view 0: in the field
function buildField() { const M = new K.Model('gear_base_slingshot'), f = M.joint('float', null, [0, 0.74, 0]), w = weapon(); w.scale.setScalar(1.2); w.position.y = -0.13; w.rotation.z = -0.14; f.add(w); return M.root; }
const animField = (g, t) => { const f = g.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1; };

// ---------- view 1: Pip aims
const LOOP = 2.6, L1 = 0.11 * PIP_SCALE, L2 = 0.1 * PIP_SCALE, PALM = 0.108 * 0.92 * PIP_SCALE, AIM = V3(0, 0, 1), DOWN = V3(0, -1, 0);
const wobble = (s) => (s < 0 ? 0 : Math.exp(-s * 7) * Math.sin(s * 30));
// Hand to a place with a bent elbow: palm on `at`, fingers along `dir`, thumb toward `thumb`. pip.reach does it when the arm is straight.
function grip(pip, k, at, dir, thumb, pole) {
  const J = pip.joints, arm = J['arm' + k], fore = J['fore' + k], hand = J['hand' + k], S = V3(), q = new THREE.Quaternion(), qp = new THREE.Quaternion();
  pip.root.updateMatrixWorld(true); arm.getWorldPosition(S); const wrist = at.clone().addScaledVector(dir, -PALM), d = wrist.clone().sub(S), len = d.length(), D = clamp(len, 0.06, L1 + L2 - 0.0005); d.normalize();
  pip.reach(k, S.clone().addScaledVector(d, 1)); const c = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), e = d.clone().multiplyScalar(c).addScaledVector(side, Math.sqrt(1 - c * c));
  const put = (b, way) => { b.parent.getWorldQuaternion(qp).invert(); b.quaternion.copy(q.setFromUnitVectors(DOWN, way.clone().applyQuaternion(qp))); b.updateMatrixWorld(true); };
  put(arm, e); const E = S.clone().addScaledVector(e, L1), W = S.clone().addScaledVector(d, D); put(fore, W.clone().sub(E).normalize());
  const y = dir.clone().negate(), z = thumb.clone().addScaledVector(y, -thumb.dot(y)).normalize(), x = y.clone().cross(z); q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); hand.parent.getWorldQuaternion(qp).invert(); hand.quaternion.copy(qp.multiply(q)); hand.updateMatrixWorld(true);
  return len - D; // how far short the arm fell
}
function buildAim() {
  const g = new THREE.Group(), pip = makePip(), w = weapon(), shot = new THREE.Group(); shot.add(pebble(), trail()); g.add(pip.root, w, shot); Object.assign(g.userData, { pip, w, shot }); return g;
}
const CANT = 0.95, YAW = -0.42, GRAB = 0.1; // the fork is tipped over, so the pull runs under his chin; GRAB: palm behind the pouch
function animAim(g, t, { anim = 'shoot', dt = 1 / 60 } = {}) {
  const { pip, w, shot } = g.userData, J = pip.joints, u = anim === 'shoot' ? t % LOOP : 0, REL = 1.35;
  const full = K.ease(clamp((u - 0.25) / 0.8, 0, 1)), s = u - REL, k = s < 0 ? full : clamp(1 - s / 0.05, 0, 1), relax = K.ease(clamp((s - 0.35) / 0.6, 0, 1)), turn = s < 0 ? full : 1 - relax, kick = s > 0 ? Math.exp(-s * 9) * Math.sin(Math.min(s * 22, Math.PI)) : 0;
  pip.root.rotation.y = YAW; pip.pose(t, 'stand', dt); J.hips.rotation.set(0, 0, 0); const yaw = YAW + mix(-0.02, -0.62, turn); J.spine.rotation.set(0.02, yaw - YAW, 0); J.head.rotation.set(-0.02 - kick * 0.1, -yaw - 0.06 * turn, mix(0, 0.07, turn)); pip.root.updateMatrixWorld(true);
  // the slingshot hand: straight out from the right shoulder
  const R = V3(); J.armR.getWorldPosition(R); const hx = mix(0.06, 0.02, turn), hy = 0.67 + kick * 0.05, reach = L1 + L2 + PALM - 0.004, at = V3(hx, hy, R.z + Math.sqrt(reach ** 2 - (hx - R.x) ** 2 - (hy - R.y) ** 2));
  w.position.copy(at); w.rotation.set(-kick * 0.25, 0, CANT); const up = V3(0, 1, 0).applyQuaternion(w.quaternion); grip(pip, 'R', at, at.clone().sub(R).normalize(), up, V3(0.4, -1, 0));
  w.setDraw(k, { swing: s > 0.05 ? 0.09 * wobble(s - 0.05) : 0, buzz: 0.02 * wobble(s) }); w.userData.stone.visible = s < 0.03 && k > 0.02; w.updateMatrixWorld(true);
  // the pulling hand: the pouch sits in his mitten; after the shot the hand stays back for a moment, then returns to the pouch
  const held = (kk) => w.localToWorld(V3(0, TIP.y - DROP * (1 - sstep(0, 0.22, kk)), REST_Z - PULL * kk - GRAB)), L = V3(); J.armL.getWorldPosition(L);
  const to = s < 0 ? held(k) : held(1).lerp(held(0), relax); if (s > 0) to.z -= 0.05 * Math.sin(Math.min(1, s / 0.35) * Math.PI);
  grip(pip, 'L', to, to.clone().sub(L).normalize().multiplyScalar(0.5).add(AIM).normalize(), V3(0.25, 1, 0), V3(-1, -0.5, -0.4));
  const f = s - 0.03; shot.visible = f > 0 && f < 0.32; shot.position.copy(w.localToWorld(V3(0, TIP.y, 0))); shot.position.z += f * 8; shot.children[1].scale.z = clamp(f * 8, 0.05, 1); shot.scale.setScalar(f > 0.24 ? Math.max(0.01, 1 - (f - 0.24) / 0.08) : mix(LOADED, 1, clamp(f / 0.06, 0, 1)));
}

export default {
  id: 'gear_base_slingshot', label: 'Slingshot', family: 'Weapons', old: 'gear_base_slingshot',
  blurb: 'A fat, smooth Y of warm wood with one wide red rubber band and a small leather pouch. It shoots a plain round ball.',
  build: buildField, anims: ['idle'], animate: animField,
  hitbox: [{ type: 'cylinder', size: [0.5, 1.2], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Aiming', build: buildAim, animate: animAim, anims: ['shoot'], hitbox: [] },
  ],
  notes: `weapon() returns the bare slingshot: the origin is the middle of the fist, it shoots along +Z, muzzle [0, ${TIP.y}, 0.06] (also a node "muzzle"). `
    + 'setDraw(k), k = 0 at rest to 1 at full pull, replaces drawString for this weapon: one line at its top, if (group.setDraw) return group.setDraw(q). setDraw(0, { swing, buzz }) gives the wobble after a shot, in metres. '
    + `Band and pouch are one mesh, "band"; stockDraw = { load, lines: [band], sling: true }. The node "load" follows the pouch, from z ${REST_Z} to ${(REST_Z - PULL).toFixed(2)}: the pulling hand can follow it. The node "stone" is the loaded ball, shown only while pulled. `
    + 'pebble() is the shot, 0.12 m radius as now; trail() is its streak. In the field it is drawn 1.2 times the size it has in his hand.',
};
