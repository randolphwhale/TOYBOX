// Native casts for physical Blink, Mirage Step and Surge Dash. The
// controlled cases call implementations inside the normal player frame
// to supply a precise aim or isolate a deliberately obstructed endpoint.
import {V,Q,part,room,run,suite,tick,round,arr} from '../flight45/common.mjs';
import {getSpell} from '../../../src/systems/api.js';
import {spellTeleport} from '../../../src/systems/spells.js';
const cases=[],Y=new V(0,1,0);
function cast(w,p,id,aim,lv=1){
 const go=()=>getSpell(id).cast(p,w.ctx,aim,lv);
 return w.gravity?w.gravity.run(p,go,true):go();
}
const doKey=w=>{w.input.simulateKey('KeyF',true);tick(w,5);w.input.simulateKey('KeyF',false);tick(w)};
function lane(face,id,kind,size=1){
 const {parts,at,slab,q}=room(face),inv=q.clone().invert();
 const local=v=>v.clone().sub(at()).applyQuaternion(inv);
 if(kind==='shoulder')parts.push(slab('edge',.28*size+.09,0,1.9,.18,5,.16));
 if(kind==='lip')parts.push(slab('lip',0,1.43*size,2,4,.047,.12));
 if(kind==='low')parts.push(slab('low',0,.14*size,2,4,.08,.14));
 if(kind==='step')parts.push(slab('step',0,0,2,4,.08*size,.14));
 if(kind==='wedge')parts.push(slab('wedge',0,0,1,4,4,.1));
 if(kind==='oneway'||kind==='mixed')parts.push(part('veil','oneway_platform',at(0,.86,2).toArray(),{},[1,1,.3]));
 if(kind==='mixed')parts.push(slab('wall',0,0,4,4,5,.04));
 const native=['blink','dune_mirage_step','volt_surge_dash'].includes(id);
 const settings={killY:-100,startSpells:[id]};
 return run(parts,(w,p,c)=>{
  if(size!==1)p.tuningMods.add(t=>{t.scale=size});
  tick(w,65);
  const start=p.pos.clone(),mana=c.spells.mana;
  let used;
  if(native){doKey(w);used=c.spells.lastCast?.id===id}
  else used=cast(w,p,id,{point:at(0,0,6).applyQuaternion(inv),dir:new V(0,0,1)});
  const after=local(p.pos),z=after.z;
  const fit=w.gravity?!w.gravity.standBlocker(p.gravityFrame||{q},p.pos,p.radius,p.height):
   w.col.canStand(p.pos,p.radius,p.height);
  const clear=kind==='clear'||kind==='oneway'||kind==='step',blocked=kind==='wedge';
  const expected=clear?z>5:blocked?!used&&p.pos.distanceTo(start)<.01&&c.spells.mana>=mana-.01:
   z>(kind==='mixed'?2.1:.48)&&z<(kind==='mixed'?3.85:1.84);
  return {kind,size,used,position:arr(after),fit,
   ok:fit&&Math.abs(p.scale-size)<1e-5&&expected&&!!used!==blocked&&!p.dead};
 },{settings});
}
for(const face of ['down','right','up','front']){
 for(const kind of ['clear','shoulder','lip','low'])cases.push([face+' blink '+kind,()=>lane(face,'blink',kind)]);
}
for(const id of ['cb_lightning_rail','cb_halo_step','cb_burrow','cb_shade_door','gloom_blink','dune_mirage_step','volt_surge_dash']){
 for(const kind of ['clear','shoulder'])cases.push([id+' '+kind,()=>lane('right',id,kind)]);
}
for(const size of [.55,1.8])for(const kind of ['low','shoulder','clear'])cases.push(['size '+size+' '+kind,()=>lane('right','blink',kind,size)]);
for(const kind of ['oneway','mixed','wedge','step'])cases.push(['layer '+kind,()=>lane('down','cb_halo_step',kind)]);
cases.push(['Burrow shallow step',()=>lane('right','cb_burrow','step')]);
for(const blocked of [true,false]){
 cases.push(['phase '+(blocked?'buried endpoint':'clear endpoint'),()=>{
  const {parts,slab,q,at}=room('right');
  parts.push(slab('wall',0,0,3,6,4,.2));
  if(blocked)parts.push(slab('obstacle',0,0,6,3,4,2));
  return run(parts,(w,p,c)=>{
   tick(w,40);
   const dest=at(0,0,6),start=p.pos.clone();
   let count=0;w.events.on('playerTeleported',()=>count++);
   const used=!!w.gravity.run(p,()=>spellTeleport(c,p,dest.clone().applyQuaternion(q.clone().invert()),{through:true}));
   const gap=p.pos.distanceTo(blocked?start:dest);
   return {used,count,gap:round(gap),ok:used!==blocked&&count===+used&&gap<.04};
  });
 }]);
}
for(const face of ['down','right'])for(const type of ['grind_rail','zipline']){
 const {parts,q,at}=room(face);
 const [x,y,z,r]=q.toArray(),motion=face==='down'?{}:{$motion:{kind:'spin',axis:[x,y,z],phase:Math.acos(r)/Math.PI,period:15,delay:10}};
 parts.push(part('rail',type,at(1,0,2).toArray(),{...motion,offset:[5,0,0]}));
 cases.push(['Surge Dash '+type+' '+face,()=>run(parts,(w,p,c)=>{
  tick(w,80);doKey(w);
  const target=at(6,(type==='zipline'?3.6:1)+.8,2),gap=p.pos.distanceTo(target);
  return {target:arr(target),actual:arr(p.pos),gap:round(gap),
   ok:c.spells.lastCast?.id==='volt_surge_dash'&&gap<.05};
 },{settings:{startSpells:['volt_surge_dash'],killY:-100}})]);
}
for(const type of ['volt_grind_cable','volt_kunai_cable'])for(const face of ['down','right']){
 const {parts,q,at}=room(face);
 // $motion is local to the authored yaw. Conjugate the chamber rotation
 // so the cable's offset still runs along the room's minus Z axis.
 const [x,y,z,r]=q.toArray(),axis=new V(x,y,z).applyAxisAngle(Y,-Math.PI/2).toArray();
 const motion=face==='down'?{}:{$motion:{kind:'spin',axis,phase:Math.acos(r)/Math.PI,period:15,delay:10}};
 parts.push(part('cable',type,at(2,0,3).toArray(),{...motion,offset:[5,0,0]},[1,1,1],90));
 cases.push(['Surge Dash yaw '+type+' '+face,()=>run(parts,(w,p,c)=>{
  tick(w,80);
  const e=w.byId.get('cable'),mesh=e.object3D;
  mesh.updateWorldMatrix(true,true);
  let bar;
  mesh.traverse(o=>{if(!bar&&o.geometry)bar=o});
  bar.geometry.computeBoundingBox();
  const center=bar.geometry.boundingBox.getCenter(new V()).applyMatrix4(bar.matrixWorld);
  const target=at(2,1.8,3),meshGap=center.distanceTo(at(2,1,.5));
  doKey(w);
  const gap=p.pos.distanceTo(target);
  return {target:arr(target),actual:arr(p.pos),gap:round(gap),center:arr(center),meshGap:round(meshGap),
   ok:c.spells.lastCast?.id==='volt_surge_dash'&&gap<.05&&meshGap<.001};
 },{settings:{startSpells:['volt_surge_dash'],killY:-100}})]);
}
for(const kind of ['long','blocked','inactive','nearer'])cases.push(['cable '+kind,()=>{
 const {parts,q,at,slab}=room('down');
 parts.push(part('line','grind_rail',at(-20,0,4).toArray(),{offset:[24,0,0]}));
 if(kind==='blocked')parts.push(slab('sealed',-20,0,4,2,6,3));
 if(kind==='nearer')parts.push(part('near','grind_rail',at(2,0,2).toArray(),{offset:[3,0,0]}));
 return run(parts,(w,p,c)=>{
  tick(w,60);
  if(kind==='inactive')w.setEntityActive(w.byId.get('line'),false);
  const start=p.pos.clone();
  let count=0;w.events.on('playerTeleported',()=>count++);
  doKey(w);
  const expected=kind==='blocked'?start:kind==='inactive'?at(0,.3,8):kind==='nearer'?at(5,1.8,2):at(-20,1.8,4);
  const gap=p.pos.distanceTo(expected);
  return {count,actual:arr(p.pos),gap:round(gap),ok:count===+(kind!=='blocked')&&gap<.06};
 },{settings:{startSpells:['volt_surge_dash'],killY:-100}});
}]);
for(const kind of ['same','turned','blocked'])cases.push(['shade door '+kind,()=>{
 const {parts,at,q,slab}=room('right'),inv=q.clone().invert();
 if(kind==='turned')Object.assign(parts[1].props,{signal:'flip',override:'up'});
 return run(parts,(w,p,c)=>{
  tick(w,55);const origin=p.pos.clone();
  const out=cast(w,p,'cb_shade_door',{point:at(0,0,6).applyQuaternion(inv)});
  if(kind==='blocked'){
   const b=slab('sealed',0,0,0,2,4,2);w.spawn(b.type,{pos:b.pos,scale:b.scale});
  }else if(kind==='turned')w.signals.set('flip',true);
  tick(w,4);
  const start=p.pos.clone(),back=cast(w,p,'cb_shade_door',null);
  const expected=origin.clone();
  if(kind==='turned')expected.add(new V(-.8,.8,0));
  const gap=p.pos.distanceTo(kind==='blocked'?start:expected);
  return {out,back,gap:round(gap),kept:!!c.spells._cbDoor,
   ok:out&&!!back!==(kind==='blocked')&&gap<.06&&!!c.spells._cbDoor===(kind==='blocked')};
 });
}]);
for(const [id,tag,seconds] of [['cb_shade_door','cbDoor',6],['cb_rewind_mark','cbMark',10]]){
 for(const reset of [true,false])cases.push([id+(reset?' clearEffects':' timeout'),()=>{
  const {parts,at,q}=room('right'),inv=q.clone().invert();
  return run(parts,(w,p,c)=>{
   tick(w,55);const start=c.time,key='_'+tag;
   const ok=cast(w,p,id,{point:at(0,0,6).applyQuaternion(inv)}),S=c.spells,mark=S[key];
   const deadline=round(mark.t-start);
   if(reset)S.clearEffects();else tick(w,seconds*30+2,30);
   return {deadline,stale:!!S[key],ok:ok&&deadline===seconds&&!S[key]&&!S.hasEffect(tag)&&!mark.obj?.parent};
  });
 }]);
}
const selected=process.argv[2]?cases.filter(([n])=>n.includes(process.argv[2])):cases;
if(!selected.length)throw Error('No travel cases matched');
await suite(selected);
