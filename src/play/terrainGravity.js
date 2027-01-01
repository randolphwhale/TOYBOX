// A local union of the live solid colliders. Surface normals are sampled at
// body scale, keeping bevels out of the authored mesh and level format.
import {Triangle,Vector3 as V,Quaternion as Q} from 'three';
const solid=c=>c.enabled&&!c.removed&&c.flags.solid&&!c.flags.oneWay&&!c.flags.sensor&&!c.flags.water;
export const terrainSource=e=>!e.part?.props?.$look?.passage&&!!e.part?.props?.wrapGravity&&e.colliders?.some(c=>c.flags.solid&&!c.flags.oneWay&&!c.flags.sensor);
export function makeShells(fields){
 const links=new Map();
 for(const f of fields)if(terrainSource(f)){
  const key=String(f.part.props.wrapGroup||'').trim()||f;
  let group=links.get(key);
  if(!group)links.set(key,group={members:[]});
  group.members.push(f);f._surface={shell:group};
 }
}
export function shellControls(f){
 const p=f.part.props;
 return {enemies:p.wrapEnemies,kartOnly:p.wrapKartOnly,priority:p.wrapPriority,enable:p.wrapEnable,entered:p.wrapEntered,reach:p.wrapReach??8,strength:p.wrapPull??1,shots:p.wrapShots??1};
}
function bounds(c,x,y,z){
 return Math.max(0,c.minX-x,x-c.maxX,c.minY-y,y-c.maxY,c.minZ-z,z-c.maxZ);
}
export function shellProbe(group,pos,accept,limit=Infinity,project=false){
 const {x,y,z}=pos;
 let near=null,best=limit;
 const candidates=[];
 for(const owner of group.members){
  if(owner.inactive||owner.alive===false)continue;
  const reach=accept&&!project?(owner.part.props.wrapReach??8):Infinity;
  let allowed;

  for(const c of owner.colliders){
   if(!solid(c)||bounds(c,x,y,z)>Math.min(best+3,reach))continue;
   if(accept&&!(allowed??=accept(owner)))break;
   const d=gap(c,x,y,z);
   if(!Number.isFinite(d)||d>reach)continue;
   if(d<best){best=d;near=c}
   if(d<=best+3)candidates.push(c);
  }
 }
 if(!near)return null;
 const field=near.owner,h=Math.max(.15,Math.min(1.5,field.part.props.wrapEase??1.05));
 const local=candidates.filter(c=>bounds(c,x,y,z)<=Math.max(0,best)+2*h+.05);
 function distance(x,y,z){
  let d=Infinity;
  for(const c of local){
   if(d>0&&bounds(c,x,y,z)>d)continue;
   const a=gap(c,x,y,z);
   if(Number.isFinite(a))d=Math.min(d,a);
  }
  return d;
 }
 // A finite stencil tied to world axes changes shape relative to a
 // rotating corner. Sample along the solid's axes so a rigidly moving
 // course has the same normals and turning radius as its stationary twin.
 const basis=near._tb||near.yaw?new Q().setFromAxisAngle(Y,near.yaw):null;
 if(near._tb)basis.multiply(new Q().fromArray(near._tq));
 function gradient(dist,h){
  if(!basis)return new V(dist(x+h,y,z)-dist(x-h,y,z),dist(x,y+h,z)-dist(x,y-h,z),dist(x,y,z+h)-dist(x,y,z-h));
  const g=new V(),v=new V();
  for(let i=0;i<3;i++){
   v.set(0,0,0).setComponent(i,h).applyQuaternion(basis);
   g.setComponent(i,dist(x+v.x,y+v.y,z+v.z)-dist(x-v.x,y-v.y,z-v.z));
  }
  return g.applyQuaternion(basis);
 }
 const n=gradient(distance,h);
 if(!Number.isFinite(n.lengthSq())||n.lengthSq()<1e-9){
  if(near._tb){
   const v=toBase(near,x,y,z);
   near._tbase.outwardNormal(v.x,v.y,v.z,n);
   n.applyQuaternion(inverse.invert()).applyAxisAngle(Y,near.yaw);
  }else near.outwardNormal(x,y,z,n);
 }
 n.normalize();
 // A wide stencil can straddle opposite faces of a thin wedge or two
 // separate pillars. Keep the local outward direction in that case.
 if(best<.85){
  const t=Math.min(.19,h*.45);
  // A looping ribbon has adjacent runs with opposite undersides.
  // Resolve its small-scale normal on the contacted segment.
  const localGap=near.owner?.part?.type==='shape_loop'?(x,y,z)=>gap(near,x,y,z):distance;
  const fine=gradient(localGap,t);
  if(fine.lengthSq()>1e-8){
   fine.normalize();
   const dot=n.dot(fine);
   if(dot<.68)n.lerp(fine,Math.min(1,(.68-dot)*1.4)).normalize();
  }
 }
 // Outside the surface the averaged normal turns progressively around a
 // sharp edge. Give the soles a small clearance there instead of clipping.
 const r=Math.max(2,h*3);
 const d=best;
 return {field,ground:near,normal:n,distance:d,r,center:pos.clone().addScaledVector(n,-Math.max(.02,r+d))};
}

// Height differences overestimate distance at a near-vertical rim. Search
// the adjacent columns as well, including their bottom surfaces.
// Swept ribbons have empty corners inside their bounding rectangles.
 // Measure to the actual triangles, including vertical sections.
