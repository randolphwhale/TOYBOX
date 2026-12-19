import assert from 'node:assert/strict';
import {engine,makeWorld} from './lib.mjs';
import {playhouse} from '../../src/parts/playhouse.js';
const {registry:r,kit}=await engine();
const hazards=r.byCategory().find(c=>c.id==='obstacles').defs;
assert.equal(hazards.length,100);
let patterns=0;
for(const d of hazards.filter(d=>d.id.startsWith('festival_'))){
 for(const {value} of d.props.pattern.options){
  const orig=r.getDef('festival_'+value);
  const config=d.props.pattern.presets[value];
  const p={type:d.id,props:{pattern:value,...config}};
  const a=d.buildMesh(p,kit),b=orig.buildMesh({type:orig.id,props:{}},kit);
  const shape=m=>m.userData.refs.parts.map(s=>[s.node.position.toArray(),s.node.scale.toArray(),s.live]);
  assert.deepEqual(shape(a),shape(b),value);patterns++;
 }
}
assert.equal(patterns,48);
const part=(type,pos,props={},yaw=0)=>({id:type,type,pos,rot:0,scale:[1,1,1],yaw,props});
for(const d of playhouse){
 const id=d.id;
 const w=await makeWorld({name:id,version:1,settings:{killY:-25},parts:[part('start',[0,1,-10]),part('block',[0,-3,0],{},0),part(id,[0,0,0])]}, {noBatch:true});
 const e=w.byId.get(id),p=w.player;
 const o=e.colliderDescs[0]?.offset||[0,0,0];p.pos.set(o[0],o[1]+(e.colliderDescs[0]?.h||0)+.1,o[2]);
 for(let f=0;f<245;f++){
  w.update(1/60);
  assert(!e._errd,id);
  e.refs.nodes.forEach((q,i)=>{
   assert.deepEqual(q.position.toArray(),e.colliderDescs[i].offset);
   assert.equal(q.visible,e.handle(i).enabled,id);
   assert(Number.isFinite(q.position.lengthSq()),id);
   if(q.visible)assert(Math.abs(e.handle(i).cx-q.position.x)<.002,id+' collider X');
  });
 }
 w.dispose();
}
console.log('PASS 100 visible hazards, 48 original patterns, 18 kinetic toy stages');
