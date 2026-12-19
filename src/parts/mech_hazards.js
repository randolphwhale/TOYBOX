import {playhouse} from './playhouse.js';
import {oddHazards} from './oddHazards.js';
import gauntlet from './mech_gauntlet.js';
// Stream E: extra obstacles (rising lava/water, wrecking ball, piston pusher, sweeper turnstile). Re-exported from obstacles.js.
import * as THREE from 'three';
import { box, cyl } from '../collision/shapes.js';
import { clamp, damp, DEG } from '../core/math.js';
import { Mech, V3, num, bool, str, chan, toWorld, toLocal, dirWorld, hurtPlayer, sfx, shake, stripes, lamp, chanColor, spawnPart, despawn, capsuleHitsPlayer, arrowMesh } from './mech_util.js';
import { line, dashed, arc, arrowHead, ghost, unscaled, track, channelLinks } from './mech_gizmo.js';
import { rod } from './mech_more.js';

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
function sigGet(ctx, ch) { try { return !!ctx?.signals?.get?.(ch); } catch (e) { return false; } }
function shove(p, v, lockMs = 400) { try { if (p.launch) p.launch(v, { lockMs }); else p.vel?.copy?.(v); } catch (e) { console.error(e); } }

// =====================================================================================
// Rising liquid: a lava or water surface that climbs when triggered (resets when you respawn)
// =====================================================================================
const LQ = { w: 8, d: 8 }; const LQ_SINK = 0.25; // play mode: the surface starts this far below the base (editor shows it at the base)
const lqRise = (part) => clamp(num(part, 'rise', 6), 0.5, 40);
function liquidMesh(part, kit) {
  const lava = str(part, 'liquid', 'lava') === 'lava'; const g = kit.group();
  const geo = new THREE.PlaneGeometry(LQ.w, LQ.d, 10, 10); geo.rotateX(-Math.PI / 2);
  const surf = new THREE.Mesh(geo, lava ? kit.mat('lava', { emissive: 0xff5a1f }) : kit.mat(0x3fb8ff, { transparent: true, opacity: 0.7, emissive: 0x0b4f7a })); surf.position.y = 0.1; surf.receiveShadow = true; g.add(surf);
  const body = kit.box(LQ.w, 1, LQ.d, lava ? 0xb8320f : 0x2a8fd8, lava ? { emissive: 0x5a1200 } : { transparent: true, opacity: 0.45 }); // Leave the top open. A closed box intersected the animated liquid skin.
  const sides=new THREE.BoxGeometry(LQ.w,1,LQ.d).translate(0,.5,0);
  const idx=Array.from(sides.index.array);idx.splice(12,6);
  sides.clearGroups();sides.setIndex(idx);body.geometry=sides;
  body.castShadow = false; body.position.y = -0.4; body.scale.y = 0.5; g.add(body);
  // gauge post at a corner shows the rise height
  const post = kit.box(0.2, lqRise(part) + 0.4, 0.2, 'metalDark'); post.position.set(LQ.w / 2 + 0.3, 0, LQ.d / 2 + 0.3); g.add(post);
  const flag = kit.box(0.5, 0.3, 0.06, lava ? 'red' : 'blue'); flag.position.set(LQ.w / 2 + 0.55, lqRise(part) + 0.07, LQ.d / 2 + 0.3); g.add(flag);
  g.userData.refs = { surf, body };
  return g;
}
class RisingLiquid extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.wave=Math.max(0,Math.min(.12,num(part,"wave",.06))); this.rise = lqRise(part); this.speed = Math.max(0.05, num(part, 'speed', 0.8)); this.delay = num(part, 'delay', 1.5); this.trigger = str(part, 'trigger', 'near', ['start', 'near', 'signal']);
    this.mode = str(part, 'mode', 'once', ['once', 'cycle']); this.hold = num(part, 'hold', 3); this.channel = chan(part); this.sig = sigGet(ctx, this.channel);
    this.h = 0; this.state = this.trigger === 'start' ? 'wait' : 'idle'; this.timer = 0; this.rumbleT = 0; this._p = new THREE.Vector3();
    this.onRespawn = () => this.reset(); try { ctx.events?.on?.('respawn', this.onRespawn); } catch (e) { /* */ }
    const s = this.refs.surf; this.base = s ? Float32Array.from(s.geometry.attributes.position.array) : null;
    if (s) s.position.y = -LQ_SINK + 0.03;
  }
  reset() { this.h = 0; this.state = this.trigger === 'start' ? 'wait' : 'idle'; this.timer = 0; this.apply(); }
  onSignal(ch, on) { if (ch === this.channel) this.sig = !!on; }
  apply() {
    this._p.copy(this.home); this._p.y += this.h; this.setPose(this._p, this.yaw);
    const b = this.refs.body; if (b) { b.scale.y = this.h + 0.3; b.position.y = -(this.h + 0.3) - LQ_SINK + 0.03; }
  }
  step(dt) {
    const prevH = this.h;
    if (this.trigger === 'signal') {
      const tgt = this.sig ? this.rise : 0; this.h = tgt > this.h ? Math.min(tgt, this.h + this.speed * dt) : Math.max(tgt, this.h - this.speed * 1.5 * dt);
    } else if (this.state === 'idle') {
      const l = this.playerLocal(); const sx = this.scale?.x || 1, sz = this.scale?.z || 1;
      if (l && Math.abs(l.x) < LQ.w / 2 + 3 / sx && Math.abs(l.z) < LQ.d / 2 + 3 / sz && l.y > -2 && l.y < this.rise + 6) { this.state = 'wait'; this.timer = 0; this.sfx('pound', { pitch: 0.5, volume: 0.5 }); shake(this.ctx, 0.15, 400); }
    } else if (this.state === 'wait') { this.timer += dt; if (this.timer >= this.delay) this.state = 'rise'; }
    else if (this.state === 'rise') { this.h = Math.min(this.rise, this.h + this.speed * dt); if (this.h >= this.rise) { this.state = 'top'; this.timer = 0; } }
    else if (this.state === 'top') { if (this.mode === 'cycle') { this.timer += dt; if (this.timer > this.hold) this.state = 'fall'; } }
    else if (this.state === 'fall') { this.h = Math.max(0, this.h - this.speed * 1.5 * dt); if (this.h <= 0) { this.state = 'wait'; this.timer = -this.hold; } }
    if (this.h !== prevH || this.t < 0.02) this.apply();
    if (this.h !== prevH && (this.rumbleT -= dt) <= 0) { this.rumbleT = 0.5; const p = this.player; if (p && Math.abs(p.pos.y - this.pos.y) < 10) this.sfx('engine', { pitch: 0.35, volume: 0.3 }); }
    // waves
    if ((this._f = (this._f || 0) + 1) % 3 === 0) {
      const s = this.refs.surf; if (s && this.base) { const a = s.geometry.attributes.position; const T = this.t;
        for (let i = 0; i < a.count; i++) { const x = this.base[i * 3], z = this.base[i * 3 + 2]; a.array[i * 3 + 1] = this.base[i * 3 + 1] + (Math.abs(x)>=LQ.w/2||Math.abs(z)>=LQ.d/2?0:(Math.sin(x*1.3+T*2)+Math.cos(z*1.7-T*1.4))*this.wave); }
        a.needsUpdate = true; s.geometry.computeVertexNormals(); }
    }
    if (str(this.part, 'liquid', 'lava') === 'lava' && Math.random() < dt * 4) this.burst('fire', this.world((Math.random() - 0.5) * LQ.w * 0.9, 0.2, (Math.random() - 0.5) * LQ.d * 0.9), { count: 1 });
  }
  dispose() { try { this.ctx.events?.off?.('respawn', this.onRespawn); } catch (e) { /* */ } }
}
const risingLiquid = {
  id: 'rising_liquid', category: 'obstacles', label: 'Rising Lava', description: 'Lava (or water) that starts climbing when you come near; resets when you respawn',
  size: [8, 0.5, 8], scaleMode: 'xz', linkGroup: 'receiver',
  props: {
    wave:{type:'number',label:'Wave height',min:0,max:.12,step:.01,default:.06},
    liquid: { type: 'select', label: 'Liquid', options: ['lava', 'water'], default: 'lava' },
    rise: { type: 'number', label: 'Rise height', default: 6, min: 0.5, max: 40, step: 0.5 },
    speed: { type: 'number', label: 'Rise speed', default: 0.8, min: 0.1, max: 6, step: 0.1 },
    trigger: { type: 'select', label: 'Starts', options: ['near', 'start', 'signal'], default: 'near' },
    delay: { type: 'number', label: 'Delay (s)', default: 1.5, min: 0, max: 20, step: 0.5 },
    mode: { type: 'select', label: 'Mode', options: ['once', 'cycle'], default: 'once' },
    hold: { type: 'number', label: 'Cycle hold (s)', default: 3, min: 0, max: 20, step: 0.5 },
    channel: { type: 'channel', label: 'Channel (signal mode)', default: 'A' },
  },
  buildMesh: liquidMesh,
  colliders: (part) => { const r = lqRise(part); const lava = str(part, 'liquid', 'lava') === 'lava'; return [box(LQ.w, r + 1, LQ.d, [0, -(r + 1) - LQ_SINK, 0], lava ? { solid: false, hazard: 'lava' } : { solid: false, water: true })]; },
  create: (part, ctx) => new RisingLiquid(part, ctx),
  editorGizmo: (part, kit) => {
    const r = lqRise(part); const g = kit.group(); const c = str(part, 'liquid', 'lava') === 'lava' ? 0xff7a3d : 0x6fd0ff; const hw = LQ.w / 2, hd = LQ.d / 2;
    g.add(line([V3(-hw, r, -hd), V3(hw, r, -hd), V3(hw, r, hd), V3(-hw, r, hd), V3(-hw, r, -hd)], c));
    for (const [x, z] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) g.add(dashed(V3(x, 0.1, z), V3(x, r, z), c));
    g.add(arrowHead(kit, V3(0, r, 0), V3(0, 1, 0), c, 0.6)); if (str(part, 'trigger', 'near') === 'signal') g.add(channelLinks(part, ['switch'], 0.5));
    return g; // scales with the part (xz) like the liquid itself
  },
};

