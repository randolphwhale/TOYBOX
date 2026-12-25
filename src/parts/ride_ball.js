// The Rollabout: a big clear ball that Lad gets into and rolls by running (model: successor/models/pieces/_ride_ball.js).
// It goes any way the stick points, keeps rolling when he stops, picks up speed downhill, bounces off walls and floats.
import * as THREE from 'three';
import { clamp, damp, approach, wrapAngle, angleApproach } from '../core/math.js';
import { V3, num, bool } from './mech_util.js';
import { Vehicle } from './vehicles.js';
import { touches } from '../play/contactShape.js';
import { rideBodyFields } from '../play/bouncy.js';
import { template } from '../gfx/modelTemplate.js';
import { pickedColour } from '../gfx/paletteShades.js';
import { shared, GRADE_GLSL } from '../gfx/materials.js';
import { ball, COLOURS, R, FLOOR, VERT, FRAG } from '../successor/models/pieces/_ride_ball.js';

// ---------- the model
export const BALL_PALETTE = [{ key: 'tread', label: 'Treads', design: COLOURS.tread }, { key: 'panel', label: 'Panels', design: COLOURS.panel }, { key: 'latch', label: 'Latches', design: COLOURS.latch }];
let glass; // the approved glass, which also goes dark at night and follows the sky's colours like everything else in the level
const gameGlass = () => glass ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: VERT, uniforms: { uGrade: shared.grade, uNight: shared.night },
  fragmentShader: 'uniform vec4 uGrade; uniform float uNight;\n' + FRAG.replace('gl_FragColor = vec4(acc.rgb / acc.a, 1.0);', `vec3 outgoingLight = acc.rgb / acc.a, totalEmissiveRadiance = vec3(0.0); ${GRADE_GLSL} gl_FragColor = vec4(outgoingLight, 1.0);`) });
function ballMesh(part) {
  const look = part.props?.$look?.palette || {}, c = Object.fromEntries(BALL_PALETTE.map((s) => [s.key, pickedColour(look[s.key]) || s.design]));
  const t = template(['ride_ball', ...Object.values(c)].join(), () => { const g = ball(c).bake(); g.userData = {}; return g; });
  t.traverse((o) => { if (o.isMesh && /^(window|dome)/.test(o.name)) o.material = gameGlass(); });
  const g = new THREE.Group(); g.add(t.clone()); return g;
}

