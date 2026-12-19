import {arenaPath,pathHit,stroke} from '../../play/arena.js';
import {beginWave,wavePose,markOnPlanet} from '../../play/orbits.js';
// dune Wave 4 minibosses (docs/design/franchises_B.md 5.2). Both are arena puzzles first, fights second:
//   The Sundial Sentinel   a seated colossus on a sundial floor. Its weak glyph opens only while ITS OWN SHADOW lies across the
//                          glowing floor glyph: turn the sun (a Sun Wheel in the arena, or wait for its slow day) while you dodge its
//                          sweeping arm, stomp rings and eye glare. Each opening moves the floor glyph (3 phases).
//   Wormcaller Azet and the Dune Leviathan   a rider on a sandworm that swims a figure-eight under the sand. Turn its three drain
//                          channels on (valves, receivers, plates: any channel source) to lower the sand a stage at a time: each
//                          stage strands the worm for a few seconds, and Azet on its head can be stomped. A named Sand Body drains too.
// Telegraphs use the combat standard (ctx.combat.telegraph: white flash + counter-coloured rim) when it exists.
import * as THREE from 'three';
import { EnemyBase, yawOf, num } from '../../parts/enemies_base.js';
import { makeRig, at, sc, bigEyes } from '../../parts/enemies_models.js';
import { box as boxCol, cyl as cylCol } from '../../collision/shapes.js';
import { C, D, ball, cylC, coneC, torusC, glyph, sunDisc, jackalHead, wrapBody } from './models.js';
import { sunDir, sunHours } from './sun.js';
import { LOOT } from './enemies.js';
import { sig, toast } from './common.js';

const TAU = Math.PI * 2;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapA = (a) => { a = ((a + Math.PI) % TAU + TAU) % TAU; return a - Math.PI; };
const spawn = (ctx, type, o) => { try { return ctx.spawn?.(type, o) || null; } catch (e) { return null; } };
function tele(e, windup, counter, onCommit) { const T = e.ctx.combat?.telegraph?.(e, { windup, counter, recover: 0.5, onCommit }); if (!T) { e._fallback = { t: windup, fn: onCommit }; } return T; }

// shared shock ring: expanding ring on the ground, hurts a grounded hero it passes
class Rings {
  constructor(e) { this.e = e; this.list = []; }
  add(x, y, z, r1, speed, color = 0xffa04a) { const wave={ x, y, z, r: 0.5, r1, speed, hit: false, color, fx: 0 };
    beginWave(this.e,wave,new THREE.Vector3(x,y,z));this.list.push(wave); }
  step(dt) {
    const p = this.e.ctx.player;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const w = this.list[i]; w.r += w.speed * dt;
      if(w.orbit){
        const front=wavePose(this.e,w,p);
        if((w.fx-=dt)<=0){
          w.fx=.075;
          for(let j=0;j<48;j++){
            const a=j*Math.PI/24;
            const at=front.points?front.points[Math.floor(j*front.points.length/48)]:new THREE.Vector3(Math.cos(a)*front.radius,0,Math.sin(a)*front.radius).applyQuaternion(front.q).add(front.pos);
            if(this.e.gravityFrame)at.applyQuaternion(this.e.gravityFrame.inv);
            this.e.fx('sparkle',at,{count:1,color:w.color,size:.25,speed:.1});
          }
        }
        if(p?.grounded&&!w.hit&&front.hits){w.hit=true;this.e.hurtPlayer(1,1.2)}
        if(front.done||w.r>=w.r1)this.list.splice(i,1);
        continue;
      }
      if ((w.fx -= dt) <= 0) { w.fx = 0.07; this.e.fx('ring', v1.set(w.x, w.y + 0.12, w.z).clone(), { color: w.color, size: w.r }); }
      if (p?.pos && !w.hit && !p.dead && p.pos.y - w.y < 0.6) { const d = Math.hypot(p.pos.x - w.x, p.pos.z - w.z); if (Math.abs(d - w.r) < 0.55) { w.hit = true; this.e.hurtPlayer(1, 1.2, new THREE.Vector3(w.x, w.y, w.z)); } }
      if (w.r >= w.r1) this.list.splice(i, 1);
    }
  }
}

