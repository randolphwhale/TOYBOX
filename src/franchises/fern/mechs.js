// fern mechanisms & contraptions: boulder runs, dart walls, rising temple floors, vine swings, idol doors, geysers,
// collapsing tiles, counterweight log elevators, nests & incubators, stampedes, pitfalls, catapult palms, cuttable rope
// bridges, amber prisons, fossil digs, compy nests, roar stones + hidden helpers (bone platform, tar puddle).
import * as THREE from 'three';
import {sceneHeight} from '../../play/actorFrame.js';
import {inheritBorrow} from '../../play/borrowForms.js';
import { Mech, num, bool, str, chan, hurtPlayer, spawnPart, sfx, burst, toast, getPlayer, V3, toWorld, toLocal, chanColor } from '../../parts/mech_util.js';
import { Actor } from '../../play/Actor.js';
import { box, cyl, sensor, sensorCyl, oneWay, hazardVolume } from '../../collision/shapes.js';
import { FERN, F_, frond, palm, dino, animDino } from './models.js';
import { fernState, roar, now } from './pecking.js';
import { enemyDefs } from './enemies.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const M = (id, label, description, o) => ({ id, category: o.category ?? 'contraptions', label, description, size: o.size, scaleMode: o.scaleMode ?? 'none', tier: o.tier ?? 0, hidden: o.hidden,
  tags: ['fern', ...(o.tags || [])], props: o.props ?? {}, buildMesh: o.buildMesh, colliders: o.colliders, create: o.create, editorGizmo: o.editorGizmo });
const refsMesh = (g, refs) => { g.userData.refs = refs; return g; };
const chanProp = (d = '') => ({ type: 'select', label: 'Channel', options: ['', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: d });
const sig = (ctx, ch) => { try { return !!ctx.signals?.get?.(ch); } catch (e) { return false; } };
const setSig = (ctx, ch, on) => { if (!ch) return; try { ctx.signals?.set?.(ch, on); } catch (e) {} };

// ================================================================== rolling boulder (hidden actor) + boulder run spawner
class RollingBoulder extends Actor {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.9, height: 1.8, gravity: 40, hp: Infinity, stompable: false, contactDamage: 1 });
    this.speed = num(part, 'speed', 7); this.life = num(part, 'life', 14); this.dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.isHazard = true; this.roll = 0;
    this.spinNode = this.object3D.getObjectByName('spin');
    this.body.stepHeight = 0.5;
  }
  think(dt, ctx) {
    this.life -= dt; if (this.life <= 0 || sceneHeight(ctx,this.pos) < (ctx.level?.settings?.killY ?? -30)) { this.smash(); return; }
    const b = this.body; b.vel.x = this.dir.x * this.speed; b.vel.z = this.dir.z * this.speed;
    if (b.grounded && b.groundNormal) { const n = b.groundNormal; this.speed = Math.min(16, this.speed + (n.x * this.dir.x + n.z * this.dir.z) * 25 * dt); }
    const wn = b.wallNormal; if (wn && (Math.abs(wn.x) + Math.abs(wn.z)) > 0.5 && this.t0 > 0.3) { this.smash(); return; }
    this.t0 = (this.t0 ?? 0) + dt;
    this.roll += this.speed * dt / 0.9; if (this.spinNode) this.spinNode.rotation.x = this.roll;
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, 1.4, (e) => e.isActor && e !== this && !e.dead && !e.dying && !e.isProp && !e.isProjectile && !e.isMount) || []) { try { e.onHit?.({ kind: 'crush', from: this, dir: this.dir.clone() }, ctx); } catch (err) {} }
  }
  smash() { if (this._gone) return; this._gone = true; burst(this.ctx, 'debris', this.pos.clone().setY(this.pos.y + 0.9), { count: 14, color: FERN.stone }); burst(this.ctx, 'dust', this.pos.clone(), { count: 12 }); sfx(this.ctx, 'break', this.pos.clone()); this.destroy(); }
  onPlayerContact(player, c) { if (c?.kind === 'stomp') { player.bounce?.(13); return; } try { player.hurt?.(1, { from: this.pos.clone(), knockback: 12 }); } catch (e) {} }
  onHit(hit) { if (hit?.kind === 'explosion') this.smash(); return true; }
}
export const rollingBoulder = M('fern_rolling_boulder', 'Rolling Boulder', 'A rolling temple boulder (spawned by a Boulder Run)', { hidden: true, category: 'obstacles', size: [1.8, 1.8, 1.8], props: { speed: { type: 'number', default: 7 } },
  buildMesh: (part, kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.9; const b = kit.blob(0.9, FERN.stone, undefined, 1, 1, 1); b.position.y = -0.9; spin.add(b); for (let i = 0; i < 3; i++) { const band = kit.torus(0.88, 0.06, FERN.clay); band.rotation.y = (i / 3) * Math.PI; band.position.y = -0.94; spin.add(band); } const gl = kit.box(0.4, 0.4, 0.1, FERN.amber, { emissive: FERN.amber, emissiveIntensity: 0.5 }); gl.position.set(0, -0.2, 0.86); spin.add(gl); return kit.group(spin); },
  create: (p, c) => new RollingBoulder(p, c) });
class BoulderRun extends Mech {
  constructor(part, ctx) { super(part, ctx); this.every = num(part, 'interval', 5); this.cd = num(part, 'delay', 1); this.ch = str(part, 'channel', ''); this.speed = num(part, 'speed', 7); }
  step(dt, ctx) {
    const door = this.refs.door; if (door) door.position.y = Math.max(0, Math.min(1.9, door.position.y + (this.cd < 0.8 ? 4 : -2) * dt));
    if (this.ch && !sig(ctx, this.ch)) return;
    if ((this.cd -= dt) <= 0) { this.cd = this.every; const p = this.world(0, 0.05, 1.4); spawnPart(ctx, 'fern_rolling_boulder', p, this.yaw, { speed: this.speed }); this.sfx('door', { pitch: 0.6 }); try { ctx.camera?.shake?.(0.2, 200); } catch (e) {} }
  }
  onSignal(ch, on) { if (ch === this.ch && on) this.cd = Math.min(this.cd, 0.6); }
}
export const boulderRun = M('fern_boulder_run', 'Boulder Run', 'Temple gate that rolls giant boulders out every few seconds (or when its channel is on)', { category: 'obstacles', size: [3, 3.5, 2], tier: 1, tags: ['boulder', 'temple', 'spawner'],
  props: { interval: { type: 'number', label: 'Every (s)', default: 5, min: 1.5, max: 20, step: 0.5 }, speed: { type: 'number', label: 'Speed', default: 7, min: 3, max: 16 }, delay: { type: 'number', label: 'First delay', default: 1, min: 0, max: 10 }, channel: chanProp('') },
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); for (const sx of [-1, 1]) { const p = F.panel(0.6, 3.2, 1.6, 'stone', 0.06); p.position.x = sx * 1.2; g.add(p); } const lintel = F.panel(3, 0.6, 1.8, 'stone', 0.06); lintel.position.y = 2.9; g.add(lintel); const band = kit.box(3.02, 0.2, 1.82, FERN.clay); band.position.y = 3.1; g.add(band); const face = kit.sphere(0.3, FERN.amber, { emissive: FERN.amber, emissiveIntensity: 0.6 }); face.position.set(0, 3.0, 0.85); g.add(face); const door = kit.group(); const slab = kit.box(1.8, 1.9, 0.2, FERN.stoneDark); door.add(slab); door.position.set(0, 0, 0.6); g.add(door); const back = kit.box(1.8, 2.9, 0.2, FERN.dark); back.position.z = -0.7; g.add(back); const arrow = kit.wedge(0.8, 0.05, 0.8, FERN.lava); arrow.position.set(0, 0.02, 1.6); g.add(arrow); return refsMesh(g, { door }); },
  colliders: () => [box(0.6, 3.2, 1.6, [-1.2, 0, 0]), box(0.6, 3.2, 1.6, [1.2, 0, 0]), box(3, 0.6, 1.8, [0, 2.9, 0]), box(1.8, 2.9, 0.2, [0, 0, -0.7])], create: (p, c) => new BoulderRun(p, c) });

