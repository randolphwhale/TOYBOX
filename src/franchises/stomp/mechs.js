// stomp mechanisms. Signature: Rampage Gauge (city-wide destruction tally -> signal), Size Gate (only a big enough monster
// passes), Grow-Ray Pad (pumps the Rampage Meter), Monster Suit Locker (re-dispenses a suit), Unity Megabot Combine Dock
// (three Corps vehicles combine into a rideable super-robot). Plus lift bridge, siren tower, wrecking crane, lava vent,
// fire hydrant geyser, hazard spring, traffic lane, monorail and the Allegiance Gong (rivals turn on each other).
import * as THREE from 'three';
import { rand } from '../../parts/enemies_base.js';
import { Mech, num, bool, str, chan, spawnPart, liveSet, hurtPlayer } from '../../parts/mech_util.js';
import { box, cyl, sensor, sensorCyl } from '../../collision/shapes.js';
import { C, S, hazardStripes, tankMesh, jetMesh, truckMesh, robotRig, ball, cylC, coneC, at } from './models.js';
import { cityState, activeMonster, LEVELS, gainRampage } from './rampage.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const sig = (ctx, ch) => !!ctx.signals?.get?.(ch);
const setSig = (ctx, ch, on) => { try { ctx.signals?.set?.(ch, on); } catch (e) {} };
const CH = (d = 'A') => ({ type: 'text', label: 'Channel (A-H)', default: d });
const mech = (id, label, description, size, buildMesh, colliders, Cls, extra = {}) => ({
  id, category: 'contraptions', label, description, size, scaleMode: extra.scaleMode || 'none', tier: extra.tier ?? 0, tags: extra.tags || [], props: extra.props || {},
  buildMesh, colliders, create: (part, ctx) => new Cls(part, ctx),
});
const pd = (ctx, p, x, z, r) => p && Math.hypot(p.pos.x - x, p.pos.z - z) < r;

// ============================================================ 1. Rampage Gauge (signature)
class RampageGauge extends Mech {
  constructor(part, ctx) { super(part, ctx); this.need = Math.max(10, num(part, 'score', 200)); this.fill = this.object3D.getObjectByName('fill'); this.lamp = this.object3D.getObjectByName('lamp'); this.done = false; this.shown = 0; }
  step(dt, ctx) {
    const st = cityState(ctx); const k = Math.min(1, st.score / this.need); this.shown += (k - this.shown) * Math.min(1, dt * 4);
    if (this.fill) { this.fill.scale.y = Math.max(0.01, this.shown); }
    if (!this.done && k >= 1) { this.done = true; setSig(ctx, chan(this.part), true); this.burst('confetti', this.world(0, 4.5, 0), { count: 30 }); this.sfx('cheer'); toast(ctx, `Rampage Gauge maxed (${this.need})! Channel ${chan(this.part)} switched on`); }
    if (this.lamp) this.lamp.visible = this.done ? true : Math.sin(this.t * 6) > 0 && k > 0.75;
  }
}
export const rampageGauge = mech('stomp_rampage_gauge', 'Rampage Gauge', 'SIGNATURE: a giant thermometer of city-wide destruction. Wreck buildings / Corps units until it hits the target score, then it switches its channel on', [1.6, 5, 1],
  (part, kit) => { const g = kit.group(); const base = kit.roundedBox(1.6, 0.5, 1, 0.08, C.ink); g.add(base); const st = hazardStripes(kit, 1.62, 0.15, 1.02); st.position.y = 0.35; g.add(st);
    const tube = kit.cyl(0.42, 0.42, 3.8, kit.mat(C.white, { transparent: true, opacity: 0.45 }), 16); tube.position.y = 0.5; g.add(tube);
    const fill = kit.group(); fill.name = 'fill'; fill.position.y = 0.55; const fm = kit.cyl(0.34, 0.34, 3.7, C.beam, 14, { emissive: C.beam, emissiveIntensity: 0.6 }); fill.add(fm); g.add(fill);
    const bulb = ball(kit, 0.6, C.purple, { emissive: C.purple, emissiveIntensity: 0.5 }); bulb.position.y = 0.6; g.add(bulb);
    for (let i = 1; i < 5; i++) { const tk = kit.box(0.25, 0.06, 0.06, C.ink); tk.position.set(0.5, 0.5 + i * 0.75, 0); g.add(tk); }
    const top = kit.roundedBox(1.2, 0.4, 0.6, 0.1, C.hazard); top.position.y = 4.3; g.add(top); const lamp = ball(kit, 0.2, C.red, { emissive: C.red }); lamp.name = 'lamp'; lamp.position.y = 4.75; lamp.visible = false; g.add(lamp);
    return g; },
  () => [box(1.6, 0.5, 1), cyl(0.45, 4.3), cyl(0.6, 1.2), box(1.2, 0.4, 0.6, [0, 4.3, 0])], RampageGauge, { tags: ['rampage', 'gauge', 'signal', 'score', 'signature'], props: { score: { type: 'number', label: 'Target rampage score', default: 200, min: 10, max: 5000, step: 10 }, channel: CH('A') } });

