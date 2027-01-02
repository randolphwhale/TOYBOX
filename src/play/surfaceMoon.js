import {shellProbe} from './terrainGravity.js';
import {planetShape} from './planetShapes.js';
import {fieldShape,sensed} from './fieldShapes.js';
import {RIDES} from './bends.js';
import {Vector3 as V, Quaternion as Q, Curve} from 'three';
export const tiles=['block','grass_block','sand_block','snow_block','ground_slab','terrain_block','ice_block'];
export const isPlanetoid=t=>t==='gravity_planet'||t==='gravity_planetoid'; // the legacy planet and its remake
const y=new V(0,1,0);
// Geometry is built in material coordinates. Motion applies tilt there,
// then world yaw. Sampling and attached routes need the same live pose.
export function supportRotation(f){
 const q=new Q().setFromAxisAngle(y,f.yaw||0);
 return f._colTilt?q.multiply(new Q().fromArray(f._colTilt).normalize()):q;
}
export function corner(size,p){
 return Math.min(...size.map(v=>v*.5),Math.max(.1,p?.rounding??1.6));
}
// The two paths share the same curve for the rendered tube and its moving
// sphere of support. The crossing is a bridge, with clearance below it.
export class MoonPath extends Curve {
 constructor(eight,length=1){super();this.eight=eight;this.length=Math.min(1.5,Math.max(.9,+length||1))}
 getPoint(t,v=new V()){
  const a=t*2*Math.PI;
  return this.eight?v.set(14*this.length*Math.sin(a),6-4*Math.cos(a),9*Math.sin(2*a)):v.set(9*this.length*Math.sin(a),2,9*Math.cos(a));
 }
}
// A piece the maker turned into a planet. planetKind (set in parts/planetOptions.js) names its inner shape.
export const planetSize=(def,part)=>{const k=part?.scale||[1,1,1],z=typeof def.sizeFor==='function'?def.sizeFor(part):def.size;return z.map((v,i)=>v*Math.abs(Array.isArray(k)?k[i]:k))};
// Springs, belts, one-way and false versions of a piece are not plain solid land, so they never pull.
export const canBePlanet=p=>!(p?.sectionCount>1)&&!['spring','moving belt'].includes(p?.footing)&&(!p?.passage||p.passage==='original')&&!p?.$look?.passage;
// (a piece whose shape takes more than its size and settings has a planetShape of its own)
export function planetOf(def,part){
 const p=part?.props;
 return def?.planetKind&&p?.planet&&canBePlanet(p)?def.planetShape?def.planetShape(part,true):planetShape(def.planetKind,planetSize(def,part),{edge:+p.planetEdge||0,props:p}):null;
}
// A planet and a Gravity Shape turn enemies too unless the maker switches that off. Older moons only do it when it was switched on.
export const turnsEnemies=(p,part)=>p?.enemies??(!!p?.planet||fieldPiece(part)||rides(part));
// "Uncouple gravity fields": the pull is a Gravity Shape piece of its own now, and this one is a plain solid of the same shape
export const uncoupled=part=>part?.props?.gravityUncoupled===true;
export const fieldPiece=part=>part?.type==='gravity_shape';
// A loop that is no planet, and still has the pull that carries him round it
export const rides=part=>RIDES.has(part?.type)&&!part.props?.planet&&!uncoupled(part)&&canBePlanet(part.props);
const rideOf=(def,part)=>rides(part)&&def?.planetKind?planetShape(def.planetKind,planetSize(def,part),{props:part.props||{},planet:'ride'}):null;
// A planet or field of a kind the old game did not have
export const newField=part=>fieldPiece(part)||rides(part)||!!part?.props?.planet||part?.type==='gravity_planetoid';
export function surfaceMoon(e){
 return fieldPiece(e.part)||rides(e.part)&&!!e.def?.planetKind||!!planetOf(e.def,e.part)&&!uncoupled(e.part)||e.part?.type==='gravity_ribbon'||(e.part?.props?.surfaceMoon&&!(e.part.props.sectionCount>1)&&tiles.includes(e.part.type));
}
export function prepareSurfaces(fields){
 const groups=new Map();
 for(const f of fields){
  delete f._surface;
  if(!surfaceMoon(f))continue;
  const p=f.part.props||{},q=supportRotation(f);
  const s=f._surface={q,inv:q.clone().invert(),yaw:f.yaw,tilt:f._colTilt};
  if(f.part.type==='gravity_ribbon'){
   s.curve=new MoonPath(p.path==='eight',p.lengthFactor);s.r=2*f.scale.x;
   s.points=s.curve.getPoints(80).map(v=>v.multiplyScalar(f.scale.x));continue;
  }
  s.shape=fieldPiece(f.part)?fieldShape(f.part,planetSize(f.def,f.part)):planetOf(f.def,f.part)||rideOf(f.def,f.part);
  // Tighter than this, a running step turns more than a few degrees: ease the frame round the edge
  if(s.shape){s.r=s.shape.r;s.tight=s.r<1.6;continue}
  const w=/^(ground_slab|terrain_block)$/.test(f.part.type)?8:2;
  const size=[w*f.scale.x,f.scale.y,w*f.scale.z];
  s.r=corner(size,p);s.max=new V(size[0]/2,size[1],size[2]/2);
  s.min=new V(-s.max.x,0,-s.max.z);
  const key=String(p.moonLink||'').trim();
  if(key){if(!groups.has(key))groups.set(key,[]);groups.get(key).push(f)}
 }
 // Fuse complete matching faces in local space, leaving open gaps intact.
 for(const group of groups.values())for(const a of group){
  a._surface.neighbors=[];
  const s=a._surface,lo=s.min.clone(),hi=s.max.clone();
  for(const b of group){
   if(a===b||s.q.angleTo(b._surface.q)>.0001)continue;
   const off=b.pos.clone().sub(a.pos).applyQuaternion(s.inv);
   const L=off.clone().add(b._surface.min),H=off.clone().add(b._surface.max);
   for(const k of ['x','y','z']){
    if(!['x','y','z'].every(j=>j===k||L[j]<=s.min[j]+.002&&H[j]>=s.max[j]-.002))continue;
    if(Math.abs(L[k]-s.max[k])<.002){hi[k]=s.max[k]+s.r;s.neighbors.push(b)}
    if(Math.abs(H[k]-s.min[k])<.002){lo[k]=s.min[k]-s.r;s.neighbors.push(b)}
   }
  }
  s.lo=lo;s.hi=hi;
 }
 for(const f of fields){
  const s=f._surface;if(!s?.min)continue;
  if(s.neighbors?.length)f.object3D?.traverse(m=>{
   if(!m.geometry?.userData?.moonSkin||m.userData.joined)return;
   m.userData.joined=true;
   const geo=m.geometry.clone();delete geo.userData.shared;
   const a=geo.attributes.position,n=geo.attributes.normal;
   for(const [i,k] of ['x','y','z'].entries()){
    const left=s.lo[k]<s.min[k],right=s.hi[k]>s.max[k];
    if(!left&&!right)continue;
    const mid=(s.min[k]+s.max[k])*.5;
    for(let j=0;j<a.count;j++){
     const t=j*3+i,v=a.array[t]*f.scale[k];
     if(right&&v>=s.max[k]-s.r-.0001&&(v>mid+.00001||n.array[t]>0))a.array[t]=s.max[k]/f.scale[k];
     if(left&&v<=s.min[k]+s.r+.0001&&(v<mid-.00001||n.array[t]<0))a.array[t]=s.min[k]/f.scale[k];
    }
   }
   if(!m.geometry.userData.shared)m.geometry.dispose();
   m.geometry=geo;
  });
  s.lo=(s.lo||s.min).addScalar(s.r);s.hi=(s.hi||s.max).addScalar(-s.r);
 }
}
// An uncoupled planet no longer pulls, but it is still solid all the way round for whoever walks it by another field
export function bodyOf(e){
 const shape=uncoupled(e.part)&&planetOf(e.def,e.part);if(!shape)return null;
 const q=supportRotation(e);return {shape,q,inv:q.clone().invert(),yaw:e.yaw,tilt:e._colTilt};
}
// was: the turn of whoever is asking until now (gravity frame), which decides between two walls of a hollow
export function support(f,pos,project=false,was=null){
 const s=f._surface||f._roundBody;
 if(s.shell)return shellProbe(f._surface.shell,pos,f._surface.shell.enabled,Infinity,project)||{center:pos.clone().addScaledVector(y,-2),r:2};
 const q=f.yaw===s.yaw&&f._colTilt===s.tilt?s.q:supportRotation(f);
 const v=pos.clone().sub(f.pos).applyQuaternion(q===s.q?s.inv:q.clone().invert());
 let c;
 if(s.shape?.sense){const at=sensed(s.shape,v,s.shape.hollow&&was?y.clone().applyQuaternion(was).applyQuaternion(q.clone().invert()):undefined);at.center.applyQuaternion(q).add(f.pos);at.tileGap=0;return at}
 if(s.shape){
  c=s.shape.core(v,new V());const at={r:s.shape.rad(v,c),tileGap:0};
  if(s.shape.past)at.over=s.shape.past(v);
  if(s.shape.holds?.(v))at.within=s.shape.hold;
  at.center=c.applyQuaternion(q).add(f.pos);return at;
 }
 if(s.curve){
  let i=0,best=Infinity;
  for(let j=0;j<80;j++){const d=s.points[j].distanceToSquared(v);if(d<best){i=j;best=d}}
  let t=i/80,h=1/80;
  const u=new V();
  for(let j=0;j<13;j++){
   h*=.5;const a=s.curve.getPoint(t-h,u).multiplyScalar(f.scale.x).distanceToSquared(v);
   const b=s.curve.getPoint(t+h,u).multiplyScalar(f.scale.x).distanceToSquared(v);
   if(Math.min(a,b)<best){t+=a<b?-h:h;best=Math.min(a,b)}
  }
  c=s.curve.getPoint(t).multiplyScalar(f.scale.x);
 }else{
  c=v.clone().clamp(s.lo,s.hi);
  if(c.distanceToSquared(v)<1e-10){
   let d=Infinity,k='y',edge=s.hi.y;
   for(const axis of ['y','x','z'])for(const b of [s.hi,s.lo])if(Math.abs(b[axis]-v[axis])<d){
    d=Math.abs(b[axis]-v[axis]);k=axis;edge=b[axis];
   }
   c[k]=edge+(edge===s.hi[k]?-1:1)*.00001;
  }
 }
 // Two linked tiles overlap beneath a fused face. A tiny penetration can
 // put the foot inside both support spheres. Keep the authored footprint
 // for breaking that tie independently of the direction the deck faces.
 const tileGap=s.neighbors?.length?v.distanceToSquared(v.clone().clamp(s.min,s.max)):0;
 return {center:c.applyQuaternion(q).add(f.pos),r:s.r,tileGap};
}
// Trace a scripted route over the exterior, switching only through a
// matched face. A rounded tile's support sphere is local to one footprint.
export function surfaceContact(field,pos,accept){
 const s=field._surface;
 if(s.shell)return shellProbe(s.shell,pos,accept);
 let patch=support(field,pos),distance=pos.distanceTo(patch.center)-patch.r;
 for(const next of s.neighbors||[]){
  if(next.inactive||next.alive===false||accept&&!accept(next))continue;
  const hit=support(next,pos),gap=pos.distanceTo(hit.center)-hit.r;
  if(gap<distance-1e-7){distance=gap;patch=hit;field=next}
 }
 return {field,distance,normal:pos.clone().sub(patch.center).normalize(),...patch};
}
