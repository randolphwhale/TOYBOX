// Home models and franchise additions share a one-time merge. Keep moving
// children, individually lit details and translucent surfaces independent.
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const inverse=new THREE.Matrix4(),transform=new THREE.Matrix4();
function movable(o,root){
  for(let p=o;p&&p!==root;p=p.parent){
    if(!p.visible||/^(anim|glow)/.test(p.name))return true;
  }
  return false;
}
function localGeometry(o){
  const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
  if(!g.attributes.normal)g.computeVertexNormals();
  if(!g.attributes.uv)g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
  return g.applyMatrix4(transform.multiplyMatrices(inverse,o.matrixWorld));
}

export function mergeByMaterial(root){
  root.updateMatrixWorld(true);
  inverse.copy(root.matrixWorld).invert();
  const buckets=new Map();
  root.traverse(o=>{
    if(!o.isMesh||o.children.length||movable(o,root)||!o.geometry?.attributes?.position)return;
    const m=o.material;
    if(!m||Array.isArray(m)||m.transparent||m.vertexColors||o.isSkinnedMesh||o.isInstancedMesh)return;
    const key=m.uuid+(o.castShadow?'s':'n');
    if(!buckets.has(key))buckets.set(key,[]);
    buckets.get(key).push(o);
  });
  for(const group of buckets.values()){
    // Do not duplicate or de-index a mesh that cannot save a draw call.
    if(group.length===1)continue;
    const list=group.map(localGeometry);
    let merged;
    try{merged=mergeGeometries(list,false);}
    catch{merged=null;}
    finally{for(const g of list)if(g!==merged)g.dispose();}
    if(!merged)continue;
    const first=group[0];
    const result=new THREE.Mesh(merged,first.material);
    result.castShadow=first.castShadow;result.receiveShadow=true;
    for(const item of group)item.removeFromParent();
    root.add(result);
  }
  const empty=[];
  root.traverse(o=>{
    if(o!==root&&!o.isMesh&&!o.children.length&&!/^(anim|glow)/.test(o.name))empty.push(o);
  });
  for(const node of empty)node.removeFromParent();
  return root;
}
