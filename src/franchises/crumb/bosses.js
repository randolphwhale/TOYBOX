// crumb bosses: MB Fridge Yeti (frost breath, ice-cube slam, chill aura; MELTS on lit hobs) and
// B The Head Chef's Gloves (a floating toque that commands two giant oven mitts + a rolling pin). Stomp each resting mitt
// twice to daze it; with both mitts dazed the chef's hat sinks down: stomp / strike it. Rolling-pin sweeps: jump over.
import * as THREE from 'three';
import { Foe, enemy, LOOT, fwd, yawOf, num, lobDir } from './foe.js';
import { spawnPart, capsuleHitsPlayer, despawn } from '../../parts/mech_util.js';
import { K, C, ball, cylC, mitt, chefHat, rollingPinMesh, emis } from './models.js';
import { heatAt } from './heat.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const fire = (self, ctx, id, from, dir, sm) => { try { return ctx.combat?.fire?.(id, { from, dir, owner: self, speedMul: sm }); } catch (e) { return null; } };

// ============================================================ MB: Fridge Yeti
class FridgeYeti extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.0, height: 3.0, hp: 10, speed: 2.6, heavy: true, loot: null, stepHeight: 0.6, heatPower: -1.0, heatR: 5, weak: { fire: 2 }, resist: { ice: 0 } });
    this.isBoss = true; this.hp = this.maxHp = num(this.props.hp, 10); this.setState('intro'); this.n = 0; this.freezable = false;
    const o = this.object3D; this.door = o.getObjectByName('door'); this.armL = o.getObjectByName('armL'); this.armR = o.getObjectByName('armR'); this.melt = 0;
  }
  get phase2() { return this.hp <= this.maxHp / 2; }
  think(dt, ctx) {
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    // melting on a lit hob (heat field minus its own chill) = stunned + damage
    if (this.meltCd > 0) this.meltCd -= dt;
    if (this.heat > 0.4 && s !== 'melting' && s !== 'intro' && !(this.meltCd > 0)) { this.setState('melting'); toast(ctx, 'The Fridge Yeti is MELTING! Hit it now!'); this.sfx('fire'); this.onHit({ kind: 'fire', damage: 0.5, from: null, dir: _v.set(0, 1, 0).clone() }, ctx); this.invuln = 0; }
    if (s === 'intro') { this.stopH(dt); if (d < 18) { toast(ctx, 'The FRIDGE YETI! Lure it onto a lit hob to melt it'); this.sfx('roar', { pitch: 0.6 }); this.setState('stalk'); } return; }
    if (s === 'melting') {
      this.stopH(dt, 40); this.glowColor.setHex(0xff7a3a); this.glow = 0.5 + Math.sin(this.t * 20) * 0.2;
      if (Math.random() < dt * 12) this.fx('smoke', this.center(), { count: 2, color: 0xffffff });
      if (st > 3) { this.glow = 0; this.meltCd = 5; this.setState('stalk'); this.body.vel.y = 9; this.body.grounded = false; this.walk(-5); }
      return;
    }
    if (s === 'stalk') { this.chase(dt, this.speed * (this.phase2 ? 1.35 : 1), 1, 3); if (st > (this.phase2 ? 2 : 2.8)) this.setState(['breath', 'slam', 'charge'][this.n++ % 3]); return; }
    if (s === 'breath') {
      this.stopH(dt); this.turnToPlayer(2.5, dt); if (this.door) this.door.rotation.y = -Math.min(1.4, st * 3);
      if (st > 0.6 && st < 2.2 && ((this._bt = (this._bt ?? 0) - dt) <= 0)) { this._bt = 0.12; const f = fwd(this.yaw); const a = Math.sin(st * 4) * 0.5; _a.set(f.x * Math.cos(a) + f.z * Math.sin(a), -0.08, f.z * Math.cos(a) - f.x * Math.sin(a)); fire(this, ctx, 'crumb_frost_breath', this.center().setY(this.pos.y + 1.6).addScaledVector(f, 1.1), _a, 1); this.sfx('freeze', { volume: 0.3 }); }
      if (st > 2.6) { if (this.door) this.door.rotation.y = 0; this.setState('stalk'); }
      return;
    }
    if (s === 'slam') {
      this.stopH(dt); if (this.armL) this.armL.rotation.x = this.armR.rotation.x = st < 0.7 ? -st * 3.5 : -2.4 + (st - 0.7) * 12;
      if (st > 0.9 && !this._slammed) {
        this._slammed = true; this.sfx('pound'); this.shake(0.5, 300); this.fx('ring', this.pos.clone(), { size: 6, color: C.frost }); this.fx('ice', this.center(), { count: 16 });
        const p = this.plr(); if (p && p.grounded !== false && d < 5.5 && Math.abs(p.pos.y - this.pos.y) < 1) this.hurtPlayer(1, 2);
        const n = this.phase2 ? 4 : 2; for (let i = 0; i < n; i++) { const a = this.yaw + (i / n) * Math.PI * 2 + 0.4; spawnPart(ctx, 'crumb_ice_chunk', _w.set(this.pos.x + Math.sin(a) * 3, this.pos.y + 3, this.pos.z + Math.cos(a) * 3), a, {}); }
      }
      if (st > 1.6) { this._slammed = false; if (this.armL) this.armL.rotation.x = this.armR.rotation.x = 0; this.setState('stalk'); }
      return;
    }
    if (s === 'charge') {
      if (st < 0.6) { this.stopH(dt); this.turnToPlayer(6, dt); this.poke(-0.05); return; }
      this.walk(9); this.strike(1.8, 0.3, 1, 2);
      if (this._wall || st > 2.2 || (this.body.grounded && this.ledgeAhead(0.6))) { if (this._wall) { this.shake(0.4, 200); this.sfx('clang', { pitch: 0.6 }); } this._wall = false; this.setState('stalk'); }
    }
  }
  onHit(hit, ctx = this.ctx) { if (this.state === 'melting' && hit && hit.kind !== 'fire') hit = { ...hit, damage: (hit.damage ?? 1) * 2 }; else if (this.state !== 'melting' && hit && ['slash', 'pierce', 'blunt', 'shot', 'ball'].includes(hit.kind)) hit = { ...hit, damage: (hit.damage ?? 1) * 0.5 }; return super.onHit(hit, ctx); }
  onDeath() { spawnPart(this.ctx, 'crumb_golden_spoon', this.pos.clone().setY(this.pos.y + 0.5), 0, { pop: true }); spawnPart(this.ctx, 'crumb_token', this.pos.clone().setY(this.pos.y + 0.5).add(_v.set(1, 0, 0)), 0, { pop: true }); toast(this.ctx, 'The Fridge Yeti thawed into a puddle!'); this.fx('splash', this.center(), { count: 30, color: C.ice }); }
}
export const fridgeYeti = enemy('crumb_fridge_yeti', 'Fridge Yeti', 'MINI-BOSS (10 HP): a furry fridge that breathes frost, slams down ice chunks and charges. A big CHILL source: its frozen fur shrugs off half your hits. Lure it onto a lit hob: while it MELTS it takes double damage. Weak to fire', [2.2, 3.2, 2.2],
  { tags: ['boss', 'miniboss', 'yeti', 'ice', 'fridge'], tier: 2, boss: true, props: { hp: { type: 'number', label: 'HP', default: 10, min: 3, max: 40, step: 1 } } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(3); const fur = kit.mat(0xf4fbff); const box = F.panel(1.7, 2.3, 1.4, C.porcelain, 0.3); box.position.y = 0.5; r.inner.add(box);
    for (let i = 0; i < 14; i++) { const t = kit.blob(0.3, fur, undefined, 1, 1.3, 1); const a = (i / 14) * Math.PI * 2; t.position.set(Math.sin(a) * 0.85, 0.6 + (i % 3) * 0.6, Math.cos(a) * 0.7 - 0.05); if (Math.cos(a) < 0.4) r.inner.add(t); }
    const door = kit.group(); door.name = 'door'; door.position.set(-0.8, 0.6, 0.72); r.inner.add(door); const dp = F.panel(1.6, 1.4, 0.12, 0xe8f2f8, 0.1); dp.position.x = 0.8; door.add(dp); const handle = kit.box(0.08, 0.8, 0.1, C.steel); handle.position.set(1.4, 0.3, 0.1); door.add(handle);
    const inner = kit.box(1.4, 1.2, 0.05, emis(kit, 0xbfefff, 0.6)); inner.position.set(0, 0.7, 0.66); r.inner.add(inner);
    const head = kit.blob(0.75, fur, undefined, 1.1, 0.8, 1); head.position.y = 2.6; r.inner.add(head); const face = kit.blob(0.5, 0x9fd0ea, undefined, 1, 0.7, 0.5); face.position.set(0, 2.75, 0.45); r.inner.add(face);
    const e = F.eyes('angry'); e.position.set(0, 3.05, 0.75); e.scale.setScalar(1.6); r.inner.add(e); const mouth = kit.box(0.5, 0.1, 0.05, 0x2a4a6a); mouth.position.set(0, 2.82, 0.72); r.inner.add(mouth); for (const s of [-1, 1]) { const tusk = kit.cone(0.06, 0.2, C.icing, 6); tusk.position.set(s * 0.18, 2.75, 0.74); r.inner.add(tusk); const horn = kit.cone(0.15, 0.5, 0xbfefff, 8); horn.position.set(s * 0.55, 3.2, 0); horn.rotation.z = -s * 0.5; r.inner.add(horn); }
    for (const [n, s] of [['armL', -1], ['armR', 1]]) { const a = kit.group(); a.name = n; a.position.set(s * 1.05, 2.3, 0); r.inner.add(a); const up = kit.capsule(0.3, 0.9, fur); up.rotation.z = Math.PI; up.position.y = 0.2; a.add(up); const fist = kit.blob(0.38, 0x9fd0ea, undefined, 1, 0.8, 1); fist.position.y = -1.6; a.add(fist); }
    for (const s of [-1, 1]) { const l = kit.capsule(0.32, 0.3, fur); l.position.set(s * 0.5, 0, 0); r.inner.add(l); } return r.root; }, FridgeYeti);

