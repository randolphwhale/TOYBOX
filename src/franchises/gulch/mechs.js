// gulch mechanisms. Signature mechanic "Steam Pressure" (Wave 2 lite): boilers build pressure and drive a Signals
// channel; valve wheels route channel -> channel; pistons, whistles, turrets, pipes and geysers consume it.
import { consumePress, hintOnce } from '../../play/Input.js';
import * as THREE from 'three';
import { rand } from '../../parts/enemies_base.js';
import { box, cyl, sensor, sensorCyl, oneWay, hazardVolume } from '../../collision/shapes.js';
import { Mech, num, bool, str, chan, chanColor, hurtPlayer, spawnPart, despawn } from '../../parts/mech_util.js';
import { C, G, at, cog, gauge, stack, barrel, puff, bulb, cylX, cylZ, ballC, rivetRow, plank, wagonWheel } from './models.js';

const chProp = { type: 'channel', label: 'Channel', default: 'A' };
const sigGet = (ctx, ch) => { try { return !!ctx?.signals?.get?.(ch); } catch (e) { return false; } };
const sigSet = (ctx, ch, on) => { try { ctx?.signals?.set?.(ch, on); } catch (e) {} };
const mdef = (o) => ({ category: 'contraptions', scaleMode: 'none', tier: 0, ...o, tags: ['steam', 'western', ...(o.tags || [])] });
const nearAction = (m, r = 1.9, hint = '') => { const p = m.player; if (!p || p.pos.distanceTo(m.pos) >= r) return false; if (hint) hintOnce(m.ctx, m.part?.type || hint, hint); return consumePress(m.ctx.input); };
const _v = new THREE.Vector3();

// ------------------------------------------------------------------ Boiler: pressure source
class BoilerEnt extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.ch = chan(part); this.mode = str(part, 'mode', 'always', ['always', 'stoke']); this.fill = Math.max(0.5, num(part, 'fill', 4)); this.burnFor = num(part, 'burn', 15);
    this.p = 0; this.fire = this.mode === 'always' ? Infinity : 0; this.out = false; this.puffT = 0; this.hissT = 0;
  }
  stoke() { if (this.mode !== 'stoke') return; const was = this.fire > 0; this.fire = this.burnFor; this.sfx(was ? 'fire' : 'whoosh'); this.burst('fire', this.world(0, 0.6, 0.9), { count: 10, size: 0.7 }); }
  onHit() { this.stoke(); return true; }
  step(dt, ctx) {
    if (nearAction(this, 2.2, this.mode === 'stoke' ? 'Steam Boiler: press {action} to stoke it' : '') || (this.standing({ hx: 1, hz: 1, top: 2.6 }) && this.player?.isPounding)) this.stoke();
    this.fire -= dt; const burning = this.fire > 0;
    this.p = Math.max(0, Math.min(1.08, this.p + (burning ? dt / this.fill : -dt / (this.fill * 1.5))));
    const want = this.out ? this.p > 0.6 : this.p >= 1;
    if (want !== this.out) { this.out = want; sigSet(ctx, this.ch, want); if (want) { this.sfx('whistle'); this.burst('smoke', this.world(0, 3.2, 0), { count: 8, size: 1.4, color: 0xf5f5f0 }); } }
    const { needle, fb, valve } = this.refs;
    if (needle) needle.rotation.z = 2.2 - this.p * 4 + (this.p > 0.95 ? Math.sin(this.t * 40) * 0.08 : 0);
    if (fb) fb.visible = burning;
    if (valve) valve.position.y = 3.05 + (this.out ? Math.abs(Math.sin(this.t * 18)) * 0.06 : 0);
    if (burning && (this.puffT -= dt) <= 0) { this.puffT = this.out ? 0.12 : 0.5; this.burst('smoke', this.world(0, 3.4, 0), { count: 1, size: 1, speed: 2, color: 0xf5f5f0 }); }
    if (this.out && (this.hissT -= dt) <= 0) { this.hissT = 1.2; this.sfx('whoosh', { volume: 0.25, pitch: 1.6 }); }
  }
}
export const boiler = mdef({
  id: 'gulch_boiler', label: 'Steam Boiler', description: 'Builds steam pressure; at full pressure its channel turns ON. Mode stoke: hit it, press action or pound it to feed the fire', size: [2, 3.4, 2], tags: ['pressure', 'signal', 'source'], linkGroup: 'switch',
  props: { channel: chProp, mode: { type: 'select', label: 'Fire', options: ['always', 'stoke'], default: 'stoke' }, fill: { type: 'number', label: 'Seconds to full', default: 4, min: 0.5, max: 20, step: 0.5 }, burn: { type: 'number', label: 'Burn time (stoke)', default: 15, min: 3, max: 60, step: 1 } },
  buildMesh(part, kit) {
    const F = G(kit); const g = kit.group();
    g.add(F.panel(2, 0.5, 2, C.iron, 0.08));
    const body = barrel(kit, 0.85, 2.3, C.rust, C.brass); body.position.y = 0.5; g.add(body);
    g.add(at(kit.sphere(0.85, C.rust), 0, 2.4)); g.children[g.children.length - 1].scale.y = 0.55;
    const { g: ga, needle } = gauge(kit, 0.3); g.add(at(ga, 0, 2.0, 0.86));
    g.add(at(F.panel(0.8, 0.6, 0.12, C.black, 0.04), 0, 0.75, 0.82));
    const fb = kit.box(0.6, 0.4, 0.05, 0xff7a2a, { emissive: 0xff5a1f, emissiveIntensity: 1 }); fb.position.set(0, 0.85, 0.87); fb.castShadow = false; g.add(fb);
    g.add(at(stack(kit, 0.16, 0.8, C.iron), 0, 2.85));
    const valve = kit.group(); valve.position.set(0, 3.05, 0); g.add(valve); valve.add(at(ballC(kit, 0.12, C.brass), 0.35, 0.05, 0)); valve.add(at(kit.cyl(0.05, 0.05, 0.25, C.brass, 6), 0.35, -0.2, 0));
    g.add(at(kit.box(2.1, 0.12, 0.3, chanColor(chan(part))), 0, 0.36, 0.9));
    g.userData.refs = { needle, fb, valve };
    return g;
  },
  colliders: () => [box(2, 0.5, 2), cyl(0.9, 2.9, [0, 0.5, 0])],
  create: (part, ctx) => new BoilerEnt(part, ctx),
});

