// frost Wave 4 mechanisms: SNOWCRAFT AND SLIDE (franchises_B.md 3.3). Warmth becomes a resource you carry and place; snow and ice
// become materials you shape. Heat sources register in liveSet(ctx, 'frost_heat') ({pos, r, entity}): Frozen Seals, Freeze Totems
// and Graded Ice read it to thaw, so the maker wires heat by placement, not by channels.
//   Hearth Ring (S)     unlit stone fire ring; lit by fire hits, a Fire Log thrown in, or a Hand Warmer touch. Warms, thaws, signals.
//   Fire Log            carryable fuel (a soaked log will not light until it dries by a fire)
//   Snow Packer (S)     pack rolled snowballs onto it: 1 ball = a step, 3 = a stair, 6 = a tower (player-built terrain); heat melts it
//   Freeze Totem (S)    while on, the lake around it freezes into walkable ice (radius grows); heat or channel off thaws it
//   Graded Ice (S)      white (grip), blue (slippery), black (frictionless: you keep every bit of speed), thin (breaks after 0.6 s)
//   Snow Bridge         looks solid; collapses after N crossings (comes back on retry)
//   Gondola Cabin       walkable cabin with a roof deck: give it a $motion path (or a path track) and it rides the line
//   Sauna Hut (S)       checkpoint + full warmth + 6 s of steam (frost immunity); doubles as the exploration save room
//   Wind Scour          lateral gust across a ridge on a period; snow streamers telegraph it; Ski Fences inside its box block it
import {iceSurface} from '../../gfx/ice.js';
import * as THREE from 'three';
import { box, cyl, sensor, sensorCyl } from '../../collision/shapes.js';
import { Mech, num, bool, str, spawnPart, chanColor, liveSet, despawn } from '../../parts/mech_util.js';
import { defineProp, getProp } from '../../systems/api.js';
import { T, C, ball, glowM, iceM, campfireMesh, snowPile, lanternBall, rockLump } from './models.js';
import { warm } from './foe.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const CH0 = { type: 'channel', label: 'Channel (empty = none)', default: '' };
const N = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const B = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const SEL = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const sig = (ctx, ch) => { try { return !!ctx.signals?.get(ch); } catch (e) { return false; } };
const setSig = (ctx, ch, on) => { if (!ch) return; try { ctx.signals?.set(ch, on); } catch (e) {} };
const isHeat = (h) => h && (h.kind === 'fire' || h.element === 'fire' || h.element === 'sun');
const mech = (id, label, description, size, extra, buildMesh, colliders, Cls) => ({
  id, category: extra.category || 'contraptions', label, description, size, scaleMode: extra.scaleMode || 'none', tier: extra.tier ?? 0,
  tags: ['frost', ...(extra.sig ? ['signature', 'snowcraft'] : []), ...(extra.tags || [])], props: extra.props || {}, emits: extra.emits, accepts: extra.accepts,
  buildMesh, colliders, create: Cls ? (part, ctx) => new Cls(part, ctx) : undefined, hidden: !!extra.hidden,
});
// heat registry: {pos, r, entity}; heatAt(ctx, p) -> true when any lit heat source covers p
export const heatSet = (ctx) => liveSet(ctx, 'frost_heat');
export function heatAt(ctx, p, pad = 0) { for (const h of heatSet(ctx)) { if (h.entity?.alive === false) continue; const r = h.r + pad; if ((h.pos.x - p.x) ** 2 + (h.pos.z - p.z) ** 2 < r * r && Math.abs(h.pos.y - p.y) < r + 2) return true; } return false; }

