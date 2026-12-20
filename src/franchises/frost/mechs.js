// frost mechanisms. Signature WARMTH & SNOW: campfire + cocoa stand + hot spring + festival lantern (heat sources that refill
// ctx.weather.warmth), blizzard zone (pushes a cold snowstorm while you are inside), snow pile (scoop snowballs), golem plinth
// (stack three snowballs -> snow golem ally), plus Sun Mirror (bounces sunlight: melts ice, thaws statues, burns Grandmother
// Glacier's joints), ice barrier, avalanche trigger (outrun the wave!), ski-lift, thin ice, icicle trap, snow cannon,
// yodel bell (switch), ski-wax boost strip, aurora gate.
import { consumePress, hintOnce } from '../../play/Input.js';
import * as THREE from 'three';
import { box, cyl, sensor, sensorCyl, waterVolume, oneWay } from '../../collision/shapes.js';
import { Mech, num, bool, str, hurtPlayer, spawnPart, chanColor, despawn, toLocal, toWorld } from '../../parts/mech_util.js';
import { EnemyBase, fwd, yawOf } from '../../parts/enemies_base.js';
import { T, C, ball, glowM, iceM, campfireMesh, cocoaMug, snowPile, snowmanBody, scarf, beanie, lanternBall, icicle, crystalCluster, iceCrystal, signBoard, bunting, rockLump } from './models.js';
import { warm, chill } from './foe.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const sig = (ctx, ch) => { try { return !!ctx.signals?.get(ch); } catch (e) { return false; } };
const setSig = (ctx, ch, on) => { try { ctx.signals?.set(ch, on); } catch (e) {} };
const CH = { type: 'channel', label: 'Channel', default: 'A' };
const CH0 = { type: 'channel', label: 'Channel (empty = always)', default: '' };
const N = (label, d, min, max, step = 1) => ({ type: 'number', label, default: d, min, max, step });
const B = (label, d) => ({ type: 'bool', label, default: d });
const mech = (id, label, description, size, extra, buildMesh, colliders, Cls) => ({
  id, category: extra.category || 'contraptions', label, description, size, scaleMode: extra.scaleMode || 'none', tier: extra.tier ?? 0, tags: ['frost', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders, create: Cls ? (part, ctx) => new Cls(part, ctx) : undefined, hidden: !!extra.hidden,
});
const refs = (g, o) => { g.userData.refs = { ...(g.userData.refs || {}), ...o }; return g; };
const isHeat = (h) => h && (h.kind === 'fire' || h.element === 'fire' || h.element === 'sun');
const fireNear = (ctx, pos, r) => (ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isProjectile && e.alive !== false && (e.rec?.hit?.kind === 'fire' || e.rec?.hit?.element === 'fire')) || []).length > 0;
const iceNear = (ctx, pos, r) => (ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isProjectile && e.alive !== false && (e.rec?.hit?.kind === 'ice' || e.rec?.hit?.element === 'ice')) || []).length > 0;
const near2D = (p, pos, r, dy = 1.6) => p && !p.dead && Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < r && Math.abs(p.pos.y - pos.y) < dy;

// ============================================================ 1. Campfire (heat source)
class FrostCampfire extends Mech {
  constructor(part, ctx) { super(part, ctx); this.heat = num(part, 'warmth', 5); this.lit = bool(part, 'lit', true); this.heatRadius = this.lit ? this.heat : 0; this.acc = 0; this.restT = 0; this.chk = 0; }
  setLit(on) { if (on === this.lit) return; this.lit = on; this.heatRadius = on ? this.heat : 0; this.burst(on ? 'fire' : 'steam', this.world(0, 0.6, 0), { count: 10 }); this.sfx(on ? 'fire' : 'splash', { pitch: on ? 1 : 1.6 }); if (on) toast(this.ctx, 'Campfire lit: warm up here!'); }
  onHit(hit) { if (isHeat(hit)) this.setLit(true); else if (hit && (hit.kind === 'water' || hit.kind === 'ice') && bool(this.part, 'dousable', true)) this.setLit(false); return true; }
  step(dt, ctx) {
    if ((this.chk -= dt) <= 0) { this.chk = 0.2; if (!this.lit && fireNear(ctx, this.world(0, 0.5, 0), 1.5)) this.setLit(true); else if (this.lit && bool(this.part, 'dousable', true) && iceNear(ctx, this.world(0, 0.5, 0), 1.3)) this.setLit(false); }
    const f = this.refs.flames; if (f) { f.visible = this.lit; if (this.lit) { const s = 1 + Math.sin(this.t * 13) * 0.08 + Math.sin(this.t * 7.3) * 0.06; f.scale.set(s, 1 + Math.sin(this.t * 9.1) * 0.15, s); f.rotation.y += dt * 1.5; } }
    if (this.lit) { this.acc += dt * 5; while (this.acc >= 1) { this.acc -= 1; this.burst('ember', this.world((Math.random() - 0.5) * 0.4, 0.7, (Math.random() - 0.5) * 0.4), { count: 1, size: 0.6, speed: 0.6 }); } }
    const p = this.player;
    if (this.lit && near2D(p, this.pos, this.heat)) { warm(ctx, dt * 0.25);
      if (bool(this.part, 'heals', true) && near2D(p, this.pos, 2.6, 1.5)) { this.restT += dt; if (this.restT > 4) { this.restT = 0; const g = ctx.game; if (g && g.hearts < g.maxHearts) { g.heal(1); this.burst('sparkle', p.pos.clone().setY(p.pos.y + 1.6), { count: 8, color: 0xff6a6a }); this.sfx('heal'); } } } else this.restT = 0; }
  }
}
export const campfire = mech('frost_campfire', 'Alpine Campfire', 'WARMTH: stone-ringed campfire. Stand close to refill your warmth meter (rest beside it to heal). Snow puts it out, fire relights it.', [1.6, 1.2, 1.6],
  { tags: ['fire', 'warmth', 'heat', 'signature', 'checkpoint'], props: { warmth: N('Warm radius (m)', 5, 2, 8, 0.5), lit: B('Lit', true), heals: B('Rest heals', true), dousable: B('Snow douses it', true) } },
  (part, kit) => { const g = campfireMesh(kit, 1); const fl = g.getObjectByName('flames'); for (const sx of [-1, 1]) { const st = kit.cyl(0.04, 0.04, 1.2, C.woodDark, 5); st.position.set(sx * 0.6, 0, 0); g.add(st); } const bar = kit.cyl(0.03, 0.03, 1.3, C.woodDark, 5); bar.rotation.z = Math.PI / 2; bar.position.set(0.65, 1.15, 0); g.add(bar);
    const pot = kit.cyl(0.2, 0.16, 0.28, C.ink, 10); pot.position.y = 0.75; g.add(pot); const cocoa = kit.cyl(0.18, 0.18, 0.02, C.cocoa, 10); cocoa.position.y = 1.0; g.add(cocoa); g.userData.fitSolids = 'replace'; return refs(g, { flames: fl }); },
  () => [cyl(0.5, 0.3)], FrostCampfire);

