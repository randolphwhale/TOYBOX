import { canopy, awningTop } from "./canopies.js";
// carni mechanisms. SIGNATURE (Wind-Up, see windup.js): Wind-Up Platform, Wind-Up Carousel (powers a belt channel while it
// spins), Music-Box Lift, Clockwork Drawbridge, Music-Box Gate, Wind-Up Porter automaton, Belt Pulley (routes winding
// along a channel), Key Keeper's Booth (limited winds), Jack-in-the-Box Spring, Human Cannonball, Wind-Up Trapeze, Cogwork
// Ferris Wheel. Plus High Striker, Tin Duck Gallery and Safety Net.
import * as THREE from 'three';
import { Mech, num, bool, str, spawnPart, despawn, toWorld, V3 } from '../../parts/mech_util.js';
import { box, cyl, sensorCyl } from '../../collision/shapes.js';
import { npcHub } from '../../systems/npc.js';
import { K, C, ball, cylC, coneC, torusC, windKey, windPips, bulb, bulbRow, stripeCyl, stripeCone, awning, carouselHorse, circusDrum, brassGear, bunting } from './models.js';
import { Winder, toast, sig, setSig, sfxAt, fxAt, setWindLimit, removePill, windState, windables, tellOnce } from './windup.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const DEG = Math.PI / 180;
const smooth = (t) => t * t * (3 - 2 * t);
const CH = (d = 'A', label = 'Channel') => ({ type: 'channel', label, default: d });
const NUM = (label, d, min, max, step = 1) => ({ type: 'number', label, default: d, min, max, step });
const BELT = { type: 'channel', label: 'Belt (wound while this channel is on; empty = none)', default: '' };
const PER = (d = 8) => NUM('Seconds per wind', d, 2, 30, 1);
const START = NUM('Starts wound (0-3)', 0, 0, 3, 1);
const mech = (id, label, description, size, extra, buildMesh, colliders, Cls) => ({
  id, category: extra.category || 'contraptions', label, description, size, scaleMode: extra.scaleMode || 'none', tier: extra.tier ?? 0,
  tags: ['carnival', ...(extra.tags || [])], props: extra.props || {}, buildMesh, colliders, create: Cls ? (part, ctx) => new Cls(part, ctx) : undefined, hidden: !!extra.hidden,
});
const named = (o, n) => { o.name = n; return o; };
// key + pips assembly (key sticks out toward -Z from (x,y,z) unless yaw given)
function keyAssembly(kit, x, y, z, s = 1, yaw = Math.PI, pipY = 0.55) {
  const g = kit.group(); g.position.set(x, y, z); g.rotation.y = yaw;
  const k = windKey(kit, s); g.add(k); const p = windPips(kit, s * 0.9); p.position.set(0, pipY * s, 0.15 * s); p.rotation.y = 0; g.add(p);
  const plate = K(kit).panel(0.3 * s, 0.3 * s, 0.06 * s, 'brass', 0.04); plate.position.set(0, -0.15 * s, -0.02); g.add(plate);
  return g;
}
const winder = (ent, o = {}) => new Winder(ent, { per: num(ent.part, 'per', o.per ?? 8), start: num(ent.part, 'start', 0), belt: str(ent.part, 'belt', ''), ...o });
class WindMech extends Mech {
  get hittable() { return true; }
  onHit(hit) { return this.w?.tryHit(hit) || false; }
  dispose() { this.w?.dispose(); }
}

// ============================================================ 1. Wind-Up Platform
class WindPlatform extends WindMech {
  constructor(part, ctx) {
    super(part, ctx); this.w = winder(this, { label: 'Wind platform', onBurst: () => this.burst2() });
    this.off = V3(num(part, 'dx', 0), num(part, 'dy', 0), num(part, 'dz', 6)); const c = Math.cos(this.yaw0), s = Math.sin(this.yaw0); this.offW = V3(this.off.x * c + this.off.z * s, this.off.y, -this.off.x * s + this.off.z * c);
    this.len = Math.max(0.5, this.off.length()); this.s = 0; this.dir = 1; this.speed = num(part, 'speed', 2.5); this.gearO = this.object3D.getObjectByName('pgear');
  }
  burst2() { if (this.standing({ hx: 1.6, hz: 1.6, top: 0.5 })) try { this.player.bounce(22); } catch (e) {} }
  step(dt) {
    this.w.step(dt); const r = this.w.rate;
    if (r > 0) { this.s += this.dir * r * this.speed * dt / this.len; if (this.s >= 1) { this.s = 1; this.dir = -1; } if (this.s <= 0) { this.s = 0; this.dir = 1; } }
    const k = smooth(this.s); _v.copy(this.home).addScaledVector(this.offW, k); this.setPose(_v, this.yaw0);
    if (this.gearO) this.gearO.rotation.z += dt * r * this.dir * 3;
    if (r > 1 && Math.random() < dt * 8) this.burst('smoke', this.world(0, 0.6, -1.4), { count: 1 });
  }
}
export const windPlatform = mech('carni_wind_platform', 'Wind-Up Platform', 'SIGNATURE: striped clockwork platform that glides between two points ONLY while wound (E at its key, hit it, or a belt). Overwound: double speed, then SPROING launches whoever stands on it', [3, 1.2, 3],
  { tags: ['windup', 'platform', 'moving', 'signature'], props: { dx: NUM('Travel X', 0, -20, 20, 0.5), dy: NUM('Travel Y', 0, -20, 20, 0.5), dz: NUM('Travel Z', 6, -20, 20, 0.5), speed: NUM('Speed', 2.5, 0.5, 10, 0.5), per: PER(8), start: START, belt: BELT } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const deck = F.panel(3, 0.4, 3, 'cream', 0.1); deck.position.y = 0.1; g.add(deck);
    for (let i = 0; i < 6; i++) { const s = kit.box(0.5, 0.02, 3.02, F.m('crimson')); s.position.set(-1.25 + i * 0.5, 0.5, 0); if (i % 2) g.add(s); }
    const rim = kit.box(3.1, 0.12, 3.1, F.m('brass')); g.add(rim); const br = bulbRow(kit, 2.6, 7, 'bulb', 'crimson', 0.06); br.position.set(0, 0.32, 1.55); g.add(br); const br2 = br.clone(); br2.position.z = -1.55; g.add(br2);
    const gr = named(brassGear(kit, 0.4, 0.12), 'pgear'); gr.position.set(1.3, -0.15, 0); gr.rotation.y = Math.PI / 2; g.add(gr);
    g.add(keyAssembly(kit, 0, 0.3, -1.55, 0.9)); return g; },
  () => [box(3, 0.5, 3)], WindPlatform);