// ============================================================ B: The Head Chef's Gloves
// --- mitt (hidden, spawned by the chef; commanded through .cmd)
class ChefMitt extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.1, height: 1.0, hp: 2, speed: 0, gravity: 0, heavy: true, loot: null, contactDamage: 1 });
    this.noPhysics = true; this.side = num(part.props?.side, 1); this.setState('idle'); this.target = this.pos.clone(); this.dazeT = 0; this.chef = null; this.quietDeath = true; this.freezable = false;
  }
  cmd(s) { if (this.state === 'daze' && s !== 'recover') return; this.setState(s); }
  get resting() { return this.state === 'rest' || this.state === 'daze'; }
  think(dt, ctx) {
    const s = this.state, st = this.stateT, ch = this.chef; const o=this.gravityFrame?.orbit;
    const floorY=o?o.center.clone().applyQuaternion(this.gravityFrame.inv).y+o.r:ch?ch.home.y:this.pos.y;
    const p = this.plr(); const fast = ch?.phase2 ? 1.4 : 1;
    if (s === 'idle' || s === 'recover') { if (ch) this.target.set(ch.pos.x + this.side * 3, ch.pos.y - 1.5, ch.pos.z + 1); this.home.copy(this.target); this.approach(dt, 6); this.rig.spin.rotation.x = 0; if (s === 'recover' && st > 1) this.setState('idle'); }
    else if (s === 'hover') { if (p) this.target.set(p.pos.x, floorY + 5, p.pos.z); this.approach(dt, 7 * fast); this.rig.spin.rotation.x = -0.3; if (st > 1.4 / fast) this.setState('drop'); }
    else if (s === 'drop') { this.pos.y -= (8 + st * 30) * dt; if (this.pos.y <= floorY) { this.pos.y = floorY; this.setState('rest'); this.sfx('pound'); this.shake(0.4, 250); this.fx('ring', this.pos.clone(), { size: 4.5, color: C.cream }); this.fx('dust', this.pos.clone(), { count: 14 }); if (p && p.grounded !== false && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 3.5 && Math.abs(p.pos.y - floorY) < 1) { if (Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.4) this.crushHero(this.pos.clone().setY(floorY + 1.5)); else this.hurtPlayer(1, 2); } } }
    else if (s === 'rest') { this.rig.spin.rotation.x = 0; if (st > (ch?.phase2 ? 1.8 : 2.6)) this.setState('idle'); }
    else if (s === 'daze') { this.rig.spin.rotation.z = Math.sin(this.t * 6) * 0.2; this.pos.y = floorY; if (this.rig.dizzy) this.rig.dizzy.visible = true; if ((this.dazeT -= dt) <= 0) { this.hp = this.maxHp; this.rig.spin.rotation.z = 0; if (this.rig.dizzy) this.rig.dizzy.visible = false; this.setState('recover'); } }
    else if (s === 'sweep') { if (ch) { this.target.copy(ch.pinPos).addScaledVector(ch.pinSide, this.side * ch.arena * 0.85); this.target.y = ch.pinPos.y + 0.2; this.pos.lerp(this.target, Math.min(1, dt * 12)); } }
    this.stompable = this.resting;
    this.contactDamage = s === 'drop' ? 1 : 0;
  }
  approach(dt, sp) { _v.subVectors(this.target, this.pos); const d = _v.length(); if (d > 0.01) this.pos.addScaledVector(_v, Math.min(1, (sp * dt) / d)); }
  onStomp(p, ctx) { if (!this.resting) { if (this.state === 'drop') this.hurtPlayer(1); return; } this.bouncePlayer(13); this.onHit({ kind: 'stomp', from: p, dir: _v.set(0, -1, 0).clone() }, ctx); }
  onTouch(p) { if (this.state === 'drop') this.crushHero(this.pos.clone().setY(this.pos.y + 1)); }
  onHit(hit, ctx = this.ctx) {
    if (this.state !== 'rest' || this.invuln > 0) { if (!this.resting) { this.sfx('clang', { pitch: 0.7 }); } return false; }
    const d = hit?.kind === 'stomp' || hit?.kind === 'pound' ? 1 : Math.min(1, (hit?.damage ?? 1) * 0.5);
    this.hp -= d; this.hurtFlash(); this.poke(-0.8); this.invuln = 0.4; this.sfx('squeak', { pitch: 0.7 });
    if (this.hp <= 0) { this.setState('daze'); this.dazeT = this.chef?.phase2 ? 5 : 6.5; this.sfx('stomp', { pitch: 0.6 }); toast(ctx, 'Mitt dazed!'); }
    return true;
  }
}
export const chefMitt = enemy('crumb_chef_mitt', "Chef's Oven Mitt", "One of the Head Chef's giant oven mitts (spawned by the boss)", [2.2, 1.2, 2.2],
  { hidden: true, tags: ['boss'], props: { side: { type: 'number', label: 'Side', default: 1, min: -1, max: 1, step: 2 } } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1); const m = mitt(kit, 1.2, (part?.props?.side ?? 1) > 0 ? C.jam : C.mintDark); m.position.y = 0.05; r.inner.add(m); return r.root; }, ChefMitt);

