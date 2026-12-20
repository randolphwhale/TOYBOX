// Test the striped hull of a convoy balloon using mesh transforms,
// static raycasts and real actor landings. No browser needed.
import assert from 'node:assert/strict';
import {engine,makeWorld,setInput,stubInput,seedRandom} from '../lib.mjs';
import {fitSolids} from '../../../src/collision/scenery.js';
import {CollisionWorld} from '../../../src/collision/CollisionWorld.js';
import {num} from './drive.mjs';
const {THREE:T,registry,kit}=await engine();await registry.ensureAll();
const V=T.Vector3,down=new V(0,-1,0);
let faults=0,total=0;
async function check(name,fn){
 const row={name,issues:[]};total++;
 try{await fn(row)}catch(e){row.issues.push(e.message);console.error(e.stack);faults++}
 console.log(JSON.stringify(row));
}
const sloop='cloud_convoy_sloop';
const part=(type,pos,props={},id=type)=>({id,type,pos,props,scale:[1,1,1],rot:0,yaw:0});
const mesh=type=>registry.getDef(type).buildMesh(part(type,[0,0,0]),kit);
const count=descs=>Object.fromEntries([...new Set(descs.map(c=>c.shape))].map(k=>[k,descs.filter(c=>c.shape===k).length]));
const snap=v=>v.toArray().map(num);
for(const [name,scale,rotation,radii]of [
 ['offset',[1,1,1],[0,0,0],[1,2,3]],
 ['nonuniform',[.5,2,3],[0,0,0],[.5,4,9]],
 ['permuted',[-1,2,3],[0,Math.PI/2,0],[9,4,1]],
 ['turned',[1,.5,1/3],[.63,-.81,.5],[1,1,1]],
 ['oblique',[1,2,3],[.3,0,0],null],
 ['malformed',[1,1,1],[0,0,0],null],
 ['hidden',[1,1,1],[0,0,0],null],
 ['passable',[1,1,1],[0,0,0],null],
 ['animated',[1,1,1],[0,0,0],null]
]){
 await check(name,row=>{
  const root=kit.group(),group=kit.group();root.add(group);
  group.position.set(2,5,3);group.scale.set(...scale);group.rotation.set(...rotation);
  group.userData.solidEllipsoid={center:[1,2,3],radii:[1,name==='malformed'?-2:2,3]};
  group.add(kit.box(.3,.25,.1,0xffffff));
  if(name==='hidden')group.visible=false;
  if(name==='passable')group.userData.passable='cloth';
  if(name==='animated')root.userData.refs={prop:group};
  const all=fitSolids(root,{bouncy:13});row.count=count(all);
  if(radii){
   assert.equal(all.length,1);
   const d=all[0];assert.equal(d.shape,'sphere');
   const c=new V().fromArray(d.offset);c.y+=d.radii[1];
   const actual=group.localToWorld(new V(1,2,3));
   row.center=snap(c);row.radii=d.radii.map(num);row.error=num(c.distanceTo(actual));
   assert.deepEqual(row.radii,radii);assert(row.error<.001);
   assert.equal(d.flags.bouncy,13);
  }else if(['oblique','malformed'].includes(name))assert(all.length&&!all.some(d=>d.shape==='sphere'));
  else assert.equal(all.length,0);
 });
}
for(const name of ['standard','stretched','rotated']){
 await check('deck '+name,row=>{
  const owner={pos:new V(7,2,-5),scale:new V(1,1,1),yaw:0};
  if(name!=='standard')owner.scale.set(1.35,.83,1.71);
  if(name==='rotated')owner.yaw=1.21;
  const world=new CollisionWorld(),descs=fitSolids(mesh(sloop));
  for(const d of descs)world.add(d,owner);
  function site(x,y,z){
   return new V(x,y,z).multiply(owner.scale).applyAxisAngle(new V(0,1,0),owner.yaw).add(owner.pos);
  }
  let n=0,max=0,miss=0,inside=0;
  for(const r of [.37,.65,.93])for(let i=0;i<48;i++){
   const angle=i*Math.PI/24;
   const at=site(Math.cos(angle)*r*1.1,7,-1.6+Math.sin(angle)*r*2.42);
   const point=world.raycast(at,down,9)?.point;
   const y=site(0,4.1+1.1*Math.sqrt(1-r*r),0).y;
   if(!point){miss++;continue}
   n++;max=Math.max(max,Math.abs(point.y-y));
   if(point.y<y-.045)inside++;
  }
  const between=site(1.16,6,-2);
  const outer=world.raycast(between,down,3.35);
  Object.assign(row,{count:count(descs),samples:n,miss,inside,max:num(max),outside:!!outer});
  assert.equal(miss+inside,0);
  assert(max<.002&&!outer);
 });
}
for(const type of ['carni_queue_rails','champ_press_box','champ_snack_stand','dune_urn_cluster']){
 await check('unaltered '+type,row=>{
  const a=fitSolids(mesh(type)),b=fitSolids(mesh(type));
  row.count=count(a);
  assert(a.length);assert.equal(JSON.stringify(a),JSON.stringify(b));
 });
}
for(const mode of ['player','rival','shot']){
 await check('live '+mode,async row=>{
  const restore=seedRandom(45);let w;
  try{
   const at=[.06,6.38,-1.58];
   const level={version:1,name:'Envelope contact',settings:{killY:-25},parts:[
    part('start',mode==='player'?at:[6,0,0]),{...part(sloop,[0,0,0],{speed:0}),yaw:-90},
    {...part('block',[0,-4,0]),scale:[24,4,22]},
    ...(mode==='rival'?[part('champ_dodge_baller',at)]:[])
   ]};
   w=await makeWorld(level);setInput(w,stubInput());
   const ship=w.entities.find(x=>x.part.type===sloop),target=mode==='player'?w.player:w.entities.find(x=>x.part.type==='champ_dodge_baller');
   if(mode==='shot'){
    const x=w.ctx.combat.fire('cloud_spark_bolt',{from:new V(.66,7,-2.2),dir:down.clone(),owner:w.player});
    const impact=x.impact;
    x.impact=function(entity,point){
     row.impact=snap(point);row.owner=entity?.part?.type||'terrain';
     return impact.apply(this,arguments);
    };
   }
   for(let i=0;i<45;i++){
    w.update(1/60);
    if(i===1){row.yaw=num(ship.yaw);row.ship=snap(ship.pos)}
    if(mode!=='shot'&&target.body.groundCollider?.owner===ship){
     row.touch=i;row.y=num(target.pos.y-ship.pos.y);break;
    }
   }
   if(mode==='shot')assert(row.impact&&row.impact[1]>4.79&&row.impact[1]<5.11);
   else assert(row.touch>0&&Math.abs(row.y-5.2)<.08);
  }finally{w?.dispose();restore()}
 });
}
assert(!faults,faults+' failures in '+total+' direct shell controls');
