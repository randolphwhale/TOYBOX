// Remote wall entry followed by held Fuse Bomb detonation. Game actions and
// timers are live. Entry uses the same helper as depth changes, with a known
// destination so the expected blast centre is independent of the camera.
import {engine,makeWorld} from '../lib.mjs';
import {Vector3 as V} from 'three';
import {checkDestination,placeGroup} from '../../../src/kits/view/laneReturn.js';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(id,type,pos,props={},scale=[1,1,1])=>({id,type,pos,props,scale,yaw:0,rot:0});
const L={a:0,ax:0,az:1,cx:1,cz:0,ox:0,oy:0,oz:0};
const errors=[],log=console.error;
console.error=(...a)=>{errors.push(a.join(' '));log(...a)};
try{
 for(const localGravity of [false,true])for(const returnHome of [false,true]){
  const w=await makeWorld({version:1,name:'Held bomb',settings:{killY:-50},parts:[
    part('start','start',[12,0,0]),part('floor','block',[12,-1,0],{},[5,1,5]),
    part('wall','block',[.5,-4,0],{},[.5,8,5]),
    part('field','gravity_field',[0,-5,0],{direction:'right'},[1,1,1]),
    part('bomb','base_bomb',[12,.01,1.2],{localGravity}),
  ]});
  try{
   const p=w.player,b=w.byId.get('bomb'),carry=p.loadout.carry;
   const blasts=[];
   let prior,offset=0,air=0;
   const explode=w.ctx.combat.explode;
   w.ctx.combat.explode=function(c,...args){
    const q=w.gravity.inFrame?.q;
    const world=c.clone();if(q)world.applyQuaternion(q);
    blasts.push(world.distanceTo(prior));
    return explode.call(this,c,...args);
   };
   for(let i=0;i<30;i++)w.update(1/60);
   w.input.simulateKey('KeyE',true);w.update(1/60);
   w.update(1/60); // held: letting go would throw it
   assert.ok(carry.item===b&&b.fuseT>0,'pick up lit bomb');
   const enter=at=>{
    const landing=checkDestination(w,p,at,L,()=>true,true);
    assert.ok(landing,'checked supported landing '+at.toArray());
    placeGroup(w,p,landing,true);
   };
   enter(new V(0,0,0));
   for(let i=0;i<200&&carry.item;i++){
    if(returnHome&&i===90)enter(new V(12,0,0));
    const up=returnHome&&i>=90?new V(0,1,0):new V(-1,0,0);
    prior=b.pos.clone().addScaledVector(up,b.rec.radius);
    w.update(1/60);
    if(!carry.item)break;
    if(!p.grounded)air++;
    // hugged .62 m ahead of him in his own gravity; drawn within a lean of where physics has it
    offset=Math.max(offset,i>20&&Math.abs(i-90)>30?b.object3D.position.distanceTo(b.pos)-.2:0,
     Math.abs(b.pos.clone().sub(p.pos).cross(up).length()-.62)-.03);
   }
   const released=!carry.item&&!b.carriedBy&&b._goneT>0;
   const ok=blasts.length===1&&blasts[0]<.002&&released&&air===0&&offset<.001;
   console.log(JSON.stringify({localGravity,returnHome,blasts,released,offset,air,ok}));
   if(!ok)process.exitCode=1;
  }finally{w.dispose()}
 }
}finally{console.error=log}
assert.deepEqual(errors,[]);
