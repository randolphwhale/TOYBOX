import {startPulse,drawPulse,pulseMesh} from '../../play/pulseMesh.js';
import {arenaPoint, floorMark, impactRing, surfaceHeight, surfaceSite} from '../../parts/bossPath.js';
import {Snowstorm,gustSector} from './bossWeather.js';
// frost bosses: MB Chief Yodelmop (yeti chieftain: alphorn echo rings, belly-flop pound, imp summons) and
// B Grandmother Glacier (ice giant: immune to everything but heat on her four glowing joints. Redirect sunlight onto them
// with Sun Mirrors, or scorch them with fire; each melted joint staggers her).
import * as THREE from 'three';
import { Foe, enemy, LOOT, fwd, yawOf, num, chill } from './foe.js';
import { spawnPart } from '../../parts/mech_util.js';
import { T, C, ball, glowM, iceM, yetiBody, yetiArm, beanie, scarf, crystalCluster, iceCrystal, icicle } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const eyesAt = (F, style, x, y, z, s = 1) => { const e = F.eyes(style); e.position.set(x, y, z); e.scale.setScalar(s); return e; };
const isHeat = (h) => h && (h.kind === 'fire' || h.element === 'fire' || h.element === 'sun');

// shared pooled shock rings for both bosses
function ringPool(self) {
  return {
    rings: [],
    hide() { for (const w of this.rings) w.mesh.visible = false; },
    emit(x, y, z, speed = 8, max = 12, color = C.ice) {
      let w = this.rings.find((r) => !r.alive);
      if (!w) {
        const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false });
        w = { mesh: self.addFx(pulseMesh(mat, true)) }; this.rings.push(w);
      }
      w.mesh.material.color.setHex(color);
      Object.assign(w, { front:startPulse(self,.8,new THREE.Vector3(x,y,z)), alive: true, hit: false, r: 0.8, x, y, z, speed, max }); w.mesh.visible = true;
    },
    step(dt) {
      const p = self.plr();
      for (const w of this.rings) {
        if (!w.alive) continue; w.r += dt * w.speed; w.mesh.material.opacity = Math.max(0, 0.85 - w.r / (w.max * 1.2));
        if(drawPulse(self,w.front,w.mesh,(p?.mounted?.body?.grounded??p?.grounded)===false?null:p,w.r))self.hurtPlayer(1,1.6,_u.set(w.x,w.y,w.z));
        if (w.r > w.max) { w.alive = false; w.mesh.visible = false; }
      }
    },
  };
}

