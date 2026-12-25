// fold Wave 4 rides and power suits (franchises_B.md 4.6, 4.9).
//   Vehicles (defineVehicle, each with one class-unique verb on Aim):
//     Corrugator  (kart)   lightest kart, top acceleration, gets shoved; Aim = Fold Flat for 1 s: item hits pass through you and
//                          you slip under Scissor Gates and Flat Tunnels (cooldown 3 s).
//     Dart Glider (glider) paper plane, no engine (trait paper: any hit folds it); Aim refolds in flight: Dart (fast, sinks) or
//                          Wide Wing (slow, floats).
//     Ink Roller  (hover)  a rolling ink drum: lays an ink road wherever it drives; over a gap the road is solid for 5 s.
//   Power suits (defineSuit): Crane Suit (wing-flap triple jump, slow glide, double lift on updrafts and fan gusts; Action = 3-way
//     feather-dart fan), Pop-Up Suit (Action on the ground unfolds a pop-up card step ahead; in the air a dart dive).
//   Pickups fold_suit_crane / fold_suit_popup (a folded envelope; opening it puts the suit on).
import * as THREE from 'three';
import { defineVehicle, getVehicle, VehicleEntity } from '../../systems/vehicles/index.js';
import { defineSuit } from '../../play/player/suits.js';
import { GLIDE_FROM, SUIT_STATES, CLIMB_STATES } from '../../play/player/states.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { sensorCyl } from '../../collision/shapes.js';
import { C, sheet, tri, crane, at } from './models.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
const pressedK = (inp, k) => !!inp?.[k]?.pressed;

// ================================================================== vehicles
function corrugatorMesh(kit) {
  const g = kit.group(); const body = kit.group(); body.name = 'fold_body'; g.add(body);
  const tub = sheet(kit, 1.3, 0.5, 2.0, C.card, 0.05); tub.position.y = 0.35; body.add(tub);
  for (let i = 0; i < 7; i++) { const r = kit.cyl(0.05, 0.05, 1.32, C.cardDark, 6); r.rotation.z = Math.PI / 2; r.position.set(0, 0.62, -0.85 + i * 0.28); body.add(r); } // corrugation ribs
  const nose = tri(kit, 1.2, 0.5, C.red); nose.rotation.x = -Math.PI / 2; nose.position.set(0, 0.42, 1.05); body.add(nose);
  const fin = tri(kit, 0.7, 0.6, C.yellow); fin.position.set(0, 0.62, -0.95); fin.rotation.y = Math.PI / 2; body.add(fin);
  const seat = sheet(kit, 0.6, 0.12, 0.6, C.paper); seat.position.set(0, 0.66, -0.25); body.add(seat);
  for (const [x, z] of [[-0.7, 0.7], [0.7, 0.7], [-0.72, -0.7], [0.72, -0.7]]) {
    const w = kit.mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 14).rotateZ(Math.PI / 2), C.ink); w.position.set(x, 0.3, z); g.add(w);
    const cap = kit.mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.24, 6).rotateZ(Math.PI / 2), C.paper); cap.position.set(x, 0.3, z); g.add(cap);
  }
  g.userData.seat = [0, 0.78, -0.25]; return g;
}
function dartMesh(kit) {
  const g = kit.group(); const w = kit.group(); w.name = 'fold_wings'; w.position.y = 1.0; g.add(w);
  for (const s of [-1, 1]) { const wing = tri(kit, 1.6, 2.6, s > 0 ? C.paper : C.cream); wing.rotation.set(-Math.PI / 2, 0, s * 0.08); wing.position.set(s * 0.8, 0, 0); wing.scale.x = 1; w.add(wing); }
  const keel = tri(kit, 2.4, 0.5, C.paper); keel.rotation.y = Math.PI / 2; keel.rotation.z = Math.PI; keel.position.y = 0; w.add(keel);
  const stripe = kit.box(0.08, 0.02, 2.2, C.red); stripe.position.y = 0.03; w.add(stripe);
  g.userData.seat = [0, 0.6, 0]; return g;
}
function rollerMesh(kit) {
  const g = kit.group(); const drum = kit.group(); drum.name = 'fold_drum'; drum.position.set(0, 0.45, 0.6); g.add(drum);
  const d = kit.mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.6, 18).rotateZ(Math.PI / 2), C.ink); drum.add(d);
  for (const s of [-1, 1]) { const rim = kit.mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 18).rotateZ(Math.PI / 2), C.steel); rim.position.x = s * 0.82; drum.add(rim); }
  const frame = sheet(kit, 1.2, 0.35, 1.2, C.kraft); frame.position.set(0, 0.55, -0.45); g.add(frame);
  const well = kit.cyl(0.25, 0.3, 0.4, C.inkBlue, 10); well.position.set(0, 0.9, -0.75); g.add(well);
  for (const s of [-1, 1]) { const arm = kit.box(0.08, 0.08, 1.1, C.steelDark); arm.position.set(s * 0.68, 0.5, 0.1); g.add(arm); }
  g.userData.seat = [0, 0.95, -0.3]; return g;
}

