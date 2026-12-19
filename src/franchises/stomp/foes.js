// stomp foes for the scale-shift play (Wave 4B): size-aware enemies, giant / tiny pairs.
//   Shrink Sniper     Corps marksman on a rooftop: a pink laser sight, then a shrink bolt that knocks the hero DOWN a size (20 s)
//   Rebuild Crew      tiny hard-hat builders that trot to the nearest broken toy building and put it back up (stop them!)
//   Bubblegum Blob    giant / tiny pair: the Big Blob only pops to a big or titan hero; popped, it splits into Bubblegum Bits
//   Grow Gnat         tiny buzzing pest; its sting makes the hero grow (a help or a curse: titans crack the street they stand on)
// Every random roll uses rand() (seeded per level); timing uses dt (deterministic).
import * as THREE from 'three';
import { rand } from '../../parts/enemies_base.js';
import { Unit, enemy, SPEED, PATROL, LOOT, yawOf, num } from './unit.js';
import { spawnPart } from '../../parts/mech_util.js';
import { C, S, ball, cylC, coneC, torusC, soldierMesh } from './models.js';
import { heroSize, shiftHeroSize, sizeRank } from './scale.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const eyesAt = (F, style, x, y, z, s = 1) => { const e = F.eyes(style); e.position.set(x, y, z); e.scale.setScalar(s); return e; };

// ============================================================ Shrink Sniper
class ShrinkSniper extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 1.1, hp: 2, points: 14, team: 'corps' }); this.cd = 1.5 + rand(); this.aimT = 0; this.sight = this.object3D.getObjectByName('sight'); }
  think(dt, ctx) {
    const d = this.toPlayer(_v); const R = num(this.props.range, 22); this.stopH(dt, 20);
    if (d > R) { this.aimT = 0; if (this.sight) this.sight.visible = false; return; }
    this.turnToPlayer(4, dt); this.cd -= dt;
    if (this.cd < 1.0) { this.aimT += dt; if (this.sight) { this.sight.visible = true; this.sight.scale.z = Math.min(d, R); } }
    if (this.cd <= 0) {
      this.cd = num(this.props.interval, 4); this.aimT = 0; if (this.sight) this.sight.visible = false;
      const p = this.plr(); if (!p) return;
      this.sfx('laser', { pitch: 1.6 }); this.fx('sparkle', this.center(), { count: 6, color: C.beamP });
      // a hitscan bolt that only lands if the hero has not moved out of the sight line (dodge by moving sideways)
      const dy = Math.abs(p.pos.y - this.pos.y); if (dy > 6) return;
      const lateral = Math.abs(Math.sin(this.yaw) * (p.pos.z - this.pos.z) - Math.cos(this.yaw) * (p.pos.x - this.pos.x));
      if (lateral < 0.9 + (p.radius || 0.4)) {
        const was = heroSize(p);
        if (was === 'tiny') { this.hurtPlayer(1, 1); return; }
        shiftHeroSize(ctx, -1, num(this.props.shrinkFor, 20)); this.fx('ring', p.pos.clone(), { size: 2, color: C.beamP });
        toast(ctx, 'Shrink bolt! Down a size');
      }
    }
  }
}
export const shrinkSniper = enemy('stomp_shrink_sniper', 'Shrink Sniper', 'Corps marksman: a pink laser sight, then a shrink bolt that knocks you DOWN a size for 20 s. Sidestep when the sight goes solid', [0.7, 1.2, 0.7],
  { tags: ['corps', 'sniper', 'shrink', 'scale', 'military'], props: { range: { type: 'number', label: 'Range (m)', default: 22, min: 6, max: 50, step: 1 }, interval: { type: 'number', label: 'Fire every (s)', default: 4, min: 1.5, max: 12, step: 0.5 }, shrinkFor: { type: 'number', label: 'Shrunk for (s)', default: 20, min: 3, max: 60, step: 1 }, loot: LOOT('stomp_grow_candy') } },
  (part, kit) => { const F = S(kit); const r = F.rigBase(1.1); const s = soldierMesh(kit, 1, C.purpleDark); r.inner.add(s);
    const gun = cylC(kit, 0.04, 0.05, 0.7, C.ink, 8); gun.rotation.x = Math.PI / 2; gun.position.set(0.12, 0.75, 0.35); r.inner.add(gun); const tip = ball(kit, 0.06, C.beamP, { emissive: C.beamP, emissiveIntensity: 1.2 }); tip.position.set(0.12, 0.75, 0.72); r.inner.add(tip);
    const sight = kit.group(); sight.name = 'sight'; sight.visible = false; sight.position.set(0.12, 0.75, 0.72); const beam = kit.box(0.03, 0.03, 1, kit.mat(C.beamP, { emissive: C.beamP, emissiveIntensity: 1.5, transparent: true, opacity: 0.6 })); beam.position.z = 0.5; beam.castShadow = false; sight.add(beam); r.inner.add(sight);
    return r.root; }, ShrinkSniper);

