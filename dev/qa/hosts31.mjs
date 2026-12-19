import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,props={},scale=[1,1,1])=>({type,id:type,pos,props,scale,yaw:0,rot:0});
let errors=0;
for(const mode of ['sphere','spin','field'])for(const id of ['watch_nest','watch_rack','watch_beacon','enemy_walker','enemy_bouncer','enemy_flyer'])for(const size of [1,2.5]){
 const ball=mode==='sphere',spin=mode==='spin',y=ball?8:spin?.4:0;
 const parts=[part('start',[0,y+.06,0]),part(id,[0,y,3],{focus:.5,output:'signal',...(!id.startsWith('watch_')?{$ai:{mode:'pace',aggro:'never'}}:{})},[size,size,size])];
 if(ball)parts.push(part('gravity_planet',[0,-8,0],{enemies:true}));
 else if(spin)parts.push(part('ch_turntable',[0,0,0],{radius:7,dir:'cw',period:6,wrapGravity:true,wrapEnemies:true}));
 else parts.push(part('gravity_field',[0,-3,0],{direction:'down',group:'test',enemies:true},[3,4,3]),part('gravity_switch',[5,0,0],{group:'test',sequence:'down,up',advance:'flip',remote:true}),part('block',[0,-1,0],{},[10,1,10]),part('block',[0,10,0],{},[10,1,10]));
 const w=await makeWorld({name:'Combined',version:1,settings:{killY:-50},ext:{view:{preset:'first',possession:true}},parts});
 try{
 const p=w.player,i=stubInput();setInput(w,i);
 const step=n=>{while(n-->0){w.update(1/60);i.clearEdges();assert.ok(Number.isFinite(p.pos.lengthSq()))}};
 let pulse=0;w.signals.on('signal',on=>{if(on)pulse++});
 step(1);assert.ok(w.ctx.firstPerson.active,'start');
 i.crouch.held=i.action.pressed=true;step(1);i.crouch.held=false;
 const e=w.borrow.host;assert.ok(e,'capture');
 i.attack.held=i.attack.pressed=true;step(34);
 if(id==='watch_nest')assert.ok(e.ray.visible,'scope');
 i.attack.held=false;step(1);
 if(id.startsWith('watch_'))assert.ok(pulse,'signal');
 if(mode==='field')w.signals.pulse('flip');
 step(96);
 if(mode==='field')assert.ok(e.gravityFrame,'gravity change');
 assert.ok(e.pos.distanceTo(p.pos)<.1&&w.borrow.host===e,'sync');
 i.action.pressed=true;step(3);
 assert.ok(!w.borrow.host&&w.ctx.firstPerson.active,'exit');
 console.log('ok',mode,id,size,p.pos.toArray().map(n=>+n.toFixed(2)));
 }catch(err){errors++;console.log('BAD',mode,id,size,err.message)}finally{w.dispose()}
}
console.log('errors',errors);if(errors)process.exitCode=1;
