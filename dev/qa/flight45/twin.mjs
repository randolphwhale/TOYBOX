// A real pickup, hold to redraw and tap to exchange with the twin.
// Check mesh, sensor, pressure, movement and blocked destinations.
import {V,Q,run,room,part,tick,suite,round} from './common.mjs';
import {MASK} from '../../../src/core/constants.js';
const cases=[],Y=new V(0,1,0);
const turn=dir=>({kind:'spin',axis:dir==='front'?'x':'z',phase:{down:0,right:.25,up:.5,front:.75}[dir],period:36000});
const upOf=m=>Y.clone().applyQuaternion(m.getWorldQuaternion(new Q()));
for(const dir of ['down','right','up','front']){
 for(const mode of ['native','redraw','blocked','plate']){
  cases.push([mode+' '+dir,()=>{
   const {parts,at,up,q,slab}=room(dir),delta=new V(0,0,2.4).applyQuaternion(q);
   parts.push(part('grant','suit_twinling',at(0,.03).toArray()));
   if(mode==='blocked')parts.push(slab('wall',0,0,2.4,2,3,1));
   if(mode==='plate')parts.push(part('plate','logic_pressure_plate',at(0,-.11,2.4).toArray(),{out:'gate',$motion:turn(dir)}));
   return run(parts,(w,p,ctx)=>{
    const press=n=>{w.input.simulateKey('KeyE',true);tick(w,n);w.input.simulateKey('KeyE',false);tick(w,12)};
    tick(w,40);const start=p.pos.clone(),goal=start.clone().add(delta);
    const first=p.suitPropsOf('twin')[0];
    if(mode==='redraw')press(56);
    const tw=p.suitPropsOf('twin')[0],line=p.suitPropsOf('twin_line')[0];
    const live=tw.alive&&tw.colliders.length===1&&!!line.mesh.parent&&(mode!=='redraw'||(!first.alive&&!first.mesh.parent&&tw!==first));
    const synced=tw.synced,position=tw.pos.distanceTo(goal);
    const mesh=tw.mesh.getWorldPosition(new V()).distanceTo(goal);
    const angle=upOf(tw.mesh.children[0]).angleTo(up);
    const plane=line.pos.clone().sub(start).addScaledVector(delta,-.5).projectOnPlane(up).length();
    const tilt=upOf(line.mesh).angleTo(up);
    const hit=ctx.world.raycast(goal.clone().addScaledVector(up,1.9),up.clone().negate(),.8,MASK.ALL);
    const sensor=hit?.collider.owner===tw?Math.abs(hit.dist-.4):99;
    const pressed=!!w.signals.get('gate');
    if(mode==='plate'){
     p.takeSuit();tick(w,12);
     const released=!w.signals.get('gate');
     return {synced,position:round(position),pressed,released,ok:live&&synced&&position<.05&&pressed&&released};
    }
    press(4);
    const moved=p.pos.distanceTo(start);
    if(mode==='blocked')return {synced,moved:round(moved),ok:live&&!synced&&moved<.01};
    const swap=Math.max(p.pos.distanceTo(goal),tw.pos.distanceTo(start));
    const facing=Math.abs(Math.abs(p.yaw)-Math.PI);
    return {live,synced,position:round(position),mesh:round(mesh),angle:round(angle),tilt:round(tilt),
     plane:round(plane),sensor:round(sensor),swap:round(swap),facing:round(facing),
     ok:live&&synced&&Math.max(position,mesh,angle,tilt,plane,sensor,swap,facing)<.02};
   });
  }]);
 }
 cases.push(['placed line '+dir,()=>{
  const {parts,at}=room(dir);
  parts.push(part('grant','suit_twinling',at(0,.03).toArray()));
  parts.push(part('guide','suit_mirror_line',at(0,0,2).toArray(),{$motion:turn(dir)}));
  return run(parts,(w,p)=>{
   tick(w,30);
   const marker=w.byId.get('guide').object3D.getObjectByName('mPlane');
   const center=marker.localToWorld(new V(0,-1.5,0));
   const normal=new V(0,0,1).applyQuaternion(marker.getWorldQuaternion(new Q()));
   const point=p.pos.clone().addScaledVector(normal,-2*normal.dot(p.pos.clone().sub(center)));
   const tw=p.suitPropsOf('twin')[0],error=point.distanceTo(tw.pos);
   const dropped=p.suitPropsOf('twin_line').length;
   return {error:round(error),dropped,ok:!dropped&&error<.02&&tw.synced};
  });
 }]);
}
for(const dir of ['right','down','up'])cases.push(['horizontal mirror '+dir,()=>{
 const {parts,at}=room(dir);
 Object.assign(parts[1].props,{signal:'turn',override:'front'});
 parts.push(part('grant','suit_twinling',at(0,.03).toArray()));
 return run(parts,(w,p)=>{
  tick(w,36);
  const first=p.suitPropsOf('twin')[0],there=first.pos.clone();
  w.signals.set('turn',true);tick(w,4);
  const frozen=!first.synced&&first.pos.distanceTo(there)<1e-4;
  w.input.simulateKey('KeyE',true);tick(w,53);w.input.simulateKey('KeyE',false);tick(w,3);
  const tw=p.suitPropsOf('twin')[0],line=p.suitPropsOf('twin_line')[0];
  const fresh=tw!==first&&tw.synced&&!first.alive;
  const tilt=upOf(line.mesh).angleTo(new V(0,0,-1));
  const scene=tw.pos.distanceTo(p.pos);
  return {frozen,fresh,tilt:round(tilt),scene:round(scene),ok:frozen&&fresh&&tilt<1e-5&&Math.abs(scene-2.4)<.1};
 });
}]);
await suite(cases);