// ================================================================== dart wall
class DartWall extends Mech {
  constructor(part, ctx) { super(part, ctx); this.every = num(part, 'interval', 1.6); this.cd = this.every; this.ch = str(part, 'channel', ''); this.range = num(part, 'range', 10); }
  step(dt, ctx) {
    if (this.ch && !sig(ctx, this.ch)) return;
    const pl = this.playerLocal(); const near = pl && pl.z > 0 && pl.z < this.range && Math.abs(pl.x) < 3 && pl.y > -1 && pl.y < 3;
    if (!near && !this.ch) { this.cd = Math.min(this.cd + dt, 0.6); return; }
    if ((this.cd -= dt) <= 0) { this.cd = this.every; const dir = V3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); for (const x of [-1, 0, 1]) { const from = this.world(x, 0.9 + (x === 0 ? 0.6 : 0), 0.45); ctx.combat?.fire('fern_dart', { from, dir, owner: this }); } this.sfx('whistle', { pitch: 1.7 }); }
    const eyes = this.refs.eyes; if (eyes) eyes.visible = this.cd < 0.5;
  }
}
export const dartWall = M('fern_dart_wall', 'Dart Wall', 'Carved wall that fires darts when you pass in front (or while its channel is on)', { category: 'obstacles', size: [3, 3, 0.8], tags: ['dart', 'trap', 'temple'],
  props: { interval: { type: 'number', label: 'Every (s)', default: 1.6, min: 0.4, max: 8, step: 0.1 }, range: { type: 'number', label: 'Range', default: 10, min: 3, max: 30 }, channel: chanProp('') },
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); g.add(F.panel(3, 3, 0.8, 'stone', 0.06)); for (const x of [-1, 0, 1]) { const head = kit.roundedBox(0.6, 0.6, 0.12, 0.08, FERN.clay); head.position.set(x, 0.6 + (x === 0 ? 0.6 : 0), 0.4); g.add(head); const hole = kit.cyl(0.08, 0.08, 0.1, FERN.tar, 8); hole.rotation.x = Math.PI / 2; hole.position.set(x, 0.9 + (x === 0 ? 0.6 : 0), 0.45); g.add(hole); } const eyes = kit.group(); for (const sx of [-1, 1]) { const e = kit.sphere(0.1, FERN.lava, { emissive: FERN.lava }); e.position.set(sx * 0.6, 2.4, 0.38); eyes.add(e); } eyes.visible = false; g.add(eyes); const top = kit.box(3.02, 0.2, 0.82, FERN.clay); top.position.y = 2.75; g.add(top); return refsMesh(g, { eyes }); },
  colliders: () => [box(3, 3, 0.8)], create: (p, c) => new DartWall(p, c) });

// ================================================================== rising temple floor
class RisingFloor extends Mech {
  constructor(part, ctx) { super(part, ctx); this.rise = num(part, 'rise', 4); this.speed = num(part, 'speed', 1.2); this.ch = str(part, 'channel', ''); this.pause = num(part, 'pause', 2); this.h = 0; this.dirn = 1; this.wait = 0; }
  step(dt, ctx) {
    let target;
    if (this.ch) target = sig(ctx, this.ch) ? this.rise : 0;
    else { if (this.wait > 0) { this.wait -= dt; target = this.h; } else { target = this.dirn > 0 ? this.rise : 0; if (Math.abs(this.h - target) < 1e-3) { this.dirn *= -1; this.wait = this.pause; } } }
    const nh = this.h + Math.sign(target - this.h) * Math.min(Math.abs(target - this.h), this.speed * dt);
    if (nh !== this.h) { this.h = nh; this.setPose(_a.set(this.home.x, this.home.y + this.h, this.home.z)); }
    if (this.refs.glyph) this.refs.glyph.rotation.y += dt * (Math.abs(target - this.h) > 1e-3 ? 2 : 0.2);
  }
}
export const risingFloor = M('fern_rising_floor', 'Rising Temple Floor', 'Glyph-carved floor slab that rises and sinks (auto, or follows its channel)', { size: [4, 1, 4], scaleMode: 'xz', tags: ['platform', 'elevator', 'temple'],
  props: { rise: { type: 'number', label: 'Rise (m)', default: 4, min: 0.5, max: 20, step: 0.5 }, speed: { type: 'number', label: 'Speed', default: 1.2, min: 0.2, max: 6 }, pause: { type: 'number', label: 'Pause', default: 2, min: 0, max: 10 }, channel: chanProp('') },
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); g.add(F.panel(4, 1, 4, 'stone', 0.06)); const ring = kit.torus(1.3, 0.1, FERN.clay); ring.geometry.translate(0, -(1.3 + 0.1), 0); ring.rotation.x = Math.PI / 2; const glyph = kit.group(); const rw = kit.group(ring); rw.position.y = 1.0; kit.trim(rw); glyph.add(rw); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const m = kit.box(0.3, 0.06, 0.3, FERN.amber, { emissive: FERN.amber, emissiveIntensity: 0.4 }); m.position.set(Math.sin(a) * 0.8, 1.0, Math.cos(a) * 0.8); m.rotation.y = a; kit.trim(m, 2); glyph.add(m); } g.add(glyph); return refsMesh(g, { glyph }); },
  editorGizmo: (part, kit) => { const r = part.props?.rise ?? 4; const g = kit.group(); const m = kit.box(4, 0.06, 4, 0xffb02e, { transparent: true, opacity: 0.35 }); m.position.y = r + 1; g.add(m); const l = kit.cyl(0.04, 0.04, r, 0xffb02e, 6); l.position.y = 1; g.add(l); return g; },
  colliders: () => [box(4, 1, 4)], create: (p, c) => new RisingFloor(p, c) });

// ================================================================== vine swing
class VineSwing extends Mech {
  constructor(part, ctx) { super(part, ctx); this.L = num(part, 'length', 4); this.th = 0.25; this.w = 0; this.on = false; this.cd = 0; this.anchorY = this.L + 1; }
  tip(out, th = this.th) { return toWorld(this, V3(0, this.anchorY - Math.cos(th) * this.L, Math.sin(th) * this.L), out); }
  step(dt, ctx) {
    const p = getPlayer(ctx); if (this.cd > 0) this.cd -= dt;
    const g = 9.8 * 1.6;
    if (this.on && p && !p.mounted) {
      const inp = ctx.input || {}; const m = inp.move || { x: 0, z: 0 };
      // pump: stick forward relative to the swing plane (camera-relative)
      const cy = ctx.camera?.yaw ?? 0; const wx = -Math.cos(cy) * (m.x || 0) + Math.sin(cy) * (m.z || 0), wz = Math.sin(cy) * (m.x || 0) + Math.cos(cy) * (m.z || 0);
      const along = wx * Math.sin(this.yaw) + wz * Math.cos(this.yaw);
      this.w += (-(g / this.L) * Math.sin(this.th) + along * 3.2 * Math.cos(this.th)) * dt; this.w *= 1 - 0.15 * dt;
      this.th = Math.max(-1.3, Math.min(1.3, this.th + this.w * dt));
      this.tip(_a); p.pos.set(_a.x, _a.y - 1.3, _a.z); p.vel?.set?.(0, 0, 0); p.yaw = this.yaw + (this.w < 0 ? Math.PI : 0);
      if (inp.jump?.pressed || p.dead) {
        this.on = false; this.cd = 0.6; const tv = this.w * this.L;
        const fx = Math.sin(this.yaw) * Math.cos(this.th) * tv, fz = Math.cos(this.yaw) * Math.cos(this.th) * tv;
        try { p.launch?.({ x: fx * 1.1, y: Math.max(9, Math.sin(this.th) * tv + 9), z: fz * 1.1 }, { lockMs: 250 }); } catch (e) {}
        this.sfx('jump2');
      }
    } else {
      this.on = false;
      this.w += -(g / this.L) * Math.sin(this.th) * dt; this.w *= 1 - 0.4 * dt; this.th += this.w * dt;
      if (Math.abs(this.th) < 0.02 && Math.abs(this.w) < 0.05) this.w += 0.4; // idle sway
      if (p && this.cd <= 0 && !p.mounted && !p.dead) {
        this.tip(_a); const dx = p.pos.x - _a.x, dz = p.pos.z - _a.z, dy = p.pos.y + 1.2 - _a.y;
        if (dx * dx + dz * dz < 0.9 && Math.abs(dy) < 1.1 && !p.grounded) { this.on = true; const v = p.vel ? Math.sin(this.yaw) * p.vel.x + Math.cos(this.yaw) * p.vel.z : 0; this.w = v / this.L; this.sfx('whoosh'); burst(ctx, 'leaf', _a.clone(), { count: 8 }); }
      }
    }
    if (this.refs.vine) this.refs.vine.rotation.x = -this.th;
  }
}
export const vineSwing = M('fern_vine_swing', 'Vine Swing', 'Jump onto the vine to grab it; push forward/back to pump, jump to let go with a big fling', { size: [1.5, 5, 1.5], tags: ['vine', 'swing', 'rope'],
  props: { length: { type: 'number', label: 'Length', default: 4, min: 2, max: 8, step: 0.5 } },
  buildMesh: (part, kit) => { const L = part.props?.length ?? 4; const g = kit.group(); const br = kit.cyl(0.22, 0.22, 3, FERN.mud, 8); br.rotation.z = Math.PI / 2; br.position.set(1.5, L + 1, 0); g.add(br); g.add(kit.at(frond(kit, 1.1, FERN.leaf, 6), -1.2, L + 1.1, 0)); g.add(kit.at(frond(kit, 0.9, FERN.jungle, 5), 1.2, L + 1.1, 0)); const vine = kit.group(); vine.position.y = L + 1; const rope = kit.cyl(0.07, 0.07, L, FERN.jungle, 6); rope.position.y = -L; vine.add(rope); for (let i = 1; i < 5; i++) { const lf = kit.blob(0.12, FERN.leaf, undefined, 1, 0.3, 1.7); lf.position.set(i % 2 ? 0.1 : -0.1, -L * (i / 5), 0); lf.rotation.z = i % 2 ? 0.8 : -0.8; vine.add(lf); } const knot = kit.sphere(0.16, FERN.moss); knot.position.y = -L - 0.15; vine.add(knot); g.add(vine); return refsMesh(g, { vine }); },
  create: (p, c) => new VineSwing(p, c) });

