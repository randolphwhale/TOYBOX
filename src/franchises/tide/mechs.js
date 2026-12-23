// tide mechanisms: deck cannon, rope swing, capstan, plank trap, TIDE RISER + moon dial (signature Rising Tide), bubble column,
// whirlpool, powder keg chain, ship-wheel deck, driftwood raft, buoy, lock gate, gangplank, diving bell, geyser coral,
// message bottle, dig spot, pressure plate, tidal mill, signal lantern (checkpoint), brass vault door.
import { strikeBtn } from '../../input/strike.js';
import * as THREE from 'three';
import { ellipsoid, surface, box, cyl, sensor, sensorCyl } from '../../collision/shapes.js';
import { Mech, num, bool, str, chan, hurtPlayer, spawnPart, liveSet, chanColor, lamp, toLocal } from '../../parts/mech_util.js';
import { MASK } from '../../core/constants.js';
// cosmetic jitter from the level's seeded stream (determinism: no Math.random in sim code)
const R01 = (m) => (m.ctx?.rng ? m.ctx.rng() : 0.5);
import { T, C, plankDeck, rope, ropeCoil, cannonOnCarriage, keg, coralBranch, ball, cylC, coneC, goldHeap } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const sig = (ctx, ch) => { try { return !!ctx.signals?.get(ch); } catch (e) { return false; } };
const setSig = (ctx, ch, on) => { try { ctx.signals?.set(ch, on); } catch (e) {} };
const CH = { type: 'channel', label: 'Channel', default: 'A' };
const CH0 = { type: 'channel', label: 'Channel (empty = automatic)', default: '' };
const mech = (id, label, description, size, extra, buildMesh, colliders, Cls) => ({
  id, category: 'contraptions', label, description, size, scaleMode: extra.scaleMode || 'none', tier: extra.tier ?? 0, tags: extra.tags || [], props: extra.props || {},
  buildMesh, colliders, create: (part, ctx) => new Cls(part, ctx), editorGizmo: extra.gizmo,
});
const refs = (g, o) => { g.userData.refs = { ...(g.userData.refs || {}), ...o }; return g; };

// floating helper: y of the water surface under an entity (any water collider incl. moving tide risers), or null
// struck by the player: a player projectile nearby, or an attack press within reach
export function struckBy(ent, ctx, r = 1.6, cy = 0.6) {
  const c = ent.world ? ent.world(0, cy, 0) : ent.pos;
  if ((ctx.world?.entitiesInRadius?.(c, r, (e) => e.isProjectile && e.fromPlayer && e.alive) || []).length) return true;
  const p = ctx.player; if (p && !p.dead && strikeBtn(ctx.input)?.pressed && ctx.equipment?.active && p.pos.distanceTo(c) < r + 1.2) return true;
  return false;
}
function waterSurface(ctx, pos) { try { const w = ctx.world?.waterAt?.(_u.set(pos.x, pos.y, pos.z), 40); return w ? w.surfaceY : null; } catch (e) { return null; } }

// ============================================================ deck cannon
class DeckCannon extends Mech {
  constructor(part, ctx) { super(part, ctx); this.timer = num(part, 'delay', 1); this.prev = false; this.recoil = 0; this.barrel = this.object3D.getObjectByName('barrel'); this.bz = this.barrel?.position.z ?? 0; }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', '');
    if (ch) { const on = sig(ctx, ch); if (on && !this.prev) this.fire(ctx, false); this.prev = on; }
    else if ((this.timer -= dt) <= 0) { this.timer = num(this.part, 'interval', 3); const p = this.player; if (!p || p.pos.distanceTo(this.pos) < num(this.part, 'range', 40)) this.fire(ctx, bool(this.part, 'friendly', false)); }
    // load a carried/thrown cannonball prop by dropping it at the breech
    for (const e of ctx.world?.entitiesInRadius?.(this.world(0, 0.6, -0.6), 1.1, (e) => e.rec?.id === 'tide_cannonball_prop' && !e.carriedBy) || []) { try { e.destroy(); } catch (err) {} this.fire(ctx, true, true); toast(ctx, 'BOOM! Big shot!'); }
    if (this.recoil > 0) { this.recoil = Math.max(0, this.recoil - dt * 2); if (this.barrel) this.barrel.position.z = this.bz - Math.sin(this.recoil * Math.PI) * 0.35; }
  }
  fire(ctx, friendly, big = false) {
    const from = this.world(0, 0.85, 1.2); const pitch = num(this.part, 'pitch', 10) * Math.PI / 180;
    const dir = _v.set(Math.sin(this.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.yaw) * Math.cos(pitch));
    ctx.combat?.fire(friendly || big ? 'tide_cannonball_p' : 'tide_cannonball', { from, dir, owner: friendly || big ? ctx.player : null, speedMul: num(this.part, 'power', 1) * (big ? 1.3 : 1) });
    this.sfx('cannon'); this.burst('smoke', from, { count: 10 }); this.burst('muzzle', from, { count: 6, size: 1.2 }); this.recoil = 1;
    try { if (this.player && this.player.pos.distanceTo(this.pos) < 10) ctx.camera?.shake?.(0.2, 150); } catch (e) {}
  }
}
export const deckCannon = mech('tide_deck_cannon', 'Deck Cannon', 'Fires cannonballs on a timer or channel pulse; drop a Cannonball prop at its back for a big friendly shot', [1.2, 1.2, 1.6],
  { tags: ['cannon', 'shooter', 'turret', 'ship'], props: { interval: { type: 'number', label: 'Interval (s)', default: 3, min: 0.5, max: 15, step: 0.5 }, delay: { type: 'number', label: 'First delay', default: 1, min: 0, max: 10, step: 0.5 }, channel: { ...CH0 }, pitch: { type: 'number', label: 'Pitch (deg)', default: 10, min: -10, max: 60, step: 5 }, power: { type: 'number', label: 'Power', default: 1, min: 0.5, max: 2, step: 0.1 }, friendly: { type: 'bool', label: 'Friendly (hurts foes only)', default: false }, range: { type: 'number', label: 'Wake range', default: 40, min: 5, max: 120, step: 5 } } },
  (part, kit) => cannonOnCarriage(kit, 1.3), () => [box(1, 0.9, 1.4)], DeckCannon);

// ============================================================ rope swing (pendulum plank)
class RopeSwing extends Mech {
  constructor(part, ctx) { super(part, ctx); this.L = num(part, 'length', 4); this.pivot = this.home.clone().setY(this.home.y + this.L); this.ph = num(part, 'phase', 0); this.ropes = this.object3D.getObjectByName('ropes'); }
  step(dt) {
    const amp = (num(this.part, 'amplitude', 50) * Math.PI) / 180; const w = Math.sqrt(9.8 / this.L) * num(this.part, 'speed', 1);
    const a = amp * Math.sin(this.t * w + this.ph);
    const f = _v.set(Math.sin(this.yaw0), 0, Math.cos(this.yaw0));
    this.setPose(_w.set(this.pivot.x + f.x * Math.sin(a) * this.L, this.pivot.y - Math.cos(a) * this.L, this.pivot.z + f.z * Math.sin(a) * this.L), this.yaw0);
    if (this.ropes) this.ropes.rotation.x = -a;
  }
}
export const ropeSwing = mech('tide_rope_swing', 'Rope Swing', 'A plank seat on long ropes that swings back and forth (ride it across gaps)', [2.4, 4.5, 1.2],
  { tags: ['swing', 'pendulum', 'platform', 'moving'], props: { length: { type: 'number', label: 'Rope length', default: 4, min: 2, max: 10, step: 0.5 }, amplitude: { type: 'number', label: 'Swing (deg)', default: 50, min: 10, max: 80, step: 5 }, speed: { type: 'number', label: 'Speed', default: 1, min: 0.3, max: 2, step: 0.1 }, phase: { type: 'number', label: 'Phase', default: 0, min: 0, max: 6.28, step: 0.1 } } },
  (part, kit) => { const F = T(kit); const g = kit.group(); g.add(F.panel(2.4, 0.3, 1.2, 'wood', 0.08)); const L = num(part, 'length', 4); const r = kit.group(); r.name = 'ropes'; r.position.y = 0.3; g.add(r);
    for (const x of [-1, 1]) { const rp = rope(kit, L - 0.3, 0.05); rp.position.x = x; r.add(rp); } const top = kit.cyl(0.08, 0.08, 2.4, F.m('brass'), 8); top.rotation.z = Math.PI / 2; top.position.set(0, L - 0.3, 0); r.add(top); const knot = F.trim(2.3, 0.08, 0.1, 'brass'); knot.position.set(0, 0.3, 0); g.add(knot); return g; },
  () => [box(2.4, 0.3, 1.2)], RopeSwing);

