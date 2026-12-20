// Same physical keyboard route in Build 39 and the current game. Print the
// running trace before any pull-up tests so the two builds can be diffed.
import assert from 'node:assert/strict';
import {engine,makeWorld} from './lib.mjs';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({type,id:type+pos.join('_'),pos,scale,props,rot:0,yaw:0});
const level=(ledge=true)=>({version:1,name:'Handhold',settings:{killY:-25},parts:[
 part('block',[0,-1,0],[60,1,60]),part('start',[0,0,0]),
 ...(ledge?[part('block',[0,0,5],[8,3.3,2])]:[])]});
const reference=process.argv.includes('--reference');
const round=n=>+n.toFixed(5);
let passes=0,fails=0;
async function run(label,hz,l,act){
 const w=await makeWorld(l),p=w.player,i=w.input,dt=1/hz,events=[],samples=[];
 const key=(code,down=true)=>i.simulateKey(code,down);
 const frame=()=>{
  const prev=p.pos.clone(),old=p.state,incoming=p.vel.length();
  w.update(dt);const h=p.pos;
  samples.push({state:p.state,old,incoming,x:h.x,y:h.y,z:h.z,speed:p.hSpeed,d:h.distanceTo(prev),vy:p.vel.y,t:w.ctx.time});
  if (process.env.TRACE && old!==p.state) console.log('step',label,hz,samples.length,p.state,p.pos.toArray().map(round),round(h.distanceTo(prev)),round(p.vel.y));
 };
 const tick=(n=1)=>{for(let k=0;k<Math.round(n);++k)frame()};
 const wait=(fn,sec=2)=>{for(let k=0;k<hz*sec&&!fn();++k)frame();assert(fn(),'never reached '+fn+' '+JSON.stringify(samples.at(-1)))};
 try{
  i.bindings.setScheme('th');tick(hz/2);
  w.ctx.events.on('playerMove',e=>events.push(e.name));
  await act({w,p,key,tick,wait,hz,events,samples});
  assert(!p.dead&&!w._pErr&&!w.entities.some(e=>e._errd));passes++;
 }catch(e){console.error('FAIL',hz,label,e.message.slice(0,180));fails++}
 finally{i.simulateBlur();w.dispose()}
}
const rates=[20,30,60,120];
for(const hz of rates) await run('straight run and jump',hz,level(false),({p,tick,key,wait,samples})=>{
 key('KeyW');tick(hz);const start=p.pos.z;
 tick(hz); const distance=p.pos.z-start,v=p.hSpeed;
 key('Space');tick(2);wait(()=>p.grounded);
 const apex=Math.max(...samples.map(s=>s.y));
 console.log('Motion',hz,'Hz',JSON.stringify({start:round(start),runningDistance:round(distance),speed:round(v),apex:round(apex),landing:round(p.pos.z),steps:samples.length}));
 assert(Math.abs(distance-8.5)<.01&&Math.abs(v-8.5)<.01&&apex>1.8);
});
function jumpAtLip({key,tick,hz,wait,p},held=true){
 key('KeyW');tick(8*hz/60);key('Space');
 if(!held) {tick(.265*hz);key('Space',false);key('KeyW',false)}
 wait(()=>p.state==='ledge'||p.state==='climb');
}
for(const hz of rates) for(const fast of [true,false]){
 const course=level();if(!fast)course.parts[1].pos[2]=hz===20?-2.43:-2.27;
 await run(fast?'quick vault':'hang and pull up',hz,course,a=>{
  const {p,key,tick,samples,events,wait}=a;
  jumpAtLip(a,fast);
  if(!fast) {tick(.34*hz);assert.equal(p.state,'ledge');key('Space')}
  wait(()=>p.grounded);key('KeyW',false);key('Space',false);
  const seq=samples.filter(s=>s.state==='climb'||s.state==='ledge'||s.old==='climb');
  const top=seq.filter(s=>s.state==='climb'||s.old==='climb');
  // Catch can include almost a complete *falling* frame. Bound its
  // displacement by the incoming speed plus at most one frame of gravity.
  // Once latched there is no such allowance, including for the initial
  // settle, the shimmy anchor and the step onto solid ground.
  const dist=Math.max(...seq.slice(1).map(s=>s.d));
  console.log('Ledge',hz,fast?'quick':'normal','catch',round(seq[0].d),'transition',round(dist),'duration',round(top.length/hz),'end',p.state,round(p.hSpeed),'events',events.join(','));
  const tag=fast?'ledgeVault':'ledgeClimb';
  assert.deepEqual(events.filter(e=>e.startsWith('ledge')),reference ? [tag] : ['ledgeGrab',tag]);
  assert(Math.abs(p.pos.y-3.3)<.05&&p.pos.z>=3.47);
  assert.equal(p.state,fast?'run':'idle');assert(fast ? (p.hSpeed>=3.99&&p.hSpeed<4+60/hz) : p.hSpeed<.05);
  if(reference) return;
  assert(seq[0].d*hz<=seq[0].incoming+62/hz+.05,'discontinuity at catch');
  assert(top.length/hz>=(fast?.28:.38));
  assert(dist*hz<11,'abrupt catch or transfer '+dist*hz);
 });
}
if(!reference)for(const action of ['KeyE','ShiftLeft','shimmy','away','kick','late kick','blocked kick','lose footing','burn']) {
 const course=level();course.parts[1].pos[2]=-2.27;
 if(action==='blocked kick')course.ext={v:3,player:{moves:{wallKick:false}}};
 if(action==='burn')course.parts.push(part('lava',[0,4.7,4],[.85,.25,.85]));
 await run(action,60,course,a=>{
  const {p,key,tick,wait,events,w}=a;
  jumpAtLip(a,false);tick(20);assert.equal(p.state,'ledge');
  if(action==='shimmy'){
   const x=p.pos.x;key('KeyD');tick(22);key('KeyD',false);assert(p.pos.x<x-.35);
   const shim=p.pos.x;key('Space');wait(()=>p.grounded);assert(Math.abs(p.pos.x-shim)<.02);return;
  }
  if(action==='burn'||action==='lose footing'){
   const h=w.game.hearts;key('Space');wait(()=>p.state==='climb');
   if(action==='burn'){wait(()=>w.game.hearts<h||p.grounded);assert.equal(w.game.hearts,h-1);assert(p.vel.y>10)}
   else{tick(6);p.ledge.col.enabled=false;tick(3);assert.equal(p.state,'fall')}
   assert(!p.ledge.col&&!p.ledge.path,'stale ledge');return;
  }
  if(action.includes('kick')){
   key('KeyS');if(action==='late kick')tick(9);key('Space');tick();
   if(action==='blocked kick')assert(!events.includes('wallKick')&&p.state!=='walljump','maker ban bypassed');
   else assert(p.state==='walljump'&&p.vel.z<0&&events.includes('wallKick'),'missed jump '+p.state);
   return;
  }
  if(action==='away'){key('KeyS');tick(11)}else{key(action);tick()}
  assert(p.state==='fall'&&!p.ledge.col);tick(6);assert(!p.ledge.col&&p.vel.y<0);
 });
}
console.log('Ledges and speed',passes,'passed',fails,'failed');if(fails)process.exitCode=1;