// ------------------------------------------------------------------ Valve wheel: routes channel `in` -> `channel` while open
class ValveEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.inCh = chan(part, 'input', 'A'); this.ch = chan(part); this.open = bool(part, 'open', false); this.inOn = sigGet(ctx, this.inCh); this.cd = 0; this.spin = 0; this.sync(); }
  sync() { sigSet(this.ctx, this.ch, this.open && this.inOn); }
  onSignal(ch, on) { if (ch === this.inCh && ch !== this.ch) { this.inOn = !!on; this.sync(); } }
  turn() { if (this.cd > 0) return; this.cd = 0.4; this.open = !this.open; this.spin = Math.PI * 2; this.sfx('switch', { pitch: 0.7 }); this.sfx('clang', { volume: 0.4 }); this.sync(); }
  onHit() { this.turn(); return true; }
  step(dt) {
    this.cd -= dt; if (nearAction(this, 1.9, 'Valve Wheel: press {action} (or hit it) to turn it')) this.turn();
    if (this.spin > 0) { const d = Math.min(this.spin, dt * 12); this.spin -= d; if (this.refs.wheel) this.refs.wheel.rotation.z += d * (this.open ? 1 : -1); }
    if (this.refs.lamp) this.refs.lamp.visible = this.open && this.inOn;
    if (this.open && this.inOn && rand() < dt * 3) this.burst('smoke', this.world(0, 1.1, -0.5), { count: 1, size: 0.5, color: 0xf5f5f0 });
  }
}
export const valveWheel = mdef({
  id: 'gulch_valve_wheel', label: 'Valve Wheel', description: 'Turn it (hit it or press action) to open/close: passes pressure from Input channel to Output channel', size: [1.4, 1.6, 1.2], tags: ['pressure', 'signal', 'logic'], linkGroup: 'switch',
  props: { input: { type: 'channel', label: 'Input channel', default: 'A' }, channel: { type: 'channel', label: 'Output channel', default: 'B' }, open: { type: 'bool', label: 'Starts open', default: false } },
  buildMesh(part, kit) {
    const g = kit.group(); g.add(kit.roundedBox(1.0, 0.3, 1.0, 0.06, C.iron));
    g.add(at(cylX(kit, 0.2, 1.4, C.rust, 12), 0, 1.1, -0.2));
    g.add(at(kit.cyl(0.08, 0.08, 1.0, C.brassDark, 8), 0, 0.2, -0.2));
    const wheel = kit.group(); wheel.position.set(0, 1.1, 0.25); g.add(wheel);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 8, 20), kit.mat(C.red)); rim.castShadow = true; wheel.add(rim);
    for (let i = 0; i < 4; i++) { const s = kit.box(0.06, 0.9, 0.06, C.brass); s.geometry.translate(0, -0.45, 0); s.rotation.z = (i / 4) * Math.PI; wheel.add(s); }
    wheel.add(ballC(kit, 0.1, C.brass));
    for (const [x, ch] of [[-0.35, chan(part, 'input', 'A')], [0.35, chan(part)]]) g.add(at(kit.box(0.25, 0.08, 0.25, chanColor(ch)), x, 0.3, 0.3));
    const lamp = bulb(kit, 0.09, 0x7dff7a); lamp.position.set(0, 1.65, -0.2); g.add(lamp);
    g.userData.refs = { wheel, lamp };
    return g;
  },
  colliders: () => [box(1.0, 1.4, 0.8, [0, 0, -0.2])],
  create: (part, ctx) => new ValveEnt(part, ctx),
});

// ------------------------------------------------------------------ Piston platform: rises while its channel is pressurised
class PistonEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.H = num(part, 'height', 4); this.inv = bool(part, 'invert', false); this.on = sigGet(ctx, this.ch); this.h = 0; this.hv = 0; this.base = this.pos.clone(); }
  onSignal(ch, on) { if (ch === this.ch) { if (!!on !== this.on) this.sfx(on ? 'whoosh' : 'clang', { pitch: 0.7 }); this.on = !!on; } }
  step(dt) {
    const tgt = (this.on !== this.inv) ? this.H : 0; const prev = this.h;
    this.h += Math.sign(tgt - this.h) * Math.min(Math.abs(tgt - this.h), dt * 3.2);
    if (this.h !== prev) { _v.copy(this.base); _v.y += this.h; this.setPose(_v); if (rand() < dt * 8) this.burst('smoke', this.world(0, -this.h + 0.3, 0.9), { count: 1, size: 0.6, color: 0xf5f5f0 }); }
    const { housing, rod } = this.refs; if (housing) housing.position.y = -this.h; if (rod) { rod.position.y = -this.h; rod.scale.y = Math.max(0.05, this.h + 0.6) / 1; }
  }
}
export const pistonPlatform = mdef({
  id: 'gulch_piston_platform', label: 'Piston Platform', description: 'Steam piston that lifts its plate while its channel is on (from a Boiler or Valve)', size: [3, 0.8, 3], tags: ['pressure', 'platform', 'signal'], linkGroup: 'switch',
  props: { channel: chProp, height: { type: 'number', label: 'Lift height', default: 4, min: 1, max: 14, step: 0.5 }, invert: { type: 'bool', label: 'Invert (down when on)', default: false } },
  buildMesh(part, kit) {
    const F = G(kit); const g = kit.group();
    const housing = kit.group(); g.add(housing); housing.add(F.panel(1.6, 0.6, 1.6, C.iron, 0.08)); housing.add(at(kit.box(1.64, 0.1, 1.64, chanColor(chan(part))), 0, 0.46));
    const rod = kit.group(); g.add(rod); const rm = kit.cyl(0.32, 0.32, 1, C.steel, 14); rod.add(rm);
    const plate = kit.group(); plate.position.y = 0.6; g.add(plate);
    plate.add(F.panel(3, 0.3, 3, 'brass', 0.06)); plate.add(at(F.panel(2.6, 0.08, 2.6, 'rust', 0.03), 0, 0.28)); plate.add(rivetRow(kit, 2.6, 0.2, 1.5, 6));
    g.userData.refs = { housing, rod };
    return g;
  },
  colliders: () => [box(3, 0.3, 3, [0, 0.6, 0])],
  create: (part, ctx) => new PistonEnt(part, ctx),
});

// ------------------------------------------------------------------ Steam pipe (puffs when pressurised; weak pipes burst into a launch jet)
class PipeEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.weak = bool(part, 'weak', false); this.on = sigGet(ctx, this.ch); this.onT = 0; this.burst_ = false; this.fixT = 0; this.cd = 0; }
  onSignal(ch, on) { if (ch === this.ch) this.on = !!on; }
  step(dt, ctx) {
    this.onT = this.on ? this.onT + dt : 0; this.cd -= dt;
    if (this.on && rand() < dt * 4) this.burst('smoke', this.world((rand() - 0.5) * 3, 0.9, 0), { count: 1, size: 0.5, color: 0xf5f5f0 });
    if (this.weak && !this.burst_ && this.onT > 3) { this.burst_ = true; this.fixT = 10; this.sfx('explode', { pitch: 1.5, volume: 0.6 }); this.burst('debris', this.world(0, 0.8, 0), { count: 10, color: C.rust }); if (this.refs.crack) this.refs.crack.visible = true; }
    if (this.burst_) {
      this.fixT -= dt; if (this.fixT <= 0 && !this.on) { this.burst_ = false; if (this.refs.crack) this.refs.crack.visible = false; }
      if (this.on) {
        if (rand() < dt * 20) this.burst('smoke', this.world(0, 1.1, 0), { count: 2, size: 1.2, speed: 8, color: 0xffffff });
        const p = this.player; if (p && this.cd <= 0) { const l = this.playerLocal(); if (l && Math.abs(l.x) < 0.9 && Math.abs(l.z) < 0.9 && l.y > -0.3 && l.y < 4) { this.cd = 0.5; try { p.launch?.(new THREE.Vector3(p.vel?.x ?? 0, 19, p.vel?.z ?? 0), { lockMs: 200 }); } catch (e) {} this.sfx('spring', { pitch: 0.8 }); } }
      }
    }
  }
}
export const steamPipe = mdef({
  id: 'gulch_steam_pipe', label: 'Steam Pipe', description: 'Brass-flanged pipe run; puffs while its channel is pressurised. Weak pipes burst after 3 s of pressure into a jet that launches you skyward', size: [4, 1.2, 0.8], tags: ['pressure', 'pipe', 'launcher'], linkGroup: 'switch',
  props: { channel: chProp, weak: { type: 'bool', label: 'Weak (bursts)', default: false } },
  buildMesh(part, kit) {
    const g = kit.group(); g.add(at(cylX(kit, 0.28, 4, C.rust, 14), 0, 0.8)); for (const x of [-1.9, -0.6, 0.6, 1.9]) g.add(at(cylX(kit, 0.36, 0.14, C.brass, 14), x, 0.8));
    for (const x of [-1.5, 1.5]) g.add(at(kit.box(0.14, 0.55, 0.5, C.iron), x, 0, 0));
    const crack = kit.group(); crack.visible = false; g.add(crack); for (let i = 0; i < 5; i++) { const s = kit.box(0.08, 0.3, 0.08, C.black); s.rotation.z = (i - 2) * 0.5; crack.add(at(s, 0, 1.0)); s.rotation.z = (i - 2) * 0.5; }
    if (bool(part, 'weak', false)) for (let i = 0; i < 3; i++) g.add(at(kit.box(0.04, 0.2, 0.05, C.black), -0.15 + i * 0.15, 1.0, 0.27));
    g.userData.refs = { crack };
    return g;
  },
  colliders: () => [box(4, 1.1, 0.6, [0, 0.0, 0])],
  create: (part, ctx) => new PipeEnt(part, ctx),
});

