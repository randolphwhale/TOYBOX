// Circuit effects go through the normal controller and substep. The
// benefit has to be measurable on the course, not just on a timer.
import assert from 'node:assert/strict';
import {engine,makeWorld,setInput,stubInput,seedRandom} from './lib.mjs';
import {boostPlayer} from '../../src/systems/racing.js';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,id=type,props={})=>({type,id,pos,props,rot:0,yaw:0,scale:type==='block'?[420,1,420]:[1,1,1]});
const basic=['kart','kart_racer','champ_race_kart','meadow_vh_clover_kart','hoverboard','travel_trotter'];
const classes=['sprocket','dirt_hornet','gravel_gremlin','hoverbike','motorboat','bathy_bulb',
  'puddlejumper','corps_chopper','paper_glider','beam_tank','tall_order','minecart','toboggan','driftbloom','rocket_pod'].map(s=>'vh_'+s);
const types=[...basic,'boat','glider',...classes];
const round=v=>+v.toFixed(2);
let failures=0,n=0;
const test=async(name,fn)=>{
 try{n++;const result=await fn();console.log('PASS',name,result||'')}
 catch(e){failures++;console.log('FAIL',name,e.message.replace(/\s+/g,' ').slice(0,155),e.stack.match(/circuit46.mjs:\d+:\d+/)?.[0]||'')}
};
async function ride(type,mode,fn){
 seedRandom(46);
 const water=['vh_motorboat','vh_bathy_bulb','boat'].includes(type);
 const glider=['glider','vh_paper_glider'].includes(type);
 const y=glider?40:water?.1:.05;
 const parts=[part('start',[0,y,-2]),part('block',[0,water?-15:-1,0]),part(type,[0,y,0],'kart',{railShape:'straight',railLength:120})];
 if(water)parts.push(part('water_sea',[0,0,0]));
 if(mode==='pad')parts.push(part('circuit_boost_pad',[0,0,4],'pad'));
 if(mode==='item')parts.push(part('circuit_start_gate',[12,0,6],'gate',{autoStart:false}),part('circuit_item_box',[-10,0,0],'box'));
 const w=await makeWorld({version:1,name:'Roaring start',parts,settings:{hero:'pip'}});
 const c=w.ctx,p=w.player,inp=stubInput();setInput(w,inp);
 const get=id=>w.entities.find(e=>e.part?.id===id),m=get('kart'),gate=get('gate'),box=get('box');
 const tick=(n=1)=>{while(n-->0)w.update(1/60)};
 const top=()=>[m.rec?.gait?.run,m.max,m.S?.top,m.kb?.topBase({}),m.kb?.topMul];
 const speed=()=>Math.abs(m.spd??m.speed??0);
 const item=(value=.1)=>{
   const rnd=Math.random;
   try{Math.random=()=>value;assert(box.take(p))}finally{Math.random=rnd}
 };
 const use=()=>{inp.cast.pressed=true;tick()};
 try{
   assert(m?.mountable,'missing ride');assert(p.mount(m));const initial=top();
   const res=await fn({w,c,p,m,gate,box,tick,top,speed,inp,item,use});
   assert(!w._pErr&&!w.player._loErr&&!w.entities.some(e=>e._errd)&&!m.cls?._err,'entity update threw');
   assert(m.pos.toArray().every(Number.isFinite)&&Number.isFinite(speed()),'finite pose');
   assert.deepEqual(top(),initial,'base limit was changed');
   return res;
 }finally{w.dispose()}
}
function drive(state){
 const {inp,m}=state,cls=m.cls?.id;
 inp.move.z=['plane','rocket'].includes(cls)?0:1;
 inp.jump.held=['plane','rocket','heli','airship'].includes(cls);
}
async function compare(type,withBoost){
 return ride(type,'plain',s=>{
   const {c,p,m,tick,inp,speed,top}=s;drive(s);
   tick(m.cls?.id==='rail'?45:120);
   const before=m.pos.clone(),first=speed(),base=top();
   if(withBoost)boostPlayer(c,1.1,1.65);
   tick(51);const distance=m.pos.distanceTo(before),v=speed();
   assert(p.mounted===m,'fell off');assert.deepEqual(top(),base);
   tick(17);assert(!(c._boostFx>1e-6),'boost failed to expire');
   return {distance,first,v};
 });
}
for(const type of types)await test(type+' cruise',async()=>{
 const normal=await compare(type,false),turbo=await compare(type,true);
 const log=normal.first.toFixed(1)+' m/s • distance '+round(normal.distance)+' → '+round(turbo.distance)+' • speed '+round(normal.v)+' → '+round(turbo.v);
 assert(turbo.distance>normal.distance+.075||turbo.v>normal.v+.2,log);
 return log;
});
for(const type of basic){
 await test(type+' crossing pad',()=>ride(type,'pad',({c,m,tick,inp,speed})=>{
   inp.move.z=1;
   for(let k=0;k<180&&!c._boostFx;k++)tick();
   assert(c._boostFx>0,'never collected');
   const prior=speed();tick(20);const after=speed();
   assert(after>prior+.2||after>=(m.max||m.S?.top||m.rec?.gait?.run||m.kb?.topBase({})) * 1.1,'no acceleration');
   assert(m.pos.z>6,'still in the pad');tick(80);assert(!(c._boostFx>0),'pad left a stale effect');
   return round(prior)+' → '+round(after)+' m/s';
 }));
 await test(type+' item at rest, held, steering and brake',()=>ride(type,'item',({c,m,tick,inp,speed,item,use})=>{
   tick(8);item();assert.equal(c._kartItem?.id,'turbo');use();assert.equal(c._kartItem.n,2);
   const start=m.pos.clone();tick(15);assert(m.pos.distanceTo(start)>.2,'no initial thrust');
   inp.move.z=1;const base=m.yaw;inp.move.x=.5;tick(12);
   assert(Math.abs(m.yaw-base)>.02,'steering ignored');inp.move.x=0;
   const high=speed();use();tick(4);const twice=speed();
   const top=m.max||m.S?.top||m.rec?.gait?.run||m.kb?.topBase({});
   assert(twice<=top*1.9,'stacked boost speed');assert(c._boostFx<=1.1,'stacked duration');
   inp.move.z=-1;tick(15);const low=speed();
   assert(low<twice-.2||m.isMount&&!(c._boostFx>0),'brake ignored');
   assert.equal(c._kartItem?.n,1);return [high,twice,low].map(round).join(' → ')+' m/s';
 }));
 await test(type+' paused and dismounted Star Dash',()=>ride(type,'item',({c,p,w,m,gate,tick,inp,item,use,top})=>{
   inp.move.z=1;tick(5);item(.96);assert.equal(c._kartItem.id,'star');
   c.paused=true;use();assert.equal(c._kartItem?.n,1,'spent in a menu');c.paused=false;use();
   assert(!c._kartItem);tick(9);assert(c._starDash>2.6);
   const t=c._starDash,old=m.pos.clone(),max=top();
   c.paused=true;tick(20);assert.equal(c._starDash,t);assert(m.pos.distanceTo(old)<1e-6,'moved during dialogue');
   c.paused=false;tick(4);assert(c._starDash<t);
   p.dismount(true);tick(2);assert(!(c._boostFx>0));assert(!(c._starDash>0));assert.deepEqual(top(),max);
   assert(p.mount(m));tick();assert(!(c._boostFx>0));assert.deepEqual(top(),max);
   w.despawn(gate);assert(!c.racing);
 }));
}
await test('picked-up boost survives cancelling the Circuit effect',()=>ride('kart_racer','item',({p,m,tick,item,use})=>{
 tick(6);assert(m.boost(.47,2.4,'ring'));item();use();tick(5);
 assert.equal(m.kb.boostK,.47);assert(m.kb.boostT>2);p.dismount(true);tick();
 assert(m.kb.boostT>2);assert.equal(m.kb.boostK,.47);
}));
await test('unrelated gate removal clears the star, leaves the ride setup intact',()=>ride('champ_race_kart','item',({w,c,m,gate,tick,item,use})=>{
 tick(5);item(.96);use();tick(8);assert(c._starDash>2);
 w.despawn(gate);tick(210);assert(!(c._starDash>0));assert(!(c._boostFx>0));
}));
console.log('Circuit',n-failures,'of',n);
if(failures)process.exitCode=1;
