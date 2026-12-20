import assert from 'node:assert/strict';
import {sim,course,pt,registry,THREE,kit} from './world.mjs';
import {createSaveApi} from '../../../src/game/GameSave.js';
import {minifyLevel,unminifyLevel} from '../../../src/core/LevelStore.js';
import {towers} from '../../../src/kits/home/models/mechanisms.js';
const caseId='ember_secretcase',bed='studio_foldbed',city='tinytown_playmat';
const part=(id,props={},yaw=0,scale=1)=>pt(id,'home_f_'+id,[0,1,0],props,yaw,scale);
const gate=c=>c.ent.colliders.find(b=>b.flags.homeLeaf);
const point=(c,x,z,y=0)=>{
  const e=c.ent,co=Math.cos(e.yaw),si=Math.sin(e.yaw);
  return [e.pos.x+x*co+z*si,e.pos.y+y,e.pos.z+z*co-x*si];
};
const at=(c,p)=>(p.pos.x-c.ent.pos.x)*Math.sin(c.ent.yaw)+(p.pos.z-c.ent.pos.z)*Math.cos(c.ent.yaw);
const click=s=>{s.inp.action.pressed=true;s.tick(2);assert(!s.inp.action.pressed);};
const close=(a,b)=>assert(Math.abs(a-b)<.001,a+' versus '+b);
const fit=(c,pose)=>{
  const root=c.ent.object3D,box=new THREE.Box3().setFromObject(root,true);
  const [w,h,d]=c.f.size;
  assert(box.min.y>=.999&&box.max.y<=1+h+.001,'Pose y '+pose+': '+JSON.stringify(box));
  assert(box.min.x>=-.5*w-.001&&box.max.x<=.5*w+.001,'Pose x '+pose+': '+JSON.stringify(box));
  assert(box.min.z>=-.5*d-.001&&box.max.z<=.5*d+.001,'Pose z '+pose+': '+JSON.stringify(box));
};
for(const id of [caseId,bed]){
  const partDef=registry.getDef('home_f_'+id);
  for(const open of [true,false]){
    const v=partDef.buildMesh(part(id,{homeOpen:open}),kit);
    const a=v.getObjectByName(id===bed?'animFoldHead':'animLeafL');
    close(a.rotation[id===bed?'x':'y'],open?-Math.PI/2:0);
  }
}
console.log('PASS folded and open construction previews');
for(const [yaw,scale] of [[0,1],[33.7,1.2],[-125,1]]){
  const level=course('Gold key',[part(caseId,{homeOutput:'A'},yaw,scale)]);
  const s=await sim(level),{w,p,H,spot,run,tick,stop}=s;
  const c=H.first('furniture'),leaf=c.ent.object3D.getObjectByName('animLeafL');
  const a=c.ent.yaw,toasts=[],events=[];
  const signal=()=>w.ctx.signals.get('A');
  w.ctx.events.on('homeFold',e=>events.push(e.open));H.toast=t=>toasts.push(t);
  assert(gate(c).enabled&&!signal());spot(point(c,0,1.26),Math.PI+a);
  run(a+Math.PI,26);stop();
  assert(at(c,p)>.47);assert.equal(H.near,c);
  click(s);assert(c.hinge.moving);
  tick(24);assert(!signal()&&gate(c).enabled);
  assert(leaf.rotation.y<0&&leaf.rotation.y>-1.55);
  click(s);tick(45);assert(signal()&&!gate(c).enabled);
  close(leaf.rotation.y,-Math.PI/2);assert.deepEqual(events,[true]);
  run(a+Math.PI,26);stop();assert(at(c,p)<-1.1,'could not walk through '+at(c,p));
  spot(point(c,0,0),a);click(s);assert.match(toasts.at(-1),/clear/);
  assert(signal()&&!gate(c).enabled);
  c.ent.setActive(false);tick();assert(!signal()&&!gate(c).enabled);
  c.ent.setActive(true);tick();assert(signal()&&!gate(c).enabled);
  spot(point(c,0,-1.16),a);click(s);
  assert(!signal()&&gate(c).enabled);
  tick(48);close(leaf.rotation.y,0);assert.deepEqual(events,[true,false]);
  assert(!level.parts.at(-1).props.homeOpen);s.done();
  console.log('PASS walk through a hinged passage and return, blocked closing on occupied, output, hidden and active',yaw,scale);
}
for(const [yaw,scale] of [[0,1],[72.6,1.31]]){
  const s=await sim(course('Fold away',[part(bed,{homeOutput:'Z'},yaw,scale)]));
  const {w,p,H,tick,spot,done}=s,c=H.first('furniture'),a=c.ent.yaw;
  const toasts=[],signal=()=>w.ctx.signals.get('Z');
  H.toast=t=>toasts.push(t);let sleeps=0;H.sleep=()=>sleeps++;
  spot(point(c,0,scale+.58),a+Math.PI);click(s);
  const [title,buttons,send]=H.panels.lastArgs;
  assert(buttons.some(arr=>arr[0]==='usual'));send('usual');assert.equal(sleeps,1);assert(!c.hinge.open);
  click(s);H.panels.lastArgs[2]('away');assert(c.hinge.moving);
  for(let j=0;j<44;j++){tick(1);if(!yaw)fit(c,j);}
  assert(!gate(c).enabled&&signal());close(c.fold,1);
  spot(point(c,0,.5*scale),a+Math.PI);assert(p.grounded);click(s);
  assert.match(toasts.at(-1),/space/);assert(signal());assert(!gate(c).enabled);
  spot(point(c,0,scale+.61),a+Math.PI);click(s);tick(44);
  close(c.fold,0);assert(!signal()&&gate(c).enabled);
  spot(point(c,0,.48,.491*scale),a);assert(p.grounded);
  click(s);H.panels.lastArgs[2]('away');assert.match(toasts.at(-1),/space/);
  assert(!c.hinge.open&&gate(c).enabled);
  assert.equal(sleeps,1);done();
  console.log('PASS sleep, fold bed, use clear floor, reject while occupied, lower and stand on mattress',yaw,scale);
}
for(const mode of ['full box','top only','pass through']){
  const s=await sim(course('Overrides',[part(caseId,{homeOpen:true,solidity:mode})]));
  const c=s.H.first('furniture');assert(!gate(c));assert.equal(c.fold,1);
  assert.equal(c.ent.colliders.length,mode==='pass through'?0:1);
  c.interact.act();s.tick(50);assert.equal(c.fold,0);
  if(mode!=='pass through')assert(c.ent.colliders[0].enabled);
  s.done();
}
console.log('PASS explicit solidity stays intact');
{
  const parts=['a','b'].map((id,i)=>pt(id,'home_room',[i*15,1,0],{name:'Guest wing '+i,independent:false,shareName:'Guest hall',cutaway:false,$homeId:id},i*90));
  parts.push(pt('secret','home_f_'+caseId,[0,1.2,0],{homeOutput:'B'}));
  const level=unminifyLevel(minifyLevel(course('Service hall',parts)));
  const gameId='home49Mechanisms',save=createSaveApi({gameId,data:{}});
  const s=await sim(level,{save}),{D,H,w,tick}=s;
  const [a,b]=D.zones().map(z=>z.live[0].ent.c);assert.equal(a.record,b.record);
  a.interact.act();tick(65);
  assert(!gate(a).enabled&&!gate(b).enabled);assert(w.ctx.signals.get('B'));
  assert(a.record[8].props.homeOpen&&b.record[8].props.homeOutput==='B');
  s.spot(point(b,0,0));a.interact.act();tick(45);assert(!gate(a).enabled&&!gate(b).enabled);
  H.commit();save.commit();const data=structuredClone(save.data);s.done();
  const s2=await sim(level,{save:createSaveApi({gameId,slot:1,data})});
  const [first,last]=s2.D.zones().map(z=>z.live[0].ent.c);
  assert(!gate(first).enabled&&!gate(last).enabled);
  close(first.ent.object3D.getObjectByName('animLeafR').rotation.y,Math.PI/2);
  last.interact.act();s2.tick(44);assert(gate(first).enabled&&gate(last).enabled);s2.done();
  console.log('PASS mirrored rooms share hinges and occupancy, reload open, close from the other side');
}
for(const [yaw,scale] of [[0,1],[-71.1,1.63]]){
  const s=await sim(course('Topple',[part(city,{targetSignal:'K'},yaw,scale)]));
  const {p,H,w,spot,tick,done}=s,c=H.first('furniture'),parts=c.ent.object3D;
  const signals=[],events=[];w.ctx.signals.pulse=k=>signals.push(k);w.ctx.events.on('homeTowers',e=>events.push(e.id));
  const [u,v]=towers[2];spot(point(c,u*scale,v*scale),c.ent.yaw);
  assert(c.fall.every(t=>!t));assert.equal(H.near,c);
  s.inp.jump.pressed=true;tick(1);assert(p.vel.y>0);
  for(let i=0;i<90;i++){tick(1);if(!yaw)fit(c,i);}
  assert(p.grounded);assert.equal(c.fall[2],1);assert.equal(c.fall.reduce((a,b)=>a+b),1);
  for(let j=0;j<4;j++){click(s);tick(20);}
  assert(c.fall.every(t=>t===1));assert.equal(c.label(),'Rebuild the city');
  assert.deepEqual(signals,['K']);assert.deepEqual(events,[city]);
  for(let j=0;j<5;j++)close(Math.abs(parts.getObjectByName('animTower'+j).rotation.x),Math.PI/2);
  click(s);tick(28);assert(c.fall.every(t=>t===0));assert.equal(signals.length,1);done();
  console.log('PASS land on an actual playmat tower, topple the rest, pulse once and rebuild',yaw,scale);
}
