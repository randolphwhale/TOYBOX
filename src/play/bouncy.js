// Bouncy things, and rides that are solid on foot.
//
// THE POUND RULE. Everything that bounces the hero goes through PlayerController.bounce(). When a ground pound lands on it, bounce()
// asks poundLift() for a higher speed: 1.35x what the same input would have given (about 1.8x the height), never lower than a
// held-jump bounce, never above POUND.cap (unless the ordinary bounce already is). Springs, trampolines, collider flags.bouncy, NPC
// heads, stompable foes, props and rides therefore all agree. Pieces that carry their own pound number (OWN_POUND) keep it.
// Something new and bouncy only has to call player.bounce(n), or bounceOn(player, entity, n) to get the reaction hook as well.
//
// NO LANDING ON THE WAY. A bounce off a ride looks like a bounce off an NPC's head: the hero never touches down, so there is no dust,
// landing thud, pound ring or shake (Rides.catches(), asked by PlayerController._land). The ride's own reaction is the feedback.
//
// THE REACTION HOOK. bounceOn() calls entity.onBounced?.({ player, pound, speed, local:{x,y,z} }) (local = the point that was landed
// on, in the entity's own unscaled frame, +z forward) and emits the event 'bounced' { entity, pound, player }. Return true from
// onBounced to replace the default ride reaction, anything else plays it too. The default reaction: the body dips toward the contact
// point on a damped spring, wheels and feet stay on the ground, and child nodes whose name starts with one of these shake loosely:
//   head ear horn tail wing antenna mirror door hood trunk bumper headlight lamp flag plume saddle spoiler bell basket  (wobble)
//   wheel leg foot steer                                                                                              (stay planted)
// (case ignored; userData.refs.wheels / fronts count as wheels). A model needs nothing else to react.
//
// SOLID RIDES. Karts, mounts, vehicles and craft get hitboxes fitted to their model: the mesh is projected on a small grid of
// columns that is merged into a handful of boxes, so a bonnet is lower than a cabin and a neck does not fill the air above a back.
// These colliders exist for the hero on foot only: World enables them around the hero's own step and disables them again, so races,
// enemies, shots, cameras and the ride's own physics never meet them. They follow position, yaw, scale, chassis tilt and planets.
// A ride never crushes: one that ends up overlapping the hero (it was driven into them, they just hopped off) is passable until clear.
// A prop with `stand: true` in its record (the Wooden Crate) uses the same shells with one plain box and no bounce: Lad can stand on
// it, and pushes it by walking into it. While it flies out of his hands he passes through it.
// A person or creature with entity.solidBody = true (the successor's townsfolk) is solid and bouncy the same way.
// Part props rideSolid / rideBouncy (default on) switch either half off; entity.rideSolid = false opts a class out, entity.rideBoxes is a
// list of its own boxes.
import * as THREE from 'three';
import { isPassableObject } from '../collision/passable.js';

export const POUND = { mul: 1.35, floor: 1.12, cap: 42 };
export const RIDE_BOUNCE = 10; // the same hop as an NPC's head
const OWN_POUND = new Set(['drum_platform', 'meadow_picnic_catapult']);

// did a ground pound cause this contact? (a pound that touched a solid first is already in 'poundLand' in the same instant)
export const poundNow = (p) => !!p && (p.isPounding || (p.state === 'poundLand' && p.stateTime < 0.12));
// v = the speed the ordinary bounce would have, held = the best stomp-class bounce
export function poundLift(p, v, held = 16) {
  if (!poundNow(p) || !(v > 0) || OWN_POUND.has(p.groundCollider?.owner?.part?.type)) return v;
  return Math.max(v, Math.min(POUND.cap, Math.max(v * POUND.mul, held * POUND.floor)));
}
// bounce the player off an entity and tell it. Returns the info object handed to the hook.
export function bounceOn(p, e, vy = RIDE_BOUNCE, local = null) {
  const pound = poundNow(p);
  p.bounce?.(vy);
  return tell(p, e, pound, local);
}
function tell(p, e, pound, local) {
  const info = { player: p, pound, speed: p.lastBounce ?? 0, local: local || localPoint(e, p.pos), handled: false };
  try { info.handled = e?.onBounced?.(info) === true; } catch (err) { console.error(err); }
  try { e?.ctx?.events?.emit('bounced', { entity: e, pound, player: p }); } catch (err) { console.error(err); }
  return info;
}
// maker switches shared by every kind of ride
export const rideBodyFields = () => ({
  rideSolid: { type: 'bool', label: 'Solid on foot', default: true, tip: 'Off: the hero can walk through it until they climb on, and can still land on top.' },
  rideBouncy: { type: 'bool', label: 'Bouncy', default: true, tip: 'Landing on it bounces like landing on a character. A ground pound bounces higher.' },
});

