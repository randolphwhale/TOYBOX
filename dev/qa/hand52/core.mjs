// Short fresh worlds with a real player, equipment stand, projectiles and contacts.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput,seedRandom,opt} from '../lib.mjs';
import {getProjectile} from '../../../src/systems/api.js';
seedRandom(52001);
export const {registry,THREE:T}=await engine();await registry.ensureAll();
export const V=T.Vector3,bat='champ_baseball_bat',racket='champ_tennis_racket',cricket='champ_cricket_bat';
export const part=(type,pos,scale=[1,1,1],props={},yaw=0)=>({type,id:type+'_'+pos.join('_'),pos,scale,yaw,rot:0,props});
const only=opt('only','');
const failures=[];
let n=0;

export async function test(label,id,fn,{extra=[],first=false,hz=60,setup,level,profile}={}){
 if(only&&!label.includes(only))return;
 const w=await makeWorld(level??{name:'Home plate',version:1,settings:{sky:'day'},
  ext:{view:{preset:first?'first':'free'}},
  parts:[part('start',[0,.1,0]),part('block',[0,-2,0],[45,2,45]),part('gear_'+id,[0,.1,0]),...extra]});
 const c=w.ctx,p=w.player,lo=p.loadout,eq=c.equipment,f=c.firstPerson,i=profile?w.input:stubInput(),events=[];
 const tick=(k=1)=>{while(k-->0){w.update(1/hz);if(!profile)i.clearEdges()}};
 const down=(k=1,action='attack')=>{const b=i[action]??={};b.pressed=b.held=true;tick(k)};
 const up=(k=1,action='attack')=>{const b=i[action]??={};b.held=false;b.released=true;tick(k)};
 const tap=(k=1,action='attack')=>{down(k,action);up(1,action)};
 const dummy=(x=0,z=7,y=0)=>{
  const e=c.spawn('enemy_walker',{pos:[x,y,z]});
  e.update=e.onPlayerContact=()=>{};e.noContact=e.noSeparate=true;
  e.body.radius=.4;e.body.height=2;e.tape=[];
  e.onHit=h=>{e.tape.push({...h});return true};
  return e;
 };
 const fire=(target,{type='champ_pingpong_shot',t=.108,x=0,z,y=1,speed,v=[0,0,-1]}={})=>{
  const rec=getProjectile(type);assert(rec,type);
  const s=speed||rec.speed;
  const from=new V(x,y+(rec.gravity||0)*t*t*.5,z??1.42+t*s);
  return c.combat.fire(type,{owner:target,from,dir:new V(...v),speedMul:s/rec.speed,aimed:true});
 };
 for(const name of ['batted','perfect','chargeFull','weaponSwing','weaponSpecial','flourish','spellCast'])c.events.on(name,e=>events.push({name,t:c.time,...e}));
 if(profile){
  i.bindings.reset(profile);i.family=profile==='kbm'?'km':'th';i.testPointerLock=true;
 }else setInput(w,i);
 n++;
 try{
  setup?.(w);
  tick(Math.ceil(.3*hz));
  assert.equal(eq.active,id);assert.equal(!!f?.active,first);assert(p.grounded);
  if(first&&!level){f.pitch=f.yaw=0;tick(2)}
  await fn({c,w,p,lo,eq,i,f,tick,tap,down,up,dummy,fire,events,hz});
  assert(!w._pErr&&!p._loErr&&!w.entities.some(e=>e._errd),'engine exception');
  console.log('PASS',label);
 }catch(err){
  failures.push(label);console.log('FAIL',label,'·',String(err.message).slice(0,127).replace(/\s+/g,' '));
  if(process.argv.includes('--stack'))console.log(err.stack?.split('\n').slice(0,5).join('\n').slice(0,430));
 }finally{if(profile)i.bindings.reset('auto');w.dispose()}
}
export function finish(){
 console.log(n-failures.length,'passed of',n);
 if(failures.length||!n)process.exitCode=1;
}
