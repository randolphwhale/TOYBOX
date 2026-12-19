import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {Vector3 as V} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,props,yaw:0,rot:0});
const shell=[part('block',[0,-1,0],[6,1,6]),part('block',[0,10,0],[6,1,6]),...[-6.5,6.5].flatMap(x=>[part('block',[x,0,0],[.5,10,6]),part('block',[0,0,x],[6,10,.5])])];
async function play(parts,ext={}){
 const w=await makeWorld({name:'Gravity',version:1,ext,settings:{killY:-35},parts});
 const i=stubInput();setInput(w,i);
 return {w,i,p:w.player,tick:n=>{while(n-->0)w.update(1/60)}};
}
const moon=(x,r=3,props={})=>part('gravity_planet',[x,-r,0],[r/8,r/8,r/8],{reach:14,enemies:true,...props});
for(const type of ['gravity_planet','star_planetoid','star_planetoid_rock','star_half_moon','star_peanut_moon']){
 const r=type==='gravity_planet'?8:type==='star_planetoid'?3:type==='star_peanut_moon'?1.8:2;
 const {p,w,i,tick}=await play([part('start',[type==='star_peanut_moon'?-1.4:0,r+.1,0]),part(type,[0,type==='star_half_moon'?0:-r,0],[1,1,1],{radial:true})]);
 tick(50);i.move.z=1;let min=50,max=-50,ungrounded=0;
 for(let j=0;j<400;j++){tick(1);min=Math.min(min,p.pos.y);max=Math.max(max,p.pos.y);if(!p.grounded)ungrounded++}
 assert.ok(min<-.97*r&&max>.97*r&&ungrounded===0,type);console.log(type,min,max,ungrounded,p.state,p.pos.toArray());w.dispose();
}
for(const speed of [7,10,13,16,19,22]){
 const {p,w,i,tick}=await play([part('start',[0,3.1,0]),moon(0),moon(11)]);
 tick(20);p.launch(new V(speed,10,0),{lockMs:140});let flips=0,last=0,peak=0,turn=0;
 for(let n=0;n<200;n++){
 const prev=p.pos.clone(),q=p.gravityFrame?.q;tick(1);peak=Math.max(peak,p.pos.distanceTo(prev));
 if(q&&p.gravityFrame)turn=Math.max(turn,q.angleTo(p.gravityFrame.q));
 const x=p.gravityFrame?.orbit?.center.x;if(x!==last){flips++;last=x}
 if(n>10&&p.grounded)break;
 }
 assert.ok(p.grounded&&last===(speed>=13?11:0)&&flips<=1&&turn<.19);console.log('flight',speed,p.pos.toArray(),flips,last,peak,turn,p.grounded);w.dispose()
}
const bosses=registry.allDefs().filter(d=>d.boss||d.id==='enemy_boss'||d.id==='boss_core'||d.id==='enemy_golem');
console.log('bosses',bosses.length,bosses.map(d=>d.id).join(','));
let failed=0;for(const angle of [.38,Math.PI*.5,Math.PI])for(const d of bosses.filter(d=>['crumb_head_chef','realm_wyrm_emberjaw','dune_dune_leviathan'].includes(d.id))){
 const r=16,t=angle;
 let w;
 try{
 const scene=await play([part('start',[25,(r+.2)*Math.cos(t-.38),(r+.2)*Math.sin(t-.38)]),moon(25,r),part(d.id,[25,r*Math.cos(t),r*Math.sin(t)])]);w=scene.w;
 const e=w.entities.find(e=>e.part?.type===d.id);scene.p.invincible=false;
 let min=100,max=0,shots=0,rot=false,states=new Set();
 w.events.on('entitySpawned',a=>{if(a.isProjectile)shots++});
 for(let j=0;j<760;j++){scene.p.iframes=1;scene.tick(1);min=Math.min(min,e.pos.distanceTo(new V(25,0,0)));max=Math.max(max,e.pos.distanceTo(new V(25,0,0)));rot||=!!e.gravityFrame;states.add(e.state)}
 if(!rot||!e.alive||!(min>12&&max<34))failed++;console.log('boss',d.id,angle,+min.toFixed(2),+max.toFixed(2),rot,e.alive,shots,[...states].join(','));
 }catch(err){failed++;console.log('FAIL',d.id,err.message)}finally{w?.dispose()}
}

console.log('boss outliers',failed);assert.equal(failed,0);