const sample=new V(),closest=new V();
function sweepGap(c,x,y,z){
 const {start,end,origin,w,h,d}=c.desc.sweep;
 if(!c._gravityFaces||c._gravitySize!==c.h||c._gravityX!==c.hx||c._gravityZ!==c.hz){
  const points=arr=>arr.map(p=>new V((p[0]-origin[0])*2*c.hx/w,(p[1]-origin[1])*c.h/h,(p[2]-origin[2])*2*c.hz/d));
  const a=points(start),b=points(end),faces=[];
  for(let i=0;i<a.length;i++){
   const j=(i+1)%a.length;
   faces.push(new Triangle(a[i],b[i],a[j]),new Triangle(a[j],b[i],b[j]));
   if(i&&j)faces.push(new Triangle(a[0],a[i],a[j]),new Triangle(b[0],b[i],b[j]));
  }
  c._gravityFaces=faces;c._gravitySize=c.h;c._gravityX=c.hx;c._gravityZ=c.hz;
 }
 const [u,v]=c.toLocal(x,z,[]);
 sample.set(u,y-c.y0,v);
 let best=Infinity;
 for(const f of c._gravityFaces){
  const r=f.closestPointToPoint(sample,closest).distanceToSquared(sample);
  if(r<best)best=r;
 }
 return (c.containsPoint(x,y,z)?-1:1)*Math.sqrt(best);
}
// A tilted collider's world column can have empty corners, miss a steep
// wall or merge two intervals. Measure in its original solid instead.
// The base already contains scale and descriptor offsets, but no yaw.
const Y=new V(0,1,0),point=new V(),inverse=new Q();
function toBase(c,x,y,z){
 const dx=x-c.pivot.x,dz=z-c.pivot.z;
 return point.set(dx*c.cos-dz*c.sin,y-c.pivot.y,dx*c.sin+dz*c.cos)
  .applyQuaternion(inverse.fromArray(c._tq).invert());
}
function gap(c,x,y,z){
 const type=c.owner?.part?.type;
 if(c._tb){
  const v=toBase(c,x,y,z);
  return shapeGap(c._tbase,v.x,v.y,v.z,type);
 }
 return shapeGap(c,x,y,z,type);
}
function shapeGap(c,x,y,z,type){
 if(c.desc?.sweep)return sweepGap(c,x,y,z);
 if(!c.topFn&&!c.bottomFn)return c.sdf(x,y,z);
 const p=c.toLocal(x,z,[]),q=[];
 // The outer corners of this height map have zero thickness. Track
 // the curved rim instead of flipping between two coincident sheets.
 if(type==='shape_corner_round'){
  const a=p[0]+c.hx,b=p[1]+c.hz,v=y-c.y0;
  const x0=Math.max(0,a),z0=Math.max(0,b),r=Math.hypot(x0,z0);
  const w=r>1e-8?r/Math.hypot(x0/(2*c.hx),z0/(2*c.hz)):2*Math.min(c.hx,c.hz);
  const u=Math.min(1,Math.max(0,(r*w+(c.h-v)*c.h)/(w*w+c.h*c.h)));
  const slant=Math.hypot(r-u*w,v-(1-u)*c.h);
  if(v>=0&&r/w+v/c.h<=1&&a>=0&&b>=0)return -Math.min(a,b,v,slant);
  const section=v<0?Math.hypot(v,Math.max(0,r-w)):r/w+v/c.h<=1?0:slant;
  return Math.hypot(Math.min(0,a),Math.min(0,b),section);
 }
 // Wall Ledge has a discontinuous top and underside. Both faces of
 // the vertical riser must contribute even outside the shelf footprint.
 const overhang=type==='shape_overhang';
 if(overhang||type==='shape_ledge'){
  const ax=Math.abs(p[0])-c.hx,ay=y-c.y0,z0=p[1]+(overhang?-.1:.2)*c.hz;
  const boxGap=(a,b,d)=>Math.hypot(Math.max(0,a),Math.max(0,b),Math.max(0,d))+Math.min(0,Math.max(a,b,d));
  return Math.min(boxGap(ax,Math.max(-ay,ay-c.h),Math.max(-c.hz-p[1],z0)),
   boxGap(ax,Math.max((overhang ? .62 : .47)*c.h-ay,ay-(overhang?1:.55)*c.h),Math.max(-c.hz-p[1],p[1]-c.hz)));
 }
 const foot=c.footprintSD(p[0],p[1],q);
 if(foot<=0){q[0]=p[0];q[1]=p[1]}
 const high=y-c.topLocal(q[0],q[1]),low=c.bottomLocal(q[0],q[1])-y;
 const vertical=Math.max(low,high);
 if(vertical<=0)return Math.max(foot,vertical);
 if(low>0&&!c.bottomFn||high>0&&!c.topFn)return Math.hypot(Math.max(0,foot),vertical);
 let u=q[0],v=q[1],best=vertical*vertical+Math.max(0,foot)**2;
 let step=Math.min(Math.sqrt(best)*.65,Math.max(c.hx,c.hz)*.5);
 for(let i=0;i<6&&step>.003;i++,step*=.5){
  const a=u,b=v;
  for(let j=0;j<4;j++){
   c.closestLocal(a+(j===0?step:j===1?-step:0),b+(j===2?step:j===3?-step:0),q);
   const dx=p[0]-q[0],dz=p[1]-q[1],h=dx*dx+dz*dz;
   if(h>=best)continue;
   const dy=Math.max(0,y-c.topLocal(q[0],q[1]),c.bottomLocal(q[0],q[1])-y);
   if(h+dy*dy<best){best=h+dy*dy;u=q[0];v=q[1]}
  }
 }
 return Math.sqrt(best);
}
