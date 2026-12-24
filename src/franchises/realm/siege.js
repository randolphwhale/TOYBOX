// realm Wave 4B SIEGE layer (PLAN4 section 3: sieges). Signature siege mechanisms, all wired with channels so the mode kit's
// Wave Spawners / Guard Core and the rules can drive a siege defence:
//   Fort Wall      a breakable curtain wall / gate / palisade with hit points and staged damage (cracks, then rubble); blasts and
//                  blunt blows break it, its channel turns on when it falls (open a breach, end a defence)
//   Trebuchet      a siege engine that lobs a stone onto its target ring (marked; it brightens as the stone flies): fire it yourself
//                  (Interact behind it), on its channel, or on a schedule (the enemy crew). The stone bursts: walls, foes, heroes
//   Oil Cauldron   a cauldron on the battlement: tip it (hit it, its channel or a timer) and boiling oil pours down the wall face and
//                  leaves a burning slick at its foot for a while (scalds ladder crews and goblins: and you)
//   Gate Winch     a ratchet winch: each hit (or Interact) cranks it up a notch, it slips back down on its own; its channel is on
//                  while it is wound high: run the portcullis before it drops
import { pressHere } from '../../input/pressPrompt.js';
import * as THREE from 'three';
import { box, cyl } from '../../collision/shapes.js';
import { Mech, num, str, chan, toast, getPlayer, hurtPlayer } from '../../parts/mech_util.js';
import { consumePress } from '../../play/Input.js';
import { C, R, glowMat } from './common.js';

const FR = 'realm';
const at = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const N = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const SEL = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const OPTCH = (label = 'Channel (optional)') => ({ type: 'channel', label, default: '' });
const sigGet = (ctx, ch) => { try { return !!ctx.signals?.get?.(ch); } catch (e) { return false; } };
const sigSet = (ctx, ch, on) => { if (!ch) return; try { ctx.signals?.set?.(ch, !!on); } catch (e) {} };
const M = (o) => ({ category: 'contraptions', scaleMode: 'none', tier: 1, franchise: FR, props: {}, ...o, tags: ['realm', 'siege', 'signature', ...(o.tags || [])] });
const refs = (g, r) => { g.userData.refs = r; return g; };
const _a = new THREE.Vector3();
function blastAt(ctx, owner, c, r, dmg, o = {}) {
  try { ctx.particles?.burst?.('explode', c, { count: 16 }); ctx.audio?.play?.('explode', { pos: c }); ctx.camera?.shake?.(0.25, 300); } catch (e) {}
  const p = getPlayer(ctx); if (p && p.pos.distanceTo(c) < r + 0.4 && !o.spareHero) hurtPlayer(ctx, c, { knockback: 8 });
  let list = []; try { list = ctx.world?.entitiesInRadius?.(c, r + 1.5, (e) => e && e !== owner && !e.isPlayer && typeof e.onHit === 'function') || []; } catch (e) {}
  for (const e of list) { try { e.onHit({ kind: o.kind || 'explosion', element: o.element, damage: dmg, from: owner, pos: c, dir: e.pos.clone().sub(c).setY(0).normalize(), realmBlast: true }, ctx); } catch (er) {} }
}

