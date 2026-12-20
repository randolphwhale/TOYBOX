// cloud bosses: MB Quartermaster Squall (sabre duellist who leaps between ships / decks, parries from the front, fans gale slashes)
// and B Admiral Cumulo aboard the dreadnought ANVILHEAD (a boss that is a level): the ship hangs in the sky with four engine pods
// on outriggers; knock all four out from outside (ranged, gliding, wind lanes, cannons) while the Storm Barrier guards the deck,
// then the ship sinks to boarding height and you fight the Admiral on deck (lightning calls, gale fans, petrel squalls).
import * as THREE from 'three';
import { yawOf, num } from '../../parts/enemies_base.js';
import { spawnPart, Mech } from '../../parts/mech_util.js';
import { box, cyl } from '../../collision/shapes.js';
import { Foe, enemy, LOOT, HP, toast } from './enemies.js';
import {markedLob} from '../../parts/bossLobs.js';
import {SkyFight,flight,frontal,jumpTo,leapMark,skyMark} from './skyFight.js';
import {arenaPoint,impactRing} from '../../parts/bossPath.js';
import { CK, C, hullMesh, railing, propeller, sail, balloon, puff, tricorn, boltMesh, ball, cylC, coneC, torusC } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const named = (o, n) => { o.name = n; return o; };
export function humanoid(kit, F, o) {
  const g = kit.group(); const coat = o.coat;
  for (const sx of [-1, 1]) { const l = kit.cyl(0.11, 0.12, 0.55, F.m(o.legs || 'navy'), 8); l.position.set(sx * 0.18, 0, 0); g.add(l); const b = kit.box(0.22, 0.16, 0.32, F.m('dark')); b.position.set(sx * 0.18, 0, 0.05); g.add(b); }
  const torso = kit.roundedBox(0.8, 0.8, 0.5, 0.2, F.m(coat)); torso.position.y = 0.5; g.add(torso);
  const tails = kit.box(0.7, 0.5, 0.08, F.m(coat)); tails.position.set(0, 0.25, -0.26); tails.rotation.x = 0.2; g.add(tails);
  for (let i = 0; i < 3; i++) { const bt = ball(kit, 0.04, F.m('gold')); bt.position.set(0.12, 0.65 + i * 0.16, 0.26); g.add(bt); const bt2 = bt.clone(); bt2.position.x = -0.12; g.add(bt2); }
  for (const sx of [-1, 1]) { const ep = kit.box(0.26, 0.06, 0.3, F.m('gold')); ep.position.set(sx * 0.42, 1.28, 0); g.add(ep); for (let i = 0; i < 3; i++) { const fr = kit.box(0.03, 0.12, 0.03, F.m('gold')); fr.position.set(sx * (0.32 + i * 0.07), 1.16, 0.12); g.add(fr); } }
  const head = named(kit.group(), 'head'); head.position.y = 1.62; g.add(head); const hd = ball(kit, 0.3, F.m(o.skin ?? 0xf2c49a)); head.add(hd); const e = F.eyes(o.eyes || 'angry'); e.scale.setScalar(0.65); e.position.set(0, 0.04, 0.27); head.add(e);
  for (const sx of [-1, 1]) { const a = named(kit.group(), sx < 0 ? 'armL' : 'armR'); a.position.set(sx * 0.48, 1.22, 0); g.add(a); const arm = kit.cyl(0.09, 0.1, 0.55, F.m(coat), 8); arm.position.y = -0.55; a.add(arm); const cuff = kit.cyl(0.11, 0.11, 0.1, F.m('gold'), 8); cuff.position.y = -0.55; a.add(cuff); const hand = ball(kit, 0.1, F.m('canvas')); hand.position.y = -0.6; a.add(hand); }
  return g;
}
export function sabre(kit, F, len = 1.1, glow = false) { const g = kit.group(); const bl = kit.box(0.08, len, 0.03, glow ? F.g('glow', 0.8) : F.m('light')); bl.position.y = 0.05; g.add(bl); const gd = torusC(kit, 0.12, 0.03, F.m('gold'), undefined, 10, Math.PI); g.add(gd); const hd = kit.cyl(0.035, 0.035, 0.2, F.m('dark'), 6); hd.position.y = -0.2; g.add(hd); return g; }

