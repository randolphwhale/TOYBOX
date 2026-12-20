// Exercise real mouse listeners. A browser may emit zero or several
// repositioning moves before play resumes. No graphical context needed.
import assert from 'node:assert/strict';
import {Input} from '../../src/play/Input.js';
const win=globalThis.window=new EventTarget();
const doc=globalThis.document=new EventTarget();
const dom=Object.assign(new EventTarget(),{style:{}});
const input=new Input(dom);input.bindings.reset('auto');
const change=v=>{doc.pointerLockElement=v;doc.dispatchEvent(new Event('pointerlockchange'))};
const move=(movementX,movementY)=>win.dispatchEvent(Object.assign(new Event('mousemove'),{movementX,movementY,buttons:0}));
const read=()=>{
 input.poll(1/60);
 const value=[input.lookMouse.dx,input.lookMouse.dy];input.clearEdges();return value;
};
let passes=0,fails=0;
function check(name,fn){
 change(null);input.enabled=true;input._releaseAll();read();
 try{fn();passes++;console.log('PASS',name)}catch(e){fails++;console.error('FAIL',name,e.message)}
}
const same=(expected)=>assert.deepEqual(read(),expected);
check('replay recapture, empty event then a centre warp',()=>{
 change(dom);move(0,0);move(-508,-360);same([0,0]);move(5,-8);same([5,-8]);
});
check('capture with two centre warps, followed by deliberate motion',()=>{
 change(dom);move(-508,-360);move(-508,-360);move(12,3);same([12,3]);
});
check('small deliberate first move survives on capture',()=>{
 change(dom);move(6,8);same([6,8]);same([0,0]);
});
check('release and restore before the next update throws away stale deltas',()=>{
 change(dom);move(0,0);move(12,9);change(null);change(dom);same([0,0]);
});
check('menu look cannot accumulate while the level is disabled',()=>{
 change(dom);move(0,0);input.enabled=false;move(110,-50);input.enabled=true;same([0,0]);move(11,-2);same([11,-2]);
});
check('away from capture deliberate swings retain the normal movement cap',()=>{
 change(dom);read();read();move(1034,-1144);same([300,-300]);
});
check('unlocked pointer cannot turn the camera',()=>{
 move(11,22);same([0,0]);
});
check('test and replay mouse are independent of capture spikes',()=>{
 input.testPointerLock=true;input.simulateMouseMove(601,810);same([300,300]);input.testPointerLock=false;
});
input.dispose();console.log('Mouse handoff',passes,'passed,',fails,'failed');
if(fails)process.exitCode=1;
