import {currentRoom,memoryPolicy} from './Areas.js';
import {snapshotCarry,restoreCarry} from '../systems/hub.js';
const kitKeys={pets:['party','battle'],rpg:['growth','bag','bonuses','opened','helpers','crew'],home:['home'],flags:['flags','vars','quests','goals']};
const fields={elapsed:['time'],health:['baseHearts','hearts'],purse:['coins','keys','found']};
const clone=structuredClone;
function key(e){return JSON.stringify([e.part.type,e.part.id])}
// He comes from a place where he starts with another amount (core/health.js): what he found on the way comes along, and he is as well as he was.
function sameHealth(g,was){
 if(Math.abs(was-g.startHearts)>1e-6){const had=g.baseHearts;g.baseHearts=Math.max(1,g.startHearts+had-was);g.hearts=Math.min(g.maxHearts,g.hearts*g.baseHearts/had)}
 const h=g.healthKind;g.hearts=h.points?Math.max(1/h.hit,g._whole(g.hearts)):Math.ceil(g.hearts-1e-6);
}
export function prepareJourney(ctx,source){
 const l=ctx.level,route=source?._journey;
 if(!route&&!l.ext?.atlas)return;
 const policy=memoryPolicy(l,route?.policy);
 if(!Object.keys(policy).length)return;
 const data=source.data,id=route?.level||'test',area=currentRoom(l);
 const records=data.journeys ||= {};
 const store=(name)=>{
  const mode=policy[name];
  if(!['game','level','area'].includes(mode))return null;
  const k=JSON.stringify([name,...(mode==='game'?[]:mode==='level'?[id]:[id,area])]);
  return records[k] ||= {};
 };
 // Kit stores are chosen before the world creates its systems. Their own
 // commit hooks continue to write to the original slot, including on reload.
 const save=Object.create(source),own=Object.create(data);
 // what a system keeps for the first time only now (his clothes, a first record) belongs in the save file as well, not in this area's view of it
 const through=k=>Object.defineProperty(own,k,{configurable:true,enumerable:true,get:()=>data[k],set:v=>{data[k]=v}});
 const view=new Proxy(own,{set(t,k,v){if(!Object.hasOwn(t,k))through(k);t[k]=v;return true}});
 Object.defineProperties(save,{data:{value:view},active:{value:true}});
 for(const k of Object.keys(data))through(k);
 for(const [name,keys] of Object.entries(kitKeys)){
  const dst=!policy[name]||policy[name]==='game'?data:(store(name)||{});
  for(const k of keys)Object.defineProperty(view,k,{enumerable:true,configurable:true,get:()=>dst[k],set:v=>{dst[k]=v}});
  if(name==='flags'&&dst!==data){
   dst.flags ||= {};dst.vars ||= {};
   save.getFlag=k=>Object.hasOwn(dst.flags,k)&&!!dst.flags[k];
   save.setFlag=(k,v=true)=>{Object.defineProperty(dst.flags,k,{configurable:true,enumerable:true,writable:true,value:!!v});return !!v};
   save.getVar=k=>Number.isFinite(dst.vars[k])?dst.vars[k]:0;
   save.setVar=(k,v)=>{Object.defineProperty(dst.vars,k,{configurable:true,enumerable:true,writable:true,value:+v||0});return +v||0};
  }
 }
 ctx.save=save;
 const rules=store('rules');
 const j=ctx.journey={source,policy,store,rules};
 j.seed=()=>ctx.signals.seed(store('signals')?.channels);
 j.seed();
 j.restore=()=>{
   const g=ctx.game,old=store('health')?.maxHearts;
   if(Number.isFinite(old))g.maxHearts=old; // a save from before effects kept the total; now his own hearts are kept, and what effects add is given again
   const purse=store('purse');
   if(purse&&'sparks' in purse){purse.found=purse.coins;purse.coins=purse.sparks;delete purse.sparks} // a save from when shops took sparks: those are his coins now
   for(const [name,keys] of Object.entries(fields))for(const k of keys){
    const v=store(name)?.[k];if(Number.isFinite(v))g[k]=v;
   }
   if(store('health')?.baseHearts)sameHealth(g,store('health').start??3);
   g.countFound(g.found);
   const snap={};for(const k of ['gear','deck','pals'])if(store(k)?.value)snap[k]=clone(store(k).value);
   if(Object.keys(snap).length)restoreCarry(ctx,snap);
   const saved=store('signals');
   if(saved?.channels)for(const [ch,on,n]of saved.channels){
    if(n!=null)ctx.signals.setValue(ch,n);
    ctx.signals.set(ch,on);
   }
   j.watch=[];j.devices=[];
   const loot=store('loot'),foes=store('foes');
   const objects=records[JSON.stringify(['objects',id,area])]||={};
   j.objects=[];
   for(const e of ctx.entities){
     if(!e.part?.id||e.part.props?.$pid||e.part.type==='goal_star')continue;
     const override=e.part.props?.$revisit;
     if(override==='fresh')continue;
     const device=override==='remember'?objects:saved;
     if(device&&e.loadTravel){
       const k=key(e);if(device.devices?.[k])e.loadTravel(device.devices[k]);
       j.devices.push([e,device,k]);
     }
     if(override==='remember'){
       const k=key(e),saved=objects[k];
       if(saved){
         if(e.isProp&&saved.pos?.length===3&&saved.pos.every(Number.isFinite)){
           e.pos.fromArray(saved.pos);e.setPose(e.pos,saved.yaw||0);
         }
         ctx.worldRef.setEntityActive(e,!saved.hidden,{fx:false});
       }
       j.objects.push([e,objects,k]);continue;
     }
     if(e.stock)continue; // reusable stands reset on area entry
     const group=typeof e.collect==='function'&&'collected' in e?loot:e.isActor&&e.isEnemy?foes:null;
     if(!group)continue;
     const k=key(e);
     if(group[k])ctx.worldRef.setEntityActive(e,false,{fx:false});
     else j.watch.push([e,group,k]);
   }
 };
 j.capture=()=>{
   const g=ctx.game;
   for(const [name,keys] of Object.entries(fields)){
     const dst=store(name);if(name==='health'&&dst)delete dst.maxHearts;if(dst)for(const k of keys)if(Number.isFinite(g[k])&&(k!=='hearts'||g[k]>0))dst[k]=g[k];
     if(name==='health'&&dst)dst.start=g.startHearts;
   }
   if(['gear','deck','pals'].some(k=>store(k))){
    const snap=snapshotCarry(ctx);
    for(const k of ['gear','deck','pals'])if(store(k)&&snap[k]!=null)store(k).value=snap[k];
   }
   const sig=store('signals');
   if(sig)sig.channels=ctx.signals.names().map(ch=>[ch,ctx.signals.get(ch),ctx.signals.value(ch)]);
   if(rules){rules.values=ctx.rules?.vars?.all?.()||{};rules.events=ctx.rules?.exportEvents?.()||{}}
   for(const [e,device,k]of j.devices||[])(device.devices||={})[k]=e.saveTravel();
   for(const [e,object,k]of j.objects||[]){
     const v=object[k]={hidden:!!(e.inactive||e.collected||e.dead||e.dying||e.alive===false)};
     if(e.isProp&&!e.carriedBy){v.pos=e.pos.toArray();v.yaw=e.yaw}
   }
   for(const [e,group,k]of j.watch||[])if(e.collected||e.dead||e.dying||e.alive===false&&e.isEnemy)group[k]=true;
 };
}