// ============================================================ 2. Cocoa Stand
class CocoaStand extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.heatRadius = 2.5; this.steamT = 0; }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    if ((this.steamT -= dt) <= 0) { this.steamT = 0.5; this.burst('steam', this.world(0.4, 1.5, 0.2), { count: 1 }); }
    const p = this.player; if (!p || this.cd > 0) return;
    const l = this.playerLocal(); if (!l || Math.abs(l.x) > 1.6 || l.z < 0.2 || l.z > 2.2 || Math.abs(l.y) > 1.5) return;
    this.cd = num(this.part, 'cooldown', 6);
    warm(ctx, 1); try { ctx.game?.heal?.(num(this.part, 'hearts', 1)); } catch (e) {}
    try { if (ctx.equipment?.has?.('frost_cocoa_flask')) ctx.equipment.addAmmo('frost_cocoa_flask', 3); } catch (e) {}
    try { ctx.objectives?.report?.('collect', { tag: 'cocoa', n: 1 }); } catch (e) {}
    this.sfx('heal'); this.burst('sparkle', p.pos.clone().setY(p.pos.y + 1.4), { count: 10, color: C.gold }); toast(ctx, 'Hot cocoa! Warm and toasty (+heart)');
  }
}
export const cocoaStand = mech('frost_cocoa_stand', 'Cocoa Stand', 'WARMTH: festival cocoa cart. Walk up to the front for a steaming mug: full warmth, +1 heart and 3 flask refills', [2.6, 2.6, 1.6],
  { tags: ['cocoa', 'warmth', 'heal', 'shop', 'festival', 'signature'], props: { cooldown: N('Cooldown (s)', 6, 1, 60), hearts: N('Hearts healed', 1, 0, 3) } },
  (part, kit) => { const F = T(kit); const g = kit.group(); const cart = F.panel(2.4, 1.0, 1.2, C.wool, 0.06); cart.position.y = 0.3; g.add(cart);
    for (const sx of [-1, 1]) { const w = kit.cyl(0.32, 0.32, 0.1, C.woodDark, 14); w.rotation.z = Math.PI / 2; w.position.set(sx * 1.25, 0.0, 0); g.add(w); }
    const top = F.panel(2.5, 0.08, 1.3, C.wood, 0.03); top.position.y = 1.3; g.add(top);
    for (let i = 0; i < 3; i++) { const m = cocoaMug(kit, 0.8); m.position.set(-0.6 + i * 0.6, 1.38, 0.35); g.add(m); }
    const urn = kit.cyl(0.25, 0.28, 0.6, C.metal, 12); urn.position.set(0.4, 1.38, -0.25); g.add(urn); const lid = kit.cone(0.26, 0.15, C.wool, 12); lid.position.set(0.4, 1.98, -0.25); g.add(lid);
    for (const x of [-1.15, 1.15]) { const p = kit.cyl(0.04, 0.04, 1.3, C.woodDark, 6); p.position.set(x, 1.3, -0.5); g.add(p); }
    const sign = signBoard(kit, 2.2, 0.5, C.cocoa); sign.position.set(0, 2.45, -0.5); g.add(sign); const mug = cocoaMug(kit, 1.2); mug.position.set(0, 2.95, -0.5); g.add(mug); return g; },
  () => [box(2.4, 1.35, 1.2, [0, 0, 0])], CocoaStand);

// ============================================================ 3. Blizzard Zone (cold snowstorm while inside)
class BlizzardZone extends Mech {
  constructor(part, ctx) { super(part, ctx); this.tok = null; this.inside = false; this.acc = 0; this.flurry = this.object3D.getObjectByName('flurry'); if (this.flurry) this.flurry.visible = false; }
  active(ctx) { const ch = str(this.part, 'channel', ''); return !ch || sig(ctx, ch) !== bool(this.part, 'invert', false); }
  step(dt, ctx) {
    const W = ctx.weather; const l = this.playerLocal(); const sx = (this.scale?.x || 1), sz = (this.scale?.z || 1);
    const w = 5, d = 5, h = 6; const inside = !!l && Math.abs(l.x) <= w && Math.abs(l.z) <= d && l.y > -1 && l.y < h && this.active(ctx);
    if (inside !== this.inside && W) {
      this.inside = inside;
      if (inside) { this.tok = W.push?.('snow', { intensity: num(this.part, 'intensity', 1), cold: true, windDir: (this.yaw * 180) / Math.PI, windSpeed: num(this.part, 'wind', 4) }); toast(ctx, 'Blizzard! Your warmth is draining: find a fire or cocoa'); }
      else { this._release(); }
    }
    if (this.flurry) { this.flurry.visible = this.active(ctx) && !!this.player && this.player.pos.distanceTo(this.pos) < 40 * Math.max(sx, sz); this.flurry.rotation.y += dt * 2; }
    if (this.active(ctx) && this.player && this.player.pos.distanceTo(this.pos) < 30) { this.acc += dt * 6; while (this.acc >= 1) { this.acc -= 1; this.burst('snowpuff', this.world((Math.random() - 0.5) * 9, Math.random() * 4, (Math.random() - 0.5) * 9), { count: 1, size: 0.8 }); } }
  }
  _release() {
    if(this.tok!=null)this.ctx.weather?.pop?.(this.tok);
    this.tok=null;this.inside=false;
  }
  onActiveChange(active) { if(!active)this._release(); }
  dispose() { this._release(); super.dispose?.(); }
}
export const blizzardZone = mech('frost_blizzard_zone', 'Blizzard Zone', 'WARMTH: a 10x10 m area (scale it) of howling cold snowstorm: while you are inside, your warmth meter drains. Optional channel switches it on/off.', [10, 6, 10],
  { tags: ['weather', 'snow', 'cold', 'zone', 'signature', 'blizzard'], scaleMode: 'xyz', props: { intensity: N('Intensity', 1, 0.3, 1, 0.1), wind: N('Wind (m/s)', 4, 0, 12, 1), channel: CH0, invert: B('On when channel OFF', false) } },
  (part, kit) => { const g = kit.group(); const edge = kit.mat(C.ice, { transparent: true, opacity: 0.18 }); const fl = kit.box(10, 0.05, 10, edge); fl.castShadow = false; g.add(fl);
    for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) { const p = kit.cyl(0.08, 0.08, 1.6, C.wool, 6); p.position.set(x, 0, z); g.add(p); const f = kit.box(0.5, 0.3, 0.03, C.ice); f.position.set(x + 0.25, 1.35, z); g.add(f); }
    const flurry = kit.group(); flurry.name = 'flurry'; g.add(flurry); for (let i = 0; i < 24; i++) { const s = kit.star(0.12, 0.03, kit.mat(C.snow, { transparent: true, opacity: 0.8 })); s.castShadow = false; const a = i * 2.4; s.position.set(Math.cos(a) * (1 + (i % 5)), 0.5 + (i * 0.37) % 5, Math.sin(a) * (1 + (i % 5))); flurry.add(s); } return g; },
  () => [], BlizzardZone);

// ============================================================ 4. Snow Pile (scoop snowballs)
class SnowPile extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.ball = null; this.amt = 1; this.mound = this.object3D.getObjectByName('mound'); }
  scoop(ctx) {
    if (this.cd > 0 || this.amt < 0.34) return false;
    if (this.ball && this.ball.alive !== false && this.ball.pos.distanceTo(this.pos) < 3) return false;
    this.cd = 0.6; this.amt -= 0.34;
    this.ball = spawnPart(ctx, 'frost_snowball', this.world(0, 1.1, 0), this.yaw, { size: num(this.part, 'size', 0.35) }, _v.set(0, 3, 0));
    this.burst('snowpuff', this.world(0, 0.6, 0), { count: 10 }); this.sfx('stomp', { pitch: 1.6 });
  }
  onHit(hit, ctx = this.ctx) { this.scoop(ctx); return true; }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    this.amt = Math.min(1, this.amt + dt / num(this.part, 'regrow', 8));
    if (this.mound) this.mound.scale.set(1, 0.35 + this.amt * 0.65, 1);
    // crouch-dig: crouch next to the pile
    const p = this.player, nr = p && p.pos.distanceTo(this.pos) < 2.2; if (nr) hintOnce(ctx, 'frost_snow_pile', 'Snow Pile: crouch ({crouch}) beside it to scoop a snowball'); if (nr && p.grounded && ctx.input?.crouch?.pressed && this.scoop(ctx) !== false) consumePress(ctx.input, 'crouch'); // scooped: no crouch/pound on the same press
  }
}
export const snowPileMech = mech('frost_snow_pile', 'Snow Pile', 'SNOW: a deep snow heap. Hit it (or crouch beside it) to scoop out a snowball you can roll into a giant one. Regrows.', [2, 1.2, 2],
  { tags: ['snow', 'snowball', 'spawner', 'signature'], props: { size: N('Snowball size', 0.35, 0.2, 0.8, 0.05), regrow: N('Regrow time (s)', 8, 1, 60) } },
  (part, kit) => { const g = kit.group(); const m = snowPile(kit, 1, 0.55); m.name = 'mound'; g.add(m); const sh = kit.group(); sh.position.set(0.7, 0.3, 0.3); sh.rotation.z = -0.6; const st = kit.cyl(0.03, 0.03, 0.8, C.wood, 5); sh.add(st); const bl = kit.roundedBox(0.25, 0.28, 0.04, 0.02, C.wool); bl.position.y = 0.8; sh.add(bl); g.add(sh); return g; },
  () => [cyl(0.85, 0.5)], SnowPile);