// ============================================================ capstan (run around it to wind it up -> channel on)
class Capstan extends Mech {
  constructor(part, ctx) { super(part, ctx); this.wind = 0; this.on = false; this.drum = this.object3D.getObjectByName('drum'); this.meter = this.object3D.getObjectByName('meter'); }
  step(dt, ctx) {
    const p = this.player; let ang = 0;
    if (p) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, r2 = dx * dx + dz * dz; if (r2 < 2.6 * 2.6 && r2 > 0.3 && Math.abs(p.pos.y - this.pos.y) < 1.2) ang = (dz * (p.vel?.x ?? 0) - dx * (p.vel?.z ?? 0)) / r2; }
    const ch = chan(this.part);
    if (Math.abs(ang) > 0.8) { this.wind = Math.min(1, this.wind + dt * 0.35); if (this.drum) this.drum.rotation.y += ang * dt; if (R01(this) < dt * 6) this.sfx('switch', { pitch: 0.6 + this.wind * 0.6, volume: 0.3 }); }
    else if (!bool(this.part, 'latch', false) || !this.on) { this.wind = Math.max(0, this.wind - dt * num(this.part, 'unwind', 0.08)); if (this.drum && this.wind > 0) this.drum.rotation.y -= dt * 0.6; }
    if (!this.on && this.wind >= 1) { this.on = true; setSig(ctx, ch, true); this.sfx('unlock'); this.burst('sparkle', this.world(0, 1.4, 0), { count: 14, color: 0xc9a43a }); toast(ctx, 'Capstan wound tight!'); }
    else if (this.on && this.wind <= 0) { this.on = false; setSig(ctx, ch, false); this.sfx('switch'); }
    if (this.meter) { this.meter.scale.y = Math.max(0.02, this.wind); }
  }
}
export const capstan = mech('tide_capstan', 'Capstan', 'Run circles around it to wind the rope: when full it turns its channel on (slowly unwinds)', [2, 1.4, 2],
  { tags: ['switch', 'winch', 'crank', 'signal'], props: { channel: CH, latch: { type: 'bool', label: 'Stay on once wound', default: false }, unwind: { type: 'number', label: 'Unwind speed', default: 0.08, min: 0, max: 0.5, step: 0.02 } } },
  (part, kit) => { const F = T(kit); const g = kit.group(); const base = kit.cyl(0.8, 0.9, 0.3, C.darkwood, 12); g.add(base); const drum = kit.group(); drum.name = 'drum'; g.add(drum);
    drum.add(kit.at(kit.cyl(0.45, 0.5, 0.9, 'wood', 10), 0, 0.3, 0)); for (let i = 0; i < 4; i++) { const bar = F.trim(2.2, 0.1, 0.1, C.darkwood); bar.position.y = 1.0; bar.rotation.y = (i * Math.PI) / 4; drum.add(bar); } drum.add(kit.at(ropeCoil(kit, 0.52), 0, 0.45, 0));
    const cap = kit.cyl(0.55, 0.55, 0.12, F.m('brass'), 12); cap.position.y = 1.2; drum.add(cap);
    const mBack = kit.box(0.12, 1, 0.06, 0x222233); mBack.position.set(0, 0.3, 0.92); g.add(mBack); const meter = kit.box(0.1, 1, 0.08, chanColor(chan(part)), { emissive: chanColor(chan(part)) }); meter.name = 'meter'; meter.position.set(0, 0.3, 0.92); meter.scale.y = 0.02; g.add(meter); return g; },
  () => [cyl(0.55, 1.2)], Capstan);

// ============================================================ plank trap (tips you off)
class PlankTrap extends Mech {
  constructor(part, ctx) { super(part, ctx); this.st = 'idle'; this.tt = 0; this.hinge = this.object3D.getObjectByName('hinge'); }
  step(dt) {
    this.tt += dt;
    if (this.st === 'idle') { if (this.standing({ x: 0, z: 2, hx: 0.6, hz: 2, top: 0.6 })) { this.st = 'creak'; this.tt = 0; this.sfx('switch', { pitch: 0.5 }); } }
    else if (this.st === 'creak') { if (this.hinge) this.hinge.rotation.x = Math.sin(this.tt * 40) * 0.03; if (this.tt > num(this.part, 'delay', 0.5)) { this.st = 'drop'; this.tt = 0; this.setColEnabled(0, false); this.sfx('break', { pitch: 1.4 }); } }
    else if (this.st === 'drop') { if (this.hinge) this.hinge.rotation.x = Math.min(1.4, this.tt * 6); if (this.tt > num(this.part, 'reset', 2)) { this.st = 'back'; this.tt = 0; } }
    else if (this.st === 'back') { if (this.hinge) this.hinge.rotation.x = Math.max(0, 1.4 - this.tt * 3); if (this.tt > 0.5) { this.st = 'idle'; this.setColEnabled(0, true); } }
  }
}
export const plankTrap = mech('tide_plank_trap', 'Plank Trap', 'Walk the plank! Creaks, then tips down after you step on it', [1.2, 0.6, 4],
  { tags: ['trap', 'trapdoor', 'crumble', 'plank'], props: { delay: { type: 'number', label: 'Creak time', default: 0.5, min: 0.1, max: 3, step: 0.1 }, reset: { type: 'number', label: 'Reset after', default: 2, min: 0.5, max: 10, step: 0.5 } } },
  (part, kit) => { const F = T(kit); const g = kit.group(); const post = kit.cyl(0.15, 0.15, 0.6, C.darkwood, 8); post.position.set(0, 0, -0.1); g.add(post); const hinge = kit.group(); hinge.name = 'hinge'; hinge.position.y = 0.45; g.add(hinge);
    const pl = F.panel(1.1, 0.15, 4, 'wood', 0.05); pl.position.z = 2; hinge.add(pl); for (const z of [1, 2.2, 3.4]) { const n = kit.box(1.12, 0.04, 0.06, C.darkwood); n.position.set(0, 0.15, z); hinge.add(n); } const crack = kit.box(0.6, 0.02, 0.04, 0x3a2a24); crack.position.set(0.1, 0.16, 2.8); crack.rotation.y = 0.4; hinge.add(crack); return g; },
  () => [box(1.1, 0.6, 4, [0, 0, 2])], PlankTrap);