// ============================================================ 2. Size Gate
class SizeGate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.need = Math.max(1, Math.min(4, num(part, 'level', 3) | 0)); this.bar = this.object3D.getObjectByName('bar'); this.open = 0; this.told = false; }
  step(dt, ctx) {
    const m = activeMonster(ctx); const near = m && m.pos.distanceTo(this.pos) < 12; const big = near && m.level + 1 >= this.need; const ch = str(this.part, 'channel', '');
    const want = big || (ch && sig(ctx, ch)) ? 1 : 0;
    if (want && this.open < 0.01) { this.sfx('door', { pitch: 0.6 }); }
    this.open += (want - this.open) * Math.min(1, dt * 3); this.setColEnabled(0, this.open < 0.5);
    if (this.bar) this.bar.position.y = 1 + this.open * 6;
    const p = this.player; if (!want && p && !this.told && p.pos.distanceTo(this.pos) < 5) { this.told = true; toast(ctx, `Size Gate: only a ${LEVELS[this.need - 1].label} monster (Rampage Lv${this.need}) can pass`); }
  }
}
export const sizeGate = mech('stomp_size_gate', 'Monster Size Gate', 'Giant hazard gate that lifts only for a big enough monster (set the Rampage level), or on a channel', [6, 8, 1],
  (part, kit) => { const g = kit.group(); for (const x of [-2.8, 2.8]) { const p = kit.roundedBox(0.6, 8, 0.9, 0.1, C.ink); p.position.x = x; g.add(p); const st = hazardStripes(kit, 0.62, 0.4, 0.92, 2); st.position.set(x, 7.4, 0); g.add(st); }
    const bar = kit.group(); bar.name = 'bar'; bar.position.y = 1; const b = hazardStripes(kit, 5, 1.2, 0.5, 10); bar.add(b);
    // Full-height sliding grille makes the closed monster-only barrier visible.
    for (let i=-2;i<=2;i++){const rail=kit.box(.14,7,.28,C.steel);rail.position.set(i,-1,0);bar.add(rail)}
    for (const y of [-1,2.7,5.8]){const cross=kit.box(5,.2,.35,C.ink);cross.position.y=y;bar.add(cross)}
     const sign = kit.roundedBox(1.6, 0.8, 0.1, 0.05, C.purple); sign.position.set(0, 0.2, 0.3); bar.add(sign); const claw = kit.box(0.8, 0.12, 0.05, C.beam, { emissive: C.beam }); claw.position.set(0, 0.6, 0.36); bar.add(claw); g.add(bar);
    return g; },
  () => [box(5, 7, 0.6, [0, 0, 0]), box(0.6, 8, 0.9, [-2.8, 0, 0]), box(0.6, 8, 0.9, [2.8, 0, 0])], SizeGate, { tier: 1, tags: ['gate', 'door', 'size', 'monster', 'rampage'], props: { level: { type: 'number', label: 'Needs Rampage level', default: 3, min: 1, max: 4, step: 1 }, channel: CH('') } });

// ============================================================ 3. Grow-Ray Pad
class GrowPad extends Mech {
  constructor(part, ctx) { super(part, ctx); this.charge = 1; this.dish = this.object3D.getObjectByName('dish'); this.beam = this.object3D.getObjectByName('beam'); }
  step(dt, ctx) {
    const m = activeMonster(ctx); const on = m && Math.hypot(m.pos.x - this.pos.x, m.pos.z - this.pos.z) < 2.6 + m.body.radius * 0.5 && this.charge > 0;
    if (on) { const a = Math.min(this.charge, dt * 0.25); this.charge -= a; m.feed(a * 120, this.pos); if (rand() < dt * 10) this.burst('magic', m.pos.clone().setY(m.pos.y + m.body.height * 0.5), { count: 2, color: C.beam }); if (this.charge <= 0) { toast(ctx, 'Grow-Ray drained: recharging'); this.sfx('empty'); } }
    else this.charge = Math.min(1, this.charge + dt * 0.04);
    if (this.dish) this.dish.rotation.y += dt * (on ? 6 : 0.5);
    if (this.beam) { this.beam.visible = !!on; this.beam.scale.set(1, m ? Math.max(1, m.body.height / 2) : 1, 1); }
  }
}
export const growPad = mech('stomp_grow_pad', 'Grow-Ray Pad', 'Mad-science pad: stand on it as a monster to pump your Rampage Meter (drains, then slowly recharges)', [5, 1, 5],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(2.5, 2.6, 0.4, C.ink, 24)); const ring = kit.cyl(2.2, 2.2, 0.05, C.beam, 24, { emissive: C.beam, emissiveIntensity: 0.6 }); ring.position.y = 0.4; g.add(ring); const inner = kit.cyl(1.9, 1.9, 0.06, C.purpleDark, 24); inner.position.y = 0.41; g.add(inner);
    const dish = kit.group(); dish.name = 'dish'; for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const arm = kit.cyl(0.08, 0.1, 1.3, C.steel, 6); arm.position.set(Math.cos(a) * 2.3, 0.4, Math.sin(a) * 2.3); dish.add(arm); const em = ball(kit, 0.18, C.beam, { emissive: C.beam }); em.position.set(Math.cos(a) * 2.3, 1.8, Math.sin(a) * 2.3); dish.add(em); } g.add(dish);
    const beam = kit.cyl(1.6, 1.8, 2, kit.mat(C.beam, { transparent: true, opacity: 0.25, emissive: C.beam, emissiveIntensity: 0.6 }), 18); beam.name = 'beam'; beam.position.y = 0.45; beam.visible = false; beam.castShadow = false; g.add(beam);
    g.userData.refs = { dish, beam }; return g; },
  () => [cyl(2.6, 0.4)], GrowPad, { tags: ['grow', 'rampage', 'pad', 'monster', 'powerup'] });