// ============================================================ 5. Snow Golem (ally) + Golem Plinth
class SnowGolem extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.55, height: 2.0, hp: 6, stompable: false, contactDamage: 0 });
    this.isEnemy = false; this.friendly = true; this.isAlly = true; this.tameable = false; this.hp = 6; this.life = num(part, 'life', 45); this.cd = 0; this.throwCd = 1; this.armR = this.object3D.getObjectByName('gArmR');
  }
  onTouch() {} onStomp(player) { try { player.bounce?.(12); } catch (e) {} }
  onHit(hit, ctx) { if (!hit || hit.from === this.ctx.player || hit.from?.isPlayer || hit.owner === this.ctx.player) return false; if (isHeat(hit)) hit = { ...hit, damage: (hit.damage ?? 1) * 2 }; if (hit.kind === 'ice') return false; return this.applyDamage({ ...hit, kind: hit.kind === 'stomp' ? 'blunt' : hit.kind }, ctx); }
  think(dt, ctx) {
    this.life -= dt; if (this.life <= 0) { this.fx('snowpuff', this.center(), { count: 20 }); this.die('poof'); return; }
    this.cd -= dt; this.throwCd -= dt;
    let tgt = null, bd = 14;
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, 14, (e) => e.isEnemy && !e.dead && !e.dying && !e.isProjectile && !e.friendly) || []) { const d = e.pos.distanceTo(this.pos); if (d < bd) { bd = d; tgt = e; } }
    if (tgt) {
      _v.set(tgt.pos.x - this.pos.x, 0, tgt.pos.z - this.pos.z); this.turnToward(yawOf(_v.x, _v.z), 6, dt);
      if (bd > 2.2) { if (this.body.grounded && this.ledgeAhead(0.5)) this.stopH(dt); else this.walk(3.6); if (this.throwCd <= 0 && bd < 12) { this.throwCd = 2.2; try { ctx.combat.fire('frost_snowball_p', { from: this.center().setY(this.pos.y + 1.8), dir: _u.set(tgt.pos.x - this.pos.x, tgt.pos.y + 0.6 - this.pos.y - 1.8 + bd * 0.12, tgt.pos.z - this.pos.z).normalize().clone(), owner: ctx.player }); } catch (e) {} this._swing = 0.3; } }
      else { this.stopH(dt); if (this.cd <= 0) { this.cd = 0.9; this._swing = 0.3; this.sfx('kick', { pitch: 0.8 }); try { tgt.onHit?.({ kind: 'blunt', damage: 2, knock: 8, from: ctx.player, dir: _v.normalize().clone(), pos: tgt.pos.clone() }, ctx); } catch (e) {} } }
    } else {
      const p = this.plr(); const d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : 0;
      if (p && d > 3.5) { _v.set(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z); this.turnToward(yawOf(_v.x, _v.z), 5, dt); if (this.body.grounded && this.ledgeAhead(0.5)) this.stopH(dt); else this.walk(Math.min(6, d)); } else this.stopH(dt);
      if (p && d > 40) { this.pos.set(p.pos.x - 2, p.pos.y + 1, p.pos.z - 2); }
    }
  }
  animate(dt) { if (this._swing > 0) this._swing -= dt; if (this.armR) this.armR.rotation.x = this._swing > 0 ? -2.2 : Math.sin(this.t * 4) * 0.3; this.rig.spin.rotation.z = Math.sin(this.t * 5) * 0.05 * Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z)); if (this.life < 5) this.setOpacity(0.5 + 0.5 * Math.abs(Math.sin(this.t * 8))); }
}
export const snowGolem = mech('frost_snow_golem', 'Snow Golem (ally)', 'SNOW: a friendly snow golem that follows you, pummels and pelts your enemies, then crumbles after a while. Made on a Golem Plinth from three snowballs.', [1.4, 2.2, 1.4],
  { category: 'enemies', tags: ['golem', 'ally', 'snowman', 'friend', 'signature'], props: { life: N('Lifetime (s)', 45, 5, 600, 5) } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(2); const b = snowmanBody(kit, 1.05, false); r.inner.add(b); const h = b.getObjectByName('head'); const e = F.eyes('glow'); e.position.set(0, 0.08, 0.24); e.scale.setScalar(0.6); (h || r.inner).add(e);
    const hat = beanie(kit, 0.9, C.aurora, C.snow); hat.position.y = 0.18; (h || r.inner).add(hat);
    for (const [n, sx] of [['gArmL', -1], ['gArmR', 1]]) { const a = kit.group(); a.name = n; a.position.set(sx * 0.42, 1.25, 0); r.inner.add(a); const arm = kit.cyl(0.04, 0.05, 0.75, C.woodDark, 5); arm.rotation.x = Math.PI; arm.rotation.z = sx * 0.3; a.add(arm); const fist = ball(kit, 0.16, C.snow); fist.position.set(sx * 0.2, -0.75, 0); a.add(fist); }
    return r.root; }, () => [], SnowGolem);

class GolemPlinth extends Mech {
  constructor(part, ctx) { super(part, ctx); this.n = 0; this.parts = [0, 1, 2].map((i) => this.object3D.getObjectByName('seg' + i)); this.parts.forEach((p) => p && (p.visible = false)); this.cd = 0; }
  step(dt, ctx) {
    if (this.cd > 0) { this.cd -= dt; return; }
    for (const e of ctx.world?.entitiesInRadius?.(this.world(0, 0.6, 0), 1.6, (e) => e.isSnowball && e.alive !== false && !e.carriedBy && (e.r ?? 0) >= num(this.part, 'minSize', 0.45)) || []) {
      despawn(ctx, e); this.parts[this.n] && (this.parts[this.n].visible = true); this.n++;
      this.burst('snowpuff', this.world(0, 0.6 + this.n * 0.6, 0), { count: 12 }); this.sfx('stomp', { pitch: 1.2 + this.n * 0.15 });
      toast(ctx, this.n < 3 ? `Snow golem: ${this.n}/3 snowballs` : 'The snow golem wakes up!');
      if (this.n >= 3) { this.n = 0; this.cd = 1.5; this.parts.forEach((p) => p && (p.visible = false)); spawnPart(ctx, 'frost_snow_golem', this.world(0, 0.5, 1.2), this.yaw, { life: num(this.part, 'life', 45) }); this.burst('confetti', this.world(0, 1.5, 0), { count: 20 }); const ch = str(this.part, 'channel', ''); if (ch) setSig(ctx, ch, true); }
      break;
    }
  }
}
export const golemPlinth = mech('frost_golem_plinth', 'Golem Plinth', 'SNOW: roll three big snowballs onto this festival plinth to build a snow golem ally (optional channel switches on when it wakes)', [2, 0.6, 2],
  { tags: ['golem', 'snowball', 'build', 'signature'], props: { minSize: N('Min snowball size', 0.45, 0.2, 1.2, 0.05), life: N('Golem lifetime (s)', 45, 5, 600, 5), channel: CH0 } },
  (part, kit) => { const F = T(kit); const g = kit.group(); const base = F.panel(2, 0.4, 2, C.rockDark, 0.1); g.add(base); const top = kit.cyl(0.85, 0.9, 0.1, C.wool, 18); top.position.y = 0.4; g.add(top);
    for (let i = 0; i < 3; i++) { const s = ball(kit, [0.5, 0.38, 0.28][i], kit.mat(C.snow, { transparent: true, opacity: 0.9 })); s.name = 'seg' + i; s.position.y = [0.95, 1.7, 2.3][i]; g.add(s); }
    for (let i = 0; i < 3; i++) { const dot = ball(kit, 0.07, glowM(kit, C.aurora, 0.8)); dot.position.set(-0.4 + i * 0.4, 0.25, 1.01); g.add(dot); } const sign = signBoard(kit, 1.2, 0.35, C.aurora); sign.position.set(0, 0, 1.15); sign.scale.setScalar(0.7); g.add(sign); return g; },
  () => [box(2, 0.5, 2)], GolemPlinth);

