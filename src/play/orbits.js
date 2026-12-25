import {terrainSource,shellControls} from './terrainGravity.js';
import {isPlanetoid,support,surfaceMoon,supportRotation,uncoupled} from './surfaceMoon.js';
import {Vector3 as V,Quaternion as Q} from 'three';
const Y=new V(0,1,0),identity=new Q();
const moons=new Set(['star_planetoid','star_planetoid_rock','star_half_moon','star_peanut_moon']);
export function orbitalPart(e){
 const k=e.part?.type;
 return terrainSource(e)||surfaceMoon(e)||isPlanetoid(k)&&!uncoupled(e.part)||(moons.has(k)&&!!e.part.props?.radial);
}
export const gravityPart=e=>e.part?.type?.startsWith('gravity_')||orbitalPart(e);
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
// Tilted solids expose a world-vertical surface proxy. Its bounds are
// not the material sphere and its centre need not be the owner's pivot.
export function sphereCenter(c,out=new V()){
 const b=c._tb?c._tbase:c;
 out.set(b.cx,b.cy,b.cz);
 if(c._tb)out.applyQuaternion(new Q().fromArray(c._tq)).applyAxisAngle(Y,c.yaw).add(c.pivot);
 return out;
}
// Read live collider centres, including both lobes of a rotated Peanut Moon.
export function sources(e){
 const out=[];
 for(const c of e.colliders||[]){
  const b=c._tb?c._tbase:c;
  if(b.shape==='sphere'&&c.enabled&&!c.removed)out.push({center:sphereCenter(c),r:b.rx});
 }
 if(!out.length&&isPlanetoid(e.part.type)){
  const r=8*e.scale.x;out.push({center:new V(0,r,0).applyQuaternion(supportRotation(e)).add(e.pos),r});
 }
 return out;
}
export function sampleOrbit(field,pos,old,out,probe){
 const p=probe?shellControls(field):field.part.props||{},shape=field._surface?.shape,far=p.reach??10;
 // A planet's pull hardly fades, so a long jump off a small one comes round and back instead of drifting away
 const fade=p.falloff??(shape?.2:.55);
 for(const {center,r,tileGap=0,past,lost,over=0,within=0} of (probe?[probe]:field._surface?[support(field,pos,false,old?.q||identity)]:sources(field))){
  const normal=pos.clone().sub(center),length=normal.length(),d=Math.max(0,length-r),reach=Math.max(far,within); // within: inside a loop or a tunnel
  // Leaving takes a little more distance than arriving, so that nobody flickers between two pulls at the rim of a field
  const held=shape&&old?.field===field?Math.min(1.5,reach*.15):0;
  // A flat or hollow field ends at its own edge, and is as strong everywhere inside
  const own=past!==undefined;
  if(own?past>(held?.5:0):d>reach+held||length<1e-6||over>(held?.4:0))continue; // over: past the open ends of a loop
  if(lost)normal.copy(Y).applyQuaternion(old?.q||identity);else normal.divideScalar(length);
  const force=(p.strength||1)*(own?1:1-fade*smooth(d/reach));
  // A narrow retention band prevents capture events chattering at a saddle.
  const weight=force*(own?1:1-smooth(d/reach))/((d+.45)**2);
  const score=weight*(old?.field===field&&!field._surface?.neighbors?.length&&!field._surface?.joined?1.12:1);
  out.push({field,ground:probe?.ground,tight:!!probe?.ground||!!field._surface?.tight,center,r,normal,d,weight,score,force,tileGap});
 }
}
export function orbitFrame(samples,old,body){
 samples.sort((a,b)=>b.score-a.score||a.tileGap-b.tileGap||a.center.x-b.center.x||a.center.y-b.center.y||a.center.z-b.center.z);
 const first=samples[0],prev=old?.q||identity,prior=Y.clone().applyQuaternion(prev);
 let n=first.normal.clone(),strength=first.force;
 if(samples.length>1&&first.field.part.props?.blend!==false){
  const v=new V();let sum=0,g=0;
  for(const a of samples){
   if(a.field.part.props?.blend===false)continue;
   v.addScaledVector(a.normal,a.weight);sum+=a.weight;g+=a.weight*a.force;
  }
  if(sum>1e-9){
   const influence=smooth(first.d/1.3),relative=v.length()/sum;
   if(relative>.025)n.lerp(v.normalize(),influence);else n.copy(prior);
   strength+=(g/sum*Math.max(.12,relative)-strength)*influence;
  }
 }
 if(n.lengthSq()<1e-8)n.copy(prior);
 n.normalize();
 // Parallel transport preserves heading over the poles. Limit a reversal in
 // open space; near the landing surface collision needs the exact normal.
 const step=new Q().setFromUnitVectors(prior,n);
 if(old?.orbit&&!body.isProjectile&&(first.d>.18||first.tight)){
  const limit=first.tight?(body.mounted?.body?.grounded ? .22 : .115):.075+.48*(1-smooth(first.d/1.1));
  if(step.angleTo(identity)>limit)step.rotateTowards(identity,step.angleTo(identity)-limit);
 }
 const q=step.multiply(prev).normalize();
 // A body tracks the transported tangent, even when the target normal
 // rotates faster than the permitted turn rate at a sharp corner.
 if(first.tight&&first.d<.55){
  const feet=body.mounted?.pos||body.pos;
  const distance=first.center.distanceTo(feet);
  first.center.copy(feet).addScaledVector(Y.clone().applyQuaternion(q),-distance);
 }
 return {q,strength,angleError:first.tight?Y.clone().applyQuaternion(q).angleTo(first.normal):0,ground:first.ground,field:first.field,center:first.center,r:first.r,d:first.d};
}