// ============================================================ 2. Wind-Up Carousel (rideable spinner, powers a belt)
class WindCarousel extends WindMech {
  constructor(part, ctx) { super(part, ctx); this.w = winder(this, { per: num(part, 'per', 12), label: 'Wind carousel', keyAt: [0, 1.4, 0.7], onBurst: () => this.fling() }); this.ang = 0; this.spd = num(part, 'speed', 40) * DEG; this.horses = this.object3D.getObjectByName('horses'); this.out = str(part, 'beltOut', 'B'); this.was = false; this.beat = 0; }
  fling() { const p = this.player; if (!p) return; const l = this.playerLocal(); if (!l || Math.hypot(l.x, l.z) > 3.6 || l.y < -0.5 || l.y > 2) return; _v.set(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z).normalize(); try { p.launch(new THREE.Vector3(_v.x * 14, 15, _v.z * 14), { lockMs: 500 }); } catch (e) {} }
  step(dt, ctx) {
    this.w.step(dt); const r = this.w.rate; this.ang += this.spd * r * dt; this.setPose(this.home, this.yaw0 + this.ang);
    const on = r > 0; if (on !== this.was) { this.was = on; setSig(ctx, this.out, on); if (on) this.sfx('whistle', { pitch: 1.3 }); }
    if (this.horses) this.horses.children.forEach((h, i) => { h.position.y = 0.35 + Math.sin(this.ang * 3 + i * 1.6) * 0.35 * (on ? 1 : 0.2); });
    if (on && (this.beat -= dt * r) <= 0) { this.beat = 0.6; sfxAt(ctx, 'ui', this.pos.clone(), { pitch: [1, 1.26, 1.5, 1.26][Math.floor(this.ang * 2) & 3], volume: 0.35 }); }
  }
  dispose() { super.dispose(); }
}
export const windCarousel = mech('carni_wind_carousel', 'Wind-Up Carousel', 'SIGNATURE: ride the spinning carousel deck. Wind its central key; while it spins it powers a BELT channel (winds anything listening on that channel). Overwound: flings riders off with a SPROING', [8, 5, 8],
  { tier: 1, tags: ['windup', 'carousel', 'spinner', 'belt', 'signature', 'ride'], props: { speed: NUM('Spin (deg/s)', 40, 10, 120, 5), beltOut: CH('B', 'Belt out (on while spinning)'), per: PER(12), start: START, belt: BELT } },
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(circusDrum(kit, 3.6, 0.5, 'teal', 'bulb'));
    const col = stripeCyl(kit, 0.45, 0.45, 4, 8, 'crimson', 'cream', 2); col.position.y = 0.5; g.add(col); const colB = kit.cyl(0.47, 0.47, 0.1, F.m('brass'), 16); colB.position.y = 2.7; g.add(colB);
    const roof = stripeCone(kit, 4, 1.4, 12, 'crimson', 'cream'); roof.position.y = 4.4; g.add(roof); const rim = kit.cyl(4.05, 4.05, 0.3, F.m('brass'), 28); rim.position.y = 4.2; g.add(rim);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const b = bulb(kit, 0.09, i % 2 ? 'bulb' : 'crimson'); b.position.set(Math.sin(a) * 4.1, 4.25, Math.cos(a) * 4.1); g.add(b); }
    const fin = ball(kit, 0.22, F.m('gold')); fin.position.y = 5.9; g.add(fin);
    const horses = named(kit.group(), 'horses'); g.add(horses); const cols = ['cream', 'pink', 'mint', 'sky'];
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; const h = carouselHorse(kit, { color: cols[i], pole: false, s: 0.85, keyName: 'hkey' }); h.position.set(Math.sin(a) * 2.6, 0.35, Math.cos(a) * 2.6); h.rotation.y = a + Math.PI / 2; horses.add(h);
      const p = kit.cyl(0.04, 0.04, 3.7, F.m('brass'), 8); p.position.set(Math.sin(a) * 2.6, 0.5, Math.cos(a) * 2.6); g.add(p); }
    g.add(keyAssembly(kit, 0, 1.4, 0.48, 1, 0, 0.6)); return g; },
  () => [canopy(4,1.4,4.4), cyl(3.6, 0.5), cyl(0.48, 4.4, [0, 0.5, 0]), cyl(4, 0.3, [0, 4.2, 0])], WindCarousel);

// ============================================================ 3. Music-Box Lift
class WindLift extends WindMech {
  constructor(part, ctx) { super(part, ctx); this.w = winder(this, { per: num(part, 'per', 8), label: 'Wind lift', keyAt: [0, 0.8, -1.7] }); this.h = num(part, 'height', 6); this.y = 0; this.deck = this.object3D.getObjectByName('deck'); this.comb = this.object3D.getObjectByName('cyl'); }
  step(dt, ctx) {
    this.w.step(dt); const r = this.w.rate; const tgt = r > 0 ? this.h : 0; const sp = r > 0 ? 2 * r : 1.2;
    this.y += Math.sign(tgt - this.y) * Math.min(Math.abs(tgt - this.y), sp * dt);
    const c = this.handle(0); if (c) { c.desc.offset[1] = this.y; }
    if (this.deck) this.deck.position.y = this.y; if (this.comb) this.comb.rotation.x += dt * r * 4;
    if (r > 0 && Math.random() < dt * 3) sfxAt(ctx, 'ui', this.pos.clone(), { pitch: 1.5 + Math.floor(Math.random() * 4) * 0.25, volume: 0.25 });
  }
}
export const windLift = mech('carni_wind_lift', 'Music-Box Lift', 'Clockwork elevator: rises while wound (tinkling a tune), sinks back slowly when it runs down. Wind it at the base', [3, 7, 3.4],
  { tags: ['windup', 'elevator', 'lift', 'music'], props: { height: NUM('Lift height', 6, 1, 20, 0.5), per: PER(8), start: START, belt: BELT } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const H = num(part, 'height', 6); const base = F.panel(3, 0.3, 3.4, 'midnight', 0.06); g.add(base);
    for (const sx of [-1, 1]) { const rail = stripeCyl(kit, 0.12, 0.12, H + 1.4, 6, 'brass', 'crimson', 2); rail.position.set(sx * 1.45, 0.3, 0); g.add(rail); const top = ball(kit, 0.2, F.g('bulb')); top.position.set(sx * 1.45, H + 1.8, 0); g.add(top); }
    const deck = named(kit.group(), 'deck'); g.add(deck); const d = F.panel(2.8, 0.4, 2.8, 'cream', 0.08); deck.add(d); const tr = awning(kit, 2.8, 0.4, 'crimson', 'cream', 6); tr.position.set(0, 0.3, 1.2); tr.rotation.x = 0.4; deck.add(tr);
    const box_ = F.panel(1.4, 0.7, 0.6, 'wood', 0.06); box_.position.set(0, 0.3, -1.5); g.add(box_); const cylM = named(cylC(kit, 0.18, 0.18, 1.0, F.m('brass'), 12), 'cyl'); cylM.rotation.z = Math.PI / 2; cylM.position.set(0, 0.75, -1.5); g.add(cylM);
    g.add(keyAssembly(kit, 0, 0.7, -1.82, 0.9)); return g; },
  () => [box(2.8, 0.4, 2.8), box(3, 0.3, 3.4, [0, -0.01, 0], { oneWay: false }), box(1.4, 1, 0.6, [0, 0.3, -1.5])], WindLift);

// ============================================================ 4. Clockwork Drawbridge
class WindBridge extends WindMech {
  constructor(part, ctx) { super(part, ctx); this.w = winder(this, { per: num(part, 'per', 10), label: 'Wind bridge', keyAt: [0, 1.0, -0.9] }); this.ext = 0; this.segs = [0, 1, 2, 3].map((i) => {
      const segment = this.object3D.getObjectByName('seg' + i);
      if (segment) segment.visible = false;
      this.setColEnabled(i + 1, false);
      return segment;
    }); }
  step(dt) {
    this.w.step(dt); const r = this.w.rate; const was = this.ext; this.ext += (r > 0 ? 1.5 * r : -0.6) * dt; this.ext = Math.max(0, Math.min(1, this.ext));
    for (let i = 0; i < 4; i++) { const k = Math.max(0, Math.min(1, this.ext * 4 - i)); const s = this.segs[i]; if (s) { s.position.z = 0.6 + i * 1.5 * k + 0.75 * k; s.visible = k > 0.02; s.position.y = -0.5 * (1 - k); } this.setColEnabled(i + 1, k > 0.95); }
    if ((was < 0.99 && this.ext >= 0.99) || (was > 0.01 && this.ext <= 0.01)) this.sfx('clang', { pitch: 0.8 });
  }
}
export const windBridge = mech('carni_wind_bridge', 'Clockwork Drawbridge', 'Telescoping plank bridge (6 m toward +Z): slides out plank by plank while wound, slowly retracts when it runs down. Race across!', [3, 1.6, 7.6],
  { tags: ['windup', 'bridge', 'timed'], props: { per: PER(10), start: START, belt: BELT } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const b = F.panel(3, 1, 1.2, 'midnight', 0.08); g.add(b); const t = kit.box(3.05, 0.12, 1.25, F.m('brass')); t.position.y = 1; g.add(t);
    const gr = brassGear(kit, 0.45, 0.14); gr.position.set(1.55, 0.5, 0); gr.rotation.y = Math.PI / 2; g.add(gr);
    for (let i = 0; i < 4; i++) { const s = named(kit.group(), 'seg' + i); s.position.set(0, 0, 0.6); g.add(s); const pl = F.panel(2.6 - i * 0.1, 0.25, 1.5, i % 2 ? 'crimson' : 'cream', 0.05); pl.position.y = 0.85; s.add(pl); const br = bulbRow(kit, 2.2, 5, 'bulb', null, 0.05); br.position.set(0, 1.12, 0.7); s.add(br); }
    g.add(keyAssembly(kit, 0, 0.5, -0.62, 0.9)); return g; },
  () => { const L = [box(3, 1.1, 1.2)]; for (let i = 0; i < 4; i++) L.push(box(2.6, 0.25, 1.55, [0, 0.85, 1.35 + i * 1.5])); return L; }, WindBridge);