// ============================================================ Hearth Ring
class HearthRing extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.lit = bool(part, 'lit', false); this.fuel = num(part, 'burn', 0) > 0 ? num(part, 'burn', 0) : Infinity; this.R = num(part, 'radius', 4);
    this.flame = this.object3D.getObjectByName('flame'); this.glowRing = this.object3D.getObjectByName('glowRing'); this.heat = { pos: this.pos, r: this.R, entity: this }; this.setLit(this.lit, true);
  }
  setLit(on, quiet) {
    this.lit = on; if (this.flame) this.flame.visible = on; if (this.glowRing) this.glowRing.visible = on;
    if (on) heatSet(this.ctx).add(this.heat); else heatSet(this.ctx).delete(this.heat);
    setSig(this.ctx, str(this.part, 'channel', ''), on);
    if (!quiet) { this.sfx(on ? 'fire' : 'steam', { pitch: on ? 0.8 : 1.4 }); this.burst(on ? 'fire' : 'steam', this.world(0, 0.6, 0), { count: 14 }); if (on) { try { this.ctx.events?.emit?.('frostHearthLit', { entity: this }); this.ctx.rules?.fire?.('activated', { group: this.part.props?.$group || '', entity: this }); } catch (e) {} } }
  }
  step(dt, ctx) {
    if (this.lit) {
      if (Number.isFinite(this.fuel)) { this.fuel -= dt; if (this.fuel <= 0) { this.setLit(false); this.fuel = 0; } }
      const p = this.player; if (p && p.pos.distanceTo(this.pos) < this.R) warm(ctx, dt * 0.5);
      if (this.flame) { this.flame.scale.set(1 + Math.sin(this.t * 11) * 0.08, 1 + Math.sin(this.t * 7) * 0.15, 1); }
      if ((this._s = (this._s || 0) - dt) <= 0) { this._s = 0.25; this.burst('fire', this.world(0, 0.5, 0), { count: 1 }); }
      return;
    }
    // unlit: a Fire Log thrown in (dry) lights it; a carried Hand Warmer close by does too
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, 1.3, (x) => x.part?.type === 'frost_fire_log' && x.alive !== false && !x.held) || []) { if (e.soaked > 0) { this.sfx('steam', { pitch: 1.8 }); continue; } despawn(ctx, e); this.fuel = num(this.part, 'burn', 0) > 0 ? num(this.part, 'burn', 0) + 30 : Infinity; this.setLit(true); return; }
    const p = this.player; if (p && p.pos.distanceTo(this.pos) < 1.6 && (p._frostWarmer > 0)) this.setLit(true);
  }
  onHit(hit) { if (!this.lit && isHeat(hit)) { this.setLit(true); return true; } if (this.lit && (hit?.kind === 'water' || hit?.element === 'water' || hit?.kind === 'ice')) { this.setLit(false); return true; } return false; }
  onRuleAction(verb) { if (verb === 'turnOn' || verb === 'activate') { this.setLit(true); return true; } if (verb === 'turnOff') { this.setLit(false); return true; } return false; }
  dispose() { heatSet(this.ctx).delete(this.heat); }
}
export const hearthRing = mech('frost_hearth_ring', 'Hearth Ring', 'SIGNATURE: a ring of stones for a bonfire. Light it with fire, a dry Fire Log thrown in, or a Hand Warmer: it warms everyone near, THAWS frozen seals, totem ice and frost walls in its radius, and switches its channel on. Water puts it out.', [2.2, 1.4, 2.2],
  { sig: true, tags: ['fire', 'warmth', 'heat', 'thaw', 'checkpoint', 'switch'], emits: ['activated'], accepts: ['turnOn', 'turnOff'], props: { lit: B('Starts lit', false), radius: N('Warm radius (m)', 4, 1, 16, 0.5, 'Warms and thaws inside this radius'), burn: N('Burns for (s, 0 = forever)', 0, 0, 600, 5), channel: CH0 } },
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const r = rockLump(kit, 0.32, C.rock, 1, 0.7, 1, i % 3 === 0); r.position.set(Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85); g.add(r); }
    for (let i = 0; i < 3; i++) { const l = kit.cyl(0.09, 0.09, 1.1, C.wood, 6); l.rotation.set(Math.PI / 2, (i * Math.PI) / 3, 0); l.position.y = 0.12; g.add(l); }
    const f = campfireMesh(kit, 0.8); f.name = 'flame'; g.add(f); const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.35, 32).rotateX(-Math.PI / 2), kit.mat(C.ember, { emissive: C.ember, transparent: true, opacity: 0.5, depthWrite: false })); ring.name = 'glowRing'; ring.position.y = 0.04; ring.castShadow = false; g.add(ring); return g; },
  () => [cyl(1.1, 0.35)], HearthRing);