// ============================================================ MB: Chief Yodelmop
class ChiefYodelmop extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.0, height: 2.8, hp: 12, speed: 2.2, heavy: true, weak: { fire: 1.5 }, freezable: false, stepHeight: 0.6, loot: 'frost_aurora_shard' }); this.isBoss = true;
    this.hp = this.maxHp = num(this.props.hp, 12); this.setState('intro'); this.n = 0; this.cd = 0; this.ringsP = ringPool(this);
    this.sky=new Snowstorm(this);this.bossPhases=[.5];
    this.bossSubtitle='Jump the echoes and strike while he catches his breath';
    const o = this.object3D; this.armL = o.getObjectByName('armL'); this.armR = o.getObjectByName('armR'); this.horn = o.getObjectByName('horn'); this.dz = o.getObjectByName('dz');
  }
  get phase2() { return this.hp <= this.maxHp / 2; }
  think(dt, ctx) {
    this.ringsP.step(dt);this.sky.step(dt);
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (this.dz) this.dz.visible = s === 'winded';
    if (s === 'intro') { this.stopH(dt); if (d < 18) { toast(ctx, 'Chief Yodelmop! Jump his echo rings, hit him while he catches his breath'); this.sfx('roar', { pitch: 0.8 }); this.setState('stalk'); } return; }
    if (s === 'stalk') {
      this.chase(dt, this.speed * (this.phase2 ? 1.4 : 1), 1, 4); if (d < 2.6) this.strike(2.8, 0.1, 1, 2);
      if (st > (this.phase2 ? 2 : 2.8)) { const k = this.n++ % 3; this.setState(k === 0 ? 'horn' : k === 1 ? 'flop' : 'summon'); }
      return;
    }
    if (s === 'horn') {
      this.stopH(dt); this.turnToPlayer(3, dt);
      const blasts = this.phase2 ? 3 : 2; const k = Math.floor((st - 0.6) / 0.7);
      if (st > 0.6 && k !== this._k && k < blasts) { this._k = k; this.ringsP.emit(this.pos.x, this.pos.y, this.pos.z, 8 + k, 14); this.sfx('roar', { pitch: 1.6 }); this.shake(0.25, 200); this.fx('ring', this.pos.clone(), { size: 4, color: C.gold }); }
      if (st > 0.6 + blasts * 0.7 + 0.3) { this._k = -1; this.setState('winded'); }
      return;
    }
    if (s === 'flop') {
      if (st < 0.5) { this.stopH(dt); this.turnToPlayer(8, dt); this.poke(-0.3); return; }
      if (!this._j) { this._j = true; const p = this.plr(); const tt = 1.1; if (p) { this.body.vel.set((p.pos.x - this.pos.x) / tt, 16, (p.pos.z - this.pos.z) / tt); this.body.grounded = false; } this.sfx('jump', { pitch: 0.5 }); return; }
      if (this.body.grounded && st > 0.8) {
        this._j = false; this.body.vel.x = this.body.vel.z = 0; this.sfx('stomp', { pitch: 0.6 }); this.shake(0.5, 300); this.fx('snowpuff', this.pos.clone(), { count: 20 });
        this.ringsP.emit(this.pos.x, this.pos.y, this.pos.z, 10, 9);
        const p = this.plr(); if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 3 && Math.abs(p.pos.y - this.pos.y) < 1.2) this.hurtPlayer(1, 2.2);
        if(this.phase2)for(let i=0;i<4;i++){
          const a=i*Math.PI/2+this.rng()*.7,r=2+this.rng()*6;
          this.sky.icicle(_w.set(this.pos.x+Math.cos(a)*r,this.pos.y,this.pos.z+Math.sin(a)*r),.56+i*.08);
        }
        this.setState('winded');
      } else if (st > 3) { this._j = false; this.setState('winded'); }
      return;
    }
    if (s === 'summon') {
      this.stopH(dt);
      if (st > 0.7 && !this._sum) { this._sum = true; this.sfx('whistle', { pitch: 0.8 }); for (const sx of [-1, 1]) { const f = fwd(this.yaw + sx * 0.9); this.sky.summon(this.phase2 ? 'frost_avalanche_roller' : 'frost_snowball_imp', _w.set(this.pos.x + f.x * 2.5, this.pos.y, this.pos.z + f.z * 2.5), this.yaw, { loot: 'none' }); } }
      if (st > 1.5) { this._sum = false; this.setState('stalk'); }
      return;
    }
    if (s === 'winded') { this.stopH(dt); if (st > (this.phase2 ? 1.8 : 2.6)) this.setState('stalk'); }
  }
  onHit(hit, ctx) {
    if (this.state === 'intro') this.setState('stalk');
    if (this.state !== 'winded' && hit && !isHeat(hit) && hit.kind !== 'explosion') { hit = { ...hit, damage: (hit.damage ?? 1) * 0.5 }; }
    const k = hit?.kind; if (k === 'stomp' || k === 'pound') hit = { ...hit, kind: 'blunt', damage: k === 'pound' ? 3 : 2 };
    return this.applyDamage(hit, ctx);
  }
  onActiveChange(on) { if (!on) {this.ringsP.hide();this.sky.hide()} }
  dispose(){this.sky.clear();super.dispose()}
  onDeath(style, hit) { this.ringsP.hide();this.sky.clear(); super.onDeath(style, hit); toast(this.ctx, 'Chief Yodelmop yodels his surrender!'); } // mini-boss: drops its Loot prop only (no goal star, the level goes on)
  animate(dt) {
    const s = this.state; const h = s === 'horn';
    if (this.armL) this.armL.rotation.x = h ? -1.5 : s === 'flop' ? -2.8 : Math.sin(this.t * 3) * 0.3;
    if (this.armR) this.armR.rotation.x = h ? -1.5 : s === 'flop' ? -2.8 : -Math.sin(this.t * 3) * 0.3;
    if (this.horn) this.horn.visible = h;
    if (this.dz?.visible) this.dz.rotation.y += 7.2*dt;
  }
}
export const chiefYodelmop = enemy('frost_chief_yodelmop', 'Chief Yodelmop', 'MINI-BOSS: the yeti chieftain. Alphorn echo rings, belly-flop pounds and imp summons; hits only bite while he is winded', [2.2, 3, 2],
  { tags: ['boss', 'miniboss', 'yeti'], tier: 2, boss: true, max: 2, props: { hp: { type: 'number', label: 'HP', default: 12, min: 4, max: 40, step: 1 }, loot: LOOT('frost_aurora_shard') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(2.8); const b = yetiBody(kit, 1.4, C.fur, 0x6a9ad0); r.inner.add(b); r.inner.add(eyesAt(F, 'angry', 0, 2.08, 0.46, 1));
    const crown = kit.group(); crown.position.y = 2.45; r.inner.add(crown); const band = kit.cyl(0.42, 0.45, 0.14, C.wool, 14); crown.add(band);
    for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; const sp = iceCrystal(kit, 0.32 + (i === 2 ? 0.15 : 0), C.ice); sp.position.set(Math.sin(a) * 0.4, 0.1, Math.cos(a) * 0.4); crown.add(sp); }
    const sc = scarf(kit, 0.55, C.wool); sc.position.y = 1.55; r.inner.add(sc);
    for (const [n, sx] of [['armL', -1], ['armR', 1]]) { const a = yetiArm(kit, 1.4); a.name = n; a.position.set(sx * 0.85, 1.5, 0); r.inner.add(a); }
    const horn = kit.group(); horn.name = 'horn'; horn.visible = false; horn.position.set(0, 1.85, 0.55); r.inner.add(horn);
    const tube = kit.cyl(0.06, 0.12, 2.4, C.wood, 8); tube.rotation.x = Math.PI / 2 + 0.4; horn.add(tube); const bell = kit.cone(0.3, 0.4, C.wood, 12); bell.rotation.x = -Math.PI / 2 - 0.4; bell.position.set(0, -0.93, 2.21); horn.add(bell);
    const dz = kit.group(); dz.name = 'dz'; dz.visible = false; dz.position.y = 3; r.inner.add(dz); for (let i = 0; i < 4; i++) { const s = kit.star(0.16, 0.06, C.gold); s.position.set(Math.cos(i * 1.57) * 0.6, 0, Math.sin(i * 1.57) * 0.6); dz.add(s); }
    return r.root; }, ChiefYodelmop);