// ============================================================ MB: Quartermaster Squall
class Squall extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.55, height: 2.0, hp: 10, speed: 3.4, heavy: true, stompable: true, contactDamage: 1, loot: 'cloud_token' }); this.isBoss = true; this.gravity = 40;
    this.hp = this.maxHp = Math.round(num(this.props.hp, 10)); this.armR = this.object3D.getObjectByName('armR'); this.coat = this.object3D.getObjectByName('cape'); this.setState('intro'); this.cd = 1.5; this.combo = 0; this.slash = 0; this.leapCd = 6; this.called = false;
    this.fight=new SkyFight(this);
    this.bossSubtitle='Dodge three swings. Leap over his parry or attack from behind.';
    this.guardNext=true;
  }
  immune(hit){
    return this.state==='guard'&&frontal(this,hit,.2);
  }
  onHit(hit,ctx=this.ctx){
    const parry=this.immune(hit);
    const ok=super.onHit(hit,ctx);
    if(parry&&!this.dying&&!this.dead){
      this.setState('riposte');
      this.showAlert();
      toast(ctx,'“Parried, cadet!” Jump the counter and strike from above.');
    }else if(ok&&!this.dying&&(this.state==='duel'||this.state==='guard')){
      if(Math.random()<.4)this.setState('guard');
    }
    return ok;
  }
  onStomp(player,ctx){
    this.onHit({kind:'stomp',damage:1,from:player},ctx);
    this.bouncePlayer(13);
  }
  pickLeap(){
    this.targetMark=leapMark(this);
    return arenaPoint(this,this.targetMark);
  }
  think(dt,ctx){
    const p=this.plr(),d=this.toPlayer(_v);
    this.cd-=dt;this.leapCd-=dt;
    this.fight.step(dt);
    if(this.state==='intro'){
      this.stopH(dt);
      if(p&&d<16&&Math.abs(this.playerDY())<6){
        toast(ctx,'Quartermaster Squall draws his sabre. “En garde, cadet!”');
        this.sfx('roar',{pitch:1.2});this.setState('duel');
      }
      return;
    }
    if(!this.called&&this.hp<=this.maxHp/2){
      this.called=true;
      toast(ctx,'“All hands! Boarders away!”');
      for(const sx of [-1,1]){
        const at=_w.set(this.pos.x+sx*3,this.pos.y+.5,this.pos.z);
        this.fight.summon('cloud_gale_corsair',at,this.yaw,{rope:false,loot:'cloud_ration_tin'});
      }
    }
    const fast=this.hp<=this.maxHp/2?1.3:1,t=this.stateT;
    if(this.state==='duel'){
      if(d>2.2)this.chase(dt,this.speed*fast,1,7);
      else{this.stopH(dt);this.turnToPlayer(9,dt)}
      if(this.leapCd<=0&&this.body.grounded){
        this.leapTo=this.pickLeap();
        this.landing??=impactRing(this,0x33bdd7);
        this.setState('crouch');
      }else if(d<2.6&&this.cd<=0){
        this.setState('slash');this.combo=0;this.showAlert();
      }else if(p&&d>7&&this.cd<=0){
        this.setState('gale');this.sfx('whoosh',{pitch:1.4});
      }
    }else if(this.state==='guard'){
      this.stopH(dt);this.turnToPlayer(7,dt);
      if(t>1.2)this.setState('duel');
    }else if(this.state==='riposte'){
      if(t<.2)this.turnToPlayer(10,dt);
      if(t>.29&&!this._rip){
        this._rip=true;this.slash=.3;this.walk(9);this.sfx('slash');this.strike(2.8,0,1,2.2);
      }else this.stopH(dt,22);
      if(t>.79){this._rip=false;this.setState('duel');this.cd=.6}
    }else if(this.state==='slash'){
      const step=Math.floor((t-.29)/.38);
      this.turnToPlayer(step<0?6:3.5,dt);
      if(step>=this.combo&&step<3){
        this.combo=step+1;this.slash=.28;this.walk(step===2?8:4);
        this.sfx('swing',{pitch:1+step*.15});this.strike(2.3,.2,1,step===2?2:1.2);
      }else this.stopH(dt,25);
      if(t>1.58){
        this.setState(this.guardNext?'guard':'duel');
        this.guardNext=!this.guardNext;this.cd=1.4/fast;
      }
    }else if(this.state==='gale'){
      this.stopH(dt);this.turnToPlayer(8,dt);
      if(t>.45&&!this._g){
        this._g=true;this.slash=.3;
        flight(this,'cloud_gale_slash',this.center().clone(),[-.3,0,.3]);
        this.sfx('whoosh',{pitch:.8});
      }
      if(t>.9){this._g=false;this.setState('duel');this.cd=2/fast}
    }else if(this.state==='crouch'){
      this.stopH(dt,40);
      const mark=this.targetMark;
      this.leapTo=arenaPoint(this,mark);
      this.landing.draw(this.leapTo,.9,.82,mark.deck?mark.rotation:null);
      if(t>.4){
        const v=jumpTo(this,mark);
        if(!v){
          this.landing.hide();this.leapCd=2;this.setState('duel');return;
        }
        this.body.vel.copy(v);this.body.grounded=false;
        this.setState('leap');this.sfx('whoosh',{pitch:.6});
        toast(ctx,'“Catch me if you can!”');
      }
    }else if(this.state==='leap'){
      this.yaw=yawOf(this.body.vel.x,this.body.vel.z);
      const mark=this.targetMark;
      this.landing.draw(arenaPoint(this,mark),.9,.8,mark.deck?mark.rotation:null);
      if(t>.2&&this.body.grounded||t>4){
        this.landing.hide();this.targetMark=null;
        this.setState('duel');this.leapCd=7+Math.random()*4;
        if(this.body.grounded){
          this.sfx('stomp');this.fx('dust',this.pos.clone(),{count:12});
          this.stopH(dt,90);
        }
      }
    }
  }
  onActiveChange(on){this.fight?.active(on);if(!on)this.landing?.hide()}
  onDeath(...args){this.landing?.hide();this.fight.retire();super.onDeath(...args)}
  dispose(){this.fight.retire();super.dispose()}
  animate(dt){
    if(this.slash>0)this.slash-=dt;
    const guard=this.state==='guard';
    const poised=this.state==='slash'&&this.stateT<.29||this.state==='riposte'&&this.stateT<.29||this.state==='gale'&&!this._g;
    if(this.armR){
      this.armR.rotation.x=guard?-1.5:poised?-2.5:this.slash>0?-2.4+(.28-this.slash)*10:-.5;
      this.armR.rotation.z=guard?.8:poised?-.53:0;
    }
    this.rig.inner.position.y=this.state==='crouch'?-.17:0;
    if(this.coat)this.coat.rotation.x=.15+Math.sin(this.t*4)*.1+(this.state==='leap'?.6:0);
  }
}
export const squall = enemy('cloud_quartermaster_squall', 'Quartermaster Squall', 'BOSS. The Gale Corsairs\' dashing quartermaster: sabre combos, wind-slash fans, parries frontal attacks while guarding (leap over his counter or slip behind him), leaps between ship decks (place two Galleons!) and calls boarders at half health', [1.4, 2.4, 1.4],
  { tags: ['boss', 'pirate', 'duel', 'sword'], tier: 3, boss: true, max: 4, props: { hp: HP(10), speed: { type: 'number', label: 'Speed', default: 3.4, min: 1, max: 8, step: 0.2 }, arena: { type: 'number', label: 'Arena radius (m)', default: 7, min: 3, max: 30, step: 1 }, leapRange: { type: 'number', label: 'Ship leap range (m)', default: 40, min: 0, max: 80, step: 1 }, loot: LOOT('cloud_token') } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(2.0); const b = humanoid(kit, F, { coat: 'storm', eyes: 'slit' }); r.inner.add(b); const hd = b.getObjectByName('head'); const hat = tricorn(kit, 1.3, 'stormDark'); hat.position.y = 0.2; hd.add(hat); const feather = kit.box(0.04, 0.5, 0.15, F.m('cadet')); feather.position.set(0.25, 0.45, -0.05); feather.rotation.z = -0.4; hd.add(feather);
    const must = kit.box(0.3, 0.06, 0.05, F.m('dark')); must.position.set(0, -0.1, 0.29); hd.add(must); const patch = cylC(kit, 0.07, 0.07, 0.03, F.m('dark'), 10); patch.rotation.x = Math.PI / 2; patch.position.set(-0.11, 0.06, 0.3); hd.add(patch);
    const arm = b.getObjectByName('armR'); const s = sabre(kit, F, 1.1, true); s.position.y = -0.62; s.rotation.x = Math.PI / 2; arm.add(s); const cape = named(kit.group(), 'cape'); cape.position.set(0, 1.3, -0.27); b.add(cape); const cp = kit.box(0.9, 1.2, 0.04, F.m('cadetDark')); cp.position.y = -0.6; cape.add(cp);
    const sash = kit.box(0.82, 0.14, 0.52, F.m('gold')); sash.position.y = 0.55; b.add(sash); return r.root; }, Squall);

