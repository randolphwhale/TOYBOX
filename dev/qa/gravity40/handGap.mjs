// Distance from the actual mitten surface to the lip volume. Project
// scene vertices into the same gravity frame as the live grip collider.
import {Vector3 as V} from 'three';
const point=new V();
export function handGap(p){
 const col=p.ledge.col;
 if(!col)throw Error('No active lip');
 const inv=p.ctx.worldRef?.gravity?.inFrame?null:p.gravityFrame?.inv;
 p.model.root.updateWorldMatrix(true,true);
 return p.model.mittens.map(m=>{
  const o=m.children[0],verts=o.geometry.attributes.position;
  let gap=Infinity;
  for(let i=0;i<verts.count;i++){
   point.fromBufferAttribute(verts,i).applyMatrix4(o.matrixWorld);
   if(inv)point.applyQuaternion(inv);
   gap=Math.min(gap,col.sdf(point.x,point.y,point.z));
  }
  return gap/p.scale;
 });
}