// =============================================================== THE SUNDIAL SENTINEL
function buildSentinel(kit) {
  const F = D(kit); const r = makeRig(kit, 6), I = r.inner;
  const body = new THREE.Group(); body.name = 'body'; I.add(body);
  // seated colossus: throne block, legs, torso, head with the weak glyph on its brow
  body.add(F.panel(4.2, 1.6, 3, 'stoneDark', 0.08));
  for (const sx of [-1, 1]) { const leg = F.panel(1.1, 1.8, 2.6, 'stone', 0.08); leg.position.set(sx * 0.8, 1.6, 0.4); body.add(leg); }
  const torso = F.panel(2.6, 2.6, 1.6, 'stone', 0.1); torso.position.set(0, 3.0, -0.4); body.add(torso);
  const band = glyph(kit, 'sun', 1.2, 'gold'); band.position.set(0, 3.4, 0.42); body.add(band);
  const head = new THREE.Group(); head.name = 'head'; head.position.set(0, 5.6, -0.3); body.add(head);
  head.add(jackalHead(kit, 2.2, 'stone', 'gold'));
  const weak = glyph(kit, 'eye', 0.8, 'lapis'); weak.name = 'weak'; weak.position.set(0, 0.35, 0.58); head.add(weak);
  const eyes = new THREE.Group(); eyes.name = 'eyes'; head.add(eyes);
  for (const sx of [-1, 1]) eyes.add(at(sc(ball(kit, 0.12, F.g('glow', 1)), 1, 0.6, 0.4), sx * 0.3, 0.15, 0.6));
  const arms = []; for (const sx of [-1, 1]) { const a = new THREE.Group(); a.position.set(sx * 1.5, 4.0, -0.3); body.add(a); const up = F.panel(0.8, 2.6, 0.8, 'stone', 0.06); up.position.y = -2.6; a.add(up); const hand = F.panel(1.1, 0.6, 1.3, 'gold', 0.05); hand.position.set(0, -2.9, 0.2); a.add(hand); arms.push(a); }
  const gnomon = new THREE.Group(); gnomon.name = 'gnomon'; gnomon.position.set(0, 6.6, -0.3); body.add(gnomon); gnomon.add(at(coneC(kit, 0.18, 1.4, F.m('gold'), 4), 0, 0.7, 0));
  Object.assign(r, { body, head, weak, arms, eyes }); return r.root;
}
export class SundialSentinel extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 2.0, height: 6, gravity: 40, stepHeight: 0.2 });
    this.isBoss = true; this.heavy = true; this.stompable = false; this.contactDamage = 1; this.diveable = false;
    this.hp = this.maxHp = 3; this.bossName = 'The Sundial Sentinel'; this.bossSubtitle = 'Its own shadow is its weakness';
    this.bossPhases = [2 / 3, 1 / 3];
    this.arena = clamp(num(this.props.arena, 13), 8, 30); this.angles = String(this.props.glyphs ?? '125, 245, 110').split(/[ ,]+/).map(Number).filter(Number.isFinite).map((d) => d * Math.PI / 180);
    if (!this.angles.length) this.angles = [0.7]; this.stage = 0; this.awake = false; this.openT = 0; this.cd = 2.5; this.align = 0; this.rings = new Rings(this); this.glare = null; this.sweep = null; this.mi = 0; this.plate = null; this.armSwing = 0;
  }
  plateAngle() { return this.angles[this.stage % this.angles.length]; } // compass degrees in the world (the sun does not turn with the part)
  placePlate() {
    const a = this.plateAngle(), R = Math.min(this.arena * 0.55, 7.5); const x = this.home.x + Math.sin(a) * R, z = this.home.z + Math.cos(a) * R;
    let y = this.home.y; try { const g = this.ctx.world?.groundAt?.(x, z, this.home.y + 3, 8); if (g) y = g.y; } catch (e) {}
    if (!this.plate) { const kit = this.ctx.kit; const F = D(kit); const g = new THREE.Group(); const disc = new THREE.Mesh(new THREE.CircleGeometry(1.3, 28).rotateX(-Math.PI / 2), kit.mat(C.lapis, { emissive: C.lapis, emissiveIntensity: 0.4, transparent: true, opacity: 0.85, depthWrite: false })); disc.renderOrder = 2; g.add(disc); const gl = glyph(kit, 'eye', 1.4, 'gold'); gl.rotation.x = -Math.PI / 2; gl.position.y = 0.03; g.add(gl); disc.material = disc.material.clone(); this.plate = this.addFx(g); this.plateMat = disc.material; }
    this.plateR=R;
    if(this.gravityFrame?.orbit){
      const frame=this.gravityFrame;
      const home=this.home.clone();
      const gravity=this.ctx.worldRef.gravity;
      if(gravity.localVectors?.has(this.home))home.applyQuaternion(gravity.inFrame.q);
      home.applyQuaternion(frame.inv);
      const at=markOnPlanet(frame,home.add(new THREE.Vector3(Math.sin(a)*R,0,Math.cos(a)*R)));
      this.plate.position.copy(at.pos).addScaledVector(at.axis,.055);
      this.plate.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),at.axis);
    }else this.plate.position.set(x,y+.04,z);
  }
  // does the sentinel's shadow (cast away from the sun) lie across the floor glyph?
  shadowOnPlate() {
    const d = sunDir(this.ctx, v1); if (!d) return 0;
    const sh = Math.atan2(-d.x, -d.z), a = this.plateAngle(); const diff = Math.abs(wrapA(sh - a));
    const len = 6 / Math.max(0.25, d.y) * 0.9; if (len < this.plateR - 1) return 0; // a high sun's shadow is too short to reach it
    return diff < 0.26 ? 1 : diff < 0.55 ? 0.5 : 0;
  }
  think(dt) {
    const ctx = this.ctx, p = this.plr(); const d = this.toPlayer(v2);
    this.stopH(dt, 30); this.rings.step(dt);
    if(this._beam)this._beam.visible=false;
    if (this._fallback) { this._fallback.t -= dt; if (this._fallback.t <= 0) { const f = this._fallback.fn; this._fallback = null; f?.(); } }
    if (!this.awake) { if (p && d < this.arena) { this.awake = true; this.placePlate(); toast(ctx, 'The Sundial Sentinel wakes! Make its shadow fall on the glowing glyph.'); this.sfx('roar', { pitch: 0.5 }); if (!ctx.clock?.active) try { ctx.clock?.configure?.({ start: 7, speed: 2.5 }); } catch (e) {} } return; }
    // shadow alignment: glow the plate, open on contact
    const a = this.shadowOnPlate(); this.align += (a - this.align) * Math.min(1, dt * 4);
    if (this.plateMat) { this.plateMat.emissiveIntensity = 0.4 + this.align * 1.6; this.plateMat.color.setHex(a >= 1 ? C.glow : C.lapis); }
    if (this.openT > 0) { this.openT -= dt; if (this.openT <= 0) { this.sfx('stomp', { pitch: 0.5 }); this.poke(0.5); } return; }
    if (a >= 1) { this.openT = 5; this.glare = null; this.sweep = null; this.sfx('crack', { pitch: 0.6 }); this.shake(0.3, 300); toast(ctx, 'Its glyph is bare: stomp or strike its head!'); return; }
    this.turnToPlayer(0.6, dt);
    if (this.sweep) { this.sweep.t += dt; const k = this.sweep.t / 1.4; this.armSwing = Math.sin(Math.min(1, k) * Math.PI); this.sweepHit(k); if (k >= 1) this.sweep = null; }
    if (this.glare) this.glareStep(dt);
    this.cd -= dt; if (this.cd > 0 || !p) return;
    const ph = 1 + this.stage; this.cd = 3.4 - ph * 0.45; const m = ['stomp', 'sweep', 'glare'][this.mi++ % 3];
    if (m === 'stomp') tele(this, 0.9, 'dodge', () => { this.shake(0.4, 300); this.sfx('pound', { pitch: 0.5 }); for (let i = 0; i < ph; i++) setTimeout0(this, i * 0.55, () => this.rings.add(this.pos.x, this.pos.y, this.pos.z, this.arena, 7)); });
    else if (m === 'sweep') tele(this, 0.8, 'dodge', () => { this.sweep = { t: 0 }; this.sfx('whoosh', { pitch: 0.5 }); });
    else tele(this, 1.0, 'dodge', () => { this.glare = { t: 0, yaw: yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z) - 0.6, dir: 1 }; this.sfx('zap', { pitch: 0.6 }); });
  }
  sweepHit(k) { // a low arm sweep across the whole arena: jump it
    const p = this.ctx.player; if (!p?.pos || p.dead || this.sweep?.hit) return; const R = Math.min(this.arena, 3 + k * this.arena);
    if(this.gravityFrame?.orbit){
      if(!this.sweep.wave){this.sweep.wave={r:R};beginWave(this,this.sweep.wave)}
      const wave=this.sweep.wave;wave.r=R;
      const front=wavePose(this,wave,p);
      if(front.hits){this.sweep.hit=true;this.hurtPlayer(1,1.5)}
      if((this._sf=(this._sf||0)-.016)<=0){
        this._sf=.06;
        for(let j=0;j<32;j++){
          const a=j*Math.PI/16,at=front.points?front.points[2*j]:new THREE.Vector3(Math.cos(a)*front.radius,0,Math.sin(a)*front.radius).applyQuaternion(front.q).add(front.pos);
          this.fx('dust',at.clone().applyQuaternion(this.gravityFrame.inv),{count:1,speed:.5,color:0xd6a85c});
        }
      }
      return;
    }
    const dd = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z); if (Math.abs(dd - R) < 0.8 && p.pos.y - this.pos.y < 0.7) { this.sweep.hit = true; this.hurtPlayer(1, 1.5); }
    if ((this._sf = (this._sf || 0) - 0.016) <= 0) { this._sf = 0.06; this.fx('dust', new THREE.Vector3(this.pos.x, this.pos.y + 0.2, this.pos.z), { count: 2, speed: R }); this.fx('ring', new THREE.Vector3(this.pos.x, this.pos.y + 0.15, this.pos.z), { color: 0xd6a85c, size: R }); }
  }
  glareStep(dt) { // eye beam sweeping a 1.2 rad arc along the floor
    const g = this.glare; g.t += dt; const yaw = g.yaw + g.t * 0.9; const p = this.ctx.player;
    if(this.gravityFrame){
      const path=arenaPath(this,yaw,.5,15);
      if(!this._beamMat)this._beamMat=new THREE.MeshBasicMaterial({color:0xffc12f});
      stroke(this,'_beam',path,this._beamMat,.085,this.gravityFrame,2);
      for(let j=2;j<path.length;j+=3)this.fx('sparkle',path[j],{count:1,color:0xffd65a});
      if(p&&!p.dead&&pathHit(path,p.pos,.77,2))this.hurtPlayer(1,1);
      if(g.t>1.4){this.glare=null;this._beam.visible=false}
      return;
    }
    for (let i = 2; i <= 14; i += 2) this.fx('sparkle', new THREE.Vector3(this.pos.x + Math.sin(yaw) * i, this.pos.y + 0.4, this.pos.z + Math.cos(yaw) * i), { count: 1, color: 0xffd65a });
    if (p?.pos && !p.dead) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, along = dx * Math.sin(yaw) + dz * Math.cos(yaw), side = dx * Math.cos(yaw) - dz * Math.sin(yaw); if (along > 2 && along < 15 && Math.abs(side) < 0.6 && p.pos.y - this.pos.y < 1.2) this.hurtPlayer(1, 1); }
    if (g.t > 1.4) this.glare = null;
  }
  onStomp(player, ctx) { if (this.openT > 0) { this.bouncePlayer(14); return this.wound(); } this.bouncePlayer(10); this.sfx('clang', { pitch: 0.5 }); }
  onTouch(player) { if (this.openT <= 0) this.hurtPlayer(1, 1.6); }
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead) return false;
    if (this.openT > 0 && hit?.kind !== 'star') return this.wound();
    this.sfx('clang', { pitch: 0.6 }); this.fx('sparkle', this.center(), { count: 4, color: 0xffffff }); return false;
  }
  wound() {
    if (this.invuln > 0) return false; this.invuln = 1; this.hp -= 1; this.hurtFlash(); this.poke(-0.8); this.shake(0.5, 400); this.openT = 0;
    try { this.ctx.events?.emit?.('bossPhase', { entity: this, phase: 3 - this.hp, name: this.bossName }); } catch (e) {}
    if (this.hp <= 0) { this.die('crumble'); return true; }
    this.stage++; this.placePlate(); toast(this.ctx, 'The floor glyph moved! Turn the sun again.'); this.sfx('roar', { pitch: 0.55 }); return true;
  }
  dispose(){this._beamMat?.dispose();this._beam?.dispose();super.dispose()}
  onDeath() { const l = this.props.loot ?? 'goal_star'; if (l && l !== 'none') spawn(this.ctx, l, { pos: [this.pos.x, this.pos.y + 1, this.pos.z + 3], props: {} }); if (this.plate) this.removeFx(this.plate); const ch = this.props.channel; if (ch) try { this.ctx.signals?.set?.(ch, true); } catch (e) {} toast(this.ctx, 'The Sundial Sentinel crumbles. Time moves again.'); }
  animate(dt) {
    const r = this.rig; r.arms.forEach((a, i) => { a.rotation.x = -this.armSwing * 1.3; a.rotation.z = (i ? -1 : 1) * this.armSwing * 0.4; });
    if (r.head) r.head.rotation.x = this.openT > 0 ? 0.45 : 0; if (r.body) r.body.position.y = this.openT > 0 ? -0.6 : 0;
    if (r.weak) r.weak.scale.setScalar(this.openT > 0 ? 1.2 + Math.sin(this.t * 10) * 0.1 : 1);
    if (r.eyes) r.eyes.visible = this.openT <= 0;
  }
}
// tiny deferred-call helper on an entity's own clock (no setTimeout: deterministic, dies with the entity)
function setTimeout0(e, t, fn) { (e._later ||= []).push({ t, fn }); if (!e._laterHooked) { e._laterHooked = true; const base = e.afterPhysics.bind(e); e.afterPhysics = (dt, c) => { base(dt, c); for (let i = e._later.length - 1; i >= 0; i--) { const L = e._later[i]; if ((L.t -= dt) <= 0) { e._later.splice(i, 1); try { L.fn(); } catch (err) {} } } }; } }

