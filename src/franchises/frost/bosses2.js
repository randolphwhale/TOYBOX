// frost Wave 4 bosses.
//   MB Cornice King: a crowned snowdrift that rules a ridge. Sends AVALANCHE WAVES down the slope (rolling snow walls with one gap:
//      run to the gap or jump the low ones), tosses his icicle crown like a boomerang, then slumps: stomp the crown gem on his head.
//      Heat (fire hits, a lit Hearth Ring under him) makes him slump early.
//   B  Aurora Stag: a stag of northern light. Charges in straight lines leaving a burning aurora trail; when it rams a wall or ends a
//      charge its antlers dim (stunned): hit it. Phase 2: a sweeping aurora beam from its antlers you jump over, and star-fall.
import * as THREE from 'three';
import { Foe, enemy, LOOT, fwd, yawOf, num } from './foe.js';
import { spawnPart } from '../../parts/mech_util.js';
import { T, C, ball, glowM, iceM, snowPile, iceCrystal, crystalCluster } from './models.js';
import { heatAt } from './snowcraft.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const isHeat = (h) => h && (h.kind === 'fire' || h.element === 'fire' || h.element === 'sun');
const eyesAt = (F, style, x, y, z, s = 1) => { const e = F.eyes(style); e.position.set(x, y, z); e.scale.setScalar(s); return e; };
const LEGACY = new Set(['stomp', 'pound', 'dive', 'head', 'star', 'shell', 'crush', 'explosion']);
const soften = (hit) => (hit && LEGACY.has(hit.kind) ? { ...hit, kind: 'blunt', damage: hit.kind === 'explosion' ? 3 : 2 } : hit || { kind: 'blunt', damage: 1 });
const HP = (d) => ({ type: 'number', label: 'HP', default: d, min: 3, max: 60, step: 1 });

