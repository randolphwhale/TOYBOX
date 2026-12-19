import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
import {signatures} from '../../src/play/signatures.js';
import {forms,formFor} from '../../src/play/Possession.js';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({type,id:type,pos,scale,props,rot:0,yaw:0});
const all=registry.allDefs().filter(d=>d.category==='enemies'&&!d.hidden);
console.log('enemies',all.length);
const full=true,bad=[];
for(const [type,key] of full?all.map(d=>[d.id]):[...Object.keys(forms).map(k=>['enemy_walker',k]),...all.filter(d=>d.id.startsWith('enemy_')).map(d=>[d.id])]){
 const planet=process.argv.includes('orbit'),scale=[1.8,1.8,1.8],settings={$ai:{mode:'pace',speed:3,range:3,aggro:'never'}};
 const w=await makeWorld({name:'Visit',version:1,settings:{},ext:{view:{possession:true}},parts:planet?[part('start',[0,8.1,0]),part('gravity_planet',[0,-8,0],[1,1,1],{enemies:true}),part(type,[0,7.8,2.6],scale,settings)]:[part('start',[0,.1,0]),part('block',[0,-2,0],[20,2,20]),part(type,[0,.1,3],scale,settings),...(process.argv.includes('gravity')?[part('gravity_field',[0,-2,0],[3,3,3],{direction:'left',enemies:true}),part('grass_block',[-10,0,0],[1,20,20])]:[])]});
 try{
 const i=stubInput();setInput(w,i);const tick=n=>{while(n-->0){w.update(1/60);i.clearEdges()}};
 const e=w.entities.find(a=>a.part.type===type);
 if(!e||!formFor(e)){assert.ok(!signatures[type]);continue}
 i.crouch.held=i.action.pressed=true;tick(1);i.crouch.held=false;
 assert.equal(!!w.borrow.host,true,'enter');const k=w.borrow.key;
 assert.ok(signatures[type]);i.aim.pressed=true;let actions='',last=0;
 for(let j=0;j<115;j++){
  tick(1);const h=w.borrow;
  if(h.stage>last){actions+=h.op;last=h.stage}
  assert.ok(e.object3D.quaternion.toArray().every(Number.isFinite));
  assert.ok(e.object3D.scale.y>0);
  assert.ok(w.player.pos.distanceTo(e.pos)<.1);
 }
 assert.equal(actions,signatures[type][0]);assert.equal(w.borrow.stage,-1);
 {
 assert.ok(w.borrow.host,'lost host');
 assert.ok(w.player.pos.distanceTo(e.pos)<.1,'sync');
 i.action.pressed=true;tick(2);
 }
 assert.ok(!w.borrow.host&&!w.player.isHeldBy('borrow'),'exit');
 console.log('pass',type,actions,...w.player.pos.toArray().map(v=>v.toFixed(1)),w.player.vel.y.toFixed(1));
 }catch(err){bad.push([type,key,err.message]);console.log('FAILED',type,key,err.stack.slice(0,230))}finally{w.dispose()}
}
console.log('errors',bad.length);if(bad.length)process.exitCode=1;