// Corrugator: Aim = Fold Flat (1 s, cooldown 3 s)
class CorrugatorEntity extends VehicleEntity {
  constructor(part, ctx, rec) { super(part, ctx, rec); this.flatT = 0; this.flatCd = 0; this.suitTags = ['paper']; }
  get folded() { return this.flatT > 0; }
  hitReact(kind) { if (this.flatT > 0) { this.sfx?.('paper', { pitch: 1.6, volume: 0.4 }); return; } super.hitReact(kind); }
  update(dt, ctx = this.ctx) {
    super.update(dt, ctx);
    if (this.flatCd > 0) this.flatCd -= dt;
    const inp = this.ridden ? ctx.input : null;
    if (inp && pressedK(inp, 'aim') && this.flatCd <= 0) { this.flatT = 1; this.flatCd = 3; this.sfx?.('whoosh', { pitch: 1.5, volume: 0.5 }); this.fx?.('paper', null, { count: 6 }); }
    if (this.flatT > 0) this.flatT -= dt;
    const b = this.object3D?.getObjectByName?.('fold_body'); const k = this.flatT > 0 ? 0.25 : 1;
    if (b) b.scale.y += (k - b.scale.y) * Math.min(1, dt * 18);
  }
  hudState() { const h = super.hudState?.() || {}; return { ...h, note: this.flatT > 0 ? 'Folded flat' : this.flatCd > 0 ? '' : 'Aim: fold flat' }; }
}
// Dart Glider: Aim refolds Dart <-> Wide Wing
const DART = { ratio: 4.5, stall: 7, top: 22 }, WIDE = { ratio: 9, stall: 3.5, top: 12 };
class DartGliderEntity extends VehicleEntity {
  constructor(part, ctx, rec) { super(part, ctx, rec); this.wide = false; this._form(); }
  _form() { const f = this.wide ? WIDE : DART; if (this.S) Object.assign(this.S, f); }
  restat() { super.restat?.(); this._form?.(); }
  update(dt, ctx = this.ctx) {
    const inp = this.ridden ? ctx.input : null;
    if (inp && pressedK(inp, 'aim')) { this.wide = !this.wide; this._form(); this.sfx?.('paper', { pitch: this.wide ? 0.8 : 1.4, volume: 0.5 }); try { ctx.game?.toast?.(this.wide ? 'Wide Wing: slow, floats' : 'Dart: fast, sinks'); } catch (e) {} }
    super.update(dt, ctx);
    const w = this.object3D?.getObjectByName?.('fold_wings'); if (w) w.scale.x += ((this.wide ? 1.5 : 0.8) - w.scale.x) * Math.min(1, dt * 10);
  }
}
// Ink Roller: lays ink road; over a gap the road is solid for 5 s
const INK_MAX = 40;
class InkRollerEntity extends VehicleEntity {
  constructor(part, ctx, rec) { super(part, ctx, rec); this.inkRoad = []; this.lastInk = null; this._inkMat = null; this._inkGeo = null; }
  _lay(ctx) {
    const yaw = this.yaw, x = this.pos.x + Math.sin(yaw) * 1.4, z = this.pos.z + Math.cos(yaw) * 1.4;
    let g = null; try { g = ctx.world?.groundAt?.(x, z, this.pos.y + 0.5, 3) || null; } catch (e) { g = null; }
    const gap = !g || (typeof g.y === 'number' && this.pos.y - g.y > 1.6);
    if (!gap && typeof g?.y === 'number') this._gy = g.y; // the road keeps the last ground height (never stair-steps upwards)
    const y = gap ? (this._gy ?? this.pos.y - 0.6) : (g?.y ?? this.pos.y) + 0.02;
    this._inkMat ||= new THREE.MeshStandardMaterial({ color: C.inkBlue, roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.92 });
    this._inkGeo ||= new THREE.BoxGeometry(2.2, 0.12, 1.5);
    const m = new THREE.Mesh(this._inkGeo, this._inkMat); m.position.set(x, y - 0.06, z); m.rotation.y = yaw; m.receiveShadow = true;
    (ctx.root || ctx.scene)?.add(m);
    const o = { pos: new THREE.Vector3(x, y - 0.12, z), yaw, scale: { x: 1, y: 1, z: 1 }, colliders: [], part: { type: 'fold_ink_road', props: {} }, suitTags: ['paper'] };
    let c = null; if (gap) { try { c = ctx.world.addCollider({ shape: 'box', offset: [0, 0, 0], half: [1.1, 0.8], h: 0.12, flags: { solid: true, tags: ['ink'] } }, o); } catch (e) { c = null; } }
    this.inkRoad.push({ m, c, life: gap ? 5 : 8, solid: !!c });
    while (this.inkRoad.length > INK_MAX) this._drop(this.inkRoad.shift(), ctx);
  }
  _drop(r, ctx) { r.m.parent?.remove(r.m); if (r.c) { try { ctx.world.removeCollider(r.c); } catch (e) {} } }
  update(dt, ctx = this.ctx) {
    super.update(dt, ctx);
    if (this.ridden && Math.abs(this.speed || 0) > 1.5) {
      if (!this.lastInk || this.lastInk.distanceTo(this.pos) > 1.3) { this._lay(ctx); (this.lastInk ||= new THREE.Vector3()).copy(this.pos); }
    }
    for (let i = this.inkRoad.length - 1; i >= 0; i--) {
      const r = this.inkRoad[i]; r.life -= dt;
      if (r.life < 0.8) r.m.visible = Math.floor(r.life * 12) % 2 === 0;
      if (r.life <= 0) { this._drop(r, ctx); this.inkRoad.splice(i, 1); }
    }
    const d = this.object3D?.getObjectByName?.('fold_drum'); if (d) d.rotation.x += (this.speed || 0) * dt / 0.45;
  }
  dispose() { for (const r of this.inkRoad) this._drop(r, this.ctx); this.inkRoad.length = 0; this._inkGeo?.dispose(); this._inkMat?.dispose(); super.dispose?.(); }
}

