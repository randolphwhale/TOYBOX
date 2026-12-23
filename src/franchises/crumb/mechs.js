// crumb mechanisms. SIGNATURE "Heat & Chill" (heat.js): Hob (channel-lit burner, heat source), Hob Knob (dial switch),
// Butter Slab (melts into a slippery slide), Jelly Mould (liquid jelly you swim in that SETS into a trampoline when chilled),
// Ice Cube (floats on the sink sea, melts near heat), Freezer Vent (chill source), Thermometer (heat -> channel), Kettle
// Geyser (heat it -> steam launch). Plus: Dishwater (rising water escape), Sink Basin, Toaster Pad, Oven Conveyor (oven run),
// Rolling Pin Roller, Mixer Beaters, Spoon Catapult, Cookie Crumble, Drawer Slide, Coaster Plate, Tap, Cake Door, and the
// temporary Toast Platform / Cream Foam that toasters and the Whipped-Cream Cannon leave behind.
import { strikeBtn } from '../../input/strike.js';
import {iceSurface} from '../../gfx/ice.js';
import * as THREE from 'three';
import { box, cyl, sensor, sensorCyl, waterVolume, hazardVolume, ramp, oneWay } from '../../collision/shapes.js';
import { crushPlayer } from '../../systems/hazards.js';
import { Mech, num, bool, str, chan, hurtPlayer, spawnPart, liveSet, chanColor, capsuleHitsPlayer, despawn, toWorld } from '../../parts/mech_util.js';
import { K, C, emis, glass, hobRing, butterPat, cookie, toastSlice, kettleMesh, rollingPinMesh, whiskMesh, spoonMesh, sugarCube, ball, cylC, coneC, named } from './models.js';
import { heatAtLocal, addHeat } from './heat.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _l = new THREE.Vector3();
// allocation-free local -> world point
const wp = (ent, x, y, z, out) => toWorld(ent, _l.set(x, y, z), out);
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const sig = (ctx, ch) => { try { return !!ctx.signals?.get(ch); } catch (e) { return false; } };
const setSig = (ctx, ch, on) => { try { ctx.signals?.set(ch, on); } catch (e) {} };
const CH = (d = 'A') => ({ type: 'channel', label: 'Channel', default: d });
const CH0 = { type: 'channel', label: 'Channel (empty = automatic)', default: '' };
const NUM = (label, d, min, max, step) => ({ type: 'number', label, default: d, min, max, step });
const mech = (id, label, description, size, extra, buildMesh, colliders, Cls) => ({
  id, category: extra.category || 'contraptions', label, description, size, scaleMode: extra.scaleMode || 'none', tier: extra.tier ?? 0, tags: ['kitchen', ...(extra.tags || [])], props: extra.props || {},
  hidden: !!extra.hidden, buildMesh, colliders, create: Cls ? (part, ctx) => new Cls(part, ctx) : undefined,
});
// struck by the player: a friendly projectile nearby, or an attack press within reach
function struckBy(ent, ctx, r = 1.4, cy = 0.5) {
  const c = ent.world(0, cy, 0);
  if ((ctx.world?.entitiesInRadius?.(c, r, (e) => e.isProjectile && e.fromPlayer && e.alive) || []).length) return true;
  // or an attack press next to it (any height from its base up: tall switches like the tap stay reachable on foot)
  const p = ctx.player; if (p && !p.dead && strikeBtn(ctx.input)?.pressed && Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < r + 1.1 && p.pos.y > ent.pos.y - 1.2 && p.pos.y < c.y + 1.5) return true;
  return false;
}
// heat-reactive base: samples the heat field (+ elemental hits) every 0.25 s
class HeatMech extends Mech {
  constructor(part, ctx) { super(part, ctx); this.heat = 0; this.bonus = 0; this._ht = Math.random() * 0.25; this.flammable = false; }
  sampleHeat(dt, ctx, y = 0.6) { if ((this._ht -= dt) <= 0) { this._ht = 0.25; this.heat = heatAtLocal(ctx, this.world(0, y, 0)); } this.bonus *= Math.max(0, 1 - dt * 0.8); return this.heat + this.bonus; }
  onElement(el) { if (el === 'fire') this.bonus = Math.min(3, this.bonus + 1.5); else if (el === 'ice') this.bonus = Math.max(-3, this.bonus - 1.5); }
  onHit(hit) { const el = hit?.element || hit?.kind; if (el === 'fire' || el === 'ice') this.onElement(el); }
}

// ============================================================ 1. HOB (signature: channel-lit burner = heat source)
class Hob extends Mech {
  constructor(part, ctx) { super(part, ctx); this.surfaceFixture = true; this.on = false; this.cold = this.object3D.getObjectByName('cold'); this.hot = this.object3D.getObjectByName('hot'); this.glowD = this.object3D.getObjectByName('glowD'); this.heatR = num(part, 'radius', 4); this.lvl = 0; addHeat(ctx, this); this.vis(false); }
  heatPower() { return this.alive === false ? 0 : this.lvl * num(this.part, 'power', 1.2); }
  heatPos() {
    const out = this._hp ??= new THREE.Vector3(), g = this.ctx.worldRef?.gravity;
    if (!g?.aimPoint) return wp(this, 0, 0.5, 0, out);
    g.aimPoint(this, 0.5 * (this.scale?.y ?? 1), out);
    return g.inFrame ? out.applyQuaternion(g.inFrame.q) : out;
  }
  isOn(ctx) { const ch = str(this.part, 'channel', ''); if (!ch) { const per = num(this.part, 'period', 0); return per > 0 ? (this.t % per) < per * 0.5 : true; } return sig(ctx, ch) !== bool(this.part, 'invert', false); }
  vis(on) { if (this.cold) this.cold.visible = !on; if (this.hot) this.hot.visible = on; if (this.glowD) this.glowD.visible = on; }
  step(dt, ctx) {
    const on = this.isOn(ctx);
    this.setColEnabled(1, on);
    if (on !== this.on) { this.on = on; this.vis(on); this.sfx(on ? 'fire' : 'switch', { volume: 0.5 }); if (on) this.burst('fire', this.world(0, 0.4, 0), { count: 8 }); }
    this.lvl += ((on ? 1 : 0) - this.lvl) * Math.min(1, dt * 3);
    if (on && Math.random() < dt * 6) this.burst('ember', this.world((Math.random() - 0.5) * 1.6, 0.4, (Math.random() - 0.5) * 1.6), { count: 1, color: C.ember });
    if (this.glowD) this.glowD.scale.setScalar(0.9 + Math.sin(this.t * 8) * 0.05);
  }
}
export const hob = mech('crumb_hob', 'Hob Burner', 'SIGNATURE: a stove burner. Lit by its channel (empty = always on, or blinks with a period). When lit it burns the top and HEATS things around it: melts butter, wobbles jelly, boils kettles, melts the Fridge Yeti', [2.4, 0.4, 2.4],
  { tags: ['heat', 'fire', 'stove', 'hazard', 'signal'], props: { channel: CH('A'), invert: { type: 'bool', label: 'Lit when channel OFF', default: false }, period: NUM('Blink period (no channel)', 0, 0, 20, 0.5), power: NUM('Heat power', 1.2, 0.2, 3, 0.1), radius: NUM('Heat radius', 4, 1, 10, 0.5) } },
  (part, kit) => { const F = K(kit); const g = kit.group(F.panel(2.4, 0.3, 2.4, C.hob, 0.08)); const cold = hobRing(kit, 0.95, false); cold.name = 'cold'; cold.position.y = 0.3; cold.visible = false; g.add(cold); const hot = hobRing(kit, 0.95, true); hot.name = 'hot'; hot.position.y = 0.3; g.add(hot);
    const glowD = kit.cyl(1.0, 1.0, 0.02, kit.glow(0xff7a3a, { opacity: 0.5 }), 24); glowD.name = 'glowD'; glowD.position.y = 0.33; glowD.castShadow = false; g.add(glowD); const ind = kit.sphere(0.08, emis(kit, chanColor(chan(part, 'channel', 'A')))); ind.position.set(1.0, 0.3, 1.0); g.add(ind); return g; },
  () => [box(2.4, 0.3, 2.4), hazardVolume(1.9, 0.35, 1.9, 'fire', [0, 0.3, 0])], Hob);

