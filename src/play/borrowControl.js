// The AI is asleep for the whole turn. Drive its existing body in the same
// local gravity frame as any other actor. All timers here are simulation time.
import {Vector3 as V} from 'three';
import {Actor} from './Actor.js';
import {attacks,movements} from './borrowTechniques.js';
import {species} from './borrowSpecies.js';
import {forms,roster} from './borrowForms.js';
import {samplePose} from './borrowPose.js';
import {performMove} from './borrowMoves.js';
import {sweep,parry,fire,hostSight} from './borrowCombat.js';
import {eye} from './firstPerson.js';

const basic={
 walker:['bump','walk'],ram:['ram','walk'],shell:['roll','shell'],spike:['spines','walk'],
 turret:['seeds','root'],spring:['quake','spring'],flit:['swoop','fly'],ghost:['blink','hover'],
 bomb:['burst','waddle'],fish:['lunge','swim'],burrow:['dig','creep'],spin:['spin','walk'],
 snow:['snow','roll'],jelly:['shock','hover'],puff:['puff','swim'],totem:['scatter','walk'],
 cloud:['seedsDown','fly'],ranger:['disc','walk'],mimic:['ambush','hop'],magnet:['magnet','walk'],
 knight:['lance','guard'],crab:['snip','sidle'],golem:['slam','heavy'],caster:['stones','walk'],
 hopper:['pounce','hop'],drone:['twins','fly']
};
const clamp=(n,lo,hi,d=1)=>Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):d;
const tints={fire:0xff6547,ice:0x94e2ff,electric:0x83e6ff,water:0x4fbfff};
const runes=['borrow_ember','borrow_disc','borrow_star'];
const cycleNames=['Cinder','Rebound','Seeker'];
const sightTypes=new Set(['watch_nest','watch_rack','watch_beacon']);
export function prepareControl(h,e){
 const {type,props:t={}}=e.part,auth=t.$borrow||{};
 // An explicit classic form, even the default family of this species, is a
 // promise to preserve its old speed and jump. "By species" uses the richer kit.
 const auto=!Object.hasOwn(forms,t.$form)&&roster.get(type)===h.key&&species.get(type);
 const [skill,mode]=auto?[auto.attack,auto.movement]:basic[h.key];
 h.skill=skill;h.mode=mode;
 h.attack=attacks[skill];h.native=auto?h.attack.name:null;
 h.nativeAction=false;
 h.lookout=auto&&sightTypes.has(type);
 if(auto&&type==='cw_huffkin'){
  const effect={
   wind:{name:'Gust jet',power:0,force:23,lift:9},
   water:{name:'Water jet',power:0,force:17,element:'water'},
   frost:{name:'Frost jet',element:'ice',stun:.8},
   fire:{name:'Flame jet',kind:'fire',element:'fire'}
  }[e.el];
  h.attack={...attacks.jet,...effect,range:e.L,cone:0,beam:.35,duration:e.on};
  h.native=h.attack.name;
 }else if(!auto&&h.key==='golem')h.attack={...h.attack,name:'Ice slam',element:'ice',stun:.6};
 const [speed,jump]=movements[mode];
 h.pace=clamp(auth.pace,.25,2);h.power=clamp(auth.power,.25,4);h.reach=clamp(auth.reach,.25,3);
 h.recovery=clamp(auth.recovery,.25,3);
 h.speed=h.pace*(auto?speed:forms[h.key][1]);
 h.jump=auto||typeof jump==='string'?jump:forms[h.key][2];
 h.baseCool=(auto?h.attack.cool:forms[h.key][3])*h.recovery;
 if(h.attack.beam)h.baseCool=e.on+e.off*h.recovery;
 if(h.lookout)h.baseCool*=clamp(t.rest,.3,10,1.8)/1.8;
 h.tint=tints[h.attack.element]||(h.attack.type==='shot'?0xffcd53:h.attack.guard?0x7cedb4:0xff9f55);
 h.focusTime=clamp(t.focus,.4,6,1.35);
 h.locked=false;h.entryCrouch=true;h.queuedJump=false;h.stride=0;h.entryTime=h.w.ctx.time;
 h.airLock=0;h.bracing=h.climbing=h.low=h.stuck=h.quake=false;
 h.jet=h.puff=h.guard=h.reflect=h.stun=h.wind=h.rush=h.focus=h.cool=h.tether=h.index=h.buffer=h.tap=0;
 h.shotAt=h.contactAt=h.startedAt=h.finishedAt=h.defendAt=h.dustAt=-1;
 h.hit=new Set();h.heading=new V();h.size=1;
 h.radius=e.body.radius;h.height=e.body.height;
 h.mole=type==='enemy_mole';
 h.tall=h.mole?.95*e.sc:h.height;
 h.restoreIgnore=e.body.ignore;
 h.ball=type==='fern_cw_dung_beetle'&&e.ball?.ctrl===e?e.ball:null;
 if(h.ball){
  // A linked boulder is not a second enemy during this turn.
  const old=h.restoreIgnore;
  e.body.ignore=new Set([...(old instanceof Set?old:old?[old]:[]),h.ball]);
  h.ball.v=0;
 }
 if(h.mole)h.low=e.body.height<h.tall-.001;
 if(auth.signature===false){h.sequence=null;h.moveName=h.description=''}
 if(!h.speed&&h.sequence){
  h.phrases=h.phrases.map((word,j)=>({D:'Thrust',K:'Repel',V:'Updraft',Z:'Veil'})[h.sequence[j]]||word);
  h.description=h.phrases.join(' → ');
 }
 h.controls=[h.speed?'Move':'Turn',jump>0?'Jump':jump==='fly'||jump==='swim'||jump==='rope'?'Jump / crouch • Rise / dive':
   jump==='climb'?'Jump • Climb wall':mode==='guard'||mode==='shell'?'Crouch • Guard':'',
   'Attack • '+h.attack.name,'Interact • Hop out'].filter(Boolean).join('     ');
}