function withEntity(def, Cls) { if (!def) return null; const rec = getVehicle(def.id); def.create = (part, ctx) => new Cls(part, ctx, rec); return def; }
export const corrugator = withEntity(defineVehicle({ id: 'fold_vh_corrugator', label: 'Corrugator', class: 'kart', franchise: 'fold', stats: { top: 19, acc: 3.8, turn: 2.1, mass: 2, hull: 3 }, traits: [], tier: 1,
  description: 'Corrugated-card drift kart: the lightest kart on the grid, top acceleration, easily shoved. Aim folds it flat for 1 s: item hits pass through and it slips under Scissor Gates. Press Interact next to it to get in',
  tags: ['fold', 'paper', 'kart', 'cardboard', 'signature'], buildMesh: (kit) => corrugatorMesh(kit) }), CorrugatorEntity);
export const dartGlider = withEntity(defineVehicle({ id: 'fold_vh_dart_glider', riderPose: 'stand', label: 'Dart Glider', class: 'glider', franchise: 'fold', stats: { top: 22, acc: 2, turn: 1.7, mass: 1, hull: 1, ratio: 4.5, stall: 7 }, traits: ['paper'], tier: 1,
  description: 'A paper plane big enough to ride. No engine: dive for speed, find fans and updrafts to climb. Aim refolds it in flight between Dart (fast, sinks) and Wide Wing (slow, floats). Any hit folds it up. Press Interact next to it to get on',
  tags: ['fold', 'paper', 'plane', 'glider', 'signature'], buildMesh: (kit) => dartMesh(kit) }), DartGliderEntity);
