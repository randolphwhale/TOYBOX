// What Pip carries, drawn in his mittens. systems/carry.js owns the rules and where the thing is for physics; this owns how it
// looks: scooping it up off the floor, hugging it against his chest with a mitten on each side at any size, hoisting it
// onto his hat when there is no room in front, winding up a throw. The thing rides on his torso, so whatever his body does
// (a flip, a squat, a lean) it stays in his arms. Numbers are in Pip's own units; index 0 is his right side, 1 his left.
import * as THREE from 'three';
import { carryCentre, carrySize, handCarried } from './sockets.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion, sat = (x) => Math.min(1, Math.max(0, x)), lerp = (a, b, k) => a + (b - a) * k;
const smooth = (x) => { x = sat(x); return x * x * (3 - 2 * x); }, SG = [-1, 1];
const PALM = 0.095; // middle of the mitten to the surface it is pressed on
const SCOOP = 0.24; // seconds from the floor to his chest
const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _q = new Q(), _s = new V3(), _v = new V3(), _hip = new V3(0, 0.431, 0);
const _p = new V3(), _n = new V3(), _d = new V3(), _p2 = new V3(), _n2 = new V3(), _d2 = new V3(), _lie = new Q().setFromAxisAngle(new V3(0, 0, 1), -Math.PI / 2);