// ============================================================ 6. Sun Mirror (redirect sunlight)
class SunMirror extends Mech {
  constructor(part, ctx) { super(part, ctx); this.beamT = 0; this.cd = 0; this.tickT = 0; this.target = null; this.tPos = new THREE.Vector3(); this.head = this.object3D.getObjectByName('head'); this.beam = this.object3D.getObjectByName('beam'); if (this.beam) this.beam.visible = false; this.prev = false; this.stoodT = 0; }
  onHit(hit, ctx = this.ctx) { if (hit && hit.from !== this && !isHeat(hit)) this.activate(ctx); return true; }
  findTarget(ctx) {
    const R = num(this.part, 'range', 28); const from = this.world(0, 2, 0); let best = null, bd = Infinity, bp = null;
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, R, (e) => e !== this && e.alive !== false && !e.dead && (typeof e.sunTarget === 'function' || e.isStatue && e.st === 'statue' || e.meltable)) || []) {
      const pt = typeof e.sunTarget === 'function' ? e.sunTarget(from) : (e.center ? e.center() : e.pos.clone().setY(e.pos.y + 1));
      if (!pt) continue; const d = pt.distanceTo(from) - (e.isBoss ? 100 : 0); if (d < bd) { bd = d; best = e; bp = pt; }
    }
    this.target = best; if (bp) this.tPos.copy(bp); return best;
  }
  activate(ctx) {
    if (this.cd > 0 || this.beamT > 0) return;
    if (!this.findTarget(ctx)) { this.sfx('clang', { pitch: 1.4 }); this.burst('sparkle', this.world(0, 2, 0), { count: 6, color: C.gold }); toast(ctx, 'The mirror glints... nothing icy in range'); return; }
    this.beamT = num(this.part, 'duration', 4); this.cd = num(this.part, 'cooldown', 3); this.tickT = 0; this.sfx('cast', { pitch: 0.7 }); this.sfx('fire', { pitch: 1.2 });
  }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', ''); if (ch) { const on = sig(ctx, ch); if (on && !this.prev) this.activate(ctx); this.prev = on; }
    if (this.standing({ x: 0, z: 0, hx: 0.9, hz: 0.9, top: 0.3 })) { this.stoodT += dt; if (this.stoodT > 0.15 && this.beamT <= 0 && this.cd <= 0) this.activate(ctx); } else this.stoodT = 0;
    if (this.cd > 0 && this.beamT <= 0) this.cd -= dt;
    const h = this.head;
    if (this.beamT > 0) {
      this.beamT -= dt; const t = this.target;
      if (!t || t.alive === false || t.dead) { this.beamT = 0; }
      else {
        const np = typeof t.sunTarget === 'function' ? t.sunTarget(this.world(0, 2, 0)) : (t.center ? t.center() : t.pos.clone().setY(t.pos.y + 1));
        if (!np) this.beamT = 0; else this.tPos.copy(np);
      }
      const from = this.world(0, 2, 0); _v.copy(this.tPos).sub(from); const len = _v.length();
      if (h && len > 0.01) { const yawL = Math.atan2(_v.x, _v.z) - this.yaw; h.rotation.set(-Math.asin(Math.max(-1, Math.min(1, _v.y / len))), yawL, 0, 'YXZ'); }
      if (this.beam) { this.beam.visible = this.beamT > 0; this.beam.scale.set(1 + Math.sin(this.t * 30) * 0.15, 1 + Math.sin(this.t * 30) * 0.15, len); }
      if ((this.tickT -= dt) <= 0 && this.beamT > 0 && t) {
        this.tickT = 0.5; try { t.onHit?.({ kind: 'fire', element: 'sun', damage: 1, from: this, pos: this.tPos.clone(), dir: _v.normalize().clone() }, ctx); } catch (e) { console.error(e); }
        this.burst('steam', this.tPos.clone(), { count: 4 }); this.burst('sparkle', this.tPos.clone(), { count: 4, color: C.gold });
        const p = this.player; if (p && hitsSeg(from, this.tPos, p)) hurtPlayer(ctx, this.tPos, { n: 1 });
      }
      if (this.beamT <= 0 && this.beam) this.beam.visible = false;
    } else if (h) { h.rotation.y += dt * 0.3; h.rotation.x = -0.4; }
  }
}
function hitsSeg(a, b, p) { _w.copy(b).sub(a); const L = _w.lengthSq(); if (L < 1e-6) return false; _u.set(p.pos.x, p.pos.y + 0.9, p.pos.z).sub(a); const t = Math.max(0, Math.min(1, _u.dot(_w) / L)); _u.set(p.pos.x, p.pos.y + 0.9, p.pos.z).sub(_w.multiplyScalar(t).add(a)); return t > 0.1 && t < 0.9 && _u.length() < 0.6; }
export const sunMirror = mech('frost_sun_mirror', 'Festival Sun Mirror', 'SUNLIGHT: a big brass festival mirror. Step on its pedal (or hit it / pulse its channel) and it bounces a scorching sunbeam at the nearest icy thing: melts ice barriers, thaws statues and burns Grandmother Glacier\'s joints', [2, 3, 2],
  { tags: ['mirror', 'sun', 'beam', 'melt', 'boss', 'puzzle'], props: { range: N('Range (m)', 28, 5, 60), duration: N('Beam time (s)', 4, 1, 15, 0.5), cooldown: N('Cooldown (s)', 3, 0, 30, 0.5), channel: CH0 } },
  (part, kit) => { const F = T(kit); const g = kit.group(); const pad = F.panel(1.8, 0.3, 1.8, C.rockDark, 0.08); g.add(pad); const sun = kit.star(0.3, 0.06, glowM(kit, C.gold, 0.7)); sun.rotation.x = -Math.PI / 2; sun.position.set(0, 0.32, 0.4); g.add(sun);
    const post = kit.cyl(0.1, 0.14, 1.7, C.wood, 8); post.position.y = 0.3; g.add(post);
    const head = kit.group(); head.name = 'head'; head.position.y = 2; g.add(head);
    const frame = kit.cyl(0.7, 0.7, 0.12, C.gold, 20); frame.rotation.x = Math.PI / 2; frame.position.z = -0.06; head.add(frame);
    const glass = kit.cyl(0.6, 0.6, 0.13, glowM(kit, 0xfff6d0, 0.6), 20); glass.rotation.x = Math.PI / 2; glass.position.z = -0.05; head.add(glass);
    const beam = kit.group(); beam.name = 'beam'; head.add(beam); const bm = kit.cyl(0.18, 0.3, 1, kit.mat(0xffe27a, { emissive: 0xffc94a, emissiveIntensity: 1, transparent: true, opacity: 0.55 }), 10); bm.rotation.x = Math.PI / 2; bm.castShadow = false; beam.add(bm);
    return g; },
  () => [box(1.8, 0.3, 1.8), cyl(0.15, 2)], SunMirror);

// ============================================================ 7. Ice Barrier (melts with heat; optional channel opens)
class IceBarrier extends Mech {
  constructor(part, ctx) { super(part, ctx); this.meltable = true; this.hp = num(part, 'heat', 3); this.max = this.hp; this.gone = false; this.chk = 0; }
  center() { return this.world(0, 1.5, 0); }
  sunTarget() { return this.gone ? null : this.center(); }
  melt(n = 1) { if (this.gone) return; this.hp -= n; this.burst('steam', this.center(), { count: 8 }); this.sfx('fire', { pitch: 1.6, volume: 0.5 }); this.visScale.y = Math.max(0.15, this.hp / this.max); if (this.hp <= 0) this.open(); }
  open() { this.gone = true; this.meltable = false; this.setColEnabled(0, false); this.object3D.visible = false; this.burst('ice', this.center(), { count: 20 }); this.burst('splash', this.world(0, 0.2, 0), { count: 12 }); this.sfx('break'); const ch = str(this.part, 'channel', ''); if (ch && bool(this.part, 'signals', false)) setSig(this.ctx, ch, true); }
  onHit(hit) { if (isHeat(hit)) this.melt(hit.element === 'sun' ? 1 : Math.max(1, hit.damage ?? 1)); else if (hit && (hit.kind === 'explosion' || hit.kind === 'pound') && bool(this.part, 'breakable', true)) this.melt(2); else { this.sfx('clang', { pitch: 1.8 }); } return true; }
  step(dt, ctx) { if (this.gone) return; if ((this.chk -= dt) <= 0) { this.chk = 0.25; if (fireNear(ctx, this.center(), 2.2)) this.melt(1); } const ch = str(this.part, 'channel', ''); if (ch && !bool(this.part, 'signals', false) && sig(ctx, ch)) this.open(); }
}
export const iceBarrier = mech('frost_ice_barrier', 'Ice Barrier', 'A thick wall of glacier ice blocking the way: melt it with fire or a Sun Mirror beam (ground-pound/explosions chip it). Channel: opens it, or (Signal on melt) is switched on when it melts', [4, 3, 1],
  { tags: ['ice', 'wall', 'door', 'melt', 'puzzle'], scaleMode: 'xyz', props: { heat: N('Heat to melt', 3, 1, 20), channel: CH0, signals: B('Signal channel on melt', false), breakable: B('Pound/explosions chip it', true) } },
  (part, kit) => { const g = kit.group(); const w = kit.roundedBox(4, 3, 1, 0.15, iceM(kit, C.ice, 0.75)); g.add(w); for (let i = 0; i < 5; i++) { const c = iceCrystal(kit, 0.5 + (i % 3) * 0.2, C.iceDeep); c.position.set(-1.6 + i * 0.8, 2.9, 0); g.add(c); } const fl = kit.star(0.4, 0.05, C.snow); fl.position.set(0, 1.1, 0.5); g.add(fl); return g; },
  () => [box(4, 3, 1)], IceBarrier);