// ============================================================ 2. HOB KNOB (dial switch)
class HobKnob extends Mech {
  constructor(part, ctx) { super(part, ctx); this.dial = this.object3D.getObjectByName('dial'); this.cd = 0; this.wasOn = false; this.timer = 0; this.ang = 0; }
  toggle(ctx) {
    if (this.cd > 0) return; this.cd = 0.45; const ch = chan(this.part); const mode = str(this.part, 'mode', 'toggle');
    if (mode === 'timer') { setSig(ctx, ch, true); this.timer = num(this.part, 'time', 8); } else setSig(ctx, ch, !sig(ctx, ch));
    this.sfx('switch', { pitch: 0.8 }); this.burst('sparkle', this.world(0, 1, 0), { count: 6, color: chanColor(ch) });
  }
  onHit() { this.toggle(this.ctx); }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt; const st = this.standing({ x: 0, z: 0, hx: 0.6, hz: 0.6, top: 0.7 });
    if (st && !this.wasOn) this.toggle(ctx); this.wasOn = st;
    if (struckBy(this, ctx, 1.2, 0.4)) this.toggle(ctx);
    if (this.timer > 0) { this.timer -= dt; if (this.timer <= 0) { setSig(ctx, chan(this.part), false); this.sfx('switch', { pitch: 0.6 }); } }
    const on = sig(ctx, chan(this.part)); this.ang += ((on ? -2.2 : 0) - this.ang) * Math.min(1, dt * 8); if (this.dial) this.dial.rotation.y = this.ang;
  }
}
export const hobKnob = mech('crumb_hob_knob', 'Hob Knob', 'A big stove dial: hop on it or hit it to turn its channel on/off (or on for a while)', [1.2, 0.8, 1.2],
  { tags: ['switch', 'dial', 'signal', 'button'], props: { channel: CH('A'), mode: { type: 'select', label: 'Mode', options: ['toggle', 'timer'], default: 'toggle' }, time: NUM('Timer (s)', 8, 1, 60, 1) } },
  (part, kit) => { const F = K(kit); const g = kit.group(kit.cyl(0.6, 0.65, 0.2, C.steelDark, 20)); for (let i = 0; i < 6; i++) { const t = kit.box(0.05, 0.02, 0.15, i < 3 ? C.ember : C.black); const a = -1 - i * 0.4; t.position.set(Math.sin(a) * 0.55, 0.2, Math.cos(a) * 0.55); t.rotation.y = a; g.add(t); }
    const dial = kit.group(); dial.name = 'dial'; dial.position.y = 0.2; g.add(dial); dial.add(kit.cyl(0.45, 0.5, 0.45, C.porcelain, 16)); const grip = F.panel(0.2, 0.25, 0.85, C.black, 0.06); grip.position.y = 0.45; dial.add(grip); const ptr = kit.box(0.08, 0.03, 0.2, emis(kit, chanColor(chan(part)))); ptr.position.set(0, 0.7, 0.32); dial.add(ptr); return g; },
  () => [cyl(0.6, 0.65)], HobKnob);

// ============================================================ 3. BUTTER SLAB (melts into a slide)
class ButterSlab extends HeatMech {
  constructor(part, ctx) { super(part, ctx); this.m = bool(part, 'melted', false) ? 1 : 0; this.block = this.object3D.getObjectByName('block'); this.slide = this.object3D.getObjectByName('slide'); this.mode = null; this.apply(); }
  apply() {
    const melted = this.m >= 1; if (melted !== this.mode) { this.mode = melted; this.setColEnabled(0, !melted); this.setColEnabled(1, melted); if (melted) { this.sfx('splash', { pitch: 1.6 }); this.burst('splash', this.world(0, 1, 0), { count: 14, color: C.butter }); } }
    if (this.block) { this.block.visible = !melted; this.block.scale.y = Math.max(0.05, 1 - this.m * 0.5); this.block.scale.x = this.block.scale.z = 1 + this.m * 0.06; }
    if (this.slide) this.slide.visible = melted || this.m > 0.7;
  }
  step(dt, ctx) {
    const h = this.sampleHeat(dt, ctx, 1); const rate = num(this.part, 'meltRate', 0.5); const prev = this.m;
    if (h > 0.3) this.m = Math.min(1, this.m + dt * rate * Math.min(2, h)); else if (h < -0.3 && bool(this.part, 'refreeze', true)) this.m = Math.max(0, this.m - dt * rate * 0.7 * Math.min(2, -h));
    if (this.m !== prev || this.t < 0.05) this.apply();
    if (this.m > 0 && this.m < 1 && Math.random() < dt * 8) this.burst('splash', this.world((Math.random() - 0.5) * 2.6, 2.2 - this.m, (Math.random() - 0.5) * 5), { count: 1, color: C.butterMelt });
    if (prev < 1 && this.m >= 1) toast(ctx, 'The butter melted into a SLIDE!');
  }
}
export const butterSlab = mech('crumb_butter_slab', 'Butter Slab', 'SIGNATURE: a wall of cold butter (3x2.5x6). HEAT it (lit hob, chili, fire) and it melts into a slippery slide that whooshes you down toward -Z. Chill it and it sets again', [3, 2.5, 6],
  { tags: ['heat', 'slide', 'butter', 'melt', 'puzzle'], props: { melted: { type: 'bool', label: 'Start melted', default: false }, meltRate: NUM('Melt speed', 0.5, 0.1, 3, 0.1), refreeze: { type: 'bool', label: 'Re-sets in the cold', default: true }, slide: NUM('Slide push', 5, 0, 14, 0.5) } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const block = kit.group(); block.name = 'block'; g.add(block); const b = butterPat(kit, 3, 2.5, 6); block.add(b); for (let i = 0; i < 3; i++) { const p = F.panel(2.9, 0.05, 0.6, 0xffe39a, 0.02); p.position.set(0, 0.6 + i * 0.6, 3.0); block.add(p); }
    const slide = kit.group(); slide.name = 'slide'; slide.visible = bool(part, 'melted', false); g.add(slide); const w = kit.wedge(3, 2.5, 6, kit.mat(C.butterMelt, { emissive: 0x553300, emissiveIntensity: 0.2 })); slide.add(w); const sheen = kit.wedge(1.0, 2.5, 6, kit.mat(0xfff6c0, { emissive: 0x665522, emissiveIntensity: 0.4 })); sheen.position.y = 0.03; slide.add(sheen); for (let i = 0; i < 6; i++) { const d = kit.blob(0.25, C.butterMelt, undefined, 1.4, 0.3, 2); d.position.set(-1.2 + (i % 3) * 1.2, 0, -3.2 + (i > 2 ? 0.4 : 0)); slide.add(d); } return g; },
  (part) => [box(3, 2.5, 6), ramp(3, 2.5, 6, [0, 0, 0], { ice: true, conveyor: [0, -num(part, 'slide', 5)] })], ButterSlab);

// ============================================================ 4. JELLY MOULD (liquid <-> set trampoline)
class JellyMould extends HeatMech {
  constructor(part, ctx) { super(part, ctx); this.set = bool(part, 'startSet', false) ? 1 : 0; this.liq = this.object3D.getObjectByName('liq'); this.solid = this.object3D.getObjectByName('solid'); this.mode = null; this.wob = 0; this.apply(); }
  apply() { const s = this.set >= 1; if (s !== this.mode) { this.mode = s; this.setColEnabled(5, !s); this.setColEnabled(6, s); if (this.liq) this.liq.visible = !s; if (this.solid) this.solid.visible = s; if (this.t > 0.1) { this.sfx(s ? 'bounce' : 'splash'); this.burst(s ? 'sparkle' : 'splash', this.world(0, 1, 0), { count: 12, color: C.jelly }); } } }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', '');
    if (ch) this.set = sig(ctx, ch) ? 1 : 0;
    else { const h = this.sampleHeat(dt, ctx, 1); if (h < -0.3) this.set = Math.min(1, this.set + dt * 0.8); else if (h > 0.3) this.set = Math.max(0, this.set - dt * 0.8); else if (this.set > 0 && this.set < 1) this.set = this.set > 0.5 ? Math.min(1, this.set + dt * 0.3) : Math.max(0, this.set - dt * 0.3); }
    const prevMode = this.mode; this.apply(); if (prevMode === false && this.mode && this.t > 0.1) toast(ctx, 'The jelly SET: boing!');
    if (this.mode && this.standing({ x: 0, z: 0, hx: 1.3, hz: 1.3, top: 1.1 })) this.wob = 1;
    this.wob = Math.max(0, this.wob - dt * 2); if (this.solid) this.solid.scale.set(1 + Math.sin(this.t * 25) * 0.06 * this.wob, 1 - Math.sin(this.t * 25) * 0.1 * this.wob, 1 + Math.sin(this.t * 25) * 0.06 * this.wob);
    if (this.liq) this.liq.position.y = 0.2 + Math.sin(this.t * 2) * 0.02;
    if (!this.mode && this.set > 0.05 && Math.random() < dt * 6) this.burst('ice', this.world((Math.random() - 0.5) * 2, 1.1, (Math.random() - 0.5) * 2), { count: 1 });
  }
}
export const jellyMould = mech('crumb_jelly_mould', 'Jelly Mould', 'SIGNATURE: a mould of runny jelly you can swim in. CHILL it (freezer vent, ice, frost) and it SETS into a super trampoline; heat melts it again. Optional channel: on = set', [3, 1.2, 3],
  { tags: ['chill', 'trampoline', 'jelly', 'bouncy', 'water', 'puzzle'], props: { startSet: { type: 'bool', label: 'Start set', default: false }, channel: CH0, bounce: NUM('Bounce', 21, 10, 34, 1) } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const base = F.panel(3, 0.25, 3, C.porcelain, 0.06); g.add(base); for (const [x, z, w, d] of [[0, 1.4, 3, 0.2], [0, -1.4, 3, 0.2], [1.4, 0, 0.2, 3], [-1.4, 0, 0.2, 3]]) { const wall = F.panel(w, 1.2, d, C.porcelain, 0.05); wall.position.set(x, 0, z); g.add(wall); }
    for (const [x, z, w, d] of [[0, 1.42, 3.04, 0.22], [0, -1.42, 3.04, 0.22], [1.42, 0, 0.22, 3.04], [-1.42, 0, 0.22, 3.04]]) { const band = kit.box(w, 0.15, d, C.china); band.position.set(x, 0.95, z); g.add(band); }
    const liq = kit.box(2.6, 0.8, 2.6, kit.mat(C.jelly, { transparent: true, opacity: 0.55, emissive: C.jelly, emissiveIntensity: 0.1 })); liq.name = 'liq'; liq.position.y = 0.2; liq.castShadow = false; g.add(liq);
    const solid = kit.group(); solid.name = 'solid'; solid.position.y = 0.2; g.add(solid); const sb = kit.roundedBox(2.6, 0.95, 2.6, 0.25, kit.mat(C.jelly, { transparent: true, opacity: 0.85, emissive: C.jelly, emissiveIntensity: 0.25 })); solid.add(sb); for (let i = 0; i < 4; i++) { const c = kit.sphere(0.15, C.jam); c.position.set(i % 2 ? 0.7 : -0.7, 0.95, i > 1 ? 0.7 : -0.7); solid.add(c); } return g; },
  (part) => [box(3, 0.25, 3), box(3, 1.2, 0.2, [0, 0, 1.4]), box(3, 1.2, 0.2, [0, 0, -1.4]), box(0.2, 1.2, 3, [1.4, 0, 0]), box(0.2, 1.2, 3, [-1.4, 0, 0]), waterVolume(2.6, 0.8, 2.6, [0, 0.25, 0]), box(2.6, 0.95, 2.6, [0, 0.2, 0], { bouncy: num(part, 'bounce', 21) })], JellyMould);