// ============================================================ Fire Log (carryable fuel)
const logMesh = (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.22; const l = kit.cyl(0.2, 0.2, 0.9, C.wood, 10); l.rotation.z = Math.PI / 2; l.position.x = 0.45; spin.add(l); for (const x of [-0.45, 0.45]) { const e = kit.cyl(0.18, 0.18, 0.02, 0xd9a66a, 10); e.rotation.z = Math.PI / 2; e.position.set(x + (x > 0 ? 0.01 : -0.01), 0, 0); spin.add(e); } return kit.group(spin); };
export const fireLog = defineProp({ id: 'frost_fire_log', franchise: 'frost', label: 'Fire Log', radius: 0.25, mass: 0.8, bounce: 0.15, shape: 'oval', kickable: true, carry: 'hand', throwSpeed: 12, category: 'items',
  tags: ['log', 'fuel', 'fire', 'wood', 'carry', 'signature'], description: 'Dry pine log: throw it into a Hearth Ring to light it (and keep it burning longer). A log that falls in water will not light until it dries by a fire.', buildMesh: logMesh });
if (fireLog) {
  const base = fireLog.create;
  fireLog.create = (part, ctx) => { const e = base(part, ctx); e.soaked = 0; const up = e.update?.bind(e); e.update = (dt, c) => { up?.(dt, c); if (e.inWater || e.body?.inWater || e.water) e.soaked = 8; else if (e.soaked > 0 && heatAt(ctx, e.pos, 1)) e.soaked -= dt * 4; }; return e; };
}

// ============================================================ Snow Packer
const PACK_TIERS = [[1, 2.4, 0.8], [3, 1.8, 1.6], [6, 1.2, 2.4]]; // [balls needed, width, top height]
class SnowPacker extends Mech {
  constructor(part, ctx) { super(part, ctx); this.n = 0; this.melt = num(part, 'melt', 0); this.mt = 0; this.tiers = [0, 1, 2].map((i) => this.object3D.getObjectByName('tier' + i)); this.apply(true); }
  tierCount() { let k = 0; for (const [need] of PACK_TIERS) if (this.n >= need) k++; return k; }
  apply(quiet) {
    const k = this.tierCount(); this.tiers.forEach((t, i) => { if (t) t.visible = i < k; }); for (let i = 0; i < 3; i++) this.setColEnabled(i, i < k);
    if (k !== this._k && !quiet) { this.sfx('pound', { pitch: 0.7 + k * 0.1 }); this.burst('poof', this.world(0, PACK_TIERS[Math.max(0, k - 1)][2], 0), { count: 18, color: 0xffffff }); if (k >= num(this.part, 'target', 3) / 3 * 3 && this.n >= num(this.part, 'target', 3)) setSig(this.ctx, str(this.part, 'channel', ''), true); }
    if (this.n < num(this.part, 'target', 3)) setSig(this.ctx, str(this.part, 'channel', ''), false);
    this._k = k;
  }
  step(dt, ctx) {
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, 1.5, (x) => (x.part?.type === 'frost_snowball' || x.part?.type === 'frost_giant_snowball') && x.alive !== false && !x.held) || []) {
      const worth = Math.max(1, Math.round((e.r ?? 0.35) / 0.4)); this.n = Math.min(6, this.n + worth); despawn(ctx, e); this.apply(); try { ctx.events?.emit?.('frostPacked', { entity: this, n: this.n }); } catch (er) {}
    }
    if (this.n > 0 && (this.melt > 0 || heatAt(ctx, this.pos, 0.5))) { this.mt += dt * (heatAt(ctx, this.pos, 0.5) ? 6 : 1); const lim = this.melt > 0 ? this.melt : 6; if (this.mt > lim) { this.mt = 0; this.n = this.n >= 6 ? 3 : this.n >= 3 ? 1 : 0; this.burst('steam', this.world(0, 1, 0), { count: 10 }); this.apply(); } }
  }
  onHit(hit) { if (isHeat(hit) && this.n > 0) { this.mt += 2; return true; } return false; }
}
export const snowPacker = mech('frost_snow_packer', 'Snow Packer', 'SIGNATURE: a marked packing pad. Roll snowballs onto it to BUILD terrain: 1 ball = a step, 3 = a stair, 6 = a tower (big snowballs count double). Heat melts it back down; its channel switches on at the target.', [2.6, 0.3, 2.6],
  { sig: true, tags: ['snow', 'build', 'stairs', 'terrain', 'snowball', 'puzzle'], props: { target: N('Balls for the channel', 3, 1, 6, 1), melt: N('Melts after (s, 0 = never)', 0, 0, 300, 5), channel: CH0 } },
  (part, kit) => { const g = kit.group(); const pad = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.3, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), kit.mat(C.wool, { transparent: true, opacity: 0.7, depthWrite: false })); pad.position.y = 0.03; pad.castShadow = false; g.add(pad);
    for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) { const f = kit.cyl(0.05, 0.05, 0.6, C.wool, 5); f.position.set(x, 0, z); g.add(f); }
    PACK_TIERS.forEach(([, w, h], i) => { const t = kit.group(); t.name = 'tier' + i; t.visible = false; const b = kit.roundedBox(w, h - (i ? PACK_TIERS[i - 1][2] : 0), w, 0.18, C.snow); b.position.y = i ? PACK_TIERS[i - 1][2] : 0; t.add(b); g.add(t); });
    return g; },
  () => PACK_TIERS.map(([, w, h], i) => box(w, h - (i ? PACK_TIERS[i - 1][2] : 0), w, [0, i ? PACK_TIERS[i - 1][2] : 0, 0])), SnowPacker);