// ============================================================ 4. Monster Suit Locker
class SuitLocker extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.door = this.object3D.getObjectByName('door'); this.suit = null; }
  onHit() { this.dispense(); return true; }
  onContact(p, c) { if (c?.kind !== 'ground') this.dispense(); }
  dispense() {
    if (this.cd > 0) return; const s = this.suit; if (s && s.alive !== false && !s.dead) { if (s.pos.distanceTo(this.pos) < 6) return; }
    this.cd = 3; const type = str(this.part, 'suit', 'stomp_monster_suit');
    this.suit = spawnPart(this.ctx, type, this.world(0, 0.1, 2.6), this.yaw, {}); this.burst('poof', this.world(0, 1, 2.6), { count: 20 }); this.sfx('door'); toast(this.ctx, 'A fresh monster suit! Press {action} to zip in');
  }
  step(dt) { if (this.cd > 0) this.cd -= dt; if (this.door) this.door.rotation.y = this.cd > 1.5 ? -1.4 : this.door.rotation.y * 0.9; }
}
export const suitLocker = mech('stomp_suit_locker', 'Monster Suit Locker', 'Bump it (or hit it) to dispense a monster suit in front of it', [2, 3, 1.4],
  (part, kit) => { const g = kit.group(); g.add(kit.roundedBox(2, 3, 1.4, 0.12, C.purple)); const sign = kit.roundedBox(1.2, 0.5, 0.06, 0.05, C.hazard); sign.position.set(0, 2.3, 0.72); g.add(sign); const pawg = ball(kit, 0.18, C.green); pawg.position.set(0, 2.42, 0.78); pawg.scale.z = 0.4; g.add(pawg);
    const door = kit.group(); door.name = 'door'; door.position.set(-0.9, 0.2, 0.71); const dm = kit.roundedBox(1.8, 1.9, 0.08, 0.06, C.lilac); dm.position.x = 0.9; door.add(dm); const knob = ball(kit, 0.08, C.hazard); knob.position.set(1.6, 0.9, 0.06); door.add(knob); g.add(door); return g; },
  () => [box(2, 3, 1.4)], SuitLocker, { tags: ['monster', 'suit', 'dispenser', 'spawner'], props: { suit: { type: 'select', label: 'Suit', options: ['stomp_monster_suit', 'stomp_monster_suit_vexa'], default: 'stomp_monster_suit' } } });

// ============================================================ 5. Unity Megabot Combine Dock
class CombineDock extends Mech {
  constructor(part, ctx) { super(part, ctx); this.parts = ['cdTank', 'cdJet', 'cdTruck'].map((k) => this.object3D.getObjectByName(k)); this.home0 = this.parts.map((p) => p?.position.clone()); this.st = 'idle'; this.k = 0; this.bot = null; this.btn = this.object3D.getObjectByName('btn'); }
  trigger() { if (this.st !== 'idle') return; const b = this.bot; if (b && b.alive !== false) return; this.st = 'combine'; this.k = 0; this.sfx('thrust'); toast(this.ctx, 'UNITY MEGABOT, COMBINE!'); }
  onContact(p, c) { this.trigger(); }
  onHit() { this.trigger(); return true; }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', ''); if (ch && sig(ctx, ch)) this.trigger();
    const p = this.player; if (this.st === 'idle' && p && !p.mounted && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.2 && Math.abs(p.pos.y - this.pos.y - 0.3) < 0.8) this.trigger();
    if (this.st === 'combine') {
      this.k = Math.min(1, this.k + dt / 2.2); const e = this.k * this.k;
      this.parts.forEach((pt, i) => { if (!pt) return; const h = this.home0[i]; pt.position.set(h.x * (1 - e), h.y * (1 - e) + Math.sin(this.k * Math.PI) * 3 + e * (1 + i * 0.9), h.z * (1 - e)); pt.rotation.y = this.k * Math.PI * 4; });
      if (this.k >= 1) { this.parts.forEach((pt) => { if (pt) pt.visible = false; }); this.bot = spawnPart(ctx, 'stomp_unity_megabot', this.world(0, 0.4, 0), this.yaw, {}); this.burst('ring', this.world(0, 0.5, 0), { size: 4, color: C.hazard }); this.burst('confetti', this.world(0, 3, 0), { count: 30 }); this.sfx('clang', { pitch: 0.6 }); try { ctx.camera?.shake?.(0.4, 300); } catch (e) {} this.st = 'done'; }
    } else if (this.st === 'done') {
      const b = this.bot; if (!b || b.alive === false) { this.st = 'idle'; this.parts.forEach((pt, i) => { if (pt) { pt.visible = true; pt.position.copy(this.home0[i]); pt.rotation.y = 0; } }); }
    }
    if (this.btn) this.btn.position.y = this.st === 'idle' ? 0.32 + Math.sin(this.t * 4) * 0.03 : 0.22;
  }
}
export const combineDock = mech('stomp_combine_dock', 'Megabot Combine Dock', 'Defence Corps hangar pad: step on the big button and three vehicles COMBINE into the rideable Unity Megabot', [8, 1, 8],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(4, 4, 0.2, C.asphaltDark, 28)); const ring = hazardStripes(kit, 7.6, 0.03, 0.4, 20); ring.position.set(0, 0.2, 3.6); g.add(ring); const ring2 = ring.clone(); ring2.position.z = -3.6; g.add(ring2);
    const btn = kit.group(); btn.name = 'btn'; btn.position.y = 0.32; const bm = kit.cyl(0.6, 0.7, 0.2, C.red, 18); bm.position.y = -0.1; btn.add(bm); g.add(btn); const bb = kit.cyl(0.85, 0.85, 0.2, C.ink, 18); bb.position.y = 0.05; g.add(bb);
    const t = kit.group(); t.name = 'cdTank'; t.position.set(-2.6, 0.2, 1.6); t.add(tankMesh(kit, 0.9)); g.add(t);
    const j = kit.group(); j.name = 'cdJet'; j.position.set(2.6, 0.2, 1.6); j.add(jetMesh(kit, 0.9)); g.add(j);
    const tr = kit.group(); tr.name = 'cdTruck'; tr.position.set(0, 0.2, -2.6); tr.add(truckMesh(kit, 0.95, C.white)); g.add(tr);
    return g; },
  () => [cyl(4, 0.2)], CombineDock, { tier: 1, tags: ['robot', 'combine', 'mech', 'spawner', 'corps', 'vehicle'], props: { channel: CH('') } });