// ============================================================ 5. Music-Box Gate
class WindGate extends WindMech {
  constructor(part, ctx) { super(part, ctx); this.w = winder(this, { per: num(part, 'per', 8), label: 'Wind gate', keyAt: [-1.9, 1.2, -0.35] }); this.k = 0; this.bars = this.object3D.getObjectByName('bars'); this.out = str(part, 'channel', ''); this.was = false; }
  step(dt, ctx) {
    this.w.step(dt); const open = this.w.rate > 0 || sig(ctx, str(this.part, 'openOn', '')); this.k += ((open ? 1 : 0) - this.k) * Math.min(1, dt * 4);
    if (this.bars) this.bars.position.y = this.k * 3.1; this.setColEnabled(0, this.k < 0.6);
    if (open !== this.was) { this.was = open; setSig(ctx, this.out, open); this.sfx('door', { pitch: open ? 1.2 : 0.8 }); }
  }
}
export const windGate = mech('carni_wind_gate', 'Music-Box Gate', 'Barred fairground gate that stays open only while its key is wound (or while "Open on" is on). Sets its own channel while open', [4, 4.4, 1],
  { tags: ['windup', 'gate', 'door', 'timed'], props: { per: PER(8), start: START, belt: BELT, channel: { type: 'channel', label: 'Output channel (empty = none)', default: '' }, openOn: { type: 'channel', label: 'Also opens on (empty = none)', default: '' } } },
  (part, kit) => { const F = K(kit); const g = kit.group(); for (const sx of [-1, 1]) { const p = stripeCyl(kit, 0.25, 0.25, 4, 8, 'crimson', 'cream', 2); p.position.x = sx * 1.85; g.add(p); const t = ball(kit, 0.28, F.m('brass')); t.position.set(sx * 1.85, 4.2, 0); g.add(t); }
    const arch = torusC(kit, 1.85, 0.12, F.m('brass'), undefined, 24, Math.PI); arch.position.y = 3.6; g.add(arch); const ab = bulbRow(kit, 3.2, 9, 'bulb', 'crimson', 0.06); ab.position.y = 3.65; g.add(ab);
    const bars = named(kit.group(), 'bars'); g.add(bars); for (let i = 0; i < 7; i++) { const b = kit.cyl(0.06, 0.06, 3.3, F.m('iron'), 6); b.position.set(-1.35 + i * 0.45, 0.05, 0); bars.add(b); const tip = coneC(kit, 0.1, 0.25, F.m('brass'), 6); tip.position.set(-1.35 + i * 0.45, 3.45, 0); bars.add(tip); }
    for (const y of [0.8, 2.4]) { const cr = kit.box(3.2, 0.12, 0.1, F.m('brass')); cr.position.y = y; bars.add(cr); }
    g.add(keyAssembly(kit, -1.85, 1.2, -0.25, 0.9)); return g; },
  () => [box(3.4, 4, 0.4)], WindGate);