// ============================================================ TIDE RISER (signature mechanic): a moving water volume
const RISER_H = 12; // local volume height below the surface
class TideRiser extends Mech {
  constructor(part, ctx) {
    super(part, ctx); liveSet(ctx, 'tide_riser').add(this);
    this.low = num(part, 'low', 0.5); this.high = Math.max(this.low + 0.5, num(part, 'high', 3)); this.level = this.low; this.phase = 0; this.flip = 0;
    this.vis = this.object3D.getObjectByName('vis'); this.sides = this.object3D.getObjectByName('sides'); this.foam = this.object3D.getObjectByName('foam'); this.lastHigh = null;
    this.place();
  }
  forceFlip() { const ch = str(this.part, 'channel', ''); if (ch) setSig(this.ctx, ch, !sig(this.ctx, ch)); else this.flip = this.flip ? 0 : 0.5; this.burst('magic', this.world(0, this.level + 0.5, 0), { count: 16, color: 0xd8e4ff }); }
  target(ctx) {
    const ch = str(this.part, 'channel', '');
    if (ch) return sig(ctx, ch) !== bool(this.part, 'invert', false) ? this.high : this.low;
    const per = Math.max(2, num(this.part, 'period', 14)); const ph = ((this.t / per + this.flip) % 1 + 1) % 1;
    // hold low, rise, hold high, fall
    const k = ph < 0.3 ? 0 : ph < 0.5 ? (ph - 0.3) / 0.2 : ph < 0.8 ? 1 : 1 - (ph - 0.8) / 0.2;
    return this.low + (this.high - this.low) * (0.5 - 0.5 * Math.cos(k * Math.PI));
  }
  place() {
    this.setPose(_w.set(this.home.x, this.home.y + this.level - RISER_H, this.home.z), this.yaw0);
    if (this.vis) this.vis.position.y = RISER_H - this.low;
    if (this.sides) { this.sides.position.y = RISER_H - this.level; this.sides.scale.y = Math.max(0.01, this.level); }
  }
  step(dt, ctx) {
    const tg = this.target(ctx); const rate = (this.high - this.low) / Math.max(1, num(this.part, 'period', 14) * 0.18);
    const prev = this.level; this.level += Math.sign(tg - this.level) * Math.min(Math.abs(tg - this.level), rate * dt * (str(this.part, 'channel', '') ? 1 : 3));
    if (this.level !== prev || this.t < 0.05) this.place();
    if (this.foam) { this.foam.rotation.y += dt * 0.1; }
    const isHigh = this.level > (this.low + this.high) / 2;
    if (this.lastHigh !== null && isHigh !== this.lastHigh) { this.sfx('splash', { pitch: 0.6 }); toast(ctx, isHigh ? 'The tide rolls in!' : 'The tide goes out...'); }
    this.lastHigh = isHigh;
    // drown land enemies caught under water
    if (bool(this.part, 'drown', true) && ((this._dt = (this._dt || 0) + dt) > 0.2)) {
      const step = this._dt; this._dt = 0; const surf = this.home.y + this.level; const sx = 2 * this.scale.x, sz = 2 * this.scale.z;
      for (const e of ctx.world?.entitiesInRadius?.(this.home, Math.hypot(sx, sz) + 1, (e) => e.isEnemy && !e.dead && !e.dying && !e.swims && !e.isBoss && !e.isProjectile) || []) {
        const l = toLocal(this, e.pos, _v); if (Math.abs(l.x) > 2 || Math.abs(l.z) > 2) continue;
        if (e.pos.y + (e.body?.height ?? 1) * 0.7 < surf) { e._drownT = (e._drownT || 0) + step; if (e._drownT > 1.2) { try { e.fx?.('splash', e.center?.(), { count: 12 }); e.die?.('poof', { kind: 'water' }); } catch (err) {} } }
        else e._drownT = 0;
      }
    }
  }
  dispose() { liveSet(this.ctx, 'tide_riser').delete(this); }
}
function riserMesh(part, kit) {
  const F = T(kit); const g = kit.group(); const low = num(part, 'low', 0.5);
  const wm = kit.mat(0x2fc4c0, { transparent: true, opacity: 0.55 }); const sm = kit.mat(0x1a8f9a, { transparent: true, opacity: 0.35 });
  const vis = kit.group(); vis.name = 'vis'; vis.position.y = low; g.add(vis);
  const surf = kit.box(4, 0.06, 4, wm); surf.castShadow = false; surf.position.y = -0.03; vis.add(surf);
  const foam = kit.group(); foam.name = 'foam'; vis.add(foam);
  for (let i = 0; i < 4; i++) { const f = kit.box(i % 2 ? 0.12 : 4, 0.04, i % 2 ? 4 : 0.12, C.foam); f.position.set(i === 1 ? 1.94 : i === 3 ? -1.94 : 0, 0.02, i === 0 ? 1.94 : i === 2 ? -1.94 : 0); f.castShadow = false; foam.add(f); }
  const sides = kit.group(); sides.name = 'sides'; sides.scale.y = Math.max(0.01, low); g.add(sides);
  const sb = kit.box(3.98, 1, 3.98, sm); sb.castShadow = false; sides.add(sb);
  // moon-marker post shows the high-tide line in the editor
  const hi = Math.max(low + 0.5, num(part, 'high', 3));
  const post = kit.cyl(0.06, 0.06, hi + 0.4, C.darkwood, 6); post.position.set(1.9, 0, 1.9); g.add(post); const mark = kit.box(0.3, 0.06, 0.06, F.m('coral')); mark.position.set(1.9, hi, 1.9); g.add(mark); const mk2 = kit.box(0.3, 0.06, 0.06, F.m('brass')); mk2.position.set(1.9, low, 1.9); g.add(mk2);
  return g;
}
export const tideRiser = mech('tide_tide_riser', 'Tide Riser', 'RISING TIDE: a water area whose level rolls between low and high on a cycle (or by channel). High tide floats rafts and drowns land foes', [4, 3, 4],
  { scaleMode: 'xz', tier: 0, tags: ['water', 'tide', 'flood', 'sea', 'rising'], props: { low: { type: 'number', label: 'Low tide height', default: 0.5, min: 0, max: 10, step: 0.5 }, high: { type: 'number', label: 'High tide height', default: 3, min: 0.5, max: 20, step: 0.5 }, period: { type: 'number', label: 'Cycle (s)', default: 14, min: 4, max: 120, step: 1 }, channel: { ...CH0 }, invert: { type: 'bool', label: 'Invert channel', default: false }, drown: { type: 'bool', label: 'Drown land foes', default: true } } },
  riserMesh, () => [{ shape: 'box', offset: [0, 0, 0], half: [2, 2], h: RISER_H, flags: { solid: false, water: true } }], TideRiser);
// note: the collider spans local 0..RISER_H; in play the entity sits RISER_H below the surface (see place()).

// ============================================================ moon dial
class MoonDial extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.moon = this.object3D.getObjectByName('moon'); this.rot = 0; }
  toggle(ctx) { if (this.cd > 0) return; this.cd = 1; const ch = chan(this.part); setSig(ctx, ch, !sig(ctx, ch)); this.sfx('switch'); this.burst('magic', this.world(0, 1.8, 0), { count: 14, color: 0xd8e4ff }); for (const r of liveSet(ctx, 'tide_riser')) if (!str(r.part, 'channel', '') && bool(this.part, 'flipAuto', true) && r.pos.distanceTo(this.pos) < 80) r.forceFlip(); }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    const p = this.player; if (p && p.isPounding && p.pos.distanceTo(this.world(0, 1.1, 0)) < 1.4) this.toggle(ctx);
    if (this.cd <= 0 && struckBy(this, ctx, 1.4, 1.6)) this.toggle(ctx);
    const on = sig(ctx, chan(this.part)); this.rot += ((on ? Math.PI : 0) - this.rot) * Math.min(1, dt * 4); if (this.moon) this.moon.rotation.z = this.rot;
  }
  onContact(player, c, ctx) { if (c?.kind === 'side' && this.t > 0.5) this.toggle(ctx); }
  onHit(hit, ctx) { this.toggle(ctx || this.ctx); return true; }
}
export const moonDial = mech('tide_moon_dial', 'Moon Dial', 'Brass moon dial: bump, pound or hit it to swap the tide (toggles its channel and flips nearby automatic Tide Risers)', [1.4, 2.2, 1.4],
  { tags: ['switch', 'tide', 'moon', 'signal'], props: { channel: CH, flipAuto: { type: 'bool', label: 'Also flip automatic risers', default: true } } },
  (part, kit) => { const F = T(kit); const g = kit.group(); g.add(kit.cyl(0.55, 0.7, 0.3, C.rock, 10)); const col = kit.cyl(0.22, 0.3, 1.0, C.plank, 10); col.position.y = 0.3; g.add(col);
    const face = cylC(kit, 0.62, 0.62, 0.12, F.m('brass'), 24); face.rotation.x = Math.PI / 2; face.position.set(0, 1.75, 0); g.add(face);
    const moon = kit.group(); moon.name = 'moon'; moon.position.set(0, 1.75, 0.08); g.add(moon);
    const full = ball(kit, 0.24, 0xf2f0ff, { emissive: 0x6a6a99 }); full.position.y = 0.3; moon.add(full); const sea = ball(kit, 0.24, F.m('sea')); sea.position.y = -0.3; moon.add(sea);
    const ring = kit.torus(0.62, 0.05, chanColor(chan(part)), { emissive: chanColor(chan(part)) }); ring.geometry.translate(0, -0.67, 0); ring.position.set(0, 1.75, 0.06); g.add(ring); return g; },
  () => [cyl(0.6, 2.4)], MoonDial);

// ============================================================ bubble column (updraft)
class BubbleColumn extends Mech {
  constructor(part, ctx) { super(part, ctx); this.bubs = this.object3D.getObjectByName('bubs'); this.bt = 0; }
  step(dt, ctx) {
    const h = 6 * this.scale.y, r = 0.9 * this.scale.x, pw = num(this.part, 'power', 10); const p = this.player;
    if (p) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; if (dx * dx + dz * dz < r * r && p.pos.y > this.pos.y - 0.5 && p.pos.y < this.pos.y + h) p.addExternalVelocity?.(_v.set(0, pw, 0)); }
    for (const e of ctx.world?.entitiesInRadius?.(this.world(0, h / 2, 0), Math.max(r, h / 2), (e) => e.isProp && !e.carriedBy) || []) { const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z; if (dx * dx + dz * dz < r * r && e.pos.y < this.pos.y + h) e.body.vel.y = Math.max(e.body.vel.y, pw * 0.7); }
    if (this.bubs) this.bubs.children.forEach((b, i) => { b.position.y = ((this.t * (1.5 + (i % 3) * 0.5) + i * 0.7) % 6); b.position.x = Math.sin(this.t * 2 + i) * 0.35; });
    if ((this.bt -= dt) <= 0) { this.bt = 0.3; this.burst('bubble', this.world((R01(this) - 0.5), R01(this) * h * 0.5, (R01(this) - 0.5)), { count: 2, color: 0xbff8ff }); }
  }
}
export const bubbleColumn = mech('tide_bubble_column', 'Bubble Column', 'Vent of rising bubbles that lifts you and props upward', [2, 6, 2],
  { scaleMode: 'xyz', tags: ['updraft', 'fan', 'lift', 'bubble', 'water'], props: { power: { type: 'number', label: 'Lift', default: 10, min: 3, max: 25, step: 1 } } },
  (part, kit) => { const F = T(kit); const g = kit.group(); const vent = kit.cyl(0.7, 0.95, 0.35, C.rock, 10); g.add(vent); const rim = kit.torus(0.65, 0.08, F.m('glow')); rim.geometry.translate(0, -0.73, 0); rim.rotation.x = Math.PI / 2; rim.position.y = 0.36; g.add(rim);
    const col = kit.cyl(0.85, 0.85, 6, kit.mat(0xbff8ff, { transparent: true, opacity: 0.16 }), 16); col.castShadow = false; g.add(col);
    const bubs = kit.group(); bubs.name = 'bubs'; g.add(bubs); for (let i = 0; i < 9; i++) { const b = ball(kit, 0.1 + (i % 3) * 0.06, 0xe8fdff, { transparent: true, opacity: 0.7 }); b.position.set(Math.cos(i) * 0.4, i * 0.6, Math.sin(i * 1.7) * 0.4); b.castShadow = false; bubs.add(b); } return g; },
  () => [cyl(0.9, 0.35)], BubbleColumn);

