import {startPulse,pulseMesh,drawPulse} from '../../play/pulseMesh.js';
import {arenaMark,updateMark} from '../../play/materialMark.js';
import {kartOf} from '../../play/contactShape.js';
import {orbitRebound,arenaPoint,floorMark,impactRing,surfaceSite,surfaceHeight,surfaceLine,hitsLine,sweepTube,drawSweep} from '../../parts/bossPath.js';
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
import { sunDir } from './sun.js';
import { LOOT } from './enemies.js';
import { sig, toast } from './common.js';

const TAU = Math.PI * 2;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapA = (a) => { a = ((a + Math.PI) % TAU + TAU) % TAU; return a - Math.PI; };
const spawn = (ctx, type, o) => { try { return ctx.spawn?.(type, o) || null; } catch (e) { return null; } };
function tele(e, windup, counter, onCommit) {
  const wind={};e._sunCast=wind;
  const fire=()=>{
    if(e._sunCast!==wind)return;
    e._sunCast=null;
    if(!e.inactive&&!e.dying&&!e.dead&&!(e.openT>0||e.strandT>0))onCommit();
  };
  wind.timeline=e.ctx.combat?.telegraph?.(e,{windup,counter,recover:.5,onCommit:fire});
  if(!wind.timeline){wind.delay=windup;wind.fire=fire}
}
function stopCast(e){
  e._sunCast?.timeline?.cancel();e._sunCast=null;
  e._cbTele?.cancel();
}
function stepCast(e,dt){
  const cast=e._sunCast;
  if(!cast)return;
  if(cast.timeline){
    if(cast.timeline.phase==='done')e._sunCast=null;
  }else if((cast.delay-=dt)<=0)cast.fire();
}