// ============================================================ 8. Avalanche trigger + wave (outrun it!)
class AvalancheWave extends Mech {
  constructor(part, ctx) { super(part, ctx); this.dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.speed = num(part, 'speed', 7); this.dist = num(part, 'distance', 60); this.trav = 0; this.hitCd = 0; this.acc = 0; this.w = num(part, 'width', 12); this.scale.x = this.w / 12; }
  step(dt, ctx) {
    const k = Math.min(1, this.t * 1.5);
    const sp = this.speed * (0.6 + 0.4 * k); this.trav += sp * dt;
    _v.copy(this.pos).addScaledVector(this.dir, sp * dt);
    try { const g = ctx.world.groundAt(_v.x, _v.z, _v.y + 4, 10); if (g) _v.y += (g.y - _v.y) * Math.min(1, dt * 8); } catch (e) {}
    this.setPose(_v, this.yaw); this.visScale.set(1, k, 1);
    const roll = this.refs.roll; if (roll) roll.rotation.x += dt * sp * 0.8;
    if ((this.acc += dt * 20) >= 1) { this.acc = 0; this.burst('snowpuff', this.world((Math.random() - 0.5) * 12, 1 + Math.random() * 2, 0.5), { count: 2, size: 1.5 }); }
    if (Math.random() < dt * 3) try { ctx.camera?.shake?.(0.15, 200); } catch (e) {}
    const p = this.player; this.hitCd -= dt;
    if (p) { const l = toLocal(this, p.pos, _w); if (Math.abs(l.x) < 6 && l.z < 1.6 && l.z > -3 && l.y < 3.5 && l.y > -1.5 && this.hitCd <= 0) { this.hitCd = 1; hurtPlayer(ctx, this.pos, { n: 1, force: true }); p.addExternalVelocity?.(_u.copy(this.dir).multiplyScalar(14).setY(6)); chill(ctx, 0.2); } }
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, this.w / 2 + 1, (e) => e.isEnemy && !e.dead && !e.dying && !e.isBoss) || []) { const l = toLocal(this, e.pos, _w); if (Math.abs(l.z) < 1.8) try { e.onHit?.({ kind: 'crush', from: this, dir: this.dir.clone() }, ctx); } catch (err) {} }
    if (this.trav > this.dist) { this.burst('snowpuff', this.world(0, 1, 0), { count: 20 }); despawn(ctx, this); }
  }
}
export const avalancheWave = mech('frost_avalanche_wave', 'Avalanche', 'A rumbling wall of snow that thunders forward (+Z): get out of its way!', [12, 3.5, 3],
  { hidden: true, tags: ['avalanche', 'hazard'], props: { speed: N('Speed', 7, 2, 20, 0.5), distance: N('Distance', 60, 10, 300, 5), width: N('Width', 12, 4, 30) } },
  (part, kit) => { const g = kit.group(); const roll = kit.group(); roll.name = 'roll'; roll.position.y = 1.6; g.add(roll); const c = kit.cyl(1.6, 1.6, 12, C.snow, 12); c.rotation.z = Math.PI / 2; c.position.set(6, 0, 0); roll.add(c);
    for (let i = 0; i < 12; i++) { const b = ball(kit, 0.6 + (i % 3) * 0.35, i % 2 ? C.snow : C.snowShade); b.position.set(-5.5 + i, 1.2 + (i % 4) * 0.5, -0.6 - (i % 3) * 0.6); g.add(b); }
    for (let i = 0; i < 4; i++) { const r = rockLump(kit, 0.3, C.rock, 1, 0.8, 1, false); r.position.set(-4 + i * 2.7, 0.5, 1); g.add(r); }
    return refs(g, { roll }); }, () => [], AvalancheWave);

class AvalancheTrigger extends Mech {
  constructor(part, ctx) { super(part, ctx); this.fired = false; this.rearm = 0; }
  step(dt, ctx) {
    if (this.rearm > 0) { this.rearm -= dt; if (this.rearm <= 0) this.fired = false; }
    if (this.fired) return;
    const ch = str(this.part, 'channel', '');
    const l = this.playerLocal(); const trig = ch ? sig(ctx, ch) : (l && Math.abs(l.x) < 3 && Math.abs(l.z) < 1.5 && l.y > -1 && l.y < 4);
    if (!trig) return;
    this.fired = true; this.rearm = bool(this.part, 'repeat', true) ? num(this.part, 'rearm', 12) : Infinity;
    const back = num(this.part, 'behind', 10);
    spawnPart(ctx, 'frost_avalanche_wave', this.world(0, 0, -back), this.yaw, { speed: num(this.part, 'speed', 7), distance: num(this.part, 'distance', 60) + back, width: num(this.part, 'width', 12) });
    this.sfx('roar', { pitch: 0.3 }); try { ctx.camera?.shake?.(0.4, 600); } catch (e) {} toast(ctx, 'AVALANCHE! Run (or sled) for it!');
  }
}
export const avalancheTrigger = mech('frost_avalanche_trigger', 'Avalanche Trigger', 'SET-PIECE: cross this rope line (or pulse its channel) and an avalanche starts behind you, roaring forward along +Z. Outrun it on a sled!', [6, 1.2, 1],
  { tags: ['avalanche', 'trigger', 'chase', 'setpiece'], props: { speed: N('Wave speed', 7, 2, 20, 0.5), distance: N('Wave distance', 60, 10, 300, 5), behind: N('Starts behind (m)', 10, 2, 40), width: N('Width', 12, 4, 30), repeat: B('Re-arms', true), rearm: N('Re-arm (s)', 12, 2, 60), channel: CH0 } },
  (part, kit) => { const g = kit.group(); for (const x of [-3, 3]) { const p = kit.cyl(0.07, 0.08, 1.2, C.wool, 6); p.position.x = x; g.add(p); const s = signBoard(kit, 0.7, 0.4, C.gold); s.position.set(x, 1.2, 0); g.add(s); } const r = kit.cyl(0.025, 0.025, 6, C.wool, 4); r.rotation.z = Math.PI / 2; r.position.set(3, 1, 0); g.add(r); for (let i = 0; i < 6; i++) { const f = kit.cone(0.1, 0.22, i % 2 ? C.gold : C.wool, 3); f.rotation.x = Math.PI; f.position.set(-2.5 + i, 0.75, 0); g.add(f); } return g; },
  () => [], AvalancheTrigger);

// ============================================================ 9. Ski-lift (chair loop)
class LiftChair extends Mech { }
export const liftChair = mech('frost_lift_chair', 'Lift Chair', 'A ski-lift chair (driven by the Ski-Lift)', [1.6, 2.2, 1.2], { hidden: true, tags: ['lift'] },
  (part, kit) => { const F = T(kit); const g = kit.group(); const seat = F.panel(1.6, 0.25, 1.0, C.wool, 0.06); g.add(seat); const back = F.panel(1.6, 0.8, 0.15, C.wool, 0.05); back.position.set(0, 0.25, -0.45); g.add(back); for (const sx of [-1, 1]) { const h = kit.cyl(0.04, 0.04, 2.2, C.metal, 6); h.position.set(sx * 0.75, 0.1, -0.4); g.add(h); } const bar = kit.cyl(0.05, 0.05, 1.6, C.metal, 6); bar.rotation.z = Math.PI / 2; bar.position.set(0.8, 2.3, -0.4); g.add(bar); const grip = kit.cyl(0.04, 0.04, 0.5, C.ink, 6); grip.position.set(0, 2.3, -0.4); g.add(grip); return g; },
  () => [box(1.6, 0.25, 1.0)], LiftChair);
