// Geometry controls for wallHit before and after physics. Each actor chooses
// its own moves. The authored wall is the only difference within a pair.
import {engine,makeWorld,seedRandom,stubInput,setInput} from '../lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const tid=v=>Number(v.toFixed(3));
const args=process.argv.slice(2);
const types=['gloom_headless_coachman','boss_core','enemy_walker','fern_grumblejaw','realm_ser_cinder'];
const surfaces=['flat','moon','column'];
let count=0,errors=0;
function level(type,shape,wall){
 const parts=[];
 function part(type,id,pos,props={},scale=[1,1,1],yaw=0){
  parts.push({type,id,pos,props,scale,yaw,rot:0});
 }
 const flat=shape==='flat',walker=type==='enemy_walker';
 const place=z=>[flat?0:Math.sqrt(256-z*z),0,z];
 part('start','hero',place(walker?-6:0));
 if(flat)part('block','ground',[0,-1,0],{},[86,1,86]);
 else if(shape==='moon')part('gravity_planet','ground',[0,-16,0],{enemies:true},[2,2,2]);
 else part('cylinder','ground',[0,-16,0],{wrapGravity:true,wrapEnemies:true},[16,16,16]);
 const props=type==='boss_core'?{pattern:'chase',modules:'charge_lane'}:walker?{chase:false,patrol:0,speed:3}:{};
 part(type,'attacker',place(walker?0:type==='realm_ser_cinder'?11:6.6),props,[1,1,1],walker?0:180);
 if(wall)part('block','wall',flat?[0,0,walker?3.5:-3.5]:[16,-4,walker?3.5:-3.5],{},[10,8,.8]);
 return {name:'Charge lane',version:1,parts,settings:{killY:-80},ext:{view:{preset:'first',injury:true,recovery:2}}};
}
for(const type of types)for(const shape of surfaces)for(const wall of [false,true]){
 if(args.length&&!args.some(k=>type.includes(k)||shape===k))continue;
 count++;
 const restore=seedRandom(45);
 let w;
 try{
  w=await makeWorld(level(type,shape,wall));
  const i=stubInput();setInput(w,i);
  const e=w.entities.find(v=>v.id==='attacker');
  const walker=type==='enemy_walker',states=new Set(),hits=[];
  let at,frame=0,length=0,first,source,wallTouch=false;
  let ledge;
  const probe=e.ledgeAhead;
  e.ledgeAhead=function(dist=.8){
   const yes=probe.call(this,dist);
   if(yes&&!ledge&&moving()){
    const o=this.gravityFrame?.orbit;
    ledge={frame,reach:tid(this.body.radius+dist),radius:o&&tid(o.r),field:o?.field?.part.type,ground:this.body.groundCollider?.owner?.part.type};
   }
   return yes;
  };
  const actual=e.wallHit;
  e.wallHit=function(...args){
   const r=actual.apply(this,args);
   if(r&&at!=null){
    const col=this.body.wallCollider;
    const id=col?.original?.owner?.id||col?.owner?.id;
    hits.push(frame);source??=id;
    if(id==='wall')wallTouch=true;
   }
   return r;
  };
  const moving=()=>walker?e.state==='patrol'&&e.turnT<=0:e.state==='charge'||!!e.charge;
  for(;frame<1800;frame++){
   states.add(e.state);
   if(w.player.dead)break;
   if(at==null&&moving())at=frame;
   if(at!=null&&!walker){
    // Step sideways after the charge has been committed, preserving
    // the attacker's own steering and velocity.
    i.move.x=frame-at<28?.9:0;
    i.jump.pressed=frame-at===11;i.jump.held=frame-at>=11&&frame-at<=28;
   }
   const last=e.pos.clone();
   w.update(1/60);i.clearEdges();
   const col=e.body.wallCollider;
   if((col?.original?.owner?.id||col?.owner?.id)==='wall')wallTouch=true;
   if(at!=null){
    length+=last.distanceTo(e.pos);
    if(hits.length&&!first)first={frame,travel:tid(length),source:source||null};
    if(!moving()||e.stunT>0||length>13||frame-at>165)break;
   }
  }
  const failures=[];
  if(at==null)failures.push('never started');
  if(w.player.dead)failures.push('hero died during control');
  if(wall&&(!hits.length||!wallTouch))failures.push('wall was missed');
  if(!wall&&(hits.length||length<(walker?5:4.4)))failures.push('false obstruction');
  if(wall&&(first?.source!=='wall'||length<e.body.radius))failures.push('early wall call');
  if(failures.length)errors++;
  console.log(JSON.stringify({type,shape,wall,at,frame,travel:tid(length),states:[...states],end:e.state,wallTouch,first,ledge,issues:failures}));
 }catch(err){errors++;console.error(type,shape,wall,err.stack)}finally{w?.dispose();restore()}
}
// A raised bridge still has edges even above smooth wrapped ground.
for(const shape of surfaces){
 if(args.length&&!args.includes(shape)&&!args.includes('bridge'))continue;
 const flat=shape==='flat',l=level('enemy_walker',shape,false);
 const x=flat?0:18;
 l.parts.find(p=>p.id==='attacker').pos=flat?[0,2.02,0]:[x+.02,0,0];
 l.parts.push({id:'bridge',type:'block',pos:flat?[0,1,0]:[x-.5,-2,0],scale:flat?[5,1,5]:[1,4,5],props:{},yaw:0,rot:0});
 const w=await makeWorld(l),e=w.entities.find(a=>a.id==='attacker');
 setInput(w,stubInput());count++;
 let edge=false,ground,travel=0;
 try {
  for(let f=0;f<90;f++){
   w.update(1/60);
   const g=e.body.groundCollider;
   ground??=g?.original?.owner?.id||g?.owner?.id;
   travel=Math.max(travel,e.pos.z);
   if(e.turnT>0){edge=true;break}
  }
  const end=w.entities.find(a=>a.id==='bridge').colliders[0].maxZ;
  const issues=edge&&ground==='bridge'&&travel>1&&travel<end?[]:['bridge edge'];
  if(issues.length)errors++;
  console.log(JSON.stringify({type:'enemy_walker',shape,bridge:true,ground,edge,end,travel:tid(travel),issues}));
 }finally{w.dispose()}
}
assert(count>0);
if(errors)process.exitCode=1;