// ============================================================ 6. Lift Bridge (bridge showdown)
class LiftBridge extends Mech {
  constructor(part, ctx) { super(part, ctx); this.h = 0; this.rise = num(part, 'height', 4); }
  step(dt, ctx) {
    const ch = chan(this.part, 'channel', 'B'); const up = sig(ctx, ch) !== bool(this.part, 'invert', false);
    const tg = up ? this.rise : 0; const prev = this.h; this.h += Math.sign(tg - this.h) * Math.min(Math.abs(tg - this.h), dt * 1.5);
    if (prev !== this.h || this.t < 0.05) this.setPose(_v.set(this.home.x, this.home.y + this.h, this.home.z), this.yaw0);
    if (prev !== this.h && rand() < dt * 4) this.sfx('engine', { pitch: 0.5, volume: 0.3 });
  }
}
export const liftBridge = mech('stomp_lift_bridge', 'Lift Bridge Deck', 'Bridge deck that rises on its channel (lift it to block a road, or to reach the top)', [6, 0.6, 8],
  (part, kit) => { const g = kit.group(); g.add(kit.box(6, 0.6, 8, C.asphalt)); for (let i = 0; i < 4; i++) { const d = kit.box(0.15, 0.02, 1, C.hazard); d.position.set(0, 0.61, -3 + i * 2); g.add(d); } for (const x of [-2.9, 2.9]) { const r = hazardStripes(kit, 8, 0.3, 0.15, 14); r.rotation.y = Math.PI / 2; r.position.set(x, 0.6, 0); g.add(r); } return g; },
  () => [box(6, 0.6, 8), box(0.15, 0.3, 8, [-2.9, 0.6, 0]), box(0.15, 0.3, 8, [2.9, 0.6, 0])], LiftBridge, { tags: ['bridge', 'lift', 'platform', 'moving'], props: { channel: CH('B'), height: { type: 'number', label: 'Lift height', default: 4, min: 1, max: 12, step: 0.5 }, invert: { type: 'bool', label: 'Invert', default: false } } });

