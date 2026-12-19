import {makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const part=(type,pos,props={},scale=[1,1,1])=>({id:type,type,pos,props,scale,rot:0,yaw:0});
const failures=[];
for(const type of ['walker','kart','kart_racer'])for(const footing of ['original','spring','moving belt']){
 const parts=[part('start',[type==='walker'?0:4,1.1,0]),part('grass_block',[0,0,0],{footing,beltSpeed:5,launchSpeed:16},[24,1,24])];
 if(type!=='walker')parts.push(part(type,[0,1.1,0]));
 const w=await makeWorld({version:1,settings:{},parts},{noBatch:true});
 setInput(w,stubInput());const a=type==='walker'?w.player:w.byId.get(type);
 if(a!==w.player)w.player.mount(a);
 let peak=a.pos.y;
 for(let j=0;j<60;j++){w.update(1/60);peak=Math.max(peak,a.pos.y)}
 console.log(type,footing,peak.toFixed(3),a.pos.toArray().map(n=>n.toFixed(2)));
 if(footing==='spring'&&peak<2||footing==='moving belt'&&a.pos.z<2)failures.push([type,footing]);
 w.dispose();
}
assert.deepEqual(failures,[]);
