// When the camera looks between touching pools the two internal walls
// otherwise tint the swimmer twice. Keep exposed faces and liquid changes.
// Only box volumes are convex with the same bounds as their side mesh.
import {Matrix4,Vector3} from 'three';
const point=new Vector3(),normal=new Vector3(),local=new Matrix4();
const active=e=>e?.water?.kind==='box'&&e.alive!==false&&!e.inactive&&!e._empty&&e.colliders?.[0]?.enabled;
function overlap(a,b){
 return a.minX<=b.maxX+1e-6&&b.minX<=a.maxX+1e-6&&a.minY<=b.maxY+1e-6&&
  b.minY<=a.maxY+1e-6&&a.minZ<=b.maxZ+1e-6&&b.minZ<=a.maxZ+1e-6;
}
function cover(a,b){
 const {position,normal:n}=a.geo.attributes;
 local.multiplyMatrices(b.inverse,a.mesh.matrixWorld);
 for(let i=0;i<position.count;i++){
  point.fromBufferAttribute(position,i);normal.fromBufferAttribute(n,i);
  // Probe the outer side too. Two boxes sharing an EXTERIOR face
  // must not punch a hole in it when one passes through the other.
  if(point.dot(normal)<0)normal.negate();
  point.applyMatrix4(local);
  a.inside[i]=b.bounds.containsPoint(point)&&b.bounds.containsPoint(
   point.addScaledVector(normal.transformDirection(local),.0001));
 }
 const ix=a.original;
 for(let i=0;i<ix.length;i+=3){
  if(a.inside[ix[i]]&&a.inside[ix[i+1]]&&a.inside[ix[i+2]])a.hide[i/3]=1;
 }
}
function apply(a){
 const ix=a.original,index=a.geo.index;
 let count=0,changed=false;
 for(let i=0;i<ix.length;i+=3)if(!a.hide[i/3]){
  for(let j=i;j<i+3;j++,count++)if(index.array[count]!==ix[j]){
   index.array[count]=ix[j];changed=true;
  }
 }
 if(changed)index.needsUpdate=true;
 a.geo.setDrawRange(0,count===ix.length?Infinity:count);
}
export function poolJoins(){
 const cache=new Map();
 function state(e){
  let a=cache.get(e);
  if(!a){
   const mesh=e.cfg?.sides?.[0]?.children?.[0],geo=mesh?.geometry;
   if(!geo?.index||!geo.attributes.normal||geo.userData.shared)return;
   geo.computeBoundingBox();
   a={mesh,geo,original:geo.index.array.slice(),inverse:new Matrix4(),
    bounds:geo.boundingBox.clone().expandByScalar(1e-6),
    inside:new Uint8Array(geo.attributes.position.count),hide:new Uint8Array(geo.index.count/3)};
   cache.set(e,a);
  }
  if(!a.seen){
   a.mesh.updateWorldMatrix(true,false);
   a.inverse.copy(a.mesh.matrixWorld).invert();a.seen=true;
  }
  return a;
 }
 // At most two occupied pools. No all-pairs scan, no geometry clones or
 // material forks. Level changes, rolls, separation and drains are live.
 function visit(e,skip,bodies){
  if(!active(e))return;
  for(const other of bodies){
   if(other===skip||other===e||!active(other)||e.water.liquid!==other.water.liquid||
     !overlap(e.colliders[0],other.colliders[0]))continue;
   const a=state(e),b=state(other);
   if(a&&b){cover(a,b);cover(b,a)}
  }
 }
 return (bodies,camera,swimmer)=>{
  visit(camera,null,bodies);
  if(camera!==swimmer)visit(swimmer,camera,bodies);
  for(const [e,a] of cache){
   apply(a);
   if(!a.seen)cache.delete(e);
   else{a.hide.fill(0);a.seen=false}
  }
 };
}