// ============================================================ Freeze Totem
class FreezeTotem extends Mech {
  constructor(part, ctx) { super(part, ctx); this.R = num(part, 'radius', 6); this.k = 0; this.disc = this.object3D.getObjectByName('disc'); this.eye = this.object3D.getObjectByName('eye'); this.setColEnabled(0, false); }
  want() { const ch = str(this.part, 'channel', ''); if (ch && !sig(this.ctx, ch)) return false; return !heatAt(this.ctx, this.pos, this.R * 0.5); }
  step(dt) {
    const w = this.want(); const k0 = this.k; this.k = Math.max(0, Math.min(1, this.k + (w ? dt / 1.5 : -dt / 0.8)));
    if (this.disc) { const s = Math.max(0.001, this.k); this.disc.scale.set(s, 1, s); this.disc.visible = this.k > 0.01; }
    const solid = this.k > 0.9; if (solid !== this._solid) { this._solid = solid; this.setColEnabled(0, solid); this.sfx(solid ? 'freeze' : 'break', { pitch: solid ? 0.9 : 1.4 }); if (!solid) this.burst('splash', this.world(0, num(this.part, 'level', 0), 0), { count: 12 }); }
    if (this.eye) this.eye.visible = w; if (w && k0 < 1 && (this._f = (this._f || 0) - dt) <= 0) { this._f = 0.1; const a = this.t * 3; this.burst('ice', this.world(Math.cos(a) * this.R * this.k, num(this.part, 'level', 0) + 0.2, Math.sin(a) * this.R * this.k), { count: 2 }); }
  }
}
export const freezeTotem = mech('frost_freeze_totem', 'Freeze Totem', 'SIGNATURE: an ice totem on the shore. While it is on (no channel, or its channel on) the water around it freezes into a walkable ice disc; heat nearby (a lit Hearth Ring) or the channel going off thaws it. Set Ice level to the water surface height above its base.', [1.2, 2.6, 1.2],
  { sig: true, tags: ['ice', 'freeze', 'water', 'lake', 'bridge', 'platform'], props: { radius: N('Ice radius (m)', 6, 1, 24, 0.5), level: N('Ice level (m above base)', 0, -6, 6, 0.1, 'Height of the ice surface'), channel: CH0 } },
  (part, kit) => { const g = kit.group(); const R = num(part, 'radius', 6), L = num(part, 'level', 0); const b = kit.cyl(0.4, 0.5, 2.2, iceM(kit, C.iceDeep, 0.92), 6); g.add(b); const top = kit.cone(0.5, 0.6, iceM(kit, C.ice, 0.9), 6); top.position.y = 2.2; g.add(top);
    const eye = ball(kit, 0.16, glowM(kit, 0xbfefff, 1)); eye.name = 'eye'; eye.position.set(0, 1.7, 0.38); eye.castShadow = false; g.add(eye);
    const disc = kit.group(); disc.name = 'disc'; disc.position.y = L - 0.15; disc.visible = false; g.add(disc); const d = kit.cyl(R, R, 0.3, iceM(kit, 0xcff0ff, 0.75), 40); disc.add(d); return g; },
  (part) => [cyl(num(part, 'radius', 6), 0.3, [0, num(part, 'level', 0) - 0.3, 0], { ice: true }), cyl(0.45, 2.2), { ...cyl(0.5, 0.6, [0, 2.2, 0]), top: (u, v) => Math.max(0, 1 - Math.hypot(u, v)) }], FreezeTotem);

