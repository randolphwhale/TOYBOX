// A battery and forward sling on a rigid rotating world.
// Compare visible barrel/arrow directions with actual released velocities.
// World-space transforms of the rendered deck are the geometric oracle.
import {V,ups,room,run,part,tick,round,suite} from './common.mjs';
const cases=[],Y=new V(0,1,0),Z=new V(0,0,1);
const marker=e=>e._motionTilt||e.object3D;
const matrix=e=>{const m=marker(e);m.updateWorldMatrix(true,false);return m.matrixWorld};
const angle=(a,b)=>a.angleTo(b)*180/Math.PI;
const group={$group:'Rigid'};
for(const axis of ['y','x','z',[1,1,.3]])for(const yaw of [0,37]){
 const local=Z.clone().applyAxisAngle(Y,yaw*Math.PI/180);
 const parts=[
  part('base','block',[0,-4,-5],{...group,wrapGravity:true,$motion:{kind:'spin',axis,period:6,rigid:true}},[6,8,5]),
  part('p','start',[2,4.06,-5]),
  part('gun','gravity_battery',[0,4.9,-5],{...group,ammo:'base_laser',lift:0,speed:18,period:.8},[1,1,1],yaw),
  part('sling','gravity_sling',[2,4.82,-5],{...group,speed:14,lift:0,enable:'go',output:'out'},[1,1,1],yaw)
 ];
 cases.push(['ferry '+axis+' '+yaw,()=>run(parts,(w,p)=>{
  const base=w.byId.get('base'),gun=w.byId.get('gun'),sling=w.byId.get('sling');
  let bolt,launch,mouth,count=0,casts=0,looks=0,aim=0,normal=0,bearing=0,muzzle=0;
  w.events.on('entitySpawned',e=>{if(e.part.type==='base_laser'){
   bolt=e.body.vel.clone().normalize();mouth=e.center(new V());
  }});
  w.signals.on('out',on=>{if(on)launch=p.vel.clone().normalize()});
  const long=axis==='x'&&yaw===37;
  for(let i=0;i<(long?740:192);i++){
   if(i===182)w.signals.set('go',true);
   tick(w);
   const mat=matrix(base),up=Y.clone().transformDirection(mat);
   // Remove nonuniform scale before transforming a diagonal bearing.
   const expected=local.clone().divide(base.scale).transformDirection(mat);
   for(const [e,shot] of [[gun,bolt],[sling,launch]]){
    const pose=matrix(e),forward=Z.clone().transformDirection(pose);
    bearing=Math.max(bearing,angle(forward,expected));
    normal=Math.max(normal,angle(Y.clone().transformDirection(pose),up));
    looks++;
    if(!shot)continue;
    aim=Math.max(aim,angle(forward,shot));
    if(e===gun){count++;muzzle=Math.max(muzzle,mouth.distanceTo(gun.pos.clone().addScaledVector(expected,.94)))}
    else casts++;
   }
   bolt=launch=null;
  }
  const ok=count===(long?7:2)&&casts===1&&Math.max(aim,normal,bearing)<.02&&muzzle<1e-5;
  return {count,casts,looks,aim:round(aim),normal:round(normal),bearing:round(bearing),muzzle:round(muzzle),ok};
 })]);
}
for(const direction in ups)cases.push(['anchored gun '+direction,()=>{
 const {parts,at,up}=room(direction),pivot=at(-2,1,0);
 parts.push(part('gun','gravity_battery',pivot.toArray(),{ammo:'base_laser',shotSize:4,lift:3,speed:12,enable:'arm'},[1,1,1],31));
 return run(parts,w=>{
  const gun=w.byId.get('gun');
  let muzzle=99,aim=99,count=0;
  w.events.on('entitySpawned',e=>{
   if(!e.isProjectile)return;
   const look=Z.clone().transformDirection(matrix(gun));
   const expected=look.clone().multiplyScalar(12).addScaledVector(up,3);
   count++;aim=angle(expected,e.body.vel);
   muzzle=e.center(new V()).distanceTo(pivot.clone().addScaledVector(look,.94));
  });
  tick(w,8);
  const off=angle(up,Y.clone().transformDirection(matrix(gun)));
  w.signals.set('arm',true);tick(w,95);
  const offset=gun.pos.distanceTo(pivot);
  return {count,off:round(off),offset:round(offset),muzzle:round(muzzle),aim:round(aim),
   ok:count===1&&Math.max(off,aim)<.02&&Math.max(offset,muzzle)<1e-5};
 });
}]);
await suite(cases);
