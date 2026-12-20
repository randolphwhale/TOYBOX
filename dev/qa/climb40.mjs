// Exercise Toybox School's actual Walls and Ledges lesson. No external game
// clock, synthetic body contacts or forced controller states.
import assert from 'node:assert/strict';
import { engine, makeWorld } from './lib.mjs';
import { BUILD } from '../../src/games/school/levels.js';

const {registry}=await engine();await registry.ensureAll();
let passes=0,failures=0;
function part(type,pos,props={},scale=[1,1,1],yaw=0) {
  return {type,pos,props,scale,yaw,rot:yaw/90};
}
const flat=(kind='ladder',y=1)=> {
 const level=BUILD.a6(),pole=kind==='pole',net=kind==='net';
 level.parts=level.parts.slice(0,2);
 level.parts[1].pos=[0,y,-1.9];
 level.parts[0].pos=[0,y-1,0];
 level.parts.push({id:'cl',...part(pole?'climb_pole':net?'climb_net':kind,[0,y,0],{height:7,length:7,width:net?4:1})});
 return level;
};
async function scenario(name,l,run,hz=60){
 const w=await makeWorld(l),p=w.player,i=w.input,dt=1/hz;
 let time=0,history=[];
 const key=(code,on=true)=>i.simulateKey(code,on);
 const frame=()=>{
  const prev=p.pos.clone(),st=p.state;
  w.update(dt);time+=dt;
  history.push({t:time,state:p.state,prev:st,y:p.pos.y,z:p.pos.z,d:p.pos.distanceTo(prev),dy:p.pos.y-prev.y,vy:p.vel.y,side:p.climb?.side});
 };
 const tick=(n=1)=>{while(n-->0)frame()};
 const wait=(condition,sec=3)=>{
  const until=time+sec;while(!condition()&&time<until)frame();
  assert(condition(),'timed out '+condition+' '+JSON.stringify(history.at(-1)));
 };
 const reach=(kind,up=1.65)=>{key('KeyW');wait(()=>p.state===kind&&p.pos.y>=up);key('KeyW',false);tick(2)};
 const tap=(code)=>{key(code);tick();key(code,false)};
 try{
  i.bindings.setScheme('th');tick(hz/2);
  await run({w,p,i,key,tick,wait,history,reach,tap,hz});
  assert(!w._pErr&&!w.entities.some(e=>e._errd),'engine error');
  console.log('PASS',name);passes++;
 }catch(e){console.error('FAIL',name,String(e.message).slice(0,320),e.stack?.split('\n')[1]?.trim());failures++}
 finally{i.simulateBlur();w.dispose()}
}
const maxStep=xs=>Math.max(...xs.map(x=>x.d));
for(const hz of [20,30,60,120]){
 await scenario('Walls and Ledges tower '+hz+'Hz',BUILD.a6(),({w,p,key,wait,history})=>{
  key('KeyW');wait(()=>p.grounded&&p.pos.y>=12.95,9);key('KeyW',false);
  const tops=history.filter(x=>x.state==='climbUp'||x.prev==='climbUp');
  const grabs=history.filter(x=>['ladder','net'].includes(x.state)&&x.prev!==x.state);
  console.log('tower',hz,'grab',maxStep(grabs).toFixed(3),'top',maxStep(tops).toFixed(3),'m/frame','mean duration',(tops.length/hz/3).toFixed(3),'s');
  assert.equal(grabs.map(x=>x.state).join('/'),'ladder/net/ladder');
  assert(tops.length>=hz*.34*3,'rushes over ledge');
  assert(maxStep(tops)*hz<10,'abrupt top transition');
  assert(maxStep(grabs)*hz<10,'abrupt grip');
  assert(tops.every(x=>x.dy>=-.036),'large downward pop');
  assert(Math.max(...tops.map(x=>x.y))<13.13);
 },hz);
 const lesson=BUILD.a6();lesson.parts[1].pos=[7,1,0];
 await scenario('lesson pole up, perch, return '+hz+'Hz',lesson,({p,key,wait,tick,history})=>{
  key('KeyW');wait(()=>p.state==='polePerch',4);key('KeyW',false);tick(hz/3);
  assert(Math.abs(p.pos.y-6)<.01);
  key('KeyS');wait(()=>p.state==='pole');key('KeyS',false);tick(3);
  const up=history.filter(x=>x.y>4&&x.dy>=0),down=history.filter(x=>x.y>4&&x.dy<0);
  console.log('pole',hz,'up',maxStep(up).toFixed(3),'down',maxStep(down).toFixed(3),'m/frame');
  assert(maxStep([...up,...down])*hz<10,'abrupt pole transition');
  assert(p.pos.y<4.6&&p.pos.y>4.1,'lost grip');
 },hz);
}
for (const kind of ['ladder','net','pole']) {
 await scenario(kind+' Let go keeps dropping while holding up',flat(kind),({p,key,reach,tap,tick})=>{
   reach(kind,4.5);key('KeyW');tap('KeyE');assert.equal(p.state,'fall');tick(22);assert(!p.climb&&p.pos.y<3.5);
 });
 await scenario(kind+' Slide and brake',flat(kind),({p,key,reach,tick})=>{
  reach(kind,5);key('ShiftLeft');tick(14);assert.equal(p.state,kind);
  assert(p.vel.y<-6&&p.vel.y>=-9.01,'actual rate '+p.vel.y);
  key('ShiftLeft',false);tick(9);assert.equal(p.state,kind);assert(Math.abs(p.vel.y)<.05);
 });
 await scenario(kind+' Jump off',flat(kind),({p,reach,tap})=>{
  reach(kind,3);tap('Space');assert(!p.climb&&p.vel.z<-4&&p.vel.y>10);
 });
}
await scenario('net Spin through twice',flat('net'),({p,reach,tap,tick})=>{
  reach('net',3);const start=p.pos.clone();tap('Slash');tick(23);
  assert.equal(p.climb?.side,1);assert(Math.abs(p.pos.z+start.z)<.01&&Math.abs(p.pos.y-start.y)<.01);
  tap('Slash');tick(23);assert(p.pos.distanceTo(start)<.01);
});
console.log('Climb controls and transitions',passes,'passed',failures,'failed');if(failures)process.exitCode=1;