// ============================================================ 5. ICE CUBE (floats on water, melts near heat) + ICE CHUNK (Yeti drop)
class IceCube extends HeatMech {
  constructor(part, ctx) { super(part, ctx); this.size = 1; this.goneT = 0; this.vy = 0; this.life = num(part, 'life', 0); this.drop = !!this.def?.iceDrop; this.heatR = 2.5; addHeat(ctx, this); this.s0 = this.scale.clone(); }
  heatPower() { return this.alive === false || this.goneT > 0 ? 0 : -0.35 * this.size; }
  heatPos() { return this.pos; }
  step(dt, ctx) {
    if (this.goneT > 0) { this.goneT -= dt; if (this.goneT <= 0) { this.size = 1; this.object3D.visible = true; this.setCollidersEnabled(true); this.setPose(this.home); this.vy = 0; } return; }
    const h = this.sampleHeat(dt, ctx, 0.6) + 0.35 * this.size; // ignore our own chill
    if (h > 0.3) this.size -= dt * num(this.part, 'meltRate', 0.12) * Math.min(2.5, h); else if (h < -0.4 && this.size < 1) this.size = Math.min(1, this.size + dt * 0.05);
    if (this.life > 0) { this.life -= dt; if (this.life <= 0) this.size = Math.min(this.size, 0.2); }
    if (this.size < 0.25) { this.burst('splash', this.world(0, 0.5, 0), { count: 12, color: C.ice }); this.sfx('splash', { pitch: 1.5 }); if (this.drop) { despawn(ctx, this); return; } this.object3D.visible = false; this.setCollidersEnabled(false); this.goneT = num(this.part, 'respawn', 5); return; }
    this.scale.set(this.s0.x * this.size, this.s0.y * this.size, this.s0.z * this.size);
    // float on water (any water collider, incl. moving dishwater), else fall to the ground
    let surf = null; try { const w = ctx.world?.waterAt?.(_v.set(this.pos.x, this.pos.y + 1, this.pos.z), 30); surf = w ? w.surfaceY : null; } catch (e) {}
    const hgt = 2 * this.s0.y * this.size;
    if ((this._gt2 = (this._gt2 ?? 0) - dt) <= 0) { this._gt2 = 0.3; try { const g = ctx.world?.groundAt?.(this.pos.x, this.pos.z, this.pos.y + 0.3, 40, { ignore: this }); this._gy = g ? g.y : -Infinity; } catch (e) { this._gy = -Infinity; } }
    if (surf !== null && surf > this.pos.y - 0.5 && surf - hgt * 0.35 > (this._gy ?? -Infinity)) { const ty = surf - hgt * 0.35 + Math.sin(this.t * 1.4 + this.home.x) * 0.06; this.vy = 0; _w.set(this.pos.x + Math.sin(this.t * 0.3 + this.home.z) * dt * num(this.part, 'drift', 0.3), this.pos.y + (ty - this.pos.y) * Math.min(1, dt * 3), this.pos.z); this.setPose(_w); }
    else { let gy = null; try { const g = ctx.world?.groundAt?.(this.pos.x, this.pos.z, this.pos.y + 0.2, 40, { ignore: this }); gy = g ? (g.y ?? g) : null; } catch (e) {} if (typeof gy === 'number' && gy < this.pos.y - 0.01) { this.vy -= 25 * dt; _w.copy(this.pos); _w.y = Math.max(gy, this.pos.y + this.vy * dt); if (_w.y === gy) this.vy = 0; this.setPose(_w); } else this.vy = 0; }
    if (h > 0.3 && Math.random() < dt * 5) this.burst('splash', this.world(0, 2, 0), { count: 1, color: C.ice });
  }
}
const iceMesh = (part, kit) => { const g = kit.group(); const m = kit.mat(0xd8f6ff, iceSurface(0.78, { emissive: 0x3a7aa0, emissiveIntensity: 0.15 })); g.add(kit.roundedBox(2, 2, 2, 0.3, m)); const core = kit.roundedBox(1.2, 1.2, 1.2, 0.2, kit.mat(0xffffff, { transparent: true, opacity: 0.4 })); core.position.y = 0.4; core.renderOrder = -1; core.castShadow = false; g.add(core); for (let i = 0; i < 3; i++) { const b = kit.sphere(0.12, kit.mat(0xffffff, { transparent: true, opacity: 0.6 })); b.position.set(-0.5 + i * 0.45, 0.6 + i * 0.3, 0.2); b.renderOrder = -1; g.add(b); } return g; };
export const iceCube = mech('crumb_ice_cube', 'Ice Cube Raft', 'SIGNATURE: a giant slippery ice cube. Floats and bobs on any water (the sink sea, dishwater), melts away near heat and reforms at home. A small chill source', [2, 2, 2],
  { tags: ['chill', 'ice', 'float', 'raft', 'platform'], props: { meltRate: NUM('Melt speed', 0.12, 0.02, 1, 0.02), respawn: NUM('Reform after (s)', 5, 1, 30, 1), drift: NUM('Drift', 0.3, 0, 2, 0.1) } },
  iceMesh, () => [box(2, 2, 2, [0, 0, 0], { ice: true })], IceCube);
export const iceChunk = { ...mech('crumb_ice_chunk', 'Ice Chunk', 'A falling chunk of ice (Fridge Yeti slam): lasts a few seconds', [2, 2, 2], { hidden: true, props: { life: NUM('Life', 8, 1, 30, 1) } }, iceMesh, () => [box(2, 2, 2, [0, 0, 0], { ice: true })], IceCube), iceDrop: true };