// ============================================================ 7. Siren Tower (spawns Corps units)
class SirenTower extends Mech {
  constructor(part, ctx) { super(part, ctx); this.hp = num(part, 'hp', 4); this.cd = 2; this.kids = []; this.dead = false; this.lamp = this.object3D.getObjectByName('siren'); this.breakable = true; }
  onHit(hit) { if (this.dead || !hit) return false; this.hp -= ['crush', 'explosion', 'star'].includes(hit.kind) ? 99 : (hit.damage ?? 1); this.sfx('clang'); this.burst('star', this.world(0, 3, 0), { count: 4 }); if (this.hp <= 0) { this.dead = true; this.object3D.visible = false; this.setCollidersEnabled(false); this.burst('debris', this.world(0, 2, 0), { count: 20, color: C.corps }); this.sfx('explode'); gainRampage(this.ctx, 30, this.pos); toast(this.ctx, 'Siren tower down: no more Corps reinforcements here'); } return true; }
  step(dt, ctx) {
    if (this.dead) return; const p = this.player; const R = num(this.part, 'range', 20);
    const alert = p && p.pos.distanceTo(this.pos) < R; if (this.lamp) { this.lamp.rotation.y += dt * (alert ? 10 : 1); }
    if (!alert) return; this.cd -= dt;
    this.kids = this.kids.filter((k) => k && !k.dead && k.alive !== false);
    if (this.cd <= 0 && this.kids.length < num(this.part, 'max', 3)) { this.cd = num(this.part, 'interval', 6); const type = activeMonster(ctx) ? (rand() < 0.5 ? 'stomp_corps_tank' : 'stomp_beam_truck') : 'stomp_corps_trooper'; const a = rand() * Math.PI * 2; const e = spawnPart(ctx, type, _v.set(this.pos.x + Math.cos(a) * 3, this.pos.y + 0.3, this.pos.z + Math.sin(a) * 3), a, {}); if (e) this.kids.push(e); this.sfx('whistle', { pitch: 0.7 }); this.burst('poof', _v.clone(), { count: 8 }); }
  }
}
export const sirenTower = mech('stomp_siren_tower', 'Corps Siren Tower', 'Whoop-whoop! Calls in Corps troopers (tanks and beam trucks if you are a monster). Smash it to stop the reinforcements', [1.4, 4, 1.4],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.6, 0.7, 0.4, C.olive, 12)); g.add(kit.cyl(0.18, 0.22, 3.4, C.steelDark, 8)); const st = hazardStripes(kit, 0.5, 0.3, 0.5, 2); st.position.y = 1.5; g.add(st);
    const siren = kit.group(); siren.name = 'siren'; siren.position.y = 3.4; const s1 = kit.cyl(0.35, 0.35, 0.4, C.red, 12, { emissive: C.red, emissiveIntensity: 0.6 }); siren.add(s1); for (const sx of [-1, 1]) { const horn = coneC(kit, 0.2, 0.5, C.steel, 10); horn.rotation.z = sx * Math.PI / 2; horn.position.set(sx * 0.5, 0.2, 0); siren.add(horn); } g.add(siren); return g; },
  () => [cyl(0.5, 3.8)], SirenTower, { tags: ['spawner', 'siren', 'corps', 'alarm', 'breakable'], props: { range: { type: 'number', label: 'Alert range', default: 20, min: 5, max: 60, step: 1 }, interval: { type: 'number', label: 'Spawn every (s)', default: 6, min: 2, max: 30, step: 1 }, max: { type: 'number', label: 'Max alive', default: 3, min: 1, max: 8, step: 1 }, hp: { type: 'number', label: 'HP', default: 4, min: 1, max: 20, step: 1 } } });

// ============================================================ 8. Wrecking Crane
class WreckingCrane extends Mech {
  constructor(part, ctx) { super(part, ctx); this.arm = this.object3D.getObjectByName('swing'); this.ball = this.object3D.getObjectByName('ball'); this.hitT = 0; this.hit = new Map(); }
  step(dt, ctx) {
    const sp = num(this.part, 'speed', 1); const a = Math.sin(this.t * sp) * 1.1; if (this.arm) this.arm.rotation.z = a;
    if (!this.ball) return; this.ball.getWorldPosition(_w); _w.y -= 0.8;
    const p = this.player; if (p && !p.mounted && p.pos.distanceTo(_w) < 1.5 && (this.hitT -= 0) <= 0) { if (hurtPlayer(ctx, _w.clone(), { n: 1, knockback: true })) this.hitT = 1; }
    if (this.hitT > 0) this.hitT -= dt;
    const t = ctx.time ?? this.t; for (const bk of liveSet(ctx, 'fun_breakables')) { if (!bk.solid?.() || (this.hit.get(bk) ?? -1) > t) continue; const dx = Math.max(0, Math.abs(bk.pos.x - _w.x) - bk.hx()), dz = Math.max(0, Math.abs(bk.pos.z - _w.z) - bk.hz()); if (Math.hypot(dx, dz) < 0.9 && _w.y > bk.pos.y - 0.5 && _w.y < bk.top() + 0.5) { this.hit.set(bk, t + 0.8); try { bk.onHit({ kind: 'crush', damage: 3, from: this }, ctx); } catch (e) {} } }
    for (const e of ctx.world?.entitiesInRadius?.(_w, 1.6, (e) => e.isEnemy && !e.dead && !e.dying) || []) { if ((this.hit.get(e) ?? -1) > t) continue; this.hit.set(e, t + 1); try { e.onHit?.({ kind: 'blunt', damage: 2, knock: 12, from: this, dir: _v.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).clone() }, ctx); } catch (err) {} }
  }
}
export const wreckingCrane = mech('stomp_wrecking_crane', 'Wrecking Crane', 'Construction crane swinging a wrecking ball: smashes buildings and foes in its path (and you!)', [2, 9, 2],
  (part, kit) => { const g = kit.group(); g.add(kit.box(1.6, 0.4, 1.6, C.ink)); const mast = kit.box(0.6, 8, 0.6, C.hazard); mast.position.y = 0.4; g.add(mast); for (let i = 0; i < 8; i++) { const x = kit.box(0.62, 0.06, 0.62, C.ink); x.position.y = 0.6 + i; x.rotation.y = 0.785; g.add(x); }
    const jib = kit.box(7, 0.4, 0.5, C.hazard); jib.position.set(2, 8.4, 0); g.add(jib); const cab = kit.roundedBox(1, 0.9, 1, 0.1, C.white); cab.position.set(0, 7.5, 0.6); g.add(cab);
    const swing = kit.group(); swing.name = 'swing'; swing.position.set(4.5, 8.4, 0); const cable = kit.cyl(0.04, 0.04, 4.5, C.ink, 5); cable.position.y = -4.5; swing.add(cable); const ball_ = ball(kit, 0.8, C.ink); ball_.name = 'ball'; ball_.position.y = -5.0; swing.add(ball_); g.add(swing);
    g.userData.refs = { swing }; g.userData.fitSolids = 'replace'; return g; },
  () => [box(1.6, 8.4, 1.6)], WreckingCrane, { tier: 1, tags: ['crane', 'wrecking', 'hazard', 'construction'], props: { speed: { type: 'number', label: 'Swing speed', default: 1, min: 0.2, max: 3, step: 0.1 } } });

