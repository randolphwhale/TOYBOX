// Check cancellations and natural completion on live spell effects.
// Deliberately schedule riders at known points inside one player frame
// and allow the real World update to run callbacks in the next frame.
import {V,part,room,run,suite,tick,round} from '../flight45/common.mjs';
import {getSpell} from '../../../src/systems/api.js';
import {RIDERS} from '../../../src/systems/spells.js';
import {scenePoint,localPoint} from '../../../src/play/spellSpace.js';
const cases=[];
function audit(w,c){
 const impacts=[],rocks=[],spawn=c.spawn,boom=c.combat.explode;
 c.combat.explode=(pt,...a)=>{impacts.push(scenePoint(c,pt));return boom.call(c.combat,pt,...a)};
 c.spawn=(id,opts)=>{
  const e=spawn(id,opts);
  if(id==='cb_temp_shape'&&opts.props?.shape==='boulder')rocks.push(e.pos.clone());
  return e;
 };
 return {impacts,rocks};
}
for(const face of ['down','right']){
 for(const stop of ['clear','restart','dispose'])cases.push([face+' '+stop,()=>{
  const {parts,at}=room(face);
  return run(parts,(w,p,c)=>{
   tick(w,35);
   const S=c.spells,hurt=p.hurt,provider=c.targetProvider,trace=audit(w,c);
   const tags=['cbDoor','cbMark','cbGloom','shield','levitate','timeslow'];
   let disposals=0,cuts=0;
   w.gravity.run(p,()=>{
    const aim={point:localPoint(c,at(0,0,6))};
    for(const id of ['cb_rewind_mark','cb_shade_door','cb_gloomcloak','cb_gloomcloak','shield_bubble','levitate','time_slow'])
     if(!getSpell(id).cast(p,c,aim,1))throw Error('Setup failed '+id);
    for(const id of ['walkLine','bounce3','boulder'])RIDERS[id].post(S,c,p,aim);
    S.effect({dur:12,tag:'cancelTest',end(e,cut){if(cut)cuts++}});
   },true);
   const ring=S._cbMark.obj,cloak=c.targetProvider;
   ring.material.addEventListener('dispose',()=>disposals++);
   const active=!!ring.parent&&p.hurt!==hurt&&tags.every(t=>S.hasEffect(t))&&w.timeScale<1;
   if(stop==='dispose')w.dispose();
   else if(stop==='restart')w.restart();
   else S.clearEffects();
   const stale=tags.filter(t=>S.hasEffect(t));
   const layer=!!(ring.parent||S._cbDoor||S._cbMark||S.shield||S.timeSlow);
   const count=trace.rocks.length+trace.impacts.length,hook=p.hurt!==hurt;
   // The teams system reinstalls its resolver during restart.
   const target=stop==='clear'?c.targetProvider!==provider:stop==='dispose'?c.targetProvider!=null:
     !c.targetProvider||c.targetProvider===provider||c.targetProvider===cloak;
   const fresh=stop!=='restart'||S!==c.spells&&!w.entities.some(e=>e.part.type==='cb_temp_shape');
   return {active,stale,layer,hook,target,cuts,disposals,count,fresh,
    ok:active&&!stale.length&&!layer&&!hook&&!target&&w.timeScale===1&&cuts===1&&disposals===1&&!count&&fresh};
  });
 }]);
}
for(const order of ['cloak then decoy','decoy then cloak'])for(const first of ['cloak','decoy']){
 cases.push([order+' release '+first,()=>{
  const {parts,at}=room('down');
  return run(parts,(w,p,c)=>{
   tick(w,35);
   const foe={isEnemy:true,pos:at(0,0,4)},ally={isEnemy:true,isPal:true,pos:at(0,0,3)};
   // A countable fallback, independent of changes to team-selection rules.
   const provider=c.targetProvider=()=>p;
   let decoy;
   const cast={
    cloak:()=>getSpell('cb_gloomcloak').cast(p,c,{},1),
    decoy:()=>decoy=c.spawn('cb_decoy',{pos:at(0,0,2),props:{life:4}})
   };
   const release={cloak:()=>c.spells.clearEffects(),decoy:()=>decoy.dispose()};
   for(const name of order.split(' then '))cast[name]();
   const active=c.targetProvider(foe)===(order.startsWith('cloak')?decoy:null)&&c.targetProvider(ally)===p;
   release[first]();
   const fallback=c.targetProvider(foe)===(first==='cloak'?decoy:null)&&c.targetProvider(ally)===p;
   release[first==='cloak'?'decoy':'cloak']();
   const clean=c.targetProvider===provider;
   return {active,fallback,clean,ok:active&&fallback&&clean};
  });
 }]);
}
for(const face of ['down','right','front'])for(const turn of [false,true]){
 cases.push([face+(turn?' changed':' unchanged')+' timed strikes',()=>{
  const {parts,at}=room(face);
  Object.assign(parts[1].props,{signal:'change',override:face==='down'?'right':'down'});
  return run(parts,(w,p,c)=>{
   tick(w,50);const S=c.spells,trace=audit(w,c),expected=[],target=at(0,0,6);
   w.gravity.run(p,()=>{
    const aim={point:localPoint(c,target)};
    for(const id of ['walkLine','bounce3','boulder'])RIDERS[id].post(S,c,p,aim);
    for(const z of [7,10,13,16])expected.push(scenePoint(c,p.pos.clone().add(new V(0,0,z))));
    for(const z of [4,8])expected.push(scenePoint(c,aim.point.clone().add(new V(0,0,z))));
   },true);
   if(turn)w.signals.set('change',true);
   tick(w,252);
   const miss=Math.max(...expected.map(v=>Math.min(...trace.impacts.map(u=>u.distanceTo(v)))));
   const rock=trace.rocks[0]?.distanceTo(target);
   return {count:trace.impacts.length,rock:round(rock),miss:round(miss),
    ok:trace.impacts.length===6&&trace.rocks.length===1&&miss<.001&&rock<.001};
  });
 }]);
}
for(const face of ['down','right','front'])cases.push([face+' changed slow bubble',()=>{
 const {parts,at}=room(face);
 const centre=at(0,0,6);
 Object.assign(parts[1].props,{signal:'change',override:face==='down'?'right':'down'});
 parts.push(part('near','tinker_dummy',centre.toArray(),{hp:999}),part('far','tinker_dummy',at(0,0,-6).toArray(),{hp:999}));
 return run(parts,(w,p,c)=>{
  tick(w,30);
  const near=w.byId.get('near'),far=w.byId.get('far');
  near.stopT=far.stopT=0;
  w.gravity.run(p,()=>RIDERS.slowBubble.pre(c.spells,c,p,{point:localPoint(c,centre)},{level:1}),true);
  w.signals.set('change',true);
  tick(w,10);
  return {near:near.stopT,far:far.stopT,ok:near.stopT>0&&far.stopT===0};
 });
}]);
for(const stop of ['clear','natural'])cases.push(['Wick '+stop,()=>{
 const {parts,at}=room('down');
 parts.push(part('dummy','tinker_dummy',at(0,0,4).toArray(),{hp:999}));
 return run(parts,(w,p,c)=>{
  tick(w,30);
  const t=w.byId.get('dummy'),used=getSpell('cb_wick').cast(p,c,{entity:t},1);
  let explosions=0;const burst=c.particles.burst;
  c.particles.burst=(k,...args)=>{
   if(k==='fire'&&args[1]?.count===22)explosions++;
   return burst.call(c.particles,k,...args);
  };
  if(stop==='clear')c.spells.clearEffects();
  tick(w,250);
  return {used,explosions,ok:used&&explosions===+(stop==='natural')};
 });
}]);
const selected=process.argv[2]?cases.filter(([s])=>s.includes(process.argv[2])):cases;
if(!selected.length)throw Error('No lifecycle cases matched');
await suite(selected);
