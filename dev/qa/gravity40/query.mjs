// Hypothetical entry must not move, turn or evict the live player or fire
// an entry signal. Reuse the same world during cold starts and respawns.
import {engine,makeWorld} from '../lib.mjs';
import {Vector3 as V} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();
await registry.ensureAll();
const part=(id,type,pos,props={},scale=[1,1,1])=>({id,type,pos,props,scale,yaw:0,rot:0});
const ups={down:[0,1,0],up:[0,-1,0],front:[0,0,-1],back:[0,0,1],left:[1,0,0],right:[-1,0,0]};
const errors=[],log=console.error;
console.error=(...a)=>{errors.push(a.join(' '));log(...a)};
try{
 for(const [direction,normal] of Object.entries(ups)){
  const up=new V(...normal),side=new V(normal[0]?0:1,0,normal[0]?1:0);
  const axis=normal.findIndex(Math.abs),origin=up.clone().multiplyScalar(.08);
  const slab=[12,12,12];slab[axis]=1;
  const floor=up.clone().multiplyScalar(-.5);
  const block=side.clone().multiplyScalar(3).addScaledVector(up,.75);
  const w=await makeWorld({version:1,name:'Query '+direction,settings:{killY:-50},parts:[
   part('start','start',origin.toArray()),part('floor','block',floor.setY(floor.y-slab[1]/2).toArray(),{},[slab[0]/2,slab[1],slab[2]/2]),
   part('obstacle','block',block.setY(block.y-.5).toArray(),{},[.5,1,.5]),
   part('field','gravity_field',[0,-10,0],{direction,entered:'seen'},[2,2,2])
  ]});
  try{
   const p=w.player,g=w.gravity;
   let signals=0,checks=0,drift=0;
   w.signals.on('seen',v=>{if(v)signals++});
   for(let attempt=0;attempt<3;attempt++){
    // World supplies its existing +.05 Y start clearance. Check against
    // the actual published spawn point and exact later respawn targets.
    const start=attempt?origin.clone().addScaledVector(side,-attempt):w.spawnPoint.pos.clone();
    if(attempt)p.respawn(start,0);
    for(let n=0;n<18;n++){
     w.update(1/60);
     drift=Math.max(drift,p.pos.clone().sub(start).cross(up).length());
    }
    assert.ok(p.grounded&&Math.abs(p.pos.dot(up))<1e-5&&drift<1e-5,direction+' foot drift '+drift);
    const before={frame:p.gravityFrame,pos:p.pos.clone(),vel:p.vel.clone(),ground:p.groundCollider,signals,tick:w.ctx.tick};
    const at=side.clone().multiplyScalar(3),owner=w.byId.get('obstacle');
    for(const mounted of [false,true]){
     const probe={pos:mounted?at.clone().addScaledVector(up,1.6):at,height:p.height,gravityFrame:p.gravityFrame,
       mounted:mounted?{pos:at,height:1.6}:null};
     for(let j=0;j<3;j++){
      const frame=g.sample(probe),r=p.radius,h=p.height;
      assert.ok(new V(0,1,0).applyQuaternion(frame.q).distanceTo(up)<1e-6,direction);
      assert.equal(g.standBlocker(frame,at,r,h)?.owner?.id,'obstacle');
      assert.ok(!g.standBlocker(frame,at,r,h,{ignore:new Set([owner])}));
      const hit=g.groundAt(frame,at,.2,{ignore:new Set([owner])});
      assert.equal(hit?.collider?.owner?.id,'floor');assert.ok(Math.abs(hit.y)<1e-6);
      assert.ok(!g.groundAt(frame,at.clone().addScaledVector(up,3),.25));
      checks++;
     }
    }
    assert.ok(before.frame===p.gravityFrame&&p.pos.equals(before.pos)&&p.vel.equals(before.vel));
    assert.ok(before.ground===p.groundCollider&&!p.groundCollider.removed&&signals===before.signals&&before.tick===w.ctx.tick);
   }
   assert.equal(signals,3,direction);
   console.log(JSON.stringify({direction,checks,signals,drift,ok:true}));
  }finally{w.dispose()}
 }
}finally{console.error=log}
assert.deepEqual(errors,[]);