// ============================================================ MB: Cornice King
class CorniceKing extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.3, height: 2.6, hp: 9, speed: 1.6, heavy: true, weak: { fire: 2 }, freezable: false, stompable: true, loot: 'frost_aurora_shard' }); this.isBoss = true;
    this.hp = this.maxHp = num(this.props.hp, 9); this.setState('intro'); this.n = 0; this.waves = []; this.crown = this.object3D.getObjectByName('crown'); this.gem = this.object3D.getObjectByName('gem');
  }
  get phase2() { return this.hp <= this.maxHp / 2; }
  wave(gapSide, low) {
    let w = this.waves.find((x) => !x.alive);
    if (!w) { const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: C.snow, roughness: 0.9 }); for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), m); b.scale.set(1.3, 1, 1); b.position.x = -6.5 + i * 2.6; g.add(b); } w = { g: this.addFx(g) }; this.waves.push(w); }
    const f = fwd(this.yaw); Object.assign(w, { alive: true, hit: false, d: 1.5, gap: gapSide, low, ox: this.pos.x, oz: this.pos.z, y: this.pos.y, fx: f.x, fz: f.z, yaw: this.yaw });
    w.g.visible = true; w.g.rotation.y = this.yaw; w.g.children.forEach((b, i) => { b.visible = i !== gapSide && i !== gapSide + 1; b.scale.y = low ? 0.55 : 1.4; });
  }
  stepWaves(dt) {
    const p = this.plr();
    for (const w of this.waves) {
      if (!w.alive) continue; w.d += dt * (this.phase2 ? 9 : 7); const cx = w.ox + w.fx * w.d, cz = w.oz + w.fz * w.d; w.g.position.set(cx, w.y + 0.3, cz);
      if (p && !w.hit) { // player in wave frame
        const dx = p.pos.x - cx, dz = p.pos.z - cz, c = Math.cos(w.yaw), s = Math.sin(w.yaw); const lx = dx * c - dz * s, lz = dx * s + dz * c;
        const inGap = lx > -6.5 + w.gap * 2.6 - 1.2 && lx < -6.5 + (w.gap + 1) * 2.6 + 1.2;
        if (Math.abs(lz) < 1.1 && Math.abs(lx) < 7.8 && !inGap && p.pos.y - w.y < (w.low ? 0.9 : 2.2)) { w.hit = true; this.hurtPlayer(1, 2.4, _u.set(cx - w.fx * 2, w.y, cz - w.fz * 2)); }
      }
      if (w.d > 26) { w.alive = false; w.g.visible = false; }
    }
  }
  think(dt, ctx) {
    this.stepWaves(dt);
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (this.gem) this.gem.material.emissiveIntensity = s === 'slump' ? 1.2 + Math.sin(this.t * 12) * 0.5 : 0.3;
    if (s !== 'slump' && heatAt(ctx, this.pos)) { toast(ctx, 'The heat softens the Cornice King!'); this.setState('slump'); return; }
    if (s === 'intro') { this.stopH(dt); if (d < 20) { toast(ctx, 'The Cornice King! Find the gap in his avalanches, stomp his crown gem when he slumps'); this.sfx('roar', { pitch: 0.6 }); this.shake(0.4, 400); this.setState('stalk'); } return; }
    if (s === 'stalk') { this.chase(dt, this.speed, 1, 3); if (d < 2.4) this.strike(2.6, 0.1, 1, 2); if (st > (this.phase2 ? 1.6 : 2.4)) this.setState(this.n++ % 2 ? 'crown' : 'avalanche'); return; }
    if (s === 'avalanche') {
      this.stopH(dt); this.turnToPlayer(4, dt); const count = this.phase2 ? 4 : 3, k = Math.floor((st - 0.7) / 0.9);
      if (st > 0.7 && k !== this._k && k < count) { this._k = k; this.wave((k * 2 + this.n) % 5, k % 2 === 1); this.sfx('pound', { pitch: 0.6 }); this.shake(0.3, 200); this.fx('snowpuff', this.pos.clone(), { count: 14 }); }
      if (st > 0.7 + count * 0.9 + 0.4) { this._k = -1; this.setState('slump'); }
      return;
    }
    if (s === 'crown') {
      this.stopH(dt); if (st < 0.5) { this.turnToPlayer(6, dt); return; }
      if (!this._cr) { this._cr = { t: 0, x: this.pos.x, z: this.pos.z, yaw: this.yaw }; this.sfx('whoosh', { pitch: 0.8 }); if (this.crown) this.crown.visible = false; this._cm ||= this.addFx(this.crownFx()); this._cm.visible = true; }
      const c = this._cr; c.t += dt; const out = Math.sin(Math.min(1, c.t / 2.2) * Math.PI) * 10; const f = fwd(c.yaw + Math.sin(c.t * 2) * 0.4);
      _w.set(c.x + f.x * out, this.pos.y + 1.4, c.z + f.z * out); this._cm.position.copy(_w); this._cm.rotation.y += dt * 14;
      const p = this.plr(); if (p && !c.hit && p.pos.distanceTo(_w) < 1.4) { c.hit = true; this.hurtPlayer(1, 1.6, _w); }
      if (c.t >= 2.2) { this._cr = null; this._cm.visible = false; if (this.crown) this.crown.visible = true; this.setState(this.phase2 ? 'avalanche' : 'stalk'); }
      return;
    }
    if (s === 'slump') { this.stopH(dt); if (st > (this.phase2 ? 2.2 : 3)) this.setState('stalk'); }
  }
  crownFx() { const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, emissive: 0x3a7ab0, emissiveIntensity: 0.5, transparent: true, opacity: 0.9 }); for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.6, 5), m); const a = i / 6 * Math.PI * 2; c.position.set(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5); g.add(c); } const r = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.08, 6, 16), m); r.rotation.x = Math.PI / 2; g.add(r); return g; }
  onStomp(p, ctx) { if (this.state === 'slump') { this.bouncePlayer(14); this.applyDamage({ kind: 'blunt', damage: 3 }, ctx); if (this.hp > 0) this.setState('stalk'); return; } this.bouncePlayer(10); this.sfx('pop', { pitch: 0.6 }); }
  onHit(hit, ctx) {
    if (this.state === 'intro') this.setState('stalk');
    if (isHeat(hit) && this.state !== 'slump') { this.setState('slump'); }
    hit = soften(hit); if (this.state !== 'slump') hit = { ...hit, damage: (hit.damage ?? 1) * 0.34 };
    return this.applyDamage(hit, ctx);
  }
  onDeath(style, hit) { super.onDeath(style, hit); toast(this.ctx, 'The Cornice King crumbles into a harmless drift!'); this.fx('snowpuff', this.pos.clone(), { count: 40 }); }
  animate() { const s = this.state; const r = this.rig?.inner; if (r) { r.scale.y = s === 'slump' ? 0.72 + Math.sin(this.t * 3) * 0.03 : s === 'avalanche' ? 1 + Math.sin(this.stateT * 7) * 0.06 : 1; } }
  dispose() { super.dispose?.(); }
}
export const corniceKing = enemy('frost_cornice_king', 'Cornice King', 'MINI-BOSS: a crowned snowdrift. Avalanche waves with one gap (some low enough to jump), a boomerang icicle crown; stomp his glowing crown gem while he slumps. Heat makes him slump', [3, 3, 3],
  { tags: ['boss', 'miniboss', 'snow', 'avalanche'], tier: 2, boss: true, max: 2, props: { hp: HP(9), loot: LOOT('frost_aurora_shard') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(2.8);
    const body = kit.blob(1.5, C.snow, undefined, 1.1, 0.75, 1); body.position.y = 1.1; r.inner.add(body);
    const lip = kit.blob(1.2, C.snow, undefined, 1.2, 0.35, 0.8); lip.position.set(0, 1.9, 0.5); r.inner.add(lip); // overhanging cornice brow
    const under = kit.blob(1.45, 0xd6e6f5, undefined, 1.1, 0.3, 1); under.position.y = 0.25; r.inner.add(under);
    r.inner.add(eyesAt(F, 'angry', 0, 1.65, 1.25, 1.3));
    const crown = kit.group(); crown.name = 'crown'; crown.position.y = 2.35; r.inner.add(crown);
    const band = kit.torus(0.55, 0.1, iceM(kit, 0xbfe6ff, 0.9)); band.rotation.x = Math.PI / 2; crown.add(band);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const sp = iceCrystal(kit, 0.45, C.ice); sp.position.set(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55); crown.add(sp); }
    const gem = ball(kit, 0.22, kit.mat(0xff9a3d, { emissive: 0xff7a1a, emissiveIntensity: 0.3 })); gem.name = 'gem'; gem.position.y = 0.2; crown.add(gem);
    for (const sx of [-1, 1]) { const arm = kit.blob(0.5, C.snow, undefined, 1, 0.8, 1.4); arm.position.set(sx * 1.45, 0.9, 0.5); r.inner.add(arm); const rock = snowPile(kit, 0.3, 0.6); rock.position.set(sx * 1.6, 0.2, 0.9); r.inner.add(rock); }
    return r.root; }, CorniceKing);