// The rope turns around each station wheel. Carry the seat and its rider
// through a continuous arc instead of jumping across the support posts.
const pulleyRadius = 1.1;
const turnLength = Math.PI * pulleyRadius;
// Keep the chair level across each loading deck, including its full seat
// depth. Speed is measured along the cable even on a very steep lift.
function cableProfile(L, H) {
  const flat = 2.2, run = L - 2 * flat, slope = Math.hypot(run, H);
  return { flat, run, slope, straight: slope + 2 * flat };
}
class SkiLift extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.chairs = [];
    this.L = num(part, 'length', 20);
    this.H = num(part, 'height', 8);
    this.profile = cableProfile(this.L, this.H);
    this.loop = 2 * (this.profile.straight + turnLength);
    this.n = Math.max(1, Math.min(8, num(part, 'chairs', 4) | 0));
    this.speed = num(part, 'speed', 2.2);
    this.u = 0;
  }
  chairPose(i) {
    const s = (this.u + this.loop * i / this.n) % this.loop;
    const half = this.loop / 2;
    const returning = s >= half;
    const d = returning ? s - half : s;
    const { flat, run, slope, straight } = this.profile;
    const angle = Math.max(0, d - straight) / pulleyRadius;
    const sign = returning ? -1 : 1;
    const x = -sign * pulleyRadius * Math.cos(angle);
    const rise = Math.min(1, Math.max(0, (d - flat) / slope));
    const along = Math.min(d, straight) - rise * (slope - run);
    const z = sign * (along - this.L / 2 + pulleyRadius * Math.sin(angle));
    const y = 0.6 + this.H * (returning ? 1 - rise : rise);
    return { pos: toWorld(this, _w.set(x, y, z), _v), yaw: this.yaw + angle + (returning ? Math.PI : 0) };
  }
  step(dt, ctx) {
    if (!this._spawned) {
      this._spawned = true;
      for (let i = 0; i < this.n; i++) {
        const {pos, yaw} = this.chairPose(i);
        this.chairs.push(spawnPart(ctx, 'frost_lift_chair', pos, yaw, {}));
      }
    }
    const ch = str(this.part, 'channel', '');
    if (ch && !sig(ctx, ch)) return;
    this.u = (this.u + this.speed * dt) % this.loop;
    this.chairs.forEach((c, i) => {
      if (!c || c.alive === false) return;
      const {pos, yaw} = this.chairPose(i);
      c.setPose(pos, yaw);
    });
    if (this.refs.wheel) this.refs.wheel.rotation.y += dt * this.speed / pulleyRadius;
  }
}
export const skiLift = mech('frost_ski_lift', 'Ski-Lift', 'A looping chair lift: chairs ride up the left cable (+Z, rising) and come back down the right. Hop on and enjoy the view!', [4.8, 12, 23.4],
  { tags: ['lift', 'platform', 'moving', 'ride', 'mount'], tier: 1, props: { length: N('Length (m)', 20, 6, 80), height: N('Rise (m)', 8, 0, 40, 0.5), chairs: N('Chairs', 4, 1, 8), speed: N('Speed (m/s)', 2.2, 0.5, 8, 0.1), channel: CH0 } },
  (part, kit) => { const F = T(kit); const g = kit.group(); const L = num(part, 'length', 20), H = num(part, 'height', 8);
    for (const [z, y] of [[-L / 2, 0], [L / 2, H]]) { const st = kit.group(); st.position.set(0, y, z); g.add(st); const base = F.panel(4.8, 0.5, 3.4, C.wool, 0.08); st.add(base); for (const sx of [-1, 1]) { const p = kit.cyl(0.15, 0.2, 3.2, C.metal, 8); p.position.set(sx * 2.2, 0.5, 0); st.add(p); } const roof = F.panel(4.8, 0.3, 3.4, C.wood, 0.06); roof.position.y = 3.6; st.add(roof); const wheel = kit.cyl(pulleyRadius, pulleyRadius, 0.15, C.ink, 18); wheel.position.y = 3.1; st.add(wheel); if (z > 0) wheel.name = 'wheel'; }
    const { flat, run, slope } = cableProfile(L, H);
    for (const x of [-pulleyRadius, pulleyRadius]) {
      for (const [z, y, len, angle] of [[-L / 2, 0, flat, 0], [-L / 2 + flat, 0, slope, Math.atan2(H, run)], [L / 2 - flat, H, flat, 0]]) {
        const c = kit.cyl(0.03, 0.03, len, C.ink, 4);
        c.rotation.x = Math.PI / 2 - angle;
        c.position.set(x, 3.15 + y, z);
        g.add(c);
      }
    }
    g.userData.fitSolids = 'replace'; return refs(g, { wheel: g.getObjectByName('wheel') }); },
  (part) => [box(4.8, 0.5, 3.4, [0, 0, -num(part, 'length', 20) / 2]), box(4.8, 0.5, 3.4, [0, num(part, 'height', 8), num(part, 'length', 20) / 2])], SkiLift);

// ============================================================ 10. Thin Ice (cracks, breaks, re-freezes)
class ThinIce extends Mech {
  constructor(part, ctx) { super(part, ctx); this.load = 0; this.broken = 0; this.cracks = this.object3D.getObjectByName('cracks'); this.sheet = this.object3D.getObjectByName('sheet'); }
  step(dt) {
    if (this.broken > 0) { this.broken -= dt; if (this.broken <= 0) { this.setColEnabled(0, true); this.object3D.visible = true; this.load = 0; this.burst('ice', this.world(0, 0.2, 0), { count: 8 }); } return; }
    if (this.standing({ x: 0, z: 0, hx: 1.5, hz: 1.5, top: 0.2 })) { this.load += dt; if (Math.random() < dt * 8) this.sfx('break', { pitch: 2 + Math.random(), volume: 0.3 }); } else this.load = Math.max(0, this.load - dt * 0.5);
    const k = this.load / num(this.part, 'time', 1.2);
    if (this.cracks) { this.cracks.visible = k > 0.15; this.cracks.scale.setScalar(0.4 + Math.min(1, k) * 0.6); }
    if (this.sheet) this.sheet.position.x = k > 0.6 ? Math.sin(this.t * 60) * 0.02 : 0;
    if (k >= 1) { this.broken = num(this.part, 'refreeze', 5); this.setColEnabled(0, false); this.object3D.visible = false; this.burst('ice', this.world(0, 0.2, 0), { count: 24 }); this.burst('splash', this.world(0, 0, 0), { count: 10 }); this.sfx('break', { pitch: 0.9 }); }
  }
}
export const thinIce = mech('frost_thin_ice', 'Thin Ice', 'A pane of thin pond ice: it creaks and cracks under you, then shatters. Re-freezes after a while.', [3, 0.2, 3],
  { tags: ['ice', 'platform', 'breakable', 'trap', 'slippery'], scaleMode: 'xyz', props: { time: N('Breaks after (s)', 1.2, 0.2, 5, 0.1), refreeze: N('Re-freeze (s)', 5, 1, 30) } },
  (part, kit) => { const g = kit.group(); const s = kit.box(3, 0.2, 3, iceM(kit, 0xbfe9ff, 0.6)); s.name = 'sheet'; g.add(s); const cr = kit.group(); cr.name = 'cracks'; cr.visible = false; cr.position.y = 0.21; g.add(cr); for (let i = 0; i < 6; i++) { const l = kit.box(1.4, 0.01, 0.05, C.snow); l.rotation.y = i * 1.05; l.position.set(Math.cos(i * 1.05) * 0.6, 0, -Math.sin(i * 1.05) * 0.6); cr.add(l); } return g; },
  () => [box(3, 0.2, 3, [0, 0, 0], { ice: true })], ThinIce);

// ============================================================ 11. Icicle Trap (drops when you pass under)
class IcicleTrap extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.ic = this.object3D.getObjectByName('ic'); this.shake = 0; }
  step(dt, ctx) {
    if (this.cd > 0) { this.cd -= dt; if (this.ic) this.ic.scale.setScalar(Math.max(0.01, 1 - this.cd / num(this.part, 'regrow', 4))); return; }
    const p = this.player;
    if (this.shake > 0) { this.shake -= dt; if (this.ic) this.ic.position.x = Math.sin(this.t * 60) * 0.04; if (this.shake <= 0) { this.cd = num(this.part, 'regrow', 4); if (this.ic) { this.ic.scale.setScalar(0.01); this.ic.position.x = 0; } try { ctx.combat.fire('frost_icicle_fall', { from: this.world(0, -0.4, 0), dir: _v.set(0, -1, 0), owner: this }); } catch (e) {} } return; }
    if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.4 && p.pos.y < this.pos.y && p.pos.y > this.pos.y - 14) { this.shake = 0.45; this.sfx('break', { pitch: 2.2, volume: 0.5 }); }
  }
}
export const icicleTrap = mech('frost_icicle_trap', 'Icicle Trap', 'A huge icicle hanging from a ledge: it shivers and drops when you walk underneath. Place it high up; it regrows.', [1, 1.6, 1],
  { tags: ['icicle', 'trap', 'hazard', 'ceiling'], props: { regrow: N('Regrow (s)', 4, 1, 20) } },
  (part, kit) => { const g = kit.group(); const cap = kit.blob(0.5, C.snow, undefined, 1, 0.35, 1); cap.position.y = 1.4; g.add(cap); const ic = kit.group(); ic.name = 'ic'; ic.position.y = 1.4; g.add(ic); const c = kit.cone(0.28, 1.4, iceM(kit), 7); c.rotation.x = Math.PI; c.position.y = 0; ic.add(c); for (const sx of [-1, 1]) { const s = kit.cone(0.1, 0.5, iceM(kit), 5); s.rotation.x = Math.PI; s.position.set(sx * 0.3, 0, 0.1); ic.add(s); } return refs(g, { ic }); },
  () => [box(1, 0.3, 1, [0, 1.4, 0])], IcicleTrap);

