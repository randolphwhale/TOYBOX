import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
await engine();
const part=(type,pos,scale=[1,1,1])=>({id:type+pos.join('_'),type,pos,scale,props:{},yaw:0,rot:0});
for(const depth of [-16,-6,2,8,16]){
 const w=await makeWorld({name:'lens',version:1,parts:[part('start',[0,.02,0]),part('block',[0,-1,0],[40,1,40])],settings:{killY:-40},ext:{view:{preset:'side',side:{flip:true,axis:90}}}});
 const i=stubInput();setInput(w,i);i.flipView={pressed:false};
 const tick=n=>{while(n--){w.update(1/60);i.clearEdges();i.flipView.pressed=false}};
 tick(60);i.flipView.pressed=true;tick(1);
 w.player.pos.z=depth;tick(80);
 const c=w.camera.camera,prev=c.position.clone(),rot=c.quaternion.clone();
 let d=0,r=0,peak=0;
 i.flipView.pressed=true;
 for(let j=0;j<90;j++){
   tick(1);const step=prev.distanceTo(c.position);if(step>d){d=step;peak=j}
   r=Math.max(r,rot.angleTo(c.quaternion));prev.copy(c.position);rot.copy(c.quaternion);
   if(j===0)assert(step<.1 && r<.01);
   if(j===0)console.log('first',depth,step,r)
 }
 console.log('max',depth,d,r,peak,c.position.toArray());
 assert(r<.08 && !w.player._laneOffset);
 assert.equal(w.ctx.kits.view.kind,'side');assert(Math.abs(w.player.pos.z)<.01);
 w.dispose()
}
