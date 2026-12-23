// meadow Wave 4B mechanisms (franchises_A.md 1.4): the two pastoral signatures, THINGS THAT GROW and THINGS THAT BURROW, plus
// course machinery with one verb each. Signature (6): Beanstalk Seed, Burrow Hole, Bloom Platform, Dandelion Lift, Sprout Block,
// Sun Lens. Others: Windmill Wheel, Seed Pod Cannon, Honey Wall, Stepping Reed, Garden Sprinkler, Picnic Catapult, Beehive Gate,
// Turnstile Flower, Molehill Lift, Rain Barrel, Wishing Well, Bellflower Spring, Pollen Updraft.
// Water: anything that waters registers a source in liveSet(ctx, 'meadow_water') ({alive, waters(pos) -> bool}); rain always
// counts. waterAt(ctx, pos) is what Beanstalk Seeds and Sprout Blocks ask. Deterministic: timers from ctx.time / dt, no dice.
import * as THREE from 'three';
import { Mech, num, str, bool, chan, liveSet, getPlayer, toast } from '../../../parts/mech_util.js';
import { box, cyl, poly, ellipsoid, surface, oneWay, sensor, sensorCyl, climbVolume } from '../../../collision/shapes.js';
import { Entity } from '../../../play/Entity.js';
import { levelBpm } from '../../../systems/behaviors.js';
import { pushActor } from '../../../systems/hazards.js';
import { MW, TAU, clamp, mod, CN, CB, CS, CT, CH, at, flower, leafPad, mushroom, hedge, planks, mound, TAGS } from './common.js';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const M = (o) => ({ category: 'contraptions', scaleMode: 'none', franchise: 'meadow', tier: 1, props: {}, ...o, tags: TAGS('mechanism', ...(o.tags || [])) });
export function waterAt(ctx, pos) {
  if (ctx?.weather?.wet) return true;
  for (const s of liveSet(ctx, 'meadow_water')) { if (s.alive === false) continue; try { if (s.waters(pos)) return true; } catch (e) {} }
  return false;
}
const sig = (ctx, ch) => !!(ch && ctx.signals?.get?.(ch));
const setSig = (ctx, ch, on) => { if (ch) { try { ctx.signals?.set?.(ch, on); } catch (e) {} } };
const pulse = (ctx, ch) => { if (ch) { try { ctx.signals?.pulse?.(ch); } catch (e) {} } };
const fire = (ctx, id, payload) => { try { ctx.rules?.fire?.(id, payload); } catch (e) {} };
const nightNow = (ctx) => !!(ctx.clock?.isNight ?? (ctx.level?.settings?.sky === 'night'));
const crouching = (ctx, p) => !!(ctx?.input?.crouch?.held || p?.isPounding || /crouch|pound/i.test(p?.state || ''));
const near = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) < r && Math.abs(a.y - b.y) < r + 1.5;

// ================================================================== hidden moving pad (driven by a parent: windmill, well)
class Pad extends Entity { update() {} }
const PAD = M({ id: 'meadow_pad', label: 'Meadow Pad', hidden: true, description: 'A small platform moved by its machine (windmill gondola, well bucket).', size: [1.6, 0.4, 1.6], props: { look: CS('Look', ['gondola', 'bucket'], 'gondola', 'Model') },
  colliders: () => [box(1.6, 0.3, 1.6, [0, 0, 0])],
  buildMesh: (part, kit) => { const g = kit.group(); if (part.props?.look === 'bucket') { g.add(kit.cyl(0.8, 0.7, 0.3, MW.wood, 14)); for (const s of [0.05, 0.25]) g.add(at(kit.torus(0.76, 0.04, 0x8a8f99), 0, s - 0.76 - 0.04 + 0.04, 0, Math.PI / 2)); } else { g.add(kit.roundedBox(1.6, 0.3, 1.6, 0.08, MW.plank)); g.add(at(kit.box(1.62, 0.06, 0.1, MW.red), 0, 0.3, 0.75)); g.add(at(kit.box(1.62, 0.06, 0.1, MW.red), 0, 0.3, -0.75)); } return g; },
  create: (part, ctx) => new Pad(part, ctx) });
function spawnPad(ctx, look, pos) { try { return ctx.spawn?.('meadow_pad', { pos: [pos.x, pos.y, pos.z], rot: 0, yaw: 0, props: { look } }) || null; } catch (e) { return null; } }

// ================================================================== 1. Beanstalk Seed (sig)
class Beanstalk extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.H = clamp(num(part, 'height', 12), 3, 60); this.growT = Math.max(0.2, num(part, 'growTime', 4)); this.trigger = str(part, 'trigger', 'water', ['start', 'water', 'channel', 'seed']);
    this.ch = chan(part, 'channel', ''); this.wilt = Math.max(0, num(part, 'wilt', 0)); this.g = this.trigger === 'start' ? 0.001 : 0; this.growing = this.trigger === 'start'; this.grownFor = 0;
    this.stalk = this.object3D.getObjectByName('stalk'); this.leaves = this.object3D.getObjectByName('leaves'); this.apply();
  }
  onSignal(ch, on) { if (ch === this.ch && on && this.g < 1) { this.growing = true; } }
  onRuleAction(verb) { if (verb === 'grow' || verb === 'appear' || verb === 'toggle') { this.growing = true; return true; } if (verb === 'wilt') { this.growing = false; this.g = 0; this.apply(); return true; } return false; }
  step(dt) {
    if (!this.growing && this.g <= 0 && (this.trigger === 'water' ? waterAt(this.ctx, this.pos) : this.trigger === 'seed' ? this.seedNear() : this.trigger === 'channel' && sig(this.ctx, this.ch))) { this.growing = true; this.sfx('grow', { pitch: 0.8 }); this.burst('leaf', this.world(0, 0.5, 0), { count: 10, speed: 3 }); }
    if (this.growing && this.g < 1) { this.g = Math.min(1, this.g + dt / this.growT); if (this.g >= 1) { this.sfx('chime', { pitch: 1.2 }); fire(this.ctx, 'beanstalkGrown', { entity: this }); pulse(this.ctx, this.ch && this.ch + ':grown'); } this.apply(); }
    if (this.g >= 1 && this.wilt > 0) { this.grownFor += dt; if (this.grownFor > this.wilt) { this.g = 0; this.growing = false; this.grownFor = 0; this.sfx('pop', { pitch: 0.6 }); this.apply(); } }
  }
  seedNear() { for (const r of liveSet(this.ctx, 'meadow_seed')) { if (r.alive === false || !r.pos) continue; if (near(r.pos, this.pos, 1.6)) { r.plant?.(); return true; } } return false; }
  apply() {
    const k = this.g; if (this.stalk) { this.stalk.scale.set(1, Math.max(0.001, k), 1); this.stalk.visible = k > 0.002; }
    if (this.leaves) this.leaves.children.forEach((l) => { const y = l.userData.y; l.visible = k * this.H >= y; l.scale.setScalar(clamp((k * this.H - y) / 1.2, 0.01, 1)); });
    const n = this.colliderDescs.length; for (let i = 0; i < n; i++) this.setColEnabled(i, i === 0 ? k >= 1 : k * this.H >= this.colliderDescs[i].offset[1] + 0.4);
  }
}
const leafY = (H, every) => { const out = []; for (let y = every; y <= H - 0.5; y += every) out.push(y); return out; };
const beanstalk = M({ id: 'meadow_beanstalk_seed', label: 'Beanstalk Seed', size: [2.6, 12, 2.6], tags: ['beanstalk', 'grow', 'climb', 'pole', 'vine', 'water', 'signature'],
  description: 'A magic bean in a mound of soil. Water it (watering can, sprinkler, rain barrel, rain), switch its channel or let it grow at the start, and a climbable beanstalk shoots up with leaf platforms unfurling up its sides.',
  props: { height: CN('Height (m)', 12, 3, 60, 1, 'How tall the stalk grows'), growTime: CN('Grow time (s)', 4, 0.2, 30, 0.2, 'Seconds to full height'), leafEvery: CN('Leaf every (m)', 3, 1.5, 10, 0.5, 'Spacing of the leaf platforms (alternating sides)'),
    trigger: CS('Grows when', ['water', 'channel', 'start', 'seed'], 'water', 'Water: any watering nearby. Channel: its channel turns on. Start: grows as the level begins. Seed: a Golden Seed is brought to it'), channel: CH(), wilt: CN('Wilts after (s)', 0, 0, 120, 1, '0 = stays grown') },
  emits: ['beanstalkGrown'], accepts: ['grow', 'wilt', 'appear', 'toggle'],
  colliders: (part) => { const H = clamp(num(part, 'height', 12), 3, 60), every = Math.max(1.5, num(part, 'leafEvery', 3)); return [climbVolume('pole', 0.7, H, 0.7, [0, 0.3, 0]), ...leafY(H, every).map((y, i) => oneWay(1.6, 0.25, 1.4, [(i % 2 ? -1 : 1) * 1.05, y, 0]))]; },
  buildMesh: (part, kit) => {
    const H = clamp(num(part, 'height', 12), 3, 60), every = Math.max(1.5, num(part, 'leafEvery', 3)); const g = kit.group(); g.add(mound(kit, 1.2, 0.45));
    const stalk = kit.group(); stalk.name = 'stalk'; stalk.position.y = 0.3; const segs = Math.ceil(H / 2);
    for (let i = 0; i < segs; i++) { const s = kit.cyl(0.26, 0.32, H / segs + 0.02, i % 2 ? MW.stem : MW.leaf, 10); s.position.set(Math.sin(i * 1.3) * 0.06, (i * H) / segs, Math.cos(i * 1.3) * 0.06); stalk.add(s); }
    for (let y = 1; y < H; y += 1.6) { const t = kit.torus(0.3, 0.05, MW.deep); t.rotation.x = Math.PI / 2 + 0.3; t.position.y = y - 0.35; stalk.add(t); }
    const top = leafPad(kit, 0.6, MW.leaf); top.position.y = H - 0.2; stalk.add(top); g.add(stalk);
    const leaves = kit.group(); leaves.name = 'leaves'; leafY(H, every).forEach((y, i) => { const sx = i % 2 ? -1 : 1; const l = kit.group(); l.position.set(sx * 1.05, y + 0.3 - 0.12, 0); l.userData.y = y; const pad = leafPad(kit, 0.85, MW.leaf); pad.rotation.y = Math.PI / 2; l.add(pad); const vein = kit.box(1.4, 0.03, 0.05, MW.stem); vein.position.y = 0.12; l.add(vein); leaves.add(l); });
    g.add(leaves); return g; },
  create: (part, ctx) => new Beanstalk(part, ctx) });