// ============================================================ whirlpool
class Whirlpool extends Mech {
  constructor(part, ctx) { super(part, ctx); this.spin = this.object3D.getObjectByName('swirl'); this.cd = 0; }
  step(dt, ctx) {
    if (this.spin) this.spin.rotation.y -= dt * 3;
    if (this.cd > 0) this.cd -= dt;
    const p = this.player; if (!p) return; const R = 4 * this.scale.x; const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; const d = Math.hypot(dx, dz);
    if (d > R || p.pos.y > this.pos.y + 2.5 || p.pos.y < this.pos.y - 3 || p.mounted) return;
    const k = 1 - d / R, pw = num(this.part, 'pull', 1);
    p.addExternalVelocity?.(_v.set((-dx / (d || 1)) * 4 * k * pw + (-dz / (d || 1)) * 5 * k * pw, 0, (-dz / (d || 1)) * 4 * k * pw + (dx / (d || 1)) * 5 * k * pw));
    if (d < 0.9 && this.cd <= 0) { this.cd = 1.5; this.sfx('splash'); this.burst('splash', this.world(0, 0.5, 0), { count: 24 }); p.launch?.(_v.set(dx * 2, num(this.part, 'spit', 20), dz * 2), { lockMs: 300 }); if (bool(this.part, 'hurts', false)) hurtPlayer(ctx, this.pos); }
  }
}
export const whirlpool = mech('tide_whirlpool', 'Whirlpool', 'Swirling vortex: drags you in circles toward the eye, which spits you sky-high', [8, 0.4, 8],
  { scaleMode: 'uniform', tags: ['vortex', 'water', 'launcher', 'pull'], props: { pull: { type: 'number', label: 'Pull', default: 1, min: 0.2, max: 3, step: 0.1 }, spit: { type: 'number', label: 'Spit power', default: 20, min: 0, max: 35, step: 1 }, hurts: { type: 'bool', label: 'Hurts', default: false } } },
  (part, kit) => { const F = T(kit); const g = kit.group(); const sw = kit.group(); sw.name = 'swirl'; sw.userData.passable = 'water and foam'; g.add(sw); const base = kit.cyl(4, 4, 0.05, kit.mat(0x1a8f9a, { transparent: true, opacity: 0.6 }), 32); base.castShadow = false; sw.add(base);
    for (let i = 0; i < 5; i++) { const R = 0.6 + i * 0.7; const arc = new THREE.Mesh(new THREE.TorusGeometry(R, 0.06 + i * 0.01, 6, 24, Math.PI * 1.3), kit.mat(i % 2 ? C.foam : 0x7ff5e8, { transparent: true, opacity: 0.8 })); arc.rotation.set(Math.PI / 2, 0, i * 1.3); arc.position.y = 0.08 + (4 - i) * 0.02; arc.castShadow = false; sw.add(arc); }
    const eye = kit.cyl(0.5, 0.5, 0.07, 0x0d3f53, 16); eye.position.y = 0.02; sw.add(eye); return g; },
  () => [], Whirlpool);

// ============================================================ powder keg chain
class KegChain extends Mech {
  constructor(part, ctx) { super(part, ctx); liveSet(ctx, 'tide_kegchain').add(this); this.n = Math.round(num(part, 'count', 4)); this.kegs = []; for (let i = 0; i < this.n; i++) this.kegs.push(this.object3D.getObjectByName('keg' + i)); this.fuse = -1; this.next = 0; this.by = null; this.rt = 0; }
  ignite(by) { if (this.fuse >= 0 || this.rt > 0) return; this.fuse = 0; this.next = 0; this.by = by; this.sfx('fire'); }
  onHit(hit) { this.ignite(hit?.from === this.ctx.player || hit?.from?.isPlayer ? this.ctx.player : null); return true; }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', ''); if (ch && sig(ctx, ch)) this.ignite(ctx.player);
    if (this.fuse < 0 && this.rt <= 0 && struckBy(this, ctx, (this.n * 0.9) / 2 + 0.6, 0.4)) this.ignite(ctx.player);
    if (this.rt > 0) { this.rt -= dt; if (this.rt <= 0) { this.kegs.forEach((k) => k && (k.visible = true)); this.setColEnabled(0, true); } return; }
    if (this.fuse < 0) return; this.fuse += dt;
    if (this.fuse >= this.next * 0.28 + 0.4) {
      const i = this.next++; const k = this.kegs[i]; if (k) k.visible = false;
      const pos = this.world(-((this.n - 1) * 0.9) / 2 + i * 0.9, 0.5, 0);
      try { ctx.combat?.explode?.(pos, 2.4, { kind: 'explosion', damage: 3, owner: this.by, from: this.by || this }); } catch (e) {}
      if (this.next >= this.n) { this.fuse = -1; this.setColEnabled(0, false); const r = num(this.part, 'respawn', 10); this.rt = r > 0 ? r : Infinity; }
    }
  }
  dispose() { liveSet(this.ctx, 'tide_kegchain').delete(this); }
}
export const kegChain = mech('tide_powder_keg_chain', 'Powder Keg Chain', 'A row of kegs: hit one (or pulse the channel) and they blow in sequence', [4, 0.9, 1],
  { tags: ['bomb', 'explosive', 'tnt', 'barrel', 'chain'], props: { count: { type: 'number', label: 'Kegs', default: 4, min: 1, max: 8, step: 1 }, channel: { ...CH0 }, respawn: { type: 'number', label: 'Respawn (s, 0 = never)', default: 10, min: 0, max: 60, step: 1 } } },
  (part, kit) => { const g = kit.group(); const n = Math.round(num(part, 'count', 4)); for (let i = 0; i < n; i++) { const k = keg(kit, 0.36); k.name = 'keg' + i; k.position.x = -((n - 1) * 0.9) / 2 + i * 0.9; g.add(k); } const fuse = kit.box(Math.max(0.1, (n - 1) * 0.9), 0.04, 0.04, C.rope); fuse.position.y = 0.82; g.add(fuse); return g; },
  (part) => [box(Math.round(num(part, 'count', 4)) * 0.9, 0.8, 0.8)], KegChain);