// ------------------------------------------------------------------ Pressure whistle
class WhistleEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.on = sigGet(ctx, this.ch); this.tootT = 0; }
  onSignal(ch, on) { if (ch === this.ch) { if (on && !this.on) { this.tootT = 1.2; this.sfx('whistle'); this.sfx('whistle', { pitch: 1.5 }); } this.on = !!on; } }
  onHit() { this.tootT = 0.6; this.sfx('whistle', { pitch: 1.2 }); return true; }
  step(dt) { if (this.tootT > 0) { this.tootT -= dt; if (rand() < dt * 25) this.burst('smoke', this.world(0, 2.1, 0), { count: 1, size: 0.8, speed: 5, color: 0xffffff }); } const b = this.refs.bell; if (b) b.scale.y = 1 + (this.tootT > 0 ? Math.sin(this.t * 50) * 0.05 : 0); }
}
export const whistle = mdef({
  id: 'gulch_steam_whistle', label: 'Pressure Whistle', description: 'Toots a big steam blast whenever its channel switches on', size: [0.8, 2.2, 0.8], tags: ['pressure', 'signal', 'sound'], linkGroup: 'switch',
  props: { channel: chProp },
  buildMesh(part, kit) { const g = kit.group(); g.add(kit.cyl(0.1, 0.12, 1.4, C.iron, 10)); const bell = kit.group(); bell.position.y = 1.4; g.add(bell); bell.add(kit.cyl(0.18, 0.24, 0.55, C.brass, 14)); bell.add(at(kit.cone(0.2, 0.2, C.brassDark, 14), 0, 0.55)); g.add(at(kit.box(0.3, 0.08, 0.3, chanColor(chan(part))), 0, 0.2)); g.userData.refs = { bell }; return g; },
  colliders: () => [cyl(0.25, 2.2)],
  create: (part, ctx) => new WhistleEnt(part, ctx),
});

// ------------------------------------------------------------------ Steam turret (friendly or outlaw), powered by a channel or always on
class TurretEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.power = str(part, 'power', 'channel', ['channel', 'always']); this.team = str(part, 'team', 'sheriff', ['sheriff', 'outlaw']); this.on = this.power === 'always' || sigGet(ctx, this.ch); this.cd = 1; this.aim = 0; this.hp = 3; this.dead = false; }
  onSignal(ch, on) { if (ch === this.ch && this.power === 'channel') this.on = !!on; }
  onHit(hit) { if (this.team !== 'outlaw' || this.dead) return false; if (hit?.from === this) return false; this.hp -= hit?.damage ?? 1; this.sfx('clang'); this.burst('sparkle', this.world(0, 1.2, 0), { count: 8, color: 0xffd23f }); if (this.hp <= 0 || ['explosion', 'crush'].includes(hit?.kind)) { this.dead = true; this.burst('debris', this.world(0, 1, 0), { count: 14, color: C.rust }); this.sfx('explode'); despawn(this.ctx, this); } return true; }
  step(dt, ctx) {
    const head = this.refs.head; if (!head) return;
    if (!this.on) { head.rotation.x = Math.min(0.4, head.rotation.x + dt); return; } head.rotation.x = Math.max(0, head.rotation.x - dt * 2);
    let tgt = null, best = 14;
    if (this.team === 'outlaw') { const p = this.player; if (p && p.pos.distanceTo(this.pos) < best) tgt = p; }
    else for (const e of ctx.world?.entitiesInRadius?.(this.pos, 14, (e) => e.isEnemy && !e.dead && !e.dying) || []) { const d = e.pos.distanceTo(this.pos); if (d < best) { best = d; tgt = e; } }
    if (!tgt) return;
    const want = Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z) - this.yaw; let dy = Math.atan2(Math.sin(want - this.aim), Math.cos(want - this.aim)); this.aim += Math.sign(dy) * Math.min(Math.abs(dy), dt * 4); head.rotation.y = this.aim;
    if ((this.cd -= dt) <= 0 && Math.abs(dy) < 0.2) {
      this.cd = this.team === 'outlaw' ? 1.6 : 0.7; const a = this.aim + this.yaw; const from = this.world(Math.sin(this.aim) * 0.9, 1.25, Math.cos(this.aim) * 0.9);
      const dir = new THREE.Vector3(tgt.pos.x - from.x, tgt.pos.y + 0.7 - from.y, tgt.pos.z - from.z).normalize(); if (!Number.isFinite(dir.x)) dir.set(Math.sin(a), 0, Math.cos(a));
      ctx.combat?.fire?.('gulch_steam_bolt', { from, dir, owner: this.team === 'outlaw' ? this : ctx.player });
      this.sfx('shoot', { pitch: 0.8 }); this.burst('smoke', from, { count: 2, size: 0.6, color: 0xffffff });
    }
  }
}
export const steamTurret = mdef({
  id: 'gulch_steam_turret', label: 'Steam Turret', description: 'Brass turret that fires steam bolts at outlaws while powered (team outlaw: shoots you and can be wrecked)', size: [1.6, 1.8, 1.6], tags: ['pressure', 'turret', 'signal'], linkGroup: 'switch',
  props: { channel: chProp, power: { type: 'select', label: 'Power', options: ['channel', 'always'], default: 'channel' }, team: { type: 'select', label: 'Team', options: ['sheriff', 'outlaw'], default: 'sheriff' } },
  buildMesh(part, kit) {
    const F = G(kit); const g = kit.group(); g.add(F.panel(1.4, 0.7, 1.4, C.iron, 0.1)); g.add(at(kit.box(1.44, 0.08, 1.44, chanColor(chan(part))), 0, 0.6));
    const head = kit.group(); head.position.y = 0.8; g.add(head);
    head.add(at(kit.sphere(0.55, str(part, 'team', 'sheriff') === 'outlaw' ? C.rustDark : C.brass), 0, -0.1)); head.add(at(cylZ(kit, 0.14, 1.0, C.steel, 10), 0, 0.45, 0.5)); head.add(at(cylZ(kit, 0.2, 0.15, C.brassDark, 10), 0, 0.45, 1.0));
    head.add(at(cog(kit, 0.25, 0.08), 0.56, 0.45, 0)); head.children[head.children.length - 1].rotation.y = Math.PI / 2;
    g.userData.refs = { head }; return g;
  },
  colliders: () => [box(1.4, 1.5, 1.4)],
  create: (part, ctx) => new TurretEnt(part, ctx),
});