// ================================================================== 2. Burrow Hole (sig)
class Burrow extends Mech {
  constructor(part, ctx) { super(part, ctx); this.pair = str(part, 'pair', 'A'); this.oneWayOut = bool(part, 'exitOnly', false); this.boost = num(part, 'exitBoost', 9); this.speed = Math.max(2, num(part, 'speed', 14)); this.hidden = bool(part, 'hidden', false); this.set = liveSet(ctx, 'meadow_burrow'); this.set.add(this); this.state = 'idle'; this.armed = true; this.msgT = 0; if (this.hidden) { this.object3D.visible = false; this.setCollidersEnabled(false); } }
  partner() { const L = [...this.set].filter((e) => e !== this && e.alive !== false && e.pair === this.pair && !e.inactive); if (!L.length) return null; L.sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos)); return L[0]; }
  revealed() { if (!this.hidden) return true; for (const s of liveSet(this.ctx, 'meadow_lantern')) if (s.alive !== false && s.pos && s.pos.distanceTo(this.pos) < 5) return true; return false; }
  step(dt) {
    const p = this.player; this.msgT -= dt; const vis = this.revealed(); if (this.object3D.visible !== vis) { this.object3D.visible = vis; this.setCollidersEnabled(vis); }
    const l = this.playerLocal(); const on = p && l && Math.hypot(l.x, l.z) < 0.9 && l.y > -0.3 && l.y < 1.2;
    if (!on) this.armed = true;
    if (this.state === 'idle' && on && this.armed && vis && !this.oneWayOut && !p.mounted && crouching(this.ctx, p)) {
      const dst = this.partner(); if (!dst) { if (this.msgT <= 0) { this.msgT = 3; toast(this.ctx, 'This burrow has no partner (pair ' + this.pair + ')'); } return; }
      this.state = 'dive'; this.t0 = this.t; this.dst = dst; this.sfx('dig', { pitch: 1.1 }); this.burst('dust', this.world(0, 0.2, 0), { count: 10, speed: 3 });
      try { p.hold('burrow', { hide: true, pos: this.world(0, -0.4, 0) }); } catch (e) {}
      this.travel = Math.max(0.35, this.pos.distanceTo(dst.pos) / this.speed);
    }
    if (this.state === 'dive' && p) {
      const k = clamp((this.t - this.t0) / this.travel, 0, 1); v1.copy(this.pos).lerp(this.dst.pos, k); v1.y = Math.min(this.pos.y, this.dst.pos.y) - 0.6; p.pos.copy(v1); p.vel?.set?.(0, 0, 0);
      if ((this._dfx = (this._dfx || 0) - 1) <= 0) { this._dfx = 6; this.burst('dust', v2.copy(v1).setY(v1.y + 0.7), { count: 2, speed: 1 }); }
      if (k >= 1) { const d = this.dst; this.state = 'idle'; this.armed = false; d.armed = false; try { p.release('burrow'); } catch (e) {} p.teleport([d.pos.x, d.pos.y + 0.4, d.pos.z], p.yaw); try { p.bounce(d.boost); } catch (e) {} d.sfx('pop', { pitch: 0.9 }); d.burst('dust', d.world(0, 0.3, 0), { count: 14, speed: 4 }); fire(this.ctx, 'burrowed', { entity: d, from: this }); }
    }
  }
  dispose() { this.set.delete(this); try { if (this.state === 'dive') this.ctx.player?.release?.('burrow'); } catch (e) {} }
}
const burrow = M({ id: 'meadow_burrow_hole', label: 'Burrow Hole', size: [2.2, 0.6, 2.2], tags: ['burrow', 'hole', 'tunnel', 'warp', 'pair', 'under-meadow', 'signature', 'secret'],
  description: 'A rabbit-sized hole in a dirt mound. Stand on it and crouch to dive in: you tunnel underground (a trail of dust shows the way) to the nearest other hole with the same pair letter and pop out with a hop. Hidden holes only show near a Lantern Beetle Jar.',
  props: { pair: CT('Pair', 'A', 'Holes with the same pair letter connect (the nearest one is used)'), exitBoost: CN('Pop-out hop', 9, 0, 24, 0.5, 'Upward speed when you pop out'), speed: CN('Tunnel speed (m/s)', 14, 2, 40, 1, 'How fast you travel underground'), exitOnly: CB('Exit only', false, 'You can pop out of it but not dive in'), hidden: CB('Hidden', false, 'Not there until a Lantern Beetle Jar comes near') },
  emits: ['burrowed'], colliders: () => [ellipsoid(1.1,.2,1.1), cyl(.62,.12,[0,.3,0])],
  buildMesh: (part, kit) => { const g = kit.group(); g.add(mound(kit, 1.1, 0.2)); const hole = kit.cyl(0.6, 0.55, 0.06, 0x2a1a10, 18); hole.position.y = 0.36; g.add(hole); const rim = kit.torus(0.62, 0.08, MW.burrow); rim.rotation.x = Math.PI / 2; rim.position.set(0,.36,-.7); g.add(rim); for (let i = 0; i < 3; i++) { const t = kit.blob(0.1, MW.grass, undefined, 0.6, 2, 0.6); t.position.set(Math.cos(i * 2.1) * 0.95, 0.15, Math.sin(i * 2.1) * 0.95); t.userData.passable='grass'; g.add(t); } return g; },
  create: (part, ctx) => new Burrow(part, ctx) });

// ================================================================== 3. Bloom Platform (sig)
class Bloom extends Mech {
  constructor(part, ctx) { super(part, ctx); this.rule = str(part, 'rule', 'beat', ['beat', 'day', 'night', 'sun', 'channel', 'rain']); this.inv = bool(part, 'invert', false); this.beats = Math.max(1, num(part, 'beats', 2)); this.ch = chan(part, 'channel', ''); this.k = 1; this.open = true; this.head = this.object3D.getObjectByName('head'); this.set = liveSet(ctx, 'meadow_bloom'); this.set.add(this); }
  want() {
    const c = this.ctx; let o;
    if (this.rule === 'beat') { const b = (c.time || 0) * levelBpm(c) / 60; o = Math.floor(b / this.beats) % 2 === 0; }
    else if (this.rule === 'day') o = !nightNow(c); else if (this.rule === 'night') o = nightNow(c); else if (this.rule === 'rain') o = !!c.weather?.wet;
    else if (this.rule === 'channel') o = sig(c, this.ch);
    else { o = false; for (const L of liveSet(c, 'meadow_lens')) if (L.alive !== false && L.lights?.(this.pos)) { o = true; break; } }
    return this.inv ? !o : o;
  }
  dispose() { this.set.delete(this); }
}
const bloom = M({ id: 'meadow_bloom_platform', label: 'Bloom Platform', size: [3, 2, 3], tags: ['flower', 'bloom', 'platform', 'timed', 'beat', 'sun', 'day', 'night', 'signature'],
  description: 'A giant flower whose open petals are a platform; closed, it is only a bud you fall through. Pick what opens it: the beat of the music (A/B with Invert), day or night, rain, a Sun Lens beam on it, or a channel.',
  props: { rule: CS('Opens with', ['beat', 'day', 'night', 'sun', 'rain', 'channel'], 'beat', 'What makes it open'), beats: CN('Beats open', 2, 1, 16, 1, 'Beat rule: beats open, then the same closed'), invert: CB('Invert', false, 'Open when the rule says closed (pair two for A/B paths)'), channel: CH() },
  colliders: () => [box(2.8, 0.3, 2.8, [0, 1.7, 0])],
  buildMesh: (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.14, 0.18, 1.75, MW.stem, 8)); for (const sx of [-1, 1]) { const l = leafPad(kit, 0.45); l.position.set(sx * 0.4, 0.6, 0); l.rotation.z = sx * 0.4; g.add(l); }
    const head = kit.group(); head.name = 'head'; head.position.y = 1.75; const inv = part.props?.invert; const c = inv ? MW.purple : MW.pink;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const hold = kit.group(); hold.rotation.y = a; const pv = kit.group(); pv.userData.petal = true; pv.position.z = 0.35; const p = kit.blob(0.62, c, undefined, 0.8, 0.12, 1.5); p.position.z = 0.6; pv.add(p); hold.add(pv); head.add(hold); }
    head.add(at(kit.blob(0.45, MW.sun, undefined, 1, 0.4, 1), 0, -0.05, 0));
    g.add(head); return g; },
  create: (part, ctx) => new Bloom(part, ctx) });