export function restoreControl(h,e){
 e.body.radius=h.radius;e.body.height=h.height;e.body.ignore=h.restoreIgnore;
 if(h.ball){
  h.ball._borrowGrace=h.w.ctx.time+1.2;
  h.ball._borrowReturn={start:h.w.ctx.time,from:h.ball.pos.clone(),elapsed:0,driven:true};
  h.ball.v=0;h.ball=null;
 }
 if(h.lookout&&e.light)e.light.material.emissive.setHex(0);
}

function room(h,r,height){
 const e=h.host;
 return (h.w.ctx.world.collision||h.w.col).canStand(e.pos,r,height,{ignore:e});
}

function swell(h,size){
 const e=h.host,r=h.radius*size,height=h.tall*size;
 if(size<=h.size||room(h,r,height)){
  h.size=size;e.body.radius=r;e.body.height=height;
 }
}
function sink(h){
 const e=h.host;
 h.low=true;e.body.height=h.tall*.31;
}
function rise(h){
 if(!h.low)return true;
 if(!room(h,h.radius,h.tall)){h.stuck=true;return false}
 h.low=h.stuck=false;h.host.body.height=h.tall;return true;
}

function setWatch(h,dt,fp){
 const e=h.host,c=h.w.ctx,t=e.part.props||{};
 if(!e.ray)return;
 e.ray.visible=false;
 e.head.scale.z=1-.22*Math.min(1,h.anim/.23);e.head.rotation.x=fp?.pitch||0;
 if(!h.lookout)return;
 const on=!!t.disable&&!!c.signals.get(t.disable);
 e.sleep=on?t.linger??0:Math.max(0,(e.sleep||0)-dt);
 h.locked=on||e.sleep>0;
 if(h.locked)h.focus=0;
 e.light.material.color.setHex(h.locked?0x768aa2:h.focus>=1?0xff5141:h.cool?0x52d3bd:0xffc645);
 e.light.material.emissive.setHex(h.focus>=1?0xe5330e:h.focus?0x9b6118:0);
}

function focus(h,dt,fp,aim){
 h.focus=h.focus+dt/h.focusTime;
 if(h.focus>1-1e-9)h.focus=1;
 const e=h.host,c=h.w.ctx,t=e.part.props||{};
 if(!e.ray)return;
 const muzzle=e.pos.clone();muzzle.y+=fp?eye(e):e.sc;
 const ray=aim.clone();
 if(fp)ray.multiplyScalar(Math.cos(fp.pitch)).setY(-Math.sin(fp.pitch));
 const range=clamp(t.range,3,80,28)*h.reach,wall=c.world.raycast(muzzle,ray,range,undefined,{ignore:e});
 e.ray.visible=true;e.ray.scale.y=(wall?.dist??range)/e.sc;e.ray.position.z=e.ray.scale.y*.5;
 e.ray.material.color.setHex(h.focus>=1?0xff5141:0xffbe49);
}