// =====================================================================================
// Wrecking ball: a huge ball on a chain; swings across the path or circles a mast. Knocks you flying.
// =====================================================================================
const WB = { R: 1.2 };
const wbLen = (part) => clamp(num(part, 'length', 6), 3, 12);
const WB_LOW = 1.5; // ball centre height at the bottom of its path
const wbH = (part) => { const L = wbLen(part); return str(part, 'mode', 'swing') === 'circle' ? L * Math.cos(clamp(num(part, 'angle', 55), 10, 80) * DEG) + WB_LOW : L + WB_LOW; };
function wbMesh(part, kit) {
  const L = wbLen(part), H = wbH(part), circle = str(part, 'mode', 'swing') === 'circle'; const g = kit.group();
  if (circle) {
    g.add(kit.cyl(0.35, 0.45, H + 0.3, 'metalDark', 12)); const base = kit.cyl(1.0, 1.1, 0.3, 'yellow', 16); g.add(base);
    const cap = kit.cyl(0.6, 0.6, 0.4, 'red', 12); cap.position.y = H - 0.1; g.add(cap);
  } else {
    for (const sx of [-1, 1]) { const p = kit.roundedBox(0.5, H + 0.3, 0.5, 0.08, 'metalDark'); p.position.x = sx * 2.6; g.add(p); const f = kit.box(1.0, 0.25, 1.0, 'yellow'); f.position.x = sx * 2.6; g.add(f); }
    const bar = kit.roundedBox(5.8, 0.45, 0.55, 0.08, 'yellow'); bar.position.y = H - 0.1; g.add(bar); const st = stripes(kit, 5.6, 0.06, 0.57, 14); st.position.y = H + 0.05; g.add(st);
  }
  const arm = kit.group(); arm.position.y = H; g.add(arm);
  const ch = kit.cyl(0.07, 0.07, L - WB.R, 'metal', 6); ch.rotation.x = Math.PI; arm.add(ch);
  for (let i = 1; i < L - WB.R; i += 0.6) { const lk = kit.mesh(new THREE.TorusGeometry(0.12, 0.035, 5, 10), 'metalDark'); lk.position.y = -i; lk.rotation.y = (i * 3) % Math.PI; arm.add(lk); }
  const ball = kit.group(); ball.position.y = -L; arm.add(ball);
  const sph = kit.sphere(WB.R, 0x3a3f4b); sph.position.y = -WB.R; ball.add(sph);
  const band = kit.mesh(new THREE.TorusGeometry(WB.R * 1.0, 0.1, 8, 28), 'red'); band.rotation.x = Math.PI / 2; ball.add(band);
  const shine = kit.sphere(0.2, 'white'); shine.position.set(-0.45, 0.25, 0.65); ball.add(shine);
  const hook = kit.mesh(new THREE.TorusGeometry(0.22, 0.07, 6, 12), 'metal'); hook.position.y = WB.R + 0.05; ball.add(hook);
  g.userData.refs = { arm, H, L };
  return g;
}
class WreckingBall extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.L = wbLen(part); this.H = wbH(part); this.circle = str(part, 'mode', 'swing') === 'circle'; this.amp = clamp(num(part, 'angle', 55), 10, 80) * DEG;
    this.period = Math.max(1, num(part, 'period', 4)); this.phase = num(part, 'phase', 0); this.damage = bool(part, 'damage', false); this.force = num(part, 'force', 16);
    this.cd = 0; this.prev = null; this._d = new THREE.Vector3(); this.whT = 0;
  }
  ballLocal(T) {
    const w = (T / this.period) * Math.PI * 2;
    if (this.circle) { const r = this.L * Math.sin(this.amp); return V3(r * Math.cos(w), this.H - this.L * Math.cos(this.amp), r * Math.sin(w)); }
    const th = this.amp * Math.sin(w); return V3(0, this.H - this.L * Math.cos(th), this.L * Math.sin(th));
  }
  step(dt) {
    this.cd -= dt; const T = (Number.isFinite(this.ctx.time) ? this.ctx.time : this.t) + this.phase; const bl = this.ballLocal(T);
    const arm = this.refs.arm; if (arm) { this._d.set(bl.x, bl.y - this.H, bl.z).normalize(); arm.quaternion.setFromUnitVectors(DOWN, this._d); }
    const bw = toWorld(this, bl); const vel = this.prev ? bw.clone().sub(this.prev).divideScalar(Math.max(dt, 1e-4)) : V3(); this.prev = bw.clone();
    const p = this.player; if (!p) return;
    const sp = vel.length(); if ((this.whT -= dt) <= 0 && sp > 6 && p.pos.distanceTo(bw) < 9) { this.whT = 0.6; this.sfx('whoosh', { pitch: 0.5, volume: 0.4 }); }
    if (this.cd <= 0 && capsuleHitsPlayer(this.ctx, bw, bw, WB.R)) {
      this.cd = 0.8; const away = V3(p.pos.x - bw.x, 0, p.pos.z - bw.z); if (away.lengthSq() < 1e-4) away.set(vel.x, 0, vel.z); away.normalize();
      const hv = V3(vel.x, 0, vel.z); const dir = hv.lengthSq() > 1 ? away.multiplyScalar(0.5).add(hv.normalize().multiplyScalar(0.5)).normalize() : away;
      if (this.damage) hurtPlayer(this.ctx, bw.clone().addScaledVector(dir, -1), { knockback: this.force, force: true });
      else shove(p, V3(dir.x * this.force, 9, dir.z * this.force), 450);
      this.sfx('kick', { pitch: 0.5 }); this.sfx('pound', { pitch: 0.8, volume: 0.6 }); shake(this.ctx, 0.3, 220); this.burst('star', bw.clone().addScaledVector(dir, WB.R), { count: 8 });
    }
  }
}
const wreckingBall = {
  id: 'wrecking_ball', category: 'obstacles', label: 'Wrecking Ball', description: 'Massive ball on a chain that swings (or circles) and knocks you flying',
  size: [5.8, 7.5, 1.2], scaleMode: 'none',
  props: {
    mode: { type: 'select', label: 'Motion', options: ['swing', 'circle'], default: 'swing' },
    length: { type: 'number', label: 'Chain length', default: 6, min: 3, max: 12, step: 0.5 },
    angle: { type: 'number', label: 'Swing angle (deg)', default: 55, min: 10, max: 80, step: 5 },
    period: { type: 'number', label: 'Period (s)', default: 4, min: 1, max: 12, step: 0.5 },
    phase: { type: 'number', label: 'Phase (s)', default: 0, min: 0, max: 12, step: 0.1 },
    force: { type: 'number', label: 'Knock force', default: 16, min: 6, max: 30, step: 1 },
    damage: { type: 'bool', label: 'Also hurts', default: false },
  },
  buildMesh: wbMesh,
  colliders: (part) => { const H = wbH(part); return str(part, 'mode', 'swing') === 'circle' ? [cyl(0.45, H + 0.3)] : [box(0.5, H + 0.3, 0.5, [-2.6, 0, 0]), box(0.5, H + 0.3, 0.5, [2.6, 0, 0])]; },
  create: (part, ctx) => new WreckingBall(part, ctx),
  editorGizmo: (part, kit) => {
    const L = wbLen(part), H = wbH(part), a = clamp(num(part, 'angle', 55), 10, 80) * DEG; const g = kit.group();
    if (str(part, 'mode', 'swing') === 'circle') g.add(arc([0, H - L * Math.cos(a), 0], L * Math.sin(a), 0, Math.PI * 2, 'xz', 0xff8a65, 48));
    else g.add(arc([0, H, 0], L, -a, a, 'yz', 0xff8a65));
    return unscaled(g);
  },
};