// ================================================================== stone face door (needs N idols)
class StoneFaceDoor extends Mech {
  constructor(part, ctx) { super(part, ctx); this.need = num(part, 'need', 3); this.ch = str(part, 'channel', ''); this.open = 0; this.isOpen = false; }
  step(dt, ctx) {
    const have = fernState(ctx).idols;
    const want = have >= this.need || (this.ch && sig(ctx, this.ch));
    if (want && !this.isOpen) { this.isOpen = true; this.setColEnabled(0, false); this.sfx('door', { pitch: 0.5 }); try { ctx.camera?.shake?.(0.3, 800); } catch (e) {} burst(ctx, 'dust', this.world(0, 0.2, 0.6), { count: 20, size: 2 }); toast(ctx, 'The stone face opens its mouth...'); }
    this.open += ((this.isOpen ? 1 : 0) - this.open) * Math.min(1, dt * 1.5);
    const r = this.refs; if (r.face) { r.face.position.y = -this.open * 3.8; }
    if (r.sockets) r.sockets.forEach((s, i) => { s.visible = i < Math.min(this.need, 5); s.material = i < have ? r.lit : r.unlit; });
  }
}
export const stoneFaceDoor = M('fern_stone_face_door', 'Stone Face Door', 'Giant carved face that sinks away once you have collected enough golden idols (or its channel turns on)', { size: [4, 4.5, 1.2], tier: 1, tags: ['door', 'idol', 'temple', 'gate'],
  props: { need: { type: 'number', label: 'Idols needed', default: 3, min: 1, max: 5, step: 1 }, channel: chanProp('') },
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); for (const sx of [-1, 1]) { const p = F.panel(0.6, 4.5, 1.2, 'stone', 0.05); p.position.x = sx * 2.3; g.add(p); } const lintel = F.panel(5.2, 0.6, 1.2, 'stone', 0.05); lintel.position.y = 4; g.add(lintel);
    const face = kit.group(); g.add(face); const slab = kit.roundedBox(4, 4, 0.8, 0.12, FERN.stone); face.add(slab); const brow = kit.box(3.4, 0.3, 0.3, FERN.stoneDark); brow.position.set(0, 2.7, 0.45); face.add(brow); for (const sx of [-1, 1]) { const e = kit.roundedBox(0.8, 0.45, 0.2, 0.1, FERN.dark); e.position.set(sx * 0.85, 2.2, 0.42); face.add(e); const pu = kit.sphere(0.12, FERN.amber, { emissive: FERN.amber }); pu.position.set(sx * 0.85, 2.2, 0.48); face.add(pu); } const nose = kit.wedge(0.7, 0.9, 0.5, FERN.stoneDark); nose.position.set(0, 1.25, 0.55); face.add(nose); const mouth = kit.roundedBox(2.2, 0.6, 0.2, 0.1, FERN.tar); mouth.position.set(0, 0.45, 0.42); face.add(mouth); for (let i = 0; i < 5; i++) { const t = kit.box(0.25, 0.22, 0.1, FERN.bone); t.position.set(-0.8 + i * 0.4, 0.82, 0.5); face.add(t); } const band = kit.box(4.02, 0.25, 0.82, FERN.clay); band.position.y = 3.4; face.add(band);
    const lit = kit.mat(0xf2c14a, { emissive: 0xf2c14a, emissiveIntensity: 0.9 }), unlit = kit.mat(0x5a5040); const sockets = []; for (let i = 0; i < 5; i++) { const s = kit.sphere(0.16, unlit); s.material = unlit; s.position.set(-1.2 + i * 0.6, 4.2, 0.6); g.add(s); sockets.push(s); }
    return refsMesh(g, { face, sockets, lit, unlit }); },
  colliders: () => [box(4, 4, 0.8), box(0.6, 4.5, 1.2, [-2.3, 0, 0]), box(0.6, 4.5, 1.2, [2.3, 0, 0]), box(5.2, 0.6, 1.2, [0, 4, 0])], create: (p, c) => new StoneFaceDoor(p, c) });

// ================================================================== geyser (water / tar / lava)
class Geyser extends Mech {
  constructor(part, ctx) { super(part, ctx); this.mode = str(part, 'mode', 'water', ['water', 'tar', 'lava']); this.every = num(part, 'interval', 3.5); this.cd = num(part, 'delay', 1); this.power = num(part, 'power', 22); this.ch = str(part, 'channel', ''); this.erupt = 0; this.plugged = 0; }
  step(dt, ctx) {
    const r = this.refs; this.plugT = Math.max(0, (this.plugT ?? 0) - dt);
    // boulders plug the vent
    if (this.plugT <= 0) { const plug = ctx.world?.entitiesInRadius?.(this.world(0, 0.4, 0), 0.9, (e) => e.isProp && e.rec?.id === 'fern_boulder' && !e.carriedBy) || []; if (plug.length) { this.plugT = 0.5; this.plugged = 1; } else this.plugged = 0; }
    if (this.ch && !sig(ctx, this.ch)) { this.erupt = 0; } else if (this.erupt > 0) {
      this.erupt -= dt; const h = this.plugged ? 0.3 : 7;
      if (!this.plugged) {
        const p = getPlayer(ctx); const l = this.playerLocal();
        if (p && l && Math.hypot(l.x, l.z) < 1 && l.y > -0.5 && l.y < h) {
          if (this.mode === 'lava') hurtPlayer(ctx, this.pos.clone(), { knockback: 10 });
          else if (!this._launched) { this._launched = true; try { p.launch?.({ x: 0, y: this.mode === 'tar' ? this.power * 0.5 : this.power, z: 0 }, { lockMs: 150 }); } catch (e) {} }
        }
        for (const e of ctx.world?.entitiesInRadius?.(this.world(0, 1, 0), 1.6, (e) => e.isActor && !e.dead && e !== this) || []) {
          if (e.isProp) { e.impulse?.(_b.set(0, 14 * (e.mass ?? 1), 0)); continue; }
          if (typeof e.flip === 'function') e.flip(); else if (e.body && !e.isProjectile) { e.body.vel.y = Math.max(e.body.vel.y, 12); e.body.grounded = false; }
          if (this.mode === 'lava') try { e.onHit?.({ kind: 'fire', damage: 1, from: this }, ctx); } catch (err) {}
        }
      }
      if (r.col) { r.col.visible = true; r.col.scale.set(1, Math.min(h, (r.col.scale.y || 0.1) + dt * 30), 1); }
    } else {
      this._launched = false; if (r.col) r.col.visible = false;
      if ((this.cd -= dt) <= 0) { this.cd = this.every; this.erupt = 1.3; this.sfx(this.mode === 'lava' ? 'fire' : 'splash', { pitch: 0.7 }); if (r.col) r.col.scale.y = 0.1; burst(ctx, this.mode === 'water' ? 'splash' : this.mode === 'lava' ? 'ember' : 'smoke', this.world(0, 0.5, 0), { count: 16, speed: 6 }); }
      else if (this.cd < 0.7 && r.bub) { r.bub.position.y = 0.25 + Math.abs(Math.sin(this.t * 25)) * 0.12; if (Math.random() < dt * 10) burst(ctx, this.mode === 'water' ? 'bubble' : 'smoke', this.world(0, 0.4, 0), { count: 1 }); }
    }
  }
}
const geyserColor = (m) => (m === 'lava' ? FERN.lava : m === 'tar' ? FERN.tar : 0xbfeaff);
export const geyser = M('fern_geyser', 'Geyser', 'Erupts every few seconds: water launches you sky-high (and flips Ankylos), tar gives a small hop, lava burns. Plug it with a boulder', { size: [2, 0.6, 2], tags: ['geyser', 'launcher', 'water', 'lava'],
  props: { mode: { type: 'select', label: 'Mode', options: ['water', 'tar', 'lava'], default: 'water' }, interval: { type: 'number', label: 'Every (s)', default: 3.5, min: 1, max: 15, step: 0.5 }, power: { type: 'number', label: 'Launch', default: 22, min: 10, max: 40 }, delay: { type: 'number', label: 'First delay', default: 1, min: 0, max: 10 }, channel: chanProp('') },
  buildMesh: (part, kit) => { const mode = part.props?.mode ?? 'water'; const c = geyserColor(mode); const g = kit.group(); const rim = kit.cyl(0.9, 1.0, 0.35, FERN.stoneDark, 12); g.add(rim); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const r = kit.blob(0.25, FERN.stone, undefined, 1, 0.8, 1); r.position.set(Math.sin(a) * 0.95, 0.05, Math.cos(a) * 0.95); g.add(r); } const pool = kit.cyl(0.65, 0.65, 0.06, c, 14, mode === 'lava' ? { emissive: c } : mode === 'water' ? { emissive: 0x204050 } : undefined); pool.position.y = 0.3; g.add(pool); const bub = kit.sphere(0.2, c, mode === 'lava' ? { emissive: c } : undefined); bub.position.y = 0.25; g.add(bub); const col = kit.cyl(0.55, 0.75, 1, c, 12, { transparent: true, opacity: mode === 'tar' ? 0.9 : 0.6, emissive: mode === 'lava' ? c : 0x203040 }); col.position.y = 0.3; col.visible = false; col.castShadow = false; g.add(col); return refsMesh(g, { col, bub }); },
  colliders: () => [cyl(0.95, 0.3)], create: (p, c) => new Geyser(p, c) });