function impact(h,aim){
 const e=h.host,c=h.w.ctx,a=h.attack;
 sweep(h,aim,a,h.hit);
 const pos=e.pos.clone();pos.y+=a.type==='landing'?.08:e.body.height*.38;
 c.particles?.burst?.('ring',pos,{size:a.range*h.reach,color:h.tint});
 c.particles?.burst?.(a.element==='fire'?'fire':'spark',pos,{count:7,size:.23,color:h.tint});
 if(a.type==='landing'||a.kind==='pound'){
  c.audio?.play?.('pound',{pos:e.pos,volume:.7});
  c.camera?.shake?.(.14,125);h.anim=.22;
 }
}

function execute(h,aim){
 const e=h.host,b=e.body,v=b.vel,c=h.w.ctx,a=h.attack,t=e.part.props||{};
 h.anim=.23;h.hit.clear();h.finishedAt=c.time;
 h.nativeAction=!!(h.native&&e.onBorrowAttack);
 if(h.lookout&&t.output)c.signals.pulse(t.output);
 h.guard=a.guard||0;h.reflect=a.reflect||0;
 if(a.puff)h.puff=a.puff;
 if(a.beam)h.jet=a.duration;
 if(a.jump&&(b.grounded||a.swimJump&&b.water))v.y=a.jump;
 if(a.type==='landing'){
  h.quake=true;
  if(!b.grounded)v.y=-23;
 }else if(a.type==='rush'){
  h.rush=a.time;h.heading.copy(aim);
  if(a.dig)sink(h);
 }else if(a.type==='shot'){
  let id=a.id;
  if(a.scope&&h.focus>=1)id='borrow_lance';
  if(a.cycle){id=runes[h.index];h.index=(h.index+1)%runes.length}
  const opts={...a};
  if(a.element||a.kind)opts.hit={...(a.element?{element:a.element}:{}),...(a.kind?{kind:a.kind}:{})};
  if(h.lookout){
   opts.range=clamp(t.range,3,80,28)*h.reach;
   opts.damage=clamp(t.damage,1,5);opts.velocity=clamp(t.velocity,.3,2);
  }
  fire(h,a.count,a.step,id,a.pitch??0,opts);
 }else{
  impact(h,aim);
  if(h.skill==='burst'){
   c.audio?.play?.('explode',{pos:e.pos});
   c.particles?.burst?.('fire',e.pos,{count:20,speed:6});
   h.leave(true,'burst');e.die?.('poof');return;
  }
 }
 h.focus=0;
 c.audio?.play?.(a.type==='shot'?'switch':a.type==='rush'?'whoosh':'spin',{pos:e.pos,volume:.58});
}
function primary(h,dt,i,aim,fp){
 const a=h.attack;
 if(h.jet){
  h.jet=Math.max(0,h.jet-dt);
  sweep(h,aim,a,h.hit);
  return;
 }
 if(h.wind){
  h.wind=Math.max(0,h.wind-dt);
  if(!h.wind)execute(h,aim);
  return;
 }
 if(h.cool||h.rush||h.quake||h.stun||h.locked||h.stuck)return;
 if(a.scope&&i.attack?.held){focus(h,dt,fp,aim);return}
 if(!i.attack?.held&&!h.tap&&!h.focus)return;
 h.cool=h.baseCool;h.startedAt=h.w.ctx.time;h.tap=0;
 if(a.wind){
  h.wind=a.wind;
  h.w.ctx.audio?.play?.('blip',{pos:h.host.pos,pitch:.8});
 }else execute(h,aim);
}