// ============================================================ ship-wheel deck (steerable moving platform)
class WheelDeck extends Mech {
  constructor(part, ctx) { super(part, ctx); this.sp = 0; this.wheel = this.object3D.getObjectByName('wheel'); this.hy = this.yaw0; }
  step(dt, ctx) {
    const on = this.standing({ x: 0, z: 0, hx: 2.6, hz: 3.6, top: 0.7 }); const max = num(this.part, 'speed', 4);
    let steer = 0; const p = this.player;
    if (on && p) { const l = this.playerLocal(); if (l && Math.hypot(l.x, l.z - -2.6) < 1.8) steer = -(ctx.input?.move?.x || 0); }
    this.sp += ((on ? max : 0) - this.sp) * Math.min(1, dt * (on ? 0.8 : 1.5));
    const yaw = this.yaw + steer * 0.7 * dt; if (this.wheel) this.wheel.rotation.z += steer * dt * 3 + this.sp * 0.02 * dt;
    const f = _v.set(Math.sin(yaw), 0, Math.cos(yaw)); const np = _w.copy(this.pos).addScaledVector(f, this.sp * dt);
    // blocked ahead or past range: stop and turn back home
    let blocked = false; if (this.sp > 0.2) { try { const h = ctx.world?.raycast?.(_u.set(this.pos.x + f.x * 3.2, this.pos.y + 1.0, this.pos.z + f.z * 3.2), f, 0.6 + this.sp * dt, MASK.SOLID); blocked = !!(h && h.collider?.owner !== this); } catch (e) {} }
    const R = num(this.part, 'range', 30); if (np.distanceTo(this.home) > R) blocked = true;
    if (blocked) { this.sp = 0; this.setPose(this.pos, yaw + dt * 1.5 * (this.home.x - this.pos.x > 0 ? 1 : -1)); }
    else { const surf = bool(this.part, 'float', true) ? waterSurface(ctx, np) : null; if (surf != null) np.y += (surf - 0.35 - np.y) * Math.min(1, dt * 3); this.setPose(np, yaw); }
  }
}
export const wheelDeck = mech('tide_ship_wheel_deck', 'Ship-Wheel Raft Deck', 'Stand on the deck and it sails forward; stand by the wheel and steer left/right. Rides tide water', [5, 2.4, 7.2],
  { tags: ['ship', 'boat', 'moving platform', 'steer', 'wheel'], props: { speed: { type: 'number', label: 'Speed', default: 4, min: 1, max: 10, step: 0.5 }, range: { type: 'number', label: 'Range (m)', default: 30, min: 5, max: 120, step: 5 }, float: { type: 'bool', label: 'Float on water', default: true } } },
  (part, kit) => { const F = T(kit); const g = kit.group(); const hull = F.panel(5, 0.4, 7.2, C.darkwood, 0.15); g.add(hull); const d = plankDeck(kit, 4.8, 7, 0.2); d.position.y = 0.4; g.add(d);
    const bow = kit.cone(2.4, 1.6, C.darkwood, 4); bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.scale.set(1, 1, 0.35); bow.position.set(0, 0.3, 3.6); g.add(bow);
    const post = kit.cyl(0.1, 0.12, 1.1, C.darkwood, 8); post.position.set(0, 0.6, -2.6); g.add(post);
    const wheel = kit.group(); wheel.name = 'wheel'; wheel.position.set(0, 1.6, -2.45); g.add(wheel); const rim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 8, 20), F.m('wood')); wheel.add(rim); const hub = ball(kit, 0.12, F.m('brass')); wheel.add(hub);
    for (let i = 0; i < 8; i++) { const sp = kit.box(0.05, 1.4, 0.05, C.darkwood); sp.geometry.translate(0, -0.7, 0); sp.rotation.z = (i * Math.PI) / 4; wheel.add(sp); }
    const flag = kit.cyl(0.05, 0.05, 2.2, C.darkwood, 6); flag.position.set(2.2, 0.6, -3.2); g.add(flag); const pen = kit.box(0.8, 0.4, 0.04, F.m('coral')); pen.position.set(2.6, 2.5, -3.2); g.add(pen); return g; },
  () => [box(5, 0.6, 7.2), cyl(0.15, 1.7, [0, 0, -2.6])], WheelDeck);

// ============================================================ driftwood raft + buoy (float on any water, incl. tide risers)
class Floater extends Mech {
  constructor(part, ctx) { super(part, ctx); this.floats = true; this.y = this.pos.y; this.vy = 0; this.bell = this.object3D.getObjectByName('bell'); this.dinged = 0; }
  step(dt, ctx) {
    const surf = waterSurface(ctx, _w.set(this.pos.x, this.y + 0.2, this.pos.z)); const load = this.standing() ? 0.15 : 0;
    let ty = surf != null ? surf - this.draft - load + Math.sin(this.t * 1.8 + this.home.x) * 0.06 : this.home.y;
    if (surf == null || ty < this.home.y) { this.vy = Math.max(-8, this.vy - 20 * dt); ty = Math.max(this.home.y, this.y + this.vy * dt); if (ty <= this.home.y) this.vy = 0; }
    else { this.vy = 0; ty = this.y + (ty - this.y) * Math.min(1, dt * 4); }
    this.y = ty; this.setPose(_w.set(this.pos.x, this.y, this.pos.z), this.yaw);
    const rk = this.object3D.children[0]; if (rk && surf != null) { rk.rotation.z = Math.sin(this.t * 1.3) * 0.04; rk.rotation.x = Math.cos(this.t * 1.1) * 0.03; }
    if (this.dinged > 0) this.dinged -= dt;
  }
  onContact(pl, c) { if (this.bell && this.dinged <= 0) { this.dinged = 1.2; this.sfx('coin', { pitch: 0.5 }); } }
}
class Raft extends Floater { constructor(part, ctx) { super(part, ctx); this.draft = 0.25; } }
class Buoy extends Floater { constructor(part, ctx) { super(part, ctx); this.draft = 0.6; } }
export const driftRaft = mech('tide_driftwood_raft', 'Driftwood Raft', 'Buoyant log raft: floats on any water and rises and falls with the tide', [3, 0.5, 3],
  { tags: ['raft', 'float', 'boat', 'platform', 'tide'] },
  (part, kit) => { const g = kit.group(); const r = kit.group(); g.add(r); for (let i = 0; i < 5; i++) { const l = cylC(kit, 0.28, 0.28, 3, i % 2 ? C.plank : C.plank2, 8); l.rotation.x = Math.PI / 2; l.position.set(-1.2 + i * 0.6, 0.25, 0); r.add(l); } for (const z of [-1, 1]) { const b = rope(kit, 3.1, 0.05); b.rotation.z = Math.PI / 2; b.position.set(1.55, 0.5, z); r.add(b); } return g; },
  () => [box(3, 0.5, 3)], Raft);
export const buoy = mech('tide_buoy', 'Bell Buoy', 'Bobbing striped buoy with a bell (floats with the tide; stand on it)', [1.4, 2.4, 1.4],
  { tags: ['float', 'bell', 'marker', 'tide'] },
  (part, kit) => { const F = T(kit); const g = kit.group(); const r = kit.group(); g.add(r); r.add(kit.cyl(0.65, 0.5, 0.9, F.m('coral'), 14)); const band = kit.cyl(0.66, 0.66, 0.2, C.foam, 14); band.position.y = 0.45; r.add(band);
    const top = kit.cyl(0.7, 0.7, 0.12, F.m('brass'), 14); top.position.y = 0.9; r.add(top); for (let i = 0; i < 3; i++) { const p = kit.cyl(0.04, 0.04, 1.1, C.iron, 5); p.position.set(Math.cos(i * 2.1) * 0.4, 1.0, Math.sin(i * 2.1) * 0.4); p.rotation.set(Math.sin(i * 2.1) * -0.3, 0, Math.cos(i * 2.1) * 0.3); r.add(p); }
    const bell = kit.cone(0.22, 0.35, F.m('brass'), 12); bell.name = 'bell'; bell.position.y = 1.65; r.add(bell); const lt = lamp(kit, 0xff7f6e, 0.1); lt.position.y = 2.1; r.add(lt); return g; },
  () => [cyl(0.7, 1.0)], Buoy);

// ============================================================ lock gate / gangplank / vault door / diving bell
class LockGate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.open = 0; this.was = null; }
  step(dt, ctx) { const want = sig(ctx, chan(this.part)) !== bool(this.part, 'invert', false); this.open += ((want ? 1 : 0) - this.open) * Math.min(1, dt * 2.5);
    if (this.was !== null && want !== this.was) this.sfx('door'); this.was = want;
    this.setPose(_w.set(this.home.x, this.home.y - this.open * 3.9 * this.scale.y, this.home.z), this.yaw0); this.setColEnabled(0, this.open < 0.9); }
}
export const lockGate = mech('tide_lock_gate', 'Lock Gate', 'Heavy timber sluice gate that sinks into the ground when its channel is on', [4, 4, 0.6],
  { scaleMode: 'xyz', tags: ['door', 'gate', 'channel', 'wall'], props: { channel: CH, invert: { type: 'bool', label: 'Invert', default: false } } },
  (part, kit) => { const F = T(kit); const g = kit.group(); for (let i = 0; i < 6; i++) { const p = F.panel(0.64, 4, 0.5, i % 2 ? 'wood' : C.plank2, 0.05); p.position.x = -1.66 + i * 0.665; g.add(p); } for (const y of [0.5, 2, 3.5]) { const b = kit.box(4.04, 0.18, 0.56, F.m('brass')); b.position.y = y; g.add(b); }
    const l = lamp(kit, chanColor(chan(part)), 0.14); l.position.set(0, 3.0, 0.3); g.add(l); return g; },
  () => [box(4, 4, 0.6)], LockGate);

