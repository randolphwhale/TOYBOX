// Punching Bag: takes every hit there is, for ever. A light one bends the bag, a strong one rocks the whole thing over on its round
// base, and it always comes back up. It never breaks, never moves from its place and never hurts anyone.
// The model is src/successor/models/pieces/punching_bag.js: joint `rock` turns everything about the floor, `bag` bends the bag on its base.
import { Entity } from '../play/Entity.js';
import { installHitDispatch } from '../play/Actor.js';
import { cyl } from '../collision/shapes.js';
import { template } from '../gfx/modelTemplate.js';
import { pickedColour } from '../gfx/paletteShades.js';
import model, { COLOURS, rockTo, bendTo } from '../successor/models/pieces/punching_bag.js';
import * as THREE from 'three';

const H = 1.52, R = 0.42, HARD = new Set(['pound', 'explosion', 'star', 'shell', 'crush', 'dive', 'head']);
const ROCK = { k: 34, c: 3, most: 0.68 }, BEND = { k: 230, c: 8.5, most: 0.42 }; // springs: stiffness, damping, furthest lean (radians)
export const BAG_PALETTE = [['bag', 'Bag'], ['tape', 'Tape'], ['base', 'Base']].map(([key, label]) => ({ key, label, design: COLOURS[key] }));
export function punchingBagMesh(part) {
  const own = part.props?.$look?.palette || {}, c = {}; for (const { key } of BAG_PALETTE) c[key] = own[key] ? pickedColour(own[key]) : COLOURS[key];
  return template(['punching_bag', ...Object.values(c)].join(), () => { const g = model.build(c); g.userData = {}; return g; }).clone(); // its builder in userData can't be cloned
}
const _d = new THREE.Vector3();
class Lean { // a tilt toward any side that swings back
  constructor(o) { Object.assign(this, o); this.x = this.z = this.vx = this.vz = 0; }
  push(dx, dz, v) { this.vx += dx * v; this.vz += dz * v; const l = Math.hypot(this.vx, this.vz), top = this.most * Math.sqrt(this.k); if (l > top) { this.vx *= top / l; this.vz *= top / l; } }
  step(dt) {
    this.vx += (-this.k * this.x - this.c * this.vx) * dt; this.vz += (-this.k * this.z - this.c * this.vz) * dt; this.x += this.vx * dt; this.z += this.vz * dt;
    const l = Math.hypot(this.x, this.z); if (l > this.most) { this.x *= this.most / l; this.z *= this.most / l; }
    if (l < 1e-3 && Math.hypot(this.vx, this.vz) < 1e-2) this.x = this.z = this.vx = this.vz = 0;
    return l;
  }
}
export class PunchingBag extends Entity {
  constructor(part, ctx) {
    super(part, ctx); const s = this.scale.x;
    // for the hero's attacks it is a body like a foe's; nothing else treats it as one
    this.isActor = true; this.punchable = true; this.heavy = true; this.noContact = this.noSeparate = true; this.friendly = false; this.team = null; this.dead = false; this.hp = Infinity;
    this.body = { pos: this.pos, vel: new THREE.Vector3(), radius: R * s, height: H * s, grounded: true, owner: this };
    this.rock = this.object3D.getObjectByName('rock'); this.bag = this.object3D.getObjectByName('bag');
    this.tilt = new Lean(ROCK); this.bend = new Lean(BEND); this.sq = 0; this.sqV = 0; this.wait = 0; this.stood = false; this.alwaysActive = false;
    installHitDispatch(this);
  }
  onHit(hit) {
    if (!hit || this.wait > 0) return false; this.wait = 0.06;
    const from = hit.from?.pos, top = hit.kind === 'stomp' || hit.kind === 'pound';
    if (hit.dir?.isVector3) _d.copy(hit.dir); else if (from) _d.copy(this.pos).sub(from); else _d.set(0, 0, 0);
    _d.y = 0; if (top || _d.lengthSq() < 1e-4) { if (from) _d.copy(this.pos).sub(from).setY(0); } if (_d.lengthSq() < 1e-4) _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); _d.normalize();
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), x = _d.x * c - _d.z * s, z = _d.x * s + _d.z * c; // the blow in the bag's own directions
    const might = Math.min(1, (((+hit.damage || 1) - 1) + Math.max(0, (hit.knock || 0) - 2) / 8 + (hit.trip ? 0.5 : 0) + (hit.launch > 6 ? 0.4 : 0) + (HARD.has(hit.kind) ? 1.2 : 0)) / 2.4);
    this.bend.push(x, z, 2.6 + 3.2 * might); this.tilt.push(x, z, 0.35 + 3.6 * might); this.sqV += 1.6 + 2.4 * might;
    const at = _d.clone().multiplyScalar(-0.35 * this.scale.x).add(this.pos).setY(this.pos.y + (hit.trip ? 0.35 : 0.85) * this.scale.y);
    try { this.ctx.particles?.burst('dust', at, { count: 3 + Math.round(5 * might), speed: 1.4 + might }); this.ctx.audio?.play('thump', { pos: this.pos, pitch: 1.35 - 0.35 * might, volume: 0.45 + 0.4 * might }); } catch (e) {}
    return true;
  }
  onPlayerContact(player, contact) { // landing on top presses it down a little
    if (contact?.kind !== 'ground') return; if (!this.stood) this.sqV += 1.2; this.stood = 0.1;
  }
  update(dt) {
    if (this.wait > 0) this.wait -= dt; if (this.stood > 0 && (this.stood -= dt) <= 0) this.stood = 0;
    this.sqV += (-this.sq * 520 - this.sqV * 17) * dt; this.sq += this.sqV * dt;
    const a = this.tilt.step(dt), b = this.bend.step(dt); if (!this.rock || !this.bag) return;
    rockTo(this.rock, a, this.tilt.x, this.tilt.z || (a ? 0 : -1)); bendTo(this.bag, b, this.bend.x, this.bend.z || (b ? 0 : -1));
    const q = Math.max(-0.12, Math.min(0.16, this.sq)); this.bag.scale.set(1 + q * 0.5, 1 - q, 1 + q * 0.5);
  }
}
export default [{
  id: 'punching_bag', category: 'items', inside: false, label: 'Punching Bag', description: 'Takes every hit there is and always rocks upright again. For trying out punches and kicks',
  size: [1.06, H, 1.06], scaleMode: 'uniform', tags: ['training', 'dummy', 'target', 'practice', 'boxing', 'fight'], palette: BAG_PALETTE, props: {},
  buildMesh: punchingBagMesh, colliders: () => [cyl(0.5, 0.36), cyl(0.4, H - 0.36, [0, 0.36, 0])],
  create: (part, ctx) => new PunchingBag(part, ctx),
}];
