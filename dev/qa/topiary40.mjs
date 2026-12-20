// A running jump over the ball beside Sunny Side Sprint catches the
// projecting lintel. Retain ordinary hang, vault, shimmy and release paths.
import assert from 'node:assert/strict';
import {engine,makeWorld} from './lib.mjs';
import {handGap} from './gravity40/handGap.mjs';
import {world} from '../../src/games/unboxing/w1/index.js';
const {registry,THREE}=await engine();
const {Hints}=await import('../../src/ui/hud/extras.js');
const Y=new THREE.Vector3(0,1,0), hub=world.levels['w1-hub'];
await registry.ensureFor(hub);
let count=0,failed=0;
const target='w1-c4', V=THREE.Vector3, R=Math.PI/180;
const round=x=>+x.toFixed(4), xyz=p=>p.toArray().map(round);
const door=hub.parts.find(q=>q.type==='progress_door'&&q.props.target===target);
const plant=hub.parts.find(q=>q.type==='meadow_topiary'&&q.pos[0]<-16&&q.pos[2]<-4&&q.pos[2]>-5);
const origin=new V(...door.pos), refYaw=65;
const toWorld=(x,y,z,yaw)=>new V(x,y,z).applyAxisAngle(Y,yaw*R).add(origin);
const keys={w:'KeyW',s:'KeyS',a:'KeyA',d:'KeyD',j:'Space',e:'KeyE',c:'ShiftLeft',v:'KeyV'};
// In Node the active campaign is represented by a small gate spy. The
// real progress_door reads it for its bars and requests the real target.
let locked=false,calls=[];
globalThis.window={addEventListener(){},removeEventListener(){},app:{runner:{
  game:{id:'W1',levels:world.levels},levelExists:id=>!!world.levels[id],
  doorInfo:id=>({name:world.levels[id]?.name,unlocked:!locked,reason:'Finish',stars:1,starsMax:3}),
  travelTo:(to,opts)=>{calls.push({to,opts});return true}
}}};
function course({yaw=refYaw,shape='ball',size=1,full=false,noPlant=false,beam}){
 if(full)return hub;
 const level=structuredClone(hub);
 level.parts=level.parts.filter(q=>q.type==='ground_slab'||q.type==='start'||q.id===door.id||!noPlant&&q.id===plant.id);
 const d=level.parts.find(q=>q.id===door.id),b=level.parts.find(q=>q.id===plant.id);
 d.yaw=yaw;
 if(b){
  if(yaw!==refYaw)b.pos=toWorld(-3,0,0,yaw).toArray();
  b.props={...b.props,shape};b.scale=[size,size,size];b.yaw=yaw-refYaw;
 }
 if(beam)level.parts.push({type:'block',id:'beam',pos:toWorld(-2.32,beam==='canopy'?4.34:3,-.1,yaw).toArray(),yaw,rot:0,scale:[.23,.22,.08],props:{}});
 return level;
}
// Check transformed vertices, including the sway and the actual sole.
function geometry(p,ball){
 p.model.root.updateWorldMatrix(true,true);
 const q=new V();
 let min=Infinity,n=0;
 for(const boot of p.model.boots)boot.traverse(o=>{
  const pos=o.geometry?.getAttribute('position');
  if(!pos)return;
  for(let i=0;i<pos.count;i++){
   q.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
   min=Math.min(min,ball.sdf(q.x,q.y,q.z));n++;
  }
 });
 return {vertices:n,gap:round(min)};
}
async function run(label,opts,act){
 const {yaw=refYaw,hz=60,scale=1}=opts;
 locked=!!opts.locked;calls=[];
 const level=course(opts),w=await makeWorld(level),p=w.player,i=w.input;
 const d=w.entities.find(e=>e.target===target),b=w.entities.find(e=>e.part.id===plant.id);
 const local=v=>v.clone().sub(origin).applyAxisAngle(Y,-R*yaw);
 const at=(x,y,z)=>toWorld(x,y,z,yaw);
 const events=[],trace=[],on=new Set();
 w.ctx.events.on('playerMove',e=>events.push(e.name));
 p.tuningMods.add(t=>{t.scale=scale});
 i.bindings.setScheme('th');
 const frame=()=>{
  w.update(1/hz);
  trace.push({state:p.state,pos:xyz(local(p.pos)),ground:p.grounded,clear:p.state!=='ledge'||p._standRoom(p.pos.x,p.pos.y,p.pos.z)});
  assert(!p.dead&&!w._pErr&&!w.entities.some(e=>e._errd),'runtime failure');
 };
 const input=s=>{
  for(const [l,k] of Object.entries(keys)){
   const press=s.includes(l);if(press===on.has(l))continue;
   i.simulateKey(k,press);if(press)on.add(l);else on.delete(l);
  }
 };
 const tick=(frames,s='')=>{input(s);for(let f=0;f<frames;f++)frame()};
 const until=(fn,s='',seconds=1.2)=>{
  input(s);for(let f=0;f<Math.ceil(hz*seconds)&&!fn();f++)frame();
  assert(fn(),'never reached '+fn);
 };
 const start=(x=-7.2,z=0,turn=90)=>{
  p.respawn(at(x,.01,z),(yaw+turn)*R);
  tick(Math.round(.1*hz));
  assert(p.grounded);
 };
 const approach=(fast=true,x=hz===20&&!fast?-7.4:-7.2)=>{
  start(x);tick(Math.round(8*hz/60),'w');
  if(fast)until(()=>events.includes('ledgeGrab'),'wj');
  else {tick(Math.round(.45*hz),'wj');until(()=>p.state==='ledge');tick(Math.ceil(.25*hz))}
 };
 const hints=()=>Hints.prototype.rows.call({ctx:w.ctx,nearMount:null}).filter(r=>r[1]==='climb:Ledge');
 const clear=()=>{
  assert(!p.ledge.col&&!p.ledge.path&&!p.ledge.pending,'stale grip');
  assert(!hints().length,'stale ledge hint');
 };
 const top=()=>{until(()=>p.grounded);assert(p.groundCollider===d.colliders[4],'missed lintel');clear()};
 try{
  assert.equal(d.yaw,R*yaw);assert.equal(d.info.locked,locked);assert(d.info.ok&&d.info.game);
  assert(Math.abs(p.radius-.4)<.001);
  await act({w,p,d,b,local,at,tick,until,start,approach,hints,top,clear,events,trace});
  assert.equal(calls.length,opts.enter?1:0,'unexpected travel');
  console.log('PASS',label,JSON.stringify({events,final:trace.at(-1)}));count++;
 }catch(e){failed++;console.error('FAIL',label,e.message.slice(0,190),JSON.stringify({events,final:trace.at(-1)}))}
 finally{i.simulateBlur();w.dispose()}
}
if(process.argv.includes('--reference')){
 await run('original W1, forced release',{full:true},({p,b,d,tick,events,start,local})=>{
  start();tick(8,'w');tick(42,'wj');tick(14,'w');tick(15,'wj');tick(20);
  assert(p.ledge.col===d.colliders[4]&&p.state==='ledge');
  const v=p.pos.clone(),lo=v.y+.05,hi=v.y+p.height-.05;
  const hits=b.colliders.filter(c=>c.cylOverlap(v.x,v.z,p.radius*.9,lo,hi));
  assert(hits.length===1&&hits[0]===b.colliders[2]);
  console.log('blocked hang',JSON.stringify({world:xyz(v),local:xyz(local(v)),actual:geometry(p,hits[0]),events}));
  assert(!p._standRoom(v.x,v.y,v.z)&&p._standRoom(v.x,v.y+.3,v.z));
  tick(1,'e');assert.equal(p.state,'fall');assert(!p.ledge.col);
 });
 process.exit(failed?1:0);
}
for(const hz of [20,30,60,120]){
 await run('running vault '+hz,{hz,full:hz===60},({approach,until,top,events,trace})=>{
  approach();until(()=>events.includes('ledgeVault'),'wj');top();
  const seq=trace.filter(t=>['ledge','climb'].includes(t.state));
  assert(seq.length>0);console.log('catch',hz,JSON.stringify([seq[0],seq.at(-1)]));
 });
 await run('jump from settled grip '+hz,{hz},({p,b,d,approach,until,top,events,local,hints,trace})=>{
  approach(false);
  const g=geometry(p,b.colliders[2]);
  const hands=handGap(p);
  console.log('hand gaps',hz,hands.map(round));
  assert(hands.every(g=>Math.abs(g)<.035),'mitten misses lip');
  console.log('hang',hz,JSON.stringify({at:xyz(local(p.pos)),actual:g,clear:trace.at(-1).clear}));
  assert(p.ledge.col===d.colliders[4]);
  assert(g.vertices>100&&g.gap>=-.01,'boot in foliage');
  assert(trace.at(-1).clear,'blocked hang');
  const h=hints();assert.equal(h.length,1);assert(h[0][0].includes('persist')&&h[0][2].includes('let go'));
  until(()=>events.includes('ledgeClimb'),'j');top();
 });
}
for(const side of ['a','d'])await run('rim reach '+side,{full:true},({p,tick,approach})=>{
 approach(false);
 let lo=Infinity,hi=-Infinity;
 for(let j=0;j<10;j++){
  tick(1,side);
  const gaps=handGap(p);
  lo=Math.min(lo,...gaps);hi=Math.max(hi,...gaps);
 }
 console.log('shimmy gaps',side,round(lo),round(hi));
 assert(Math.max(-lo,hi)<.035,'missed rim while shimmying');
});
for(const mode of ['e','c','away','kick','warp','lost lip','shimmy','forward','tap']){
 await run(mode,{},({p,d,approach,start,at,tick,until,top,events,clear,local})=>{
  if(mode==='tap'){
   start();tick(8,'w');tick(27,'wj');until(()=>p.state==='ledge');
   tick(1,'j');top();assert(events.includes('ledgeVault'));return;
  }
  approach(false);
  if(mode==='shimmy'){
   tick(9,'a');assert(local(p.pos).z<-.3);until(()=>p.state==='climb','j');top();
   assert(local(p.pos).z<-.29);return;
  }
  if(mode==='forward'){until(()=>p.state==='climb','w');top();return}
  if(mode==='away'){until(()=>p.state==='fall','s');until(()=>p.grounded&&local(p.pos).x< -4.4,'s');clear();return}
  if(mode==='kick'){tick(1,'sj');assert.equal(p.state,'walljump');assert(events.includes('wallKick'));clear();return}
  if(mode==='warp'){p.teleport(at(-5,0,0));tick(3);clear();return}
  if(mode==='lost lip'){d.colliders[4].enabled=false;tick(1)}else tick(1,mode);
  assert.equal(p.state,'fall');clear();until(()=>p.grounded&&Math.abs(local(p.pos).z)>1.45,'a');
 });
}
for(const yaw of [0,90,133,272]){
 await run('rotated '+yaw,{yaw},({p,approach,until,top})=>{approach();until(()=>p.state==='climb','wj');top()});
}
await run('W1 diagonal from behind the ball',{full:true},({w,p,start,tick,local,top})=>{
 start(-7.2,.22,135);tick(8,'wd');tick(27,'wdj');tick(25);
 const v=local(p.pos),yaw=w.ctx.camera.inputYaw;
 console.log('oblique',JSON.stringify({world:xyz(p.pos),local:xyz(v),view:round(yaw/R)}));
 assert(p.state==='ledge'&&Math.abs(v.x+2.32)<.025&&v.y>2.39);
 assert(handGap(p).every(g=>Math.abs(g)<.035),'outside mitten lost contact near corner');
 assert(Math.cos(yaw)<-.85&&Math.sin(yaw)<0);
 tick(1,'j');top();
});
for(const shape of ['spiral','bunny','ball'])for(const size of [.75,1,1.16]){
 await run(shape+' x'+size,{shape,size},({p,d,b,start,tick,until,local,clear,events})=>{
  start();tick(8,'w');tick(60,'wj');
  if(shape==='ball'&&size>1){
   assert(p.groundCollider===b.colliders[2]);
   tick(4);until(()=>p.grounded&&Math.abs(local(p.pos).z)>1.5,'a');
  }else{
   assert(p.groundCollider===d.colliders[4]&&events.includes('ledgeVault'));
  }
  clear();
 });
}
for(const scale of [.8,1.15]){
 await run('player x'+scale,{scale},({p,d,b,start,tick,clear,until,local})=>{
  start();tick(8,'w');tick(70,'wj');tick(12);
  assert.equal(p.scale,scale);
  if(scale>1){
   assert(p.groundCollider===b.colliders[2]);until(()=>p.grounded&&Math.abs(local(p.pos).z)>1.5,'d');
  }else assert(p.groundCollider===d.colliders[4]);
  clear();
 });
}
await run('obstructed pull-up, shimmy clear',{beam:'canopy'},({p,local,approach,tick,until,top})=>{
 approach(false);tick(12,'j');assert.equal(p.state,'ledge');
 tick(10,'d');assert(local(p.pos).z>.41,'shimmy stalled');
 until(()=>p.state==='climb','j');top();
});
await run('closing obstacle',{beam:'closing'},({w,p,approach,tick,clear})=>{
 const c=w.entities.find(e=>e.part.id==='beam').colliders[0];
 c.enabled=false;approach(false);c.enabled=true;tick(1);
 assert.equal(p.state,'fall');clear();
});
await run('custom release binding',{noPlant:true},({w,p,approach,tick,hints,clear})=>{
 const b=w.input.bindings;
 try{
  assert(b.assign('action','KeyV',{context:'climb',slot:'b',mode:'replace'}).ok);
  approach(false);
  const html=hints()[0]?.[2]||'';
  assert(html.includes('>V<')&&html.includes('let go'),html);
  tick(1,'v');assert.equal(p.state,'fall');clear();
 }finally{b.resetAction('action','climb')}
});
for(const locked of [false,true]){
 await run(locked?'bars':'walk through',{locked,enter:!locked},({d,p,start,tick,local})=>{
  start(0,3.7,180);tick(30);tick(40,'w');
  assert.equal(d.colliders[3].enabled,locked);
  if(locked)assert(!d.used&&local(p.pos).z>.85);
  else {assert(d.used);assert.equal(calls[0]?.to,'game:w1-c4')}
 });
}
console.log('Door and topiary',count,'passed',failed,'failed');if(failed)process.exitCode=1;