export const inkRoller = withEntity(defineVehicle({ id: 'fold_vh_ink_roller', label: 'Ink Roller', class: 'hover', franchise: 'fold', stats: { top: 15, acc: 2.6, turn: 2.0, mass: 3, hull: 4 }, traits: [], tier: 2,
  description: 'An inked print drum that floats a hand above the page and paints a road behind it. Over a gap the fresh ink holds like a bridge for 5 s, so anyone can follow your line. Press Interact next to it to get on',
  tags: ['fold', 'ink', 'hover', 'paint', 'bridge'], buildMesh: (kit) => rollerMesh(kit) }), InkRollerEntity);
export const VEHICLE_DEFS = [corrugator, dartGlider, inkRoller].filter(Boolean);

// ================================================================== power suits
const isAir = (p) => !p.grounded || p._isAir?.(p.state);
const BUSY = new Set(['swim', 'ledge', 'climb', 'pound', 'poundLand', 'hurt', 'bonk', 'held', 'mounted', 'dead']);
const plainAir = (p) => isAir(p) && !SUIT_STATES.has(p.state) && !BUSY.has(p.state) && !CLIMB_STATES?.has?.(p.state);
const _v = new THREE.Vector3();

defineSuit({
  id: 'fold_crane', label: 'Crane Suit', color: 0xf7f3ea, accent: C.red, P: 1, franchise: 'fold', aspects: ['air'], tags: ['fold', 'crane', 'paper', 'glide'],
  verb: 'Two wing-flaps in the air (a triple jump anywhere), then hold Jump to glide; updrafts and fan gusts lift you twice as hard',
  actionHint: 'Feather-dart fan: three paper darts in a spread', limit: 'Wet wings: in rain or water the flaps are half as strong',
  course: 'Wide gaps, fan columns, high shelves',
  gauge: (p) => { const d = p.suit?.data; return d ? clamp(1 - (d.flaps || 0) / 2, 0, 1) : null; },
  step(p, dt, input, w, t) {
    const d = p.suit.data; if (p.grounded) { d.flaps = 0; d.dartT = 0; }
    if (d.dartT > 0) d.dartT -= dt;
    if (plainAir(p) && input.jump?.pressed && (d.flaps || 0) < 2 && p.controlLock <= 0 && (p.airT ?? 1) > 0.08) {
      d.flaps = (d.flaps || 0) + 1; const wet = p.water || p.ctx.weather?.wet ? 0.5 : 1;
      p.vel.y = Math.max(p.vel.y, t.jumpVel * (d.flaps === 1 ? 0.85 : 0.7) * wet); p.setState('airjump'); p.jumpCutDone = true; if ('bufferT' in p) p.bufferT = 0;
      p._audio?.('flap', { pitch: 1.2 + d.flaps * 0.1, volume: 0.5 }); p._burst?.('paper', p.pos, { count: 5, speed: 2 }); p._move_?.('craneFlap'); return true;
    }
    if (plainAir(p) && input.jump?.held && p.vel.y < 0 && (GLIDE_FROM.has(p.state) || p.state === 'longjump') && p.controlLock <= 0 && (d.flaps || 0) >= 1) { p.setState('hover'); p._audio?.('glide', { volume: 0.4 }); return true; }
    return false;
  },
  states: {
    hover(p, dt, input, w, t) {
      const lift = p.ext?.y > 0 ? p.ext.y * 2 : 0;
      p.vel.y = lift > 0 ? Math.max(p.vel.y, lift) : approach(p.vel.y, -1.6, 16 * dt);
      const top = t.runSpeed * 0.95; if (w.mag > 0) { p.vel.x = approach(p.vel.x, w.x * top, 12 * dt); p.vel.z = approach(p.vel.z, w.z * top, 12 * dt); p.yaw = Math.atan2(p.vel.x, p.vel.z); }
      if (!input.jump?.held || p.grounded) { p.setState(p.grounded ? 'idle' : 'fall'); return; }
      p._suitMove(dt, input, t);
      if (p.state === 'hover' && p.wallT === 0) p.setState('fall');
    },
  },
  action(p, input, t) {
    const d = p.suit.data; if (d.dartT > 0 || BUSY.has(p.state)) return false; d.dartT = 0.45;
    const f = p.forward, from = _v.set(p.pos.x + f.x * 0.6, p.pos.y + 1.0, p.pos.z + f.z * 0.6);
    for (const a of [-0.3, 0, 0.3]) { const c = Math.cos(a), s = Math.sin(a); const dir = new THREE.Vector3(f.x * c + f.z * s, 0.02, -f.x * s + f.z * c).normalize(); try { p.ctx.combat?.fire?.('fold_feather_dart', { from: from.clone(), dir, owner: p }); } catch (e) {} }
    p._audio?.('throw', { pitch: 1.4, volume: 0.5 }); p._move_?.('featherFan'); return true;
  },
});