// A spherical shock front is a small circle. Render and test the same angular
// radius so that the wave still reaches a player around the far side.
export function beginWave(owner,wave,origin=owner.pos){
 const frame=owner.gravityFrame,o=frame?.orbit;
 if(!o)return;
 if(o.field._surface){
  const rays=[];
  for(let j=0;j<64;j++){
   const angle=Math.PI*j/32;
   rays.push({field:o.field,point:origin.clone().applyQuaternion(frame.q),dir:new V(Math.sin(angle),0,Math.cos(angle)).applyQuaternion(frame.q),up:Y.clone().applyQuaternion(frame.q)});
  }
  wave.orbit={rays,last:0};return;
 }
 const center=o.center.clone();
 const normal=origin.clone().applyQuaternion(frame.q).sub(center).normalize();
 wave.orbit={center,normal,r:o.r,q:new Q().setFromUnitVectors(Y,normal)};
}
export function wavePose(owner,wave,player,extra=0){
 if(wave.orbit.rays)return terrainWave(owner,wave,player,extra);
 const {center,normal,r,q}=wave.orbit;
 const theta=Math.min(Math.PI,wave.r/r);
 const pos=center.clone().addScaledVector(normal,(r+.05)*Math.cos(theta));
 const radius=(r+.05)*Math.sin(theta);
 const hitPos=player?.pos.clone();
 if(hitPos&&owner.gravityFrame)hitPos.applyQuaternion(owner.gravityFrame.q);
 const radial=hitPos?.sub(center);
 const hits=!!radial&&Math.abs(radial.angleTo(normal)*r-wave.r)<.57+extra&&Math.abs(radial.length()-r)<.52;
 return {pos,radius,q,hits,done:theta>=Math.PI};
}

// A travelling pulse carries its own tangent. Transport each ray with the
// normal so that the visual front and its contact test go over the same edge.
function advanceRay(ray,dist){
 const {dir,point,up}=ray;
 while(dist>1e-7){
  const step=Math.min(dist,.24);dist-=step;
  point.addScaledVector(dir,step);
  let patch=support(ray.field,point),d=point.distanceTo(patch.center)-patch.r;
  for(const f of ray.field._surface.neighbors||[]){
   if(f.inactive||f.alive===false)continue;
   const next=support(f,point),gap=point.distanceTo(next.center)-next.r;
   if(gap<d-1e-7){d=gap;patch=next;ray.field=f}
  }
  const n=point.clone().sub(patch.center).normalize();
  dir.applyQuaternion(new Q().setFromUnitVectors(up,n));up.copy(n);
  point.copy(patch.center).addScaledVector(up,patch.r);
 }
}
function terrainWave(owner,wave,player,extra){
 const o=wave.orbit;
 const p=player?.pos.clone();
 if(p&&owner.gravityFrame)p.applyQuaternion(owner.gravityFrame.q);
 const points=[],rays=o.rays;
 let hits=false;
 for(const ray of rays){
  advanceRay(ray,wave.r-o.last);
  points.push(ray.point.clone().addScaledVector(ray.up,.08));
 }
 o.last=wave.r;
 if(p)for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],v=b.clone().sub(a),delta=p.clone().sub(a);
  if(v.lengthSq()>5)continue;
  delta.addScaledVector(v,-Math.max(0,Math.min(1,v.dot(delta)/Math.max(1e-8,v.lengthSq()))));
  if(delta.lengthSq()<.27){hits=true;break}
  if(extra>0){
   const height=delta.dot(rays[i].up);
   if(Math.abs(height)<.52&&delta.lengthSq()-height*height<(.52+extra)**2){hits=true;break}
  }
 }
 return {points,hits,done:false,radius:wave.r};
}
export function beamPath(owner,angle,height,len){
 const f=owner.gravityFrame,o=f.orbit;
 const up=Y.clone().applyQuaternion(f.q),dir=new V(Math.sin(angle),0,Math.cos(angle)).applyQuaternion(f.q);
 const ray={field:o.field,point:owner.pos.clone().applyQuaternion(f.q),dir,up},path=[];
 for(let j=0;j<=20;j++){
  const dist=j*len/20;
  if(o.field._surface){
   if(j)advanceRay(ray,len/20);
   path.push(ray.point.clone().addScaledVector(up,height).applyQuaternion(f.inv));
  }else{
   if(dist>Math.PI*o.r)break;
   path.push(o.center.clone().addScaledVector(up,Math.cos(dist/o.r)*(o.r+height)).addScaledVector(dir,Math.sin(dist/o.r)*(o.r+height)).applyQuaternion(f.inv));
  }
 }
 return path;
}

// Surface spells can be emitted in a controller's rotated coordinates.
// Persist the patch in world space so later movement cannot move the mark.
export function markOnPlanet(frame,point){
 const o=frame.orbit,world=point.clone().applyQuaternion(frame.q);
 const contact=o.field._surface?support(o.field,world,true):o;
 const axis=world.clone().sub(contact.center).normalize();
 return {pos:contact.center.clone().addScaledVector(axis,contact.r),axis};
}