// ============================================================ 6. FREEZER VENT (chill source)
class FreezerVent extends Mech {
  constructor(part, ctx) { super(part, ctx); this.heatR = num(part, 'radius', 4.5); this.lvl = 0; addHeat(ctx, this); this.fan = this.object3D.getObjectByName('fan'); }
  heatPower() { return this.alive === false ? 0 : -this.lvl * num(this.part, 'power', 1.3); }
  heatPos() { return wp(this, 0, 0.8, 0, this._hp || (this._hp = new THREE.Vector3())); }
  step(dt, ctx) { const ch = str(this.part, 'channel', ''); const on = ch ? sig(ctx, ch) !== bool(this.part, 'invert', false) : true; this.lvl += ((on ? 1 : 0) - this.lvl) * Math.min(1, dt * 2); if (this.fan) this.fan.rotation.y += dt * 8 * this.lvl; if (on && Math.random() < dt * 10) this.burst('ice', this.world((Math.random() - 0.5) * 1.6, 0.6 + Math.random(), (Math.random() - 0.5) * 1.6), { count: 1 }); }
}
export const freezerVent = mech('crumb_freezer_vent', 'Freezer Vent', 'SIGNATURE: a frosty vent that CHILLS everything nearby: sets jelly, re-sets butter, grows ice cubes, cools hobs nearby. Channel optional (empty = always on)', [2, 0.8, 2],
  { tags: ['chill', 'cold', 'ice', 'vent', 'signal'], props: { channel: CH0, invert: { type: 'bool', label: 'On when channel OFF', default: false }, power: NUM('Chill power', 1.3, 0.2, 3, 0.1), radius: NUM('Chill radius', 4.5, 1, 10, 0.5) } },
  (part, kit) => { const F = K(kit); const g = kit.group(F.panel(2, 0.6, 2, 0xd8eef8, 0.1)); for (let i = 0; i < 5; i++) { const s = kit.box(1.6, 0.05, 0.12, C.steelDark); s.position.set(0, 0.6, -0.7 + i * 0.35); g.add(s); } const fan = kit.group(); fan.name = 'fan'; fan.position.y = 0.3; g.add(fan); for (let i = 0; i < 4; i++) { const b = kit.box(1.2, 0.04, 0.25, C.ice); b.rotation.y = (i * Math.PI) / 4; fan.add(b); }
    for (let i = 0; i < 6; i++) { const ic = kit.cone(0.08, 0.3, C.ice, 5); ic.rotation.x = Math.PI; ic.position.set(-0.9 + i * 0.36, 0.3, 1.02); g.add(ic); } const frost = kit.cyl(1.4, 1.4, 0.02, kit.glow(0xbfefff, { opacity: 0.35 }), 20); frost.position.y = 0.01; frost.castShadow = false; g.add(frost); return g; },
  () => [box(2, 0.65, 2)], FreezerVent);

// ============================================================ 7. THERMOMETER (heat -> channel)
class Thermometer extends HeatMech {
  constructor(part, ctx) { super(part, ctx); this.surfaceFixture = true; this.bar = this.object3D.getObjectByName('bar'); this.on = false; }
  step(dt, ctx) {
    const h = this.sampleHeat(dt, ctx, 0.4); const thr = num(this.part, 'threshold', 0.5); const cold = str(this.part, 'mode', 'hot') === 'cold';
    const on = cold ? h < -thr : h > thr; const ch = chan(this.part);
    if (on !== this.on) { this.on = on; setSig(ctx, ch, on); this.sfx(on ? 'unlock' : 'switch', { pitch: cold ? 1.4 : 1 }); this.burst('sparkle', this.world(0, 2.4, 0), { count: 8, color: chanColor(ch) }); }
    if (this.bar) { const k = Math.max(0.05, Math.min(1, 0.5 + h * 0.35)); this.bar.scale.y += (k - this.bar.scale.y) * Math.min(1, dt * 4); }
  }
}
export const thermometer = mech('crumb_thermometer', 'Thermometer', 'Reads the Heat & Chill field at its bulb: turns its channel ON when hot enough (or cold enough in cold mode). Link hobs, vents and doors!', [0.8, 2.8, 0.8],
  { tags: ['heat', 'chill', 'sensor', 'signal', 'logic'], props: { channel: CH('B'), mode: { type: 'select', label: 'Trigger when', options: ['hot', 'cold'], default: 'hot' }, threshold: NUM('Threshold', 0.5, 0.1, 2, 0.1) } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const back = F.panel(0.7, 2.6, 0.15, C.porcelain, 0.12); g.add(back); const tube = kit.cyl(0.12, 0.12, 2.0, glass(kit, 0xffffff, 0.4), 10); tube.position.set(0, 0.45, 0.12); g.add(tube); const bulb = kit.sphere(0.22, C.jam); bulb.position.set(0, 0.1, 0.12); g.add(bulb);
    const bar = kit.cyl(0.07, 0.07, 1.9, emis(kit, C.jam, 0.5), 8); bar.name = 'bar'; bar.position.set(0, 0.45, 0.12); bar.scale.y = 0.5; g.add(bar); for (let i = 0; i < 7; i++) { const t = kit.box(0.15, 0.03, 0.02, i < 3 ? C.china : C.ember); t.position.set(0.22, 0.6 + i * 0.25, 0.1); g.add(t); } const ind = kit.sphere(0.08, emis(kit, chanColor(chan(part, 'channel', 'B')))); ind.position.set(0, 2.5, 0.1); g.add(ind); return g; },
  () => [box(0.7, 2.6, 0.3)], Thermometer);

// ============================================================ 8. KETTLE GEYSER (heat it -> steam launch)
class KettleGeyser extends HeatMech {
  constructor(part, ctx) { super(part, ctx); this.surfaceFixture = true; this.press = 0; this.blowT = 0; this.lid = this.object3D.getObjectByName('lid'); }
  step(dt, ctx) {
    const h = this.sampleHeat(dt, ctx, 0.3); const per = num(this.part, 'period', 0); const ch = str(this.part, 'channel', '');
    const heating = h > 0.35 || (ch && sig(ctx, ch)) || (per > 0 && !ch);
    if (this.blowT > 0) {
      this.blowT -= dt; if (this.lid) this.lid.position.y = 1.6 + Math.sin(this.t * 40) * 0.08;
      if (Math.random() < dt * 30) this.burst('smoke', this.world(0, 1.8 + Math.random() * 3, 0), { count: 2, color: 0xffffff, size: 1.4 });
      const p = this.player; if (p) { const l = this.playerLocal(); if (l && Math.hypot(l.x, l.z) < 1.1 && l.y > 1.2 && l.y < 9) { try { p.bounce?.(num(this.part, 'power', 20)); } catch (e) {} } }
      if (this.blowT <= 0 && this.lid) this.lid.position.y = 1.32;
      return;
    }
    this.press = Math.min(1, Math.max(0, this.press + (heating ? dt / (per > 0 && !ch && h <= 0.35 ? per : num(this.part, 'boil', 2.5)) : -dt * 0.3)));
    if (this.lid) this.lid.position.y = 1.32 + (this.press > 0.7 ? Math.abs(Math.sin(this.t * 25)) * 0.06 : 0);
    if (this.press > 0.5 && Math.random() < dt * 4 * this.press) this.burst('smoke', this.world(0, 1.6, 0.9), { count: 1, color: 0xffffff });
    if (this.press >= 1) { this.press = 0; this.blowT = num(this.part, 'blow', 1.6); this.sfx('whistle', { pitch: 1.3 }); this.sfx('whoosh'); }
  }
}
export const kettle = mech('crumb_kettle_geyser', 'Kettle Geyser', 'A mint kettle: HEAT it (stand it on a lit hob) and it boils, whistles and blasts a steam column from its lid that launches you sky-high. Channel or blink period also boil it', [1.8, 1.6, 1.8],
  { tags: ['heat', 'launcher', 'steam', 'geyser', 'spring'], props: { channel: CH0, period: NUM('Boil by itself every (s, 0 = needs heat)', 0, 0, 20, 0.5), power: NUM('Launch power', 20, 10, 34, 1), boil: NUM('Boil time on heat (s)', 2.5, 0.5, 10, 0.5), blow: NUM('Steam time (s)', 1.6, 0.5, 5, 0.1) } },
  (part, kit) => { const g = kettleMesh(kit, 1); const lid = g.children[1]; if (lid) { lid.name = 'lid'; } return g; },
  () => [cyl(0.8, 1.4), sensorCyl(1.0, 6, [0, 1.6, 0])], KettleGeyser);