// ------------------------------------------------------------------ Steam geyser: erupts on a timer (or while its channel is on) and launches you
class GeyserEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.mode = str(part, 'mode', 'timer', ['timer', 'channel']); this.ch = chan(part); this.period = num(part, 'period', 3); this.power = num(part, 'power', 20); this.on = sigGet(ctx, this.ch); this.ph = rand() * this.period; this.cd = 0; }
  onSignal(ch, on) { if (ch === this.ch) this.on = !!on; }
  step(dt) {
    this.ph += dt; this.cd -= dt; const cyc = this.ph % (this.period + 1.6);
    const erupt = this.mode === 'channel' ? this.on : cyc > this.period; const warn = this.mode === 'timer' && cyc > this.period - 0.8 && cyc <= this.period;
    if (warn && rand() < dt * 12) this.burst('smoke', this.world((rand() - 0.5) * 0.8, 0.3, (rand() - 0.5) * 0.8), { count: 1, size: 0.5, color: 0xffffff });
    const col = this.refs.col; if (col) { const tgt = erupt ? 1 : 0.001; col.scale.y += (tgt - col.scale.y) * Math.min(1, dt * 10); col.visible = col.scale.y > 0.02; col.rotation.y += dt * 3; }
    if (erupt) {
      if (rand() < dt * 14) this.burst('smoke', this.world(0, 2 + rand() * 3, 0), { count: 2, size: 1.3, speed: 4, color: 0xffffff });
      if (!this._wasE) this.sfx('whoosh', { pitch: 0.6 });
      const p = this.player; if (p && this.cd <= 0) { const l = this.playerLocal(); if (l && Math.hypot(l.x, l.z) < 1.1 && l.y > -0.2 && l.y < 5) { this.cd = 0.6; try { p.launch?.(new THREE.Vector3(p.vel?.x ?? 0, this.power, p.vel?.z ?? 0), { lockMs: 180 }); } catch (e) {} this.sfx('spring', { pitch: 0.7 }); } }
      for (const e of this.ctx.world?.entitiesInRadius?.(this.pos, 1.3, (x) => x.isActor && !x.isProjectile && x.body) || []) if (e.body.vel.y < 10) { e.body.vel.y = 14; e.body.grounded = false; }
    }
    this._wasE = erupt;
  }
}
export const geyser = mdef({
  id: 'gulch_steam_geyser', label: 'Steam Geyser', description: 'Vent that erupts a column of steam: rides you (and props, enemies) skyward. Timer or channel', size: [2, 0.4, 2], tags: ['launcher', 'pressure'], linkGroup: 'switch',
  props: { mode: { type: 'select', label: 'Mode', options: ['timer', 'channel'], default: 'timer' }, channel: chProp, period: { type: 'number', label: 'Rest (s)', default: 3, min: 0.5, max: 12, step: 0.5 }, power: { type: 'number', label: 'Launch speed', default: 20, min: 8, max: 34, step: 1 } },
  buildMesh(part, kit) {
    const g = kit.group();
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const r = kit.blob(0.38, i % 2 ? C.sandDark : C.rust, undefined, 1, 0.7, 1); r.position.set(Math.sin(a) * 0.9, 0, Math.cos(a) * 0.9); g.add(r); }
    g.add(at(kit.cyl(0.6, 0.7, 0.12, C.black, 16), 0, 0));
    const col = kit.group(); g.add(col); const m = kit.mat(0xffffff, { transparent: true, opacity: 0.55 });
    for (let i = 0; i < 5; i++) { const s = kit.mesh(new THREE.SphereGeometry(0.7 - i * 0.04, 10, 8), m); s.position.set(Math.sin(i * 2) * 0.15, 0.6 + i * 1.05, Math.cos(i * 2) * 0.15); s.scale.y = 1.3; s.castShadow = false; col.add(s); }
    col.scale.y = 0.001; col.visible = false;
    g.userData.refs = { col }; return g;
  },
  colliders: () => [box(1.2, 0.15, 1.2)],
  create: (part, ctx) => new GeyserEnt(part, ctx),
});

// ------------------------------------------------------------------ Gear lift: cog-driven elevator plate
class GearLiftEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.H = num(part, 'height', 6); this.mode = str(part, 'mode', 'loop', ['loop', 'ride', 'channel']); this.ch = chan(part); this.on = sigGet(ctx, this.ch); this.h = 0; this.dir = 1; this.wait = 1; this.base = this.pos.clone(); }
  onSignal(ch, on) { if (ch === this.ch) this.on = !!on; }
  step(dt) {
    let tgt;
    if (this.mode === 'channel') tgt = this.on ? this.H : 0;
    else if (this.mode === 'ride') tgt = this.standing({ hx: 1.4, hz: 1.4, top: 0.3 }) || (this.h > 0.05 && this.standing()) ? this.H : 0;
    else { if (this.wait > 0) { this.wait -= dt; tgt = this.h; } else tgt = this.dir > 0 ? this.H : 0; if (this.wait <= 0 && Math.abs(this.h - tgt) < 1e-3) { this.dir *= -1; this.wait = 1.5; } }
    const prev = this.h; this.h += Math.sign(tgt - this.h) * Math.min(Math.abs(tgt - this.h), dt * 2.6);
    if (prev !== this.h) { _v.copy(this.base); _v.y += this.h; this.setPose(_v); const r = this.refs; if (r.frame) r.frame.position.y = -this.h; for (const c of r.cogs || []) c.rotation.z += (this.h - prev) * 1.6 * (c.userData.d || 1); if (rand() < dt * 4) this.sfx('clang', { volume: 0.15, pitch: 1.6 }); }
  }
}
export const gearLift = mdef({
  id: 'gulch_gear_lift', label: 'Gear Lift', description: 'Cog-cranked elevator: loops, rises while ridden, or follows a channel', size: [3, 6.5, 3], tags: ['elevator', 'platform', 'cog'], linkGroup: 'switch',
  props: { height: { type: 'number', label: 'Height', default: 6, min: 1, max: 20, step: 0.5 }, mode: { type: 'select', label: 'Mode', options: ['loop', 'ride', 'channel'], default: 'loop' }, channel: chProp },
  buildMesh(part, kit) {
    const F = G(kit); const H = num(part, 'height', 6); const g = kit.group();
    const frame = kit.group(); g.add(frame);
    for (const sx of [-1, 1]) { frame.add(at(kit.box(0.25, H + 1.2, 0.25, C.woodDark), sx * 1.7, 0, -1.4)); frame.add(at(kit.box(0.12, H + 0.6, 0.06, C.iron), sx * 1.3, 0.3, -1.35)); }
    frame.add(at(kit.box(3.7, 0.3, 0.4, C.rust), 0, H + 1.2, -1.4));
    const cogs = []; for (const [x, y, r, d] of [[-0.5, H + 1.6, 0.6, 1], [0.55, H + 1.9, 0.42, -1.4]]) { const c = cog(kit, r, 0.14, d > 0 ? C.brass : C.brassDark); c.userData.d = d; c.position.set(x, y, -1.4); frame.add(c); cogs.push(c); }
    g.add(F.panel(3, 0.3, 3, C.woodLight, 0.05)); g.add(at(F.trim(3.04, 0.1, 3.04, 'brass'), 0, 0.25)); for (const sx of [-1, 1]) g.add(at(kit.box(0.08, 1.0, 0.08, C.iron), sx * 1.3, 0.3, -1.3));
    g.add(at(kit.box(2.7, 0.08, 0.08, C.iron), 0, 1.25, -1.3));
    g.userData.refs = { frame, cogs }; return g;
  },
  colliders: () => [box(3, 0.3, 3)],
  create: (part, ctx) => new GearLiftEnt(part, ctx),
});