// ============================================================ Graded Ice
const GRADES = ['white', 'blue', 'black', 'thin'];
class GradedIce extends Mech {
  constructor(part, ctx) { super(part, ctx); this.grade = str(part, 'grade', 'blue', GRADES); this.load = 0; this.broken = 0; this.sheet = this.object3D.getObjectByName('sheet'); this.keep = null; }
  step(dt) {
    const S = this.part.scale || [1, 1, 1], box3 = { x: 0, z: 0, hx: 1.5, hz: 1.5, top: 0.15 };
    if (this.grade === 'thin') {
      if (this.broken > 0) { this.broken -= dt; if (this.broken <= 0) { this.setColEnabled(0, true); this.object3D.visible = true; this.load = 0; } return; }
      if (this.standing(box3)) { this.load += dt; if (this.sheet) this.sheet.position.x = Math.sin(this.t * 70) * 0.015 * this.load; } else this.load = Math.max(0, this.load - dt);
      if (this.load > num(this.part, 'time', 0.6)) { this.broken = 6; this.setColEnabled(0, false); this.object3D.visible = false; this.burst('ice', this.world(0, 0.1, 0), { count: 20 * Math.min(4, S[0]) }); this.sfx('break', { pitch: 1.6 }); }
      return;
    }
    if (this.grade === 'black') { // frictionless: hold the hero's horizontal speed while they stand here (steering still turns it)
      const p = this.player; if (p && this.standing(box3)) { const sp = Math.hypot(p.vel.x, p.vel.z); if (this.keep != null && sp < this.keep && sp > 0.05) { const k = this.keep / sp; p.vel.x *= k; p.vel.z *= k; } this.keep = Math.max(sp, (this.keep ?? sp) * 0.999); } else this.keep = null;
    }
  }
}
export const gradedIce = mech('frost_graded_ice', 'Graded Ice', 'SIGNATURE: an ice sheet with a grade. White: full grip. Blue: slippery. Black: nearly invisible and frictionless, you keep every bit of speed. Thin: cracks and breaks 0.6 s after you stand on it (re-freezes).', [3, 0.15, 3],
  { sig: true, scaleMode: 'xz', tags: ['ice', 'floor', 'slippery', 'grip', 'trap', 'platform'], props: { grade: SEL('Grade', GRADES, 'blue', 'White grip, blue slippery, black frictionless, thin breaks'), time: N('Thin: breaks after (s)', 0.6, 0.1, 5, 0.1) } },
  (part, kit) => { const gr = str(part, 'grade', 'blue', GRADES); const col = { white: 0xf2f8ff, blue: 0xa9dcf5, black: 0x2a3f55, thin: 0xd8f4ff }[gr]; const op = { white: 1, blue: 0.9, black: 0.35, thin: 0.55 }[gr];
    const g = kit.group(); const s = kit.tiledBox(3, 0.15, 3, op < 1 ? kit.mat(col, iceSurface(op, { emissive: 0x1a4a6a, emissiveIntensity: 0.2 })) : kit.soilInfo('snow').top, { scale: part?.scale || [1, 1, 1] }); s.name = 'sheet'; g.add(s);
    if (gr === 'thin') for (let i = 0; i < 5; i++) { const c = kit.box(0.04, 0.01, 0.8 + (i % 3) * 0.3, kit.mat(0xffffff, { transparent: true, opacity: 0.6 })); c.position.set(-1 + i * 0.5, 0.155, (i % 2 ? 0.3 : -0.4)); c.rotation.y = i * 0.9; c.castShadow = false; g.add(c); }
    return g; },
  (part) => [box(3, 0.15, 3, [0, 0, 0], str(part, 'grade', 'blue', GRADES) === 'white' ? {} : { ice: true })], GradedIce);