// =============================================================== WORMCALLER AZET + THE DUNE LEVIATHAN
const SEGS = 9;
function buildLeviathan(kit) {
  const F = D(kit); const g = kit.group(); const r = makeRig(kit, 2.4); g.add(r.root); const I = r.inner;
  const head = new THREE.Group(); head.name = 'head'; I.add(head);
  head.add(at(sc(ball(kit, 1.3, F.m('sandDark')), 1, 0.9, 1.2), 0, 1.2, 0));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; head.add(at(coneC(kit, 0.12, 0.5, 0xfff6e0, 5), Math.sin(a) * 0.8, 1.2 + Math.cos(a) * 0.8, 1.45, Math.PI / 2, 0, 0)); }
  head.add(at(torusC(kit, 0.85, 0.12, F.m('clay'), undefined, 20), 0, 1.2, 1.35));
  const rider = wrapBody(kit, 1.4, 'red'); rider.g.position.set(0, 2.2, -0.3); rider.g.name = 'rider'; head.add(rider.g);
  const staff = at(cylC(kit, 0.04, 0.04, 1.8, F.m('gold'), 6), 0.35, 3.2, -0.2); head.add(staff); head.add(at(sc(ball(kit, 0.15, F.g('turq', 1)), 1, 1, 1), 0.35, 4.1, -0.2));
  const segs = []; for (let i = 0; i < SEGS; i++) { const s = new THREE.Group(); const k = 1 - i / (SEGS + 2); s.add(at(sc(ball(kit, 1.1 * k, F.m(i % 2 ? 'sand' : 'sandDark')), 1, 0.85, 1), 0, 0, 0)); s.add(at(coneC(kit, 0.2 * k, 0.6 * k, F.m('stoneDark'), 5), 0, 0.95 * k, 0)); s.name = 'seg' + i; g.add(s); segs.push(s); }
  r.segs = segs; r.head = head; r.rider = rider.g; g.userData.rig = r; return g;
}
export class DuneLeviathan extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.3, height: 2.4, gravity: 0 }); this.gravity = 0; this.noPhysics = true;
    this.isBoss = true; this.heavy = true; this.stompable = false; this.contactDamage = 1; this.diveable = false;
    this.hp = this.maxHp = 3; this.bossName = 'Wormcaller Azet'; this.bossSubtitle = 'and the Dune Leviathan: drain the sand to strand it'; this.bossPhases = [2 / 3, 1 / 3];
    this.R = clamp(num(this.props.size, 9), 4, 24); this.periodS = Math.max(6, num(this.props.period, 14));
    this.drains = String(this.props.drains ?? 'A, B, C').split(/[ ,]+/).filter(Boolean).slice(0, 3); this.lake = typeof this.props.lake === 'string' ? this.props.lake : '';
    this.drained=new Set();this.retry=0;
    this.stage = 0; this.strandT = 0; this.awake = false; this.cd = 3; this.rings = new Rings(this); this.hist = []; this.breach = null; this.lob = 0;
    const r = this.object3D.userData.rig; this.segs = r?.segs || []; this.headG = r?.head; this.riderG = r?.rider; this.T0 = 0; this.depth = 1.6;
  }
  onSignal(ch,on){
    if(on&&!this.inactive&&this.drains.includes(ch))this.drained.add(ch);
  }
  pathAt(T, out) { const u = TAU * T / this.periodS; const s = Math.sin(u), c = Math.cos(u); const x = this.R * s, z = this.R * 0.55 * s * c * 2; const [wx, wz] = [x * Math.cos(this.homeYaw) + z * Math.sin(this.homeYaw), -x * Math.sin(this.homeYaw) + z * Math.cos(this.homeYaw)]; return out.set(this.home.x + wx, this.home.y, this.home.z + wz); }
  think(dt) {
    const ctx = this.ctx, p = this.plr(); const T = ctx.time || 0; this.rings.step(dt);
    if (this._fallback) { this._fallback.t -= dt; if (this._fallback.t <= 0) { const f = this._fallback.fn; this._fallback = null; f?.(); } }
    if (!this.awake && p && this.toPlayer(v2) < this.R + 8) { this.awake = true; toast(ctx, 'Wormcaller Azet rides the Dune Leviathan! Drain the sand to strand it.'); this.sfx('roar', { pitch: 0.4 }); }
    // drains: each newly-on channel lowers the sand one stage and strands the worm
    for(const ch of this.drains)if(sig(ctx,ch))this.drained.add(ch);
    const on=this.drains.filter(ch=>this.drained.has(ch)).length;
    const cleared=this.maxHp-this.hp;
    // Each unique activation pays for one opening. Queue simultaneous
    // activations and repeat missed openings after one attack cycle.
    if(this.strandT<=0&&(this.stage>cleared||this.stage>0&&this.stage===this.drains.length&&this.hp>0)&&(this.retry-=dt)<=0){
      this.strandT=6;this.breach=null;this.retry=4;
      toast(ctx,'The worm is stranded again! Strike Azet!');
    }
    if (on>this.stage && this.stage<=cleared && this.hp>0 && this.strandT<=0) { this.stage++; this.strandT = 6; this.retry=4;this.breach=null; this.sfx('stomp', { pitch: 0.4 }); this.shake(0.4, 500); toast(ctx, this.stage >= this.drains.length ? 'The lake is dry: the Leviathan is stranded!' : 'The sand drops! The Leviathan is stranded: stomp Azet!'); this.drainLake(); }
    let target;
    if (this.strandT > 0) { this.strandT -= dt; target = this.pos.clone(); target.y = this.home.y - 0.2; this.depth += (-0.2 - this.depth) * Math.min(1, dt * 3); }
    else { if (!this.breach) this.T0 += dt; target = this.pathAt(this.T0, v1).clone(); const want = this.breach ? -0.4 : 1.6 - this.stage * 0.5; this.depth += (want - this.depth) * Math.min(1, dt * 2.5); }
    target.y = this.home.y - this.depth;
    // breach: rise toward the hero's marked spot
    if (this.breach) { const b = this.breach; b.t += dt; if (b.t > 0.9 && !b.done) { b.done = true; this.sfx('chomp', { pitch: 0.5 }); this.fx('debris', b.pos.clone().setY(b.pos.y + 1), { count: 18, color: C.sand, speed: 6 }); this.rings.add(b.pos.x, b.pos.y, b.pos.z, 5, 8, 0xd6a85c); const pl = ctx.player; if (pl?.pos && pl.pos.distanceTo(b.pos) < 2.2) this.hurtPlayer(1, 2.5, b.pos); } target.x = b.pos.x; target.z = b.pos.z; if (b.t > 2) this.breach = null; }
    const dx = target.x - this.pos.x, dz = target.z - this.pos.z; const yaw = Math.hypot(dx, dz) > 0.05 ? yawOf(dx, dz) : this.yaw;
    const k = Math.min(1, dt * (this.breach ? 8 : 4)); this.pos.x += dx * k; this.pos.z += dz * k; this.pos.y += (target.y - this.pos.y) * k; this.yaw = this.yaw + wrapA(yaw - this.yaw) * Math.min(1, dt * 3);
    const head=this.pos.clone();
    if(this.gravityFrame)head.applyQuaternion(this.gravityFrame.q);
    this.hist.unshift(head); if (this.hist.length > SEGS * 6 + 2) this.hist.pop();
    this.stompable = this.strandT > 0; this.noContact = this.depth > 0.9 && !this.breach;
    this.cd -= dt; if (this.cd > 0 || !p || this.strandT > 0 || !this.awake) return;
    this.cd = 4.2 - this.stage * 0.6;
    if ((this.lob++ % 2) === 0) { const tp = p.pos.clone(); this.fx('ring', tp.clone().setY(tp.y + 0.08), { color: 0xff5a4a, size: 1.8 }); if(this.gravityFrame)tp.applyQuaternion(this.gravityFrame.q);
      tele(this, 0.6, 'dodge', () => { if(this.strandT<=0)this.breach = { t: 0, pos: tp, done: false }; }); }
    else tele(this, 0.5, 'dodge', () => { for (let i = 0; i < 2 + this.stage; i++) { const a = (i / (2 + this.stage)) * TAU; const tp = p.pos.clone().add(v2.set(Math.sin(a) * 2, 0, Math.cos(a) * 2)); this.fx('ring', tp.clone().setY(tp.y + 0.08), { color: 0xffa04a, size: 1.2 }); setTimeout0(this, 0.8 + i * 0.15, () => { this.fx('debris', tp.clone().setY(tp.y + 0.5), { count: 6, color: C.sand }); const pl = this.ctx.player; if (pl?.pos && pl.pos.distanceTo(tp) < 1.3) this.hurtPlayer(1, 1, tp); }); } this.sfx('whoosh', { pitch: 0.8 }); });
  }
  drainLake() { if (!this.lake) return; for (const e of this.ctx.world?.entities || []) if (e?.part?.type === 'dune_sand_body' && e.part.props?.name === this.lake) { try { e.onRuleAction?.('setLevel', { value: Math.max(0, (e.marks?.length || 4) - 1 - this.stage) }, this.ctx); } catch (err) {} } }
  onStomp(player, ctx) { if (this.strandT <= 0) { this.hurtPlayer(1); return; } this.bouncePlayer(14); this.wound(); }
  onTouch() { if (this.strandT <= 0 && !this.noContact) this.hurtPlayer(1, 1.5); }
  onHit(hit, ctx = this.ctx) { if (this.dying || this.dead) return false; if (this.strandT > 0 && hit?.kind !== 'star') return this.wound(); this.sfx('clang', { pitch: 0.5 }); return false; }
  wound() {
    if (this.invuln > 0) return false; this.invuln = 1.2; this.hp -= 1; this.hurtFlash(); this.poke(-0.8); this.shake(0.4, 300); this.strandT = 0;
    try { this.ctx.events?.emit?.('bossPhase', { entity: this, phase: 3 - this.hp, name: this.bossName }); } catch (e) {}
    if (this.hp <= 0) { this.die('poof'); return true; } toast(this.ctx, this.hp === 1 ? 'One more stage of sand to drain!' : 'Azet clings on. Drain more sand!'); return true;
  }
  onDeath() { const l = this.props.loot ?? 'goal_star'; if (l && l !== 'none') spawn(this.ctx, l, { pos: [this.home.x, this.home.y + 1, this.home.z], props: {} }); const ch = this.props.channel; if (ch) try { this.ctx.signals?.set?.(ch, true); } catch (e) {} toast(this.ctx, 'The Dune Leviathan sinks into the deep sand, and Azet flees on foot!'); }
  animate(dt) {
    for (let i = 0; i < this.segs.length; i++) {
      const saved=this.hist[Math.min(this.hist.length - 1, (i + 1) * 5)];
      const h=saved&&this.gravityFrame?saved.clone().applyQuaternion(this.gravityFrame.inv):saved||this.pos; const s = this.segs[i];
      s.position.set(h.x - this.pos.x, h.y - this.pos.y + Math.sin(this.t * 4 + i) * 0.1, h.z - this.pos.z); // object3D follows the head: segments are relative
      s.position.applyAxisAngle(v1.set(0, 1, 0), -this.yaw);
    }
    if (this.headG) this.headG.rotation.x = this.breach ? -0.6 : this.strandT > 0 ? 0.25 : 0;
    if (this.riderG) this.riderG.rotation.z = this.strandT > 0 ? Math.sin(this.t * 8) * 0.2 : 0;
  }
}