// ---------- the ride
const GRAV = 40, IN = 0.42, DOOR = 1.75, DRAFT = 0.5; // DRAFT: how deep it sits in water
const _f = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector3();
// solid like a ball: rings of boxes, narrower towards the top and the bottom
const LAYERS = [0.02, 0.22, 0.6, 1.15, 1.62, 2.12, 2.46, 2.64, 2 * R + 0.04];
const BOXES = LAYERS.slice(1).flatMap((y1, i) => { const y0 = LAYERS[i], o = R + 0.05, at = (y) => Math.sqrt(Math.max(0.05, o * o - (y - R) ** 2)), r = (at(y0) + at(y1)) / 2; return [[0.94, 0.42], [0.42, 0.94], [0.72, 0.72]].map(([x, z]) => ({ x0: -r * x, x1: r * x, z0: -r * z, z1: r * z, y0, y1 })); });
class RideBall extends Vehicle {
  constructor(part, ctx) {
    super(part, ctx, { seat: [0, FLOOR, 0], radius: 1.15, height: 2 * R, step: 0.35, usesJump: true });
    this.max = num(part, 'speed', 11); this.acceleration = clamp(num(part, 'acceleration', 15), 4, 40); this.jump = clamp(num(part, 'jumpHeight', 1.8), 0, 6);
    this.downhill = bool(part, 'downhill', true); this.protectsPlayer = bool(part, 'protects', true); this.riderPose = 'run'; this.exitHop = 6; this.rideBoxes = BOXES; this.noGarage = true; this.bubbleY = 2 * R + 0.35;
    this.axle = this.yaw; this.turned = 0; this.sq = 0; this.sv = 0; this.lift = 0; this.rise = 0; this.enter = null; this.back = 0; this.dt = 0; this.doorL = this.doorR = 0; this.shut = 0; this.airT = 0; this._spd = 0; this.hitCd = 0; this.tone = 0; this.splashT = 0; this.bumped = new Map();
    const at = (n) => this.object3D.getObjectByName(n); this.J = { squash: at('squash'), roll: at('roll'), doorL: at('doorL'), doorR: at('doorR') };
  }
  get riderAir() { return !!this.enter && this.enter.t < IN - 0.06 || this.airT > 0.09; }
  rideHint() { return [['crouch', 'brake'], ...(this.jump > 0 ? [['jump', 'jump']] : []), ['action', 'hop out']]; }
  // He hops in through the door on his side: the ball turns that door to him first
  onMount(p) {
    this.rider = p; this.shut = 0; const x = p.pos.x - this.pos.x, y = p.pos.y - this.pos.y, z = p.pos.z - this.pos.z, near = Math.hypot(x, z) < 0.5; let a = near ? this.axle : Math.atan2(-z, x), side = 1;
    if (Math.cos(a - this.axle) < 0) { a = wrapAngle(a + Math.PI); side = -1; }
    this.enter = { t: 0, x, y, z, side, axle: a, dx: Math.cos(a) * side, dz: -Math.sin(a) * side }; this.yaw = Math.atan2(-this.enter.dx, -this.enter.dz);
    this.sfx('whoosh', { pitch: 1.3, volume: 0.6 });
  }
  onDismount(p) {
    this.rider = null; this.inp = null; this.enter = null; this.yaw = this.axle; this.shut = 0.5; this.sv -= 1.2; // World slides him out to the ball's side, which is where the doors are
    this.sfx('whoosh', { pitch: 1.1, volume: 0.6 }); p.yaw = this.axle + Math.PI / 2;
  }
  onRiderHurt(n, o = {}) { // the ball takes the knock for him
    if (this.t < this.hitCd) return; this.hitCd = this.t + 0.6; const b = this.body, from = o.from;
    if (from && Number.isFinite(from.x)) { const x = this.pos.x - from.x, z = this.pos.z - from.z, l = Math.hypot(x, z) || 1; b.vel.x += x / l * 7; b.vel.z += z / l * 7; }
    b.vel.y = Math.max(b.vel.y, 5); this.sv -= 2.5; this.sfx('kick', { pitch: 1.2 }); this.burst('star', this.world(0, R, 0), { count: 5 });
  }
  onBounced({ pound }) { this.sv -= pound ? 5.5 : 3; return true; } // Lad landed on it from outside: it squashes and wobbles back
  seatRider() {
    if (!this.ridden) return; const p = this.player, e = this.enter; p.pos.set(this.pos.x, this.pos.y + FLOOR + Math.min(0.1, this.lift) + this.rise, this.pos.z);
    this.back = damp(this.back, !e && p.loadout?.carry?.item ? 0.3 : 0, 0.08, this.dt); // with his arms full he runs further back, or the load would stick out through the glass
    if (this.back > 0.001) { p.pos.x -= Math.sin(this.yaw) * this.back; p.pos.z -= Math.cos(this.yaw) * this.back; p.pos.y += R - Math.sqrt(R * R - this.back * this.back); }
    if (e) { // a curve from where he stood, by way of the open door
      const k = clamp((e.t - 0.06) / (IN - 0.12), 0, 1), q = 1 - k, top = Math.max(e.y, 0.35) + 0.45;
      p.pos.set(this.pos.x + q * q * e.x + 2 * q * k * e.dx * 1.15, this.pos.y + q * q * e.y + 2 * q * k * top + k * k * FLOOR, this.pos.z + q * q * e.z + 2 * q * k * e.dz * 1.15);
    }
    p.vel?.copy(this.body.vel); p.yaw = this.yaw;
  }
  // the way the stick points, seen from the camera, as the hero's own steps
  wish(inp) {
    const m = inp?.move; if (!m) return _w.set(0, 0, 0); const lane = this.ctx.kits?.view?.rideLane?.(this), mag = Math.min(1, Math.hypot(m.x || 0, m.z || 0));
    if (lane) return Math.abs(m.x) < 0.2 ? _w.set(0, 0, 0) : _w.set(Math.sin(lane.a), 0, Math.cos(lane.a)).multiplyScalar(clamp(m.x * 1.42, -1, 1));
    if (mag < 0.1) return _w.set(0, 0, 0); const cam = this.ctx.camera, y = (Number.isFinite(cam?.inputYaw) ? cam.inputYaw : cam?.yaw) ?? this.yaw, fx = Math.sin(y), fz = Math.cos(y);
    return _w.set(-fz * m.x + fx * m.z, 0, fx * m.x + fz * m.z).normalize().multiplyScalar(mag);
  }
  water() { try { const w = this.ctx.world?.waterAt?.(_c.set(this.pos.x, this.pos.y + 0.2, this.pos.z)); return w && Number.isFinite(w.surfaceY) ? w : null; } catch (e) { return null; } }
  step(dt) {
    this.dt = dt; const b = this.body, v = b.vel, e = this.enter, inp = e ? null : this.input(), w = this.wish(inp), mag = w.length(), g = b.grounded, n = g ? b.groundNormal : null, flags = g ? b.groundCollider?.flags : null, wet = this.water(), deep = wet ? wet.surfaceY - this.pos.y : 0;
    if (e) { e.t += dt; if (e.t >= IN) { this.enter = null; this.shut = 0.12; this.sv -= 1.6; this.sfx('land', { pitch: 1.3, volume: 0.5 }); } }
    if (this.spd > this._spd + 0.5) { const s = Math.hypot(v.x, v.z), x = s > 0.5 ? v.x / s : Math.sin(this.yaw), z = s > 0.5 ? v.z / s : Math.cos(this.yaw); v.x = x * this.spd; v.z = z * this.spd; } // a speed pad
    // ---- rolling
    const grip = (flags?.kartGrip === 'ice' || flags?.makerFloor === 'ice' || flags?.ice ? 0.3 : 1) * (g ? 1 : deep > 0 ? 0.5 : 0.4), top = this.max * (deep > 0 ? 0.6 : 1), s0 = Math.hypot(v.x, v.z), along = mag > 0 ? (v.x * w.x + v.z * w.z) / mag : 0;
    if (mag > 0) {
      const a = this.acceleration * grip * (along < 0 ? 1.9 : 1), sx = v.x - w.x / mag * along, sz = v.z - w.z / mag * along, side = Math.hypot(sx, sz), cut = Math.min(side, a * 1.1 * dt); // sideways drift dies away, so it can be steered
      if (side > 1e-4) { v.x -= sx / side * cut; v.z -= sz / side * cut; }
      const go = along < top * mag ? Math.min(a * dt, top * mag - along) : -Math.min(4 * dt, along - top * mag); v.x += w.x / mag * go; v.z += w.z / mag * go;
    } else if (s0 > 0) { const stop = Math.min(s0, (e ? 30 : !this.ridden ? 9 : this.downhill && n && n.y < 0.992 ? 1.4 : 4.5) * grip * dt); v.x -= v.x / s0 * stop; v.z -= v.z / s0 * stop; }
    if (inp?.crouch?.held && g) { const s = Math.hypot(v.x, v.z), stop = Math.min(s, 26 * grip * dt); if (s > 0) { v.x -= v.x / s * stop; v.z -= v.z / s * stop; } } // digging his heels in
    if (n && n.y < 0.995 && (this.ridden ? this.downhill && !e && !inp?.crouch?.held : n.y < 0.72)) { const k = GRAV * 0.38 * n.y * dt; if (this.ridden || s0 > 0.2 || n.y < 0.72) { v.x += n.x * k; v.z += n.z * k; } }
    { const s = Math.hypot(v.x, v.z), most = this.max * 1.7; if (s > most) { v.x *= most / s; v.z *= most / s; } }
    // ---- up and down
    if (inp?.jump?.pressed && this.jump > 0 && (g || this.airT < 0.08 || deep > 0 && deep < R)) { v.y = Math.sqrt(2 * GRAV * this.jump); this.airT = 1; b.grounded = false; this.sv += 1.6; this.sfx('jump', { pitch: 0.8 }); this.burst(deep > 0 ? 'splash' : 'dust', this.pos.clone(), { count: 6 }); }
    v.y -= GRAV * dt;
    if (deep > 0) { v.y += GRAV * clamp(deep / DRAFT, 0, 2.2) * dt; v.y *= Math.exp(-3.2 * dt); if (s0 > 3 && (this.splashT -= dt) <= 0) { this.splashT = 0.09; this.burst('splash', _c.set(this.pos.x, wet.surfaceY, this.pos.z).clone(), { count: 2, size: 0.5 }); } }
    const vx = v.x, vz = v.z, vy = v.y; if (flags?.makerFloor === 'moving belt' && b.groundCollider.conveyorWorld) { v.x += b.groundCollider.conveyorWorld[0]; v.z += b.groundCollider.conveyorWorld[1]; }
    const belt = v.x !== vx || v.z !== vz, x0 = this.pos.x, z0 = this.pos.z;
    this.move(dt); if (belt) { v.x = vx; v.z = vz; }
    // ---- walls send it back, the ground makes it bob
    const wall = b.wallNormal, hit = wall && (wall.x || wall.z) ? -(vx * wall.x + vz * wall.z) : 0;
    if (hit > 3.5) { v.x = vx + wall.x * hit * 1.5; v.z = vz + wall.z * hit * 1.5; this.sv -= Math.min(3.5, hit * 0.28); this.sfx('kick', { pitch: 0.8, volume: clamp(hit / 12, 0.3, 1) }); if (hit > 7) this.burst('star', _c.set(this.pos.x - wall.x * R, this.pos.y + R, this.pos.z - wall.z * R).clone(), { count: 4 }); }
    if (b.grounded) {
      if (b.groundCollider?.flags?.makerFloor === 'spring') { v.y = b.groundCollider.flags.bouncy; b.grounded = false; this.sv += 2; this.sfx('spring'); }
      else if (vy < 0) { if (!g && vy < -5) { this.sv += vy * 0.24; this.sfx('land', { pitch: 0.9, volume: clamp(-vy / 18, 0.3, 1) }); if (vy < -9) this.burst('dust', this.pos.clone(), { count: 7 }); if (vy < -11 && this.ridden) { v.y = Math.min(7, -vy * 0.32); b.grounded = false; } else v.y = 0; } else v.y = 0; }
    }
    this.airT = b.grounded || deep > 0 ? 0 : this.airT + dt;
    this.respawnCheck();
    // ---- which way it faces: Lad looks where he runs, the axle turns the short way, so the ball can also roll backwards
    const s = Math.hypot(v.x, v.z), heading = s > 0.5 ? Math.atan2(v.x, v.z) : null;
    if (e) { const k = 1 - Math.exp(-dt / 0.03); this.axle = wrapAngle(this.axle + wrapAngle(e.axle - this.axle) * k); this.turned -= wrapAngle(this.turned) * k; }
    else if (this.ridden) this.yaw = angleApproach(this.yaw, mag > 0.1 ? Math.atan2(w.x, w.z) : heading ?? this.yaw, 11 * dt);
    if (!e && heading !== null) { const off = wrapAngle(heading - this.axle), turn = Math.abs(off) > Math.PI / 2 ? wrapAngle(off + Math.PI) : off; this.axle = wrapAngle(this.axle + clamp(turn, -1, 1) * Math.min(1, dt * 9)); }
    if (!e) this.turned += ((this.pos.x - x0) * Math.sin(this.axle) + (this.pos.z - z0) * Math.cos(this.axle)) / (R * Math.max(0.6, b.grounded && b.groundNormal?.y || 1));
    this.setPose(this.pos, this.yaw); this.spd = this._spd = s; if (this.ridden && !e) this.bump(s, _f.set(v.x, 0, v.z).normalize()); this.show(dt, s); this.seatRider();
  }
  bump(s, dir) { // bowls enemies over
    if (s < 6) return; let list = []; try { list = this.ctx.world?.entitiesInRadius?.(this.pos, R + 0.6, (e) => e !== this && e.isActor && !e.dead) || []; } catch (e) { /* none near */ }
    for (const e of list) { if (e.dying || e.noContact || e.isAlly || !touches(this, e) || (this.bumped.get(e) || 0) > this.t) continue; this.bumped.set(e, this.t + 0.5);
      try { e.onHit?.({ kind: 'shell', from: this.pos.clone(), dir: dir.clone() }, this.ctx); } catch (err) { console.error(err); }
      this.sfx('kick'); this.sv -= 1.5; this.burst('star', e.pos?.clone?.() || this.pos.clone(), { count: 6 }); }
  }
  show(dt, s) {
    // rise: a ball on a slope touches it beside its lowest point, so it is drawn a little higher
    const J = this.J; if (!J.squash) return; const n = this.body.grounded ? this.body.groundNormal?.y ?? 1 : 1;
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) { const h = Math.min(1 / 120, left); this.sv += (-230 * this.sq - 9 * this.sv) * h; this.sq = clamp(this.sq + this.sv * h, -0.24, 0.12); }
    this.rise = damp(this.rise, clamp(R * (1 / Math.max(0.55, n) - 1), 0, 0.6), 0.06, dt); this.lift = this.airT > 0.05 ? approach(this.lift, 0.09, 0.6 * dt) : approach(this.lift, 0, 1.2 * dt);
    J.squash.position.y = this.rise; J.squash.scale.set(1 - this.sq * 0.5, 1 + this.sq, 1 - this.sq * 0.5); J.squash.rotation.y = this.axle - this.yaw; J.roll.rotation.x = this.turned;
    this.shut = Math.max(0, this.shut - dt); const e = this.enter, wantR = e ? (e.side > 0 ? 1 : 0) : this.shut > 0.2 ? 1 : 0, wantL = e ? (e.side < 0 ? 1 : 0) : this.shut > 0.2 ? 1 : 0;
    this.doorR = approach(this.doorR, wantR, dt / 0.11); this.doorL = approach(this.doorL, wantL, dt / 0.11); const swing = (k) => DOOR * k * k * (3 - 2 * k); J.doorR.rotation.z = swing(this.doorR); J.doorL.rotation.z = -swing(this.doorL);
    if (this.ridden && s > 2 && this.body.grounded && (this.tone -= dt * s) <= 0) { this.tone = 5; this.sfx('step', { pitch: 0.7, volume: 0.25 }); }
  }
}

const number = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, ...(tip ? { tip } : {}) });
export default [{
  id: 'ride_ball', category: 'vehicles', label: 'Rollabout', description: 'A clear ball to run inside. It rolls any way you point, speeds up downhill, bounces off walls and floats. Jump hops, crouch brakes.',
  size: [2.76, 2.76, 2.76], scaleMode: 'none', palette: BALL_PALETTE,
  props: { ...rideBodyFields(), speed: number('Top speed', 11, 4, 24, 0.5), acceleration: number('Acceleration', 15, 4, 40, 0.5), jumpHeight: number('Jump height (m)', 1.8, 0, 6, 0.1, '0 turns the jump off.'),
    downhill: { type: 'bool', label: 'Speeds up downhill', default: true }, protects: { type: 'bool', label: 'Protects the rider', default: true, tip: 'Hits knock the ball about and cost no hearts.' } },
  buildMesh: ballMesh, create: (part, ctx) => new RideBall(part, ctx),
}];
