// Synthetic scheduling tests for the real App.frame. Expiring the deadline
// on every tick represents a renderer slower than a full backdrop interval.
import assert from 'node:assert/strict';
import {PerspectiveCamera} from 'three';
import {App} from '../../src/App.js';
const noop=()=>{};
let updates=0,renders=0,play=0;
const studio={open:true,isConnected:true};
const editor={active:true,update(){updates++},cam:{flyT:0},scene3d:{},studioBackdrop:studio};
const renderer={info:{},render(){renders++},setSize:noop,getContext:()=>({isContextLost:()=>false}),domElement:{}};
const shell=Object.assign(Object.create(App.prototype),{
 mode:'edit',camera:new PerspectiveCamera(),clock:{getDelta:()=>1/60},editor,renderer,
 env:{setRoom:noop,update:noop},particles:{update:noop},store:{getLevel:()=>({})},
 container:{clientWidth:960,clientHeight:720}
});
function ticks(n,slow=false){
 const before=renders;
 for(let i=0;i<n;i++){
  if(slow&&shell._studioFrame)shell._studioFrame.until=0;
  shell.frame();
 }
 return renders-before;
}
const cold=ticks(1);assert.equal(cold,1);
const idle=ticks(30);assert.equal(idle,0);
const slow=ticks(60,true);
console.log('Settled editor',cold,'initial,',idle,'of 30 idle,',slow,'of 60 with expired deadline');
assert.equal(updates,91);assert.ok(slow>0&&slow<=6);
shell.camera.position.set(1,1,1);shell.camera.updateMatrixWorld(true);
assert.equal(ticks(1),1);assert.equal(ticks(1),0);
shell.resize();assert.equal(ticks(1),1);
for(const [object,key,value] of [[editor.cam,'flyT',1],[editor.cam,'dragging',true],[editor,'ptr',{}],
 [editor,'preview',{playing:true}],[editor.scene3d,'anims',[{}]],[editor.scene3d,'flashes',[{}]]]){
 object[key]=value;assert.equal(ticks(3),3,key);
 object[key]=key==='flyT'?0:null;assert.equal(ticks(2),1,key);
}
studio.open=false;assert.equal(ticks(3),3);assert.equal(shell._studioFrame,null);
studio.open=true;assert.equal(ticks(2),1);
studio.isConnected=false;assert.equal(ticks(2),2);assert.equal(shell._studioFrame,null);
studio.isConnected=true;assert.equal(ticks(2),1);
shell.mode='play';shell.world={level:{},update(){play++}};shell.hud={update:noop};
assert.equal(ticks(4),4);assert.equal(play,4);
assert.equal(shell._studioFrame,null);
console.log('PASS updates, view and resize, motion, preview, pop, flash, close, detach and gameplay');
