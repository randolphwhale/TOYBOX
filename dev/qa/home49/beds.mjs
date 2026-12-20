import assert from 'node:assert/strict';
import {course,pt,sim,registry,kit,THREE} from './world.mjs';
for(const [id,top] of [['stomp_bus_bed',1.205],['gloom_coffin_bed',.439]]){
  const type='home_f_'+id;
  for(const [yaw,scale] of [[0,1],[-39.55,1.4]]){
    const part=pt('bed',type,[0,1,0],{variant:yaw?1:0},yaw,scale);
    const def=registry.getDef(type),art=def.buildMesh(part,kit);
    art.updateMatrixWorld(true);
    const ray=new THREE.Raycaster(new THREE.Vector3(0,2,.609),new THREE.Vector3(0,-1,0));
    const visible=ray.intersectObject(art,true)[0].point.y;
    assert(Math.abs(visible-top)<.018,JSON.stringify({visible,top}));
    const dims=def.size,box=new THREE.Box3().setFromObject(art,true);
    assert(Math.abs(box.min.y)<.001&&box.max.y<=dims[1]+.001);
    let count=0;art.traverseVisible(o=>{if(o.isMesh)count++;});
    assert(count<15,'excess draw calls '+count);
    const {p,H,spot,tick,inp,done}=await sim(course('Rest in a themed bed',[part]));
    const a=yaw*Math.PI/180;
    spot([Math.sin(a)*.609*scale,1+top*scale+.268,Math.cos(a)*.609*scale],a+Math.PI);tick(26);
    assert(p.grounded);
    assert(Math.abs(p.pos.y-1-top*scale)<.01,JSON.stringify({id,top,scale,at:p.pos}));
    let slept=0;H.sleep=()=>slept++;
    inp.action.pressed=true;tick(2);assert.equal(slept,1);done();
    console.log('PASS',id,'mattress',visible.toFixed(3),'support',top,'yaw',yaw,'scale',scale,'sleep and',count,'draws');
  }
}
{
  const {mergeByMaterial}=await import('../../../src/parts/homeMerge.js');
  const g=kit.group(),rotor=kit.group();rotor.name='animWheel';
  const red=()=>kit.box(.1,.1,.1,0xb4373a);
  const a=red(),b=red(),inside=red(),nested=red(),invisible=red();
  const unpaired=kit.box(.2,.2,.2,0x233951),geo=unpaired.geometry;
  a.position.x=2;b.position.z=-1;rotor.add(inside);inside.add(nested);
  invisible.visible=false;g.add(a,b,rotor,invisible,unpaired);
  const bounds=new THREE.Box3().setFromObject(g,true);
  mergeByMaterial(g);
  assert.equal(a.parent,null);assert.equal(b.parent,null);assert.equal(unpaired.geometry,geo);
  assert.equal(invisible.parent,g);assert.equal(inside.parent,rotor);assert.equal(nested.parent,inside);
  assert(bounds.max.distanceTo(new THREE.Box3().setFromObject(g,true).max)<.00001);
  console.log('PASS static same-material merge keeps singletons, invisible geometry and moving subtrees intact');
}
