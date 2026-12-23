// Distance from the actual mitten surface to the lip volume. Project
// scene vertices into the same gravity frame as the live grip collider.
import {Vector3 as V,Quaternion as Q} from 'three';
const point=new V(),up=new V(0,1,0);
export function handGap(p){
 const col=p.ledge.col;
 if(!col)throw Error('No active lip');
 const inv=p.ctx.worldRef?.gravity?.inFrame?null:p.gravityFrame?.inv;
 // The projected height-field bounds include empty columns. Measure
 // against the real box in its own coordinates for a tilted collider.
 const tilt=col._tb&&new Q().setFromAxisAngle(up,col.yaw).multiply(new Q().fromArray(col._tq)).invert();
 const shape=tilt?col._tbase:col;
 p.model.root.updateWorldMatrix(true,true);
 return p.model.mittens.map(m=>{
  let gap=Infinity;
  // successor mittens are several meshes in an inner group: measure them all
  m.traverse(o=>{
   if(!o.isMesh||!o.visible||o.userData.actorBatch)return;
   const verts=o.geometry.attributes.position;
   for(let i=0;i<verts.count;i++){
    point.fromBufferAttribute(verts,i).applyMatrix4(o.matrixWorld);
    if(inv)point.applyQuaternion(inv);
    if(tilt)point.sub(col.pivot).applyQuaternion(tilt);
    gap=Math.min(gap,shape.sdf(point.x,point.y,point.z));
   }
  });
  return gap/p.scale;
 });
}