// --- the chef (controller)
class HeadChef extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.0, height: 1.6, hp: 6, speed: 0, gravity: 0, heavy: true, loot: null, stompable: true });
    this.isBoss = true; this.noPhysics = true; this.hp = this.maxHp = num(this.props.hp, 6); this.mitts = []; this.n = 0; this.freezable = false;
    this.air = this.home.clone().setY(this.home.y + 6.5); this.pos.copy(this.air); this.pinPos = new THREE.Vector3(); this.pinSide = new THREE.Vector3(1, 0, 0); this.arena = num(this.props.arena, 9);
    this.pin = null; try { this.pin = this.addFx(ctx.kit.group(rollingPinMesh(ctx.kit, this.arena * 2, 0.7))); this.pin.visible = false; } catch (e) { this.pin = null; } this.setState('intro');
  }
  get phase2() { return this.hp <= this.maxHp / 2; }
  ensureMitts(ctx) {
    this.mitts = this.mitts.filter((m) => m && !m._removed && m.alive !== false);
    for (const side of [-1, 1]) { if (this.mitts.some((m) => m.side === side)) continue; const m = spawnPart(ctx, 'crumb_chef_mitt', _w.set(this.pos.x + side * 3, this.pos.y - 1.5, this.pos.z + 1), this.yaw, { side }); if (m) { m.chef = this; m.side = side; this.mitts.push(m); } }
  }
  think(dt, ctx) {
    const s = this.state, st = this.stateT; const p = this.plr();
    if (p) this.turnToward(yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z), 2, dt);
    if (s === 'intro') { this.bob(dt); if (p && p.pos.distanceTo(this.home) < 14) { this.ensureMitts(ctx); toast(ctx, "THE HEAD CHEF'S GLOVES! Stomp the mitts while they rest, then stomp the hat"); this.sfx('roar', { pitch: 1.2 }); this.setState('wait'); } return; }
    this.ensureMitts(ctx); const ms = this.mitts;
    if (s === 'tired') {
      _w.copy(this.home).setY(this.home.y + 0.05); this.pos.lerp(_w, Math.min(1, dt * 3)); this.rig.spin.rotation.z = Math.sin(this.t * 5) * 0.1;
      if (Math.random() < dt * 4) this.fx('sparkle', this.center().setY(this.pos.y + 2), { count: 1, color: 0xffffff });
      if (st > 5.5 || !ms.every((m) => m.state === 'daze')) { this.rig.spin.rotation.z = 0; for (const m of ms) { m.dazeT = 0; } this.setState('wait'); }
      return;
    }
    this.pos.lerp(this.air, Math.min(1, dt * 2)); this.bob(dt);
    if (ms.length === 2 && ms.every((m) => m.state === 'daze' && m.dazeT > 0)) { for (const m of ms) m.dazeT = Math.max(m.dazeT, 6); this.setState('tired'); toast(ctx, 'The chef is exhausted: STOMP THE HAT!'); this.sfx('whistle', { pitch: 0.6 }); return; }
    // one mitt dazed: send the other one in right away (its daze must not run out while the player waits for a slam)
    if (s === 'wait' && st > 0.4 && ms.some((m) => m.state === 'daze')) { const o = ms.find((m) => m.state !== 'daze'); if (o && o.state === 'idle') { this.setState('slam'); this._which = o.side; this._issued = false; return; } }
    if (s === 'slam' && this._issued && ms.some((m) => m.state === 'daze')) { for (const m of ms) if (m.state === 'idle' && st > 0.3) m.cmd('hover'); }
    if (s === 'wait') { if (st > (this.phase2 ? 0.8 : 1.4)) { const k = this.n++ % 3; this.setState(k === 2 && !ms.some((m) => m.state === 'daze' || m.state === 'rest') ? 'pin' : 'slam'); this._which = this.n % 2 ? 1 : -1; } return; }
    if (s === 'slam') {
      if (st < 0.1 && !this._issued) { this._issued = true; for (const m of ms) if ((this.phase2 || m.side === this._which) && m.state !== 'daze' && m.state !== 'rest') m.cmd('hover'); }
      if (st > (this.phase2 ? 4.4 : 4.8)) { this._issued = false; this.setState('wait'); }
      return;
    }
    if (s === 'pin') {
      const A = this.arena; const dur = this.phase2 ? 2.4 : 3.2; const k = Math.min(1, st / dur);
      if (this.pin) this.pin.visible = true;
      const f = fwd(this.homeYaw); const side = _a.set(f.z, 0, -f.x);
      this.pinPos.copy(this.home).addScaledVector(f, -A + 2 * A * k).setY(this.home.y + 0.7);
      for (const m of ms) if (m.state !== 'daze') { if (m.state !== 'sweep') m.cmd('sweep'); }
      this.pinSide.copy(side);
      if (this.pin) { this.pin.position.copy(this.pinPos); this.pin.rotation.set(0, this.homeYaw, 0);
        if(this.gravityFrame){this.pin.position.applyQuaternion(this.gravityFrame.q);this.pin.quaternion.premultiply(this.gravityFrame.q)} const c = this.pin.children[0]; if (c) c.rotation.x = k * 2 * A / 0.7; }
      _a.copy(this.pinPos).addScaledVector(side, -A); _b.copy(this.pinPos).addScaledVector(side, A);
      if (capsuleHitsPlayer(ctx, _a, _b, 0.6)) this.hurtPlayer(1, 1.6, this.pinPos);
      if (Math.random() < dt * 10) this.fx('dust', this.pinPos.clone().setY(this.home.y), { count: 2 });
      if (st > dur) { if (this.pin) this.pin.visible = false; for (const m of ms) if (m.state === 'sweep') m.cmd('idle'); this.setState('wait'); }
    }
  }
  bob(dt) { this.rig.spin.position.y = Math.sin(this.t * 1.6) * 0.25; }
  onStomp(p, ctx) { if (this.state !== 'tired') { this.hurtPlayer(1); return; } this.bouncePlayer(14); this.onHit({ kind: 'stomp', damage: 2, from: p, dir: _v.set(0, -1, 0).clone() }, ctx); }
  onTouch(p) { if (this.state !== 'tired') this.hurtPlayer(1); }
  onHit(hit, ctx = this.ctx) {
    if (this.state !== 'tired' || this.invuln > 0 || this.dead) { this.sfx('clang'); return false; }
    const d = hit?.kind === 'stomp' || hit?.kind === 'pound' ? 2 : 1; this.hp -= d; this.hurtFlash(); this.poke(-0.8); this.invuln = 0.8; this.sfx('hurt', { pitch: 0.7 });
    if (this.hp <= 0) { this.die('launch', hit); return true; }
    toast(ctx, this.hp <= this.maxHp / 2 ? 'The chef is FURIOUS: faster mitts!' : 'Ouch! Back to the kitchen!'); for (const m of this.mitts) { m.dazeT = 0; } this.setState('wait');
    return true;
  }
  onDeath() { for (const m of this.mitts) { try { m.die('poof'); } catch (e) {} } this.fx('confetti', this.center(), { count: 40 }); toast(this.ctx, "Order up! The Head Chef's Gloves are hung up for good!"); spawnPart(this.ctx, 'goal_star', this.home.clone().setY(this.home.y + 0.5), 0, { pop: true }); spawnPart(this.ctx, 'crumb_token', this.home.clone().setY(this.home.y + 0.5).add(_v.set(2, 0, 0)), 0, { pop: true }); }
  dispose() { for (const m of this.mitts) despawn(this.ctx, m); super.dispose(); }
}
export const headChef = enemy('crumb_head_chef', "The Head Chef's Gloves", 'BOSS (6 HP): a floating toque with two giant oven mitts that slam down and a rolling pin that sweeps the arena (jump it!). Stomp each resting mitt twice to daze it; with both dazed the hat sinks: stomp it. Place it in the middle of a flat arena', [3, 2.4, 3],
  { tags: ['boss', 'chef', 'gloves', 'mitts'], tier: 3, boss: true, props: { hp: { type: 'number', label: 'HP', default: 6, min: 2, max: 20, step: 1 }, arena: { type: 'number', label: 'Arena half-size (m)', default: 9, min: 5, max: 20, step: 1 } } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.6); const hat = chefHat(kit, 2.4); hat.position.y = 0.8; r.inner.add(hat);
    const face = kit.blob(0.85, 0xffd9b3, undefined, 1, 0.75, 0.9); face.position.y = -0.1; r.inner.add(face); const e = F.eyes('angry'); e.position.set(0, 0.75, 0.72); e.scale.setScalar(1.8); r.inner.add(e);
    for (const s of [-1, 1]) { const mo = kit.blob(0.35, 0x5a3420, undefined, 1.6, 0.5, 0.7); mo.position.set(s * 0.38, 0.3, 0.72); mo.rotation.z = s * -0.3; r.inner.add(mo); const ch = kit.sphere(0.13, 0xff9ec4); ch.position.set(s * 0.55, 0.45, 0.62); r.inner.add(ch); }
    const nose = kit.sphere(0.2, 0xffb48a); nose.position.set(0, 0.45, 0.82); r.inner.add(nose); const scarf = kit.cyl(0.7, 0.75, 0.25, C.jam, 16); scarf.position.y = -0.2; r.inner.add(scarf);
    return r.root; }, HeadChef);

export const BOSSES = [fridgeYeti, chefMitt, headChef];
