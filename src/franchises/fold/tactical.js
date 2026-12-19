// fold Wave 4: tactical paper foes (free-roaming, each asks for a different trick) + the second miniboss and boss.
//   Paper Tiger      shield / needs-a-trick: terrifying face-on, a harmless sheet edge-on. Circle to its side and hit the edge.
//   Crease Golem     shape-shifter: refolds turtle -> crane -> boar on each hit; soak it with water and it is stuck in its form.
//   Blotter          ink eater: walks to the level's ink (ink steps, ink blots) and drinks it; full, it bursts into Ink Blots.
//   The Bookworm     miniboss: burrows under the arena floor (page ripple), breaches where it was heading, stays arched: strike.
//   Empress Kirigami boss: a cut-paper dragon circling the arena rim; scissor lines cut across the floor (read the dotted line),
//                    then she swoops her head down to bite: that is the moment to strike. Phases add lines and shuriken.
import * as THREE from 'three';
import { Foe, enemy, SPEED, PATROL, LOOT, fwd, yawOf, num } from './foe.js';
import { spawnPart } from '../../parts/mech_util.js';
import { C, FK, sheet, tri, facet, pyramid, crane as craneMesh, named } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const TAU = Math.PI * 2;
const NUMP = (label, d, min, max, step = 0.5, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const fire = (ctx, id, from, dir, owner) => { try { return ctx.combat?.fire?.(id, { from, dir, owner }); } catch (e) { return null; } };
const eyesAt = (F, style, x, y, z, s = 1) => { const e = F.eyes(style); e.position.set(x, y, z); e.scale.setScalar(s); return e; };
const sz = (o, x, y, z) => { o.scale.set(x, y, z); return o; };

// ============================================================ Paper Tiger
class PaperTiger extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 1.2, height: 2.6, hp: 3, speed: 1.4, heavy: true, stompable: false, loot: 'fold_paper_crane_gem' }); this.turnRate = num(this.props.turnRate, 1.1); this.roarCd = 2; }
  front() { const p = this.plr(); if (!p) return false; const f = fwd(this.yaw, _u); const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1; return (f.x * dx + f.z * dz) / d > 0.5; }
  immune(hit) { return this.front() && hit?.kind !== 'explosion'; }
  think(dt) {
    const d = this.toPlayer(_v); this.roarCd -= dt;
    if (d < 14) { this.turnToPlayer(this.turnRate, dt); if (d > 2.5 && this.front()) this.walk(this.spd); else this.stopH(dt); if (d < 6 && this.front() && this.roarCd <= 0) { this.roarCd = 3.5; this.sfx('roar', { pitch: 1.3 }); this.poke(0.4); this.fx('ring', this.center(), { size: 3, color: C.orange }); } }
    else this.patrol(dt);
  }
  onStomp() { this.bouncePlayer(9); this.sfx('bounce', { pitch: 1.4 }); }
  onTouch() { if (this.front()) this.hurtPlayer(1, 1.6); }
  animate() { this.rig.spin.rotation.z = Math.sin(this.t * 3) * 0.03; const j = this.object3D.getObjectByName('jaw'); if (j) j.rotation.x = this.roarCd > 2.8 ? 0.5 : 0.08; }
}
export const paperTiger = enemy('fold_paper_tiger', 'Paper Tiger', 'A huge, roaring cut-out tiger: hits from the front bounce off and its face hurts, but edge-on it is a harmless sheet. It always turns to face you, slowly: circle to its side and strike the edge (3 HP)', [3, 2.8, 0.6],
  { tier: 2, tags: ['tiger', 'giant', 'bluff', 'shield', 'flank', 'needs a trick'], props: { turnRate: NUMP('Turn rate (rad/s)', 1.1, 0.3, 4, 0.1, 'How fast it turns to face you: slower is easier to flank'), patrol: PATROL, speed: SPEED(1.4), loot: LOOT('fold_paper_crane_gem') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(2.6); const face = sheet(kit, 2.8, 2.0, 0.08, C.orange); face.position.y = 0.7; r.inner.add(face); for (const [x, y, a] of [[-1, 1.1, 0.4], [1, 1.1, -0.4], [-0.9, 1.9, 0.2], [0.9, 1.9, -0.2], [0, 2.45, 0]]) { const st = kit.box(0.5, 0.1, 0.02, C.ink); st.position.set(x, y, 0.06); st.rotation.z = a; st.castShadow = false; r.inner.add(st); }
    const mane = kit.group(); mane.position.set(0, 1.7, -0.02); r.inner.add(mane); for (let i = 0; i < 9; i++) { const t = tri(kit, 0.6, 0.7, C.orange, 0); t.rotation.z = -Math.PI / 2 + (i / 8) * Math.PI; t.position.set(-Math.sin(t.rotation.z) * 1.2, Math.cos(t.rotation.z) * 1.0, 0); mane.add(t); }
    r.inner.add(eyesAt(F, 'angry', 0, 2.0, 0.06, 1.8)); const nose = tri(kit, 0.4, 0.3, C.ink); nose.rotation.z = Math.PI; nose.position.set(0, 1.7, 0.05); r.inner.add(nose);
    const jaw = named(kit.group(), 'jaw'); jaw.position.set(0, 1.25, 0.05); r.inner.add(jaw); const jp = sheet(kit, 1.2, 0.4, 0.06, C.paper); jp.position.y = -0.4; jaw.add(jp); for (let i = 0; i < 5; i++) { const t = tri(kit, 0.16, 0.25, C.paper); t.rotation.z = Math.PI; t.position.set(-0.4 + i * 0.2, 0.02, 0.04); jaw.add(t); }
    for (const sx of [-1, 1]) { const leg = sheet(kit, 0.5, 0.8, 0.06, C.orange); leg.position.set(sx * 0.9, 0, 0); r.inner.add(leg); const ear = tri(kit, 0.5, 0.5, C.orange); ear.position.set(sx * 1.0, 2.55, 0.01); r.inner.add(ear); }
    return r.root; }, PaperTiger);

// ============================================================ Crease Golem
const GOLEM_FORMS = ['turtle', 'crane', 'boar'];
class CreaseGolem extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 1.4, hp: 3, speed: 1.2, loot: 'fold_paper_crane_gem' }); this.formI = 0; this.G = GOLEM_FORMS.map((f) => this.object3D.getObjectByName(f)); this.show(); this.setState('walk'); this.cd = 1; }
  get form() { return GOLEM_FORMS[this.formI]; }
  show() { this.G.forEach((g, i) => { if (g) g.visible = i === this.formI; }); this.gravity = this.form === 'crane' ? 0 : 30; }
  immune(hit) { return this.form === 'turtle' && (hit?.kind === 'stomp' || hit?.kind === 'dive'); }
  onHurt() {
    if (this.soggy) { this.sfx('splash', { pitch: 0.6 }); toast(this.ctx, 'Soggy paper cannot refold!'); return; }
    this.formI = (this.formI + 1) % 3; this.show(); this.setState(this.form === 'crane' ? 'hover' : 'walk'); this.fx('confetti', this.center(), { count: 14 }); this.sfx('whoosh', { pitch: 1.4 });
  }
  think(dt) {
    const d = this.toPlayer(_v), s = this.state, st = this.stateT; this.cd -= dt;
    if (this.form === 'turtle') { if (d < 8) { this.turnToPlayer(2, dt); this.walk(this.spd * 0.8); this.strike(1.3, 0.3); } else this.patrol(dt, this.spd * 0.6); return; }
    if (this.form === 'crane') {
      this.noPhysics = true; const p = this.plr();
      if (s === 'hover') { _w.set(this.home.x + Math.cos(this.t * 0.8) * 2.5, this.home.y + 3, this.home.z + Math.sin(this.t * 0.8) * 2.5); this.moveTo(_w, dt, 4); if (p && d < 10 && this.cd <= 0) { this.setState('dive'); this.tgt = p.pos.clone(); this.showAlert(); } return; }
      if (s === 'dive') { if (this.moveTo(this.tgt, dt, 10) < 0.3 || st > 1.4) { this.setState('rest'); this.fx('dust', this.pos.clone(), { count: 8 }); } this.strike(1.2, -1); return; }
      if (s === 'rest') { if (st > 1.6) { this.setState('hover'); this.cd = 2; } return; }
      this.setState('hover'); return;
    }
    this.noPhysics = false; // boar
    if (s === 'walk') { this.turnToPlayer(3, dt); this.stopH(dt); if (d < 12 && st > 1) { this.setState('charge'); this.showAlert(); this.sfx('roar', { pitch: 1.6 }); } return; }
    if (s === 'charge') { if (st < 0.5) { this.stopH(dt); this.turnToPlayer(5, dt); return; } this.walk(9); this.strike(1.3, 0.2, 1, 1.6); if (this._wall || st > 2.2) { this._wall = false; this.setState('dizzy'); this.shake(0.2, 150); this.sfx('kick', { pitch: 0.6 }); } return; }
    if (s === 'dizzy') { this.stopH(dt); if (Math.sin(this.t * 10) > 0.9) this.fx('star', this.center().setY(this.pos.y + 1.6), { count: 1 }); if (st > 2) this.setState('walk'); return; }
    this.setState('walk');
  }
  animate() { const w = this.object3D.getObjectByName('wingL'), w2 = this.object3D.getObjectByName('wingR'); if (w) w.rotation.z = Math.sin(this.t * 8) * 0.5; if (w2) w2.rotation.z = -Math.sin(this.t * 8) * 0.5; this.rig.spin.rotation.z = this.state === 'dizzy' ? Math.sin(this.t * 12) * 0.12 : 0; }
}
export const creaseGolem = enemy('fold_crease_golem', 'Crease Golem', 'An origami golem that REFOLDS into a new beast each time you hit it: armoured turtle (stomps bounce off) > crane (dives from the air, rests after) > boar (charges, dizzy after a wall). Soak it with water and it is stuck in its current form (3 HP)', [1.8, 1.6, 1.8],
  { tier: 2, tags: ['golem', 'shape shift', 'turtle', 'crane', 'boar', 'puzzle'], props: { patrol: PATROL, speed: SPEED(1.2), loot: LOOT('fold_paper_crane_gem') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(1.4);
    const t = named(kit.group(), 'turtle'); r.inner.add(t); const sh = facet(kit, 0.75, C.green, 1.2, 0.6, 1.2); t.add(sh); for (let i = 0; i < 4; i++) { const l = pyramid(kit, 0.18, 0.4, C.kraft, 3); l.position.set(i % 2 ? 0.6 : -0.6, 0, i < 2 ? 0.5 : -0.5); t.add(l); } const th = facet(kit, 0.25, C.kraft, 1, 0.8, 1.2); th.position.set(0, 0.3, 0.85); t.add(th); t.add(eyesAt(F, 'round', 0, 0.55, 1.05, 0.5));
    const c = named(kit.group(), 'crane'); c.visible = false; r.inner.add(c); const cm = craneMesh(kit, C.blue, 1.8, C.paper); cm.position.y = 0.2; c.add(cm); c.add(eyesAt(F, 'angry', 0, 1.0, 0.55, 0.45));
    const b = named(kit.group(), 'boar'); b.visible = false; r.inner.add(b); const bb = facet(kit, 0.6, C.red, 1.1, 0.8, 1.4); bb.position.y = 0.2; b.add(bb); for (const sx of [-1, 1]) { const tusk = pyramid(kit, 0.06, 0.4, C.paper, 3); tusk.rotation.x = 1.2; tusk.position.set(sx * 0.25, 0.6, 1.0); b.add(tusk); } b.add(eyesAt(F, 'angry', 0, 1.0, 0.75, 0.5)); for (let i = 0; i < 4; i++) { const l = kit.box(0.15, 0.35, 0.15, C.ink); l.position.set(i % 2 ? 0.35 : -0.35, 0, i < 2 ? 0.45 : -0.45); b.add(l); }
    return r.root; }, CreaseGolem);

// ============================================================ Blotter
const INKY = (t) => t === 'fold_ink_step' || t === 'fold_ink_blot';
class Blotter extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 0.9, hp: 2, speed: 1.6, loot: 'fold_paper_coin' }); this.full = 0; this.cap = Math.round(num(this.props.capacity, 3)); this.scanT = 0; this.tgt = null; }
  scan() { let best = null, bd = 12; for (const e of this.ctx.world?.entities || []) { if (e === this || e.dead || e._removed || e.alive === false || !INKY(e.part?.type)) continue; const d = e.pos.distanceTo(this.pos); if (d < bd) { bd = d; best = e; } } this.tgt = best; }
  think(dt) {
    if ((this.scanT -= dt) <= 0) { this.scanT = 0.5; this.scan(); }
    const t = this.tgt;
    if (t && !t._removed && !t.dead) { _v.set(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z); const d = _v.length(); this.turnToward(yawOf(_v.x, _v.z), 4, dt); if (d > 0.9) this.walk(this.spd * 1.3); else { this.stopH(dt); this.drink(t); } return; }
    if (this.toPlayer(_v) < 5) { this.turnToPlayer(3, dt); this.walk(this.spd); this.strike(1.0, 0.2); } else this.patrol(dt);
  }
  drink(t) { try { this.ctx.despawn?.(t); } catch (e) {} this.tgt = null; this.full++; this.poke(0.8); this.sfx('splash', { pitch: 0.6 }); this.fx('splash', this.center(), { count: 8, color: C.inkBlue }); if (this.full >= this.cap) this.burst(); }
  burst() { const c = this.center(); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; spawnPart(this.ctx, 'fold_ink_blot', _w.set(this.pos.x + Math.sin(a) * 1.2, this.pos.y + 0.3, this.pos.z + Math.cos(a) * 1.2), a, {}); } this.fx('splash', c, { count: 20, color: C.ink }); this.die('poof'); }
  onStomp(p, ctx) { if (this.full > 0) { this.bouncePlayer(10); this.burst(); return; } super.onStomp(p, ctx); }
  animate() { const k = 1 + this.full * 0.25; this.rig.base.scale.set(k, 0.8 + this.full * 0.2, k); const ink = this.object3D.getObjectByName('ink'); if (ink) ink.scale.y = Math.max(0.05, this.full / this.cap); }
}
export const blotter = enemy('fold_blotter', 'Blotter', 'A thirsty sheet of blotting paper that waddles to the nearest ink (ink steps, ink blots) and DRINKS it, growing. Full, it bursts into Ink Blots. It threatens you by erasing the ink you need: stomp it while it is empty (2 HP)', [1.2, 1, 1.2],
  { tier: 1, tags: ['blotting paper', 'ink', 'eater', 'grow', 'spawner'], props: { capacity: NUMP('Sips to burst', 3, 1, 6, 1, 'How much ink it drinks before bursting into Ink Blots'), patrol: PATROL, speed: SPEED(1.6), loot: LOOT('fold_paper_coin') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(0.9); const b = kit.roundedBox(1.1, 0.7, 1.1, 0.25, kit.mat(0xf0d8e8)); r.inner.add(b); const ink = named(kit.group(), 'ink'); const im = kit.box(0.9, 0.6, 0.02, C.inkBlue); ink.add(im); ink.position.set(0, 0.05, 0.56); ink.scale.y = 0.05; r.inner.add(ink);
    r.inner.add(eyesAt(F, 'round', 0, 0.55, 0.58, 0.7)); for (const sx of [-1, 1]) { const f = kit.blob(0.16, C.kraft, undefined, 1, 0.5, 1.4); f.position.set(sx * 0.3, 0, 0.1); r.inner.add(f); } return r.root; }, Blotter);

// ============================================================ The Bookworm (miniboss)
class Bookworm extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.0, height: 2.2, hp: 10, gravity: 0, heavy: true, stompable: true, loot: 'fold_seal_stamp' }); this.isBoss = true; this.noPhysics = true;
    this.hp = this.maxHp = num(this.props.hp, 10); this.R = num(this.props.arena, 8); this.bossSubtitle = 'Muncher of Margins'; this.bossPhases = [0.5];
    this.setState('wait'); this.under = new THREE.Vector3().copy(this.pos); this.segs = []; for (let i = 0; i < 6; i++) { const s = this.object3D.getObjectByName('seg' + i); if (s) this.segs.push(s); } this.rise = 0; this.cd = 2;
  }
  get vulnerable() { return this.state === 'exposed'; }
  immune() { return !this.vulnerable; }
  get fast() { return this.hp <= this.maxHp / 2; }
  think(dt, ctx) {
    const s = this.state, st = this.stateT, p = this.plr();
    if (s === 'wait') { this.rise = 1; this.pos.copy(this.home); if (p && p.pos.distanceTo(this.home) < this.R + 4) { toast(ctx, 'THE BOOKWORM! It tunnels under the pages. Strike when it arches out!'); this.sfx('roar', { pitch: 1.2 }); this.setState('burrow'); } return; }
    if (s === 'burrow') {
      this.rise = Math.max(0, this.rise - dt * 4); const sp = this.fast ? 6 : 4.2;
      if (p) { _v.set(p.pos.x - this.under.x, 0, p.pos.z - this.under.z); const d = _v.length(); if (d > 0.2) this.under.addScaledVector(_v, Math.min(d, sp * dt) / d); }
      _w.subVectors(this.under, this.home); _w.y = 0; if (_w.length() > this.R) this.under.copy(this.home).addScaledVector(_w.normalize(), this.R);
      this.pos.set(this.under.x, this.home.y - 2.2, this.under.z); if (Math.sin(this.t * 14) > 0.6) this.fx('debris', _w.set(this.under.x, this.home.y + 0.1, this.under.z), { count: 2, color: C.cream });
      if (st > (this.fast ? 1.6 : 2.4)) { this.setState('warn'); this.sfx('pound', { pitch: 0.5, volume: 0.5 }); } return;
    }
    if (s === 'warn') { this.fx('ring', _w.set(this.under.x, this.home.y + 0.08, this.under.z), { size: 2.2, color: C.red }); if (st > 0.7) { this.setState('breach'); this.shake(0.3, 200); this.sfx('roar', { pitch: 0.8 }); } return; }
    if (s === 'breach') { this.rise = Math.min(1, st / 0.25); this.pos.set(this.under.x, this.home.y - 2.2 + this.rise * 2.2, this.under.z); if (st < 0.3 && p && p.pos.distanceTo(_w.set(this.under.x, this.home.y, this.under.z)) < 1.6) this.hurtPlayer(1, 1.6, _w); if (st > 0.4) this.setState('exposed'); return; }
    if (s === 'exposed') {
      this.turnToPlayer(1.5, dt);
      if (this.fast && (this.cd -= dt) <= 0 && p) { this.cd = 1.2; for (let i = -1; i <= 1; i++) { const a = this.yaw + i * 0.35; fire(ctx, 'fold_tack', this.center(), new THREE.Vector3(Math.sin(a), 0.15, Math.cos(a)), this); } }
      if (st > (this.fast ? 1.8 : 2.6)) { this.setState('dive'); this.sfx('whoosh', { pitch: 0.6 }); } return;
    }
    if (s === 'dive') { this.rise = Math.max(0, 1 - st / 0.4); this.pos.y = this.home.y - 2.2 + this.rise * 2.2; if (st > 0.45) this.setState('burrow'); return; }
    this.setState('burrow');
  }
  onStomp(player, ctx) { this.bouncePlayer(13); if (this.vulnerable) this.onHit({ kind: 'stomp', damage: 2, from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx); }
  onTouch() { if (this.state === 'breach') this.hurtPlayer(1, 1.5); }
  onHurt() { if (this.state === 'exposed' && this.stateT < 1.2) this.stateT = 1.2; }
  animate() { this.object3D.visible = this.rise > 0.02; this.segs.forEach((s, i) => { s.position.y = 0.3 + Math.sin(this.t * 4 + i * 0.7) * 0.08 + i * 0.32 * this.rise; s.position.z = -i * 0.35 * this.rise + Math.sin(i) * 0.1; }); }
}
export const bookworm = enemy('fold_bookworm', 'The Bookworm (mini-boss)', 'A giant bookworm that tunnels under the arena floor (watch the page ripple follow you), breaches where it was heading after a red ring warning, then stays ARCHED for a moment: stomp or strike it then. Below half health it tunnels faster and spits tacks',
  [2, 2.6, 2], { tier: 3, tags: ['boss', 'miniboss', 'worm', 'burrow', 'book'], max: 2, props: { hp: NUMP('HP', 10, 3, 40, 1), arena: NUMP('Arena radius (m)', 8, 4, 20, 0.5, 'How far from its spot it may tunnel'), loot: LOOT('fold_seal_stamp') } },
  (part, kit) => { const F = FK(kit); const g = kit.group(); const cols = [C.paper, C.cream, 'grid', C.cream, C.paper, C.cream];
    for (let i = 0; i < 6; i++) { const s = named(kit.group(), 'seg' + i); const page = sheet(kit, 1.0 - i * 0.06, 0.55, 0.36, cols[i]); page.position.y = -0.27; s.add(page); const band = kit.box(1.02 - i * 0.06, 0.08, 0.38, C.red); band.position.y = 0.0; s.add(band); s.position.set(0, 0.3 + i * 0.32, -i * 0.35); g.add(s); }
    const head = g.getObjectByName('seg5'); if (head) { head.add(eyesAt(F, 'angry', 0, 0.1, 0.25, 0.7)); const sp = kit.cyl(0.35, 0.35, 0.06, C.ink, 14); sp.rotation.x = Math.PI / 2; sp.position.set(0, 0.25, 0.22); head.add(sp); }
    return g; }, Bookworm);