const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _e = new THREE.Euler();

// full orientation of an entity in the world (planet frame, loops and banks included)
function orientation(e, out) {
  const kq = e.kb?.quat || (e.sim?.quat?.isQuaternion ? e.sim.quat : null);
  if (kq) return out.copy(kq);
  out.setFromAxisAngle(UP, e.yaw || 0);
  if (e.gravityFrame) out.premultiply(e.gravityFrame.q);
  else if (e._colTilt) out.multiply(_q2.fromArray(e._colTilt));
  return out;
}
function localPoint(e, at) {
  if (!e?.pos) return { x: 0, y: 0, z: 0 };
  const s = e.scale || { x: 1, y: 1, z: 1 };
  _v.copy(at).sub(e.pos).applyQuaternion(orientation(e, _q).invert());
  return { x: _v.x / (s.x || 1), y: _v.y / (s.y || 1), z: _v.z / (s.z || 1) };
}

// ------------------------------------------------------------------ model -> boxes
const LOOSE = /^(rotor|prop(?!s)|flame|thrust|silk|tongue|puntpole|pole$|shadow|flag|glow|sail|exhaust|smoke|trail|rope)/i;
const HEAD_ROOM = 1.7; // undersides lower than this reach down to the ground: nobody walks between a horse's legs
const fits = new Map();
// returns [{x0,x1,z0,z1,y0,y1}] in the entity's local, unscaled frame
export function fitRide(root, scaleY = 1) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), m = new THREE.Matrix4(), tris = [];
  let X0 = Infinity, X1 = -Infinity, Z0 = Infinity, Z1 = -Infinity;
  const visit = (o) => {
    if (o !== root && (!o.visible || isPassableObject(o) || LOOSE.test(o.name || ''))) return;
    const g = o.geometry, pos = g?.attributes?.position;
    if (o.isMesh && !o.isInstancedMesh && pos?.count) {
      m.multiplyMatrices(inv, o.matrixWorld);
      if (!g.boundingBox) g.computeBoundingBox();
      const b = g.boundingBox.clone().applyMatrix4(m);
      const dims = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].sort((a, c) => a - c);
      if (dims[1] >= 0.13 && Number.isFinite(dims[2]) && dims[2] < 60) { // rods, wires and whips stay free
        const P = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) { _v.fromBufferAttribute(pos, i).applyMatrix4(m); P[i * 3] = _v.x; P[i * 3 + 1] = _v.y; P[i * 3 + 2] = _v.z; }
        tris.push([P, g.index?.array || null, g.index ? g.index.count : pos.count]);
        X0 = Math.min(X0, b.min.x); X1 = Math.max(X1, b.max.x); Z0 = Math.min(Z0, b.min.z); Z1 = Math.max(Z1, b.max.z);
      }
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  if (!tris.length || !(X1 > X0) || !(Z1 > Z0)) return [];
  const cell = Math.min(0.6, Math.max(0.18, Math.max(X1 - X0, Z1 - Z0) / 13));
  const nx = Math.max(1, Math.ceil((X1 - X0) / cell)), nz = Math.max(1, Math.ceil((Z1 - Z0) / cell));
  const cx = (X1 - X0) / nx, cz = (Z1 - Z0) / nz, C = Array.from({ length: nx * nz }, () => null);
  const mark = (x, y, z) => {
    const i = Math.min(nx - 1, Math.max(0, Math.floor((x - X0) / cx))), j = Math.min(nz - 1, Math.max(0, Math.floor((z - Z0) / cz)));
    const c = C[i * nz + j] ||= { t: -Infinity, b: Infinity, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    if (y > c.t) c.t = y; if (y < c.b) c.b = y; if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (z < c.z0) c.z0 = z; if (z > c.z1) c.z1 = z;
  };
  for (const [P, I, n] of tris) for (let k = 0; k + 2 < n; k += 3) {
    const a = (I ? I[k] : k) * 3, b = (I ? I[k + 1] : k + 1) * 3, c = (I ? I[k + 2] : k + 2) * 3;
    const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b], by = P[b + 1], bz = P[b + 2], dx = P[c], dy = P[c + 1], dz = P[c + 2];
    mark(ax, ay, az); mark(bx, by, bz); mark(dx, dy, dz);
    const det = (bx - ax) * (dz - az) - (bz - az) * (dx - ax); if (Math.abs(det) < 1e-6) continue;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx, dx) - X0) / cx)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, dx) - X0) / cx));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz, dz) - Z0) / cz)), j1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, dz) - Z0) / cz));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const x = X0 + (i + 0.5) * cx, z = Z0 + (j + 0.5) * cz;
      const u = ((x - ax) * (dz - az) - (z - az) * (dx - ax)) / det, v = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / det;
      if (u >= 0 && v >= 0 && u + v <= 1) mark(x, ay + u * (by - ay) + v * (dy - ay), z);
    }
  }
  let H = 0; const room = HEAD_ROOM / (scaleY || 1);
  for (const c of C) if (c) { H = Math.max(H, c.t); if (c.b < room) c.b = Math.min(0, c.b); }
  // greedy: take the biggest box of columns with about the same top, again and again
  const tol = Math.max(0.2, H * 0.14), out = [];
  const same = (c, s) => c && !c.used && Math.abs(c.t - s.t) <= tol && (c.b <= 0) === (s.b <= 0) && Math.abs(c.b - s.b) < 0.6;
  while (out.length < 16) {
    let best = null, vol = 0.004;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const s = C[i * nz + j]; if (!s || s.used) continue;
      let a = i, b = i, c = j, d = j;
      for (let grew = true; grew;) {
        grew = false;
        const col = (x) => { if (x < 0 || x >= nx) return false; for (let z = c; z <= d; z++) if (!same(C[x * nz + z], s)) return false; return true; };
        const row = (z) => { if (z < 0 || z >= nz) return false; for (let x = a; x <= b; x++) if (!same(C[x * nz + z], s)) return false; return true; };
        if (col(a - 1)) { a--; grew = true; } if (col(b + 1)) { b++; grew = true; }
        if (row(c - 1)) { c--; grew = true; } if (row(d + 1)) { d++; grew = true; }
      }
      const V = (b - a + 1) * cx * (d - c + 1) * cz * Math.max(0.1, s.t - Math.max(0, s.b));
      if (V > vol * 1.0001) { vol = V; best = [a, b, c, d]; }
    }
    if (!best) break;
    let n = 0, sum = 0, hi = -Infinity; const r = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, y0: Infinity, y1: 0 };
    for (let i = best[0]; i <= best[1]; i++) for (let j = best[2]; j <= best[3]; j++) {
      const c = C[i * nz + j]; c.used = true; n++; sum += c.t; hi = Math.max(hi, c.t);
      r.x0 = Math.min(r.x0, c.x0); r.x1 = Math.max(r.x1, c.x1); r.z0 = Math.min(r.z0, c.z0); r.z1 = Math.max(r.z1, c.z1); r.y0 = Math.min(r.y0, c.b);
    }
    r.y1 = (sum / n + hi) / 2;
    if (r.y1 - r.y0 < 0.1) r.y0 = r.y1 - 0.1; // paper wings
    if (r.x1 - r.x0 > 0.08 && r.z1 - r.z0 > 0.08 && r.y1 > 0.1) out.push(r);
  }
  if (!out.length && H > 0) out.push({ x0: X0, x1: X1, z0: Z0, z1: Z1, y0: 0, y1: Math.max(0.15, H) }); // folded flat: a thin pad
  return out;
}
const isStand = (e) => e?.isProp === true && e.rec?.stand === true && !!e.object3D && !(e instanceof Shell);
const isRide = (e) => !!(e && (e.solidBody || e.isMount || e.isVehicle || e.isCraft || e.isKart || e.isKartRacer || e.isRival) && e.object3D && e.pos && !e.isPlayer);

