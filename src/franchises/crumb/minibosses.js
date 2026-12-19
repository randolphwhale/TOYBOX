import {startPulse,drawPulse,pulseMesh} from '../../play/pulseMesh.js';
// crumb Wave 4 minibosses (docs/design/franchises_B.md 2.2). Both read the Heat & Chill field (heat.js) and fight in a readable cycle.
//   Souffle Sultan  The INVERTED fight: he is only beatable while TALL. Heat (a lit hob / oven under him) makes him rise a tier
//                   every few seconds; cream-puff platforms ring his body so you climb him; stomp the timer-bell crown on top
//                   (3 rings) and he collapses. Ground pounds next to him knock a tier off (when you want him lower).
//                   Attacks: Sigh (a ground shockwave ring: jump it) and Meringue Rain (drops on marked spots).
//   Blender Baron   A blender in the middle of its jug arena. Blend: the blades spin and a vortex pulls you toward them (run
//                   outward, jump the blade ring pulses). Spit: lobs jam blobs at you. Rest: the lid pops and his pulse
//                   button glows on his base: stomp it. Each phase blends faster; the last one adds a second vortex pulse.
import * as THREE from 'three';
import { Foe, enemy, num } from './foe.js';
import { spawnPart, despawn } from '../../parts/mech_util.js';
import { K, C, ball, cylC, emis, chefHat } from './models.js';
import { heatAt } from './heat.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const fire = (self, ctx, id, from, dir, sm) => { try { return ctx.combat?.fire?.(id, { from, dir, owner: self, speedMul: sm }); } catch (e) { return null; } };
const hero = (ctx) => { const p = ctx.player; return p && p.pos && !p.dead ? p : null; };
function decal(kit, r, color, opacity) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2), kit.mat(color, { transparent: true, opacity, depthWrite: false })); m.castShadow = false; m.renderOrder = 2; return m; }
function ringMesh(kit, color) {
  return pulseMesh(kit.glow ? kit.glow(color, { opacity: 0.85 }) : new THREE.MeshBasicMaterial({ color }), !kit.glow);
}

