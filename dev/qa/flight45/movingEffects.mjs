// Real projected service calls, physically moving supports and the
// rendered material matrix are kept separate throughout each check.
import {V,run,part,room,tick,round,suite} from './common.mjs';
const cases=[],Y=new V(0,1,0),Z=new V(0,0,1),group={$group:'Rigid'};
function matrix(e){
 const m=e._motionTilt||e.object3D;m.updateWorldMatrix(true,false);return m.matrixWorld;
}
function pose(surface){
 return {pos:surface.pos,up:Y.clone().applyQuaternion(surface.mesh.quaternion)};
}
for(const axis of ['x','z',[1,.35,.13]])for(const placed of [false,true]){
 const parts=[
  part('base','block',[0,-4,-5],{...group,wrapGravity:true,$motion:{kind:'spin',axis,period:6,rigid:true}},[6,8,5]),
  part('p','start',[-2,4.05,-5])];
 if(placed)parts.push(part('patch','cb_surface',[2,4.015,-5],{...group,radius:1,kind:'puddle'}));
 cases.push([(placed?'authored ':'cast ')+axis,()=>run(parts,(w,p,ctx)=>{
  tick(w,28);
  const e=w.byId.get('base'),el=ctx.elements;
  if(!placed)w.gravity.run(p,()=>el.surface(p.pos.clone().add(new V(1.3,0,0)),.8,'puddle',8));
  let s=el.surfaces()[0];
  const anchor=s.pos.clone().applyMatrix4(matrix(e).clone().invert());
  let angle=0,gap=0,count=0,ring=0;
  for(let i=0;i<145;i++){
   tick(w,1,60);
   if(i===20||i===55||i===80){
    const element=i===20?'ice':i===55?'fire':'earth';
    w.gravity.run(p,()=>el.area(s.pos.clone().applyQuaternion(p.gravityFrame.inv),.2,element));
   }
   const mat=matrix(e),up=Y.clone().transformDirection(mat),at=anchor.clone().applyMatrix4(mat);
   s=el.surfaces()[0];
   if(!s?.mesh||!s.ring)continue;
   const kind=i<20?'puddle':i<55?'ice':i<80?'puddle':'mud';
   if(s.kind===kind&&el.surfaces().length===1&&el.surfaceAt(at)===s)count++;
   const actual=pose(s);
   gap=Math.max(gap,actual.pos.distanceTo(at));
   angle=Math.max(angle,actual.up.angleTo(up));
   ring=Math.max(ring,Y.clone().applyQuaternion(s.ring.quaternion).angleTo(up),s.ring.position.distanceTo(at.clone().addScaledVector(up,.06)));
  }
  w.gravity.run(p,()=>el.react(s,'fire'));
  tick(w,18);
  const clay=w.entities.find(o=>o.isTempShape);
  const mat=matrix(e),up=Y.clone().transformDirection(mat),at=anchor.clone().applyMatrix4(mat);
  const clayError=clay?Math.max(clay.pos.distanceTo(at),Y.clone().transformDirection(matrix(clay)).angleTo(up)):99;
  const hit=w.ctx.world.raycast(at.clone().addScaledVector(up,1),up.clone().negate(),1.2);
  const solid=!!clay&&hit?.collider?.owner===clay;
  return {count,gap:round(gap),angle:round(angle),ring:round(ring),clayError:round(clayError),solid,
   ok:count===145&&Math.max(gap,angle,ring,clayError)<1e-5&&solid};
 })]);
}
for(const regrow of [false,true])cases.push(['regrow '+regrow,()=>run([
 part('p','start',[0,.03,0]),part('floor','block',[0,-1,0],{},[4,1,4]),
 part('patch','cb_surface',[0,0,0],{kind:'shade',regrow,regrowAfter:.5})
],(w,p,ctx)=>{
 tick(w,4);
 const el=ctx.elements,first=el.surfaces()[0],a=!!p._cbShade;
 el.clearSurface();tick(w,40);
 const clear=!el.surfaces().length&&!p._cbShade&&!first.mesh;
 tick(w,25);
 const back=el.surfaces().length===1&&p._cbShade;
 return {a,clear,back,ok:a&&clear&&back===regrow};
})]);
for(const direction of ['down','right','front','up'])cases.push(['foe status '+direction,()=>{
 const {parts,at,up,q}=room(direction);
 parts.push(part('crate','base_crate',at(3,.02,0).toArray(),{localGravity:true}));
 return run(parts,(w,p,ctx)=>{
  tick(w,60);
  const x=w.byId.get('crate'),el=ctx.elements,v=x.body.vel;
  const tangent=Z.clone().applyQuaternion(q).multiplyScalar(4);
  v.copy(tangent).addScaledVector(up,-2);
  el._onFoe({kind:'paint',variant:'sticky'},x);
  const slow=v.distanceTo(tangent.clone().multiplyScalar(.5).addScaledVector(up,-2));
  el.setStatus(x,'lofted',2);
  const loft=v.distanceTo(tangent.clone().multiplyScalar(.5).addScaledVector(up,7));
  const expected=x.pos.clone();
  w.gravity.run(p,()=>el.setStatus(x,'rooted',.75),true);
  const mesh=x._cbRootMesh;
  const start=mesh.position.distanceTo(expected)+Y.clone().applyQuaternion(mesh.quaternion).angleTo(up);
  tick(w);
  const axis=Y.clone().applyQuaternion(mesh.quaternion).angleTo(up);
  const pin=mesh.position.distanceTo(x.pos),drift=v.clone().cross(up).length();
  el.clearStatus(x,'rooted');const gone=!mesh.visible;
  el.setStatus(x,'rooted',.75);
  let resources=0;
  mesh.children[0].material.addEventListener('dispose',()=>resources++);
  for(const m of mesh.children)m.geometry.addEventListener('dispose',()=>resources++);
  x.destroy();tick(w,4);
  return {slow:round(slow),loft:round(loft),start:round(start),axis:round(axis),pin:round(pin),drift:round(drift),gone,resources,
   ok:gone&&!mesh.parent&&resources===6&&Math.max(slow,loft,start,axis,pin,drift)<1e-5};
 });
}]);
// Body enters the volume before touching the floor. The actual landing
// triggers the effect once, including on a wall or ceiling.
for(const direction of ['down','right','front','up'])for(const kind of ['charged','mud'])cases.push([kind+' landing '+direction,()=>{
 const {parts,up}=room(direction);
 return run(parts,(w,p,ctx)=>{
  tick(w,60);
  const floor=p.pos.clone(),el=ctx.elements;
  w.gravity.run(p,()=>el.surface(p.pos,2,kind,4));
  p.teleport(floor.clone().addScaledVector(up,1.5),0,true);
  let early=0,late=0,entered=false,applied=false;
  for(let t=0;t<170;t++){
   tick(w);
   if(!p.grounded&&el.surfaceAt(p.pos))entered=true;
   applied=kind==='charged'?p.stunned:el.hasStatus(p,'rooted');
   if(applied)p.grounded?late++:early++;
  }
  return {entered,early,late,expired:!applied,ok:entered&&!early&&late>=40&&!applied};
 });
}]);
await suite(cases);