// ============================================================ Empress Kirigami (boss)
class Kirigami extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.2, height: 2, hp: 12, gravity: 0, heavy: true, stompable: true, loot: 'goal_star' }); this.isBoss = true; this.noPhysics = true;
    this.hp = this.maxHp = num(this.props.hp, 12); this.R = num(this.props.arena, 10); this.bossSubtitle = 'Scissors of the Paper Sky'; this.bossPhases = [0.66, 0.33];
    this.a = 0; this.setState('intro'); this.lines = []; this.cd = 0; this.trail = []; this.segs = []; for (let i = 0; i < 10; i++) { const s = this.object3D.getObjectByName('kseg' + i); if (s) this.segs.push(s); }
  }
  get phase() { const f = this.hp / this.maxHp; return f > 0.66 ? 1 : f > 0.33 ? 2 : 3; }
  get vulnerable() { return this.state === 'bite'; }
  immune() { return !this.vulnerable; }
  rim(a, y = 4) { return _w.set(this.home.x + Math.cos(a) * this.R, this.home.y + y, this.home.z + Math.sin(a) * this.R); }
  makeLine(ang) { // dotted scissor line across the arena through a point near the centre
    const kit = this.ctx.kit; const g = kit.group(); const L = this.R * 2 + 2; for (let s = -L / 2; s < L / 2; s += 0.9) { const d = kit.box(0.5, 0.03, 0.12, kit.mat(C.red, { emissive: C.red, emissiveIntensity: 0.5 })); d.castShadow = false; d.position.set(s + 0.25, 0, 0); g.add(d); }
    g.rotation.y = ang; g.position.set(this.home.x, this.home.y + 0.06, this.home.z); this.addFx(g); return { g, ang, t: 0 };
  }
  think(dt, ctx) {
    const s = this.state, st = this.stateT, p = this.plr();
    if (s === 'intro') { this.pos.copy(this.rim(this.a, 6)); if (p && p.pos.distanceTo(this.home) < this.R + 6) { toast(ctx, 'EMPRESS KIRIGAMI! Leave the dotted lines before they are cut, and strike her head when she bites down.'); this.sfx('roar', { pitch: 0.7 }); this.setState('circle'); } return; }
    if (s === 'circle') {
      this.a += dt * (0.5 + this.phase * 0.12); this.moveTo(this.rim(this.a, 4 + Math.sin(this.t) * 0.6), dt, 14);
      if (this.phase === 3 && (this.cd -= dt) <= 0 && p) { this.cd = 1.4; fire(ctx, 'fold_shuriken', this.center(), _v.set(p.pos.x - this.pos.x, p.pos.y + 0.6 - this.pos.y - 1, p.pos.z - this.pos.z).normalize().clone(), this); }
      if (st > 2.6) { const base = p ? Math.atan2(-(p.pos.z - this.home.z), p.pos.x - this.home.x) : this.t; for (let i = 0; i < this.phase; i++) this.lines.push(this.makeLine(base + (i * Math.PI) / this.phase)); this.setState('mark'); this.sfx('slash', { pitch: 0.6, volume: 0.5 }); }
      return;
    }
    if (s === 'mark') { this.a += dt * 0.3; this.moveTo(this.rim(this.a, 5), dt, 8); const k = Math.sin(st * 20) > 0 ? 1 : 0.4; for (const l of this.lines) l.g.scale.set(1, 1, k + 0.6); if (st > 1.3) { this.setState('cut'); this.sfx('slash', { pitch: 1.4 }); this.shake(0.2, 150); } return; }
    if (s === 'cut') {
      for (const l of this.lines) { l.g.scale.set(1, 1, 3); if (p) { const dx = p.pos.x - this.home.x, dz = p.pos.z - this.home.z, c = Math.cos(l.ang), sn = Math.sin(l.ang); const perp = Math.abs(dx * sn + dz * c); if (perp < 0.75 && p.pos.y < this.home.y + 1.2) this.hurtPlayer(1, 1.5, _u.set(p.pos.x - sn, p.pos.y, p.pos.z - c)); } }
      if (st < 0.1) for (const l of this.lines) this.fx('confetti', _v.set(this.home.x, this.home.y + 0.3, this.home.z), { count: 16 });
      if (st > 0.5) { for (const l of this.lines) this.removeFx(l.g); this.lines.length = 0; this.setState('bite'); this.biteAt = p ? p.pos.clone().setY(this.home.y + 0.2) : this.home.clone(); this.sfx('roar', { pitch: 0.9 }); }
      return;
    }
    if (s === 'bite') { this.moveTo(this.biteAt, dt, st < 0.6 ? 16 : 0); if (st < 0.6 && p && this.pos.distanceTo(p.pos) < 1.4) this.hurtPlayer(1, 1.6); if (st > (this.phase === 3 ? 2.2 : 3)) this.setState('circle'); return; }
    this.setState('circle');
  }
  onStomp(player, ctx) { this.bouncePlayer(14); if (this.vulnerable) this.onHit({ kind: 'stomp', damage: 2, from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx); }
  onTouch() { if (!this.vulnerable) this.hurtPlayer(1, 1.4); }
  onHurt() { if (this.state === 'bite' && this.stateT < 1) this.stateT = 1; this.sfx('slash', { pitch: 1.8 }); }
  onDeath(style, hit) { for (const l of this.lines) this.removeFx(l.g); this.lines.length = 0; super.onDeath?.(style, hit); }
  animate(dt) {
    if (this.state === 'circle' || this.state === 'mark') { _v.set(-Math.sin(this.a), 0, Math.cos(this.a)); this.yaw = Math.atan2(_v.x, _v.z); }
    // Constrain each folded link to its neighbour in world space. A
    // time-indexed trail collapses to one point when the head holds a bite.
    let previous=this.pos;
    const scale=this.scale.x;
    for (let i=0;i<this.segs.length;i++) {
      const s=this.segs[i], length=(.83-i*.052)*scale;
      const q=this.trail[i] ||= previous.clone();
      _v.subVectors(q,previous);
      if(_v.lengthSq()<1e-8)_v.set(-Math.sin(this.yaw),0,-Math.cos(this.yaw));
      q.copy(previous).add(_v.setLength(length));
      s.position.subVectors(q,this.pos).applyAxisAngle(_u.set(0,1,0),-this.yaw).divide(this.scale);
      s.position.y+=.6;
      s.rotation.z=Math.sin(this.t*4+i)*.3;
      previous=q;
    }
  }
}
export const empressKirigami = enemy('fold_empress_kirigami', 'Empress Kirigami (boss)', 'A cut-paper dragon empress circling the arena rim. Red dotted lines across the floor are about to be CUT: get off them. Then she bites down where you stood: strike her head while it is low. Each phase adds a line; at the end she also throws shuriken',
  [3, 3, 3], { tier: 3, tags: ['boss', 'dragon', 'scissors', 'kirigami', 'arena'], max: 1, props: { hp: NUMP('HP', 12, 4, 60, 1), arena: NUMP('Arena radius (m)', 10, 5, 24, 0.5, 'Radius of the rim she circles'), loot: LOOT('goal_star') } },
  (part, kit) => { const F = FK(kit); const g = kit.group(); const head = kit.group(); head.position.y = 0.6; g.add(head);
    const hd = facet(kit, 0.7, C.red, 1, 0.7, 1.5); head.add(hd); head.add(eyesAt(F, 'slit', 0, 0.85, 0.7, 0.7)); for (const sx of [-1, 1]) { const horn = tri(kit, 0.25, 0.9, C.gold, sx * 0.2); horn.position.set(sx * 0.3, 0.8, -0.2); horn.rotation.x = -0.5; head.add(horn); const wh = kit.box(0.04, 0.04, 1.2, C.gold); wh.position.set(sx * 0.4, 0.4, 0.9); wh.rotation.y = sx * 0.4; head.add(wh); }
    const crown = pyramid(kit, 0.35, 0.5, C.gold, 5); crown.position.y = 1.0; head.add(crown);
    for (let i = 0; i < 10; i++) { const s = named(kit.group(), 'kseg' + i); const k = 1 - i * 0.07; const b = sheet(kit, 0.9 * k, 0.9 * k, 0.12, i % 2 ? 'sakura' : C.red); b.rotation.y = Math.PI / 4; b.rotation.x = Math.PI / 2; b.position.y = (4.5-i)*.014; s.add(b); for (const sx of [-1, 1]) { const fin = tri(kit, 0.4 * k, 0.6 * k, C.gold); fin.position.set(sx * 0.4 * k, 0.3, 0); fin.rotation.z = -sx * 0.6; s.add(fin); } s.position.set(0, 0.6, -(i + 1) * 0.8); g.add(s); }
    return g; }, Kirigami);

export const TACTICAL = [paperTiger, creaseGolem, blotter];
export const BOSSES2 = [bookworm, empressKirigami];
