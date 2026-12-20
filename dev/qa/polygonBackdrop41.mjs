// Synthetic scheduling tests for the real App.frame. A slow renderer used
// to cross the idle timer on every frame, even when nothing had changed.
import assert from 'node:assert/strict';
import {PerspectiveCamera} from 'three';
import {Events} from '../../src/core/Events.js';
import {watchStudio} from '../../src/core/studioBackdrop.js';
import {App} from '../../src/App.js';
const noop=()=>{};
let updates=0,renders=0,play=0;
const studio={open:true,isConnected:true};
const canvas=new EventTarget();canvas.ownerDocument=new EventTarget();
const store=new Events();
const editor={active:true,update(){updates++},cam:{flyT:0},scene3d:{},canvas,store};
const release=watchStudio(editor,studio);
let lost=false;
const renderer={info:{},render(){renders++},setSize:noop,getContext:()=>({isContextLost:()=>lost}),domElement:{}};
const shell=Object.assign(Object.create(App.prototype),{
 mode:'edit',scene:{},camera:new PerspectiveCamera(),clock:{getDelta:()=>1/60},editor,renderer,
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
assert.equal(updates,91);assert.equal(slow,0);
for(const type of ['added','removed','changed','reset','settings','ext']){
 store.emit(type);assert.equal(ticks(2),1,type);
}
for(const mutate of [
 ()=>{editor.scene3d.pickGen=1},()=>{editor.scene3d._depthAt=45},()=>{editor.scene3d._depthAt=0},
 ()=>{shell.camera.fov=25;shell.camera.updateProjectionMatrix()},
 ()=>{renderer.info={}},()=>{renderer.domElement.width=75},
 ()=>{shell.env.sun={intensity:.9}},()=>{shell.env.hemi={intensity:.5}},()=>{shell.env.sky='evening'},
 ()=>{shell.env.interior='#222222'},()=>{editor.preview={on:true,t:2.7}},()=>{editor.preview.t=3.1},
 ()=>canvas.dispatchEvent(new Event('webglcontextrestored')),
 ()=>canvas.ownerDocument.dispatchEvent(new Event('visibilitychange'))
]){mutate();assert.equal(ticks(2),1,String(mutate))}
lost=true;assert.equal(ticks(2),2);lost=false;assert.equal(ticks(2),1);
editor.tc={};shell.particles.pools={puff:{list:[]}};
console.log('PASS all six store events, lazy replacement, depth order, lens, renderer, light, room, seek, context and tab restoration');
shell.camera.position.set(1,1,1);shell.camera.updateMatrixWorld(true);
assert.equal(ticks(1),1);assert.equal(ticks(1),0);
shell.resize();assert.equal(ticks(1),1);
for(const [object,key,value] of [[editor.cam,'flyT',1],[editor.cam,'dragging',true],[editor,'ptr',{}],
 [editor,'_scrubbing',true],[editor.tc,'dragging',true],[editor.scene3d,'spawnMarker',{visible:true}],
 [shell.particles.pools.puff,'list',[{}]],[editor,'preview',{playing:true}],[editor.scene3d,'anims',[{}]],[editor.scene3d,'flashes',[{}]]]){
 object[key]=value;assert.equal(ticks(3),3,key);
 object[key]=key==='flyT'?0:null;assert.equal(ticks(2),1,key);
}
studio.open=false;assert.equal(ticks(3),3);assert.equal(shell._studioFrame,null);
studio.open=true;assert.equal(ticks(2),1);
studio.isConnected=false;assert.equal(ticks(2),2);assert.equal(shell._studioFrame,null);
studio.isConnected=true;assert.equal(ticks(2),1);
const first=editor.studioBackdrop;
const second=watchStudio(editor,{isConnected:true});
assert.equal(ticks(2),1);release();
store.emit('changed');assert.equal(first.version,8);assert.equal(ticks(2),1);
assert.ok(editor.studioBackdrop);second();
assert.equal(editor.studioBackdrop,null);assert.equal(ticks(2),2);
assert.ok([...store.map.values()].every(list=>!list.size));
const third=watchStudio(editor,studio);
assert.equal(ticks(2),1);
shell.mode='play';shell.world={level:{},update(){play++}};shell.hud={update:noop};
assert.equal(ticks(4),4);assert.equal(play,4);
assert.equal(shell._studioFrame,null);
third();console.log('PASS updates, replacement, release, view and resize, motion, preview, pop, flash, close, detach and gameplay');