// ============================================================ 6. Wind-Up Porter (friendly automaton you can ride on)
class WindPorter extends WindMech {
  constructor(part, ctx) {
    super(part, ctx); this.w = winder(this, { per: num(part, 'per', 10), label: 'Wind porter', keyAt: [0, 1.5, -0.7], onBurst: () => this.pop() });
    this.dir = this.yaw; this.legs = [this.object3D.getObjectByName('legL'), this.object3D.getObjectByName('legR')]; this.arms = this.object3D.getObjectByName('arms'); this.bob = 0; this.turnCd = 0;
  }
  pop() { const ctx = this.ctx; for (const e of ctx.world?.entitiesInRadius?.(this.pos, 3.2, (x) => x.isEnemy && !x.dead) || []) { _v.set(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z).normalize(); try { e.onHit?.({ kind: 'crush', damage: 3, knock: 12, from: ctx.player, dir: _v.clone() }, ctx); } catch (err) {} }
    try { ctx.combat?.meleeArc?.(this.pos, this.yaw, { range: 3, arcDeg: 360, hit: { kind: 'crush', damage: 3 }, owner: ctx.player, statics: true, staticKind: 'crush' }); } catch (e) {} }
  step(dt, ctx) {
    this.w.step(dt); const r = this.w.rate; if (this.turnCd > 0) this.turnCd -= dt;
    if (r > 0) {
      const sp = num(this.part, 'speed', 2) * r; const fx = Math.sin(this.dir), fz = Math.cos(this.dir);
      const ax = this.pos.x + fx * 0.9, az = this.pos.z + fz * 0.9; const g = ctx.world?.groundAt?.(ax, az, this.pos.y + 0.6, 1.2, { ignore: this });
      const wall = ctx.world?.groundAt?.(ax, az, this.pos.y + 2.5, 1.85, { ignore: this });
      if ((!g || (wall && wall.y > this.pos.y + 0.6)) && this.turnCd <= 0) { this.dir += Math.PI; this.turnCd = 0.5; this.sfx('clang', { pitch: 1.4 }); }
      else if (g) { _v.set(this.pos.x + fx * sp * dt, g.y > this.pos.y - 0.6 ? this.pos.y + (g.y - this.pos.y) * Math.min(1, dt * 10) : this.pos.y, this.pos.z + fz * sp * dt); this.setPose(_v, this.yaw + (((this.dir - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 6)) }
      this.bob += dt * sp * 3;
      for (const e of ctx.world?.entitiesInRadius?.(_w.set(this.pos.x + fx * 0.8, this.pos.y + 0.8, this.pos.z + fz * 0.8), 0.9, (x) => x.isEnemy && !x.dead && !x.dying) || []) { try { e.onHit?.({ kind: 'blunt', damage: 1, knock: 8, from: ctx.player, dir: _w.set(fx, 0, fz).clone() }, ctx); } catch (err) {} }
    }
    const sw = Math.sin(this.bob) * (r > 0 ? 0.5 : 0); if (this.legs[0]) this.legs[0].rotation.x = sw; if (this.legs[1]) this.legs[1].rotation.x = -sw; if (this.arms) this.arms.rotation.x = r > 0 ? -0.3 + Math.sin(this.bob * 2) * 0.1 : 0.3;
  }
}
export const windPorter = mech('carni_wind_porter', 'Wind-Up Porter', 'Friendly clockwork porter: wind it and it marches forward (turning at walls and ledges), shoving foes aside. Hop on its flat cap to ride! Overwound: marches double-time, then SPROINGs and flattens everything around it', [1.6, 2.1, 1.6],
  { tags: ['windup', 'automaton', 'friendly', 'robot', 'platform', 'signature'], props: { speed: NUM('Walk speed', 2, 0.5, 6, 0.5), per: PER(10), start: START, belt: BELT } },
  (part, kit) => { const F = K(kit); const g = kit.group(); for (const [n, x] of [['legL', -0.3], ['legR', 0.3]]) { const L = named(kit.group(), n); L.position.set(x, 0.7, 0); const lm = kit.cyl(0.14, 0.16, 0.7, F.m('brass'), 10); lm.position.y = -0.7; L.add(lm); const foot = F.panel(0.34, 0.14, 0.5, 'ink', 0.05); foot.position.set(0, -0.72, 0.08); L.add(foot); g.add(L); }
    const body = kit.cyl(0.55, 0.62, 0.95, F.m('crimson'), 18); body.position.y = 0.65; g.add(body); for (const y of [0.7, 1.5]) { const b = kit.cyl(0.64, 0.64, 0.08, F.m('brass'), 18); b.position.y = y; g.add(b); }
    for (let i = 0; i < 3; i++) { const btn = ball(kit, 0.06, F.m('bulb')); btn.position.set(0, 0.85 + i * 0.2, 0.56); g.add(btn); }
    const head = kit.cyl(0.42, 0.45, 0.45, F.m('cream'), 16); head.position.y = 1.6; g.add(head); const e = F.eyes('round'); e.scale.setScalar(0.9); e.position.set(0, 1.85, 0.4); g.add(e); const m = kit.box(0.24, 0.04, 0.04, F.m('crimson')); m.position.set(0, 1.7, 0.43); g.add(m);
    const cap = F.panel(1.3, 0.12, 1.3, 'teal', 0.05); cap.position.y = 2.0; g.add(cap); const cb = bulbRow(kit, 1.1, 5, 'bulb', null, 0.05); cb.position.set(0, 2.14, 0.6); g.add(cb);
    const arms = named(kit.group(), 'arms'); arms.position.y = 1.35; g.add(arms); for (const sx of [-1, 1]) { const a = kit.cyl(0.08, 0.08, 0.6, F.m('brass'), 8); a.rotation.x = -Math.PI / 2 + 0.3; a.position.set(sx * 0.66, -0.25, 0); arms.add(a); const h = ball(kit, 0.13, F.m('white')); h.position.set(sx * 0.66, -0.2, 0.55); arms.add(h); }
    g.add(keyAssembly(kit, 0, 1.15, -0.62, 1)); return g; },
  () => [box(1.3, 0.25, 1.3, [0, 1.9, 0]), cyl(0.6, 1.9)], WindPorter);

// ============================================================ 7. Belt Pulley (routes winding along a channel)
const poseTeeth = (teeth, ph) => teeth.children.forEach((t, i) => { const u = ((i / teeth.children.length) + ph * 0.08) % 1; const L = 3.2; const per = L * 2 + Math.PI * 0.7; let d = u * per; if (d < L) t.position.set(-1.6 + d, 1.85, 0.2); else if (d < L + Math.PI * 0.35) { const a = (d - L) / 0.35; t.position.set(1.6 + Math.sin(a) * 0.35, 1.5 + Math.cos(a) * 0.35, 0.2); } else if (d < L * 2 + Math.PI * 0.35) t.position.set(1.6 - (d - L - Math.PI * 0.35), 1.15, 0.2); else { const a = (d - L * 2 - Math.PI * 0.35) / 0.35; t.position.set(-1.6 - Math.sin(a) * 0.35, 1.5 - Math.cos(a) * 0.35, 0.2); } });
class BeltPulley extends WindMech {
  constructor(part, ctx) { super(part, ctx); this.w = winder(this, { per: num(part, 'per', 8), label: 'Wind pulley', keyAt: [0, 1.1, -0.5] }); this.wheels = [this.object3D.getObjectByName('wA'), this.object3D.getObjectByName('wB')]; this.teeth = this.object3D.getObjectByName('teeth'); this.was = false; this.ph = 0; }
  step(dt, ctx) {
    this.w.step(dt); const input = str(this.part, 'input', 'B'); const on = sig(ctx, input) || this.w.rate > 0; const out = str(this.part, 'output', 'C');
    if (on !== this.was) { this.was = on; setSig(ctx, out, on); if (on) this.sfx('switch', { pitch: 0.7 }); }
    const R = num(this.part, 'radius', 0); if (on && R > 0) for (const w of windables(ctx)) { if (w === this.w || w.ent.alive === false) continue; if (w.keyPos(_v).distanceTo(this.pos) <= R) w.beltFeed(dt); }
    const sp = on ? 4 : 0; this.ph += sp * dt; for (const wh of this.wheels) if (wh) wh.rotation.z = -this.ph;
    if (this.teeth) poseTeeth(this.teeth, this.ph);
  }
}
export const beltPulley = mech('carni_belt_pulley', 'Belt Pulley', 'Routes winding: while its INPUT channel is on (a spinning carousel sets one) or its own key is wound, it turns its belt, switches its OUTPUT channel on (wire it to other keys\' "Belt"), and keeps every key within Radius topped up', [4, 2.4, 1],
  { tags: ['windup', 'belt', 'relay', 'logic', 'signature'], props: { input: CH('B', 'Input channel'), output: CH('C', 'Output channel'), radius: NUM('Wind keys within (m, 0 = off)', 6, 0, 30, 1), per: PER(8), start: START } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const base = F.panel(4, 0.3, 1, 'midnight', 0.06); g.add(base);
    for (const [n, x] of [['wA', -1.6], ['wB', 1.6]]) { const post = kit.box(0.2, 1.3, 0.2, F.m('wood')); post.position.set(x, 0.3, -0.1); g.add(post); const w = named(brassGear(kit, 0.42, 0.16, 10), n); w.position.set(x, 1.5, 0.1); g.add(w); }
    const tt = named(kit.group(), 'teeth'); g.add(tt); for (let i = 0; i < 18; i++) { const t = kit.box(0.2, 0.08, 0.14, F.m(i % 2 ? 'crimson' : 'cream')); tt.add(t); } poseTeeth(tt, 0); /* belt shown in the editor too (was a stacked lump at the origin) */
    const sign = F.panel(1.4, 0.4, 0.06, 'cream', 0.04); sign.position.set(0, 0.35, 0.5); g.add(sign); const arrow = coneC(kit, 0.12, 0.3, F.m('crimson'), 3); arrow.rotation.z = -Math.PI / 2; arrow.position.set(0.4, 0.55, 0.54); g.add(arrow);
    g.add(keyAssembly(kit, 0, 0.6, -0.5, 0.8)); g.userData.refs = { tt, wA:g.getObjectByName('wA'), wB:g.getObjectByName('wB') }; return g; },
  () => [box(4,.3,1), box(1.4,.4,.06,[0,.35,.5]), ...[-1.6,1.6].map(x=>box(.2,1.3,.2,[x,.3,-.1]))], BeltPulley);

// ============================================================ 8. Key Keeper's Booth (limited winds)
class KeyKeeper extends Mech {
  constructor(part, ctx) { super(part, ctx); this.n = Math.round(num(part, 'winds', 6)); this.inited = false; this.cd = 0; this.proxy = { pos: this.pos.clone().setY(this.pos.y + 1.2), alive: true, talkRange: 2.4, bubbleY: 1.6, bubble: '', interact: () => this.talk() }; this.lamp = this.object3D.getObjectByName('klamp'); }
  talk() { const s = windState(this.ctx); if (s.limit == null) return; if (s.left <= 0 && this.cd <= 0 && bool(this.part, 'refill', true)) { s.left = 1; setWindLimit(this.ctx, s.limit); s.left = 1; this.cd = 20; toast(this.ctx, 'Key Keeper: "Here, one spare wind. Spend it wisely!"'); this.sfx('coin'); return; } toast(this.ctx, `Key Keeper: "You have ${s.left} wind${s.left === 1 ? '' : 's'} left. Choose which key gets them!"`); this.sfx('ui', { pitch: 1.3 }); }
  step(dt, ctx) {
    if (!this.inited) { this.inited = true; setWindLimit(ctx, this.n); tellOnce(ctx, 'budget', `The Key Keeper allows you ${this.n} winds. Choose carefully!`); }
    if (this.cd > 0) this.cd -= dt;
    try { const h = npcHub(ctx); if (h !== this._hub) { this._hub?.remove?.(this.proxy); h.add(this.proxy); this._hub = h; } h.tick(dt); this.proxy.bubble = h.near === this.proxy && !h.panel ? '[E] Ask the Key Keeper' : ''; } catch (e) {}
    if (this.lamp) this.lamp.visible = Math.floor(this.t * 2) % 2 === 0;
  }
  dispose() { try { this._hub?.remove?.(this.proxy); } catch (e) {} removePill(this.ctx); }
}
export const keyKeeper = mech('carni_key_keeper', 'Key Keeper\'s Booth', 'PUZZLE: limits the whole level to a number of hand/hit winds (shown on the HUD). Spare Springs add more; talk to the booth when you run dry for one pity wind', [2.4, 3.4, 2],
  { tags: ['windup', 'puzzle', 'budget', 'booth', 'signature'], props: { winds: NUM('Winds allowed', 6, 0, 50, 1), refill: { type: 'bool', label: 'Pity wind when empty (every 20 s)', default: true } } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const b = F.panel(2.2, 2, 1.8, 'teal', 0.1); g.add(b); const counter = F.panel(2.4, 0.2, 0.6, 'brass', 0.05); counter.position.set(0, 1.05, 0.9); g.add(counter);
    const win = kit.box(1.4, 0.8, 0.05, F.m('midnight')); win.position.set(0, 1.25, 0.91); g.add(win); const roof = awning(kit, 2.6, 1.0, 'crimson', 'cream'); roof.position.set(0, 2.1, 0.1); g.add(roof); const top = F.panel(2.3, 0.6, 1.9, 'crimson', 0.1); top.position.y = 2.0; g.add(top);
    const k = windKey(kit, 1.6, 'gold'); k.rotation.x = -Math.PI / 2; k.position.set(0, 2.6, 0); g.add(k); const sign = F.panel(1.5, 0.35, 0.06, 'cream', 0.04); sign.position.set(0, 2.15, 0.98); g.add(sign);
    for (let i = 0; i < 3; i++) { const kk = windKey(kit, 0.4); kk.rotation.x = Math.PI / 2; kk.position.set(-0.45 + i * 0.45, 1.5, 0.95); g.add(kk); }
    const l = named(bulb(kit, 0.12, 'bulb'), 'klamp'); l.position.set(0, 3.25, 0); g.add(l); return g; },
  () => [box(2.2, 2.6, 1.8)], KeyKeeper);

// ============================================================ 9. Jack-in-the-Box Spring
class JackSpring extends WindMech {
  constructor(part, ctx) { super(part, ctx); this.w = winder(this, { per: num(part, 'per', 12), label: 'Wind spring', keyAt: [0.85, 0.6, 0], start: num(part, 'start', 0) }); this.cd = 0; this.pop = 0; this.jack = this.object3D.getObjectByName('jack'); this.lid = this.object3D.getObjectByName('lid'); }
  fire() { if (this.cd > 0 || !this.player) return; this.cd = 0.4; const r = this.w.rate; const v = num(this.part, 'power', 18) + (r === 1 ? 8 : r === 2 ? 16 : 0); try { this.player.bounce(v); } catch (e) {} this.pop = 1; this.sfx('spring', { pitch: 1.3 - r * 0.2 }); this.burst('confetti', this.world(0, 1.4, 0), { count: 8 + r * 8 }); }
  onContact(p, c) { if (c?.kind === 'ground' || c?.kind === 'stomp') this.fire(); }
  step(dt) { this.w.step(dt); if (this.cd > 0) this.cd -= dt; if (this.standing({ hx: 0.7, hz: 0.7, top: 1.1 })) this.fire(); this.pop = Math.max(0, this.pop - dt * 1.4);
    const k = Math.sin(Math.min(1, this.pop) * Math.PI); if (this.jack) { this.jack.position.y = 0.5 + k * 1.6; this.jack.rotation.y += dt * (this.w.rate * 2); } if (this.lid) this.lid.rotation.x = -k * 1.8; }
}
export const jackSpring = mech('carni_jack_spring', 'Jack-in-the-Box Spring', 'Bounce pad: the jester pops up under your feet. Wind the side crank for a much higher bounce (overwound = huge!)', [1.8, 1.2, 1.8],
  { tags: ['windup', 'spring', 'bounce', 'jester'], props: { power: NUM('Base bounce', 18, 8, 34, 1), per: PER(12), start: START, belt: BELT } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const b = F.panel(1.5, 1.05, 1.5, 'crimson', 0.08); g.add(b); for (const sx of [-1, 1]) { const st = kit.box(0.2, 1.06, 1.52, F.m('bulb')); st.position.x = sx * 0.4; g.add(st); }
    const star = kit.star(0.3, 0.04, F.m('cream')); star.position.set(0, 0.35, 0.76); g.add(star);
    const jack = named(kit.group(), 'jack'); jack.position.y = 0.5; g.add(jack); const spr = kit.cyl(0.25, 0.25, 0.5, F.m('brass'), 10); spr.position.y = -0.4; jack.add(spr); const hd = ball(kit, 0.32, F.m('cream')); hd.position.y = 0.32; jack.add(hd); const ht = stripeCone(kit, 0.28, 0.45, 6, 'teal', 'bulb'); ht.position.y = 0.55; ht.rotation.z = 0.3; jack.add(ht); const ns = ball(kit, 0.07, F.m('red')); ns.position.set(0, 0.32, 0.3); jack.add(ns); const e = F.eyes('round'); e.scale.setScalar(0.65); e.position.set(0, 0.42, 0.25); jack.add(e);
    const lid = named(kit.group(), 'lid'); lid.position.set(0, 1.05, -0.75); g.add(lid); const lm = F.panel(1.55, 0.1, 1.55, 'teal', 0.04); lm.position.z = 0.75; lid.add(lm);
    g.add(keyAssembly(kit, 0.76, 0.55, 0, 0.8, Math.PI / 2)); return g; },
  () => [box(1.5, 1.05, 1.5)], JackSpring);

// ============================================================ 10. Human Cannonball
class HumanCannon extends WindMech {
  constructor(part, ctx) { super(part, ctx); this.w = winder(this, { per: num(part, 'per', 20), label: 'Wind fuse', keyAt: [0, 0.9, -1.25], start: num(part, 'start', 1) }); this.state = 'idle'; this.timer = 0; this.armed = true; this.barrel = this.object3D.getObjectByName('barrel'); this.pitch = Math.max(10, Math.min(80, num(part, 'pitch', 45))) * DEG; this.recoil = 0; this.mountable = false; }
  step(dt, ctx) {
    this.w.step(dt); const p = this.player; const l = this.playerLocal();
    if (p && l) { const d = Math.hypot(l.x, l.z - 0.2); const near = d < 1.1 && l.y > 0.4 && l.y < 2.8; if (!near && d > 2.2) this.armed = true;
      if (this.state === 'idle' && this.armed && near && (p.vel?.y ?? 0) <= 0.5 && !p.mounted) { if (this.w.rate <= 0) { if ((this._tell = (this._tell ?? 0) - dt) <= 0) { this._tell = 3; toast(ctx, 'The cannon\'s clockwork fuse is run down: wind its key!'); } } else { this.state = 'charge'; this.timer = 0; this.armed = false; this.sfx('pound', { pitch: 1.4 }); if (p.object3D) p.object3D.visible = false; } } }
    if (this.state === 'charge') { this.timer += dt; if (p) { p.pos.copy(this.world(0, 1.4, 0)); p.vel?.set?.(0, 0, 0); } if (this.barrel) this.barrel.scale.set(1 + this.timer * 0.15, 1, 1 + this.timer * 0.15); if (Math.floor(this.timer * 8) !== Math.floor((this.timer - dt) * 8)) this.sfx('switch', { pitch: 1 + this.timer }); if (this.timer > 0.8 || !p) this.fire(p); }
    else if (this.state === 'cool') { this.timer -= dt; if (this.timer <= 0) this.state = 'idle'; }
    this.recoil = Math.max(0, this.recoil - dt * 2); if (this.barrel && this.state !== 'charge') { this.barrel.scale.set(1 + this.recoil * 0.2, 1, 1 + this.recoil * 0.2); }
  }
  fire(p) {
    this.state = 'cool'; this.timer = 1; this.recoil = 0.6; const pw = num(this.part, 'power', 26) * (this.w.over ? 1.35 : 1); const d = _v.set(0, Math.sin(this.pitch), Math.cos(this.pitch)); const c = Math.cos(this.yaw), s = Math.sin(this.yaw); const dw = new THREE.Vector3(d.z * s, d.y, d.z * c);
    const m = this.world(0, 1.4, 0).addScaledVector(dw, 2.2);
    if (p) { if (p.object3D) p.object3D.visible = true; p.pos.copy(m); try { p.launch(dw.clone().multiplyScalar(pw), { lockMs: 900 }); } catch (e) {} }
    this.sfx('cannon'); try { this.ctx.camera?.shake?.(0.35, 250); } catch (e) {} this.burst('confetti', m, { count: 30 }); this.burst('smoke', m, { count: 10 });
    if (!this.w.over && !bool(this.part, 'free', false)) this.w.charge = Math.max(0, this.w.charge - this.w.per); // each shot spends a wind
  }
  dispose() { super.dispose(); const p = this.player; if (p?.object3D) p.object3D.visible = true; }
}
export const humanCannon = mech('carni_human_cannon', 'Human Cannonball', 'Big-top cannon: walk into the muzzle to be fired along its aim. Its clockwork fuse needs winding (each shot spends one wind; overwound = extra power)', [2.4, 3.4, 3],
  { tier: 1, tags: ['windup', 'cannon', 'launch', 'travel'], props: { pitch: NUM('Aim pitch (deg)', 45, 10, 80, 5), power: NUM('Power', 26, 10, 50, 1), per: PER(20), start: NUM('Starts wound (0-3)', 1, 0, 3, 1), free: { type: 'bool', label: 'Shots are free (do not spend winds)', default: false }, belt: BELT } },
  (part, kit) => { const F = K(kit); const g = kit.group(); for (const sx of [-1, 1]) { const w = cylC(kit, 0.7, 0.7, 0.2, F.m('crimson'), 16); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.95, 0.7, 0); g.add(w); const hub = cylC(kit, 0.2, 0.2, 0.24, F.m('brass'), 10); hub.rotation.z = Math.PI / 2; hub.position.set(sx * 0.95, 0.7, 0); g.add(hub); for (let i = 0; i < 6; i++) { const sp = kit.box(0.05, 1.2, 0.08, F.m('bulb')); sp.geometry.translate(0, -0.6, 0); sp.position.set(sx * 0.95, 0.7, 0); sp.rotation.x = (i / 6) * Math.PI; g.add(sp); } }
    const piv = kit.group(); piv.position.y = 1.0; piv.rotation.x = -(Math.PI / 2 - Math.max(10, Math.min(80, num(part, 'pitch', 45))) * DEG); g.add(piv);
    const barrel = named(kit.group(), 'barrel'); piv.add(barrel); barrel.add(stripeCyl(kit, 0.65, 0.75, 2.6, 10, 'teal', 'bulb', 2)); const mz = kit.cyl(0.78, 0.78, 0.25, F.m('brass'), 18); mz.position.y = 2.5; barrel.add(mz); const st = kit.star(0.3, 0.05, F.m('cream')); st.position.set(0, 1.0, 0.74); barrel.add(st);
    g.add(keyAssembly(kit, 0, 0.9, -1.1, 0.9)); g.userData.refs = { barrel }; return g; },
  () => [cyl(.9,.9), ...[-.85,.85].map(x=>box(.2,1.3,1.2,[x,0,0]))], HumanCannon);

// ============================================================ 11. Wind-Up Trapeze
class WindTrapeze extends WindMech {
  constructor(part, ctx) { super(part, ctx); this.w = winder(this, { per: num(part, 'per', 10), label: 'Wind trapeze', keyAt: [-2.4, 1.0, 0] }); this.ph = 0; this.amp = 0; this.L = num(part, 'length', 4); this.bar = this.object3D.getObjectByName('swing'); this.top = num(part, 'top', 7); }
  step(dt) {
    this.w.step(dt); const r = this.w.rate; this.amp += ((r > 0 ? 0.9 : 0) - this.amp) * Math.min(1, dt * (r > 0 ? 0.8 : 0.4)); this.ph += dt * Math.sqrt(9.8 / this.L) * (r > 1 ? 1.6 : 1);
    const a = Math.sin(this.ph) * this.amp; if (this.bar) this.bar.rotation.z = a;
    const x = Math.sin(a) * this.L, y = this.top - Math.cos(a) * this.L; const c = this.handle(0); if (c) { c.desc.offset[0] = x; c.desc.offset[1] = y - 0.25; }
  }
}
export const windTrapeze = mech('carni_wind_trapeze', 'Wind-Up Trapeze', 'Swinging trapeze bar you can stand on: it only swings while its frame key is wound (overwound = wild swings). Time your jump at the top of the arc!', [6, 7.5, 1.4],
  { tier: 1, tags: ['windup', 'swing', 'trapeze', 'platform', 'acrobat'], props: { length: NUM('Rope length', 4, 2, 6, 0.5), top: NUM('Frame height', 7, 4, 12, 0.5), per: PER(10), start: START, belt: BELT } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const T = num(part, 'top', 7), L = num(part, 'length', 4);
    for (const sx of [-1, 1]) { const p = stripeCyl(kit, 0.12, 0.15, T + 0.2, 6, 'crimson', 'cream', 2); p.position.x = sx * 2.6; g.add(p); const ft = kit.cyl(0.4, 0.45, 0.2, F.m('brass'), 12); ft.position.x = sx * 2.6; g.add(ft); }
    const beam = kit.box(5.6, 0.22, 0.22, F.m('brass')); beam.position.y = T; g.add(beam); const bb = bulbRow(kit, 5, 11, 'bulb', 'crimson', 0.06); bb.position.y = T + 0.3; g.add(bb);
    const sw = named(kit.group(), 'swing'); sw.position.y = T; g.add(sw); for (const sx of [-1, 1]) { const rope = kit.cyl(0.025, 0.025, L, F.m('cream'), 5); rope.position.set(sx * 0.8, -L, 0); sw.add(rope); }
    const bar = F.panel(1.8, 0.25, 1.0, 'teal', 0.06); bar.position.y = -L - 0.25; sw.add(bar); const bt = kit.box(1.9, 0.06, 1.05, F.m('bulb')); bt.position.y = -L - 0.05; sw.add(bt);
    g.add(keyAssembly(kit, -2.6, 1.0, 0.16, 0.9, 0)); return g; },
  (part) => [box(1.8, 0.25, 1.0, [0, num(part, 'top', 7) - num(part, 'length', 4) - 0.25, 0]), cyl(0.2, num(part, 'top', 7), [-2.6, 0, 0]), cyl(0.2, num(part, 'top', 7), [2.6, 0, 0])], WindTrapeze);

// ============================================================ 12. Cogwork Ferris Wheel (wind-up, level gondolas)
class WindFerris extends WindMech {
  constructor(part, ctx) { super(part, ctx); this.w = winder(this, { per: num(part, 'per', 14), label: 'Wind wheel', keyAt: [1.6, 1.0, -0.6] }); this.th = 0; this.kids = []; this.R = num(part, 'radius', 4.5); this.n = Math.round(num(part, 'cars', 6)); this.wheel = this.object3D.getObjectByName('wheel'); this.hubY = this.R + 1.8; }
  step(dt) {
    this.w.step(dt);
    if (!this._sp) { this._sp = true; for (let i = 0; i < this.n; i++) { const k = spawnPart(this.ctx, 'carni_gondola', this.pos, this.yaw, { color: i % 4 }); if (k) this.kids.push(k); } }
    const sp = num(this.part, 'speed', 18) * DEG * this.w.rate; this.th += sp * dt; if (this.wheel) this.wheel.rotation.z = -this.th;
    this.kids.forEach((k, i) => { const a = this.th + (i / this.n) * Math.PI * 2; toWorld(this, V3(Math.sin(a) * this.R, this.hubY + Math.cos(a) * this.R - 1.5, 0.5), _w); k.setPose?.(_w, this.yaw); });
  }
  dispose() { super.dispose(); for (const k of this.kids) despawn(this.ctx, k); this.kids = []; }
}
export const windFerris = mech('carni_ferris_wheel', 'Cogwork Ferris Wheel', 'Bulb-lit big wheel whose level gondolas are platforms. It turns only while wound (or belt-fed)', [11, 11.5, 3],
  { tier: 2, scaleMode: 'none', tags: ['windup', 'ferris', 'wheel', 'platforms', 'landmark'], props: { radius: NUM('Radius', 4.5, 3, 7, 0.5), cars: NUM('Gondolas', 6, 2, 10, 1), speed: NUM('Speed (deg/s)', 18, 5, 60, 1), per: PER(14), start: NUM('Starts wound (0-3)', 1, 0, 3, 1), belt: BELT } },
  (part, kit) => { const F = K(kit); const R = num(part, 'radius', 4.5), hubY = R + 1.8; const g = kit.group();
    for (const sx of [-1, 1]) { const leg = kit.box(0.35, hubY + 0.4, 0.35, F.m('teal')); leg.position.set(sx * (R * 0.45), 0, -0.5); leg.rotation.z = sx * 0.22; g.add(leg); }
    const base = F.panel(R + 1, 0.4, 1.8, 'midnight', 0.08); base.position.z = -0.5; g.add(base);
    const wheel = named(kit.group(), 'wheel'); wheel.position.set(0, hubY, 0.1); g.add(wheel); wheel.add(torusC(kit, R, 0.14, F.m('crimson'), undefined, 48)); wheel.add(torusC(kit, R * 0.6, 0.08, F.m('cream'), undefined, 36));
    const N = Math.round(num(part, 'cars', 6)); for (let i = 0; i < N * 2; i++) { const a = (i / (N * 2)) * Math.PI * 2; const sp = kit.box(0.1, R, 0.1, F.m('brass')); sp.rotation.z = -a; wheel.add(sp); const b = bulb(kit, 0.12, i % 2 ? 'bulb' : 'crimson'); b.position.set(Math.sin(a) * R, Math.cos(a) * R, 0.15); wheel.add(b); }
    const hub = brassGear(kit, 0.8, 0.4, 12); wheel.add(hub); g.add(keyAssembly(kit, 1.6, 1.0, -1.42, 1)); g.userData.refs = { wheel }; g.userData.fitSolids = 'replace'; return g; },
  () => [box(5.5, 0.4, 1.8, [0, 0, -0.5])], WindFerris);
export const gondola = mech('carni_gondola', 'Gondola', 'Ferris wheel gondola', [2.2, 1.6, 1.6], { hidden: true, tags: ['platform'] },
  (part, kit) => { const F = K(kit); const g = kit.group(); const c = ['crimson', 'teal', 'bulb', 'mint'][num(part, 'color', 0) % 4]; g.add(F.panel(2.2, 0.35, 1.6, c, 0.1)); const rim = kit.box(2.25, 0.08, 1.65, F.m('brass')); rim.position.y = 0.35; g.add(rim); const bar = kit.box(0.08, 1.2, 0.08, F.m('brass')); bar.position.set(0, 0.35, 0); g.add(bar); const cap = awning(kit, 1.6, 0.5, c, 'cream', 4); cap.position.set(0, 1.4, -0.25); g.add(cap); return g; },
  () => [box(2.2, 0.35, 1.6)], Mech);

// ============================================================ 13. High Striker (strength test)
class HighStriker extends Mech {
  get hittable() { return true; }
  constructor(part, ctx) { super(part, ctx); this.puck = this.object3D.getObjectByName('puck'); this.bell = this.object3D.getObjectByName('bell'); this.h = 0; this.v = 0; this.done = false; this.cd = 0; this.ring = 0; }
  strike(k) { if (this.cd > 0) return; this.cd = 0.8; this.v = 4 + k * 10.5; this.sfx('pound', { pitch: 1.2 }); this.burst('star', this.world(0, 0.4, 0.8), { count: 4 }); }
  onHit(hit) { const k = hit?.kind; this.strike(k === 'pound' || k === 'crush' || k === 'explosion' ? 1 : k === 'blunt' ? 0.8 + Math.min(0.2, (hit.damage ?? 1) * 0.07) : 0.45); return true; }
  onContact(p, c) { if ((c?.kind === 'ground' || c?.kind === 'stomp') && (p.isPounding || /pound/i.test(p.state || ''))) this.strike(1); }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt; this.v -= 9 * dt; this.h += this.v * dt; if (this.h <= 0) { this.h = 0; this.v = 0; }
    if (this.h >= 5) { this.h = 5; this.v = -1; if (!this.rang) { this.rang = true; this.ring = 1; this.sfx('cheer'); this.sfx('clang', { pitch: 2 }); this.burst('confetti', this.world(0, 5.8, 0), { count: 30 }); toast(ctx, 'DING! Mighty strong!'); setSig(ctx, str(this.part, 'channel', 'A'), true); if (!this.done) { this.done = true; const n = num(this.part, 'prize', 3); for (let i = 0; i < n; i++) spawnPart(ctx, 'carni_ticket', this.world((i - (n - 1) / 2) * 0.8, 0.5, 1.8), 0, {}); } } } else if (this.h < 1) this.rang = false;
    if (this.puck) this.puck.position.y = 0.6 + this.h; this.ring = Math.max(0, this.ring - dt); if (this.bell) this.bell.rotation.z = Math.sin(this.t * 30) * 0.3 * this.ring;
  }
}
export const highStriker = mech('carni_high_striker', 'High Striker', 'Ring the bell! Ground-pound the pad (or whack it with a blunt weapon) to send the puck up. DING = channel on + ticket prize', [1.6, 6.6, 2],
  { tags: ['strength', 'game', 'switch', 'prize', 'stall'], props: { channel: CH('A'), prize: NUM('Tickets prize', 3, 0, 10, 1) } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const base = F.panel(1.6, 0.3, 2, 'wood', 0.05); g.add(base); const pad = kit.cyl(0.45, 0.5, 0.18, F.m('crimson'), 16); pad.position.set(0, 0.3, 0.6); g.add(pad);
    const tower = F.panel(0.5, 5.6, 0.3, 'cream', 0.05); tower.position.set(0, 0.3, -0.4); g.add(tower); for (let i = 0; i < 8; i++) { const m = kit.box(0.52, 0.06, 0.32, F.m(i > 5 ? 'crimson' : i > 2 ? 'bulb' : 'teal')); m.position.set(0, 0.9 + i * 0.6, -0.4); g.add(m); }
    const rail = kit.cyl(0.04, 0.04, 5.5, F.m('brass'), 6); rail.position.set(0, 0.3, -0.18); g.add(rail); const puck = named(F.panel(0.3, 0.2, 0.2, 'red', 0.05), 'puck'); puck.position.set(0, 0.6, -0.15); g.add(puck);
    const bell = named(kit.group(), 'bell'); bell.position.set(0, 5.95, -0.3); g.add(bell); const bm = kit.cone(0.35, 0.5, F.m('gold'), 14); bm.position.y = -0.45; bell.add(bm); const sign = F.panel(1.2, 0.4, 0.06, 'crimson', 0.04); sign.position.set(0, 6.1, -0.2); g.add(sign); const br = bulbRow(kit, 1.0, 5, 'bulb', null, 0.05); br.position.set(0, 6.3, -0.15); g.add(br); return g; },
  () => [box(1.6, 0.3, 2), cyl(0.5, 0.48, [0, 0, 0.6]), box(0.5, 6, 0.3, [0, 0, -0.4])], HighStriker);

