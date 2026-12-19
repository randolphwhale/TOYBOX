// fold bosses: MB Shredder Shogun (paper-shredder samurai) and B The Great Unraveller (paper dragon that refolds into a
// tiger and a giant crane, then unravels into a ribbon with its heart exposed).
import * as THREE from 'three';
import { Foe, enemy, LOOT, fwd, yawOf, num } from './foe.js';
import { spawnPart } from '../../parts/mech_util.js';
import { C, sheet, tri, facet, gem, pyramid, crane, crease, at, named, M, FK } from './models.js';
import { toast } from './paper.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const eyesAt = (F, style, x, y, z, s = 1) => { const e = F.eyes(style); e.position.set(x, y, z); e.scale.setScalar(s); return e; };
const fire = (ctx, id, from, dir, owner, speedMul) => { try { return ctx.combat?.fire?.(id, { from, dir, owner, speedMul }); } catch (e) { return null; } };

// ============================================================ MB: Shredder Shogun
class ShredderShogun extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.8, height: 2.4, hp: 12, speed: 2.6, heavy: true, stepHeight: 0.5, weak: { fire: 1.5 } }); this.isBoss = true;
    this.hp = this.maxHp = num(this.props.hp, 12); this.setState('intro'); this.cd = 4; this.combo = 0;
    const o = this.object3D; this.arm = o.getObjectByName('arm'); this.teeth = o.getObjectByName('teeth'); this.steam = o.getObjectByName('steam');
  }
  get phase2() { return this.hp <= this.maxHp / 2; }
  immune(hit) {
    if (this.state === 'overheat' || this.state === 'recover' || this.state === 'intro') return false;
    const k = hit?.kind; if (k === 'fire' || hit?.element === 'fire' || k === 'explosion' || k === 'pound') return false;
    const from = hit?.from?.pos || hit?.pos; if (!from) return false; const f = fwd(this.yaw); const dx = from.x - this.pos.x, dz = from.z - this.pos.z;
    return (f.x * dx + f.z * dz) / (Math.hypot(dx, dz) || 1) > 0.2; // guards the front
  }
  think(dt, ctx) {
    const d = this.toPlayer(_v), s = this.state, st = this.stateT; this.cd -= dt;
    if (s === 'intro') { if (d < 18) { toast(ctx, 'THE SHREDDER SHOGUN! It guards its front: strike its back, or when it overheats'); this.sfx('roar', { pitch: 0.8 }); this.setState('stalk'); } return; }
    if (s === 'stalk') {
      this.turnToPlayer(this.phase2 ? 4 : 3, dt);
      if (this.cd <= 0) { this.setState('inhale'); this.sfx('whoosh', { pitch: 0.5 }); return; }
      if (d < 2.6) { this.setState('wind'); return; }
      this.chase(dt, this.spd * (this.phase2 ? 1.3 : 1), 1, 3); return;
    }
    if (s === 'wind') { this.stopH(dt); this.turnToPlayer(6, dt); this.glow = 0.7; if (st > (this.phase2 ? 0.35 : 0.5)) { this.setState('slash'); this.walk(7); this.sfx('swing', { pitch: 0.7 }); this.strike(3, 0.0, 1, 1.8); this.fx('slashArc', this.center(), { size: 3, color: 0xffffff }); this.glow = 0; } return; }
    if (s === 'slash') { this.stopH(dt, 25); if (st > 0.3) { this.combo++; if (this.combo < 2) this.setState('wind'); else { this.combo = 0; this.setState('recover'); } } return; }
    if (s === 'recover') { this.stopH(dt); if (st > 0.9) this.setState('stalk'); return; }
    if (s === 'inhale') { // sucks the hero toward the shredder slot
      this.stopH(dt); this.turnToPlayer(2, dt); const p = this.plr();
      if (p && d < 14 && !p.mounted) { const k = (this.phase2 ? 7 : 5) * (1 - d / 15); try { p.addExternalVelocity?.(_u.set(-_v.x * k, 0, -_v.z * k)); } catch (e) {} if (d < 1.8) this.hurtPlayer(1, 1.6); }
      if (Math.random() < dt * 15) this.fx('leaf', _w.copy(this.pos).addScaledVector(fwd(this.yaw), 3 + Math.random() * 4).setY(this.pos.y + 1 + Math.random()), { count: 1, color: 0xffffff });
      if (st > 2) { this.setState('spit'); this.spits = this.phase2 ? 2 : 1; } return;
    }
    if (s === 'spit') {
      this.stopH(dt);
      if (st > 0.25) { const n = 7; for (let i = 0; i < n; i++) { const a = this.yaw + (i / (n - 1) - 0.5) * 1.6; fire(ctx, 'fold_shred', _w.set(this.pos.x, this.pos.y + 1.3, this.pos.z).addScaledVector(fwd(this.yaw), 0.9), new THREE.Vector3(Math.sin(a), 0.05, Math.cos(a)), this); } this.sfx('blast', { pitch: 1.4 }); this.poke(0.6); this.spits--; this.stateT = 0;
        if (this.spits <= 0) { this.setState('overheat'); toast(ctx, 'The Shogun overheats! Strike now!'); if (this.phase2) for (const sgn of [-1, 1]) spawnPart(ctx, 'fold_crumple_ball', _w.set(this.pos.x + sgn * 2.5, this.pos.y + 0.5, this.pos.z), this.yaw); } }
      return;
    }
    if (s === 'overheat') { this.stopH(dt); this.glow = 0.4 + Math.sin(this.t * 20) * 0.3; this.glowColor.setHex(0xff7a2a); if (Math.random() < dt * 8) this.fx('smoke', this.center().setY(this.pos.y + 2.4), { count: 2, color: 0xeeeeee }); if (st > 3) { this.glow = 0; this.cd = this.phase2 ? 5 : 7; this.setState('stalk'); } return; }
    this.setState('stalk');
  }
  onStomp(player, ctx) { this.bouncePlayer(14); if (this.state === 'overheat' || this.state === 'recover') this.onHit({ kind: 'stomp', damage: 2, from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx); else this.sfx('clang'); }
  onDeath(style, hit) {
    try { toast(this.ctx, 'The Shredder Shogun jams and falls apart!'); this.fx('confetti', this.center(), { count: 50 }); for (let i = 0; i < 4; i++) spawnPart(this.ctx, 'fold_paper_coin', _w.set(this.pos.x + Math.sin(i * 1.6) * 1.5, this.pos.y + 0.5, this.pos.z + Math.cos(i * 1.6) * 1.5), 0, { pop: true });
      const l = this.props.loot ?? 'fold_seal_stamp'; if (l && l !== 'none') spawnPart(this.ctx, l, _w.set(this.pos.x, this.pos.y + 0.5, this.pos.z), 0, { pop: true }); } catch (e) {}
  }
  animate() {
    if (this.arm) this.arm.rotation.x = this.state === 'wind' ? -2.5 : this.state === 'slash' ? 0.9 : -0.5 + Math.sin(this.t * 2) * 0.1;
    if (this.teeth) this.teeth.position.y = 1.3 + (this.state === 'inhale' || this.state === 'spit' ? Math.sin(this.t * 40) * 0.03 : 0);
    if (this.steam) this.steam.visible = this.state === 'overheat';
    this.rig.spin.rotation.z = this.state === 'overheat' ? Math.sin(this.t * 14) * 0.05 : 0;
  }
}
export const shredderShogun = enemy('fold_shredder_shogun', 'Shredder Shogun (mini-boss)', 'An armoured paper shredder in samurai kabuto: two-hit sword combos, inhales you toward its blades, spits shredded paper... then OVERHEATS (strike!). Guards its front; fire and pounds get through',
  [2, 2.8, 2], { tier: 2, tags: ['boss', 'miniboss', 'samurai', 'shredder', 'sword'], max: 4, props: { hp: { type: 'number', label: 'HP', default: 12, min: 3, max: 40, step: 1 }, loot: LOOT('fold_seal_stamp') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(2.4); const body = sheet(kit, 1.6, 1.6, 1.3, C.steelDark, 0.12); r.inner.add(body);
    const slot = kit.box(1.2, 0.12, 0.05, C.ink); slot.position.set(0, 1.3, 0.66); r.inner.add(slot); const teeth = named(kit.group(), 'teeth'); teeth.position.set(0, 1.3, 0.67); r.inner.add(teeth); for (let i = 0; i < 8; i++) { const t = pyramid(kit, 0.06, 0.12, C.steel, 3); t.rotation.x = Math.PI; t.position.set(-0.52 + i * 0.15, 0.1, 0); teeth.add(t); }
    const bin = sheet(kit, 1.5, 0.6, 1.2, 'stripes'); r.inner.add(bin); for (let i = 0; i < 5; i++) { const s = kit.box(0.06, 0.5, 0.02, C.paper); s.position.set(-0.4 + i * 0.2, 0.55, 0.62); s.rotation.z = (i % 2 ? 0.2 : -0.2); r.inner.add(s); }
    const head = kit.group(); head.position.y = 1.6; r.inner.add(head); head.add(sheet(kit, 1.1, 0.7, 1.0, C.paper)); head.add(eyesAt(F, 'angry', 0, 0.42, 0.51, 1)); const kab = pyramid(kit, 0.9, 0.5, C.red, 4); kab.rotation.y = Math.PI / 4; kab.position.y = 0.7; head.add(kab);
    for (const sx of [-1, 1]) { const horn = tri(kit, 0.25, 0.8, C.gold, sx * 0.25); horn.position.set(sx * 0.3, 1.0, 0.3); horn.rotation.z = -sx * 0.4; head.add(horn); const pad = pyramid(kit, 0.5, 0.4, C.red, 4); pad.rotation.set(0, Math.PI / 4, sx * 1.3); pad.position.set(sx * 0.95, 1.3, 0); r.inner.add(pad); }
    const arm = named(kit.group(), 'arm'); arm.position.set(1.0, 1.4, 0.1); r.inner.add(arm); const blade = kit.group(); blade.add(kit.box(0.1, 0.4, 0.1, C.ink)); const bl = kit.box(0.12, 2.0, 0.03, C.steel); bl.position.y = 0.4; blade.add(bl); blade.rotation.x = Math.PI / 2; blade.position.set(0, -0.4, 0.1); arm.add(blade);
    const steam = named(kit.group(), 'steam'); steam.visible = false; r.inner.add(steam); for (let i = 0; i < 3; i++) { const p = kit.sphere(0.25, kit.mat(0xffffff, { transparent: true, opacity: 0.6 })); p.position.set(-0.4 + i * 0.4, 2.9 + (i % 2) * 0.2, 0); p.castShadow = false; steam.add(p); }
    return r.root; }, ShredderShogun);

// ============================================================ B: The Great Unraveller
const FORMS = ['dragon', 'tiger', 'crane', 'ribbon'];
const FORM_NAME = { dragon: 'a DRAGON', tiger: 'a TIGER', crane: 'a GIANT CRANE', ribbon: 'a loose RIBBON - its heart is exposed!' };
class GreatUnraveller extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.4, height: 2.6, hp: 16, gravity: 0, heavy: true, contactDamage: 1, stompable: true, loot: null }); this.noPhysics = true; this.isBoss = true;
    this.hp = this.maxHp = num(this.props.hp, 16); this.form = 'dragon'; this.setState('intro'); this.a = 0; this.vy = 0; this.lift = 0; this.passes = 0; this.cd = 0;
    const o = this.object3D; this.G = {}; for (const f of FORMS) this.G[f] = o.getObjectByName(f); this.segs = []; for (let i = 0; i < 8; i++) { const s = o.getObjectByName('seg' + i); if (s) this.segs.push(s); }
    this.wings = [o.getObjectByName('wingL'), o.getObjectByName('wingR')].filter(Boolean); this.legs = [0, 1, 2, 3].map((i) => o.getObjectByName('tleg' + i)).filter(Boolean); this.heart = o.getObjectByName('heart');
    this.arenaR = num(this.props.arena, 9); this.showForm();
  }
  get formIndex() { const f = this.hp / this.maxHp; return f > 0.75 ? 0 : f > 0.5 ? 1 : f > 0.25 ? 2 : 3; }
  showForm() { for (const f of FORMS) if (this.G[f]) this.G[f].visible = f === this.form; }
  get vulnerable() { return this.state === 'landed' || this.state === 'dizzy' || this.state === 'perch' || this.form === 'ribbon' && this.state !== 'unravel'; }
  immune(hit) { if (this.state === 'unravel' || this.state === 'intro') return true; if (this.vulnerable) return false; return !(hit?.kind === 'explosion' && Math.random() < 0.5); }
  onHit(hit, ctx = this.ctx) { const r = super.onHit(hit, ctx); if (r && !this.dying && this.hp > 0 && FORMS[this.formIndex] !== this.form) this.startUnravel(ctx); return r; }
  startUnravel(ctx) { this.next = FORMS[this.formIndex]; this.setState('unravel'); this.sfx('roar', { pitch: 0.9 }); toast(ctx, 'The Great Unraveller UNFOLDS...'); }
  groundY() { return this.home.y; }
  think(dt, ctx) {
    const s = this.state, st = this.stateT, p = this.plr(), d = this.toPlayer(_v);
    if (s === 'intro') { this.pos.y = this.home.y + 4; if (d < 22) { toast(ctx, 'THE GREAT UNRAVELLER! A paper dragon that refolds into new beasts. Hit it when it lands!'); this.sfx('roar', { pitch: 0.6 }); this.setState('fly'); } return; }
    if (s === 'unravel') { this.a += dt * 6; this.pos.y += (this.home.y + 3 - this.pos.y) * Math.min(1, dt * 3); this.yaw += dt * 10; if (Math.random() < dt * 30) this.fx('leaf', _w.set(this.pos.x + (Math.random() - 0.5) * 3, this.pos.y + Math.random() * 3, this.pos.z + (Math.random() - 0.5) * 3), { count: 1, color: [C.red, C.gold, C.paper][(Math.random() * 3) | 0] }); if (st > 1.8) { this.form = this.next; this.showForm(); toast(ctx, 'It refolds into ' + FORM_NAME[this.form]); this.sfx('whoosh', { pitch: 0.6 }); this.fx('confetti', this.center(), { count: 30 }); this.passes = 0; this.setState(this.form === 'tiger' ? 'prowl' : this.form === 'crane' ? 'soar' : this.form === 'ribbon' ? 'drift' : 'fly'); } return; }
    // ---------------- dragon: circles the arena breathing burning ink, then lands
    if (this.form === 'dragon') {
      if (s === 'fly') { this.a += dt * 0.7; _w.set(this.home.x + Math.cos(this.a) * this.arenaR, this.home.y + 5 + Math.sin(this.t * 1.3) * 0.5, this.home.z + Math.sin(this.a) * this.arenaR); this.moveTo(_w, dt, 9); this.yaw = yawOf(-Math.sin(this.a), Math.cos(this.a));
        if ((this.cd -= dt) <= 0 && p) { this.cd = 0.35; fire(ctx, 'fold_ember', this.center(), new THREE.Vector3((p.pos.x - this.pos.x) * 0.15, -1, (p.pos.z - this.pos.z) * 0.15).normalize(), this); }
        if (st > 6) { this.setState('land'); this.sfx('roar', { pitch: 0.7 }); } return; }
      if (s === 'land') { _w.set(this.home.x, this.groundY(), this.home.z); this.turnToPlayer(3, dt); if (this.moveTo(_w, dt, 8) < 0.3) { this.setState('landed'); this.fx('dust', this.pos.clone(), { count: 16 }); this.shake(0.3, 250); this.sfx('pound', { pitch: 0.6 }); } return; }
      if (s === 'landed') { this.turnToPlayer(1, dt); if (st > 3.5) { this.setState('fly'); this.cd = 1; } return; }
      this.setState('fly'); return;
    }
    // ---------------- tiger: prowls, pounces, gets dizzy
    if (this.form === 'tiger') {
      if (s === 'prowl') { this.pos.y = this.groundY(); this.turnToPlayer(4, dt); if (d > 4) this.pos.addScaledVector(_v, 4 * dt); this.clampArena(); if (st > 1.6 && d < 16) { this.setState('pounce'); this.vy = 12; this.sfx('roar', { pitch: 1.1 }); this.jv = _u.copy(_v).multiplyScalar(Math.min(14, d * 1.1)).clone(); } return; }
      if (s === 'pounce') { this.vy -= 30 * dt; this.pos.addScaledVector(this.jv, dt); this.pos.y += this.vy * dt; this.clampArena(); if (this.pos.y <= this.groundY() && this.vy < 0) { this.pos.y = this.groundY(); this.fx('ring', this.pos.clone().setY(this.pos.y + 0.1), { size: 4, color: C.orange }); this.shake(0.3, 200); this.sfx('pound'); const pl = this.plr(); if (pl && pl.grounded && pl.pos.distanceTo(this.pos) < 4) this.hurtPlayer(1, 1.6); this.passes++; this.setState(this.passes % 2 === 0 ? 'dizzy' : 'prowl'); } return; }
      if (s === 'dizzy') { this.pos.y = this.groundY(); if (Math.random() < dt * 5) this.fx('star', this.center().setY(this.pos.y + 2.8), { count: 1 }); if (st > 2.6) this.setState('prowl'); return; }
      this.setState('prowl'); return;
    }
    // ---------------- crane: soars high dropping paper bombs, then perches low
    if (this.form === 'crane') {
      if (s === 'soar') { this.a += dt * 0.9; _w.set(this.home.x + Math.cos(this.a) * this.arenaR * 0.8, this.home.y + 7, this.home.z + Math.sin(this.a) * this.arenaR * 0.8); this.moveTo(_w, dt, 9); this.yaw = yawOf(-Math.sin(this.a), Math.cos(this.a));
        if ((this.cd -= dt) <= 0 && p) { this.cd = 1.1; fire(ctx, 'fold_paper_bomb', this.center(), new THREE.Vector3((p.pos.x - this.pos.x) * 0.06, -0.3, (p.pos.z - this.pos.z) * 0.06).normalize(), this); for (let i = -2; i <= 2; i++) { const a2 = this.yaw + i * 0.3; fire(ctx, 'fold_feather_dart', this.center(), new THREE.Vector3(Math.sin(a2), -0.45, Math.cos(a2)).normalize(), this); } this.sfx('whoosh', { pitch: 1.4 }); }
        if (st > 7) this.setState('perch'); return; }
      if (s === 'perch') { _w.set(this.home.x, this.groundY() + 0.4, this.home.z); this.moveTo(_w, dt, 10); this.turnToPlayer(2, dt); if (st > 4) { this.setState('soar'); this.cd = 1.5; } return; }
      this.setState('soar'); return;
    }
    // ---------------- ribbon: drifts after you, lashing; heart exposed
    if (this.form === 'ribbon') { this.yaw += dt * 2; _w.set(p ? p.pos.x - _v.x * 3 : this.home.x, this.groundY() + 1 + Math.sin(this.t * 2) * 0.5, p ? p.pos.z - _v.z * 3 : this.home.z); this.moveTo(_w, dt, 3); this.clampArena(); if ((this.cd -= dt) <= 0 && p) { this.cd = 2.2; for (let i = 0; i < 8; i++) { const a2 = (i / 8) * Math.PI * 2; fire(ctx, 'fold_shred', this.center(), new THREE.Vector3(Math.sin(a2), 0, Math.cos(a2)), this); } this.sfx('slash', { pitch: 0.8 }); } return; }
  }
  clampArena() { const dx = this.pos.x - this.home.x, dz = this.pos.z - this.home.z, r = Math.hypot(dx, dz), R = this.arenaR + 2; if (r > R) { this.pos.x = this.home.x + (dx / r) * R; this.pos.z = this.home.z + (dz / r) * R; } }
  onStomp(player, ctx) { this.bouncePlayer(15); if (this.vulnerable) this.onHit({ kind: 'stomp', damage: 2, from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx); else this.sfx('bounce'); }
  onTouch() { if (!this.vulnerable || this.form === 'tiger' && this.state === 'pounce') this.hurtPlayer(1, 1.5); }
  onDeath(style, hit) {
    try { toast(this.ctx, 'The Great Unraveller unfolds into a single harmless sheet. The Paperfold Kingdom is saved!'); this.fx('confetti', this.center(), { count: 80 });
      spawnPart(this.ctx, 'fold_token', _w.set(this.home.x, this.home.y + 0.5, this.home.z + 3), 0, { pop: true });
      for (let i = 0; i < 6; i++) spawnPart(this.ctx, 'fold_paper_crane_gem', _w.set(this.home.x + Math.sin(i) * 3, this.home.y + 0.5, this.home.z + Math.cos(i) * 3), 0, { pop: true, popHeight: 2 });
      const l = this.props.loot ?? 'goal_star'; if (l && l !== 'none') spawnPart(this.ctx, l, _w.set(this.home.x, this.home.y + 0.5, this.home.z - 3), 0, { pop: true }); } catch (e) {}
  }
  animate(dt) {
    const t = this.t;
    this.segs.forEach((s, i) => { s.position.x = Math.sin(t * 3 - i * 0.7) * 0.4 * (i / 8 + 0.3); s.position.y = 1.4 + Math.cos(t * 2.4 - i * 0.6) * 0.35 * (i / 8 + 0.2); });
    for (const w of this.wings) w.rotation.z = (w.name === 'wingL' ? 1 : -1) * Math.sin(t * (this.state === 'perch' ? 2 : 4)) * 0.5;
    this.legs.forEach((l, i) => { l.rotation.x = this.state === 'prowl' ? Math.sin(t * 9 + i * Math.PI / 2) * 0.5 : this.state === 'pounce' ? -0.8 : 0; });
    if (this.heart) this.heart.scale.setScalar(1 + Math.sin(t * 6) * 0.12);
    if (this.G.ribbon) this.G.ribbon.rotation.y += dt * 2;
    this.rig.spin.rotation.z = this.state === 'dizzy' ? Math.sin(t * 6) * 0.15 : this.state === 'landed' ? Math.sin(t * 3) * 0.05 : 0;
  }
}
export const greatUnraveller = enemy('fold_great_unraveller', 'The Great Unraveller (boss)', 'A colossal paper dragon. It circles breathing burning ink, then LANDS (strike it!). Each quarter of its health it unfolds into a new beast: a pouncing TIGER (hit it when dizzy), a bomb-dropping GIANT CRANE (hit it when it perches), and finally a ribbon with its heart exposed. Give it a wide flat arena',
  [6, 4, 6], { tier: 3, tags: ['boss', 'dragon', 'origami', 'paper', 'transform'], max: 2, props: { hp: { type: 'number', label: 'HP', default: 16, min: 4, max: 60, step: 1 }, arena: { type: 'number', label: 'Arena radius (m)', default: 9, min: 4, max: 20, step: 1 }, loot: LOOT('goal_star') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(2.6);
    // dragon
    const dg = named(kit.group(), 'dragon'); r.inner.add(dg); const head = kit.group(); head.position.set(0, 1.5, 1.4); dg.add(head); const skull = facet(kit, 0.75, 'scales', 1, 0.7, 1.4); head.add(skull); head.add(eyesAt(F, 'angry', 0, 0.85, 0.7, 1.3));
    const jaw = pyramid(kit, 0.45, 1.2, C.red, 4); jaw.rotation.x = Math.PI / 2; jaw.position.set(0, 0.25, 1.3); head.add(jaw); for (const sx of [-1, 1]) { const horn = pyramid(kit, 0.12, 1.0, C.gold, 3); horn.rotation.set(-0.8, 0, sx * 0.4); horn.position.set(sx * 0.4, 1.0, -0.3); head.add(horn); const wh = kit.box(0.04, 0.04, 1.4, C.gold); wh.position.set(sx * 0.5, 0.4, 1.4); wh.rotation.y = sx * 0.5; head.add(wh); }
    for (let i = 0; i < 8; i++) { const s = named(kit.group(), 'seg' + i); s.position.set(0, 1.4, 0.6 - i * 0.75); dg.add(s); const b = facet(kit, 0.6 - i * 0.05, i % 2 ? C.red : 'scales', 1, 0.8, 0.8); b.position.y = -0.4; s.add(b); const fin = tri(kit, 0.5, 0.5 - i * 0.04, C.gold); fin.rotation.y = Math.PI / 2; fin.position.y = 0.4 - i * 0.03; s.add(fin); }
    // tiger
    const tg = named(kit.group(), 'tiger'); tg.visible = false; r.inner.add(tg); const tb = facet(kit, 0.9, C.orange, 1, 0.7, 1.6); tb.position.y = 0.9; tg.add(tb); for (let i = 0; i < 4; i++) { const st = kit.box(0.08, 0.6, 1.3, C.ink); st.position.set(0, 1.5, -0.8 + i * 0.5); st.rotation.x = 0.2; tg.add(st); }
    const th = facet(kit, 0.6, C.orange, 1.1, 0.9, 1); th.position.set(0, 1.5, 1.4); tg.add(th); tg.add(eyesAt(F, 'slit', 0, 2.2, 2.0, 1.1)); for (const sx of [-1, 1]) { const ear = pyramid(kit, 0.2, 0.4, C.orange, 3); ear.position.set(sx * 0.4, 2.4, 1.3); tg.add(ear); }
    [[-0.6, 1], [0.6, 1], [-0.6, -1], [0.6, -1]].forEach(([x, z], i) => { const l = named(kit.group(), 'tleg' + i); l.position.set(x, 1.0, z); tg.add(l); const lg = pyramid(kit, 0.25, 1.0, C.orange, 4); lg.rotation.x = Math.PI; lg.position.y = 0; l.add(lg); });
    const tail = pyramid(kit, 0.12, 1.4, C.orange, 3); tail.rotation.x = -2.2; tail.position.set(0, 1.3, -1.4); tg.add(tail);
    // crane
    const cg = named(kit.group(), 'crane'); cg.visible = false; r.inner.add(cg); const cr = crane(kit, 'gold', 3, C.paper); cg.add(cr);
    // ribbon
    const rg = named(kit.group(), 'ribbon'); rg.visible = false; r.inner.add(rg); for (let i = 0; i < 14; i++) { const a = i * 0.7; const s = kit.box(0.7, 0.05, 0.3, i % 2 ? C.red : C.gold); s.position.set(Math.cos(a) * 1.2, 0.3 + i * 0.18, Math.sin(a) * 1.2); s.rotation.y = -a; rg.add(s); }
    const heart = named(kit.group(), 'heart'); heart.position.y = 1.3; rg.add(heart); heart.add(at(kit.heart(0.7, kit.mat(C.red, { emissive: C.red, emissiveIntensity: 0.6 })), 0, 0, 0));
    return r.root; }, GreatUnraveller);

export const BOSSES = [shredderShogun, greatUnraveller];
