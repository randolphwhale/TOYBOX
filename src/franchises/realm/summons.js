// realm hidden helper entities: status/curse ticker, Familiar (friendly summon), Sheep (polymorph), Stone Wall (spell).
import * as THREE from 'three';
import { Mech } from '../../parts/mech_util.js';
import { EnemyBase } from '../../parts/enemies_base.js';
import { box } from '../../collision/shapes.js';
import { C, R, glowMat, realmState } from './common.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------------ status ticker (slow / frog / feather)
function frogHat(kit) {
  const F = R(kit); const g = kit.group();
  const body = kit.blob(0.55, F.m(0x5fbf4a), undefined, 1.1, 0.85, 1.05); body.position.y = 0.25; g.add(body);
  for (const s of [-1, 1]) { const e = kit.sphere(0.16, F.m(0x5fbf4a)); e.position.set(s * 0.25, 1.1, 0.2); g.add(e); const w = kit.sphere(0.1, F.m(0xffffff)); w.position.set(s * 0.25, 1.18, 0.3); g.add(w); const p = kit.sphere(0.05, F.m(0x1b1530)); p.position.set(s * 0.25, 1.22, 0.38); g.add(p); }
  const mouth = kit.box(0.5, 0.04, 0.05, F.m(0x2d6b2a)); mouth.position.set(0, 0.85, 0.5); g.add(mouth);
  return g;
}
class StatusFx extends Mech {
  constructor(part, ctx) { super(part, ctx); this.hat = null; this.pt = 0; this.isStatusFx = true; }
  step(dt, ctx) {
    const st = realmState(ctx).curse, p = ctx.player;
    if (!st || !p || p.dead || (st.t -= dt) <= 0) { this.finish(ctx); return; }
    st.ent = this;
    this.setPose(p.pos, 0);
    const v = p.vel;
    if (st.kind === 'frog') {
      if (!this.hat && p.model?.root) { try { this.hat = frogHat(ctx.kit); p.model.root.add(this.hat); } catch (e) { this.hat = null; } }
      if (v && v.y > 7.5) v.y = 7.5;
      if (v) { const h = Math.hypot(v.x, v.z); if (h > 5) { v.x *= 5 / h; v.z *= 5 / h; } }
    } else if (st.kind === 'slow') {
      if (v) { const h = Math.hypot(v.x, v.z); if (h > 4) { v.x *= 4 / h; v.z *= 4 / h; } }
    } else if (st.kind === 'feather') {
      if (v && v.y < -3) v.y = -3;
    }
    if ((this.pt -= dt) <= 0) { this.pt = 0.25; this.burst(st.kind === 'feather' ? 'sparkle' : st.kind === 'frog' ? 'leaf' : 'magic', V(p.pos.x, p.pos.y + 1.2, p.pos.z), { count: 2, color: st.kind === 'slow' ? C.purple : 0xffffff }); }
  }
  finish(ctx) {
    if (this._done) return; this._done = true;
    if (this.hat) { this.hat.parent?.remove(this.hat); this.burst('poof', ctx.player ? V(ctx.player.pos.x, ctx.player.pos.y + 1, ctx.player.pos.z) : this.pos.clone(), { count: 10 }); this.hat = null; }
    const st = realmState(ctx); if (st.curse?.ent === this || st.curse?.t <= 0) st.curse = null;
    try { ctx.despawn?.(this); } catch (e) {}
  }
  dispose() { if (this.hat) this.hat.parent?.remove(this.hat); }
}
export const statusFx = { id: 'realm_curse_fx', category: 'items', label: 'Realm Status', hidden: true, size: [1, 1, 1], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => kit.group(), create: (part, ctx) => new StatusFx(part, ctx) };