class Gangplank extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.ext = bool(this.part, 'startOut', false) ? 1 : 0;
    this.plank = this.object3D.getObjectByName('plank');
    this.extend();
  }
  extend() {
    // Telescope into the housing so a retracted bridge never sticks out behind it.
    this.plank.scale.z = Math.max(0.001, this.ext);
    this.plank.visible = this.ext > 0.001;
    const deck = this.colliderDescs[0];
    deck.half[1] = deck.offset[2] = this.ext * num(this.part, 'length', 5) / 2;
    this.setColEnabled(0, this.plank.visible);
  }
  step(dt, ctx) { const ch = str(this.part, 'channel', 'A'); const want = ch ? sig(ctx, ch) !== bool(this.part, 'invert', false) : true; this.ext += ((want ? 1 : 0) - this.ext) * Math.min(1, dt * 3);
    this.extend(); }
}
export const gangplank = mech('tide_gangplank', 'Drawable Gangplank', 'A plank bridge that slides out when its channel is on', [1.6, 0.6, 5],
  { tags: ['bridge', 'channel', 'plank', 'extend'], props: { channel: CH, invert: { type: 'bool', label: 'Invert', default: false }, length: { type: 'number', label: 'Length', default: 5, min: 2, max: 10, step: 1 }, startOut: { type: 'bool', label: 'Start extended', default: false } } },
  (part, kit) => { const F = T(kit); const g = kit.group(); const L = num(part, 'length', 5); const box_ = F.panel(1.8, 0.6, 0.6, C.darkwood, 0.08); box_.position.z = -0.3; g.add(box_); const pl = kit.group(); pl.name = 'plank'; g.add(pl); const p = plankDeck(kit, 1.4, L, 0.18, false); p.position.set(0, 0.3, L / 2); pl.add(p); for (const x of [-0.75, 0.75]) { const r = rope(kit, L, 0.04); r.rotation.x = Math.PI / 2; r.position.set(x, 0.9, 0); r.userData.passable = 'rope guard'; pl.add(r); } const l = lamp(kit, chanColor(chan(part)), 0.1); l.position.set(0, 0.6, -0.3); g.add(l); return g; },
  (part) => [box(1.4, 0.18, num(part, 'length', 5), [0, 0.3, num(part, 'length', 5) / 2]), box(1.8, 0.6, 0.6, [0, 0, -0.3])], Gangplank);

class VaultDoor extends Mech {
  constructor(part, ctx) { super(part, ctx); this.open = 0; this.unlocked = false; this.hinge = this.object3D.getObjectByName('hinge'); }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', '');
    if (!this.unlocked && ch && sig(ctx, ch)) this.unlock(ctx);
    if (!this.unlocked || this.open >= 1) return;
    this.open = Math.min(1, this.open + dt * 0.8);
    const angle = this.open * 1.7;
    this.hinge.rotation.y = -angle;
    // Sweep vertical slices of the round leaf about its left hinge, leaving the frame in place.
    for (let i = 0; i < 9; i++) {
      const at = this.colliderDescs[i].offset, arm = 1.3 + (i - 4)*0.3;
      at[0] = -1.3 + Math.cos(angle)*arm;
      at[2] = Math.sin(angle)*arm;
    }
  }
  unlock(ctx) { if (this.unlocked) return; this.unlocked = true; this.sfx('unlock'); this.burst('sparkle', this.world(0, 2, 0.5), { count: 20, color: 0xc9a43a }); toast(ctx, 'The vault door groans open!'); }
  onContact(pl, c, ctx) { if (this.unlocked || !bool(this.part, 'key', true)) return; if (c?.kind === 'side' || c?.kind === 'overlap') { let ok = false; try { ok = !!ctx.game?.useKey?.(); } catch (e) {} if (ok) this.unlock(ctx); else if (!this._msg || this.t - this._msg > 3) { this._msg = this.t; toast(ctx, 'Locked: needs a key (or its channel)'); } } }
}
export const vaultDoor = mech('tide_vault_door', 'Sunken Vault Door', 'Round brass pressure door: opens with a key, or when its channel turns on (e.g. a Pressure Plate)', [3.6, 4, 0.8],
  { tags: ['door', 'locked', 'key', 'vault', 'channel'], props: { channel: { ...CH0 }, key: { type: 'bool', label: 'Key opens it', default: true } } },
  (part, kit) => { const F = T(kit); const g = kit.group(); for (const x of [-1.55, 1.55]) { const p = F.panel(0.5, 4, 0.8, C.rock, 0.1); p.position.x = x; g.add(p); } const lin = F.panel(3.6, 0.5, 0.8, C.rock, 0.1); lin.position.y = 3.5; g.add(lin);
    const hinge = kit.group(); hinge.name = 'hinge'; hinge.position.set(-1.3, 0, 0); g.add(hinge); const door = cylC(kit, 1.4, 1.4, 0.3, F.m('brass'), 24); door.rotation.x = Math.PI / 2; door.position.set(1.3, 1.6, 0); hinge.add(door);
    for (let i = 0; i < 8; i++) { const r = ball(kit, 0.08, C.iron); r.position.set(1.3 + Math.cos(i * 0.785) * 1.15, 1.6 + Math.sin(i * 0.785) * 1.15, 0.17); hinge.add(r); } const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 8, 16), kit.mat(C.iron)); wheel.position.set(1.3, 1.6, 0.25); hinge.add(wheel);
    const hole = kit.box(0.14, 0.28, 0.05, 0x111118); hole.position.set(1.3, 1.0, 0.17); hinge.add(hole); return g; },
  () => [
    ...Array.from({ length: 9 }, (_, i) => {
      const x = (i - 4)*0.3, h = Math.sqrt(1.4**2 - x*x);
      return cyl(0.18, 2*h, [x, 1.6 - h, 0]);
    }),
    ...[-1.55, 1.55].map(x => box(0.5, 4, 0.8, [x, 0, 0])),
    box(3.6, 0.5, 0.8, [0, 3.5, 0]),
  ], VaultDoor);

class DivingBell extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 0; this.wait = 0; }
  step(dt, ctx) { const on = this.standing({ x: 0, z: 0, hx: 1.1, hz: 1.1, top: 0.3 }); if (on) this.wait = 1.2; else this.wait -= dt; const target = this.wait > 0 ? 1 : 0;
    const rise = num(this.part, 'rise', 6); const sp = num(this.part, 'speed', 2.5) / Math.max(1, Math.abs(rise)); this.k += Math.sign(target - this.k) * Math.min(Math.abs(target - this.k), sp * dt);
    this.setPose(_w.set(this.home.x, this.home.y + this.k * rise, this.home.z), this.yaw0);
    if (on && !this._air) { this._air = true; this.sfx('whoosh'); this.burst('bubble', this.world(0, 1.5, 0), { count: 10, color: 0xbff8ff }); } if (!on) this._air = false; }
}
export const divingBell = mech('tide_diving_bell', 'Diving Bell', 'Brass bell-cage lift: step in and it travels (set Rise negative to go down)', [2.6, 3, 2.6],
  { tags: ['elevator', 'lift', 'moving platform', 'underwater'], props: { rise: { type: 'number', label: 'Rise (m)', default: 6, min: -20, max: 20, step: 0.5 }, speed: { type: 'number', label: 'Speed', default: 2.5, min: 0.5, max: 8, step: 0.5 } } },
  (part, kit) => { const F = T(kit); const g = kit.group(); g.add(kit.cyl(1.3, 1.3, 0.3, F.m('brass'), 18)); for (let i = 0; i < 6; i++) { if (i === 0) continue; const a = (i / 6) * Math.PI * 2; const b = kit.cyl(0.06, 0.06, 2.3, F.m('brass'), 6); b.position.set(Math.sin(a) * 1.2, 0.3, Math.cos(a) * 1.2); g.add(b); }
    const dome = kit.blob(1.3, F.m('brass'), undefined, 1, 0.55, 1); dome.position.y = 2.5; g.add(dome); const win = ball(kit, 0.22, 0x9ff5e8, { emissive: 0x0d5f73 }); win.position.set(0, 3.0, 1.05); g.add(win); const ring = kit.torus(0.18, 0.05, C.iron); ring.position.y = 3.15; g.add(ring); return g; },
  () => [cyl(1.3, 0.3), ellipsoid(1.3, 0.715, 1.3, [0, 2.5, 0]),
    ...[1,2,3,4,5].map(i => cyl(0.06, 2.3, [Math.sin(i*Math.PI/3)*1.2, 0.3, Math.cos(i*Math.PI/3)*1.2]))], DivingBell);

