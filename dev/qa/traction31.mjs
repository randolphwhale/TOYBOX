import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
const {registry,THREE}=await engine();await registry.ensureAll();
const part=(type,pos,props={},scale=[1,1,1])=>({type,id:type,pos,props,scale,yaw:0,rot:0});
let errors=0;
for(const id of ['conveyor','jelly_bouncer','trampoline'])for(const dir of ['down','up','left','right'])for(const size of [1,2]){
 const wall=dir==='left'||dir==='right',s=dir==='left'?1:-1,h=id==='jelly_bouncer'?1.27:id==='trampoline'?.85:.6,r=(id==='jelly_bouncer'?1:id==='trampoline'?1.45:1.15)*size;
 const parts=[part('start',wall?[s*(r+1.1),h/2-.8,0]:[0,dir==='up'?-2:h+.4,0]),part(id,[0,0,0],{},[size,1,size]),part('gravity_field',[0,-10,0],{direction:dir},[4,4,4])];
 const w=await makeWorld({name:'Bounce',version:1,settings:{killY:-40},parts});
 try{
 const p=w.player;setInput(w,stubInput());let peak=0;
 for(let j=0;j<35;j++){w.update(1/60);const v=p.vel.clone();if(p.gravityFrame)v.applyQuaternion(p.gravityFrame.inv);peak=Math.max(peak,v.y)}
 const ok=id==='conveyor'?p.pos.z>.8:peak>14;
 console.log(ok?'ok':'BAD',id,dir,size,p.pos.z.toFixed(2),peak.toFixed(2));if(!ok)errors++;
 }finally{w.dispose()}
}
console.log('errors',errors);if(errors)process.exitCode=1;