// ================================================================== collapsing tile
class CollapseTile extends Mech {
  constructor(part, ctx) { super(part, ctx); this.isFernTile = true; this.delay = num(part, 'delay', 0.6); this.respawnT = num(part, 'respawn', 4); this.state = 'idle'; this.st = 0; }
  collapse(d = this.delay) { if (this.state !== 'idle') return; this.state = 'shake'; this.st = 0; this.delayNow = d; }
  step(dt, ctx) {
    this.st += dt; const v = this.refs.vis;
    if (this.state === 'idle') { if (this.standing()) this.collapse(); }
    else if (this.state === 'shake') { if (v) { v.position.x = Math.sin(this.st * 60) * 0.05; v.position.y = 0; } if (this.st > this.delayNow) { this.state = 'fall'; this.st = 0; this.setCollidersEnabled(false); this.sfx('break', { volume: 0.5 }); burst(ctx, 'debris', this.world(0, 0.3, 0), { count: 8, color: FERN.stone }); } }
    else if (this.state === 'fall') { if (v) { v.position.y = -this.st * this.st * 12; v.rotation.z = this.st * 0.8; v.visible = this.st < 1.2; } if (this.st > this.respawnT) { this.state = 'back'; this.st = 0; if (v) { v.visible = true; v.position.set(0, 0, 0); v.rotation.set(0, 0, 0); v.scale.setScalar(0.01); } } }
    else if (this.state === 'back') { if (v) v.scale.setScalar(Math.min(1, this.st * 3)); if (this.st > 0.35) { this.state = 'idle'; this.setCollidersEnabled(true); } }
  }
}
export const collapseTile = M('fern_collapse_tile', 'Collapsing Tile', 'Cracked temple tile: shakes, then drops when stood on (Grumblejaw\'s stomps crumble these too). Reforms later', { size: [2, 0.5, 2], tags: ['crumble', 'tile', 'temple', 'boss arena'],
  props: { delay: { type: 'number', label: 'Delay', default: 0.6, min: 0.1, max: 3, step: 0.1 }, respawn: { type: 'number', label: 'Reform (s)', default: 4, min: 1, max: 30 } },
  buildMesh: (part, kit) => { const g = kit.group(); const vis = kit.group(); g.add(vis); vis.add(kit.roundedBox(1.96, 0.5, 1.96, 0.06, 0xb8aa8e)); for (const [x, z, r] of [[0.3, 0.2, 0.5], [-0.4, -0.3, -0.7]]) { const cr = kit.box(1.1, 0.04, 0.05, FERN.dark); cr.position.set(x, 0.49, z); cr.rotation.y = r; vis.add(cr); } const gl = kit.box(0.4, 0.03, 0.4, FERN.clay); gl.position.set(0.55, 0.5, -0.55); vis.add(gl); return refsMesh(g, { vis }); },
  colliders: () => [box(2, 0.5, 2)], create: (p, c) => new CollapseTile(p, c) });

// ================================================================== counterweight log elevator (two linked platforms)
class ElevPlatform extends Mech {
  constructor(part, ctx) { super(part, ctx); this.rideT = 0; }
  step(dt) { if (this.rideT > 0) this.rideT -= dt; if (this.standing()) this.rideT = 0.15; }
}
export const elevPlatform = M('fern_elev_platform', 'Log Platform', 'Platform of a counterweight elevator', { hidden: true, size: [2.4, 0.5, 2.4],
  buildMesh: (part, kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) { const l = kit.cyl(0.3, 0.3, 2.4, i % 2 ? FERN.mud : 0xa8703f, 8); l.rotation.z = Math.PI / 2; l.position.set(1.2, 0.0, -0.9 + i * 0.6); g.add(l); } const bar = kit.box(0.1, 0.1, 2.4, FERN.clay); bar.position.y = 0.3; g.add(bar); const loop = kit.torus(0.3, 0.05, FERN.bone); loop.position.y = 0.3; g.add(loop); return g; },
  colliders: () => [box(2.4, 0.5, 2.4, [0, -0.25, 0])], create: (p, c) => new ElevPlatform(p, c) });
class LogElevator extends Mech {
  constructor(part, ctx) { super(part, ctx); this.travel = num(part, 'travel', 4); this.s = 0; this.v = 0; this.plats = null; this.h0 = 0.5 + this.travel / 2; }
  step(dt, ctx) {
    if (!this.plats) { this.plats = [-1.6, 1.6].map((x) => spawnPart(ctx, 'fern_elev_platform', this.world(x, this.h0, 0), this.yaw)); }
    const [A, B] = this.plats; if (!A || !B) return;
    const push = (A.rideT > 0 ? 1 : 0) - (B.rideT > 0 ? 1 : 0);
    this.v += (push * 6 - this.v * 2.5) * dt; this.s = Math.max(-1, Math.min(1, this.s + this.v * dt * 0.6)); if (Math.abs(this.s) >= 1) this.v = 0;
    const off = (this.s * this.travel) / 2;
    A.setPose(this.world(-1.6, this.h0 - off, 0), this.yaw); B.setPose(this.world(1.6, this.h0 + off, 0), this.yaw);
    const r = this.refs; if (r.ropes) { r.ropes[0].scale.y = (this.travel + 1.5 - (this.h0 - off)) / (this.travel + 1.5); r.ropes[1].scale.y = (this.travel + 1.5 - (this.h0 + off)) / (this.travel + 1.5); }
    if (r.wheel) r.wheel.rotation.z = this.s * 3;
  }
  dispose() { for (const p of this.plats || []) { try { p && this.ctx.despawn(p); } catch (e) {} } }
}
export const logElevator = M('fern_log_elevator', 'Counterweight Log Elevator', 'Two log platforms on one rope: stand on one and it sinks while the other rises', { size: [5.6, 6, 2.6], tier: 1, tags: ['elevator', 'lift', 'counterweight'],
  props: { travel: { type: 'number', label: 'Travel', default: 4, min: 1, max: 10, step: 0.5 } },
  buildMesh: (part, kit) => { const T = part.props?.travel ?? 4; const H = T + 2; const g = kit.group(); for (const sx of [-1, 1]) { const p = kit.cyl(0.18, 0.22, H, FERN.mud, 8); p.position.set(sx * 3.0, 0, -1.4); g.add(p); } const beam = kit.cyl(0.2, 0.2, 6.4, 0xa8703f, 8); beam.rotation.z = Math.PI / 2; beam.position.set(3.2, H, -1.4); g.add(beam); const wheel = kit.group(); wheel.position.set(0, H - 0.1, -1.4); const wh = kit.cyl(0.6, 0.6, 0.2, FERN.clay, 14); wh.rotation.x = Math.PI / 2; wh.position.z = -0.1; wheel.add(wh); for (let i = 0; i < 3; i++) { const s = kit.box(1.1, 0.1, 0.25, FERN.bone); s.rotation.z = (i / 3) * Math.PI; wheel.add(s); } g.add(wheel); const ropes = []; for (const sx of [-1, 1]) { const rp = kit.group(); rp.position.set(sx * 1.6, T + 1.5, 0); const r = kit.cyl(0.04, 0.04, T + 1.5, 0xd8c090, 6); r.position.y = -(T + 1.5); rp.add(r); g.add(rp); ropes.push(rp); const top = kit.cyl(0.04, 0.04, 1.5, 0xd8c090, 6); top.rotation.x = -Math.PI / 2 + 0.3; top.position.set(sx * 1.6, T + 1.5, 0); top.userData.passable='rope'; g.add(top); } return refsMesh(g, { ropes, wheel }); },
  editorGizmo: (part, kit) => { const T = part.props?.travel ?? 4; const g = kit.group(); for (const sx of [-1, 1]) { const m = kit.box(2.4, 0.4, 2.4, 0xa8703f, { transparent: true, opacity: 0.45 }); m.position.set(sx * 1.6, T / 2 + 0.1, 0); g.add(m); } return g; },
  colliders: part => {
    const h=(part.props?.travel??4)+2;
    return [cyl(.2,h,[-3,0,-1.4]),cyl(.2,h,[3,0,-1.4]),box(6.4,.4,.4,[0,h-.2,-1.4]),box(1,1,.2,[0,h-.6,-1.4])];
  }, create: (p, c) => new LogElevator(p, c) });