// ============================================================ geyser coral
class GeyserCoral extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cyc = num(part, 'offset', 0); this.jet = this.object3D.getObjectByName('jet'); }
  step(dt, ctx) {
    const iv = num(this.part, 'interval', 3); this.cyc += dt; const ph = this.cyc % iv; const erupt = ph > iv - 0.8; const warn = ph > iv - 1.5 && !erupt;
    if (warn && R01(this) < dt * 12) this.burst('bubble', this.world((R01(this) - 0.5) * 0.6, 0.6, (R01(this) - 0.5) * 0.6), { count: 1, color: 0xbff8ff });
    if (this.jet) { const s = erupt ? Math.min(1, (ph - (iv - 0.8)) * 8) : Math.max(0.001, (this.jet.scale.y || 0) - dt * 4); this.jet.scale.set(1, Math.max(0.001, s), 1); this.jet.visible = s > 0.01; }
    if (erupt) { if (!this.on) { this.on = true; this.sfx('splash', { pitch: 0.8 }); this.burst('splash', this.world(0, 1, 0), { count: 16 }); }
      const p = this.player; if (p) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; if (dx * dx + dz * dz < 1.2 && p.pos.y > this.pos.y - 0.2 && p.pos.y < this.pos.y + 6 && (p.vel?.y ?? 0) < 10) p.launch?.(_v.set(p.vel.x, num(this.part, 'power', 22), p.vel.z), { lockMs: 100 }); } }
    else this.on = false;
  }
}
export const geyserCoral = mech('tide_geyser_coral', 'Geyser Coral', 'Coral vent that rumbles, then blasts a water spout that launches you', [1.8, 1, 1.8],
  { tags: ['geyser', 'launcher', 'spring', 'water', 'coral'], props: { interval: { type: 'number', label: 'Interval (s)', default: 3, min: 1.5, max: 10, step: 0.5 }, offset: { type: 'number', label: 'Offset (s)', default: 0, min: 0, max: 10, step: 0.5 }, power: { type: 'number', label: 'Power', default: 22, min: 10, max: 35, step: 1 } } },
  (part, kit) => { const F = T(kit); const g = kit.group(); const m = kit.blob(0.9, C.rock, undefined, 1, 0.45, 1); g.add(m); const rim = kit.torus(0.42, 0.12, F.m('coral')); rim.geometry.translate(0, -0.54, 0); rim.rotation.x = Math.PI / 2; rim.position.y = 0.78; g.add(rim);
    for (let i = 0; i < 3; i++) { const c = coralBranch(kit, 0.7, i % 2 ? 'coral' : 0x8a5ad6, i); c.position.set(Math.cos(i * 2.1) * 0.75, 0.2, Math.sin(i * 2.1) * 0.75); g.add(c); }
    const jet = kit.cyl(0.35, 0.5, 6, kit.mat(0xbff8ff, { transparent: true, opacity: 0.6, emissive: 0x1fa6a8 }), 12); jet.name = 'jet'; jet.position.y = 0.6; jet.scale.y = 0.001; jet.visible = false; jet.castShadow = false; g.add(jet); return g; },
  () => [cyl(0.85, 0.75)], GeyserCoral);

// ============================================================ message bottle (hint text)
class Bottle extends Mech {
  constructor(part, ctx) { super(part, ctx); this.armed = true; this.b = this.object3D.getObjectByName('bottle'); }
  step(dt, ctx) { if (this.b) { this.b.rotation.z = 0.25 + Math.sin(this.t * 2) * 0.1; this.b.position.y = 0.25 + Math.sin(this.t * 1.6) * 0.05; }
    const p = this.player; if (!p) return; const d = p.pos.distanceTo(this.pos);
    if (this.armed && d < 1.3) { this.armed = false; toast(ctx, str(this.part, 'text', 'Ahoy! Pound the moon dial to turn the tide.') || '...'); this.sfx('pickup'); this.burst('sparkle', this.world(0, 0.6, 0), { count: 8, color: 0x9ff5e8 }); }
    else if (!this.armed && d > 3.5) this.armed = true; }
}
export const messageBottle = mech('tide_message_bottle', 'Message in a Bottle', 'Washed-up bottle: shows its hint text when you walk up to it', [0.8, 0.8, 0.8],
  { tags: ['hint', 'sign', 'text', 'note'], props: { text: { type: 'text', label: 'Message', default: 'Ahoy! Pound the moon dial to turn the tide.' } } },
  (part, kit) => { const F = T(kit); const g = kit.group(); const b = kit.group(); b.name = 'bottle'; b.position.y = 0.25; g.add(b); const glass = cylC(kit, 0.16, 0.16, 0.5, 0x6fd6b0, 10, { transparent: true, opacity: 0.75 }); glass.rotation.z = Math.PI / 2; b.add(glass); const neck = cylC(kit, 0.07, 0.1, 0.2, 0x6fd6b0, 8, { transparent: true, opacity: 0.75 }); neck.rotation.z = -Math.PI / 2; neck.position.x = 0.33; b.add(neck); const cork = cylC(kit, 0.06, 0.06, 0.08, 0xd8a060, 8); cork.rotation.z = Math.PI / 2; cork.position.x = 0.46; b.add(cork); const note = cylC(kit, 0.09, 0.09, 0.32, 0xf0deb0, 8); note.rotation.z = Math.PI / 2; b.add(note);
    const sand = kit.blob(0.4, C.sand, undefined, 1.2, 0.2, 1); g.add(sand); return g; },
  () => [], Bottle);

// ============================================================ dig spot (shovel / ground pound)
class DigSpot extends Mech {
  constructor(part, ctx) { super(part, ctx); this.isDigSpot = true; this.dug = false; this.hiddenSpot = bool(part, 'hidden', false); this.x = this.object3D.getObjectByName('x'); if (this.hiddenSpot && this.x) this.x.visible = false; liveSet(ctx, 'tide_dig').add(this); }
  reveal() { if (!this.hiddenSpot) return; this.hiddenSpot = false; if (this.x) this.x.visible = true; this.burst('sparkle', this.world(0, 0.5, 0), { count: 16, color: 0xd94a3a }); }
  dig(ctx) {
    if (this.dug || this.hiddenSpot) return; this.dug = true; this.sfx('break', { pitch: 0.7 }); this.burst('dust', this.world(0, 0.2, 0), { count: 18, color: C.sand }); if (this.x) this.x.visible = false;
    const mound = this.object3D.getObjectByName('mound'); if (mound) mound.scale.set(1.3, 0.4, 1.3);
    const loot = str(this.part, 'loot', 'doubloons'); const p = this.world(0, 0.4, 0);
    const pop = (type, k = 0, n = 1) => spawnPart(ctx, type, this.world(Math.cos(k * 2.4) * 0.6 * (n > 1 ? 1 : 0), 0.3, Math.sin(k * 2.4) * 0.6 * (n > 1 ? 1 : 0)), 0, { pop: true, popHeight: 1.4 });
    if (loot === 'doubloons') for (let i = 0; i < 6; i++) pop('tide_doubloon', i, 6);
    else if (loot === 'pearl') pop('tide_pearl'); else if (loot === 'token') pop('tide_token'); else if (loot === 'key') pop('tide_brass_key'); else if (loot === 'heart') pop('tide_clam_heart');
    else if (loot === 'chest') spawnPart(ctx, 'tide_treasure_chest', p, this.yaw, {}, _v.set(0, 6, 0));
    else if (loot === 'keg') spawnPart(ctx, 'tide_powder_keg', p, this.yaw, { lit: true, fuse: 2 }, _v.set(0, 7, 0));
    toast(ctx, loot === 'keg' ? 'Uh oh... a lit keg!' : 'Buried treasure!');
  }
  step(dt, ctx) { const p = this.player; if (!this.dug && p && p.isPounding && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.3 && Math.abs(p.pos.y - this.pos.y) < 0.8) this.dig(ctx); if (this.x && !this.dug && !this.hiddenSpot) this.x.rotation.y = Math.sin(this.t * 2) * 0.1; }
  dispose() { liveSet(this.ctx, 'tide_dig').delete(this); }
}
export const digSpot = mech('tide_dig_spot', 'X Marks the Spot', 'Buried loot: dig with the Treasure Shovel or ground-pound it. Hidden spots appear when the treasure map is complete', [1.4, 0.4, 1.4],
  { tags: ['treasure', 'dig', 'secret', 'loot'], props: { loot: { type: 'select', label: 'Loot', options: ['doubloons', 'pearl', 'token', 'key', 'heart', 'chest', 'keg'], default: 'doubloons' }, hidden: { type: 'bool', label: 'Hidden until map complete', default: false } } },
  (part, kit) => { const g = kit.group(); const mound = kit.blob(0.7, C.sand, undefined, 1, 0.25, 1); mound.name = 'mound'; g.add(mound); const x = kit.group(); x.name = 'x'; x.position.y = 0.36; g.add(x); for (const r of [0.78, -0.78]) { const b = kit.box(0.9, 0.06, 0.16, C.sash); b.rotation.y = r; x.add(b); } return g; },
  () => [], DigSpot);

