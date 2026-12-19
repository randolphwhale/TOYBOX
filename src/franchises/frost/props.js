// frost props (defineProp + a growing PhysProp subclass): THE SNOWBALL (signature mechanic: roll it across snow and it grows;
// big ones hit harder, can't be carried, and settle into a solid packed-snow platform; fire melts them; three stacked on a
// Golem Plinth wake a snow golem), plus curling stone, festival present, ice cube crate, pinecone, packed snow platform.
import * as THREE from 'three';
import { defineProp, getProp } from '../../systems/api.js';
import { PhysProp } from '../../systems/props.js';
import { Mech, num, bool, despawn } from '../../parts/mech_util.js';
import { cyl } from '../../collision/shapes.js';
import { T, C, ball, glowM, iceM } from './models.js';

const _v = new THREE.Vector3();
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };

// ------------------------------------------------------------------ growing snowball
class GrowBall extends PhysProp {
  constructor(part, ctx, rec) {
    const r0 = Math.max(0.2, Math.min(1.4, num(part, 'size', rec.radius)));
    const mine = { ...rec, hit: { ...rec.hit }, radius: r0, height: r0 * 2 };
    super(part, ctx, mine);
    this.isSnowball = true; this.r = r0; this.r0 = rec.radius; this.maxR = Math.max(r0, num(part, 'max', 1.3)); this.packs = bool(part, 'pack', true); this.stillT = 0; this.trailT = 0;
    this.applySize();
  }
  applySize() {
    const r = this.r, s = r / this.r0;
    this.rec.radius = r; this.rec.height = r * 2; this.body.radius = r; this.body.height = r * 2; this.body.stepHeight = Math.min(0.3, r * 0.5);
    this.mass = Math.min(8, 0.4 + r * r * r * 5); this.carryable = r < 0.62 && this.rec.carry !== 'none'; this.rec.hit.damage = 1 + Math.floor(r * 2.2);
    if (this.spinNode) { this.spinNode.position.y = r; this.spinNode.scale.setScalar(s); }
  }
  grow(dr) { const r = Math.max(0.15, Math.min(this.maxR, this.r + dr)); if (Math.abs(r - this.r) < 1e-4) return; this.r = r; this.applySize(); }
  update(dt, ctx = this.ctx) {
    super.update(dt, ctx);
    if (this._goneT > 0 || this.carriedBy || this.alive === false) return;
    const b = this.body, h = Math.hypot(b.vel.x, b.vel.z);
    const flags = b.grounded ? b.groundCollider?.flags : null;
    if (b.grounded && h > 0.8 && !(flags && (flags.ice || flags.water))) {
      this.grow(h * dt * 0.05);
      if ((this.trailT -= dt) <= 0) { this.trailT = 0.12; fx(ctx, 'snowpuff', _v.set(this.pos.x, this.pos.y + 0.05, this.pos.z), { count: 1, size: 0.6 + this.r }); }
    }
    // big and resting: pack into a solid snow platform
    if (this.packs && this.r >= 0.85 && b.grounded && h < 0.2) { this.stillT += dt; if (this.stillT > 1.4) this.pack(ctx); } else this.stillT = 0;
  }
  pack(ctx) {
    const s = this.r / 0.5;
    try { ctx.spawn?.('frost_packed_snow', { pos: [this.pos.x, this.pos.y, this.pos.z], scale: [s, s, s] }); } catch (e) { console.error(e); return; }
    fx(ctx, 'snowpuff', this.pos.clone().setY(this.pos.y + this.r), { count: 14 }); sfx(ctx, 'stomp', this.pos, { pitch: 0.7 });
    despawn(ctx, this);
  }
  onHit(hit, ctx = this.ctx) {
    if (hit && (hit.kind === 'fire' || hit.element === 'fire' || hit.element === 'sun')) {
      this.grow(-0.2); fx(ctx, 'steam', this.pos.clone().setY(this.pos.y + this.r), { count: 6 }); sfx(ctx, 'fire', this.pos, { pitch: 1.6, volume: 0.5 });
      if (this.r <= 0.18) despawn(ctx, this);
      return true;
    }
    return super.onHit(hit, ctx);
  }
}
const snowballMesh = (r) => (kit) => {
  const spin = kit.group(); spin.name = 'spin'; spin.position.y = r;
  spin.add(ball(kit, r, C.snow)); for (let i = 0; i < 5; i++) { const lump = ball(kit, r * 0.28, C.snowShade); const a = i * 1.26; lump.position.set(Math.cos(a) * r * 0.8, Math.sin(a * 1.7) * r * 0.45, Math.sin(a) * r * 0.8); spin.add(lump); }
  return kit.group(spin);
};
export const snowballRec = defineProp({ id: 'frost_snowball', franchise: 'frost', label: 'Rolling Snowball', radius: 0.35, mass: 0.6, bounce: 0.15, shape: 'ball', kickable: true, carry: 'overhead', throwSpeed: 15, hit: { kind: 'ice', damage: 1 }, category: 'items',
  tags: ['snowball', 'snow', 'grows', 'signature'], description: 'SIGNATURE: kick or push it across snow and it GROWS. Big snowballs hit harder, settle into solid platforms, and three on a Golem Plinth make a snow golem. Fire melts it.',
  buildMesh: snowballMesh(0.35) });