// petal pivots sit one level under each holder group
Bloom.prototype.step = function (dt) {
  const w = this.want(); if (w !== this.open) { this.open = w; this.sfx(w ? 'pop' : 'whoosh', { pitch: w ? 1.4 : 0.8, volume: 0.4 }); this.setColEnabled(0, w); }
  this.k += ((w ? 1 : 0) - this.k) * Math.min(1, dt * 10);
  if (this.head) for (const h of this.head.children) { const pv = h.children?.[0]; if (pv?.userData?.petal) pv.rotation.x = -(1 - this.k) * 1.25; }
};

// ================================================================== 4. Dandelion Lift (sig)
class Dandelion extends Mech {
  constructor(part, ctx) { super(part, ctx); this.rise = num(part, 'rise', 6); this.drift = num(part, 'drift', 8); this.life = Math.max(1, num(part, 'life', 6)); this.regrow = Math.max(0.5, num(part, 'regrow', 3)); this.state = 'wait'; this.u = 0; this.gone = 0; this.puff = this.object3D.getObjectByName('puff'); }
  step(dt) {
    if (this.state === 'wait') { if (this.standing({ hx: 1.2, hz: 1.2, top: 1.61 })) { this.state = 'fly'; this.u = 0; this.sfx('whoosh', { pitch: 1.5, volume: 0.4 }); } return; }
    if (this.state === 'fly') {
      this.u += dt / this.life; const k = this.u, e = 1 - (1 - Math.min(1, k * 2.2)) ** 2;
      const [fx, fz] = [Math.sin(this.yaw0), Math.cos(this.yaw0)];
      v1.set(this.home.x + fx * this.drift * k, this.home.y + this.rise * e - Math.max(0, k - 0.75) * 4 * this.rise * 0.25, this.home.z + fz * this.drift * k); this.setPose(v1, this.yaw0);
      if (this.puff) this.puff.scale.setScalar(Math.max(0.35, 1 - k * 0.6));
      if ((this._sf = (this._sf || 0) - dt) <= 0) { this._sf = 0.2; this.burst('sparkle', this.world(0, 1.6, 0), { count: 1, color: 0xffffff, speed: 1 }); }
      if (this.u >= 1) { this.state = 'gone'; this.gone = 0; this.setCollidersEnabled(false); this.object3D.visible = false; this.sfx('pop', { pitch: 1.6 }); this.burst('sparkle', this.world(0, 1.5, 0), { count: 16, color: 0xffffff, speed: 3 }); }
      return;
    }
    this.gone += dt; if (this.gone > this.regrow) { this.state = 'wait'; this.setPose(this.home, this.yaw0); this.setCollidersEnabled(true); this.object3D.visible = true; if (this.puff) this.puff.scale.setScalar(1); this.sfx('pop', { pitch: 1.2, volume: 0.3 }); }
  }
}
const dandelion = M({ id: 'meadow_dandelion_lift', label: 'Dandelion Lift', size: [2.6, 2.2, 2.6], tags: ['dandelion', 'puff', 'lift', 'float', 'wind', 'ride', 'signature'],
  description: 'A giant dandelion clock you can stand on. Step on and it lifts off, floating up and drifting the way it faces while it sheds seeds; when its time runs out it bursts (jump off before!) and regrows on its stem.',
  props: { rise: CN('Rise (m)', 6, 0, 30, 0.5, 'How high it floats'), drift: CN('Drift (m)', 8, 0, 60, 0.5, 'How far it drifts along its facing'), life: CN('Flight time (s)', 6, 1, 30, 0.5, 'Seconds before it bursts'), regrow: CN('Regrows after (s)', 3, 0.5, 30, 0.5, 'Back on its stem after bursting') },
  colliders: () => [ellipsoid(1.2,.372,1.2,[0,.87,0]),cyl(.07,1)],
  buildMesh: (part, kit) => { const g = kit.group(); const puff = kit.group(); puff.name = 'puff'; puff.position.y = 1.2; g.add(at(kit.blob(1.2, 0xf6faff, { transparent: true, opacity: 0.9 }, 1, 0.31, 1), 0, 0.87, 0)); for (let i = 0; i < 20; i++) { const a = i * 2.39996, y = 1 - (i + 0.5) / 10, r = Math.sqrt(Math.max(0, 1 - y * y)); puff.add(at(kit.sphere(0.12, 0xffffff), Math.cos(a) * r * 1.15, y * 0.55 * 0.6 + 0.05, Math.sin(a) * r * 1.15)); } puff.userData.passable='loose seeds'; g.add(puff); g.add(kit.cyl(0.06, 0.08, 1.0, MW.stem, 6)); return g; },
  create: (part, ctx) => new Dandelion(part, ctx) });

// ================================================================== 5. Sprout Block (sig)
class Sprout extends Mech {
  constructor(part, ctx) { super(part, ctx); this.life = Math.max(0, num(part, 'life', 8)); this.ch = chan(part, 'channel', ''); this.k = 0; this.on = false; this.left = 0; this.cube = this.object3D.getObjectByName('cube'); this.apply(); }
  onSignal(ch, on) { if (ch === this.ch && on) this.grow(); }
  onRuleAction(verb) { if (verb === 'grow' || verb === 'appear') { this.grow(); return true; } return false; }
  grow() { if (!this.on) { this.sfx('grow', { pitch: 1.3, volume: 0.5 }); this.burst('leaf', this.world(0, 0.5, 0), { count: 8, speed: 3 }); } this.on = true; this.left = this.life; }
  step(dt) {
    if (waterAt(this.ctx, this.pos) || sig(this.ctx, this.ch)) this.grow();
    if (this.on && this.life > 0) { this.left -= dt; if (this.left <= 0) { this.on = false; this.sfx('whoosh', { pitch: 0.6, volume: 0.4 }); } }
    const want = this.on ? 1 : 0; this.k += (want - this.k) * Math.min(1, dt * 8); if (Math.abs(this.k - want) < 0.01) this.k = want; this.apply();
    if (this.cube) this.cube.visible = this.k > 0.02; if (this.on && this.life > 0 && this.left < 1.2 && this.cube) this.cube.visible = Math.floor(this.t * 10) % 2 === 0;
  }
  apply() { if (this.cube) this.cube.scale.set(1, Math.max(0.01, this.k), 1); this.setColEnabled(1, this.k > 0.9); }
}
const sprout = M({ id: 'meadow_sprout_block', label: 'Sprout Block', size: [2, 2, 2], tags: ['sprout', 'hedge', 'grow', 'water', 'block', 'timed', 'signature'],
  description: 'A patch of tilled soil with a seedling. Water it (watering can, sprinkler, rain barrel or rain) or switch its channel and it bursts into a solid hedge cube for a while, then withers back. Rows of them make bridges you grow as you go.',
  props: { life: CN('Stays grown (s)', 8, 0, 120, 1, '0 = stays for good'), channel: CH() }, accepts: ['grow', 'appear'],
  colliders: () => [box(2, 0.25, 2, [0, 0, 0]), box(2, 2, 2, [0, 0, 0])],
  buildMesh: (part, kit) => { const g = kit.group(); g.add(kit.roundedBox(2, 0.25, 2, 0.06, MW.dirt)); for (let i = 0; i < 3; i++) g.add(at(kit.box(1.8, 0.04, 0.16, MW.burrow), 0, 0.25, -0.6 + i * 0.6)); const s = kit.group(); s.position.y = 0.25; s.add(kit.cyl(0.03, 0.03, 0.3, MW.stem, 5)); for (const sx of [-1, 1]) { const l = leafPad(kit, 0.12); l.position.set(sx * 0.1, 0.28, 0); l.rotation.z = sx * 0.5; s.add(l); } g.add(s);
    const cube = kit.group(); cube.name = 'cube'; cube.add(hedge(kit, 2, 2, 2)); for (let i = 0; i < 3; i++) { const f = flower(kit, 0.18, MW.pink, MW.sun, 6); f.position.set(-0.6 + i * 0.6, 2.0, 0.6 - (i % 2) * 1.1); cube.add(f); } g.add(cube); return g; },
  create: (part, ctx) => new Sprout(part, ctx) });