function drive(h,dt,i,aim,fp){
 const e=h.host,b=e.body,v=b.vel,m=h.mode,c=h.w.ctx,wish=c.player._wish(i);
 const diving=!h.entryCrouch&&i.crouch?.held;
 const jumped=h.queuedJump||i.jump?.pressed;
 h.queuedJump=false;
 const lift=(i.jump?.held?1:0)-(diving?1:0);
 h.climbing=false;
 if(!i.crouch?.held)h.entryCrouch=false;
 if(!h.rush||h.attack.dig||h.attack.spin&&h.attack.speed===0){
  if(fp)e.yaw=fp.yaw;
  else if(wish.mag)e.yaw=Math.atan2(wish.x,wish.z);
 }
 aim.set(Math.sin(e.yaw),0,Math.cos(e.yaw));
 if(h.airLock>0){h.airLock=Math.max(0,h.airLock-dt);return false}
 const block=diving&&(m==='guard'||m==='shell')&&!h.wind&&!h.rush&&!h.stun&&h.stage<0&&!i.attack?.held&&!h.tap;
 if(block&&!h.bracing&&c.time-h.defendAt>.68){
  h.defendAt=c.time;h.guard=.4;h.reflect=m==='guard'?.2:0;
 }
 h.bracing=!!block;
 const pace=h.speed*(h.stun?0:h.stuck?.54:h.bracing?.18:h.wind?.22:1);
 const traction=m==='skate'?4.6:m==='heavy'||m==='tread'||m==='roll'?8.4:m==='jet'?11:0;
 const turn=traction?1-Math.exp(-dt*traction):1;
 v.x+=(wish.x*pace*wish.mag-v.x)*turn;
 v.z+=(wish.z*pace*wish.mag-v.z)*turn;
 const swim=h.jump==='swim'&&!!b.water;
 const canLift=h.jump==='fly'||swim||h.jump==='rope';
 if(!h.quake){
  if(canLift){
   if(h.attack.swimJump&&h.rush&&v.y>0)v.y=Math.max(0,v.y-27*dt);
   else v.y=lift*(m==='jet'?7:5)*h.pace;
   if(swim&&b.water.flow){
    const f=b.water.flow;
    v.x+=f.x??f[0]??0;v.y+=f.y??f[1]??0;v.z+=f.z??f[2]??0;
   }
   if(h.jump==='rope'){
    const leash=clamp(e.H||e.props?.height,1,24,5);
    v.y=clamp(v.y,(-leash-h.tether)/dt,(leash-h.tether)/dt,0);
   }
  }else if(h.jump==='fixed')v.y=0;
  else if(h.jump==='swim'){
   v.x*=.36;v.z*=.36;
   if(b.grounded&&jumped)v.y=6;
  }else if(h.jump==='climb'&&lift>0&&wish.mag){
   const col=c.world.collision||h.w.col;
   if(b.wallNormal||col.sweepBody(b,wish.x,wish.z,.08,{ignore:e})){
    h.climbing=true;v.y=4.4*h.pace;
   }
  }else if(h.jump>0&&jumped&&b.grounded&&!h.stun)v.y=h.jump;
 }
 return canLift&&!h.quake||h.jump==='fixed'||h.climbing;
}

function rush(h,aim,dt,i){
 const a=h.attack,b=h.host.body,v=b.vel;
 const elapsed=a.time-h.rush;
 if(a.dig){
  if(elapsed>.2&&!i.attack?.held)h.rush=dt;
  if(h.w.ctx.time-h.dustAt>.09){
   h.dustAt=h.w.ctx.time;h.w.ctx.particles?.burst?.('dust',h.host.pos,{count:3,size:.2});
  }
  h.heading.copy(aim);
 }
 if(a.grow)swell(h,1+a.grow*elapsed/a.time);
 if(a.speed){
  const speed=(a.speed+elapsed*(a.accel||0))*h.pace;
  v.x=h.heading.x*speed;v.z=h.heading.z*speed;
 }
 if(a.dive)v.y=a.dive;
 if(a.phase||a.dig)h.guard=Math.max(.06,h.guard);
}
function endRush(h,dt){
 const a=h.attack,n=h.host.body.wallNormal,dir=h.heading;
 if(!a.dig){
  const count=sweep(h,dir,a,h.hit);
  if(a.one&&count)h.rush=0;
 }
 if(n&&dir.dot(n)<-.04&&!a.dig&&!a.spin){
  if(a.wall==='bank'){
   dir.reflect(n).setY(0).normalize();h.host.yaw=Math.atan2(dir.x,dir.z);
   h.hit.clear();
   h.w.ctx.audio?.play?.('bounce',{pos:h.host.pos});
  }else{
   h.rush=0;
   if(a.wall==='stun')h.stun=.32;
   if(a.wall==='break')impact(h,dir);
  }
 }
 h.rush=Math.max(0,h.rush-dt);
 if(!h.rush){
  if(a.dig&&rise(h))emerge(h,dir);
  if(a.grow)swell(h,1);
 }
}
function emerge(h,aim){
 impact(h,aim);h.anim=.23;
 if(h.attack.finish)fire(h,3,.32,h.attack.finish,.06);
}