if (snowballRec) { snowballRec.props = { size: { type: 'number', label: 'Start size (m)', default: 0.35, min: 0.2, max: 1.4, step: 0.05 }, max: { type: 'number', label: 'Max size (m)', default: 1.3, min: 0.3, max: 1.6, step: 0.1 }, pack: { type: 'bool', label: 'Packs into a platform', default: true } };
  snowballRec.create = (part, ctx) => new GrowBall(part, ctx, getProp('frost_snowball')); }
export const giantSnowball = defineProp({ id: 'frost_giant_snowball', franchise: 'frost', label: 'Giant Snowball', radius: 1.0, mass: 6, bounce: 0.1, shape: 'ball', kickable: true, carry: 'none', hit: { kind: 'blunt', damage: 3 }, category: 'items',
  tags: ['snowball', 'snow', 'heavy', 'boulder'], description: 'A huge snowball: shove it down slopes to bowl over enemies (dive into it for a power kick)', buildMesh: snowballMesh(1.0) });
if (giantSnowball) { giantSnowball.props = { size: { type: 'number', label: 'Start size (m)', default: 1.0, min: 0.6, max: 1.6, step: 0.1 }, max: { type: 'number', label: 'Max size (m)', default: 1.6, min: 0.6, max: 1.6, step: 0.1 }, pack: { type: 'bool', label: 'Packs into a platform', default: false } };
  giantSnowball.create = (part, ctx) => new GrowBall(part, ctx, getProp('frost_giant_snowball')); }

export const curlingStone = defineProp({ id: 'frost_curling_stone', franchise: 'frost', label: 'Festival Curling Stone', radius: 0.4, height: 0.4, mass: 2.5, bounce: 0.3, shape: 'box', roll: false, kickable: true, carry: 'hand', hit: { kind: 'blunt', damage: 2 }, category: 'sports',
  tags: ['curling', 'sport', 'ice', 'slide'], description: 'Granite curling stone: glides for ages on ice. Kick it into targets!',
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.4; const g = kit.group(); g.position.y = -0.4; spin.add(g); const s = kit.cyl(0.4, 0.4, 0.3, C.rock, 18); g.add(s); const band = kit.cyl(0.405, 0.405, 0.08, C.wool, 18); band.position.y = 0.11; g.add(band); const h = kit.torus(0.12, 0.04, C.wool); h.rotation.x = 0; h.position.y = 0.3; g.add(h); return kit.group(spin); } });
export const presentBox = defineProp({ id: 'frost_festival_present', franchise: 'frost', label: 'Festival Present', radius: 0.35, mass: 0.8, bounce: 0.3, shape: 'box', kickable: true, carry: 'overhead', category: 'items',
  tags: ['present', 'gift', 'festival', 'deliver'], description: 'Wrapped festival gift: carry it to someone who wants it',
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.35; const g = kit.group(); g.position.y = -0.35; spin.add(g); g.add(kit.roundedBox(0.7, 0.7, 0.7, 0.05, C.aurora)); for (const ry of [0, Math.PI / 2]) { const r = kit.box(0.72, 0.72, 0.12, C.wool); r.rotation.y = ry; g.add(r); } for (const sx of [-1, 1]) { const bow = kit.torus(0.1, 0.035, C.wool); bow.rotation.z = sx * 0.8; bow.position.set(sx * 0.08, 0.68, 0); g.add(bow); } return kit.group(spin); } });
export const iceCubeCrate = defineProp({ id: 'frost_ice_cube', franchise: 'frost', label: 'Ice Cube', radius: 0.45, mass: 2, bounce: 0.1, shape: 'box', roll: false, kickable: true, carry: 'overhead', category: 'items',
  tags: ['ice', 'crate', 'block', 'slide', 'push'], description: 'Slippery cube of ice: push it across the pond, stack it, stand on it. Fire melts it.',
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.45; const c = kit.roundedBox(0.9, 0.9, 0.9, 0.1, iceM(kit, C.ice, 0.8)); c.position.y = -0.45; spin.add(c); const fl = kit.star(0.18, 0.04, C.snow); fl.position.set(0, -0.2, 0.46); spin.add(fl); return kit.group(spin); },
  onImpact: () => {} });