// ============================================================ Rebuild Crew
class RebuildCrew extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 0.25, height: 0.5, hp: 1, points: 5, speed: 2.4 }); this.job = null; this.workT = 0; this.scanT = rand(); this.ham = this.object3D.getObjectByName('hammer'); }
  think(dt, ctx) {
    if ((this.scanT -= dt) <= 0) { this.scanT = 0.6; if (!this.job || !this.job.broken) this.job = this.findJob(ctx); }
    const b = this.job;
    if (!b || !b.broken) { this.job = null; this.workT = 0; this.patrol(dt); return; }
    _w.set(b.home?.x ?? b.pos.x, this.pos.y, b.home?.z ?? b.pos.z); _v.subVectors(_w, this.pos); const d = Math.hypot(_v.x, _v.z);
    if (d > 1.2 + (b.hx?.() ?? 1)) { this.turnToward(yawOf(_v.x, _v.z), 8, dt); if (this.ledgeAhead(0.3)) this.stopH(dt, 30); else this.walk(this.speed); this.workT = 0; return; }
    this.stopH(dt, 30); this.turnToward(yawOf(_v.x, _v.z), 8, dt); this.workT += dt;
    if (this.workT % 0.5 < dt) { this.sfx('click', { pitch: 1.4 + rand() * 0.3, volume: 0.4 }); this.fx('sparkle', this.center(), { count: 2, color: C.hazard }); }
    if (this.workT > num(this.props.buildTime, 4)) { this.workT = 0; try { b._respawn?.(ctx); } catch (e) {} if (!b.broken) { this.sfx('checkpoint', { pitch: 1.5 }); this.job = null; } }
  }
  findJob(ctx) {
    let best = null, bd = num(this.props.sight, 16) ** 2;
    let list = []; try { list = ctx.world?.entitiesInRadius?.(this.pos, num(this.props.sight, 16), (e) => e?.isToyBuilding && e.broken) || []; } catch (e) {}
    for (const e of list) { const dd = (e.pos.x - this.pos.x) ** 2 + (e.pos.z - this.pos.z) ** 2; if (dd < bd) { bd = dd; best = e; } }
    return best;
  }
  animate() { if (this.ham) this.ham.rotation.x = this.workT > 0 ? Math.sin(this.workT * 14) * 0.9 : 0; }
}
export const rebuildCrew = enemy('stomp_rebuild_crew', 'Rebuild Crew', 'Tiny hard-hat builder: trots to the nearest broken toy building and hammers it back up in 4 s. Stop it, or your rampage score never stays down', [0.5, 0.6, 0.5],
  { tags: ['tiny', 'builder', 'city', 'rebuild', 'scale'], props: { patrol: PATROL, speed: SPEED(2.4), sight: { type: 'number', label: 'Sees ruins within (m)', default: 16, min: 4, max: 40, step: 1 }, buildTime: { type: 'number', label: 'Rebuild time (s)', default: 4, min: 1, max: 20, step: 0.5 } } },
  (part, kit) => { const F = S(kit); const r = F.rigBase(0.5); const body = kit.blob(0.16, C.orange, undefined, 1, 1.2, 1); body.position.y = 0.2; r.inner.add(body);
    const vest = kit.box(0.26, 0.04, 0.2, C.hazard); vest.position.y = 0.24; r.inner.add(vest); const head = ball(kit, 0.12, C.peach); head.position.y = 0.42; r.inner.add(head);
    const hat = kit.blob(0.13, C.hazard, undefined, 1.1, 0.6, 1.1); hat.position.y = 0.5; r.inner.add(hat); const brim = cylC(kit, 0.16, 0.16, 0.02, C.hazard, 12); brim.position.y = 0.47; r.inner.add(brim);
    r.inner.add(eyesAt(F, 'button', 0, 0.44, 0.1, 0.35));
    const ham = kit.group(); ham.name = 'hammer'; ham.position.set(0.18, 0.28, 0.05); const h1 = cylC(kit, 0.015, 0.015, 0.2, C.trunk, 5); h1.position.y = 0.1; ham.add(h1); const h2 = kit.box(0.1, 0.05, 0.05, C.steel); h2.position.y = 0.2; ham.add(h2); r.inner.add(ham);
    return r.root; }, RebuildCrew);