// =====================================================================================
// Piston pusher: a ram that punches out of its housing on a timer (or by signal)
// =====================================================================================
const pistonStroke = (part) => clamp(num(part, 'stroke', 3), 0.5, 8);
function housingMesh(part, kit) {
  const g = kit.group(); const sig = str(part, 'mode', 'timed') === 'signal';
  const h = kit.roundedBox(2.6, 2.6, 1.8, 0.12, 'metalDark'); h.position.z = -0.9; g.add(h);
  const face = kit.box(2.2, 2.2, 0.1, 'black'); face.position.set(0, 0.2, 0.0); g.add(face);
  const st = stripes(kit, 2.64, 0.25, 1.84, 8); st.position.set(0, 2.37, -0.9); g.add(st);
  const lp = lamp(kit, sig ? chanColor(chan(part)) : 'red', 0.14); lp.position.set(0, 2.6, -0.9); g.add(lp);
  if (sig) track(part, h, 'receiver');
  g.userData.refs = { lamp: lp };
  return g;
}
function ramMesh(part, kit) {
  const g = kit.group(); const stroke = num(part, 'stroke', 3);
  const head = kit.roundedBox(2, 2, 0.8, 0.12, 'red'); head.position.set(0, 0.3, 0); g.add(head);
  const plate = kit.box(1.6, 1.6, 0.06, 'yellow'); plate.position.set(0, 0.5, 0.42); g.add(plate);
  const fist = kit.cyl(0.4, 0.4, 0.1, 'white', 5); fist.rotation.x = Math.PI / 2; fist.position.set(0, 1.3, 0.45); g.add(fist);
  const rd = kit.cyl(0.3, 0.3, stroke + 0.6, 'metal', 12); rd.rotation.x = -Math.PI / 2; rd.position.set(0, 1.3, 0); g.add(rd); // extends back into the housing
  return g;
}
class Piston extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.stroke = pistonStroke(part); this.period = Math.max(0.8, num(part, 'period', 3)); this.phase = num(part, 'phase', 0); this.force = num(part, 'force', 14);
    this.mode = str(part, 'mode', 'timed', ['timed', 'signal']); this.channel = chan(part); this.sig = sigGet(ctx, this.channel); this.ext = 0; this.ram = null; this.punchCd = 0; this.dir = dirWorld(this.yaw, 0, 0, 1); this._w = new THREE.Vector3();
  }
  onSignal(ch, on) { if (ch === this.channel) { if (on !== this.sig) this.sfx('door', { pitch: 1.3 }); this.sig = !!on; } }
  target() {
    if (this.mode === 'signal') return this.sig ? 1 : 0;
    const T = (Number.isFinite(this.ctx.time) ? this.ctx.time : this.t) + this.phase; const c = ((T % this.period) + this.period) % this.period / this.period;
    return c < 0.45 ? 0 : c < 0.75 ? 1 : 0; // rest, punch & hold, retract
  }
  step(dt) {
    if (!this.ram && !this._spawned) { this._spawned = true; this.ram = spawnPart(this.ctx, 'mech_ram', this.pos, this.yaw, { stroke: this.stroke }); }
    const tgt = this.target(); const prev = this.ext;
    this.ext = tgt > this.ext ? Math.min(1, this.ext + dt / 0.16) : Math.max(0, this.ext - dt / 0.9);
    const vel = ((this.ext - prev) * this.stroke) / Math.max(dt, 1e-4);
    if (this.ram) { this._w.copy(this.pos).addScaledVector(this.dir, this.ext * this.stroke); this.ram.setPose(this._w, this.yaw); }
    if (tgt === 1 && prev === 0) { const p = this.player; if (p && p.pos.distanceTo(this.pos) < 16) this.sfx('cannon', { pitch: 1.6, volume: 0.5 }); }
    if (this.ext === 1 && prev < 1) { this.burst('dust', this.world(0, 0.3, this.stroke + 0.5), { count: 6 }); }
    if (this.refs.lamp) this.refs.lamp.visible = this.mode === 'signal' ? this.sig : tgt === 1 || Math.floor(this.t * 6) % 2 === 0;
    // punch: anyone right in front of the moving head gets flung
    this.punchCd -= dt; const p = this.player;
    if (p && vel > 4 && this.punchCd <= 0) {
      const l = this.playerLocal(); const r = p.radius ?? 0.4; const front = this.ext * this.stroke + 0.4;
      if (l && Math.abs(l.x) < 1 + r && l.y > -1.4 && l.y < 2.3 && l.z > front - 0.6 && l.z < front + r + 0.5) {
        this.punchCd = 0.5; const v = this.dir.clone().multiplyScalar(this.force); v.y = 6; shove(p, v, 350);
        this.sfx('kick', { pitch: 0.7 }); shake(this.ctx, 0.2, 150); this.burst('star', p.pos.clone().add(V3(0, 1, 0)), { count: 6 });
      }
    }
  }
  dispose() { despawn(this.ctx, this.ram); this.ram = null; }
}
const piston = {
  id: 'piston', category: 'obstacles', label: 'Piston Pusher', description: 'A ram that punches out of its housing on a timer (or while its channel is ON)',
  size: [2.6, 2.6, 2.6], scaleMode: 'none', linkGroup: 'receiver',
  props: {
    stroke: { type: 'number', label: 'Stroke', default: 3, min: 0.5, max: 8, step: 0.5 },
    period: { type: 'number', label: 'Cycle (s)', default: 3, min: 1, max: 12, step: 0.5 },
    phase: { type: 'number', label: 'Phase (s)', default: 0, min: 0, max: 12, step: 0.1 },
    force: { type: 'number', label: 'Punch force', default: 14, min: 4, max: 30, step: 1 },
    mode: { type: 'select', label: 'Mode', options: ['timed', 'signal'], default: 'timed' },
    channel: { type: 'channel', label: 'Channel (signal mode)', default: 'A' },
  },
  buildMesh: (part, kit) => { const g = housingMesh(part, kit); g.add(ramMesh({ props: { stroke: pistonStroke(part) } }, kit)); g.userData.editorRam = true; return g; },
  colliders: () => [box(2.6, 2.6, 1.8, [0, 0, -0.9])],
  create: (part, ctx) => { const e = new Piston(part, ctx); const o = e.object3D; if (o.children.length) o.remove(o.children[o.children.length - 1]); return e; },
  editorGizmo: (part, kit) => { const s = pistonStroke(part); const g = kit.group(); const gh = ghost(kit, ramMesh({ props: { stroke: s } }, kit), 0xff8a65, 0.25); gh.position.z = s; g.add(gh); g.add(arrowHead(kit, V3(0, 1.3, s + 1.2), V3(0, 0, 1), 0xff8a65, 0.5)); if (str(part, 'mode', 'timed') === 'signal') g.add(channelLinks(part, ['switch'], 1.3)); return unscaled(g); },
};
const ram = {
  id: 'mech_ram', category: 'obstacles', label: 'Piston Ram', hidden: true, size: [2, 2.3, 0.8], scaleMode: 'none', props: { stroke: { type: 'number', default: 3 } },
  buildMesh: ramMesh, colliders: () => [box(2, 2, 0.8, [0, 0.3, 0])],
  create: (part, ctx) => new Mech(part, ctx),
};

