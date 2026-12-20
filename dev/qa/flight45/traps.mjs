// The bolt, pickup, cast and collision are live. A stationary walker reports
// hits without dying. A signal turns the room while the walker is trapped.
import {V,Q,room,part,run,tick,suite,round,ups} from './common.mjs';
const cases=[],Y=new V(0,1,0);
const center=(e,n)=>e.pos.clone().addScaledVector(n,e.body.height/2);
const iceError=(ctx,e,pos,up)=>{
 const h=e.part.props.h,top=pos.clone().addScaledVector(up,h);
 const hit=ctx.world.raycast(top.clone().addScaledVector(up,.3),up.clone().negate(),.65);
 if(hit?.collider?.owner!==e)return Infinity;
 const o=e.object3D,q=o.getWorldQuaternion(new Q());
 return Math.max(o.getWorldPosition(new V()).distanceTo(pos),Y.clone().applyQuaternion(q).angleTo(up),hit.point.distanceTo(top));
};
const exercise=(dir,mode,hz)=>{
 const {parts,at,slab,up}=room(dir==='plain'?'down':dir);
 const target=dir==='front'?'right':'front';
 if(dir==='plain')parts.splice(1,1);
 else Object.assign(parts[1].props,{enemies:true,signal:'turn',override:target});
 const bubble=mode.startsWith('bubble'),platform=mode==='platform',id=bubble?'bubble_trap':'ice_bolt';
 parts.push(part('grant','spell_'+id,at(0,.04).toArray(),{spellCount:platform?2:1}));
 if(platform)parts.push(slab('ledge',0,0,3,2,1.2,2));
 return run(parts,(w,p,ctx)=>{
  let foe,hits=0;
  if(!platform){
   foe=w.spawn('enemy_walker',{pos:at(0,.02,3).toArray()});
   // Gravity can drop the player onto the target too. Count the bubble
   // itself, independent of stomp contacts on the nonlethal stand-in.
   foe.think=()=>{};foe.contactDamage=0;foe.onHit=h=>{if(h.kind==='magic')hits++};
   w.gravity?.select(foe,true,{keepFeet:true});
  }
  tick(w,35);
  const born=[],meshes=[],add=ctx.root.add;
  w.events.on('entitySpawned',e=>{if(e.part.type==='magic_ice_block')born.push(e)});
  ctx.root.add=function(o,...rest){if(o.geometry?.type==='SphereGeometry')meshes.push(o);return add.call(this,o,...rest)};
  w.input.simulateKey('KeyF',true);tick(w,5);w.input.simulateKey('KeyF',false);tick(w,40);
  ctx.root.add=add;
  if(!bubble){
   const e=born[0],n=platform||dir==='plain'?up:new V(...ups[target]);
   const expected=v=>platform?at(0,.6,2).addScaledVector(new V(0,1,0),dir==='right'?.05:0):foe.pos.clone().addScaledVector(v,-.05);
   const first=iceError(ctx,e,expected(up),up),frozen=platform||!!foe._suspended;
   w.signals.set('turn',true);tick(w,5);
   const next=iceError(ctx,e,expected(n),n);
   e.onHit({kind:'fire'});tick(w,2);
   const thawed=!foe?._suspended&&e.alive===false&&e.colliders.length===0;
   return {first:round(first),next:round(next),frozen,thawed,ok:born.length===1&&frozen&&thawed&&Math.max(first,next)<1e-5};
  }
  const o=meshes[0],gap=n=>o.getWorldPosition(new V()).distanceTo(center(foe,n));
  const first=gap(up),before=center(foe,up);
  if(mode==='bubble remove'){
   w.despawn(foe);tick(w,2);
   return {first:round(first),detached:!o.parent,ok:first<1e-5&&!o.parent&&!hits&&!foe._suspended};
  }
  w.signals.set('turn',true);tick(w);
  const n=dir==='plain'?up:new V(...ups[target]),movement=center(foe,n).distanceTo(before);
  let worst=gap(n),lift=0,frames=0;
  for(let i=0;foe._suspended&&i<hz*4;i++){
   tick(w,1,hz);
   if(!foe._suspended)break;
   frames++;worst=Math.max(worst,gap(n));
   lift=Math.max(lift,center(foe,n).sub(before).dot(n));
  }
  return {first:round(first),movement:round(movement),worst:round(worst),lift:round(lift),hits,frames,
   ok:Math.max(first,worst)<1e-5&&movement<.02&&lift>2.2&&lift<2.4&&!o.parent&&!foe._suspended&&hits===1};
 });
};
for(const dir of ['plain','down','right','up','front']){
 for(const mode of ['ice','platform','bubble','bubble remove']){
  const rates=mode==='bubble'&&dir==='right'?[30,60,120]:[120];
  for(const hz of rates)cases.push([dir+' '+mode+' '+hz,()=>exercise(dir,mode,hz)]);
 }
}
for(const dir of ['down','right'])cases.push(['tilting ledge '+dir,()=>{
 const {parts,slab,at}=room(dir);
 const ledge=slab('ledge',0,0,3,2,1.2,2);
 // Paused during the shot. Begin the support rotation once the ice is live.
 ledge.props={$motion:{kind:'spin',axis:'z',period:12,channel:'tilt'}};
 parts.push(ledge,part('grant','spell_ice_bolt',at(0,.04).toArray(),{spellCount:2}));
 return run(parts,(w,p,ctx)=>{
  tick(w,35);w.input.simulateKey('KeyF',true);tick(w,5);w.input.simulateKey('KeyF',false);tick(w,40);
  const e=w.entities.find(a=>a.part.type==='magic_ice_block');
  const owner=w.byId.get('ledge'),mesh=owner._motionTilt||owner.object3D;
  const m=()=>{mesh.updateWorldMatrix(true,false);return mesh.matrixWorld};
  const inv=m().clone().invert(),anchor=e.pos.clone().applyMatrix4(inv);
  const normal=Y.clone().applyQuaternion(e.object3D.getWorldQuaternion(new Q())).transformDirection(inv);
  w.signals.set('tilt',true);
  let worst=0;
  for(let i=0;i<70;i++){
   tick(w);worst=Math.max(worst,iceError(ctx,e,anchor.clone().applyMatrix4(m()),normal.clone().transformDirection(m())));
  }
  const tilt=Y.clone().transformDirection(m()).angleTo(Y);
  // Tilted collider raycasts converge to within a few hundredths of a mm.
  return {tilt:round(tilt),worst:round(worst),ok:tilt>.2&&worst<5e-5};
 });
}]);
await suite(cases);