// ============================================================ Bubblegum Blob (giant) + Bubblegum Bit (tiny)
class BigBlob extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 1.1, height: 2, hp: 3, points: 40, speed: 1.2, heavy: true }); this.stompable = true; this.bob = 0; }
  immune(hit) {
    // gum is too springy for a toy-size hero: only a big / titan hero (or explosives) can pop it
    const p = this.plr(); const k = hit?.kind;
    if (k === 'explosion' || k === 'crush') return false;
    return !p || sizeRank(heroSize(p)) < 2;
  }
  onStomp(p) {
    if (sizeRank(heroSize(p)) < 2) { this.bouncePlayer(15); this.poke(-0.8); this.sfx('bounce', { pitch: 0.7 }); return true; } // a trampoline for small heroes
    return super.onStomp(p, this.ctx);
  }
  think(dt) { const d = this.toPlayer(_v); if (d < num(this.props.sight, 12)) this.chase(dt, this.speed, 1, 2); else this.patrol(dt, this.speed * 0.6); }
  onDefeat() {
    const n = Math.round(num(this.props.splits, 3));
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + rand(); spawnPart(this.ctx, 'stomp_gum_bit', _v.set(this.pos.x + Math.cos(a) * 1.2, this.pos.y + 0.6, this.pos.z + Math.sin(a) * 1.2), a, { pop: true, popHeight: 1.5 }); }
    this.sfx('pop', { pitch: 0.6 }); this.fx('confetti', this.center(), { count: 16, color: C.pink });
  }
  animate(dt) { this.bob += dt * 3; this.rig.spin.scale.set(1 + Math.sin(this.bob) * 0.05, 1 - Math.sin(this.bob) * 0.05, 1 + Math.sin(this.bob) * 0.05); }
}
class GumBit extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 0.25, height: 0.4, hp: 1, points: 4 }); this.hopT = 0.3 + rand() * 0.6; }
  think(dt) {
    const d = this.toPlayer(_v); if (!this.body.grounded) return; this.stopH(dt, 20);
    if ((this.hopT -= dt) <= 0 && d < 14) { this.hopT = 0.8; this.turnToPlayer(20, 1); this.walk(2.6); this.body.vel.y = 5; this.body.grounded = false; this.poke(0.6); this.sfx('squeak', { pitch: 1.6, volume: 0.3 }); }
  }
  onTouch(p) {
    // sticky: a tiny hero gets stuck for a moment instead of hurt
    if (heroSize(p) === 'tiny') { p._gumT = (p._gumT || 0) + 1; try { p.vel?.multiplyScalar?.(0.2); } catch (e) {} this.die('squash'); return; }
    return super.onTouch(p, this.ctx);
  }
}
function gumMesh(kit, F, rr) {
  const g = kit.group(); const b = kit.blob(rr, C.pink, { transparent: true, opacity: 0.92 }, 1, 0.85, 1); b.position.y = rr * 0.85; g.add(b);
  const hl = ball(kit, rr * 0.22, 0xffffff, { transparent: true, opacity: 0.6 }); hl.position.set(-rr * 0.35, rr * 1.35, rr * 0.45); g.add(hl);
  g.add(eyesAt(F, 'round', 0, rr * 1.05, rr * 0.88, rr * 1.2));
  const bub = ball(kit, rr * 0.35, 0xffd2e6, { transparent: true, opacity: 0.7 }); bub.position.set(0, rr * 0.7, rr * 1.05); g.add(bub);
  return g;
}
export const bigBlob = enemy('stomp_bubblegum_blob', 'Bubblegum Blob', 'GIANT of a giant / tiny pair: too springy for a toy-size hero (it bounces you sky-high, handy!); grow big to pop it. Popped, it splits into Bubblegum Bits', [2.4, 2, 2.4],
  { tier: 1, tags: ['giant', 'gum', 'pair', 'scale', 'splits', 'bouncy'], props: { patrol: PATROL, speed: SPEED(1.2), sight: { type: 'number', label: 'Sight (m)', default: 12, min: 4, max: 30, step: 1 }, splits: { type: 'number', label: 'Splits into', default: 3, min: 0, max: 6, step: 1 }, loot: LOOT('stomp_grow_candy') } },
  (part, kit) => { const F = S(kit); const r = F.rigBase(2); r.inner.add(gumMesh(kit, F, 1.1)); return r.root; }, BigBlob);