// ------------------------------------------------------------------ Familiar (ember owl)
function owlMesh(kit) {
  const F = R(kit); const g = kit.group(); const spin = kit.group(); spin.name = 'spin'; g.add(spin);
  const body = kit.blob(0.28, F.m(C.purple), undefined, 1, 1.15, 0.95); spin.add(body);
  const belly = kit.blob(0.18, F.m(C.cream), undefined, 1, 1.1, 0.6); belly.position.set(0, 0.06, 0.14); spin.add(belly);
  for (const s of [-1, 1]) {
    const e = kit.sphere(0.09, glowMat(F, C.flame, 1)); e.position.set(s * 0.11, 0.38, 0.2); spin.add(e);
    const w = kit.blob(0.16, glowMat(F, C.ember, 0.6), undefined, 0.5, 1.2, 1); w.position.set(s * 0.3, 0.12, 0); w.name = s < 0 ? 'wl' : 'wr'; spin.add(w);
    const ear = kit.cone(0.06, 0.14, F.m(C.purple), 5); ear.position.set(s * 0.16, 0.6, 0); spin.add(ear);
  }
  const beak = kit.cone(0.05, 0.1, F.m(C.gold), 4); beak.rotation.x = Math.PI / 2 + 0.3; beak.position.set(0, 0.3, 0.27); spin.add(beak);
  return g;
}
class Familiar extends Mech {
  constructor(part, ctx) { super(part, ctx); this.isRealmSummon = true; this.life = 20; this.cd = 0.6; this.ang = Math.random() * 6; this.lv = +part.props?.level || 1; this.spin = this.object3D.getObjectByName('spin'); this.wl = this.object3D.getObjectByName('wl'); this.wr = this.object3D.getObjectByName('wr'); }
  step(dt, ctx) {
    const p = ctx.player; if ((this.life -= dt) <= 0 || !p) { this.burst('magic', this.pos.clone(), { count: 12, color: C.purpleLight }); try { ctx.despawn?.(this); } catch (e) {} return; }
    this.ang += dt * 1.6;
    const tx = p.pos.x + Math.sin(this.ang) * 1.6, tz = p.pos.z + Math.cos(this.ang) * 1.6, ty = p.pos.y + 1.8 + Math.sin(this.t * 3) * 0.2;
    const k = Math.min(1, dt * 5); this.pos.set(this.pos.x + (tx - this.pos.x) * k, this.pos.y + (ty - this.pos.y) * k, this.pos.z + (tz - this.pos.z) * k);
    const fl = Math.sin(this.t * 22) * 0.6; if (this.wl) this.wl.rotation.z = fl; if (this.wr) this.wr.rotation.z = -fl;
    let tgt = null, bd = 12 * 12;
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, 12, (e) => e.isEnemy && !e.dead && !e.dying && !e.isProjectile && !e.isRealmSheep) || []) { const d = e.pos.distanceToSquared(this.pos); if (d < bd) { bd = d; tgt = e; } }
    this.yaw = tgt ? Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z) : p.yaw;
    if (tgt && (this.cd -= dt) <= 0) {
      this.cd = Math.max(0.5, 1.3 - this.lv * 0.2);
      const from = V(this.pos.x, this.pos.y + 0.3, this.pos.z), dir = V(tgt.pos.x - from.x, tgt.pos.y + 0.6 - from.y, tgt.pos.z - from.z).normalize();
      ctx.combat?.fire(this.lv >= 2 ? 'realm_fireball' : 'realm_spark', { from, dir, owner: p }); this.sfx('zap', { volume: 0.4, pitch: 1.5 });
    }
    this.setPose(this.pos, this.yaw);
  }
}
export const familiar = { id: 'realm_familiar', category: 'enemies', label: 'Ember Owl Familiar', hidden: true, size: [0.7, 0.8, 0.7], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => owlMesh(kit), create: (part, ctx) => new Familiar(part, ctx) };