// ============================================================ 9. Lava Vent
class LavaVent extends Mech {
  constructor(part, ctx) { super(part, ctx); this.col = this.object3D.getObjectByName('plume'); }
  step(dt, ctx) {
    const per = num(this.part, 'period', 4), ph = (this.t % per) / per; const on = ph > 0.65; const warn = ph > 0.45 && !on;
    if (this.col) { this.col.visible = on; this.col.scale.y = on ? 0.6 + Math.sin(this.t * 30) * 0.1 + 0.4 : 1; }
    if (warn && rand() < dt * 12) this.burst('smoke', this.world(0, 0.3, 0), { count: 1 });
    if (on && rand() < dt * 20) this.burst('ember', this.world((rand() - 0.5), 1 + rand() * 4, (rand() - 0.5)), { count: 1, color: C.lava });
    const p = this.player; if (on && p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.2 && p.pos.y < this.pos.y + 6 && p.pos.y > this.pos.y - 0.5) { const m = activeMonster(ctx); if (m) { m.body.vel.y = Math.max(m.body.vel.y, 16); m.body.grounded = false; } else { hurtPlayer(ctx, this.pos.clone(), { n: 1, knockback: false }); try { p.launch?.(new THREE.Vector3(0, 18, 0), { lockMs: 200 }); } catch (e) {} } }
  }
}
export const lavaVent = mech('stomp_lava_vent', 'Lava Vent', 'Volcano vent: smokes, then erupts a lava plume that launches anything above it (monsters ride it unharmed)', [2, 0.5, 2],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(1, 1.2, 0.4, C.rock, 12)); const l = kit.cyl(0.6, 0.6, 0.05, C.lava, 12, { emissive: C.lava }); l.position.y = 0.4; g.add(l); const plume = kit.cyl(0.6, 0.9, 6, kit.mat(C.lava, { emissive: C.lava, emissiveIntensity: 1, transparent: true, opacity: 0.85 }), 12); plume.name = 'plume'; plume.position.y = 0.4; plume.visible = false; plume.castShadow = false; g.add(plume); return g; },
  () => [cyl(1.2, 0.4)], LavaVent, { tags: ['lava', 'geyser', 'volcano', 'launch', 'hazard'], props: { period: { type: 'number', label: 'Cycle (s)', default: 4, min: 1.5, max: 20, step: 0.5 } } });

// ============================================================ 10. Fire Hydrant geyser
class Hydrant extends Mech {
  constructor(part, ctx) { super(part, ctx); this.spray = 0; this.jet = this.object3D.getObjectByName('jet'); this.cap = this.object3D.getObjectByName('cap'); }
  onHit() { this.pop(); return true; }
  onContact(p, c) { if (c?.kind === 'ground' || c?.kind === 'stomp') this.pop(); }
  pop() { if (this.spray > 0) return; this.spray = num(this.part, 'duration', 4); this.sfx('splash'); this.burst('splash', this.world(0, 1, 0), { count: 14, color: C.water }); }
  step(dt, ctx) {
    if (this.spray > 0) { this.spray -= dt; const p = this.player; const H = num(this.part, 'height', 6); if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 0.9 && p.pos.y < this.pos.y + H && p.pos.y > this.pos.y - 0.2) { if (p.vel) p.vel.y = Math.max(p.vel.y, 12); p.grounded = false; }
      if (rand() < dt * 25) this.burst('splash', this.world(0, 0.8 + rand() * H, 0), { count: 1, color: C.water }); }
    if (this.jet) { this.jet.visible = this.spray > 0; this.jet.scale.y = num(this.part, 'height', 6) / 6; }
    if (this.cap) this.cap.position.y = this.spray > 0 ? 1.2 + num(this.part, 'height', 6) : 0.85;
  }
}
export const hydrant = mech('stomp_fire_hydrant', 'Geyser Hydrant', 'Bonk or stomp the hydrant: it blasts a water geyser that floats you up high', [0.7, 1.1, 0.7],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.22, 0.26, 0.85, C.red, 12)); for (const sx of [-1, 1]) { const n = kit.cyl(0.08, 0.08, 0.2, C.red, 8); n.rotation.z = Math.PI / 2; n.position.set(sx * 0.28, 0.55, 0); g.add(n); } const cap = kit.group(); cap.name = 'cap'; cap.position.y = 0.85; const cm = kit.cone(0.24, 0.25, C.hazard, 12); cap.add(cm); g.add(cap);
    const jet = kit.cyl(0.35, 0.45, 6, kit.mat(C.water, { transparent: true, opacity: 0.55, emissive: 0x2a7fbf, emissiveIntensity: 0.3 }), 12); jet.name = 'jet'; jet.position.y = 0.85; jet.visible = false; jet.castShadow = false; g.add(jet); return g; },
  () => [cyl(0.28, 0.9)], Hydrant, { tags: ['hydrant', 'geyser', 'water', 'launch'], props: { height: { type: 'number', label: 'Geyser height', default: 6, min: 2, max: 16, step: 0.5 }, duration: { type: 'number', label: 'Spray (s)', default: 4, min: 1, max: 15, step: 0.5 } } });