const POP_MAX = 2;
function popMesh() {
  const g = new THREE.Group();
  const card = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 1.4), new THREE.MeshStandardMaterial({ color: C.cream, roughness: 0.9 })); card.position.y = 0.55; card.castShadow = true; card.receiveShadow = true; g.add(card);
  const band = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.12, 1.42), new THREE.MeshStandardMaterial({ color: C.red, roughness: 0.8 })); band.position.y = 1.04; g.add(band);
  const crease = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.12, 1.43), new THREE.MeshStandardMaterial({ color: C.kraftDark })); crease.position.y = 0.55; g.add(crease);
  return g;
}
defineSuit({
  id: 'fold_popup', label: 'Pop-Up Suit', color: C.red, accent: C.cream, P: 1, franchise: 'fold', aspects: ['earth'], tags: ['fold', 'popup', 'paper', 'builder'],
  verb: 'Build your own footholds: unfold pop-up card steps from thin air',
  actionHint: 'On the ground: a pop-up card step unfolds ahead (two at once, each lasts 6 s). In the air: a paper-dart dive that bowls over small foes',
  limit: 'Fire burns the steps away at once', course: 'Ledges just too high, crusher lanes, timing climbs',
  step(p, dt) { const d = p.suit.data; if (d.dive > 0) { d.dive -= dt; p.suitHitAround?.(1.0, 'dash', { skip: d.hits || (d.hits = new Set()), up: 0.3 }); if (p.grounded) d.dive = 0; } return false; },
  action(p, input, t) {
    const d = p.suit.data; if (BUSY.has(p.state)) return false;
    if (isAir(p)) { if (d.dived) return false; d.dived = true; const f = p.forward; p.vel.x = f.x * 15; p.vel.z = f.z * 15; p.vel.y = Math.min(p.vel.y, -2); d.dive = 0.5; d.hits = new Set(); p.setState('dive'); p._audio?.('whoosh', { pitch: 1.3, volume: 0.5 }); p._move_?.('dartDive'); return true; }
    d.dived = false;
    const f = p.forward, live = p.suitPropsOf?.('fold_popup_step') || []; if (live.length >= POP_MAX) live[0].remove();
    const at = _v.set(p.pos.x + f.x * 1.9, p.pos.y, p.pos.z + f.z * 1.9);
    p.suitProp({ type: 'fold_popup_step', tags: ['paper'], pos: at, yaw: Math.atan2(f.x, f.z), life: 6, mesh: popMesh(),
      colliders: [{ shape: 'box', offset: [0, 0, 0], half: [0.9, 0.7], h: 1.1, flags: { solid: true, tags: ['paper'] } }],
      onTick(q, dt) { if (q.mesh) { const k = Math.min(1, q.t * 6); q.mesh.scale.set(1, Math.max(0.05, k), 1); } } });
    p._audio?.('paper', { pitch: 1.1, volume: 0.6 }); p._burst?.('paper', at, { count: 8, speed: 3 }); p._move_?.('popUpStep'); return true;
  },
  land(p) { if (p.suit?.data) p.suit.data.dived = false; },
});

