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
const cube=process.argv.includes('--cube');
const bosses=registry.allDefs().filter(d=>d.boss||d.id==='enemy_boss'||d.id==='boss_core'||d.id==='enemy_golem');
console.log('bosses',bosses.length,bosses.map(d=>d.id).join(','));
let failed=0;for(const angle of [Math.PI*.5])for(const d of bosses){if(process.env.FOCUS&&!new RegExp(process.env.FOCUS).test(d.id))continue;
 const r=16,t=angle;
 let w;
 try{
 const scene=await play([part('start',[25,(r+.2)*Math.cos(t-.38),(r+.2)*Math.sin(t-.38)]),cube?part('block',[25,-16,0],[16,32,16],{surfaceMoon:true,rounding:3,enemies:true,reach:18}):moon(25,r),part(d.id,[25,r*Math.cos(t),r*Math.sin(t)])]);w=scene.w;
 const e=w.entities.find(e=>e.part?.type===d.id);scene.p.invincible=false;
 if(cube)scene.p.pos.set(25,6,16.1);
 const attacks=new Set(),phaseLog=new Set();
 if(e.module){const m=e.module;e.module=function(id){attacks.add(this.phase+'-'+id);return m.call(this,id)}}
 let min=100,max=0,shots=0,rot=false,states=new Set();
 w.events.on('entitySpawned',a=>{if(a.isProjectile)shots++});
 for(let j=0;j<2160;j++){
 if(j&&j%720===0&&e.maxHp){
  w.gravity.run(e,()=>{
   if(j===720)for(const a of e.envs||e.engines||[])if(a)a.dead=true;
   e.hp=e.maxHp<=4?Math.max(1,e.hp-1):Math.max(1,Math.floor(e.maxHp*(j===720?.58:.25)));
   if(d.id==='volt_overlord_mainframe'){e.hp++;e.shielded=false;e.onHit({kind:'blunt',damage:1},w.ctx)}
   if(e.nextPhase&&e.phase<e.phases)e.nextPhase();
   if(e.checkPhase)e.checkPhase();
  });
 }
 if(j===480&&e.ship)assert.ok(e.ship.pos.distanceTo(e.pos)<22);
 if(j===480&&e.sloops)for(const [n,a] of e.sloops.entries()){console.log("mast",j,a.pos.toArray(),e.envs[n].pos.toArray(),e.envs[n].dead);assert.ok(Math.abs(a.pos.distanceTo(e.envs[n].pos)-4.6)<.4)}
 
 phaseLog.add(e.phase);
 scene.p.iframes=1;scene.tick(1);min=Math.min(min,e.pos.distanceTo(new V(25,0,0)));max=Math.max(max,e.pos.distanceTo(new V(25,0,0)));rot||=!!e.gravityFrame;states.add(e.state)}
 if(d.id==='cloud_captain_petrel')assert.ok(phaseLog.has('duel'));
 if(d.id==='cloud_admiral_cumulo')assert.ok(phaseLog.has('board'));
 if(e.checkPhase&&d.id.startsWith('carni_'))assert.equal(phaseLog.size,3);if(e.phases)assert.equal(phaseLog.size,e.phases);if(!rot||!e.alive||!(min>11&&max<34)){failed++;console.log('outlier',d.id)}console.log('stage',d.id,e.maxHp,e.phases,[...phaseLog].join(','),[...attacks].join(','));console.log('boss',d.id,angle,+min.toFixed(2),+max.toFixed(2),rot,e.alive,shots,[...states].join(','));
 }catch(err){failed++;console.log('FAIL',d.id,err.message)}finally{w?.dispose()}
}

console.log('boss outliers',failed);assert.equal(failed,0);
