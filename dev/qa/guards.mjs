import {makeWorld} from './lib.mjs';
import assert from 'node:assert/strict';
import ids from '../../src/parts/contactActors.json' with {type:'json'};
const part=(type,n,props={})=>({id:type,type,pos:[n*3,1,0],scale:[1,1,1],yaw:0,rot:0,props});
let tested=0;const missing=[];
for(let i=0;i<ids.length;i+=30){
 const parts=[part('start',-1),...ids.slice(i,i+30).map((id,n)=>part(id,n,{hitRule:'ground pound',shieldHits:2,breakSignal:id}))];
 const w=await makeWorld({version:1,settings:{},parts},{noBatch:true});
 for(const {id} of parts.slice(1)){
  const e=w.byId.get(id);
  if(!e||!e.def.props.hitRule||typeof e.onHit!=='function'){missing.push(id);continue}
  const hit=kind=>{w.ctx.time+=.4;return e.onHit({kind,from:w.player},w.ctx)};
  assert.equal(hit('spin'),false,id);
  assert.equal(hit('pound'),false,id);
  assert.equal(e.onHit({kind:'pound'},w.ctx),false,id);
  assert.equal(w.signals.get(id),false,id);
  assert.equal(hit('pound'),false,id);
  assert.equal(w.signals.get(id),true,id);tested++;
  if(id==='enemy_walker'){hit('pound');assert.ok(e.dead||e.dying)}
 }
 w.dispose();
}
console.log({tested,missing});
