// Reusable stands, including their scale and maker controls. Use controlled
// lateral departures to distinguish an actual exit from standing in place.
import {V,part,room,run,tick,round,suite} from './common.mjs';
const cases=[],up0=new V(0,1,0),gear='gear_gallery_prism',spell='spell_fireball';
for(const type of [gear,spell])for(const dir of ['plain','right','up','back']){
 for(const size of [.25,3])cases.push([[type,dir,size].join(' '),()=>{
  const {parts,at,up}=room(dir==='plain'?'down':dir);
  if(dir==='plain')parts.splice(1,1);
  const site=at(0,.05),reach=.6*size;
  parts[0].pos=at(reach+.86,.05).toArray();
  parts.push(part('stand',type,site.toArray(),{
   supplyCount:2,refillTime:.5,bobMul:0,rewardSignal:'grant',rewardMode:'pulse'
  },[size,size,size],35));
  return run(parts,(w,p,ctx)=>{
   const e=w.byId.get('stand'),n=e.spinNode,bursts=[];
   let grants=0;
   w.signals.on('grant',on=>{if(on)grants++});
   const burst=ctx.particles.burst;
   ctx.particles.burst=function(kind,pos,...args){
    if(kind===(type===gear?'sparkle':'magic'))bursts.push(pos.clone());
    return burst.call(this,kind,pos,...args);
   };
   tick(w,16);
   n.updateWorldMatrix(true,false);
   const angle=up0.clone().transformDirection(n.matrixWorld).angleTo(up);
   const want=site.clone().addScaledVector(up,.6*size);
   const sensor=e.colliders[0].containsPoint(want.x,want.y,want.z);
   const miss=!e.collected&&grants===0;
   const to=x=>{p.pos.copy(at(x,.02));p.vel.set(0,0,0);tick(w,3)};
   to(0);
   const first=e.stock.left===1&&grants===1;
   to(size===.25?0:1.42);tick(w,82);
   const held=e.stock.left===1&&e.stock.leave&&!e.collected&&grants===1;
   to(reach+.86);
   const left=!e.stock.leave;
   to(0);
   const last=e.stock.left===0&&e.collected&&grants===2;
   const reward=type===gear?ctx.equipment.active==='gallery_prism':
    (ctx.spells.mode==='deck'?ctx.spells.library:ctx.spells.deck).some(d=>d.id==='fireball');
   const gap=Math.min(99,...bursts.map(v=>v.distanceTo(want)));
   return {angle:round(angle),sensor,miss,first,held,left,last,reward,gap:round(gap),
    ok:angle<1e-5&&sensor&&miss&&first&&held&&left&&last&&reward&&gap<1e-5};
  });
 }]);
 cases.push([type+' '+dir+' controls',()=>{
  const {parts,at}=room(dir==='plain'?'down':dir);
  if(dir==='plain')parts.splice(1,1);
  parts[0].pos=at(.8,.04).toArray();
  parts.push(part('hidden',type,at(0,.04).toArray(),{
   collectSignal:'ready',lockedLook:'hide',collectRadius:.25,takeWhen:'on ground',spinMul:0,bobMul:0
  }));
  parts.push(part('display',type,at(2,.04).toArray(),{takeWhen:'display only'}));
  return run(parts,(w,p)=>{
   const e=w.byId.get('hidden'),show=w.byId.get('display');
   tick(w,40);const hidden=!e.spinNode.visible&&!e.collected;
   w.signals.set('ready',true);tick(w,5);
   const narrow=e.spinNode.visible&&!e.collected;
   p.pos.copy(at(0,.04));tick(w,5);
   const collected=e.collected;
   p.pos.copy(at(2,.04));tick(w,5);
   const kept=!show.collected&&show.spinNode.visible;
   return {hidden,narrow,collected,kept,ok:hidden&&narrow&&collected&&kept};
  });
 }]);
}
await suite(cases);