// ============================================================ 12. Snow Cannon (festival snowball turret)
class SnowCannon extends Mech {
  constructor(part, ctx) { super(part, ctx); this.timer = num(part, 'delay', 1); this.prev = false; this.recoil = 0; this.barrel = this.object3D.getObjectByName('barrel'); }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', '');
    if (ch) { const on = sig(ctx, ch); if (on && !this.prev) this.fire(ctx); this.prev = on; }
    else if ((this.timer -= dt) <= 0) { this.timer = num(this.part, 'interval', 2.5); const p = this.player; if (!p || p.pos.distanceTo(this.pos) < num(this.part, 'range', 30)) this.fire(ctx); }
    if (this.recoil > 0) { this.recoil = Math.max(0, this.recoil - dt * 3); if (this.barrel) this.barrel.position.z = 0.2 - Math.sin(this.recoil * Math.PI) * 0.25; }
  }
  fire(ctx) {
    const friendly = bool(this.part, 'friendly', false); const big = bool(this.part, 'big', false); const pitch = (num(this.part, 'pitch', 25) * Math.PI) / 180;
    const from = this.world(0, 1.1, 1.0); const dir = _v.set(Math.sin(this.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.yaw) * Math.cos(pitch));
    try { ctx.combat.fire(big ? 'frost_snowball_big' : friendly ? 'frost_snowball_p' : 'frost_snowball_e', { from, dir: dir.clone(), owner: friendly ? ctx.player : null, speedMul: num(this.part, 'power', 1) }); } catch (e) {}
    this.sfx('blast', { pitch: 1.4, volume: 0.6 }); this.burst('snowpuff', from, { count: 8 }); this.recoil = 1;
  }
}
export const snowCannon = mech('frost_snow_cannon', 'Snow Cannon', 'Festival snow cannon: lobs snowballs on a timer or channel pulse (friendly ones freeze enemies, big ones burst)', [1.2, 1.6, 1.6],
  { tags: ['cannon', 'turret', 'shooter', 'snowball'], props: { interval: N('Interval (s)', 2.5, 0.5, 15, 0.5), delay: N('First delay', 1, 0, 10, 0.5), pitch: N('Pitch (deg)', 25, 0, 70, 5), power: N('Power', 1, 0.4, 2, 0.1), range: N('Range', 30, 5, 80), friendly: B('Friendly', false), big: B('Big bursting snowballs', false), channel: CH0 } },
  (part, kit) => { const F = T(kit); const g = kit.group(); const base = F.panel(1.1, 0.5, 1.1, C.wood, 0.06); g.add(base); const yoke = kit.cyl(0.4, 0.45, 0.3, C.metal, 12); yoke.position.y = 0.5; g.add(yoke);
    const barrel = kit.group(); barrel.name = 'barrel'; barrel.position.set(0, 1.0, 0.2); barrel.rotation.x = -0.45; g.add(barrel); const b = kit.cyl(0.25, 0.32, 1.3, C.wool, 14); b.rotation.x = Math.PI / 2; b.position.z = -0.6; barrel.add(b); for (const z of [-0.4, 0.5]) { const r = kit.cyl(0.34, 0.34, 0.08, C.gold, 14); r.rotation.x = Math.PI / 2; r.position.z = z; barrel.add(r); } const sb = ball(kit, 0.2, C.snow); sb.position.z = 0.62; barrel.add(sb);
    const hopper = kit.cyl(0.35, 0.2, 0.4, C.metal, 10); hopper.position.set(0, 1.25, -0.4); g.add(hopper); const snow = snowPile(kit, 0.3, 0.5); snow.position.set(0, 1.62, -0.4); g.add(snow); g.userData.fitSolids = 'replace'; return refs(g, { barrel }); },
  () => [box(1.1, 1.0, 1.1)], SnowCannon);

// ============================================================ 13. Yodel Bell (switch + echo ring)
class YodelBell extends Mech {
  constructor(part, ctx) { super(part, ctx); this.spinnable = bool(part, 'spinHit', true); this.swing = 0; this.cd = 0; this.bell = this.object3D.getObjectByName('bell'); this.on = false; this.offT = 0; }
  onHit(hit, ctx = this.ctx) { this.ring(ctx); return true; }
  ring(ctx) {
    if (this.cd > 0) return; this.cd = 0.6; this.swing = 1; this.sfx('unlock', { pitch: 1.4 }); this.sfx('whistle', { pitch: 0.7, volume: 0.6 });
    this.burst('ring', this.world(0, 2.2, 0), { size: 6, color: C.gold }); this.burst('sparkle', this.world(0, 2.4, 0), { count: 10, color: C.gold });
    const ch = str(this.part, 'channel', 'A'); const mode = str(this.part, 'mode', 'toggle', ['toggle', 'pulse', 'timed', 'on']);
    if (mode === 'toggle') { this.on = !sig(ctx, ch); setSig(ctx, ch, this.on); }
    else if (mode === 'pulse') { try { ctx.signals?.pulse ? ctx.signals.pulse(ch) : (setSig(ctx, ch, true), setSig(ctx, ch, false)); } catch (e) {} }
    else if (mode === 'timed') { setSig(ctx, ch, true); this.offT = num(this.part, 'time', 5); } else setSig(ctx, ch, true);
    // the echo wakes statues and shakes nearby icicle traps / knocks foes back
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, num(this.part, 'echo', 8), (e) => e.alive !== false && e !== this) || []) {
      if (e.isStatue && typeof e.wake === 'function' && bool(this.part, 'wakes', true)) e.wake();
      else if (e.isEnemy && !e.dead && !e.isBoss) { try { e.onHit?.({ kind: 'blunt', damage: 0.5, knock: 9, from: ctx.player, dir: _v.copy(e.pos).sub(this.pos).setY(0).normalize().clone() }, ctx); } catch (err) {} }
      else if (e.shake !== undefined && e.cd !== undefined && e.ic) e.shake = 0.3;
    }
  }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    if (this.offT > 0) { this.offT -= dt; if (this.offT <= 0) setSig(ctx, str(this.part, 'channel', 'A'), false); }
    if (this.swing > 0) this.swing = Math.max(0, this.swing - dt * 0.8);
    if (this.bell) this.bell.rotation.x = Math.sin(this.t * 12) * 0.6 * this.swing;
    if (this.refs.lamp) this.refs.lamp.visible = sig(ctx, str(this.part, 'channel', 'A'));
  }
}
export const yodelBell = mech('frost_yodel_bell', 'Yodel Bell', 'A giant alpine cowbell on a frame: hit it to ring a channel (toggle / pulse / timed / on). Its echo knocks foes back and wakes ice statues.', [1.8, 3, 1],
  { tags: ['bell', 'switch', 'logic', 'music', 'echo'], props: { spinHit: B('Spin rings bell',true), channel: CH, mode: { type: 'select', label: 'Mode', options: ['toggle', 'pulse', 'timed', 'on'], default: 'toggle' }, time: N('Timed (s)', 5, 1, 60), echo: N('Echo radius', 8, 0, 20), wakes: B('Echo wakes statues', true) } },
  (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const p = kit.cyl(0.08, 0.1, 3, C.wood, 6); p.position.x = sx * 0.8; g.add(p); } const top = kit.cyl(0.07, 0.07, 1.8, C.wood, 6); top.rotation.z = Math.PI / 2; top.position.set(0.9, 2.9, 0); g.add(top); const r = bunting(kit, 1.6, 2.95); r.position.x = -0.8; g.add(r);
    const bell = kit.group(); bell.name = 'bell'; bell.position.y = 2.85; g.add(bell); const b = kit.cyl(0.25, 0.42, 0.8, C.gold, 14); b.position.y = -0.9; bell.add(b); const strap = kit.box(0.6, 0.08, 0.1, C.wool); strap.position.y = -0.1; bell.add(strap); const cl = ball(kit, 0.1, C.ink); cl.position.y = -0.95; bell.add(cl);
    const lamp = lanternBall(kit, chanColor(part?.props?.channel || 'A'), 0.12); lamp.position.set(0.8, 3.0, 0); lamp.visible = false; g.add(lamp); return refs(g, { lamp }); },
  () => [cyl(0.12, 3, [-0.8, 0, 0]), cyl(0.12, 3, [0.8, 0, 0])], YodelBell);

