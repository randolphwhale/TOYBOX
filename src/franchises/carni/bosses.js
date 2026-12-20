import {arenaPath,pathHit,stroke} from '../../play/arena.js';
// carni bosses.
// MINI-BOSS: THE CAROUSEL CAVALRY. A runaway carousel whose four clockwork horses detach and charge ON THE MUSIC'S BEAT
//   (watch the beat lamp; every third beat a horse breaks loose, hops on each beat, then gets dizzy: stomp it). With all
//   four horses down the carousel's great key is exposed: wind it three times to OVERWIND it until it SPROINGs apart.
// BOSS: RINGMASTER OVERWIND. Fought across three circus rings while the big top's giant clock hand sweeps the arena (jump
//   it!). He whips, throws his top hat, lobs confetti bombs and calls up performers; after each act his own key runs down
//   and he slumps: that is the moment to hit him. Ring 1 -> Ring 2 -> centre ring, where he is OVERWOUND (double speed).
import * as THREE from 'three';
import {dizzyStars} from '../../parts/enemies_models.js';
import { Foe, enemy, LOOT, HP } from './enemies.js';
import {arenaPoint,clearBossShots,floorMark,impactRing,lobVelocity,strikeGuide,surfaceLine,surfaceSite} from '../../parts/bossPath.js';
import {materialMark,updateMark} from '../../play/materialMark.js';
import {getProjectile} from '../../systems/api.js';
import { fwd, num } from '../../parts/enemies_base.js';
import { spawnPart } from '../../parts/mech_util.js';
import { K, C, ball, cylC, coneC, torusC, carouselHorse, stripeCyl, stripeCone, bulbRow, bulb, windKey, windPips, circusDrum, clownHead } from './models.js';
import { Winder, toast } from './windup.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const named = (o, n) => { o.name = n; return o; };