// ================================================================== 6. Sun Lens (sig)
class Lens extends Mech {
  constructor(part, ctx) { super(part, ctx); this.range = Math.max(2, num(part, 'range', 14)); this.set = liveSet(ctx, 'meadow_lens'); this.set.add(this); this.lit = new Set(); this.ch = chan(part, 'channel', ''); this.beam = this.object3D.getObjectByName('beam'); }
  lights(pos) { if (nightNow(this.ctx) || this.inactive) return false; const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); const dx = pos.x - this.pos.x, dz = pos.z - this.pos.z; const along = dx * fx + dz * fz; return along > 0 && along < this.range && Math.abs(dx * fz - dz * fx) < 1.6 && Math.abs(pos.y + 1.7 - (this.pos.y + 1.6)) < 3; }
  onHit() { this.yaw += Math.PI / 4; this.setPose(this.pos, this.yaw); this.sfx('click', { pitch: 1.2 }); fire(this.ctx, 'lensTurned', { entity: this }); return true; }
  onRuleAction(verb) { if (verb === 'rotate' || verb === 'toggle') { this.onHit(); return true; } return false; }
  step() { const night = nightNow(this.ctx); if (this.beam) this.beam.visible = !night; let any = false; for (const b of liveSet(this.ctx, 'meadow_bloom')) if (b.alive !== false && b.rule === 'sun' && this.lights(b.pos)) any = true; if (any !== this._any) { this._any = any; setSig(this.ctx, this.ch, any); } }
  dispose() { this.set.delete(this); }
}
const lens = M({ id: 'meadow_sun_lens', label: 'Sun Lens', size: [1.4, 2.2, 1.4], tags: ['sun', 'lens', 'beam', 'light', 'puzzle', 'rotate', 'signature'],
  description: 'A brass magnifying glass on a stand that focuses sunlight into a beam along its facing. Sun-rule Bloom Platforms in the beam open. Hit it (or a rule) to turn it an eighth; useless at night. Its channel is on while it lights a bloom.',
  props: { range: CN('Beam length (m)', 14, 2, 40, 0.5, 'How far the sunbeam reaches'), channel: CH() }, emits: ['lensTurned'], accepts: ['rotate', 'toggle'],
  colliders: () => [cyl(0.5, 1.2, [0, 0, 0])],
  buildMesh: (part, kit) => { const R = Math.max(2, num(part, 'range', 14)); const g = kit.group(); g.add(kit.cyl(0.5, 0.6, 0.3, MW.stone, 12)); g.add(at(kit.cyl(0.07, 0.07, 1.2, 0xc8a050, 6), 0, 0.3, 0)); const ring = kit.torus(0.45, 0.07, 0xd8b050); ring.position.set(0, 1.12, 0); g.add(ring); const glass = kit.cyl(0.42, 0.42, 0.06, 0xbfe8ff, 20, { transparent: true, opacity: 0.6 }); glass.rotation.x = Math.PI / 2; glass.position.set(0, 1.6, 0.03); g.add(glass);
    const beam = kit.mesh(new THREE.CylinderGeometry(0.2, 0.55, R, 10, 1, true).rotateX(Math.PI / 2).translate(0, 1.6, R / 2 + 0.2), 0xfff0a0, { transparent: true, opacity: 0.22, depthWrite: false, emissive: 0x806020 }); beam.name = 'beam'; beam.castShadow = false; g.add(beam); return g; },
  create: (part, ctx) => new Lens(part, ctx) });

// ================================================================== 7. Windmill Wheel (level gondolas on rotating sails)
class Windmill extends Mech {
  constructor(part, ctx) { super(part, ctx); this.R = Math.max(2, num(part, 'radius', 5)); this.n = clamp(Math.round(num(part, 'sails', 4)), 2, 8); this.rpm = num(part, 'rpm', 3); this.windy = bool(part, 'windLinked', true); this.hub = this.object3D.getObjectByName('hub'); this.pv = this.object3D.getObjectByName('preview'); if (this.pv) this.pv.visible = false; this.pads = null; this.a = 0; }
  speed() { let k = 1; if (this.windy && this.ctx.weather?.windVec) k = clamp(0.5 + this.ctx.weather.windVec.length() / 6, 0.5, 2.5); return (this.rpm * TAU / 60) * k; }
  step(dt) {
    if (!this.pads) { this.pads = []; for (let i = 0; i < this.n; i++) this.pads.push(spawnPad(this.ctx, 'gondola', this.slot(i))); }
    if (!this.stopped) this.a += this.speed() * dt; if (this.hub) this.hub.rotation.z = -this.a;
    this.pads.forEach((p, i) => { if (p && p.alive !== false) p.setPose(this.slot(i), this.yaw); });
  }
  slot(i) { const a = this.a + (i / this.n) * TAU, cy = 0.5 + this.R + 1.2; const lx = Math.sin(a) * this.R, ly = Math.cos(a) * this.R; return this.world(lx, cy + ly - 1.0, 0.9); }
  onRuleAction(verb) { if (verb === 'motionStop') { this.stopped = true; return true; } if (verb === 'motionStart') { this.stopped = false; return true; } if (verb === 'toggle') { this.stopped = !this.stopped; return true; } return false; }
}
const windmill = M({ id: 'meadow_windmill_wheel', label: 'Windmill Wheel', size: [10, 12, 3], tags: ['windmill', 'sails', 'wheel', 'gondola', 'rotating', 'platform', 'farm', 'wind'],
  description: 'A painted windmill whose turning sails carry level gondolas round in a big vertical wheel: hop on at the bottom, ride up, jump off at the top. Turns faster in wind. Rules can stop and start it.',
  props: { radius: CN('Sail radius (m)', 5, 2, 12, 0.5, 'Size of the wheel'), sails: CN('Gondolas', 4, 2, 8, 1, 'How many gondolas'), rpm: CN('Turns per minute', 3, 0, 20, 0.5, 'Speed in calm weather'), windLinked: CB('Wind speeds it up', true, 'Faster when the level weather is windy') }, accepts: ['motionStop', 'motionStart', 'toggle'],
  colliders: (part) => { const R = Math.max(2, num(part, 'radius', 5)); return [
    ...Array.from({length:4},(_,i)=>cyl(1.35-i*.1,(R+2)/4,[0,i*(R+2)/4,-.6])),
    surface(2.8,1.6,2.8,(u,v)=>Math.max(0,1-Math.hypot(u,v)),[0,R+2,-.6],{},()=>0)
  ]; },
  buildMesh: (part, kit) => { const R = Math.max(2, num(part, 'radius', 5)), n = clamp(Math.round(num(part, 'sails', 4)), 2, 8), cy = 0.5 + R + 1.2; const g = kit.group();
    g.add(at(kit.cyl(1.0, 1.4, R + 2, MW.cream, 10), 0, 0, -0.6)); g.add(at(kit.cone(1.4, 1.6, MW.red, 10), 0, R + 2, -0.6)); g.add(at(kit.box(0.8, 1.4, 0.1, MW.wood), 0, 0, 0.82));
    const hub = kit.group(); hub.name = 'hub'; hub.position.set(0, cy, 0.5); hub.add(at(kit.cyl(0.4, 0.4, 0.4, MW.wood, 10), 0, 0, -0.2, Math.PI / 2));
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const arm = kit.group(); arm.rotation.z = -a; arm.add(at(kit.box(0.2, R, 0.15, MW.wood), 0, 0, 0)); arm.add(at(kit.box(0.9, R * 0.75, 0.04, MW.cream), 0.5, R * 0.2, 0)); hub.add(arm); }
    g.add(hub); g.userData.refs={hub}; const pv = kit.group(); pv.name = 'preview'; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const p = kit.roundedBox(1.6, 0.3, 1.6, 0.08, MW.plank); p.position.set(Math.sin(a) * R, cy + Math.cos(a) * R - 1.0, 0.9); pv.add(p); } g.add(pv); return g; },
  create: (part, ctx) => new Windmill(part, ctx) });

// ================================================================== 8. Seed Pod Cannon
class PodCannon extends Mech {
  constructor(part, ctx) { super(part, ctx); this.power = num(part, 'power', 20); this.angle = num(part, 'angle', 45) * Math.PI / 180; this.delay = Math.max(0.2, num(part, 'delay', 0.8)); this.aimable = bool(part, 'aimable', true); this.state = 'idle'; this.cd = 0; this.barrel = this.object3D.getObjectByName('barrel'); }
  step(dt) {
    const p = this.player; this.cd -= dt; const l = this.playerLocal();
    if (this.state === 'idle' && this.cd <= 0 && p && l && Math.hypot(l.x, l.z) < 1.0 && l.y > -0.3 && l.y < 2.2 && !p.mounted) { this.state = 'load'; this.tl = 0; try { p.hold('pod', { hide: true, pos: this.world(0, 1.0, 0) }); } catch (e) {} this.sfx('pop', { pitch: 0.7 }); }
    if (this.state === 'load') {
      this.tl += dt; const mx = this.aimable ? (this.ctx.input?.move?.x || 0) : 0; if (Math.abs(mx) > 0.2) { this.yaw -= mx * dt * 1.6; this.setPose(this.pos, this.yaw); }
      if (this.barrel) this.barrel.scale.y = 1 - Math.min(0.25, this.tl * 0.5);
      if (this.tl >= this.delay) { this.state = 'idle'; this.cd = 0.8; try { p?.release('pod'); } catch (e) {} if (p) { const c = Math.cos(this.angle), s = Math.sin(this.angle); p.teleport(this.world(0, 1.8, 0), this.yaw); p.launch(new THREE.Vector3(Math.sin(this.yaw) * c * this.power, s * this.power, Math.cos(this.yaw) * c * this.power), { lockMs: 500 }); } this.sfx('cannon', { pitch: 1.4 }); this.burst('leaf', this.world(0, 2, 0), { count: 12, speed: 4 }); if (this.barrel) this.barrel.scale.y = 1; fire(this.ctx, 'podFired', { entity: this }); }
    }
  }
  dispose() { try { if (this.state === 'load') this.ctx.player?.release?.('pod'); } catch (e) {} }
}
const podCannon = M({ id: 'meadow_seed_pod_cannon', label: 'Seed Pod Cannon', size: [1.8, 2.4, 1.8], tags: ['cannon', 'pod', 'launch', 'aim', 'seed', 'chain'],
  description: 'A fat seed pod on a stalk. Step in and it swallows you, lets you swivel it with left / right for a moment, then pops you out along its facing in a high arc. Point pods at pods for a chain.',
  props: { power: CN('Power (m/s)', 20, 5, 50, 1, 'Launch speed'), angle: CN('Angle (deg)', 45, 10, 85, 1, 'Launch angle above level'), delay: CN('Aim time (s)', 0.8, 0.2, 5, 0.1, 'Seconds inside before the pop'), aimable: CB('Aimable', true, 'Left / right swivels it while you are inside') }, emits: ['podFired'],
  colliders: () => [cyl(0.5, 0.8, [0, 0, 0])],
  buildMesh: (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.35, 0.5, 0.8, MW.stem, 10)); const b = kit.group(); b.name = 'barrel'; b.position.y = 0.8; const pod = kit.blob(0.75, 0x8ad84a, undefined, 1, 1.2, 1); b.add(pod); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; b.add(at(kit.box(0.05, 1.5, 0.05, MW.deep), Math.sin(a) * 0.72, 0.1, Math.cos(a) * 0.72)); } const mouth = kit.torus(0.4, 0.08, MW.deep); mouth.rotation.x = Math.PI / 2 - 0.8; mouth.position.set(0, 1.25, 0.35); b.add(mouth); g.add(b); g.userData.refs={barrel:b}; return g; },
  create: (part, ctx) => new PodCannon(part, ctx) });

