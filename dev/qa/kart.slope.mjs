// Compare rendered chassis, real rider transform and displacement on a
// graded plane. Test both routes across, along, uphill and down a slope.
import assert from 'node:assert/strict';
import { makeWorld, engine, stubInput, setInput, heavySlot } from './lib.mjs';
heavySlot('kart-slope');
const {THREE}=await engine();
const V=THREE.Vector3;
const part=(type,pos,yaw=0,scale=[1,1,1])=>({id:type,type,pos,scale,props:{},rot:0,yaw});
const failures=[];
const reference = new Map();
for(const [type,drive] of [['kart'],['kart_racer','old'],['kart_racer','new']])for(const [grade,rot,height] of [['ramp',0,10],['ramp_steep',31,20]])for(const angle of [0,45,90,135,180,-45]){
  const w=await makeWorld({version:1,name:'Graded test',settings:{killY:-70,...(drive&&{kartDrive:drive})},parts:[
    part(grade,[0,0,0],rot,[20,20,20]),
    part(type,[0,height+.05,0],angle),part('start',[5,height+2,0])
  ]},{noBatch:true});
  const input=stubInput();setInput(w,input);
  const e=w.entities.find(x=>x.part?.type===type);w.player.mount(e);
  const run=n=>{for(let i=0;i<n;i++)w.update(1/60)};
  run(40);
  const before=e.pos.clone(), yaw=e.yaw;
  input.move.z=1;run(42);
  const delta=e.pos.clone().sub(before), normal=w.ctx.world.groundAt(e.pos.x,e.pos.z,25,30).normal;
  const tilt=object=>new V(0,1,0).applyQuaternion(object.getWorldQuaternion(new THREE.Quaternion())).angleTo(normal)*180/Math.PI;
  const motion=delta.clone().setY(0).angleTo(new V(Math.sin(yaw),0,Math.cos(yaw)))*180/Math.PI;
  const chassis=tilt(e.vis), rider=tilt(w.player.model.root), dir=new V(0,0,1).applyQuaternion(e.vis.getWorldQuaternion(new THREE.Quaternion())).angleTo(delta)*180/Math.PI;
  const along=delta.length();
  // the new driving feels the hill (slower up, faster down, drawn a little to the side); the old one, which the rivals use, does not
  const hilly=drive==='new';if(!reference.has(type+drive))reference.set(type+drive,along);
  if(!hilly&&Math.abs(along-reference.get(type+drive))>0.01)failures.push([type,grade,angle,'surface speed']);
  const seat=new V().fromArray(e.seatOffset).applyQuaternion(e.vis.getWorldQuaternion(new THREE.Quaternion())).add(e.pos);
  if(seat.distanceTo(w.player.pos)>0.01)failures.push([type,grade,angle,'seat']);
  console.log(type,drive||'',grade,angle,...[chassis,rider,dir,motion,along].map(x=>x.toFixed(3)));
  if(Math.max(chassis,rider,hilly?dir/9:dir,hilly?motion/9:motion)>1||delta.length()<1)failures.push([type,grade,angle,'tilt or motion']);
  w.player.dismount();run(3);
  if(Math.abs(w.player.model.root.rotation.x)+Math.abs(w.player.model.root.rotation.z)>0.01)failures.push([type,grade,angle,'dismount']);
  w.dispose();
}
assert.deepEqual(failures,[]);