// ------------------------------------------------------------------ default reaction
const SHAKE = /^(head|ear|horn|tail|wing|antenna|mirror|door|hood|trunk|bumper|headlight|lamp|flag|plume|saddle|spoiler|bell|basket)/i;
const PLANTED = /^(wheel|leg|foot|steer)/i;
class Reaction {
  constructor(e) {
    this.e = e; this.dip = 0; this.v = 0; this.t = 0; this.tx = 0; this.tz = 0; this.on = false; this.nodes = [];
    const seen = new Set(), add = (o, planted) => { if (!o?.isObject3D || seen.has(o) || o === e.object3D) return; seen.add(o); this.nodes.push({ o, planted, y: null, oy: 0, r: null, or: 0, ph: this.nodes.length * 1.7 }); };
    const nested = (o) => { for (let q = o.parent; q && q !== e.object3D; q = q.parent) if (seen.has(q)) return true; return false; };
    for (const o of [...(e.refs?.wheels || []), ...(e.refs?.fronts || [])]) if (!nested(o)) add(o, true);
    e.object3D.traverse((o) => { const n = o.name || ''; if (n && !nested(o)) { if (PLANTED.test(n)) add(o, true); else if (SHAKE.test(n)) add(o, false); } });
  }
  hit(local, half, pound) {
    this.v += pound ? 4.4 : 2.4; this.t = 0; this.on = true;
    this.tx = THREE.MathUtils.clamp(local.z / Math.max(0.4, half.z), -1, 1); this.tz = -THREE.MathUtils.clamp(local.x / Math.max(0.4, half.x), -1, 1);
    this.amp = pound ? 1.7 : 1;
  }
  step(dt, sub = 1 / 120) {
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= sub) { const h = Math.min(sub, left); this.v += (-240 * this.dip - 11 * this.v) * h; this.dip += this.v * h; }
    this.t += dt;
    if (this.t > 0.4 && Math.abs(this.dip) < 0.002 && Math.abs(this.v) < 0.04) this.on = false;
  }
  // called after World wrote the pose of this frame
  apply(dt) {
    const e = this.e, o = e.object3D; if (dt > 0) this.step(dt);
    const d = this.on ? this.dip : 0, shake = this.on ? Math.exp(-5 * this.t) * this.amp : 0;
    if (!e.gravityFrame && !e.towerBasis && !e.arenaMark) o.rotation.set(0, e.yaw, 0); // World skips an unchanged yaw
    if (this.on) {
      _v.set(0, -d * 0.8, 0).applyQuaternion(o.quaternion); o.position.add(_v);
      o.quaternion.multiply(_q.setFromEuler(_e.set(d * this.tx * 0.75, 0, d * this.tz * 0.9)));
      o.scale.y *= 1 - d * 0.35; o.scale.x *= 1 + d * 0.15; o.scale.z *= 1 + d * 0.15;
    }
    for (const n of this.nodes) { // undo our last offset unless the entity's own animation has rewritten the value since
      if (n.y !== null && n.o.position.y === n.y) n.o.position.y -= n.oy;
      if (n.r !== null && n.o.rotation.z === n.r) n.o.rotation.z -= n.or;
      if (!this.on) { n.y = n.r = null; continue; }
      n.oy = n.planted ? d * 0.8 : Math.sin(this.t * 34 + n.ph) * 0.05 * shake; n.o.position.y += n.oy; n.y = n.o.position.y;
      if (n.planted) n.r = null; else { n.or = Math.sin(this.t * 27 + n.ph) * 0.22 * shake; n.o.rotation.z += n.or; n.r = n.o.rotation.z; }
    }
  }
}