// ================================================================================================================ Fort Wall
const WALL_LOOK = { wall: [4, 4, 1.2], gate: [4, 4.4, 1], palisade: [4, 3, 0.6] };
const lookOf = (part) => str(part, 'look', 'wall', Object.keys(WALL_LOOK));
const KIND_MULT = { explosion: 2, blunt: 1, crush: 2, pound: 1, fire: 0, slash: 0.25, pierce: 0, magic: 0.5, shock: 0.5 };
class FortWallEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.max = this.hp = Math.max(1, num(part, 'hp', 6)); this.ch = str(part, 'channel', ''); this.look = lookOf(part); this.stage = 0; this.apply(); }
  onHit(hit) {
    if (this.hp <= 0) return false;
    let m = KIND_MULT[hit?.kind] ?? 0.5; if (this.look === 'palisade' && (hit?.element === 'fire' || hit?.kind === 'fire')) m = 1.5; // wood burns
    if (m <= 0) { this.sfx('clang', { pitch: 0.7 }); this.burst('sparkle', this.world(0, 2, 0.7), { count: 4 }); return false; }
    this.hp -= (hit.damage ?? 1) * m; this.sfx('crumble', { pitch: 1.2 }); this.burst('debris', this.world(0, 1.8, 0.6), { count: 8, color: C.stone });
    const st = this.hp <= 0 ? 2 : this.hp <= this.max / 2 ? 1 : 0; if (st !== this.stage) { this.stage = st; this.apply(); if (st === 2) this.fall(); }
    return true;
  }
  fall() { this.sfx('crash'); this.sfx('crumble', { pitch: 0.6 }); try { this.ctx.camera?.shake?.(0.3, 400); } catch (e) {} this.burst('dust', this.world(0, 1, 0), { count: 30 }); sigSet(this.ctx, this.ch, true); try { this.ctx.events?.emit?.('realmBreach', { entity: this }); } catch (e) {} toast(this.ctx, 'The wall is breached!'); }
  apply() { const { whole, cracks, rubble } = this.refs; if (whole) whole.visible = this.stage < 2; if (cracks) cracks.visible = this.stage === 1; if (rubble) rubble.visible = this.stage === 2; this.setColEnabled(0, this.stage < 2); }
}
const fortWall = M({ id: 'realm_fort_wall', label: 'Fort Wall', size: [4, 4, 1.2], tags: ['wall', 'breakable', 'gate', 'palisade', 'breach', 'fortification'],
  description: 'A breakable curtain wall, gate or wooden palisade with hit points: blasts (Fuse Sprite, trebuchet stones, bombs) do double, blunt blows full, blades barely scratch it; a palisade burns. It cracks at half, falls to rubble at zero and turns its channel on (a breach)',
  props: { look: SEL('Look', ['wall', 'gate', 'palisade'], 'wall'), hp: N('Hit points', 6, 1, 60, 1), channel: OPTCH('Turns on when it falls') },
  buildMesh: (part, kit) => { const F = R(kit); const L = lookOf(part); const [w, h, d] = WALL_LOOK[L]; const g = kit.group(); const whole = kit.group(); g.add(whole);
    if (L === 'palisade') { for (let i = 0; i < 8; i++) { whole.add(at(kit.cyl(0.24, 0.26, h, F.m(i % 2 ? C.wood : C.woodDark), 7), -1.75 + i * 0.5, h / 2, 0)); whole.add(at(kit.cone(0.25, 0.5, F.m(C.wood), 7), -1.75 + i * 0.5, h + 0.25, 0)); } whole.add(at(kit.box(4, 0.2, 0.2, F.m(C.leather)), 0, h * 0.6, 0.3)); }
    else if (L === 'gate') { for (const sx of [-1, 1]) whole.add(at(F.panel(0.8, h, d, 'stone', 0.06), sx * 1.6, 0, 0)); whole.add(at(F.panel(2.4, h - 0.2, 0.5, C.wood, 0.03), 0, 0, 0)); for (const y of [0.8, 2.2, 3.5]) whole.add(at(kit.box(2.4, 0.16, 0.6, F.m(0x3d3d48)), 0, y, 0)); }
    else { whole.add(at(F.panel(w, h, d, 'stone', 0.06), 0, 0, 0)); for (let i = 0; i < 4; i++) whole.add(at(F.panel(0.7, 0.6, d, 'stone', 0.05), -1.5 + i, h, 0)); }
    const cracks = kit.group(); for (let i = 0; i < 5; i++) cracks.add(at(kit.box(0.08, 0.9, 0.05, F.m(0x2a2420)), -1.2 + i * 0.6, 1.2 + (i % 3) * 0.7, d / 2 + 0.01, 0, 0, (i % 2 ? 0.6 : -0.5))); cracks.visible = false; g.add(cracks);
    const rubble = kit.group(); for (let i = 0; i < 9; i++) rubble.add(at(kit.blob(0.45 + (i % 3) * 0.15, F.m(L === 'palisade' ? C.woodDark : i % 2 ? C.stone : C.stoneDark), undefined, 1.2, 0.7, 1), -1.6 + (i % 5) * 0.8, 0.15, (i < 5 ? -0.3 : 0.4))); rubble.visible = false; g.add(rubble);
    return refs(g, { whole, cracks, rubble }); },
  colliders: (part) => { const [w, h, d] = WALL_LOOK[lookOf(part)]; return [box(w, h + (lookOf(part) === 'wall' ? 0.6 : 0.4), d)]; },
  create: (part, ctx) => new FortWallEnt(part, ctx) });