// ============================================================ 14. Hot Spring (warm healing pool)
class HotSpring extends Mech {
  constructor(part, ctx) { super(part, ctx); this.heatRadius = 2.6; this.t2 = 0; this.acc = 0; }
  step(dt, ctx) {
    if ((this.acc += dt * 3) >= 1) { this.acc = 0; this.burst('steam', this.world((Math.random() - 0.5) * 2.4, 0.4, (Math.random() - 0.5) * 2.4), { count: 1 }); }
    const p = this.player; if (!near2D(p, this.pos, 1.9, 1.2)) { this.t2 = 0; return; }
    warm(ctx, dt * 0.6); this.t2 += dt; if (this.t2 > 3) { this.t2 = 0; const g = ctx.game; if (g && g.hearts < g.maxHearts) { g.heal(1); this.sfx('heal'); this.burst('sparkle', p.pos.clone().setY(p.pos.y + 1.4), { count: 8, color: 0xff6a6a }); } }
  }
}
export const hotSpring = mech('frost_hot_spring', 'Alpine Hot Spring', 'WARMTH: a steaming rock pool. Wade in to warm right up; soak to heal.', [4, 0.6, 4],
  { tags: ['spring', 'water', 'warmth', 'heal', 'signature'], props: {} },
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const r = rockLump(kit, 0.42, C.rockDark, 1, 0.7, 1, i % 3 === 0); r.position.set(Math.cos(a) * 1.85, 0, Math.sin(a) * 1.85); g.add(r); } const w = kit.cyl(1.7, 1.7, 0.3, kit.mat(0x7fe6e0, { transparent: true, opacity: 0.75, emissive: 0x2a8f8a, emissiveIntensity: 0.3 }), 24); w.userData.passable = 'water'; g.add(w); const duck = kit.blob(0.12, C.gold, undefined, 1, 0.8, 1.3); duck.position.set(0.5, 0.3, 0.3); g.add(duck); g.userData.fitSolids = 'append'; return g; },
  () => [cyl(1.8, 0.15), waterVolume(3, 0.6, 3, [0, -0.3, 0])], HotSpring);

// ============================================================ 15. Ski-wax boost strip
class BoostStrip extends Mech {
  step(dt, ctx) {
    const p = this.player; if (!p) return; const l = this.playerLocal(); if (!l || Math.abs(l.x) > 1 || Math.abs(l.z) > 2 || l.y < -0.3 || l.y > 0.8 || !p.grounded) return;
    const k = num(this.part, 'power', 1); const f = fwd(this.yaw, _v);
    if (p.vel) { const sp = p.vel.x * f.x + p.vel.z * f.z; if (sp < 18 * k) { p.vel.x += f.x * 60 * k * dt; p.vel.z += f.z * 60 * k * dt; } }
    if (!this._fxT || this.t - this._fxT > 0.1) { this._fxT = this.t; this.burst('ice', p.pos.clone().setY(p.pos.y + 0.2), { count: 2 }); }
  }
}
export const boostStrip = mech('frost_boost_strip', 'Ski-Wax Strip', 'Glossy waxed strip that rockets you forward (+Z): line it up before a ski jump!', [2, 0.1, 4],
  { tags: ['boost', 'speed', 'ski', 'pad'], props: { power: N('Power', 1, 0.3, 3, 0.1) } },
  (part, kit) => { const g = kit.group(); const s = kit.box(2, 0.06, 4, kit.mat(0x8fe0ff, { emissive: 0x2a8fd0, emissiveIntensity: 0.4 })); g.add(s); for (let i = 0; i < 3; i++) { const ch = kit.cone(0.4, 0.6, glowM(kit, C.snow, 0.6), 3); ch.rotation.x = Math.PI / 2; ch.scale.y = 0.15; ch.position.set(0, 0.07, -1.2 + i * 1.2); g.add(ch); } return g; },
  () => [box(2, 0.06, 4)], BoostStrip);

// ============================================================ 16. Aurora Gate (channel door)
class AuroraGate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 0; this.curtain = this.object3D.getObjectByName('curtain'); }
  step(dt, ctx) {
    const open = sig(ctx, str(this.part, 'channel', 'A')) !== bool(this.part, 'invert', false);
    this.k = Math.max(0, Math.min(1, this.k + (open ? dt : -dt) * 1.5));
    this.setColEnabled(2, this.k < 0.5);
    if (this.curtain) { this.curtain.visible = this.k < 0.99; this.curtain.scale.y = Math.max(0.01, 1 - this.k); this.curtain.children.forEach((c, i) => { c.position.z = Math.sin(this.t * 2 + i) * 0.08; }); }
  }
}
export const auroraGate = mech('frost_aurora_gate', 'Aurora Gate', 'A gateway sealed by a shimmering aurora curtain that parts when its channel is on (ring a Yodel Bell!)', [4, 4, 1],
  { tags: ['door', 'gate', 'aurora', 'logic'], props: { channel: CH, invert: B('Open when channel OFF', false) } },
  (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const p = crystalCluster(kit, 0.9, C.iceDeep); p.position.x = sx * 1.9; g.add(p); const pil = kit.cyl(0.25, 0.3, 3.8, iceM(kit, C.ice, 0.9), 6); pil.position.x = sx * 1.9; g.add(pil); } const top = kit.box(4.4, 0.35, 0.6, iceM(kit, C.iceDeep, 0.9)); top.position.y = 3.8; g.add(top);
    const cur = kit.group(); cur.name = 'curtain'; cur.position.y = 3.7; g.add(cur); [C.aurora, C.auroraV, C.auroraP, C.aurora, C.auroraV].forEach((c, i) => { const b = kit.box(0.7, 3.7, 0.04, kit.mat(c, { emissive: c, emissiveIntensity: 0.9, transparent: true, opacity: 0.6 })); b.geometry.translate(0, -3.7 / 2 - 1.85, 0); b.position.x = -1.4 + i * 0.7; b.castShadow = false; cur.add(b); });
    const lamp = lanternBall(kit, chanColor(part?.props?.channel || 'A'), 0.14); lamp.position.set(0, 4.15, 0.2); g.add(lamp); return g; },
  () => [cyl(0.3, 4, [-1.9, 0, 0]), cyl(0.3, 4, [1.9, 0, 0]), box(3.4, 3.8, 0.4)], AuroraGate);

// ============================================================ 17. Festival Lantern Post (checkpoint + heat)
class LanternPost extends Mech {
  constructor(part, ctx) { super(part, ctx); this.lit = false; this.heatRadius = 0; this.lamp = this.object3D.getObjectByName('lampOn'); if (this.lamp) this.lamp.visible = false; }
  step(dt, ctx) {
    const p = this.player; if (this.lamp) this.lamp.visible = this.lit;
    if (!this.lit && near2D(p, this.pos, 1.6, 2)) {
      this.lit = true; this.heatRadius = num(this.part, 'warmth', 3.5); warm(ctx, 0.5); try { ctx.game?.setCheckpoint?.(this.pos.clone().add(_v.set(Math.sin(this.yaw) * 1.2, 0.1, Math.cos(this.yaw) * 1.2)), this.yaw); } catch (e) {}
      this.sfx('checkpoint'); this.burst('confetti', this.world(0, 2.4, 0), { count: 24 }); this.burst('fire', this.world(0, 2.3, 0), { count: 8 }); toast(ctx, 'Festival lantern lit: checkpoint!');
    }
    if (this.lit && near2D(p, this.pos, this.heatRadius)) warm(ctx, dt * 0.15);
  }
}
export const lanternPost = mech('frost_lantern_post', 'Festival Lantern', 'Touch to light it: a warm checkpoint lantern (also a small heat source once lit)', [1, 2.8, 1],
  { tags: ['checkpoint', 'lantern', 'light', 'warmth', 'festival'], props: { warmth: N('Warm radius', 3.5, 0, 6, 0.5) } },
  (part, kit) => { const g = kit.group(); const p = kit.cyl(0.07, 0.09, 2.4, C.woodDark, 6); g.add(p); const arm = kit.cyl(0.03, 0.03, 0.6, C.woodDark, 5); arm.rotation.z = Math.PI / 2; arm.position.set(0.6, 2.35, 0); g.add(arm);
    const off = lanternBall(kit, 0x8a6a4a, 0.22); off.position.set(0.5, 1.95, 0); g.add(off); const on = lanternBall(kit, C.ember, 0.24); on.name = 'lampOn'; on.position.set(0.5, 1.93, 0); g.add(on); const sc = kit.box(0.12, 0.7, 0.04, C.wool); sc.position.set(0.1, 1.5, 0.08); g.add(sc); const sn = snowPile(kit, 0.3, 0.5); g.add(sn); return g; },
  () => [cyl(0.12, 2.4)], LanternPost);

export const MECHS = [campfire, cocoaStand, blizzardZone, snowPileMech, snowGolem, golemPlinth, sunMirror, iceBarrier, avalancheWave, avalancheTrigger, liftChair, skiLift, thinIce, icicleTrap, snowCannon, yodelBell, hotSpring, boostStrip, auroraGate, lanternPost];