// ============================================================ 9. DISHWATER (rising water: escape set piece)
const DW_H = 14;
class Dishwater extends Mech {
  constructor(part, ctx) { super(part, ctx); this.low = num(part, 'low', 0.6); this.high = Math.max(this.low + 0.5, num(part, 'high', 6)); this.level = this.low; this.vis = this.object3D.getObjectByName('vis'); if (this.vis) this.vis.position.y = 0; this.started = false; this.place(); this.bubT = 0; }
  place() { this.setPose(_w.set(this.home.x, this.home.y + this.level - DW_H, this.home.z), this.yaw0); }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', ''); const mode = str(this.part, 'mode', 'channel'); let tg;
    if (mode === 'rise' && this.started && (!this.ctx.player || this.ctx.player.dead)) { this.started = false; this.level = this.low; this.place(); }
    if (mode === 'rise') { const p = this.player; if (!this.started && p) { const l = this.playerLocal(); if (l && Math.abs(l.x) < num(this.part, 'w', 8) / 2 + 2 && Math.abs(l.z) < num(this.part, 'd', 8) / 2 + 2) { this.started = true; toast(ctx, 'The dishwater is RISING! Climb!'); this.sfx('splash', { pitch: 0.5 }); } } tg = this.started ? this.high : this.low; }
    else if (mode === 'tide') { const per = num(this.part, 'period', 12); const k = 0.5 - 0.5 * Math.cos((this.t / per) * Math.PI * 2); tg = this.low + (this.high - this.low) * k; }
    else tg = ch && sig(ctx, ch) ? this.high : this.low;
    const sp = num(this.part, 'speed', 0.5); const prev = this.level; this.level += Math.sign(tg - this.level) * Math.min(Math.abs(tg - this.level), sp * dt * (mode === 'tide' ? 4 : 1));
    if (this.level !== prev || this.t < 0.05) this.place();
    if ((this.bubT -= dt) <= 0) { this.bubT = 0.3; const w = num(this.part, 'w', 8), d = num(this.part, 'd', 8); this.burst('bubble', this.world((Math.random() - 0.5) * w, DW_H + 0.05, (Math.random() - 0.5) * d), { count: 1, color: C.soap }); }
  }
  onRespawn() { this.started = false; }
}
export const dishwater = mech('crumb_dishwater', 'Dishwater', 'Soapy sink water you can swim in. Modes: channel (raise when on), tide (rises and falls), rise (starts rising when you come near: ESCAPE THE RISING DISHWATER). Ice cubes float on it', [8, 1, 8],
  { tags: ['water', 'rising', 'sink', 'escape', 'swim'], tier: 1, props: { mode: { type: 'select', label: 'Mode', options: ['channel', 'tide', 'rise'], default: 'channel' }, channel: CH('C'), low: NUM('Low level', 0.6, 0, 10, 0.1), high: NUM('High level', 6, 0.5, 40, 0.5), speed: NUM('Rise speed (m/s)', 0.5, 0.1, 4, 0.1), period: NUM('Tide period', 12, 3, 60, 1), w: NUM('Width', 8, 2, 40, 1), d: NUM('Depth', 8, 2, 40, 1) } },
  (part, kit) => { const w = num(part, 'w', 8), d = num(part, 'd', 8); const g = kit.group(); const vis = kit.group(); vis.name = 'vis'; vis.position.y = num(part, 'low', 0.6) - DW_H; g.add(vis); const body = kit.box(w, DW_H, d, kit.mat(0x8fd8f0, { transparent: true, opacity: 0.55 })); body.castShadow = false; vis.add(body); const top = kit.box(w, 0.05, d, kit.mat(0xd6f4ff, { transparent: true, opacity: 0.6, emissive: 0x3a8ab0, emissiveIntensity: 0.15 })); top.position.y = DW_H - 0.02; top.castShadow = false; vis.add(top);
    for (let i = 0; i < 9; i++) { const b = kit.sphere(0.25 + (i % 3) * 0.15, kit.mat(0xffffff, { transparent: true, opacity: 0.7 })); b.position.set(((i * 37) % 10) / 10 * w - w / 2 + 0.4, DW_H - 0.1, ((i * 53) % 10) / 10 * d - d / 2 + 0.4); b.castShadow = false; vis.add(b); } return g; },
  (part) => [waterVolume(num(part, 'w', 8), DW_H, num(part, 'd', 8))], Dishwater);

// sink basin scenery (porcelain walls around a sink sea)
export const sinkBasin = mech('crumb_sink_basin', 'Sink Basin', 'A huge porcelain sink: walls all round with a steel rim and plug. Fill it with Dishwater for a sink sea', [10, 4, 10],
  { category: 'land', scaleMode: 'xyz', tags: ['scenery', 'sink', 'basin', 'walls', 'porcelain'] },
  (part, kit) => { const F = K(kit); const g = kit.group(F.panel(10, 0.4, 10, C.porcelain, 0.1)); for (const [x, z, w, d] of [[0, 4.6, 10, 0.8], [0, -4.6, 10, 0.8], [4.6, 0, 0.8, 8.4], [-4.6, 0, 0.8, 8.4]]) { const wall = F.panel(w, 4, d, C.porcelain, 0.15); wall.position.set(x, 0, z); g.add(wall); const rim = F.trim(w + 0.05, 0.12, d + 0.05, C.steel); rim.position.set(x, 3.95, z); g.add(rim); }
    const plug = kit.cyl(0.5, 0.5, 0.1, C.steelDark, 16); plug.position.y = 0.4; g.add(plug); const chain = kit.cyl(0.03, 0.03, 3, C.steel, 4); chain.position.set(0.5, 0.5, 0); chain.rotation.z = 1.2; g.add(chain); return g; },
  () => [box(10, 0.4, 10), box(10, 4, 0.8, [0, 0, 4.6]), box(10, 4, 0.8, [0, 0, -4.6]), box(0.8, 4, 8.4, [4.6, 0, 0]), box(0.8, 4, 8.4, [-4.6, 0, 0])], null);

// ============================================================ 10. TOASTER PAD (pop launcher)
class ToasterPad extends Mech {
  constructor(part, ctx) { super(part, ctx); this.st = 'idle'; this.tt = 0; this.toast = this.object3D.getObjectByName('toast'); this.prev = false; }
  step(dt, ctx) {
    this.tt += dt; const ch = str(this.part, 'channel', ''); const sOn = ch ? sig(ctx, ch) : false;
    if (this.st === 'idle') { if (this.standing({ x: 0, z: 0, hx: 0.9, hz: 1.2, top: 1.3 }) || (sOn && !this.prev)) { this.st = 'cook'; this.tt = 0; this.sfx('switch', { pitch: 0.7 }); } if (this.toast) this.toast.position.y = 1.0; }
    else if (this.st === 'cook') { if (this.toast) this.toast.position.y = 1.0 - Math.min(0.35, this.tt); if (Math.random() < dt * 8) this.burst('ember', this.world(0, 1.4, 0), { count: 1, color: C.ember }); if (this.tt > num(this.part, 'delay', 0.9)) { this.st = 'pop'; this.tt = 0; this.sfx('spring', { pitch: 1.2 }); this.burst('smoke', this.world(0, 1.6, 0), { count: 6 }); const l = this.playerLocal(); if (l && Math.abs(l.x) < 1.1 && Math.abs(l.z) < 1.4 && l.y > 0.4 && l.y < 2.6) { try { this.player.bounce?.(num(this.part, 'power', 22)); } catch (e) {} } } }
    else if (this.st === 'pop') { if (this.toast) this.toast.position.y = 0.65 + Math.min(1.2, this.tt * 10) - Math.max(0, this.tt - 0.3) * 2; if (this.tt > 0.8) { this.st = 'idle'; this.tt = 0; } }
    this.prev = sOn;
  }
}
export const toasterPad = mech('crumb_toaster_pad', 'Toaster Launcher', 'A giant toaster: stand on the toast in the slot... POP! It launches you high into the air', [2.4, 1.4, 3],
  { tags: ['launcher', 'spring', 'toaster', 'bounce'], props: { delay: NUM('Cook time', 0.9, 0.2, 4, 0.1), power: NUM('Pop power', 22, 10, 34, 1), channel: CH0 } },
  (part, kit) => { const F = K(kit); const g = kit.group(); for (const x of [-1.05, 1.05]) { const s = F.panel(0.3, 1.3, 3, C.steel, 0.1); s.position.x = x; g.add(s); } for (const z of [-1.35, 1.35]) { const s = F.panel(2.4, 1.3, 0.3, C.steel, 0.1); s.position.z = z; g.add(s); } const band = kit.box(2.44, 0.2, 3.04, C.jam); band.position.y = 0.3; g.add(band); const floor = kit.box(1.8, 0.3, 2.4, 0x333338); g.add(floor);
    const toast = toastSlice(kit, 1.7, 0.3, 2.3); toast.name = 'toast'; toast.position.y = 1.0; g.add(toast); const lever = F.panel(0.3, 0.2, 0.4, C.black, 0.05); lever.position.set(1.3, 0.8, 0); g.add(lever); return g; },
  () => [box(0.3, 1.3, 3, [-1.05, 0, 0]), box(0.3, 1.3, 3, [1.05, 0, 0]), box(2.4, 1.3, 0.3, [0, 0, -1.35]), box(2.4, 1.3, 0.3, [0, 0, 1.35]), box(1.8, 1.0, 2.4)], ToasterPad);