// ================================================================================================================ Trebuchet
class TrebuchetEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.range = Math.max(6, num(part, 'range', 16)); this.period = num(part, 'period', 0); this.ch = str(part, 'channel', ''); this.dmg = num(part, 'damage', 3); this.cd = this.period > 0 ? this.period * 0.5 : 0; this.stones = []; this.swing = 0; this.hinted = false; }
  target() { if (this._tg) return this._tg; const w = this.world(0, 0, this.range); const g = this.ctx.world?.groundAt?.(w.x, w.z, w.y + 6, 20); this._tg = new THREE.Vector3(w.x, g ? g.y : w.y, w.z); return this._tg; }
  ring() { if (this._ring || !this.ctx.kit) return this._ring; const t = this.target(); const m = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.2, 32).rotateX(-Math.PI / 2), this.ctx.kit.mat(0xff4d4d, { transparent: true, opacity: 0.3, depthWrite: false }).clone()); m.position.set(t.x, t.y + 0.06, t.z); m.renderOrder = 2; (this.ctx.root || this.ctx.scene)?.add(m); this._ring = m; return m; }
  fire() {
    if (this.cd > 0) return; this.cd = Math.max(2.5, this.period || 0); this.swing = 1; this.sfx('whoosh', { pitch: 0.5 }); this.sfx('cannon', { pitch: 0.6 });
    const kit = this.ctx.kit; const mesh = kit ? kit.blob(0.5, kit.mat(0x8f8570), undefined, 1, 0.9, 1.1) : null; if (mesh) (this.ctx.root || this.ctx.scene)?.add(mesh);
    this.stones.push({ t: 0, T: 1.4 + this.range / 40, from: this.world(0, 4.6, -1.2), to: this.target().clone(), mesh });
  }
  onSignal(ch, on) { if (this.ch && ch === this.ch && on) this.fire(); }
  onHit(hit) { if (hit?.from === this.player || hit?.from?.isPlayer) { this.fire(); return true; } return false; }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt; this.swing = Math.max(0, this.swing - dt * 1.5);
    if (this.refs.arm) this.refs.arm.rotation.x = -0.9 + (1 - this.swing) * 0 + this.swing * 2.1 * (this.swing > 0.6 ? 1 : this.swing / 0.6);
    if (this.period > 0 && this.cd <= 0) this.fire();
    const ring = this.ring(); if (ring) ring.material.opacity = this.stones.length ? 0.35 + 0.4 * Math.max(...this.stones.map((s) => s.t / s.T)) : 0.18;
    for (let i = this.stones.length - 1; i >= 0; i--) {
      const s = this.stones[i]; s.t += dt; const k = Math.min(1, s.t / s.T);
      _a.lerpVectors(s.from, s.to, k); _a.y += Math.sin(k * Math.PI) * (4 + this.range * 0.35); if (s.mesh) { s.mesh.position.copy(_a); s.mesh.rotation.x += dt * 6; }
      if (k >= 1) { blastAt(this.ctx, this, s.to.clone().setY(s.to.y + 0.5), 2.4, this.dmg); this.scrap(s.mesh); this.stones.splice(i, 1); }
    }
    const l = this.playerLocal();
    if (l && l.z < -1.4 && l.z > -3.6 && Math.abs(l.x) < 1.6 && Math.abs(l.y) < 1.5) {
      if (this.cd <= 0) pressHere(this.ctx, this, 'Fire', 3);
      const inp = ctx.input || {}; if (inp.action?.pressed && this.cd <= 0) { consumePress(inp); this.fire(); }
    }
  }
  scrap(m) { if (!m) return; m.parent?.remove(m); m.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose(); }); }
  dispose() { for (const s of this.stones) this.scrap(s.mesh); this.stones.length = 0; this.scrap(this._ring); this._ring?.material.dispose(); }
}
const trebuchet = M({ id: 'realm_trebuchet', label: 'Trebuchet', size: [3, 5.5, 4.4], tags: ['siege', 'engine', 'catapult', 'lob', 'breach', 'artillery'], linkGroup: 'receiver',
  description: 'A counterweight siege engine that lobs a stone onto its target ring (Range ahead; the ring brightens while a stone flies). Stand behind it and press Interact, hit it, or fire it on its channel; with Every (s) set it fires on its own (an enemy crew). The stone bursts: it breaks Fort Walls and Hollow Walls and hurts foes and heroes in the ring',
  props: { range: N('Range (m)', 16, 6, 60, 0.5), period: N('Fire every (s, 0 = by hand)', 0, 0, 60, 0.5), damage: N('Stone damage', 3, 0, 20, 1), channel: OPTCH('Fire on channel') },
  buildMesh: (part, kit) => { const F = R(kit); const g = kit.group();
    g.add(at(F.panel(2.6, 0.4, 3.6, C.woodDark, 0.04), 0, 0, 0)); for (const [x, z] of [[-1.1, -1.4], [1.1, -1.4], [-1.1, 1.4], [1.1, 1.4]]) g.add(at(kit.cyl(0.35, 0.35, 0.2, F.m(C.wood), 10), x * 1.1, 0.25, z, 0, 0, Math.PI / 2));
    for (const sx of [-1, 1]) { g.add(at(kit.box(0.25, 3.4, 0.25, F.m(C.wood)), sx * 0.9, 1.9, -0.6, 0.3)); g.add(at(kit.box(0.25, 3.4, 0.25, F.m(C.wood)), sx * 0.9, 1.9, 0.4, -0.3)); }
    g.add(at(kit.cyl(0.12, 0.12, 2.1, F.m(0x3d3d48), 8), 0, 3.4, -0.1, 0, 0, Math.PI / 2));
    const arm = kit.group(); arm.position.set(0, 3.4, -0.1); arm.rotation.x = -0.9; arm.add(at(kit.box(0.22, 0.22, 5.2, F.m(C.wood)), 0, 0, -1.2)); arm.add(at(F.panel(1, 1, 1, C.stoneDark, 0.05), 0, -0.9, 1.3)); arm.add(at(kit.blob(0.4, F.m(0x8f8570), undefined, 1, 0.9, 1.1), 0, 0.2, -3.7)); g.add(arm);
    g.userData.fitSolids = 'replace'; return refs(g, { arm }); },
  colliders: () => [box(2.6, 1.2, 3.6), box(2.1, 3.2, 1.6, [0, 1.2, -0.1])], create: (part, ctx) => new TrebuchetEnt(part, ctx),
  editorGizmo: (part) => { const r = num(part, 'range', 16); const pts = []; for (let i = 0; i <= 20; i++) { const k = i / 20; pts.push(new THREE.Vector3(0, 4.6 + Math.sin(k * Math.PI) * (4 + r * 0.35) - 4.6 * k, -1.2 + (r + 1.2) * k)); } return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xff4d4d })); } });

