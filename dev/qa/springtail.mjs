import {makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
const part=(type,y,scale=[1,1,1])=>({id:type,type,pos:[0,y,0],scale,yaw:0,rot:0,props:{}});
async function trial(mode,fps=60){
 const w=await makeWorld({name:'Springtail test',version:1,settings:{},parts:[part('start',.04),part('block',-1,[50,1,50])]});
 const input=stubInput();setInput(w,input);
 const p=w.player;
 for(let i=0;i<10;i++)w.update(1/60);
 p.giveSuit('springtail');
 let min=Infinity,max=0;
 let peak=0,ground=0,longest=0,count=0,up=false,trigger=false;
 for(let i=0;i<fps*4;i++){
   const time=i/fps;
   const crouch=(mode==='charge'&&time<1.5)||mode==='low';
   input.crouch.pressed=crouch&&!input.crouch.held;input.crouch.held=crouch;
   input.jump.held=mode==='hold';
   if(mode==='timing'&&!trigger&&p.vel.y<0&&p.pos.y<.38){trigger=true;input.jump.pressed=true;}
   if(mode==='run')input.move.z=.8;
   w.camera.yaw=0;
   w.update(1/fps);
   p.frameUpdate(1/fps);
   const tail=p.model._suitObjs.springTail;
   assert.ok(tail && !p.model._sfxErr);
   min=Math.min(min,tail.scale.y);max=Math.max(max,tail.scale.y);
   if(!up&&p.vel.y>1)count++;
   up=p.vel.y>1;
   peak=Math.max(peak,p.pos.y);
   ground=p.grounded?ground+1/fps:0;
   longest=Math.max(longest,ground);
   assert.ok(!p.dead&&!p._suitE);
 }
 console.log(mode,fps,{peak,count,longest,z:p.pos.z});
 assert.ok(longest<.2);
 assert.ok(max-min>.15,'spring extends and contracts');
 if(mode==='run')assert.ok(p.pos.z>6);
 if(mode==='idle'||mode==='low')assert.ok(count>=6);
 p.takeSuit();for(let i=0;i<120;i++)w.update(1/60);
 assert.ok(p.grounded);
 w.dispose();return peak;
}
const low=await trial('low'), idle=await trial('idle'), high=await trial('hold'), timed=await trial('timing'), charged=await trial('charge');
assert.ok(low<idle&&idle<high&&high<timed&&timed<charged&&charged>6.5);
for(const rate of [30,120])assert.ok(Math.abs(await trial('idle',rate)-idle)<.08);
await trial('run');
