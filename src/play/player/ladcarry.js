// What Lad carries, drawn in his mittens. systems/carry.js owns the rules and where the thing is for physics; this owns how it
// looks: scooping it up off the floor, hugging it against his chest with a mitten on each side at any size, lifting it
// higher over a step, winding up a throw. The thing rides on his torso, so whatever his body does
// (a flip, a squat, a lean) it stays in his arms. Numbers are in Lad's own units; index 0 is his right side, 1 his left.
import * as THREE from 'three';
import { carryCentre, carrySize, handCarried } from './sockets.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion, sat = (x) => Math.min(1, Math.max(0, x)), lerp = (a, b, k) => a + (b - a) * k;
const smooth = (x) => { x = sat(x); return x * x * (3 - 2 * x); }, SG = [-1, 1];
const PALM = 0.095; // middle of the mitten to the surface it is pressed on
const SCOOP = 0.24; // seconds from the floor to his chest
const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _q = new Q(), _s = new V3(), _v = new V3(), _hip = new V3(0, 0.431, 0);
const _p = new V3(), _n = new V3(), _d = new V3(), _a = new V3(), _b = new V3(), _lie = new Q().setFromAxisAngle(new V3(0, 0, 1), -Math.PI / 2);

export class LadCarry {
  constructor(m) { this.m = m; this.item = null; this.t = 0; this.from = new V3(); this.fromQ = new Q(); this.at = new V3(); this.q = new Q(); this.hold = new V3(); this.wind = 0; this.legs = 0; this.high = 0; }
  start(item) {
    this.item = item; this.t = 0; this.wind = 0; const o = item?.object3D; if (!o) return;
    this.size = carrySize(item, this.m.growScale || 1);
    // where it lies now, seen from his body, so it can be lifted from there
    this.m.bodyG.updateWorldMatrix(true, false); _mi.copy(this.m.bodyG.matrixWorld).invert().multiply(_m.compose(o.position, o.quaternion, _s.set(1, 1, 1))).decompose(this.from, this.fromQ, _s);
    this.from.addScaledVector(_v.set(0, 1, 0).applyQuaternion(this.fromQ), this.size.h / 2);
    if (this.from.length() > 4) this.from.set(0, 0.5, 0.9);
  }
  stop() { this.item = null; }
  // how high above his feet a bar has to be for the thing to fit under it, hugged at his chest
  clear(p) { if (!this.item || handCarried(this.item)) return 1.14; const z = carrySize(this.item, p.scale || 1); return Math.min(1.45, Math.max(1.14, carryCentre(p, this.item, 0, z)[0] + z.tall / 2 + 0.12)); }
  // the pose around it: leaning back against the weight, legs kept clear of it
  pose(dt, p, T, feet, st) {
    const L = p.loadout, lift = L?.carry?.up || 0, up = smooth(lift), hand = handCarried(this.item), low = 1 - up, k = 1 - Math.exp(-dt / 0.05), crouch = st === 'crouch';
    const high = this.high = sat(lift - 1); // over his head's height, up something steep: on his toes and leaning in under it, the thing itself stays level
    this.t += dt; this.up = up; this.size = carrySize(this.item, p.scale || 1);
    this.wind += ((L?.holding ? 0.35 + 0.65 * (L.charge || 0) : 0) - this.wind) * k;
    const [y, z] = carryCentre(p, this.item, hand ? 0 : up + Math.max(0, lift - 1), this.size), w = this.wind, scoop = 1 - smooth(this.t / SCOOP), heavy = sat((this.item.mass || 1) / 3);
    this.hold.set(0, y + 0.16 * w * low, z - 0.03 * w);
    if (crouch) { T.bodyZ = -0.05; T.headX = -0.1; T.hatS = 0; T.torsoZ *= 0.4; }
    if (hand) { T.torsoX = crouch ? 0.05 : T.torsoX * 0.5 - 0.06; T.torsoY *= 0.3; T.headY *= 0.5; } else {
      T.torsoX = (crouch ? 0.02 : -0.05 - 0.07 * heavy) * low - 0.27 * w; T.torsoY *= 0.25; T.torsoZ = T.torsoZ * 0.8; T.headX = Math.min(T.headX, 0) * 0.5 - 0.06 * low; T.headY *= 0.5;
      if (up > 0.02) T.headX = lerp(T.headX, -0.12, up);
    }
    if (high && !hand) { T.torsoX = lerp(T.torsoX, 0.14, high); T.headX = lerp(T.headX, -0.3, high); T.bodyY += 0.09 * high; this.hold.y -= T.bodyY * high; this.hold.z += 0.05 * high; }
    if (scoop > 0) { T.bodyY = lerp(T.bodyY, -0.2, scoop); T.torsoX = lerp(T.torsoX, 0.5, scoop); T.headX = lerp(T.headX, -0.2, scoop); }
    // knees and boots stay behind the thing
    const front = Math.max(0.12, this.hold.z - this.size.r - 0.2);
    for (const j of [0, 1]) {
      const f = feet[j], n = j ? 'R' : 'L';
      if (f.on && f.space === 'body') { f.pos.z = Math.min(f.pos.z > 0 ? f.pos.z * 0.6 : f.pos.z, front) - 0.03; f.pole.x = SG[j] * 0.9; f.pos.x += SG[j] * 0.03; }
      else { T['leg' + n + 'X'] = Math.max(T['leg' + n + 'X'], -0.45); T['knee' + n] = Math.min(T['knee' + n], 1.1); T['leg' + n + 'Z'] += SG[j] * 0.1; }
    }
  }
  // one mitten on the thing, relative to its middle: p where, n away from the surface, d where the fingers point
  grip(j, p, n, d) {
    const g = SG[j], { r, h, box, lie } = this.size, u = this.up; // lifted, he has it from lower down
    if (lie) { p.set(g * (h / 2 + PALM), 0.02 - r * 0.6 * u, -r * (0.3 + 0.2 * u)); n.set(g, 0, 0); d.set(0, 0.1, 1); } // an end each
    else if (box) {
      if (r < 0.56) { p.set(g * (r + PALM), Math.max(-0.08 - 0.3 * u, 0.1 - h / 2), -r + Math.min(0.17, r)); n.set(g, 0, 0); d.set(-g * 0.05, 0.15, 1); }
      else { p.set(g * Math.min(0.55, r - 0.12), Math.max(-0.05 - 0.4 * u, 0.1 - h / 2), -r - PALM); n.set(0, 0, -1); d.set(g * 0.7, 0.5, 0); }
    } else { // round: a hand each side of the near half, further round the front of him as it gets bigger
      const a = lerp(0.25, 1.15, sat((r - 0.15) / 0.75)), y = (this.size.ball ? -r * 0.12 : 0) - (this.size.ball ? Math.min(0.12, r * 0.6, Math.max(0, 1 - r) * 0.3) : Math.min(0.3, Math.max(0, h / 2 - 0.08))) * u, R = this.size.ball ? Math.sqrt(Math.max(0.01, (r + PALM) ** 2 - y * y)) : r + PALM; p.set(g * Math.cos(a) * R, y, -Math.sin(a) * R); n.set(g * Math.cos(a), 0, -Math.sin(a)); d.set(-n.z * g, 0.15, Math.cos(a));
    }
  }
  // lifted high, it rests on both mittens from below, near side
  under(j, p, n, d) {
    if (!this.high) return; const g = SG[j];
    if (this.size.box) { p.lerp(_b.set(g * Math.min(0.3, this.size.r), -this.size.h / 2 - PALM * 0.8, -this.size.r + 0.02), this.high); n.lerp(_a.set(0, -1, -0.3).normalize(), this.high).normalize(); d.lerp(_b.set(g * 0.1, 0.2, 1), this.high); return; }
    const R = this.size.ball ? this.size.r : this.size.tall / 2;
    _a.set(g * 0.35, -0.65, -0.72).normalize(); p.lerp(_b.copy(_a).multiplyScalar(R + PALM), this.high); n.lerp(_a, this.high).normalize(); d.lerp(_b.set(g * 0.1, 0.6, 0.8), this.high);
  }
  // Once the torso is posed: where the thing is in body space, and both mittens on it.
  solve(hands) {
    const torso = this.m.torso, e = smooth(this.t / SCOOP);
    this.at.copy(this.hold).sub(_hip).applyQuaternion(_q.copy(torso.quaternion).slerp(_same, this.high)).add(torso.position); this.q.copy(_q);
    if (this.size.lie) this.q.multiply(_q.identity().slerp(_lie, 1));
    if (e < 1) { _v.lerpVectors(this.from, this.at, e); _v.z += Math.sin(Math.PI * e) * 0.08; this.at.copy(_v); _q.copy(this.fromQ).slerp(this.q, e); this.q.copy(_q); }
    _q.copy(this.q); if (this.size.lie) _q.multiply(_mq.copy(_lie).invert()); // grips are laid out in the upright frame
    for (const j of [0, 1]) {
      const c = hands[j]; if (!c.on || c.set !== 'carry') continue;
      this.grip(j, _p, _n, _d); this.under(j, _p, _n, _d); _p.applyQuaternion(_q).add(this.at); _n.applyQuaternion(_q); _d.applyQuaternion(_q);
      c.pos.copy(_p); c.palm.copy(_n).negate(); c.dir.copy(_d).normalize();
    }
  }
  // after everything has moved this frame
  draw(item) {
    const o = item.object3D; if (item !== this.item || !this.t) return false;
    this.m.bodyG.updateWorldMatrix(true, false); this.m.bodyG.matrixWorld.decompose(_v, _q, _s);
    o.quaternion.copy(_q).multiply(this.q);
    o.position.copy(this.at).addScaledVector(_p.set(0, 1, 0).applyQuaternion(this.q), -this.size.h / 2).applyMatrix4(this.m.bodyG.matrixWorld);
    return true;
  }
}
const _same = new Q(), _mq = new Q(), _ax = new V3();