// ================================================================================================================ Oil Cauldron
class CauldronEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.drop = Math.max(1, num(part, 'drop', 5)); this.period = num(part, 'period', 0); this.linger = num(part, 'linger', 4); this.ch = str(part, 'channel', ''); this.tip = 0; this.pour = 0; this.slick = 0; this.cd = this.period > 0 ? this.period : 0; }
  go() { if (this.pour > 0 || this.tip > 0.05) return; this.pour = 1.4; this.sfx('splash_big', { pitch: 0.6 }); this.sfx('burn'); }
  onSignal(ch, on) { if (this.ch && ch === this.ch && on) this.go(); }
  onHit() { this.go(); return true; }
  scald(lo, hi, dmg) {
    const p = this.player; const l = this.playerLocal();
    if (p && l && Math.abs(l.x) < 1.3 && l.z > 0.4 && l.z < 2.6 && l.y > lo && l.y < hi) hurtPlayer(this.ctx, this.world(0, 0, 0), { knockback: 6 });
    if ((this._st = (this._st || 0) - 1) <= 0) { this._st = 12; const c = this.world(0, (lo + hi) / 2, 1.5); let list = []; try { list = this.ctx.world?.entitiesInRadius?.(c, Math.max(2, (hi - lo) / 2 + 1), (e) => e && e.isEnemy && !e.dead) || []; } catch (e) {}
      for (const e of list) { const q = this.toL(e.pos); if (Math.abs(q.x) < 1.6 && q.z > 0.2 && q.z < 3 && q.y > lo - 0.5 && q.y < hi) { try { e.onHit({ kind: 'fire', element: 'fire', damage: dmg, from: this, dir: new THREE.Vector3(0, -1, 0) }, this.ctx); } catch (er) {} } } }
  }
  toL(w) { const dx = w.x - this.pos.x, dz = w.z - this.pos.z, c = Math.cos(-this.yaw), s = Math.sin(-this.yaw); return { x: dx * c + dz * s, y: w.y - this.pos.y, z: -dx * s + dz * c }; }
  step(dt) {
    if (this.period > 0 && (this.cd -= dt) <= 0) { this.cd = this.period; this.go(); }
    if (this.pour > 0) { this.pour -= dt; this.tip = Math.min(1, this.tip + dt * 4); this.scald(-this.drop - 0.5, 0.6, 2); if (this.pour <= 0) this.slick = this.linger; }
    else this.tip = Math.max(0, this.tip - dt * 1.5);
    if (this.slick > 0) { this.slick -= dt; this.scald(-this.drop - 0.5, -this.drop + 0.8, 1); }
    const { pot, stream, pool } = this.refs; if (pot) pot.rotation.x = this.tip * 1.4;
    if (stream) { stream.visible = this.pour > 0; stream.scale.y = this.drop; }
    if (pool) { pool.visible = this.slick > 0 || this.pour > 0; pool.position.y = -this.drop + 0.05; }
  }
}
const cauldron = M({ id: 'realm_oil_cauldron', label: 'Oil Cauldron', size: [1.6, 2, 1.8], tags: ['siege', 'oil', 'fire', 'hazard', 'battlement', 'defence'], linkGroup: 'receiver',
  description: 'A cauldron of boiling oil on a battlement, tipping over the wall face in front of it. Tip it (hit it, its channel, or every Period s) and the oil pours down Drop metres and leaves a burning slick at the foot of the wall: it scalds ladder crews, goblins... and heroes',
  props: { drop: N('Drop to the ground (m)', 5, 1, 20, 0.5), period: N('Tip every (s, 0 = never)', 0, 0, 60, 0.5), linger: N('Slick burns (s)', 4, 0, 20, 0.5), channel: OPTCH('Tip on channel') },
  buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); for (const sx of [-1, 1]) g.add(at(kit.box(0.14, 1.5, 0.14, F.m(0x3d3d48)), sx * 0.7, 0.75, 0.3));
    g.add(at(kit.cyl(0.08, 0.08, 1.6, F.m(0x3d3d48), 6), 0, 1.4, 0.3, 0, 0, Math.PI / 2)); g.add(at(kit.cyl(0.35, 0.45, 0.4, F.m(C.ember), 8), 0, 0.2, -0.2));
    const pot = kit.group(); pot.position.set(0, 1.4, 0.3); pot.add(at(kit.cyl(0.6, 0.45, 0.8, F.m(0x2d2d33), 12), 0, -0.4, 0)); pot.add(at(kit.cyl(0.52, 0.52, 0.05, glowMat(F, 0xffb02e, 0.8), 12), 0, -0.02, 0)); g.add(pot);
    const stream = kit.group(); stream.position.set(0, 0.6, 0.95); stream.add(at(kit.box(0.5, 1, 0.12, glowMat(F, 0xffb02e, 0.7)), 0, -0.5, 0)); stream.visible = false; g.add(stream);
    const pool = kit.group(); pool.position.set(0, -5, 1.5); pool.add(at(kit.cyl(1.3, 1.3, 0.04, kit.mat(0xffb02e, { emissive: 0xff7a2a, emissiveIntensity: 0.7, transparent: true, opacity: 0.85 }), 16), 0, 0, 0)); pool.visible = false; g.add(pool);
    g.userData.fitSolids = 'replace'; return refs(g, { pot, stream, pool }); },
  colliders: () => [box(1.6, 0.4, 1.4, [0, 0, -0.1]), cyl(0.6, 0.9, [0, 0.6, 0.3])], create: (part, ctx) => new CauldronEnt(part, ctx) });