// ================================================================== 9. Honey Wall
class HoneyWall extends Mech {
  step() { const p = this.player, l = this.playerLocal(); if (!p || !l || p.grounded) return; if (Math.abs(l.x) < 1.6 && l.y > -1.5 && l.y < 3.2 && Math.abs(l.z) < 0.85 && p.vel.y < -1.2) { p.vel.y = -1.2; if ((this._f = (this._f || 0) - 1) <= 0) { this._f = 10; this.burst('sparkle', p.pos, { count: 1, color: MW.honey, speed: 0.5 }); } } }
}
const honeyWall = M({ id: 'meadow_honey_wall', label: 'Honey Wall', size: [3, 3.2, 0.5], scaleMode: 'uniform', tags: ['honey', 'wall', 'sticky', 'wall kick', 'slide', 'cling', 'climb'],
  description: 'A slab of honeycomb dripping with honey. Against it you slide down slowly instead of falling, so you can wall-kick back and forth up a honey shaft at your own pace. The Bumble Suit sticks to it.',
  props: {}, colliders: () => [box(3, 3.2, 0.5, [0, 0, 0], { cling: true, tags: ['honey', 'cling'] })],
  buildMesh: (part, kit) => { const g = kit.group(); g.add(kit.box(3, 3.2, 0.42, 0xd89a2a)); for (const sz of [-1, 1]) for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) { if ((i + j) % 3 === 0) continue; const c = kit.cyl(0.21, 0.21, 0.05, (i * j) % 4 ? MW.honey : 0xffc84a, 6); c.rotation.x = Math.PI / 2; c.position.set(-1.25 + i * 0.5, 0.25 + j * 0.42 + (i % 2) * 0.21, sz * 0.235); g.add(c); } for (let i = 0; i < 4; i++) g.add(at(kit.blob(0.09, MW.honey, undefined, 1, 2, 1), -1 + i * 0.7, -0.05, 0.26)); return g; },
  create: (part, ctx) => new HoneyWall(part, ctx) });

// ================================================================== 10. Stepping Reed
class Reed extends Mech {
  constructor(part, ctx) { super(part, ctx); this.sink = num(part, 'sink', 1.2); this.rate = Math.max(0.1, num(part, 'sinkRate', 0.8)); this.d = 0; }
  step(dt) { const on = this.standing({ hx: 0.7, hz: 0.7, top: 1.0 - this.d }); const t = on ? this.sink : 0; this.d = on ? Math.min(t, this.d + this.rate * dt) : Math.max(0, this.d - 3 * dt); v1.copy(this.home); v1.y -= this.d; this.setPose(v1, this.yaw); if (on && !this._on) this.burst('splash', this.world(0, 0.9, 0), { count: 3 }); this._on = on; }
}
const reed = M({ id: 'meadow_stepping_reed', label: 'Stepping Reed', size: [1.4, 1, 1.4], tags: ['reed', 'water', 'sink', 'timing', 'stepping stone', 'brook'],
  description: 'A bundle of cut reeds with a flat top, made to stand in a brook. It sinks slowly while you stand on it and bobs back up when you leave: keep hopping. Set it in water so the sinking reads.',
  props: { sink: CN('Sinks (m)', 1.2, 0.2, 4, 0.1, 'How far it sinks under you'), sinkRate: CN('Sink speed (m/s)', 0.8, 0.1, 4, 0.1, 'How fast') },
  colliders: () => [box(1.3, 1, 1.3, [0, 0, 0])],
  buildMesh: (part, kit) => { const g = kit.group(); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; g.add(at(kit.cyl(0.13, 0.15, 1.0, i % 2 ? 0xc8b870 : 0xb0a058, 6), Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45)); } g.add(kit.cyl(0.45, 0.45, 1.0, 0xa89048, 10)); g.add(at(kit.cyl(0.66, 0.66, 0.06, 0xd8c880, 14), 0, 0.97, 0)); g.add(at(kit.torus(0.58, 0.04, MW.bark), 0, 0.68 - 0.04, 0, Math.PI / 2)); return g; },
  create: (part, ctx) => new Reed(part, ctx) });

// ================================================================== 11. Garden Sprinkler
function jetPath(R,height){
 const pts=[];
 for(let i=0;i<=12;i++){
  const u=i/12;
  pts.push(new THREE.Vector3(.45+u*(R-.45),.05+height*4*u*(1-u)-.6*u,0));
 }
 return new THREE.CatmullRomCurve3(pts);
}
class Sprinkler extends Mech {
  constructor(part, ctx) { super(part, ctx); this.R = Math.max(1, num(part, 'radius', 5)); this.arcs = clamp(Math.round(num(part, 'arcs', 2)), 1, 4); this.rpm = num(part, 'rpm', 12); this.push = num(part, 'push', 6); this.head = this.object3D.getObjectByName('head'); this.a = 0;
    this.arcHeight=num(part,'jetHeight',1.6);this.jet=jetPath(this.R,this.arcHeight).getSpacedPoints(16); this.src = { alive: true, waters: (pos) => Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z) < this.R + 1 }; liveSet(ctx, 'meadow_water').add(this.src); }
  step(dt) {
    this.a += (this.rpm * TAU / 60) * dt; if (this.head) this.head.rotation.y = this.a;
    const p=this.player;if(!p||p.dead||!this.push)return;
    const target=p.mounted?.body?p.mounted:p,b=target.body||target;
    const dx=target.pos.x-this.pos.x,dz=target.pos.z-this.pos.z;
    const y=target.pos.y-this.pos.y,top=y+(b.height??1.6);
    const r=(b.radius??.4)+.07;
    if(y>this.arcHeight+.75||top<0||dx*dx+dz*dz>(this.R+r)**2)return;
    for(let i=0;i<this.arcs;i++){
      // The tube runs along local +X. Test the same 16 centreline segments
      // the renderer sweeps, clipped to the rider's vertical interval.
      const a=this.a+this.yaw+i*TAU/this.arcs,c=Math.cos(a),s=Math.sin(a);
      const along=c*dx-s*dz,side=s*dx+c*dz;
      if(Math.abs(side)>r||along<.45-r||along>this.R+r)continue;
      const half=Math.sqrt(Math.max(0,r*r-side*side));
      for(let k=1;k<this.jet.length;k++){
        const l=this.jet[k-1],h=this.jet[k],lo=Math.max(l.x,along-half),hi=Math.min(h.x,along+half);
        if(lo>hi)continue;
        const slope=(h.y-l.y)/(h.x-l.x),bottom=.62+l.y+(lo-l.x)*slope,end=.62+l.y+(hi-l.x)*slope;
        if(Math.max(bottom,end)<y-.07||Math.min(bottom,end)>top+.07)continue;
        const sign=this.rpm<0?-1:1,vx=-s*this.push*sign,vz=-c*this.push*sign;
        if(target===p)pushActor(p,vx,vz);
        else if(Number.isFinite(target.slip)){
          const sn=Math.sin(target.yaw),cs=Math.cos(target.yaw);
          target.slip+=(vx*cs-vz*sn)*dt*4;
          const key=Number.isFinite(target.spd)?'spd':'speed';
          if(Number.isFinite(target[key]))target[key]+=(vx*sn+vz*cs)*dt*4;
        }else if(b.vel){b.vel.x+=vx*dt*4;b.vel.z+=vz*dt*4}
        return;
      }
    }
  }
  dispose() { this.src.alive = false; liveSet(this.ctx, 'meadow_water').delete(this.src); }
}
const sprinkler = M({ id: 'meadow_garden_sprinkler', label: 'Garden Sprinkler', size: [1, 1, 1], tags: ['sprinkler', 'water', 'jet', 'push', 'rotating', 'garden', 'grow'],
  description: 'A spinning garden sprinkler: its jets sweep round like the hands of a clock and shove you sideways when they pass, and everything inside its circle counts as watered (Sprout Blocks bloom, beanstalks grow).',
  props: { jetHeight:CN('Arc height (m)',1.6,.2,5,.1,'Low jets push, high jets can pass overhead.'),radius: CN('Jet reach (m)', 5, 1, 16, 0.5, 'Length of the jets'), arcs: CN('Jets', 2, 1, 4, 1, 'Number of jets'), rpm: CN('Turns per minute', 12, -60, 60, 1, 'Spin speed'), push: CN('Push', 6, 0, 20, 0.5, 'How hard a passing jet shoves you') },
  colliders: () => [cyl(.4,.35),cyl(.06,.3,[0,.35,0]),cyl(.22,.08,[0,.58,0])],
  buildMesh: (part, kit) => { const R = Math.max(1, num(part, 'radius', 5)), n = clamp(Math.round(num(part, 'arcs', 2)), 1, 4); const g = kit.group(); g.add(kit.cyl(0.35, 0.45, 0.35, 0x4a9a5a, 12)); g.add(at(kit.cyl(0.06, 0.06, 0.3, 0xc0c8d4, 6), 0, 0.35, 0)); const head = kit.group(); head.name = 'head'; head.position.y = 0.62;head.add(at(kit.cyl(.16,.21,.19,0x297c76,12),0,-.09,0),at(kit.cyl(.09,.09,.055,0xf4ad38,10),0,.1,0));
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const arm = kit.group(); arm.rotation.y = a; arm.add(at(kit.cyl(.048,.048,.45,0xc0c8d4,8),0,0,0,0,0,-Math.PI/2));
      arm.add(at(kit.cyl(.074,.088,.135,0xf4ad38,9),.45,-.05,0));
      const jet = kit.mesh(new THREE.TubeGeometry(jetPath(R,num(part,'jetHeight',1.6)), 16, 0.07, 5, false), 0x9fdcff, { transparent: true, opacity: 0.82, depthWrite: false }); jet.castShadow = false; jet.userData.passable='water spray'; arm.add(jet); head.add(arm); }
    g.add(head); g.userData.refs={head}; return g; },
  create: (part, ctx) => new Sprinkler(part, ctx) });

