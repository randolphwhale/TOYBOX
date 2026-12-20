import assert from 'node:assert/strict';
import {sim,course,pt,registry,THREE,kit} from './world.mjs';
const {FURNITURE}=await import('../../../src/parts/kit_home.js');
const use=s=>{s.inp.action.pressed=true;s.tick(3);};
function heights(f,variant=0){
  const part=pt('subject',f.part,[0,1,0],{variant});
  const art=registry.getDef(f.part).buildMesh(part,kit);
  art.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
  return (x,z)=>{
    ray.ray.origin.set(x,4,z);
    return ray.intersectObject(art,true)[0]?.point?.y;
  };
}
const seats=FURNITURE.filter(f=>['sofa','armchair','springsofa'].includes(f.builder));
assert.equal(seats.length,19);
for(const f of seats){
  const arm=f.builder==='armchair';
  for(const v of [0,1,2]){
    const visible=heights(f,v);
    for(const side of [-1,1]){
      const x=side*(arm?.066:.437);
      const y=visible(x,.139);
      assert(Math.abs(y-.54)<.007,JSON.stringify({id:f.id,x,y}));
    }
  }
  for(const [yaw,scale] of [[0,[1,1,1]],[38.4,[1.37,1.25,1.12]]]){
    const s=await sim(course('Cushion seats',[pt('sofa',f.part,[0,1,0],{},yaw,scale)]));
    const a=yaw*Math.PI/180,lateral=arm?0:yaw?-.48:.48;
    s.spot([Math.sin(a)*1.12+Math.cos(a)*lateral,1,Math.cos(a)*1.12-Math.sin(a)*lateral],a+Math.PI);
    use(s);if(f.builder==='springsofa'){s.H.panels.lastArgs[2]('sit');s.tick(4);}
    const at=s.p.pos;
    assert(s.D.seat&&s.p.isHeldBy('homeSeat'),JSON.stringify({id:f.id,yaw,at}));
    assert(Math.abs(at.y-1-.54*scale[1])<.01);
    assert(Math.abs(at.x*Math.cos(a)-at.z*Math.sin(a)-lateral)<.01);
    s.tick(5);use(s);assert(!s.D.seat&&!s.p.isHeldBy('homeSeat'));
    assert(s.w.ctx.world.canStand(s.p.pos,s.p.radius,s.p.height),f.id);
    s.done();
  }
}
console.log('PASS',seats.length,'sofas, armchair and spring sofa, 114 cushion contacts in three variants, 38 seated offsets at two scales, hold and safe dismount');
const supports=FURNITURE.filter(f=>['desk','shelf','wardrobe','chest','toychest','stove'].includes(f.builder)&&f.top);
const errors=[];
for(const f of supports){
  const [w,,d]=f.size;
  for(const v of [0,1,2]){
    const visible=heights(f,v);
    for(const x of [-.38,0,.38])for(const z of [-.35,0,.35]){
      const y=visible(x*w,z*d);
      if(!Number.isFinite(y)||Math.abs(y-f.top)>.012)errors.push([f.id,x,z,y]);
    }
  }
}
if(errors.length)console.log([...new Set(errors.map(x=>x[0]))]);
assert.equal(errors.length,0,JSON.stringify(errors.slice(0,12)));
console.log('PASS',supports.length,'work surfaces with',supports.length*27,'ray contacts through all three finishes');
