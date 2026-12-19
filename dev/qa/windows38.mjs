import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3,Y=new V(0,1,0),part=(type,pos,props={},s=1)=>({id:type,type,pos,props,scale:[s,s,s],yaw:0,rot:0});
let cases=0;
for(const type of ['star_sweepbot','cw_slamjack','star_pulsar_press'])for(const size of [1,2])for(const gravity of ['wall','moon']){
 const wall=gravity==='wall';
 const shell=wall?part('gravity_field',[0,-10,0],{enemies:true,direction:'left'},6):part('gravity_planet',[0,-16,0],{enemies:true},2);
 const w=await makeWorld({name:'Window',version:1,settings:{killY:-90},parts:[shell,part(type,[16,0,0],{height:4,slots:3},size),part('start',[16,0,-6])]});
 try{
 const p=w.player,e=w.byId.get(type);setInput(w,stubInput());w.update(1/60);
 assert(e.gravityFrame?.q);
 const sweep=type==='star_sweepbot',press=type==='star_pulsar_press';
 let hits=0;e.crushFoes=()=>{};e.hurtPlayer=e.crushHero=()=>hits++;
 w.gravity.run(e,()=>{
  for(const kart of [false,true])for(const phase of sweep?[1.1]:[.25,.675,1.12,2.01])for(const slot of ['center','edge','outside','below','above']){
   const t=phase;
   e.clockStep(t,1/60);
   const s=e.sc||1;
   const target=kart?{isKart:true,pos:new V(),body:{radius:.96,height:.7,vel:new V()}}:p;
   const radius=kart?.96:p.radius;
   const reach=(sweep?.95:press?1.3:.9)*s+radius;
   const at=new V(slot==='edge'?reach-.03:slot==='outside'?reach+.03:0,slot==='above'?3*s:slot==='below'?-4:-.08,sweep?.8*s:0);
   target.pos.copy(at.applyAxisAngle(Y,e.yaw)).add(e.pos);
   if(kart){p.mounted=target;p.pos.copy(e.pos).addScaledVector(Y,6)}
   hits=0;p.vel.set(0,0,0);
   e.clockStep(t,1/60);
   const got=sweep?(kart?target.body.vel:p.vel).lengthSq()>0:hits>0;
   const expected=(sweep||e.ph==='drop')&&['center','edge'].includes(slot);
   assert.equal(got,expected,[type,size,gravity,kart,phase,e.ph,slot,s].join(' '));
   p.mounted=null;cases++;
  }
 });
 }finally{w.dispose()}
}
console.log(cases,'attack-window and contact cases passed');
