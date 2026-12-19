import {makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const part=(type,pos,scale=[1,1,1])=>({type,id:type,pos,scale,yaw:0,props:{}});
const level={version:1,name:'Shot changes',settings:{},ext:{camera:{style:'side2d',styleYaw:90}},parts:[part('block',[0,-1,0],[80,1,80]),part('start',[0,0,0])]};
for(const fps of [30,60,144]){
 const w=await makeWorld(level);setInput(w,stubInput());
 const rig=w.camera.rig,cam=rig.camera;
 const step=()=>w.update(1/fps);
 for(let i=0;i<fps*2;i++)step();
 const advance=(seconds,mode)=>{
   let peak=0,move=0;
   for(let i=0;i<seconds*fps;i++){
     const q=cam.quaternion.clone(),v=cam.position.clone();
     step();peak=Math.max(peak,q.angleTo(cam.quaternion)*180/Math.PI);move=Math.max(move,v.distanceTo(cam.position));
     assert(Number.isFinite(peak+move));
   }
   console.log(fps,mode,peak.toFixed(1),move.toFixed(2));
   return peak;
 };
 for(const spec of [{mode:'topdown',yaw:0,pitch:78},{mode:'topdown',yaw:-179},{mode:'side2d',yaw:-90},{mode:'fixed',pos:[0,4,-11]},{mode:'rail',pts:[[-4,5,7],[5,6,10]]},{mode:'tower',centre:[3,0,1]},{mode:'lookAt',target:[6,3,1]}]){
   const id=w.camera.hint({...spec,blend:.65,priority:9});
   const a=advance(1.6,spec.mode);w.camera.clearHint(id);
   const b=advance(1.6,'return');
   assert(Math.max(a,b)<450/fps);
 }
 w.dispose();
}