// ============================================================ 11. OVEN CONVEYOR (conveyor-belt oven run)
class OvenConveyor extends Mech {
  constructor(part, ctx) { super(part, ctx); this.heatR = 3; this.on = false; this.flames = this.object3D.getObjectByName('flames'); this.belt = this.object3D.getObjectByName('belt'); addHeat(ctx, this); this.setColEnabled(2, false); }
  heatPower() { return this.on ? 0.8 : 0.2; }
  heatPos() { return wp(this, 0, 1, 0, this._hp || (this._hp = new THREE.Vector3())); }
  step(dt, ctx) {
    const per = num(this.part, 'period', 3); const ph = (this.t % per) / per; const on = ph > 0.55; if (on !== this.on) { this.on = on; this.setColEnabled(2, on); if (on) this.sfx('fire', { volume: 0.5 }); }
    if (this.flames) { this.flames.visible = on || ph > 0.45; this.flames.scale.y = on ? 1 + Math.sin(this.t * 20) * 0.1 : 0.3; }
    if (this.belt) this.belt.position.z = -((this.t * num(this.part, 'speed', 3)) % 1);
    if (on && Math.random() < dt * 15) this.burst('fire', this.world((Math.random() - 0.5) * 3, 0.6, (Math.random() - 0.5) * 2), { count: 1 });
  }
}
export const ovenConveyor = mech('crumb_oven_conveyor', 'Oven Conveyor', 'Set piece: a conveyor belt (moving toward -Z) through an oven arch whose grill flares up on a timer. Time your run!', [4, 3.6, 10],
  { tags: ['conveyor', 'oven', 'fire', 'hazard', 'heat', 'set piece'], tier: 1, props: { speed: NUM('Belt speed', 3, 0, 10, 0.5), period: NUM('Flame period (s)', 3, 1, 10, 0.5) } },
  (part, kit) => { const F = K(kit); const g = kit.group(F.panel(4, 0.45, 10, C.steelDark, 0.06)); const belt = kit.group(); belt.name = 'belt'; g.add(belt); for (let i = 0; i < 11; i++) { const s = kit.box(3.6, 0.05, 0.5, i % 2 ? 0x3a3a44 : 0x55555f); s.position.set(0, 0.45, -5 + i); belt.add(s); }
    for (const x of [-1.9, 1.9]) { const w = F.panel(0.25, 3.6, 4, 0x4a3a3a, 0.05); w.position.set(x, 0, 0); g.add(w); const gl = kit.box(0.27, 1.2, 2.4, kit.mat(0xff9a4a, { transparent: true, opacity: 0.55, emissive: 0xff5a2a, emissiveIntensity: 0.5 })); gl.position.set(x, 1.4, 0); gl.castShadow = false; g.add(gl); } const roof = F.panel(4.1, 0.3, 4, 0x4a3a3a, 0.05); roof.position.y = 3.3; g.add(roof); const win = kit.box(1.6, 1.0, 0.05, kit.mat(0xff9a4a, { transparent: true, opacity: 0.5, emissive: 0xff5a2a, emissiveIntensity: 0.6 })); win.position.set(0, 2.4, 2.02); g.add(win);
    const flames = kit.group(); flames.name = 'flames'; flames.position.y = 0.45; g.add(flames); for (let i = 0; i < 6; i++) { const f = kit.cone(0.35, 1.3, emis(kit, i % 2 ? 0xff7a2a : 0xffc04a, 1), 8); f.position.set(-1.2 + (i % 3) * 1.2, 0, i > 2 ? 0.8 : -0.8); f.castShadow = false; flames.add(f); }
    for (const z of [-4.8, 4.8]) { const r = kit.cyl(0.22, 0.22, 3.8, C.steel, 10); r.rotation.z = Math.PI / 2; r.position.set(1.9, 0.22, z); g.add(r); } g.userData.refs = { belt, flames }; return g; },
  (part) => [box(4, 0.45, 10, [0, 0, 0], { conveyor: [0, -num(part, 'speed', 3)] }), box(0.25, 3.6, 4, [-1.9, 0, 0]), hazardVolume(3.4, 1.4, 3.4, 'fire', [0, 0.45, 0]), box(0.25, 3.6, 4, [1.9, 0, 0]), box(4.1, 0.3, 4, [0, 3.3, 0])], OvenConveyor);

// ============================================================ 12. ROLLING PIN ROLLER (jump over it)
class PinRoller extends Mech {
  constructor(part, ctx) { super(part, ctx); this.pin = this.object3D.getObjectByName('pin'); this.z = 0; }
  step(dt, ctx) {
    const D = num(this.part, 'distance', 6), sp = num(this.part, 'speed', 1); const ph = num(this.part, 'phase', 0);
    const z = Math.sin(this.t * sp * 1.2 + ph) * D * 0.5; const dz = z - this.z; this.z = z;
    if (this.pin) { this.pin.position.z = z; this.pin.rotation.x += dz / 0.7; }
    const L = num(this.part, 'length', 4) / 2; wp(this, -L, 0.7, z, _a); wp(this, L, 0.7, z, _b); wp(this, 0, 0.7, z, _c);
    if (capsuleHitsPlayer(ctx, _a, _b, 0.7)) {
      const sign = dz < 0 ? -1 : 1;
      crushPlayer(ctx, ctx.player, { from: _c, by: this, away: new THREE.Vector3(sign * Math.sin(this.yaw), 0, sign * Math.cos(this.yaw)) });
    }
    if ((this._et = (this._et ?? 0) - dt) <= 0) for (const e of (this._et = 0.1, ctx.world?.entitiesInRadius?.(_c, L, (e) => e.isEnemy && !e.dead && !e.isBoss) || [])) { _v.copy(e.pos).sub(_c); const l = Math.abs(_v.x * Math.cos(this.yaw) - _v.z * Math.sin(this.yaw)); if (l < L && Math.abs(_v.x * Math.sin(this.yaw) + _v.z * Math.cos(this.yaw)) < 0.9) { try { e.onHit?.({ kind: 'crush', from: this, dir: _v.set(0, -1, 0).clone() }, ctx); } catch (err) {} } }
  }
}
export const pinRoller = mech('crumb_rolling_pin_roller', 'Rolling Pin Roller', 'A giant rolling pin that rolls back and forth along Z flattening everything: jump over it! (crushes enemies too)', [4, 1.4, 6],
  { tags: ['hazard', 'roller', 'moving', 'crush'], props: { length: NUM('Length', 4, 2, 12, 0.5), distance: NUM('Roll distance', 6, 1, 20, 0.5), speed: NUM('Speed', 1, 0.2, 3, 0.1), phase: NUM('Phase', 0, 0, 6.28, 0.1) } },
  (part, kit) => { const g = kit.group(); const pin = kit.group(); pin.name = 'pin'; pin.position.y = 0.7; g.add(pin); pin.add(rollingPinMesh(kit, num(part, 'length', 4) + 1, 0.7)); const track = kit.box(0.1, 0.02, num(part, 'distance', 6) + 1.4, kit.glow(0xffffff, { opacity: 0.3 })); track.castShadow = false; g.add(track); g.userData.refs = { pin }; return g; }, () => [], PinRoller);

// ============================================================ 13. MIXER BEATERS (spinning hazard)
class MixerBeaters extends Mech {
  constructor(part, ctx) { super(part, ctx); this.rot = this.object3D.getObjectByName('rot'); this.ang = 0; this.b = [this.object3D.getObjectByName('b0'), this.object3D.getObjectByName('b1')]; }
  step(dt, ctx) {
    const sp = num(this.part, 'speed', 1.4); this.ang += sp * dt; if (this.rot) this.rot.rotation.y = this.ang; for (const b of this.b) if (b) b.rotation.y += dt * 14;
    const R = num(this.part, 'radius', 2.2);
    for (let i = 0; i < 2; i++) { const a = this.ang + i * Math.PI; const lx = Math.sin(a) * R, lz = Math.cos(a) * R; wp(this, lx, 0.1, lz, _a); wp(this, lx, 2.2, lz, _b); if (capsuleHitsPlayer(ctx, _a, _b, 0.55)) { hurtPlayer(ctx, this.world(0, 1, 0), { knockback: true }); } }
  }
}
export const mixerBeaters = mech('crumb_mixer_beaters', 'Mixer Beaters', 'Two whirring whisk beaters circle the stand mixer: time your dash past them', [5.5, 4, 5.5],
  { tags: ['hazard', 'spinner', 'whisk', 'rotating'], props: { speed: NUM('Orbit speed', 1.4, 0.2, 5, 0.1), radius: NUM('Orbit radius', 2.2, 1, 5, 0.1) } },
  (part, kit) => { const F = K(kit); const R = num(part, 'radius', 2.2); const g = kit.group(); const head = F.panel(1.8, 1.0, 1.8, C.jam, 0.3); head.position.y = 3.0; g.add(head); const post = kit.cyl(0.35, 0.45, 3.0, C.jam, 12); g.add(post); const base = F.panel(1.6, 0.3, 1.6, C.jamDark, 0.1); g.add(base);
    const rot = kit.group(); rot.name = 'rot'; g.add(rot); for (let i = 0; i < 2; i++) { const a = i * Math.PI; const arm = kit.box(0.15, 0.15, R, C.steel); arm.position.set(Math.sin(a) * R / 2, 3.0, Math.cos(a) * R / 2); arm.rotation.y = a; rot.add(arm); const b = kit.group(); b.name = 'b' + i; b.position.set(Math.sin(a) * R, 0.1, Math.cos(a) * R); rot.add(b); const w = whiskMesh(kit, 3); w.rotation.x = Math.PI; w.position.y = 2.9; b.add(w); } g.userData.refs = { rot }; return g; },
  () => [cyl(0.45, 3.0), box(1.8, 1, 1.8, [0,3,0]), box(1.6, 0.3, 1.6)], MixerBeaters);