// ================================================================== 12. Picnic Catapult (ground-pound the high end)
class Catapult extends Mech {
  constructor(part, ctx) { super(part, ctx); this.power = num(part, 'power', 24); this.cd = 0; this.plank = this.object3D.getObjectByName('plank'); this.tilt = 0.22;
    // Keep the playable contact plane attached to the moving plank.
    this.colliderDescs[0].slope=()=>Math.tan(this.tilt);
  }
  step(dt) {
    this.cd -= dt; const p = this.player, l = this.playerLocal(); this.tilt += (0.22 - this.tilt) * Math.min(1, dt * 3); if (this.plank) this.plank.rotation.x = -this.tilt;
    if (this.cd > 0 || !p || !l || Math.abs(l.x) > 0.8 || l.z < 0.2 || l.z > 2.3 || l.y > 1.75 || l.y < 0.2) return;
    if (p.isPounding || (p.state === 'poundLand')) { this.cd = 0.8; this.tilt = -0.25; p.bounce(this.power); this.sfx('spring', { pitch: 0.7 }); this.burst('star', p.pos, { count: 8 }); fire(this.ctx, 'catapulted', { entity: this }); }
  }
}
function catapultDeck(){
  const d=surface(1.32,1.8,4.88,(_,v)=>(1.06+2.44*v*d.slope())/1.8,[0,0,0],{},(_,v)=>(.9+2.44*v*d.slope())/1.8);
  d.slope=()=>Math.tan(.22);
  return [d,box(1.3,.9,.83)];
}
const catapult = M({ id: 'meadow_picnic_catapult', label: 'Picnic Catapult', size: [1.4, 1.4, 5], tags: ['seesaw', 'catapult', 'launch', 'pound', 'picnic', 'plank'],
  description: 'A picnic-bench plank balanced on a log. Ground-pound the raised end (the one with the red cloth) and the plank slams down and flings you sky-high. A plain jump just walks you across it.',
  props: { power: CN('Launch (m/s)', 24, 8, 50, 1, 'Upward speed from a pound') }, emits: ['catapulted'],
  colliders: catapultDeck,
  buildMesh: (part, kit) => { const g = kit.group(); g.add(at(kit.cyl(0.45, 0.45, 1.3, MW.bark, 12), 0.65, 0.45, 0, 0, 0, Math.PI / 2)); const plank = kit.group(); plank.name = 'plank'; plank.position.y = 0.9; plank.add(at(planks(kit, 1.3, 5, 0.14), 0, 0, 0)); plank.add(at(kit.box(1.32, 0.04, 1.6, MW.red), 0, 0.14, 1.5)); for (let i = 0; i < 4; i++) plank.add(at(kit.box(0.32, 0.045, 0.32, 0xffffff), (i % 2 ? -0.33 : 0.33), 0.15, 1.1 + Math.floor(i / 2) * 0.66)); g.add(plank); return g; },
  create: (part, ctx) => new Catapult(part, ctx) });

// ================================================================== 13. Beehive Gate
class HiveGate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.need = Math.max(1, Math.round(num(part, 'need', 3))); this.got = 0; this.ch = chan(part, 'channel', ''); this.open = false; this.door = this.object3D.getObjectByName('door'); this.dots = this.object3D.getObjectByName('dots'); this.k = 0; }
  onRuleAction(verb) { if (verb === 'open') { this.unlock(); return true; } return false; }
  unlock() { if (this.open) return; this.open = true; this.setColEnabled(0, false); this.sfx('door', { pitch: 1.1 }); setSig(this.ctx, this.ch, true); fire(this.ctx, 'gateOpened', { entity: this, group: this.ch }); }
  step(dt) {
    if (!this.open) for (const e of this.ctx.world?.entities || []) { if (e?.part?.type !== 'meadow_honey_jar' || e.alive === false || e._hive) continue; if (e.pos.distanceTo(v1.copy(this.pos).setY(this.pos.y + 0.6)) < 2.0) { e._hive = true; this.got++; this.sfx('chime', { pitch: 1 + this.got * 0.1 }); this.burst('sparkle', e.pos, { count: 8, color: MW.honey }); try { this.ctx.despawn?.(e); } catch (er) {} if (this.got >= this.need) this.unlock(); } }
    this.k += ((this.open ? 1 : 0) - this.k) * Math.min(1, dt * 3); if (this.door) this.door.position.y = this.k * 3.2;
    if (this.dots) this.dots.children.forEach((d, i) => { d.visible = i < this.need; d.material = d.userData[i < this.got ? 'on' : 'off'] || d.material; });
  }
}
const hiveGate = M({ id: 'meadow_beehive_gate', label: 'Beehive Gate', size: [3.6, 4, 1.2], tags: ['gate', 'door', 'honey', 'deliver', 'hive', 'count', 'lock'],
  description: 'A door in a giant beehive. Bring it Honey Jars (carry or throw them into the hive mouth): the lamps fill one by one, and at the set number the comb door rises. Its channel turns on when it opens.',
  props: { need: CN('Honey jars needed', 3, 1, 8, 1, 'How many jars open it'), channel: CH() }, emits: ['gateOpened'], accepts: ['open'],
  colliders: () => [box(1.66,2.4,.26,[0,0,.6]),
    ...[-1,1].flatMap(side=>[box(.82,.8,1.7,[side*1.24,0,-.2]),box(.64,.8,1.5,[side*1.15,.8,-.2]),box(.42,.8,1.3,[side*1.04,1.6,-.2])]),
    cyl(1.16,.75,[0,2.4,-.2]),cyl(.85,.75,[0,3.15,-.2])],
  buildMesh: (part, kit) => { const need = clamp(Math.round(num(part, 'need', 3)), 1, 8); const g = kit.group(); for(const side of [-1,1]) for(const [i,w] of [.82,.64,.42].entries()){
      g.add(at(kit.roundedBox(w,.8,1.7-.2*i,.14,i%2?MW.honey:0xe8a020),side*(.83+w/2),.8*i,-.2));
    }
    for(let i=0;i<2;i++)g.add(at(kit.cyl(1.08-i*.31,1.22-i*.31,.75,i?0xe8a020:MW.honey,16),0,2.4+i*.75,-.2));
    const door = kit.group(); door.name = 'door'; door.add(at(kit.box(1.6, 2.4, 0.2, 0xd89a2a), 0, 0, 0.6)); for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { const c = kit.cyl(0.22, 0.22, 0.05, 0xffc84a, 6); c.rotation.x = Math.PI / 2; c.position.set(-0.5 + i * 0.5, 0.35 + j * 0.55 + (i % 2) * 0.25, 0.72); door.add(c); } g.add(door);
    const dots = kit.group(); dots.name = 'dots'; for (let i = 0; i < need; i++) { const off = kit.mat(0x6a5a3a), on = kit.mat(0xffe070, { emissive: kit.col(0xc08010) }); const d = kit.mesh(new THREE.SphereGeometry(0.13, 10, 8), off); d.userData.off = off; d.userData.on = on; d.position.set((i - (need - 1) / 2) * 0.36, 2.85, 0.95); dots.add(d); } g.add(dots); return g; },
  create: (part, ctx) => new HiveGate(part, ctx) });