// ============================================================ B: Aurora Stag
class AuroraStag extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.1, height: 3.2, hp: 14, speed: 3, heavy: true, freezable: false, stompable: false, loot: null }); this.isBoss = true;
    this.hp = this.maxHp = num(this.props.hp, 14); this.setState('intro'); this.n = 0; this.trail = []; this.antlers = this.object3D.getObjectByName('antlers');
  }
  get phase2() { return this.hp <= this.maxHp / 2; }
  trailAt(x, y, z) {
    let t = this.trail.find((q) => !q.alive);
    if (!t) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.12, 12), new THREE.MeshBasicMaterial({ color: 0x8ff0d8, transparent: true, opacity: 0.7, depthWrite: false })); t = { m: this.addFx(m) }; this.trail.push(t); }
    Object.assign(t, { alive: true, life: this.phase2 ? 3.5 : 2.5, x, y, z }); t.m.visible = true; t.m.position.set(x, y + 0.08, z);
  }
  stepTrail(dt) {
    const p = this.plr();
    for (const t of this.trail) { if (!t.alive) continue; t.life -= dt; t.m.material.opacity = Math.min(0.7, t.life); t.m.material.color.setHSL(0.45 + Math.sin(this.t * 2 + t.x) * 0.1, 0.8, 0.6);
      if (p && p.grounded !== false && Math.hypot(p.pos.x - t.x, p.pos.z - t.z) < 0.8 && Math.abs(p.pos.y - t.y) < 0.6) this.hurtPlayer(1, 1.4, _u.set(t.x, t.y, t.z));
      if (t.life <= 0) { t.alive = false; t.m.visible = false; } }
  }
  beam(dt, st) { // phase 2: a low sweeping beam from the antlers (jump it)
    if (!this._beam) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.35, 14), new THREE.MeshBasicMaterial({ color: 0xc8a8ff, transparent: true, opacity: 0.8, depthWrite: false })); m.geometry.translate(0, 0, 7); this._beam = this.addFx(m); }
    const b = this._beam; b.visible = true; const a = this.yaw + (st - 0.8) * 2.2; b.position.set(this.pos.x, this.pos.y + 0.5, this.pos.z); b.rotation.y = a;
    const p = this.plr(); if (!p || st < 0.8) return; const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
    let da = Math.atan2(dx, dz) - a; da = Math.atan2(Math.sin(da), Math.cos(da));
    if (dist < 14 && Math.abs(da * dist) < 0.6 && p.pos.y - this.pos.y < 1) this.hurtPlayer(1, 1.8);
  }
  think(dt, ctx) {
    this.stepTrail(dt); const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (this.antlers) this.antlers.traverse((o) => { if (o.material?.emissive) o.material.emissiveIntensity = s === 'dazed' ? 0.05 : 0.8 + Math.sin(this.t * 6) * 0.3; });
    if (this._beam && s !== 'beam') this._beam.visible = false;
    if (s === 'intro') { this.stopH(dt); if (d < 24) { toast(ctx, 'The Aurora Stag! Dodge its charges; strike while its antlers are dark'); this.sfx('horn', { pitch: 0.7 }); this.setState('circle'); } return; }
    if (s === 'circle') { this.chase(dt, this.speed, -1, 2); this.turnToPlayer(2, dt); if (st > (this.phase2 ? 1.2 : 1.8)) { const k = this.n++ % (this.phase2 ? 3 : 2); this.setState(k === 0 ? 'aim' : k === 1 ? (this.phase2 ? 'beam' : 'aim') : 'stars'); } return; }
    if (s === 'aim') { this.stopH(dt); this.turnToPlayer(7, dt); this.poke(-0.2); if (st > 0.7) { this.sfx('whoosh', { pitch: 0.6 }); this._ch = 0; this.setState('charge'); } return; }
    if (s === 'charge') {
      this.walk(this.phase2 ? 15 : 12); this._ch += dt; if ((this._tr = (this._tr || 0) - dt) <= 0) { this._tr = 0.09; this.trailAt(this.pos.x, this.pos.y, this.pos.z); }
      if (d < 2) this.strike(2.2, -1, 1, 2.6);
      if (this._wall || this._ch > 1.6) { const rammed = this._wall; this._wall = false; this.body.vel.x = this.body.vel.z = 0; if (rammed) { this.shake(0.4, 250); this.sfx('clang', { pitch: 0.5 }); } this.setState('dazed'); }
      return;
    }
    if (s === 'beam') { this.stopH(dt); this.beam(dt, st); if (st > 3.2) { this._beam.visible = false; this.setState('dazed'); } return; }
    if (s === 'stars') {
      this.stopH(dt); const p = this.plr();
      if (p && st > 0.4 && Math.floor(st / 0.45) !== this._sk && st < 2.6) { this._sk = Math.floor(st / 0.45); try { this.ctx.combat.fire('frost_icicle_fall', { from: _w.set(p.pos.x + Math.sin(st * 9) * 1.5, p.pos.y + 10, p.pos.z + Math.cos(st * 7) * 1.5).clone(), dir: new THREE.Vector3(0, -1, 0), owner: this }); } catch (e) {} this.fx('ring', _w.set(p.pos.x, p.pos.y + 0.1, p.pos.z).clone(), { size: 1.2, color: 0xc8a8ff }); }
      if (st > 3) this.setState('circle'); return;
    }
    if (s === 'dazed') { this.stopH(dt); if (st > (this.phase2 ? 1.8 : 2.4)) this.setState('circle'); }
  }
  afterPhysics(dt) { if (this.wallHit(dt)) this._wall = true; }
  onHit(hit, ctx) {
    if (this.state === 'intro') this.setState('circle');
    if (this.state !== 'dazed') { this.sfx('chime', { pitch: 1.6, volume: 0.5 }); this.fx('sparkle', this.center?.() || this.pos.clone(), { count: 6 }); return true; } // deflected
    hit = soften(hit); const r = this.applyDamage({ ...hit, damage: (hit.damage ?? 1) * (isHeat(hit) ? 1.5 : 1) }, ctx);
    if (this.hp > 0 && this.hp <= this.maxHp / 2 && !this._p2) { this._p2 = true; toast(ctx, 'The Aurora Stag blazes brighter!'); this.setState('circle'); }
    return r;
  }
  onDeath() { toast(this.ctx, 'The Aurora Stag bows and fades into the night sky. First Light returns!'); spawnPart(this.ctx, 'goal_star', _w.set(this.pos.x, this.pos.y + 1, this.pos.z), 0, { pop: true }); this.fx('confetti', this.center?.() || this.pos.clone(), { count: 40 }); }
  animate() { const s = this.state; const r = this.rig?.inner; if (r) r.rotation.x = s === 'aim' ? -0.15 : s === 'dazed' ? Math.sin(this.t * 8) * 0.05 : s === 'charge' ? 0.12 : 0; }
}
export const auroraStag = enemy('frost_aurora_stag', 'Aurora Stag', 'BOSS: a stag woven of northern light. Charges leave a burning aurora trail; while its antlers are dark (after a charge or a wall ram) it can be hurt. Phase 2: a sweeping antler beam to jump and falling stars', [2.4, 4.2, 3.4],
  { tags: ['boss', 'aurora', 'stag', 'light'], tier: 3, boss: true, max: 1, props: { hp: HP(14) } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(4); const fur = kit.mat(0x6a7fd0, { emissive: 0x24306a, emissiveIntensity: 0.4 }), pale = kit.mat(0xd8e6ff, { emissive: 0x5a6ab0, emissiveIntensity: 0.3 });
    const body = kit.roundedBox(1.2, 1.1, 2.4, 0.45, fur); body.position.y = 1.9; r.inner.add(body);
    const chest = kit.blob(0.62, pale, undefined, 1, 1.1, 0.9); chest.position.set(0, 2.0, 1.05); r.inner.add(chest);
    const neck = kit.roundedBox(0.55, 1.1, 0.6, 0.2, fur); neck.position.set(0, 2.75, 1.25); neck.rotation.x = 0.5; r.inner.add(neck);
    const head = kit.roundedBox(0.6, 0.6, 1.0, 0.22, fur); head.position.set(0, 3.35, 1.6); r.inner.add(head);
    const nose = kit.roundedBox(0.36, 0.3, 0.3, 0.1, pale); nose.position.set(0, 3.25, 2.12); r.inner.add(nose);
    r.inner.add(eyesAt(F, 'glow', 0, 3.5, 2.05, 0.9));
    for (const [x, z] of [[-0.42, 0.85], [0.42, 0.85], [-0.42, -0.85], [0.42, -0.85]]) { const leg = kit.roundedBox(0.26, 1.5, 0.26, 0.1, fur); leg.position.set(x, 0, z); r.inner.add(leg); const hoof = kit.box(0.3, 0.18, 0.32, 0x2a2f55); hoof.position.set(x, 0, z + 0.02); r.inner.add(hoof); }
    const tail = kit.blob(0.25, pale); tail.position.set(0, 2.25, -1.3); r.inner.add(tail);
    const ant = kit.group(); ant.name = 'antlers'; ant.position.set(0, 3.65, 1.45); r.inner.add(ant);
    const cols = [0x8ff0d8, 0xc8a8ff, 0x7fd6ff];
    for (const sx of [-1, 1]) { for (let i = 0; i < 4; i++) { const m = glowM(kit, cols[i % 3], 0.8); const tine = kit.cyl(0.05, 0.09, 0.7 - i * 0.08, m, 6); tine.position.set(sx * (0.25 + i * 0.22), 0.3 + i * 0.25, -i * 0.12); tine.rotation.z = -sx * (0.6 - i * 0.12); ant.add(tine); const tip = ball(kit, 0.07, m); tip.position.set(sx * (0.36 + i * 0.26), 0.62 + i * 0.25, -i * 0.12); tip.castShadow = false; ant.add(tip); } }
    const cl = crystalCluster(kit, 0.4, 0x9fe8ff); cl.position.set(0, 2.5, -0.5); r.inner.add(cl);
    return r.root; }, AuroraStag);

export const BOSSES2 = [corniceKing, auroraStag];
