import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const {OCC}=await import('../../src/gfx/occluderFade.js');
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,props,yaw:25,rot:0});
const land=registry.allDefs().filter(d=>d.category==='land'&&!d.hidden);
console.log('terrain',land.length);
for(const mode of ['auto','outline','opaque']){
 const parts=[part('start',[0,.02,0]),part('block',[0,-2,0],[40,2,40]),part('block',[0,0,0],[4,4,4],{$look:{passage:'radius'}}),part('cylinder',[6,0,0],[2,3,2],{$look:{passage:'whole'}}),part('block',[-5,0,0],[2,4,2],{$look:{invisible:true}})];
 const w=await makeWorld({name:'Secret',version:1,parts,settings:{killY:-40},ext:{gameObstruction:'opaque',player:{obstruction:mode,moves:{jump:false}}}});
 const i=stubInput();setInput(w,i);const p=w.player;
 const tick=n=>{while(n--){w.update(1/60);i.clearEdges()}};
 tick(30);console.log(mode,w._passages.size,p.pos.toArray(),[...w._passages].map(([e,s])=>[e.id,s.amount,e.colliders.map(c=>c.enabled)]));
 assert.equal(OCC.uOccEnabled.value,+('auto'===mode));assert.equal(w._passages.size,2);
 assert.ok(!p.moveEnabled('jump')&&!p.moveEnabled('wallKick'));
 const [[a,s],[b,t]]=w._passages;
 assert.equal(s.amount,1);assert.equal(t.amount,0);
 w.setEntityActive(a,false);tick(16);assert.equal(s.amount,0);w.setEntityActive(a,true);tick(16);
 assert.ok(a.colliders.every(c=>!c.enabled));assert.ok(w.byId.get(parts[4].id).colliders.every(c=>c.enabled));
 p.pos.x=6;tick(18);assert.equal(t.amount,1);assert.equal(s.amount,0);assert.ok(p.pos.y<.1);w.dispose()
}
let noShape=[],enabled=[],noVisual=[];
for(let k=0;k<land.length;k+=20){
 const parts=[part('start',[0,15,0]),...land.slice(k,k+20).map((d,n)=>part(d.id,[n*32,0,0],[1.6,2,3],{$look:{passage:'radius'}}))];
 const w=await makeWorld({name:'audit',version:1,parts,settings:{killY:-50}});
 w.update(1/60);
 for(const q of parts.slice(1)){
  const e=w.byId.get(q.id);if(!e?.colliders.length)noShape.push(q.type);
  if(e?.colliders.some(c=>c.enabled))enabled.push(q.type);
  if(!w._passages.has(e))noVisual.push(q.type);
 }
 w.dispose();
}
console.log({noShape,enabled,noVisual});assert.deepEqual(enabled,[]);