// =====================================================================================
// Sweeper: low spinning arms you must jump over (bumps you aside, optional damage)
// =====================================================================================
const swSpan = (part) => clamp(num(part, 'length', 9), 4, 16);
const SW_Y = 0.35;
function sweeperMesh(part, kit) {
  const span = swSpan(part), cross = str(part, 'arms', 'bar') === 'cross'; const g = kit.group();
  g.add(kit.cyl(0.9, 1.0, 0.25, 'metalDark', 16)); const hub = kit.cyl(0.5, 0.55, SW_Y + 1.0, 'yellow', 14); g.add(hub);
  const cap = kit.sphere(0.35, 'red'); cap.position.y = SW_Y + 0.85; g.add(cap);
  const lamps = [];
  for (const ry of cross ? [0, Math.PI / 2] : [0]) {
    const a = kit.group(); a.rotation.y = ry; g.add(a);
    const bar = kit.roundedBox(span, 0.5, 0.5, 0.12, 'purple'); bar.position.y = SW_Y; a.add(bar);
    const st = stripes(kit, span - 1.4, 0.06, 0.52, Math.round(span)); st.position.y = SW_Y + 0.47; a.add(st);
    for (const sx of [-1, 1]) { const pad = kit.cyl(0.35, 0.35, 0.56, 'white', 12); pad.rotation.z = Math.PI / 2; pad.position.set(sx * (span / 2) + 0.28, SW_Y + 0.25, 0); a.add(pad); const l = lamp(kit, 'yellow', 0.1); l.position.set(sx * (span / 2 - 0.3), SW_Y + 0.5, 0); a.add(l); lamps.push(l); }
  }
  g.userData.refs = { lamps };
  return g;
}
class Sweeper extends Mech {
  constructor(part, ctx) { super(part, ctx); this.speed = num(part, 'speed', 90) * DEG; this.ang = 0; this.cd = 0; this.damage = bool(part, 'damage', false); this.force = num(part, 'force', 9); }
  onContact(p, c) {
    if (c?.kind !== 'side' || this.cd > 0 || !p) return; this.cd = 0.6;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; const s = Math.sign(this.speed) || 1; const tl = Math.hypot(dx, dz) || 1;
    const tx = (s * dz) / tl, tz = (-s * dx) / tl; // direction the arm sweeps at the player
    if (this.damage) hurtPlayer(this.ctx, V3(p.pos.x - tx, p.pos.y + 0.5, p.pos.z - tz), { knockback: this.force });
    else shove(p, V3(tx * this.force, 7, tz * this.force), 300);
    this.sfx('kick', { pitch: 1.1 }); this.burst('star', p.pos.clone().add(V3(0, 0.6, 0)), { count: 5 });
  }
  step(dt) {
    this.cd -= dt; this.ang += this.speed * dt; this.setPose(this.home, this.yaw0 + this.ang);
    const k = Math.floor(this.t * 6); (this.refs.lamps || []).forEach((l, i) => { l.visible = (i + k) % 2 === 0; });
  }
}
const sweeper = {
  id: 'sweeper', category: 'obstacles', label: 'Sweeper', description: 'Low spinning arms: jump over them or get bumped aside',
  size: [9, 1.4, 9], scaleMode: 'none',
  props: {
    speed: { type: 'number', label: 'Speed (deg/s)', default: 90, min: -360, max: 360, step: 10 },
    arms: { type: 'select', label: 'Arms', options: ['bar', 'cross'], default: 'bar' },
    length: { type: 'number', label: 'Span', default: 9, min: 4, max: 16, step: 1 },
    force: { type: 'number', label: 'Bump force', default: 9, min: 3, max: 20, step: 1 },
    damage: { type: 'bool', label: 'Also hurts', default: false },
  },
  buildMesh: sweeperMesh,
  colliders: (part) => { const s = swSpan(part); const out = [cyl(0.55, SW_Y + 1.0), box(s + 0.5, 0.5, 0.5, [0, SW_Y, 0])]; if (str(part, 'arms', 'bar') === 'cross') out.push(box(0.5, 0.5, s + 0.5, [0, SW_Y, 0])); return out; },
  create: (part, ctx) => new Sweeper(part, ctx),
  editorGizmo: (part, kit) => { const s = swSpan(part) / 2 + 0.3; const sg = Math.sign(num(part, 'speed', 90)) || 1; const g = kit.group(); g.add(arc([0, SW_Y + 0.6, 0], s, 0, sg * 1.4, 'xz', 0xffe066)); g.add(arrowHead(kit, V3(Math.sin(sg * 1.4) * s, SW_Y + 0.6, Math.cos(sg * 1.4) * s), V3(Math.cos(1.4) * sg, 0, -Math.sin(1.4)), 0xffe066)); return unscaled(g); },
};

export default [risingLiquid, wreckingBall, piston, sweeper, ram, ...gauntlet, ...playhouse, ...oddHazards];
