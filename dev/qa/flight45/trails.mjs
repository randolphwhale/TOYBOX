// World-space trail head must coincide with the actual hand/body after pose.
// Check the previous point too, to catch history rebased onto the wrong frame.
import {V,M,ups,run,part,tick,round,suite,room} from './common.mjs';
import {checkDestination,placeGroup} from '../../../src/kits/view/laneReturn.js';
const cases=[],Y=new V(0,1,0);
const point=(m,i)=>new V().fromBufferAttribute(m.geometry.attributes.position,i).applyMatrix4(m.matrixWorld);
const head=(m,i)=>point(m,i*2).lerp(point(m,i*2+1),.5);
for(const direction in ups)cases.push(['sword and launch '+direction,()=>{
 const {parts,up,origin}=room(direction);
 return run(parts,(w,p,ctx)=>{
  tick(w,45);
  ctx.equipment.give('base_steel_sword');tick(w,10);
  const model=p.model,sh=model.shadow;
  let blade=0,flight=0,shadow=0,n=0,m=0,previous;
  w.input.testPointerLock=true;
  w.input.simulateMouse(0,true);
  for(let i=0;i<50;i++){
   if(i===4)w.input.simulateMouse(0,false);
   tick(w,1,60);
   const tr=model.swingTrail;
   if(tr.visible){
    tr.updateWorldMatrix(true,false);
    const actual=model.tipNode.getWorldPosition(new V());
    blade=Math.max(blade,actual.distanceTo(point(tr,0)));
    if(previous)blade=Math.max(blade,previous.distanceTo(point(tr,2)));
    previous=actual;n++;
   }else previous=null;
  }
  w.gravity.run(p,()=>p.launch(new V(0,6,19),{lockMs:500}));
  previous=null;
  for(let i=0;i<18;i++){
   tick(w);
   const tr=model.trail;
   if(tr.visible){
    tr.updateWorldMatrix(true,false);
    const target=p.pos.clone().addScaledVector(up,.75);
    flight=Math.max(flight,head(tr,0).distanceTo(target));
    if(previous)flight=Math.max(flight,head(tr,1).distanceTo(previous));
    previous=target;m++;
   }
   const expected=p.pos.clone().addScaledVector(up,.025-p.pos.clone().sub(origin).dot(up));
   shadow=Math.max(shadow,sh.visible?sh.position.distanceTo(expected):99,
    Y.clone().applyQuaternion(sh.quaternion).distanceTo(up));
  }
  return {n,m,blade:round(blade),flight:round(flight),shadow:round(shadow),
   ok:n>2&&m>=16&&Math.max(blade,flight,shadow)<1e-4};
 });
}]);
cases.push(['swing across gravity and lane blend',()=>{
 const {parts}=room('down');
 Object.assign(parts[1].props,{signal:'flip',override:'right'});
 return run(parts,(w,p,ctx)=>{
  tick(w,40);ctx.equipment.give('base_steel_sword');tick(w,10);
  const model=p.model;
  let aligned=0,old=0,n=0,turned=0,previous;
  w.input.testPointerLock=true;w.input.simulateMouse(0,true);
  for(let i=0;i<30;i++){
   if(i===4)w.input.simulateMouse(0,false);
   if(i===9)w.signals.set('flip',true);
   p._laneOffset=new V(0,0,.015*(30-i));
   tick(w,1,60);
   const tr=model.swingTrail;
   if(!tr.visible){previous=null;continue}
   tr.updateWorldMatrix(true,false);
   const actual=model.tipNode.getWorldPosition(new V());
   n++;if(p.gravityFrame)turned++;
   aligned=Math.max(aligned,actual.distanceTo(point(tr,0)));
   if(previous)old=Math.max(old,previous.distanceTo(point(tr,2)));
   previous=actual;
  }
  return {n,turned,aligned:round(aligned),old:round(old),ok:n>turned&&turned>=4&&Math.max(aligned,old)<1e-4};
 });
}]);
for(const localGravity of [false,true])cases.push(['held shadow '+localGravity,()=>run([
 part('p','start',[12,.02,0]),part('floor','block',[12,-1,0],{},[5,1,5]),
 part('wall','block',[.5,-4,0],{},[.5,8,5]),
 part('f','gravity_field',[0,-5,0],{direction:'right'}),
 part('crate','base_crate',[12,.01,1.2],{localGravity})],(w,p,ctx)=>{
 tick(w,50);w.input.simulateKey('KeyE',true);tick(w,1);w.input.simulateKey('KeyE',false);tick(w,2);
 const shadow=ctx.root.getObjectByName('blob-shadows');
 const carried=p.loadout.carry.item===w.byId.get('crate');
 const landing=checkDestination(w,p,new V(),{a:0,ax:0,az:1,cx:1,cz:0},()=>true,true);
 placeGroup(w,p,landing,true);tick(w,5);
 const mat=new M();if(shadow.count)shadow.getMatrixAt(0,mat);
 const normal=Y.clone().transformDirection(mat),contact=new V().setFromMatrixPosition(mat);
 const error=normal.distanceTo(new V(-1,0,0))+Math.abs(contact.x+.03);
 return {carried,count:shadow.count,error:round(error),ok:carried&&shadow.count===1&&error<1e-4};
})]);
await suite(cases);
