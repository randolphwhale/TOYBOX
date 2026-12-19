import {prepareMove,resetMove,performMove,poseBorrowed} from './borrowMoves.js';
import {roster} from './borrowForms.js';
import {Vector3,Mesh,MeshBasicMaterial,TorusGeometry} from 'three';
import {Actor} from './Actor.js';
const V=Vector3;
export const lookoutAbilities={watch_nest:'Hold to sight • Release to pierce',watch_rack:'Fan barrage',watch_beacon:'Alarm pulse'};
export const forms={
 walker:['Shoulder bump',5,0,.58],ram:['Charge',5,0,1.1],shell:['Shell roll',4,0,1.25],spike:['Needle burst',4,0,1],
 turret:['Seed volley',0,0,.7],spring:['Landing quake',5,18,.65],flit:['Swoop',6,-1,.9],ghost:['Blink dash',5,-1,.8],
 bomb:['Detonate',4,0,1],fish:['Snap',5,-2,.5],burrow:['Tunnel rush',5,0,1],spin:['Whirlwind',5,0,1],
 snow:['Snow roll',4,0,1.6],jelly:['Electric pulse',4,-1,1.3],puff:['Spine fan',3,-2,1],totem:['Scatter',3,0,.9],
 cloud:['Rain sparks',5,-1,1],ranger:['Rebound discs',5,0,.9],mimic:['Ambush',4,12,1],magnet:['Pull foes',4,0,1],
 knight:['Lance thrust',4,0,.55],crab:['Pincer clap',6,0,.5],golem:['Ice slam',3,0,1.2],caster:['Arc shot',4,0,.52],
 hopper:['Leaping strike',5,14,.8],drone:['Air volley',5,-1,.62]
};
export function formFor(e){
 if(!e.isEnemy||!e.body?.vel||e.isBoss||e.isPal||e.isProjectile||e.mountable||e.friendly||e._deckFrame||e.isProp)return;
 const t=e.part?.type||'',o=e.part?.props?.$form;
 if(o==='off'||/boss|giant_core|_miniboss/.test(t))return;
 if(Object.hasOwn(forms,o))return o;
 return roster.get(t)||(e.flying?'flit':'walker');
}
const live=e=>e&&e.alive!==false&&!e.dead&&!e.dying&&!e.inactive;
export class Possession{
 constructor(w){this.w=w;this.lock=0}
 step(dt){
  const w=this.w,p=w.player,i=w.input,c=w.ctx;
  if(!p)return;
  this.lock=Math.max(0,this.lock-dt);
  if(this.host){
   const e=this.host;
   if(!live(e)||p.dead||!p.isHeldBy('borrow')||p.mounted||c.cutscene||c.battle?.active||i.action?.pressed&&this.lock<=0){
    if(i.action?.pressed)i.action.pressed=false;
    this.leave(!p.dead);return
   }
   return;
  }
  if(this.lock||p.dead||p.held||p._holds?.size||p.mounted||p.climb||c.cutscene||c.battle?.active||!i.crouch?.held||!i.action?.pressed)return;
  let best=Infinity,target;
  for(const e of w._combatCandidates){
   if(!live(e)||!formFor(e)||e._act===2||e.carriedBy||e.object3D?.visible===false)continue;
   const d=e.pos.distanceTo(p.pos)-(e.body.radius||.4);
   if(d>5||d>=best||e._static)continue;
   const from=p.pos.clone().addScaledVector(new V(0,.75,0).applyQuaternion(p.gravityFrame?.q||p.object3D.quaternion),1);
   const dir=new V(0,(e.body.height||1)*.5,0);if(e.gravityFrame)dir.applyQuaternion(e.gravityFrame.q);
   dir.add(e.pos).sub(from);const len=dir.length();
   const hit=w.col.raycast(from,dir.normalize(),len,undefined,{ignore:e});
   if(hit&&hit.dist<len-.05)continue;
   best=d;target=e;
  }
  if(!target){w.game.toast?.('Move within 5 m of a visible foe');return}
  i.action.pressed=false;
  this.host=target;this.key=formFor(target);this.quake=false;this.cool=this.rush=0;this.lock=.26;this.hit=new Set();
  prepareMove(this,target);
  const [name,speed,jump]=forms[this.key];
  this.focus=0;
  this.native=roster.get(target.part.type)===this.key?lookoutAbilities[target.part.type]:null;
  this.controls=[speed?'Move':'Turn',jump>0?'Jump':jump<0?'Jump / crouch • Rise / dive':'', 'Attack • '+(this.native||name),'Interact • Hop out'].filter(Boolean).join('     ');
  this.name=c.registry.getDef(target.part.type)?.label||'Visitor';
  const sight=target.object3D.getObjectByName('ray');if(sight&&target.part.type.startsWith('watch_')){sight.visible=false;target.lock=0;target.dir=null}
  target._borrowed=true;target._act=0;
  p.hold('borrow',{pos:target.pos});p.iframes=Math.max(.32,p.iframes||0);
  const ring=this.ring=new Mesh(new TorusGeometry(Math.max(.36,target.body.radius*.8),.045,6,32),new MeshBasicMaterial({color:0xffdc50}));
  c.root.add(ring);
  c.audio?.play?.('switch');c.events?.emit?.('possessed',{entity:target,type:target.part.type});
 }
 follow(){
  const e=this.host;if(!e)return;
  const p=this.w.player;
  if(!live(e)||p.dead){this.leave(!p.dead);return}
  p.pos.copy(e.pos);p.yaw=e.yaw;
  const n=new V(0,1,0);if(e.gravityFrame)n.applyQuaternion(e.gravityFrame.q);
  this.ring.position.copy(e.pos).addScaledVector(n,e.body.height+.23+.06*Math.sin(this.w.ctx.time*5));
  this.ring.quaternion.setFromUnitVectors(new V(0,0,1),n);
  this.ring.scale.setScalar(1+.4*Math.max(0,this.cool/forms[this.key][3]-.68)*3);
  this.ring.material.color.setHex(this.cool>0?0xff865b:0xffdc50);
 }
 leave(hop){
  const e=this.host;if(!e)return;
  const p=this.w.player;
  this.host=null;this.lock=.38;e._borrowed=false;
  if(this.native&&e.ray){
   e.ray.visible=false;e.lock=0;e.dir=null;e.cool=.65;
   e.head.rotation.x=0;
   if(e.flight)e.home.copy(e.pos);
  }
  resetMove(this,e);
  this.ring.removeFromParent();this.ring.geometry.dispose();this.ring.material.dispose();
  p.release('borrow');
  if(hop){
   p.iframes=Math.max(.8,p.iframes||0);
   const n=new V(0,1,0);if(p.gravityFrame&&!this.w.gravity?.inFrame)n.applyQuaternion(p.gravityFrame.q);
   p.vel.copy(n).multiplyScalar(12);p.grounded=false;p.controlLock=Math.max(p.controlLock||0,.1);
  }
 }
 pose(e,o){poseBorrowed(this,e,o)}
 card(){
  if(!this.sequence)return this.name+'\n'+this.controls;
  const cooldown=this.charge>0?'  ·  '+Math.ceil(this.charge)+'s':'';
  return this.name+'   •   Aim → '+this.moveName+cooldown+'\n'+this.description+'\n'+this.controls;
 }
 move(dt){
  const e=this.host,w=this.w,i=w.input,p=w.player,c=w.ctx,k=this.key,b=e.body,v=b.vel;
  const [label,speed,jump,cool]=forms[k],wish=p._wish(i);
  this.cool=Math.max(0,this.cool-dt);this.rush=Math.max(0,this.rush-dt);
  e.invuln=Math.max(0,(e.invuln||0)-dt);e._flashStep?.(dt);
  if(wish.mag&&!this.rush)e.yaw=Math.atan2(wish.x,wish.z);
  const aim=new V(Math.sin(e.yaw),0,Math.cos(e.yaw));
  const fly=jump===-1||jump===-2&&b.water;
  if(fly)v.y=5*((i.jump?.held?1:0)-(i.crouch?.held?1:0));
  else if(jump>0&&i.jump?.pressed&&b.grounded)v.y=jump;
  v.x=wish.x*speed*wish.mag;v.z=wish.z*speed*wish.mag;
  const fire=(count,step,id='borrow_seed',pitch=.04)=>{
   for(let j=0;j<count;j++){
    const a=e.yaw+step*(j-(count-1)*.5),dir=new V(Math.sin(a),pitch,Math.cos(a)).normalize();
    const from=e.pos.clone().addScaledVector(dir,b.radius*.72);from.y+=b.height*.62;
    const shot=c.combat.fire(id,{owner:p,from,dir,aimed:true});if(shot)shot.spawner=e;
   }
  };
  const strike=(range,damage,arc=-1,pull=false)=>{
   const center=e.pos.clone();center.y+=b.height*.5;
   for(const t of c.world.entitiesInRadius(center,range+b.radius,a=>a!==e&&a.isEnemy&&!a.friendly&&live(a))){
    if(this.hit.has(t))continue;
    const d=t.pos.clone().sub(e.pos);d.y=0;d.normalize();if(d.dot(aim)<arc)continue;
    this.hit.add(t);
    if(pull&&t.body&&!t.isBoss)t.body.vel.copy(d).multiplyScalar(-13);
    t.onHit?.({kind:k==='bomb'?'explosion':k==='shell'?'shell':'spin',damage,knock:pull?0:8,from:p,dir:d,element:k==='jelly'?'electric':k==='golem'?'ice':undefined},c);
   }
  };
  const special=performMove(this,dt,i,aim,fire,fly);
  if(this.native){
   const t=e.part.props||{},id=e.part.type;
   e.ray.visible=false;
   e.head.scale.z=1-.22*Math.min(1,this.anim/.23);
   e.head.rotation.x=0;
   if(special)this.focus=0;
   if(!special&&!this.cool){
    if(id==='watch_nest'){
     if(i.attack?.held){
      this.focus=Math.min(1,this.focus+dt/(t.focus||1.35));
      const muzzle=e.pos.clone();muzzle.y+=e.sc;
      const range=t.range||28,wall=c.world.raycast(muzzle,aim,range,undefined,{ignore:e});
      e.ray.visible=true;e.ray.scale.y=(wall?.dist??range)/e.sc;e.ray.position.z=e.ray.scale.y*.5;
      e.ray.material.color.setHex(this.focus>=1?0xff5141:0xffbe49);
     }else if(this.focus||i.attack?.pressed){
      fire(1,0,this.focus>=1?'borrow_lance':'watch_tracer',0);this.cool=.62;this.focus=0;
     }
    }else if(i.attack?.held||i.attack?.pressed){
     if(id==='watch_rack'){fire(3,.24,'watch_pea',0);this.cool=.62}
     else {this.hit.clear();strike(4.5,1);this.cool=1.35}
    }
    if(this.cool){
     this.anim=.23;if(t.output)c.signals.pulse(t.output);
     c.audio?.play?.('switch');
    }
   }
  }
  if(!this.native&&!special&&!this.cool&&(i.attack?.pressed||i.attack?.held)){
   this.anim=.23;this.cool=cool;this.hit.clear();
   c.audio?.play?.('spin');
   switch(k){
    case 'turret':fire(3,.16);break;
    case 'puff':fire(7,.33);break;
    case 'spike':fire(10,Math.PI/5);break;
    case 'totem':fire(5,.2,'borrow_arc',.26);break;
    case 'ranger':fire(2,.18,'borrow_disc');break;
    case 'caster':fire(1,0,'borrow_arc',.19);break;
    case 'drone':fire(2,.09,'borrow_seed',-.21);break;
    case 'cloud':fire(5,.24,'borrow_arc',-.72);break;
    case 'magnet':strike(6,1,-1,true);break;
    case 'bomb':strike(4,4);this.leave(true);e.die?.('poof');return;
    case 'spring':v.y=b.grounded?16:-22;this.quake=true;break;
    case 'jelly':strike(3,2);break;
    case 'golem':strike(3.5,3,.1);break;
    case 'spin':this.rush=.5;break;
    case 'fish':strike(1.5,2,.2);break;
    case 'crab':strike(2,2,0);break;
    default:this.rush=({shell:.9,snow:1.15,ram:.52,ghost:.16,burrow:.46,knight:.2,walker:.18})[k]||.3;
     if(k==='flit')v.y=-8;if(b.grounded&&(k==='hopper'||k==='mimic'))v.y=10;
   }
  }
  if(this.rush){
   if(k!=='spin'){const f=k==='ghost'?24:k==='walker'?8:14;v.x=aim.x*f;v.z=aim.z*f}
   if(k==='flit')v.y=-8;
   if(k==='snow'){
    const speed=9+(1.15-this.rush)*8;v.x=aim.x*speed;v.z=aim.z*speed;
   }
   if(k==='burrow')e.invuln=.1;
   strike(k==='spin'?2.5:k==='knight'?2:.85,k==='walker'?1:2);
  }
  const g=e.gravity;
  try{e.gravity=fly?0:g||40;Actor.prototype.physicsStep.call(e,dt,c)}finally{e.gravity=g}
  if(this.quake&&b.grounded&&v.y<=0){strike(3,3);this.quake=false}
 }
}