export const MINIBOSSES = [
  { id: 'dune_sundial_sentinel', category: 'enemies', label: 'The Sundial Sentinel', size: [4.2, 7, 3], scaleMode: 'uniform', tier: 3, boss: true, miniboss: true,
    tags: ['boss', 'miniboss', 'colossus', 'sundial', 'shadow', 'sun', 'puzzle', 'statue'],
    description: 'Miniboss: a seated colossus on a sundial floor. Its weak glyph only opens while its OWN shadow lies on the glowing floor glyph: turn the sun with a Sun Wheel (or wait: it starts a slow day itself) while you jump its arm sweeps and stomp rings and dodge its eye glare. Three openings.',
    props: { arena: { type: 'number', label: 'Arena radius (m)', default: 13, min: 8, max: 30, step: 0.5 }, glyphs: { type: 'text', label: 'Floor glyph angles (deg)', default: '125, 245, 110', tip: 'Compass direction (0 = +Z, 90 = +X) of the floor glyph for each phase. Shadows fall away from the sun: morning about 240, afternoon about 120, so pick angles between 100 and 260' }, channel: { type: 'channel', label: 'Channel on when defeated', default: '' }, loot: LOOT('goal_star') },
    buildMesh: (part, kit) => buildSentinel(kit), create: (part, ctx) => new SundialSentinel(part, ctx), colliders: () => [boxCol(4.2, 1.6, 3)] },
  { id: 'dune_dune_leviathan', category: 'enemies', label: 'Wormcaller Azet', size: [3, 4, 3], scaleMode: 'uniform', tier: 3, boss: true, miniboss: true,
    tags: ['boss', 'miniboss', 'worm', 'sandworm', 'rider', 'sand', 'drain', 'puzzle'],
    description: 'Miniboss: Wormcaller Azet rides the Dune Leviathan in a figure-eight under the sand, breaching under your feet (watch the red ring) and raining sand spouts. Turn its three drain channels on (valves, receivers, plates) to lower the sand one stage at a time: each stage strands the worm, so stomp Azet. A Sand Body named in "Lake" drains with it.',
    props: { size: { type: 'number', label: 'Figure-eight size (m)', default: 9, min: 4, max: 24, step: 0.5 }, period: { type: 'number', label: 'Lap time (s)', default: 14, min: 6, max: 60, step: 1 }, drains: { type: 'text', label: 'Drain channels', default: 'A, B, C', tip: 'Three channels. Each counts once, including a brief pulse. Missed openings return.' }, lake: { type: 'text', label: 'Lake (Sand Body name)', default: '' }, channel: { type: 'channel', label: 'Channel on when defeated', default: '' }, loot: LOOT('goal_star') },
    buildMesh: (part, kit) => buildLeviathan(kit), create: (part, ctx) => new DuneLeviathan(part, ctx) },
];