// suit pickups: a sealed envelope on a little card stand; opening it puts the suit on
class SuitLetter extends Collectible {
  constructor(part, ctx, id) { super(part, ctx, { spinRate: 1.4, bobAmp: 0.12, radius: 0.8, centerY: 0.8 }); this.suitId = id; this.respawnT = Math.max(0, +(part.props?.respawn ?? 8)); this.away = 0; }
  update(dt, ctx) { if (this.away > 0) { this.away -= dt; if (this.away <= 0) { this.collected = false; this.object3D.visible = true; } return; } if (ctx.player?.suit?.id === this.suitId && !this.collected) return; super.update(dt, ctx); }
  collect(ctx) { if (ctx.player?.suit?.id === this.suitId) return; super.collect(ctx); }
  onCollect(ctx) { try { ctx.player?.giveSuit?.(this.suitId); } catch (e) {} const p = toWorld(this, 0, 0.8, 0); sound(ctx, 'powerup', { pos: p }); burst(ctx, 'paper', p, { count: 16, speed: 4 }); if (this.respawnT > 0) this.away = this.respawnT; }
  gone() { if (this.respawnT > 0) { this.object3D.visible = false; return; } super.gone?.(); }
}
function letterMesh(kit, color, accent, kind) {
  const root = kit.group(); const stand = sheet(kit, 0.9, 0.18, 0.9, C.kraft); stand.position.y = 0.09; root.add(stand);
  const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.95; root.add(spin);
  const env = sheet(kit, 0.9, 0.6, 0.06, color, 0.02); spin.add(env);
  const flap = tri(kit, 0.9, 0.36, accent); flap.rotation.z = Math.PI; flap.position.set(0, 0.12, 0.04); spin.add(flap);
  const seal = kit.cyl(0.1, 0.1, 0.04, C.red, 12); seal.rotation.x = Math.PI / 2; seal.position.set(0, -0.02, 0.06); spin.add(seal);
  if (kind === 'crane') { const c = crane(kit, C.paper, 0.35, C.red); at(c, 0, 0.55, 0); spin.add(c); }
  else { const s = sheet(kit, 0.4, 0.3, 0.3, C.cream); s.position.set(0, 0.55, 0); spin.add(s); }
  return root;
}
const suitPickup = (id, suitId, label, color, accent, kind, blurb) => ({ id, category: 'powerups', label, description: blurb, size: [1.2, 1.6, 1.2], scaleMode: 'none', tier: 1, tags: ['fold', 'suit', 'powerup', 'costume', 'paper'],
  props: { respawn: { type: 'number', label: 'Comes back after (s)', default: 8, min: 0, max: 120, step: 1, tip: 'Seconds until a new letter arrives after this one is opened (0 = once only)' } },
  buildMesh: (part, kit) => letterMesh(kit, color, accent, kind), colliders: () => [sensorCyl(0.7, 1.6)], create: (part, ctx) => new SuitLetter(part, ctx, suitId) });
export const SUIT_DEFS = [
  suitPickup('fold_suit_crane', 'fold_crane', 'Crane Suit Letter', C.paper, C.red, 'crane', 'Puts on the Crane Suit: two wing-flaps in the air, hold Jump to glide, double lift on updrafts; Action fires a 3-way feather-dart fan'),
  suitPickup('fold_suit_popup', 'fold_popup', 'Pop-Up Suit Letter', C.cream, C.red, 'popup', 'Puts on the Pop-Up Suit: Action unfolds a card step ahead (two at once); in the air Action is a dart dive'),
];
export const RIDES = [...VEHICLE_DEFS, ...SUIT_DEFS];