export const pinecone = defineProp({ id: 'frost_pinecone', franchise: 'frost', label: 'Pinecone', radius: 0.18, mass: 0.3, bounce: 0.5, shape: 'oval', kickable: true, carry: 'hand', throwSpeed: 18, category: 'items',
  tags: ['pinecone', 'throw', 'nature'], description: 'A handy pinecone to throw at things (or feed to a yak)', color: C.wood,
  buildMesh: (kit) => { // rings of overlapping scales round a tapering core, blunt end down
    const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.2; const g = kit.group(); g.position.y = -0.2; spin.add(g); g.add(kit.cyl(0.05, 0.1, 0.38, 0x6b4426, 8));
    for (let i = 0; i < 6; i++) { const t = i / 5; const r = 0.15 - 0.1 * t; const ring = kit.cone(r, 0.1, C.wood, 8); ring.rotation.x = Math.PI; ring.position.y = 0.06 + i * 0.058 + 0.1; ring.rotation.y = i * 0.4; g.add(ring); }
    return kit.group(spin); } });

// ------------------------------------------------------------------ packed snow platform (made by big snowballs)
class PackedSnow extends Mech {
  constructor(part, ctx) { super(part, ctx); this.melt = 0; }
  onHit(hit, ctx = this.ctx) {
    if (hit && (hit.kind === 'fire' || hit.element === 'fire' || hit.element === 'sun')) { this.melt++; this.burst('steam', this.world(0, 1, 0), { count: 8 }); this.sfx('fire', { pitch: 1.5, volume: 0.5 }); this.visScale.y = Math.max(0.3, 1 - this.melt * 0.25); if (this.melt >= 3) despawn(ctx, this); return true; }
    if (hit && (hit.kind === 'pound' || hit.kind === 'explosion')) { this.burst('snowpuff', this.world(0, 0.5, 0), { count: 14 }); try { ctx.spawn?.('frost_snowball', { pos: [this.pos.x, this.pos.y + 0.3, this.pos.z], props: { size: 0.5, pack: false } }); } catch (e) {} despawn(ctx, this); return true; }
    return false;
  }
}
export const packedSnow = { id: 'frost_packed_snow', category: 'land', label: 'Packed Snowball', description: 'A giant snowball packed solid: stand on it! Ground-pound it to break it loose, fire melts it.', size: [1, 1, 1], scaleMode: 'uniform', tier: 0,
  tags: ['snow', 'platform', 'snowball', 'frost'], props: {},
  buildMesh: (part, kit) => { const g = kit.group(); const b = ball(kit, 0.5, C.snow); b.position.y = 0.48; g.add(b); const flat = kit.cyl(0.36, 0.36, 0.06, C.snowShade, 14); flat.position.y = 0.92; g.add(flat); for (let i = 0; i < 4; i++) { const l = ball(kit, 0.13, C.snowShade); const a = i * 1.6; l.position.set(Math.cos(a) * 0.4, 0.4 + (i % 2) * 0.2, Math.sin(a) * 0.4); g.add(l); } return g; },
  colliders: () => [cyl(0.44, 0.96)], create: (part, ctx) => new PackedSnow(part, ctx) };

export const PROPS = [snowballRec, giantSnowball, curlingStone, presentBox, iceCubeCrate, pinecone, packedSnow].filter(Boolean);