// ============================================================ B: Admiral Cumulo + the dreadnought Anvilhead
const DECK = 3.2; // anvilhead deck top (local)
const ENG = [[-4.6, 1.2, 5], [4.6, 1.2, 5], [-4.6, 1.2, -5], [4.6, 1.2, -5]];
const sideOf = (s, x, y, z, out) => { const c = Math.cos(s.yaw), sn = Math.sin(s.yaw); return out.set(s.pos.x + x * c + z * sn, s.pos.y + y, s.pos.z - x * sn + z * c); };
class Anvilhead extends Mech {
  constructor(part, ctx) { super(part, ctx); this.isAnvilhead = true; this.barrier = this.object3D.getObjectByName('barrier'); this.props_ = this.object3D.getObjectByName('props'); }
  get alwaysActive() { return true; }
  step(dt) { if (this.props_) this.props_.children.forEach((c, i) => { c.rotation.z += dt * (this.dead?.[i] ? 0.3 : 12); }); if (this.barrier) { this.barrier.rotation.y += dt * 0.4; } }
}
function anvilMesh(part, kit) {
  const F = CK(kit); const g = kit.group(); const h = hullMesh(kit, 17, 7.2, DECK, { hull: 'stormDark', band: 'cadetDark' }); g.add(h);
  const bridge = F.panel(5, 2.2, 3.6, 'iron', 0.08); bridge.position.set(0, DECK, -6.2); g.add(bridge); for (let i = 0; i < 4; i++) { const w = kit.box(0.7, 0.5, 0.05, F.g('gold', 0.6)); w.position.set(-1.6 + i * 1.05, DECK + 1.4, -4.38); g.add(w); }
  const horn = coneC(kit, 1.4, 3, F.m('iron'), 4); horn.rotation.x = Math.PI / 2; horn.position.set(0, DECK * 0.5, 9.6); horn.scale.set(1, 0.6, 1); g.add(horn); // the anvil ram
  for (const sx of [-1, 1]) { const r = railing(kit, 11, 0.8, 'iron'); r.rotation.y = Math.PI / 2; r.position.set(sx * 3.45, DECK, 1.0); g.add(r); for (let i = 0; i < 4; i++) { const c = cylC(kit, 0.22, 0.28, 1.0, F.m('iron'), 10); c.rotation.z = Math.PI / 2; c.position.set(sx * 3.7, DECK - 0.6, -3 + i * 2.6); g.add(c); } }
  const env = kit.blob(3, F.m('storm'), undefined, 1.1, 0.55, 3.2); env.position.set(0, DECK + 6.5, 0); g.add(env); for (let i = 0; i < 4; i++) { const b = kit.cyl(3.32, 3.32, 0.25, F.m('cadetDark'), 18); b.rotation.x = Math.PI / 2; b.scale.set(1, 0.55, 1); b.position.set(0, DECK + 9.8, -6 + i * 4); g.add(b); }
  for (const [x, z] of [[-2.5, -5], [2.5, -5], [-2.5, 5], [2.5, 5]]) { const c = kit.cyl(0.05, 0.05, 6.2, F.m('iron'), 4); c.position.set(x, DECK, z); g.add(c); }
  const fl = kit.box(0.04, 1.2, 1.8, F.m('stormDark')); fl.position.set(0, DECK + 12.6, -7.5); g.add(fl); const sk = boltMesh(kit, 0.9); sk.position.set(0.05, DECK + 12.8, -7.5); sk.rotation.y = Math.PI / 2; g.add(sk);
  const pr = named(kit.group(), 'props'); g.add(pr);
  for (const [x, y, z] of ENG) { const arm = kit.box(Math.abs(x) - 3, 0.3, 0.4, F.m('iron')); arm.position.set(x / 2 + Math.sign(x) * 1.5, y + 0.2, z); g.add(arm); const pp = propeller(kit, 1.3, 4, 'iron'); pp.position.set(x, y + 0.6, z - 1.4); pr.add(pp); }
  const bar = named(kit.group(), 'barrier'); g.add(bar); const dome = ball(kit, 6.5, kit.mat(0x9fe8ff, { transparent: true, opacity: 0.16, emissive: 0x4fa8d8, emissiveIntensity: 0.6 }), undefined, 24); dome.scale.set(0.75, 0.5, 1.35); dome.position.y = DECK; dome.castShadow = false; bar.add(dome);
  for (let i = 0; i < 3; i++) { const t = torusC(kit, 4.6 - i * 0.6, 0.05, F.g('glow', 1), undefined, 28); t.rotation.x = Math.PI / 2; t.scale.set(1, 1.6, 1); t.position.y = DECK + 0.4 + i * 1.1; t.castShadow = false; bar.add(t); }
  return g;
}
export const anvilhead = { id: 'cloud_anvilhead', category: 'vehicles', label: 'Dreadnought Anvilhead', hidden: true, size: [9, 14, 18], scaleMode: 'none', props: {}, buildMesh: anvilMesh,
  colliders: () => [box(7, DECK, 15, [0, 0, 0.5]), box(5, DECK + 2.2, 3.6, [0, 0, -6.2]), box(0.3, DECK + 0.9, 11, [-3.45, 0, 1]), box(0.3, DECK + 0.9, 11, [3.45, 0, 1])], create: (part, ctx) => new Anvilhead(part, ctx) };