function rollBall(h,aim,dt){
 const ball=h.ball,e=h.host,c=h.w.ctx;
 if(!ball||ball.dead||ball.dying||ball.alive===false)return;
 // Localise both linked centres, even when the orbit turns between steps.
 h.w.gravity?.inFrame?.space.localize?.(ball);
 const goal=e.pos.clone().addScaledVector(aim,ball.R+e.body.radius+.1);
 const motion=goal.sub(ball.pos);motion.y=0;
 const distance=Math.min(motion.length(),dt*18);
 if(distance<.001){ball.v=0;return}
 motion.normalize();
 const col=c.world.collision||h.w.col;
 const hit=col.sweepBody(ball.body,motion.x,motion.z,distance,{ignore:ball});
 const d=hit?Math.max(0,hit.dist-.01):distance;
 const x=ball.pos.x+motion.x*d,z=ball.pos.z+motion.z*d;
 const ground=col.groundAt(x,z,e.pos.y+.8,2.2,{ignore:ball});
 ball.drive(x,ground?.y??e.pos.y,z,dt,d/dt);
}

export function stepControl(h,dt){
 const e=h.host,w=h.w,c=w.ctx,i=w.input,p=w.player,b=e.body,v=b.vel,a=h.attack;
 for(const k of ['cool','stun','guard','reflect','tap'])h[k]=h[k]<=dt+1e-9?0:h[k]-dt;
 if(i.attack?.pressed)h.tap=.12;
 e.invuln=Math.max(0,(e.invuln||0)-dt);e._flashStep?.(dt);
 const aim=h.aim||=new V(),fp=hostSight(h);
 const fly=drive(h,dt,i,aim,fp);
 if(e.ray&&sightTypes.has(e.part.type))setWatch(h,dt,fp);
 if(h.low&&!h.rush){
  const impact=h.stuck;
  if(rise(h)&&impact)emerge(h,aim);
 }
 const volley=(...args)=>fire(h,...args);
 const special=performMove(h,dt,i,aim,volley,fly);
 if(special)h.focus=0;
 else primary(h,dt,i,aim,fp);
 if(!h.host)return;
 if(h.rush)rush(h,aim,dt,i);
 if(h.puff){
  h.puff=Math.max(0,h.puff-dt);
  swell(h,1+.58*Math.sin(Math.PI*Math.sqrt(h.puff/a.puff)));
 }
 if(h.guard||h.reflect){
  e.invuln=Math.max(e.invuln,.075);p.iframes=Math.max(p.iframes||0,.075);
  if(h.reflect)parry(h,aim);
 }
 // A fixed sentry can turn and fire its sequence. Only a deliberate
 // launch attack can move its base. A hanging trap can reel in or drop.
 if(!h.speed&&!h.rush){v.x=v.z=0;if(h.jump==='fixed'||h.jump===0)v.y=Math.min(0,v.y)}
 const g=e.gravity,lastY=e.pos.y;
 try{
  e.gravity=fly&&!h.quake?0:g||40;
  Actor.prototype.physicsStep.call(e,dt,c);
 }finally{e.gravity=g}
 if(h.jump==='rope')h.tether+=e.pos.y-lastY;
 if(h.rush)endRush(h,dt);
 if(h.quake&&b.grounded&&v.y<=0){impact(h,aim);h.quake=false}
 if(h.ball)rollBall(h,aim,dt);
 samplePose(h,dt);
}
export function primaryName(h){
 if(h.native&&h.host?.borrowAttackName)return h.host.borrowAttackName;
 if(h.attack.cycle)return cycleNames[h.index];
 if(h.attack.scope)return h.focus>=1?'Release • Pierce':h.focus?'Release • Shoot':'Hold • Sight';
 if(h.attack.dig)return h.rush?'Release • Rise':'Hold • Dig';
 return h.attack.name;
}