// ============================================================ Souffle Sultan
const TIER_H = 1.1, MAX_TIERS = 4;
class SouffleSultan extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.1, height: 1.6, hp: 3, heavy: true, stepHeight: 0, loot: null });
    this.isBoss = true; this.miniboss = true; this.noBossBar = true; this.gravity = 0; this.noPhysics = true; this.freezable = false; this.hp = this.maxHp = num(this.props.hp, 3);
    this.bossName = 'Souffle Sultan'; this.bossSubtitle = 'Let him rise, climb him, ring his crown'; this.bossPhases = [0.66, 0.33];
    this.tiers = 0; this.shown = 0; this.riseT = 0; this.cd = 3; this.n = 0; this.puffs = []; this.awake = false; this.stunT = 0; this.ringR = 0;
    this.stompable = true; this.contactDamage = 0;
  }
  get topY() { return this.pos.y + (1.6 + this.shown * TIER_H) * this.sc; }
  init() {
    if (this._init) return; this._init = true; const ctx = this.ctx;
    for (let i = 0; i < MAX_TIERS + 1; i++) { const s = spawnPart(ctx, 'crumb_cw_slab', this.pos.clone(), 0, { shape: 'dumpling' }); if (s) { s.ctrl = this; this.puffs.push(s); s.setLive?.(false); } }
    this.ring = ringMesh(ctx.kit, 0xfff0c0); this.addFx(this.ring); this.marks = [];
    for (let i = 0; i < 3; i++) { const m = decal(ctx.kit, 1.2, 0x1b1530, 0); this.addFx(m); this.marks.push({ m, x: 0, z: 0, y: 0, t: -1 }); }
  }
  think(dt, ctx) {
    this.init(); const p = hero(ctx); const d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : 99;
    if (!this.awake) { if (p && d < num(this.props.arena, 12)) { this.awake = true; this.noBossBar = false; toast(ctx, 'The SOUFFLE SULTAN! Heat makes him rise: climb his puffs and ring his crown'); this.sfx('roar', { pitch: 1.4 }); } else return; }
    // heat under him: rise one tier every 2.5 s (faster in later phases)
    const sample=_v.copy(this.pos);sample.y+=.3;
    if(this.gravityFrame)sample.applyQuaternion(this.gravityFrame.q);
    const heat=heatAt(ctx,sample);
    if (this.stunT > 0) this.stunT -= dt;
    else if (heat > 0.3 && this.tiers < MAX_TIERS) { this.riseT += dt * (1 + (this.maxHp - this.hp) * 0.35); if (this.riseT > 2.5) { this.riseT = 0; this.tiers++; this.sfx('spring', { pitch: 0.6 + this.tiers * 0.1 }); this.poke(0.8); } }
    else if (heat <= 0.3 && this.tiers > 0) { this.riseT -= dt; if (this.riseT < -4) { this.riseT = 0; this.tiers--; this.sfx('whoosh', { pitch: 0.5 }); } }
    this.shown += (this.tiers - this.shown) * Math.min(1, dt * 3);
    this.body.height = (1.6 + this.shown * TIER_H) * this.sc;
    // cream puffs spiral up his sides: one per raised tier (one-way platforms)
    for (let i = 0; i < this.puffs.length; i++) {
      const pf = this.puffs[i]; if (!pf || pf.alive === false) continue; const live = i < Math.round(this.shown) && this.stunT <= 0;
      const a = this.yaw + i * 2.1 + 0.6; const R = (1.9 - i * 0.12) * this.sc; pf.setPose(_w.set(this.pos.x + Math.sin(a) * R, this.pos.y + (0.9 + i * TIER_H) * this.sc, this.pos.z + Math.cos(a) * R), a); pf.setLive?.(live);
    }
    this.yaw += dt * 0.25;
    // attacks
    if ((this.cd -= dt) <= 0 && this.stunT <= 0) { this.cd = this.hp <= 1 ? 3.2 : 4.2; if (this.n++ % 2 === 0) this.sigh(); else this.rain(p); }
    if (this.ringR > 0) { this.ringR += dt * 7; if(drawPulse(this,this.front,this.ring,p,this.ringR))this.hurtPlayer(1,1.2);
      if (this.ringR > 11) { this.ringR = 0; this.ring.visible = false; } }
    for (const m of this.marks) {
      if (m.t < 0) continue; m.t += dt; m.m.material.opacity = Math.min(0.55, m.t * 0.5);
      if (m.t > 1.1) { m.t = -1; m.m.material.opacity = 0; this.fx('poof', _v.set(m.x, m.y + 0.3, m.z), { count: 10, color: 0xffffff }); this.sfx('pop', { pitch: 0.7 }); if (p && Math.hypot(p.pos.x - m.x, p.pos.z - m.z) < 1.3 && Math.abs(p.pos.y - m.y) < 1.4) this.hurtPlayer(1, 1, _v.set(m.x, m.y, m.z)); }
    }
    // ground pound next to him knocks a tier off
    if (p && p.state === 'poundLand' && d < 4 && !this._pounded && this.tiers > 0) { this._pounded = true; this.tiers--; this.stunT = 0.6; this.poke(-1.2); this.sfx('whoosh', { pitch: 0.4 }); }
    if (p && p.state !== 'poundLand') this._pounded = false;
  }
  sigh() { this.ringR = 1.2; this.front=startPulse(this,1.2); this.poke(-0.8); this.sfx('whoosh', { pitch: 0.7, volume: 0.8 }); }
  rain(p) { if (!p) return; const k = this.ctx; for (let i = 0; i < this.marks.length; i++) { const m = this.marks[i]; const a = i * 2.1 + this.t; m.x = p.pos.x + (i ? Math.sin(a) * 2.2 : 0); m.z = p.pos.z + (i ? Math.cos(a) * 2.2 : 0); m.y = k.world?.groundAt?.(m.x, m.z, p.pos.y + 2, 6)?.y ?? p.pos.y; m.m.position.set(m.x, m.y + 0.04, m.z); m.t = 0; } }
  onStomp(player, ctx) {
    const tall = this.shown > 1.6;
    if (!tall || this.invuln > 0) { this.bouncePlayer(12); this.sfx('clang', { pitch: 1.3 }); this.poke(-0.4); toast(ctx, tall ? 'Not yet!' : 'The crown is under a lid while he is short: let the heat raise him'); return; }
    this.bouncePlayer(15); this.sfx('bell', { pitch: 1.2 }); this.hp -= 1; this.hurtFlash(); this.invuln = 1.2; this.tiers = 0; this.stunT = 3; this.ringR = 0; this.ring.visible = false;
    try { ctx.events?.emit?.('bossPhase', { entity: this, phase: this.maxHp - this.hp, name: this.bossName }); } catch (e) {}
    if (this.hp <= 0) { this.die('launch', { kind: 'stomp' }); return; }
    toast(ctx, this.hp === 1 ? 'One more ring! He rises faster now' : 'DING! He collapses... and starts rising again');
  }
  onTouch() {}
  onHit(hit, ctx) { if (hit?.kind === 'stomp') return false; this.sfx('clang'); this.poke(-0.2); return false; }
  onActiveChange(on) { if (!on && this.ring) this.ring.visible = false; }
  onDeath() { if (this.ring) this.ring.visible = false; for (const pf of this.puffs) despawn(this.ctx, pf); this.fx('confetti', this.center(), { count: 30 }); toast(this.ctx, 'The Souffle Sultan has fallen flat!'); spawnPart(this.ctx, this.props.loot && this.props.loot !== 'none' ? this.props.loot : 'crumb_golden_spoon', this.pos.clone().setY(this.pos.y + 0.6), 0, { pop: true }); }
  animate(dt) {
    const r = this.rig; if (!r.tiers) return; const s = this.shown;
    r.tiers.forEach((t, i) => { const k = clamp(s - i, 0, 1); t.visible = k > 0.02; t.scale.set(1 - i * 0.07, Math.max(0.02, k), 1 - i * 0.07); t.position.y = 1.0 + i * TIER_H; });
    r.crown.position.y = 1.6 + s * TIER_H; r.lid.visible = s < 1.6; r.bell.rotation.z = this.invuln > 0 ? Math.sin(this.t * 40) * 0.4 : 0; r.base.scale.y = this.stunT > 0 ? 0.8 : 1;
  }
  dispose() { for (const pf of this.puffs) despawn(this.ctx, pf); super.dispose?.(); }
}
function buildSultan(part, kit) {
  const F = K(kit); const r = F.rigBase(1.6); const I = r.inner;
  const dish = kit.cyl(1.25, 1.05, 0.5, C.porcelain, 28); I.add(dish); const band = kit.torus(1.2, 0.06, C.china); band.rotation.x = Math.PI / 2; band.position.y = 0.5; I.add(band);
  const body = kit.blob(1.0, 0xffe2a0, undefined, 1, 0.75, 1); body.position.y = 0.6; I.add(body);
  const e = F.eyes('angry'); e.position.set(0, 0.95, 0.8); e.scale.setScalar(1.4); I.add(e);
  const mo = kit.blob(0.3, 0x8a4a2a, undefined, 1.8, 0.5, 0.6); mo.position.set(0, 0.62, 0.92); I.add(mo);
  r.tiers = []; for (let i = 0; i < MAX_TIERS; i++) { const t = kit.cyl(1.0, 1.05, TIER_H, i % 2 ? 0xffe9b0 : 0xffdf90, 24); t.geometry.translate(0, 0, 0); t.visible = false; I.add(t); r.tiers.push(t); }
  const crown = new THREE.Group(); I.add(crown); r.crown = crown; const hat = chefHat(kit, 1.6); crown.add(hat);
  const bell = new THREE.Group(); bell.position.y = 0.9; crown.add(bell); r.bell = bell; const b = cylC(kit, 0.18, 0.34, 0.36, 0xffd23f, 16); b.position.y = 0.18; bell.add(b); const kn = kit.sphere(0.08, C.jam); kn.position.y = 0.42; bell.add(kn);
  const lid = kit.cyl(0.95, 0.95, 0.12, C.steel, 24); lid.position.y = 0.05; crown.add(lid); r.lid = lid; const lk = kit.sphere(0.14, C.steelDark); lk.position.y = 0.2; lid.add(lk);
  r.crown.position.y = 1.6; return r.root;
}
export const souffleSultan = enemy('crumb_souffle_sultan', 'Souffle Sultan', 'MINI-BOSS (3 rings): a souffle that RISES a tier every few seconds while the oven or a lit hob heats him, growing cream-puff ledges up his sides. Short, his crown hides under a lid; tall, climb the puffs and stomp the timer-bell crown to collapse him. Ground-pound beside him to knock a tier off. Jump his Sigh ring, dodge the Meringue Rain marks',
  [2.6, 2, 2.6], { tags: ['boss', 'miniboss', 'souffle', 'heat', 'climb', 'oven'], tier: 2, props: { hp: { type: 'number', label: 'Rings to win', default: 3, min: 1, max: 9, step: 1 }, arena: { type: 'number', label: 'Wakes within (m)', default: 12, min: 4, max: 40, step: 1 }, loot: { type: 'select', label: 'Drops', options: ['none', 'crumb_golden_spoon', 'crumb_token', 'crumb_golden_whisk', 'goal_star'], default: 'crumb_golden_spoon' } } },
  buildSultan, SouffleSultan);
