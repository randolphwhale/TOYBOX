// Editor build measurements. Geometry extents include hats, wings and tools.
// They are useful for review, not a mandate for matching limb collisions.
import {engine,makeWorld,setInput,stubInput,seedRandom} from '../lib.mjs';
import {mission} from './levels.mjs';
import {core} from './core.mjs';
import {num} from './drive.mjs';
const {registry,kit,THREE:T}=await engine();await registry.ensureAll();
function inspect(def,props){
 const mesh=def.buildMesh({id:'review',type:def.id,pos:[0,0,0],scale:[1,1,1],rot:0,yaw:0,props},kit);
 mesh.updateMatrixWorld(true);
 let tris=0,parts=0;
 const box=new T.Box3(),colors=[];
 mesh.traverseVisible(o=>{
  if(!o.isMesh)return;
  const g=o.geometry;
  if(!g.boundingBox)g.computeBoundingBox();
  box.union(g.boundingBox.clone().applyMatrix4(o.matrixWorld));
  tris+=(g.index?.count||g.attributes.position.count)/3;
  colors.push(o.material.color?.getHexString());
  parts++;
 });
 const [x,y,z]=box.getSize(new T.Vector3()).toArray();
 return {min:num(box.min.y),max:num(box.max.y),x:num(x),z:num(z),tris,parts,colors};
}
async function live(id,size,shape='moon'){
 const {level}=mission(id,shape,{props:size==null?{}:{size}});
 const restore=seedRandom(45),input=stubInput(),w=await makeWorld(level);
 try{
  setInput(w,input);
  const e=w.entities.find(x=>x.part.type===id),pose=e.object3D.userData.poseBoss;
  let ok=!!e?.body,wind=0;
  for(let i=0;i<172;i++){
   w.update(1/60);input.clearEdges();
   if(e._pose?.wind>.5)wind++;
   if(!Number.isFinite(e.body.height+e.body.radius+e.pos.lengthSq())||e.alive===false)ok=false;
   if(i%15===0){
    e.object3D.updateMatrixWorld(true);
    e.object3D.traverse(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))ok=false});
   }
  }
  return {size:e.size,height:num(e.body.height),radius:num(e.body.radius),ok:ok&&e.awake,animated:!!pose,wind};
 }finally{w.dispose();restore()}
}
let failed=0;
for(const id of Object.keys(core)){
 if(process.argv.length>2&&!process.argv.slice(2).some(p=>id.includes(p)))continue;
 const d=registry.getDef(id),s=d.props.size.default;
 const plain=inspect(d,{}),small=inspect(d,{size:1}),big=inspect(d,{size:4});
 const recolor=inspect(d,{color:'#23e185'});
 const {colors,...bounds}=plain;
 const scaleKeys=['min','max','x','z'];
 const scaled=scaleKeys.every(k=>Math.abs(small[k]*4-big[k])<.01);
 const paint=colors.filter((c,i)=>recolor.colors[i]!==c).length;
 const sizes=[await live(id),await live(id,1,'column'),await live(id,4,'column')];
 const [normal,lo,hi]=sizes;
 const body=normal.size===s&&lo.size===1&&hi.size===4&&['height','radius'].every(k=>
   Math.abs(lo[k]*4-hi[k])<.01&&Math.abs(lo[k]*s-normal[k])<.01);
 const row={id,size:s,height:normal.height,radius:normal.radius,...bounds,small:small.max,large:big.max,scaled,paint,body,sizes};
 if(!scaled||!paint||!body||sizes.some(x=>!x.ok||!x.animated||!x.wind))failed++;
 console.log(JSON.stringify(row));
}
if(failed)process.exitCode=1;
