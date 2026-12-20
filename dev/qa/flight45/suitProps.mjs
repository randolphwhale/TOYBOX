// Place actual pickups in offset chambers and activate them with Space/E.
// Inspect scene roots and first-hit ray contacts outside the update frame.
import {V,Q,run,room,part,tick,suite,round} from './common.mjs';
const cases=[],Y=new V(0,1,0);
const emits=[
 ['suit_nimbus','cloud',0,-.04,0],
 ['suit_meadow_sproutling','meadow_leaf_step',0,-.12,.12],
 ['suit_thornvine','vine',1.3,0,0],
 ['fold_suit_popup','fold_popup_step',1.9,0,1.1],
 ['frost_suit_snowsmith','snowsmith_step',1.4,0,.8],
 ['dune_suit_dunecaller','dune_pillar',0,0,2.6],
 ['suit_rime','rime_disc',0,0,0],
 [null,'hero_updraft',.2,0,0],
];
for(const dir of ['down','right','up','front'])for(const [suit,type,z,y,h] of emits){
 cases.push([type+' '+dir,()=>{
  const {parts,at,up,slab,q}=room(dir);
  if(type==='rime_disc'){
   const pool=slab('pool',0,-3,0,16,3,16);
   pool.type='water';pool.scale[0]*=.5;pool.scale[2]*=.5;
   parts[2]=pool;
  }
  if(type==='dune_pillar'){
   parts[2].type='dune_sand_floor';parts[2].scale[0]/=4;parts[2].scale[2]/=4;
  }
  if(suit)parts.push(part('grant',suit,at(0,.03).toArray()));
  return run(parts,(w,p,ctx)=>{
   tick(w,36);
   const press=(key,n)=>{w.input.simulateKey(key,true);tick(w,n);w.input.simulateKey(key,false)};
   const air=type==='cloud'||type==='meadow_leaf_step';
   if(air)press('Space',24);
   const start=p.pos.clone(),expected=start.clone().add(new V(0,y,z).applyQuaternion(q));
   if(type!=='rime_disc')press('KeyE',type==='vine'?21:3);
   tick(w,75);
   const live=p.suitPropsOf(type),o=live[0];
   if(!o)return {suit:p.suit?.id||null,hero:p.heroMove,state:p.state,ok:false};
   const origin=o.mesh.getWorldPosition(new V());
   const angle=Y.clone().applyQuaternion(o.mesh.getWorldQuaternion(new Q())).angleTo(up);
   const gap=o.pos.distanceTo(origin);
   const drift=o.pos.clone().sub(expected);
   if(type==='cloud'){
    // Scene wind may carry the cloud sideways, never away from its own plane.
    const v=ctx.weather.windVec;
    drift.addScaledVector(new V(v.x,0,v.z).projectOnPlane(up),-.4*o.t);
   }
   const error=drift.length(),lift=p.pos.clone().sub(start).dot(up);
   if(type==='hero_updraft')return {lift:round(lift),angle:round(angle),error:round(error),
    ok:live.length===1&&angle<1e-5&&error<1e-4&&lift>1.2};
   const top=expected.clone().addScaledVector(up,type==='vine'?o.colliders[0].desc.h+.2:h);
   const hit=ctx.world.raycast(top.clone().addScaledVector(up,.4),up.clone().negate(),.8);
   const ray=hit?.collider?.owner===o?Math.abs(hit.dist-.4):99;
   const ride=air||type==='dune_pillar'||type==='rime_disc';
   const landed=p.grounded&&p.groundCollider?.owner===o;
   const separation=Math.abs(p.pos.clone().sub(top).dot(up));
   return {count:live.length,error:round(error),gap:round(gap),angle:round(angle),
    ray:round(ray),lift:round(lift),landed,separation:round(separation),
    ok:live.length===1&&error<.02&&gap<1e-5&&angle<1e-5&&ray<.02&&(!ride||(landed&&separation<.02))};
  },{settings:{killY:-60,suits:{soilAnywhere:true},hero:suit?'pip':'skye'}});
 }]);
}
for(const dir of ['down','right','front']){
 cases.push(['plant while turning '+dir,()=>{
  const {parts,at,q,up}=room(dir);
  Object.assign(parts[1].props,{signal:'turn',override:dir==='front'?'right':'front'});
  parts.push(part('grant','suit_thornvine',at(0,.03).toArray()));
  return run(parts,(w,p)=>{
   tick(w,36);const seed=p.pos.clone().add(new V(0,0,1.3).applyQuaternion(q));
   w.input.simulateKey('KeyE',true);tick(w,9);
   w.signals.set('turn',true);tick(w,6);
   w.input.simulateKey('KeyE',false);tick(w,50);
   const o=p.suitPropsOf('vine')[0];
   const angle=Y.clone().applyQuaternion(o.mesh.getWorldQuaternion(new Q())).angleTo(up);
   const error=seed.distanceTo(o.mesh.getWorldPosition(new V()));
   const height=o.colliders[0].desc.h;
   const hit=w.ctx.world.raycast(seed.clone().addScaledVector(up,height+.6),up.clone().negate(),1);
   const ray=hit?.collider.owner===o?Math.abs(hit.dist-.4):99;
   return {error:round(error),ray:round(ray),angle:round(angle),ok:error<1e-5&&angle<1e-5&&ray<.02};
  },{settings:{suits:{soilAnywhere:true}}});
 }]);
}
await suite(cases);
