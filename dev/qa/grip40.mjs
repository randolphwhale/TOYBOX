// Secondary controls and moving pieces. Press physical keys through Input.
// Only the moving-obstacle cases change the level after play begins.
import assert from 'node:assert/strict';
import {engine,makeWorld} from './lib.mjs';
import {Hints} from '../../src/ui/hud/extras.js';
const {registry}=await engine();await registry.ensureAll();
let passes=0,failures=0,serial=0;
const part=(type,pos,props={},scale=[1,1,1],yaw=0,id=type+ ++serial)=>({type,id,pos,props,scale,yaw,rot:0});
function setup(type,opts={}) {
 const {height=6,yaw=0,deck=false,motion=null,moves={},extra=[]}=opts;
 const group=motion?{$group:'Cradle'}:{},rad=yaw*Math.PI/180;
 const at=(d,y=0)=>[Math.sin(rad)*d,y,Math.cos(rad)*d];
 const pieces=[part('start',at(-1.85),{},undefined,yaw),part('block',[0,-1,0],{},[20,1,20]),
  part(type,[0,0,0],{...group,height,length:height,width:type==='ladder'?.9:4,...(motion?{$motion:motion}:{})},undefined,yaw,'grip')];
 if(deck)pieces.push(part('block',at(2.1),group,[3,height,2],yaw,'deck'));
 return {version:1,name:type,settings:{killY:-30},ext:{v:3,player:{moves}},parts:[...pieces,...extra]};
}
async function scenario(name,l,run){
 const w=await makeWorld(l),p=w.player,i=w.input,events=[],samples=[];
 const key=(k,on=true)=>i.simulateKey(k,on);
 const step=()=>{
  const prev=p.pos.clone(),last=p.state;
  w.update(1/60);const frame={state:p.state,last,t:+w.ctx.time.toFixed(2),pos:p.pos.toArray().map(x=>+x.toFixed(3)),d:p.pos.distanceTo(prev)};
  samples.push(frame);if(process.env.TRACE===name&&last!==p.state)console.log(name,frame);
 };
 const tick=(n=1)=>{while(n-->0)step()};
 const wait=(fn,seconds=2.8,desc='')=>{for(let n=0;n<seconds*60&&!fn();n++)step();assert(fn(),desc+' '+fn+' '+JSON.stringify(samples.at(-1)))};
 const tap=code=>{key(code);tick();key(code,false)};
 const reach=(kind='net',y=2)=>{key('KeyW');wait(()=>p.state===kind&&p.pos.y>=y);key('KeyW',false);tick(3)};
 const hint=()=>Hints.prototype.rows.call({ctx:w.ctx}).map(x=>x[2].replace(/<[^>]+>/g,'')).join(' ');
 const bind=(action,code)=>i.bindings.bind(action,code,{context:'climb',slot:['action','attack'].includes(action)?'b':'a'});
 const old=i.bindings.scheme;
 try{
  i.bindings.setScheme('th');tick(26);
  w.ctx.events.on('playerMove',e=>events.push(e.name));
  await run({p,i,w,key,tap,reach,wait,tick,samples,events,hint,bind});
  assert(!p.dead&&!w._pErr&&!w.entities.some(e=>e._errd));passes++;console.log('PASS',name);
 }catch(e){failures++;console.error('FAIL',name,e.message.slice(0,160),e.stack.split('\n')[1]?.trim())}
 finally{i.simulateBlur();i.bindings.resetContext('climb');i.bindings.setScheme(old);w.dispose()}
}
await scenario('remap at first visible ladder frame',setup('ladder'),({p,key,tap,wait,bind,hint})=>{
 bind('action','KeyM');key('KeyW');wait(()=>p.state==='ladder');assert(hint().includes('M'),hint());tap('KeyM');assert(!p.climb);
});
await scenario('close upgrade bench',setup('ladder',{extra:[part('cb_rank_bench',[1.8,2,-.42],{},undefined,0,'bench')]}),({w,p,tap,reach,tick})=>{
 reach('ladder');const b=w.byId.get('bench');assert(b.near,'bench out of range');tap('Enter');tick(8);assert(!p.climb&&!b.cd,'stole release');
});
for (const scheme of ['th','km'])await scenario('armed net '+scheme,setup('climb_net'),({i,p,w,tap,reach,tick,events,hint})=>{
 i.bindings.setScheme(scheme);const e=w.ctx.equipment,id='base_toy_blaster';e.give(id);assert.equal(e.active,id);
 reach();const rounds=()=>e.ammo(id)+e.clip(id);const n=rounds();
 assert(hint().includes('spin through'),hint());
 if(scheme==='km'){i.testPointerLock=true;i.simulateMouse(0,true);tick();i.simulateMouse(0,false)}else tap('Slash');
 tick(24);assert(p.climb?.side===1,'turn failed');assert.equal(rounds(),n);assert.equal(events.filter(x=>x==='spin').length,1);
 assert.equal(e.active,id);assert(!p.loadout.swing);
});
await scenario('rebound slide spin jump and drop',setup('climb_net'),({p,key,wait,tap,reach,tick,hint,bind})=>{
 for(const [a,k] of [['action','KeyM'],['attack','KeyL'],['jump','KeyU'],['crouch','KeyH']])bind(a,k);
 reach('net',3.6);const bar=hint();
 assert(['M','L','U','H'].every(k=>bar.includes(k)),bar);
 tap('KeyL');tick(22);assert(p.climb?.side===1);key('KeyH');tick(12);key('KeyH',false);
 assert(p.vel.y<-6&&p.climb);tap('KeyU');assert(!p.climb&&p.vel.y>10);
});
await scenario('maker disabled',setup('climb_net',{moves:{jump:false,spin:false}}),({p,tap,tick,reach,hint})=>{
 reach();assert(!/jump off|spin/.test(hint())&&/let go/.test(hint()),hint());
 tap('Space');tap('Slash');tick(23);assert(p.climb?.side===-1);tap('KeyE');assert(!p.climb);
});
for (const mode of ['thin wall','thick deck','holds']) {
 const l=mode==='holds' ? setup('climb_wall',{yaw:180}) : setup('climb_net',{deck:mode==='thick deck',extra:mode==='thin wall'?[part('block',[0,0,.03],{},[3,5,.01])]:[]});
 if(mode==='holds'){l.parts[0].pos=[0,0,-1.8];l.parts[0].yaw=0;l.parts[0].rot=0}
 await scenario(mode,l,({p,tap,reach,tick,hint,events})=>{
  reach();const pos=p.pos.clone(),side=p.climb.side;assert(!/spin through/.test(hint()),hint());tap('Slash');tick(23);
  assert(p.climb?.side===side&&p.pos.distanceTo(pos)<.01);assert(events.includes('spin'));
 });
}
for(const type of ['ladder','climb_net']){
 const kind=type==='ladder'?'ladder':'net';
 for(const direction of ['KeyA','KeyD'])await scenario(type+' side leap '+direction,setup(type),({p,key,tap,reach})=>{
  reach(kind);key(direction);tap('Space');assert(!p.climb&&p.vel.y>9&&p.vel.x*(direction==='KeyD'?-1:1)>4);
 });
 await scenario(type+' jump at edge',setup(type,{deck:true}),({p,key,tap,reach,wait})=>{
  reach(kind,4.25);tap('Space');wait(()=>p.grounded);assert.equal(p.pos.y,6);
 });
 await scenario(type+' lower from deck',setup(type,{deck:true}),({p,key,tap,tick,reach,wait,samples})=>{
  key('KeyW');wait(()=>p.state==='climbUp');key('KeyW',false);wait(()=>p.grounded);tick(25);
  const begin=samples.length;tap('ShiftLeft');wait(()=>p.state===kind);
  assert(p.pos.z<0&&p.pos.y<4.6);assert(Math.max(...samples.slice(begin).map(r=>r.d))<.2);tick(4);assert.equal(p.state,kind);
 });
 await scenario(type+' low headroom',setup(type,{deck:true,extra:[part('block',[0,7.25,.1],{},[4,1,2])]}),({p,key,tick,tap})=>{
  key('KeyW');tick(148);assert.equal(p.state,kind);assert(p.pos.y<4.6&&p.pos.z<0);tap('KeyE');tick(20);assert(!p.climb&&p.pos.y<3);
 });
 await scenario(type+' loses deck',setup(type,{deck:true}),({p,w,key,wait,tick})=>{
  key('KeyW');wait(()=>p.state==='climbUp');tick(6);key('KeyW',false);
  const deck=p.climb.top.high.c;assert.equal(deck.owner,w.byId.get('deck'));deck.enabled=false;
  tick(5);assert(!p.climb&&p.state==='fall');assert(!p.grounded&&p.pos.y<6);
 });
}
for(const type of ['ladder','climb_net','climb_pole']){
 const kind=type==='ladder'?'ladder':type==='climb_net'?'net':'pole';
 for (const yaw of [0,37,90,180,270])await scenario(type+' yaw '+yaw,setup(type,{deck:kind!=='pole',yaw}),({p,key,wait,samples,tap,tick})=>{
   key('KeyW');wait(()=>p.state==='climbUp',4);key('KeyW',false);wait(()=>p.grounded||p.state==='polePerch');
   assert(Math.abs(p.pos.y-6)<.02);assert(Math.max(...samples.filter(x=>x.state==='climbUp').map(x=>x.d))<.19);
   if(kind==='pole'){tap('KeyE');tick(34);assert(!p.climb&&p.pos.y<4.6)}
 });
 for(const [label,motion] of Object.entries({
   lift:{kind:'line',pts:[[0,0,0],[0,2,0]],period:4,ease:'smooth',mode:'pingpong',delay:.9,rigid:true},
   shift:{kind:'line',pts:[[0,0,0],[2,0,0]],period:5,ease:'smooth',mode:'pingpong',delay:.9,rigid:true},
   pivot:{kind:'spin',axis:'y',period:12,delay:.9,rigid:true}
 })) await scenario(type+' '+label,setup(type,{deck:kind!=='pole',motion}),({p,w,key,wait,tick,samples})=>{
  key('KeyW');wait(()=>p.state==='climbUp',4);key('KeyW',false);
  const holder=w.byId.get('grip'),at=holder.pos.clone(),yaw=holder.yaw;
  wait(()=>p.grounded||p.state==='polePerch');
  assert(at.distanceTo(holder.pos)>.05||Math.abs(holder.yaw-yaw)>.04,'stationary fixture');
  const expected=holder.pos.y+6;assert(Math.abs(p.pos.y-expected)<.03,'top height '+p.pos.y+' vs '+expected);
  tick(10);assert(p.grounded||p.state==='polePerch');assert(Math.max(...samples.filter(x=>x.state==='climbUp').map(x=>x.d))<.24);
 });
}
// Looking through an open mesh works from either face. Deliberate orbit
// chooses the other face, but the move itself leaves screen axes intact.
for(const side of [0,1,-1])await scenario('camera and net '+side,setup('climb_net'),({w,p,tap,reach,key,tick})=>{
 reach('net',3);const cam=w.camera,focus=cam.yaw,delta=()=>Math.acos(Math.cos(cam.yaw-focus));
 if(side){
  const k=side===1?'ArrowRight':'ArrowLeft';
  key(k);for(let j=0;j<134&&delta()<2.88;++j)tick();key(k,false);
  assert(delta()>2.65,'manual turn never reached the other face '+delta());tick(145);
 }
 for (const target of [1,-1]) {
  tap('Slash');tick(110);assert.equal(p.climb?.side,target);
  assert((side ? Math.PI-delta() : delta())<.12,'unwanted orbit '+delta());
 }
});
await scenario('launch while balancing',setup('climb_pole'),({p,key,tap,tick,wait,events})=>{
 key('KeyW');wait(()=>p.state==='climbUp');key('KeyW',false);tick(6);tap('Space');wait(()=>p.state==='jump3');
 assert(p.vel.y>15);assert.equal(events.filter(e=>e==='poleTopJump').length,1);
});
await scenario('bars release',setup('monkey_bars'),({p,key,tap,wait,hint})=>{
 key('Space');wait(()=>p.state==='bars');assert(/swing off/.test(hint()));tap('KeyE');assert(!p.climb&&p.state==='fall');
});
await scenario('rope release',setup('climb_rope'),({p,key,tap,wait,tick})=>{
 key('KeyW');wait(()=>p.state==='rope');tick(8);const c=p.climb.collider;tap('KeyE');assert(!p.climb&&!c.owner.rider);
});
// The proximity fallback on a coin or a flag can hide a missing contact.
// Observe the public overlap callback independently, including first entry.
for (const type of ['ladder','climb_net','climb_pole']) {
 const kind=type==='ladder'?'ladder':type==='climb_net'?'net':'pole';
 const extra=[part('coin',[0,3.6,-.42]),part('checkpoint',[0,3.8,-.42],{flagOutput:'summit'},undefined,0,'flag')];
 await scenario(type+' flag and coin',setup(type,{extra}),({w,p,key,wait,tick})=>{
  const checkpoint=w.byId.get('flag'),contact=checkpoint.onPlayerContact,seen=[];
  checkpoint.onPlayerContact=function(pl,touch,ctx){seen.push([pl.state,touch.first]);contact.call(this,pl,touch,ctx)};
  key('KeyW');wait(()=>p.state===kind&&p.pos.y>=3.9);key('KeyW',false);tick(24);
  assert.equal(w.game.coins,1);assert(checkpoint.on&&w.ctx.signals.get('summit'));
  assert(seen.length>=12&&seen.every(([who,first],idx)=>who===kind&&first===(idx===0)),'missing or repeated flag entry '+JSON.stringify(seen.slice(0,4)));
 });
 const lava=part('lava',[0,4.25,0],{},[.6,.25,.6],0,'pool');
 for(const enabled of [true,false])await scenario(type+' lava '+enabled,setup(type,{extra:[lava]}),({w,p,key,wait,tick})=>{
  const h=w.game.hearts;
  if(!enabled)w.byId.get('pool').setCollidersEnabled(false);
  key('KeyW');wait(()=>p.state===kind&&p.pos.y>=1.6);
  wait(()=>w.game.hearts<h||p.pos.y>=4);key('KeyW',false);
  assert.equal(w.game.hearts,h-Number(enabled));
  if(enabled){assert(!p.climb&&p.vel.y>10);tick(6);assert.equal(w.game.hearts,h-1)}
  else assert.equal(p.state,kind);
 });
}
console.log('Grip controls and edge cases',passes,'passed',failures,'failed');if(failures)process.exitCode=1;
