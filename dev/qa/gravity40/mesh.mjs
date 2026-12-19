import {Raycaster,Vector3 as V} from 'three';
// Return a world-space face, not a hit distance from the engine's collision
// proxy. Reject invisible subtrees, hidden materials and the far side.
export function faceAt(root,pos,up){
 const ray=new Raycaster(pos.clone().addScaledVector(up,.6),up.clone().negate(),0,1.2);
 const hit=ray.intersectObjects(Array.isArray(root)?root:[root],true).find(h=>{
  if(!h.face)return false;
  for(let o=h.object;o;o=o.parent)if(!o.visible)return false;
  const m=h.object.material;
  return (Array.isArray(m)?m[h.face.materialIndex]:m)?.visible!==false;
 });
 if(!hit)return null;
 const {object,face}=hit;
 return [face.a,face.b,face.c].map(i=>new V().fromBufferAttribute(object.geometry.attributes.position,i)
   .applyMatrix4(object.matrixWorld).toArray());
}