// The visible edge and the test against the hero share the exact same wave.
// Reuse a mesh for later pulses rather than spawning a ring of particles.
class Rings {
  constructor(e){this.e=e;this.list=[];this.free=[]}
  add(x,y,z,r1,speed,color=0xffa04a){
    const wave=startPulse(this.e,.5,new THREE.Vector3(x,y,z));
    const mesh=this.free.pop()||this.e.addFx(pulseMesh(new THREE.MeshBasicMaterial({
      transparent:true,opacity:.92,depthWrite:false,toneMapped:false
    }),true));
    mesh.material.color.setHex(color);mesh.renderOrder=3;
    Object.assign(wave,{r1,speed,mesh});
    this.list.push(wave);
  }
  release(i){
    const [w]=this.list.splice(i,1);w.mesh.visible=false;this.free.push(w.mesh);
  }
  clear(){while(this.list.length)this.release(this.list.length-1)}
  step(dt){
    const p=this.e.ctx.player;
    for(let i=this.list.length-1;i>=0;i--){
      const w=this.list[i];
      if(drawPulse(this.e,w,w.mesh,p,w.r+w.speed*dt))this.e.hurtPlayer(1,1.2);
      if(!w.mesh.visible||w.r>=w.r1)this.release(i);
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
    this.arena = clamp(num(this.props.arena, 13), 8, 30); this.angles = String(this.props.glyphs ?? '125, 245, 110').split(/[ ,]+/).filter(Boolean).map(Number).filter(Number.isFinite).map((d) => d * Math.PI / 180);
    if (!this.angles.length) this.angles = [125*Math.PI/180]; this.stage = 0; this.awake = false; this.openT = 0; this.cd = 2.5; this.align = 0; this.rings = new Rings(this); this.glare = null; this.sweep = null; this.mi = 0; this.plate = null; this.armSwing = 0;
    this.extraRings=[];
    this._beam=this.shaft(0xffe95e);
    this.blades=[this.shaft(0xff8530),this.shaft(0xff8530)];
    this.shadow=this.shaft(0x342446);
    this.shadow.name='dialShadow';this.shadow.material.opacity=.48;
  }
  plateAngle() { return this.angles[this.stage % this.angles.length]; } // compass degrees in the world (the sun does not turn with the part)
  shaft(color){
    const mesh=sweepTube(new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,toneMapped:false}));
    mesh.userData.ownMat=true;
    this.object3D.add(mesh);return mesh;
  }
  // Only place the glyph while the Sentinel owns the gravity frame.
  // A projectile can wound it from another side of the planet.
  placePlate() {
    const a=this.plateAngle(),R=this.plateR=Math.min(this.arena*.55,7.5);
    if(!this.plate){
      const kit=this.ctx.kit,g=new THREE.Group();
      this.plateMat=new THREE.MeshStandardMaterial({color:C.lapis,emissive:C.lapis,emissiveIntensity:.4,transparent:true,opacity:.89,depthWrite:false});
      const disc=new THREE.Mesh(new THREE.CircleGeometry(1.3,32).rotateX(-Math.PI/2),this.plateMat);
      disc.userData.ownMat=true;disc.renderOrder=2;g.add(disc);
      const gl=glyph(kit,'eye',1.4,'gold');gl.rotation.x=-Math.PI/2;gl.position.y=.055;g.add(gl);
      this.plate=this.addFx(g);
    }
    const point=surfaceLine(this,a,R,0).at(-1);
    this.glyphSite=floorMark(this,point);
    this.plate.visible=true;
  }
  shadowOnPlate(){
    const d=sunDir(this.ctx,v1);
    this.shadow.visible=false;
    if(!d)return 0;
    const sh=Math.atan2(-d.x,-d.z),diff=Math.abs(wrapA(sh-this.plateAngle()));
    const len=6/Math.max(.25,d.y)*.9;
    drawSweep(this,this.shadow,surfaceLine(this,sh,len,.02),.125,sh);
    if(len<this.plateR-1)return 0;
    return diff<.26?1:diff<.55 ? .5 : 0;
  }
  cancelAttacks(){
    stopCast(this);
    this.rings.clear();this.extraRings.length=0;
    this.casting=null;this.sweep=this.glare=null;this.armSwing=0;
    for(const blade of this.blades)blade.visible=false;
    this._beam.visible=false;
  }
  onActiveChange(on){
    if(!on){this.cancelAttacks();if(this.plate)this.plate.visible=false}
    else this.glyphSite=null;
  }
  think(dt){
    const ctx=this.ctx,p=this.plr(),d=this.toPlayer(v2);
    this.stopH(dt,30);
    if(!this.awake){
      if(p&&d<this.arena){
        this.awake=true;this.placePlate();toast(ctx,'The Sundial Sentinel wakes! Make its shadow fall on the glowing glyph.');
        this.sfx('roar',{pitch:.5});if(!ctx.clock?.active)ctx.clock?.configure?.({start:7,speed:2.5});
      }
      return;
    }
    if(!this.glyphSite)this.placePlate();
    const site=updateMark(this.glyphSite);
    this.plate.quaternion.copy(site.rotation);
    this.plate.position.set(0,.055,0).applyQuaternion(site.rotation).add(site.pos);
    const a=this.shadowOnPlate();this.align+=(a-this.align)*Math.min(1,dt*4);
    this.plateMat.emissiveIntensity=.4+this.align*1.6;
    this.plateMat.color.setHex(a>=1?C.glow:C.lapis);
    if(this.openT>0){
      this.openT-=dt;
      if(this.openT<=0){this.sfx('stomp',{pitch:.5});this.poke(.5)}
      return;
    }
    if(a>=1){
      this.openT=5;this.cancelAttacks();
      this.sfx('crack',{pitch:.6});this.shake(.3,300);toast(ctx,'Its glyph is bare: stomp or strike its head!');return;
    }
    this.turnToPlayer(.6,dt);
    stepCast(this,dt);
    if(!this._sunCast)this.casting=null;
    this.rings.step(dt);
    for(let i=this.extraRings.length-1;i>=0;i--)if((this.extraRings[i]-=dt)<=0){
      this.extraRings.splice(i,1);
      this.rings.add(this.pos.x,this.pos.y,this.pos.z,this.arena,7);
    }
    this.swipe(dt,p);this.glareStep(dt,p);
    this.cd-=dt;
    if(this.cd>0||!p||this.glare||this.sweep||this._sunCast)return;
    const ph=1+this.stage;
    this.cd=3.4-ph*.45;
    this.casting=['stomp','sweep','glare'][this.mi++%3];
    if(this.casting==='stomp')tele(this,.9,'dodge',()=>{
      this.shake(.4,300);this.sfx('pound',{pitch:.5});
      // Leave a full grounded beat for the next jump. A heavy landing
      // must not coincide with both the next ring and a second move.
      const beat=1.08;
      for(let i=0;i<ph;i++)this.extraRings.push(i*beat);
      this.cd=Math.max(this.cd,beat*ph+.35);
    });
    if(this.casting==='sweep')tele(this,.8,'dodge',()=>{
      this.sweep={t:0,yaw:yawOf(p.pos.x-this.pos.x,p.pos.z-this.pos.z)};
      this.sfx('whoosh',{pitch:.5});
    });
    if(this.casting==='glare')tele(this,1,'dodge',()=>{
      this.glare={t:0,yaw:yawOf(p.pos.x-this.pos.x,p.pos.z-this.pos.z)-.6};
      this.sfx('zap',{pitch:.6});
    });
  }
  // The two arms scissor across the front, leaving the back clear.
  // Their paths lock at commitment so a jump or a dash around can escape.
  swipe(dt,p){
    const s=this.sweep,wind=this.casting==='sweep';
    if(!s&&!wind){
      for(const blade of this.blades)blade.visible=false;
      this.armSwing=0;return;
    }
    if(s)s.t+=dt;
    const k=s?Math.min(1,s.t/1.4):0;
    this.armSwing=wind ? .25:.25+.75*Math.sin(k*Math.PI);
    for(let j=0;j<2;j++){
      const yaw=(s?s.yaw:this.yaw)+(j?1:-1)*(1.35-2.85*k);
      const blade=this.blades[j],path=surfaceLine(this,yaw,this.arena,.36);
      blade.material.opacity=wind ? .33:.99;
      drawSweep(this,blade,path,wind ? .07:.205,yaw);
      if(s&&!s.hit&&p&&hitsLine(this,path,.22,p)){
        s.hit=true;this.hurtPlayer(1,1.5);
      }
      if(k===1)blade.visible=false;
    }
    if(k===1){this.sweep=null;this.armSwing=0}
  }
  glareStep(dt,p){
    const g=this.glare,wind=this.casting==='glare';
    if(!g&&!wind){this._beam.visible=false;return}
    if(g)g.t+=dt;
    const yaw=g?g.yaw+g.t*.9:this.yaw-.6;
    const path=surfaceLine(this,yaw,15,.66);
    this._beam.material.opacity=wind ? .36:1;
    drawSweep(this,this._beam,path,wind ? .045:.112,yaw);
    if(g&&p&&!g.hit&&hitsLine(this,path,.14,p)){
      g.hit=true;this.hurtPlayer(1,1);
    }
    if(g?.t>1.4){this._beam.visible=false;this.glare=null}
  }
  onStomp(player){
    this.bouncePlayer(orbitRebound(player,this.openT>0?14:10));
    if(this.openT>0)return this.wound();
    this.sfx('clang',{pitch:.5});
  }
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
    this.stage++; this.glyphSite=null;if(this.plate)this.plate.visible=false; toast(this.ctx, 'The floor glyph moved! Turn the sun again.'); this.sfx('roar', { pitch: 0.55 }); return true;
  }
  dispose(){this.cancelAttacks();super.dispose()}
  onDeath() { this.cancelAttacks();this.shadow.visible=false;const l = this.props.loot ?? 'goal_star'; if (l && l !== 'none') spawn(this.ctx, l, { pos: [this.pos.x, this.pos.y + 1, this.pos.z + 3], props: {} }); if (this.plate) this.removeFx(this.plate); const ch = this.props.channel; if (ch) try { this.ctx.signals?.set?.(ch, true); } catch (e) {} toast(this.ctx, 'The Sundial Sentinel crumbles. Time moves again.'); }
  animate(dt) {
    const r = this.rig;
    r.arms.forEach((a,i)=>{
      const side=i?1:-1,k=this.sweep?this.sweep.t/1.4:0;
      a.rotation.x=-this.armSwing*1.1;
      a.rotation.z=side*(1-2*k)*this.armSwing*1.4;
    });
    if(r.head){
      r.head.rotation.x=this.openT>0 ? .45 : this.glare ? .22 : 0;
      r.head.rotation.y=this.glare?wrapA(this.glare.yaw+this.glare.t*.9-this.yaw):0;
    } if (r.body) r.body.position.y = this.openT > 0 ? -0.6 : 0;
    if (r.weak) r.weak.scale.setScalar(this.openT > 0 ? 1.2 + Math.sin(this.t * 10) * 0.1 : 1);
    if (r.eyes) r.eyes.visible = this.openT <= 0;
  }
}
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
    this.drains=[...new Set(String(this.props.drains??'').split(/[ ,]+/).filter(Boolean))].slice(0,3);
    if(!this.drains.length)this.drains=['A','B','C']; this.lake = typeof this.props.lake === 'string' ? this.props.lake : '';
    this.drained=new Set();this.retry=0;
    this.stage = 0; this.strandT = 0; this.awake = false; this.cd = 3; this.rings = new Rings(this); this.traps=[];this.spares=[]; this.breach = null; this.lob = 0;
    const r = this.object3D.userData.rig; this.segs = r?.segs || []; this.headG = r?.head; this.riderG = r?.rider; this.T0 = 0; this.depth=0;
    this.inverse=new THREE.Quaternion();
    this.links=this.segs.map(()=>new THREE.Vector3());
  }
  onSignal(ch,on){
    if(on&&!this.inactive&&this.drains.includes(ch))this.drained.add(ch);
  }
  // A figure eight stays aligned to its original patch of sand. Store
  // points in the support's material frame, not the turning head frame.
  bindLair(){
    const field=this.gravityFrame?.orbit?.field;
    if(!this.lair||(this.lair.field||null)!==(field||null)){
      this.lair=arenaMark(this,this.home);this.floorLift=surfaceHeight(this,this.home);
      this.linked=false;
    }
    updateMark(this.lair);this.inverse.copy(this.lair.rotation).invert();
  }
  materialPoint(out){
    if(this.gravityFrame)out.applyQuaternion(this.gravityFrame.q);
    return out.sub(this.lair.pos).applyQuaternion(this.inverse);
  }
  actorPoint(out){
    out.applyQuaternion(this.lair.rotation).add(this.lair.pos);
    if(this.gravityFrame)out.applyQuaternion(this.gravityFrame.inv);
    return out;
  }
  pathAt(T,out){
    const u=TAU*T/this.periodS;
    out.set(this.R*Math.sin(u),this.floorLift,this.R*.55*Math.sin(2*u)).applyAxisAngle(v2.set(0,1,0),this.homeYaw);
    return this.actorPoint(out);
  }
  // Constrain each joint to the preceding one. A fixed delay collapsed
  // all nine segments into the head whenever the worm stopped to breathe.
  trail(){
    const sc=this.sc,offset=this.floorLift-this.depth;
    const head=this.materialPoint(this.pos.clone());
    const back=this.materialPoint(this.pos.clone().add(v1.set(-Math.sin(this.yaw),0,-Math.cos(this.yaw)))).sub(head).normalize();
    let prev=head;
    const away=new THREE.Vector3(),up=new THREE.Vector3();
    for(let i=0;i<this.links.length;i++){
      const link=this.links[i],k=1-i/(SEGS+2),length=sc*1.14*k;
      if(this.linked&&link.distanceToSquared(prev)>.0001){
        away.subVectors(link,prev).normalize();
        if(away.dot(back)<.5)away.lerp(back,.62).normalize();
      }else away.copy(back);
      link.copy(prev).addScaledVector(away,length);
      const at=this.actorPoint(link.clone());
      if(this.gravityFrame?.orbit)at.copy(surfaceSite(this,at,offset));
      else at.y=this.pos.y;
      this.materialPoint(link.copy(at));
      back.subVectors(link,prev).normalize();prev=link;
      const joint=this.segs[i];
      if(this.gravityFrame?.orbit)up.copy(surfaceSite(this,at,offset+1)).sub(at).normalize();
      else up.set(0,1,0);
      const lift=sc*(.98*k+.09*Math.sin(this.t*4+i));
      joint.position.copy(at).addScaledVector(up,lift).sub(this.pos).applyAxisAngle(v1.set(0,1,0),-this.yaw).divide(this.scale);
      joint.quaternion.setFromUnitVectors(v1,up.applyAxisAngle(v1,-this.yaw));
    }
    this.linked=true;
  }
  stopTraps(){
    stopCast(this);
    this.breach=null;this.biteSite=null;this.biteRing?.hide();
    while(this.traps.length)this.releaseTrap(this.traps.length-1);
    this.rings.clear();
  }
  onActiveChange(on){if(!on)this.stopTraps()}
  dispose(){this.stopTraps();super.dispose()}
  releaseTrap(i){
    const [trap]=this.traps.splice(i,1);
    trap.ring.hide();this.spares.push(trap.ring);
  }
  strikeSite(mark,radius,height,knock){
    const p=this.plr();if(!p)return;
    const body=kartOf(p)||p,at=arenaPoint(this,mark);
    const delta=body.pos.clone();
    if(this.gravityFrame)delta.applyQuaternion(this.gravityFrame.q);
    delta.sub(mark.pos).applyQuaternion(mark.rotation.clone().invert());
    const extra=body===p?0:Math.max(0,(body.body.radius||.96)-.4);
    if(delta.y>-.5&&delta.y<height&&Math.hypot(delta.x,delta.z)<radius+extra)this.hurtPlayer(1,knock,at);
  }
  releaseSpouts(p){
    const count=2+this.stage;
    for(let i=0;i<count;i++){
      const angle=this.yaw+TAU*(i-1)/(count-1);
      const at=p.pos.clone();
      if(i)at.addScaledVector(v2.set(Math.sin(angle),0,Math.cos(angle)),2.35);
      const mark=floorMark(this,at),ring=this.spares.pop()||impactRing(this,0xffa04a);
      this.traps.push({mark,ring,t:.8+i*.15});
      ring.draw(arenaPoint(this,mark),1.3,.5);
    }
    this.sfx('whoosh',{pitch:.8});
  }
  spouts(dt){
    for(let i=this.traps.length-1;i>=0;i--){
      const trap=this.traps[i],{ring,mark}=trap;
      trap.t-=dt;
      if(trap.t>0){ring.draw(arenaPoint(this,mark),1.3,.68+.28*Math.cos(trap.t*16));continue}
      this.fx('debris',arenaPoint(this,mark,.5),{count:12,color:C.sand});
      this.strikeSite(mark,1.3,1.3,1);this.releaseTrap(i);
    }
  }
  open(retry){
    this.stopTraps();
    this.strandT=6;this.retry=4;
    this.shore=arenaMark(this,this.pos);
    this.sfx('stomp',{pitch:.4});this.shake(.4,500);
    if(retry)toast(this.ctx,'The worm is stranded again! Strike Azet!');
    else{
      this.stage++;this.drainLake();
      toast(this.ctx,this.stage>=this.drains.length?'The lake is dry: the Leviathan is stranded!':'The sand drops! The Leviathan is stranded: stomp Azet!');
    }
  }
  think(dt){
    const ctx=this.ctx,p=this.plr();
    this.bindLair();
    if(!this.awake&&p&&this.toPlayer(v2)<this.R+8){
      this.awake=true;toast(ctx,'Wormcaller Azet rides the Dune Leviathan! Drain the sand to strand it.');this.sfx('roar',{pitch:.4});
    }
    for(const ch of this.drains)if(sig(ctx,ch))this.drained.add(ch);
    const cleared=this.maxHp-this.hp;
    if(this.strandT<=0){
      if(this.drained.size>this.stage&&this.stage<=cleared)this.open(false);
      else if(this.stage>cleared||this.stage>0&&this.stage===this.drains.length){
        if((this.retry-=dt)<=0)this.open(true);
      }
    }
    stepCast(this,dt);this.rings.step(dt);this.spouts(dt);
    let target;
    if(this.strandT>0){
      this.strandT=Math.max(0,this.strandT-dt);
      target=arenaPoint(this,this.shore);
      this.depth+=(-.2-this.depth)*Math.min(1,dt*3);
    }else{
      if(!this.breach)this.T0+=dt;
      target=this.pathAt(this.T0,v1);
      const want=this.breach?-.4:1.6-this.stage*.5;
      this.depth+=(want-this.depth)*Math.min(1,dt*2.5);
    }
    if(this.biteSite){
      const site=arenaPoint(this,this.biteSite),b=this.breach;
      if(!b&&!this._sunCast){this.biteSite=null;this.biteRing.hide()}
      else {
        if(!b?.done)this.biteRing.draw(site,2.2,b?.t>.55 ? .97 : .68);
        if(b){
          b.t+=dt;target=site;
          if(b.t>.9&&!b.done){
            b.done=true;this.biteRing.hide();this.sfx('chomp',{pitch:.5});
            this.fx('debris',arenaPoint(this,this.biteSite,1),{count:18,color:C.sand,speed:6});
            this.rings.add(site.x,site.y,site.z,5,8,0xd6a85c);
            this.strikeSite(this.biteSite,2.2,1.8,2.5);
          }
          if(b.t>2)this.breach=this.biteSite=null;
        }
      }
    }
    const dx=target.x-this.pos.x,dz=target.z-this.pos.z;
    const yaw=Math.hypot(dx,dz)>.05?yawOf(dx,dz):this.yaw;
    const k=Math.min(1,dt*(this.breach?8:4));
    this.pos.lerp(target,k);
    if(this.gravityFrame?.orbit)this.pos.copy(surfaceSite(this,this.pos,this.floorLift-this.depth));
    else this.pos.y=this.home.y-this.depth;
    this.yaw+=wrapA(yaw-this.yaw)*Math.min(1,dt*3);
    this.trail();
    this.stompable=this.strandT>0;
    this.noContact=this.breach?!this.breach.done:this.depth>.9;
    this.cd-=dt;
    if(this.cd>0||!p||this.strandT>0||!this.awake||this._sunCast)return;
    this.cd=4.2-this.stage*.6;
    if((this.lob++%2)===0){
      this.biteSite=floorMark(this,p.pos.clone());
      this.biteRing??=impactRing(this,0xff4326);
      this.biteRing.draw(arenaPoint(this,this.biteSite),2.2,.62);
      tele(this,.6,'dodge',()=>{this.breach={t:0,done:false}});
    }else tele(this,.5,'dodge',()=>this.releaseSpouts(p));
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
  onDeath() { this.stopTraps();const l = this.props.loot ?? 'goal_star'; if (l && l !== 'none') spawn(this.ctx, l, { pos: [this.home.x, this.home.y + 1, this.home.z], props: {} }); const ch = this.props.channel; if (ch) try { this.ctx.signals?.set?.(ch, true); } catch (e) {} toast(this.ctx, 'The Dune Leviathan sinks into the deep sand, and Azet flees on foot!'); }
  animate(dt) {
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
    props: { size: { type: 'number', label: 'Figure-eight size (m)', default: 9, min: 4, max: 24, step: 0.5 }, period: { type: 'number', label: 'Lap time (s)', default: 14, min: 6, max: 60, step: 1 }, drains: { type: 'text', label: 'Drain channels', default: 'A, B, C', tip: 'Each distinct channel drains one stage, including a brief pulse. With fewer than three channels, the final opening returns until the rider falls.' }, lake: { type: 'text', label: 'Lake (Sand Body name)', default: '' }, channel: { type: 'channel', label: 'Channel on when defeated', default: '' }, loot: LOOT('goal_star') },
    buildMesh: (part, kit) => buildLeviathan(kit), create: (part, ctx) => new DuneLeviathan(part, ctx) },
];