class AnvilEngine extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 1.0, height: 1.6, hp: 4, gravity: 0, heavy: true, stompable: true, contactDamage: 0, loot: 'none' }); this.noBossBar = true; this.hp = this.maxHp = num(this.props.hp, 4); this.smokeT = 0; this.tameable = false; }
  think(dt) { this.body.vel.set(0, 0, 0); if (this.hp < this.maxHp && Math.random() < dt * (this.maxHp - this.hp) * 3) this.fx('smoke', this.center(), { count: 1 }); if (Math.random() < dt * 4) this.fx('ember', this.center().setY(this.pos.y + 0.2), { count: 1 }); }
  onStomp(player, ctx) { this.onHit({ kind: 'stomp', damage: 1, from: player }, ctx); this.bouncePlayer(14); }
  onDeath(style, hit) { this.explode(2.5, 0); this.fx('debris', this.center(), { count: 16, color: 0x4a5060 }); try { this.ctx.camera?.shake?.(0.5, 400); } catch (e) {} }
  animate() { this.rig.spin.rotation.z = Math.sin(this.t * 20) * 0.02 * (this.maxHp - this.hp); }
}
export const anvilEngine = enemy('cloud_anvil_engine', 'Anvilhead Engine', 'One of the four engine pods of the dreadnought Anvilhead (spawned by Admiral Cumulo)', [2, 1.8, 2.6],
  { tags: ['boss part', 'engine', 'target'], hidden: true, props: { hp: HP(4) } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(1.6); const g = r.inner; const pod = cylC(kit, 0.75, 0.9, 2.4, F.m('iron'), 12); pod.rotation.x = Math.PI / 2; pod.position.y = 0.8; g.add(pod); for (const z of [-0.8, 0, 0.8]) { const b = torusC(kit, 0.85, 0.08, F.m('copper'), undefined, 14); b.position.set(0, 0.8, z); g.add(b); }
    const intake = cylC(kit, 0.6, 0.6, 0.1, F.g(0xff8a2a, 0.9), 12); intake.rotation.x = Math.PI / 2; intake.position.set(0, 0.8, 1.22); g.add(intake); const stack = kit.cyl(0.18, 0.22, 0.8, F.m('stormDark'), 8); stack.position.set(0, 1.5, -0.3); g.add(stack);
    const e = F.eyes('glow'); e.scale.setScalar(0.8); e.position.set(0, 0.8, 1.3); g.add(e); return r.root; }, AnvilEngine);