// ------------------------------------------------------------------ Saloon doors (batwing, swing as you pass)
class DoorsEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.a = 0; this.av = 0; this.cr = 0; }
  step(dt) {
    const l = this.playerLocal(); this.cr -= dt;
    if (l && Math.abs(l.x) < 1.1 && Math.abs(l.z) < 0.7 && l.y > -0.5 && l.y < 2) { const p = this.player; const push = (p.vel?.x ?? 0) * Math.sin(this.yaw) + (p.vel?.z ?? 0) * Math.cos(this.yaw); this.av += push * 3 * dt * 10 + Math.sign(l.z || 1) * -0.5; if (this.cr <= 0) { this.cr = 0.8; this.sfx('door', { pitch: 1.4, volume: 0.4 }); } }
    this.av += -this.a * 60 * dt; this.av *= Math.exp(-3 * dt); this.a += this.av * dt; this.a = Math.max(-1.5, Math.min(1.5, this.a));
    const { L, R } = this.refs; if (L) L.rotation.y = this.a; if (R) R.rotation.y = -this.a;
  }
}
export const saloonDoors = mdef({
  id: 'gulch_saloon_doors', label: 'Saloon Doors', description: 'Swinging batwing doors in a frame; walk right through', size: [2.6, 3, 0.4], tags: ['door', 'town'],
  buildMesh(part, kit) {
    const g = kit.group(); for (const sx of [-1, 1]) g.add(at(kit.box(0.25, 3, 0.3, C.woodDark), sx * 1.2, 0)); g.add(at(kit.box(2.65, 0.3, 0.32, C.woodDark), 0, 2.7)); g.add(at(kit.box(1.2, 0.25, 0.05, C.brass), 0, 2.72, 0.17));
    const mk = (sx) => { const h = kit.group(); h.position.set(sx * 1.05, 0.7, 0); const d = plank(kit, 1.0, 1.3, 0.07, C.woodLight); d.position.x = -sx * 0.52; h.add(d); for (let i = 0; i < 4; i++) h.add(at(kit.box(0.08, 0.6, 0.09, C.wood), -sx * (0.2 + i * 0.22), 0.55)); h.add(at(kit.box(0.98, 0.1, 0.09, C.rust), -sx * 0.52, 1.2)); g.add(h); return h; };
    g.userData.refs = { L: mk(-1), R: mk(1) }; return g;
  },
  colliders: () => [box(0.25, 3, 0.3, [-1.2, 0, 0]), box(0.25, 3, 0.3, [1.2, 0, 0]), box(2.65, 0.3, 0.32, [0, 2.7, 0])],
  create: (part, ctx) => new DoorsEnt(part, ctx),
});

// ------------------------------------------------------------------ TNT plunger + TNT crate + crumble rock
class PlungerEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.press = 0; this.cd = 0; }
  fire() { if (this.cd > 0) return; this.cd = 2; this.press = 1; this.sfx('switch', { pitch: 0.6 }); sigSet(this.ctx, this.ch, true); this._off = 0.3; }
  onHit() { this.fire(); return true; }
  step(dt) {
    this.cd -= dt; if (nearAction(this, 1.9, 'TNT Plunger: press {action} or stand on it to blow the TNT') || this.standing({ hx: 0.5, hz: 0.5, top: 1.2 })) this.fire();
    if (this._off > 0 && (this._off -= dt) <= 0) sigSet(this.ctx, this.ch, false);
    this.press = Math.max(0, this.press - dt * 0.8); if (this.refs.handle) this.refs.handle.position.y = 1.2 - (this.cd > 0 ? 0.45 : 0);
  }
}
export const tntPlunger = mdef({
  id: 'gulch_tnt_plunger', label: 'TNT Plunger', description: 'Push the plunger (stand on it, hit it or action) to blow every TNT Crate on its channel', size: [1, 1.4, 0.8], tags: ['explosive', 'signal'], linkGroup: 'switch',
  props: { channel: chProp },
  buildMesh(part, kit) {
    const F = G(kit); const g = kit.group(); g.add(F.panel(0.9, 0.8, 0.7, C.red, 0.06)); g.add(at(kit.box(0.6, 0.2, 0.02, C.cream), 0, 0.4, 0.36)); g.add(at(kit.box(0.94, 0.08, 0.74, chanColor(chan(part))), 0, 0.78));
    const handle = kit.group(); handle.position.y = 1.2; g.add(handle); handle.add(at(kit.cyl(0.04, 0.04, 0.5, C.steel, 6), 0, -0.45)); handle.add(at(cylX(kit, 0.06, 0.7, C.woodDark, 8), 0, 0.03));
    const w = kit.cyl(0.03, 0.03, 1.2, C.black, 4); w.rotation.x = Math.PI / 2; g.add(at(w, 0.3, 0.05, -0.6)); g.userData.refs = { handle }; return g;
  },
  colliders: () => [box(0.9, 0.8, 0.7)],
  create: (part, ctx) => new PlungerEnt(part, ctx),
});
class TntEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.boomT = -1; }
  onSignal(ch, on) { if (ch === this.ch && on && this.boomT < 0) this.boomT = 0.15 + rand() * 0.4; }
  onHit(hit) { if (['explosion', 'fire'].includes(hit?.kind) && this.boomT < 0) this.boomT = 0.25; return true; }
  step(dt) {
    if (this.boomT < 0) return; this.boomT -= dt; if (rand() < dt * 30) this.burst('fire', this.world(0, 1.2, 0), { count: 1, size: 0.4 });
    if (this.boomT <= 0) { this.boomT = 99; const c = this.world(0, 0.6, 0); despawn(this.ctx, this); this.ctx.combat?.explode?.(c, num(this.part, 'radius', 3.5), { kind: 'explosion', damage: 3 }); this.burst('debris', c, { count: 14, color: C.red }); }
  }
}
export const tntCrate = mdef({
  id: 'gulch_tnt_crate', label: 'TNT Crate', description: 'Blows up on its channel (TNT Plunger) or when caught in another blast: clears Crumble Rock, outlaws, you', size: [1.2, 1.2, 1.2], tags: ['explosive', 'block'], linkGroup: 'switch',
  props: { channel: chProp, radius: { type: 'number', label: 'Blast radius', default: 3.5, min: 1.5, max: 8, step: 0.5 } },
  buildMesh(part, kit) { const F = G(kit); const g = kit.group(); g.add(F.panel(1.2, 1.2, 1.2, C.red, 0.06)); for (const sz of [-1, 1]) { g.add(at(kit.box(1.0, 0.36, 0.02, C.cream), 0, 0.42, sz * 0.61)); g.add(at(kit.box(0.2, 0.2, 0.03, C.black), 0, 0.5, sz * 0.62)); } for (const y of [0.1, 1.0]) g.add(at(F.trim(1.24, 0.1, 1.24, C.woodDark), 0, y)); g.add(at(kit.box(1.24, 0.1, 1.24, chanColor(chan(part))), 0, 1.12)); return g; },
  colliders: () => [box(1.2, 1.2, 1.2)],
  create: (part, ctx) => new TntEnt(part, ctx),
});
class RockEnt extends Mech {
  constructor(part, ctx, ore) { super(part, ctx); this.ore = ore; this.hp = ore ? 3 : 1; this.wob = 0; }
  onHit(hit) {
    const k = hit?.kind; const strong = k === 'explosion' || k === 'crush' || hit?.mining;
    if (!strong && !(this.ore && k === 'blunt')) { this.sfx('clang', { pitch: 1.4, volume: 0.4 }); this.wob = 0.3; return true; }
    this.hp -= strong ? (k === 'explosion' ? 3 : 1) : 0.5; this.wob = 0.4; this.sfx('break'); this.burst('debris', this.world(0, 1, 0), { count: 8, color: this.ore ? C.sandDark : C.sand });
    if (this.ore) spawnPart(this.ctx, 'gulch_nugget', this.world(0, 1.4, 0), 0, {}, new THREE.Vector3((rand() - 0.5) * 5, 7, (rand() - 0.5) * 5));
    if (this.hp <= 0) { this.burst('dust', this.world(0, 0.5, 0), { count: 16, speed: 4 }); this.burst('debris', this.world(0, 1, 0), { count: 16, color: C.rust }); despawn(this.ctx, this); }
    return true;
  }
  step(dt) { if (this.wob > 0) { this.wob -= dt; this.object3D.rotation.z = Math.sin(this.wob * 60) * 0.04; } }
}
export const crumbleRock = mdef({
  id: 'gulch_crumble_rock', label: 'Crumble Rock', description: 'Cracked sandstone wall: only dynamite, TNT or a pickaxe breaks it', size: [3, 3, 1.2], tags: ['breakable', 'rock', 'mine'],
  buildMesh(part, kit) { const F = G(kit); const g = kit.group(); g.add(F.panel(3, 3, 1.2, 'sandstone', 0.25)); for (const [x, y, r] of [[-0.6, 1.6, 0.6], [0.5, 0.9, -0.4], [0.2, 2.2, 1.2]]) { const c = kit.box(0.9, 0.08, 0.05, C.rustDark); c.rotation.z = r; g.add(at(c, x, y, 0.61)); c.rotation.z = r; } for (const [x, y] of [[-1, 0.4], [0.9, 2.4]]) g.add(at(kit.blob(0.3, C.sandDark), x, y, 0.5)); return g; },
  colliders: () => [box(3, 3, 1.2)],
  create: (part, ctx) => new RockEnt(part, ctx, false),
});
export const oreRock = mdef({
  id: 'gulch_ore_rock', label: 'Brass Ore Rock', description: 'Boulder veined with brass: whack it with a pickaxe (or blast it) for nuggets', size: [1.8, 1.6, 1.8], tags: ['breakable', 'rock', 'mine', 'coins'],
  buildMesh(part, kit) { const g = kit.group(); g.add(kit.blob(0.9, C.sandDark, undefined, 1, 0.85, 1)); for (const [x, y, z] of [[0.5, 0.9, 0.5], [-0.6, 0.6, 0.4], [0.1, 1.3, -0.3], [-0.2, 0.4, -0.75]]) { const n = kit.blob(0.2, C.brass, { emissive: C.brass, emissiveIntensity: 0.25 }); n.position.set(x, y, z); g.add(n); } return g; },
  colliders: () => [cyl(0.85, 1.4)],
  create: (part, ctx) => new RockEnt(part, ctx, true),
});

