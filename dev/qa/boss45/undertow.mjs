// Fixed launch, phase and placement controls for the Kraken. Direct actor
// commands isolate limb ownership, splash and aimed volleys from normal fights.
import assert from 'node:assert/strict';
import {run,finish} from './controlWorld.mjs';
import {live,num,Pilot} from './drive.mjs';

const id='tide_maelstrom_kraken',arm='tide_kraken_tentacle';
const pause=x=>x.setActive(false,{fx:false}),wake=x=>x.setActive(true,{fx:false});
const ownShots=(w,e)=>w.entities.filter(x=>x.owner===e&&x.isProjectile&&x.alive);
function position(shape,distance,bearing){
 return {prepare(level,boss){
  const r=16,a=distance/r,x=Math.sin(bearing),z=Math.cos(bearing);
  boss.pos=shape==='moon'
   ?[r*Math.cos(a),r*Math.sin(a)*x,r*Math.sin(a)*z]
   :[r*Math.cos(a*z),distance*x,r*Math.sin(a*z)];
 }};
}
for(const shape of ['moon','column']){
 for(const phase of [1,2,3])for(const [distance,bearing]of [[5,0],[10,1.4],[15,0]]){
  for(const move of distance===10?['still','dodge']:['still']){
   await run(id,shape,'volley '+phase+' / '+distance+' '+move,({w,e,p,input,step,local,face,row})=>{
    row.phase=phase;row.range=num(e.pos.distanceTo(p.pos));
    e.phase=phase;e.inkCd=8;e.tents.forEach(pause);
    const pilot=new Pilot(w,{id});
    const at=p.pos.clone();
    local(()=>{face();e.spit(w.ctx)});
    step();
    const shots=ownShots(w,e),marks=e.bombs?.filter(x=>x.shot&&x.ring.mesh.visible)||[];
    row.shots=shots.map(x=>x.part.type);row.marks=marks.length;
    row.radii=marks.map(x=>num(x.radius));
    row.spread=marks.map(x=>num(x.mark.pos.distanceTo(at))).sort((a,b)=>a-b);
    const near=[];
    let t=0;
    while(t++<158&&shots.some(x=>x.alive)){
     if(move==='dodge'){pilot.aim(e);input.move.x=t<43?1:0}
     const center=w.gravity.aimPoint(p,p.body.height*.5,p.pos.clone());
     for(const [i,x]of shots.entries())if(x.alive)near[i]=Math.min(near[i]??Infinity,x.pos.distanceTo(center));
     step();
    }
    row.closest=near.map(num);
    // The playerHurt event freezes actors for 60 ms. Require the
    // warning to clear at the first actor update after impact.
    const active=e.t;
    let frames=0;
    while(active===e.t&&frames++<10)step();
    row.resume=frames;
    assert(e.t>active);
    row.walked=num(at.distanceTo(p.pos));
    assert.equal(shots.length,phase===3?3:1);
    assert.equal(shots.filter(x=>x.part.type==='tide_cannonball').length,+(phase>1));
    assert.equal(row.hits.length,move==='dodge'?0:1,'stationary / dodge');
    assert.equal(row.marks,shots.length,'no volley marks');
    assert(row.spread[0]<.05&&row.spread.slice(1).every(d=>d>1.96&&d<2.38),'fan offsets');
    assert(!e.bombs.some(b=>b.shot||b.ring.mesh.visible),'lingering marks');
   },position(shape,distance,bearing));
  }
 }
 await run(id,shape,'paused at descent',({e,row,step})=>{
  const arm=e.tents[1];
  arm.setState('wind');step(57);
  assert.equal(arm.state,'slam');assert(arm.guide?.mesh.visible);
  pause(e);step(9);row.hidden=!arm.guide.mesh.visible;
  wake(e);step();row.restored=arm.guide.mesh.visible;
  step(25);row.impact=arm.state==='down'&&!arm.guide.mesh.visible;
  assert(row.hidden&&row.restored&&row.impact);
 });
 for(const mode of ['pause','remove','death']){
  await run(id,shape,'limbs '+mode,({w,e,step,local,face,row,foreign})=>{
   const stranger=foreign(arm);step(4);
   const group=[...e.tents];assert.equal(group.length,3);
   const asleep=group[0];pause(asleep);
   local(()=>{face();e.spit(w.ctx)});step(3);
   assert(ownShots(w,e).length>0);
   if(mode==='remove')w.despawn(e);
   else if(mode==='death')local(()=>e.die('poof'));
   else pause(e);
   step(3);
   row.active=group.filter(t=>live(t)&&!t.inactive).length;
   row.shots=ownShots(w,e).length;
   row.guides=(e.bombs||[]).filter(b=>b.ring.mesh.visible).length;
   if(mode==='pause'){
    wake(e);step(3);
    row.woken=group.filter(t=>live(t)&&!t.inactive).length;
    row.saved=asleep.inactive;
   }
   row.unrelated=live(stranger)&&!stranger.inactive;
   assert(!row.active&&!row.shots&&!row.guides&&row.unrelated);
   if(mode==='pause')assert(row.woken===2&&row.saved);
   else{
    assert(!group.some(live));
    step(20);
    row.retained=group.filter(t=>w.entities.includes(t)).length;
    assert(!row.retained,'invisible arms retained');
   }
  });
 }
}
finish();
