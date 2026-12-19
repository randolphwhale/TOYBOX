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
const types=registry.allDefs().filter(d=>d.props?.phases&&(d.boss||d.id==='boss_core')).map(d=>d.id);
console.log('Builder types',types.length);
const failures=[];
for(const shape of ['sphere','column'])for(const type of ['dune_sundial_sentinel','dune_dune_leviathan',...types].filter(t=>!process.argv[2]||t.includes(process.argv[2]))){
 let w;
 try{
  const s=await play([part('start',[25,5,16]),shape==='sphere'?moon(25,16):part('cylinder',[25,-16,0],[16,16,16],{wrapGravity:true,wrapEnemies:true,wrapReach:16}),part(type,[25,0,16])]);
  w=s.w;const e=w.entities.find(e=>e.part.type===type);
  const go=n=>{while(n-->0){s.p.iframes=3;s.tick(1)}};
  go(30);const stages=new Set();
  for(let j=0;j<24&&e.hp>0;j++){
   stages.add(e.phase??e.stage);
   if(type==='dune_dune_leviathan'){
    w.signals.set(e.drains[j],true);go(5);assert.ok(e.strandT>0);
   }else if(type==='dune_sundial_sentinel'){
    w.ctx.clock.setSpeed(0);
    let ok=false;
    for(let h=6;h<=18.01;h+=.1){
     w.ctx.clock.set(h);if(e.shadowOnPlate()>=1){ok=true;break}
    }
    assert.ok(ok,'unreachable dial '+e.stage);go(2);assert.ok(e.openT>0);
    const axis=new V(0,1,0).applyQuaternion(e.plate.quaternion);
    const dist=e.plate.position.clone().sub(new V(25,0,0));
    if(shape==='column')dist.y=0;
    assert.ok(axis.dot(dist.normalize())>.98);
   }else{
    if(e.pattern==='machine_tender'&&!e.isOpen()){
     for(let k=0;k<30&&!e.isOpen();k++){
      for(const a of e.gens)if(a.alive&&!a.dead&&!a.dying)w.gravity.run(a,()=>a.onHit({kind:'stomp',damage:2,from:s.p},w.ctx));
      go(18);
     }
    }
    if(e.pattern==='return_to_sender'&&!e.isOpen()){
     for(let k=0;k<180&&!e.isOpen();k++){
      const orb=w.entities.find(a=>a._bossOrb===e&&a.alive&&!a.fromPlayer&&a.age>.22);
      if(orb)w.gravity.run(orb,()=>w.ctx.combat.reflect(orb,s.p),true);
      go(5);
     }
    }
    for(let k=0;k<240&&(e.invulnT>0||e.invuln>0);k++)go(1);
    console.log("pattern",type,e.pattern);
   }
   const before=e.hp;
   w.gravity.run(e,()=>e.onHit({kind:'stomp',element:'light',damage:2,from:s.p},w.ctx));
   assert.ok(e.hp<before,'blocked at '+e.hp+' '+[e.invulnT,e.invuln,e.isOpen?.(),e.pattern,e.gens?.length]);
   go(96);
  }
  assert.ok(e.hp<=0&&(e.dead||e.dying||!e.alive),'death');
  assert.equal(stages.size,e.phases||3);
  assert.ok(!e._surfs?.size);
  console.log('defeated',shape,type,stages.size);
 }catch(err){failures.push([shape,type,err.message]);console.log('FAIL',shape,type,err.message)}finally{w?.dispose()}
}
assert.equal(types.length,23);assert.deepEqual(failures,[]);