// Marks are pooled per caster. A reflected shot belongs to its new
// owner and is no longer a live threat in the original landing circle.
function throwConfetti(e,from,point){
  const id='carni_confetti_bomb',rec=getProjectile(id);
  const mark=floorMark(e,point.clone());
  const time=THREE.MathUtils.clamp(Math.sqrt(from.distanceTo(arenaPoint(e,mark))/10),.76,1.44);
  const v=lobVelocity(e,rec,from,mark,time);
  const shot=e.shoot(id,from,v.clone().normalize(),v.length()/rec.speed);
  if(!shot)return;
  const bombs=e.bombs??=[];
  let target=bombs.find(b=>!b.shot);
  if(!target){
    target={ring:impactRing(e,0xff6140)};bombs.push(target);
  }
  Object.assign(target,{mark,shot,radius:rec.splash});
  target.ring.draw(arenaPoint(e,mark),rec.splash);
}
function trackBombs(e,clear=false){
  if(clear)clearBossShots(e);
  for(const x of e.bombs||[]){
    if(!x.shot)continue;
    if(clear||x.shot.alive===false||x.shot.dead||x.shot.owner!==e||x.shot.fromPlayer){
      x.shot=x.mark=null;x.ring.hide();
    }else x.ring.draw(arenaPoint(e,x.mark),x.radius,.725+.258*Math.sin(e.t*12));
  }
}
function pauseCast(e,guests,on){
  if(!on)e.pausedCast=guests.filter(x=>x.alive!==false&&!x.dead&&!x.inactive);
  for(const x of e.pausedCast||[])if(x.alive!==false)x.setActive?.(on,{fx:false});
  if(on)e.pausedCast=null;
}
function dismissCast(e,guests){
  if(e.ctx.worldRef?._disposed)return;
  for(const x of guests)if(x.alive!==false)e.ctx.despawn?.(x);
}
// ============================================================ Carousel Cavalry horse (spawned by the cavalry)
class CavalryHorse extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.6, hp: 1, speed: 10, stompable: false, loot: 'none' }); this.slot = num(this.props.slot, 0); this.cav = null; this.alwaysActive = true; this.attached = true; this.noPhysics = true; this.setState('ride'); this.legs = ['legFL', 'legFR', 'legBL', 'legBR'].map((n) => this.object3D.getObjectByName(n)); this.quietDeath = false; }
  lift(speed){
    const axis=new THREE.Vector3(0,1,0),v=this.body.vel;
    const gravity=this.ctx.worldRef?.gravity;
    if(this.gravityFrame)axis.applyQuaternion(this.gravityFrame.q);
    if(gravity?.localVectors?.has(v))axis.applyQuaternion(gravity.inFrame.inv);
    v.addScaledVector(axis,speed-v.dot(axis));
    this.body.grounded=false;
  }
  release(){
    this.attached=false;this.noPhysics=false;this.setState('eye');
    this.body.vel.set(0,0,0);this.lift(6);
    this.sfx('neigh',{pitch:1.3});this.fx('sparkle',this.center(),{count:10,color:C.bulb});
  }
  onBeat(){
    if(this.state==='charge'&&this.body.grounded){
      this.lift(7);this.sfx('gallop',{pitch:1.2});
    }
  }
  onActiveChange(on){if(!on)this.track?.hide()}
  onHit(hit,ctx=this.ctx){
    const ok=super.onHit(hit,ctx);
    if(ok)this.cav?.updateHealth();
    return ok;
  }
  immune(hit) { return this.attached || this.state === 'charge' || this.state === 'eye'; }
  think(dt, ctx) {
    if (this.attached) { this.stopH(dt); return; }
    if(this.state==='eye'){
      this.track??=strikeGuide(this,0xc51a4b,0xffd853);
      const reach=Math.min(17,num(this.props.speed,10)*2.4);
      const start=surfaceSite(this,this.pos);
      this.track.draw(surfaceLine({gravityFrame:this.gravityFrame,pos:start},this.yaw,reach,.08),this.yaw,.534,.38+.489*Math.min(1,this.stateT/.66));
    }else this.track?.hide();
    if (this.state === 'eye') { this.stopH(dt, 20); this.turnToPlayer(8, dt); if (this.stateT > 0.7 && this.body.grounded) { this.setState('charge'); this._wall=false; this.chargeYaw = this.yaw; } }
    else if (this.state === 'charge') { this.stompable = false; this.contactDamage = 1; this.yaw = this.chargeYaw; this.walk(num(this.props.speed, 10)); this.strike(1.4, 0.4, 1, 2); if (this._wall || this.stateT > 2.4 || (this.body.grounded && this.ledgeAhead(0.8))) { this._wall = false; this.setState('dizzy'); this.sfx('clang', { pitch: 0.9 }); this.fx('star', this.center(), { count: 8 }); } }
    else if (this.state === 'dizzy') { this.stompable = true; this.contactDamage = 0; this.stopH(dt, 25); if (this.stateT > num(this.props.dizzy, 2.4)) { this.setState('eye'); } }
  }
  onDeath(style, hit) { super.onDeath(style, hit); try { this.cav?.horseDown?.(this); } catch (e) {} }
  animate(dt) { this.rig.dizzy.visible=this.state==='dizzy'; const run = this.state === 'charge'; this.legs.forEach((l, i) => { if (l) l.rotation.x = (i < 2 ? -0.5 : 0.5) + (run ? Math.sin(this.t * 16 + i * 1.6) * 0.6 : 0); }); this.rig.spin.rotation.z = this.state === 'dizzy' ? Math.sin(this.t * 10) * 0.25 : 0; }
}
function steed(kit,slot){
  const F=K(kit),cols=['cream','pink','mint','sky'];
  const h=carouselHorse(kit,{color:cols[slot%4],pole:false,s:1.05});
  h.name='steed';h.position.y=-.129;
  const head=h.getObjectByName('head');
  // The muzzle ends at +.415. Put the eyes on its surface.
  const eyes=head.children.find(o=>o.userData?.pupils)||head.children[1];
  eyes.name='horseEyes';eyes.position.z=.414;
  const bridle=kit.roundedBox(.306,.107,.23,.03,F.m('crimson'));
  bridle.position.set(0,-.126,.317);head.add(bridle);
  const stud=ball(kit,.044,F.m('gold'));stud.position.set(0,-.07,.441);head.add(stud);
  const blaze=kit.roundedBox(.06,.149,.041,.02,F.m('white'));
  blaze.rotation.x=-.695;blaze.position.set(0,.12,.381);head.add(blaze);
  for(const side of [-1,1]){
    const bit=ball(kit,.044,F.m('gold'));
    bit.position.set(side*.157,-.077,.27);head.add(bit);
    const rein=kit.cyl(.018,.018,.67,F.m('brassDark'),6);
    rein.rotation.x=1.04;rein.position.set(side*.157,-.416,-.294);head.add(rein);
  }
  return h;
}
export const cavalryHorse = enemy('carni_cavalry_horse', 'Cavalry Horse', 'One of the Carousel Cavalry\'s clockwork horses (spawned by the mini-boss)', [1.2, 2, 1.6],
  { hidden: true, tags: ['horse', 'minion', 'charger'], props: { slot: { type: 'number', label: 'Slot', default: 0, min: 0, max: 3, step: 1 }, speed: { type: 'number', label: 'Charge speed', default: 10, min: 4, max: 20, step: 0.5 }, dizzy: { type: 'number', label: 'Dizzy time', default: 2.4, min: 0.5, max: 6, step: 0.1 } } },
  (part,kit)=>{
    const r=K(kit).rigBase(1.6);
    r.inner.add(steed(kit,num(part.props?.slot,0)));
    r.dizzy=dizzyStars(kit,2.21,.423);r.root.add(r.dizzy);
    return r.root;
  },CavalryHorse);

