// Triangles actually submitted, including repeats, under the sampler in
// v1_terrain. Report intermediate-scale maxima as well as the endpoints.
import {engine,installDomStub} from './lib.mjs';
installDomStub();
import {triangleCount,checkBudget} from '../../src/terrain/index.js';
const {registry,kit}=await engine();
const mods=await Promise.all(['land','land_curves','land_themes'].map(m=>import('../../src/parts/'+m+'.js')));
const owned=new Set(mods.flatMap(m=>Object.values(m).flat()).filter(d=>d?.id).map(d=>d.id));
const defs=registry.allDefs().filter(d=>d.props?.sectionCount&&(owned.has(d.id)||/^(shape|terrain)_/.test(d.id))&&d.scaleMode!=='none'&&!d.hidden);
const scales=[.25,1,2,4,8,12,16,32,64];
const failures=[];let runs=0,worst=0;
for(const d of defs){
 const vals=Object.fromEntries(Object.entries(d.props).filter(([k,v])=>v&&'default' in v).map(([k,v])=>[k,v.default]));
 let peak=0,at;
 for(const k of scales){
  const scale=[k,k===.25?.25:1,k];
  const p={id:'piece',type:d.id,pos:[0,0,0],yaw:0,scale,props:{...vals,sectionCount:16}};
  const obj=d.buildMesh(p,kit),t=triangleCount(obj);
  ++runs;if(t>peak){peak=t;at=k}worst=Math.max(worst,t);
  if(!t||checkBudget(t)==='stop'){
   const details={};
   obj.children[0]?.traverse(m=>{if(m.isMesh){const g=m.geometry,n=(g.index?.count||g.attributes.position?.count||0)/3;const k=g.type+':'+n;details[k]=(details[k]||0)+1}});
   failures.push([d.id,k,t]);
   console.log('FAIL',d.id,k,t,JSON.stringify(details).slice(0,160));
  }
 }
 console.log('PEAK',d.id,at,peak);
}
console.log('Section sweep',JSON.stringify({defs:defs.length,runs,worst,failures:failures.length}));
if(failures.length)process.exitCode=1;