export const gumBit = enemy('stomp_gum_bit', 'Bubblegum Bit', 'TINY of the giant / tiny pair: a hopping blob of gum. Sticks a tiny hero in place for a moment instead of hurting them', [0.5, 0.45, 0.5],
  { tags: ['tiny', 'gum', 'pair', 'scale', 'hopper'] },
  (part, kit) => { const F = S(kit); const r = F.rigBase(0.45); r.inner.add(gumMesh(kit, F, 0.24)); return r.root; }, GumBit);

// ============================================================ Grow Gnat
class GrowGnat extends Unit {
  constructor(part, ctx) { super(part, ctx, { radius: 0.2, height: 0.3, hp: 1, gravity: 0, points: 6 }); this.noPhysics = true; this.a = rand() * 6; this.cd = 1 + rand(); this.wing = this.object3D.getObjectByName('wings'); }
  think(dt, ctx) {
    const p = this.plr(); this.a += dt * 2.2; this.cd -= dt;
    const near = p && p.pos.distanceTo(this.home) < num(this.props.range, 10);
    if (near && this.cd <= 0) { _w.set(p.pos.x, p.pos.y + 1, p.pos.z); this.flyTo(_w, dt, 6, 8);
      if (this.pos.distanceTo(_w) < 0.7) { this.cd = 3; shiftHeroSize(ctx, +1, num(this.props.growFor, 10)); this.sfx('zap', { pitch: 1.8, volume: 0.5 }); this.fx('sparkle', this.center(), { count: 8, color: C.beam }); toast(ctx, 'Gnat sting! Up a size'); }
    } else { _w.set(this.home.x + Math.cos(this.a) * 1.6, this.home.y + 1.2 + Math.sin(this.a * 1.7) * 0.4, this.home.z + Math.sin(this.a) * 1.6); this.flyTo(_w, dt, 3, 6); }
  }
  animate() { if (this.wing) this.wing.rotation.x = Math.sin(this.t * 60) * 0.5; }
}
export const growGnat = enemy('stomp_grow_gnat', 'Grow Gnat', 'Tiny buzzing pest: its sting makes you GROW a size for 10 s. A help (pop gum, crush crates) or a curse (too big for the tunnel)', [0.5, 0.4, 0.5],
  { tags: ['tiny', 'bug', 'flyer', 'grow', 'scale'], props: { range: { type: 'number', label: 'Guard radius (m)', default: 10, min: 3, max: 30, step: 1 }, growFor: { type: 'number', label: 'Grow for (s)', default: 10, min: 2, max: 40, step: 1 } } },
  (part, kit) => { const F = S(kit); const r = F.rigBase(0.3); const b = kit.blob(0.12, C.beam, undefined, 1, 0.9, 1.3); b.position.y = 0.15; r.inner.add(b);
    for (let i = 0; i < 2; i++) { const st = torusC(kit, 0.1 - i * 0.02, 0.015, C.ink, undefined, 10); st.position.set(0, 0.15, -0.05 - i * 0.06); r.inner.add(st); }
    const sting = coneC(kit, 0.03, 0.1, C.ink, 5); sting.rotation.x = -Math.PI / 2; sting.position.set(0, 0.15, -0.2); r.inner.add(sting);
    r.inner.add(eyesAt(F, 'angry', 0, 0.2, 0.13, 0.3));
    const w = kit.group(); w.name = 'wings'; w.position.y = 0.26; for (const sx of [-1, 1]) { const wm = kit.blob(0.1, 0xffffff, { transparent: true, opacity: 0.55 }, 1.4, 0.2, 0.7); wm.position.x = sx * 0.12; w.add(wm); } r.inner.add(w);
    return r.root; }, GrowGnat);

export const FOES = [shrinkSniper, rebuildCrew, bigBlob, gumBit, growGnat];