// ============================================================ 14. Tin Duck Gallery (shooting stall)
class DuckGallery extends Mech {
  get hittable() { return true; }
  constructor(part, ctx) { super(part, ctx); this.ducks = []; for (let i = 0; i < 5; i++) { const d = this.object3D.getObjectByName('duck' + i); if (d) this.ducks.push({ o: d, down: 0 }); } this.all = false; this.reset = 0; this.ph = 0; }
  knock(d) { if (d.down > 0) return; d.down = 1; this.sfx('clang', { pitch: 1.6 + Math.random() * 0.3 }); d.o.getWorldPosition(_v); this.burst('star', _v.clone(), { count: 5 }); }
  onHit(hit) { const pt = hit?.pos || hit?.from?.pos; let best = null, bd = 9; for (const d of this.ducks) { if (d.down) continue; d.o.getWorldPosition(_v); const dd = pt ? _v.distanceTo(pt) : 0; if (dd < bd) { bd = dd; best = d; } } if (best) this.knock(best); return true; }
  step(dt, ctx) {
    this.ph += dt * num(this.part, 'speed', 1.2);
    this.ducks.forEach((d, i) => { const u = ((this.ph * 0.25 + i / 5) % 1); d.o.position.x = -2 + u * 4; d.o.rotation.x = d.down ? -1.4 : 0; if (!d.down) { d.o.getWorldPosition(_v); for (const e of ctx.world?.entitiesInRadius?.(_v, 0.7, (x) => x.isProjectile && (x.fromPlayer || x.owner === ctx.player)) || []) { this.knock(d); try { e.destroy?.(); } catch (er) {} break; } } });
    if (!this.all && this.ducks.length && this.ducks.every((d) => d.down)) { this.all = true; this.reset = 8; this.sfx('cheer'); toast(ctx, 'All ducks down! Prize!'); setSig(ctx, str(this.part, 'channel', 'A'), true); spawnPart(ctx, str(this.part, 'prize', 'carni_golden_ticket'), this.world(0, 0.5, 1.8), 0, {}); }
    if (this.all && (this.reset -= dt) <= 0) { this.all = false; for (const d of this.ducks) d.down = 0; if (bool(this.part, 'pulse', true)) setSig(ctx, str(this.part, 'channel', 'A'), false); }
  }
}
export const duckGallery = mech('carni_duck_gallery', 'Tin Duck Gallery', 'Shooting-gallery stall: knock down all five sliding tin ducks (shots, thrown clubs, rings...) to win a prize and switch the channel on', [5, 3.6, 1.6],
  { tags: ['gallery', 'target', 'game', 'stall', 'prize', 'switch'], props: { channel: CH('A'), speed: NUM('Duck speed', 1.2, 0.2, 4, 0.1), prize: { type: 'select', label: 'Prize', options: ['carni_golden_ticket', 'carni_ticket', 'carni_spare_spring', 'carni_cotton_candy', 'carni_prize_plush', 'none'], default: 'carni_golden_ticket' }, pulse: { type: 'bool', label: 'Channel turns off when ducks reset', default: true } } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const counter = F.panel(5, 1.0, 1.4, 'crimson', 0.06); g.add(counter); const top = kit.box(5.1, 0.1, 1.5, F.m('brass')); top.position.y = 1.0; g.add(top);
    const back = F.panel(5, 2.4, 0.2, 'midnight', 0.05); back.position.set(0, 1.0, -0.6); g.add(back); const aw = awning(kit, 5.2, 0.9, 'crimson', 'cream'); aw.position.set(0, 3.4, -0.5); g.add(aw);
    for (const sx of [-1, 1]) { const p = stripeCyl(kit, 0.1, 0.1, 2.5, 6, 'cream', 'crimson', 2); p.position.set(sx * 2.45, 1.0, 0.6); g.add(p); }
    const br = bulbRow(kit, 4.6, 12, 'bulb', 'crimson', 0.06); br.position.set(0, 3.35, 0.45); g.add(br); const wave = kit.box(4.4, 0.25, 0.1, F.m('sky')); wave.position.set(0, 1.4, -0.45); g.add(wave);
    for (let i = 0; i < 5; i++) { const d = named(kit.group(), 'duck' + i); d.position.set(-2 + i, 1.55, -0.38); g.add(d); const b = kit.blob(0.22, F.m(i % 2 ? 'bulb' : 'cream'), undefined, 1.2, 0.8, 0.5); d.add(b); const h = ball(kit, 0.13, F.m(i % 2 ? 'bulb' : 'cream')); h.position.set(0.18, 0.42, 0); d.add(h); const bk = coneC(kit, 0.05, 0.14, F.m('orange'), 5); bk.rotation.z = -Math.PI / 2; bk.position.set(0.34, 0.42, 0); d.add(bk); const tgt = cylC(kit, 0.1, 0.1, 0.03, F.m('crimson'), 12); tgt.rotation.x = Math.PI / 2; tgt.position.set(0, 0.2, 0.12); d.add(tgt); }
    return g; },
  () => [awningTop(5.2,.9,3.4,-.5), ...[-2.45,2.45].map(x=>cyl(.1,2.5,[x,1,.6])), box(5, 1.0, 1.4), box(5, 3.4, 0.2, [0, 0, -0.6])], DuckGallery);

