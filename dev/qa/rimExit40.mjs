// Five post-release frames in the live moving support's tangent basis.
// An ordinary jump is measured on the very same deck in a fresh world.
// An extra fast-spin matrix puts a narrow static post in the grip arc.
import {engine,makeWorld} from './lib.mjs';
import {Vector3 as V,Quaternion as Q} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const z=new V(0,0,1),x=new V(1,0,0),up=new V(0,1,0);
const part=(id,type,pos,scale=[1,1,1],props={})=>({id,type,pos,scale,props,rot:0,yaw:0});
const round=n=>+n.toFixed(5);
let pass=0,fail=0;
const normal=['drop','kick','vault','jump'];
const tests=[];
for(const face of ['down','right']){
 for(const motion of ['still','line','spin'])for(const mode of normal)tests.push({face,motion,mode});
 for(const period of [1.8,.54,.21])for(const hz of [30,60,120])tests.push({face,period,hz,mode:'wall',motion:'spin'});
 for(const hz of [30,60,120])tests.push({face,period:.055,hz,mode:'wall',motion:'pivot'});
}
for(const {face,motion,mode,hz=60,period=6} of tests){
 const name=[face,motion,mode,period,hz].join(' ');
 if(process.argv[2]&&!name.includes(process.argv[2]))continue;
 const q=new Q().setFromUnitVectors(up,face==='down'?up:x.clone().negate()),inv=q.clone().invert();
 const at=(a,b,c)=>new V(a,b,c).applyQuaternion(q).toArray();
 const box=(id,a,b,c,w,h,d,props)=>{
  const xyz=at(a,b+h/2,c),size=at(w,h,d).map(Math.abs);
  xyz[1]-=size[1]/2;return part(id,'block',xyz,[size[0]/2,size[1],size[2]/2],props);
 };
 const wall=mode==='wall';
 const spin={$motion:motion==='pivot'?{kind:'pivot',axis:at(0,1,0),pivot:[0,0,0],angle:18,time:period,delay:2,
  mode:'once',pause:0,ease:'linear'}:{kind:'spin',period,axis:at(0,1,0),delay:wall?2:1.55}};
 const line={$motion:{kind:'line',period:4,pts:[[0,0,0],at(3,0,0)],delay:1.45,ease:'smooth',mode:'pingpong'}};
 // Suspended rim leaves space for a safe fall when the grip is lost.
 const deck=box('deck',0,wall?2.95:0,3,8,wall?.35:3.3,4,motion==='line'?line:motion==='still'?{}:spin);
 const start=mode==='jump'?at(0,3.32,1.52):mode==='vault'?at(0,.1,-2):at(0,.1,-4.27);
 const parts=[part('field','gravity_field',[0,-25,0],[8,6,8],{direction:face}),
  box('floor',0,-1,0,32,1,32),part('p','start',start),deck];
 if(wall)parts.push(box('post',-1,.1,.7,.035,2.6,2.6));
 const w=await makeWorld({version:1,name:'Leave the ledge',settings:{killY:-50},parts});
 const p=w.player,i=w.input,e=w.byId.get('deck'),events=[],rows=[];
 i.bindings.setScheme('th');
 w.events.on('playerMove',ev=>events.push(ev.name));
 const local=()=>p.pos.clone().applyQuaternion(inv);
 const rotation=()=>{
  const turn=new Q().setFromAxisAngle(up,e.yaw);
  if(e._colTilt)turn.multiply(new Q().fromArray(e._colTilt));
  return turn;
 };
 const axis=()=>x.clone().applyQuaternion(q).applyQuaternion(rotation());
 let n=0,worst=0,pen=0,near=Infinity,wallCross=false,inside=false,before=0,respawns=0,crushes=0;
 w.events.on('respawn',()=>respawns++);
 w.events.on('playerCrushed',()=>crushes++);
 // Observe every physics step of the arc, even on the slower render schedules.
 let samples=0;
 if(wall)w.registerSystem({update(){
  if(!before)return;
  samples++;
  const a=local();
  near=Math.min(near,a.x);
  if(a.z>-.6&&a.z<2&&a.y<2.7&&a.y+p.height>.1){
   if(a.x< -1)wallCross=true;
   pen=Math.max(pen,p.radius+.0175-Math.abs(a.x+1));
  }
  const b=p.pos.clone().sub(e.pos).applyQuaternion(rotation().invert()).applyQuaternion(inv);
  if(a.y<3.25&&a.y+p.height>3&&Math.abs(b.x)<4&&Math.abs(b.z)<2-.05)inside=true;
 }},{phase:'post',name:'rimExitObserver'});
 const frame=(keys='',measure=false)=>{
  i.simulateKey('KeyW',keys.includes('w'));i.simulateKey('KeyS',keys.includes('s'));
  i.simulateKey('Space',keys.includes('j'));i.simulateKey('KeyE',keys.includes('e'));
  const prev=p.pos.clone(),mat=prev.clone().sub(e.pos).applyQuaternion(rotation().invert());
  w.update(1/hz);n++;
  if(!measure)return;
  const tangent=axis(),carry=mat.applyQuaternion(rotation()).add(e.pos).sub(prev);
  const delta=p.pos.clone().sub(prev),gap=p.model.root.position.distanceTo(p.pos);
  worst=Math.max(worst,delta.length());
  const v=p.vel.clone();
  rows.push([p.state,round(delta.length()),round(v.dot(tangent)),round(delta.dot(tangent)*hz),round(carry.dot(tangent)*hz),round(gap)]);
 };
 const wait=(seconds,keys)=>{for(let j=0;j<Math.round(hz*seconds);j++)frame(keys)};
 try{
  wait(.7);assert(p.grounded);
  if(mode==='jump')wait(1.4);
  else{
   wait(8/60,'w');
   if(mode==='vault'){
    for(let j=0;j<hz&&!events.includes('ledgeVault');j++)frame('wj');
    assert(events.includes('ledgeVault'),'no vault');
    for(let j=0;j<hz&&!p.grounded;j++)frame();
    assert(p.grounded,'vault landing');
   }else{
    wait(.265,'wj');
    while(n<Math.round(hz*(wall?1.99:2.1)))frame();
    assert.equal(p.state,'ledge','no settled grip');
   }
  }
  before=n;
  for(let j=0;j<(wall?Math.round(.58*hz):5);j++)frame(j?'':mode==='kick'?'sj':mode==='drop'?'e':mode==='jump'?'j':'',true);
  if(mode==='kick')assert(events.includes('wallKick'),'kick lost');
  if(mode==='drop')assert.equal(rows[0][0],'fall');
  if(mode==='jump')assert(events.includes('jump'),'jump lost');
  assert(!p.dead&&!w._pErr,'runtime failure');
  // A continuous fast blade can crush Lad between its underside and
  // the post. Only that explicit crush may return him to the spawn.
  const squeezed=wall&&motion==='spin'&&period<1&&crushes===1&&respawns===1;
  if(!squeezed){
   assert(!respawns&&!crushes,'unexpected crush or warp');
   assert(worst<(wall?.55*(120/hz):.42),'position step '+round(worst));
  }
  assert(rows.every(r=>r[5]<.025),'model lag');
  if(wall){
   assert.equal(samples,rows.length*120/hz,'missing physics samples');
   assert(!wallCross&&!inside&&pen<.04,'post or rim penetration');
   assert(p.state!=='ledge','grip never let go');
  }else{
   const [,,v,delta,carry]=rows[0];
   if(motion==='still')assert([v,delta,carry].every(a=>Math.abs(a)<.001));
   else {
    assert( (motion==='line'?1:-1)*carry>1,'no material motion');
    if(mode==='jump')assert(Math.abs(v-carry)<.1,'lost platform momentum');
    if(mode==='vault')assert(Math.abs(delta-carry)<.1,'landing drift');
    if(mode==='kick'||mode==='drop'){
     assert(Math.abs(v)<.15,'unexpected lateral launch');
     assert(Math.abs(delta-carry/2)<.12,'jump in position at release');
    }
   }
  }
  console.log('PASS',name,JSON.stringify(wall?{samples,near:round(near),worst:round(worst),pen:round(pen),crushes,respawns,last:p.state}:rows));
  pass++;
 }catch(err){
  console.error('FAIL',name,err.message.slice(0,76),JSON.stringify({n,before,events,p:local().toArray().map(round),near,worst,pen,wallCross,inside,crushes,respawns,rows:rows.slice(0,5)}));fail++;
 }finally{i.simulateBlur();w.dispose()}
}
if(!pass&&!fail)throw Error('No rim exit cases matched');
console.log('Rim release',pass,'passed',fail,'failed');if(fail)process.exitCode=1;