// ============================================================ Snow Bridge
class SnowBridge extends Mech {
  constructor(part, ctx) { super(part, ctx); this.uses = Math.max(1, num(part, 'uses', 2)); this.left = this.uses; this.was = false; this.gone = false; this.deck = this.object3D.getObjectByName('deck'); }
  step(dt) {
    if (this.gone) { if (this.deck && this.deck.visible) { this.deck.position.y -= dt * 8; if (this.deck.position.y < -10) this.deck.visible = false; } return; }
    const on = this.standing({ x: 0, z: 0, hx: 1.2, hz: 4, top: 0.5 });
    if (!on && this.was) { this.left--; this.sfx('break', { pitch: 0.9, volume: 0.5 }); this.burst('poof', this.world(0, 0.5, 0), { count: 10, color: 0xffffff }); if (this.deck) this.deck.scale.y = 0.6 + 0.4 * (this.left / this.uses); }
    this.was = on;
    if (this.left <= 0) { this.gone = true; this.setColEnabled(0, false); this.burst('poof', this.world(0, 0.5, 0), { count: 30, color: 0xffffff }); this.sfx('pound', { pitch: 0.6 }); }
  }
}
export const snowBridge = mech('frost_snow_bridge', 'Snow Bridge', 'A drifted snow bridge that looks solid: it sags every time you cross and collapses after the set number of crossings. Plan your route (it is back on retry).', [2.4, 0.6, 8],
  { tags: ['bridge', 'snow', 'collapse', 'trap', 'route'], scaleMode: 'xyz', props: { uses: N('Crossings', 2, 1, 9, 1) } },
  (part, kit) => { const g = kit.group(); const d = kit.group(); d.name = 'deck'; g.add(d); const b = kit.roundedBox(2.2, 0.55, 8, 0.16, C.snow); d.add(b); const sh = kit.blob(1.2, C.snowShade, undefined, 0.85, 0.12, 2.7); sh.position.y = 0.05; d.add(sh); return g; },
  () => [box(2.2, 0.55, 8)], SnowBridge);

// ============================================================ Gondola Cabin (moves with $motion / a path track)
export const gondolaCabin = mech('frost_gondola_cabin', 'Gondola Cabin', 'A red cable-car cabin with a walk-in floor and a roof deck. Give it a motion path (Motion tool) or a Path Track to ride the line between stations; the cable hanger is drawn above it.', [3, 3.6, 3],
  { tags: ['gondola', 'cable car', 'platform', 'moving', 'ride', 'lift'], tier: 1 },
  (part, kit) => { const g = kit.group(); const floor = kit.roundedBox(3, 0.25, 3, 0.08, C.woodDark); g.add(floor); for (const [x, z, w, d] of [[-1.42, 0, 0.16, 3], [1.42, 0, 0.16, 3], [0, -1.42, 3, 0.16]]) { const wl = kit.box(w, 1.1, d, C.wool); wl.position.set(x, 0.25, z); g.add(wl); const win = kit.box(w === 3 ? 2.4 : 0.18, 0.9, d === 3 ? 2.4 : 0.18, iceM(kit, 0xdff4ff, 0.45)); win.position.set(x, 1.35, z); g.add(win); }
    for (const [x, z] of [[-1.42, -1.42], [1.42, -1.42], [-1.42, 1.42], [1.42, 1.42]]) { const p = kit.box(0.16, 2.6, 0.16, C.wool); p.position.set(x, 0.25, z); g.add(p); }
    const roof = kit.roundedBox(3.3, 0.25, 3.3, 0.1, C.snow); roof.position.y = 2.85; g.add(roof); const arm = kit.box(0.14, 0.7, 0.14, C.metal); arm.position.y = 3.1; g.add(arm); const wheel = kit.cyl(0.25, 0.25, 0.12, C.metal, 12); wheel.rotation.x = Math.PI / 2; wheel.position.y = 3.7; g.add(wheel); return g; },
  () => [box(3, 0.25, 3), box(3.3, 0.25, 3.3, [0, 2.85, 0]), box(0.16, 1.1, 3, [-1.42, 0.25, 0]), box(0.16, 1.1, 3, [1.42, 0.25, 0]), box(3, 1.1, 0.16, [0, 0.25, -1.42])], null);