// ============================================================ B: Grandmother Glacier
const JOINTS = [['jointLS', 'left shoulder'], ['jointRS', 'right shoulder'], ['jointLK', 'left knee'], ['jointRK', 'right knee']];
class GrandmotherGlacier extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.8, height: 6, hp: 12, speed: 0.8, heavy: true, stompable: false, freezable: false, contactDamage: 1, stepHeight: 0.6 }); this.isBoss = true;
    this.perJoint = Math.max(1, num(this.props.jointHeat, 3));
    const o = this.object3D;
    this.joints = JOINTS.map(([n, label]) => ({ name: n, label, node: o.getObjectByName(n), heat: 0, melted: false, wp: new THREE.Vector3() }));
    this.hp = this.maxHp = this.perJoint * 4; this.setState('intro'); this.n = 0; this.ringsP = ringPool(this);
    this.armL = o.getObjectByName('gArmL'); this.armR = o.getObjectByName('gArmR'); this.legL = o.getObjectByName('gLegL'); this.legR = o.getObjectByName('gLegR'); this.breath = o.getObjectByName('breath');
    this.sky=new Snowstorm(this);this.marks=this.sky.marks;
    this.bossPhases=[.75,.5,.25];
    this.bossSubtitle='Melt all four joints with fire or reflected sunlight';
  }
  get phase2() { return this.hp <= this.maxHp / 2; }
  jointWorld(j) { if (j.node) { j.node.getWorldPosition(j.wp); if (!Number.isFinite(j.wp.x) || j.wp.lengthSq() === 0) j.wp.copy(this.pos).setY(this.pos.y + 3); } else j.wp.copy(this.pos).setY(this.pos.y + 3); return j.wp; }
  // Sun Mirrors ask where to aim: nearest un-melted joint
  sunTarget(from) { let best = null, bd = Infinity; for (const j of this.joints) { if (j.melted) continue; const p = this.jointWorld(j); const d = from ? p.distanceToSquared(from) : 0; if (d < bd) { bd = d; best = p; } } return best ? best.clone() : null; }
  heatJoint(pos, amount = 1) {
    let best = null, bd = 30;
    for (const j of this.joints) { if (j.melted) continue; const d = pos ? this.jointWorld(j).distanceToSquared(pos) : 0; if (d < bd) { bd = d; best = j; } }
    if (!best && !pos) best = this.joints.find((j) => !j.melted);
    if (!best) return false;
    amount=Math.min(amount,this.perJoint-best.heat);
    best.heat += amount; this.hp = Math.max(0, Math.round((this.hp - amount) * 100) / 100); this.hurtFlash(0.3, 0xffaa44);
    const at=this.jointWorld(best).clone(),frame=this.ctx.worldRef?.gravity?.inFrame;
    if(frame)at.applyQuaternion(frame.inv);
    this.fx('steam', at, { count: 8 }); this.sfx('fire', { pitch: 1.4, volume: 0.6 });
    if (best.node) { const k = Math.min(1, best.heat / this.perJoint); best.node.scale.setScalar(1 + k * 0.3); }
    if (best.heat >= this.perJoint - 0.01) {
      best.melted = true; if (best.node) best.node.visible = false;
      this.fx('ice', at, { count: 24 }); this.fx('splash',at,{count:12}); this.sfx('break', { pitch: 0.6 }); this.shake(0.5, 400);
      toast(this.ctx, `Her ${best.label} melts! ${this.joints.filter((j) => !j.melted).length} joints left`);
      // A broken joint can interrupt any move, including its recovery.
      // Reset the one-shot latches here so the next cycle can fire.
      this._sl=this._rn=this._sm=this._ro=false;
      this.cancelPose();
      if (this.hp <= 0) this.die('poof', null); else this.setState('stagger');
    }
    return true;
  }
  onHit(hit, ctx) {
    if (this.dying || this.dead || !hit) return false;
    if (this.state === 'intro') this.setState('walk');
    if (isHeat(hit)) { const sun = hit.element === 'sun'; if (this.invuln > 0 && !sun) return false; const basis=ctx.worldRef?.gravity?.inFrame?.q;
      const contact=hit.pos?.isVector3?(basis?hit.pos.clone().applyQuaternion(basis):hit.pos):null;
      const ok = this.heatJoint(contact, sun ? 0.35 : 0.5 * Math.max(1, hit.damage ?? 1)); if (ok && !sun) this.invuln = 0.5; return ok; }
    this.sfx('clang', { pitch: 0.7 }); this.fx('ice', hit.pos?.isVector3 ? hit.pos : this.center(), { count: 5 });
    if (!this._hintT || this.t - this._hintT > 8) { this._hintT = this.t; toast(ctx, 'Solid ice! Melt her glowing joints with sunlight (Sun Mirrors) or fire'); }
    return false;
  }
  think(dt, ctx) {
    this.ringsP.step(dt);
    this.sky.step(dt);
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (s === 'intro') { this.stopH(dt); if (d < 24) { toast(ctx, 'Grandmother Glacier awakens! Only heat hurts her: bounce sunlight off the mirrors onto her glowing joints'); this.sfx('roar', { pitch: 0.45 }); this.shake(0.6, 600); this.setState('walk'); } return; }
    if (s === 'walk') {
      if (d > 5) this.chase(dt, this.speed * (this.phase2 ? 1.5 : 1), 1, 1.5); else { this.stopH(dt); this.turnToPlayer(1.5, dt); }
      if (st > (this.phase2 ? 2.2 : 3)) { const k = this.n++ % 4; this.setState(['slam', 'rain', 'breath', k === 3 && this.phase2 ? 'roll' : 'summon'][k]); }
      return;
    }
    if (s === 'slam') {
      this.stopH(dt);
      if(!this._sl){
        if(st<.72||!this.slamAt){
          this.turnToPlayer(2,dt);
          this.slamAt=floorMark(this,this.pos.clone().addScaledVector(fwd(this.yaw),3.2));
        }
        const point=arenaPoint(this,this.slamAt);
        this.slamCue??=impactRing(this,0xf67b1f);
        this.slamCue.draw(point,2.6,st<.72?.5:.93);
        if(st>1.1){
          this._sl=true;this.slamCue.hide();
          this.ringsP.emit(point.x,point.y,point.z,9,this.phase2?14:11);
          this.sfx('stomp',{pitch:.4});this.shake(.7,400);
          this.fx('snowpuff',point,{count:24});
          const p=this.plr(),feet=p?.mounted?.pos||p?.pos;
          if(feet){
            const offset=feet.clone().sub(point);
            if(this.gravityFrame)offset.applyQuaternion(this.gravityFrame.q);
            offset.applyQuaternion(this.slamAt.rotation.clone().invert());
            if(Math.hypot(offset.x,offset.z)<2.6&&Math.abs(offset.y)<1.5)this.hurtPlayer(2,2.4,point);
          }
          this.slamAt=null;
        }
      }
      if (st > 2.1) { this._sl = false; this.setState('walk'); }
      return;
    }
    if (s === 'rain') {
      this.stopH(dt);
      if (st > 0.5 && !this._rn) { this._rn = true; this.sfx('roar', { pitch: 0.6 }); const p = this.plr(); const n = this.phase2 ? 9 : 6; for (let i = 0; i < n; i++) { const a = this.rng() * Math.PI*2, r = i === 0 ? 0 : 1.5 + this.rng() * 5; const bx = p ? p.pos.x : this.pos.x, bz = p ? p.pos.z : this.pos.z; this.mark(bx + Math.cos(a) * r, p ? p.pos.y : this.pos.y, bz + Math.sin(a) * r, 0.9 + i * 0.12); } }
      if (st > 2.6) { this._rn = false; this.setState('walk'); }
      return;
    }
    if (s === 'breath') {
      this.stopH(dt);this.turnToPlayer(1.2,dt);
      const on=st>.8&&st<3,angle=Math.acos(.8);
      this.gust??=gustSector(this,angle,12);
      if(st<3)this.gust.draw(on);else this.gust.hide();
      if(this.breath){
        this.breath.visible=on;
        if(on)this.breath.scale.z=.55+Math.sin(this.t*20)*.05+Math.min(.45,(st-.8)*1.7);
      }
      if(on){
        const p=this.plr(),f=fwd(this.yaw);
        if(p){
          const delta=p.pos.clone().sub(this.pos),height=this.gravityFrame?.orbit?surfaceHeight(this,p.pos):delta.y;
          const distance=delta.length(),direction=delta.setY(0).normalize().dot(f);
          if(distance<12&&direction>.8&&height>-.8&&height<5){
            // Push along the player's own landing surface. A horizontal
            // vector in the caster's frame can launch someone off a moon.
            const normal=new THREE.Vector3(0,1,0);
            if(p.gravityFrame)normal.applyQuaternion(p.gravityFrame.q);
            if(this.gravityFrame)normal.applyQuaternion(this.gravityFrame.inv);
            p.addExternalVelocity?.(_u.copy(f).projectOnPlane(normal).normalize().multiplyScalar(8));
            chill(ctx,dt*.2);
            if(!this._bh||this.t-this._bh>1){this._bh=this.t;this.hurtPlayer(1,.6)}
          }
        }
        if(Math.random()<dt*25){
          const pos=this.pos.clone().addScaledVector(f,3+Math.random()*6);
          this.fx('snowpuff',surfaceSite(this,pos,.4+Math.random()*2.5),{count:2});
        }
      }
      if(st>3.4){this.cancelPose();this.setState('walk')}
      return;
    }
    if (s === 'summon') {
      this.stopH(dt);
      if (st > 0.8 && !this._sm) { this._sm = true; this.sfx('break', { pitch: 0.7 }); for (const sx of [-1, 1]) { const f = fwd(this.yaw + sx * 0.7); this.sky.summon('frost_snowball_imp', _w.set(this.pos.x + f.x * 4, this.pos.y, this.pos.z + f.z * 4), this.yaw, { loot: sx > 0 ? 'frost_cocoa_mug' : 'none' }); } }
      if (st > 1.8) { this._sm = false; this.setState('walk'); }
      return;
    }
    if (s === 'roll') {
      this.stopH(dt);
      if (st > 0.7 && !this._ro) { this._ro = true; this.sfx('roar', { pitch: 0.5 }); for (const a of [-0.5, 0, 0.5]) { const f = fwd(this.yaw + a); try { ctx.combat.fire('frost_snowball_big', { from: _w.set(this.pos.x + f.x * 2.5, this.pos.y + 1.5, this.pos.z + f.z * 2.5).clone(), dir: _u.set(f.x, 0.35, f.z).normalize().clone(), owner: this }); } catch (e) {} } }
      if (st > 1.6) { this._ro = false; this.setState('walk'); }
      return;
    }
    if (s === 'stagger') { this.stopH(dt); this.poke(Math.sin(st * 30) * 0.02); if (st > 3) this.setState('walk'); }
  }
  mark(x,y,z,t){return this.sky.icicle(_w.set(x,y,z),t)}
  cancelPose(){
    if(this.breath)this.breath.visible=false;
    this.gust?.hide();this.slamCue?.hide();this.slamAt=null;
  }
  onActiveChange(on){
    if(!on){this.ringsP.hide();this.sky.hide();this.gust?.hide();this.slamCue?.hide()}
  }
  dispose(){this.sky.clear();super.dispose()}
  onDeath(){this.ringsP.hide();this.sky.clear();this.cancelPose();toast(this.ctx, 'Grandmother Glacier melts into a gentle spring... the festival is saved!'); spawnPart(this.ctx, 'goal_star', _w.set(this.pos.x, this.pos.y + 1, this.pos.z), 0, { pop: true }); this.fx('confetti', this.center(), { count: 40 }); }
  animate(dt) {
    const s = this.state, st = this.stateT;
    const walk = s === 'walk' && Math.hypot(this.body.vel.x, this.body.vel.z) > 0.2;
    if (this.legL) this.legL.rotation.x = walk ? Math.sin(this.t * 2.5) * 0.3 : 0;
    if (this.legR) this.legR.rotation.x = walk ? -Math.sin(this.t * 2.5) * 0.3 : 0;
    const up = s === 'slam' ? (st < 1.1 ? -2.6 * Math.min(1, st / 0.8) : -0.4) : s === 'rain' || s === 'summon' || s === 'roll' ? -2.2 : Math.sin(this.t * 1.2) * 0.15;
    if (this.armL) this.armL.rotation.x = this.joints[0].melted ? 0.4 : up;
    if (this.armR) this.armR.rotation.x = this.joints[1].melted ? 0.4 : up;
    this.rig.spin.rotation.z = s === 'stagger' ? Math.sin(st * 6) * 0.08 : 0;
    this.rig.spin.position.y = s === 'stagger' ? -0.4 : 0;
    // melted knees: she sinks a little
    const knees = (this.joints[2].melted ? 1 : 0) + (this.joints[3].melted ? 1 : 0); this.rig.inner.position.y = -knees * 0.35;
    for (const j of this.joints) if (j.node && !j.melted) j.node.rotation.y += dt * 1.5;
  }
}
export const grandmotherGlacier = enemy('frost_grandmother_glacier', 'Grandmother Glacier', 'BOSS: an ancient ice giant. Immune to everything except heat on her four glowing joints: bounce sunlight onto them with Sun Mirrors (or scorch them with fire)', [4, 6.5, 3],
  { tags: ['boss', 'giant', 'ice', 'glacier'], tier: 3, boss: true, max: 1, props: { jointHeat: { type: 'number', label: 'Heat per joint', default: 3, min: 1, max: 10, step: 1 } } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(6); const m = iceM(kit, C.ice, 0.92), m2 = iceM(kit, C.iceDeep, 0.95), snow = C.snow;
    const jm = glowM(kit, 0xffb34a, 0.9);
    const joint=(name,x,y,z)=>{
      const j=kit.group();j.name=name;j.position.set(x,y,z);
      const c=iceCrystal(kit,.55,0xffc46a,true);c.position.y=-.44;j.add(c);
      // The kit stands a torus on its lower edge. Keep the halo centred
      // on the actual heat target throughout its spin and growth.
      const halo=kit.torus(.42,.06,jm),tilt=Math.PI*.37;
      halo.rotation.x=tilt;
      halo.position.set(0,-.48*Math.cos(tilt),-.48*Math.sin(tilt));
      halo.castShadow=false;j.add(halo);return j;
    };
    function trim(parent,w,y,z,h){
      const cuff=kit.roundedBox(w,h,w,.1,C.wool);
      cuff.position.set(0,y,z);parent.add(cuff);
      const edging=kit.roundedBox(w+.025,h*.22,w+.025,.03,C.cream);
      edging.position.set(0,y+h*.2,z);parent.add(edging);
    }
    // legs
    for (const [n, sx, jn] of [['gLegL', -1, 'jointLK'], ['gLegR', 1, 'jointRK']]) { const leg = kit.group(); leg.name = n; leg.position.set(sx * 0.8, 2.2, 0); r.inner.add(leg);
      const thigh = kit.roundedBox(0.9, 1.2, 0.9, 0.25, m); thigh.position.y = -1.1; leg.add(thigh); const shin = kit.roundedBox(0.8, 1.1, 0.8, 0.25, m2); shin.position.y = -2.2; leg.add(shin); const foot = kit.roundedBox(1.0, 0.35, 1.3, 0.12, m2); foot.position.set(0, -2.2, 0.15); leg.add(foot);
      trim(leg,.86,-1.94,0,.25);
      leg.add(joint(jn, 0, -1.05, 0.5)); }
    // body: layered glacier dress + snowy shawl
    const skirt = kit.cyl(1.2, 1.8, 1.6, m2, 9); skirt.position.y = 1.6; r.inner.add(skirt);
    const torso = kit.roundedBox(2.2, 1.8, 1.4, 0.45, m); torso.position.y = 3.0; r.inner.add(torso);
    const shawl = kit.cyl(1.35, 1.25, 0.5, C.wool, 12); shawl.position.y = 4.45; shawl.scale.z = 0.75; r.inner.add(shawl);
    for (let i = 0; i < 8; i++) { const fr = kit.box(0.12, 0.3, 0.08, C.cream); const a = (i / 8) * Math.PI * 2; fr.position.set(Math.sin(a)*1.22,4.20,Math.cos(a)*.91); fr.rotation.y = a; r.inner.add(fr); }
    const cl = crystalCluster(kit, 0.9, C.iceDeep); cl.position.set(0, 4.6, -0.4); r.inner.add(cl);
    // head with a knitted bun + spectacles
    const head = kit.roundedBox(1.3, 1.1, 1.1, 0.45, m); head.position.y = 4.8; r.inner.add(head);
    const hair = kit.blob(0.6, snow, undefined, 1.1, 0.7, 1); hair.position.set(0, 5.6, -0.15); r.inner.add(hair); const bun = ball(kit, 0.32, snow); bun.position.set(0, 6.25, -0.3); r.inner.add(bun);
    const pin = kit.cyl(0.03, 0.03, 0.9, C.wool, 5); pin.rotation.z = Math.PI / 2 - 0.3; pin.position.set(0.43, 6.1, -0.3); r.inner.add(pin);
    const glasses=kit.group();glasses.name='spectacles';glasses.position.y=5.38;r.inner.add(glasses);
    function oval(parent,x,y,z,w,h,d,color){
      const o=ball(kit,1,color);o.position.set(x,y,z);o.scale.set(w,h,d);parent.add(o);return o;
    }
    const bridge=kit.box(.21,.05,.06,C.gold);bridge.position.set(0,-.026,.63);glasses.add(bridge);
    for(const sx of [-1,1]){
      const x=sx*.27;
      const lens=kit.torus(.205,.035,C.gold);lens.position.set(x,-.24,.62);glasses.add(lens);
      oval(glasses,x,0,.532,.184,.19,.095,snow);
      oval(glasses,x-sx*.022,-.008,.610,.126,.143,.048,0x26889b);
      oval(glasses,x-sx*.022,-.008,.64,.087,.116,.04,C.night);
      oval(glasses,x-sx*.022-.031,.046,.677,.036,.037,.013,snow);
      const arm=kit.box(.06,.06,.48,C.gold);arm.position.set(sx*.54,-.04,.405);arm.rotation.y=-sx*.21;glasses.add(arm);
      oval(glasses,x,.265,.502,.174,.051,.055,C.night).rotation.z=sx*.18;
      oval(glasses,sx*.4,-.208,.439,.109,.049,.045,0xe8879d);
    }
    oval(glasses,0,-.16,.535,.096,.078,.095,C.iceDark);
    oval(glasses,0,-.32,.515,.134,.043,.032,C.night);
    r.inner.add((() => { const g = kit.group(); for (let i = 0; i < 7; i++) { const ic = icicle(kit, 0.3 + (i % 3) * 0.15, 0.08); ic.position.set(-0.6 + i * 0.2, 4.3 - (0.3 + (i % 3) * 0.15), 0.56); g.add(ic); } return g; })());
    // arms
    for (const [n, sx, jn] of [['gArmL', -1, 'jointLS'], ['gArmR', 1, 'jointRS']]) { const arm = kit.group(); arm.name = n; arm.position.set(sx * 1.45, 3.9, 0); r.inner.add(arm);
      const up = kit.roundedBox(0.75, 1.4, 0.75, 0.25, m); up.position.y = -1.4; arm.add(up); const fist = kit.roundedBox(1.0, 0.9, 1.0, 0.3, m2); fist.position.y = -2.5; arm.add(fist);
      oval(arm,-sx*.16,-.105,0,.535,.41,.38,m);
      trim(arm,.87,-1.75,0,.48);
      oval(arm,-sx*.401,-1.996,.31,.21,.26,.23,m2);
      arm.add(joint(jn, sx * 0.1, 0.1, 0.35)); }
    const breath = kit.group(); breath.name = 'breath'; breath.visible = false; breath.position.set(0, 4.9, 0.6); r.inner.add(breath);
    // A short downward plume meets the wide carpet of wind on the floor.
    const cone=kit.cone(1.81,5.78,kit.mat(C.snow,{transparent:true,opacity:.29,depthWrite:false}),16);
    cone.rotation.x=-.841;cone.position.set(0,-3.857,4.306);
    cone.castShadow=false;breath.add(cone);
    return r.root; }, GrandmotherGlacier);

export const BOSSES = [chiefYodelmop, grandmotherGlacier];