// ============================================================ 11. Hazard Spring
class HazardSpring extends Mech {
  constructor(part, ctx) { super(part, ctx); this.top = this.object3D.getObjectByName('top'); this.k = 0; }
  onContact(p, c) { if (c?.kind === 'ground' || c?.kind === 'stomp') { try { p.bounce?.(num(this.part, 'power', 20), { spring: true }); } catch (e) {} this.k = 0.3; this.sfx('spring', { pitch: 0.8 }); } }
  step(dt) {
    if (this.k > 0) this.k -= dt; if (this.top) this.top.position.y = 0.5 + (this.k > 0 ? Math.sin((this.k / 0.3) * Math.PI) * 0.4 : 0);
    const m = activeMonster(this.ctx); if (m && m.body.grounded && Math.hypot(m.pos.x - this.pos.x, m.pos.z - this.pos.z) < 1.4 && Math.abs(m.pos.y - this.pos.y - 0.6) < 0.4) { m.body.vel.y = num(this.part, 'power', 20) * 0.9; m.body.grounded = false; this.k = 0.3; this.sfx('spring', { pitch: 0.5 }); }
  }
}
export const hazardSpring = mech('stomp_hazard_spring', 'Hazard Spring', 'Hazard-striped super spring: launches heroes and monsters alike', [1.8, 0.7, 1.8],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.9, 0.9, 0.2, C.ink, 16)); for (let i = 0; i < 3; i++) { const t = kit.torus(0.55, 0.06, C.steel); t.rotation.x = Math.PI / 2; t.position.y = 0.15 + i * 0.12; g.add(t); } const top = kit.group(); top.name = 'top'; top.position.y = 0.5; const st = hazardStripes(kit, 1.6, 0.12, 1.6, 8); top.add(st); g.add(top); return g; },
  () => [box(1.6, 0.62, 1.6)], HazardSpring, { tags: ['spring', 'bounce', 'launch', 'hazard'], props: { power: { type: 'number', label: 'Power', default: 20, min: 8, max: 40, step: 1 } } });

// ============================================================ 12. Traffic Lane (toy cars drive by)
class TrafficLane extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cars = []; for (let i = 0; i < 3; i++) { const c = this.object3D.getObjectByName('car' + i); if (c) this.cars.push({ o: c, z: -i * (this.len() / 3), alive: true, down: 0 }); } }
  len() { return num(this.part, 'length', 16); }
  step(dt, ctx) {
    const L = this.len(), sp = num(this.part, 'speed', 6); const m = activeMonster(ctx); const p = this.player;
    for (const c of this.cars) {
      if (!c.alive) { c.down -= dt; if (c.down <= 0) { c.alive = true; c.o.visible = true; c.z = -L / 2; } continue; }
      c.z += sp * dt; if (c.z > L / 2) c.z -= L; c.o.position.z = c.z;
      const w = this.world(0, 0.4, c.z);
      if (m && m.pos.distanceTo(w) < m.body.radius + 0.8) { c.alive = false; c.down = 4; c.o.visible = false; this.burst('debris', w, { count: 10, color: C.pink }); this.sfx('crumble', { pitch: 1.4 }); gainRampage(ctx, 8, w); continue; }
      if (p && !p.mounted && p.pos.distanceTo(w) < 0.9) hurtPlayer(ctx, w.clone(), { n: 1, knockback: true });
    }
  }
}
const LANE_C = [C.pink, C.sky, C.hazard];
export const trafficLane = mech('stomp_traffic_lane', 'Traffic Lane', 'Toy cars cruise along this lane (dodge them; monsters flatten them for Rampage points)', [3, 0.3, 16],
  (part, kit) => { const g = kit.group(); const L = num(part, 'length', 16); const lane = kit.box(3, 0.06, L, C.asphalt); lane.castShadow = false; g.add(lane); for (let i = 0; i < Math.floor(L / 2); i++) { const d = kit.box(0.12, 0.02, 0.8, C.white); d.position.set(1.4, 0.06, -L / 2 + 1 + i * 2); g.add(d); }
    for (let i = 0; i < 3; i++) { const c = kit.group(); c.name = 'car' + i; c.position.z = -i * (L / 3); const b = kit.roundedBox(0.8, 0.4, 1.2, 0.12, LANE_C[i]); b.position.y = 0.15; c.add(b); const cab = kit.roundedBox(0.65, 0.3, 0.6, 0.1, C.cream); cab.position.set(0, 0.5, -0.05); c.add(cab); for (const sx of [-1, 1]) for (const z of [-0.35, 0.35]) { const wh = cylC(kit, 0.14, 0.14, 0.1, C.ink, 8); wh.rotation.z = Math.PI / 2; wh.position.set(sx * 0.4, 0.14, z); c.add(wh); } g.add(c); }
    g.userData.refs = { car0:g.getObjectByName('car0'), car1:g.getObjectByName('car1'), car2:g.getObjectByName('car2') }; return g; },
  () => [], TrafficLane, { tags: ['traffic', 'cars', 'road', 'hazard', 'moving'], props: { length: { type: 'number', label: 'Length', default: 16, min: 6, max: 40, step: 1 }, speed: { type: 'number', label: 'Speed', default: 6, min: 1, max: 20, step: 0.5 } } });

