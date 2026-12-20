// Real shots against a Builder body on the two arenas. Stop after the
// first registered hit from that weapon. These are not victory trials.
import {engine,makeWorld,setInput,stubInput,seedRandom} from '../lib.mjs';
import {allWeapons,getProjectile} from '../../../src/systems/api.js';
import {weaponInfo} from '../../../src/systems/weapons.js';
import {mission} from './levels.mjs';
import {Pilot} from './drive.mjs';
const {registry}=await engine();await registry.ensureAll();
const only=process.argv.slice(2);
let failed=0,count=0;
for(const rec of allWeapons().sort((a,b)=>a.id.localeCompare(b.id))){
 if(only.length&&!only.includes(rec.id))continue;
 if(!rec.projectile||!weaponInfo(rec)?.combat)continue;
 const raw=getProjectile(rec.projectile)?.hit?.element;
 if(!raw)continue;
 for(const shape of ['moon','column']){
  const expected=raw==='storm'?'shock':raw==='frost'?'ice':rec.id==='tide_net_thrower'?'water':raw;
  const gate=expected==='bloom'?'earth':expected==='silver'?null:expected;
  const props=gate?{pattern:'element_lock',lockElement:gate}:{pattern:'swarm_mother'};
  const {level}=mission('boss_core',shape,{gear:rec.id,props});
  const actor=level.parts.find(p=>p.type==='boss_core');
  actor.pos=[16*Math.cos(.218),0,16*Math.sin(.218)];
  level.parts=level.parts.filter(x=>!['heart','watch_supplies'].includes(x.type));
  const restore=seedRandom(45),input=stubInput(),w=await makeWorld(level);
  const sample={id:rec.id,shape,expected,projectile:rec.projectile,shots:0,hit:null};
  try{
   const a=new Pilot(w,{id:'boss_core',shape,drive(a){a.aim(a.e,.54);a.fire(true,44)}});
   const receive=a.e.onHit;
   a.e.onHit=function(hit,...args){
    if(hit.projectile?.part.type===rec.projectile){
     sample.frame=a.frames;sample.hit=hit.element??null;sample.kind=hit.kind;
    }
    return receive.call(this,hit,...args);
   };
   setInput(w,input);a.i=input;
   while(!a.complete&&!sample.frame&&a.frames<210)a.step();
   sample.shots=a.children[rec.projectile]||0;
   sample.active=w.ctx.equipment?.active;
   sample.open=a.e.openT>0;
   const canonical=({frost:'ice',storm:'shock'})[sample.hit]||sample.hit;
   sample.ok=sample.active===rec.id&&canonical===expected&&sample.shots>0&&(!gate||sample.open);
  }catch(err){sample.error=err.message}
  finally{w.dispose();restore()}
  console.log(JSON.stringify(sample));
  count++;
  if(!sample.ok)failed++;
 }
}
if(failed||!count)process.exitCode=1;