// ============================================================ 14. SPOON CATAPULT
class SpoonCatapult extends Mech {
  constructor(part, ctx) { super(part, ctx); this.arm = this.object3D.getObjectByName('arm'); this.st = 'idle'; this.tt = 0; }
  step(dt, ctx) {
    this.tt += dt;
    if (this.st === 'idle') { if (this.arm) this.arm.rotation.x = 0.25; const l = this.playerLocal(); const on = l && Math.abs(l.x) < 0.9 && l.z > 0.6 && l.z < 2.6 && l.y > -0.2 && l.y < 1.4 && (this.player?.grounded !== false); if (on) { this.st = 'load'; this.tt = 0; this.sfx('switch', { pitch: 0.6 }); } }
    else if (this.st === 'load') { if (this.arm) this.arm.rotation.x = 0.25 + Math.sin(this.tt * 30) * 0.03; if (this.tt > num(this.part, 'delay', 0.6)) { this.st = 'fling'; this.tt = 0; this.sfx('spring', { pitch: 0.8 }); this.sfx('whoosh'); const l = this.playerLocal(); if (l && Math.abs(l.x) < 1.2 && l.z > 0.2 && l.z < 3 && l.y < 2) { const pw = num(this.part, 'power', 1); const f = num(this.part, 'forward', 9) * pw; try { this.player.launch?.(new THREE.Vector3(-Math.sin(this.yaw) * f, 17 * pw, -Math.cos(this.yaw) * f), { lockMs: 300 }); } catch (e) {} } } }
    else if (this.st === 'fling') { if (this.arm) this.arm.rotation.x = 0.25 - Math.min(1.9, this.tt * 18); if (this.tt > 1.0) { this.st = 'reset'; this.tt = 0; } }
    else if (this.st === 'reset') { if (this.arm) this.arm.rotation.x = -1.65 + Math.min(1.9, this.tt * 2.5); if (this.tt > 0.8) { this.st = 'idle'; } }
  }
}
export const spoonCatapult = mech('crumb_spoon_catapult', 'Spoon Catapult', 'Stand in the spoon bowl (the +Z end): it flips and flings you up and backward over its pivot toward -Z', [2, 1.4, 5],
  { tags: ['launcher', 'catapult', 'spoon', 'fling'], props: { delay: NUM('Delay', 0.6, 0.1, 3, 0.1), power: NUM('Power', 1, 0.5, 1.8, 0.1), forward: NUM('Throw distance', 9, 0, 20, 0.5) } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const pivot = kit.group(); g.add(F.panel(1.0, 0.6, 1.0, C.woodDark, 0.1)); const arm = kit.group(); arm.name = 'arm'; arm.position.set(0, 0.65, 0); g.add(arm); const s = spoonMesh(kit, 5.2); s.position.z = 0.1; arm.add(s); const axle = kit.cyl(0.12, 0.12, 1.2, C.steelDark, 8); axle.rotation.z = Math.PI / 2; axle.position.y = 0.6; g.add(axle); void pivot; g.userData.refs = { arm }; return g; },
  () => [box(1.0, 0.6, 1.0)], SpoonCatapult);

// ============================================================ 15. COOKIE CRUMBLE (falls when stood on)
class CookieCrumble extends Mech {
  constructor(part, ctx) { super(part, ctx); this.st = 'idle'; this.tt = 0; this.vis = this.object3D.getObjectByName('vis'); }
  step(dt, ctx) {
    this.tt += dt;
    if (this.st === 'idle') { if (this.standing({ x: 0, z: 0, hx: 1.2, hz: 1.2, top: 0.4 })) { this.st = 'shake'; this.tt = 0; this.sfx('crumble', { volume: 0.4, pitch: 1.4 }); } }
    else if (this.st === 'shake') { if (this.vis) { this.vis.position.x = Math.sin(this.tt * 60) * 0.05; } if (Math.random() < dt * 20) this.burst('debris', this.world((Math.random() - 0.5) * 2, 0.2, (Math.random() - 0.5) * 2), { count: 1, color: C.cookie }); if (this.tt > num(this.part, 'delay', 0.6)) { this.st = 'fall'; this.tt = 0; this.setColEnabled(0, false); this.sfx('crumble'); this.burst('debris', this.world(0, 0.2, 0), { count: 14, color: C.cookie }); } }
    else if (this.st === 'fall') { if (this.vis) { this.vis.position.y = -this.tt * this.tt * 12; this.vis.rotation.z = this.tt; } if (this.tt > 1) { if (this.vis) this.vis.visible = false; } if (this.tt > num(this.part, 'regrow', 4)) { this.st = 'idle'; this.setColEnabled(0, true); if (this.vis) { this.vis.visible = true; this.vis.position.set(0, 0, 0); this.vis.rotation.z = 0; } this.burst('poof', this.world(0, 0.2, 0), { count: 8, color: C.cookie }); } }
  }
}
export const cookieCrumble = mech('crumb_cookie_crumble', 'Crumbly Cookie', 'A stale cookie platform: it crumbles away soon after you land on it, then a fresh one appears', [2.6, 0.35, 2.6],
  { tags: ['crumble', 'platform', 'cookie', 'falling'], props: { delay: NUM('Crumble delay', 0.6, 0.1, 3, 0.1), regrow: NUM('Regrow (s)', 4, 1, 20, 0.5) } },
  (part, kit) => { const g = kit.group(); const vis = cookie(kit, 1.3, 0.35, 0xc9a06a, 6); vis.name = 'vis'; g.add(vis); for (let i = 0; i < 4; i++) { const cr = kit.box(0.9, 0.02, 0.04, C.cookieDark); cr.position.set(0, 0.36, 0); cr.rotation.y = i * 0.8; vis.add(cr); } return g; },
  () => [cyl(1.3, 0.35)], CookieCrumble);

// ============================================================ 16. DRAWER SLIDE (channel platform)
class DrawerSlide extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 0; }
  step(dt, ctx) { const ch = str(this.part, 'channel', ''); const per = num(this.part, 'period', 6); const on = ch ? sig(ctx, ch) : (this.t % per) < per / 2; this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * num(this.part, 'speed', 2)); const D = num(this.part, 'distance', 3); this.setPose(_w.copy(this.home).add(_v.set(Math.sin(this.yaw0) * D * this.k, 0, Math.cos(this.yaw0) * D * this.k)), this.yaw0); }
}
export const drawer = mech('crumb_drawer_slide', 'Drawer Slide', 'A cutlery drawer that slides out along +Z when its channel is on (empty = opens and shuts on a timer): a moving platform', [3, 1.2, 3],
  { tags: ['moving', 'platform', 'drawer', 'signal'], props: { channel: CH0, distance: NUM('Slide distance', 3, 0.5, 12, 0.5), speed: NUM('Speed', 2, 0.3, 8, 0.1), period: NUM('Timer period', 6, 1, 30, 0.5) } },
  (part, kit) => { const F = K(kit); const g = kit.group(F.panel(3, 0.2, 3, C.wood, 0.04)); for (const [x, z, w, d] of [[0, 1.4, 3, 0.2], [0, -1.4, 3, 0.2], [1.4, 0, 0.2, 3], [-1.4, 0, 0.2, 3]]) { const s = F.panel(w, 1.0, d, C.wood, 0.03); s.position.set(x, 0, z); g.add(s); } const front = F.panel(3.2, 1.2, 0.2, C.mint, 0.05); front.position.z = 1.55; g.add(front); const knob = kit.sphere(0.15, C.butterDark); knob.position.set(0, 0.6, 1.7); g.add(knob);
    for (let i = 0; i < 3; i++) { const sp = spoonMesh(kit, 2.2); sp.position.set(-0.8 + i * 0.8, 0.22, 0); g.add(sp); } return g; },
  () => [box(3, 0.2, 3), box(3, 1.0, 0.2, [0, 0, -1.4]), box(3.2, 1.2, 0.2, [0, 0, 1.55]), box(0.2, 1.0, 3, [1.4, 0, 0]), box(0.2, 1.0, 3, [-1.4, 0, 0])], DrawerSlide);