souffleSultan.miniboss = true; souffleSultan.w4 = true;

// ============================================================ Blender Baron
class BlenderBaron extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.3, height: 3.2, hp: 3, heavy: true, loot: null });
    this.isBoss = true; this.miniboss = true; this.noBossBar = true; this.gravity = 0; this.noPhysics = true; this.freezable = false; this.hp = this.maxHp = num(this.props.hp, 3);
    this.bossName = 'The Blender Baron'; this.bossSubtitle = 'Fight the vortex; stomp the glowing pulse button'; this.bossPhases = [0.66, 0.33];
    this.awake = false; this.st = 'idle'; this.stT = 0; this.blade = 0; this.bladeV = 0; this.pulse = 0; this.stompable = false; this.contactDamage = 1;
  }
  init() { if (this._init) return; this._init = true; this.ring = ringMesh(this.ctx.kit, 0xff6fae); this.addFx(this.ring); }
  get pace() { return 1 + (this.maxHp - this.hp) * 0.3; }
  set(st) { this.st = st; this.stT = 0; }
  buttonPos(out) { const f = Math.sin(this.yaw), g = Math.cos(this.yaw); return out.set(this.pos.x + f * 1.75 * this.sc, this.pos.y + .18*this.sc, this.pos.z + g * 1.75 * this.sc); }
  think(dt, ctx) {
    this.init(); const p = hero(ctx); const d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : 99; this.stT += dt;
    if (!this.awake) { if (p && d < num(this.props.arena, 13)) { this.awake = true; this.noBossBar = false; this.set('blend'); toast(ctx, 'The BLENDER BARON! Fight the pull, jump the blade pulses, stomp his glowing button'); this.sfx('roar', { pitch: 0.8 }); } else return; }
    const k = this.pace;
    if (this.st === 'blend') {
      this.bladeV = Math.min(30, this.bladeV + dt * 25);
      if (p && !p.mounted && d < 12 && d > 0.5) { const pull = (3.2 + k) * (1 - d / 14); try { p.addExternalVelocity?.(_v.set((this.pos.x - p.pos.x) / d * pull, 0, (this.pos.z - p.pos.z) / d * pull)); } catch (e) {} }
      if (this.invuln<=0 && d < 2.4*this.sc && p && p.pos.y < this.pos.y + 1.4*this.sc && p.pos.y+(p.height||1.6)>this.pos.y) this.hurtPlayer(1, 1.6);
      const every = 1.6 / k; if (this.stT % every < dt) { this.pulse = 1.8; this.front=startPulse(this,1.8); this.sfx('whoosh', { pitch: 1.3 }); }
      if (this.stT > 6) this.set('spit');
    } else if (this.st === 'spit') {
      this.bladeV = Math.max(8, this.bladeV - dt * 20);
      if (p && this.stT > 0.5 && ((this._s = (this._s ?? 0) - dt) <= 0)) { this._s = 0.9 / k; const from = _w.set(this.pos.x, this.pos.y + 3.2 * this.sc, this.pos.z); const dir = _v.set(p.pos.x - from.x, 0, p.pos.z - from.z).normalize(); dir.y = 0.9; dir.normalize(); fire(this, ctx, 'crumb_jam_blob', from.clone(), dir.clone(), 0.8 + d / 20); this.poke(0.6); }
      if (this.stT > 3.2) { this.set('rest'); this.sfx('pop', { pitch: 0.6 }); toast(ctx, 'His lid popped! Stomp the glowing button'); }
    } else if (this.st === 'rest') {
      this.bladeV = Math.max(0, this.bladeV - dt * 30);
      if (p && (p.vel?.y ?? 0) < 0) { const b = this.buttonPos(_w); if (Math.hypot(p.pos.x - b.x, p.pos.z - b.z) < .42*this.sc+(p.radius||.4) && p.pos.y < b.y + .55 && p.pos.y > b.y - .38*this.sc) this.hitButton(ctx); }
      if (this.stT > 4.2 / Math.sqrt(k)) this.set('blend');
    }
    if (this.pulse > 0) { this.pulse += dt * 6; if(drawPulse(this,this.front,this.ring,p,this.pulse))this.hurtPlayer(1,1);
      if (this.pulse > 10) { this.pulse = 0; this.ring.visible = false; } }
    this.blade += this.bladeV * dt; this.yaw += dt * (this.st === 'blend' ? 0.4 : 0.1);
  }
  hitButton(ctx) {
    if (this.invuln > 0) return; this.bouncePlayer(14); this.hp -= 1; this.invuln = 1; this.hurtFlash(); this.sfx('clang', { pitch: 0.6 }); this.shake(0.3, 200);
    try { ctx.events?.emit?.('bossPhase', { entity: this, phase: this.maxHp - this.hp, name: this.bossName }); } catch (e) {}
    if (this.hp <= 0) { this.die('launch', { kind: 'stomp' }); return; }
    toast(ctx, 'He blends faster now!'); this.set('blend');
  }
  onTouch(player,ctx) {
    // The base is safe while the motor is stopped and while Pip
    // rebounds from a successful press. Blades restart after the flash.
    if(this.st!=='rest'&&this.invuln<=0)super.onTouch(player,ctx);
  }
  onStomp() { this.bouncePlayer(11); this.sfx('clang'); }
  onHit() { this.sfx('clang'); this.poke(-0.2); return false; }
  onActiveChange(on) { if (!on && this.ring) this.ring.visible = false; }
  onDeath() { if (this.ring) this.ring.visible = false; this.fx('confetti', this.center(), { count: 30 }); toast(this.ctx, 'The Blender Baron sputters to a stop!'); spawnPart(this.ctx, this.props.loot && this.props.loot !== 'none' ? this.props.loot : 'crumb_golden_spoon', this.pos.clone().setY(this.pos.y + 0.6), 0, { pop: true }); }
  animate() { const r = this.rig; if (!r.blades) return; r.blades.rotation.y = this.blade; r.lid.position.y = this.st === 'rest' ? 3.4 + Math.abs(Math.sin(this.t * 6)) * 0.3 : 3.05; r.button.position.y=this.st==='rest'?.18+.04*Math.sin(this.t*10):.11; if (r.button.material) r.button.material.emissiveIntensity = this.st === 'rest' ? 1 + Math.sin(this.t * 10) * 0.6 : 0.05; r.jug.rotation.y = this.st === 'blend' ? Math.sin(this.t * 30) * 0.02 : 0; }
}
function buildBaron(part, kit) {
  const F = K(kit); const r = F.rigBase(3.2); const I = r.inner;
  I.add(F.panel(2.4, 1.0, 2.4, C.jam, 0.25)); const btn = kit.cyl(0.4, 0.42, 0.18, emis(kit, 0xffd23f, 0.05), 20); btn.position.set(0, .15, 1.75); btn.material=btn.material.clone(); I.add(btn); r.button = btn;
  const ring = kit.cyl(0.55, 0.55, 0.12, C.steel, 20); ring.position.set(0, 0, 1.75); I.add(ring);
  const jug = new THREE.Group(); jug.position.y = 1.0; I.add(jug); r.jug = jug;
  const glassM = kit.mat(0xdff4ff, { transparent: true, opacity: 0.35 }); const g = kit.cyl(1.1, 0.85, 2.0, glassM, 24); jug.add(g);
  const juice = kit.cyl(0.95, 0.8, 1.1, kit.mat(0xff6fae, { transparent: true, opacity: 0.7 }), 24); jug.add(juice);
  const blades = new THREE.Group(); blades.position.y = 0.25; jug.add(blades); r.blades = blades; for (let i = 0; i < 4; i++) { const b = kit.box(1.2, 0.04, 0.18, C.steel); b.geometry.translate(0.6, 0, 0); b.rotation.y = (i / 4) * Math.PI * 2; b.rotation.x = i % 2 ? 0.3 : -0.3; blades.add(b); }
  const lid = kit.cyl(1.15, 1.15, 0.2, C.black, 24); lid.position.y = 3.05; I.add(lid); r.lid = lid;
  const e = F.eyes('angry'); e.position.set(0, 0.6, 1.22); e.scale.setScalar(1.3); I.add(e);
  return r.root;
}
export const blenderBaron = enemy('crumb_blender_baron', 'The Blender Baron', 'MINI-BOSS (3 hits): a blender that holds the middle of its arena. Blend: its vortex drags you toward the blades and a pulse ring rolls out (run outward, jump the rings). Spit: lobs jam blobs. Rest: the lid pops and the pulse button on its base glows: stomp it. Every hit makes it blend faster',
  [3, 4.4, 3], { tags: ['boss', 'miniboss', 'blender', 'vortex', 'arena'], tier: 2, props: { hp: { type: 'number', label: 'Hits to win', default: 3, min: 1, max: 9, step: 1 }, arena: { type: 'number', label: 'Wakes within (m)', default: 13, min: 4, max: 40, step: 1 }, loot: { type: 'select', label: 'Drops', options: ['none', 'crumb_golden_spoon', 'crumb_token', 'crumb_golden_whisk', 'goal_star'], default: 'crumb_golden_spoon' } } },
  buildBaron, BlenderBaron);
blenderBaron.miniboss = true; blenderBaron.w4 = true;
export const MINIBOSSES = [souffleSultan, blenderBaron];