// ------------------------------------------------------------------ Turntable (rotating platform)
class TurnEnt extends Mech { constructor(part, ctx) { super(part, ctx); this.rate = num(part, 'rpm', 6) * Math.PI / 30; this.ch = chan(part); this.mode = str(part, 'mode', 'always', ['always', 'channel']); this.on = this.mode === 'always' || sigGet(ctx, this.ch); this.cur = 0; }
  onSignal(ch, on) { if (ch === this.ch && this.mode === 'channel') this.on = !!on; }
  step(dt) { this.cur += ((this.on ? this.rate : 0) - this.cur) * Math.min(1, dt * 2); if (Math.abs(this.cur) > 1e-4) this.setPose(null, this.yaw + this.cur * dt); } }
export const turntable = mdef({
  id: 'gulch_turntable', label: 'Turntable', description: 'Big brass locomotive turntable that slowly spins whatever stands on it', size: [7, 0.5, 7], tags: ['platform', 'rotating', 'rail'], linkGroup: 'switch',
  props: { rpm: { type: 'number', label: 'RPM', default: 6, min: -20, max: 20, step: 1 }, mode: { type: 'select', label: 'Mode', options: ['always', 'channel'], default: 'always' }, channel: chProp },
  buildMesh(part, kit) { const g = kit.group(); g.add(kit.cyl(3.5, 3.5, 0.4, C.sandDark, 32)); g.add(at(kit.cyl(3.55, 3.55, 0.1, C.brass, 32), 0, 0.35)); g.add(at(kit.box(1.6, 0.1, 7, C.woodLight), 0, 0.42)); for (const sx of [-1, 1]) g.add(at(kit.box(0.1, 0.12, 7, C.steel), sx * 0.62, 0.48)); g.add(at(cog(kit, 0.6, 0.1), 0, 0.5, 0)); g.children[g.children.length - 1].rotation.x = -Math.PI / 2; return g; },
  colliders: () => [cyl(3.5, 0.5)],
  create: (part, ctx) => new TurnEnt(part, ctx),
});

// ------------------------------------------------------------------ Valve platform: steam bridge plate that slides out while its channel is on
class SlideEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.L = num(part, 'reach', 4); this.on = sigGet(ctx, this.ch); this.k = 0; this.base = this.pos.clone(); }
  onSignal(ch, on) { if (ch === this.ch) { this.on = !!on; this.sfx('whoosh', { pitch: 0.8, volume: 0.5 }); } }
  step(dt) { const prev = this.k; this.k += Math.sign((this.on ? 1 : 0) - this.k) * Math.min(Math.abs((this.on ? 1 : 0) - this.k), dt * 1.2); if (prev !== this.k) { const d = this.k * this.L; _v.set(this.base.x + Math.sin(this.yaw) * d, this.base.y, this.base.z + Math.cos(this.yaw) * d); this.setPose(_v); if (this.refs.dock) this.refs.dock.position.z = -d; } }
}
export const valvePlatform = mdef({
  id: 'gulch_valve_platform', label: 'Steam Bridge Plate', description: 'Riveted plate that slides out (+Z) from its dock while its channel is pressurised', size: [3, 0.5, 3], tags: ['pressure', 'platform', 'bridge'], linkGroup: 'switch',
  props: { channel: chProp, reach: { type: 'number', label: 'Slide distance', default: 4, min: 1, max: 12, step: 0.5 } },
  buildMesh(part, kit) { const F = G(kit); const g = kit.group(); g.add(F.panel(3, 0.4, 3, 'brass', 0.05)); g.add(at(F.panel(2.7, 0.06, 2.7, 'rust', 0.02), 0, 0.38)); g.add(rivetRow(kit, 2.6, 0.25, 1.5, 6)); const dock = kit.group(); g.add(dock); dock.add(at(kit.box(3.2, 0.3, 0.6, C.iron), 0, -0.1, -1.8)); dock.add(at(kit.box(3.24, 0.08, 0.62, chanColor(chan(part))), 0, 0.2, -1.8)); g.userData.refs = { dock }; return g; },
  colliders: () => [box(3, 0.4, 3)],
  create: (part, ctx) => new SlideEnt(part, ctx),
});