// ============================================================ 17. COASTER PLATE (pressure plate)
class CoasterPlate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.on = false; this.top = this.object3D.getObjectByName('top'); this.offT = 0; }
  step(dt, ctx) {
    const p = this.standing({ x: 0, z: 0, hx: 0.9, hz: 0.9, top: 0.2 }) || (ctx.world?.entitiesInRadius?.(this.world(0, 0.3, 0), 0.9, (e) => (e.isProp || e.isEnemy) && !e.dead) || []).length > 0;
    const ch = chan(this.part); const latch = bool(this.part, 'latch', false);
    if (p) this.offT = 0.2; else this.offT -= dt;
    const on = latch ? this.on || p : this.offT > 0;
    if (on !== this.on) { this.on = on; setSig(ctx, ch, on); this.sfx('switch', { pitch: on ? 1.2 : 0.8 }); }
    if (this.top) this.top.position.y = on ? 0.05 : 0.12;
  }
}
export const coaster = mech('crumb_coaster_plate', 'Coaster Plate', 'A cork drinks coaster pressure plate: channel on while you (or a prop / enemy) stand on it', [2, 0.25, 2],
  { tags: ['switch', 'pressure', 'plate', 'signal', 'button'], props: { channel: CH('A'), latch: { type: 'bool', label: 'Stay on', default: false } } },
  (part, kit) => { const g = kit.group(kit.cyl(1.0, 1.0, 0.1, C.cookieDark, 20)); const top = kit.group(); top.name = 'top'; top.position.y = 0.12; g.add(top); top.add(kit.cyl(0.9, 0.9, 0.1, 0xd9b07a, 20)); const ring = kit.torus(0.6, 0.04, chanColor(chan(part))); ring.geometry.translate(0, -0.64, 0); ring.rotation.x = Math.PI / 2; ring.position.y = 0.11; top.add(ring); return g; },
  () => [box(1.8, 0.2, 1.8)], CoasterPlate);

// ============================================================ 18. TAP (faucet switch)
class Tap extends Mech {
  constructor(part, ctx) { super(part, ctx); this.stream = this.object3D.getObjectByName('stream'); this.cd = 0; this.handle = this.object3D.getObjectByName('handle'); }
  onHit() { this.flip(this.ctx); }
  flip(ctx) { if (this.cd > 0) return; this.cd = 0.5; const ch = chan(this.part); setSig(ctx, ch, !sig(ctx, ch)); this.sfx('switch'); this.sfx('splash', { pitch: 1.3, volume: 0.4 }); }
  step(dt, ctx) { if (this.cd > 0) this.cd -= dt; if (struckBy(this, ctx, 1.4, 3)) this.flip(ctx); const on = sig(ctx, chan(this.part)); if (this.stream) { this.stream.visible = on; this.stream.scale.x = this.stream.scale.z = 1 + Math.sin(this.t * 30) * 0.08; } if (this.handle) this.handle.rotation.y = on ? 1.2 : 0; if (on && Math.random() < dt * 10) this.burst('splash', this.world(0, 0.2, 1.6), { count: 1, color: C.water }); }
}
export const tap = mech('crumb_tap', 'Kitchen Tap', 'A chrome faucet: swing at it (or shoot the handle) to turn its channel on/off and run the water. Pair it with Dishwater to fill the sink', [1.2, 4, 2.4],
  { tags: ['switch', 'tap', 'faucet', 'water', 'signal'], props: { channel: CH('C') } },
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.4, 0.5, 3, C.steel, 14)); const neck = kit.cyl(0.25, 0.25, 1.8, C.steel, 12); neck.rotation.x = Math.PI / 2; neck.position.set(0, 3.0, 0); g.add(neck); const spout = kit.cyl(0.25, 0.3, 0.5, C.steel, 12); spout.position.set(0, 2.55, 1.6); g.add(spout);
    const handle = kit.group(); handle.name = 'handle'; handle.position.y = 3.2; g.add(handle); const hb = kit.box(1.2, 0.2, 0.25, C.steel); hb.position.y = 0.1; handle.add(hb); const cap = kit.cyl(0.15, 0.15, 0.1, C.jam, 10); cap.position.set(0, 0.32, 0); handle.add(cap);
    const stream = kit.cyl(0.15, 0.2, 2.6, kit.mat(C.water, { transparent: true, opacity: 0.6, emissive: 0x2a7ab0, emissiveIntensity: 0.3 }), 10); stream.name = 'stream'; stream.userData.passable = 'running water'; stream.position.set(0, 0, 1.6); stream.castShadow = false; g.add(stream); return g; },
  () => [cyl(0.46, 3.5), box(0.48, 0.5, 1.8, [0, 2.75, 0.9]), cyl(0.28, 0.5, [0, 2.55, 1.6])], Tap);

// ============================================================ 19. CAKE DOOR (channel / golden-spoon door)
class CakeDoor extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 0; this.slab = this.object3D.getObjectByName('slab'); this.unlocked = false; }
  onContact(p, c, ctx) { if (bool(this.part, 'locked', false) && !this.unlocked && c?.kind === 'side') { if (ctx.game?.useKey?.()) { this.unlocked = true; this.sfx('unlock'); toast(ctx, 'The golden spoon unlocks the cake door!'); } } }
  step(dt, ctx) { const ch = str(this.part, 'channel', ''); const open = this.unlocked || (ch ? sig(ctx, ch) !== bool(this.part, 'invert', false) : false); this.k += ((open ? 1 : 0) - this.k) * Math.min(1, dt * 3); if (this.slab) this.slab.position.y = this.k * 3.4; this.setColEnabled(0, this.k < 0.6); }
}
export const cakeDoor = mech('crumb_cake_door', 'Cake Door', 'A layered sponge-cake door that rises when its channel is on (or when you bump it carrying a Golden Spoon if locked)', [4, 3.6, 1],
  { tags: ['door', 'gate', 'cake', 'signal', 'lock'], props: { channel: CH('A'), invert: { type: 'bool', label: 'Open when channel OFF', default: false }, locked: { type: 'bool', label: 'Locked (needs a key)', default: false } } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const slab = kit.group(); slab.name = 'slab'; g.add(slab); const cs = [C.butter, C.cream, C.jam, C.cream, C.butter]; for (let i = 0; i < 5; i++) { const l = F.panel(3.8, 0.7, 0.8, cs[i], 0.08); l.position.y = i * 0.7; slab.add(l); } const icing = F.panel(3.9, 0.25, 0.9, C.icing, 0.1); icing.position.y = 3.45; slab.add(icing);
    for (let i = 0; i < 4; i++) { const c = kit.sphere(0.18, C.jam); c.position.set(-1.4 + i * 0.95, 3.7, 0); slab.add(c); } if (bool(part, 'locked', false)) { const lock = kit.box(0.5, 0.6, 0.1, 0xffc94a); lock.position.set(0, 1.6, 0.45); slab.add(lock); }
    for (const x of [-2.0, 2.0]) { const p = F.panel(0.3, 4, 1, C.porcelain, 0.05); p.position.x = x; g.add(p); } return g; },
  () => [box(3.8, 3.6, 0.8), box(0.3, 4, 1, [-2, 0, 0]), box(0.3, 4, 1, [2, 0, 0])], CakeDoor);

// ============================================================ temporary platforms: TOAST PLATFORM + CREAM FOAM
class TempPlat extends Mech {
  constructor(part, ctx) { super(part, ctx); this.life = num(part, 'life', this.def?.life ?? 6); const s = liveSet(ctx, this.def?.id || 'crumb_temp'); s.add(this); if (s.size > 10) { const old = [...s][0]; s.delete(old); despawn(ctx, old); } this.grow = 0; }
  step(dt, ctx) { this.life -= dt; this.grow = Math.min(1, this.grow + dt * 6); const k = this.life < 1 ? Math.max(0.05, this.life) : 1; this.object3D.scale.setScalar(this.grow * k); if (this.life < 1.2 && this.object3D.children[0]) this.object3D.children[0].position.x = Math.sin(this.t * 40) * 0.03; if (this.life <= 0) { liveSet(ctx, this.def?.id || 'crumb_temp').delete(this); this.burst('poof', this.world(0, 0.2, 0), { count: 6, color: this.def?.id === 'crumb_cream_foam' ? C.cream : C.toast }); despawn(ctx, this); } }
}
export const toastPlatform = { ...mech('crumb_toast_platform', 'Toast Platform', 'A slice of toast from an Angry Toaster: a temporary platform (6 s)', [1.8, 0.3, 1.8], { hidden: true, props: { life: NUM('Life', 6, 1, 60, 1) } },
  (part, kit) => kit.group(toastSlice(kit, 1.8, 0.3, 1.8)), () => [box(1.8, 0.3, 1.8)], TempPlat), life: 6 };
export const creamFoam = { ...mech('crumb_cream_foam', 'Cream Foam', 'A dollop of whipped cream: a soft, slightly bouncy temporary platform (8 s)', [2, 0.8, 2], { hidden: true, props: { life: NUM('Life', 8, 1, 60, 1) } },
  (part, kit) => { const g = kit.group(); const b = kit.blob(1, C.cream, undefined, 1, 0.45, 1); g.add(b); const s = kit.cone(0.5, 0.6, C.cream, 10); s.position.y = 0.6; g.add(s); const ch = kit.sphere(0.15, C.jam); ch.position.y = 1.1; g.add(ch); return g; }, () => [cyl(1, 0.8, [0, 0, 0], { bouncy: 13 })], TempPlat), life: 8 };

export const MECHS = [hob, hobKnob, butterSlab, jellyMould, iceCube, iceChunk, freezerVent, thermometer, kettle, dishwater, sinkBasin, toasterPad, ovenConveyor, pinRoller, mixerBeaters, spoonCatapult, cookieCrumble, drawer, coaster, tap, cakeDoor, toastPlatform, creamFoam];
