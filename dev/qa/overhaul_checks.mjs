import {engine,makeWorld} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();
const {layChain,pieceSockets,placeOnSocket,connectorBetween,parseGravity}=await import('../../src/parts/kit_kart_track.js');
for (const a of [-90,-63,17,55,90]){
  const {parts}=layChain([['kt_gravity_run',{route:'roll 37 20; pitch '+a+' 18'}],['kt_gravity_run',{route:'line 30'}]],{pos:[0,1,2],yaw:71});
  const out=pieceSockets(parts[0]).find(s=>s.type==='out'),entry=pieceSockets(parts[1]).find(s=>s.type==='in');
  for(const k of ['pos','t','u'])assert.ok(Math.hypot(...out[k].map((v,i)=>v-entry[k][i]))<0.002,k+' mismatch at '+a);
  const target=pieceSockets({type:'kt_gravity_run',pos:[30,20,80],rot:0,yaw:20,props:{pitchIn:a/2,rollIn:45}})[0];
  const props=connectorBetween(out,target);
  const pl=placeOnSocket(out,'kt_connector',props);
  const end=pieceSockets({type:'kt_connector',...pl,props:{...props,pitchIn:pl.pitchIn,rollIn:pl.rollIn}}).find(s=>s.type==='out');
  for(const k of ['pos','t','u'])assert.ok(Math.hypot(...target[k].map((v,i)=>v-end[k][i]))<0.005,'join '+k+' '+a);
}
for (const text of ['roll 720 1','pitch NaN 9','line 1e12','turn 90 3','line 300;'.repeat(8)]) assert.ok(parseGravity(text).errors.length);
const parts=Array.from({length:120},(_,i)=>({id:'soil'+i,type:'grass_block',pos:[i*2,0,0],scale:[1,1,1],props:{},yaw:0,rot:0}));
parts.push({type:'start',id:'spawn',pos:[0,1,0],props:{}});
const w=await makeWorld({version:1,parts,settings:{},name:'independence'});
for(let run=0;run<2;run++){
 w.update(1/60);
 const e=w.byId.get('soil10');
 const here=()=>w.entitiesInRadius(e.pos,3,'grass_block').map(e=>e.id);
 assert.deepEqual(here(),['soil9','soil10','soil11']);
 assert.equal(e._batched,true);
 e.setActive(false,{fx:false});assert.deepEqual(here(),['soil9','soil11']);
 e.setActive(true,{fx:false});assert.ok(e.object3D.parent && e.object3D.visible);
 assert.deepEqual(here(),['soil9','soil10','soil11']);
 w.despawn(w.byId.get('soil9'));w.update(1/60);
 assert.deepEqual(here(),['soil10','soil11']);
 if(!run)w.restart();
}
w.dispose();
console.log('PASS socket frames and lifecycle',registry.allDefs().length,'total',registry.allDefs().filter(d=>d.category==='obstacles').length,'obstacles');