export class PipCarry {
  constructor(m) { this.m = m; this.item = null; this.t = 0; this.from = new V3(); this.fromQ = new Q(); this.at = new V3(); this.q = new Q(); this.hold = new V3(); this.wind = 0; this.legs = 0; }
  start(item) {
    this.item = item; this.t = 0; this.wind = 0; const o = item?.object3D; if (!o) return;
    this.size = carrySize(item, this.m.growScale || 1);
    // where it lies now, seen from his body, so it can be lifted from there
    this.m.bodyG.updateWorldMatrix(true, false); _mi.copy(this.m.bodyG.matrixWorld).invert().multiply(_m.compose(o.position, o.quaternion, _s.set(1, 1, 1))).decompose(this.from, this.fromQ, _s);
    this.from.addScaledVector(_v.set(0, 1, 0).applyQuaternion(this.fromQ), this.size.h / 2);
    if (this.from.length() > 4) this.from.set(0, 0.5, 0.9);
  }
  stop() { this.item = null; }
  // the pose around it: leaning back against the weight, legs kept clear of it
  pose(dt, p, T, feet, st) {
    const L = p.loadout, up = smooth(L?.carry?.up || 0), hand = handCarried(this.item), low = 1 - up, k = 1 - Math.exp(-dt / 0.05), crouch = st === 'crouch';
    this.t += dt; this.up = up; this.size = carrySize(this.item, p.scale || 1);
    this.wind += ((L?.holding ? 0.35 + 0.65 * (L.charge || 0) : 0) - this.wind) * k;
    const [y, z] = carryCentre(p, this.item, hand ? 0 : up, this.size), w = this.wind, scoop = 1 - smooth(this.t / SCOOP), heavy = sat((this.item.mass || 1) / 3);
    this.hold.set(0, y + 0.16 * w * low, z - 0.03 * w);
    if (crouch) { T.bodyZ = -0.05; T.headX = -0.1; T.hatS = 0; T.torsoZ *= 0.4; }
    if (hand) { T.torsoX = crouch ? 0.05 : T.torsoX * 0.5 - 0.06; T.torsoY *= 0.3; T.headY *= 0.5; } else {
      T.torsoX = (crouch ? 0.02 : -0.05 - 0.07 * heavy) * low - 0.27 * w; T.torsoY *= 0.25; T.torsoZ = T.torsoZ * 0.8; T.headX = Math.min(T.headX, 0) * 0.5 - 0.06 * low; T.headY *= 0.5;
      if (up > 0.02) { T.headX = lerp(T.headX, 0.05, up); T.headY *= low; T.headZ *= low; T.hatS = lerp(T.hatS, -0.45, up); }
    }
    if (scoop > 0) { T.bodyY = lerp(T.bodyY, -0.2, scoop); T.torsoX = lerp(T.torsoX, 0.5, scoop); T.headX = lerp(T.headX, -0.2, scoop); }
    if (up > 0.6) return;
    // knees and boots stay behind the thing
    const front = Math.max(0.12, this.hold.z - this.size.r - 0.2);
    for (const j of [0, 1]) {
      const f = feet[j], n = j ? 'R' : 'L';
      if (f.on && f.space === 'body') { f.pos.z = Math.min(f.pos.z > 0 ? f.pos.z * 0.6 : f.pos.z, front) - 0.03; f.pole.x = SG[j] * 0.9; f.pos.x += SG[j] * 0.03; }
      else { T['leg' + n + 'X'] = Math.max(T['leg' + n + 'X'], -0.45); T['knee' + n] = Math.min(T['knee' + n], 1.1); T['leg' + n + 'Z'] += SG[j] * 0.1; }
    }
  }
  // one mitten on the thing, relative to its middle: p where, n away from the surface, d where the fingers point
  grip(j, up, p, n, d) {
    const g = SG[j], { r, h, box, lie } = this.size;
    if (up) { // from below, the thing rests on his hat
      if (box) { p.set(g * (r + PALM), -h / 2 + 0.1, 0); n.set(g, 0, 0); } else if (lie) { p.set(g * (h / 2 + PALM), -0.12, 0); n.set(g, 0, 0); }
      else { const a = this.size.ball ? lerp(1.4, 0.95, sat((r - 0.25) / 0.3)) - 0.42 * sat((r - 0.55) / 0.25) : 1.35, R = r + PALM; p.set(g * Math.sin(a) * R, this.size.ball ? -Math.cos(a) * R : -h / 2 + 0.12, 0); n.set(g * Math.sin(a), -Math.cos(a), 0); }
      // a wide thing sits further back on his head: reach for the part of it that is still above his shoulders
      const back = Math.min(-Math.min(0, this.hold.z), r * 0.7); if (back > 0) { if (this.size.ball) { p.applyAxisAngle(_ax.set(1, 0, 0), -Math.min(0.6, back / r)); n.applyAxisAngle(_ax, -Math.min(0.6, back / r)); } else p.z += back; }
      d.set(0, 1, 0.1); return;
    }
    if (lie) { p.set(g * (h / 2 + PALM), 0.02, -r * 0.3); n.set(g, 0, 0); d.set(0, 0.1, 1); } // an end each
    else if (box) {
      if (r < 0.56) { p.set(g * (r + PALM), Math.max(-0.08, 0.1 - h / 2), -r + Math.min(0.17, r)); n.set(g, 0, 0); d.set(-g * 0.05, 0.15, 1); }
      else { p.set(g * Math.min(0.55, r - 0.12), -0.05, -r - PALM); n.set(0, 0, -1); d.set(g * 0.7, 0.5, 0); }
    } else { // round: a hand each side of the near half, further round the front of him as it gets bigger
      const a = lerp(0.25, 1.15, sat((r - 0.15) / 0.75)), y = this.size.ball ? -r * 0.12 : 0, R = r + PALM; p.set(g * Math.cos(a) * R, y, -Math.sin(a) * R); n.set(g * Math.cos(a), 0, -Math.sin(a)); d.set(-n.z * g, 0.15, Math.cos(a));
    }
  }
  // Once the torso is posed: where the thing is in body space, and both mittens on it.
  solve(hands) {
    const torso = this.m.torso, e = smooth(this.t / SCOOP);
    this.at.copy(this.hold).sub(_hip).applyQuaternion(torso.quaternion).add(torso.position); this.q.copy(torso.quaternion);
    if (this.size.lie) this.q.multiply(_q.identity().slerp(_lie, 1));
    if (e < 1) { _v.lerpVectors(this.from, this.at, e); _v.z += Math.sin(Math.PI * e) * 0.08; this.at.copy(_v); _q.copy(this.fromQ).slerp(this.q, e); this.q.copy(_q); }
    _q.copy(this.q); if (this.size.lie) _q.multiply(_mq.copy(_lie).invert()); // grips are laid out in the upright frame
    for (const j of [0, 1]) {
      const c = hands[j], u = this.up; if (!c.on || c.set !== 'carry') continue;
      this.grip(j, false, _p, _n, _d); if (u > 0) { this.grip(j, true, _p2, _n2, _d2); _p.lerp(_p2, u); _n.lerp(_n2, u).normalize(); _d.lerp(_d2, u); }
      c.pos.copy(_p.applyQuaternion(_q)).add(this.at); c.palm.copy(_n.applyQuaternion(_q)).negate(); c.dir.copy(_d.applyQuaternion(_q)).normalize(); c.bow = u; if (u) c.pole.set(SG[j], -0.55 * (1 - u), -0.35 * (1 - u));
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
const _mq = new Q(), _ax = new V3();