// ============================================================ MINI-BOSS: The Carousel Cavalry
class CarouselCavalry extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { object3D:carousel(ctx.kit,false),radius: 0.8, height: 4.2, hp: 7, speed: 0, stompable: false, heavy: true, contactDamage: 0, loot: 'carni_golden_ticket' });
    this.isBoss = true; this.tough = true; this.alwaysActive = true; this.horses = []; this.down = 0; this.ang = 0; this.beatT = 0; this.beats = 0; this.setState('dormant');
    this.lampO = this.object3D.getObjectByName('beatLamp'); this.deck = this.object3D.getObjectByName('deck'); this.topO = this.object3D.getObjectByName('canopy');
    this.w = new Winder(this, { per: 4, label: 'Overwind the carousel!', onBurst: () => this.sprung(), onWind: () => this.wound() }); this.w.disabled = true; this.windsDone = 0;
    this.horseBudget=Math.max(4,Math.round(this.maxHp)-3);
    this.bossSubtitle='Jump the charge. Hit the dizzy horses, then wind the hub three times.';
    this.bossPhases=[3/(3+this.horseBudget)];
    this.poles=[0,1,2,3].map(i=>this.object3D.getObjectByName('pole'+i));
  }
  updateHealth(){
    if(this.dead||this.dying||this.hp<=0)return;
    const left=this.horses.reduce((n,h)=>n+(h.alive===false||h.dead?0:Math.max(0,h.hp)),0);
    const key=Math.max(.5,3-this.w.lit);
    this.hp=this.maxHp*(left+key)/(this.horseBudget+3);
  }
  get beatLen() { return Math.max(0.55, num(this.props.beat, 1.1) - this.down * 0.12); }
  slotPos(i, out) { const a = this.ang + (i / 4) * Math.PI * 2; return out.set(this.pos.x + Math.sin(a) * 2.7, this.pos.y + 0.375 + Math.sin(this.ang * 3 + i * 1.6) * 0.19, this.pos.z + Math.cos(a) * 2.7); }
  immune(hit) { return true; }
  onHit(hit) { if (this.state === 'exposed') { this.w.tryHit(hit); return true; } this.sfx('clang', { pitch: 1.2 }); return false; }
  onStomp(player) { this.bouncePlayer(12); this.sfx('bounce'); }
  horseDown(h) { if(this.dying||this.dead)return; this.down++; this.updateHealth(); this.hurtFlash(0.3); this.sfx('clang', { pitch: 0.7 }); if (this.down >= 4) { this.setState('exposed'); this.w.disabled = false; toast(this.ctx, 'All horses down! WIND the carousel\'s great key 3 times to overwind it! (E at the key, or hit it)'); } else toast(this.ctx, `${4 - this.down} horse${this.down === 3 ? '' : 's'} left!`); }
  wound() { this.windsDone++; this.updateHealth(); this.hurtFlash(0.3); this.fx('sparkle', this.center(), { count: 10, color: C.bulb }); if (this.w.over) toast(this.ctx, 'OVERWOUND! Stand back...'); }
  sprung() { this.hp = 0; this.fx('confetti', this.center(), { count: 60 }); this.shake(0.6, 600); this.sfx('cheer'); toast(this.ctx, 'The Carousel Cavalry springs apart! SPROING!'); this.die('poof'); }
  think(dt, ctx) {
    this.stopH(dt, 60); const d = this.toPlayer(_v);
    if (!this._sp) { this._sp = true; for (let i = 0; i < 4; i++) { const h = spawnPart(ctx, 'carni_cavalry_horse', this.slotPos(i, _w), 0, { slot:i,hp:Math.floor((i+1)*this.horseBudget/4)-Math.floor(i*this.horseBudget/4),speed:num(this.props.charge,10) }); if (h) { h.cav = this; this.horses.push(h); } } }
    this.w.step(dt);trackBombs(this);
    if(this.state==='exposed')this.updateHealth();
    if (this.state === 'dormant') { if (d < num(this.props.wake, 16)) { this.setState('play'); toast(ctx, 'The Carousel Cavalry! Its horses charge on the beat: dodge, then stomp them while they are dizzy'); this.sfx('whistle', { pitch: 0.9 }); } }
    const spin = this.state === 'dormant' ? 0.3 : this.state === 'exposed' ? (this.w.over ? 6 : 2.5) : 1 + this.down * 0.25; this.ang += spin * dt;
    for (const h of this.horses) if (h.attached && !h.dead) { this.slotPos(h.slot, _w); h.pos.copy(_w); h.yaw = this.ang + (h.slot / 4) * Math.PI * 2 + Math.PI / 2; }
    if (this.state === 'play') {
      this.beatT += dt; if (this.beatT >= this.beatLen) { this.beatT = 0; this.beats++; const note = [1, 1.26, 1.5, 2][this.beats % 4]; this.sfx('ui', { pitch: note, volume: 0.7 }); this.fx('ring', this.pos.clone().setY(this.pos.y + 0.2), { size: 4.5, color: this.beats % 3 === 0 ? C.crimson : C.bulb });
        for (const h of this.horses) if (!h.attached && !h.dead) h.onBeat();
        if(this.beats%3===2){
          // Predict the next release. A charging horse may be defeated
          // before the downbeat, so check the limit at release too.
          const left=this.horses.filter(h=>h.attached&&!h.dead);
          this.nextHorse=left.length?left[Math.floor(this.rng()*left.length)]:null;
        }
        if(this.beats%3===0){
          const free=this.horses.filter(h=>!h.dead&&!h.attached).length;
          if(free<2&&this.nextHorse?.attached&&!this.nextHorse.dead)this.nextHorse.release();
          this.nextHorse=null;
        }
      }
    }
    if (this.state === 'exposed' && (this._bt = (this._bt ?? 2) - dt) <= 0 && !this.w.over) { this._bt = 2.6; const p = this.plr(); if (p) { const from = _w.set(this.pos.x, this.pos.y + 4.4, this.pos.z).clone(); throwConfetti(this,from,p.pos); } }
  }
  onActiveChange(on){
    pauseCast(this,this.horses,on);if(!on)trackBombs(this,true);
  }
  animate(dt) {
    for(const h of this.horses){
      const pole=this.poles[h.slot];if(!pole)continue;
      pole.visible=h.attached&&!h.dead;
      const cue=this.nextHorse===h&&this.horses.filter(x=>!x.dead&&!x.attached).length<2;
      pole.scale.x=pole.scale.z=cue?1.3+this.beatT/this.beatLen:1;
      const mat=pole.material;
      mat.emissive.setHex(cue?0xff6423:0x000000);
      mat.emissiveIntensity=cue?1+this.beatT/this.beatLen:1;
    }
    if (this.deck) this.deck.rotation.y = this.ang; if (this.topO) this.topO.rotation.y = this.ang; if (this.lampO) this.lampO.scale.setScalar(this.state === 'play' ? 1 + Math.max(0, 1 - this.beatT * 5) * 0.8 : 1); this.rig.spin.rotation.z = this.w.over ? Math.sin(this.t * 30) * 0.03 : 0; }
  onDeath() { trackBombs(this,true);dismissCast(this,this.horses); const l = this.props.loot ?? this.loot; if (l && l !== 'none') spawnPart(this.ctx, l, _v.set(this.pos.x, this.pos.y + 0.5, this.pos.z + 3), 0, { pop: true }); }
  dispose() { trackBombs(this,true);dismissCast(this,this.horses);this.w?.dispose();super.dispose(); }
}
export const carouselCavalry = enemy('carni_carousel_cavalry', 'The Carousel Cavalry', 'MINI-BOSS: a runaway carousel. Its four clockwork horses break loose and charge on the beat of the music (every third beat); stomp them while dizzy. Then wind its great key three times to OVERWIND it', [8, 5.4, 8],
  { tier: 2, boss: true, tags: ['miniboss', 'boss', 'carousel', 'horses', 'windup', 'rhythm'], props: { hp: {...HP(7),tip:'Four horses and three key turns. Above 7 HP, extra health strengthens the horses.'}, beat: { type: 'number', label: 'Beat length (s)', default: 1.1, min: 0.5, max: 3, step: 0.05 }, charge: { type: 'number', label: 'Horse charge speed', default: 10, min: 4, max: 20, step: 0.5 }, wake: { type: 'number', label: 'Wakes within (m)', default: 16, min: 4, max: 60, step: 1 }, loot: LOOT('carni_golden_ticket') } },
  (part,kit)=>carousel(kit,true),CarouselCavalry);