// ------------------------------------------------------------------ Burning rope bridge: catches fire when crossed, planks drop, regrows
class RopeBridgeEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.n = this.refs.planks.length; this.state = 'idle'; this.T = 0; this.fallen = 0; }
  ignite() { if (this.state !== 'idle') return; this.state = 'lit'; this.T = 0; this.sfx('fire'); }
  onHit(hit) { if (hit?.kind === 'fire' || hit?.element === 'fire' || hit?.kind === 'explosion') this.ignite(); return true; }
  step(dt) {
    const planks = this.refs.planks || [];
    if (this.state === 'idle') { if (this.standing()) { this.T += dt; if (this.T > 0.6) this.ignite(); } return; }
    this.T += dt;
    if (this.state === 'lit') {
      if (rand() < dt * 30) { const i = Math.min(this.n - 1, Math.floor(this.T * 3)); this.burst('fire', this.world((rand() - 0.5) * 2, 0.4, -this.len / 2 + (i + 0.5) * (this.len / this.n)), { count: 1, size: 0.6 }); }
      const k = Math.floor((this.T - 0.6) * 3.5); while (this.fallen < Math.min(this.n, k + 1) && this.T > 0.6) { const i = this.fallen++; this.setSection(i, false); if (planks[i]) planks[i].userData.fall = 0.001; this.sfx('break', { pitch: 1.5, volume: 0.4 }); }
      if (this.fallen >= this.n) { this.state = 'gone'; this.T = 0; }
    } else if (this.state === 'gone' && this.T > 5) { this.state = 'idle'; this.T = 0; this.fallen = 0; for (let i = 0; i < this.n; i++) this.setSection(i, true); for (const p of planks) { p.userData.fall = 0; p.position.y = p.userData.y0; p.rotation.x = 0; p.visible = true; } this.burst('sparkle', this.world(0, 0.5, 0), { count: 16, color: 0xffd23f }); }
    for (const p of planks) if (p.userData.fall > 0) { p.userData.fall += dt; p.position.y = p.userData.y0 - p.userData.fall * p.userData.fall * 12; p.rotation.x += dt * 3; if (p.userData.fall > 1.4) p.visible = false; }
  }
  // Each plank and both handrope segments fall together. The anchor posts remain.
  setSection(i, on) {
    for (let j = 0; j < 3; j++) this.setColEnabled(i * 3 + j, on);
  }
  get len() { return bridgeLen(this.part); }
}
const bridgeLen = (part) => Math.max(4, Math.min(24, num(part, 'length', 10)));
export const ropeBridge = mdef({
  id: 'gulch_rope_bridge', label: 'Burning Rope Bridge', description: 'Plank bridge whose ropes catch fire once you step on: run! Planks drop one by one, then it re-knots itself', size: [2.4, 2, 10], tags: ['bridge', 'hazard', 'timed'],
  props: { length: { type: 'number', label: 'Length', default: 10, min: 4, max: 24, step: 1 } },
  buildMesh(part, kit) {
    const L = bridgeLen(part), n = Math.round(L), span = L / n;
    const g = kit.group(), planks = [];
    for (let i = 0; i < n; i++) {
      const p = kit.group();
      p.add(plank(kit, 2.2, 0.14, span * 0.85, i % 2 ? C.wood : C.woodLight));
      p.position.z = -L / 2 + (i + 0.5) * span;
      p.userData.y0 = 0;
      for (const x of [-1.2, 1.2]) {
        const rope = kit.cyl(0.035, 0.035, span, 0xc9a26b, 6);
        rope.rotation.x = Math.PI / 2;
        rope.position.set(x, 1, -span / 2);
        p.add(rope);
      }
      g.add(p);
      planks.push(p);
    }
    for (const x of [-1.2, 1.2]) for (const z of [-L / 2, L / 2])
      g.add(at(kit.cyl(0.1, 0.12, 1.4, C.woodDark, 8), x, -0.3, z));
    g.userData.refs = { planks }; return g;
  },
  colliders: part => {
    const L = bridgeLen(part), n = Math.round(L), span = L / n, parts = [];
    for (let i = 0; i < n; i++) {
      const z = -L / 2 + (i + 0.5) * span;
      parts.push(box(2.2, 0.14, span, [0, 0, z]));
      for (const x of [-1.2, 1.2]) parts.push(box(0.07, 0.07, span, [x, 0.965, z]));
    }
    for (const x of [-1.2, 1.2]) for (const z of [-L / 2, L / 2]) parts.push(cyl(0.11, 1.4, [x, -0.3, z]));
    return parts;
  },
  create: (part, ctx) => new RopeBridgeEnt(part, ctx),
});

// ------------------------------------------------------------------ Shooting gallery target (pop-up; reports score)
class TargetEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.up = true; this.a = 0; this.T = 0; this.delay = num(part, 'reset', 3); this.pts = num(part, 'points', 1); this.tag = str(part, 'tag', 'gulch_target'); }
  onHit(hit) {
    if (!this.up) return false; this.up = false; this.T = 0; this.sfx('clang', { pitch: 1.3 }); this.sfx('coin', { pitch: 1.2, volume: 0.5 }); this.burst('star', this.world(0, 1.4, 0), { count: 6 }); this.burst('sparkle', this.world(0, 1.4, 0), { count: 10, color: 0xffd23f });
    try { this.ctx.objectives?.report?.('score', { tag: this.tag, n: this.pts, by: 'player' }); } catch (e) {}
    try { this.ctx.game?.score?.add?.('player', this.pts, this.tag); } catch (e) {}
    try { this.ctx.game?.addCoins?.(this.pts); } catch (e) {}
    return true;
  }
  step(dt) { this.T += dt; if (!this.up && this.T > this.delay) { this.up = true; this.sfx('switch', { pitch: 1.6, volume: 0.4 }); } const tgt = this.up ? 0 : -Math.PI / 2; this.a += (tgt - this.a) * Math.min(1, dt * 14); if (this.refs.flap) this.refs.flap.rotation.x = this.a; if (this.refs.flap && this.up) this.refs.flap.position.x = Math.sin(this.t * num(this.part, 'sway', 0)) * 1.2; }
}
export const shootingTarget = mdef({
  id: 'gulch_shooting_target', label: 'Gallery Target', description: 'Tin bandit cut-out: shoot or whack it for points (reports a score objective) and coins; pops back up', size: [1.4, 2, 0.6], tags: ['target', 'score', 'minigame'],
  props: { points: { type: 'number', label: 'Points', default: 1, min: 1, max: 10, step: 1 }, reset: { type: 'number', label: 'Pop-up delay', default: 3, min: 0.5, max: 20, step: 0.5 }, sway: { type: 'number', label: 'Sway speed', default: 0, min: 0, max: 4, step: 0.5 }, tag: { type: 'string', label: 'Score tag', default: 'gulch_target' } },
  buildMesh(part, kit) {
    const g = kit.group(); g.add(kit.roundedBox(1.4, 0.3, 0.6, 0.05, C.rust)); const flap = kit.group(); flap.position.y = 0.3; g.add(flap);
    flap.add(at(kit.box(0.1, 0.5, 0.06, C.iron), 0, 0)); const body = kit.roundedBox(0.9, 0.9, 0.06, 0.2, C.woodDark); flap.add(at(body, 0, 0.45)); flap.add(at(kit.cyl(0.32, 0.32, 0.07, C.cream, 18), 0, 1.6)); flap.children[flap.children.length - 1].rotation.x = Math.PI / 2;
    const face = kit.cyl(0.34, 0.34, 0.06, C.cream, 18); face.geometry.translate(0, -0.03, 0); face.rotation.x = Math.PI / 2; flap.add(at(face, 0, 1.45, 0)); face.rotation.x = Math.PI / 2;
    for (const [r, c] of [[0.26, C.red], [0.16, C.cream], [0.07, C.red]]) { const d = kit.cyl(r, r, 0.02, c, 16); d.geometry.translate(0, -0.01, 0); d.rotation.x = Math.PI / 2; flap.add(at(d, 0, 1.45, 0.05)); d.rotation.x = Math.PI / 2; }
    const h = kit.group(); h.position.set(0, 1.75, 0); flap.add(h); h.add(kit.cyl(0.4, 0.4, 0.04, C.black, 14)); h.add(kit.cyl(0.2, 0.2, 0.25, C.black, 14));
    g.userData.refs = { flap }; return g;
  },
  colliders: () => [box(1.4, 0.3, 0.6), box(1.0, 1.9, 0.4, [0, 0.3, 0], { solid: false, sensor: true })],
  create: (part, ctx) => new TargetEnt(part, ctx),
});