// ================================================================== 14. Turnstile Flower (one way)
class Turnstile extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part, 'channel', ''); this.rot = this.object3D.getObjectByName('rot'); this.spin = 0; this.side = 0; this.count = 0; }
  step(dt) {
    const l = this.playerLocal(); const inBand = l && Math.abs(l.x) < 1.6 && l.y > -0.5 && l.y < 2.5;
    // solid only for someone on the far (+Z) side: you pass from the front (-Z) through to +Z, never back
    const block = !!(inBand && l.z > 0.05); this.setColEnabled(0, block);
    const s = inBand ? Math.sign(l.z) || -1 : 0; if (this.side === -1 && s === 1) { this.count++; this.spin += Math.PI / 2; this.sfx('click', { pitch: 1.3 }); pulse(this.ctx, this.ch); fire(this.ctx, 'turnstilePass', { entity: this, n: this.count }); } if (s) this.side = s;
    if (this.rot) this.rot.rotation.y += (this.spin - this.rot.rotation.y) * Math.min(1, dt * 8);
  }
}
const turnstile = M({ id: 'meadow_turnstile_flower', label: 'Turnstile Flower', size: [3.2, 2.4, 0.6], tags: ['turnstile', 'one way', 'gate', 'flower', 'counter'],
  description: 'A big four-petal flower on a spindle: walk through from the front (stem side) and its petals turn to let you pass, but it will not turn back. Each pass pulses its channel and counts for rules.',
  props: { channel: CH() }, emits: ['turnstilePass'],
  colliders: () => [box(3.2, 2.4, 0.4, [0, 0, 0.15])],
  buildMesh: (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.12, 0.16, 2.2, MW.stem, 8)); const rot = kit.group(); rot.name = 'rot'; rot.position.y = 1.2; for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; const pv = kit.group(); pv.rotation.y = a; const p = kit.blob(0.55, i % 2 ? MW.pink : 0xffd0e4, undefined, 2.6, 1.6, 0.18); p.position.set(0.85, -0.85, 0); pv.add(p); rot.add(pv); } rot.add(at(kit.sphere(0.25, MW.sun), 0, 0.85, 0)); g.add(rot); for (const sx of [-1, 1]) g.add(at(kit.cyl(0.08, 0.08, 2.4, MW.wood, 6), sx * 1.55, 0, 0)); return g; },
  create: (part, ctx) => new Turnstile(part, ctx) });

// ================================================================== 15. Molehill Lift
class MoleLift extends Mech {
  constructor(part, ctx) { super(part, ctx); this.h = num(part, 'height', 3); this.per = Math.max(1, num(part, 'period', 4)); this.ph = num(part, 'phase', 0); this.mole = this.object3D.getObjectByName('mole'); }
  step() { const u = mod((this.ctx.time || 0) / this.per + this.ph, 1); const k = u < 0.4 ? u / 0.4 : u < 0.6 ? 1 : u < 0.9 ? 1 - (u - 0.6) / 0.3 : 0; const e = k * k * (3 - 2 * k); v1.copy(this.home); v1.y += e * this.h; this.setPose(v1, this.yaw0); if (this.mole) this.mole.visible = u > 0.9 || u < 0.05; }
}
const moleLift = M({ id: 'meadow_molehill_lift', label: 'Molehill Lift', size: [2.4, 1.2, 2.4], tags: ['molehill', 'lift', 'elevator', 'timed', 'burrow', 'platform'],
  description: 'A flat-topped molehill that a strong old mole underneath pushes up to its height and lets down again on a steady cycle (the mole peeks out at the bottom). Use Phase to make staircases of them.',
  props: { height: CN('Lift height (m)', 3, 0.5, 20, 0.25, 'How high it rises'), period: CN('Cycle (s)', 4, 1, 30, 0.25, 'Seconds per up-and-down'), phase: CN('Phase', 0, 0, 1, 0.05, 'Offset in the cycle (0 to 1)') },
  colliders: () => [box(2.4, 1.1, 2.4, [0, 0, 0])],
  buildMesh: (part, kit) => { const g = kit.group(); g.add(kit.cyl(1.2, 1.25, 1.1, MW.dirt, 16)); g.add(at(kit.cyl(1.15, 1.2, 0.08, MW.grass, 16), 0, 1.06, 0)); for (let i = 0; i < 6; i++) { const a = i * 1.05; g.add(at(kit.blob(0.2, MW.burrow, undefined, 1, 0.6, 1), Math.sin(a) * 1.22, 0.2 + (i % 3) * 0.25, Math.cos(a) * 1.22)); } const mole = kit.group(); mole.name = 'mole'; mole.position.set(1.2, 0, 0.6); mole.add(kit.blob(0.3, 0x6a5a7a, undefined, 1, 1, 1)); mole.add(at(kit.sphere(0.07, MW.pink), 0, 0.4, 0.27)); g.add(mole); return g; },
  create: (part, ctx) => new MoleLift(part, ctx) });

// ================================================================== 16. Rain Barrel
class RainBarrel extends Mech {
  constructor(part, ctx) { super(part, ctx); this.reach = Math.max(2, num(part, 'reach', 8)); this.refill = Math.max(0.5, num(part, 'refill', 6)); this.full = true; this.flowT = 0; this.wait = 0; this.tip = this.object3D.getObjectByName('tip'); this.src = { alive: true, waters: (pos) => this.flowT > 0 && this.inStream(pos) }; liveSet(ctx, 'meadow_water').add(this.src); }
  inStream(pos) { const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), dx = pos.x - this.pos.x, dz = pos.z - this.pos.z, a = dx * fx + dz * fz; return a > 0 && a < this.reach && Math.abs(dx * fz - dz * fx) < 1.5 && pos.y <= this.pos.y + 1.5; }
  onHit() { if (!this.full) return false; this.full = false; this.flowT = 3; this.wait = this.refill; this.sfx('splash', { pitch: 0.8 }); fire(this.ctx, 'barrelTipped', { entity: this }); return true; }
  onRuleAction(verb) { if (verb === 'toggle' || verb === 'tip') return this.onHit(); return false; }
  step(dt) {
    if (this.flowT > 0) { this.flowT -= dt; if ((this._sf = (this._sf || 0) - dt) <= 0) { this._sf = 0.08; for (let s = 1; s < this.reach; s += 2) this.burst('splash', this.world(0, 0.2, s), { count: 1, size: 0.4 }); } }
    else if (!this.full) { this.wait -= dt * (this.ctx.weather?.wet ? 4 : 1); if (this.wait <= 0) { this.full = true; this.sfx('drip', { pitch: 1.2 }); } }
    if (this.tip) this.tip.rotation.x += ((this.flowT > 0 ? 0.9 : 0) - this.tip.rotation.x) * Math.min(1, dt * 6);
  }
  dispose() { this.src.alive = false; liveSet(this.ctx, 'meadow_water').delete(this.src); }
}
const barrel = M({ id: 'meadow_rain_barrel', label: 'Rain Barrel', size: [1.4, 1.6, 1.4], tags: ['barrel', 'water', 'rain', 'tip', 'stream', 'grow'],
  description: 'A wooden rain barrel on a stand. Hit it (or a rule tips it) and it pours a stream along its facing that waters every Sprout Block and Beanstalk Seed in the stream. Refills over time, fast in the rain.',
  props: { reach: CN('Stream length (m)', 8, 2, 24, 0.5, 'How far the water runs'), refill: CN('Refills in (s)', 6, 0.5, 60, 0.5, 'Before it can pour again') }, emits: ['barrelTipped'], accepts: ['tip', 'toggle'],
  colliders: () => [cyl(0.65, 1.5, [0, 0, 0])],
  buildMesh: (part, kit) => { const g = kit.group(); const tip = kit.group(); tip.name = 'tip'; tip.position.set(0, 0.3, -0.6); const b = kit.group(); b.position.z = 0.6; b.add(kit.cyl(0.62, 0.55, 1.3, MW.wood, 14)); for (const y of [0.15, 0.65, 1.15]) b.add(at(kit.torus(0.6, 0.04, 0x6a6f79), 0, y - 0.64, 0, Math.PI / 2)); b.add(at(kit.cyl(0.56, 0.56, 0.04, 0x6ab8e8, 14), 0, 1.2, 0)); tip.add(b); g.add(tip); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(at(kit.box(0.1, 0.3, 0.1, MW.bark), sx * 0.4, 0, sz * 0.4)); return g; },
  create: (part, ctx) => new RainBarrel(part, ctx) });