// ================================================================== egg nest (deliver eggs) + incubator (hatch pals)
const eggMesh = (kit, s = 1) => { const e = kit.blob(0.3 * s, 0xf6efd8, undefined, 0.85, 1.2, 0.85); const g = kit.group(e); for (const [x, y, z] of [[0.15, 0.3, 0.16], [-0.12, 0.45, 0.17], [0.0, 0.2, -0.22]]) { const sp = kit.sphere(0.05 * s, FERN.clay); sp.position.set(x * s, y * s, z * s); g.add(sp); } return g; };
class EggNest extends Mech {
  constructor(part, ctx) { super(part, ctx); this.fernNest = true; this.need = num(part, 'need', 3); this.eggs = num(part, 'start', 0); this.ch = str(part, 'channel', ''); this.scan = 0; this.done = false; this.hatch = bool(part, 'hatch', false); }
  takeEgg() { if (this.eggs > 0) { this.eggs--; this.done = false; setSig(this.ctx, this.ch, false); } }
  accept(e, ctx) {
    try { ctx.despawn(e); } catch (err) {}
    this.eggs++; this.sfx('coin', { pitch: 0.7 }); burst(ctx, 'sparkle', this.world(0, 0.8, 0), { count: 14, color: FERN.amber }); try { ctx.objectives?.report?.('deliver', { tag: 'egg' }); ctx.game?.addCoins?.(2); } catch (err) {}
    if (!this.done && this.eggs >= this.need) { this.done = true; setSig(ctx, this.ch, true); toast(ctx, 'Nest complete! A happy roar echoes...'); this.sfx('star'); burst(ctx, 'confetti', this.world(0, 1, 0), { count: 30 }); roar(ctx, this.world(0, 0.5, 0), 1, 6); }
    else if (!this.done) toast(ctx, `Egg delivered (${this.eggs}/${this.need})`);
  }
  step(dt, ctx) {
    if ((this.scan -= dt) <= 0) { this.scan = 0.2; for (const e of ctx.world?.entitiesInRadius?.(this.world(0, 0.5, 0), 1.7, (e) => e.isProp && e.rec?.id === 'fern_dino_egg' && !e.carriedBy && e.alive) || []) this.accept(e, ctx); }
    const r = this.refs; if (r.eggs) r.eggs.forEach((e, i) => { e.visible = i < this.eggs; e.rotation.z = Math.sin(this.t * 3 + i) * 0.08; });
  }
}
export const eggNest = M('fern_egg_nest', 'Dino Nest', 'Twig nest: carry Dino Eggs here. Turns its channel on when full', { size: [3, 1, 3], tags: ['nest', 'egg', 'deliver', 'goal'],
  props: { need: { type: 'number', label: 'Eggs needed', default: 3, min: 1, max: 5, step: 1 }, start: { type: 'number', label: 'Eggs at start', default: 0, min: 0, max: 5, step: 1 }, channel: chanProp('A') },
  buildMesh: (part, kit) => { const g = kit.group(); const base = kit.cyl(1.4, 1.2, 0.35, FERN.mud, 14); g.add(base); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const t = kit.cyl(0.06, 0.06, 1.2, i % 2 ? 0xa8703f : 0x7a5030, 5); t.rotation.z = Math.PI / 2; t.geometry.translate(0, -0.6, 0); t.rotation.y = a + 0.4; t.position.set(Math.sin(a) * 1.2, 0.45, Math.cos(a) * 1.2); const tw = kit.group(t); tw.position.y = 0; g.add(tw); } const ring = kit.torus(1.2, 0.25, 0x8a6038); ring.geometry.translate(0, -(1.2 + 0.25), 0); ring.rotation.x = Math.PI / 2; const rw = kit.group(ring); rw.position.y = 0.4; g.add(rw); const fl = kit.cyl(0.95, 0.95, 0.05, FERN.leaf, 14); fl.position.y = 0.36; g.add(fl); const eggs = []; for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const e = eggMesh(kit); e.position.set(Math.sin(a) * 0.45, 0.4, Math.cos(a) * 0.45); e.visible = i < num(part, 'start', 0); g.add(e); eggs.push(e); } return refsMesh(g, { eggs }); },
  colliders: () => [cyl(1.42, 0.6)], create: (p, c) => new EggNest(p, c) });
const CREATURES = ['fern_nipper', 'fern_sabre_cub', 'fern_compy', 'fern_bonkhead', 'fern_spitter_frill', 'fern_trilo_roller', 'fern_terror_bird'];
class Incubator extends Mech {
  constructor(part, ctx) { super(part, ctx); this.kind = str(part, 'creature', 'fern_nipper', CREATURES); this.hatchT = -1; this.scan = 0; }
  step(dt, ctx) {
    const r = this.refs;
    if (this.hatchT >= 0) {
      this.hatchT += dt; if (r.egg) { r.egg.visible = true; r.egg.rotation.z = Math.sin(this.hatchT * (10 + this.hatchT * 10)) * 0.2 * this.hatchT; }
      if (this.hatchT > 2.5) { this.hatchT = -1; if (r.egg) r.egg.visible = false; const e = spawnPart(ctx, this.kind, this.world(0, 1.0, 1.2), this.yaw, { tamed: true }); if (e?.makeTame && !e.tamed) e.makeTame(); burst(ctx, 'confetti', this.world(0, 1, 0), { count: 24 }); this.sfx('oneup'); toast(ctx, 'An egg hatched: a new pal!'); }
      return;
    }
    if ((this.scan -= dt) <= 0) { this.scan = 0.25; const eggs = ctx.world?.entitiesInRadius?.(this.world(0, 0.8, 0), 1.6, (e) => e.isProp && e.rec?.id === 'fern_dino_egg' && !e.carriedBy && e.alive) || []; if (eggs.length) { try { ctx.despawn(eggs[0]); } catch (e) {} this.hatchT = 0; this.sfx('fire', { pitch: 1.4 }); } }
    if (r.glow) r.glow.scale.setScalar(1 + Math.sin(this.t * 3) * 0.08);
  }
}
export const incubator = M('fern_egg_incubator', 'Egg Incubator', 'Warm lava-stone basin: drop a Dino Egg in to hatch a friendly pal that follows and protects you', { size: [2.2, 1.6, 2.2], tier: 1, tags: ['egg', 'hatch', 'pal', 'nest'],
  props: { creature: { type: 'select', label: 'Hatches', options: CREATURES, default: 'fern_nipper' } },
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); const b = kit.cyl(1.0, 0.8, 0.7, FERN.stoneDark, 10); g.add(b); const glow = kit.cyl(0.8, 0.8, 0.08, FERN.lava, 14, { emissive: FERN.lava }); glow.position.y = 0.66; g.add(glow); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; const p = kit.cyl(0.1, 0.12, 1.5, FERN.bone, 6); p.position.set(Math.sin(a) * 1.0, 0, Math.cos(a) * 1.0); g.add(p); const t = kit.sphere(0.13, FERN.amber, { emissive: FERN.amber }); t.position.set(Math.sin(a) * 1.0, 1.5, Math.cos(a) * 1.0); g.add(t); } const egg = eggMesh(kit, 1.1); egg.position.y = 0.7; egg.visible = false; g.add(egg); const straw = kit.torus(0.7, 0.12, FERN.sand); straw.geometry.translate(0, -(0.7 + 0.12), 0); straw.rotation.x = Math.PI / 2; const sw = kit.group(straw); sw.position.y = 0.6; g.add(sw); return refsMesh(g, { egg, glow }); },
  colliders: () => [cyl(1.0, 0.7)], create: (p, c) => new Incubator(p, c) });

// ================================================================== stampede (trigger + runners)
class Runner extends Mech {
  constructor(part, ctx) { super(part, ctx); this.speed = num(part, 'speed', 11); this.dist = num(part, 'dist', 30); this.friendly = bool(part, 'friendly', false); this.gone = 0; this.dir = V3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.fr = this.object3D.userData.fern; this.hitSet = new Set(); }
  step(dt, ctx) {
    const d = this.speed * dt; this.gone += d; _a.copy(this.pos).addScaledVector(this.dir, d);
    const gy = ctx.world?.groundAt?.(_a.x, _a.z, _a.y + 1.5, 4); if (gy) _a.y += (gy.y - _a.y) * Math.min(1, dt * 12); else _a.y -= 10 * dt;
    this.setPose(_a, this.yaw);
    animDino(this.fr, this.t, 1, { rate: 16, amp: 0.8 });
    if (Math.random() < dt * 6) burst(ctx, 'dust', this.pos.clone(), { count: 2 });
    if (this.gone > this.dist || sceneHeight(ctx,this.pos) < (ctx.level?.settings?.killY ?? -30)) { burst(ctx, 'poof', this.pos.clone().setY(this.pos.y + 1), { count: 8 }); this.destroy(); return; }
    const p = getPlayer(ctx);
    if (!this.friendly && p && !p.mounted) { const l = this.playerLocal(); if (l && Math.abs(l.x) < 1 && Math.abs(l.z) < 1.4 && l.y > -0.5 && l.y < 2) { const sx = l.x >= 0 ? 1 : -1; _b.set(Math.cos(this.yaw) * sx * 9 + this.dir.x * 6, 9, -Math.sin(this.yaw) * sx * 9 + this.dir.z * 6); try { if (p.hurt?.(1, { from: this.pos.clone(), knockback: 10 }) === false) p.launch?.(_b); } catch (e) {} } }
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, 1.5, (e) => e.isActor && !e.dead && !e.dying && !this.hitSet.has(e) && !e.isProp && !e.isProjectile && !e.isMount && (this.friendly ? e.isEnemy : !e.isEnemy || true)) || []) { if (!this.friendly && !e.isEnemy) continue; this.hitSet.add(e); try { e.onHit?.({ kind: 'blunt', damage: this.friendly ? 2 : 0, knock: 10, from: this.friendly ? ctx.player : this, dir: this.dir.clone() }, ctx); } catch (err) {} }
  }
}
export const stampedeRunner = M('fern_stampede_runner', 'Stampede Runner', 'Herd beast running in a stampede', { hidden: true, size: [1.4, 1.6, 2.4], props: {},
  buildMesh: (part, kit) => { const r = dino(kit, { color: (part.props?.friendly ? FERN.amber : 0x8a9a5a), accent: FERN.clay, r: 0.55, len: 0.75, legH: 0.55, legR: 0.12, head: 0.32, snout: 0.25, horns: 3, frill: true, tail: 0.9, eyes: 'angry', teeth: false }); r.g.userData.fern = r.refs; return r.g; },
  create: (p, c) => new Runner(p, c) });