// ============================================================ Sauna Hut (checkpoint + warmth + steam immunity; exploration save room)
class SaunaHut extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cool = 0; this.steam = this.object3D.getObjectByName('steam'); this.heat = { pos: this.pos, r: 2.5*this.scale.x, entity: this }; heatSet(ctx).add(this.heat); }
  step(dt, ctx) {
    this.cool -= dt; const p = this.player; if (this.steam) this.steam.rotation.y += dt;
    if ((this._s = (this._s || 0) - dt) <= 0) { this._s = 0.4; this.burst('steam', this.world(0.9, 3.2, -0.6), { count: 1 }); }
    if (!p || this.cool > 0) return; const l = this.playerLocal(); if (!l || Math.abs(l.x) > 1.4 || l.z < -1.4 || l.z > 1.6 || l.y < -0.5 || l.y > 2) return;
    this.cool = 4; warm(ctx, 1); try { ctx.game?.setCheckpoint?.(this.world(0, 0.3, 0.2), this.yaw + Math.PI); } catch (e) {} p._frostSteam = 6; try { p.heal?.(99); } catch (e) {}
    this.sfx('steam', { pitch: 0.8 }); this.burst('steam', this.world(0, 1, 0), { count: 20 }); try { ctx.game?.toast?.('Sauna: warmed up, checkpoint saved'); ctx.events?.emit?.('frostSauna', { entity: this }); ctx.rules?.fire?.('activated', { group: this.part.props?.$group || '', entity: this }); } catch (e) {}
    setSig(ctx, str(this.part, 'channel', ''), true);
  }
  dispose() { heatSet(this.ctx).delete(this.heat); }
}
export const saunaHut = mech('frost_sauna_hut', 'Sauna Hut', 'SIGNATURE: a steaming log sauna. Step inside: checkpoint, full warmth, hearts topped up and 6 s of steam that shrugs off freezing. The save room of a snowy exploration map.', [3.4, 3.4, 3.6],
  { sig: true, tags: ['checkpoint', 'save', 'warmth', 'heal', 'building', 'room'], emits: ['activated'], props: { channel: CH0 } },
  (part, kit) => { const g = kit.group(); const wood = kit.soilInfo('wood').side; for (const [x, z, w, d] of [[-1.55, 0, 0.3, 3.4], [1.55, 0, 0.3, 3.4], [0, -1.55, 2.8, 0.3]]) { const b = kit.tiledBox(w, 2.4, d, wood, {}); b.position.set(x, 0, z); g.add(b); }
    for (const sx of [-1, 1]) { const f = kit.tiledBox(.7, 2.4, 0.3, wood, {}); f.position.set(sx * 1.05, 0, 1.55); g.add(f); }
    const roof = kit.roundedBox(4, 0.3, 4.2, 0.1, C.snow); roof.position.y = 2.45; roof.rotation.z = 0.08; g.add(roof); const pipe = kit.cyl(0.14, 0.14, 1, C.metal, 8); pipe.position.set(0.9, 2.5, -0.6); g.add(pipe);
    const bench = kit.box(2.6, 0.12, 0.7, C.wood); bench.position.set(0, 0.5, -1.0); g.add(bench); const stove = kit.roundedBox(0.6, 0.6, 0.6, 0.06, C.rockDark); stove.position.set(-1, 0, 0.6); g.add(stove);
    const glow = ball(kit, 0.15, glowM(kit, C.ember, 1)); glow.position.set(-1, 0.6, 0.6); glow.castShadow = false; g.add(glow); const st = kit.group(); st.name = 'steam'; g.add(st);
    const sign = kit.roundedBox(1.2, 0.35, 0.08, 0.04, C.wool); sign.position.set(0, 2.05, 1.72); g.add(sign); const lamp = lanternBall(kit, C.gold, 0.12); lamp.position.set(1.0, 1.7, 1.8); g.add(lamp); return g; },
  () => [box(0.3, 2.4, 3.4, [-1.55, 0, 0]), box(0.3, 2.4, 3.4, [1.55, 0, 0]), box(2.8, 2.4, 0.3, [0, 0, -1.55]), box(.7, 2.4, 0.3, [-1.05, 0, 1.55]), box(.7, 2.4, 0.3, [1.05, 0, 1.55]), box(4, 0.3, 4.2, [0, 2.4, 0])], SaunaHut);