// ================================================================== 17. Wishing Well (crank the bucket up)
class Well extends Mech {
  constructor(part, ctx) { super(part, ctx); this.H = Math.max(2, num(part, 'height', 8)); this.sinkT = Math.max(1, num(part, 'sink', 10)); this.lv = 0; this.target = 0; this.pad = null; this.crank = this.object3D.getObjectByName('crank'); this.pv = this.object3D.getObjectByName('preview'); if (this.pv) this.pv.visible = false; }
  onHit() { this.target = Math.min(1, this.lv + 0.34); this.sfx('click', { pitch: 1 + this.lv * 0.5 }); return true; }
  onRuleAction(verb) { if (verb === 'raise' || verb === 'toggle') { this.target = 1; return true; } return false; }
  step(dt) {
    if (!this.pad) this.pad = spawnPad(this.ctx, 'bucket', this.world(0, 0.5, 0));
    const p = this.player; if (p && this.ctx.input?.action?.pressed && near(p.pos, this.world(1.6, 0, 0), 1.6)) { this.ctx.input.action.pressed = false; this.onHit(); }
    if (this.lv < this.target) this.lv = Math.min(this.target, this.lv + dt * 1.2); else { this.target = this.lv = Math.max(0, this.lv - dt / this.sinkT); }
    if (this.crank) this.crank.rotation.x = this.lv * 20;
    if (this.pad?.alive !== false && this.pad) this.pad.setPose(this.world(0, 0.5 + this.lv * this.H, 0), this.yaw);
  }
}
const well = M({ id: 'meadow_wishing_well', label: 'Wishing Well', size: [3.4, 3, 2.6], tags: ['well', 'bucket', 'lift', 'crank', 'hit', 'elevator'],
  description: 'A stone well with a big bucket you can stand in. Turn the crank (Interact beside it, or hit the well) and each turn winds the bucket a third of the way up its height; let go and it slowly sinks back.',
  props: { height: CN('Lift height (m)', 8, 2, 30, 0.5, 'How high the bucket goes'), sink: CN('Sinks back in (s)', 10, 1, 60, 1, 'From the top to the bottom') }, accepts: ['raise', 'toggle'],
  colliders: () => [...Array.from({length:12},(_,i)=>{
      const a=i*TAU/12, s=Math.sin(a), c=Math.cos(a);
      return poly([[-.35,-.2],[.35,-.2],[.35,.2],[-.35,.2]].map(([x,z])=>[x*c+z*s,z*c-x*s]),1,[s*1.15,0,c*1.15]);
    }),...[-1,1].flatMap(side=>[box(.14,2.8,.14,[side*1.25,1,0]),box(.64,.12,1.6,[side*1.25,3.6,0])]),
    box(2.6,.2,.2,[0,3.1,-.98])],
  buildMesh: (part, kit) => { const g = kit.group(); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.add(at(kit.roundedBox(0.7, 1, 0.4, 0.06, i % 2 ? MW.stone : 0xa8aeb6), Math.sin(a) * 1.15, 0, Math.cos(a) * 1.15, 0, a)); } for (const sx of [-1, 1]) g.add(at(kit.box(0.14, 2.8, 0.14, MW.bark), sx * 1.25, 1, 0)); // Two eaves flank the bucket shaft. The platform can now rise through it.
    for(const side of [-1,1])g.add(at(kit.box(.64,.12,1.6,MW.red),side*1.25,3.6,0));
    const crank = kit.group(); crank.name = 'crank'; crank.position.set(0, 3.2, -.98); crank.add(at(kit.cyl(0.1, 0.1, 2.6, MW.wood, 8), 1.3, 0, 0, 0, 0, Math.PI / 2)); g.add(crank); g.add(at(kit.box(0.08, 0.5, 0.08, MW.bark), 1.35, 2.95, -.98)); g.add(at(kit.box(0.08, 0.08, 0.4, MW.bark), 1.35, 2.95, -.78));
    const pv = kit.group(); pv.name = 'preview'; pv.add(at(kit.cyl(0.8, 0.7, 0.3, MW.wood, 14), 0, 0.5, 0)); g.add(pv); return g; },
  create: (part, ctx) => new Well(part, ctx) });

// ================================================================== 18. Bellflower Spring (chain bounces)
class Bell extends Mech {
  constructor(part, ctx) { super(part, ctx); this.base = num(part, 'bounce', 14); this.ch = chan(part, 'channel', ''); this.tier = 0; this.lastT = -9; this.cd = 0; this.cup = this.object3D.getObjectByName('cup'); }
  step(dt) {
    this.cd -= dt; const p = this.player, l = this.playerLocal(); const now = this.ctx.time || this.t;
    if (this.cd <= 0 && p && l && Math.hypot(l.x, l.z) < 1.2 && l.y > 1.2 && l.y < 1.9 && (p.vel?.y ?? 0) <= 0.5) {
      this.tier = now - this.lastT < 1.4 ? Math.min(2, this.tier + 1) : 0; this.lastT = now; this.cd = 0.3;
      p.bounce(this.base * [1, 1.3, 1.65][this.tier]); this.sfx('bell', { pitch: [1, 1.26, 1.5][this.tier] }); this.burst('sparkle', this.world(0, 1.6, 0), { count: 4 + this.tier * 6, color: [0xb0a0ff, 0xffd23f, 0xffffff][this.tier] });
      if (this.tier === 2) { pulse(this.ctx, this.ch); fire(this.ctx, 'bellChime', { entity: this }); } if (this.cup) this.cup.scale.y = 0.7;
    }
    if (this.cup) this.cup.scale.y += (1 - this.cup.scale.y) * Math.min(1, dt * 10);
  }
}
const bell = M({ id: 'meadow_bellflower_spring', label: 'Bellflower Spring', size: [2.4, 1.6, 2.4], tags: ['spring', 'bounce', 'bell', 'flower', 'chain', 'combo', 'trampoline'],
  description: 'An upturned bellflower that rings and springs you up. Land on bellflowers again within a moment for a higher note and a higher bounce (three tiers): chain them to climb. The third note pulses its channel.',
  props: { bounce: CN('First bounce (m/s)', 14, 6, 30, 0.5, 'Bounce speed of the first note'), channel: CH() }, emits: ['bellChime'],
  colliders: () => [box(2.0, 1.5, 2.0, [0, 0, 0])],
  buildMesh: (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.25, 0.3, 0.6, MW.stem, 8)); for (const sx of [-1, 1]) { const l = leafPad(kit, 0.5); l.position.set(sx * 0.7, 0.15, 0); g.add(l); } const cup = kit.group(); cup.name = 'cup'; cup.position.y = 0.5; cup.add(kit.cyl(1.15, 0.45, 1.0, 0x9a80f0, 16)); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; cup.add(at(kit.cone(0.3, 0.35, 0x9a80f0, 6), Math.sin(a) * 1.05, 0.95, Math.cos(a) * 1.05)); } cup.add(at(kit.cyl(1.0, 1.0, 0.04, 0xd8ccff, 16), 0, 0.98, 0)); g.add(cup); return g; },
  create: (part, ctx) => new Bell(part, ctx) });

// ================================================================== 19. Pollen Updraft
class Updraft extends Mech {
  constructor(part, ctx) { super(part, ctx); this.h = Math.max(2, num(part, 'height', 10)); this.lift = num(part, 'lift', 9); this.per = Math.max(0, num(part, 'period', 0)); this.onFor = Math.max(0.2, num(part, 'onTime', 2)); this.col = this.object3D.getObjectByName('column'); }
  active() { if (this.per <= 0) return true; return mod(this.ctx.time || 0, this.per) < this.onFor; }
  step(dt) {
    const on = this.active(); if (this.col) { this.col.visible = on; this.col.rotation.y += dt; }
    const p = this.player; if (!on || !p) return; const l = this.playerLocal(); if (!l || Math.hypot(l.x, l.z) > 1.4 || l.y < 0.3 || l.y > this.h) return;
    p.vel.y += (this.lift - p.vel.y) * Math.min(1, dt * 4); if (p.grounded) { p.grounded = false; if (p.body) p.body.grounded = false; }
  }
}
const updraft = M({ id: 'meadow_pollen_updraft', label: 'Pollen Updraft', size: [3, 10, 3], tags: ['updraft', 'wind', 'pollen', 'lift', 'column', 'flower', 'float'],
  description: 'A giant open sunflower breathing out a column of warm golden pollen: step into the column and you float up it. Give it a period to make it puff on and off.',
  props: { height: CN('Column height (m)', 10, 2, 40, 0.5, 'How high the pollen carries you'), lift: CN('Lift speed (m/s)', 9, 2, 20, 0.5, 'Upward speed inside'), period: CN('Puff period (s)', 0, 0, 30, 0.5, '0 = always on'), onTime: CN('On for (s)', 2, 0.2, 30, 0.1, 'Part of each period it blows') },
  colliders: () => [cyl(0.9, 0.5, [0, 0, 0])],
  buildMesh: (part, kit) => { const H = Math.max(2, num(part, 'height', 10)); const g = kit.group(); g.add(kit.cyl(1.0, 1.1, 0.5, MW.stem, 14)); const f = flower(kit, 1.4, MW.sun, MW.bark, 12); f.position.y = 0.5; g.add(f); const col = kit.mesh(new THREE.CylinderGeometry(1.2, 1.4, H, 14, 1, true).translate(0, H / 2 + 0.5, 0), 0xffe680, { transparent: true, opacity: 0.18, depthWrite: false }); col.name = 'column'; col.castShadow = false; g.add(col); return g; },
  create: (part, ctx) => new Updraft(part, ctx) });

export const MECH_DEFS = [PAD, beanstalk, burrow, bloom, dandelion, sprout, lens, windmill, podCannon, honeyWall, reed, sprinkler, catapult, hiveGate, turnstile, moleLift, barrel, well, bell, updraft];
