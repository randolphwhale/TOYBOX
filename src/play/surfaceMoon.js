import {shellProbe} from './terrainGravity.js';
import {Vector3 as V, Quaternion as Q, Curve} from 'three';
export const tiles=['block','grass_block','sand_block','snow_block','ground_slab','ice_block'];
const y=new V(0,1,0);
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
export function surfaceMoon(e){
 return e.part?.type==='gravity_ribbon'||(e.part?.props?.surfaceMoon&&!(e.part.props.sectionCount>1)&&tiles.includes(e.part.type));
}
export function prepareSurfaces(fields){
 const groups=new Map();
 for(const f of fields){
  delete f._surface;
  if(!surfaceMoon(f))continue;
  const p=f.part.props||{},q=new Q().setFromAxisAngle(y,f.yaw||0);
  if(f._colTilt)q.multiply(new Q().fromArray(f._colTilt));
  const s=f._surface={q,inv:q.clone().invert()};
  if(f.part.type==='gravity_ribbon'){
   s.curve=new MoonPath(p.path==='eight',p.lengthFactor);s.r=2*f.scale.x;
   s.points=s.curve.getPoints(80).map(v=>v.multiplyScalar(f.scale.x));continue;
  }
  const w=f.part.type==='ground_slab'?8:2;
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
export function support(f,pos,project=false){
 if(f._surface.shell)return shellProbe(f._surface.shell,pos,f._surface.shell.enabled,Infinity,project)||{center:pos.clone().addScaledVector(y,-2),r:2};
 const s=f._surface,v=pos.clone().sub(f.pos).applyQuaternion(s.inv);
 let c;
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
 return {center:c.applyQuaternion(s.q).add(f.pos),r:s.r};
}