// ============================================================ Wind Scour
class WindScour extends Mech {
  constructor(part, ctx) { super(part, ctx); this.per = Math.max(0.5, num(part, 'period', 4)); this.on = Math.max(0.2, num(part, 'gust', 1.5)); this.F = num(part, 'force', 9); }
  step(dt, ctx) {
    const c = ((ctx.time ?? this.t) % this.per + this.per) % this.per, gust = c > this.per - this.on, warn = !gust && c > this.per - this.on - 0.7;
    const S = this.part.scale || [1, 1, 1];
    if ((gust || warn) && (this._s = (this._s || 0) - dt) <= 0) { this._s = gust ? 0.03 : 0.12; const z = (((this.t * 7.3) % 1) - 0.5) * 6; this.burst('poof', this.world(-3 + (gust ? (this.t * 13) % 6 : 0), 0.4 + ((this.t * 3.1) % 1) * 1.6, z), { count: 1, color: 0xffffff }); }
    if (!gust) { if (this._g) { this._g = false; } return; } if (!this._g) { this._g = true; this.sfx('whoosh', { pitch: 0.5, volume: 0.6 }); }
    const p = this.player; if (!p) return; const l = this.playerLocal(); if (!l || Math.abs(l.x) > 3 || Math.abs(l.z) > 3 || l.y < -0.5 || l.y > 3) return;
    // a Ski Fence upwind (lower local x) inside the box shelters you
    for (const e of ctx.world?.entitiesInRadius?.(p.pos, 8, (x) => x.part?.type === 'frost_ski_fence') || []) { const fl = this.toLocalPt(e.pos); if (fl.x < l.x && Math.abs(fl.z - l.z) < 3 * (e.part.scale?.[0] || 1) && Math.abs(fl.y - l.y) < 1.5) return; }
    const wx = Math.cos(this.yaw), wz = -Math.sin(this.yaw); p.vel.x += wx * this.F * dt * 4 * (S[0] ? 1 : 1); p.vel.z += wz * this.F * dt * 4;
  }
  toLocalPt(w) { const dx = w.x - this.pos.x, dz = w.z - this.pos.z, c = Math.cos(-this.yaw), s = Math.sin(-this.yaw), S = this.part.scale || [1, 1, 1]; return { x: (dx * c + dz * s) / S[0], y: (w.y - this.pos.y) / S[1], z: (-dx * s + dz * c) / S[2] }; }
}
export const windScour = mech('frost_wind_scour', 'Wind Scour', 'A ridge-top gust zone: every period a sideways gust (toward +X) sweeps across it; snow streamers warn you 0.7 s before. Stand behind a Ski Fence to shelter.', [6, 3, 6],
  { tags: ['wind', 'gust', 'push', 'ridge', 'weather', 'timing'], scaleMode: 'xyz', props: { period: N('Every (s)', 4, 0.5, 30, 0.5), gust: N('Gust (s)', 1.5, 0.2, 10, 0.1), force: N('Force', 9, 1, 30, 0.5) } },
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) { const a = kit.box(1.2, 0.04, 0.04, kit.mat(0xffffff, { transparent: true, opacity: 0.5 })); a.position.set(-2 + i * 1.2, 0.3 + (i % 2) * 0.8, -1.5 + i); a.castShadow = false; g.add(a); const tip = kit.cone(0.1, 0.25, kit.mat(0xffffff, { transparent: true, opacity: 0.5 }), 4); tip.rotation.z = -Math.PI / 2; tip.position.set(-1.3 + i * 1.2, 0.3 + (i % 2) * 0.8, -1.5 + i); g.add(tip); }
    const pole = kit.cyl(0.04, 0.04, 2.2, C.metal, 5); pole.position.set(-2.8, 0, -2.8); g.add(pole); const sock = kit.cone(0.18, 0.7, C.wool, 8); sock.rotation.z = -Math.PI / 2; sock.position.set(-2.45, 2.1, -2.8); g.add(sock); return g; },
  () => [], WindScour);

export const SNOWCRAFT = [hearthRing, fireLog, snowPacker, freezeTotem, gradedIce, snowBridge, gondolaCabin, saunaHut, windScour].filter(Boolean);
