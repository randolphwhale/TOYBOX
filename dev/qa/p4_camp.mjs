import { BUILD, hub } from '../../src/games/school/levels.js';
import { makeWorld, setInput, stubInput, finish } from './lib.mjs';
const offenders=[];
let checks=0;
const check=(ok,msg)=>{checks++; if(!ok)offenders.push(msg)};
async function play(level,at) {
 const st=level.parts.find(p=>p.type==='start');
 if(at) st.pos=at;
 const w=await makeWorld(level);
 setInput(w,stubInput());
 const run=(n,hz=60)=>{for(let i=0;i<n;i++)w.update(1/hz)};
 run(12);
 return {w,p:w.player,i:w.input,run};
}
for(const [id,build] of Object.entries({hub,...BUILD})){
 const l=build(),st=l.parts.find(p=>p.type==='start');
 const {w,p,run}=await play(l);
 let safe=true;
 for(let i=0;i<120;i++){run(1);if(p.dead||!p.grounded||Math.abs(p.pos.y-st.pos[1])>.15)safe=false}
 check(safe,id+' drifting or falling at spawn '+p.pos.toArray());
 const safeDeck=l.parts.some(q=>{const dims={block:2,grass_block:2,ground_slab:8}[q.type];return dims&&Math.abs(q.pos[1]+q.scale[1]-st.pos[1])<.1&&[0,2].every(j=>dims*q.scale[j]*.5-Math.abs(st.pos[j]-q.pos[j])>=1.99)});
 check(safeDeck,id+' lacks a 2m spawn margin'); w.dispose();
}
for(const hz of [30,60,144])for(const dir of [-1,1]){
 const {w,p,i,run}=await play(BUILD.a6(),[7,1,1]);
 i.move.z=1;
 for(let n=0;n<hz&&p.state!=='pole';n++)run(1,hz);
 check(p.state==='pole','pole grab');
 i.move.z=0; i.move.x=dir;
 let total=0;
 const angle=()=>Math.atan2(p.pos.x-7,p.pos.z-3);
 for(let n=0;n<hz*2.25;n++){
   const a=angle();run(1,hz);const da=angle()-a;
   total+=dir*Math.atan2(Math.sin(da),Math.cos(da));
 }
 check(total>6.28,'pole turn '+hz+' '+dir+' turned '+total);
 i.move.x=0;i.move.z=1;const base=p.pos.clone();run(Math.floor(.6*hz),hz);
 check(p.pos.y>base.y+1&&Math.hypot(base.x-p.pos.x,base.z-p.pos.z)<.001,'spiral '+hz+' '+dir);
 w.dispose();
}
for(const index of [0,1,2])for(const pound of [false,true]){
 const l=BUILD.a5(),q=l.parts.filter(p=>p.type==='switch')[index];
 const {w,p,i,run}=await play(l,[q.pos[0],1.51,q.pos[2]]);
 i.jump.held=i.jump.pressed=true;run(14);
 if(pound)i.crouch.held=i.crouch.pressed=true;
 run(60);
 check(w.byId.get(q.id).used===pound,'switch '+index+' pound='+pound);
 w.dispose();
}
let releasedHeight;
for(const held of [false,true]){
 const {w,p,i,run}=await play(BUILD.a4());
 i.attack.pressed=true;run(6);i.jump.pressed=true;i.jump.held=held;run(1);
 check(p.state==='twirl','spin jump must twirl');run(34);
 console.log('twirl height',held,p.pos.y);
 if(held)check(p.pos.y>releasedHeight+0.2,'held twirl should float longer');else releasedHeight=p.pos.y;
 w.dispose();
}
{
 const {w,p,i,run}=await play(BUILD.a4());
 i.jump.pressed=i.jump.held=true;run(12);i.attack.pressed=true;run(1);
 check(p.state==='airspin','jump spin must air spin');w.dispose();
}
{
 const {w,p,i,run}=await play(BUILD.a6(),[0,9,12]);
 i.move.z=1;let min=p.pos.y;
 for(let n=0;n<120;n++){run(1);min=Math.min(min,p.pos.y);if(p.pos.y>=12.95)break}
 check(min>=8.99&&p.pos.y>=12.95,'net to top ladder '+min+' '+p.pos.y);w.dispose();
}
finish({name:'p4_camp',status:offenders.length?'FAIL':'PASS',summary:checks+' checks, '+offenders.length+' problems',offenders});