// ============================================================ pressure plate
class PressurePlate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.on = false; this.plate = this.object3D.getObjectByName('plate'); }
  step(dt, ctx) {
    let press = this.standing({ x: 0, z: 0, hx: 1, hz: 1, top: 0.2 });
    if (!press) { const w = num(this.part, 'weight', 2); for (const e of ctx.world?.entitiesInRadius?.(this.world(0, 0.3, 0), 1.4, (e) => e.isProp && !e.carriedBy && (e.mass ?? 1) >= w) || []) { const l = toLocal(this, e.pos, _v); if (Math.abs(l.x) < 1.1 && Math.abs(l.z) < 1.1 && l.y < 0.8) { press = true; break; } } }
    if (press !== this.on) { this.on = press; setSig(ctx, chan(this.part), press); this.sfx('switch', { pitch: press ? 1 : 0.7 }); }
    if (this.plate) this.plate.position.y += ((press ? 0.03 : 0.12) - this.plate.position.y) * Math.min(1, dt * 12);
  }
}
export const pressurePlate = mech('tide_pressure_plate', 'Brass Pressure Plate', 'Brass plate: on while you stand on it or a heavy prop (chest, cannonball) sits on it', [2.2, 0.25, 2.2],
  { tags: ['switch', 'button', 'plate', 'weight', 'channel'], props: { channel: CH, weight: { type: 'number', label: 'Min prop mass', default: 2, min: 0.2, max: 8, step: 0.2 } } },
  (part, kit) => { const F = T(kit); const g = kit.group(); g.add(F.panel(2.2, 0.1, 2.2, C.rock, 0.05)); const pl = F.panel(1.8, 0.12, 1.8, 'brass', 0.04); pl.name = 'plate'; pl.position.y = 0.12; g.add(pl); const gem = kit.cyl(0.25, 0.25, 0.05, chanColor(chan(part)), 12, { emissive: chanColor(chan(part)) }); gem.position.y = 0.12; pl.add(gem); return g; },
  () => [box(2.2, 0.22, 2.2)], PressurePlate);

// ============================================================ tidal mill
// Intersect a vertical line with both pairs of faces of the rotating paddle.
// A solid cylinder here would close the space between the blades.
function millBlade(angle) {
  let c, s;
  function edge(v, sign) {
    const z = v * d.half[1];
    const yFromWidth = Math.abs(c) < 1e-7 ? Infinity : 0.04/Math.abs(c) - sign*s*z/c;
    const yFromDepth = Math.abs(s) < 1e-7 ? Infinity : 0.3/Math.abs(s) + sign*c*z/s;
    return 0.5 + sign*Math.min(yFromWidth, yFromDepth)/d.h;
  }
  const d = surface(1.4, 0.08, 0.6, (_, v) => edge(v, 1), [0, 0, 0], {}, (_, v) => edge(v, -1));
  d.rotateBlade = a => {
    c = Math.cos(a); s = Math.sin(a);
    d.h = 0.08*Math.abs(c) + 0.6*Math.abs(s);
    d.half[1] = 0.04*Math.abs(s) + 0.3*Math.abs(c);
    d.offset[1] = 1.8 + 0.04*c - 0.95*s - d.h/2;
    d.offset[2] = 0.04*s + 0.95*c;
  };
  d.rotateBlade(angle);
  return d;
}
class TidalMill extends Mech {
  constructor(part, ctx) { super(part, ctx); this.wheel = this.object3D.getObjectByName('wheel'); this.on = null; this.sp = 0; }
  step(dt, ctx) { const wet = waterSurface(ctx, this.world(0, 0.6, 0)) != null && (waterSurface(ctx, this.world(0, 0.6, 0)) > this.pos.y + 0.4);
    this.sp += ((wet ? 2.2 : 0) - this.sp) * Math.min(1, dt); if (this.wheel) this.wheel.rotation.x += this.sp * dt;
    const angle = this.wheel?.rotation.x || 0;
    if (this.sp > 0) for (let i = 0; i < 8; i++) this.colliderDescs[i].rotateBlade(angle + i*Math.PI/4);
    const on = this.sp > 1; if (on !== this.on) { this.on = on; setSig(ctx, chan(this.part), on); if (this.t > 0.2) this.sfx('switch', { pitch: on ? 1.1 : 0.6 }); } }
}
export const tidalMill = mech('tide_tidal_mill', 'Tidal Mill', 'Paddle wheel that powers its channel while water covers its paddles (pairs with Tide Risers)', [2, 3.2, 3.2],
  { tags: ['wheel', 'water', 'power', 'signal', 'channel', 'tide'], props: { channel: CH } },
  (part, kit) => { const F = T(kit); const g = kit.group(); for (const x of [-0.9, 0.9]) { const s = F.panel(0.2, 2, 0.3, C.darkwood, 0.04); s.position.x = x; g.add(s); } const wheel = kit.group(); wheel.name = 'wheel'; wheel.position.y = 1.8; g.add(wheel);
    const ax = cylC(kit, 0.12, 0.12, 2, F.m('brass'), 8); ax.rotation.z = Math.PI / 2; wheel.add(ax); for (let i = 0; i < 8; i++) { const pd = kit.box(1.4, 0.08, 0.6, i % 2 ? C.plank : C.plank2); pd.geometry.translate(0, 0, 0.95); pd.rotation.x = (i * Math.PI) / 4; wheel.add(pd); }
    for (const x of [-0.7, 0.7]) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.05, 6, 20), kit.mat(C.darkwood)); r.rotation.y = Math.PI / 2; r.position.x = x; wheel.add(r); } const l = lamp(kit, chanColor(chan(part)), 0.12); l.position.set(0.9, 2.1, 0); g.add(l); return g; },
  () => [
    ...Array.from({ length: 8 }, (_, i) => millBlade(i*Math.PI/4)),
    box(2, 0.24, 0.24, [0, 1.68, 0]),
    ...[-0.9, 0.9].map(x => box(0.2, 2, 0.3, [x, 0, 0])),
    ...[-0.7, 0.7].flatMap(x => [-1, 1].map(sign => {
      const edge = v => 0.5 + sign * 0.48 * Math.sqrt(Math.max(0, 1 - v*v));
      return surface(0.1, 2.5, 2.4, (_, v) => edge(v)+0.02, [x, 0.55, 0], {}, (_, v) => edge(v)-0.02);
    })),
  ], TidalMill);

// ============================================================ signal lantern (checkpoint)
class SignalLantern extends Mech {
  constructor(part, ctx) { super(part, ctx); this.lit = false; this.flame = this.object3D.getObjectByName('flame'); if (this.flame) this.flame.visible = false; liveSet(ctx, 'tide_lantern').add(this); }
  step(dt, ctx) { const p = this.player; if (!this.lit && p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.6 && Math.abs(p.pos.y - this.pos.y) < 2) this.light(ctx); if (this.flame && this.lit) this.flame.scale.setScalar(1 + Math.sin(this.t * 12) * 0.08); }
  light(ctx) { for (const o of liveSet(ctx, 'tide_lantern')) if (o !== this) { o.lit = false; if (o.flame) o.flame.visible = false; } this.lit = true; if (this.flame) this.flame.visible = true;
    try { ctx.game?.setCheckpoint?.(this.world(0, 0.2, 1.2), this.yaw); ctx.events?.emit('checkpoint', { pos: this.pos.clone() }); } catch (e) {} this.sfx('checkpoint'); this.burst('sparkle', this.world(0, 2.6, 0), { count: 18, color: 0xffc94a }); toast(ctx, 'Signal lantern lit (checkpoint)'); }
  dispose() { liveSet(this.ctx, 'tide_lantern').delete(this); }
}
export const signalLantern = mech('tide_signal_lantern', 'Signal Lantern', 'Harbour lantern post: walk up to light it and save your checkpoint', [1.2, 3.2, 1.2],
  { tags: ['checkpoint', 'light', 'save', 'lamp'] },
  (part, kit) => { const F = T(kit); const g = kit.group(); g.add(kit.cyl(0.45, 0.55, 0.3, C.rock, 10)); const p = kit.cyl(0.12, 0.14, 2.2, C.darkwood, 8); p.position.y = 0.3; g.add(p);
    const cage = kit.cyl(0.32, 0.32, 0.6, kit.mat(0xfff0c0, { transparent: true, opacity: 0.35 }), 8); cage.position.y = 2.5; g.add(cage); const top = kit.cone(0.42, 0.35, F.m('brass'), 8); top.position.y = 3.1; g.add(top); const bot = kit.cyl(0.38, 0.38, 0.08, F.m('brass'), 8); bot.position.y = 2.45; g.add(bot);
    const flame = ball(kit, 0.18, 0xffc94a, { emissive: 0xff8a1f }); flame.name = 'flame'; flame.position.y = 2.78; flame.castShadow = false; g.add(flame); return g; },
  () => [cyl(0.5, 2.5)], SignalLantern);

export const MECHS = [deckCannon, ropeSwing, capstan, plankTrap, tideRiser, moonDial, bubbleColumn, whirlpool, kegChain, wheelDeck, driftRaft, buoy, lockGate, gangplank, vaultDoor, divingBell, geyserCoral, messageBottle, digSpot, pressurePlate, tidalMill, signalLantern];