// ============================================================ 15. Safety Net (trampoline)
class SafetyNet extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.dip = 0; this.dv = 0; this.net = this.object3D.getObjectByName('net'); }
  fire() { if (this.cd > 0 || !this.player) return; this.cd = 0.3; try { this.player.bounce(num(this.part, 'power', 20)); } catch (e) {} this.dip = -0.5; this.dv = 0; this.sfx('bounce', { pitch: 0.8 }); this.burst('poof', this.world(0, 0.9, 0), { count: 5 }); }
  onContact(p, c) { if (c?.kind === 'ground' || c?.kind === 'stomp') this.fire(); }
  step(dt) { if (this.cd > 0) this.cd -= dt; if (this.standing({ hx: 2.3, hz: 1.4, top: 0.9 })) this.fire(); this.dv += (-150 * this.dip - 6 * this.dv) * dt; this.dip += this.dv * dt; if (this.net) this.net.position.y = 0.85 + this.dip * 0.5; }
}
export const safetyNet = mech('carni_safety_net', 'Safety Net', 'Acrobat\'s safety net: bounces you back up (great under trapezes and tightropes)', [5, 1, 3],
  { tags: ['trampoline', 'bounce', 'net', 'acrobat'], props: { power: NUM('Bounce', 20, 8, 34, 1) } },
  (part, kit) => { const F = K(kit); const g = kit.group(); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = kit.cyl(0.08, 0.08, 1.0, F.m('brass'), 6); p.position.set(sx * 2.4, 0, sz * 1.4); g.add(p); const b = bulb(kit, 0.09); b.position.set(sx * 2.4, 1.05, sz * 1.4); g.add(b); }
    const fr = kit.box(5, 0.1, 0.1, F.m('crimson')); fr.position.set(0, 0.9, 1.4); g.add(fr); const fr2 = fr.clone(); fr2.position.z = -1.4; g.add(fr2);
    const net = named(kit.group(), 'net'); net.position.y = 0.85; g.add(net); const web = new THREE.Mesh(new THREE.PlaneGeometry(4.8,2.8),new THREE.MeshLambertMaterial({color:C.cream,transparent:true,opacity:.35,depthWrite:false,side:THREE.DoubleSide})); web.rotation.x=-Math.PI/2; net.add(web); for (let i = 0; i < 9; i++) { const s = kit.box(0.03, 0.03, 2.8, F.m('cream')); s.position.x = -2.2 + i * 0.55; net.add(s); } for (let i = 0; i < 6; i++) { const s = kit.box(4.8, 0.03, 0.03, F.m('cream')); s.position.z = -1.25 + i * 0.5; net.add(s); } return g; },
  () => [box(4.8,.08,2.8,[0,.82,0]), ...[-2.4,2.4].flatMap(x=>[-1.4,1.4].map(z=>cyl(.08,1,[x,0,z])))], SafetyNet);

export const MECHS = [windPlatform, windCarousel, windLift, windBridge, windGate, windPorter, beltPulley, keyKeeper, jackSpring, humanCannon, windTrapeze, windFerris, gondola, highStriker, duckGallery, safetyNet];