function carousel(kit,preview){
    const F = K(kit); const r = F.rigBase(4.2); const g = r.inner;
    const deck = named(kit.group(), 'deck'); g.add(deck); const dk = kit.cyl(3.9, 4, 0.15, F.m('teal'), 32); deck.add(dk); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const s = kit.box(0.5, 0.02, 3.6, F.m(i % 2 ? 'cream' : 'crimson')); s.rotation.y=a;s.position.set(Math.sin(a)*1.9,.15,Math.cos(a)*1.9); deck.add(s); }
    const rim = kit.cyl(4.05, 4.05, 0.1, F.m('brass'), 32); deck.add(rim);
    const col = stripeCyl(kit, 0.6, 0.6, 4.2, 10, 'crimson', 'cream', 2); g.add(col); const mirrors = kit.cyl(0.62, 0.62, 0.8, F.m('brass'), 12); mirrors.position.y = 1.6; g.add(mirrors);
    const canopy = named(kit.group(), 'canopy'); canopy.position.y = 4.2; g.add(canopy); canopy.add(stripeCone(kit, 4.4, 1.6, 14, 'crimson', 'cream')); const cr = kit.cyl(4.45, 4.45, 0.35, F.m('brass'), 32); cr.position.y = -0.2; canopy.add(cr);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; const b = bulb(kit, 0.1, i % 2 ? 'bulb' : 'crimson'); b.position.set(Math.sin(a) * 4.5, -0.05, Math.cos(a) * 4.5); canopy.add(b); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const p = kit.cyl(0.05, 0.05, 4.1, F.m('brass'), 8); p.name='pole'+i; p.position.set(Math.sin(a) * 2.7, -4.1, Math.cos(a) * 2.7); canopy.add(p); }
    const lamp = named(bulb(kit, 0.3, 'crimson'), 'beatLamp'); lamp.position.y = 6.1; g.add(lamp);
    const key = windKey(kit, 2.0, 'gold'); key.rotation.y = 0; key.position.set(0, 1.5, 0.55); g.add(key); const pips = windPips(kit, 1.6); pips.position.set(0, 2.5, 0.62); g.add(pips);
    // The live horses are separate actors. Include their silhouettes
    // in palette, placement and edit views only.
    if(preview)for(let i=0;i<4;i++){
      const h=steed(kit,i),a=i*Math.PI*.5;
      h.rotation.y=a+Math.PI*.5;
      h.position.set(2.7*Math.sin(a),h.position.y+.375+Math.sin(i*1.6)*.19,2.7*Math.cos(a));
      deck.add(h);
    }
    return r.root;
}

