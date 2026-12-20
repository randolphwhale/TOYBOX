// Actual starter cards, cast press/hold/release, and the emitted Three meshes.
// Rotate gravity during the effect. Static trails must stay at the shot while
// attached effects and the casting glove must track the new pose.
import {V,Q,part,room,round,run,suite,tick,ups} from './common.mjs';

const cases=[],directions=['plain','down','right','up','front'];
const origin=o=>o.getWorldPosition(new V());
const axis=(o,v=new V(0,1,0))=>v.applyQuaternion(o.getWorldQuaternion(new Q()));
const cast=(id,dir,fn)=>{
 const {parts,at,up,q}=room(dir==='plain'?'down':dir);
 const target=dir==='up'?'front':'up';
 if(dir==='plain')parts.splice(1,1);
 else Object.assign(parts[1].props,{enemies:true,signal:'turn',override:target});
 parts.push(part('grant','spell_'+id,at(0,.04).toArray()));
 return run(parts,(w,p,ctx)=>{
  w.game.hearts=1;
  let foe;
  if(id==='chain_lightning'){
   foe=w.spawn('enemy_walker',{pos:at(0,.02,3).toArray()});
   foe.think=()=>{};foe.contactDamage=0;w.gravity?.select(foe,true,{keepFeet:true});
  }
  tick(w,35);
  const start=p.pos.clone(),mana=ctx.spells.mana,end=foe?.pos.clone().addScaledVector(up,foe.body.height*.5);
  w.input.simulateKey('KeyF',true);tick(w,5);
  const cue=p.loadout?._motion?.group;
  const cueGap=cue?.visible?origin(cue).distanceTo(origin(p.model.sockets.handL)):Infinity;
  const fresh=[],add=ctx.root.add;
  ctx.root.add=function(x,...rest){fresh.push(x);return add.call(this,x,...rest)};
  w.input.simulateKey('KeyF',false);tick(w);
  ctx.root.add=add;
  const paid=ctx.spells.mana<mana-5 && ctx.spells.deck[0]?.id===id;
  const objs=[],visual=fresh.at(-1);
  visual?.traverse(o=>{if(o.isMesh)objs.push(o)});
  const turn=()=>{w.signals.set('turn',true);tick(w,5);return dir==='plain'?up:new V(...ups[target])};
  const result=fn({w,p,ctx,up,q,start,end,objs,turn});
  ctx.spells.clearEffects();
  const removed=visual?.parent===null,hidden=cue?.visible===false;
  return {paid,cueGap:round(cueGap),hidden,removed,...result,
   ok:paid&&cueGap<1e-5&&hidden&&removed&&result.ok};
 });
};
for(const dir of directions){
 for(const id of ['chain_lightning','heal','shield_bubble','blink','quake','gust','sparkle_nova']){
  cases.push([dir+' '+id,()=>cast(id,dir,({w,p,ctx,up,q,start,end,objs,turn})=>{
   const first=objs[0],chest=start.clone().add(up),forward=new V(0,0,1).applyQuaternion(q);
   if(id==='chain_lightning'){
    const gap=()=>Math.max(first.localToWorld(new V(0,-.5,0)).distanceTo(chest),objs.at(-1).localToWorld(new V(0,.5,0)).distanceTo(end));
    const born=gap();turn();const after=gap();
    return {born:round(born),after:round(after),ok:objs.length===12&&Math.max(born,after)<1e-5};
   }
   if(id==='heal'||id==='shield_bubble'){
    const heal=id==='heal';
    const gap=(normal,k)=>origin(first).distanceTo(p.pos.clone().addScaledVector(normal,heal?2+k/90:.95));
    const born=gap(up,0),normal=turn(),after=gap(normal,5);
    if(!heal){p.iframes=0;p.hurt(1)}
    const functional=heal?w.game.hearts===2:w.game.hearts===1&&ctx.spells.shield?.hits===1;
    return {born:round(born),after:round(after),functional,ok:functional&&Math.max(born,after)<1e-5};
   }
   if(id==='blink'){
    const distance=p.pos.clone().sub(start).dot(forward);turn();
    const gap=Math.max(...objs.map((o,i)=>origin(o).distanceTo(start.clone().addScaledVector(forward,i*9/4))));
    return {distance:round(distance),gap:round(gap),ok:objs.length===4&&Math.abs(distance-9)<.001&&gap<.025&&axis(first).dot(up)>.9999};
   }
   if(id==='quake'){
    const born=origin(first).distanceTo(start.clone().addScaledVector(up,.08));
    turn();const d=origin(first).sub(start),height=d.dot(up);
    return {born:round(born),height:round(height),ok:born<1e-5&&d.addScaledVector(up,-height).length()<1e-5&&height>.08&&height<.39&&axis(first).dot(up)>.9999};
   }
   if(id==='gust'){
    turn();const d=origin(first).sub(chest),distance=d.dot(forward);
    return {distance:round(distance),ok:objs.length===3&&distance>1&&distance<2&&d.addScaledVector(forward,-distance).length()<1e-5&&axis(first,new V(0,0,1)).dot(forward)>.9999};
   }
   const born=origin(first).distanceTo(chest);turn();const after=origin(first).distanceTo(chest);
   return {born:round(born),after:round(after),ok:Math.max(born,after)<1e-5};
  })]);
 }
}
await suite(cases);