class StampedeTrigger extends Mech {
  constructor(part, ctx) { super(part, ctx); this.n = num(part, 'count', 6); this.cd = 0; this.waves = []; this.again = num(part, 'rearm', 8); }
  onContact(player, c, ctx) { if (c?.kind === 'overlap' && this.cd <= 0) this.go(ctx); }
  go(ctx) { this.cd = this.again; toast(ctx, 'STAMPEDE!'); this.sfx('roar', { pitch: 0.7 }); try { ctx.camera?.shake?.(0.4, 1200); } catch (e) {} for (let i = 0; i < this.n; i++) this.waves.push({ t: i * 0.35 + Math.random() * 0.2, x: (Math.random() - 0.5) * 7 }); }
  step(dt, ctx) { if (this.cd > 0) this.cd -= dt; for (let i = this.waves.length - 1; i >= 0; i--) { const w = this.waves[i]; w.t -= dt; if (w.t <= 0) { this.waves.splice(i, 1); spawnPart(ctx, 'fern_stampede_runner', this.world(w.x, 0.2, -12), this.yaw, { speed: 11 + Math.random() * 3, dist: 28 }); } } }
}
export const stampedeTrigger = M('fern_stampede_trigger', 'Stampede Trigger', 'Invisible tripwire (shown as a herd sign): step in and a herd thunders along the arrow from 12 m behind. Dodge them!', { size: [8, 2, 2], tier: 1, tags: ['stampede', 'herd', 'trigger', 'set-piece'],
  props: { count: { type: 'number', label: 'Herd size', default: 6, min: 1, max: 14, step: 1 }, rearm: { type: 'number', label: 'Rearm (s)', default: 8, min: 2, max: 60 } },
  buildMesh: (part, kit) => { const g = kit.group(); const post = kit.cyl(0.08, 0.08, 1.6, FERN.mud, 6); post.position.x = 4.2; g.add(post); const sign = kit.roundedBox(0.9, 0.6, 0.1, 0.05, FERN.clay); sign.position.set(4.2, 1.3, 0); g.add(sign); const hoof = kit.cyl(0.18, 0.18, 0.04, FERN.bone, 10); hoof.rotation.x = Math.PI / 2; hoof.position.set(4.2, 1.45, 0.06); g.add(hoof); const vine = kit.box(8, 0.05, 0.05, FERN.jungle); vine.position.y = 0.25; g.add(vine); for (let i = 0; i < 3; i++) { const a = kit.wedge(0.5, 0.04, 0.6, FERN.lava); a.position.set(-2 + i * 2, 0.02, 0); g.add(a); } return g; },
  editorGizmo: (part, kit) => { const g = kit.group(); const l = kit.box(7, 0.05, 12, 0xff5a1f, { transparent: true, opacity: 0.2 }); l.position.z = -6; g.add(l); return g; },
  colliders: () => [sensor(8, 2, 2)], create: (p, c) => new StampedeTrigger(p, c) });

// ================================================================== pitfall trap
class Pitfall extends Mech {
  constructor(part, ctx) { super(part, ctx); this.state = 'idle'; this.st = 0; }
  step(dt, ctx) {
    this.st += dt; const c = this.refs.cover;
    if (this.state === 'idle' && this.standing()) { this.state = 'arm'; this.st = 0; this.sfx('break', { pitch: 1.5, volume: 0.4 }); }
    else if (this.state === 'arm') { if (c) c.position.y = -Math.sin(this.st * 50) * 0.03; if (this.st > 0.25) { this.state = 'open'; this.st = 0; this.setColEnabled(0, false); burst(ctx, 'leaf', this.world(0, 0.2, 0), { count: 16 }); } }
    else if (this.state === 'open') { if (c) { c.position.y = -this.st * 6; c.visible = this.st < 0.5; } if (this.st > 3) { this.state = 'idle'; this.setColEnabled(0, true); if (c) { c.visible = true; c.position.y = 0; } } }
  }
}
export const pitfall = M('fern_pitfall', 'Pitfall Trap', 'Leaf-covered hole that looks like solid ground. Place it over a pit!', { size: [2, 0.3, 2], tags: ['trap', 'pit', 'hidden'],
  buildMesh: (part, kit) => { const g = kit.group(); const cover = kit.group(); g.add(cover); const mat = kit.roundedBox(2, 0.2, 2, 0.05, FERN.jungle); cover.add(mat); for (let i = 0; i < 6; i++) { const l = kit.blob(0.25, i % 2 ? FERN.leaf : 0x4fa83f, undefined, 1, 0.2, 1.8); l.position.set(Math.sin(i * 2.1) * 0.6, 0.18, Math.cos(i * 1.7) * 0.6); l.rotation.y = i; cover.add(l); } for (const sx of [-1, 1]) { const s = kit.cyl(0.04, 0.04, 2, FERN.mud, 5); s.rotation.x = Math.PI / 2; s.position.set(sx * 0.5, 0.2, -1); cover.add(s); } return refsMesh(g, { cover }); },
  colliders: () => [box(2, 0.25, 2)], create: (p, c) => new Pitfall(p, c) });

// ================================================================== catapult palm
class CatapultPalm extends Mech {
  constructor(part, ctx) { super(part, ctx); this.power = num(part, 'power', 20); this.state = 'idle'; this.st = 0; }
  step(dt, ctx) {
    this.st += dt; const r = this.refs;
    const inCup = () => { const l = this.playerLocal(); return l && Math.hypot(l.x, l.z + 0.2) < 1.0 && l.y > -0.2 && l.y < 1.4; };
    if (this.state === 'idle') { if (r.arm) r.arm.rotation.x = Math.sin(this.t * 2) * 0.02; if (inCup() && getPlayer(ctx)?.grounded) { this.state = 'wind'; this.st = 0; this.sfx('spring', { pitch: 0.6 }); }
      // props in the cup get flung too
      if (Math.random() < dt * 4) for (const e of ctx.world?.entitiesInRadius?.(this.world(0, 0.6, -0.2), 0.9, (e) => e.isProp && !e.carriedBy) || []) { this.state = 'wind'; this.st = 0; } }
    else if (this.state === 'wind') { if (r.arm) r.arm.rotation.x = -this.st * 0.6; if (this.st > 0.35) { this.state = 'fling'; this.st = 0; this.fling(ctx); } }
    else if (this.state === 'fling') { if (r.arm) r.arm.rotation.x = -0.2 + Math.sin(this.st * 20) * Math.exp(-this.st * 4) * 0.6 + this.st * 0.0; if (this.st > 1.2) this.state = 'idle'; }
  }
  fling(ctx) {
    const f = this.power; _b.set(Math.sin(this.yaw) * f * 0.55, f, Math.cos(this.yaw) * f * 0.55);
    if (this.playerLocal() && Math.hypot(this.playerLocal().x, this.playerLocal().z + 0.2) < 1.2) { try { getPlayer(ctx)?.launch?.(_b, { lockMs: 400 }); } catch (e) {} }
    for (const e of ctx.world?.entitiesInRadius?.(this.world(0, 0.6, -0.2), 1.2, (e) => e.isProp && !e.carriedBy) || []) e.impulse?.(_c.copy(_b).multiplyScalar(e.mass ?? 1));
    this.sfx('cannon', { pitch: 1.3 }); burst(ctx, 'leaf', this.world(0, 1, 0), { count: 20, speed: 8 });
  }
}
export const catapultPalm = M('fern_catapult_palm', 'Catapult Palm', 'Bent palm with a leafy cup: step in and it flings you (or any prop) up and forward', { size: [2, 3, 3.5], tags: ['launcher', 'palm', 'catapult'],
  props: { power: { type: 'number', label: 'Power', default: 20, min: 10, max: 36 } },
  buildMesh: (part, kit) => { const g = kit.group(); const stump = kit.cyl(0.35, 0.45, 0.6, FERN.mud, 10); stump.position.z = -1.6; g.add(stump); const arm = kit.group(); arm.position.set(0, 0.5, -1.6); g.add(arm); for (let i = 0; i < 6; i++) { const a = (i / 5) * Math.PI * 0.9; const s = kit.cyl(0.16, 0.18, 0.5, i % 2 ? FERN.mud : 0xa8703f, 8); s.position.set(0, Math.sin(a) * 1.4, -Math.cos(a) * 1.0 + 1.0 - 0.1); s.rotation.x = a - Math.PI / 2; arm.add(s); } const cup = kit.group(); cup.position.set(0, 0.05, 1.4); arm.add(cup); const c = kit.blob(0.7, FERN.jungle, undefined, 1, 0.35, 1); c.position.y = -0.1; cup.add(c); cup.add(kit.at(frond(kit, 0.9, FERN.leaf, 7), 0, 0, 0)); g.add(kit.at(kit.wedge(0.5, 0.04, 0.6, FERN.lava), 0, 0.02, 1.4)); return refsMesh(g, { arm }); },
  colliders: () => [cyl(0.45, 0.6, [0, 0, -1.6])], create: (p, c) => new CatapultPalm(p, c) });