// ============================================================ BOSS: Ringmaster Overwind
const ACTS = ['whip', 'hat', 'bombs', 'call'];
class RingmasterOverwind extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.7, height: 2.6, hp: 24, speed: 3, stompable: false, heavy: true, contactDamage: 1, loot: 'goal_star', stepHeight: 0.6 });
    this.isBoss = true; this.tough = true; this.gap = num(this.props.ringGap, 11); this.ring = 0; this.phase = 0; this.n = 0; this.minions = []; this.handA = 0; this.setState('dormant');
    this.whip = this.object3D.getObjectByName('whip'); this.hatO = this.object3D.getObjectByName('rmHat'); this.keyO = this.object3D.getObjectByName('key'); this.coat = this.object3D.getObjectByName('tails');
    this.w = new Winder(this, { per: 6, hand: false, bonk: false, start: 2 }); this.hand = null;
  }
  ringPos(i, out) {
    if(this.ringSites&&this.gravityFrame&&this.ctx.worldRef.gravity.inFrame===this.gravityFrame)return out.copy(this.ringSites[i]).applyQuaternion(this.gravityFrame.inv);
    const x = (i === 0 ? -1 : i === 1 ? 1 : 0) * this.gap; const c = Math.cos(this.homeYaw), s = Math.sin(this.homeYaw); return out.set(this.home.x + x * c, this.home.y, this.home.z - x * s); }
  immune(hit) { return this.state !== 'rundown' && !(hit?.kind === 'slash' && hit?.from === this.ctx.player && hit?.projectile?.rec?.id === 'carni_top_hat'); }
  onHit(hit, ctx) { const r = super.onHit(hit, ctx); if (r) this.checkPhase(); return r; }
  onStomp(player, ctx) { if (this.state === 'rundown') { this.bouncePlayer(13); this.onHit({ kind: 'stomp', damage: 2, from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx); return; } this.hurtPlayer(1); }
  checkPhase() { const f = this.hp / this.maxHp; const ph = f > 0.66 ? 0 : f > 0.33 ? 1 : 2; if (ph > this.phase && this.hp > 0) { this.phase = ph; this.chainDash=false;this._did=false;this._k=-1;this.setState('hop'); this.hopFrom = this.pos.clone(); this.ring = ph === 1 ? 1 : 2; this.ringPos(this.ring, this.hopTo = new THREE.Vector3()); this.sfx('whistle', { pitch: 0.8 }); toast(this.ctx, ph === 1 ? 'Ringmaster: "To the second ring! Faster, clock!"' : 'Ringmaster: "Centre ring! I am... OVERWOUND!"'); this.w.charge = 0; this.w.over = false; if (ph === 2) { this.w.wind('self', true); this.w.wind('self', true); this.w.wind('self', true); } } }
  whipWarning(t){
    const path=this.whipArc??=[];
    const at=new THREE.Vector3();
    for(let i=0;i<=24;i++){
      const yaw=this.yaw+Math.PI/3*(i/12-1);
      at.set(Math.sin(yaw)*4.2,0,Math.cos(yaw)*4.2).add(this.pos);
      path[i]=surfaceSite(this,at,.091);
    }
    const mat=this.whipCue?.material??new THREE.MeshBasicMaterial({
      color:0xffc44d,transparent:true,toneMapped:false,depthWrite:false
    });
    mat.opacity=.31+Math.min(.66,t*1.1);
    mat.color.setHex(t<.42?0xffc44d:0xff4436);
    stroke(this,'whipCue',path,mat,.07,this.gravityFrame);
    this.whipCue.userData.ownMat=true;
  }
  makeHand(ctx) {
    const kit = ctx.kit; if (!kit) return; const F = K(kit); const L = this.gap * 1.55; const g = kit.group();
    const arm = F.panel(L, 0.35, 0.5, 'ink', 0.08); arm.position.x=L/2; g.add(arm); const tip = coneC(kit, 0.5, 1.2, F.m('gold'), 4); tip.rotation.z = -Math.PI / 2; tip.position.set(L + 0.4, 0.18, 0); g.add(tip);
    const stripe = kit.box(L, 0.06, 0.52, F.m('gold')); stripe.position.set(L/2,.33,0); g.add(stripe);
    const hub = circusDrum(kit, 1.1, 0.7, 'midnight', 'bulb'); hub.position.y = -0.35; g.add(hub); const pin = brass(kit, F); pin.position.y = 0.35; g.add(pin);
    g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    this.clockParts={arm,tip,stripe,reach:L,tipHome:tip.position.clone(),tipRot:tip.quaternion.clone()};
    this.hand = g; this.addFx(g); g.position.copy(this.ringPos(2, _w)).setY(this.home.y + 0.25);
  }
  sweep(dt, ctx) {
    if (!this.hand) return; const sp = [0.55, 0.8, 1.1][this.phase] * (this.state === 'dormant' ? 0 : 1); this.handA += sp * dt; this.hand.rotation.y = this.handA;
    const p = ctx.player; if (!p || p.dead) return; let c = this.hand.position,feet=p.pos;
    if(this.stageQ&&this.gravityFrame){
      const inv=this.stageQ.clone().invert();
      this.hand.position.copy(this.ringSites[2]).addScaledVector(_u.set(0,1,0).applyQuaternion(this.stageQ),.25);
      this.hand.quaternion.setFromAxisAngle(_u.set(0,1,0),this.handA).premultiply(this.stageQ);
      c=c.clone().applyQuaternion(inv);feet=p.pos.clone().applyQuaternion(this.gravityFrame.q).applyQuaternion(inv);
    }
    const {arm,tip,stripe,reach,tipHome,tipRot}=this.clockParts;
    const bent=this.gravityFrame?.orbit&&this.stageQ;
    arm.visible=stripe.visible=!bent;
    if(this.clockRod)this.clockRod.visible=this.clockTrim.visible=!!bent;
    if(bent){
      // Keep the clock anchored to the centre ring, independent of the
      // ringmaster's changing local up during his jumps between rings.
      const stage={orbit:this.gravityFrame.orbit,q:this.stageQ,inv:this.stageQ.clone().invert()};
      const origin=this.ringSites[2].clone().applyQuaternion(stage.inv);
      const path=arenaPath({gravityFrame:stage,pos:origin},this.handA+Math.PI/2,.4,reach);
      this.clockPath=path;
      stroke(this,'clockRod',path,arm.material,.23,stage,.65);
      const trim=path.map((point,j)=>{
        const tangent=path[Math.min(path.length-1,j+1)].clone().sub(path[Math.max(0,j-1)]);
        const side=new THREE.Vector3(Math.sin(this.handA),0,Math.cos(this.handA));
        return point.clone().addScaledVector(side.cross(tangent).normalize(),.225);
      });
      stroke(this,'clockTrim',trim,stripe.material,.075,stage,.65);
      const end=path.at(-1),dir=end.clone().sub(path.at(-2)).normalize();
      const undo=new THREE.Quaternion().setFromAxisAngle(_u.set(0,1,0),-this.handA);
      tip.position.copy(end).sub(c).addScaledVector(dir,.38).applyQuaternion(undo);
      tip.quaternion.setFromUnitVectors(_u.set(0,1,0),dir.applyQuaternion(undo));
      if(sp>0 && feet.distanceToSquared(origin)>1.44 && pathHit(path,feet,.71,1.2)){
        const from=this.ringSites[2].clone().applyQuaternion(this.gravityFrame.inv);
        if(this.hurtPlayer(1,1.5,from))this.sfx('clang',{pitch:.6});
      }
      if((this._tick=(this._tick??0)-dt)<=0 && sp>0){this._tick=Math.PI/2/sp;this.sfx('switch',{pitch:.5,volume:.6})}
      return;
    }
    if(this.clockPath){tip.position.copy(tipHome);tip.quaternion.copy(tipRot);this.clockPath=null}
    const dx = feet.x - c.x, dz = feet.z - c.z; const dist = Math.hypot(dx, dz); const L = this.gap * 1.55 + 1;
    if (dist < 1.2 || dist > L || feet.y > c.y + 0.9 || feet.y<c.y-1.6) return; const pa = Math.atan2(-dz, dx); let da = ((pa - this.handA) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    if (Math.abs(da) < 0.5 / Math.max(1, dist * 0.3)) { if (this.hurtPlayer(1, 1.5, c)) this.sfx('clang', { pitch: 0.6 }); }
    if ((this._tick = (this._tick ?? 0) - dt) <= 0) { this._tick = Math.PI / 2 / Math.max(0.1, sp); if (sp > 0) this.sfx('switch', { pitch: 0.5, volume: 0.6 }); }
  }
  think(dt, ctx) {
    const frame=this.gravityFrame,orbit=frame?.orbit;
    if(orbit&&this.stageField!==orbit.field){
      const center=this.home.clone(),stage={gravityFrame:frame,pos:center};
      const gap=orbit.field._surface?this.gap:Math.min(this.gap,orbit.r*1.25);
      const sites=[-1,1].map(sign=>arenaPath(stage,this.homeYaw+sign*Math.PI/2,0,gap).at(-1).applyQuaternion(frame.q));
      sites.push(center.applyQuaternion(frame.q));
      this.stageField=orbit.field;
      this.stageMarks=sites.map(site=>materialMark(site,frame.q,this.stageField));
      this.ringSites=this.stageMarks.map(m=>m.pos);
      this.stageQ=this.stageMarks[2].rotation;
      this.jumpMark=null;
    }
    if(orbit)for(const mark of this.stageMarks)updateMark(mark);
    trackBombs(this);
    if (!this.hand && ctx.kit) this.makeHand(ctx);
    this.w.step(dt); const d = this.toPlayer(_v); const s = this.state, st = this.stateT; const p = this.plr(); const fast = this.phase === 2 ? 1.6 : 1;
    if(s!=='whip'&&this.whipCue)this.whipCue.visible=false;
    if(s!=='dash')this.guide?.hide();
    this.sweep(dt, ctx); this.minions = this.minions.filter((m) => m && !m.dead && m.alive !== false);
    if (s === 'dormant') { this.stopH(dt); this.ringPos(0, _w); if (d < num(this.props.wake, 20)) { this.setState('intro'); if(orbit)this.pos.copy(_w);else this.pos.copy(_w).setY(this.pos.y); toast(ctx, 'RINGMASTER OVERWIND: "Ladies and gears! Tonight... YOU are the act!" Jump the clock hand; hit him when he runs down!'); this.sfx('cheer'); } return; }
    if (s === 'intro') { this.stopH(dt); this.turnToPlayer(4, dt); if (st > 1.6) this.setState('walk'); return; }
    if (s === 'hop') { const k = Math.min(1, st / 1.3); if(orbit&&this.ringSites){
       this.jumpMark??=materialMark(this.pos.clone().applyQuaternion(frame.q),frame.q,orbit.field);
       const start=updateMark(this.jumpMark).pos;
       const point=start.clone().lerp(this.ringSites[this.ring],k).applyQuaternion(frame.inv);
       const props=orbit.field.part.props||{};
       const reach=orbit.field._surface?props.wrapReach??8:props.reach??10;
       const lift=Math.sin(k*Math.PI)*Math.min(6,reach*.72);
       this.pos.copy(surfaceSite(this,point,lift));
       if(k>=1)this.jumpMark=null;
      }else{this.pos.lerpVectors(this.hopFrom, this.hopTo, k); this.pos.y = this.hopFrom.y + Math.sin(k * Math.PI) * 6;} this.body.vel.set(0, 0, 0); this.noPhysics = k < 1; if (k >= 1) { this.noPhysics = false; this.fx('ring', this.pos.clone(), { size: 5, color: C.crimson }); this.shake(0.4, 300); this.sfx('pound', { pitch: 0.6 }); this.setState('walk'); } return; }
    if (s === 'rundown') { this.stopH(dt, 30); if (st > num(this.props.window, 2.6) / (this.phase === 2 ? 1.3 : 1)) { this.w.wind('self', true); this.w.wind('self', true); if (this.phase === 2) this.w.wind('self', true); this.setState('walk'); this.sfx('switch', { pitch: 0.8 }); } return; }
    // keep near his current ring
    this.ringPos(this.ring, _w); const off = Math.hypot(this.pos.x - _w.x, this.pos.z - _w.z);
    if (s === 'walk') { if (off > 4) this.goTo(dt, _w.x, _w.z, this.speed * fast); else if (d < 12) this.chase(dt, this.speed * fast * 0.6, 1, 4); else this.stopH(dt); if(st>1.4/fast){
      this._wall=false;
      this.setState(this.chainDash?'dash':ACTS[this.n++%ACTS.length]);
    } return; }
    if (s === 'whip') {
      this.stopH(dt);this.turnToPlayer(5,dt);
      if(st<=.6)this.whipWarning(st);
      if(st>.6&&!this._did){
        if(this.whipCue)this.whipCue.visible=false;
        this._did=true; this.sfx('slash', { pitch: 0.7 }); const f = fwd(this.yaw); this.fx('slashArc', _u.set(this.pos.x + f.x * 2, this.pos.y + 1.2, this.pos.z + f.z * 2).clone(), { size: 3, color: C.crimson }); this.strike(4.2, 0.5, 1, 2); } if (st > 1.2) this.endAct(); return; }
    if (s === 'hat') { this.stopH(dt); this.turnToPlayer(5, dt); if (st > 0.5 && !this._did && p) { this._did = true; const from = this.center().setY(this.pos.y + 2.2); this.shoot('carni_top_hat', from.clone(), this.aimAt(from).clone(), fast); this.sfx('whoosh'); } if (st > 2.4) this.endAct(); return; }
    if (s === 'bombs') { this.stopH(dt); const k = Math.floor(st / 0.35); const N = 3 + this.phase * 2; if (k !== this._k && k < N && p) { this._k = k; const from = _w.set(this.pos.x, this.pos.y + 2.6, this.pos.z).clone(); const tgt=_u.set(p.pos.x+(this.rng()-.5)*5,p.pos.y,p.pos.z+(this.rng()-.5)*5);
      throwConfetti(this,from,tgt); this.sfx('cannon', { pitch: 1.6, volume: 0.5 }); } if (st > N * 0.35 + 0.6) { this._k = -1; this.endAct(); } return; }
    if (s === 'call') { this.stopH(dt); if (st > 0.8 && !this._did) { this._did = true; if (this.minions.length < 3) { const type = ['carni_tin_drummer', 'carni_balloon_hound', 'carni_juggle_jack'][this.phase]; for (let i = 0; i < 2; i++) { const a = this.yaw + (i ? 1 : -1) * 1.2; const m = spawnPart(ctx, type, _w.set(this.pos.x + Math.sin(a) * 3, this.pos.y + 0.5, this.pos.z + Math.cos(a) * 3), a, { loot: 'carni_ticket' }); if (m) { this.minions.push(m); this.fx('confetti', m.pos.clone(), { count: 14 }); } } this.sfx('whistle', { pitch: 1.2 }); toast(ctx, ['"Drummers, a march!"', '"Send in the balloons!"', '"Jugglers! Encore!"'][this.phase]); } } if (st > 1.6) this.endAct(); return; }
    if (s === 'dash') { if (st < 0.6) {
      this.stopH(dt);this.turnToPlayer(6,dt);this.dashYaw=this.yaw;
      this.guide??=strikeGuide(this);
      this.guide.draw(surfaceLine(this,this.yaw,15,.086),this.yaw,.754,.331+st);
    } else { this.guide?.hide();this.yaw = this.dashYaw; this.walk(15); this.strike(1.6, 0.3, 1, 2.2); if (this._wall || st > 1.6) { this._wall = false; this.endAct(); } } return; }
  }
  endAct(){
    this._did=false;
    // The finale alternates full acts and dashes. The act counter
    // advances only when a new act starts. It cannot also track a dash.
    this.chainDash=this.phase===2&&this.state!=='dash';
    if(this.chainDash){this.setState('walk');return}
    this.w.charge=0;this.w.over=false;this.setState('rundown');
    this.sfx('whoosh',{pitch:.4});
    this.fx('smoke',this.center().setY(this.pos.y+1.5),{count:8});
  }
  hide(){
    trackBombs(this,true);
    this.guide?.hide();
    for(const m of [this.hand,this.clockRod,this.clockTrim,this.whipCue])if(m)m.visible=false;
  }
  onActiveChange(on){
    pauseCast(this,this.minions,on);
    if(!on)this.hide();
    else if(this.hand)this.hand.visible=true;
  }
  onDefeat() { this.hide();toast(this.ctx, 'Ringmaster Overwind winds down for good. The Cogwork Carnival is saved!'); this.fx('confetti', this.center(), { count: 80 }); this.shake(0.7, 700); for (const m of this.minions) m?.die?.('poof'); }
  animate(dt) {
    const s = this.state; if (this.whip) this.whip.rotation.x = s === 'whip' ? -2.4 + Math.min(1, this.stateT * 2) * 3.2 : -0.3 + Math.sin(this.t * 2) * 0.15; if (this.hatO) this.hatO.visible = !(s === 'hat' && this.stateT > 0.5 && this.stateT < 2.2);
    this.rig.spin.rotation.x = s === 'rundown' ? 0.35 : 0; this.rig.spin.rotation.z = this.phase === 2 && s !== 'rundown' ? Math.sin(this.t * 25) * 0.03 : 0; if (this.coat) this.coat.rotation.x = 0.2 + Math.sin(this.t * 6) * 0.08 * (s === 'walk' || s === 'dash' ? 2 : 0.5);
    if (s === 'rundown' && Math.random() < dt * 6) this.fx('smoke', this.center().setY(this.pos.y + 2.2), { count: 1 });
  }
  dispose() {
    this.hide();dismissCast(this,this.minions);
    this.whipCue?.dispose();this.clockRod?.dispose();this.clockTrim?.dispose();this.w?.dispose();super.dispose();
  }
}
function brass(kit, F) { const g = kit.group(); g.add(kit.cyl(0.35, 0.35, 0.5, F.m('gold'), 12)); const k = windKey(kit, 1.4, 'gold'); k.rotation.x = -Math.PI / 2; k.position.y = 0.5; g.add(k); return g; }
export const ringmasterOverwind = enemy('carni_ringmaster_overwind', 'Ringmaster Overwind', 'BOSS: the ringmaster who overwound the whole carnival. Fought across three rings (Ring Gap apart along his X) while the big top\'s giant clock hand sweeps the arena: JUMP it! After each act his key runs down and he slumps: hit or stomp him then. Final ring: overwound, double speed', [2, 3.2, 2],
  { tier: 3, boss: true, tags: ['boss', 'ringmaster', 'windup', 'circus', 'final'], props: { hp: HP(24), ringGap: { type: 'number', label: 'Ring gap (m)', default: 11, min: 6, max: 24, step: 0.5 }, window: { type: 'number', label: 'Run-down window (s)', default: 2.6, min: 1, max: 6, step: 0.1 }, wake: { type: 'number', label: 'Wakes within (m)', default: 20, min: 4, max: 60, step: 1 }, loot: LOOT('goal_star') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(2.6); const g = r.inner;
    for (const sx of [-1, 1]) { const l = kit.cyl(0.13, 0.15, 0.95, F.m('cream'), 10); l.position.x = sx * 0.2; g.add(l); const boot = F.panel(0.3, 0.3, 0.45, 'ink', 0.08); boot.position.set(sx * 0.2, 0, 0.06); g.add(boot); }
    const body = kit.blob(0.5, F.m('crimson'), undefined, 1, 1.25, 0.8); body.position.y = 0.85; g.add(body); const vest = kit.box(0.45, 0.65, 0.1, F.m('bulb')); vest.position.set(0, 1.15, 0.36); g.add(vest);
    for (let i = 0; i < 3; i++) { const b = ball(kit, 0.05, F.m('brass')); b.position.set(0, 1.25 + i * 0.16, 0.42); g.add(b); }
    const tails = named(kit.group(), 'tails'); tails.position.set(0, 1.25, -0.3); g.add(tails); for (const sx of [-1, 1]) { const t = kit.box(0.3, 0.9, 0.06, F.m('crimsonDark')); t.position.set(sx * 0.17, -0.9, 0); t.rotation.z = sx * 0.1; tails.add(t); }
    const ep = kit.blob(0.2, F.m('gold'), undefined, 1.4, 0.4, 1); for (const sx of [-1, 1]) { const e = ep.clone(); e.position.set(sx * 0.5, 1.75, 0); g.add(e); }
    const head = ball(kit, 0.33, F.m('blush')); head.position.y = 2.15; g.add(head); const e = F.eyes('angry'); e.scale.setScalar(0.85); e.position.set(0, 2.22, 0.27); g.add(e);
    for (const sx of [-1, 1]) { const m = coneC(kit, 0.07, 0.4, F.m('ink'), 6); m.rotation.z = sx * (Math.PI / 2 + 0.3); m.position.set(sx * 0.2, 2.02, 0.3); g.add(m); const curl = torusC(kit, 0.06, 0.02, F.m('ink'), undefined, 8); curl.position.set(sx * 0.4, 2.1, 0.28); g.add(curl); }
    const hat = named(kit.group(), 'rmHat'); hat.position.y = 2.42; g.add(hat); hat.add(kit.cyl(0.5, 0.5, 0.05, F.m('ink'), 18)); const crown = kit.cyl(0.3, 0.33, 0.7, F.m('ink'), 18); hat.add(crown); const band = kit.cyl(0.335, 0.335, 0.14, F.m('crimson'), 18); band.position.y = 0.06; hat.add(band); const bk = windKey(kit, 0.5, 'gold'); bk.name = 'hatKey'; bk.rotation.x = -Math.PI / 2; bk.position.y = 0.7; hat.add(bk);
    for(const side of [-1,1]){
      const sleeve=kit.cyl(.115,.093,.458,F.m('crimson'),9);
      sleeve.position.set(side*.61,1.405,.095);sleeve.rotation.z=side*.214;g.add(sleeve);
      const glove=ball(kit,.117,F.m('cream'));glove.position.set(side*.61,1.403,.136);g.add(glove);
    }
    const whip=named(kit.group(),'whip');whip.position.set(.61,1.449,.124);g.add(whip);
    whip.add(kit.cyl(.047,.059,.418,F.m('woodDark'),7));
    const points=[];
    for(let i=0;i<8;i++)points.push(new THREE.Vector3(.117*Math.sin(i*.622),.397+i*.219,.16*Math.sin(i*.74)));
    const braid=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),16,.028,5,false);
    whip.add(kit.mesh(braid,F.m('ink')));
    for(let i=0;i<points.length;i+=2){
      const bead=ball(kit,.047-i*.002,F.m('gold'));bead.position.copy(points[i]);whip.add(bead);
    }
    const tassel=coneC(kit,.083,.238,F.m('crimson'),7);tassel.position.copy(points.at(-1));whip.add(tassel);
    const key = windKey(kit, 1.6, 'gold'); key.rotation.y = Math.PI; key.position.set(0, 1.3, -0.45); g.add(key); const pips = windPips(kit, 1.2); pips.position.set(0, 3.45, 0); g.add(pips);
    return r.root; }, RingmasterOverwind);

export const BOSSES = [cavalryHorse, carouselCavalry, ringmasterOverwind];