// ============================================================ 13. Monorail car
class Monorail extends Mech {
  constructor(part, ctx) { super(part, ctx); this.d = 0; }
  step(dt) { const L = num(this.part, 'distance', 12), per = num(this.part, 'period', 8); const k = 0.5 - 0.5 * Math.cos((this.t / per) * Math.PI * 2); const nx = Math.sin(this.yaw0) * L * k, nz = Math.cos(this.yaw0) * L * k; this.setPose(_v.set(this.home.x + nx, this.home.y, this.home.z + nz), this.yaw0); }
}
export const monorail = mech('stomp_monorail', 'Monorail Car', 'Rounded pastel monorail car that shuttles back and forth (ride on the roof)', [2.4, 2, 4],
  (part, kit) => { const g = kit.group(); const b = kit.roundedBox(2.4, 1.7, 4, 0.5, C.white); b.position.y = 0.3; g.add(b); const st = kit.box(2.42, 0.3, 4.02, C.pink); st.position.y = 0.6; g.add(st); for (const sx of [-1, 1]) { const w = kit.box(0.04, 0.5, 3.2, C.glass); w.position.set(sx * 1.2, 1.1, 0); g.add(w); } const nose = kit.box(2, 0.5, 0.04, C.glass); nose.position.set(0, 1.1, 2.01); g.add(nose); const bogie = kit.box(0.8, 0.3, 3, C.steelDark); g.add(bogie); return g; },
  () => [box(2.4, 2, 4)], Monorail, { tier: 1, tags: ['monorail', 'platform', 'moving', 'train'], props: { distance: { type: 'number', label: 'Travel (m, forward)', default: 12, min: 2, max: 60, step: 1 }, period: { type: 'number', label: 'Round trip (s)', default: 8, min: 2, max: 40, step: 1 } } });

// ============================================================ 14. Allegiance Gong
class AllegianceGong extends Mech {
  constructor(part, ctx) { super(part, ctx); this.on = 0; this.disc = this.object3D.getObjectByName('disc'); }
  onHit() { this.ring(); return true; }
  onContact(p, c) { if (c?.kind !== 'ground') this.ring(); }
  ring() {
    if (this.on > 0) return; const T = num(this.part, 'duration', 25); this.on = T;
    try { this.ctx.teams?.setMode?.('teams'); } catch (e) {}
    toast(this.ctx, 'BONG! Monster Brawl: every team fights every other team!'); this.sfx('clang', { pitch: 0.4 }); this.burst('ring', this.world(0, 2, 0), { size: 12, color: C.purple });
    try { this.ctx.camera?.shake?.(0.3, 300); } catch (e) {}
  }
  step(dt) {
    if (this.disc) this.disc.rotation.z = this.on > 0 ? Math.sin(this.t * 25) * 0.15 * Math.min(1, this.on) : 0;
    if (this.on > 0) { this.on -= dt; if (this.on <= 0) { try { this.ctx.teams?.setMode?.('default'); } catch (e) {} toast(this.ctx, 'The brawl calms down'); } }
  }
}
export const allegianceGong = mech('stomp_allegiance_gong', 'Allegiance Gong', 'Monster-island gong: hit it and every team (Corps, moth, crab, slime, robots...) brawls with every other team for a while', [2.6, 3.4, 0.8],
  (part, kit) => { const g = kit.group(); for (const x of [-1.2, 1.2]) { const p = kit.cyl(0.12, 0.14, 3.2, C.red, 8); p.position.x = x; g.add(p); } const top = kit.roundedBox(2.8, 0.25, 0.3, 0.06, C.red); top.position.y = 3.1; g.add(top);
    const disc = kit.group(); disc.name = 'disc'; disc.position.y = 2.9; const d = cylC(kit, 0.95, 0.95, 0.1, C.gold, 24); d.rotation.x = Math.PI / 2; d.position.y = -1.1; disc.add(d); const sym = kit.box(0.5, 0.5, 0.02, C.purple); sym.rotation.z = Math.PI / 4; sym.position.set(0, -1.1, 0.06); disc.add(sym); g.add(disc); return g; },
  () => [box(2.6, 3.4, 0.4)], AllegianceGong, { tier: 1, tags: ['allegiance', 'teams', 'brawl', 'gong', 'monster'], props: { duration: { type: 'number', label: 'Brawl (s)', default: 25, min: 5, max: 120, step: 5 } } });

export const MECHS = [rampageGauge, sizeGate, growPad, suitLocker, combineDock, liftBridge, sirenTower, wreckingCrane, lavaVent, hydrant, hazardSpring, trafficLane, monorail, allegianceGong];