// ------------------------------------------------------------------ Sheep (polymorph target)
function sheepMesh(kit) {
  const F = R(kit); const r = F.rigBase(0.9); const I = r.inner;
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const p = kit.sphere(0.24, F.m(0xfaf6ee)); p.position.set(Math.sin(a) * 0.22, 0.28 + (i % 2) * 0.08, Math.cos(a) * 0.3 - 0.05); I.add(p); }
  const top = kit.sphere(0.3, F.m(0xfaf6ee)); top.position.set(0, 0.35, -0.05); I.add(top);
  const head = kit.blob(0.17, F.m(0x3b3340), undefined, 1, 1.1, 1.2); head.position.set(0, 0.42, 0.42); I.add(head);
  for (const s of [-1, 1]) { const ear = kit.blob(0.07, F.m(0x3b3340), undefined, 1.6, 0.6, 1); ear.position.set(s * 0.19, 0.66, 0.4); I.add(ear); const leg = kit.cyl(0.05, 0.05, 0.3, F.m(0x3b3340), 6); leg.position.set(s * 0.15, 0, 0.15); I.add(leg); const leg2 = kit.cyl(0.05, 0.05, 0.3, F.m(0x3b3340), 6); leg2.position.set(s * 0.15, 0, -0.25); I.add(leg2); }
  const e = F.eyes('button'); e.position.set(0, 0.58, 0.58); e.scale.setScalar(0.7); I.add(e);
  return r.root;
}
class Sheep extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.9 }); this.stompable = true; this.contactDamage = 0; this.life = 6; this.wt = 0; this.isRealmSheep = true; }
  think(dt, ctx) {
    if ((this.life -= dt) <= 0) { this.restore(ctx); return; }
    if ((this.wt -= dt) <= 0) { this.wt = 1 + Math.random() * 1.5; this.yaw += (Math.random() - 0.5) * 2.5; if (Math.random() < 0.3) this.sfx('ui', { pitch: 0.5 }); }
    if (this.ledgeAhead()) { this.yaw += Math.PI; }
    this.walk(1.2); if (this.body.grounded && Math.random() < dt * 0.8) { this.body.vel.y = 4; this.poke(0.2); }
  }
  restore(ctx) {
    if (this._restored) return; this._restored = true;
    const pr = this.part.props || {};
    if (pr.restore) { try { ctx.spawn?.(pr.restore, { pos: [this.pos.x, this.pos.y, this.pos.z], yawRad: pr.restoreYaw ?? this.yaw, props: pr.restoreProps || {} }); } catch (e) { console.error(e); } }
    this.fx('poof', this.center(), { count: 14 }); this.quietDeath = true; this.dead = true; try { ctx.despawn?.(this); } catch (e) {}
  }
  onHit(hit) { if (this.dead) return; this.die('launch', hit); }
}
export const sheep = { id: 'realm_sheep', category: 'enemies', label: 'Polymorphed Sheep', hidden: true, size: [0.9, 0.9, 1], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => sheepMesh(kit), create: (part, ctx) => new Sheep(part, ctx) };

// ------------------------------------------------------------------ Stone Wall (spell)
function wallMesh(kit) {
  const F = R(kit); const g = kit.group(); const v = kit.group(); v.name = 'vis'; g.add(v);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const b = kit.roundedBox(0.78, 0.62, 0.7, 0.08, F.m(r % 2 ? C.stone : C.parchment)); b.position.set(-0.8 + c * 0.8 + (r % 2 ? 0.1 : 0), r * 0.66, 0); v.add(b); }
  const rune = kit.box(0.5, 0.08, 0.05, glowMat(F, C.purple, 1)); rune.position.set(0, 1.0, 0.36); v.add(rune);
  return g;
}
class StoneWall extends Mech {
  constructor(part, ctx) { super(part, ctx); this.life = 10; this.vis = this.object3D.getObjectByName('vis'); if (this.vis) this.vis.scale.y = 0.05; }
  step(dt, ctx) {
    this.life -= dt;
    if (this.vis) this.vis.scale.y = this.life > 0.4 ? Math.min(1, this.vis.scale.y + dt * 5) : Math.max(0.02, this.life / 0.4);
    if (this.life <= 0) { this.burst('dust', this.world(0, 1, 0), { count: 14 }); this.burst('debris', this.world(0, 1, 0), { count: 8, color: C.stone }); try { ctx.despawn?.(this); } catch (e) {} }
  }
}
export const stoneWall = { id: 'realm_stone_wall', category: 'land', label: 'Stone Wall (spell)', hidden: true, size: [2.4, 2, 0.7], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => wallMesh(kit), colliders: () => [box(2.4, 2, 0.7)], create: (part, ctx) => new StoneWall(part, ctx) };

export const SUMMONS = [statusFx, familiar, sheep, stoneWall];