// ------------------------------------------------------------------ rides as solids for the hero on foot
const NEAR = 14, STEP = 0.4, DEEP = 0.45;
class Shell { // the owner of a ride's colliders: a copy of the ride's pose with the full tilt baked in
  constructor(e, boxes) {
    this.ride = e; this.part = e.part; this.def = e.def; this.isProp = true; // isProp: no ledge grabs on a bonnet
    this.pos = new THREE.Vector3(NaN, 0, 0); this.yaw = 0; this.scale = new THREE.Vector3(1, 1, 1); this._colTilt = null;
    this.boxes = boxes; this.cols = []; this.q = new THREE.Quaternion(); this.iq = new THREE.Quaternion(); this.lq = new THREE.Quaternion(9, 9, 9, 9);
    this.ghost = false; this.grace = 0; this.exit = null; this.l = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.was = e.pos.clone(); this.wasYaw = e.yaw;
    this.reach = 0; this.half = { x: 0.4, z: 0.4 }; let x = 0, z = 0, y = 0;
    for (const b of boxes) { x = Math.max(x, -b.x0, b.x1); z = Math.max(z, -b.z0, b.z1); y = Math.max(y, b.y1); }
    this.half.x = x; this.half.z = z; this.top = y;
  }
  get alive() { return this.ride.alive !== false; }
  onHit() { return false; } // a pound or a bump from below is a bounce, not damage
}
export class Rides {
  constructor(world) { this.w = world; this.shells = new Map(); this.reactions = new Map(); this.list = []; this.open_ = []; this.mounted = null; }
  reset() { this.shells.clear(); this.reactions.clear(); this.src = null; this.open_.length = 0; this.mounted = null; }
  _rides() {
    const w = this.w;
    if (this.src !== w.entities || this.n !== w.entities.length) {
      this.src = w.entities; this.n = w.entities.length; this.list.length = 0;
      for (const e of w._liveEntities()) if (isRide(e) || isStand(e)) this.list.push(e); // never rescans scenery
      for (const [e, s] of this.shells) if (e.alive === false) { for (const c of s.cols) w.col.remove(c); this.shells.delete(e); this.reactions.delete(e); }
    }
    return this.list;
  }
  _shell(e) {
    let s = this.shells.get(e); if (s) return s;
    let boxes = [];
    if (isStand(e)) { const S = e.scale, x = e.rec.radius / S.x, z = e.rec.radius / S.z; boxes = [{ x0: -x, x1: x, z0: -z, z1: z, y0: 0, y1: e.rec.height / S.y }]; }
    else if (e.rideBoxes) boxes = e.rideBoxes; // a shape that columns cannot follow, such as a ball: the ride brings its own
    else if (!e.colliders?.length && e.rideSolid !== false) { // a ride with its own colliders (rocket cart) is solid already
      const key = JSON.stringify([e.part?.type, e.part?.props || null, e.scale.y]); boxes = fits.get(key);
      if (!boxes) {
        const v = e.vis?.isObject3D && e.vis !== e.object3D && (e.kb || e.sim) ? e.vis : null, keep = v && [v.position.clone(), v.quaternion.clone(), v.scale.clone()];
        if (v) { v.position.set(0, 0, 0); v.quaternion.identity(); v.scale.set(1, 1, 1); } // a kart's vis carries its loops and banks
        try { boxes = fitRide(e.object3D, e.scale.y); } catch (err) { console.error('[ride hitbox ' + e.part?.type + ']', err); boxes = []; }
        if (v) { v.position.copy(keep[0]); v.quaternion.copy(keep[1]); v.scale.copy(keep[2]); }
        if (fits.size > 400) fits.clear(); fits.set(key, boxes);
      }
    }
    s = new Shell(e, boxes); this.shells.set(e, s);
    const oneWay = e.part?.props?.rideSolid === false;
    if (!oneWay || e.part?.props?.rideBouncy !== false) for (const b of boxes) {
      const c = this.w.col.add({ shape: 'box', offset: [(b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2], half: [(b.x1 - b.x0) / 2, (b.z1 - b.z0) / 2], h: b.y1 - b.y0, flags: { solid: true, slick: true, ride: true, ...(oneWay ? { oneWay: true } : {}) } }, s);
      c.enabled = false; s.cols.push(c);
    }
    s.oneWay = oneWay;
    return s;
  }
  // where the hero is relative to a ride: gap (m, horizontal, to the nearest box beside them), depth (how far inside), over (above it)
  _measure(s, p) {
    const e = s.ride, S = e.scale, r = p.radius ?? 0.4, H = p.height ?? 1.6;
    orientation(e, s.q); s.iq.copy(s.q).invert();
    const l = s.l.copy(p.pos).sub(e.pos).applyQuaternion(s.iq);
    s.gap = Infinity; s.depth = 0; s.over = false; s.flat = Infinity;
    for (const b of s.boxes) {
      const dx = Math.max(b.x0 * S.x - l.x, l.x - b.x1 * S.x), dz = Math.max(b.z0 * S.z - l.z, l.z - b.z1 * S.z);
      const g = dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz); // < 0 inside
      if (g < s.flat && b.y0 * S.y < l.y + H) s.flat = g; // a balloon overhead is not in the way
      const y0 = b.y0 * S.y, y1 = b.y1 * S.y;
      if (l.y > y1 + 1 || l.y + H < y0 - 1) continue;
      if (g < s.gap) s.gap = g;
      if (g < r && l.y < y1 - STEP && l.y + H > y0 + 0.05) s.depth = Math.max(s.depth, r - g);
    }
    return s;
  }
  // before the hero's step
  open(p, h, input) {
    const was = this.mounted; this.mounted = p.mounted || null;
    this.stood = this.near = null;
    if (p.mounted && p.mounted !== was && isRide(p.mounted)) this._shell(p.mounted); // fitted now, before it banks and dives
    if (p.dead || p.mounted || this.w.borrow?.host || this.w.pipes?.ride) return;
    const pp = p.pos, w = this.w; let made = false, best = null, bg = (p.radius ?? 0.4) + 0.5;
    const ground = p.body?.groundCollider?.owner || p.groundCollider?.owner;
    for (const e of this._rides()) {
      if (e.alive === false || e.inactive || e.dead || e.dying || e.downT > 0 || e._act === 2 || e._borrowed || e.carriedBy || e.object3D.visible === false || e.thrownT > 0.5 && isStand(e)) continue;
      const dx = e.pos.x - pp.x, dy = e.pos.y - pp.y, dz = e.pos.z - pp.z, d2 = dx * dx + dy * dy + dz * dz;
      let s = this.shells.get(e);
      if (!s) { if (d2 > NEAR * NEAR || made) { if (e !== was) continue; } s = this._shell(e); made = true; }
      if (!s.boxes.length) continue;
      const R = (Math.max(s.half.x * e.scale.x, s.half.z * e.scale.z, s.top * e.scale.y) * 1.5) + 2.5;
      s.vel.set(0, 0, 0); let spin = 0;
      if (d2 < NEAR * NEAR * 4) { s.vel.subVectors(e.pos, s.was).divideScalar(h); spin = Math.atan2(Math.sin(e.yaw - s.wasYaw), Math.cos(e.yaw - s.wasYaw)) / h; if (s.vel.lengthSq() > 3600) { s.vel.set(0, 0, 0); spin = 0; } }
      s.was.copy(e.pos); s.wasYaw = e.yaw;
      if (e === was) { s.ghost = true; s.grace = 1.2; s.exit = undefined; }
      if (d2 > R * R) { s.ghost = false; s.grace = 0; continue; }
      this._measure(s, p);
      const r = p.radius ?? 0.4;
      if (s.grace > 0) s.grace -= h;
      // passable while the hero is inside it; a hero who just hopped off is slid out to a free side first
      if (s.ghost) { if (s.flat >= r + 0.02 || (s.grace <= 0 && s.depth <= 0)) { s.ghost = false; s.grace = 0; } else this._leave(s, p); }
      else if (s.depth > DEEP || (s.depth > 0.02 && p.body?.pushedBy)) s.ghost = true;
      if (e.mountable && s.gap < bg) { bg = s.gap; best = s; }
      if (s.ghost || s.gap > 1.6 || s.oneWay && s.depth > 0) continue;
      this._enable(s, ground === s ? spin : null);
      // a fast ride shoulders the hero aside instead of carrying them on its nose
      const sp = Math.hypot(s.vel.x, s.vel.z);
      if (sp > 6 && !isStand(e) && s.gap < r + 0.35 && ground !== s && !p.gravityFrame && !s.oneWay) {
        const side = (s.vel.x * -dz + s.vel.z * dx) >= 0 ? 1 : -1; // which side of the line of travel the hero is on
        if (-(dx * s.vel.x + dz * s.vel.z) > 0) p.addExternalVelocity?.(_w.set(-s.vel.z / sp * side * 6, 0, s.vel.x / sp * side * 6));
      }
    }
    if (this.open_.length) {
      if (p.gravityFrame && p.gravityFrame.space?.tick === w.ctx.tick) p.gravityFrame.space.tick = -1; // reproject with them in
      this.stood = this.open_.includes(ground) ? ground : null; this.noCrush = p.invincibleCrush;
      if (this.stood) p.invincibleCrush = true;
    }
    this.near = best && best.ride.alive !== false ? best.ride : null; // for the "Ride" sign
    if (best && input?.action?.pressed) this._board(best, p, input);
  }
  _enable(s, spin) {
    const e = s.ride;
    _q.setFromAxisAngle(UP, e.yaw || 0).invert().multiply(s.q);
    const tilted = Math.abs(_q.w) < 0.9945; // about 12 degrees: small bumps of a parked chassis do not matter on foot
    if (!s.pos.equals(e.pos) || s.yaw !== e.yaw || !s.scale.equals(e.scale) || (tilted ? !s.lq.equals(_q) : !!s._colTilt)) {
      s.pos.copy(e.pos); s.yaw = e.yaw; s.scale.copy(e.scale); s.lq.copy(_q); s._colTilt = tilted ? _q.toArray() : null;
      for (const c of s.cols) this.w.col.refresh(c);
    }
    for (const c of s.cols) {
      c.enabled = true;
      // still for a hero beside it (pushed out like by a wall, never pinned); carries a hero who stands on it
      if (spin !== null) { c.vel.set(s.vel.x, 0, s.vel.z); c.angVel = spin; } else { c.vel.set(0, 0, 0); c.angVel = 0; }
    }
    this.open_.push(s);
  }
  _aloft(e) { // hopping off in mid-air is a jump: leave the momentum alone (a hoverboard over a floor or a boat is not in the air)
    if (e.kb ? !e.kb.airborne : !e.body || e.body.grounded || e.body.water || e.wet) return false;
    if (e.gravityFrame) return true;
    const y = e.pos.y + 0.4; return !this.w.col.groundAt(e.pos.x, e.pos.z, y, 1.9) && !this.w.col.waterAt(e.pos, 0.5);
  }
  // hopping off: pick the nearest side with room and floor, then drift there while the hop is in the air
  _leave(s, p) {
    const e = s.ride, w = this.w;
    if (!(s.grace > 0) || p.state === 'launched' || p.controlLock > 0) return;
    if (this._aloft(e)) return;
    if (s.exit === undefined) {
      s.exit = null; const S = e.scale, r = (p.radius ?? 0.4) + 0.2, l = s.l, hx = s.half.x * S.x + r, hz = s.half.z * S.z + r;
      const opts = [[1, 0, hx - l.x], [-1, 0, hx + l.x], [0, -1, hz + l.z], [0, 1, hz - l.z]].sort((a, b) => a[2] - b[2]);
      const col = p.gravityFrame ? null : w.col; let spare = null;
      for (const [x, z, d] of opts) {
        const dir = new THREE.Vector3(x, 0, z).applyQuaternion(s.q), at = _w.copy(p.pos).addScaledVector(dir, d), o = { dir, d };
        if (!col) { s.exit = o; break; }
        at.y = Math.max(at.y, e.pos.y + 0.3);
        let free = true, floor = true;
        try { free = col.canStand(at, p.radius ?? 0.4, p.height ?? 1.6); floor = !!col.groundAt(at.x, at.z, at.y + 0.5, 5); } catch (err) { /* keep the side */ }
        if (free && floor) { s.exit = o; break; }
        if (free && !spare) spare = o;
      }
      s.exit ||= spare;
    }
    if (s.exit) p.addExternalVelocity?.(_w.copy(s.exit.dir).multiplyScalar(Math.min(8, Math.max(2.5, s.exit.d / 0.35))));
  }
  // E beside a long or wide ride: its middle is out of the usual reach now that the hero cannot stand inside it
  _board(s, p, input) {
    const e = s.ride, st = p.state;
    if (p.mountCooldown > 0 || p.controlLock > 0 || p.isClimbing || st === 'pound' || st === 'ledge' || st === 'climb' || p.held || this.w.ctx.paused) return;
    const reach = 1.8 * p.scale + 0.2;
    const near = (q) => Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < reach && Math.abs(q.pos.y - p.pos.y) < 2.5;
    if (near(e) || this.w.entitiesInRadius(p.pos, 2.5 * p.scale, (q) => q.mountable && q.alive !== false && near(q)).length) return; // the usual path
    if (p.mount(e)) { input.action.pressed = false; this.close(p); this.mounted = p.mounted; }
  }
  // after the hero's step
  close(p) {
    if (!this.open_.length) return;
    for (const s of this.open_) for (const c of s.cols) c.enabled = false;
    this.open_.length = 0;
    if (this.stood) { p.invincibleCrush = this.noCrush; this.stood = null; }
  }
  // does this contact bounce him off a ride?
  _springs(p, k, e, s) {
    if (k.kind !== 'ground' || isStand(e) || e.part?.props?.rideBouncy === false) return false;
    if (!s && (!e.isVehicle || e.state && e.state !== 'idle')) return false; // a moving rail cart is a platform
    return poundNow(p) || !!p.body.landed && p.body.landingSpeed > 3.5;
  }
  // asked by the hero as he touches down: a ride is about to bounce him, so he does not land on it (no dust, thud or pound shock)
  catches(p) {
    if (this.w.borrow?.host) return false;
    return !!p.body.contacts?.some((k) => { const o = k.collider?.owner, s = o instanceof Shell ? o : null, e = s ? s.ride : isRide(o) ? o : null; return !!e && this._springs(p, k, e, s); });
  }
  // the hero touched a collider this substep. Returns true when it belonged to a ride's hitbox (nothing else to route).
  contact(p, k, c) {
    const o = c.owner, s = o instanceof Shell ? o : null, e = s ? s.ride : isRide(o) ? o : null;
    if (!e) return false;
    if (isStand(e)) { if (k.kind === 'side') e.pushedBy?.(p, k.normal); return true; }
    if (!this._springs(p, k, e, s)) return !!s;
    const own = (e.isRival || e.solidBody) && e.isActor && typeof e.onPlayerContact === 'function';
    const local = localPoint(e, p.pos), pound = poundNow(p);
    const n0 = p._stompN | 0; let handled = false;
    if (own) { e._stompGrace = this.w.ctx.time + 0.2; try { e.onPlayerContact(p, { kind: 'stomp', normal: UP, collider: null, entity: e }, this.w.ctx); } catch (err) { console.error(err); } }
    if ((p._stompN | 0) === n0) handled = bounceOn(p, e, RIDE_BOUNCE, local).handled;
    else handled = tell(p, e, pound, local).handled; // a race rival bounces the hero itself, then spins out
    if (!handled) {
      let r = this.reactions.get(e); if (!r) this.reactions.set(e, r = new Reaction(e));
      r.hit(local, this.shells.get(e)?.half || { x: 0.8, z: 1.2 }, pound);
    }
    try { this.w.ctx.audio.play('bounce', { pos: e.pos, pitch: pound ? 0.75 : 1 }); } catch (err) { /* */ }
    return !!s;
  }
  frame(dt) { for (const r of this.reactions.values()) if (r.on) r.apply(dt); }
}