// ================================================================== cuttable rope bridge
class RopeBridge extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cut = 0; this.poundable = true; }
  onHit(hit, ctx) { if (this.cut > 0) return; if (['slash', 'fire', 'explosion'].includes(hit?.kind)) { this.cut = 6; this.setCollidersEnabled(false); this.sfx('break'); burst(ctx || this.ctx, 'debris', this.world(0, 0.2, 0), { count: 14, color: 0xc89058 }); toast(this.ctx, 'Snip! The rope bridge falls'); } }
  step(dt) {
    const r = this.refs; const st = this.standing();
    if (this.cut > 0) { this.cut -= dt; const k = Math.min(1, (6 - this.cut) * 2); if (r.left) r.left.rotation.x = k * 1.4; if (r.right) r.right.rotation.x = -k * 1.4; if (this.cut <= 0) { this.setCollidersEnabled(true); if (r.left) r.left.rotation.x = 0; if (r.right) r.right.rotation.x = 0; } return; }
    const sag = st ? 0.18 : 0.04; if (r.deck) r.deck.position.y += ((-sag + Math.sin(this.t * 2) * 0.03) - r.deck.position.y) * Math.min(1, dt * 6);
  }
}
export const ropeBridge = M('fern_rope_bridge', 'Rope Bridge', 'Swaying rope-and-plank bridge. Slash, burn or blow up its ropes to drop it (it re-ties itself)', { size: [2, 1.5, 8], tags: ['bridge', 'rope', 'cuttable'],
  buildMesh: (part, kit) => { const g = kit.group(); const deck = kit.group(); g.add(deck); const left = kit.group(); left.position.z = -4; const right = kit.group(); right.position.z = 4; deck.add(left, right); for (let i = 0; i < 14; i++) { const z = -3.7 + i * 0.57; const pl = kit.roundedBox(1.8, 0.1, 0.42, 0.03, i % 2 ? 0xc89058 : 0xb87a48); pl.position.set(0, 0.2 - Math.sin(((i + 0.5) / 14) * Math.PI) * 0.15, 0); if (z < 0) { pl.position.z = z + 4; left.add(pl); } else { pl.position.z = z - 4; right.add(pl); } } for (const sx of [-1, 1]) { for (const zz of [-4, 4]) { const post = kit.cyl(0.08, 0.1, 1.3, FERN.mud, 6); post.position.set(sx * 0.95, 0, zz); g.add(post); } const rail = kit.cyl(0.035, 0.035, 8, 0xd8c090, 6); rail.rotation.x = Math.PI / 2; rail.position.set(sx * 0.95, 1.05, -4); g.add(rail); } return refsMesh(g, { deck, left, right }); },
  colliders: () => [box(1.9, 0.3, 8)], create: (p, c) => new RopeBridge(p, c) });

// ================================================================== amber prison (free a creature)
class AmberPrison extends Mech {
  constructor(part, ctx) { super(part, ctx); this.hp = 3; this.kind = str(part, 'creature', 'fern_sabre_cub', CREATURES); this.broken = false; this.poundable = true; }
  onHit(hit, ctx) {
    if (this.broken || !['fire', 'blunt', 'explosion', 'pound', 'crush', 'slash', 'pierce', 'ball', 'shot', 'magic'].includes(hit?.kind)) return;
    this.hp -= ['fire', 'explosion', 'crush'].includes(hit.kind) ? 3 : 1; this.sfx('clang', { pitch: 1.4 }); burst(this.ctx, 'sparkle', this.world(0, 1, 0), { count: 8, color: FERN.amber }); this.shakeT = 0.25;
    if (this.hp <= 0) { this.broken = true; this.setCollidersEnabled(false); this.sfx('break'); burst(this.ctx, 'debris', this.world(0, 1, 0), { count: 20, color: FERN.amber }); if (this.refs.block) this.refs.block.visible = false; spawnPart(this.ctx, this.kind, this.world(0, 0.3, 0), this.yaw, { tamed: true }); toast(this.ctx, 'Freed from the amber: a grateful new pal!'); }
  }
  step(dt) { if (this.shakeT > 0) { this.shakeT -= dt; if (this.refs.block) this.refs.block.position.x = Math.sin(this.t * 70) * 0.05; } }
}
export const amberPrison = M('fern_amber_prison', 'Amber Prison', 'A creature frozen in amber. Smash it (3 hits, fire is faster) to free a tame pal', { size: [2, 2, 2], tier: 1, tags: ['amber', 'pal', 'rescue', 'breakable'],
  props: { creature: { type: 'select', label: 'Creature', options: CREATURES, default: 'fern_sabre_cub' } },
  buildMesh: (part, kit) => { const g = kit.group(); const block = kit.group(); g.add(block); const kindId = part.props?.creature ?? 'fern_sabre_cub'; const d = enemyDefs.find((x) => x?.id === kindId); if (d?.buildMesh) { try { const inner = d.buildMesh({ ...part, type: kindId, props: {} }, kit); const s = 1.2 / Math.max(1, ...(d.size || [1, 1, 1])); inner.scale.setScalar(s); inner.position.y = 0.25; block.add(inner); } catch (e) {} } const b = kit.roundedBox(2, 2, 2, 0.3, FERN.amber, { transparent: true, opacity: 0.55, emissive: 0x804000, emissiveIntensity: 0.3 }); b.castShadow = false; block.add(b); for (let i = 0; i < 3; i++) { const c = kit.box(0.04, 1.4, 0.04, 0xfff0c0, { transparent: true, opacity: 0.7 }); c.position.set(-0.7 + i * 0.6, 0.3, 1.01); c.rotation.z = 0.3 - i * 0.25; block.add(c); } return refsMesh(g, { block }); },
  colliders: () => [box(2, 2, 2)], create: (p, c) => new AmberPrison(p, c) });

// ================================================================== fossil dig site
const LOOT = ['coins', 'egg', 'idol', 'token', 'meat', 'boulder'];
class FossilDig extends Mech {
  constructor(part, ctx) { super(part, ctx); this.left = num(part, 'digs', 3); this.loot = str(part, 'loot', 'coins', LOOT); this.poundable = true; this.cd = 0; }
  onHit(hit) { if (hit?.kind === 'pound' || hit?.kind === 'crush' || hit?.kind === 'blunt' || hit?.kind === 'explosion') this.dig(); }
  onContact(player, c) { if ((c?.kind === 'ground' || c?.kind === 'stomp') && player.isPounding) this.dig(); }
  dig() {
    const ctx = this.ctx; if (this.left <= 0 || this.cd > 0) return; this.cd = 0.4; this.left--;
    const p = this.world(0, 0.8, 0); burst(ctx, 'dust', p, { count: 16, speed: 5 }); burst(ctx, 'debris', p, { count: 8, color: FERN.mud }); this.sfx('pound');
    for (let i = 0; i < 3; i++) spawnPart(ctx, 'fern_amber_coin', p, 0, {}, V3((Math.random() - 0.5) * 6, 8, (Math.random() - 0.5) * 6));
    if (this.left <= 0) { const id = { coins: 'fern_amber_gem', egg: 'fern_dino_egg', idol: 'fern_idol', token: 'fern_token', meat: 'fern_meat', boulder: 'fern_boulder' }[this.loot]; spawnPart(ctx, id, this.world(0, 0.6, 0), 0, { pop: true }); toast(ctx, 'You dug something up!'); }
    if (this.refs.mound) this.refs.mound.scale.y = 0.3 + 0.7 * (this.left / 3);
  }
  step(dt) { if (this.cd > 0) this.cd -= dt; if (this.refs.bones) this.refs.bones.visible = this.left > 0; }
}
export const fossilDig = M('fern_fossil_dig', 'Fossil Dig Site', 'Dirt mound with bones poking out: ground-pound (or smash) it to dig up amber, then a prize', { size: [2.4, 1, 2.4], tags: ['dig', 'fossil', 'treasure'],
  props: { loot: { type: 'select', label: 'Prize', options: LOOT, default: 'coins' }, digs: { type: 'number', label: 'Digs', default: 3, min: 1, max: 6, step: 1 } },
  buildMesh: (part, kit) => { const g = kit.group(); const mound = kit.blob(1.1, FERN.mud, undefined, 1, 0.45, 1); g.add(mound); const bones = kit.group(); g.add(bones); for (const [x, z, r] of [[0.3, 0.2, 0.6], [-0.4, -0.1, -0.9], [0.1, -0.5, 0.2]]) { const b = kit.cyl(0.07, 0.07, 0.8, FERN.bone, 6); b.rotation.z = r; b.position.set(x, 0.55, z); bones.add(b); for (const s of [-1, 1]) { const k = kit.sphere(0.1, FERN.bone); k.position.set(x + Math.sin(-r) * 0.4 * s, 0.55 + 0.4 + Math.cos(r) * 0.4 * s - 0.4, z); bones.add(k); } } const shovel = kit.group(); const h = kit.cyl(0.04, 0.04, 1.2, FERN.mud, 5); shovel.add(h); const bl = kit.roundedBox(0.3, 0.35, 0.05, 0.03, FERN.stone); bl.position.y = -0.1; shovel.add(bl); shovel.position.set(1.1, 0, 0.3); shovel.rotation.z = 0.3; g.add(shovel); return refsMesh(g, { mound, bones }); },
  colliders: () => [cyl(1.0, 0.5)], create: (p, c) => new FossilDig(p, c) });

