// Four gravity directions, four currents, no scripts or special runtime.
// --write emits the editable share fixture. Both routes use the imported file.
import {V,part,run,tick,suite,round,assert} from './common.mjs';
import {exportLevel,exportFile,readShare} from '../../../src/core/share/index.js';
import {readFile,writeFile} from 'node:fs/promises';
const parts=[part('start','start',[0,-.8,-10])];
const colors=['#28bcae','#41a0ff','#7b75f0','#55ced5'],directions=['down','right','up','left'];
const axis=new V(0,0,1);
for(let i=0;i<4;i++){
 const z=i?12*i-6:-10,length=i?12:20,a=i*Math.PI/2;
 const at=([x,y,dz])=>new V(x,y,z+dz).applyAxisAngle(axis,a).toArray().map(round);
 const group=['Lagoon','Grotto','Twilight','Daybreak'][i];
 const add=(id,type,p,props={},scale)=>{
  const tilt=i?{$motion:{kind:'spin',axis:'z',phase:i/4,period:6,channel:'unroll'}}:{};
  parts.push(part(id+i,type,at(p),{$group:group,...props,...tilt},scale));
 };
 parts.push(part('field'+i,'gravity_field',[0,-7,z],
  {direction:directions[i],group,priority:i},[1.2,1.4,length/12]));
 add('pool','water',[0,-5,0],{flow:[0,2.5,3.5,4][i],tint:colors[i],surface:'calm'},[2.5,10,length/4+.003]);
 for(const side of [-1,1]){
  const dz=side*3;
  add('reef'+side,'tide_reef_block',[side*3.55,-4.65,dz],{},[1.2,1.18,1.55]);
  add('fan'+side,'tide_coral_fan',[side*3.48,-2.46,dz-.6],{},[1.4,1.65,1.45]);
  add('kelp'+side,'tide_kelp',[side*4,-4.6,-dz],{},[1.1,2.05,1.1]);
  add('weed'+side,'tide_kelp',[side*3.7,-4.62,side*.5],{},[1,1.35,1]);
 }
 // Rising arches and the corner pearls turn with the bed of each chamber.
 add('arch','tide_sea_cave_arch',[0,-4.52,i?2:5],{},[1.12,1.95,.88]);
 const side=i%2===0?1:-1;
 add('air','bubble_stream',[side*1.7,-4.63,-1],{air:true,lift:0},[1,1.5,1]);
 const bonus=at([side*1.7,-.8,-1]);
 parts.push(part('pearl'+i,'big_coin',bonus));
}
for(let z=-7;z<=31;z+=3){
 const a=(Math.floor(z/12)+1)*Math.PI/2;
 parts.push(part('coin'+z,'coin',new V(0,-.5,z).applyAxisAngle(axis,a).toArray().map(round)));
}
parts.push(part('star','goal_star',[-1,0,33.5]));
const level={version:1,name:'Corkscrew Reef',parts,settings:{
 sky:'day',killY:-32,timeLimit:0,objectives:[{type:'reach_goal',label:'Ride the four currents to the star'}],objectiveMode:'all'}};
const note='Swim forward through four turning tide pools. Follow the small coins, or slalom to the bubble vents for four big coins and fresh air.';
const {env}=await exportLevel(level,{note});
const file=await exportFile(env,{compact:false});
const legacy=process.argv.includes('--legacy');
const path=new URL('../../../docs/qa/release/build45/flight/'+(legacy?'during/corkscrew-reef-1ef1y7d.level.toybox':file.name),import.meta.url);
if(process.argv.includes('--write')&&!legacy)await writeFile(path,file.text+'\n');
const saved=await readShare(await readFile(path));
const portable=await readShare((await exportLevel(saved.level)).code);
assert.equal(saved.hash,portable.hash);
assert.equal(saved.hash,legacy?'1ef1y7d':(await readShare(file.text)).hash);
assert.deepEqual(saved.warnings,[]);
assert.deepEqual(portable.warnings,[]);
assert.equal(saved.level.parts.length,parts.length);
console.log(JSON.stringify({name:file.name,hash:saved.hash,parts:saved.level.parts.length}));
const cases=[];
for(const hz of process.argv.includes('--quick')?[60]:[20,30,60,120])cases.push(['course '+hz+'Hz',()=>run([],(w,p)=>{
 tick(w,Math.round(hz*.4),hz);
 w.input.simulateKey('KeyW',true);
 const fields=new Set(),pools=new Set(),speeds=[0,0,0,0];
 let dry=0,error=0;
 for(let i=0;i<hz*10&&!w.game.finished;i++){
  const z=p.pos.z;tick(w,1,hz);
  if(p.dead||p.state!=='swim')dry++;
  const id=p.body.water?.body?.id;
  if(id)pools.add(id);
  fields.add(p.gravityFrame?.field?.id||'down');
  if(id?.startsWith('pool')){
   const index=+id.at(-1);
   speeds[index]=Math.max(speeds[index],(p.pos.z-z)*hz);
  }
  error=Math.max(error,p.model.root.position.distanceTo(p.pos));
 }
 const coins=w.game.coins;
 return {goal:w.game.finished,time:round(w.ctx.time),pos:p.pos.toArray().map(round),coins,dry,fields:[...fields],pools:[...pools],
  speeds:speeds.map(round),error:round(error),ok:w.game.finished&&!dry&&coins===(legacy?23:13)&&pools.size===4&&fields.size===4&&error<.001};
},hz===60?saved.level:portable.level)]);
// Drive with keys only. Sweep back left for the first pearl, then steer
// toward the local vent and back to the middle before each quarter turn.
for(const hz of process.argv.includes('--quick')?[60]:[20,30,60,120])cases.push(['slalom '+hz+'Hz',()=>run([],(w,p)=>{
 tick(w,Math.round(.4*hz),hz);
 const targets=Array.from({length:4},(_,i)=>w.byId.get('pearl'+i));
 const air=new Set(),pearls=new Set(),keys=new Map();
 const key=(code,on)=>{
  if(keys.get(code)!==on){w.input.simulateKey(code,on);keys.set(code,on)}
 };
 let dry=0;
 for(let i=0;i<14*hz&&!w.game.finished;i++){
  const local=v=>p.gravityFrame?v.clone().applyQuaternion(p.gravityFrame.inv):v;
  const pool=p.body.water.body.id,index=+pool.at(-1);
  // The pre-alignment file placed its second pearl beyond the vent and
  // its fourth one close to the centre. Visit both even if one triggers
  // on the way into the chamber.
  const got=targets[index].collected;
  const vent=index%2?-1.55:1.55;
  const aim=got&&air.has(pool)?0:legacy&&!got&&index===1?-2.2:vent;
  const change=aim-local(p.pos).x-.13*local(p.vel).x;
  key('KeyA',change>.23);key('KeyD',change<-.23);
  key('KeyW',!!(index||got));key('KeyS',!index&&!got&&p.pos.z>-10.65&&i<.25*hz);
  tick(w,1,hz);
  if(p.state!=='swim'||p.dead)dry++;
  if(p.body.water?.air)air.add(p.body.water.body.id);
  if(targets[index].collected)pearls.add(index);
 }
 const coins=w.game.coins;
 return {goal:w.game.finished,time:round(w.ctx.time),coins,dry,pearls:[...pearls],air:[...air],
  ok:w.game.finished&&!dry&&coins>=40&&pearls.size===4&&air.size===4};
},hz===60?saved.level:portable.level)]);
await suite(cases);