// ------------------------------------------------------------------ Telegraph pole + cuttable wire (Telegraph Spiders need an intact wire to call help)
class PoleEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.isTelegraph = true; this.cut = false; }
  onHit(hit) { if (this.cut) return false; if (['slash', 'shot', 'pierce', 'explosion', 'fire', 'crush'].includes(hit?.kind) || hit?.kind == null) { this.cut = true; if (this.refs.wire) this.refs.wire.visible = false; if (this.refs.dangle) this.refs.dangle.visible = true; this.sfx('zap'); this.burst('shock', this.world(0, 4.2, 0), { count: 12, color: 0x9fe6ff }); this.burst('sparkle', this.world(0, 4.2, 0), { count: 10, color: 0xffffff }); try { this.ctx.game?.toast?.('Wire cut! No more reinforcements.'); } catch (e) {} } return true; }
  step(dt) { if (!this.cut && rand() < dt * 0.4) this.burst('sparkle', this.world(0, 4.3, 0), { count: 1, color: 0x9fe6ff }); }
}
export const telegraphPole = mdef({
  id: 'gulch_telegraph_pole', label: 'Telegraph Pole', description: 'Pole with a humming wire to a second pole (End offset). Shoot or slash it to cut the wire', size: [1.6, 4.6, 0.5], tags: ['wire', 'signal', 'breakable'],
  props: { end: { type: 'vec3', label: 'End pole offset', default: [0, 0, 10] } },
  buildMesh(part, kit) {
    const e = Array.isArray(part.props?.end) ? part.props.end.map(Number) : [0, 0, 10]; const g = kit.group();
    const pole = (x, y, z) => { const p = kit.group(); p.position.set(x, y, z); p.add(kit.cyl(0.13, 0.16, 4.6, C.woodDark, 8)); p.add(at(kit.box(1.6, 0.14, 0.14, C.wood), 0, 4.1)); for (const sx of [-0.6, 0.6]) p.add(at(kit.cyl(0.06, 0.06, 0.18, 0x5fbfc0, 8), sx, 4.24)); g.add(p); };
    pole(0, 0, 0); pole(e[0], e[1], e[2]);
    const wire = kit.group(); g.add(wire);
    for (const sx of [-0.6, 0.6]) { const a = new THREE.Vector3(sx, 4.35, 0), b = new THREE.Vector3(e[0] + sx, e[1] + 4.35, e[2]); const len = a.distanceTo(b); const w = kit.cyl(0.025, 0.025, len, C.black, 4); w.geometry.translate(0, -len / 2, 0); w.position.copy(a).lerp(b, 0.5); w.position.y -= 0.25; w.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); wire.add(w); }
    const dangle = kit.group(); dangle.visible = false; g.add(dangle); for (const sx of [-0.6, 0.6]) dangle.add(at(kit.cyl(0.025, 0.025, 2, C.black, 4), sx, 2.35, 0.1));
    g.userData.refs = { wire, dangle }; return g;
  },
  colliders: (part) => { const e = Array.isArray(part.props?.end) ? part.props.end.map(Number) : [0, 0, 10]; return [cyl(0.18, 4.6), cyl(0.18, 4.6, [e[0] || 0, e[1] || 0, e[2] || 0]), sensor(1.6, 0.6, 0.6, [0, 3.9, 0])]; },
  create: (part, ctx) => new PoleEnt(part, ctx),
});

// ------------------------------------------------------------------ Hot spring (heals)
class SpringEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.T = 0; }
  step(dt) {
    if (rand() < dt * 3) this.burst('smoke', this.world((rand() - 0.5) * 2.4, 0.4, (rand() - 0.5) * 2.4), { count: 1, size: 0.9, speed: 0.8, color: 0xffffff });
    const l = this.playerLocal(); if (l && Math.hypot(l.x, l.z) < 1.7 && l.y < 1.2 && l.y > -0.5) { this.T += dt; if (this.T > 1.5) { this.T = 0; const g = this.ctx.game; if (g && g.hearts < g.maxHearts) { g.heal?.(1); try { this.ctx.events?.emit?.('heal', { hearts: g.hearts }); } catch (e) {} this.sfx('heal'); this.burst('sparkle', this.player.pos.clone().setY(this.player.pos.y + 1), { count: 10, color: 0xff7ab8 }); } } } else this.T = 0;
  }
}
export const hotSpring = mdef({
  id: 'gulch_hot_spring', label: 'Hot Spring', description: 'Steaming mineral pool: soak in it to heal a heart every 1.5 s', size: [4.4, 0.6, 4.4], tags: ['heal', 'water'],
  buildMesh(part, kit) { const g = kit.group(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const r = kit.blob(0.5, i % 3 ? C.sandDark : C.rust, undefined, 1.2, 0.6, 1); r.position.set(Math.sin(a) * 2, 0, Math.cos(a) * 2); g.add(r); } const w = kit.cyl(1.9, 1.9, 0.25, 0x5fd6d0, 24, { emissive: 0x2fa6a0, emissiveIntensity: 0.3 }); w.userData.passable = 'water'; g.add(w); g.userData.fitSolids = 'append'; return g; },
  colliders: () => [sensorCyl(1.9, 1)],
  create: (part, ctx) => new SpringEnt(part, ctx),
});

export const mechDefs = [boiler, valveWheel, pistonPlatform, steamPipe, whistle, steamTurret, geyser, gearLift, saloonDoors, tntPlunger, tntCrate, crumbleRock, oreRock, turntable, valvePlatform, ropeBridge, shootingTarget, telegraphPole, hotSpring];