// ================================================================== compy nest (swarm spawner)
class CompyNest extends Mech {
  constructor(part, ctx) { super(part, ctx); this.n = num(part, 'count', 5); this.kids = []; this.cd = 0; }
  step(dt, ctx) {
    this.kids = this.kids.filter((k) => k && k.alive !== false && !k.dead);
    const p = getPlayer(ctx); if (!p) return; if (this.cd > 0) { this.cd -= dt; return; }
    if (this.kids.length === 0 && p.pos.distanceTo(this.pos) < 14) { this.cd = 10; for (let i = 0; i < this.n; i++) { const a = (i / this.n) * Math.PI * 2; const e = spawnPart(ctx, 'fern_compy', this.world(Math.sin(a) * 0.8, 0.5, Math.cos(a) * 0.8), a, inheritBorrow(this.part)); if (e) { if (e.body) e.body.vel.set(Math.sin(a) * 4, 7, Math.cos(a) * 4); this.kids.push(e); } } this.sfx('whistle', { pitch: 2 }); burst(ctx, 'leaf', this.world(0, 0.5, 0), { count: 12 }); }
  }
}
export const compyNest = M('fern_compy_nest', 'Compy Swarm Nest', 'Grassy burrow: a swarm of chirpy Compies bursts out when you come close (refills later)', { category: 'enemies', size: [2, 0.8, 2], tags: ['swarm', 'spawner', 'compy'],
  props: { count: { type: 'number', label: 'Swarm size', default: 5, min: 1, max: 10, step: 1 } },
  buildMesh: (part, kit) => { const g = kit.group(); const m = kit.blob(1, FERN.moss, undefined, 1, 0.35, 1); g.add(m); const hole = kit.cyl(0.4, 0.4, 0.06, FERN.tar, 12); hole.position.y = 0.66; g.add(hole); g.add(kit.at(frond(kit, 0.7, FERN.leaf, 6), 0, 0.5, 0)); return g; },
  colliders: () => [cyl(0.9, 0.5)], create: (p, c) => new CompyNest(p, c) });

// ================================================================== roar stone
class RoarStone extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.poundable = true; this.rank = num(part, 'rank', 3); }
  onHit(hit) { if (hit?.kind === 'pound' || hit?.kind === 'blunt' || hit?.kind === 'slash') this.blow(); }
  onContact(player, c) { if (c?.kind === 'ground' || c?.kind === 'stomp') this.blow(); }
  blow() { if (this.cd > 0) return; this.cd = 4; roar(this.ctx, this.world(0, 1, 0), this.rank, 14); if (this.refs.horn) this.refs.horn.scale.set(1.2, 1.2, 1.2); toast(this.ctx, 'BWOOOOM! Smaller creatures scatter!'); }
  step(dt) { if (this.cd > 0) this.cd -= dt; const h = this.refs.horn; if (h) { const s = h.scale.x + (1 - h.scale.x) * Math.min(1, dt * 4); h.scale.setScalar(s); } if (this.refs.gem) this.refs.gem.visible = this.cd <= 0; }
}
export const roarStone = M('fern_roar_stone', 'Roar Horn Stand', 'Giant bone horn on a stone: stand on its pad or smack it to ROAR, scaring creatures of lower rank (Pecking Order)', { size: [2, 2.6, 2], tags: ['roar', 'horn', 'pecking order'],
  props: { rank: { type: 'number', label: 'Roar rank', default: 3, min: 2, max: 5, step: 1 } },
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); g.add(F.panel(2, 0.5, 2, 'stone', 0.06)); const band = kit.box(2.02, 0.12, 2.02, FERN.clay); band.position.y = 0.3; g.add(band); const horn = kit.group(); horn.position.set(0, 0.5, 0); g.add(horn); for (let i = 0; i < 5; i++) { const s = kit.cyl(0.12 + i * 0.07, 0.1 + i * 0.07, 0.42, i % 2 ? FERN.bone : 0xe6dcc4, 10); s.rotation.z = -0.3 - i * 0.18; s.position.set(-0.5 + i * 0.25, 0.4 + Math.sin(i * 0.6) * 0.8, 0); horn.add(s); } const bell = kit.cyl(0.55, 0.38, 0.3, FERN.bone, 12); bell.rotation.z = -1.3; bell.position.set(0.75, 1.3, 0); horn.add(bell); const gem = kit.sphere(0.14, FERN.amber, { emissive: FERN.amber }); gem.position.set(0, 0.55, 0.95); g.add(gem); return refsMesh(g, { horn, gem }); },
  colliders: () => [box(2, 0.5, 2)], create: (p, c) => new RoarStone(p, c) });

// ================================================================== hidden helpers: bone platform (Fossil Rise), tar puddle (Tar Bombs)
class BonePlatform extends Mech {
  constructor(part, ctx) { super(part, ctx); this.life = num(part, 'life', 8); this.h = 0; this.top = num(part, 'rise', 2.2); this.base = this.pos.y; }
  step(dt) { this.life -= dt; const want = this.life > 0 ? this.top : -0.5; this.h += (want - this.h) * Math.min(1, dt * (this.life > 0 ? 5 : 3)); this.setPose(_a.set(this.pos.x, this.base + this.h - this.top, this.pos.z)); if (this.life < -1.2) this.destroy(); if (this.life < 1.5 && this.refs.ribs) this.refs.ribs.visible = Math.sin(this.t * 25) > -0.5; }
}
export const bonePlatform = M('fern_bone_platform', 'Bone Platform', 'Temporary fossil platform (Fossil Rise spell)', { hidden: true, size: [2.4, 2.4, 2.4], props: {},
  buildMesh: (part, kit) => { const g = kit.group(); const ribs = kit.group(); g.add(ribs); const top = kit.roundedBox(2.4, 0.35, 2.4, 0.1, FERN.bone); top.position.y = 2.05; ribs.add(top); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = kit.cyl(0.14, 0.18, 2.1, 0xe6dcc4, 8); p.position.set(sx * 0.9, 0, sz * 0.9); ribs.add(p); } const sk = kit.blob(0.3, FERN.bone, undefined, 1.2, 0.8, 1); sk.position.set(0, 2.3, 0.6); ribs.add(sk); return refsMesh(g, { ribs }); },
  colliders: () => [box(2.4, 0.4, 2.4, [0, 2.0, 0])], create: (p, c) => new BonePlatform(p, c) });
class TarPuddle extends Mech {
  constructor(part, ctx) { super(part, ctx); this.life = num(part, 'life', 6); }
  step(dt, ctx) {
    this.life -= dt; this.object3D.scale.setScalar(Math.max(0.05, Math.min(1, this.life, this.t * 6)));
    if (this.life <= 0) { this.destroy(); return; }
    const p = getPlayer(ctx); if (p && !p.mounted && p.grounded && p.pos.distanceTo(this.pos) < 1.6) { try { p.addExternalVelocity?.({ x: -(p.vel?.x ?? 0) * 0.6, y: 0, z: -(p.vel?.z ?? 0) * 0.6 }); } catch (e) {} }
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, 1.8, (e) => e.isEnemy && e.body && !e.dead) || []) { e.body.vel.x *= 0.85; e.body.vel.z *= 0.85; }
  }
}
export const tarPuddle = M('fern_tar_puddle', 'Tar Puddle', 'Sticky slowing puddle (Tar Bombs)', { hidden: true, size: [3, 0.1, 3], props: {},
  buildMesh: (part, kit) => { const g = kit.group(); const d = kit.cyl(1.5, 1.5, 0.05, FERN.tar, 16, { shininess: 120 }); g.add(d); for (let i = 0; i < 4; i++) { const b = kit.sphere(0.15, 0x4a3a55, { shininess: 120 }); b.scale.y = 0.5; b.position.set(Math.sin(i * 1.6) * 0.9, 0.02, Math.cos(i * 1.6) * 0.9); g.add(b); } return g; }, create: (p, c) => new TarPuddle(p, c) });

export const mechDefs = [rollingBoulder, boulderRun, dartWall, risingFloor, vineSwing, stoneFaceDoor, geyser, collapseTile, elevPlatform, logElevator, eggNest, incubator, stampedeRunner, stampedeTrigger, pitfall, catapultPalm, ropeBridge, amberPrison, fossilDig, compyNest, roarStone, bonePlatform, tarPuddle];
