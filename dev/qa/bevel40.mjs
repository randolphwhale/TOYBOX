// A world-round bevel should have the same cap, trim and underside
// assignments at any aspect ratio. Inspect the actual output triangles,
// including the wrapped soil's texture coordinates and extreme scales.
import {engine,installDomStub} from './lib.mjs';
import {world} from '../../src/games/unboxing/w1/index.js';
import assert from 'node:assert/strict';
installDomStub();
const {registry,kit,THREE}=await engine();await registry.ensureAll();
const stage=world.levels['w1-c3'],slabs=stage.parts.filter(p=>p.type==='ground_slab');
const cases=[[1,1,1],...[...slabs].map(s=>s.scale),[1,1,8],[4,1,1],[16,.25,8],[.25,12,1],[64,.25,64],[.25,.25,.25],[.25,16,.25]];
const V=THREE.Vector3,a=new V(),b=new V(),c=new V(),dir=new V();
const stats={},failures=[];
function inspect(label,root,scale,group){
 const spec=stats[group]??={count:0,errors:0,caps:0,trim:0,bottom:0,bodyOnCap:0,misplaced:0};
 const s=new V(...scale);
 let misplaced=0,bad=0,cap=0,base=0,lip=0,hasSoil=false;
 root.traverse(o=>{
   if(!Array.isArray(o.material)||o.material.length!==2||!o.geometry?.userData?.worldUV)return;
   const g=o.geometry,P=g.attributes.position,U=g.attributes.uv;
   const soil=!!o.material[1]?.map?.userData?.soil;
   hasSoil||=soil;
   for(const {start,count,materialIndex} of g.groups)for(let j=start;j<start+count;j+=3){
     const idx=k=>g.index?g.index.getX(j+k):j+k;
     a.fromBufferAttribute(P,idx(0)).multiply(s);
     b.fromBufferAttribute(P,idx(1)).multiply(s);
     c.fromBufferAttribute(P,idx(2)).multiply(s);
     dir.crossVectors(b.sub(a),c.sub(a));
     if(dir.lengthSq()<1e-17)continue;
     dir.normalize();
     const vmax=Math.max(U.getY(idx(0)),U.getY(idx(1)),U.getY(idx(2)));
     assert(Number.isFinite(vmax));assert(dir.y>-.999||materialIndex===1);
     if(dir.y>.60001&&materialIndex===0)cap++;
     if(dir.y<-.999&&materialIndex===1){base++;if(soil)assert(vmax<.5,label+' bottom samples trim')}
     if(dir.y>.60001&&materialIndex===1&&soil&&vmax<.5)bad++;
     if(dir.y>.60001&&materialIndex!==0||dir.y<.59999&&materialIndex===0)misplaced++;
     if(materialIndex===1&&soil&&dir.y>=-1e-6&&vmax>.9)lip++;
   }
 });
 assert(cap&&base,label+' cap/underside missing');
 if(hasSoil)assert(lip,label+' trim missing');
 if(group==='course')console.log(label,scale,'cap',cap,'trim',lip,'body on cap',bad,'misplaced',misplaced);
 spec.count++;spec.caps+=cap;spec.bottom+=base;spec.trim+=lip;spec.bodyOnCap+=bad;spec.misplaced+=misplaced;
 if(bad||misplaced){spec.errors++;failures.push({label,scale,bad,misplaced})}
}
function piece(p){return registry.getDef(p.type).buildMesh(p,kit)}
for(const p of slabs)inspect(stage.name+' '+p.id,piece(p),p.scale,'course');
for(const style of kit.SOIL_STYLES)for(const scale of cases)inspect(style,kit.landBlock(8,1,8,style,{scale}),scale,'materials');
const parts=['grass_block','ground_slab','sand_block','snow_block','block','sandstone_block','ice_floor','candy_block',...'block slab plate cube ground beam column wall cross tee ell'.split(' ').map(s=>'shape_'+s)];
for(const type of parts)for(const scale of cases){
 const p={type,id:'p',pos:[4,-1,2],rot:0,yaw:37,scale,props:{style:'grass'}};
 inspect(type,piece(p),scale,'parts');
}
// Deliberate top callbacks are author choices. A steep wedge's top remains
// the ramp even though the mapped UVs turn to follow its tall face.
const m=kit.soilInfo('grass'),scale=[2,16,1];
for(const [geo,top,isTop,verts] of [
 [kit.geo.wedge(2,2,2),(x,z)=>z+1,null,6],
 [kit.geo.rounded(2,1,2,.1,scale),1,()=>false,0]]){
 const g=kit.terrain(geo,{scale,top,isTop,topMat:m.top,sideMat:m.side}).geometry;
 assert.equal(g.groups.find(a=>a.materialIndex===0)?.count||0,verts);
}
console.log('styles',kit.SOIL_STYLES.length,parts.length,'parts',JSON.stringify(stats));
if(failures.length)console.log('first errors',JSON.stringify(failures.slice(0,4)));
assert.equal(failures.length,0);
console.log('PASS all upward caps, patterned sides, trim and undersides');