// ================================================================================================================ Gate Winch
class WinchEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part, 'channel', 'A'); this.k = 0; this.fall = num(part, 'fall', 0.08); this.on = false; this.cd = 0; }
  crank() { if (this.cd > 0) return; this.cd = 0.25; this.k = Math.min(1, this.k + num(this.part, 'notch', 0.25)); this.sfx('gear_shift', { pitch: 0.7 + this.k * 0.5 }); this.burst('sparkle', this.world(0, 1.4, 0.5), { count: 4 }); }
  onHit() { this.crank(); return true; }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt; this.k = Math.max(0, this.k - this.fall * dt);
    const on = this.on ? this.k > 0.55 : this.k > 0.95; if (on !== this.on) { this.on = on; sigSet(ctx, this.ch, on); this.sfx(on ? 'unlock' : 'clang', { pitch: 0.6 }); }
    if (this.refs.drum) this.refs.drum.rotation.x = -this.k * Math.PI * 4; if (this.refs.needle) this.refs.needle.rotation.z = 1.2 - this.k * 2.4;
    if (((this.t * 6) | 0) !== this._tk && this.k > 0 && this.k < 1) { this._tk = (this.t * 6) | 0; if (this.fall > 0) this.sfx('blip', { pitch: 0.5, volume: 0.25 }); }
    const l = this.playerLocal(); if (l && l.x * l.x + l.z * l.z < 4 && Math.abs(l.y) < 1.5) { pressHere(ctx, this, 'Crank'); const inp = ctx.input || {}; if (inp.action?.pressed) { consumePress(inp); this.crank(); } }
  }
}
const winch = M({ id: 'realm_gate_winch', label: 'Gate Winch', size: [1.6, 2, 1.4], tags: ['winch', 'crank', 'ratchet', 'portcullis', 'timer', 'switch'], linkGroup: 'switch',
  description: 'A ratchet winch: each hit or Interact cranks it up a notch, and it slips back down on its own (Slip per second). Its channel turns on when it is wound to the top and stays on until it slips below half: crank it up, then race through the portcullis before it drops',
  props: { channel: { type: 'select', label: 'Channel', options: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: 'A' }, notch: N('Each crank winds', 0.25, 0.05, 1, 0.05), fall: N('Slip per second', 0.08, 0, 1, 0.01, '0 = it holds') },
  buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); for (const sx of [-1, 1]) g.add(at(F.panel(0.25, 1.6, 1, C.woodDark, 0.03), sx * 0.7, 0, 0));
    const drum = kit.group(); drum.position.set(0, 1.2, 0); drum.add(at(kit.cyl(0.4, 0.4, 1.15, F.m(C.wood), 12), 0, 0, 0, 0, 0, Math.PI / 2)); for (let i = 0; i < 4; i++) drum.add(at(kit.box(0.08, 1.5, 0.08, F.m(0x3d3d48)), 0.75, 0, 0, i * Math.PI / 4)); drum.add(at(kit.torus(0.42, 0.05, F.m(0x3d3d48)), 0.3, 0, 0, 0, Math.PI / 2)); g.add(drum);
    const dial = kit.group(); dial.position.set(-0.85, 1.5, 0.3); dial.add(at(kit.cyl(0.25, 0.25, 0.05, F.m(C.cream), 14), 0, 0, 0, Math.PI / 2)); const needle = kit.group(); needle.position.z = 0.04; needle.add(at(kit.box(0.03, 0.2, 0.02, F.m(C.red)), 0, 0.1, 0)); dial.add(needle); g.add(dial);
    return refs(g, { drum, needle }); },
  colliders: () => [box(1.6, 1.6, 1)], create: (part, ctx) => new WinchEnt(part, ctx) });

export const SIEGE = [fortWall, trebuchet, cauldron, winch];
void cyl; void sigGet;
