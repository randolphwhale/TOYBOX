// The visible dark tube is the oracle for an energized cable. Measure
// the spark and the attachment point independently of the gameplay path.
import {V,Q,run,room,part,tick,suite,round} from './common.mjs';
import {Line3} from 'three';
const cases=[],Y=new V(0,1,0);
for(const dir of ['down','right','up','front'])for(const mode of ['touch','arc','line','turn','off','cut','long']){
 cases.push([mode+' '+dir,()=>{
  const {parts,at}=room(dir);
  Object.assign(parts[1].props,{signal:'turn',override:dir==='front'?'up':'front'});
  const touch=mode==='touch',long=mode==='long';
  const props={length:long?54:18,height:touch?1.4:3,sag:touch?.4:1,channel:'power',out:'lit',
   $motion:{kind:'spin',axis:dir==='front'?'x':'z',phase:{down:0,right:.25,up:.5,front:.75}[dir],period:mode==='arc'?7:36000}};
  if(mode==='line')props.$motion={kind:'line',to:[2,0,.7],speed:1.6,pause:0};
  parts.push(part('grant','suit_sparkplug',at(0,.03).toArray()));
  parts.push(part('cable','suit_wire',at(long?23:0,0,touch?0:2.2).toArray(),props));
  return run(parts,(w,p)=>{
   let rides=0;
   w.events.on('playerMove',e=>{if(e.name==='sparkRide')rides++});
   tick(w,24);
   if(mode!=='off')w.signals.set('power',true);
   tick(w,3);
   const e=w.byId.get('cable');let tube;
   e.object3D.traverse(m=>{if(m.geometry?.type==='TubeGeometry'&&m.name!=='wireLine')tube=m});
   const vertices=tube.geometry.parameters.path.getSpacedPoints(48);
   const line=new Line3(),closest=new V();
   const distance=pt=>{
    let error=Infinity;
    tube.updateWorldMatrix(true,false);
    for(let i=1;i<vertices.length;i++){
     line.start.copy(vertices[i-1]).applyMatrix4(tube.matrixWorld);
     line.end.copy(vertices[i]).applyMatrix4(tube.matrixWorld);
     error=Math.min(error,line.closestPointToPoint(pt,true,closest).distanceTo(pt));
    }
    return error;
   };
   if(!touch){w.input.simulateKey('KeyE',true);tick(w,2);w.input.simulateKey('KeyE',false)}
   let count=0,error=0,mesh=0,speed=0,support=0,ball;
   p.model.root.traverse(m=>{if(m.geometry?.type==='IcosahedronGeometry'&&m.geometry.parameters.radius===.45)ball=m});
   for(let i=0;i<28;i++){
    tube.updateWorldMatrix(true,false);
    const previous=tube.matrixWorld.clone();
    if(mode==='turn'&&i===10)w.signals.set('turn',true);
    tick(w);
    if(p.state!=='spark')continue;
    const up=Y.clone().applyQuaternion(p.gravityFrame?.q||new Q());
    const pivot=p.pos.clone().addScaledVector(up,p.height*.45);
    error=Math.max(error,distance(pivot));
    mesh=Math.max(mesh,ball?.visible?distance(ball.getWorldPosition(new V())):99);
    // Track the material point at this fraction of the cable backwards.
    // Subtract the host's actual velocity before testing the 14 m/s ride.
    const prev=tube.worldToLocal(pivot.clone()).applyMatrix4(previous);
    const carried=pivot.clone().sub(prev).multiplyScalar(120);
    speed=Math.max(speed,Math.abs(14-p.vel.clone().sub(carried).length()));
    support=Math.max(support,carried.length());
    count++;
   }
   const lit=!!w.signals.get('lit');
   if(mode==='off')return {lit,count,rides,ok:!lit&&!count&&!rides};
   if(mode==='cut')w.signals.set('power',false);
   else w.input.simulateKey('Space',true);
   tick(w,4);w.input.simulateKey('Space',false);
   const released=p.state!=='spark',flying=p.vel.length()>5;
   const moved=mode==='line'||mode==='arc'?support>1:support<.02;
   return {count,lit,rides,attached:round(error),mesh:round(mesh),speed:round(speed),support:round(support),released,flying,
    ok:count===28&&lit&&rides===1&&error<.01&&mesh<.08&&moved&&speed<.02&&released&&flying};
  });
 }]);
}
await suite(cases);
