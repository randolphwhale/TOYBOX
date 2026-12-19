// Offline simulation, real model and equipment. A skewed world origin keeps
// an accidentally world-space muzzle from coinciding with the shooter.
// Use identical, settled two-metre targets on each of six chamber walls.
import assert from 'node:assert/strict';
import {engine,makeWorld,setInput,stubInput} from './lib.mjs';
import {getAim} from '../../src/systems/aim.js';

const {registry,THREE}=await engine();await registry.ensureAll();
const {Vector3:V,Quaternion:Q}=THREE;
const Y=new V(0,1,0);
const axes={down:[0,1,0],up:[0,-1,0],left:[1,0,0],right:[-1,0,0],front:[0,0,-1],back:[0,0,1]};
let i=0;
const part=(type,pos,scale=[1,1,1],props={},yaw=0)=>({type,id:type+(++i),pos,scale,props,rot:0,yaw});
const round=x=>+x.toFixed(3);
const fmt=v=>v.toArray().map(round);
const pick=process.argv.find(a=>a.startsWith('--only='))?.slice(7);
let failed=0,total=0;
for(const [direction,axis] of Object.entries(axes))for(const preset of ['side','top','first']){
 const label=direction+' '+preset;
 if(pick&&!label.includes(pick))continue;
 const up=new V(...axis),q=new Q().setFromUnitVectors(Y,up),inv=q.clone().invert();
 const at=(x,y,z)=>new V(x,y,z).applyQuaternion(q);
 const platform=at(0,-.5,0),size=at(56,1,56).toArray().map(Math.abs);
 platform.y-=.5*size[1];
 const target=at(11,3.15,6),parts=[
  part('start',at(3,.12,6).toArray(),[1,1,1],{},90),
  part('block',platform.toArray(),[size[0]/2,size[1],size[2]/2]),
  part('gravity_field',[0,-28,0],[6,6,6],{direction,enemies:true}),
  part('tinker_dummy',target.toArray(),[1.6,1.6,1.6],{hp:12}),
 ];
 const w=await makeWorld({version:1,name:label,parts,settings:{killY:-80},
   ext:{view:{preset,side:{axis:90},top:{yaw:180}}}});
 const p=w.player,c=w.ctx,dummy=w.entities.find(e=>e.isTinkerDummy),input=stubInput(),a=getAim(c);
 setInput(w,input);
 const tick=(n=1)=>{while(n-->0){w.update(1/60);input.clearEdges()}};
 const camera=w.camera.camera;
 const local=v=>v.clone().applyQuaternion(inv);
 const errors=[];
 const check=(b,msg)=>{if(!b)errors.push(msg)};
 total++;
 try {
  assert(dummy);
  tick(74);
  c.equipment.give('base_toy_blaster');
  assert.equal(c.equipment.active,'base_toy_blaster');
  if(preset!=='first')input.lookKeys={x:1,y:0};
  input.aim.held=input.aim.pressed=true;
  tick(65);
  const h=dummy.hp,world=a.trace(),ring=c.root.getObjectByName('vw_reticle');
  const inside=w.gravity.run(p,()=>a.trace());
  const base=local(p.pos),goal=local(dummy.pos),mu=local(a.muzzle()),delta=mu.clone().sub(base);
  const report={p:fmt(base),goal:fmt(goal),hp:h,view:c.kits.view.key,
    lens:fmt(local(camera.getWorldDirection(new V()))),
    ray:fmt(local(world.camDir)),hit:world.entity?.part?.type||'-',
    sim:fmt(inside.camDir),simHit:inside.entity?.part?.type||'-',
    mu:fmt(delta),range:round(world.dist)};
  check(p.grounded && Math.abs(base.y)<.08,'settled');
  check(Math.abs(goal.z-base.z)<.14,'aligned');
  check(p.loadout.aiming,'aim button');
  check(local(world.camDir).x>.998,'world direction');
  check(inside.camDir.x>.998,'sim direction');
  check(inside.camOrigin.distanceTo(local(world.camOrigin))<.01,'sim lens');
  check(local(world.origin).sub(base).distanceTo(new V(0,1.2*(p.scale||1),0))<.01,'world chest');
  check(inside.origin.distanceTo(local(world.origin))<.01,'sim chest');
  check(world.entity===dummy,'world target');
  check(inside.entity===dummy,'sim target');
  check(world.point.distanceTo(inside.point.clone().applyQuaternion(q))<.01,'trace point');
  check(Math.abs(local(world.point).x-(goal.x-dummy.body.radius-.12))<.025,'true target radius');
  if(preset!=='first'){
    check(!!ring?.visible,'cursor visible');
    const center=local(ring.position).sub(base),normal=local(new V(0,0,1).applyQuaternion(ring.quaternion));
    report.cursor=fmt(center);
    const expected=preset==='side'?new V(2.6,1.2,0):new V(3.2,.08,0);
    check(center.distanceTo(expected)<.025,'cursor position');
    check(Math.abs(preset==='side'?normal.z:normal.y)>.999,'cursor plane');
    check(a.reticle().hot,'hot target');
    const m=w.gravity.run(p,()=>a.muzzle());
    check(mu.distanceTo(m)<.015,'sim muzzle');
  }
  input.attack.held=input.attack.pressed=true;tick();input.attack.held=false;input.attack.released=true;
  const bolt=w.entities.find(e=>e.isProjectile);
  if(bolt){
   report.start=fmt(local(bolt.pos).sub(base));
   report.flight=fmt(local(bolt.body.vel).normalize());
   check(local(bolt.pos).distanceTo(base)<3.1,'launch point');
   check(local(bolt.body.vel).normalize().x>.95,'launch direction');
  }else check(false,'bolt created');
  tick(25);report.damage=h-dummy.hp;
  check(dummy.hp<h,'target takes damage');
  check(!w._pErr&&!w.entities.some(e=>e._errd),'world errors');
  console.log('TRACE',label,JSON.stringify(report));
  if(errors.length)throw Error(errors.join(', '));
 }catch(err){failed++;console.error('FAIL',label,err.message.slice(0,360));if(process.env.DEBUG_AIM)console.error(err.stack.slice(0,650))}
 finally{w.dispose()}
}
console.log(total-failed,'passed,',failed,'failed');
if(failed||!total)process.exitCode=1;