class Cumulo extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.7, height: 2.4, hp: 14, speed: 3, heavy: true, stompable: true, contactDamage: 1, loot: 'goal_star', gravity: 0 }); this.isBoss = true;
    this.hp = this.maxHp = Math.round(num(this.props.hp, 14)); this.armR = this.object3D.getObjectByName('armR'); this.setState('wait'); this.ship = null; this.engines = []; this.cd = 2; this.shipCd = 3; this.sink = 0; this.phase = 'fortress'; this.called = 0; this.slash = 0;
    this.anchor = this.pos.clone(); this.anchorYaw = this.yaw; this._boot = 0;
    this.fight=new SkyFight(this);this.noBossBar=true;
    this.bossName='Admiral Cumulo';
    this.bossSubtitle='Dodge the sabre, jump the gale and leave the storm circles.';
    this.flockCd=3.9;this.flanks=0;
    const gh = this.object3D.getObjectByName('shipGhost'); if (gh) gh.visible = false;
  }
  immune() { return this.phase === 'fortress'; }
  onStomp(player, ctx) { if (this.phase === 'fortress') { this.bouncePlayer(14); this.sfx('clang'); return; } this.onHit({ kind: 'stomp', damage: 1, from: player }, ctx); this.bouncePlayer(14); }
  shipPose(dt) {
    const s = this.ship; if (!s || s.alive === false) return; const dock = num(this.props.dock, 4);
    this.sink += ((this.phase === 'fortress' ? 0 : 1) - this.sink) * Math.min(1, dt * 0.5);
    const y = this.anchor.y - DECK - dock * this.sink + Math.sin(this.t * 0.6) * 0.15 * (1 - this.sink); const tilt = 0;
    s.setPose(_v.set(this.anchor.x, y, this.anchor.z), this.anchorYaw + tilt);
    for (let i = 0; i < this.engines.length; i++) { const e = this.engines[i]; if (!e || e.dead || e.dying || e.alive === false) continue; sideOf(s, ENG[i][0], ENG[i][1], ENG[i][2], _w); e.pos.copy(_w); e.yaw = s.yaw; e.body.vel.set(0, 0, 0); }
  }
  petrels(sx,loot){
    const at=_w.set(this.pos.x+sx*4.8,this.pos.y+2.4,this.pos.z+2.8);
    this.fight.summon('cloud_storm_petrel',at,0,{flock:2,loot});
    this.sfx('whistle',{pitch:.7});
  }
  think(dt,ctx){
    const p=this.plr(),d=this.toPlayer(_v);
    this.fight.step(dt);
    if (!this.ship) {
      if ((this._boot += dt) < 0.15) { this.body.vel.set(0, 0, 0); return; }
      this.ship = spawnPart(ctx, 'cloud_anvilhead', _w.set(this.anchor.x, this.anchor.y - DECK, this.anchor.z), this.anchorYaw, {}) || false;
      if (this.ship) for (let i = 0; i < 4; i++) { const e = spawnPart(ctx, 'cloud_anvil_engine', sideOf(this.ship, ENG[i][0], ENG[i][1], ENG[i][2], _w), this.anchorYaw, { hp: num(this.props.engineHp, 4) }); this.engines.push(e); }
      this.gravity = 40; return;
    }
    this.shipPose(dt);
    const alive = this.engines.filter((e) => e && !e.dead && !e.dying && e.alive !== false).length;
    if (this.phase === 'fortress') {
      this.stopH(dt, 40); if (p) this.turnToPlayer(2, dt);
      if (p && d < 45) { if (!this._intro) { this._intro = true; toast(ctx, 'ADMIRAL CUMULO: "Behold the Anvilhead! No cadet has ever set foot on her deck!" (knock out her 4 engines)'); this.sfx('roar', { pitch: 0.6 }); }
        this.fight.report('Anvilhead Engines',alive,4,0xc87a3a,'Circle the hull and shoot the four glowing engines.');
        this.cd-=dt;
        if(this.cd<=0&&d<30){
          this.cd=2.2;
          flight(this,'cloud_spark_bolt',this.pos.clone().setY(this.pos.y+2),[0],.7);
          this.slash=.3;this.sfx('zap');
        }
        this.shipCd-=dt;
        if(this.shipCd<=0&&this.ship){
          this.shipCd=2.6;
          const sx=(p.pos.x-this.ship.pos.x)*Math.cos(this.ship.yaw)-(p.pos.z-this.ship.pos.z)*Math.sin(this.ship.yaw)>0?1:-1;
          const i=Math.floor(Math.random()*4);
          const from=sideOf(this.ship,sx*4.2,DECK-.6,-3+i*2.6,new THREE.Vector3());
          markedLob(this,'cloud_cannonball',from,null,{mark:skyMark(this,p.pos)});
          this.sfx('cannon');this.fx('smoke',from,{count:6});
        }
        // Each leader brings two real wingmates. Let one flock finish
        // its run before calling another across the engine approaches.
        this.flockCd-=dt;
        if(this.flockCd<=0&&this.called<3&&d<30&&!this.fight.crew.size){
          this.petrels(this.called%2?-1:1,'cloud_feather_coin');
          this.called++;this.flockCd=8;
        }
      }else this.fight.release();
      if (alive === 0 && this.engines.length === 4) { this.phase = 'board'; this.setState('taunt'); this.fight.release();this.noBossBar=false; toast(ctx, 'All engines down! The Anvilhead sinks and her Storm Barrier fails - BOARD HER and face the Admiral!'); this.sfx('explode', { pitch: 0.5 }); try { ctx.camera?.shake?.(0.6, 800); } catch (e) {} const bar = this.ship.object3D.getObjectByName('barrier'); if (bar) bar.visible = false; }
      return;
    }
    // ---- deck fight
    const fast = this.hp <= this.maxHp / 2 ? 1.35 : 1; this.cd -= dt;
    if(this.hp<=this.maxHp/2&&this.flanks<2){
      if(this.flanks===0){
        this.flanks=1;this.called=6;this.flockCd=2.8;
        toast(ctx,'“Squall! Petrels! To me!”');this.petrels(-1,'cloud_ration_tin');
      }else if((this.flockCd-=dt)<=0&&this.fight.crew.size<=3){
        this.flanks++;this.petrels(1,'cloud_ration_tin');
      }
    }
    if (this.state === 'taunt') { this.stopH(dt); if (this.stateT > 2) this.setState('stalk'); return; }
    if (this.state === 'stalk') { if (d > 2.4) this.chase(dt, this.speed * fast, 1, 5); else { this.stopH(dt); this.turnToPlayer(7, dt); }
      if(p&&this.cd<=0){this.setState(d<3?'cleave':(this.lightning=!this.lightning)?'thunder':'gale');this.showAlert()} }
    else if (this.state === 'cleave') { this.turnToPlayer(5, dt); if (this.stateT > 0.5 && !this._c) { this._c = true; this.slash = 0.35; this.walk(7); this.sfx('slash', { pitch: 0.8 }); this.strike(3.0, 0, 1, 2.5); this.fx('slashArc', this.center(), { color: 0x9fe8ff }); } else if (this.stateT > 0.5) this.stopH(dt, 20); if (this.stateT > 1.1) { this._c = false; this.setState('stalk'); this.cd = 1.4 / fast; } }
    else if (this.state === 'thunder') { this.stopH(dt); if (this.armR) this.armR.rotation.x = -3; if (this.stateT > 0.6 && !this._t && p) { this._t = true; this.sfx('zap', { pitch: 0.5 }); toast(ctx, '"Thunder, answer me!"'); const n = fast > 1 ? 5 : 3; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.random(); const at = i === 0 ? p.pos.clone() : new THREE.Vector3(p.pos.x + Math.cos(a) * 2.8, p.pos.y, p.pos.z + Math.sin(a) * 2.8); this.fight.thunder(at,1.6,.9+i*.15); } } if (this.stateT > 1.6) { this._t = false; this.setState('stalk'); this.cd = 2 / fast; } }
    else if(this.state==='gale'){
      this.stopH(dt);this.turnToPlayer(6,dt);
      if(this.stateT>.5&&!this._g){
        this._g=true;this.slash=.3;
        flight(this,'cloud_gale_slash',this.center().clone(),[-.45,-.15,.15,.45]);
        this.sfx('whoosh',{pitch:.5});
      }
      if(this.stateT>1){this._g=false;this.setState('stalk');this.cd=1.6/fast}
    }
  }
  onActiveChange(on){this.fight?.active(on,[this.ship,...this.engines])}
  onDeath(...args){
    this.fight.retire();super.onDeath(...args);
    toast(this.ctx,'Admiral Cumulo is defeated! The Anvilhead strikes her colours. The trade winds are free!');
  }
  animate(dt){
    if(this.slash>0)this.slash-=dt;
    const raised=this.state==='cleave'&&!this._c||this.state==='gale'&&!this._g||
      this.phase==='fortress'&&this.cd<.42;
    if(this.armR&&this.state!=='thunder'){
      this.armR.rotation.x=raised?-2.45:this.slash>0?-2.6+(.35-this.slash)*9:-.4+Math.sin(this.t*2)*.1;
    }
  }
  dispose(){
    this.fight.retire();
    // The prize can sit on deck. Retain the beaten ship as a platform.
    for(const x of [...this.engines,this.dead?null:this.ship])if(x&&x.alive!==false)this.ctx.despawn?.(x);
    super.dispose();
  }
}
export const cumulo = enemy('cloud_admiral_cumulo', 'Admiral Cumulo & the Anvilhead', 'BOSS set piece: the dreadnought ANVILHEAD appears around the Admiral (deck at his feet, 17 m long). Knock out its 4 engine pods while the Storm Barrier guards the deck, then the ship sinks low enough to board for the bridge duel', [9, 14, 18],
  { tags: ['boss', 'pirate', 'admiral', 'airship', 'set piece', 'lightning'], tier: 3, boss: true, max: 1, props: { hp: HP(14), engineHp: { type: 'number', label: 'Engine HP (each)', default: 4, min: 1, max: 20, step: 1 }, dock: { type: 'number', label: 'Sinks to board (m)', default: 4, min: 0, max: 20, step: 0.5 }, loot: LOOT('goal_star') } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(2.4); const b = humanoid(kit, F, { coat: 'navy', legs: 'canvas', eyes: 'angry' }); b.scale.setScalar(1.25); r.inner.add(b); const hd = b.getObjectByName('head');
    const bic = kit.box(1.0, 0.36, 0.3, F.m('dark')); bic.position.y = 0.3; hd.add(bic); const bt = kit.blob(0.25, F.m('dark'), undefined, 2, 0.8, 0.6); bt.position.y = 0.35; hd.add(bt); const cock = ball(kit, 0.09, F.m('gold')); cock.position.set(0, 0.48, 0.15); hd.add(cock);
    const beard = puff(kit, 0.55, 0.4, 0.3); beard.position.set(0, -0.42, 0.12); hd.add(beard); const brows = kit.box(0.42, 0.08, 0.08, F.m('cloud')); brows.position.set(0, 0.16, 0.28); hd.add(brows);
    const arm = b.getObjectByName('armR'); const s = sabre(kit, F, 1.3, true); s.position.y = -0.7; s.rotation.x = Math.PI / 2; arm.add(s);
    const sash = kit.box(0.84, 0.16, 0.54, F.m('cadet')); sash.position.y = 0.6; sash.rotation.z = 0.5; b.add(sash); const med = ball(kit, 0.07, F.m('gold')); med.position.set(-0.2, 1.0, 0.27); b.add(med);
    // editor-only ghost of the ship around him (the play-mode ship is the separate Anvilhead entity)
    if (!part?._play) { const gh = kit.group(); gh.name = 'shipGhost'; gh.userData.editorOnly = true; const hull = kit.box(7, 0.06, 15, kit.mat(0x5a6678, { transparent: true, opacity: 0.35 })); hull.position.set(0, 0.01, 0.5); hull.castShadow = false; hull.receiveShadow = false; gh.add(hull); for (const [x, y, z] of ENG) { const e = kit.box(1.6, 1.6, 2.4, kit.mat(0xc87a3a, { transparent: true, opacity: 0.35 })); e.position.set(x, y - DECK, z); e.castShadow = false; gh.add(e); } r.root.add(gh); }
    return r.root; }, Cumulo);

export const BOSSES = [squall, cumulo, anvilhead, anvilEngine];
